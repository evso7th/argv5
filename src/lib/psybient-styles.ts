/**
 * @fileOverview Psybient / Neurospace Style Profiles V2.0 — "Way Down Electro-Groove".
 * #ЗАЧЕМ: Переводит Нейроспейс в кинематографичный, упругий и просторный электро-грув
 *         в духе Yello — "Way Down" (Point, 2020): чёткий синкопированный грув вместо
 *         ровного 4x4, резинистый бас с паузами, хлёсткие аналоговые стэбы с эхом,
 *         пузырящиеся арпеджио, стерео-перкуссия и воздух между нотами.
 */

import type { FractalEvent, GhostChord, Mood } from '@/types/music';
import type { Dynamics, Phrasing, Technique } from '@/types/fractal';
import { calculateMusiNum, DEGREE_TO_SEMITONE, TICK_TO_BEAT, TICKS_PER_BAR } from './music-theory';

export type PsybientStyleId = 'cbl_suduaya' | 'zero_cult' | 'deepchord_fluxion' | 'claro_detroit' | 'kalya_monolake';

export interface PsybientStyleProfile {
  id: PsybientStyleId;
  label: string;
  /** Потолок мелодии (MIDI). */
  melodyCeiling: number;
  melodyFloor: number;
  /** Насколько бережно сохраняем ноты аксиом аккомпанемента (1 - доля отсеивания). */
  accompKeepProb: number;
  /** Вероятность, что такт аккомпанемента вообще активен. */
  accompBarChance: number;
  /** Вероятность схлопнуть аккорд в одну ноту. */
  monoCollapseChance: number;
  /** Вероятность активации harmony-слоя в такте. */
  harmonyChance: number;
  harmonyWeight: number;
  harmonyTimbres: string[];
  melodyDefaultTimbre: string;
  melodyPeakTimbre: string;
  melodyAttack: number;
  melodyRelease: number;
  bassStyle: 'dub_pulse' | 'melodic_prog' | 'deep_sub' | 'detroit_bounce' | 'kalya_sub';
  drumStyle: 'soft_dub' | 'prog_dub' | 'dub_techno' | 'detroit_dub' | 'kalya_monolake';
  kickSample: string;
  altKickSample: string;
  hatClosedSample: string;
  hatOpenSample: string;
  dubStabChance: number;
  arpDensity: number;
  mutationPool: ('none' | 'inversion' | 'jitter')[];
  swingTicks: number;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const STYLE_PROFILES: Record<PsybientStyleId, PsybientStyleProfile> = {
  cbl_suduaya: {
    id: 'cbl_suduaya',
    label: 'Way Down Velvet',
    melodyCeiling: 79,
    melodyFloor: 50,
    accompKeepProb: 0.68,
    accompBarChance: 0.84,
    monoCollapseChance: 0.25,
    harmonyChance: 0.40,
    harmonyWeight: 0.44,
    harmonyTimbres: ['ep_rhodes', 'guitarChords', 'synth_ambient_pad_lush'],
    melodyDefaultTimbre: 'synth',
    melodyPeakTimbre: 'guitar_shineOn',
    melodyAttack: 0.015,
    melodyRelease: 1.1,
    bassStyle: 'dub_pulse',
    drumStyle: 'soft_dub',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_pd20',
    hatClosedSample: 'drum_25693__walter_odington__hackney-hat-1',
    hatOpenSample: 'drum_open_hh_top2',
    dubStabChance: 0.78,
    arpDensity: 0.78,
    mutationPool: ['none', 'none', 'jitter'],
    swingTicks: 0.14,
  },
  zero_cult: {
    id: 'zero_cult',
    label: 'Way Down Midnight',
    melodyCeiling: 76,
    melodyFloor: 48,
    accompKeepProb: 0.66,
    accompBarChance: 0.82,
    monoCollapseChance: 0.30,
    harmonyChance: 0.42,
    harmonyWeight: 0.46,
    harmonyTimbres: ['ep_rhodes', 'guitarChords', 'violin'],
    melodyDefaultTimbre: 'guitar_shineOn',
    melodyPeakTimbre: 'guitar_shineOn',
    melodyAttack: 0.012,
    melodyRelease: 1.25,
    bassStyle: 'melodic_prog',
    drumStyle: 'prog_dub',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_pd20',
    hatClosedSample: 'drum_closed_hi_hat_ghost',
    hatOpenSample: 'drum_open_hh_top2',
    dubStabChance: 0.80,
    arpDensity: 0.72,
    mutationPool: ['none', 'inversion', 'jitter'],
    swingTicks: 0.12,
  },
  deepchord_fluxion: {
    id: 'deepchord_fluxion',
    label: 'Way Down Noir',
    melodyCeiling: 74,
    melodyFloor: 46,
    accompKeepProb: 0.62,
    accompBarChance: 0.80,
    monoCollapseChance: 0.25,
    harmonyChance: 0.42,
    harmonyWeight: 0.44,
    harmonyTimbres: ['ep_rhodes', 'guitarChords', 'organ_soft_jazz'],
    melodyDefaultTimbre: 'ep_rhodes',
    melodyPeakTimbre: 'synth',
    melodyAttack: 0.018,
    melodyRelease: 1.2,
    bassStyle: 'deep_sub',
    drumStyle: 'dub_techno',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_quality',
    hatClosedSample: 'drum_25688__walter_odington__brushed-bell-hat',
    hatOpenSample: 'drum_open_hh_top2',
    dubStabChance: 0.88,
    arpDensity: 0.68,
    mutationPool: ['none', 'none', 'jitter'],
    swingTicks: 0.16,
  },
  claro_detroit: {
    id: 'claro_detroit',
    label: 'Way Down Bounce',
    melodyCeiling: 79,
    melodyFloor: 52,
    accompKeepProb: 0.72,
    accompBarChance: 0.88,
    monoCollapseChance: 0.20,
    harmonyChance: 0.40,
    harmonyWeight: 0.44,
    harmonyTimbres: ['ep_rhodes', 'guitarChords', 'synth'],
    melodyDefaultTimbre: 'synth',
    melodyPeakTimbre: 'ep_rhodes',
    melodyAttack: 0.010,
    melodyRelease: 0.85,
    bassStyle: 'detroit_bounce',
    drumStyle: 'detroit_dub',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_pd23',
    hatClosedSample: 'drum_25693__walter_odington__hackney-hat-1',
    hatOpenSample: 'drum_open_hh_top2',
    dubStabChance: 0.85,
    arpDensity: 0.84,
    mutationPool: ['none', 'jitter', 'inversion'],
    swingTicks: 0.16,
  },
  kalya_monolake: {
    id: 'kalya_monolake',
    label: 'Way Down Shadow',
    melodyCeiling: 76,
    melodyFloor: 46,
    accompKeepProb: 0.60,
    accompBarChance: 0.78,
    monoCollapseChance: 0.35,
    harmonyChance: 0.38,
    harmonyWeight: 0.46,
    harmonyTimbres: ['violin', 'guitarChords', 'ep_rhodes'],
    melodyDefaultTimbre: 'synth',
    melodyPeakTimbre: 'guitar_muffLead',
    melodyAttack: 0.010,
    melodyRelease: 0.95,
    bassStyle: 'kalya_sub',
    drumStyle: 'kalya_monolake',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_quality',
    hatClosedSample: 'drum_25687__walter_odington__blip-hat',
    hatOpenSample: 'drum_25688__walter_odington__brushed-bell-hat',
    dubStabChance: 0.75,
    arpDensity: 0.66,
    mutationPool: ['none', 'inversion', 'jitter'],
    swingTicks: 0.10,
  },
};

export function getPsybientStyleProfile(mood: Mood | string): PsybientStyleProfile {
  const m = String(mood || 'dreamy').toLowerCase();
  switch (m) {
    case 'dreamy':
      return STYLE_PROFILES.cbl_suduaya;
    case 'melancholic':
    case 'gloomy':
      return STYLE_PROFILES.zero_cult;
    case 'calm':
    case 'contemplative':
      return STYLE_PROFILES.deepchord_fluxion;
    case 'joyful':
    case 'enthusiastic':
      return STYLE_PROFILES.claro_detroit;
    case 'dark':
    case 'anxious':
    case 'epic':
      return STYLE_PROFILES.kalya_monolake;
    default:
      return STYLE_PROFILES.cbl_suduaya;
  }
}

export function wrapPsybientNote(midi: number, profile: PsybientStyleProfile): number {
  let v = midi;
  if (!isFinite(v) || isNaN(v)) return 60;
  while (v > profile.melodyCeiling) v -= 12;
  while (v < profile.melodyFloor) v += 12;
  return v;
}

function seededRand(seed: number, salt: number): number {
  let x = (Math.imul(seed | 0, 374761393) + Math.imul(salt | 0, 668265263)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/**
 * Ударные по стилю настроения:
 * - soft_dub (CBL / Suduaya): мягкая 4x4 бочка + дышащие off-beat хэты + триольные переклички
 * - prog_dub (Zero Cult): пульсирующая бочка, синкопированный clap/snare, мягкий райд/хэт
 * - dub_techno (Deepchord / Fluxion): гипнотическая приглушённая бочка + щёточный хэт на слабых долях
 * - detroit_dub (Claro Intelecto): упругая бочка, свинг-хэт на 16-х, острый off-beat акцент
 * - kalya_monolake (Dark): при низком tension — кристальный полиритм (3+3+2 / blip-hat),
 *                          при высоком — тяжёлый half-time стомп Kalya Scintilla.
 */
export function renderPsybientDrums(
  epoch: number,
  tension: number,
  profile: PsybientStyleProfile,
  seed: number
): FractalEvent[] {
  const events: FractalEvent[] = [];
  const barIn4 = ((epoch % 4) + 4) % 4;
  const barIn8 = ((epoch % 8) + 8) % 8;
  const swingBeat = profile.swingTicks * TICK_TO_BEAT;

  const pushKick = (tick: number, weight: number, sample?: string) => {
    const useAlt = (epoch % 16 >= 14) && tick >= 6;
    events.push({
      type: (sample || (useAlt ? profile.altKickSample : profile.kickSample)) as any,
      note: 36,
      time: tick * TICK_TO_BEAT,
      duration: 0.22,
      weight: clamp(weight, 0.55, 1.15),
      technique: 'hit' as Technique,
      dynamics: weight > 0.9 ? 'f' : 'mf',
      phrasing: 'staccato' as Phrasing,
      params: { drumStyle: profile.drumStyle },
    });
  };

  const pushSnare = (tick: number, weight: number, sample: string = 'drum_snare') => {
    events.push({
      type: sample as any,
      note: 38,
      time: tick * TICK_TO_BEAT,
      duration: 0.16,
      weight: clamp(weight, 0.25, 0.98),
      technique: 'hit' as Technique,
      dynamics: weight > 0.7 ? 'f' : 'mp',
      phrasing: 'staccato' as Phrasing,
    });
  };

  const pushHat = (tick: number, weight: number, open: boolean = false, pan: number = 0) => {
    events.push({
      type: (open ? profile.hatOpenSample : profile.hatClosedSample) as any,
      note: open ? 46 : 42,
      time: tick * TICK_TO_BEAT,
      duration: open ? 0.35 : 0.08,
      weight: clamp(weight, 0.18, 0.85),
      technique: 'hit' as Technique,
      dynamics: open ? 'mf' : 'mp',
      phrasing: 'staccato' as Phrasing,
      pan,
    });
  };

  const isAirBreak = barIn8 === 7 && tension < 0.58;

  if (isAirBreak) {
    // Кинематографичный «провал» перед новой фразой — только воздух, хэт и стерео-перкуссия.
    pushSnare(6, 0.52, 'drum_snare_off');
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => pushHat(t + (i % 2 ? swingBeat : 0), 0.34, i === 3, i % 2 ? 0.32 : -0.32));
  } else if (profile.drumStyle === 'soft_dub') {
    // Way Down Velvet: пружинистая синкопа вместо ровного 4x4 + скинковый бэкбит
    [0, 7.5].forEach(t => pushKick(t, t === 0 ? 0.98 : 0.84));
    if (barIn4 % 2 === 1 && tension > 0.38) pushKick(4.5, 0.72);
    [3, 9].forEach(t => pushSnare(t, 0.58 + tension * 0.16, t === 3 ? 'drum_snare' : 'drum_snare_off'));
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => pushHat(t + (i % 2 ? swingBeat : 0), 0.42 + tension * 0.14, i === 3 && tension > 0.45, i % 2 ? 0.28 : -0.28));
  } else if (profile.drumStyle === 'prog_dub') {
    // Way Down Midnight: ночной электро-шаг с упругим синкопированным пинком
    [0, 4.5, 9].forEach(t => pushKick(t, t === 0 ? 1.02 : 0.86));
    if (barIn4 === 3) pushKick(10.5, 0.68);
    [3, 9].forEach(t => pushSnare(t, 0.66 + tension * 0.18));
    if (barIn4 % 2 === 1) pushSnare(7.5, 0.34, 'drum_snare_ghost_note');
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => pushHat(t + swingBeat, 0.46 + tension * 0.14, tension > 0.50 && i === 3, i % 2 ? 0.30 : -0.30));
  } else if (profile.drumStyle === 'dub_techno') {
    // Way Down Noir: лаконичный качающий бэкбит с большим количеством воздуха
    [0, 6].forEach(t => pushKick(t, t === 0 ? 0.96 : 0.84));
    if (barIn4 % 2 === 1) pushKick(10.5, 0.72);
    [3, 9].forEach(t => pushSnare(t, 0.56 + tension * 0.14, barIn4 % 2 === 0 ? 'drum_snare_off' : 'drum_snare'));
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => {
      pushHat(t + (i % 2 ? swingBeat : 0), 0.38 + tension * 0.14, i === 1 && tension > 0.42, i % 2 ? 0.36 : -0.36);
    });
    [2.25, 8.25].forEach((t, i) => {
      if (seededRand(seed + epoch, 40 + i) < 0.52) pushHat(t, 0.24, false, i % 2 ? -0.45 : 0.45);
    });
  } else if (profile.drumStyle === 'detroit_dub') {
    // Way Down Bounce: задорный offbeat-кач (как skanking-пружина Yello)
    [0, 4.5, 7.5].forEach(t => pushKick(t, t === 0 ? 1.04 : 0.88));
    if (barIn4 % 2 === 1) pushKick(10.5, 0.76);
    [3, 9].forEach(t => pushSnare(t, 0.72 + tension * 0.16));
    [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].forEach((t, i) => {
      const isOff = i % 2 === 1;
      pushHat(t + (isOff ? swingBeat : 0), isOff ? 0.54 + tension * 0.12 : 0.26, isOff && (i === 3 || i === 7), isOff ? 0.26 : -0.22);
    });
  } else {
    // Way Down Shadow: тёмный кинематографичный электро-грув с чётким half-time качем
    [0, 7.5].forEach(t => pushKick(t, t === 0 ? 1.06 : 0.88));
    if (barIn4 % 2 === 1) pushKick(10.5, 0.82);
    pushSnare(6, 0.78 + tension * 0.12);
    if (tension > 0.55) pushSnare(10.5, 0.36, 'drum_snare_ghost_note');
    [1.5, 3.75, 6, 8.25, 10.5].forEach((t, i) => {
      pushHat(t + (i % 2 ? swingBeat * 0.5 : 0), 0.34 + (i % 2 === 0 ? 0.12 : 0) + tension * 0.10, i === 4 && barIn4 >= 2, i % 2 === 0 ? -0.42 : 0.42);
    });
  }

  // Фирменные стерео-щелчки и перкуссионные детали в духе Бориса Бланка (разбросаны L/R, много воздуха)
  const loadedPerc = ['drum_perc-001', 'drum_perc-002', 'drum_perc-005', 'drum_perc-006', 'drum_perc-009', 'drum_perc-012'];
  const loadedTubes = ['drum_tube-001', 'drum_tube-003', 'drum_tube-004', 'drum_tube-009', 'drum_tube-011', 'drum_tube-014', 'drum_tube-015', 'drum_tube-016', 'drum_tube-019', 'drum_tube-020'];
  const percSlots = [1.5, 4.5, 6.75, 10.5];
  percSlots.forEach((t, i) => {
    if (seededRand(seed + epoch, 70 + i) < 0.55 + tension * 0.25) {
      const rType = seededRand(seed + epoch, 90 + i);
      let sampleName: string;
      if (rType > 0.78) {
        sampleName = i % 2 === 0 ? 'drum_cymbal_bell1' : 'drum_cymbal_bell2';
      } else if (rType > 0.34) {
        sampleName = loadedTubes[calculateMusiNum(epoch + i, 17, seed, loadedTubes.length)];
      } else {
        sampleName = loadedPerc[calculateMusiNum(epoch + i, 23, seed, loadedPerc.length)];
      }
      events.push({
        type: sampleName as any,
        note: 60,
        time: (t + (i % 2 ? swingBeat * 0.5 : 0)) * TICK_TO_BEAT,
        duration: 0.14,
        weight: 0.48 + seededRand(seed + epoch, 110 + i) * 0.20,
        technique: 'hit' as Technique,
        dynamics: 'mp' as Dynamics,
        phrasing: 'staccato' as Phrasing,
        pan: i % 2 === 0 ? -0.58 : 0.58,
      });
    }
  });

  // Игривый сухой акцент cowbell/bell в конце 4-тактовой фразы
  if (barIn4 === 3 && seededRand(seed + epoch, 131) < 0.72) {
    const bellSample = barIn8 % 2 === 0 ? 'drum_cowbell' : 'drum_cymbal_bell2';
    events.push({
      type: bellSample as any,
      note: 60,
      time: 9.75 * TICK_TO_BEAT,
      duration: 0.18,
      weight: 0.50 + tension * 0.10,
      technique: 'hit' as Technique,
      dynamics: 'mp' as Dynamics,
      phrasing: 'staccato' as Phrasing,
      pan: barIn8 >= 4 ? 0.48 : -0.48,
    });
  }

  return events;
}

/**
 * Живая бас-линия для каждого настроения (следует за chord.rootNote и chord.chordType).
 */
export function renderPsybientBass(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: PsybientStyleProfile,
  constrainBass: (n: number) => number
): FractalEvent[] {
  const root = chord.rootNote - 12;
  const third = chord.chordType === 'minor' ? 3 : 4;
  const fifth = 7;
  const seventh = chord.chordType === 'minor' ? 10 : 11;
  const barIn4 = ((epoch % 4) + 4) % 4;

  let steps: { t: number; iv: number; d: number; w: number; tech?: Technique }[];

  if (profile.bassStyle === 'dub_pulse') {
    // Way Down Velvet: резинистый синкопированный электро-бас с паузами
    steps = barIn4 % 2 === 0
      ? [
          { t: 0, iv: 0, d: 1.0, w: 0.98, tech: 'pulse' },
          { t: 1.5, iv: 12, d: 0.65, w: 0.78, tech: 'pulse' },
          { t: 4.5, iv: 0, d: 0.9, w: 0.86, tech: 'pulse' },
          { t: 7.5, iv: fifth, d: 1.0, w: 0.92, tech: 'pulse' },
          { t: 10.5, iv: seventh, d: 0.75, w: 0.82, tech: 'pulse' },
        ]
      : [
          { t: 0, iv: 0, d: 1.0, w: 0.98, tech: 'pulse' },
          { t: 4.5, iv: third, d: 0.9, w: 0.84, tech: 'pulse' },
          { t: 7.5, iv: 12, d: 0.75, w: 0.88, tech: 'pulse' },
          { t: 9.75, iv: fifth, d: 0.7, w: 0.82, tech: 'pulse' },
        ];
  } else if (profile.bassStyle === 'melodic_prog') {
    // Way Down Midnight: упругий нуар-ход с хроматическим поворотом в 4-м такте
    steps = barIn4 === 3
      ? [
          { t: 0, iv: 0, d: 0.95, w: 1.0, tech: 'pulse' },
          { t: 4.5, iv: seventh, d: 0.85, w: 0.88, tech: 'pulse' },
          { t: 7.5, iv: 6, d: 0.85, w: 0.90, tech: 'pulse' },
          { t: 9, iv: fifth, d: 0.9, w: 0.92, tech: 'pulse' },
          { t: 10.5, iv: 3, d: 0.75, w: 0.82, tech: 'pulse' },
        ]
      : [
          { t: 0, iv: 0, d: 1.0, w: 1.0, tech: 'pulse' },
          { t: 2.25, iv: 12, d: 0.6, w: 0.74, tech: 'pulse' },
          { t: 4.5, iv: 0, d: 0.85, w: 0.88, tech: 'pulse' },
          { t: 7.5, iv: fifth, d: 0.95, w: 0.92, tech: 'pulse' },
          { t: 10.5, iv: seventh, d: 0.7, w: 0.82, tech: 'pulse' },
        ];
  } else if (profile.bassStyle === 'deep_sub') {
    // Way Down Noir: лаконичный, глубоко дышащий саб под бочку
    steps = [
      { t: 0, iv: 0, d: 1.4, w: 1.0, tech: 'pulse' },
      { t: 4.5, iv: 0, d: 0.8, w: 0.78, tech: 'pulse' },
      { t: 6, iv: barIn4 % 2 === 1 ? fifth : 0, d: 1.3, w: 0.90, tech: 'pulse' },
      { t: 10.5, iv: seventh, d: 0.75, w: 0.82, tech: 'pulse' },
    ];
  } else if (profile.bassStyle === 'detroit_bounce') {
    // Way Down Bounce: прыгучий октавный грув
    steps = [
      { t: 0, iv: 0, d: 0.85, w: 1.02, tech: 'pulse' },
      { t: 1.5, iv: 12, d: 0.6, w: 0.80, tech: 'pulse' },
      { t: 4.5, iv: 0, d: 0.75, w: 0.88, tech: 'pulse' },
      { t: 6, iv: third, d: 0.75, w: 0.86, tech: 'pulse' },
      { t: 7.5, iv: 12, d: 0.6, w: 0.84, tech: 'pulse' },
      { t: 9, iv: fifth, d: 0.85, w: 0.94, tech: 'pulse' },
      { t: 10.5, iv: seventh, d: 0.65, w: 0.84, tech: 'pulse' },
    ];
  } else {
    // Way Down Shadow: тяжёлый нуар-пульс с редким тритоном
    steps = [
      { t: 0, iv: 0, d: 1.45, w: 1.04, tech: 'pulse' },
      { t: 4.5, iv: 0, d: 0.75, w: 0.82, tech: 'pulse' },
      { t: 7.5, iv: barIn4 === 3 ? 6 : fifth, d: 1.1, w: 0.94, tech: 'pulse' },
      { t: 10.5, iv: seventh, d: 0.8, w: 0.86, tech: 'pulse' },
    ];
  }

  return steps.map(s => ({
    type: 'bass',
    note: constrainBass(root + s.iv),
    time: s.t * TICK_TO_BEAT,
    duration: s.d * TICK_TO_BEAT,
    weight: clamp(s.w * (0.9 + tension * 0.1), 0.70, 1.12),
    technique: (s.tech || 'pulse') as Technique,
    dynamics: (s.w >= 0.95 ? 'f' : 'mf') as Dynamics,
    phrasing: 'staccato' as Phrasing,
    params: {
      attack: 0.008,
      release: 0.24,
      psybientBassStyle: profile.bassStyle,
    },
  }));
}

/**
 * Дабовые аккорд-стэбы с «эхом» (псевдо-дилей в событии) — сердце Deepchord / Fluxion /
 * Claro Intelecto / Zero Cult. Идут в `accompaniment`, чтобы не конфликтовать с пэдами в `harmony`.
 */
export function renderDubChordStabs(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: PsybientStyleProfile,
  seed: number
): FractalEvent[] {
  if (seededRand(seed + epoch, 211) > profile.dubStabChance) return [];

  const root = chord.rootNote + 12;
  const intervals = chord.chordType === 'minor' ? [0, 3, 7, 10] : [0, 4, 7, 11];
  const events: FractalEvent[] = [];

  // Короткий, игривый аналоговый стэб на слабой доле + пинг-понг эхо (dotted 8th!)
  const anchorTick = (epoch % 2 === 0) ? 1.5 : 4.5;
  const echoes = [0, 2.25, 4.5];

  echoes.forEach((delay, echoIdx) => {
    const t = anchorTick + delay;
    if (t >= TICKS_PER_BAR - 0.5) return;
    const decay = Math.pow(0.58, echoIdx);
    const voicing = echoIdx === 0 ? intervals : intervals.slice(0, 3);
    voicing.forEach(iv => {
      events.push({
        type: 'accompaniment',
        note: wrapPsybientNote(root + iv, profile),
        time: t * TICK_TO_BEAT,
        duration: (echoIdx === 0 ? 0.48 : 0.36) * TICK_TO_BEAT,
        weight: clamp((0.52 + tension * 0.14) * decay, 0.20, 0.72),
        technique: 'hit' as Technique,
        dynamics: echoIdx === 0 ? 'mf' : 'p',
        phrasing: 'staccato' as Phrasing,
        pan: echoIdx === 0 ? -0.45 : (echoIdx === 1 ? 0.48 : -0.32),
        params: {
          attack: 0.010,
          release: 0.45 + echoIdx * 0.18,
          isDubStab: true,
          echoTap: echoIdx,
        },
      });
    });
  });

  return events;
}

/**
 * Пузырящееся аналоговое арпеджио с эхо-переброской (в духе Yello / Бориса Бланка).
 */
export function renderPsybientArpeggio(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: PsybientStyleProfile,
  seed: number
): FractalEvent[] {
  // Разряженный пианист без фанатизма: дышащие паузы между тактами, 2–3 ноты на активный такт.
  const sparseChance = clamp(profile.arpDensity * 0.62, 0.36, 0.56);
  if (epoch % 2 === 1 && tension < 0.62 && seededRand(seed + epoch, 309) > 0.32) return [];
  if (seededRand(seed + epoch, 307) > sparseChance) return [];

  const root = chord.rootNote + 12;
  const third = chord.chordType === 'minor' ? 3 : 4;
  const seventh = chord.chordType === 'minor' ? 10 : 11;
  const scale = [0, third, 7, seventh, 12, 12 + third];
  const slots = epoch % 2 === 0 ? [1.5, 6.0, 9.75] : [3.0, 7.5, 10.5];
  const count = tension > 0.68 ? 3 : 2;

  const events: FractalEvent[] = [];
  for (let i = 0; i < count; i++) {
    const t = slots[i];
    const deg = scale[(i * 2 + epoch + calculateMusiNum(epoch, 19, seed, 2)) % scale.length];
    events.push({
      type: 'pianoAccompaniment',
      note: wrapPsybientNote(root + deg, profile),
      time: t * TICK_TO_BEAT,
      duration: (i === count - 1 ? 1.8 : 1.1) * TICK_TO_BEAT,
      weight: clamp(0.40 + (i === 0 ? 0.06 : 0) + tension * 0.08, 0.34, 0.56),
      technique: 'hit' as Technique,
      dynamics: 'mp' as Dynamics,
      phrasing: 'legato' as Phrasing,
      pan: i % 2 === 0 ? -0.26 : 0.26,
      params: {
        attack: 0.012,
        release: 0.95,
        isPsybientSparsePiano: true,
      },
    });
  }

  // Изредка — тихий двухзвучный аккорд вместо арпеджио на 1-й или 3-й доле.
  if (seededRand(seed + epoch, 317) < 0.28) {
    events.push({
      type: 'pianoAccompaniment',
      note: wrapPsybientNote(root + third, profile),
      time: slots[0] * TICK_TO_BEAT,
      duration: 2.2 * TICK_TO_BEAT,
      weight: 0.36,
      technique: 'hit' as Technique,
      dynamics: 'p' as Dynamics,
      phrasing: 'legato' as Phrasing,
      pan: 0.14,
      params: { attack: 0.014, release: 1.0, isPsybientSparsePiano: true },
    });
  }

  return events;
}

/**
 * Лаконичный нуар-хук мелодии с выразительными паузами (в духе Yello "Way Down").
 */
export function renderPsybientFallbackMelody(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: PsybientStyleProfile,
  seed: number
): FractalEvent[] {
  const root = chord.rootNote + 12;
  const scale = chord.chordType === 'minor' ? [0, 3, 5, 7, 10, 12] : [0, 2, 4, 7, 9, 11];
  const noteCount = tension < 0.35 ? 2 : (tension > 0.68 ? 3 : 2);
  const slotSet = [0, 4.5, 9];

  const events: FractalEvent[] = [];
  for (let i = 0; i < noteCount; i++) {
    const idx = calculateMusiNum(epoch * 3 + i, 23, seed, scale.length);
    const t = slotSet[i % slotSet.length];
    const durTicks = i === noteCount - 1 ? 2.0 : 1.1;
    events.push({
      type: 'melody',
      note: wrapPsybientNote(root + scale[idx], profile),
      time: t * TICK_TO_BEAT,
      duration: durTicks * TICK_TO_BEAT,
      weight: clamp(0.76 + tension * 0.14, 0.72, 0.94),
      technique: 'pick' as Technique,
      dynamics: tension > 0.6 ? 'mf' : 'mp',
      phrasing: 'staccato' as Phrasing,
      params: {
        attack: profile.melodyAttack,
        release: profile.melodyRelease,
      },
    });
  }
  return events;
}

/**
 * Гармонический слой (богатые пэды Deepchord/Fluxion, оркестровая скрипка Kalya/Zero Cult,
 * мягкое родес-дыхание Claro Intelecto).
 */
export function renderPsybientHarmony(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: PsybientStyleProfile,
  seed: number
): { events: FractalEvent[]; timbre: string } | null {
  // Разряженные аккорды с паузами между тактами, без перегруза микса.
  if (epoch % 2 === 1 && tension < 0.72) return null;
  if (seededRand(seed + epoch, 401) > profile.harmonyChance) return null;

  const timbreIdx = calculateMusiNum(Math.floor(epoch / 4), 29, seed, profile.harmonyTimbres.length);
  const timbre = profile.harmonyTimbres[timbreIdx];
  const root = chord.rootNote + 12;
  const third = chord.chordType === 'minor' ? 3 : 4;
  const seventh = chord.chordType === 'minor' ? 10 : 11;
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const pc = ((chord.rootNote % 12) + 12) % 12;
  const chordName = names[pc] + (chord.chordType === 'minor' ? 'm' : '');

  if (timbre === 'guitarChords' || timbre === 'yamahaChords') {
    const events: FractalEvent[] = [{
      type: 'harmony',
      note: wrapPsybientNote(root, profile),
      time: epoch % 4 === 2 ? 1.0 : 0,
      duration: 2.9,
      weight: clamp(profile.harmonyWeight + tension * 0.08, 0.36, 0.60),
      technique: 'hit' as Technique,
      dynamics: tension > 0.65 ? 'mf' : 'p',
      phrasing: 'legato' as Phrasing,
      chordName,
      params: { chordName, psybientHarmony: true },
    }];
    return { events, timbre };
  }

  // На тёплых пэдах/родесе/скрипках — мягкое дышащее тризвучие (без нагромождения).
  const intervals = (profile.id === 'kalya_monolake' && tension > 0.70)
    ? [0, 3, 6]
    : [0, third, 7, ...(tension > 0.60 ? [seventh] : [])];

  const events: FractalEvent[] = intervals.map((iv, i) => ({
    type: 'harmony',
    note: wrapPsybientNote(root + iv, profile),
    time: i === 0 ? 0 : 0.14 * i,
    duration: 3.3,
    weight: clamp(profile.harmonyWeight + tension * 0.08 - i * 0.04, 0.30, 0.60),
    technique: 'swell' as Technique,
    dynamics: tension > 0.68 ? 'mf' : 'p',
    phrasing: 'legato' as Phrasing,
    chordName,
    params: {
      attack: timbre === 'violin' ? 0.50 : 0.28,
      release: 1.8,
      chordName,
      psybientHarmony: true,
    },
  }));

  return { events, timbre };
}
