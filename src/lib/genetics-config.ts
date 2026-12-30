/**
 * @fileOverview Declarative Genetics Manifest (`genetics-config.ts`).
 * #ЧТО: Единая декларативная таблица флагов мгновенного отката и музыкальных профилей
 *       (`GENETICS_PROFILES`) для всех 7 жанров и 3 групп настроений (`light`/`neutral`/`dark`).
 * #ЗАЧЕМ: Сделать генетическое скрещивание, диатонические мутации, арбитра красоты и
 *         эволюцию от `masterpieces` полностью настраиваемыми данными без правок в 7 «мозгах» жанров
 *         и обеспечить мгновенный безопасный откат любого компонента одним флагом.
 * #ЭФФЕКТ: Ноль жёстко зашитой логики в движке, предсказуемый жанровый характер,
 *          жёсткая защита инвариантов (например, «один палец» для Cafe's Blues) и 1-в-1 откат.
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
    crossoverWeights: { none: 0.40, rhythm_contour: 0.25, call_response: 0.35 },
    mutationWeights: {
      none: 0.25,
      diatonic_inversion: 0.15,
      octave_echo: 0.20,
      chord_tone_pull: 0.15,
      passing_tone: 0.05,
      gentle_jitter: 0.05,
      rhythmic_stretch: 0.15,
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
    maxSimultaneousByPart: {},
    evolution: { chance: 0.45, maxBpmDriftPct: 0.12, tensionBlend: 0.35, bpmRange: [52, 84] },
  },
  blues: {
    compatibleGenres: ['blues', 'blues_rock', 'jazz_blues', 'garage_blues'],
    themeLengthBars: 4,
    crossoverWeights: { none: 0.35, rhythm_contour: 0.25, call_response: 0.40 },
    mutationWeights: {
      none: 0.20,
      diatonic_inversion: 0.10,
      octave_echo: 0.10,
      chord_tone_pull: 0.25,
      passing_tone: 0.15,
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
  },
  cyber_blues: {
    compatibleGenres: ['cyber_blues', 'blues', 'blues_rock', 'heavy_blues_rock', 'garage_blues', 'stoner_rock'],
    themeLengthBars: 4,
    crossoverWeights: { none: 0.35, rhythm_contour: 0.35, call_response: 0.30 },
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
  },
  trance: {
    compatibleGenres: ['trance', 'psybient', 'neurospace', 'psytrance', 'dark_trance'],
    themeLengthBars: 4,
    crossoverWeights: { none: 0.35, rhythm_contour: 0.40, call_response: 0.25 },
    mutationWeights: {
      none: 0.20,
      diatonic_inversion: 0.20,
      octave_echo: 0.20,
      chord_tone_pull: 0.15,
      passing_tone: 0.10,
      gentle_jitter: 0.05,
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
  },
  psybient: {
    compatibleGenres: ['psybient', 'trance', 'downtempo', 'neurospace', 'ambient'],
    themeLengthBars: 8,
    crossoverWeights: { none: 0.40, rhythm_contour: 0.30, call_response: 0.30 },
    mutationWeights: {
      none: 0.25,
      diatonic_inversion: 0.15,
      octave_echo: 0.20,
      chord_tone_pull: 0.15,
      passing_tone: 0.05,
      gentle_jitter: 0.05,
      rhythmic_stretch: 0.15,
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
  },
  foundry: {
    compatibleGenres: ['foundry', 'trance', 'psybient', 'neurospace', 'industrial', 'dark_trance', 'rock', 'stoner_rock', 'heavy_blues_rock'],
    themeLengthBars: 4,
    crossoverWeights: { none: 0.35, rhythm_contour: 0.40, call_response: 0.25 },
    mutationWeights: {
      none: 0.15,
      diatonic_inversion: 0.20,
      octave_echo: 0.25,
      chord_tone_pull: 0.15,
      passing_tone: 0.05,
      gentle_jitter: 0.05,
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
  },
  reggae: {
    compatibleGenres: ['reggae', 'dub', 'roots', 'ska'],
    themeLengthBars: 4,
    crossoverWeights: { none: 0.35, rhythm_contour: 0.30, call_response: 0.35 },
    mutationWeights: {
      none: 0.20,
      diatonic_inversion: 0.15,
      octave_echo: 0.15,
      chord_tone_pull: 0.20,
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
  },
};

export function getMoodGroup(mood: Mood | string): MoodGroup {
  return MOOD_TO_GROUP[String(mood || '').toLowerCase()] || 'neutral';
}

export function getGeneticsProfile(genre: Genre | string): GenreGeneticsProfile {
  const key = String(genre || '').toLowerCase();
  return GENETICS_PROFILES[key] || GENETICS_PROFILES.ambient;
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
