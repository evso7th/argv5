/**
 * @fileOverview Trance Brain V39.6 — "Full Ensemble All Moods".
 * #ЗАЧЕМ: В не-dark настроениях trance не генерировались accompaniment, pianoAccompaniment,
 *         harmony и почти не было ударных.
 * #ЧТО:
 *   - Снято ограничение `if (isDarkTrance)` на генерацию ударных, гитарной гармонии,
 *     пиано-украшений и аккомпанемента.
 *   - Характер всех партий дифференцирован по настроению: dark сохраняет прежний жёсткий
 *     psy/dark-trance; calm/dreamy/contemplative получают мягкий воздушный грув, тёплое пиано
 *     и сдержанную гармонию; joyful/enthusiastic/epic/anxious/melancholic — выразительный транс.
 *   - Учтён флаг hints.sfx в renderAtmosphericEvents.
 * #ЭФФЕКТ: Все 7 партий (бас, мелодия, аккомпанемент, пианист, гармония, SFX, ударные)
 *          звучат в любом настроении жанра trance с сохранением его музыкального характера.
 */

import type {
  FractalEvent,
  GhostChord,
  InstrumentHints,
  Mood,
  SuiteDNA,
  NavigationInfo,
  InstrumentPart,
  Genre
} from '@/types/music';
import type { Technique, Dynamics, Phrasing } from '@/types/fractal';
import { generateLeftHandLayer } from './two-hand-accompaniment';
import {
  DEGREE_TO_SEMITONE,
  decompressCompactPhrase,
  calculateMusiNum,
  normalizeStr,
  repairLegacyPhrase,
  invertPhrase,
  retrogradePhrase,
  applyRhythmicJitter,
  mergeIdenticalNotes,
  keyToMidiRoot,
  resolveSemanticTimbre,
  TICKS_PER_BAR,
  TICK_TO_BEAT
} from './music-theory';
import { ShadowBassist } from './shadow-bassist';

class SeededRNG {
  private state: number;
  constructor(seed: number) { this.state = seed % 2147483647; if (this.state <= 0) this.state += 2147483646; }
  next(): number {
    this.state = (this.state * 16807) % 2147483647;
    return (this.state - 1) / 2147483646;
  }
  nextInt(max: number): number {
    if (max <= 0) return 0;
    return Math.floor(this.next() * max);
  }
  chance(p: number): boolean { return this.next() < p / 100; }
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export class TranceBrain {
  private seed: number = 0;
  private mood: Mood = 'calm';
  private genre: Genre = 'psybient';
  private rng: SeededRNG;

  private useHeritage: boolean = true;
  private cloudAxioms: any[] = [];
  private activeAnchorId: string | null = null;
  private sessionAnchorId: string | null = null;

  private currentTrackName: string = 'Trance State';
  private currentMutationType: string = 'none';

  private currentAxiom: any[] = [];
  private currentBassAxiom: any[] = [];
  private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];
  private currentAxiomMaxTick: number = 64;
  private currentNativeRoot: number | null = null;
  private currentPreferredInstrument: string | null = null;

  private currentTransposition: number = 0;
  private sessionAxiomHistory: string[] = [];
  private soloistBusyUntilBar: number = -1;
  private axiomStartEpoch: number = 0;

  private readonly MELODY_CEILING = 71;

  constructor(seed: number = 1337, mood: Mood = 'calm', genre: Genre = 'psybient', useHeritage: boolean = true) {
    this.seed = seed;
    this.mood = mood;
    this.genre = genre;
    this.useHeritage = useHeritage;
    this.rng = new SeededRNG(seed);
    // Инициализация
    this.currentAxiom = [];
    this.currentBassAxiom = [];
    this.currentAccompAxioms = [];
  }

  public updateCloudAxioms(
    axioms: any[], 
    activeAnchorId: string | null, 
    useHeritage: boolean, 
    axiomHistory: string[], 
    selectedCompositionIds?: string[]
  ) {
    const wasEmpty = !this.cloudAxioms || this.cloudAxioms.length === 0;
    const anchorChanged = activeAnchorId !== undefined && activeAnchorId !== this.activeAnchorId;
    const heritageChanged = (useHeritage ?? true) !== this.useHeritage;
    this.cloudAxioms = axioms || [];
    this.useHeritage = useHeritage ?? true;
    this.sessionAxiomHistory = axiomHistory || [];
    if (activeAnchorId !== undefined) this.activeAnchorId = activeAnchorId;
    if (this.activeAnchorId === null) this.sessionAnchorId = null;
    
    if ((wasEmpty || anchorChanged || heritageChanged) && this.cloudAxioms.length > 0 && this.useHeritage) {
        this.soloistBusyUntilBar = -1;
    }
  }

  private wrapMelody(midi: number): number {
    let note = midi;
    if (!isFinite(note)) return 60;
    while (note < 55) note += 12;
    while (note > 86) note -= 12;
    return note;
  }

  private constrainBassOctave(midi: number): number {
    let note = midi;
    if (!isFinite(note)) return 36;
    while (note < 28) note += 12;
    while (note > 45) note -= 12;
    return note;
  }

  private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number): number {
    if (totalBars <= 0) return 0;
    const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
    return (Math.abs(epoch - startEpoch) + startOffset) % totalBars;
  }

  private phraseBarCount(phrase: any[]): number {
    if (!phrase || phrase.length === 0) return 4;
    const maxT = Math.max(...phrase.map(n => n.t || 0));
    return Math.max(1, Math.ceil((maxT + 1) / TICKS_PER_BAR));
  }

  private applyMutationLogic(phrase: any[], tension: number, seed: number): any[] {
      let notes = [...phrase];
      if (this.currentMutationType === 'inversion') notes = invertPhrase(notes);
      else if (this.currentMutationType === 'retrograde') notes = retrogradePhrase(notes);
      else if (this.currentMutationType === 'jitter') notes = applyRhythmicJitter(notes, seed);
      return notes;
  }

  private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): number | undefined {
    if (!this.useHeritage) return undefined;
    const pool = this.cloudAxioms.filter(ax => ax && ax.ignored !== true);
    if (pool.length === 0) return undefined;

    let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
    const filteredPool = effectiveAnchor ? pool.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
        : pool.filter(ax => (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).some(g => ['trance', 'psybient', 'neurospace'].includes(String(g).toLowerCase())));

    if (filteredPool.length > 0) {
      let activePool = filteredPool;
      if (!effectiveAnchor) {
          const firstChoice = filteredPool[calculateMusiNum(this.seed + epoch, 17, 0, filteredPool.length)];
          if (firstChoice) {
              this.sessionAnchorId = normalizeStr(firstChoice.compositionId);
              effectiveAnchor = this.sessionAnchorId;
              activePool = pool.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
          }
      }

      let basePool = activePool.filter(ax => String(ax.role || '').toLowerCase() === 'melody');
      if (basePool.length === 0) basePool = activePool.filter(ax => ax.role && String(ax.role).toLowerCase().includes('accomp'));
      if (basePool.length === 0) basePool = activePool;

      const selected = basePool.find(ax => !this.sessionAxiomHistory.includes(ax.id)) || basePool[0];
      if (selected) {
        this.sessionAxiomHistory.push(selected.id);
        this.currentTrackName = selected.compositionId;
        this.currentNativeRoot = keyToMidiRoot(selected.nativeKey ?? selected.key);
        this.currentPreferredInstrument = selected.preferredInstrument || null;
        const cid = normalizeStr(selected.compositionId);
        
        this.currentAxiom = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
        const actualBars = this.phraseBarCount(this.currentAxiom);

        const bass = pool.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
        if (bass) this.currentBassAxiom = decompressCompactPhrase(bass.phrase);

        this.currentAccompAxioms = pool.filter(ax => ax.role && (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset)
            .map(ax => ({ phrase: decompressCompactPhrase(ax.phrase), role: ax.role, id: ax.id }));

        this.currentAxiomMaxTick = actualBars * TICKS_PER_BAR;
        this.axiomStartEpoch = epoch;
        this.soloistBusyUntilBar = epoch + 4;
        const rawBpm = Number(selected.nativeBpm ?? selected.bpm);
        return isFinite(rawBpm) && rawBpm > 0 ? rawBpm : undefined;
      }
    }
    return undefined;
  }

  public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
    const tension = dna.tensionMap?.[epoch] ?? 0.5;

    let newBpm: number | undefined;
    if (epoch >= this.soloistBusyUntilBar) newBpm = this.selectNextAxiom(navInfo, dna, epoch);

    if (navInfo.isPartTransition) {
      this.soloistBusyUntilBar = epoch;
      this.currentTransposition = [0, 2, -2, 5, 7, -5][calculateMusiNum(epoch, 23, this.seed, 6)];
    }

    if (epoch % 4 === 0) {
        const r = this.rng.next();
        if (r < 0.25) this.currentMutationType = 'inversion';
        else if (r < 0.5) this.currentMutationType = 'retrograde';
        else if (r < 0.75) this.currentMutationType = 'jitter';
        else this.currentMutationType = 'none';
    }

    const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
    const resChord = { ...currentChord, rootNote: resRoot };
    const events: FractalEvent[] = [];
    const instrumentOverrides: Partial<InstrumentHints> = {};

    const totalTrackBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
    const ensembleAnchor = this.axiomStartEpoch || 0;
    const mosaicBar = this.getMosaicIndex(epoch, ensembleAnchor, totalTrackBars);

    const isDarkTrance = this.mood === 'dark';

    let accompEvents: FractalEvent[] = [];
    // #ЗАЧЕМ: ПЛАН №17.26. Повышение плотности до 65%; для Dark Trance — всегда держим ансамбль.
    if (isDarkTrance || this.rng.next() <= 0.65) {
        const useMono = !isDarkTrance && this.rng.next() < 0.8;

        this.currentAccompAxioms.forEach(ax => {
            const role = String(ax.role || '').toLowerCase();
            const isPiano = role.includes('piano');
            if (!isDarkTrance && isPiano && this.rng.next() > 0.6) return;

            let target: InstrumentPart | null = isPiano ? 'pianoAccompaniment' : 'accompaniment';
            if (target && hints[target]) {
                const layer = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, ensembleAnchor, mosaicBar);
                
                if (useMono && layer.length > 1) {
                    const rootOnly = layer.sort((a,b) => a.note - b.note).slice(0, 1);
                    accompEvents.push(...rootOnly);
                } else {
                    accompEvents.push(...layer);
                }
            }
        });
    }
    events.push(...accompEvents);

    let finalBass: FractalEvent[] = [];
    if (hints.bass) {
      const b = this.currentBassAxiom.length > 0 ? this.renderHeritageBass(epoch, resChord, tension, ensembleAnchor, mosaicBar) : this.renderTranceBass(resChord, epoch, tension);
      finalBass = isDarkTrance && this.currentBassAxiom.length > 0
        ? b
        : ShadowBassist.render(accompEvents, b, [], (n) => this.constrainBassOctave(n), navInfo, resChord.rootNote, 'trance');
      events.push(...finalBass);
    }

    let melodyEvents: FractalEvent[] = [];
    if (hints.melody) {
      if (this.currentPreferredInstrument) {
          instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'trance');
      }
      melodyEvents = this.currentAxiom.length > 0 ? this.renderHeritageMelody(epoch, resChord, tension, ensembleAnchor, mosaicBar) : this.renderTranceLead(resChord, epoch, tension);
      events.push(...melodyEvents);
    }

    const isSoftMood = ['calm', 'dreamy', 'contemplative'].includes(this.mood);
    const isBrightMood = ['joyful', 'enthusiastic', 'epic'].includes(this.mood);

    // Ударные для всех настроений trance (разная плотность и динамика)
    if (hints.drums) {
      if (isDarkTrance) {
        events.push(...this.renderDarkTranceDrums(epoch, tension));
      } else {
        events.push(...this.renderMoodTranceDrums(epoch, tension, isSoftMood, isBrightMood));
      }
    }

    // Гитарные аккорды гармонии под мелодией для всех настроений
    if (hints.harmony) {
      events.push(...this.renderDarkTranceHarmony(resChord, epoch, isSoftMood ? Math.min(tension, 0.45) : tension));
      instrumentOverrides.harmony = 'guitarChords';
    }

    // Пианист-украшение для всех настроений (если партия не пришла из Наследия)
    const hasPiano = accompEvents.some(e => e.type === 'pianoAccompaniment');
    if (hints.pianoAccompaniment && !hasPiano) {
      if (isDarkTrance) {
        events.push(...this.renderDarkTrancePianoDecoration(resChord, epoch, tension));
      } else {
        events.push(...this.renderMoodTrancePianoDecoration(resChord, epoch, tension, isSoftMood, isBrightMood));
      }
    }

    // Аккомпанемент для всех настроений (левая рука / пульсирующий пад)
    const hasAccomp = accompEvents.some(e => e.type === 'accompaniment');
    if (hints.accompaniment && (isDarkTrance || !hasAccomp)) {
      if (isDarkTrance) {
        instrumentOverrides.accompaniment = tension >= 0.65 ? 'foorgan' : 'fosynth';
      } else if (!instrumentOverrides.accompaniment) {
        instrumentOverrides.accompaniment = isSoftMood ? 'synth_ambient_pad_lush' : (isBrightMood ? 'synth_pluck' : 'fosynth');
      }
      const leftHandEvents = generateLeftHandLayer({
        genre: 'trance',
        mood: this.mood,
        epoch,
        seed: this.seed,
        tension,
        chord: resChord,
        bassEvents: finalBass,
        rightHandEvents: accompEvents,
        melodyNoteCount: melodyEvents.length,
        target: 'accompaniment',
        maxNotes: isSoftMood ? 4 : Math.max(8, Math.min(12, finalBass.length))
      });
      events.push(...leftHandEvents);
    }

    events.push(...this.renderAtmosphericEvents(epoch, tension, Boolean(hints.sfx)));

    return {
      events,
      tension,
      trackName: this.currentTrackName,
      newBpm,
      instrumentOverrides,
      activeAxioms: { ensemble: isDarkTrance ? 'Dark Psy-Trance' : 'Shadow Trance' }
    };
  }

  private renderTranceBass(chord: GhostChord, epoch: number, tension: number = 0.6): FractalEvent[] {
    const root = this.constrainBassOctave(chord.rootNote - 12);
    if (this.mood === 'dark') {
      // Классический галоп psy/dark-trance K-b-b между ударами бочки 0, 3, 6, 9
      const isTurn = epoch % 4 === 3;
      const slots = [
        { t: 1, iv: 0 }, { t: 2, iv: 0 },
        { t: 4, iv: 0 }, { t: 5, iv: tension >= 0.68 ? 12 : 0 },
        { t: 7, iv: 0 }, { t: 8, iv: isTurn ? 1 : 0 },
        { t: 10, iv: isTurn ? 3 : 0 }, { t: 11, iv: isTurn ? 1 : 12 },
      ];
      return slots.map((s, i) => ({
        type: 'bass',
        note: this.constrainBassOctave(root + s.iv),
        time: s.t * TICK_TO_BEAT,
        duration: 0.24,
        weight: i % 2 === 1 ? 0.94 : 0.86,
        technique: 'pick' as Technique,
        dynamics: 'ff' as Dynamics,
        phrasing: 'staccato' as Phrasing,
        params: { attack: 0.003, release: 0.14, drive: clamp(0.45 + tension * 0.2, 0.45, 0.68) }
      }));
    }
    return [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].map(t => ({
      type: 'bass', note: root, time: t * TICK_TO_BEAT, duration: 0.25, weight: 0.8, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
    }));
  }

  private renderTranceLead(chord: GhostChord, epoch: number, tension: number = 0.6): FractalEvent[] {
    if (this.mood === 'dark') {
      // Выразительная мрачная фригийская тема (8 тактов)
      const root = chord.rootNote + 12;
      const motifs = [
        [{ t: 0, iv: 0, d: 2.5 }, { t: 3, iv: 1, d: 2.0 }, { t: 6, iv: 3, d: 2.5 }, { t: 9, iv: 7, d: 2.5 }],
        [{ t: 0, iv: 8, d: 2.5 }, { t: 3, iv: 7, d: 2.0 }, { t: 6, iv: 3, d: 2.5 }, { t: 9, iv: 1, d: 2.5 }],
        [{ t: 0, iv: 0, d: 2.0 }, { t: 3, iv: 7, d: 2.0 }, { t: 6, iv: 10, d: 2.5 }, { t: 9, iv: 8, d: 2.5 }],
        [{ t: 0, iv: 7, d: 2.5 }, { t: 3, iv: 5, d: 2.0 }, { t: 6, iv: 3, d: 2.0 }, { t: 9, iv: 1, d: 2.8 }],
      ];
      const phrase = motifs[epoch % motifs.length];
      return phrase.map(n => ({
        type: 'melody',
        note: this.wrapMelody(root + n.iv),
        time: n.t * TICK_TO_BEAT,
        duration: n.d * TICK_TO_BEAT,
        weight: clamp(0.92 + tension * 0.08, 0.90, 1.0),
        technique: 'pick' as Technique,
        dynamics: 'ff' as Dynamics,
        phrasing: 'legato' as Phrasing,
        pan: -0.08
      }));
    }
    const root = chord.rootNote + 12; const scale = [0, 3, 7, 10];
    return [0, 3, 6, 9].map(t => ({
      type: 'melody', note: this.wrapMelody(root + scale[t % 4]), time: t * TICK_TO_BEAT, duration: 0.5, weight: 0.9, technique: 'pick' as Technique, dynamics: 'f' as Dynamics, phrasing: 'legato' as Phrasing
    }));
  }

  private renderDarkTranceDrums(epoch: number, tension: number): FractalEvent[] {
    const events: FractalEvent[] = [];

    // 4x4 мощная бочка — фундамент транса
    [0, 3, 6, 9].forEach(t => events.push({
      type: 'drum_kick_reso' as any, note: 36, time: t * TICK_TO_BEAT, duration: 0.1,
      weight: t === 0 ? 1.24 : 1.15, technique: 'hit' as Technique, dynamics: 'ff' as Dynamics, phrasing: 'staccato' as Phrasing
    }));

    // Фирменный открытый хэт на слабых долях (offbeat)
    [1.5, 4.5, 7.5, 10.5].forEach(t => events.push({
      type: 'drum_open_hh_top2' as any, note: 46, time: t * TICK_TO_BEAT, duration: 0.24,
      weight: 0.54 + tension * 0.12, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
    }));

    // Мелкий закрытый хэт на движении (16-е / триольная пульсация)
    [1, 2, 4, 5, 7, 8, 10, 11].forEach((t, i) => events.push({
      type: 'drum_25693__walter_odington__hackney-hat-1' as any, note: 42, time: t * TICK_TO_BEAT, duration: 0.08,
      weight: i % 2 === 0 ? 0.34 : 0.26, technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing,
      pan: i % 2 === 0 ? -0.25 : 0.25
    }));

    // Жёсткий снейр на 2 и 4
    [3, 9].forEach(t => events.push({
      type: 'drum_snare' as any, note: 38, time: t * TICK_TO_BEAT, duration: 0.1,
      weight: 0.92 + tension * 0.12, technique: 'hit' as Technique, dynamics: 'ff' as Dynamics, phrasing: 'staccato' as Phrasing
    }));

    // Крэш на начале 8-тактовой фразы или пике
    if (epoch % 8 === 0 || tension > 0.80) {
      events.push({
        type: 'drum_crash2' as any, note: 49, time: 0, duration: 1.4,
        weight: 0.72, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'legato' as Phrasing
      });
    }

    // Билдап-филл на каждом 4-м такте (не дублируем основной снейр на тике 9)
    if (epoch % 4 === 3) {
      [10, 10.5, 11, 11.5].forEach((t, i) => events.push({
        type: 'drum_snare' as any, note: 38, time: t * TICK_TO_BEAT, duration: 0.08,
        weight: 0.68 + i * 0.1, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
      }));
    }

    return events;
  }

  private renderDarkTranceHarmony(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
    const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const pc = ((chord.rootNote % 12) + 12) % 12;
    const chordName = names[pc] + (chord.chordType === 'minor' ? 'm' : '');
    const note = this.wrapMelody(chord.rootNote + 12);
    const events: FractalEvent[] = [{
      type: 'harmony',
      note,
      time: 0,
      duration: 3.4,
      weight: clamp(0.58 + tension * 0.14, 0.56, 0.78),
      technique: 'hit' as Technique,
      dynamics: 'f' as Dynamics,
      phrasing: 'legato' as Phrasing,
      chordName,
      pan: 0.24,
      params: { attack: 0.008 }
    }];

    if (tension >= 0.65 || epoch % 2 === 1) {
      events.push({
        type: 'harmony',
        note,
        time: 6 * TICK_TO_BEAT,
        duration: 1.8,
        weight: clamp(0.50 + tension * 0.12, 0.48, 0.68),
        technique: 'hit' as Technique,
        dynamics: 'mf' as Dynamics,
        phrasing: 'staccato' as Phrasing,
        chordName,
        pan: -0.20,
        params: { attack: 0.008 }
      });
    }
    return events;
  }

  private renderDarkTrancePianoDecoration(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
    const root = chord.rootNote + 12;
    const scale = [0, 1, 3, 7, 8, 10, 12];
    const slots = tension >= 0.62 ? [1.5, 4.5, 7.5, 10.5] : [1.5, 7.5];
    return slots.map((t, i) => {
      const iv = scale[(epoch + i * 2) % scale.length];
      let note = root + iv;
      while (note < 60) note += 12;
      while (note > 84) note -= 12;
      return {
        type: 'pianoAccompaniment',
        note,
        time: t * TICK_TO_BEAT,
        duration: 0.9,
        weight: clamp(0.52 + tension * 0.14, 0.48, 0.72),
        technique: 'hit' as Technique,
        dynamics: 'mf' as Dynamics,
        phrasing: 'legato' as Phrasing,
        pan: i % 2 === 0 ? 0.3 : -0.3
      };
    });
  }

  private renderMoodTranceDrums(epoch: number, tension: number, isSoftMood: boolean, isBrightMood: boolean): FractalEvent[] {
    const events: FractalEvent[] = [];
    const kickSlots = isSoftMood ? [0, 6] : [0, 3, 6, 9];
    kickSlots.forEach(t => events.push({
      type: 'drum_kick_soft' as any, note: 36, time: t * TICK_TO_BEAT, duration: 0.12,
      weight: isSoftMood ? (t === 0 ? 0.76 : 0.62) : (t === 0 ? 1.08 : 0.98),
      technique: 'hit' as Technique, dynamics: isSoftMood ? 'mf' as Dynamics : 'f' as Dynamics, phrasing: 'staccato' as Phrasing
    }));

    const hatSlots = isSoftMood ? [3, 9] : [1.5, 4.5, 7.5, 10.5];
    hatSlots.forEach((t, i) => events.push({
      type: 'drum_25693__walter_odington__hackney-hat-1' as any, note: 42, time: t * TICK_TO_BEAT, duration: 0.12,
      weight: isSoftMood ? 0.28 : (0.42 + tension * 0.12),
      technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'staccato' as Phrasing,
      pan: i % 2 === 0 ? -0.22 : 0.22
    }));

    if (!isSoftMood || epoch % 2 === 1) {
      const snareSlots = isSoftMood ? [9] : [3, 9];
      snareSlots.forEach(t => events.push({
        type: 'drum_snare' as any, note: 38, time: t * TICK_TO_BEAT, duration: 0.1,
        weight: isSoftMood ? 0.42 : (isBrightMood ? 0.78 : 0.68),
        technique: 'hit' as Technique, dynamics: isSoftMood ? 'p' as Dynamics : 'f' as Dynamics, phrasing: 'staccato' as Phrasing
      }));
    }

    if (epoch % 8 === 0 && !isSoftMood) {
      events.push({
        type: 'drum_crash2' as any, note: 49, time: 0, duration: 1.2,
        weight: 0.56, technique: 'hit' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing
      });
    }
    return events;
  }

  private renderMoodTrancePianoDecoration(chord: GhostChord, epoch: number, tension: number, isSoftMood: boolean, isBrightMood: boolean): FractalEvent[] {
    const root = chord.rootNote + 12;
    const scale = isBrightMood
      ? [0, 2, 4, 7, 9, 12]
      : (chord.chordType === 'minor' ? [0, 2, 3, 5, 7, 10, 12] : [0, 2, 4, 7, 9, 12]);
    const slots = isSoftMood ? [1.5, 7.5] : (tension >= 0.55 ? [1.5, 4.5, 7.5, 10.5] : [0, 4.5, 9]);
    return slots.map((t, i) => {
      const iv = scale[(epoch + i * 2) % scale.length];
      let note = root + iv;
      while (note < 60) note += 12;
      while (note > 84) note -= 12;
      return {
        type: 'pianoAccompaniment',
        note,
        time: t * TICK_TO_BEAT,
        duration: isSoftMood ? 1.4 : 0.85,
        weight: isSoftMood ? 0.42 : clamp(0.48 + tension * 0.14, 0.44, 0.68),
        technique: 'hit' as Technique,
        dynamics: isSoftMood ? 'p' as Dynamics : 'mf' as Dynamics,
        phrasing: 'legato' as Phrasing,
        pan: i % 2 === 0 ? 0.28 : -0.28
      };
    });
  }

  private renderHeritageBass(epoch: number, chord: GhostChord, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
    let mutated = this.applyMutationLogic(this.currentBassAxiom, tension, this.seed + ensembleAnchor + 5);
    const localBarCount = this.phraseBarCount(mutated);
    const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;
    return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
      type: 'bass', note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
      time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.9, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
    }));
  }

  private renderHeritageMelody(epoch: number, chord: GhostChord, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
    let mutated = this.applyMutationLogic(this.currentAxiom, tension, this.seed + ensembleAnchor);
    const localBarCount = this.phraseBarCount(mutated);
    const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;
    return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => ({
      type: 'melody', note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
      time: (n.t - offset) * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.85, technique: 'pick' as Technique, dynamics: 'mf' as Dynamics, phrasing: 'legato' as Phrasing
    }));
  }

  private renderHeritageLayer(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, tension: number, ensembleAnchor: number, mosaicBar: number): FractalEvent[] {
    let mutated = this.applyMutationLogic(phrase, tension, this.seed + ensembleAnchor + 10);
    const localBarCount = this.phraseBarCount(mutated);
    const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;
    
    const isAccomp = type === 'accompaniment' || type === 'harmony' || type === 'pianoAccompaniment';

    return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => {
        const tickInBar = n.t - offset;
        const isGolden = [0, 3, 6, 9].includes(tickInBar);

        // #ЗАЧЕМ: Ultra-Sieve (0.80).
        if (isAccomp && !isGolden && this.rng.next() < 0.80) return null;

        return {
            type, note: this.wrapMelody(chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)),
            time: tickInBar * TICK_TO_BEAT, duration: n.d * TICK_TO_BEAT, weight: 0.7, technique: 'hit' as Technique, dynamics: 'p' as Dynamics, phrasing: 'legato' as Phrasing
        };
    }).filter(Boolean) as FractalEvent[];
  }

  private renderAtmosphericEvents(epoch: number, tension: number, enableSfx: boolean = true): FractalEvent[] {
      const events: FractalEvent[] = [];
      if (enableSfx && (epoch % 4 === 0 || this.rng.chance(40))) {
          events.push({
              type: 'sfx' as any, note: 60, time: this.rng.next() * 3, duration: 4.0, weight: 0.75, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato',
              params: { rules: { categories: [
                  { name: 'laser', weight: 0.30 },
                  { name: 'texture', weight: 0.32 },
                  { name: 'glass', weight: 0.20 },
                  { name: 'metal', weight: 0.15 },
                  { name: 'voice', weight: 0.03 }
              ] } }
          });
      }
      if (epoch % 2 === 0 && this.rng.chance(85)) {
          events.push({
              type: 'sparkles' as any, note: 60, time: this.rng.next() * 3.5, duration: 4.0, weight: 0.8, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato'
          });
      }
      
      const subdivisions = [1.5, 4.5, 7.5, 10.5];
      const percPool = ['drum_perc-001', 'drum_perc-002', 'drum_perc-005', 'drum_perc-006', 'drum_perc-009', 'drum_perc-012'];
      const tubePool = ['drum_tube-001', 'drum_tube-003', 'drum_tube-004', 'drum_tube-009', 'drum_tube-011', 'drum_tube-014', 'drum_tube-015', 'drum_tube-016', 'drum_tube-019', 'drum_tube-020'];
      subdivisions.forEach(t => {
          if (this.rng.chance(30 + (tension * 30))) {
              const isTube = this.rng.next() > 0.60;
              const pool = isTube ? tubePool : percPool;
              const type = pool[calculateMusiNum(epoch + Math.floor(t), 17, this.seed, pool.length)];

              events.push({
                  type: type as any,
                  note: 60,
                  time: t * TICK_TO_BEAT,
                  duration: 0.1,
                  weight: 0.3 + (this.rng.next() * 0.2),
                  technique: 'hit' as Technique,
                  dynamics: 'mf' as Dynamics,
                  phrasing: 'staccato' as Phrasing,
                  pan: (this.rng.next() * 0.6 - 0.3)
              });
          }
      });

      return events;
  }
}
