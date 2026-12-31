/**
 * @fileOverview Declarative Genetics Manifest (`genetics-config.ts`).
 * #ЧТО: Единая декларативная таблица флагов мгновенного отката и музыкальных профилей
 *       (`GENETICS_PROFILES`) для всех 7 жанров и 3 групп настроений (`light`/`neutral`/`dark`),
 *       с поканальной калибровкой (`moodOverrides`) и нормализованным `getResolvedGeneticsProfile(genre, mood)`.
 * #ЗАЧЕМ: Сделать скрещивание, диатонические мутации, веса арбитра красоты и эволюцию от `masterpieces`
 *         полностью настраиваемыми отдельно под каждый жанр И настроение без правок в 7 «мозгах».
 * #ЭФФЕКТ: Нормированные веса (сумма `1.0`), уникальный характер каждого сочетания жанр×настроение,
 *          жёсткая защита инвариантов («один палец» для Cafe's Blues и Ambient) и 1-в-1 откат флагом.
 */

import type { Genre, Mood } from '@/types/music';

export type MoodGroup = 'light' | 'neutral' | 'dark';
export type CrossoverStrategy = 'none' | 'rhythm_contour' | 'call_response';
export type DiatonicMutationStrategy =
  | 'none'
  | 'diatonic_inversion'
  | 'octave_echo'
  | 'chord_tone_pull'
  | 'passing_tone'
  | 'gentle_jitter'
  | 'rhythmic_stretch';

export interface GeneticsFlags {
  /** Главный выключатель (kill-switch): false => 100% исходное поведение без изменений. */
  enabled: boolean;
  /** Скрещивание двух совместимых родителей («Ритм×Контур» и «Вопрос×Ответ»). */
  crossover: boolean;
  /** Диатонические безопасные мутации по активному ладу и притяжение к аккорду. */
  diatonicMutations: boolean;
  /** Турнирный музыкальный арбитр красоты по жанру и настроению. */
  beautyArbiter: boolean;
  /** Наследование характера (темп/плотность/напряжение) от лайкнутых `masterpieces`. */
  masterpieceEvolution: boolean;
  /** Строгая изоляция GeneticMemoryDecorator (учёт useHeritage, genre, mood, ignored). */
  strictHeritageIsolation: boolean;
}

export interface ArbiterWeights {
  consonance: number;
  smoothness: number;
  chordAnchor: number;
  densityFit: number;
  genreGroove: number;
  registerFit: number;
  uniqueness: number;
}

export interface MoodGeneticsAdjustment {
  /** Переопределение частот кроссовера для конкретной группы настроений. */
  crossoverWeights?: Partial<Record<CrossoverStrategy, number>>;
  /** Сдвиги весов диатонических мутаций (прибавляются к базовым, потом нормируются). */
  mutationWeights?: Partial<Record<DiatonicMutationStrategy, number>>;
  /** Дельты весов арбитра красоты (после сложения нормируются в сумму 1.0). */
  arbiterDelta?: Partial<ArbiterWeights>;
  /** Сдвиг целевой плотности мелодии (в нотах за такт). */
  densityShift?: { min?: number; max?: number };
  /** Сдвиг комфортного регистра (полутоны, в рамках Velvet Standard). */
  registerShift?: { min?: number; max?: number };
  /** Корректировка шанса наследования от `masterpieces`. */
  evolutionChanceDelta?: number;
}

export interface GenreGeneticsProfile {
  /** Совместимые жанры для скрещивания и GeneticMemoryDecorator. */
  compatibleGenres: string[];
  /** Длина удерживаемой темы-«ребёнка» в тактах (повторение с развитием вместо каши). */
  themeLengthBars: number;
  /** Веса стратегий скрещивания в турнире кандидатов. */
  crossoverWeights: Record<CrossoverStrategy, number>;
  /** Веса диатонических мутаций. */
  mutationWeights: Record<DiatonicMutationStrategy, number>;
  /** Целевой диапазон числа нот мелодии за такт. */
  targetDensity: { min: number; max: number };
  /** Комфортный MIDI-диапазон мелодии (уважает «Вельветовый Стандарт»). */
  registerBounds: { min: number; max: number };
  /** Разрешать ли блюзовые ступени (b3, b5, b7) как выразительные без штрафа за диссонанс. */
  allowBlueNotes: boolean;
  /** Предпочитать ли офф-битовые акценты (для Reggae). */
  preferOffbeat: boolean;
  /** Предпочитать ли длинное певучее дыхание (для Ambient / Psybient). */
  preferSustain: boolean;
  /** Веса музыкального арбитра красоты. */
  arbiterWeights: ArbiterWeights;
  /** Жёсткие инварианты одновременной полифонии по партиям (защита правил жанра). */
  maxSimultaneousByPart: Record<string, number>;
  /** Параметры наследования эстетики от `masterpieces`. */
  evolution: {
    chance: number;
    maxBpmDriftPct: number;
    tensionBlend: number;
    bpmRange: [number, number];
  };
  /** Калибровка частот кроссовера и весов арбитра под каждую группу настроений. */
  moodOverrides?: Partial<Record<MoodGroup, MoodGeneticsAdjustment>>;
}

export const GENETICS_STORAGE_KEY = 'AuraGroove_GeneticsFlags';

export const DEFAULT_GENETICS_FLAGS: GeneticsFlags = {
  enabled: true,
  crossover: true,
  diatonicMutations: true,
  beautyArbiter: true,
  masterpieceEvolution: true,
  strictHeritageIsolation: true,
};

export const MOOD_TO_GROUP: Record<string, MoodGroup> = {
  epic: 'light',
  joyful: 'light',
  enthusiastic: 'light',
  dreamy: 'neutral',
  contemplative: 'neutral',
  calm: 'neutral',
  melancholic: 'dark',
  dark: 'dark',
  anxious: 'dark',
  gloomy: 'dark',
};

export const SCALE_TEMPLATES_BY_MOOD_GROUP: Record<MoodGroup, number[]> = {
  light: [0, 2, 4, 5, 7, 9, 11],     // Ionian / Major
  neutral: [0, 2, 3, 5, 7, 9, 10],   // Dorian
  dark: [0, 2, 3, 5, 7, 8, 10],      // Aeolian / Natural Minor
};

export const GENETICS_PROFILES: Record<string, GenreGeneticsProfile> = {
  ambient: {
    compatibleGenres: ['ambient', 'downtempo', 'psybient', 'ballad'],
    themeLengthBars: 8,
    crossoverWeights: { none: 0.42, rhythm_contour: 0.24, call_response: 0.34 },
    mutationWeights: {
      none: 0.22,
      diatonic_inversion: 0.14,
      octave_echo: 0.22,
      chord_tone_pull: 0.16,
      passing_tone: 0.06,
      gentle_jitter: 0.04,
      rhythmic_stretch: 0.16,
    },
    targetDensity: { min: 1, max: 4 },
    registerBounds: { min: 55, max: 71 },
    allowBlueNotes: false,
    preferOffbeat: false,
    preferSustain: true,
    arbiterWeights: {
      consonance: 0.28,
      smoothness: 0.24,
      chordAnchor: 0.16,
      densityFit: 0.12,
      genreGroove: 0.10,
      registerFit: 0.05,
      uniqueness: 0.05,
    },
    // Инвариант Ambient: пэды и Rhodes строго «одним пальцем» в обеих руках, без наслоения аккордов.
    maxSimultaneousByPart: { accompaniment: 1, pianoAccompaniment: 1 },
    evolution: { chance: 0.45, maxBpmDriftPct: 0.12, tensionBlend: 0.35, bpmRange: [52, 84] },
    moodOverrides: {
      light: {
        crossoverWeights: { none: 0.32, rhythm_contour: 0.28, call_response: 0.40 },
        mutationWeights: { octave_echo: 0.28, passing_tone: 0.14, rhythmic_stretch: 0.12 },
        arbiterDelta: { uniqueness: 0.04, genreGroove: 0.02, consonance: -0.04, smoothness: -0.02 },
        registerShift: { min: 2, max: 2 },
        evolutionChanceDelta: 0.08,
      },
      neutral: {
        crossoverWeights: { none: 0.44, rhythm_contour: 0.24, call_response: 0.32 },
        arbiterDelta: { smoothness: 0.03, consonance: 0.01, uniqueness: -0.02, densityFit: -0.02 },
      },
      dark: {
        crossoverWeights: { none: 0.50, rhythm_contour: 0.28, call_response: 0.22 },
        mutationWeights: { chord_tone_pull: 0.26, rhythmic_stretch: 0.22, passing_tone: 0.02, gentle_jitter: 0.02 },
        arbiterDelta: { consonance: 0.05, chordAnchor: 0.04, uniqueness: -0.03, densityFit: -0.03, genreGroove: -0.03 },
        densityShift: { max: -1 },
        registerShift: { min: -2, max: -2 },
        evolutionChanceDelta: -0.05,
      },
    },
  },
  blues: {
    compatibleGenres: ['blues', 'blues_rock', 'jazz_blues', 'garage_blues'],
    themeLengthBars: 4,
    crossoverWeights: { none: 0.34, rhythm_contour: 0.26, call_response: 0.40 },
    mutationWeights: {
      none: 0.18,
      diatonic_inversion: 0.10,
      octave_echo: 0.12,
      chord_tone_pull: 0.26,
      passing_tone: 0.14,
      gentle_jitter: 0.10,
      rhythmic_stretch: 0.10,
    },
    targetDensity: { min: 2, max: 6 },
    registerBounds: { min: 53, max: 71 },
    allowBlueNotes: true,
    preferOffbeat: false,
    preferSustain: false,
    arbiterWeights: {
      consonance: 0.20,
      smoothness: 0.20,
      chordAnchor: 0.22,
      densityFit: 0.12,
      genreGroove: 0.12,
      registerFit: 0.06,
      uniqueness: 0.08,
    },
    // Жёсткий инвариант Cafe's Blues: игра строго «одним пальцем» на обеих руках.
    maxSimultaneousByPart: { accompaniment: 1, pianoAccompaniment: 1 },
    evolution: { chance: 0.50, maxBpmDriftPct: 0.12, tensionBlend: 0.30, bpmRange: [58, 128] },
    moodOverrides: {
      light: {
        crossoverWeights: { none: 0.24, rhythm_contour: 0.28, call_response: 0.48 },
        mutationWeights: { passing_tone: 0.22, gentle_jitter: 0.14, octave_echo: 0.16 },
        arbiterDelta: { genreGroove: 0.04, uniqueness: 0.04, smoothness: -0.04, consonance: -0.04 },
        densityShift: { max: 1 },
        evolutionChanceDelta: 0.10,
      },
      neutral: {
        crossoverWeights: { none: 0.36, rhythm_contour: 0.24, call_response: 0.40 },
        arbiterDelta: { chordAnchor: 0.03, smoothness: 0.02, uniqueness: -0.03, densityFit: -0.02 },
      },
      dark: {
        crossoverWeights: { none: 0.42, rhythm_contour: 0.24, call_response: 0.34 },
        mutationWeights: { chord_tone_pull: 0.32, rhythmic_stretch: 0.18, gentle_jitter: 0.04, passing_tone: 0.06 },
        arbiterDelta: { consonance: 0.05, smoothness: 0.04, chordAnchor: 0.02, uniqueness: -0.04, densityFit: -0.04, genreGroove: -0.03 },
        densityShift: { max: -1 },
        registerShift: { min: -2, max: -1 },
      },
    },
  },
  cyber_blues: {
    compatibleGenres: ['cyber_blues', 'blues', 'blues_rock', 'heavy_blues_rock', 'garage_blues', 'stoner_rock'],
    themeLengthBars: 4,
    crossoverWeights: { none: 0.32, rhythm_contour: 0.36, call_response: 0.32 },
    mutationWeights: {
      none: 0.15,
      diatonic_inversion: 0.15,
      octave_echo: 0.20,
      chord_tone_pull: 0.20,
      passing_tone: 0.10,
      gentle_jitter: 0.10,
      rhythmic_stretch: 0.10,
    },
    targetDensity: { min: 2, max: 8 },
    registerBounds: { min: 50, max: 72 },
    allowBlueNotes: true,
    preferOffbeat: false,
    preferSustain: false,
    arbiterWeights: {
      consonance: 0.18,
      smoothness: 0.16,
      chordAnchor: 0.20,
      densityFit: 0.14,
      genreGroove: 0.14,
      registerFit: 0.08,
      uniqueness: 0.10,
    },
    maxSimultaneousByPart: {},
    evolution: { chance: 0.50, maxBpmDriftPct: 0.15, tensionBlend: 0.35, bpmRange: [70, 140] },
    moodOverrides: {
      light: {
        crossoverWeights: { none: 0.22, rhythm_contour: 0.42, call_response: 0.36 },
        mutationWeights: { octave_echo: 0.26, passing_tone: 0.16, gentle_jitter: 0.12 },
        arbiterDelta: { genreGroove: 0.04, uniqueness: 0.04, consonance: -0.04, smoothness: -0.04 },
        registerShift: { min: 1, max: 2 },
      },
      neutral: {
        crossoverWeights: { none: 0.34, rhythm_contour: 0.36, call_response: 0.30 },
        arbiterDelta: { chordAnchor: 0.02, smoothness: 0.02, uniqueness: -0.02, densityFit: -0.02 },
      },
      dark: {
        crossoverWeights: { none: 0.40, rhythm_contour: 0.38, call_response: 0.22 },
        mutationWeights: { chord_tone_pull: 0.28, diatonic_inversion: 0.18, gentle_jitter: 0.04 },
        arbiterDelta: { consonance: 0.05, chordAnchor: 0.04, registerFit: 0.02, uniqueness: -0.04, densityFit: -0.04, genreGroove: -0.03 },
        registerShift: { min: -2, max: -2 },
      },
    },
  },
  trance: {
    compatibleGenres: ['trance', 'psybient', 'neurospace', 'psytrance', 'dark_trance'],
    themeLengthBars: 4,
    crossoverWeights: { none: 0.32, rhythm_contour: 0.42, call_response: 0.26 },
    mutationWeights: {
      none: 0.18,
      diatonic_inversion: 0.20,
      octave_echo: 0.22,
      chord_tone_pull: 0.16,
      passing_tone: 0.10,
      gentle_jitter: 0.04,
      rhythmic_stretch: 0.10,
    },
    targetDensity: { min: 3, max: 8 },
    registerBounds: { min: 57, max: 74 },
    allowBlueNotes: false,
    preferOffbeat: false,
    preferSustain: false,
    arbiterWeights: {
      consonance: 0.22,
      smoothness: 0.18,
      chordAnchor: 0.20,
      densityFit: 0.14,
      genreGroove: 0.10,
      registerFit: 0.06,
      uniqueness: 0.10,
    },
    maxSimultaneousByPart: {},
    evolution: { chance: 0.45, maxBpmDriftPct: 0.10, tensionBlend: 0.35, bpmRange: [112, 146] },
    moodOverrides: {
      light: {
        crossoverWeights: { none: 0.22, rhythm_contour: 0.48, call_response: 0.30 },
        mutationWeights: { octave_echo: 0.28, diatonic_inversion: 0.22, passing_tone: 0.14 },
        arbiterDelta: { uniqueness: 0.04, densityFit: 0.02, consonance: -0.03, smoothness: -0.03 },
        registerShift: { min: 1, max: 2 },
        evolutionChanceDelta: 0.10,
      },
      neutral: {
        crossoverWeights: { none: 0.36, rhythm_contour: 0.40, call_response: 0.24 },
        arbiterDelta: { smoothness: 0.03, consonance: 0.02, uniqueness: -0.03, genreGroove: -0.02 },
      },
      dark: {
        crossoverWeights: { none: 0.38, rhythm_contour: 0.44, call_response: 0.18 },
        mutationWeights: { chord_tone_pull: 0.28, diatonic_inversion: 0.22, gentle_jitter: 0.02, passing_tone: 0.04 },
        arbiterDelta: { consonance: 0.06, chordAnchor: 0.04, uniqueness: -0.04, densityFit: -0.04, genreGroove: -0.02 },
        registerShift: { min: -2, max: -2 },
      },
    },
  },
  psybient: {
    compatibleGenres: ['psybient', 'trance', 'downtempo', 'neurospace', 'ambient'],
    themeLengthBars: 8,
    crossoverWeights: { none: 0.38, rhythm_contour: 0.30, call_response: 0.32 },
    mutationWeights: {
      none: 0.22,
      diatonic_inversion: 0.14,
      octave_echo: 0.22,
      chord_tone_pull: 0.16,
      passing_tone: 0.06,
      gentle_jitter: 0.04,
      rhythmic_stretch: 0.16,
    },
    targetDensity: { min: 2, max: 6 },
    registerBounds: { min: 55, max: 72 },
    allowBlueNotes: false,
    preferOffbeat: false,
    preferSustain: true,
    arbiterWeights: {
      consonance: 0.26,
      smoothness: 0.22,
      chordAnchor: 0.18,
      densityFit: 0.12,
      genreGroove: 0.10,
      registerFit: 0.05,
      uniqueness: 0.07,
    },
    maxSimultaneousByPart: {},
    evolution: { chance: 0.45, maxBpmDriftPct: 0.10, tensionBlend: 0.35, bpmRange: [72, 118] },
    moodOverrides: {
      light: {
        crossoverWeights: { none: 0.28, rhythm_contour: 0.32, call_response: 0.40 },
        mutationWeights: { octave_echo: 0.26, passing_tone: 0.12, rhythmic_stretch: 0.18 },
        arbiterDelta: { uniqueness: 0.03, genreGroove: 0.03, consonance: -0.04, smoothness: -0.02 },
        registerShift: { min: 1, max: 2 },
      },
      neutral: {
        crossoverWeights: { none: 0.40, rhythm_contour: 0.28, call_response: 0.32 },
        arbiterDelta: { smoothness: 0.03, consonance: 0.02, uniqueness: -0.03, densityFit: -0.02 },
      },
      dark: {
        crossoverWeights: { none: 0.46, rhythm_contour: 0.32, call_response: 0.22 },
        mutationWeights: { chord_tone_pull: 0.28, rhythmic_stretch: 0.22, gentle_jitter: 0.02 },
        arbiterDelta: { consonance: 0.06, chordAnchor: 0.03, uniqueness: -0.03, densityFit: -0.03, genreGroove: -0.03 },
        densityShift: { max: -1 },
        registerShift: { min: -2, max: -2 },
      },
    },
  },
  foundry: {
    compatibleGenres: ['foundry', 'trance', 'psybient', 'neurospace', 'industrial', 'dark_trance', 'rock', 'stoner_rock', 'heavy_blues_rock'],
    themeLengthBars: 4,
    crossoverWeights: { none: 0.34, rhythm_contour: 0.42, call_response: 0.24 },
    mutationWeights: {
      none: 0.15,
      diatonic_inversion: 0.20,
      octave_echo: 0.25,
      chord_tone_pull: 0.16,
      passing_tone: 0.05,
      gentle_jitter: 0.04,
      rhythmic_stretch: 0.15,
    },
    targetDensity: { min: 2, max: 7 },
    registerBounds: { min: 48, max: 71 },
    allowBlueNotes: true,
    preferOffbeat: false,
    preferSustain: false,
    arbiterWeights: {
      consonance: 0.20,
      smoothness: 0.16,
      chordAnchor: 0.22,
      densityFit: 0.14,
      genreGroove: 0.12,
      registerFit: 0.08,
      uniqueness: 0.08,
    },
    maxSimultaneousByPart: {},
    evolution: { chance: 0.45, maxBpmDriftPct: 0.12, tensionBlend: 0.35, bpmRange: [88, 138] },
    moodOverrides: {
      light: {
        crossoverWeights: { none: 0.24, rhythm_contour: 0.46, call_response: 0.30 },
        mutationWeights: { octave_echo: 0.30, diatonic_inversion: 0.22 },
        arbiterDelta: { genreGroove: 0.04, uniqueness: 0.04, consonance: -0.04, smoothness: -0.04 },
        registerShift: { min: 2, max: 2 },
      },
      neutral: {
        crossoverWeights: { none: 0.36, rhythm_contour: 0.40, call_response: 0.24 },
        arbiterDelta: { chordAnchor: 0.02, smoothness: 0.02, uniqueness: -0.02, densityFit: -0.02 },
      },
      dark: {
        crossoverWeights: { none: 0.42, rhythm_contour: 0.40, call_response: 0.18 },
        mutationWeights: { chord_tone_pull: 0.28, rhythmic_stretch: 0.20, gentle_jitter: 0.02 },
        arbiterDelta: { consonance: 0.05, chordAnchor: 0.04, registerFit: 0.02, uniqueness: -0.04, densityFit: -0.04, genreGroove: -0.03 },
        registerShift: { min: -2, max: -2 },
      },
    },
  },
  reggae: {
    compatibleGenres: ['reggae', 'dub', 'roots', 'ska'],
    themeLengthBars: 4,
    crossoverWeights: { none: 0.32, rhythm_contour: 0.30, call_response: 0.38 },
    mutationWeights: {
      none: 0.18,
      diatonic_inversion: 0.14,
      octave_echo: 0.16,
      chord_tone_pull: 0.22,
      passing_tone: 0.10,
      gentle_jitter: 0.10,
      rhythmic_stretch: 0.10,
    },
    targetDensity: { min: 2, max: 6 },
    registerBounds: { min: 55, max: 71 },
    allowBlueNotes: false,
    preferOffbeat: true,
    preferSustain: false,
    arbiterWeights: {
      consonance: 0.22,
      smoothness: 0.18,
      chordAnchor: 0.18,
      densityFit: 0.12,
      genreGroove: 0.18,
      registerFit: 0.06,
      uniqueness: 0.06,
    },
    maxSimultaneousByPart: {},
    evolution: { chance: 0.45, maxBpmDriftPct: 0.10, tensionBlend: 0.30, bpmRange: [64, 102] },
    moodOverrides: {
      light: {
        crossoverWeights: { none: 0.22, rhythm_contour: 0.32, call_response: 0.46 },
        mutationWeights: { passing_tone: 0.18, gentle_jitter: 0.14, octave_echo: 0.18 },
        arbiterDelta: { genreGroove: 0.04, uniqueness: 0.03, consonance: -0.04, smoothness: -0.03 },
        densityShift: { max: 1 },
        registerShift: { min: 1, max: 2 },
      },
      neutral: {
        crossoverWeights: { none: 0.34, rhythm_contour: 0.30, call_response: 0.36 },
        arbiterDelta: { genreGroove: 0.02, smoothness: 0.02, uniqueness: -0.02, densityFit: -0.02 },
      },
      dark: {
        crossoverWeights: { none: 0.40, rhythm_contour: 0.30, call_response: 0.30 },
        mutationWeights: { chord_tone_pull: 0.30, octave_echo: 0.22, rhythmic_stretch: 0.16, gentle_jitter: 0.04 },
        arbiterDelta: { consonance: 0.05, chordAnchor: 0.03, uniqueness: -0.03, densityFit: -0.03, genreGroove: -0.02 },
        densityShift: { max: -1 },
        registerShift: { min: -2, max: -1 },
      },
    },
  },
};

function normalizeRecord<K extends string>(rec: Record<K, number>): Record<K, number> {
  const keys = Object.keys(rec) as K[];
  const clamped: Record<K, number> = {} as Record<K, number>;
  let sum = 0;
  for (const k of keys) {
    const v = Math.max(0, isFinite(rec[k]) ? rec[k] : 0);
    clamped[k] = v;
    sum += v;
  }
  if (sum <= 0) {
    const eq = 1 / Math.max(1, keys.length);
    for (const k of keys) clamped[k] = eq;
    return clamped;
  }
  for (const k of keys) clamped[k] = Number((clamped[k] / sum).toFixed(4));
  return clamped;
}

export function getMoodGroup(mood: Mood | string): MoodGroup {
  return MOOD_TO_GROUP[String(mood || '').toLowerCase()] || 'neutral';
}

export function getGeneticsProfile(genre: Genre | string): GenreGeneticsProfile {
  const key = String(genre || '').toLowerCase();
  return GENETICS_PROFILES[key] || GENETICS_PROFILES.ambient;
}

/** Возвращает профиль, откалиброванный и нормализованный одновременно под жанр И настроение. */
export function getResolvedGeneticsProfile(genre: Genre | string, mood?: Mood | string): GenreGeneticsProfile {
  const base = getGeneticsProfile(genre);
  const group = getMoodGroup(mood || '');
  const adj = base.moodOverrides?.[group];
  if (!adj) {
    return {
      ...base,
      crossoverWeights: normalizeRecord({ ...base.crossoverWeights }),
      mutationWeights: normalizeRecord({ ...base.mutationWeights }),
      arbiterWeights: normalizeRecord({ ...base.arbiterWeights }),
    };
  }

  const crossoverWeights = normalizeRecord({
    ...base.crossoverWeights,
    ...(adj.crossoverWeights || {}),
  });

  const mutationWeights = normalizeRecord({
    ...base.mutationWeights,
    ...(adj.mutationWeights || {}),
  });

  const rawArbiter: ArbiterWeights = { ...base.arbiterWeights };
  if (adj.arbiterDelta) {
    (Object.keys(adj.arbiterDelta) as (keyof ArbiterWeights)[]).forEach((k) => {
      rawArbiter[k] = Math.max(0.02, (rawArbiter[k] || 0) + (adj.arbiterDelta![k] || 0));
    });
  }
  const arbiterWeights = normalizeRecord(rawArbiter);

  const nextMinDens = Math.max(1, base.targetDensity.min + (adj.densityShift?.min || 0));
  const nextMaxDens = Math.max(nextMinDens + 1, base.targetDensity.max + (adj.densityShift?.max || 0));
  const nextMinReg = Math.max(45, base.registerBounds.min + (adj.registerShift?.min || 0));
  const nextMaxReg = Math.min(76, Math.max(nextMinReg + 8, base.registerBounds.max + (adj.registerShift?.max || 0)));

  return {
    ...base,
    crossoverWeights,
    mutationWeights,
    arbiterWeights,
    targetDensity: { min: nextMinDens, max: nextMaxDens },
    registerBounds: { min: nextMinReg, max: nextMaxReg },
    evolution: {
      ...base.evolution,
      chance: Math.max(0.1, Math.min(0.9, base.evolution.chance + (adj.evolutionChanceDelta || 0))),
    },
  };
}

export function isGenreCompatible(genre: string, candidateGenres: string | string[] | undefined, strictList?: string[]): boolean {
  const allowed = strictList || getGeneticsProfile(genre).compatibleGenres;
  const list = Array.isArray(candidateGenres) ? candidateGenres : (candidateGenres ? [candidateGenres] : []);
  if (list.length === 0) return false;
  return list.some((g) => {
    const gl = String(g || '').toLowerCase();
    return allowed.some((a) => gl === a || gl.includes(a));
  });
}

export function resolveGeneticsFlags(override?: Partial<GeneticsFlags>): GeneticsFlags {
  let stored: Partial<GeneticsFlags> = {};
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(GENETICS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') stored = parsed;
      }
    }
  } catch {
    stored = {};
  }
  return { ...DEFAULT_GENETICS_FLAGS, ...stored, ...(override || {}) };
}
