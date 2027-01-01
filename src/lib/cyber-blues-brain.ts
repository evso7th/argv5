/**
 * @fileOverview Cyber Blues Brain V2.7 — "Clean/Acoustic Guitar + More Organ Solos (Low-Fuzz Mix)".
 * #ЗАЧЕМ: Пользователь отметил усталость ушей от обилия гитарного фузза и попросил добавить в мелодию
 *         больше чистой гитары (включая живые акустические сэмплы) и чаще пускать органные соло.
 * #ЧТО:
 *   - Режиссёр актов солиста (`CyberSoloistAct`) расширен с 9 до **11 актов**: добавлены живые
 *     сэмплерные акты **`acoustic_solo`** (`blackAcoustic`, 193 реальных OGG) и **`tele_clean`**
 *     (`telecaster`, 45 реальных OGG) с `drive: 0` и строгой одноголосной артикуляцией.
 *   - Перебалансированы коридоры `pickNextSoloistAct()`: чистая/акустическая гитара (`acoustic_solo`,
 *     `tele_clean`, `clean_shine`) и органы (`organ_prog`, `organ_jazz`) стали основой мелодии,
 *     а фузз `sb_lead` переведён в редкий драматический контраст без повторов подряд.
 *   - Снижены потолки `drive` на перегруженной мелодии (`sb_lead: 0.42–0.58`), аккомпанементе
 *     (`sb_guitar_clean: 0.24–0.44`), мостах и кульминациях; на чистых гитарных актах бас
 *     переводится на `bass_rock_pick`, а аккомпанемент — на прозрачный орган или мягкий пэд.
 * #ЭФФЕКТ: Дышащий, живой Cyber Blues с реальной акустикой, чистым Telecaster и частыми органными
 *          соло — без утомляющей стены фузза.
 */
import {
  FractalEvent,
  GhostChord,
  InstrumentHints,
  Mood,
  SuiteDNA,
  NavigationInfo,
  BluesCognitiveState,
  InstrumentPart,
  Technique,
  Genre
} from '@/types/music';
import { generateLeftHandLayer } from './two-hand-accompaniment';
import { applyStopTimeGate, getBluesBarIn12 } from './classic-blues-style';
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

const MOOD_TO_COMMON: Record<Mood, string> = {
  epic: 'light', joyful: 'light', enthusiastic: 'light',
  dreamy: 'neutral', contemplative: 'neutral', calm: 'neutral',
  melancholic: 'dark', dark: 'dark', anxious: 'dark', gloomy: 'dark'
};

const MIDI_NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// #ЗАЧЕМ: Расширенный список жанров для тяжелого рок-блюза.
const HEAVY_BLUES_GENRES = ['blues', 'heavy_blues_rock', 'garage_blues', 'stoner_rock', 'blues_rock', 'cyber_blues'];

type CyberRockProfile = 'doom' | 'outlaw' | 'desert';

const MOOD_TO_ROCK_PROFILE: Record<Mood, CyberRockProfile> = {
  dark: 'doom',
  gloomy: 'doom',
  melancholic: 'doom',
  anxious: 'doom',
  epic: 'outlaw',
  enthusiastic: 'outlaw',
  joyful: 'outlaw',
  calm: 'desert',
  dreamy: 'desert',
  contemplative: 'desert',
};

type CyberSoloistAct =
  | 'sb_lead'      // sb_guitar_muffLead (редкий драматический перегруз)
  | 'sb_shine'     // sb_guitar_shineOn  (тёплый блюзовый кранч)
  | 'alvin_slow'   // sb_guitar_shineOn  (медленный Алвин Ли: Motel / Real Life Blues)
  | 'clean_shine'  // guitar_shineOn     (чистый Liquid Shine Lead)
  | 'acoustic_solo'// blackAcoustic      (живая акустическая гитара, 193 сэмпла)
  | 'tele_clean'   // telecaster         (живой чистый Telecaster, 45 сэмплов)
  | 'cs80_lead'    // cs80               (сэмпловый CS-80)
  | 'organ_prog'   // organ              (чистый прог drawbar-орган с Leslie)
  | 'organ_jazz'   // organ_soft_jazz    (чистый джаз drawbar-орган с Leslie)
  | 'tenor_noir'   // sax_tenor          (дымчатый нуарный тенор-саксофон)
  | 'baritone_growl';// sax_baritone       (низкий рычащий баритон-саксофон)

interface SoloistActState {
  act: CyberSoloistAct;
  accompPreset: string;
  startBar: number;
  endBar: number;
  index: number;
}

const ACT_MELODY_PRESET: Record<CyberSoloistAct, string> = {
  sb_lead: 'sb_guitar_muffLead',
  sb_shine: 'sb_guitar_shineOn',
  alvin_slow: 'sb_guitar_shineOn',
  clean_shine: 'guitar_shineOn',
  acoustic_solo: 'blackAcoustic',
  tele_clean: 'telecaster',
  cs80_lead: 'cs80',
  organ_prog: 'organ',
  organ_jazz: 'organ_soft_jazz',
  tenor_noir: 'sax_tenor',
  baritone_growl: 'sax_baritone',
};

// Компенсация воспринимаемой громкости между живыми сэмплерами (акустика/telecaster/cs80/саксы), чистыми органами и гитарами.
const ACT_MELODY_WEIGHT_SCALE: Record<CyberSoloistAct, number> = {
  sb_lead: 0.94,
  sb_shine: 0.94,
  alvin_slow: 0.96,
  clean_shine: 0.94,
  acoustic_solo: 1.08,
  tele_clean: 0.98,
  cs80_lead: 1.18,
  organ_prog: 0.86,
  organ_jazz: 0.88,
  tenor_noir: 1.06,
  baritone_growl: 1.12,
};

export interface BluesBrainConfig {
  tempo: number;
  rootNote: number;
  emotion: {
    melancholy: number;
    darkness: number;
    aggression?: number;
  };
  sessionLickHistory?: string[];
  cloudAxioms?: any[];
  selectedCompositionIds?: string[];
  activeAnchorId?: string | null;
  activeAnchorRoot?: number | null;
  genre: string;
  useHeritage: boolean;
  isImprovising: boolean;
}

export const DEFAULT_CONFIG: BluesBrainConfig = {
  // #ЗАЧЕМ: Темп 82 — "стомп" темп тяжелого рок-блюза.
  tempo: 82,
  rootNote: 55,
  genre: 'cyber_blues',
  useHeritage: true,
  isImprovising: false,
  emotion: {
    melancholy: 0.35,
    darkness: 0.85,
    aggression: 0.75
  }
};

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export class CyberBluesBrain {
  private config: BluesBrainConfig;
  private seed: number;
  private mood: Mood;
  private random: any;
  private currentAxiom: any[] = [];
  private currentAxiomMaxTick: number = 0;
  private currentTimeScale: number = 1;
  private currentNativeRoot: number | null = null;
  private currentPreferredInstrument: string | null = null;
  private currentBassAxiom: any[] = [];
  private currentAccompAxioms: { phrase: any[], role: string, id: string, preferredInstrument?: string }[] = [];
  private currentDrumAxioms: { phrase: any[], role: string }[] = [];
  private currentLickId: string = '';
  private currentTrackName: string = 'Local';
  private sessionAnchorId: string | null = null;
  private ensembleStatus: 'SIBLING' | 'ADAPTIVE' | 'LOCAL' = 'ADAPTIVE';
  private soloistBusyUntilBar: number = -1;
  private soloistRestUntilBar: number = -1;
  private currentTransposition: number = 0;
  private microTransposition: number = 0;
  private activeHarmonyInstrument: 'violin' | 'guitarChords' = 'guitarChords';
  private lastHarmonyKey: string = '';
  private currentActState: SoloistActState | null = null;
  private actCounter: number = 0;
  private lickHistory: string[] = [];
  private state: BluesCognitiveState & {
    lastMutationType: string,
    lastTension: number,
    recentLicks: string[],
    lastPlayedOffset: number
  };

  private readonly MELODY_CEILING = 71;

  constructor(
    seed: number,
    mood: Mood,
    sessionLickHistory?: string[],
    cloudAxioms?: any[],
    selectedCompositionIds?: string[],
    activeAnchorId?: string | null,
    genre?: string,
    useHeritage: boolean = true
  ) {
    this.seed = seed;
    this.mood = mood;
    this.random = this.createSeededRandom(seed);
    this.config = {
      ...DEFAULT_CONFIG,
      sessionLickHistory: sessionLickHistory || [],
      cloudAxioms: cloudAxioms || [],
      selectedCompositionIds: selectedCompositionIds || [],
      activeAnchorId: activeAnchorId || null,
      genre: genre || 'cyber_blues',
      useHeritage: useHeritage,
      isImprovising: (selectedCompositionIds || []).length === 0,
      emotion: {
        melancholy: ['melancholic', 'dark', 'anxious'].includes(mood) ? 0.55 : 0.25,
        darkness: ['dark', 'gloomy'].includes(mood) ? 0.9 : 0.65,
        aggression: ['epic', 'enthusiastic', 'dark'].includes(mood) ? 0.85 : 0.55
      }
    };
    this.state = {
      phraseState: 'call',
      tensionLevel: 0.3,
      phraseHistory: [],
      pianoHistory: [],
      accompHistory: [],
      mesoHistory: [],
      macroHistory: [],
      lastPhraseHash: '',
      lastLickId: '',
      blueNotePending: false,
      emotion: { ...this.config.emotion },
      stagnationStrikes: { micro: 0, meso: 0, macro: 0 },
      lastMutationType: 'none',
      lastTension: 0.5,
      recentLicks: [...(sessionLickHistory || [])],
      lastPlayedOffset: -1
    };
  }

  private createSeededRandom(seed: number) {
    let state = seed;
    const next = () => {
      state = (state * 1664525 + 1013904223) % Math.pow(2, 32);
      return state / Math.pow(2, 32);
    };
    return { next, nextInt: (max: number) => Math.floor(next() * max) };
  }

  private wrapMelody(midi: number): number {
    let v = midi;
    while (v > this.MELODY_CEILING) v -= 12;
    return v;
  }

  public updateCloudAxioms(
    axioms: any[],
    activeAnchorId: string | null,
    useHeritage: boolean,
    axiomHistory: string[],
    selectedCompositionIds?: string[]
  ) {
    const wasEmpty = !this.config.cloudAxioms || this.config.cloudAxioms.length === 0;
    this.config.cloudAxioms = axioms;
    this.config.selectedCompositionIds = selectedCompositionIds || [];
    this.config.activeAnchorId = activeAnchorId ?? null;
    this.config.useHeritage = useHeritage ?? true;

    if (this.config.activeAnchorId === null) this.sessionAnchorId = null;
    if (wasEmpty && this.config.cloudAxioms.length > 0 && this.config.useHeritage) {
      this.soloistBusyUntilBar = -1;
    }
  }

  private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number, tension: number): number {
    if (totalBars <= 0) return 0;
    const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
    if (this.config.isImprovising) {
      return calculateMusiNum(epoch + startOffset, 11, this.seed, totalBars);
    }
    const barsElapsed = epoch - startEpoch;
    return (barsElapsed + startOffset) % totalBars;
  }

  private selectHarmonyInstrument(epoch: number, tension: number, hasHeritageStrings: boolean) {
    this.activeHarmonyInstrument = 'guitarChords';
  }

  private getRockProfile(): CyberRockProfile {
    return MOOD_TO_ROCK_PROFILE[this.mood] || 'doom';
  }

  private isOrganSoloAct(act: CyberSoloistAct): boolean {
    return act === 'organ_prog' || act === 'organ_jazz';
  }

  private isSaxSoloAct(act: CyberSoloistAct): boolean {
    return act === 'tenor_noir' || act === 'baritone_growl';
  }

  private isCleanGuitarAct(act: CyberSoloistAct): boolean {
    return act === 'acoustic_solo' || act === 'tele_clean' || act === 'clean_shine';
  }

  private isCleanSoloAct(act: CyberSoloistAct): boolean {
    return this.isCleanGuitarAct(act) || act === 'alvin_slow' || act === 'cs80_lead' || this.isOrganSoloAct(act) || this.isSaxSoloAct(act);
  }

  /** Равномерный детерминированный хеш для драматургии актов (calculateMusiNum — сумма цифр и сильно кластеризует 0..35). */
  private dramaturgyHash(a: number, b: number, c: number, mod: number): number {
    if (mod <= 0) return 0;
    let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h % mod;
  }

  private pickAccompForAct(act: CyberSoloistAct, tension: number, actIndex: number): string {
    const profile = this.getRockProfile();
    const r = this.dramaturgyHash(this.seed, actIndex + 1, act.length * 97 + Math.round(tension * 100), 100);
    if (act === 'acoustic_solo') {
      // Живая акустическая гитара дышит только над тёплым джаз-органом или бархатным пэдом (без кранча!).
      return r < 52 ? 'sb_organ_soft_jazz' : 'sb_synth_ambient_pad_lush';
    }
    if (act === 'tele_clean') {
      // Чистый Telecaster над прозрачным органом, мягким пэдом или лёгким далёким кранчем.
      if (r < 48) return 'sb_organ_soft_jazz';
      if (r < 84) return 'sb_synth_ambient_pad_lush';
      return 'sb_guitar_clean';
    }
    if (act === 'organ_prog') {
      // Чистое прог-соло на органе над тёмным мягким пэдом, лёгкой ритм-гитарой или нижнерегистровым B3.
      if (r < 56) return 'sb_synth_ambient_pad_lush';
      if (r < 80) return 'sb_organ_prog';
      return 'sb_guitar_clean';
    }
    if (act === 'organ_jazz') {
      return r < 72 ? 'sb_synth_ambient_pad_lush' : 'sb_guitar_clean';
    }
    if (act === 'cs80_lead') {
      return r < 75 ? 'sb_synth_ambient_pad_lush' : 'sb_guitar_clean';
    }
    if (act === 'tenor_noir') {
      if (r < 48) return 'sb_synth_ambient_pad_lush';
      if (r < 86) return 'sb_organ_soft_jazz';
      return 'sb_guitar_clean';
    }
    if (act === 'baritone_growl') {
      return r < 65 ? 'sb_synth_ambient_pad_lush' : 'sb_organ_soft_jazz';
    }
    if (act === 'clean_shine') {
      return r < 58 ? 'sb_organ_soft_jazz' : 'sb_synth_ambient_pad_lush';
    }
    if (act === 'alvin_slow') {
      if (r < 50) return 'sb_organ_soft_jazz';
      if (r < 88) return 'sb_synth_ambient_pad_lush';
      return 'sb_guitar_clean';
    }
    if (act === 'sb_shine') {
      return r < 65 ? 'sb_organ_soft_jazz' : 'sb_synth_ambient_pad_lush';
    }
    // sb_lead: редкий тяжёлый гитарный акт — опираем на орган/пэд, чтобы не было двойной стены фузза
    if (profile === 'doom') return r < 58 ? 'sb_organ' : 'sb_guitar_clean';
    return r < 52 ? 'sb_organ' : 'sb_guitar_clean';
  }

  private pickNextSoloistAct(epoch: number, tension: number, prevAct: CyberSoloistAct | null): CyberSoloistAct {
    const profile = this.getRockProfile();
    const actIndex = this.actCounter;
    let pool: CyberSoloistAct[];

    if (tension < 0.42) {
      pool = profile === 'desert'
        ? ['acoustic_solo', 'acoustic_solo', 'tele_clean', 'tele_clean', 'organ_jazz', 'organ_jazz', 'clean_shine', 'cs80_lead', 'alvin_slow', 'tenor_noir']
        : (profile === 'doom'
          ? ['acoustic_solo', 'acoustic_solo', 'tele_clean', 'organ_jazz', 'organ_prog', 'clean_shine', 'cs80_lead', 'alvin_slow', 'tenor_noir', 'baritone_growl']
          : ['tele_clean', 'tele_clean', 'acoustic_solo', 'organ_jazz', 'organ_prog', 'clean_shine', 'cs80_lead', 'sb_shine', 'tenor_noir']);
    } else if (tension <= 0.72) {
      pool = profile === 'doom'
        ? ['acoustic_solo', 'tele_clean', 'tele_clean', 'organ_prog', 'organ_prog', 'organ_jazz', 'clean_shine', 'alvin_slow', 'sb_lead', 'tenor_noir', 'baritone_growl']
        : (profile === 'outlaw'
          ? ['tele_clean', 'tele_clean', 'acoustic_solo', 'organ_prog', 'organ_prog', 'organ_jazz', 'clean_shine', 'sb_shine', 'sb_lead', 'cs80_lead', 'tenor_noir']
          : ['acoustic_solo', 'acoustic_solo', 'tele_clean', 'tele_clean', 'organ_jazz', 'organ_prog', 'clean_shine', 'alvin_slow', 'cs80_lead', 'tenor_noir']);
    } else {
      // На пиках напряжения фузз sb_lead — редкий акцент; основу держат чистая гитара и прог/джаз-органы
      pool = (profile === 'doom' || profile === 'desert')
        ? ['tele_clean', 'acoustic_solo', 'organ_prog', 'organ_prog', 'organ_jazz', 'clean_shine', 'sb_shine', 'sb_lead', 'baritone_growl']
        : ['tele_clean', 'tele_clean', 'organ_prog', 'organ_prog', 'organ_jazz', 'clean_shine', 'sb_shine', 'sb_lead', 'baritone_growl'];
    }

    // Всегда чередуем солистов без повтора подряд
    const filtered = prevAct ? pool.filter(a => a !== prevAct) : pool;
    const finalPool = filtered.length > 0 ? filtered : pool;
    const idx = this.dramaturgyHash(this.seed, epoch + 1, actIndex * 31 + finalPool.length, finalPool.length);
    return finalPool[idx];
  }

  private ensureSoloistAct(epoch: number, tension: number, isPartTransition: boolean): SoloistActState {
    const canSwitchOnBoundary = epoch % 4 === 0;
    const cur = this.currentActState;
    const shouldInit = !cur;
    const shouldRotate = cur && canSwitchOnBoundary && (epoch >= cur.endBar || (isPartTransition && epoch - cur.startBar >= 8));

    if (shouldInit || shouldRotate) {
      const nextAct = this.pickNextSoloistAct(epoch, tension, cur ? cur.act : null);
      const durOptions = [8, 12, 16];
      const durIdx = this.dramaturgyHash(this.seed, this.actCounter + 7, epoch * 13 + 3, durOptions.length);
      const barDur = durOptions[durIdx];
      const startBar = epoch;
      const actIndex = this.actCounter++;
      this.currentActState = {
        act: nextAct,
        accompPreset: this.pickAccompForAct(nextAct, tension, actIndex),
        startBar,
        endBar: startBar + barDur,
        index: actIndex,
      };
    }
    return this.currentActState!;
  }

  private wrapActMelodyNote(midi: number, act: CyberSoloistAct): number {
    if (act === 'tenor_noir') {
      // Рабочий бархатный диапазон реального тенор-сакса (C3–D5, exact chromatic 44..76)
      let v = midi;
      while (v < 48) v += 12;
      while (v > 74) v -= 12;
      return v;
    }
    if (act === 'baritone_growl') {
      // Рабочий нуарный диапазон реального баритона (E2–A3, выше суб-баса!)
      let v = midi;
      while (v < 40) v += 12;
      while (v > 57) v -= 12;
      return v;
    }
    if (act === 'acoustic_solo') {
      // Живая акустическая гитара Black Acoustic (MIDI 52..76, E3–E5 без резкого питчинга)
      let v = midi;
      while (v < 52) v += 12;
      while (v > 76) v -= 12;
      return v;
    }
    if (act === 'tele_clean') {
      // Чистый Telecaster (MIDI 52..79, E3–G5)
      let v = midi;
      while (v < 52) v += 12;
      while (v > 79) v -= 12;
      return v;
    }
    if (act === 'alvin_slow') {
      // Певучий регистр ES-335 (E3–G5)
      let v = midi;
      while (v < 52) v += 12;
      while (v > 79) v -= 12;
      return v;
    }
    if (this.isOrganSoloAct(act)) {
      // Поднимаем органное соло над тёмной подложкой, удерживая в комфортной верхней тесситуре C4–F#5
      let v = midi + 12;
      while (v < 60) v += 12;
      while (v > 78) v -= 12;
      return v;
    }
    return this.wrapMelody(midi);
  }

  private applyHeavyTimbreDefaults(
    overrides: Partial<InstrumentHints>,
    tension: number,
    epoch: number,
    isSoloistResting: boolean,
    actState: SoloistActState
  ) {
    const profile = this.getRockProfile();

    // 1. Бас: под чистую/акустическую гитару и на спокойном desert берём чистый плотный bass_rock_pick
    overrides.bass = (this.isCleanGuitarAct(actState.act) || actState.act === 'organ_jazz' || (profile === 'desert' && tension < 0.55))
      ? 'bass_rock_pick'
      : 'bass_sabbath_fuzz';

    // 2. Мелодия: управляется вариативным актом солиста (включая чистый shineOn, сэмплер cs80, чистые organ / organ_soft_jazz)
    overrides.melody = ACT_MELODY_PRESET[actState.act];

    // 3. Зеркальный аккомпанемент (чистое разделение по спектру и характеру!)
    overrides.accompaniment = actState.accompPreset;

    // 4. Фортепианный слой: на органных и чистых актах оставляем лёгкий тёплый Rhodes без конфликта с солистом
    overrides.pianoAccompaniment = (actState.act === 'sb_lead' && profile === 'outlaw' && tension >= 0.65)
      ? 'sb_organ_soft_jazz'
      : 'sb_ep_rhodes_warm';

    // 5. Гармония: всегда электрические аккорды Telecaster
    overrides.harmony = 'telecasterChords';
  }

  private rippleLongNote(e: FractalEvent, chord: GhostChord): FractalEvent[] {
    if (e.duration < 3.5) return [e];
    const rippled: FractalEvent[] = [];
    const isMinor = chord.chordType === 'minor';
    const ripplePool = isMinor ? [0, 3, 7, 8, 10] : [0, 4, 7, 9, 11];
    const numChunks = Math.ceil(e.duration / 1.5);
    const chunkDur = e.duration / numChunks;
    const baseOctaveMidi = Math.floor(e.note / 12) * 12;
    for (let i = 0; i < numChunks; i++) {
      let note: number;
      if (i === 0) {
        note = e.note;
      } else {
        const seedOffset = Math.floor(e.time * 12);
        const idx = calculateMusiNum(seedOffset + i, 13, this.seed, ripplePool.length);
        note = baseOctaveMidi + ripplePool[idx];
      }
      const rawType = Array.isArray(e.type) ? e.type[0] : e.type;
      let finalNote = note;
      if (rawType === 'bass') finalNote = this.constrainBassOctave(note);
      else if (rawType === 'melody' || rawType === 'pianoAccompaniment') finalNote = this.wrapMelody(note);
      else finalNote = this.constrainAccompanimentOctave(note);
      rippled.push({
        ...e,
        note: finalNote,
        time: e.time + (i * chunkDur),
        duration: chunkDur * 1.15,
        params: {
          ...e.params,
          attack: i === 0 ? (e.params?.attack || 0.5) : 0.8,
          release: 2.5
        }
      });
    }
    return rippled;
  }

  private selectNextAxiom(navInfo: NavigationInfo, dna: SuiteDNA, epoch: number): number | undefined {
    this.currentAxiom = [];
    this.currentBassAxiom = [];
    this.currentAccompAxioms = [];
    this.currentDrumAxioms = [];
    this.currentNativeRoot = null;
    this.currentPreferredInstrument = null;
    this.ensembleStatus = 'ADAPTIVE';

    if (!this.config.useHeritage || !this.config.cloudAxioms || this.config.cloudAxioms.length === 0) return undefined;

    const poolToUse = this.config.cloudAxioms.filter(ax => ax.ignored !== true);
    let effectiveAnchor = this.config.activeAnchorId ? normalizeStr(this.config.activeAnchorId) : this.sessionAnchorId;
    let filteredPool: any[] = [];

    if (effectiveAnchor) {
      filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
    } else {
      filteredPool = poolToUse.filter(ax => {
        const axGenres = Array.isArray(ax.genre) ? ax.genre : [ax.genre];
        // #ЗАЧЕМ: Heavy Rock-Blues — принудительно берем только тяжелое блюзовое наследие.
        return axGenres.some((g: string) => HEAVY_BLUES_GENRES.includes(g));
      });
    }

    if (filteredPool.length > 0) {
      let basePool = filteredPool.filter(ax => ax.role === 'melody');
      if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role.toLowerCase().includes('accomp'));
      if (basePool.length > 0) {
        if (!effectiveAnchor) {
          const firstChoice = basePool[calculateMusiNum(this.seed, 13, 0, basePool.length)];
          if (firstChoice) {
            this.sessionAnchorId = normalizeStr(firstChoice.compositionId);
            effectiveAnchor = this.sessionAnchorId;
            filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
            basePool = filteredPool.filter(ax => ax.role === 'melody' || ax.role.toLowerCase().includes('accomp'));
          }
        }
        if (basePool.length > 0) {
          const maxDonorBars = Math.max(4, ...basePool.map(ax => (ax.barOffset || 0) + (ax.bars || 4)));
          const tension = dna.tensionMap?.[epoch] ?? 0.5;
          const targetOffset = this.getMosaicIndex(epoch, 0, maxDonorBars, tension);
          const sameOffsetPool = basePool.filter(ax => (ax.barOffset || 0) === targetOffset);
          const freshLicks = sameOffsetPool.filter(ax => !this.lickHistory.includes(ax.id));
          let selected = null;
          if (freshLicks.length > 0) {
            selected = freshLicks[this.random.nextInt(freshLicks.length)];
          } else if (sameOffsetPool.length > 0) {
            selected = sameOffsetPool[this.random.nextInt(sameOffsetPool.length)];
          } else {
            const anyFresh = basePool.filter(ax => !this.lickHistory.includes(ax.id));
            selected = anyFresh.length > 0 ? anyFresh[this.random.nextInt(anyFresh.length)] : basePool[0];
          }
          if (selected) {
            this.lickHistory.push(selected.id);
            if (this.lickHistory.length > 50) this.lickHistory.shift();
            this.currentTrackName = selected.compositionId;
            this.currentLickId = selected.id || 'DNA-Lick';
            this.currentNativeRoot = keyToMidiRoot(selected.nativeKey ?? selected.key);
            this.currentPreferredInstrument = selected.preferredInstrument || null;
            let rawPhrase = decompressCompactPhrase(selected.phrase);
            if (selected.role === 'melody') rawPhrase = mergeIdenticalNotes(rawPhrase);
            const cid = normalizeStr(selected.compositionId);
            // #ЗАЧЕМ: Sibling Sovereignty — бас и аккомпанемент только из того же трека-донора.
            const bassSibling = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
            if (bassSibling) this.currentBassAxiom = decompressCompactPhrase(bassSibling.phrase);
            const accompSiblings = poolToUse.filter(ax => (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano')) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
            this.currentAccompAxioms = accompSiblings.map(ax => ({
              phrase: decompressCompactPhrase(ax.phrase),
              role: ax.role, id: ax.id, preferredInstrument: ax.preferredInstrument
            }));
            // #ЗАЧЕМ: Drum Sovereignty — если в Наследии есть партия ударных, она всегда база.
            const drumSiblings = poolToUse.filter(ax => ax.role.toLowerCase().includes('drum') && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
            this.currentDrumAxioms = drumSiblings.map(ax => {
              const raw = ax.phrase;
              if (Array.isArray(raw) && raw.length > 0 && typeof raw[0] === 'object' && raw[0] !== null) {
                return { phrase: raw, role: ax.role };
              }
              if (Array.isArray(raw) && raw.length >= 4 && typeof raw[0] === 'number') {
                const decoded: any[] = [];
                for (let i = 0; i < raw.length; i += 4) {
                  const val = raw[i + 2];
                  // Не подменяем не-MIDI значения (< 24) на бочку 36 (иначе весь рисунок превращается в стук бочки).
                  if (typeof val === 'number' && isFinite(val) && val >= 24 && val <= 90) {
                    decoded.push({ t: raw[i], d: raw[i + 1], note: val, v: 0.92 });
                  }
                }
                return { phrase: decoded, role: ax.role };
              }
              return { phrase: decompressCompactPhrase(raw), role: ax.role };
            }).filter(ax => Array.isArray(ax.phrase) && ax.phrase.length > 0);
            const baseBars = selected.bars || 4;
            this.currentAxiomMaxTick = baseBars * TICKS_PER_BAR;
            this.currentAxiom = rawPhrase;
            this.soloistBusyUntilBar = epoch + baseBars;
            this.ensembleStatus = 'SIBLING';
            const rawBpm = Number(selected.nativeBpm ?? selected.bpm);
            return Number.isFinite(rawBpm) && rawBpm > 0 ? rawBpm : undefined;
          }
        }
      }
    }
    this.currentTrackName = 'Generative';
    this.soloistBusyUntilBar = epoch + 4;
    return undefined;
  }

  private applyMutationLogic(phrase: any[], tension: number, seed: number): any[] {
    let notes = [...phrase];
    if (this.state.lastMutationType === 'inversion') notes = invertPhrase(notes);
    else if (this.state.lastMutationType === 'retrograde') notes = retrogradePhrase(notes);
    else if (this.state.lastMutationType === 'jitter') notes = applyRhythmicJitter(notes, seed);
    if (this.state.lastMutationType === 'density_guard' && tension < 0.4) {
      notes = notes.filter((_, i) => i % 2 === 0);
    }
    return notes;
  }

  public generateBar(
    epoch: number,
    currentChord: GhostChord,
    navInfo: NavigationInfo,
    dna: SuiteDNA,
    hints: InstrumentHints
  ): any {
    const tension = dna.tensionMap?.[epoch] ?? 0.5;
    this.state.lastTension = tension;
    const isBridge = navInfo.currentPart.id.includes('BRIDGE') || navInfo.currentPart.id.includes('TRANSITION') || navInfo.currentPart.id.includes('PROLOGUE');
    this.currentTimeScale = navInfo.currentPart.instrumentRules?.melody?.timeScale || 1;

    if (navInfo.isPartTransition) {
      this.soloistBusyUntilBar = epoch;
      const shifts = [0, 2, -2, 5, 7, -5];
      this.currentTransposition = shifts[this.random.nextInt(shifts.length)];
      this.microTransposition = 0;
    }

    if (epoch % 4 === 0) {
      const mutationRand = this.random.next();
      const mutationThreshold = this.config.isImprovising ? 0.9 : 0.65;
      if (mutationRand < mutationThreshold * 0.2) {
        this.microTransposition = [-2, 0, 2, 5, -5][this.random.nextInt(5)];
        this.state.lastMutationType = 'transpose';
      }
      else if (mutationRand < mutationThreshold * 0.4) this.state.lastMutationType = 'inversion';
      else if (mutationRand < mutationThreshold * 0.6) this.state.lastMutationType = 'retrograde';
      else if (mutationRand < mutationThreshold * 0.75) this.state.lastMutationType = 'jitter';
      else if (mutationRand < mutationThreshold * 0.85) this.state.lastMutationType = 'density_guard';
      else this.state.lastMutationType = 'none';
    }

    const isSoloistFree = epoch >= this.soloistBusyUntilBar;
    if (isSoloistFree && this.soloistRestUntilBar <= epoch) {
      if (this.random.next() < 0.08) this.soloistRestUntilBar = epoch + 1;
    }
    const isSoloistResting = epoch < this.soloistRestUntilBar;

    let newBpm: number | undefined;
    if (isSoloistFree && !isSoloistResting && !isBridge) {
      newBpm = this.selectNextAxiom(navInfo, dna, epoch);
    }

    const resRoot = (this.currentNativeRoot !== null) ? this.currentNativeRoot : currentChord.rootNote;
    const resChord = { ...currentChord, rootNote: resRoot };
    const events: FractalEvent[] = [];

    const bridgeOverrides: Partial<InstrumentHints> = {};
    const actState = this.ensureSoloistAct(epoch, tension, Boolean(navInfo.isPartTransition));
    const isPreSwitchBar = epoch === actState.endBar - 1;
    if (isBridge) {
      this.applyHeavyTimbreDefaults(bridgeOverrides, tension, epoch, false, actState);
      const bridgeEvents = this.renderLiquidBridge(epoch, resChord, tension, hints);
      const bridgeAccomp = String(bridgeOverrides.accompaniment || "");
      const bridgeIsPad = bridgeAccomp.includes("pad") || bridgeAccomp.includes("synth");
      const bridgeIsOrgan = bridgeAccomp.includes("organ");
      const bridgeIsOrganSolo = this.isOrganSoloAct(actState.act);
      bridgeEvents.forEach(e => {
        if (!e.params) e.params = {};
        e.params.tension = tension;
        if (e.type === "bass") {
          e.params.drive = clamp(e.params.drive ?? 0.28, 0.18, 0.34);
        } else if (e.type === "accompaniment") {
          if (bridgeIsPad) {
            e.params.drive = bridgeIsOrganSolo ? clamp(0.24 + tension * 0.08, 0.22, 0.34) : clamp(0.18 + tension * 0.06, 0.16, 0.26);
            e.params.filterCutoff = bridgeIsOrganSolo ? 2100 : 1950;
          } else if (bridgeIsOrgan) {
            e.params.drive = clamp(0.14 + tension * 0.06, 0.12, 0.22);
            e.note = this.constrainBaritoneOctave(bridgeIsOrganSolo ? e.note - 12 : e.note);
          } else {
            e.params.drive = clamp(0.28 + tension * 0.10, 0.26, 0.40);
          }
        }
      });
      return { events: bridgeEvents, lickId: 'Liquid Bridge', trackName: this.currentTrackName, instrumentOverrides: bridgeOverrides, activeAxioms: { melody: 'Bridge Flow' } };
    }

    if (hints.drums) events.push(...this.renderHybridDrums(epoch, tension, isSoloistResting));

    const bassEvents = hints.bass ? this.renderSymbioticBass(resChord, epoch, tension, dna) : [];
    events.push(...bassEvents);

    const usedTargetLayers = new Set<string>();
    const instrumentOverrides: Partial<InstrumentHints> = {};

    // #ЗАЧЕМ: Instrument Veto — принудительно используем инструменты Наследия.
    if (this.currentPreferredInstrument && hints.melody && !isSoloistResting) {
      instrumentOverrides.melody = resolveSemanticTimbre(this.currentPreferredInstrument, tension, 'melody', this.config.genre);
    }

    let melodyEvents: FractalEvent[] = [];
    if (hints.melody && !isSoloistResting) {
      if (this.currentAxiom.length > 0 && epoch < this.soloistBusyUntilBar) {
        let activeAxiom = this.applyMutationLogic(this.currentAxiom, tension, this.seed + epoch);
        melodyEvents = this.renderMelodicSegment(epoch, resChord, dna, 'melody', activeAxiom, this.currentAxiomMaxTick, this.currentTimeScale, tension);
      }
      if (melodyEvents.length === 0) melodyEvents = this.renderGapFiller(epoch, resChord, tension);
      melodyEvents.forEach(e => e.pan = -0.15);
      events.push(...melodyEvents);
    }

    if (!isSoloistResting) {
      this.currentAccompAxioms.forEach((ax) => {
        const rawRole = ax.role.toLowerCase();
        let target: InstrumentPart | null = rawRole.includes('piano') ? 'pianoAccompaniment' : (rawRole.includes('accomp') ? 'accompaniment' : null);
        if (target && hints[target] && !usedTargetLayers.has(target)) {
          let p = this.applyMutationLogic(ax.phrase, tension, this.seed + epoch + 1);
          const rendered = this.renderHeritageAccompaniment(resChord, epoch, p, target, dna, tension);
          if (rendered.length > 0) {
            if (ax.preferredInstrument) instrumentOverrides[target] = resolveSemanticTimbre(ax.preferredInstrument, tension, target, this.config.genre);
            events.push(...rendered);
            usedTargetLayers.add(target);
          }
        }
      });

      if (hints.accompaniment && !usedTargetLayers.has('accompaniment')) {
        // #ЗАЧЕМ: Heavy Rock-Blues — пауэр-аккорды вместо джазовых синкоп.
        const adaptiveAcc = this.renderPowerChordAccompaniment(epoch, resChord, tension, melodyEvents);
        adaptiveAcc.forEach(e => e.pan = 0.1);
        events.push(...adaptiveAcc);
        usedTargetLayers.add('accompaniment');
      }
    }

    if (hints.pianoAccompaniment && !usedTargetLayers.has('pianoAccompaniment')) {
      const pResult = this.renderVirtuosoPiano(epoch, resChord, tension, melodyEvents);
      if (pResult.events.length > 0) {
        pResult.events.forEach(e => e.pan = 0.2);
        events.push(...pResult.events);
        usedTargetLayers.add('pianoAccompaniment');
      }
    }

    if (hints.harmony && !usedTargetLayers.has('harmony')) {
      const resRootPc = (((resChord.rootNote + this.currentTransposition + this.microTransposition) % 12) + 12) % 12;
      const harmonyKey = `${resRootPc}:${resChord.chordType}`;
      const isChordChange = harmonyKey !== this.lastHarmonyKey;
      const isPhraseStart = epoch % 4 === 0;
      const isSparseAccent = isSoloistResting || melodyEvents.length <= 2 || tension > 0.72;
      const shouldPlayHarmony = isChordChange || isPhraseStart || (isSparseAccent && calculateMusiNum(epoch, 13, this.seed, 10) < 7);

      if (shouldPlayHarmony) {
        this.selectHarmonyInstrument(epoch, tension, false);
        const harmonyEvents = this.renderDerivativeHarmony(
          resChord,
          epoch,
          this.activeHarmonyInstrument,
          tension,
          isChordChange,
          isPhraseStart,
          isSoloistResting
        );
        harmonyEvents.forEach(e => e.pan = 0.28);
        // Не пропускаем гитарные аккорды через rippleLongNote, чтобы сэмплы звучали целиком.
        events.push(...harmonyEvents);
        // Для Cyber Blues всегда используем электрический Telecaster без чередования с акустической Yamaha.
        instrumentOverrides.harmony = 'telecasterChords';
        this.lastHarmonyKey = harmonyKey;
        usedTargetLayers.add('harmony');
      }
    }

    if (hints.accompaniment) {
      const rightHandEvents = events.filter(e => e.type === 'accompaniment' || e.type === 'pianoAccompaniment');
      const leftHandEvents = generateLeftHandLayer({
        genre: this.config.genre,
        mood: this.mood,
        epoch,
        seed: this.seed,
        tension,
        chord: resChord,
        bassEvents,
        rightHandEvents,
        isSoloistResting,
        melodyNoteCount: melodyEvents.length,
        target: 'accompaniment',
        maxNotes: Math.max(8, Math.min(12, bassEvents.length)),
        constrainNote: (n) => this.constrainBaritoneOctave(n)
      });
      events.push(...leftHandEvents);
    }

    const barIn12 = getBluesBarIn12(epoch);
    const hasHeritageBass = this.currentBassAxiom.length > 0;
    const hasHeritageAccomp = this.currentAccompAxioms.length > 0 && usedTargetLayers.has('accompaniment');
    const isPeakUnison = (barIn12 === 8 || barIn12 === 9) && tension >= 0.62 && !hasHeritageBass && !hasHeritageAccomp;
    const isStopTime = (barIn12 === 9 && tension >= 0.62) || (barIn12 === 7 && tension > 0.78);

    if (isPeakUnison && hints.bass && hints.accompaniment) {
      const bassRoot = resChord.rootNote - 12 + this.currentTransposition + this.microTransposition;
      const accRoot = resChord.rootNote - 12 + this.currentTransposition + this.microTransposition;
      const useTritone = tension >= 0.72 && barIn12 === 9;
      const riffHits = useTritone
        ? [{ t: 0, iv: 0, d: 2.0 }, { t: 3, iv: 0, d: 1.8 }, { t: 6, iv: 6, d: 1.9 }] // кульминационный тритон b5
        : [{ t: 0, iv: 0, d: 2.1 }, { t: 3, iv: 0, d: 1.8 }, { t: 6, iv: 7, d: 2.1 }];

      // Снимаем только сгенерированные bass/accompaniment (при отсутствии аксиом Наследия).
      for (let i = events.length - 1; i >= 0; i--) {
        if (events[i].type === 'bass' || events[i].type === 'accompaniment') events.splice(i, 1);
      }

      riffHits.forEach(h => {
        events.push({
          type: 'bass',
          note: this.constrainBassOctave(bassRoot + h.iv),
          time: h.t * TICK_TO_BEAT,
          duration: h.d * TICK_TO_BEAT,
          weight: clamp(0.98 + tension * 0.08, 0.96, 1.1),
          technique: 'pick',
          dynamics: 'ff',
          phrasing: 'staccato',
          params: { attack: 0.005, release: 0.22, drive: 0.42, unisonLock: true, tritone: h.iv === 6 }
        });

        const stack = h.iv === 6 ? [0, 6] : [0, 7];
        stack.forEach(iv => {
          events.push({
            type: 'accompaniment',
            note: this.constrainBaritoneOctave(accRoot + h.iv + iv),
            time: h.t * TICK_TO_BEAT,
            duration: h.d * TICK_TO_BEAT,
            weight: clamp(0.78 + tension * 0.10, 0.74, 0.90),
            technique: 'hit',
            dynamics: 'ff',
            phrasing: 'staccato',
            params: { attack: 0.005, release: 0.22, drive: clamp(0.44 + tension * 0.12, 0.42, 0.56), unisonLock: true, tritone: h.iv === 6 }
          });
        });
      });

      // На пустых тактах дублируем рифф и в мелодию.
      if (melodyEvents.length === 0 && hints.melody && !isSoloistResting) {
        riffHits.forEach(h => {
          events.push({
            type: 'melody',
            note: this.wrapMelody(accRoot + 12 + h.iv),
            time: h.t * TICK_TO_BEAT,
            duration: h.d * TICK_TO_BEAT,
            weight: 0.88,
            technique: 'pick',
            dynamics: 'ff',
            phrasing: 'staccato',
            params: { attack: 0.005, release: 0.2, drive: 0.48, unisonLock: true, tritone: h.iv === 6 }
          });
        });
      }
    }

    events.push(...this.renderAtmosphericEvents(epoch, tension));

    this.applyHeavyTimbreDefaults(instrumentOverrides, tension, epoch, isSoloistResting, actState);

    // Драматургическая пауза перед сменой солиста: на последнем такте акта оставляем лёгкий вдох на конце такта
    let stagedEvents = isStopTime ? applyStopTimeGate(events, 2.85) : events;
    if (isPreSwitchBar) {
      stagedEvents = stagedEvents.filter(e => {
        if (String(e.type).startsWith('drum_') || e.type === 'bass') return true;
        if (e.type === 'melody' && e.time > 3.1) return false;
        return true;
      });
      // Добавляем мягкий томовый переход к выходу нового солиста
      ['drum_Sonor_Classix_Mid_Tom', 'drum_Sonor_Classix_Low_Tom'].forEach((tom, i) => {
        stagedEvents.push({
          type: tom as any, note: i === 0 ? 45 : 41, time: 3.0 + i * 0.5, duration: 0.45,
          weight: 0.78 + i * 0.08, technique: 'hit', pan: i === 0 ? -0.35 : 0.35, params: { isHeavyRock: true }
        });
      });
    }

    const finalEvents = stagedEvents;
    const accompStr = String(instrumentOverrides.accompaniment || '');
    const isPadAccomp = accompStr.includes('pad') || accompStr.includes('synth');
    const isOrganAccomp = accompStr.includes('organ');
    const isOrganSolo = this.isOrganSoloAct(actState.act);
    const isCleanSolo = this.isCleanSoloAct(actState.act);
    const melWeightScale = ACT_MELODY_WEIGHT_SCALE[actState.act];

    // Убираем двойные ноты на одном тике, когда играет чистый орган или cs80 (без гитарных дабл-стопов!)
    const seenMelSlots = new Set<number>();
    const shapedEvents: FractalEvent[] = [];

    finalEvents.forEach(e => {
      if (!e.params) e.params = {};
      e.params.tension = tension;

      if (e.type === 'pianoAccompaniment') {
        e.params.drive = 0.14;
        if (isCleanSolo) {
          // На чистых и органных актах приглушаем дополнительный Rhodes, чтобы солист дышал
          e.weight = Math.min(e.weight || 0.5, 0.36);
        }
      } else if (e.type === 'accompaniment') {
        if (isPadAccomp) {
          // Тёплый мягкий пэд без жёсткого перегруза под акустику, Telecaster, орган и cs80
          e.params.drive = isOrganSolo
            ? clamp(0.24 + tension * 0.08, 0.22, 0.34)
            : clamp(0.18 + tension * 0.06, 0.16, 0.28);
          e.params.filterCutoff = isOrganSolo ? 2100 : 1950;
          e.weight = Math.min(e.weight || 0.68, isOrganSolo ? 0.64 : 0.58);
          e.note = this.constrainBaritoneOctave(e.note);
        } else if (isOrganAccomp) {
          // Чистый/тёплый орган в нижнем регистре (на октаву ниже соло)
          e.params.drive = isOrganSolo ? clamp(0.16 + tension * 0.06, 0.14, 0.24) : clamp(0.12 + tension * 0.06, 0.10, 0.18);
          e.note = this.constrainBaritoneOctave(isOrganSolo ? e.note - 12 : e.note);
          if (e.params.hand === 'left') e.weight = Math.min(e.weight || 0.62, 0.48);
        } else {
          // Мягкий кранч в аккомпанементе (без утомляющей стены фузза)
          e.params.drive = isCleanSolo
            ? clamp(0.24 + tension * 0.10, 0.22, 0.38)
            : clamp(e.params.drive ?? 0.36, 0.28, 0.44);
          if (isCleanSolo) e.weight = Math.min(e.weight || 0.70, 0.58);
          if (e.params.hand === 'left') e.weight = Math.min(e.weight || 0.66, isCleanSolo ? 0.48 : 0.58);
        }
      } else if (e.type === 'melody') {
        const isAlvinLeeAct = actState.act === 'alvin_slow' || actState.act === 'sb_shine';
        if (isCleanSolo || isAlvinLeeAct) {
          const slot = Math.round(e.time * 8);
          if (seenMelSlots.has(slot)) return; // строгая одноголосная артикуляция на всех чистых и органных соло
          seenMelSlots.add(slot);
        }
        e.note = this.wrapActMelodyNote(e.note, actState.act);
        e.weight = clamp((e.weight || 0.8) * melWeightScale, 0.42, 1.08);
        if (actState.act === 'acoustic_solo') {
          e.phrasing = 'legato';
          e.duration = clamp(e.duration * 1.32, 0.32, 3.6);
          e.technique = 'pick' as any;
          e.params.release = 1.8;
          e.params.drive = 0; // чистые живые сэмплы Black Acoustic
        } else if (actState.act === 'tele_clean') {
          const isLong = (e.duration || 0) >= 0.50;
          e.phrasing = isLong ? 'legato' : (e.phrasing || 'staccato');
          e.duration = clamp(e.duration * 1.25, 0.28, 3.5);
          e.params.release = 1.5;
          e.params.drive = 0; // чистый живой Telecaster
        } else if (actState.act === 'cs80_lead') {
          e.duration = clamp(e.duration * 1.45, 0.45, 3.8);
          e.technique = 'pick' as any;
          e.phrasing = 'legato';
          e.params.drive = 0;
        } else if (actState.act === 'clean_shine') {
          e.duration = clamp(e.duration * 1.25, 0.35, 3.6);
          e.params.drive = 0.08;
        } else if (isAlvinLeeAct) {
          // Мягкий ES-335 кранч Алвина Ли без резкого фузза
          const isLong = (e.duration || 0) >= 0.55;
          const bHash = this.dramaturgyHash(this.seed, epoch * 17 + Math.round(e.time * 10), Math.round(e.note), 100);
          e.phrasing = isLong ? 'legato' : (e.phrasing || 'staccato');
          e.duration = isLong ? clamp(e.duration * 1.22, 0.45, 3.5) : clamp(e.duration, 0.16, 0.9);
          if (isLong && bHash < 84) e.technique = (bHash % 3 === 0 ? 'vb' : 'bn') as any;
          e.params.release = isLong ? 1.65 : 0.85;
          e.params.drive = actState.act === 'alvin_slow'
            ? clamp(0.32 + tension * 0.10, 0.32, 0.42)
            : clamp(0.36 + tension * 0.10, 0.36, 0.46);
          e.params.alvinSlowBurn = true;
        } else if (actState.act === 'tenor_noir') {
          e.phrasing = 'legato';
          e.duration = clamp(e.duration * 1.28, 0.42, 3.6);
          e.params.attack = 0.06;
          e.params.release = 0.65;
          e.params.drive = 0;
        } else if (actState.act === 'baritone_growl') {
          e.phrasing = 'legato';
          e.duration = clamp(e.duration * 1.20, 0.45, 3.5);
          e.params.attack = 0.08;
          e.params.release = 0.72;
          e.params.drive = 0;
        } else if (isOrganSolo) {
          e.technique = 'hit' as any;
          e.duration = clamp(e.duration * 0.96, 0.24, 2.9);
          e.params.drive = 0; // чистый drawbar-орган с Leslie
        } else {
          // sb_lead: сдержанный ламповый перегруз без усталости ушей
          e.params.drive = clamp(e.params.drive ?? 0.50, 0.42, 0.58);
        }
      } else if (e.type === 'bass') {
        e.params.drive = this.isCleanGuitarAct(actState.act) || actState.act === 'organ_jazz'
          ? clamp(e.params.drive ?? 0.18, 0.12, 0.24)
          : clamp(e.params.drive ?? 0.28, 0.20, 0.34);
      }
      shapedEvents.push(e);
    });

    // Фирменный дозированный прострел Алвина Ли для `alvin_slow` и `sb_shine` (раз в 2–4 такта и на turnaround 10–11, строго не подряд).
    if ((actState.act === 'alvin_slow' || actState.act === 'sb_shine') && !isStopTime && !isBridge) {
      const alvinBar12 = getBluesBarIn12(epoch);
      const prevBar12 = getBluesBarIn12(epoch - 1);
      const isTurnaround = alvinBar12 === 10 || alvinBar12 === 11;
      const burstChance = 36;
      const turnaroundChance = 58;
      const roll = this.dramaturgyHash(this.seed + 71, epoch, 313, 100);
      const prevRoll = this.dramaturgyHash(this.seed + 71, epoch - 1, 313, 100);
      const prevBurst = epoch > 0 && (
        ((prevBar12 === 10 || prevBar12 === 11) && prevRoll < turnaroundChance) ||
        ((epoch - 1) % 2 === 1 && prevRoll < burstChance)
      );
      const shouldBurst = !prevBurst && ((isTurnaround && roll < turnaroundChance) || (epoch % 2 === 1 && roll < burstChance));
      if (shouldBurst) {
        const es335Drive = actState.act === 'alvin_slow'
          ? clamp(0.32 + tension * 0.10, 0.32, 0.42)
          : clamp(0.36 + tension * 0.10, 0.36, 0.46);
        const filtered = shapedEvents.filter(e => e.type !== 'melody' || e.time < 2.34);
        shapedEvents.length = 0;
        shapedEvents.push(...filtered);

        const root = resChord.rootNote + 12 + this.currentTransposition;
        const isMinor = resChord.chordType === 'minor';
        const patterns = isMinor
          ? [[0, 3, 5, 6, 7], [10, 7, 6, 5, 3], [3, 5, 6, 7, 10]]
          : [[3, 4, 5, 7, 12], [9, 7, 5, 4, 7], [3, 4, 7, 9, 10]];
        const pat = patterns[this.dramaturgyHash(this.seed, epoch, 97, patterns.length)];
        const burstTimes = [2.44, 2.62, 2.80, 2.98];
        burstTimes.forEach((bt, idx) => {
          shapedEvents.push({
            type: 'melody',
            note: this.wrapActMelodyNote(root + pat[idx], actState.act === 'alvin_slow' ? 'alvin_slow' : 'sb_shine'),
            time: bt,
            duration: 0.17,
            weight: clamp((0.78 + idx * 0.04) * melWeightScale, 0.68, 0.94),
            technique: (idx === 0 ? 'hm' : 'pick') as any,
            dynamics: 'mf' as Dynamics,
            phrasing: 'legato',
            pan: -0.14,
            params: { attack: 0.006, release: 0.52, drive: es335Drive, tension, alvinSlowBurn: true, alvinBurst: true },
          });
        });
        shapedEvents.push({
          type: 'melody',
          note: this.wrapActMelodyNote(root + pat[4], actState.act === 'alvin_slow' ? 'alvin_slow' : 'sb_shine'),
          time: 3.18,
          duration: 0.78,
          weight: clamp((0.92 + tension * 0.06) * melWeightScale, 0.86, 1.04),
          technique: 'bn' as any,
          dynamics: 'f' as Dynamics,
          phrasing: 'legato',
          pan: -0.14,
          params: { attack: 0.006, release: 1.75, drive: es335Drive, tension, alvinSlowBurn: true, alvinBurstTarget: true },
        });
      }
    }

    const profileLabel = this.getRockProfile().toUpperCase();
    const actLabel = actState.act.toUpperCase();
    return {
      events: shapedEvents, tension, beautyScore: 0.5, trackName: this.currentTrackName, mutationType: this.state.lastMutationType, newBpm, instrumentOverrides,
      activeAxioms: {
        melody: isSoloistResting ? 'Breath' : `${this.currentLickId} [${actLabel}]`,
        ensemble: isPeakUnison ? `${this.ensembleStatus} [Unison${tension >= 0.72 && barIn12 === 9 ? ' b5' : ''}]` : `${this.ensembleStatus} [${profileLabel} · ${actLabel}]`,
        bass: isPeakUnison ? 'Unison Lock' : (this.currentBassAxiom.length > 0 ? 'Sibling DNA (Muff)' : `${profileLabel} Riff`)
      },
      narrative: `Cyber Blues (${profileLabel}) · Act: ${actLabel} over ${accompStr}${isPreSwitchBar ? ' → next' : ''} · ${this.currentTrackName}`
    };
  }

  private renderPowerChordAccompaniment(epoch: number, chord: GhostChord, tension: number, melodyEvents: FractalEvent[]): FractalEvent[] {
    const events: FractalEvent[] = [];
    const profile = this.getRockProfile();
    // Баритон-основа (удерживаем в D2–A#3, чтобы не размывать суб-низ баса)
    const root = chord.rootNote - 12 + this.currentTransposition + this.microTransposition;
    const barIn12 = getBluesBarIn12(epoch);
    const useTritoneAccent = (profile === 'doom' && (barIn12 === 3 || barIn12 === 6 || barIn12 === 7 || barIn12 === 9 || barIn12 === 11))
      || (tension >= 0.55 && (barIn12 === 3 || barIn12 === 7 || barIn12 === 11));
    const isSoloistBusy = melodyEvents.length > 3;

    let pattern: Array<{ t: number; d: number; mute: boolean; ivOffset: number; stack?: number[] }>;
    if (profile === 'doom') {
      // Black Sabbath sludge / heavy slab power chords с тритоном b5 на кульминациях
      pattern = isSoloistBusy
        ? [
            { t: 0, d: 3.4, mute: false, ivOffset: 0, stack: [0, 7] },
            { t: 4.5, d: 1.0, mute: true, ivOffset: 0, stack: [0, 7] },
            { t: 6, d: 3.2, mute: false, ivOffset: useTritoneAccent ? 6 : 0, stack: useTritoneAccent ? [0, 6] : [0, 7] },
            { t: 10.5, d: 1.1, mute: true, ivOffset: useTritoneAccent ? 6 : 0, stack: [0, 7] },
          ]
        : [
            { t: 0, d: 4.6, mute: false, ivOffset: 0, stack: [0, 7] },
            { t: 6, d: 4.2, mute: false, ivOffset: useTritoneAccent ? 6 : 0, stack: useTritoneAccent ? [0, 6, 12] : [0, 7, 12] },
            ...(tension >= 0.62 ? [{ t: 10.5, d: 1.2, mute: true, ivOffset: 0, stack: [0, 7] }] : []),
          ];
    } else if (profile === 'outlaw') {
      // Cyber Outlaw driving biker rock-blues chug
      pattern = isSoloistBusy
        ? [
            { t: 0, d: 2.0, mute: false, ivOffset: 0, stack: [0, 7] },
            { t: 3, d: 1.0, mute: true, ivOffset: 0, stack: [0, 7] },
            { t: 4.5, d: 1.0, mute: true, ivOffset: 0, stack: [0, 7] },
            { t: 6, d: 2.1, mute: false, ivOffset: useTritoneAccent ? 6 : 0, stack: useTritoneAccent ? [0, 6] : [0, 7] },
            { t: 9, d: 1.1, mute: true, ivOffset: 0, stack: [0, 7] },
            { t: 10.5, d: 1.0, mute: true, ivOffset: 0, stack: [0, 7] },
          ]
        : [
            { t: 0, d: 3.1, mute: false, ivOffset: 0, stack: [0, 7] },
            { t: 4.5, d: 1.1, mute: true, ivOffset: 0, stack: [0, 7] },
            { t: 6, d: 2.6, mute: false, ivOffset: useTritoneAccent ? 6 : 0, stack: useTritoneAccent ? [0, 6, 12] : [0, 7, 12] },
            { t: 9, d: 1.9, mute: true, ivOffset: 0, stack: [0, 7] },
          ];
    } else {
      // Desert stoner blues: широкое дыхание с мягкой пульсацией
      pattern = isSoloistBusy
        ? [
            { t: 0, d: 3.6, mute: false, ivOffset: 0, stack: [0, 7] },
            { t: 6, d: 2.8, mute: false, ivOffset: 0, stack: [0, 7] },
            { t: 9.5, d: 1.5, mute: true, ivOffset: 0, stack: [0, 7] },
          ]
        : [
            { t: 0, d: 4.8, mute: false, ivOffset: 0, stack: [0, 7] },
            { t: 6, d: 4.6, mute: false, ivOffset: useTritoneAccent ? 6 : 0, stack: [0, 7] },
          ];
    }

    const driveBase = profile === 'doom' ? 0.84 : (profile === 'outlaw' ? 0.80 : 0.72);
    pattern.forEach(step => {
      const intervals = step.stack ?? (step.ivOffset === 6 ? [0, 6, 12] : [0, 7, 12]);
      const isTritone = step.ivOffset === 6;
      intervals.forEach(interval => {
        events.push({
          type: 'accompaniment',
          note: this.constrainBaritoneOctave(root + interval),
          time: step.t * TICK_TO_BEAT,
          duration: step.d * TICK_TO_BEAT,
          weight: clamp((step.mute ? 0.66 : 0.86) + tension * 0.12, 0.64, 0.96),
          technique: 'hit',
          dynamics: step.mute ? 'mf' : 'f',
          phrasing: step.mute ? 'staccato' : 'legato',
          params: {
            attack: step.mute ? 0.003 : 0.005,
            release: step.mute ? 0.14 : (profile === 'doom' ? 0.36 : 0.28),
            drive: clamp(driveBase + tension * 0.10, 0.85, 1.0),
            tritone: isTritone,
            isPowerChord: true
          }
        });
      });
    });
    return events;
  }

  private renderGapFiller(epoch: number, chord: GhostChord, tension: number): FractalEvent[] {
    const events: FractalEvent[] = [];
    const root = chord.rootNote + 12;
    // #ЗАЧЕМ: Блюзовая пентатоника с малой септимой и "блюзовой" терцией.
    const scale = [0, 3, 5, 6, 7, 10];
    const noteCount = calculateMusiNum(epoch, 3, this.seed, 3) + 1;
    const ticks = [0, 3, 6, 9].sort(() => this.random.next() - 0.5).slice(0, noteCount);
    ticks.forEach(t => {
      const degIdx = calculateMusiNum(epoch + t, 11, this.seed, scale.length);
      const rawNote = root + scale[degIdx] + this.currentTransposition + this.microTransposition;
      // #ЗАЧЕМ: Приоритет бендам на "золотых" долях — фазз должен "выть".
      const tech: Technique = tension > 0.4 ? 'bn' : 'pick';
      events.push({
        type: 'melody',
        note: this.wrapMelody(rawNote),
        time: t * TICK_TO_BEAT,
        duration: 2.2 * TICK_TO_BEAT,
        weight: 0.75 + (tension * 0.15),
        technique: tech as any,
        dynamics: 'mf',
        phrasing: 'legato'
      });
    });
    return events;
  }

  private renderHybridDrums(epoch: number, tension: number, isSoloistResting: boolean): FractalEvent[] {
    const events: FractalEvent[] = [];

    const classifyDrum = (type: string): 'kick' | 'snare' | 'hat' | 'ride' | 'crash' | 'tom' | 'perc' | 'other' => {
      const t = type.toLowerCase();
      if (t.includes('kick')) return 'kick';
      if (t.includes('snare')) return 'snare';
      if (t.includes('hat') || t.includes('hh')) return 'hat';
      if (t.includes('ride') || t.includes('bell')) return 'ride';
      if (t.includes('crash')) return 'crash';
      if (t.includes('tom')) return 'tom';
      if (t.includes('perc') || t.includes('tube')) return 'perc';
      return 'other';
    };

    const categories = new Set<string>();

    // 1. База из Наследия: берём валидные GM-удары и отбрасываем повреждённые бочка-спам аксиомы.
    if (this.currentDrumAxioms.length > 0) {
      const totalBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
      const startEpoch = this.soloistBusyUntilBar - totalBars;
      const mosaicBar = this.getMosaicIndex(epoch, startEpoch, totalBars, tension);
      const barOffset = mosaicBar * TICKS_PER_BAR;

      const heritageDrumEvents: FractalEvent[] = [];
      const heritageCategories = new Set<string>();
      let heritageKickCount = 0;
      let heritageNonKickCount = 0;
      const kickTimesInBar: number[] = [];

      this.currentDrumAxioms.forEach(ax => {
        const barHits = (ax.phrase || []).filter((n: any) => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR);
        barHits.forEach((n: any) => {
          const explicitType = typeof n.type === 'string' && n.type.startsWith('drum_') ? n.type : null;
          const rawPitch = n.note ?? n.midi;
          const midi = rawPitch !== undefined && rawPitch !== null ? Number(rawPitch) : NaN;
          if (!explicitType && (!isFinite(midi) || midi < 24 || midi > 90)) return;

          const rawType = explicitType
            ? explicitType
            : (midi === 35 || midi === 36 ? 'drum_kick_reso'
              : (midi === 38 || midi === 40 ? 'drum_snare'
                : (midi === 46 ? 'drum_open_hh_top2'
                  : (midi === 49 || midi === 57 ? 'drum_crash2'
                    : (midi === 51 || midi === 59 ? 'drum_ride_wetter'
                      : (midi === 53 ? 'drum_cymbal_bell2'
                        : (midi === 41 || midi === 43 ? 'drum_Sonor_Classix_Low_Tom'
                          : (midi === 45 || midi === 47 ? 'drum_Sonor_Classix_Mid_Tom'
                            : (midi === 48 || midi === 50 ? 'drum_Sonor_Classix_High_Tom'
                              : 'drum_25693__walter_odington__hackney-hat-1')))))))));

          const hitTime = (n.t - barOffset) * TICK_TO_BEAT;
          const cat = classifyDrum(rawType);
          if (cat === 'kick') {
            if (kickTimesInBar.some(t => Math.abs(t - hitTime) < 0.15)) return;
            kickTimesInBar.push(hitTime);
            heritageKickCount++;
          } else {
            heritageNonKickCount++;
          }

          heritageCategories.add(cat);
          heritageDrumEvents.push({
            type: rawType as any,
            note: isFinite(midi) ? midi : 38,
            time: hitTime,
            duration: Math.max(0.1, (n.d || 0.3) * TICK_TO_BEAT),
            weight: clamp(Number(n.v ?? n.vel ?? 0.9), 0.3, 1.25),
            technique: 'hit',
            dynamics: tension > 0.65 ? 'ff' : 'f',
            phrasing: 'staccato'
          });
        });
      });

      const isCorruptedKickOnly = (heritageKickCount >= 5 && heritageNonKickCount === 0) || heritageKickCount > 8;
      if (!isCorruptedKickOnly && heritageDrumEvents.length > 0) {
        events.push(...heritageDrumEvents);
        heritageCategories.forEach(c => categories.add(c));
      }
    }

    const hasKick = categories.has('kick');
    const hasSnare = categories.has('snare');
    const hasCymbalGroove = categories.has('hat') || categories.has('ride');
    const hasPerc = categories.has('perc');
    const profile = this.getRockProfile();
    const isHalfTimeStomp = profile === 'doom' || (profile === 'desert' && tension >= 0.72) || tension >= 0.78;
    const useRideGroove = profile === 'desert' || tension >= 0.60 || (epoch % 8 >= 4);

    const heavyParams = { isHeavyRock: true };
    // 2. Мощная рок-кухня (Bonham / Bill Ward): жирная бочка с реверберацией, резкий малый, шипящий хэт/рэйд.
    if (!hasKick) {
      if (isHalfTimeStomp) {
        [0, 4.5, 7.5].forEach((t, i) => events.push({
          type: (i === 0 ? 'drum_kick_reverb' : 'drum_kick_reso') as any, note: 36, time: t * TICK_TO_BEAT, duration: 0.14,
          weight: i === 0 ? 1.32 : 1.12, technique: 'hit', dynamics: 'ff', phrasing: 'staccato', params: heavyParams
        }));
      } else if (profile === 'outlaw') {
        [0, 4.5, 6, 10.5].forEach((t, i) => events.push({
          type: (i === 0 ? 'drum_kick_reverb' : 'drum_kick_reso') as any, note: 36, time: t * TICK_TO_BEAT, duration: 0.12,
          weight: i === 0 ? 1.32 : (t === 6 ? 1.18 : 1.04), technique: 'hit', dynamics: 'ff', phrasing: 'staccato', params: heavyParams
        }));
      } else {
        [0, 4.5, 7.5].forEach((t, i) => events.push({
          type: (i === 0 ? 'drum_kick_reverb' : 'drum_kick_reso') as any, note: 36, time: t * TICK_TO_BEAT, duration: 0.12,
          weight: i === 0 ? 1.28 : 1.08, technique: 'hit', dynamics: 'ff', phrasing: 'staccato', params: heavyParams
        }));
      }
    }

    if (!hasSnare) {
      // Держим драйвовый рок-бэкбит 3 и 9, чтобы даже на тяжёлых тактах ритм бил в грудь, а не засыпал.
      const snareTicks = (isHalfTimeStomp && epoch % 4 === 0 && tension < 0.65) ? [6] : [3, 9];
      snareTicks.forEach(t => events.push({
        type: 'drum_snare', note: 38, time: t * TICK_TO_BEAT, duration: 0.14,
        weight: 1.32, technique: 'hit', dynamics: 'ff', phrasing: 'staccato', params: heavyParams
      }));
      if (epoch % 2 === 1 || profile === 'outlaw') {
        events.push({
          type: 'drum_snare_off' as any, note: 38, time: (snareTicks.length === 1 ? 10.5 : 7.5) * TICK_TO_BEAT, duration: 0.09,
          weight: 0.62, technique: 'hit', dynamics: 'mf', phrasing: 'staccato', params: heavyParams
        });
      }
    }

    if (!hasCymbalGroove) {
      [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].forEach(t => {
        const isCrash = (t === 0 && (epoch % 2 === 0 || tension > 0.65));
        const isOpenHat = !useRideGroove && (t === 3 || t === 9 || t === 10.5);
        const isBell = useRideGroove && (t === 0 || t === 6) && tension >= 0.60;
        const sample = isCrash
          ? 'drum_crash2'
          : (isBell
            ? 'drum_cymbal_bell2'
            : (useRideGroove
              ? 'drum_ride_wetter'
              : (isOpenHat ? 'drum_open_hh_top2' : 'drum_25693__walter_odington__hackney-hat-1')));
        events.push({
          type: sample as any,
          note: isCrash ? 49 : (isBell ? 53 : (useRideGroove ? 51 : (isOpenHat ? 46 : 42))),
          time: t * TICK_TO_BEAT,
          duration: isCrash ? 1.8 : (useRideGroove ? 0.6 : (isOpenHat ? 0.35 : 0.12)),
          weight: isCrash ? 0.96 : (isBell ? 0.68 : (isOpenHat ? 0.68 : (t % 3 === 0 ? 0.66 : 0.48))),
          technique: 'hit',
          params: heavyParams
        });
      });
    } else if (!categories.has('crash') && (epoch % 4 === 0 || tension > 0.72)) {
      events.push({ type: 'drum_crash2', note: 49, time: 0, duration: 1.5, weight: 0.74, technique: 'hit' });
    }

    // Декоративный стерео-слой перкуссии (если в аксиоме нет своей перкуссии)
    if (!hasPerc) {
      const percPool = ['drum_perc-001', 'drum_perc-002', 'drum_perc-005', 'drum_perc-006', 'drum_perc-009', 'drum_perc-012'];
      const slots = tension >= 0.58 ? [1.5, 4.5, 7.5, 10.5] : [4.5, 10.5];
      slots.forEach((t, i) => {
        if (calculateMusiNum(epoch + Math.floor(t), 7, this.seed + i, 10) < 6) {
          const sample = percPool[calculateMusiNum(epoch + i, 13, this.seed, percPool.length)];
          events.push({
            type: sample as any,
            note: 60,
            time: t * TICK_TO_BEAT,
            duration: 0.18,
            weight: 0.38 + (tension * 0.12),
            technique: 'hit',
            pan: i % 2 === 0 ? -0.48 : 0.48
          });
        }
      });
    }

    // Томы: аккуратный грув-акцент на нечётных тактах + полноценный филл на 4-м такте/паузе
    const isFourthBar = epoch % 4 === 3;
    if (isFourthBar || isSoloistResting) {
      const tomSequence = ['drum_Sonor_Classix_High_Tom', 'drum_Sonor_Classix_Mid_Tom', 'drum_Sonor_Classix_Low_Tom'];
      [9, 10, 11].forEach((t, i) => events.push({
        type: tomSequence[i] as any, note: 40, time: t * TICK_TO_BEAT, duration: 0.5,
        weight: (0.76 + i * 0.08), technique: 'hit', pan: -0.8 + (i * 0.8)
      }));
    } else if (!categories.has('tom') && epoch % 2 === 1) {
      events.push({
        type: 'drum_Sonor_Classix_Low_Tom' as any, note: 41, time: 7.5 * TICK_TO_BEAT, duration: 0.4,
        weight: 0.62, technique: 'hit', pan: 0.4
      });
      if (tension >= 0.62) {
        events.push({
          type: 'drum_Sonor_Classix_Mid_Tom' as any, note: 45, time: 10.5 * TICK_TO_BEAT, duration: 0.35,
          weight: 0.58, technique: 'hit', pan: -0.3
        });
      }
    }

    return events;
  }

  private renderMelodicSegment(epoch: number, chord: GhostChord, dna: SuiteDNA, type: string, phrase: any[], maxTick: number, timeScale: number, tension: number): FractalEvent[] {
    const profile = this.getRockProfile();
    const totalBarsInPhrase = Math.ceil((maxTick * timeScale) / TICKS_PER_BAR);
    const startEpoch = this.soloistBusyUntilBar - totalBarsInPhrase;
    const mosaicBar = this.getMosaicIndex(epoch, startEpoch, totalBarsInPhrase, tension);
    const barOffset = mosaicBar * (TICKS_PER_BAR / timeScale);
    const barNotes = phrase.filter(n => n.t >= barOffset && n.t < barOffset + (TICKS_PER_BAR / timeScale));
    const goldenTicks = [0, 3, 6, 9];
    const leadDrive = clamp((profile === 'doom' ? 0.86 : (profile === 'outlaw' ? 0.82 : 0.74)) + tension * 0.12, 0.72, 0.96);

    const out: FractalEvent[] = [];
    barNotes.forEach((n, idx) => {
      const relativeTick = n.t - barOffset;
      const isGolden = goldenTicks.some(gt => Math.abs(relativeTick - gt) < 0.12);
      // Сохраняем плотность и кантилену аксиом Наследия (не урезаем не-golden ноты до 0.3 / 0.4)
      const weight = isGolden ? 0.96 : (barNotes.length > 5 ? 0.66 : 0.78);
      const durationScale = isGolden ? (profile === 'doom' ? 1.65 : 1.4) : 0.96;
      let tech: Technique = 'pick';
      if (n.tech === 'bn' || n.tech === 'vb') tech = 'bn';
      else if (n.tech === 'ds') tech = 'ds';
      else if (n.tech === 'sl') tech = 'sl';
      else if (isGolden && tension >= 0.55) tech = 'bn';

      const rawNote = chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition + this.microTransposition;
      const mainNote = this.wrapMelody(rawNote);
      const eventTime = relativeTick * TICK_TO_BEAT * timeScale;
      const eventDur = clamp((n.d * TICK_TO_BEAT * timeScale) * durationScale, 0.22, 3.8);

      out.push({
        type: type as any,
        note: mainNote,
        time: eventTime,
        duration: eventDur,
        weight,
        technique: tech as any,
        dynamics: isGolden ? 'ff' : 'f',
        phrasing: n.phrasing || 'legato',
        params: {
          attack: n.params?.attack ?? 0.005,
          release: n.params?.release ?? (profile === 'doom' ? 1.4 : 0.95),
          drive: leadDrive
        }
      });

      // На редких тяжёлых акцентах doom/outlaw добавляем квинтовый дабл-стоп (визитная карточка Iommi/Sabbath)
      if (isGolden && idx === 0 && barNotes.length <= 2 && tension >= 0.58 && (profile === 'doom' || profile === 'outlaw')) {
        const useTritone = profile === 'doom' && getBluesBarIn12(epoch) % 4 === 3;
        out.push({
          type: type as any,
          note: this.wrapMelody(mainNote + (useTritone ? 6 : 7)),
          time: eventTime,
          duration: eventDur * 0.9,
          weight: clamp(weight * 0.72, 0.54, 0.74),
          technique: 'ds' as any,
          dynamics: 'f',
          phrasing: 'legato',
          params: { attack: 0.006, release: 1.1, drive: leadDrive, tritone: useTritone }
        });
      }
    });
    return out;
  }

  private renderSymbioticBass(chord: GhostChord, epoch: number, tension: number, dna: SuiteDNA): FractalEvent[] {
    if (this.currentBassAxiom.length > 0) {
      const totalBars = Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR);
      const startEpoch = this.soloistBusyUntilBar - totalBars;
      const mosaicBar = this.getMosaicIndex(epoch, startEpoch, totalBars, tension);
      const barOffset = mosaicBar * TICKS_PER_BAR;
      let notes = this.currentBassAxiom.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR);
      notes = this.applyMutationLogic(notes, tension, this.seed + epoch);
      const heritageDrive = clamp((this.getRockProfile() === 'doom' ? 0.80 : 0.72) + tension * 0.12, 0.70, 0.92);
      return notes.map(n => ({
        type: 'bass',
        note: this.constrainBassOctave(chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition + this.microTransposition),
        time: (n.t - barOffset) * TICK_TO_BEAT,
        duration: Math.max(0.35, n.d * TICK_TO_BEAT),
        weight: 0.94,
        technique: 'pick',
        params: { drive: heritageDrive }
      }));
    }
    return this.renderHeavyRiffBass(chord, epoch, tension);
  }

  private renderHeavyRiffBass(chord: GhostChord, epoch: number, tension: number): FractalEvent[] {
    const profile = this.getRockProfile();
    const root = chord.rootNote - 12 + this.currentTransposition + this.microTransposition;
    const barInRiff = epoch % 4;
    let riff: Array<Array<{ t: number; iv: number; d: number }>>;

    if (profile === 'doom') {
      // Black Sabbath / Geezer Butler: тяжелые тритоновые ходы и хроматический сполз
      riff = [
        [{ t: 0, iv: 0, d: 3.8 }, { t: 4.5, iv: 6, d: 1.3 }, { t: 6, iv: 7, d: 3.4 }, { t: 10.5, iv: 0, d: 1.3 }],
        [{ t: 0, iv: 0, d: 2.8 }, { t: 3, iv: 3, d: 2.4 }, { t: 6, iv: 6, d: 2.2 }, { t: 9, iv: 5, d: 2.6 }],
        [{ t: 0, iv: 0, d: 3.2 }, { t: 4.5, iv: 10, d: 1.3 }, { t: 6, iv: 7, d: 2.8 }, { t: 9, iv: 6, d: 2.5 }],
        [{ t: 0, iv: 7, d: 2.6 }, { t: 3, iv: 6, d: 2.4 }, { t: 6, iv: 5, d: 2.4 }, { t: 9, iv: 3, d: 2.6 }],
      ];
    } else if (profile === 'outlaw') {
      // Cyber Outlaw biker rock-blues stomp
      riff = [
        [{ t: 0, iv: 0, d: 2.2 }, { t: 3, iv: 0, d: 1.2 }, { t: 4.5, iv: 7, d: 1.2 }, { t: 6, iv: 10, d: 2.2 }, { t: 9, iv: 7, d: 2.2 }],
        [{ t: 0, iv: 0, d: 2.2 }, { t: 3, iv: 3, d: 1.8 }, { t: 6, iv: 4, d: 2.2 }, { t: 9, iv: 7, d: 2.2 }],
        [{ t: 0, iv: 7, d: 2.0 }, { t: 3, iv: 5, d: 2.0 }, { t: 6, iv: 3, d: 1.8 }, { t: 9, iv: 0, d: 2.4 }],
        [{ t: 0, iv: 0, d: 2.0 }, { t: 3, iv: 6, d: 1.6 }, { t: 6, iv: 7, d: 2.2 }, { t: 9, iv: 10, d: 2.2 }],
      ];
    } else {
      // Desert stoner blues-rock rolling octave/5th groove
      riff = [
        [{ t: 0, iv: 0, d: 3.4 }, { t: 4.5, iv: 7, d: 1.4 }, { t: 6, iv: 10, d: 3.0 }, { t: 9.5, iv: 7, d: 1.8 }],
        [{ t: 0, iv: 0, d: 3.2 }, { t: 4.5, iv: 3, d: 1.4 }, { t: 6, iv: 7, d: 3.0 }, { t: 10.5, iv: 0, d: 1.2 }],
        [{ t: 0, iv: 7, d: 3.0 }, { t: 4.5, iv: 5, d: 1.5 }, { t: 6, iv: 3, d: 2.8 }, { t: 9, iv: 0, d: 2.4 }],
        [{ t: 0, iv: 0, d: 3.0 }, { t: 4.5, iv: 0, d: 1.2 }, { t: 6, iv: 3, d: 2.4 }, { t: 9, iv: 5, d: 2.4 }],
      ];
    }

    const bassDrive = clamp((profile === 'doom' ? 0.82 : (profile === 'outlaw' ? 0.76 : 0.65)) + tension * 0.12, 0.62, 0.92);
    return riff[barInRiff].map(p => ({
      type: 'bass',
      note: this.constrainBassOctave(root + p.iv),
      time: p.t * TICK_TO_BEAT,
      duration: p.d * TICK_TO_BEAT,
      weight: 0.96,
      technique: 'pick',
      params: { drive: bassDrive }
    }));
  }

  private renderHeritageAccompaniment(chord: GhostChord, epoch: number, phrase: any[], type: InstrumentPart, dna: SuiteDNA, tension: number): FractalEvent[] {
    const profile = this.getRockProfile();
    const totalBars = Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR);
    const startEpoch = this.soloistBusyUntilBar - totalBars;
    const mosaicBar = this.getMosaicIndex(epoch, startEpoch, totalBars, tension);
    const barOffset = mosaicBar * TICKS_PER_BAR;
    const barNotes = phrase.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR);
    const barIn12 = getBluesBarIn12(epoch);
    const strongTicks = [0, 3, 6, 9];
    const drive = clamp((profile === 'doom' ? 0.85 : (profile === 'outlaw' ? 0.80 : 0.72)) + tension * 0.10, 0.70, 0.94);

    const events: FractalEvent[] = [];
    barNotes.forEach(n => {
      const relTick = n.t - barOffset;
      const rawNote = chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0) + this.currentTransposition;
      const isStrong = strongTicks.some(gt => Math.abs(relTick - gt) < 0.15);
      const baseNote = type === 'pianoAccompaniment'
        ? this.wrapMelody(rawNote)
        : this.constrainBaritoneOctave(rawNote - 12);
      const time = relTick * TICK_TO_BEAT;
      const duration = Math.min(Math.max(n.d, 1.0), 5.2) * TICK_TO_BEAT;
      const release = isStrong ? (profile === 'doom' ? 0.85 : 0.55) : 0.28;

      events.push({
        type,
        note: baseNote,
        time,
        duration,
        weight: isStrong ? 0.84 : 0.72,
        technique: 'hit',
        dynamics: isStrong ? 'f' : 'mf',
        phrasing: isStrong ? 'legato' : 'staccato',
        params: { attack: n.params?.attack ?? 0.005, release: n.params?.release ?? Math.min(release, 0.38), drive, isPowerChord: type === 'accompaniment' }
      });

      // Превращаем одиночные ноты аккомпанемента Наследия в тяжёлые квинтовые/тритоновые пауэр-аккорды
      if (type === 'accompaniment' && isStrong && barNotes.length <= 8) {
        const useTritone = profile === 'doom' && tension >= 0.58 && (barIn12 === 3 || barIn12 === 7 || barIn12 === 11);
        events.push({
          type,
          note: this.constrainBaritoneOctave(baseNote + (useTritone ? 6 : 7)),
          time,
          duration,
          weight: isStrong ? 0.76 : 0.64,
          technique: 'hit',
          dynamics: 'f',
          phrasing: 'legato',
          params: { attack: 0.005, release: Math.min(release, 0.38), drive, tritone: useTritone, isPowerChord: true }
        });
      }
    });
    return events;
  }

  private renderVirtuosoPiano(epoch: number, chord: GhostChord, tension: number, melodyEvents: FractalEvent[]): { events: FractalEvent[], style: string } {
    const events: FractalEvent[] = [];
    const profile = this.getRockProfile();
    const root = chord.rootNote + this.currentTransposition + this.microTransposition;
    const drive = clamp((profile === 'doom' ? 0.66 : 0.72) + tension * 0.12, 0.58, 0.85);
    const barIn12 = getBluesBarIn12(epoch);
    const colorIv = (profile === 'doom' && (barIn12 === 3 || barIn12 === 9)) ? 6 : 7;

    if (melodyEvents.length <= 2) {
      // На паузах солиста хриплый Rhodes/B3 даёт весомый ответ квинтой/тритоном
      [0, 6].forEach((t, idx) => {
        events.push({
          type: 'pianoAccompaniment',
          note: this.constrainAccompanimentOctave(root + (idx === 1 ? colorIv : 0)),
          time: t * TICK_TO_BEAT,
          duration: (idx === 0 ? 3.2 : 2.6) * TICK_TO_BEAT,
          weight: clamp(0.62 + tension * 0.14, 0.58, 0.78),
          technique: 'hit' as any,
          dynamics: 'mf',
          phrasing: 'legato',
          params: { attack: 0.01, release: 0.65, drive }
        });
      });
      return { events, style: profile === 'doom' ? 'Doom Rhodes Stab' : 'Gritty B3 Answer' };
    }

    // При плотной мелодии добавляем сдержанные квинтовые акценты на 3 и 9 тиках без наслоения
    [3, 9].forEach((t, idx) => {
      events.push({
        type: 'pianoAccompaniment',
        note: this.constrainAccompanimentOctave(root + (idx === 0 ? 7 : 10)),
        time: t * TICK_TO_BEAT,
        duration: 1.8 * TICK_TO_BEAT,
        weight: clamp(0.54 + tension * 0.12, 0.50, 0.68),
        technique: 'hit' as any,
        dynamics: 'mf',
        phrasing: 'staccato',
        params: { attack: 0.008, release: 0.35, drive }
      });
    });
    return { events, style: 'Outlaw Key Stab' };
  }

  private renderLiquidBridge(epoch: number, chord: GhostChord, tension: number, hints: InstrumentHints): FractalEvent[] {
    const events: FractalEvent[] = [];
    const root = chord.rootNote + this.currentTransposition + this.microTransposition;
    const scale = [0, 2, 4, 5, 7, 9, 11];
    [0, 3, 6, 9].forEach((t, i) => events.push({
      type: 'bass',
      note: this.constrainBassOctave(root - 12 + scale[i % scale.length]),
      time: t * TICK_TO_BEAT,
      duration: 3.0 * TICK_TO_BEAT,
      weight: 0.7,
      technique: 'pick',
      params: { drive: 0.5 }
    }));
    events.push({
      type: 'accompaniment',
      note: this.constrainAccompanimentOctave(root + 12),
      time: 0,
      duration: 4.0,
      weight: 0.4,
      technique: 'hit',
      params: { drive: 0.6 }
    });
    return events;
  }

  private renderDerivativeHarmony(
    currentChord: GhostChord,
    epoch: number,
    timbre: 'violin' | 'guitarChords',
    tension: number = 0.5,
    isChordChange: boolean = false,
    isPhraseStart: boolean = false,
    isSoloistResting: boolean = false
  ): FractalEvent[] {
    const rootMidi = currentChord.rootNote + this.currentTransposition + this.microTransposition;
    const normalizedPc = ((rootMidi % 12) + 12) % 12;
    const note = this.constrainAccompanimentOctave(rootMidi + 12);
    const chordName = MIDI_NOTE_NAMES[normalizedPc] + (currentChord.chordType === 'minor' ? 'm' : '');
    const events: FractalEvent[] = [{
      type: 'harmony',
      note,
      time: 0,
      duration: 3.6,
      weight: clamp((isChordChange || isPhraseStart ? 0.68 : 0.60) + tension * 0.12, 0.58, 0.80),
      technique: 'hit',
      chordName,
      params: { attack: 0.008 }
    }];

    // На паузах солиста или на кульминациях добавляем ответный электрический аккорд на 3-ю долю.
    if ((isSoloistResting || tension > 0.78) && epoch % 2 === 1) {
      events.push({
        type: 'harmony',
        note,
        time: 2.0,
        duration: 1.8,
        weight: clamp(0.56 + tension * 0.1, 0.55, 0.68),
        technique: 'hit',
        chordName,
        params: { attack: 0.008 }
      });
    }

    return events;
  }

  private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
    const events: FractalEvent[] = [];
    // #ЗАЧЕМ: ПЛАН №4401. Добавление атмосферных слоев в рок-блюз.
    if (epoch % 4 === 0 || this.random.next() < 0.25) { // регулярный + 25% шанс на SFX
        events.push({
            type: 'sfx' as any,
            note: 60,
            time: this.random.next() * 3,
            duration: 4.0,
            weight: 0.8,
            technique: 'hit' as Technique,
            dynamics: 'p',
            phrasing: 'legato',
            params: { 
                rules: { 
                    categories: [
                        { name: 'metal', weight: 0.34 },
                        { name: 'wood', weight: 0.22 },
                        { name: 'glass', weight: 0.18 },
                        { name: 'voice', weight: 0.14 },
                        { name: 'laser', weight: 0.08 },
                        { name: 'bongo', weight: 0.04 }
                    ] 
                } 
            }
        });
    }
    if (this.random.next() < 0.08) { // минимальный блеск для тяжёлого рок-блюза
        events.push({
            type: 'sparkles' as any,
            note: 60,
            time: this.random.next() * 3.5,
            duration: 4.0,
            weight: 0.7,
            technique: 'hit' as Technique,
            dynamics: 'p',
            phrasing: 'legato'
        });
    }
    return events;
  }

  private constrainBassOctave(note: number): number { let n = note; while (n > 47) n -= 12; while (n < 31) n += 12; return n; }
  private constrainBaritoneOctave(note: number): number { let n = note; while (n > 58) n -= 12; while (n < 38) n += 12; return n; }
  private constrainAccompanimentOctave(note: number): number { let n = note; while (n > 71) n -= 12; while (n < 48) n += 12; return n; }
}
