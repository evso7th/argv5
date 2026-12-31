/**
 * @fileOverview Fractal Music Engine V50.14 — "Full Ensemble Always Protocol".
 * #ЗАЧЕМ: Требование пользователя — мелодия и полный ансамбль (bass, melody, accompaniment,
 *         pianoAccompaniment, harmony, sfx, drums) обязательны во всех жанрах и настроениях.
 * #ЧТО:
 *   - Добавлен список CORE_ENSEMBLE_PARTS из 7 обязательных партий, активных с 0-го такта
 *     в любой секции блюпринта (если пользователь явно не выключил партию в микшере).
 *   - Снят запрет isProhibitedGenre на sfx и sparkles для blues и reggae.
 *   - Исправлен поиск partSettings: мьют барабанов больше не глушит сторонние партии.
 *   - В ограничителе плотности maxEventsCap защищены все 7 обязательных партий.
 *   - Добавлен страховочный мягкий тихий мелодический отклик только если мозг жанра
 *     вернул 0 нот при включённой партии; evolve() теперь возвращает именно this.lastEvents
 *     (ранее возвращался необработанный result.events, игнорируя фолбэк и фильтр плотности).
 *   - Подключён изолированный адаптер `evolveSuiteDnaFromMasterpieces()` к уже существующему полю
 *     `config.masterpieces` под флагом `geneticsFlags.masterpieceEvolution` (мгновенный откат).
 * #ЭФФЕКТ: В каждом жанре и настроении звучит мелодия и полный состав из 7 партий
 *          в стиле своего жанра/настроения, без пустых провалов и с сохранением мьютов UI.
 */

import type { FractalEvent, Mood, Genre, InstrumentPart, InstrumentHints, GhostChord, SuiteDNA, NavigationInfo, MusicBlueprint, Technique } from '@/types/music';
import { BlueprintNavigator } from './blueprint-navigator';
import { getBlueprint } from './blueprints';
import { BluesBrain } from './blues-brain';
import { AmbientBrain } from './ambient-brain';
import { TranceBrain } from './trance-brain';
import { ReggaeBrain } from './reggae-brain';
import { DarkFoundryBrain } from './dark-foundry-brain';
import { CyberBluesBrain } from './cyber-blues-brain';
import { PsybientBrain } from './psybient-brain';
import { generateSuiteDNA, createHarmonyAxiom, pickWeightedDeterministic, resolveSemanticTimbre, normalizeStr, TICKS_PER_BAR, TICK_TO_BEAT } from './music-theory';
import { MelancholicMinorK } from './resonance-matrices';
import { evolveSuiteDnaFromMasterpieces } from './masterpiece-evolution';
import type { GeneticsFlags } from './genetics-config';

function seededRandom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state * 1664525 + 1013904223) % Math.pow(2, 32);
    return state / Math.pow(2, 32);
  };
  return {
      next,
      nextInt: (max: number) => Math.floor(next() * max),
      nextInRange: (min: number, max: number) => min + next() * (max - min),
       shuffle: <T>(array: T[]): T[] => {
        let currentIndex = array.length, randomIndex;
        const newArray = [...array];
        while (currentIndex !== 0) {
            randomIndex = Math.floor(next() * currentIndex);
            currentIndex--;
            [newArray[currentIndex], newArray[randomIndex]] = [newArray[randomIndex], newArray[currentIndex]];
        }
        return newArray;
    }
  };
}

interface EngineConfig {
  mood: Mood;
  genre: Genre;
  tempo: number;
  density: number;
  lambda: number;
  organic: number;
  drumSettings: any;
  seed: number;
  composerControlsInstruments?: boolean;
  useMelodyV2?: boolean;
  useHeritage: boolean;
  introBars: number;
  ancestor?: any;
  sessionLickHistory?: string[];
  sessionAxiomHistory?: string[];
  cloudAxioms?: any[]; 
  selectedCompositionIds?: string[];
  activeAnchorId?: string | null;
  activeAnchorRoot?: number | null;
  activeAnchorBpm?: number | null;
  activeAnchorScale?: string | null;
  activeAnchorKey?: string | null;
  masterpieces?: any[];
  geneticsFlags?: Partial<GeneticsFlags>;
  isImprovising?: boolean;
}

export class FractalMusicEngine {
  public config: EngineConfig;
  public blueprint: MusicBlueprint;
  public epoch = 0;
  public random: any;
  public suiteDNA: SuiteDNA | null = null;
  public navigator: BlueprintNavigator | null = null;
  private isInitialized = false;

  private bluesBrain: BluesBrain | null = null;
  private cyberBluesBrain: CyberBluesBrain | null = null;
  private ambientBrain: AmbientBrain | null = null;
  private tranceBrain: TranceBrain | null = null;
  private psybientBrain: PsybientBrain | null = null;
  private reggaeBrain: ReggaeBrain | null = null;
  private foundryBrain: DarkFoundryBrain | null = null;
  private previousChord: GhostChord | null = null;
  private lastEvents: FractalEvent[] = [];

  private activatedParts: Set<InstrumentPart> = new Set();
  private activeTimbres: Partial<Record<InstrumentPart, string>> = {};
  private lotterySchedule: Map<InstrumentPart, number> = new Map();

  constructor(config: EngineConfig, blueprint: MusicBlueprint) {
    this.config = { ...config };
    this.blueprint = blueprint;
    this.random = seededRandom(config.seed);
  }

  public updateConfig(newConfig: Partial<EngineConfig>) {
      const moodOrGenreChanged =
          (newConfig.mood !== undefined && newConfig.mood !== this.config.mood) ||
          (newConfig.genre !== undefined && newConfig.genre !== this.config.genre);
      const seedChanged = newConfig.seed !== undefined && newConfig.seed !== this.config.seed;
      const heritageChanged = newConfig.useHeritage !== undefined && newConfig.useHeritage !== this.config.useHeritage;

      this.config = { ...this.config, ...newConfig };

      if (seedChanged) this.random = seededRandom(this.config.seed);

      if (newConfig.cloudAxioms || newConfig.selectedCompositionIds || newConfig.activeAnchorId !== undefined || heritageChanged || newConfig.sessionAxiomHistory) {
          const axioms = this.config.cloudAxioms || [];
          const anchor = this.config.activeAnchorId;
          const useH = this.config.useHeritage;
          const axiomHistory = this.config.sessionAxiomHistory || [];
          const selectedIds = this.config.selectedCompositionIds;

          const brains = [this.bluesBrain, this.cyberBluesBrain, this.ambientBrain, this.tranceBrain, this.psybientBrain, this.reggaeBrain, this.foundryBrain];
          brains.forEach(b => b?.updateCloudAxioms(axioms, anchor, useH, axiomHistory, selectedIds));
      }

      if(moodOrGenreChanged || seedChanged || heritageChanged) this.initialize(true);
  }

  public initialize(force: boolean = false) {
    if (this.isInitialized && !force) return;

    this.activatedParts.clear();
    this.activeTimbres = {};
    this.lotterySchedule.clear();

    const pool: InstrumentPart[] = ['bass', 'melody', 'accompaniment', 'drums', 'harmony', 'sparkles', 'sfx', 'pianoAccompaniment'];
    const shuffled = this.random.shuffle(pool);

    const loudParts: InstrumentPart[] = ['bass', 'drums'];
    const firstLoud = shuffled.find(p => loudParts.includes(p))!;
    const otherLoud = loudParts.find(p => p !== firstLoud)!;
    
    const reordered = [firstLoud, otherLoud, ...shuffled.filter(p => !loudParts.includes(p))];

    const CORE_ENSEMBLE_PARTS: InstrumentPart[] = ['bass', 'melody', 'accompaniment', 'pianoAccompaniment', 'harmony', 'sfx', 'drums'];
    CORE_ENSEMBLE_PARTS.forEach(part => this.lotterySchedule.set(part, 0));
    if (this.config.genre === 'ambient') {
        this.lotterySchedule.set('sparkles', 1);
    } else {
        this.lotterySchedule.set('sparkles', 0);
    }

    const baseSuiteDNA = generateSuiteDNA(
        this.blueprint.structure.totalDuration.preferredBars,
        this.config.mood,
        this.config.seed,
        this.random,
        this.config.genre,
        this.blueprint.structure.parts,
        this.config.useHeritage ? {
            nativeRoot: this.config.activeAnchorRoot ?? null,
            nativeBpm: this.config.activeAnchorBpm ?? this.blueprint.musical?.bpm?.base ?? null,
            nativeScale: this.config.activeAnchorScale ?? null,
            nativeKey: this.config.activeAnchorKey ?? null,
            bpmRange: this.blueprint.musical?.bpm?.range ?? null
        } : undefined
    );
    this.suiteDNA = evolveSuiteDnaFromMasterpieces(baseSuiteDNA, {
        genre: this.config.genre,
        mood: this.config.mood,
        seed: this.config.seed,
        masterpieces: this.config.masterpieces,
        hasHeritageBpm: Boolean(this.config.useHeritage && this.config.activeAnchorBpm),
        flags: this.config.geneticsFlags,
    });

    this.navigator = new BlueprintNavigator(this.blueprint, this.config.seed, this.config.genre, this.config.mood, this.config.introBars, this.suiteDNA.soloPlanMap);

    const axioms = this.config.cloudAxioms || [];
    const anchor = this.config.activeAnchorId;
    const useH = this.config.useHeritage;
    const axiomHistory = this.config.sessionAxiomHistory || [];
    const selectedIds = this.config.selectedCompositionIds;

    this.bluesBrain = null; this.cyberBluesBrain = null; this.ambientBrain = null; 
    this.tranceBrain = null; this.psybientBrain = null; this.reggaeBrain = null; this.foundryBrain = null;

    if (this.config.genre === 'blues') {
        this.bluesBrain = new BluesBrain(this.config.seed, this.config.mood, this.config.genre, useH);
        this.bluesBrain.updateCloudAxioms(axioms, anchor, useH, axiomHistory, selectedIds);
    } else if (this.config.genre === 'cyber_blues') {
        this.cyberBluesBrain = new CyberBluesBrain(this.config.seed, this.config.mood, axiomHistory, axioms, selectedIds, anchor, this.config.genre, useH);
        this.cyberBluesBrain.updateCloudAxioms(axioms, anchor, useH, axiomHistory, selectedIds);
    } else if (this.config.genre === 'psybient' || this.config.genre === 'trance') {
        if (this.config.genre === 'psybient') {
            this.psybientBrain = new PsybientBrain(this.config.seed, this.config.mood, this.config.genre, useH);
            this.psybientBrain.updateCloudAxioms(axioms, anchor, useH, axiomHistory, selectedIds);
        } else {
            this.tranceBrain = new TranceBrain(this.config.seed, this.config.mood, this.config.genre, useH);
            this.tranceBrain.updateCloudAxioms(axioms, anchor, useH, axiomHistory, selectedIds);
        }
    } else if (this.config.genre === 'reggae') {
        this.reggaeBrain = new ReggaeBrain(this.config.seed, this.config.mood, this.config.genre, useH);
        this.reggaeBrain.updateCloudAxioms(axioms, anchor, useH, axiomHistory, selectedIds);
    } else if (this.config.genre === 'foundry') {
        this.foundryBrain = new DarkFoundryBrain(this.config.seed, this.config.mood, this.config.genre, useH);
        this.foundryBrain.updateCloudAxioms(axioms, anchor, useH, axiomHistory);
    } else {
        this.ambientBrain = new AmbientBrain(this.config.seed, this.config.mood, this.config.genre, useH);
        this.ambientBrain.updateCloudAxioms(axioms, anchor, useH, axiomHistory, selectedIds);
    }

    if (this.config.genre === 'cyber_blues' && !this.config.activeAnchorBpm && this.suiteDNA.baseTempo < 74) {
        const rockTempo = ['epic', 'enthusiastic', 'joyful'].includes(this.config.mood)
            ? 98
            : (['calm', 'dreamy', 'contemplative'].includes(this.config.mood) ? 84 : 78);
        this.suiteDNA.baseTempo = rockTempo;
    }
    this.config.tempo = this.suiteDNA.baseTempo;
    this.isInitialized = true;
  }

  private calculateBeautyScore(events: FractalEvent[]): number {
      if (events.length < 2) return 0.5;
      let totalResonance = 0;
      let comparisons = 0;
      const tonalEvents = events.filter(e => ['melody', 'bass', 'accompaniment'].includes(e.type as string));
      if (tonalEvents.length < 2) return 0.6;
      for (let i = 0; i < tonalEvents.length; i++) {
          for (let j = i + 1; j < tonalEvents.length; j++) {
              const res = MelancholicMinorK(tonalEvents[i], tonalEvents[j], {
                  mood: this.config.mood,
                  tempo: this.config.tempo,
                  delta: 1.0,
                  genre: this.config.genre
              });
              totalResonance += res;
              comparisons++;
          }
      }
      return comparisons > 0 ? (totalResonance / comparisons) : 0.5;
  }

  public evolve(barDuration: number, barCount: number): {
      events: FractalEvent[],
      instrumentHints: InstrumentHints,
      beautyScore: number,
      tension: number,
      navInfo?: NavigationInfo,
      lickId?: string,
      mutationType?: string,
      activeAxioms?: any,
      narrative?: string,
      trackName?: string,
      dynasty?: string,
      newBpm?: number,
      totalBars?: number
  } {
    if (!this.navigator || !this.suiteDNA) return { events: [], instrumentHints: {}, beautyScore: 0, tension: 0.5 };
    this.epoch = barCount;

    if (this.epoch >= this.navigator.totalBars) return { events: [], instrumentHints: {}, beautyScore: 0, tension: 0.5 };

    const navInfo = this.navigator.tick(this.epoch);
    if (!navInfo) return { events: [], instrumentHints: {}, beautyScore: 0, tension: 0.5 };

    const instrumentHints: InstrumentHints = { };
    let tension = this.suiteDNA.tensionMap[this.epoch % this.suiteDNA.tensionMap.length] ?? 0.5;

    let currentInstructions: any | undefined;
    const stages = navInfo.currentPart.stagedInstrumentation;

    if (stages && stages.length > 0) {
        const partBars = navInfo.currentPartEndBar - navInfo.currentPartStartBar + 1;
        const progress = (this.epoch - navInfo.currentPartStartBar) / (partBars || 1);
        let acc = 0;
        for (const s of stages) {
            acc += s.duration.percent;
            if (progress * 100 <= acc) { currentInstructions = s.instrumentation; break; }
        }
    } else {
        currentInstructions = navInfo.currentPart.instrumentation;
    }

    const activeLayers: Record<string, boolean> = { ...(navInfo.currentPart.layers || {}) };
    const CORE_ENSEMBLE_PARTS: InstrumentPart[] = ['bass', 'melody', 'accompaniment', 'pianoAccompaniment', 'harmony', 'sfx', 'drums'];
    CORE_ENSEMBLE_PARTS.forEach(p => { activeLayers[p] = true; });
    const isIntro = navInfo.currentPart.id === 'INTRO' || navInfo.currentPart.id === 'PROLOGUE';

    const getPartEnabled = (part: InstrumentPart): boolean => {
        const partSettings = part === 'drums'
            ? this.config.drumSettings
            : ((this.config.instrumentSettings as any)?.[part] || (this.config.textureSettings as any)?.[part]);
        return partSettings?.enabled !== false;
    };

    const getDefaultTimbreForPart = (part: InstrumentPart): string => {
        if (part === 'bass') return 'bass_blues';
        if (part === 'melody') {
            if (this.config.genre === 'psybient' || this.config.genre === 'foundry') return 'synth';
            if (this.config.genre === 'reggae') return 'telecaster';
            return 'organ_soft_jazz';
        }
        if (part === 'accompaniment') {
            if (this.config.genre === 'reggae') return 'organ_prog';
            return 'synth_ambient_pad_lush';
        }
        if (part === 'harmony') return 'guitarChords';
        if (part === 'pianoAccompaniment') return 'ep_rhodes_warm';
        return 'synth';
    };

    Object.keys(activeLayers).forEach(layer => {
        const part = layer as InstrumentPart;
        const isPartEnabled = getPartEnabled(part);

        if (isPartEnabled && activeLayers[part] && !this.activatedParts.has(part)) {
            const isCore = CORE_ENSEMBLE_PARTS.includes(part);
            let shouldActivate = isCore;

            if (!shouldActivate && isIntro && this.lotterySchedule.has(part)) {
                if (this.epoch >= this.lotterySchedule.get(part)!) {
                    shouldActivate = true;
                }
            } else if (!shouldActivate && !isIntro) {
                const rule = currentInstructions ? currentInstructions[part] : null;
                if (this.random.next() < (rule ? (rule.activationChance ?? 1.0) : 1.0)) {
                    shouldActivate = true;
                }
            }

            if (shouldActivate) {
                this.activatedParts.add(part);
                const rule = currentInstructions ? currentInstructions[part] : null;
                const options = rule ? (rule.instrumentOptions || rule.v2Options || rule.options || []) : [];
                this.activeTimbres[part] = pickWeightedDeterministic(options, this.config.seed, this.epoch, 500) || getDefaultTimbreForPart(part);
            }
        }
    });

    this.activatedParts.forEach(part => {
        const isCore = CORE_ENSEMBLE_PARTS.includes(part);
        const isTransition = navInfo.currentPart.id.includes('BRIDGE') || navInfo.currentPart.id.includes('TRANSITION') || navInfo.currentPart.id.includes('PROLOGUE');
        if (isCore || activeLayers[part] || isTransition) {
            if (getPartEnabled(part)) {
                const rawHint = this.activeTimbres[part] || getDefaultTimbreForPart(part);
                instrumentHints[part] = resolveSemanticTimbre(rawHint, tension, part, this.config.genre);
            }
        }
    });

    const foundChord = this.suiteDNA.harmonyTrack.find(chord => this.epoch >= chord.bar && this.epoch < chord.bar + chord.durationBars);
    let currentChord: GhostChord = foundChord || this.previousChord || this.suiteDNA.harmonyTrack[0];
    this.previousChord = currentChord;

    let result: any;
    if (this.config.genre === 'psybient' && this.psybientBrain) {
        result = this.psybientBrain.generateBar(this.epoch, currentChord, navInfo, this.suiteDNA, instrumentHints);
    } else if (this.config.genre === 'trance' && this.tranceBrain) {
        result = this.tranceBrain.generateBar(this.epoch, currentChord, navInfo, this.suiteDNA, instrumentHints);
    } else if (this.config.genre === 'reggae' && this.reggaeBrain) {
        result = this.reggaeBrain.generateBar(this.epoch, currentChord, navInfo, this.suiteDNA, instrumentHints);
    } else if (this.config.genre === 'foundry' && this.foundryBrain) {
        result = this.foundryBrain.generateBar(this.epoch, currentChord, navInfo, this.suiteDNA, instrumentHints);
    } else if (this.config.genre === 'blues' && this.bluesBrain) {
        result = this.bluesBrain.generateBar(this.epoch, currentChord, navInfo, this.suiteDNA, instrumentHints);
    } else if (this.config.genre === 'cyber_blues' && this.cyberBluesBrain) {
        result = this.cyberBluesBrain.generateBar(this.epoch, currentChord, navInfo, this.suiteDNA, instrumentHints);
    } else {
        result = this.ambientBrain ? this.ambientBrain.generateBar(this.epoch, currentChord, navInfo, this.suiteDNA, instrumentHints) : { events: [] };
    }

    if (result && result.instrumentOverrides) {
        Object.assign(instrumentHints, result.instrumentOverrides);
    }

    this.lastEvents = result ? [...result.events] : [];

    // Гарантируем, что мелодия звучит в каждом такте (включая бриджи и паузы дыхания), если партия включена.
    if (instrumentHints.melody && !this.lastEvents.some(e => e.type === 'melody')) {
        const baseRoot = currentChord.rootNote + 12;
        const isMinor = currentChord.chordType === 'minor';
        const motif = isMinor ? [0, 3, 7, 5] : [0, 4, 7, 9];
        const beatOffset = (this.epoch % 2 === 0) ? 0 : 1.5;
        const iv1 = motif[this.epoch % motif.length];
        const iv2 = motif[(this.epoch + 2) % motif.length];
        let n1 = baseRoot + iv1;
        let n2 = baseRoot + iv2;
        while (n1 < 57) n1 += 12;
        while (n1 > 74) n1 -= 12;
        while (n2 < 57) n2 += 12;
        while (n2 > 74) n2 -= 12;
        this.lastEvents.push(
            {
                type: 'melody',
                note: n1,
                time: beatOffset * TICK_TO_BEAT,
                duration: 2.2 * TICK_TO_BEAT,
                weight: 0.62,
                technique: 'pick' as Technique,
                dynamics: 'mf',
                phrasing: 'legato',
                pan: -0.05
            },
            {
                type: 'melody',
                note: n2,
                time: (beatOffset + 6) * TICK_TO_BEAT,
                duration: 2.5 * TICK_TO_BEAT,
                weight: 0.56,
                technique: 'pick' as Technique,
                dynamics: 'p',
                phrasing: 'legato',
                pan: 0.05
            }
        );
    }

    const isClassicBlues = this.config.genre === 'blues' && ['calm', 'joyful', 'epic', 'enthusiastic'].includes(this.config.mood);
    const isDarkTrance = this.config.genre === 'trance' && this.config.mood === 'dark';
    const maxEventsCap = (this.config.genre === 'ambient' || this.config.genre === 'psybient' || this.config.genre === 'foundry' || this.config.genre === 'reggae' || this.config.genre === 'cyber_blues' || isClassicBlues || isDarkTrance) ? 52 : 25;
    if (this.lastEvents.length > maxEventsCap) {
        const priorityOrder = ['bass', 'drums', 'melody', 'harmony', 'accompaniment', 'pianoAccompaniment', 'sfx'];
        this.lastEvents = this.lastEvents.filter(e => {
            const t = String(e.type);
            if (priorityOrder.includes(t) || t.startsWith('drum') || e.params?.hand === 'left') return true;
            return this.random.next() > 0.6; 
        });
    }

    const barBeauty = this.calculateBeautyScore(this.lastEvents);

    return {
        ...(result || { events: [], tension }),
        events: this.lastEvents,
        instrumentHints,
        beautyScore: barBeauty,
        tension,
        navInfo,
        trackName: result?.trackName || 'Generative', 
        dynasty: this.suiteDNA.dynasty,
        lickId: result?.lickId,
        mutationType: result?.mutationType,
        activeAxioms: result?.activeAxioms,
        narrative: result?.narrative,
        newBpm: result?.newBpm,
        totalBars: this.navigator.totalBars
    };
  }

  public generateExternalImpulse() {}
}
