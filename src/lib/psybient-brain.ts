/**
 * @fileOverview Psybient Brain V45.0 — "Yello Act Director + Hybrid Hook Engine".
 * #ЧТО: Полноценный перевод Neurospace в кинематографичный электро-нуар в духе Yello:
 *       - Режиссёр 6 солирующих актов (`YelloSoloistAct`: `synth`, `cs80`, `sax_tenor`, `sax_baritone`,
 *         `ep_rhodes`, чистый `guitar_shineOn`) блоками по 8 / 12 тактов с равномерным `yelloHash`.
 *       - Гибридный движок хуков: чётные 4-тактовые фразы играют 6 фирменных архетипов Yello,
 *         нечётные — квантованные в лад Yello аксиомы Наследия (полный ансамбль из 7 партий сохраняется).
 *       - Строгая одноголосная артикуляция, точные диапазоны саксофонов (`48–74` / `40–57`), `drive: 0`
 *         на саксофонах/CS-80/Rhodes, кинематографичные паузы `air break` на `barIn8 === 7` и стерео-SFX.
 * #ЗАЧЕМ: Чтобы Neurospace с включённым Наследием не размывался, а стабильно звучал как упругий трек Yello.
 * #ЭФФЕКТ: Узнаваемый грув, цепкие хуки, контрастные тембры (включая живые саксофоны) и чистый воздух в миксе.
 */

import type {
    FractalEvent,
    GhostChord,
    Mood,
    SuiteDNA,
    NavigationInfo,
    InstrumentHints,
    InstrumentPart,
    Genre
} from '@/types/music';
import type { Technique, Dynamics, Phrasing } from '@/types/fractal';
import {
    calculateMusiNum,
    DEGREE_TO_SEMITONE,
    decompressCompactPhrase,
    resolveSemanticTimbre,
    mergeIdenticalNotes,
    keyToMidiRoot,
    normalizeStr,
    TICKS_PER_BAR,
    TICK_TO_BEAT,
    invertPhrase,
    retrogradePhrase,
    applyRhythmicJitter
} from './music-theory';
import { ShadowBassist } from './shadow-bassist';
import {
    getPsybientStyleProfile,
    wrapPsybientNote,
    renderPsybientDrums,
    renderPsybientBass,
    renderDubChordStabs,
    renderPsybientArpeggio,
    renderPsybientFallbackMelody,
    renderPsybientHarmony,
    type PsybientStyleProfile,
} from './psybient-styles';
import { UNIFIED_V2_REGISTRY } from './presets-v2';

const PLAYABLE_MELODY_SAMPLERS = new Set(['blackAcoustic', 'telecaster', 'darkTelecaster', 'cs80', 'sax_tenor', 'sax_baritone']);
const YELLO_MINOR_PCS = [0, 2, 3, 5, 7, 10];
const YELLO_MAJOR_PCS = [0, 2, 4, 7, 9];

type YelloSoloistAct =
    | 'yello_synth_hook'
    | 'yello_cs80_noir'
    | 'yello_sax_tenor'
    | 'yello_sax_baritone'
    | 'yello_rhodes_spy'
    | 'yello_twang_guitar';

const YELLO_ACT_PRESET: Record<YelloSoloistAct, string> = {
    yello_synth_hook: 'synth',
    yello_cs80_noir: 'cs80',
    yello_sax_tenor: 'sax_tenor',
    yello_sax_baritone: 'sax_baritone',
    yello_rhodes_spy: 'ep_rhodes',
    yello_twang_guitar: 'guitar_shineOn',
};

const YELLO_ACT_WEIGHT_SCALE: Record<YelloSoloistAct, number> = {
    yello_synth_hook: 0.96,
    yello_cs80_noir: 1.14,
    yello_sax_tenor: 1.06,
    yello_sax_baritone: 1.12,
    yello_rhodes_spy: 0.94,
    yello_twang_guitar: 0.90,
};

const YELLO_ACT_LABELS: Record<YelloSoloistAct, string> = {
    yello_synth_hook: 'Synth Hook',
    yello_cs80_noir: 'CS-80 Noir',
    yello_sax_tenor: 'Tenor Sax',
    yello_sax_baritone: 'Baritone Sax',
    yello_rhodes_spy: 'Spy Rhodes',
    yello_twang_guitar: 'Noir Twang',
};

function yelloHash(a: number, b: number, c: number, mod: number): number {
    if (mod <= 0) return 0;
    let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h % mod;
}

function snapSemitoneToYelloScale(semitone: number, chordType?: string): number {
    const allowed = chordType === 'major' ? YELLO_MAJOR_PCS : YELLO_MINOR_PCS;
    const oct = Math.floor(semitone / 12) * 12;
    const pc = ((semitone % 12) + 12) % 12;
    if (allowed.includes(pc)) return semitone;
    let best = allowed[0];
    let bestDist = 99;
    for (const a of allowed) {
        const d = Math.min(Math.abs(a - pc), 12 - Math.abs(a - pc));
        if (d < bestDist) {
            bestDist = d;
            best = a;
        }
    }
    return oct + best;
}

class SeededRNG {
  private state: number;
  constructor(seed: number) { this.state = seed; }
  next(): number {
    this.state = (this.state * 1664525 + 1013904223) % Math.pow(2, 32);
    return this.state / Math.pow(2, 32);
  }
  nextInt(max: number): number { 
      if (max <= 0) return 0;
      return Math.floor(this.next() * max); 
  }
  chance(p: number): boolean { return this.next() < p / 100; }
}

export class PsybientBrain {
    private seed: number;
    private mood: Mood;
    private genre: Genre;
    private random: any;
    private useHeritage: boolean;
    
    public enableSfx: boolean = true;
    public enableSparkles: boolean = true;

    private cloudAxioms: any[] = [];
    private activeAnchorId: string | null = null;
    private sessionAnchorId: string | null = null; 

    private currentTrackName: string = 'Psybient Odyssey';
    private currentNativeRoot: number | null = null;
    private currentPreferredInstrument: string | null = null;
    
    private currentAxiom: any[] = [];
    private currentAxiomMaxTick: number = 0;
    private currentBassAxiom: any[] = [];
    private currentAccompAxioms: any[] = [];

    private soloistBusyUntilBar: number = -1;
    private currentMutationType: string = 'none';
    private sessionAxiomHistory: string[] = [];
    private currentActState: { act: YelloSoloistAct; startBar: number; endBar: number; index: number } | null = null;
    private actCounter: number = 0;

    private readonly MELODY_CEILING = 71;

    constructor(seed: number = 1337, mood: Mood = 'dreamy', genre: Genre = 'psybient', useHeritage: boolean = true) {
        this.seed = seed;
        this.mood = mood;
        this.genre = genre || 'psybient';
        this.useHeritage = useHeritage;
        this.random = this.createSeededRandom(seed);
        // Инициализация
        this.currentAxiom = [];
        this.currentBassAxiom = [];
        this.currentAccompAxioms = [];
    }

    private createSeededRandom(seed: number) {
        let state = seed;
        const next = () => {
            state = (state * 1664525 + 1013904223) % Math.pow(2, 32);
            return state / Math.pow(2, 32);
        };
        const nextInt = (max: number) => {
            if (max <= 0) return 0;
            return Math.floor(next() * max);
        };
        return { next, nextInt };
    }

    private wrapMelody(midi: number, profile?: PsybientStyleProfile): number {
        return wrapPsybientNote(midi, profile || getPsybientStyleProfile(this.mood));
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

    private applyMutationLogic(phrase: any[], tension: number, seed: number): any[] {
        // Держим строгую тональность и грув в духе Yello — без хроматической инверсии и рваного джиттера.
        return [...phrase];
    }

    private getMosaicIndex(epoch: number, totalBars: number): number {
        if (totalBars <= 0) return 0;
        const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
        return (Math.abs(epoch - startOffset) + startOffset) % totalBars;
    }

    private phraseBarCount(phrase: any[]): number {
        if (!phrase || phrase.length === 0) return 1;
        let maxT = 0;
        for (const n of phrase) if (n.t > maxT) maxT = n.t;
        return Math.max(1, Math.ceil((maxT + 1) / TICKS_PER_BAR));
    }

    private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): number | undefined {
        if (!this.useHeritage || this.cloudAxioms.length === 0) return undefined;

        const poolToUse = this.cloudAxioms.filter(ax => ax.ignored !== true);
        let effectiveAnchor = this.activeAnchorId ? normalizeStr(this.activeAnchorId) : this.sessionAnchorId;
        
        let filteredPool = effectiveAnchor 
            ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => {
                const axGenres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map(g => String(g).toLowerCase());
                return axGenres.some(g => ['psybient', 'trance', 'downtempo', 'neurospace'].includes(String(g).toLowerCase()));
            });

        if (filteredPool.length > 0) {
            if (!effectiveAnchor) {
                const firstPick = filteredPool[calculateMusiNum(this.seed + epoch, 17, 0, filteredPool.length)];
                if (firstPick) {
                    this.sessionAnchorId = normalizeStr(firstPick.compositionId);
                    effectiveAnchor = this.sessionAnchorId;
                    filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
                }
            }

            let melodyPool = filteredPool.filter(ax => String(ax.role || '').toLowerCase() === 'melody');
            if (melodyPool.length === 0) melodyPool = filteredPool.filter(ax => ax.role && String(ax.role || '').toLowerCase().includes('accomp'));

            if (melodyPool.length > 0) {
                const selected = melodyPool.find(ax => !this.sessionAxiomHistory.includes(ax.id)) || melodyPool[0];

                if (selected) {
                    this.sessionAxiomHistory.push(selected.id);
                    this.currentTrackName = selected.compositionId;
                    this.currentNativeRoot = keyToMidiRoot(selected.nativeKey ?? selected.key);
                    this.currentPreferredInstrument = selected.preferredInstrument || null;

                    const rawPhrase = decompressCompactPhrase(selected.phrase);
                    this.currentAxiom = mergeIdenticalNotes(rawPhrase);
                    const actualBars = this.phraseBarCount(this.currentAxiom);

                    const cid = normalizeStr(selected.compositionId);
                    const bassSibling = poolToUse.find(ax => String(ax.role || '').toLowerCase() === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                    if (bassSibling) this.currentBassAxiom = decompressCompactPhrase(bassSibling.phrase);

                    this.currentAccompAxioms = poolToUse.filter(ax => ax.role && (String(ax.role).toLowerCase().includes('accomp') || String(ax.role).toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset).map(ax => ({
                        phrase: decompressCompactPhrase(ax.phrase),
                        role: ax.role, id: ax.id
                    }));

                    this.currentAxiomMaxTick = actualBars * TICKS_PER_BAR;
                    this.soloistBusyUntilBar = epoch + 4;
                    const rawBpm = Number(selected.nativeBpm ?? selected.bpm);
                    return Number.isFinite(rawBpm) && rawBpm > 0 ? rawBpm : undefined;
                }
            }
        }
        this.currentTrackName = 'Yello Neurospace';
        this.soloistBusyUntilBar = epoch + 4;
        return undefined;
    }

    private pickNextYelloAct(epoch: number, styleId: string, prevAct: YelloSoloistAct | null): YelloSoloistAct {
        let pool: YelloSoloistAct[];
        switch (styleId) {
            case 'cbl_suduaya':
                pool = ['yello_cs80_noir', 'yello_sax_tenor', 'yello_rhodes_spy', 'yello_synth_hook', 'yello_twang_guitar'];
                break;
            case 'zero_cult':
                pool = ['yello_sax_tenor', 'yello_twang_guitar', 'yello_cs80_noir', 'yello_sax_baritone', 'yello_rhodes_spy'];
                break;
            case 'deepchord_fluxion':
                pool = ['yello_rhodes_spy', 'yello_sax_baritone', 'yello_sax_tenor', 'yello_cs80_noir', 'yello_twang_guitar'];
                break;
            case 'claro_detroit':
                pool = ['yello_synth_hook', 'yello_cs80_noir', 'yello_sax_tenor', 'yello_rhodes_spy', 'yello_synth_hook'];
                break;
            default:
                pool = ['yello_sax_baritone', 'yello_synth_hook', 'yello_cs80_noir', 'yello_sax_tenor', 'yello_twang_guitar'];
                break;
        }
        const filtered = prevAct ? pool.filter(a => a !== prevAct) : pool;
        const finalPool = filtered.length > 0 ? filtered : pool;
        return finalPool[yelloHash(this.seed, epoch + 1, this.actCounter * 31 + finalPool.length, finalPool.length)];
    }

    private ensureYelloAct(epoch: number, styleId: string): YelloSoloistAct {
        const cur = this.currentActState;
        const shouldInit = !cur;
        const shouldRotate = cur && epoch % 4 === 0 && epoch >= cur.endBar;
        if (shouldInit || shouldRotate) {
            const act = this.pickNextYelloAct(epoch, styleId, cur ? cur.act : null);
            const blockBars = yelloHash(this.seed + 19, epoch, this.actCounter + 1, 2) === 0 ? 8 : 12;
            this.currentActState = { act, startBar: epoch, endBar: epoch + blockBars, index: this.actCounter };
            this.actCounter++;
        }
        return this.currentActState!.act;
    }

    private wrapYelloActNote(midi: number, act: YelloSoloistAct): number {
        let v = Math.round(Number.isFinite(midi) ? midi : 60);
        const [minN, maxN] = act === 'yello_sax_baritone'
            ? [40, 57]
            : act === 'yello_sax_tenor'
                ? [48, 74]
                : act === 'yello_rhodes_spy'
                    ? [52, 76]
                    : [54, 79];
        while (v < minN) v += 12;
        while (v > maxN) v -= 12;
        return v;
    }

    public generateBar(epoch: number, currentChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.5;
        const profile = getPsybientStyleProfile(this.mood);
        let newBpm: number | undefined;
        if (epoch >= this.soloistBusyUntilBar) {
            newBpm = this.selectNextAxiom(navInfo, dna, epoch);
            // Мягкая ротация мутаций из пула стиля вместо вечного 'none'
            const mutIdx = calculateMusiNum(Math.floor(epoch / 8), 23, this.seed, profile.mutationPool.length);
            this.currentMutationType = profile.mutationPool[mutIdx];
        }

        // Следуем за реальной аккордовой сеткой (не замораживаем на одном currentNativeRoot).
        const resChord = { ...currentChord };
        const events: FractalEvent[] = [];
        const instrumentOverrides: Partial<InstrumentHints> = {};

        if (hints.drums) events.push(...renderPsybientDrums(epoch, tension, profile, this.seed));

        const totalTrackBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const mosaicBar = this.getMosaicIndex(epoch, totalTrackBars);

        let accompEvents: FractalEvent[] = [];
        let pianoHeritageCount = 0;

        if (this.random.next() <= profile.accompBarChance) {
            const useMono = this.random.next() < profile.monoCollapseChance;

            this.currentAccompAxioms.forEach(ax => {
                const role = String(ax.role || '').toLowerCase();
                const isPiano = role.includes('piano');
                if (isPiano && this.random.next() > 0.85) return;

                let target: InstrumentPart | null = isPiano ? 'pianoAccompaniment' : 'accompaniment';
                if (target && (hints as any)[target]) {
                    const layer = this.renderHeritageLayer(resChord, epoch, ax.phrase, target, tension, mosaicBar, profile);

                    if (useMono && layer.length > 1) {
                        const rootOnly = layer.sort((a, b) => a.note - b.note).slice(0, 1);
                        accompEvents.push(...rootOnly);
                    } else {
                        accompEvents.push(...layer);
                    }
                    if (isPiano) pianoHeritageCount += layer.length;
                }
            });
        }

        // Дабовые аккорд-стэбы с псевдо-дилеем (сердце Deepchord / Fluxion / Claro / Zero Cult)
        if (hints.accompaniment) {
            const existingAccomp = accompEvents.filter(e => e.type === 'accompaniment').length;
            if (existingAccomp < 3 || profile.dubStabChance >= 0.7) {
                accompEvents.push(...renderDubChordStabs(epoch, resChord, tension, profile, this.seed));
            }
        }

        // Разряженный акустический пианист, если аксиома пианино не играет в этом такте
        if (hints.pianoAccompaniment) {
            instrumentOverrides.pianoAccompaniment = 'piano';
            if (pianoHeritageCount === 0) {
                accompEvents.push(...renderPsybientArpeggio(epoch, resChord, tension, profile, this.seed));
            }
        }

        const activeAct = this.ensureYelloAct(epoch, profile.id);
        const barIn8 = ((epoch % 8) + 8) % 8;
        const isAirBreak = barIn8 === 7 && tension < 0.62;

        if (hints.accompaniment && isAirBreak) {
            // Пауза-«провал» Yello: оставляем только воздух и первый тихий аккорд/стэб
            const trimmed = accompEvents.filter(e => e.type !== 'accompaniment' || e.time < 1.25);
            accompEvents = trimmed;
        }

        events.push(...accompEvents);

        if (hints.bass) {
            const hBass = this.currentBassAxiom?.length > 0
                ? this.renderHeritageLayer(resChord, epoch, this.currentBassAxiom, 'bass', tension, mosaicBar, profile)
                : [];
            const gBass = renderPsybientBass(epoch, resChord, tension, profile, (n) => this.constrainBassOctave(n));
            // Не копируем эхо-стэбы в суб-бас — держим чёткий, упругий бас-рифф с филлами ShadowBassist.
            const finalBass = ShadowBassist.render(
                [],
                hBass,
                gBass,
                (n) => this.constrainBassOctave(n),
                navInfo,
                resChord.rootNote,
                'psybient',
                epoch,
                tension
            );
            events.push(...finalBass);
        }

        if (hints.melody) {
            const actTimbre = YELLO_ACT_PRESET[activeAct];
            instrumentOverrides.melody = (PLAYABLE_MELODY_SAMPLERS.has(actTimbre) || actTimbre in UNIFIED_V2_REGISTRY)
                ? actTimbre
                : profile.melodyDefaultTimbre;

            // Гибридный движок хуков: чётные 4-тактовые фразы (или баритон/синт) играют фирменный Yello-хук,
            // нечётные аккуратно вплетают квантованные в лад Yello аксиомы Наследия.
            const phraseIdx = Math.floor(epoch / 4);
            const preferYelloHook = (phraseIdx % 2 === 0) || activeAct === 'yello_sax_baritone' || activeAct === 'yello_synth_hook';
            const heritageMelody = (!preferYelloHook && this.currentAxiom?.length > 0)
                ? this.renderHeritageLayer(resChord, epoch, this.currentAxiom, 'melody', tension, mosaicBar, profile)
                : [];
            const rawMelodyEvents = heritageMelody.length > 0
                ? heritageMelody
                : renderPsybientFallbackMelody(epoch, resChord, tension, profile, this.seed);

            // Строгая одноголосная артикуляция, точный диапазон акта и тембровая калибровка без грязи.
            const weightScale = YELLO_ACT_WEIGHT_SCALE[activeAct];
            const bestBySlot = new Map<number, FractalEvent>();
            for (const ev of rawMelodyEvents) {
                const note = this.wrapYelloActNote(ev.note, activeAct);
                const slot = Math.round(ev.time * 10);
                const baseWeight = (ev.weight ?? 0.85) * weightScale;
                const weight = Math.max(0.45, Math.min(1.06, baseWeight));
                let duration = ev.duration ?? 0.5;
                let phrasing: Phrasing = (ev.phrasing || 'legato') as Phrasing;
                const params: Record<string, any> = { ...(ev.params || {}), tension, yelloAct: activeAct };

                if (activeAct === 'yello_sax_tenor') {
                    duration = Math.max(0.40, Math.min(3.4, duration * 1.20));
                    phrasing = 'legato';
                    params.attack = 0.06;
                    params.release = 0.65;
                    params.drive = 0;
                } else if (activeAct === 'yello_sax_baritone') {
                    duration = Math.max(0.32, Math.min(2.6, duration * 0.96));
                    phrasing = 'legato';
                    params.attack = 0.07;
                    params.release = 0.58;
                    params.drive = 0;
                } else if (activeAct === 'yello_cs80_noir') {
                    duration = Math.max(0.45, Math.min(3.6, duration * 1.30));
                    phrasing = 'legato';
                    params.drive = 0;
                } else if (activeAct === 'yello_twang_guitar') {
                    duration = Math.max(0.28, Math.min(2.8, duration));
                    params.drive = 0.16;
                } else if (activeAct === 'yello_rhodes_spy') {
                    duration = Math.max(0.28, Math.min(2.4, duration * 0.92));
                    params.attack = 0.012;
                    params.release = 0.68;
                    params.drive = 0;
                } else {
                    duration = Math.max(0.20, Math.min(1.8, duration * 0.82));
                    phrasing = 'staccato';
                    params.attack = 0.008;
                    params.release = 0.42;
                    params.drive = 0.10;
                }

                const shaped: FractalEvent = { ...ev, note, duration, weight, phrasing, params };
                const prev = bestBySlot.get(slot);
                if (!prev || (shaped.weight ?? 0) > (prev.weight ?? 0)) {
                    bestBySlot.set(slot, shaped);
                }
            }
            events.push(...Array.from(bestBySlot.values()).sort((a, b) => a.time - b.time));
        }

        if (hints.harmony) {
            const harmonyRes = renderPsybientHarmony(epoch, resChord, tension, profile, this.seed);
            if (harmonyRes) {
                instrumentOverrides.harmony = harmonyRes.timbre;
                events.push(...harmonyRes.events);
            }
        }

        events.push(...this.renderAtmosphericEvents(epoch, tension));

        const actLabel = YELLO_ACT_LABELS[activeAct];
        return {
            events,
            tension,
            trackName: this.currentTrackName,
            newBpm,
            activeAxioms: { ensemble: profile.label, melody: actLabel },
            narrative: `Yello Neurospace (${profile.label} · ${actLabel}): ${this.currentTrackName}`,
            instrumentOverrides
        };
    }

    private renderHeritageLayer(
        chord: GhostChord,
        epoch: number,
        phrase: any[],
        type: InstrumentPart,
        tension: number,
        mosaicBar: number,
        profile?: PsybientStyleProfile
    ): FractalEvent[] {
        if (!phrase || phrase.length === 0) return [];
        const p = profile || getPsybientStyleProfile(this.mood);
        let mutated = this.applyMutationLogic(phrase, tension, this.seed + epoch);
        const localBarCount = this.phraseBarCount(mutated);
        const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;

        const isAccomp = type === 'accompaniment' || type === 'harmony' || type === 'pianoAccompaniment';
        const isMelody = type === 'melody';

        return mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR).map(n => {
            const tickInBar = n.t - offset;
            const isGolden = [0, 3, 6, 9].includes(tickInBar);

            // Бережно сохраняем синкопы аксиом (вместо старого отсева 80% нот).
            if (isAccomp && !isGolden && this.random.next() > p.accompKeepProb) return null;

            const rawSemitone = DEGREE_TO_SEMITONE[n.deg] || 0;
            const semitone = snapSemitoneToYelloScale(rawSemitone, chord.chordType);
            const note = type === 'bass'
                ? this.constrainBassOctave(chord.rootNote - 12 + semitone)
                : this.wrapMelody(chord.rootNote + 12 + semitone, p);

            return {
                type,
                note,
                time: tickInBar * TICK_TO_BEAT,
                duration: Math.max(0.18, n.d * TICK_TO_BEAT),
                weight: type === 'bass' ? 0.94 : (isMelody ? (0.86 + tension * 0.14) : 0.56),
                technique: (n.tech || (isMelody ? 'swell' : 'hit')) as Technique,
                dynamics: (isMelody && tension > 0.6 ? 'f' : 'mf') as Dynamics,
                phrasing: (n.phrasing || 'legato') as Phrasing,
                params: {
                    attack: isMelody ? p.melodyAttack : 0.03,
                    release: isMelody ? p.melodyRelease : 1.1,
                }
            };
        }).filter(Boolean) as FractalEvent[];
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        const panSign = epoch % 2 === 0 ? -1 : 1;

        if (this.random.next() < 0.34) {
            events.push({
                type: 'sfx' as any, note: 60, time: this.random.next() * 3, duration: 2.0, weight: 0.62, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato',
                pan: panSign * 0.45,
                params: { rules: { categories: [
                    { name: 'wood', weight: 0.30 },
                    { name: 'bongo', weight: 0.24 },
                    { name: 'glass', weight: 0.18 },
                    { name: 'texture', weight: 0.14 },
                    { name: 'laser', weight: 0.08 },
                    { name: 'voice', weight: 0.06 }
                ] } }
            });
        }

        if (epoch % 2 === 0 && this.random.next() < 0.48) {
            events.push({
                type: 'sparkles' as any, note: 60, time: this.random.next() * 3.5, duration: 2.8, weight: 0.58, technique: 'hit' as Technique, dynamics: 'p', phrasing: 'legato',
                pan: -panSign * 0.35
            });
        }

        return events;
    }

    private constrainBassOctave(n: number): number { 
        let v = n; 
        if (!isFinite(v)) return 36;
        while (v > 45) v -= 12; 
        while (v < 28) v += 12; 
        return v; 
    }
}
