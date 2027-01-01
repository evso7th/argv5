/**
 * @fileOverview Ambient / Psychedelic Prog-Ambient Style Profiles V1.1
 * #ЧТО: Профили психоделического прог-эмбиента с игрой «одним пальцем» в обеих руках аккомпанемента
 *       и более плавным затуханием мелодической линии.
 * #ЗАЧЕМ: Пэды со сверхдлинным сустейном/релизом при наслоении 3–4 аккордов перегружали движок.
 * #ЭФФЕКТ: В каждом такте `accompaniment` звучит 1 чистый поющий тон пэда (корень/квинта/терция по кругу),
 *          арпеджио и пробежки `pianoAccompaniment` помечены `isOneFinger: true, hand: 'right'`,
 *          а релиз мелодии поднят до `2.8s` без жёсткого обрыва.
 */

import type { FractalEvent, GhostChord, Mood } from '@/types/music';
import type { Dynamics, Phrasing, Technique } from '@/types/fractal';
import { calculateMusiNum, TICK_TO_BEAT, TICKS_PER_BAR } from './music-theory';

export type AmbientStyleId =
  | 'shine_on_horizon'
  | 'good_earth_prog'
  | 'echoes_moon'
  | 'solar_prog'
  | 'cosmic_monolith';

export interface AmbientStyleProfile {
  id: AmbientStyleId;
  label: string;
  melodyCeiling: number;
  melodyFloor: number;
  accompKeepProb: number;
  accompBarChance: number;
  padTimbre: string;
  padWeight: number;
  arpTimbre: string;
  arpChance: number;
  arpDensity: number;
  melodyDefaultTimbre: string;
  melodyPeakTimbre: string;
  melodyAttack: number;
  melodyRelease: number;
  /** Шанс редкого «перчика» теневой ритм-гитары в слое harmony. */
  harmonySpiceChance: number;
  harmonySpiceWeight: number;
  harmonyTimbres: ('guitarChords' | 'telecasterChords' | 'yamahaChords' | 'violin')[];
  percStyle: 'horizon_bells' | 'pastoral_pulse' | 'deep_toms' | 'solar_groove' | 'monolith_poly';
  bassStyle: 'wright_drone' | 'earth_pulse' | 'moon_swell' | 'solar_glide' | 'monolith_sub';
  allowSoftHeartbeatKick: boolean;
  /** Минимальный/максимальный интервал (в тактах) между лёгким музыкальным «хулиганством». */
  mischiefCooldownMin: number;
  mischiefCooldownMax: number;
  /** «Степень озорства» 0..1 — влияет на яркость и выбор штриха. */
  mischiefPlayfulness: number;
  mutationPool: ('none' | 'jitter')[];
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const MIDI_NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const LOADED_PERC = [
  'drum_perc-001', 'drum_perc-002', 'drum_perc-005',
  'drum_perc-006', 'drum_perc-009', 'drum_perc-012',
];
const LOADED_TUBES = [
  'drum_tube-001', 'drum_tube-003', 'drum_tube-004', 'drum_tube-009',
  'drum_tube-011', 'drum_tube-014', 'drum_tube-015', 'drum_tube-016',
  'drum_tube-019', 'drum_tube-020',
];
const METAL_TUBES = [
  'drum_tube-003', 'drum_tube-009', 'drum_tube-011', 'drum_tube-016', 'drum_tube-019',
];

const AMBIENT_PROFILES: Record<AmbientStyleId, AmbientStyleProfile> = {
  shine_on_horizon: {
    id: 'shine_on_horizon',
    label: 'Shine On Horizon',
    melodyCeiling: 83, // B5 — парящие гилморовские фразы
    melodyFloor: 55,
    accompKeepProb: 0.85,
    accompBarChance: 0.96,
    padTimbre: 'synth_ambient_pad_lush',
    padWeight: 0.56,
    arpTimbre: 'ep_rhodes',
    arpChance: 0.64,
    arpDensity: 0.44,
    melodyDefaultTimbre: 'guitar_shineOn',
    melodyPeakTimbre: 'guitar_shineOn',
    melodyAttack: 0.035,
    melodyRelease: 2.6,
    harmonySpiceChance: 0.34,
    harmonySpiceWeight: 0.38,
    harmonyTimbres: ['guitarChords', 'yamahaChords', 'violin'],
    percStyle: 'horizon_bells',
    bassStyle: 'wright_drone',
    allowSoftHeartbeatKick: false,
    mischiefCooldownMin: 6,
    mischiefCooldownMax: 9,
    mischiefPlayfulness: 0.60,
    mutationPool: ['none', 'none', 'none', 'jitter'],
  },
  good_earth_prog: {
    id: 'good_earth_prog',
    label: 'Good Earth Space Prog',
    melodyCeiling: 84, // C6 — светлый пасторальный простор
    melodyFloor: 60,
    accompKeepProb: 0.88,
    accompBarChance: 0.96,
    padTimbre: 'synth_ambient_pad_lush',
    padWeight: 0.48,
    arpTimbre: 'ep_rhodes',
    arpChance: 0.72,
    arpDensity: 0.56,
    melodyDefaultTimbre: 'guitar_shineOn',
    melodyPeakTimbre: 'organ_soft_jazz',
    melodyAttack: 0.02,
    melodyRelease: 2.2,
    harmonySpiceChance: 0.38,
    harmonySpiceWeight: 0.40,
    harmonyTimbres: ['yamahaChords', 'violin', 'guitarChords'],
    percStyle: 'pastoral_pulse',
    bassStyle: 'earth_pulse',
    allowSoftHeartbeatKick: false,
    mischiefCooldownMin: 5,
    mischiefCooldownMax: 8,
    mischiefPlayfulness: 0.78,
    mutationPool: ['none', 'none', 'none', 'jitter'],
  },
  echoes_moon: {
    id: 'echoes_moon',
    label: 'Echoes of the Moon',
    melodyCeiling: 82, // Bb5 — глубокая кинематографичная певучесть
    melodyFloor: 57,
    accompKeepProb: 0.82,
    accompBarChance: 0.94,
    padTimbre: 'synth_ambient_pad_lush',
    padWeight: 0.50,
    arpTimbre: 'ep_rhodes',
    arpChance: 0.66,
    arpDensity: 0.48,
    melodyDefaultTimbre: 'guitar_shineOn',
    melodyPeakTimbre: 'guitar_muffLead',
    melodyAttack: 0.03,
    melodyRelease: 2.8,
    harmonySpiceChance: 0.32,
    harmonySpiceWeight: 0.36,
    harmonyTimbres: ['guitarChords', 'telecasterChords', 'violin'],
    percStyle: 'deep_toms',
    bassStyle: 'moon_swell',
    allowSoftHeartbeatKick: true,
    mischiefCooldownMin: 7,
    mischiefCooldownMax: 11,
    mischiefPlayfulness: 0.48,
    mutationPool: ['none', 'none', 'jitter'],
  },
  solar_prog: {
    id: 'solar_prog',
    label: 'Solar Prog',
    melodyCeiling: 84, // C6 — светлые прог-мелодии
    melodyFloor: 60,
    accompKeepProb: 0.88,
    accompBarChance: 0.96,
    padTimbre: 'organ_soft_jazz',
    padWeight: 0.46,
    arpTimbre: 'ep_rhodes',
    arpChance: 0.76,
    arpDensity: 0.62,
    melodyDefaultTimbre: 'guitar_shineOn',
    melodyPeakTimbre: 'guitar_shineOn',
    melodyAttack: 0.015,
    melodyRelease: 2.0,
    harmonySpiceChance: 0.40,
    harmonySpiceWeight: 0.40,
    harmonyTimbres: ['guitarChords', 'violin', 'yamahaChords'],
    percStyle: 'solar_groove',
    bassStyle: 'solar_glide',
    allowSoftHeartbeatKick: false,
    mischiefCooldownMin: 5,
    mischiefCooldownMax: 7,
    mischiefPlayfulness: 0.90,
    mutationPool: ['none', 'none', 'jitter'],
  },
  cosmic_monolith: {
    id: 'cosmic_monolith',
    label: 'Cosmic Monolith',
    melodyCeiling: 81, // A5 — мрачный поющий сустейн без визга
    melodyFloor: 55,
    accompKeepProb: 0.78,
    accompBarChance: 0.92,
    padTimbre: 'synth_ambient_pad_lush',
    padWeight: 0.52,
    arpTimbre: 'ep_rhodes',
    arpChance: 0.50,
    arpDensity: 0.42,
    melodyDefaultTimbre: 'guitar_muffLead',
    melodyPeakTimbre: 'guitar_shineOn',
    melodyAttack: 0.025,
    melodyRelease: 2.5,
    harmonySpiceChance: 0.30,
    harmonySpiceWeight: 0.38,
    harmonyTimbres: ['telecasterChords', 'violin', 'guitarChords'],
    percStyle: 'monolith_poly',
    bassStyle: 'monolith_sub',
    allowSoftHeartbeatKick: true,
    mischiefCooldownMin: 7,
    mischiefCooldownMax: 11,
    mischiefPlayfulness: 0.42,
    mutationPool: ['none', 'none', 'jitter'],
  },
};

export function getAmbientStyleProfile(mood: Mood | string): AmbientStyleProfile {
  const m = String(mood || 'calm').toLowerCase();
  switch (m) {
    case 'calm':
    case 'contemplative':
      return AMBIENT_PROFILES.shine_on_horizon;
    case 'dreamy':
      return AMBIENT_PROFILES.good_earth_prog;
    case 'melancholic':
    case 'gloomy':
      return AMBIENT_PROFILES.echoes_moon;
    case 'joyful':
    case 'enthusiastic':
    case 'epic':
      return AMBIENT_PROFILES.solar_prog;
    case 'dark':
    case 'anxious':
      return AMBIENT_PROFILES.cosmic_monolith;
    default:
      return AMBIENT_PROFILES.shine_on_horizon;
  }
}

export function wrapAmbientNote(midi: number, profile: AmbientStyleProfile): number {
  let v = midi;
  if (!isFinite(v) || isNaN(v)) return 64;
  while (v > profile.melodyCeiling) v -= 12;
  while (v < profile.melodyFloor) v += 12;
  return v;
}

function seededRand(seed: number, salt: number): number {
  let h = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(salt | 0, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Широкие пэды и аккорды в слое `accompaniment` (фундамент / ландшафт!).
 * НЕ в harmony — harmony остаётся только для теневой ритм-гитары.
 */
export function renderAmbientPadChords(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number
): FractalEvent[] {
  const root = chord.rootNote;
  const isMinor = chord.chordType === 'minor';
  const third = isMinor ? 3 : 4;

  // Один поющий голос пэда за такт (левая рука «одним пальцем»): чередуем корень / квинту / терцию.
  // Исключает наслоение 3–4 аккордов на пэдах со сверхдлинным сустейном и релизом.
  const intervals = [0, 7, third];
  const cycleIdx = ((epoch % intervals.length) + intervals.length) % intervals.length;
  const iv = intervals[cycleIdx];
  const wrapPad = (midi: number) => {
    let n = midi;
    while (n > 69) n -= 12;
    while (n < 48) n += 12;
    return n;
  };
  const panCycle = [0, -0.22, 0.22];

  return [
    {
      type: 'accompaniment',
      note: wrapPad(root + iv),
      time: 0,
      duration: 2.8,
      weight: clamp(profile.padWeight + tension * 0.04, 0.28, 0.50),
      technique: 'swell' as Technique,
      dynamics: 'p' as Dynamics,
      phrasing: 'legato' as Phrasing,
      pan: panCycle[cycleIdx],
      params: {
        attack: 0.35,
        release: 1.15,
        isAmbientPad: true,
        isOneFinger: true,
        hand: 'left',
        seedOffset: seededRand(seed + epoch, 11),
      },
    },
  ];
}

/**
 * Медленные текучие прог-арпеджио в `pianoAccompaniment` (Berlin School / Manfred Mann / Camel).
 */
export function renderAmbientArpeggio(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number
): FractalEvent[] {
  if (seededRand(seed + epoch, 211) > Math.min(profile.arpChance, 0.62)) return [];

  const root = chord.rootNote;
  const isMinor = chord.chordType === 'minor';
  const third = isMinor ? 3 : 4;
  // Только чистые аккордовые опоры, без хаотичных скачков.
  const chordTones = [0, 7, 12, 12 + third];
  const barIn4 = ((epoch % 4) + 4) % 4;
  // Раскладываем по ВСЕМУ такту (не сбиваем в первую долю!).
  const beatSlots = barIn4 === 2
    ? [1.5, 3.0]
    : (epoch % 2 === 0 ? [0.5, 2.0, 3.25] : [1.0, 2.25, 3.5]);

  return beatSlots.map((beat, i) => {
    const midi = root + chordTones[(i + (epoch % 2)) % chordTones.length];
    let safeMidi = midi;
    while (safeMidi > 70) safeMidi -= 12;
    while (safeMidi < 50) safeMidi += 12;
    return {
      type: 'pianoAccompaniment',
      note: safeMidi,
      time: beat,
      duration: 0.75,
      weight: clamp(0.28 + tension * 0.07, 0.24, 0.42),
      technique: 'swell' as Technique,
      dynamics: 'p' as Dynamics,
      phrasing: 'legato' as Phrasing,
      pan: i % 2 === 0 ? -0.38 : 0.38,
      params: {
        attack: 0.025,
        release: 0.75,
        isAmbientArp: true,
        isOneFinger: true,
        hand: 'right',
      },
    };
  });
}

/**
 * 4-тактовая певучая тема поверх текстур (подход Shine On You Crazy Diamond /
 * Give Me the Good Earth / Rick Wakeman): мотив → ответ → парящая кульминация → разрешение.
 */
export function renderAmbientFallbackMelody(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number
): FractalEvent[] {
  const phraseIdx = Math.floor(epoch / 4);
  const barIn4 = ((epoch % 4) + 4) % 4;
  const isMinor = chord.chordType === 'minor';

  // Единая цельная тональная основа для 4-тактовой темы (никаких рваных по-нотных скачков на ±12!).
  let baseRoot = chord.rootNote + 12;
  while (baseRoot > 72) baseRoot -= 12;
  while (baseRoot < 60) baseRoot += 12;

  const archetype = Math.floor(seededRand(seed + phraseIdx * 13, 701) * 4);
  const b3 = isMinor ? 3 : 4;
  const fifth = 7;
  const sixth = isMinor ? 9 : 9;
  const b7 = isMinor ? 10 : 11;

  type NoteStep = { b: number; iv: number; d: number; w: number; tech: Technique; dyn?: Dynamics };
  let barNotes: NoteStep[] = [];

  if (archetype === 0) {
    // 1. Gilmour Horizon (Shine On): плавная кантилена в пределах одной октавы.
    if (barIn4 === 0) {
      barNotes = [
        { b: 0.0, iv: fifth, d: 2.3, w: 0.90, tech: 'vb', dyn: 'mf' },
        { b: 2.5, iv: fifth + 2, d: 1.2, w: 0.88, tech: 'swell', dyn: 'mf' },
      ];
    } else if (barIn4 === 1) {
      barNotes = [
        { b: 0.0, iv: b3 + 12 - 12, d: 1.6, w: 0.86, tech: 'vb', dyn: 'mp' },
        { b: 1.75, iv: fifth, d: 1.9, w: 0.92, tech: 'vb', dyn: 'mf' },
      ];
    } else if (barIn4 === 2) {
      barNotes = [
        { b: 0.0, iv: 12, d: 1.9, w: 0.98, tech: 'vb', dyn: 'f' },
        { b: 2.25, iv: b7, d: 0.7, w: 0.88, tech: 'hit', dyn: 'mf' },
        { b: 3.0, iv: fifth, d: 0.9, w: 0.88, tech: 'swell', dyn: 'mf' },
      ];
    } else {
      barNotes = [
        { b: 0.0, iv: b3, d: 1.3, w: 0.84, tech: 'swell', dyn: 'mp' },
        { b: 1.5, iv: 0, d: 2.2, w: 0.88, tech: 'vb', dyn: 'mp' },
      ];
    }
  } else if (archetype === 1) {
    // 2. Wakeman Cathedral: благородная восходящая-нисходящая арка по ступеням.
    if (barIn4 === 0) {
      barNotes = [
        { b: 0.0, iv: 0, d: 1.3, w: 0.86, tech: 'swell', dyn: 'mp' },
        { b: 1.5, iv: 2, d: 0.9, w: 0.88, tech: 'hit', dyn: 'mf' },
        { b: 2.5, iv: b3, d: 1.3, w: 0.92, tech: 'vb', dyn: 'mf' },
      ];
    } else if (barIn4 === 1) {
      barNotes = [
        { b: 0.0, iv: 5, d: 1.3, w: 0.90, tech: 'hit', dyn: 'mf' },
        { b: 1.5, iv: fifth, d: 2.1, w: 0.94, tech: 'vb', dyn: 'mf' },
      ];
    } else if (barIn4 === 2) {
      barNotes = [
        { b: 0.0, iv: sixth, d: 1.1, w: 0.92, tech: 'hit', dyn: 'f' },
        { b: 1.25, iv: 12, d: 2.3, w: 0.98, tech: 'vb', dyn: 'f' },
      ];
    } else {
      barNotes = [
        { b: 0.0, iv: fifth, d: 1.3, w: 0.86, tech: 'hit', dyn: 'mp' },
        { b: 1.5, iv: b3, d: 2.2, w: 0.88, tech: 'vb', dyn: 'mp' },
      ];
    }
  } else if (archetype === 2) {
    // 3. Good Earth Lyrical: светлый перекличковый мотив «вопрос — ответ — полёт — покой».
    if (barIn4 === 0) {
      barNotes = [
        { b: 0.5, iv: b3, d: 0.7, w: 0.84, tech: 'hit', dyn: 'mp' },
        { b: 1.25, iv: 5, d: 0.75, w: 0.88, tech: 'hit', dyn: 'mf' },
        { b: 2.25, iv: fifth, d: 1.5, w: 0.92, tech: 'vb', dyn: 'mf' },
      ];
    } else if (barIn4 === 1) {
      barNotes = [
        { b: 0.5, iv: 5, d: 0.7, w: 0.84, tech: 'hit', dyn: 'mp' },
        { b: 1.25, iv: fifth, d: 0.75, w: 0.88, tech: 'hit', dyn: 'mf' },
        { b: 2.25, iv: b7, d: 1.5, w: 0.92, tech: 'vb', dyn: 'mf' },
      ];
    } else if (barIn4 === 2) {
      barNotes = [
        { b: 0.0, iv: 12, d: 1.6, w: 0.96, tech: 'vb', dyn: 'f' },
        { b: 1.75, iv: b7, d: 0.9, w: 0.90, tech: 'hit', dyn: 'mf' },
        { b: 2.75, iv: fifth, d: 1.0, w: 0.88, tech: 'swell', dyn: 'mf' },
      ];
    } else {
      barNotes = [
        { b: 0.0, iv: b3, d: 1.2, w: 0.84, tech: 'hit', dyn: 'mp' },
        { b: 1.5, iv: 2, d: 2.1, w: 0.88, tech: 'vb', dyn: 'mp' },
      ];
    }
  } else {
    // 4. Starlight Long-Line: по 2 широкие поющие ноты на такт с чистым пространством.
    if (barIn4 === 0) {
      barNotes = [
        { b: 0.0, iv: fifth, d: 2.6, w: 0.92, tech: 'vb', dyn: 'mf' },
        { b: 2.75, iv: b3, d: 1.0, w: 0.84, tech: 'swell', dyn: 'mp' },
      ];
    } else if (barIn4 === 1) {
      barNotes = [
        { b: 0.0, iv: 12, d: 2.5, w: 0.94, tech: 'vb', dyn: 'mf' },
        { b: 2.75, iv: fifth, d: 1.0, w: 0.86, tech: 'slide', dyn: 'mp' },
      ];
    } else if (barIn4 === 2) {
      barNotes = [
        { b: 0.0, iv: b3 + 12 - 12, d: 1.4, w: 0.90, tech: 'swell', dyn: 'mf' },
        { b: 1.5, iv: 12, d: 2.2, w: 0.98, tech: 'vb', dyn: 'f' },
      ];
    } else {
      barNotes = [
        { b: 0.0, iv: fifth, d: 1.2, w: 0.86, tech: 'hit', dyn: 'mp' },
        { b: 1.5, iv: 0, d: 2.2, w: 0.88, tech: 'vb', dyn: 'mp' },
      ];
    }
  }

  // Сдвигаем ВСЮ фразу целиком (никогда не ломаем контур по одной ноте!).
  const phraseMin = Math.min(...barNotes.map(n => baseRoot + n.iv));
  const phraseMax = Math.max(...barNotes.map(n => baseRoot + n.iv));
  let phraseShift = 0;
  if (phraseMin < 64) phraseShift = 12;
  else if (phraseMax > 84) phraseShift = -12;

  return barNotes.map((n) => ({
    type: 'melody',
    note: baseRoot + n.iv + phraseShift,
    time: clamp(n.b, 0, 3.65),
    duration: Math.max(0.6, n.d),
    weight: clamp(n.w * (0.95 + tension * 0.06), 0.80, 1.04),
    technique: n.tech,
    dynamics: n.dyn || (tension > 0.60 ? 'mf' : 'mp'),
    phrasing: 'legato' as Phrasing,
    params: {
      attack: Math.min(profile.melodyAttack, 0.025),
      release: Math.min(profile.melodyRelease, 2.8),
      isAmbientSingingTheme: true,
      themeArchetype: archetype,
    },
  }));
}

/**
 * Слой `harmony` — ТОЛЬКО «перчик» в виде теневой ритм-гитары (guitarChords / yamahaChords / telecasterChords)
 * и редкой скрипичной краски в melancholic. Пэды живут строго в `accompaniment`!
 */
export function renderAmbientHarmonySpice(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number
): { events: FractalEvent[]; timbre: string } | null {
  if (seededRand(seed + epoch, 353) > Math.min(profile.harmonySpiceChance, 0.28)) return null;

  let h = (Math.imul((Math.floor(epoch / 2) + 1) | 0, 374761393) + Math.imul(seed | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  const timbreIdx = ((h ^ (h >>> 16)) >>> 0) % profile.harmonyTimbres.length;
  const timbre = profile.harmonyTimbres[timbreIdx];
  const root = chord.rootNote;
  const isMinor = chord.chordType === 'minor';
  const pc = ((chord.rootNote % 12) + 12) % 12;
  const chordName = MIDI_NOTE_NAMES_SHARP[pc] + (isMinor ? 'm' : '');
  const barIn2 = ((epoch % 2) + 2) % 2;

  if (timbre === 'violin') {
    const third = isMinor ? 3 : 4;
    return {
      timbre,
      events: [
        {
          type: 'harmony',
          note: wrapAmbientNote(root + 12 + (barIn2 === 0 ? third : (epoch % 4 === 3 ? 10 : 7)), { ...profile, melodyFloor: 55, melodyCeiling: 76 }),
          time: barIn2 === 0 ? 1.0 : 1.5,
          duration: barIn2 === 0 ? 2.4 : 2.1,
          weight: clamp(profile.harmonySpiceWeight + tension * 0.08, 0.30, 0.52),
          technique: 'swell' as Technique,
          dynamics: 'p',
          phrasing: 'legato' as Phrasing,
          pan: barIn2 === 0 ? 0.36 : -0.34,
          params: { attack: 0.32, release: 1.35 },
        },
      ],
    };
  }

  // Деликатный теневой аккорд — редкий «перчик» на 3-й доле (не перебивает атаку мелодии и пэда).
  return {
    timbre,
    events: [
      {
        type: 'harmony',
        note: root + 12,
        time: barIn2 === 0 ? 2.0 : 2.5,
        duration: 1.3,
        weight: clamp(profile.harmonySpiceWeight + tension * 0.06, 0.26, 0.44),
        technique: 'hit' as Technique,
        dynamics: 'p',
        phrasing: 'legato' as Phrasing,
        chordName,
        pan: barIn2 === 0 ? 0.38 : -0.38,
        params: { attack: 0.015, release: 0.95, isGuitarSpice: true },
      },
    ],
  };
}

/**
 * Живой, дышащий бас-фундамент под пэдами (отделён от перкуссии и не давит).
 */
export function renderAmbientBass(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  constrainBass: (n: number) => number
): FractalEvent[] {
  const root = chord.rootNote - 12;
  const third = chord.chordType === 'minor' ? 3 : 4;
  const fifth = 7;
  const barIn4 = ((epoch % 4) + 4) % 4;

  let steps: { t: number; iv: number; d: number; w: number }[];
  if (profile.bassStyle === 'wright_drone') {
    steps = [
      { t: 0, iv: 0, d: 3.6, w: 0.78 },
      ...(barIn4 === 3 ? [{ t: 9, iv: fifth, d: 1.4, w: 0.60 }] : []),
    ];
  } else if (profile.bassStyle === 'earth_pulse') {
    steps = [
      { t: 0, iv: 0, d: 2.4, w: 0.80 },
      { t: 6, iv: fifth, d: 2.0, w: 0.70 },
      ...(tension > 0.55 ? [{ t: 9, iv: third, d: 1.2, w: 0.62 }] : []),
    ];
  } else if (profile.bassStyle === 'solar_glide') {
    steps = [
      { t: 0, iv: 0, d: 2.0, w: 0.82 },
      { t: 4.5, iv: third, d: 1.2, w: 0.66 },
      { t: 6, iv: fifth, d: 1.9, w: 0.74 },
      { t: 10.5, iv: 0, d: 1.0, w: 0.64 },
    ];
  } else if (profile.bassStyle === 'monolith_sub') {
    steps = [
      { t: 0, iv: 0, d: 3.2, w: 0.88 },
      { t: 6, iv: tension > 0.68 && barIn4 === 3 ? 6 : 0, d: 2.2, w: 0.78 },
    ];
  } else {
    // moon_swell
    steps = [
      { t: 0, iv: 0, d: 2.8, w: 0.80 },
      { t: 7.5, iv: barIn4 % 2 === 1 ? fifth : third, d: 1.8, w: 0.66 },
    ];
  }

  return steps.map(s => ({
    type: 'bass',
    note: constrainBass(root + s.iv),
    time: s.t * TICK_TO_BEAT,
    duration: s.d * TICK_TO_BEAT,
    weight: clamp(s.w * (0.9 + tension * 0.1), 0.55, 0.94),
    technique: 'swell' as Technique,
    dynamics: 'p' as Dynamics,
    phrasing: 'legato' as Phrasing,
    params: { attack: 0.08, release: 1.4, ambientBassStyle: profile.bassStyle },
  }));
}

/**
 * Ритмическая перкуссия вместо стандартных ударных!
 * Все сэмплы строго из BLUES_KIT_CORE (perc, tube, cymbal_bell, cowbell, brush, *_soft toms, ride_wetter).
 * Бочка (kick_soft) — только как редчайший глухой «сердечный пульс» в dark/melancholic.
 */
export function renderAmbientPercussion(
  epoch: number,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number
): FractalEvent[] {
  const events: FractalEvent[] = [];
  const barIn4 = ((epoch % 4) + 4) % 4;
  const barIn8 = ((epoch % 8) + 8) % 8;

  const pushHit = (sample: string, tick: number, weight: number, pan: number, dur: number = 0.18) => {
    events.push({
      type: sample as any,
      note: 60,
      time: tick * TICK_TO_BEAT,
      duration: dur,
      weight: clamp(weight, 0.24, 0.80),
      technique: 'hit' as Technique,
      dynamics: weight > 0.55 ? 'mf' : 'mp',
      phrasing: 'staccato' as Phrasing,
      pan,
    });
  };

  if (profile.percStyle === 'horizon_bells') {
    // Shine On: просторные колокольчики, мягкая щётка, редкая трубка
    pushHit(barIn4 % 2 === 0 ? 'drum_cymbal_bell1' : 'drum_cymbal_bell2', 0, 0.44 + tension * 0.10, -0.35, 0.45);
    pushHit(barIn4 % 2 === 0 ? 'drum_brush1' : 'drum_brush2', 6, 0.42 + tension * 0.12, 0.28, 0.28);
    if (seededRand(seed + epoch, 31) < 0.72) {
      pushHit(LOADED_TUBES[calculateMusiNum(epoch, 19, seed, LOADED_TUBES.length)], 9, 0.46 + tension * 0.12, 0.44);
    }
    if (tension > 0.48) {
      pushHit(LOADED_PERC[calculateMusiNum(epoch + 1, 23, seed, LOADED_PERC.length)], 4.5, 0.40 + tension * 0.12, -0.44);
    }
  } else if (profile.percStyle === 'pastoral_pulse') {
    // Give Me the Good Earth: мягкое, переливающееся «дыхание» перков, трубок и щёток
    pushHit('drum_brush1', 3, 0.44 + tension * 0.10, -0.22);
    pushHit('drum_brush2', 9, 0.44 + tension * 0.10, 0.22);
    [1.5, 7.5].forEach((tick, i) => {
      if (seededRand(seed + epoch, 43 + i) < 0.78) {
        pushHit(LOADED_PERC[calculateMusiNum(epoch + i, 17, seed, LOADED_PERC.length)], tick, 0.48 + tension * 0.12, i === 0 ? -0.42 : 0.42);
      }
    });
    if (barIn4 % 2 === 1 || tension > 0.50) {
      pushHit(LOADED_TUBES[calculateMusiNum(epoch + 2, 29, seed, LOADED_TUBES.length)], 10.5, 0.48 + tension * 0.14, 0.36);
    }
    if (barIn4 === 3) {
      pushHit('drum_cymbal_bell1', 4.5, 0.42, -0.30, 0.35);
    }
  } else if (profile.percStyle === 'deep_toms') {
    // Echoes of the Moon: глубокие мягкие томы + редкие тьюбы + стеклянные колокольчики
    pushHit('drum_lowtom_soft', 0, 0.52 + tension * 0.12, -0.28, 0.32);
    if (barIn4 % 2 === 1) {
      pushHit('drum_midtom_soft', 6, 0.46 + tension * 0.12, 0.28, 0.28);
    }
    if (barIn4 === 3) {
      pushHit('drum_hightom_soft', 9, 0.44, 0.38, 0.25);
    }
    pushHit(LOADED_TUBES[calculateMusiNum(epoch, 23, seed, LOADED_TUBES.length)], 4.5, 0.46 + tension * 0.12, -0.46);
    if (seededRand(seed + epoch, 59) < 0.65) {
      pushHit(barIn8 >= 4 ? 'drum_cymbal_bell2' : 'drum_cymbal_bell1', 10.5, 0.42, 0.42, 0.4);
    }
    // Очень редкий глухой «пульс сердца»
    if (profile.allowSoftHeartbeatKick && barIn4 === 0 && tension > 0.52) {
      pushHit('drum_kick_soft', 0, 0.46, 0, 0.26);
    }
  } else if (profile.percStyle === 'solar_groove') {
    // Solar Prog: живой безбочечный грув из перков, трубок, коубелла, щёток и райда
    [1.5, 4.5, 7.5, 10.5].forEach((tick, i) => {
      if (i % 2 === 0 || seededRand(seed + epoch, 71 + i) < 0.72) {
        const isTube = i === 1 || i === 3;
        const pool = isTube ? LOADED_TUBES : LOADED_PERC;
        pushHit(pool[calculateMusiNum(epoch + i, 19, seed, pool.length)], tick, 0.50 + tension * 0.14, i % 2 === 0 ? -0.40 : 0.40);
      }
    });
    pushHit(barIn4 % 2 === 0 ? 'drum_brush1' : 'drum_ride_wetter', 0, 0.42, -0.18, 0.38);
    pushHit('drum_brush2', 6, 0.42, 0.18, 0.26);
    if (barIn4 === 1 || barIn4 === 3) {
      pushHit('drum_cowbell', 9, 0.44 + tension * 0.10, 0.32);
    }
  } else {
    // monolith_poly (dark): гипнотический полиритм 5 шагов поверх 4/4 из железных трубок + глухой пульс
    const polyTicks = [0, 2.4, 4.8, 7.2, 9.6];
    polyTicks.forEach((tick, i) => {
      if (seededRand(seed + epoch, 83 + i) < 0.62 + tension * 0.24) {
        const sample =
          i === 2
            ? 'drum_cymbal_bell2'
            : i % 2 === 0
              ? METAL_TUBES[calculateMusiNum(epoch + i, 17, seed, METAL_TUBES.length)]
              : LOADED_PERC[calculateMusiNum(epoch + i, 23, seed, LOADED_PERC.length)];
        pushHit(sample, tick, 0.46 + tension * 0.16, i % 2 === 0 ? -0.48 : 0.48);
      }
    });
    if (barIn4 === 2) {
      pushHit('drum_lowtom_soft', 6, 0.52 + tension * 0.12, -0.20, 0.32);
    }
    // Тихий глубокий «сердечный» удар раз в 2 такта
    if (profile.allowSoftHeartbeatKick && barIn4 % 2 === 0) {
      pushHit('drum_kick_soft', 0, 0.50 + tension * 0.12, 0, 0.28);
    }
  }

  return events;
}

const DEGREE_SEMITONE_FALLBACK: Record<string, number> = {
  R: 0, '1': 0, b2: 1, '2': 2, '#2': 3, b3: 3, '3': 4, '4': 5, '#4': 6, b5: 6,
  '5': 7, '#5': 8, b6: 8, '6': 9, b7: 10, '7': 11, '8': 12, b9: 13, '9': 14,
  '#9': 15, '11': 17, '#11': 18, b13: 20, '13': 21,
};

function wrapPianoNote(midi: number, profile: AmbientStyleProfile): number {
  const ceil = profile.id === 'cosmic_monolith' ? 81 : 86; // до D6 (светло, но без визга)
  const floor = 52; // E3
  let v = midi;
  if (!isFinite(v) || isNaN(v)) return 67;
  while (v > ceil) v -= 12;
  while (v < floor) v += 12;
  return v;
}

/**
 * Ненавязчивая пробежка по пианино («оживляж»): каскад, рябь, хроматический подскок
 * или ломаное арпеджио-глиссандо с живой динамикой и лёгким рубато.
 */
export function renderAmbientPianoRun(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number
): { events: FractalEvent[]; label: string } {
  const root = chord.rootNote + 12;
  const isMinor = chord.chordType === 'minor';
  const profileSalt = profile.id.charCodeAt(0) * 31 + profile.id.length * 17;
  const kindIdx = Math.floor(seededRand(seed + epoch + profileSalt, 409) * 4);

  const scale =
    profile.id === 'cosmic_monolith'
      ? [0, 2, 3, 6, 7, 10, 12, 14, 15]
      : isMinor
        ? [0, 2, 3, 5, 7, 9, 10, 12, 14, 15, 19]
        : [0, 2, 4, 7, 9, 11, 12, 14, 16, 19];

  const barStartBeat = 0.5 + seededRand(seed + epoch, 419) * 1.1; // живое смещение старта внутри такта
  let steps: { offset: number; beat: number; dur: number; velBoost: number }[] = [];
  let label = 'Piano Run';

  if (kindIdx === 0) {
    // Искрящаяся восходящая пробежка с зависанием на 9-й/5-й ступени
    label = 'Piano Cascade';
    const seq = [0, 1, 2, 3, 4, 5, 7];
    const stepBeat = 0.19 - profile.mischiefPlayfulness * 0.03;
    steps = seq.map((idx, i) => ({
      offset: scale[idx % scale.length],
      beat: barStartBeat + i * stepBeat + (i % 2 === 1 ? 0.025 : 0),
      dur: i === seq.length - 1 ? 1.15 : 0.24,
      velBoost: i === seq.length - 1 ? 0.14 : (i / seq.length) * 0.16,
    }));
  } else if (kindIdx === 1) {
    // Нисходящая «водная рябь» сверху вниз в терцию/квинту
    label = 'Piano Ripple';
    const seq = [9, 7, 6, 4, 3, 2, 0];
    const stepBeat = 0.20;
    steps = seq.map((idx, i) => ({
      offset: scale[idx % scale.length],
      beat: barStartBeat + i * stepBeat,
      dur: i === seq.length - 1 ? 1.2 : 0.26,
      velBoost: (1 - i / seq.length) * 0.14,
    }));
  } else if (kindIdx === 2) {
    // Озорной хроматический «подскок» (снизу в терцию или квинту с паузой-улыбкой)
    label = 'Chromatic Wink';
    const target = isMinor ? 3 : 4;
    const offsets = [target - 2, target - 1, target, 7, 6, 7];
    const beats = [0, 0.16, 0.34, 0.95, 1.13, 1.32];
    steps = offsets.map((offset, i) => ({
      offset,
      beat: barStartBeat + beats[i],
      dur: i === 2 || i === offsets.length - 1 ? 0.95 : 0.18,
      velBoost: i === 2 || i === offsets.length - 1 ? 0.16 : 0.02,
    }));
  } else {
    // Ломаное прог-глиссандо (вверх через октаву и короткий отскок назад)
    label = 'Keys Flourish';
    const offsets = isMinor
      ? [0, 7, 10, 14, 15, 12, 7]
      : [0, 7, 11, 14, 16, 12, 9];
    steps = offsets.map((offset, i) => ({
      offset,
      beat: barStartBeat + i * 0.21 + (i === 4 ? 0.05 : 0),
      dur: i === offsets.length - 1 ? 1.1 : 0.24,
      velBoost: i === 4 ? 0.18 : 0.06,
    }));
  }

  const events: FractalEvent[] = steps
    .filter(s => s.beat < 3.85)
    .map((s, i) => ({
      type: 'pianoAccompaniment',
      note: wrapPianoNote(root + s.offset, profile),
      time: s.beat,
      duration: s.dur,
      weight: clamp(0.46 + tension * 0.12 + s.velBoost + profile.mischiefPlayfulness * 0.06, 0.38, 0.80),
      technique: (i === steps.length - 1 ? 'vb' : 'hit') as Technique,
      dynamics: tension > 0.6 ? 'mf' : 'mp',
      phrasing: 'legato' as Phrasing,
      pan: -0.4 + (i / Math.max(1, steps.length - 1)) * 0.8,
      params: {
        attack: 0.015,
        release: 0.65,
        isAmbientMischief: true,
        mischiefKind: 'piano_run',
        isOneFinger: true,
        hand: 'right',
      },
    }));

  return { events, label };
}

/**
 * Короткое выразительное соло-вкрапление в слое `melody` (чтобы разогнать «серьёзные морды»).
 */
export function renderAmbientMiniSolo(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number
): { events: FractalEvent[]; label: string } {
  const root = chord.rootNote + 12;
  const isMinor = chord.chordType === 'minor';
  const profileSalt = profile.id.charCodeAt(0) * 29 + profile.id.length * 13;
  const kindIdx = Math.floor(seededRand(seed + epoch + profileSalt, 521) * 4);

  let phrase: { offset: number; beat: number; dur: number; w: number; tech: Technique }[];
  let label = 'Mini Solo';

  if (kindIdx === 0) {
    // Ироничное блюзовое подмигивание с ♭5 и паузой перед ответом
    label = 'Blues Wink';
    const b3 = isMinor ? 3 : 4;
    phrase = [
      { offset: 7, beat: 0.25, dur: 0.32, w: 0.78, tech: 'hit' },
      { offset: 6, beat: 0.58, dur: 0.24, w: 0.72, tech: 'slide' },
      { offset: b3, beat: 0.85, dur: 0.65, w: 0.84, tech: 'vb' },
      { offset: 0, beat: 2.0, dur: 0.28, w: 0.74, tech: 'hit' },
      { offset: 10, beat: 2.30, dur: 0.30, w: 0.80, tech: 'hit' },
      { offset: 12, beat: 2.65, dur: 1.15, w: 0.90, tech: 'vb' },
    ];
  } else if (kindIdx === 1) {
    // Гилморовский взлёт по трезвучию в 9-ю ступень с певучим вибрато
    label = 'Floyd Scoop';
    const third = isMinor ? 3 : 4;
    phrase = [
      { offset: 0, beat: 0.5, dur: 0.36, w: 0.76, tech: 'swell' },
      { offset: third, beat: 0.88, dur: 0.34, w: 0.80, tech: 'hit' },
      { offset: 7, beat: 1.24, dur: 0.40, w: 0.84, tech: 'hit' },
      { offset: 12, beat: 1.66, dur: 0.55, w: 0.88, tech: 'vb' },
      { offset: 14, beat: 2.30, dur: 1.45, w: 0.92, tech: 'vb' },
    ];
  } else if (kindIdx === 2) {
    // Игривый синкопированный прог-перескок (Camel / Good Earth)
    label = 'Prog Bounce';
    const third = isMinor ? 3 : 4;
    const seventh = isMinor ? 10 : 11;
    phrase = [
      { offset: 7, beat: 0.25, dur: 0.24, w: 0.78, tech: 'hit' },
      { offset: 12, beat: 0.52, dur: 0.24, w: 0.84, tech: 'hit' },
      { offset: 9, beat: 0.82, dur: 0.28, w: 0.76, tech: 'hit' },
      { offset: seventh, beat: 1.35, dur: 0.38, w: 0.86, tech: 'hit' },
      { offset: 7, beat: 1.95, dur: 0.26, w: 0.76, tech: 'hit' },
      { offset: third + 12, beat: 2.30, dur: 1.35, w: 0.90, tech: 'vb' },
    ];
  } else {
    // Лёгкая «шкатулочная» дразнилка в верхнем регистре
    label = 'Starlight Tease';
    const third = isMinor ? 15 : 16;
    phrase = [
      { offset: 19, beat: 0.75, dur: 0.32, w: 0.74, tech: 'hit' },
      { offset: third, beat: 1.10, dur: 0.30, w: 0.78, tech: 'hit' },
      { offset: 14, beat: 1.44, dur: 0.28, w: 0.76, tech: 'hit' },
      { offset: 12, beat: 1.78, dur: 0.52, w: 0.82, tech: 'vb' },
      { offset: isMinor ? 10 : 11, beat: 2.55, dur: 1.10, w: 0.84, tech: 'vb' },
    ];
  }

  const events: FractalEvent[] = phrase.map(n => ({
    type: 'melody',
    note: wrapAmbientNote(root + n.offset, profile),
    time: n.beat,
    duration: n.dur,
    weight: clamp(n.w + tension * 0.06, 0.70, 0.96),
    technique: n.tech,
    dynamics: tension > 0.58 ? 'mf' : 'mp',
    phrasing: 'legato' as Phrasing,
    params: {
      attack: Math.min(profile.melodyAttack, 0.025),
      release: 1.85,
      isAmbientMischief: true,
      mischiefKind: 'mini_solo',
    },
  }));

  return { events, label };
}

/**
 * Превращает короткий фрагмент реального мастерписа / аксиомы Heritage в изящное 1-тактовое камео.
 */
export function adaptMasterpieceCameo(
  rawPhrase: any[],
  chord: GhostChord,
  tension: number,
  profile: AmbientStyleProfile,
  seed: number,
  epoch: number,
  trackLabel: string
): { events: FractalEvent[]; label: string } | null {
  if (!Array.isArray(rawPhrase) || rawPhrase.length < 3) return null;

  const sliceLen = Math.min(7, Math.max(4, rawPhrase.length));
  const maxStart = Math.max(0, rawPhrase.length - sliceLen);
  const startIdx = Math.floor(seededRand(seed + epoch, 643) * (maxStart + 1));
  const slice = rawPhrase.slice(startIdx, startIdx + sliceLen).filter(n => n && isFinite(n.t));
  if (slice.length < 3) return null;

  const baseTick = slice[0].t;
  const rawSpanTicks = Math.max(4, (slice[slice.length - 1].t - baseTick) + (slice[slice.length - 1].d || 2));
  const targetSpanBeats = 2.8;
  const scale = targetSpanBeats / (rawSpanTicks * TICK_TO_BEAT);
  const entryOffset = 0.35 + seededRand(seed + epoch, 659) * 0.4;

  const root = chord.rootNote + 12;
  const events: FractalEvent[] = slice.map((n, i) => {
    const relBeat = (n.t - baseTick) * TICK_TO_BEAT * scale;
    const durBeat = Math.max(0.22, Math.min(1.25, (n.d || 2) * TICK_TO_BEAT * scale));
    const degKey = String(n.deg ?? 'R');
    const semitone = typeof n.deg === 'number' ? n.deg : (DEGREE_SEMITONE_FALLBACK[degKey] ?? 0);
    return {
      type: 'melody',
      note: wrapAmbientNote(root + semitone, profile),
      time: clamp(entryOffset + relBeat, 0.1, 3.65),
      duration: i === slice.length - 1 ? Math.max(durBeat, 1.0) : durBeat,
      weight: clamp(0.76 + tension * 0.10 + (i === slice.length - 1 ? 0.06 : 0), 0.70, 0.96),
      technique: (i === slice.length - 1 ? 'vb' : 'hit') as Technique,
      dynamics: tension > 0.58 ? 'mf' : 'mp',
      phrasing: 'legato' as Phrasing,
      params: {
        attack: Math.min(profile.melodyAttack, 0.025),
        release: 1.9,
        isAmbientMischief: true,
        mischiefKind: 'cameo',
      },
    };
  });

  return { events, label: `Cameo: ${trackLabel}` };
}
