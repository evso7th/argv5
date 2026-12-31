/**
 * @fileOverview Trance Brain V2.1 — "Dark Trance Dramaturgical Soloist Acts (+ Rock-Root Electric Guitar Cameos)".
 * #ЧТО:
 *   - В `dark`-режиме `trance` работает режиссёр из 8 актов солиста: 6 чисто электронных
 *     (`acid_lead` / `sb_synth`, `hypno_synth` / `fosynth`, `cs80_voyage` / `cs80`,
 *     `cathedral_organ` / `organ`, `glass_organ` / `organ_soft_jazz`, `cave_pad_lead` / `fosynthcavepad`)
 *     + 2 дозированных электрогитарных акта-аллюзии на роковые корни (~20% трека):
 *     `shine_echo` (`guitar_shineOn`) и `dark_guitar_lead` (`sb_guitar_muffLead`).
 *   - Основа остаётся 100% трансовой: электронный бас (`bass_trance_acid`, `bass_cs80`, `bass_ambient_dark`, `bass_808`),
 *     синтезаторная гармония (без `guitarChords`), широкие электронные пэды под гитарами и снейр-ролл на переходах.
 *   - Зеркальные подложки (включая чистый `cathedral_organ` над тёплым перегруженным
 *     `sb_synth_ambient_pad_lush`), электронный бас (`bass_trance_acid`, `bass_cs80`,
 *     `bass_ambient_dark`, `bass_808`), синтезаторная гармония (`synth_ambient_pad_lush` /
 *     `synth` вместо `guitarChords` в dark-режиме), вдох с трансовым билдапом на `endBar - 1`.
 *   - Использован равномерный хеш `dramaturgyHash` (вместо кластеризующего `calculateMusiNum`).
 *   - Исправлен несуществующий пресет `synth_pluck` на `fosynth` в ярких не-dark настроениях.
 *   - Сохранена полная логика всех остальных настроений `trance` и ансамбля из 7 партий.
 * #ЗАЧЕМ: Перенести живую вариативную драматургию смены солистов из Cyber Blues в Dark Trance,
 *         сохранив 100% электронный/гипнотический характер транса (без блюза и рока).
 * #ЭФФЕКТ: Каждый dark-trance трек развивается по собственному сценарию (8/12/16-тактовые акты,
 *          привязанные к `T` и 4-тактовым границам), с чистым разделением спектров,
 *          дыханием на переходах и отображением активного акта в `narrative`.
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

type TranceSoloistAct =
  | 'acid_lead'
  | 'hypno_synth'
  | 'cs80_voyage'
  | 'cathedral_organ'
  | 'glass_organ'
  | 'cave_pad_lead'
  | 'shine_echo'
  | 'dark_guitar_lead';

interface TranceActState {
  act: TranceSoloistAct;
  accompPreset: string;
  bassPreset: string;
  harmonyPreset: string;
  pianoPreset: string;
  startBar: number;
  endBar: number;
  index: number;
}

const TRANCE_ACT_MELODY_PRESET: Record<TranceSoloistAct, string> = {
  acid_lead: 'sb_synth',
  hypno_synth: 'fosynth',
  cs80_voyage: 'cs80',
  cathedral_organ: 'organ',
  glass_organ: 'organ_soft_jazz',
  cave_pad_lead: 'fosynthcavepad',
  shine_echo: 'guitar_shineOn',
  dark_guitar_lead: 'sb_guitar_muffLead',
};

const TRANCE_ACT_WEIGHT_SCALE: Record<TranceSoloistAct, number> = {
  acid_lead: 1.00,
  hypno_synth: 1.02,
  cs80_voyage: 1.16,
  cathedral_organ: 0.88,
  glass_organ: 0.90,
  cave_pad_lead: 1.08,
  shine_echo: 0.94,
  dark_guitar_lead: 0.96,
};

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
  private currentActState: TranceActState | null = null;
  private actCounter: number = 0;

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

  private constrainBedOctave(midi: number): number {
    let note = midi;
    if (!isFinite(note)) return 48;
    while (note < 38) note += 12;
    while (note > 58) note -= 12;
    return note;
  }

  /** Равномерный детерминированный хеш для драматургии актов (calculateMusiNum — сумма цифр). */
  private dramaturgyHash(a: number, b: number, c: number, mod: number): number {
    if (mod <= 0) return 0;
    let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h % mod;
  }

  private isOrganTranceAct(act: TranceSoloistAct): boolean {
    return act === 'cathedral_organ' || act === 'glass_organ';
  }

  private isCleanSingleNoteAct(act: TranceSoloistAct): boolean {
    return act === 'cs80_voyage' || act === 'cave_pad_lead' || act === 'shine_echo' || this.isOrganTranceAct(act);
  }

  private isGuitarTranceAct(act: TranceSoloistAct): boolean {
    return act === 'shine_echo' || act === 'dark_guitar_lead';
  }

  private pickTranceBed(act: TranceSoloistAct, tension: number, actIndex: number): {
    accompPreset: string;
    bassPreset: string;
    harmonyPreset: string;
    pianoPreset: string;
  } {
    const r = this.dramaturgyHash(this.seed, actIndex + 1, act.length * 131 + Math.round(tension * 100), 100);
    if (act === 'acid_lead') {
      const accompPreset = r < 50 ? 'fosynthambientpadlush' : (r < 75 ? 'synth_ambient_pad_lush' : 'sb_synth_cave_pad');
      return { accompPreset, bassPreset: 'bass_trance_acid', harmonyPreset: 'synth', pianoPreset: 'ep_rhodes' };
    }
    if (act === 'hypno_synth') {
      const accompPreset = r < 45 ? 'sb_synth_cave_pad' : (r < 80 ? 'fosynthambientpadlush' : 'foorgan');
      const bassPreset = r < 70 ? 'bass_trance_acid' : 'bass_cs80';
      return { accompPreset, bassPreset, harmonyPreset: 'synth', pianoPreset: 'foeprhodeswarm' };
    }
    if (act === 'cs80_voyage') {
      const accompPreset = r < 55 ? 'sb_synth_ambient_pad_lush' : 'fosynth';
      return { accompPreset, bassPreset: 'bass_cs80', harmonyPreset: 'synth_ambient_pad_lush', pianoPreset: 'ep_rhodes' };
    }
    if (act === 'cathedral_organ') {
      // Чистый соборный drawbar-орган над тёплой перегруженной электронной подложкой — трансовый аналог контраста
      const accompPreset = r < 50 ? 'sb_synth_ambient_pad_lush' : (r < 80 ? 'sb_synth_cave_pad' : 'fosynth');
      const bassPreset = tension < 0.45 ? 'bass_ambient_dark' : 'bass_trance_acid';
      return { accompPreset, bassPreset, harmonyPreset: 'synth_ambient_pad_lush', pianoPreset: 'sb_ep_rhodes_warm' };
    }
    if (act === 'glass_organ') {
      const accompPreset = r < 55 ? 'sb_synth_cave_pad' : 'fosynthambientpadlush';
      const bassPreset = tension < 0.50 ? 'bass_ambient_dark' : 'bass_cs80';
      return { accompPreset, bassPreset, harmonyPreset: 'synth_ambient_pad_lush', pianoPreset: 'ep_rhodes' };
    }
    if (act === 'shine_echo') {
      // Кристально-прозрачная электрогитара над широким трансовым пэдом и плавным CS80/ambient басом
      const accompPreset = r < 55 ? 'sb_synth_ambient_pad_lush' : 'fosynthambientpadlush';
      const bassPreset = tension < 0.45 ? 'bass_ambient_dark' : 'bass_cs80';
      return { accompPreset, bassPreset, harmonyPreset: 'synth_ambient_pad_lush', pianoPreset: 'ep_rhodes' };
    }
    if (act === 'dark_guitar_lead') {
      // Насыщенный рок-соло выход строго на чистой электронной ритм-секции (без перегруженного гитарного аккомпанемента!)
      const accompPreset = r < 50 ? 'fosynthambientpadlush' : (r < 80 ? 'sb_synth_cave_pad' : 'foorgansoftjazz');
      const bassPreset = tension >= 0.55 ? 'bass_trance_acid' : 'bass_cs80';
      return { accompPreset, bassPreset, harmonyPreset: 'synth', pianoPreset: 'ep_rhodes' };
    }
    // cave_pad_lead
    const accompPreset = r < 60 ? 'synth_ambient_pad_lush' : 'foorgansoftjazz';
    const bassPreset = tension < 0.55 ? 'bass_ambient_dark' : 'bass_808';
    return { accompPreset, bassPreset, harmonyPreset: 'synth_ambient_pad_lush', pianoPreset: 'ep_rhodes' };
  }

  private pickNextTranceAct(epoch: number, tension: number, prevAct: TranceSoloistAct | null): TranceSoloistAct {
    const actIndex = this.actCounter;
    let pool: TranceSoloistAct[];
    if (tension < 0.42) {
      pool = ['cs80_voyage', 'cave_pad_lead', 'glass_organ', 'hypno_synth', 'shine_echo'];
    } else if (tension <= 0.72) {
      pool = ['acid_lead', 'acid_lead', 'hypno_synth', 'cs80_voyage', 'cathedral_organ', 'glass_organ', 'cave_pad_lead', 'shine_echo', 'dark_guitar_lead'];
    } else {
      pool = ['acid_lead', 'acid_lead', 'hypno_synth', 'cs80_voyage', 'cathedral_organ', 'dark_guitar_lead'];
    }
    const filtered = prevAct
      ? pool.filter(a => a !== prevAct || (tension >= 0.80 && a === 'acid_lead'))
      : pool;
    const finalPool = filtered.length > 0 ? filtered : pool;
    const idx = this.dramaturgyHash(this.seed, epoch + 1, actIndex * 37 + finalPool.length, finalPool.length);
    return finalPool[idx];
  }

  private ensureTranceAct(epoch: number, tension: number, isPartTransition: boolean): TranceActState {
    const canSwitchOnBoundary = epoch % 4 === 0;
    const cur = this.currentActState;
    const shouldInit = !cur;
    const shouldRotate = Boolean(cur && canSwitchOnBoundary && (epoch >= cur.endBar || (isPartTransition && epoch - cur.startBar >= 8)));

    if (shouldInit || shouldRotate) {
      const nextAct = this.pickNextTranceAct(epoch, tension, cur ? cur.act : null);
      const durOptions = [8, 12, 16];
      const durIdx = this.dramaturgyHash(this.seed, this.actCounter + 11, epoch * 17 + 5, durOptions.length);
      const barDur = durOptions[durIdx];
      const actIndex = this.actCounter++;
      const bed = this.pickTranceBed(nextAct, tension, actIndex);
      this.currentActState = {
        act: nextAct,
        ...bed,
        startBar: epoch,
        endBar: epoch + barDur,
        index: actIndex,
      };
    }
    return this.currentActState!;
  }

  private wrapTranceActNote(midi: number, act: TranceSoloistAct): number {
    if (act === 'cathedral_organ') {
      let v = midi;
      while (v < 60) v += 12;
      while (v > 79) v -= 12;
      return v;
    }
    if (act === 'glass_organ') {
      let v = midi;
      while (v < 62) v += 12;
      while (v > 81) v -= 12;
      return v;
    }
    if (act === 'cave_pad_lead') {
      let v = midi;
      while (v < 55) v += 12;
      while (v > 79) v -= 12;
      return v;
    }
    if (act === 'cs80_voyage') {
      let v = midi;
      while (v < 55) v += 12;
      while (v > 81) v -= 12;
      return v;
    }
    if (act === 'shine_echo') {
      let v = midi;
      while (v < 57) v += 12;
      while (v > 81) v -= 12;
      return v;
    }
    if (act === 'dark_guitar_lead') {
      let v = midi;
      while (v < 55) v += 12;
      while (v > 79) v -= 12;
      return v;
    }
    if (act === 'acid_lead') {
      let v = midi;
      while (v < 55) v += 12;
      while (v > 82) v -= 12;
      return v;
    }
    let v = midi;
    while (v < 57) v += 12;
    while (v > 84) v -= 12;
    return v;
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
    const actState = isDarkTrance ? this.ensureTranceAct(epoch, tension, Boolean(navInfo.isPartTransition)) : null;
    const isPreSwitchBar = Boolean(actState && epoch === actState.endBar - 1);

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
      if (isDarkTrance && actState) {
          // В Dark Trance солистом управляет драматургический акт (без гитар, блюза и рока)
          instrumentOverrides.melody = TRANCE_ACT_MELODY_PRESET[actState.act];
      } else if (this.currentPreferredInstrument) {
          instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', 'trance');
      }
      melodyEvents = this.currentAxiom.length > 0
          ? this.renderHeritageMelody(epoch, resChord, tension, ensembleAnchor, mosaicBar)
          : this.renderTranceLead(resChord, epoch, tension, actState?.act);
      events.push(...melodyEvents);
    }

    const isSoftMood = ['calm', 'dreamy', 'contemplative'].includes(this.mood);
    const isBrightMood = ['joyful', 'enthusiastic', 'epic'].includes(this.mood);

    // Ударные для всех настроений trance (разная плотность и динамика)
    if (hints.drums) {
      if (isDarkTrance) {
        events.push(...this.renderDarkTranceDrums(epoch, tension, isPreSwitchBar));
      } else {
        events.push(...this.renderMoodTranceDrums(epoch, tension, isSoftMood, isBrightMood));
      }
    }

    // Гармония: в Dark Trance — чистые электронные пэды (без guitarChords!), в остальных настроениях как раньше
    if (hints.harmony) {
      events.push(...this.renderDarkTranceHarmony(resChord, epoch, isSoftMood ? Math.min(tension, 0.45) : tension));
      instrumentOverrides.harmony = (isDarkTrance && actState) ? actState.harmonyPreset : 'guitarChords';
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
      if (isDarkTrance && actState) {
        instrumentOverrides.accompaniment = actState.accompPreset;
      } else if (!instrumentOverrides.accompaniment) {
        // Заменяем несуществующий synth_pluck на рабочий fosynth
        instrumentOverrides.accompaniment = isSoftMood ? 'synth_ambient_pad_lush' : 'fosynth';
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

    if (!isDarkTrance || !actState) {
      return {
        events,
        tension,
        trackName: this.currentTrackName,
        newBpm,
        instrumentOverrides,
        activeAxioms: { ensemble: 'Shadow Trance' }
      };
    }

    // Фиксируем чистые электронные тембры баса и клавиш в Dark Trance
    instrumentOverrides.bass = actState.bassPreset;
    instrumentOverrides.pianoAccompaniment = actState.pianoPreset;

    // Вдох перед сменой солиста: подрезаем поздние хвосты мелодии на конце такта endBar - 1
    const stagedEvents = isPreSwitchBar
      ? events.filter(e => !(e.type === 'melody' && e.time > 3.25))
      : events;

    const isOrganSolo = this.isOrganTranceAct(actState.act);
    const isCleanSolo = this.isCleanSingleNoteAct(actState.act);
    const isGuitarSolo = this.isGuitarTranceAct(actState.act);
    const isPadBed = actState.accompPreset.includes('pad');
    const isOrganBed = actState.accompPreset.includes('organ');
    const weightScale = TRANCE_ACT_WEIGHT_SCALE[actState.act];
    const seenMelSlots = new Set<number>();
    const shapedEvents: FractalEvent[] = [];

    stagedEvents.forEach(e => {
      if (!e.params) e.params = {};
      e.params.tension = tension;

      if (e.type === 'pianoAccompaniment') {
        e.params.drive = 0.14;
        if (isCleanSolo) e.weight = Math.min(e.weight || 0.5, 0.38);
      } else if (e.type === 'accompaniment') {
        e.note = this.constrainBedOctave(e.note);
        if (isPadBed) {
          // Тёплая тёмная электронная подложка под чистый орган/cs80 и приглушённый воздух под электрогитарой
          const hasWarmDrive = actState.accompPreset.startsWith('sb_');
          e.params.drive = hasWarmDrive
            ? (isOrganSolo ? clamp(0.28 + tension * 0.10, 0.28, 0.38) : (isGuitarSolo ? clamp(0.16 + tension * 0.08, 0.16, 0.24) : clamp(0.20 + tension * 0.10, 0.20, 0.30)))
            : clamp(0.08 + tension * 0.08, 0.08, 0.16);
          e.params.filterCutoff = isOrganSolo ? 2100 : (isGuitarSolo ? 2250 : (hasWarmDrive ? 2050 : 2400));
          e.weight = Math.min(e.weight || 0.68, isOrganSolo ? 0.66 : (isGuitarSolo ? 0.56 : 0.60));
        } else if (isOrganBed) {
          e.params.drive = clamp(0.14 + tension * 0.10, 0.14, 0.24);
          e.params.filterCutoff = 2200;
          e.weight = Math.min(e.weight || 0.62, 0.56);
        } else {
          // fosynth пульс под cs80 / cathedral_organ
          e.params.drive = clamp(0.14 + tension * 0.08, 0.14, 0.22);
          e.params.filterCutoff = 2600;
          e.weight = Math.min(e.weight || 0.64, isCleanSolo ? 0.56 : 0.64);
        }
      } else if (e.type === 'melody') {
        if (isCleanSolo) {
          const slot = Math.round(e.time * 8);
          if (seenMelSlots.has(slot)) return;
          seenMelSlots.add(slot);
        }
        e.note = this.wrapTranceActNote(e.note, actState.act);
        e.weight = clamp((e.weight || 0.85) * weightScale, 0.45, 1.08);
        if (actState.act === 'cs80_voyage') {
          e.duration = clamp(e.duration * 1.45, 0.5, 3.8);
          e.phrasing = 'legato';
          e.params.drive = 0;
        } else if (actState.act === 'cave_pad_lead') {
          e.duration = clamp(e.duration * 1.35, 0.5, 3.8);
          e.phrasing = 'legato';
          e.params.attack = 0.08;
          e.params.drive = clamp(0.12 + tension * 0.08, 0.12, 0.20);
          e.params.filterCutoff = Math.round(1900 + tension * 900);
        } else if (isOrganSolo) {
          e.technique = 'hit' as Technique;
          e.duration = clamp(e.duration * 1.05, 0.28, 3.2);
          e.params.drive = 0;
        } else if (actState.act === 'shine_echo') {
          e.duration = clamp(e.duration * 1.30, 0.45, 3.6);
          e.phrasing = 'legato';
          e.params.drive = 0.22;
          e.params.filterCutoff = Math.round(3200 + tension * 1200);
        } else if (actState.act === 'dark_guitar_lead') {
          // Певучий рок-лид поверх электронной пульсации без тяжёлого fuzz-шума
          e.duration = clamp(e.duration * 1.15, 0.32, 3.2);
          e.phrasing = 'legato';
          e.params.drive = clamp(0.50 + tension * 0.14, 0.50, 0.64);
          e.params.filterCutoff = Math.round(3000 + tension * 800);
        } else if (actState.act === 'acid_lead') {
          e.params.attack = 0.005;
          e.params.drive = clamp(0.42 + tension * 0.16, 0.42, 0.58);
          e.params.filterCutoff = Math.round(3000 + tension * 1400);
        } else {
          // hypno_synth
          e.params.drive = clamp(0.14 + tension * 0.08, 0.14, 0.22);
          e.params.filterCutoff = Math.round(3400 + tension * 1200);
        }
      } else if (e.type === 'bass') {
        e.params.drive = clamp(e.params.drive ?? 0.34, 0.26, 0.44);
      } else if (e.type === 'harmony') {
        // Держим электронную гармонию воздушной и неконфликтной
        e.weight = Math.min(e.weight || 0.56, isCleanSolo ? 0.46 : 0.56);
        e.params.drive = 0;
      }
      shapedEvents.push(e);
    });

    const actLabel = actState.act.toUpperCase();
    return {
      events: shapedEvents,
      tension,
      trackName: this.currentTrackName,
      newBpm,
      instrumentOverrides,
      activeAxioms: {
        melody: `${actLabel} [${TRANCE_ACT_MELODY_PRESET[actState.act]}]`,
        ensemble: `Dark Psy-Trance [${actLabel}]`,
        bass: actState.bassPreset,
      },
      narrative: `Dark Trance · Act: ${actLabel} over ${actState.accompPreset}${isPreSwitchBar ? ' → next' : ''} · ${this.currentTrackName}`,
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

  private renderTranceLead(chord: GhostChord, epoch: number, tension: number = 0.6, act?: TranceSoloistAct): FractalEvent[] {
    if (this.mood === 'dark') {
      const root = chord.rootNote + 12;
      const defaultMotifs = [
        [{ t: 0, iv: 0, d: 2.5 }, { t: 3, iv: 1, d: 2.0 }, { t: 6, iv: 3, d: 2.5 }, { t: 9, iv: 7, d: 2.5 }],
        [{ t: 0, iv: 8, d: 2.5 }, { t: 3, iv: 7, d: 2.0 }, { t: 6, iv: 3, d: 2.5 }, { t: 9, iv: 1, d: 2.5 }],
        [{ t: 0, iv: 0, d: 2.0 }, { t: 3, iv: 7, d: 2.0 }, { t: 6, iv: 10, d: 2.5 }, { t: 9, iv: 8, d: 2.5 }],
        [{ t: 0, iv: 7, d: 2.5 }, { t: 3, iv: 5, d: 2.0 }, { t: 6, iv: 3, d: 2.0 }, { t: 9, iv: 1, d: 2.8 }],
      ];
      // Кинематографические долгие линии для cs80 / cave_pad_lead / органов и пульсирующие для acid / hypno
      const soaringMotifs = [
        [{ t: 0, iv: 0, d: 5.2 }, { t: 6, iv: 7, d: 5.2 }],
        [{ t: 0, iv: 8, d: 4.5 }, { t: 6, iv: 3, d: 5.0 }],
        [{ t: 0, iv: 7, d: 5.5 }, { t: 6, iv: 1, d: 4.8 }],
      ];
      const pulseMotifs = [
        [{ t: 0, iv: 0, d: 1.4 }, { t: 1.5, iv: 7, d: 1.2 }, { t: 3, iv: 8, d: 1.4 }, { t: 4.5, iv: 7, d: 1.2 }, { t: 6, iv: 3, d: 1.4 }, { t: 7.5, iv: 1, d: 1.2 }, { t: 9, iv: 0, d: 2.2 }],
        [{ t: 0, iv: 0, d: 1.2 }, { t: 1.5, iv: 1, d: 1.2 }, { t: 3, iv: 3, d: 1.2 }, { t: 4.5, iv: 7, d: 1.2 }, { t: 6, iv: 8, d: 1.4 }, { t: 9, iv: 10, d: 2.2 }],
      ];
      const bank = (act === 'cs80_voyage' || act === 'cave_pad_lead' || act === 'cathedral_organ' || act === 'glass_organ' || act === 'shine_echo')
        ? soaringMotifs
        : (act === 'hypno_synth' ? pulseMotifs : defaultMotifs);
      const phrase = bank[epoch % bank.length];
      return phrase.map((n, idx) => ({
        type: 'melody',
        note: this.wrapMelody(root + n.iv),
        time: n.t * TICK_TO_BEAT,
        duration: n.d * TICK_TO_BEAT,
        weight: clamp(0.90 + tension * 0.08, 0.88, 1.0),
        technique: (act === 'cathedral_organ' || act === 'glass_organ' ? 'hit' : 'pick') as Technique,
        dynamics: 'ff' as Dynamics,
        phrasing: 'legato' as Phrasing,
        pan: idx % 2 === 0 ? -0.10 : 0.10
      }));
    }
    const root = chord.rootNote + 12; const scale = [0, 3, 7, 10];
    return [0, 3, 6, 9].map(t => ({
      type: 'melody', note: this.wrapMelody(root + scale[t % 4]), time: t * TICK_TO_BEAT, duration: 0.5, weight: 0.9, technique: 'pick' as Technique, dynamics: 'f' as Dynamics, phrasing: 'legato' as Phrasing
    }));
  }

  private renderDarkTranceDrums(epoch: number, tension: number, isPreSwitchBar: boolean = false): FractalEvent[] {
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

    // Билдап-филл на каждом 4-м такте; перед сменой акта — более плотный электронный снейр-ролл + лифт хэта
    if (isPreSwitchBar) {
      [9.75, 10.15, 10.5, 10.85, 11.15, 11.45, 11.75].forEach((t, i) => events.push({
        type: 'drum_snare' as any, note: 38, time: t * TICK_TO_BEAT, duration: 0.07,
        weight: clamp(0.46 + i * 0.08, 0.45, 0.98), technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'staccato' as Phrasing
      }));
      events.push({
        type: 'drum_open_hh_top2' as any, note: 46, time: 10.5 * TICK_TO_BEAT, duration: 0.45,
        weight: 0.72, technique: 'hit' as Technique, dynamics: 'f' as Dynamics, phrasing: 'legato' as Phrasing
      });
    } else if (epoch % 4 === 3) {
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
