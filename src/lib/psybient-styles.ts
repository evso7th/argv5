/**
 * @fileOverview Psybient / Neurospace Style Profiles V3.0 — "Full Yello Electro-Noir Theatre".
 * #ЧТО: Переводит Нейроспейс в полноценный кинематографичный электро-нуар в духе Yello
 *       (*Way Down*, *Oh Yeah*, *The Race*, *Rubberbandman*, *Stella*):
 *       - Живые профили под настроения с `sax_tenor`, `sax_baritone`, `cs80`, `ep_rhodes`, `synth` и чистым `guitar_shineOn` (без `guitar_muffLead`).
 *       - Пружинистый октавный электро-бас с коротким релизом и хроматическими подходами на развороте 4-го такта.
 *       - Хлёсткие сухие стэбы с пинг-понг эхом, паузы-«провалы» (`air break` / `stop-drop`) и стерео-перкуссия Бориса Бланка.
 *       - 6 фирменных 4-тактовых архетипов Yello-хуков и равномерный хеш `seededRand` (вместо кластеризации `calculateMusiNum`).
 * #ЗАЧЕМ: Сделать Нейроспейс мгновенно узнаваемым, остроумным, упругим и дышащим — как настоящий трек Yello.
 * #ЭФФЕКТ: Чёткий грув с воздухом, цепкие хуки, контрастные тембры и живая стерео-перкуссия без каши.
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
    label: 'Yello Velvet (Stella)',
    melodyCeiling: 79,
    melodyFloor: 50,
    accompKeepProb: 0.62,
    accompBarChance: 0.80,
    monoCollapseChance: 0.30,
    harmonyChance: 0.38,
    harmonyWeight: 0.42,
    harmonyTimbres: ['ep_rhodes', 'guitarChords', 'synth_ambient_pad_lush'],
    melodyDefaultTimbre: 'cs80',
    melodyPeakTimbre: 'sax_tenor',
    melodyAttack: 0.014,
    melodyRelease: 1.05,
    bassStyle: 'dub_pulse',
    drumStyle: 'soft_dub',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_pd20',
    hatClosedSample: 'drum_25693__walter_odington__hackney-hat-1',
    hatOpenSample: 'drum_open_hh_top2',
    dubStabChance: 0.85,
    arpDensity: 0.74,
    mutationPool: ['none'],
    swingTicks: 0.16,
  },
  zero_cult: {
    id: 'zero_cult',
    label: 'Yello Midnight Noir',
    melodyCeiling: 76,
    melodyFloor: 48,
    accompKeepProb: 0.60,
    accompBarChance: 0.78,
    monoCollapseChance: 0.32,
    harmonyChance: 0.40,
    harmonyWeight: 0.44,
    harmonyTimbres: ['ep_rhodes', 'guitarChords', 'violin'],
    melodyDefaultTimbre: 'sax_tenor',
    melodyPeakTimbre: 'guitar_shineOn',
    melodyAttack: 0.012,
    melodyRelease: 1.15,
    bassStyle: 'melodic_prog',
    drumStyle: 'prog_dub',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_pd20',
    hatClosedSample: 'drum_closed_hi_hat_ghost',
    hatOpenSample: 'drum_open_hh_top2',
    dubStabChance: 0.86,
    arpDensity: 0.68,
    mutationPool: ['none'],
    swingTicks: 0.16,
  },
  deepchord_fluxion: {
    id: 'deepchord_fluxion',
    label: 'Yello Way Down Spy',
    melodyCeiling: 74,
    melodyFloor: 46,
    accompKeepProb: 0.56,
    accompBarChance: 0.76,
    monoCollapseChance: 0.28,
    harmonyChance: 0.40,
    harmonyWeight: 0.42,
    harmonyTimbres: ['ep_rhodes', 'guitarChords', 'organ_soft_jazz'],
    melodyDefaultTimbre: 'ep_rhodes',
    melodyPeakTimbre: 'sax_baritone',
    melodyAttack: 0.016,
    melodyRelease: 1.05,
    bassStyle: 'deep_sub',
    drumStyle: 'dub_techno',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_quality',
    hatClosedSample: 'drum_25688__walter_odington__brushed-bell-hat',
    hatOpenSample: 'drum_open_hh_top2',
    dubStabChance: 0.90,
    arpDensity: 0.64,
    mutationPool: ['none'],
    swingTicks: 0.18,
  },
  claro_detroit: {
    id: 'claro_detroit',
    label: 'Yello The Race Bounce',
    melodyCeiling: 79,
    melodyFloor: 52,
    accompKeepProb: 0.66,
    accompBarChance: 0.84,
    monoCollapseChance: 0.25,
    harmonyChance: 0.36,
    harmonyWeight: 0.42,
    harmonyTimbres: ['ep_rhodes', 'guitarChords', 'synth'],
    melodyDefaultTimbre: 'synth',
    melodyPeakTimbre: 'cs80',
    melodyAttack: 0.008,
    melodyRelease: 0.72,
    bassStyle: 'detroit_bounce',
    drumStyle: 'detroit_dub',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_pd23',
    hatClosedSample: 'drum_25693__walter_odington__hackney-hat-1',
    hatOpenSample: 'drum_open_hh_top2',
    dubStabChance: 0.90,
    arpDensity: 0.80,
    mutationPool: ['none'],
    swingTicks: 0.20,
  },
  kalya_monolake: {
    id: 'kalya_monolake',
    label: 'Yello Rubberbandman',
    melodyCeiling: 76,
    melodyFloor: 46,
    accompKeepProb: 0.56,
    accompBarChance: 0.74,
    monoCollapseChance: 0.38,
    harmonyChance: 0.36,
    harmonyWeight: 0.44,
    harmonyTimbres: ['violin', 'guitarChords', 'ep_rhodes'],
    melodyDefaultTimbre: 'sax_baritone',
    melodyPeakTimbre: 'synth',
    melodyAttack: 0.009,
    melodyRelease: 0.82,
    bassStyle: 'kalya_sub',
    drumStyle: 'kalya_monolake',
    kickSample: 'drum_kick_reso',
    altKickSample: 'drum_kick_quality',
    hatClosedSample: 'drum_25687__walter_odington__blip-hat',
    hatOpenSample: 'drum_25688__walter_odington__brushed-bell-hat',
    dubStabChance: 0.84,
    arpDensity: 0.62,
    mutationPool: ['none'],
    swingTicks: 0.14,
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

  const isAirBreak = barIn8 === 7 && tension < 0.62;
  const isStopDrop = barIn8 === 3 && tension >= 0.45;

  if (isAirBreak) {
    // Кинематографичный «провал» перед новой фразой — только воздух, сухой бэкбит и стерео-перкуссия Бориса Бланка.
    pushSnare(6, 0.56, 'drum_snare_off');
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => pushHat(t + (i % 2 ? swingBeat : 0), 0.36, i === 3, i % 2 ? 0.38 : -0.38));
  } else if (isStopDrop) {
    // Фирменный Yello stop-drop на 4-м такте: бочка обрывается на 3-й доле, оставляя резкий удар и пикап в новый квадрат.
    pushKick(0, 1.04);
    pushSnare(3, 0.66 + tension * 0.14, 'drum_snare_off');
    pushSnare(9, 0.78 + tension * 0.12, 'drum_snare');
    [1.5, 4.5, 7.5].forEach((t, i) => pushHat(t + (i % 2 ? swingBeat : 0), 0.42, i === 2, i % 2 ? 0.34 : -0.34));
  } else if (profile.drumStyle === 'soft_dub') {
    // Yello Velvet: пружинистая синкопа вместо ровного 4x4 + скинковый бэкбит
    [0, 7.5].forEach(t => pushKick(t, t === 0 ? 0.98 : 0.84));
    if (barIn4 % 2 === 1 && tension > 0.38) pushKick(4.5, 0.72);
    [3, 9].forEach(t => pushSnare(t, 0.58 + tension * 0.16, t === 3 ? 'drum_snare' : 'drum_snare_off'));
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => pushHat(t + (i % 2 ? swingBeat : 0), 0.42 + tension * 0.14, i === 3 && tension > 0.45, i % 2 ? 0.28 : -0.28));
  } else if (profile.drumStyle === 'prog_dub') {
    // Yello Midnight Noir: ночной электро-шаг с упругим синкопированным пинком
    [0, 4.5, 9].forEach(t => pushKick(t, t === 0 ? 1.02 : 0.86));
    if (barIn4 === 3) pushKick(10.5, 0.68);
    [3, 9].forEach(t => pushSnare(t, 0.66 + tension * 0.18));
    if (barIn4 % 2 === 1) pushSnare(7.5, 0.34, 'drum_snare_ghost_note');
    [1.5, 4.5, 7.5, 10.5].forEach((t, i) => pushHat(t + swingBeat, 0.46 + tension * 0.14, tension > 0.50 && i === 3, i % 2 ? 0.30 : -0.30));
  } else if (profile.drumStyle === 'dub_techno') {
    // Yello Way Down Spy: лаконичный качающий бэкбит с большим количеством воздуха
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
    // Yello The Race Bounce: задорный offbeat-кач (как skanking-пружина Yello)
    [0, 4.5, 7.5].forEach(t => pushKick(t, t === 0 ? 1.04 : 0.88));
    if (barIn4 % 2 === 1) pushKick(10.5, 0.76);
    [3, 9].forEach(t => pushSnare(t, 0.72 + tension * 0.16));
    [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5].forEach((t, i) => {
      const isOff = i % 2 === 1;
      pushHat(t + (isOff ? swingBeat : 0), isOff ? 0.54 + tension * 0.12 : 0.26, isOff && (i === 3 || i === 7), isOff ? 0.26 : -0.22);
    });
  } else {
    // Yello Rubberbandman: тёмный кинематографичный электро-грув с чётким half-time качем
    [0, 7.5].forEach(t => pushKick(t, t === 0 ? 1.06 : 0.88));
    if (barIn4 % 2 === 1) pushKick(10.5, 0.82);
    pushSnare(6, 0.78 + tension * 0.12);
    if (tension > 0.55) pushSnare(10.5, 0.36, 'drum_snare_ghost_note');
    [1.5, 3.75, 6, 8.25, 10.5].forEach((t, i) => {
      pushHat(t + (i % 2 ? swingBeat * 0.5 : 0), 0.34 + (i % 2 === 0 ? 0.12 : 0) + tension * 0.10, i === 4 && barIn4 >= 2, i % 2 === 0 ? -0.42 : 0.42);
    });
  }

  // Фирменные стерео-щелчки и пинг-понг перкуссия Бориса Бланка (равномерный seededRand вместо calculateMusiNum).
  const loadedPerc = ['drum_perc-001', 'drum_perc-002', 'drum_perc-005', 'drum_perc-006', 'drum_perc-009', 'drum_perc-012'];
  const loadedTubes = ['drum_tube-001', 'drum_tube-003', 'drum_tube-004', 'drum_tube-009', 'drum_tube-011', 'drum_tube-014', 'drum_tube-015', 'drum_tube-016', 'drum_tube-019', 'drum_tube-020'];
  const percSlots = [1.5, 4.5, 6.75, 10.5];
  percSlots.forEach((t, i) => {
    if (seededRand(seed + epoch, 70 + i) < 0.62 + tension * 0.22) {
      const rType = seededRand(seed + epoch, 90 + i);
      let sampleName: string;
      if (rType > 0.78) {
        sampleName = i % 2 === 0 ? 'drum_cymbal_bell1' : 'drum_cymbal_bell2';
      } else if (rType > 0.32) {
        sampleName = loadedTubes[Math.floor(seededRand(seed + epoch, 140 + i) * loadedTubes.length)];
      } else {
        sampleName = loadedPerc[Math.floor(seededRand(seed + epoch, 170 + i) * loadedPerc.length)];
      }
      events.push({
        type: sampleName as any,
        note: 60,
        time: (t + (i % 2 ? swingBeat * 0.5 : 0)) * TICK_TO_BEAT,
        duration: 0.13,
        weight: 0.50 + seededRand(seed + epoch, 110 + i) * 0.20,
        technique: 'hit' as Technique,
        dynamics: 'mp' as Dynamics,
        phrasing: 'staccato' as Phrasing,
        pan: i % 2 === 0 ? -0.62 : 0.62,
      });
    }
  });

  // Сухой парный пикап cowbell / tube в конце 4-го такта перед входом нового квадрата
  if (barIn4 === 3 && seededRand(seed + epoch, 131) < 0.84) {
    const bellSample = barIn8 % 2 === 0 ? 'drum_cowbell' : 'drum_cymbal_bell2';
    events.push({
      type: bellSample as any,
      note: 60,
      time: 9.75 * TICK_TO_BEAT,
      duration: 0.15,
      weight: 0.54 + tension * 0.10,
      technique: 'hit' as Technique,
      dynamics: 'mf' as Dynamics,
      phrasing: 'staccato' as Phrasing,
      pan: barIn8 >= 4 ? 0.54 : -0.54,
    });
    if (seededRand(seed + epoch, 137) < 0.62) {
      events.push({
        type: loadedTubes[Math.floor(seededRand(seed + epoch, 193) * loadedTubes.length)] as any,
        note: 60,
        time: 11.25 * TICK_TO_BEAT,
        duration: 0.13,
        weight: 0.52,
        technique: 'hit' as Technique,
        dynamics: 'mf' as Dynamics,
        phrasing: 'staccato' as Phrasing,
        pan: barIn8 >= 4 ? -0.54 : 0.54,
      });
    }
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
  // Строгий электро-фанк в духе Yello: плоская септима в миноре, чистая квинта/октава/секста в мажоре (без maj7 и тритонов!).
  const turn = chord.chordType === 'minor' ? 10 : 9;
  const barIn4 = ((epoch % 4) + 4) % 4;

  let steps: { t: number; iv: number; d: number; w: number; tech?: Technique }[];

  if (profile.bassStyle === 'dub_pulse') {
    // Way Down Velvet: гипнотический синкопированный октавно-квинтовый бас
    steps = barIn4 % 2 === 0
      ? [
          { t: 0, iv: 0, d: 1.0, w: 0.98, tech: 'pulse' },
          { t: 1.5, iv: 12, d: 0.65, w: 0.80, tech: 'pulse' },
          { t: 4.5, iv: 0, d: 0.9, w: 0.88, tech: 'pulse' },
          { t: 7.5, iv: fifth, d: 0.95, w: 0.92, tech: 'pulse' },
          { t: 10.5, iv: turn, d: 0.75, w: 0.84, tech: 'pulse' },
        ]
      : [
          { t: 0, iv: 0, d: 1.0, w: 0.98, tech: 'pulse' },
          { t: 4.5, iv: third, d: 0.85, w: 0.86, tech: 'pulse' },
          { t: 7.5, iv: 12, d: 0.75, w: 0.90, tech: 'pulse' },
          { t: 9.75, iv: fifth, d: 0.7, w: 0.84, tech: 'pulse' },
        ];
  } else if (profile.bassStyle === 'melodic_prog') {
    // Way Down Midnight: упругий нуар-рифф с чистым возвратом через квинту и терцию
    steps = barIn4 === 3
      ? [
          { t: 0, iv: 0, d: 0.95, w: 1.0, tech: 'pulse' },
          { t: 4.5, iv: turn, d: 0.85, w: 0.88, tech: 'pulse' },
          { t: 7.5, iv: fifth, d: 0.85, w: 0.92, tech: 'pulse' },
          { t: 9, iv: third, d: 0.85, w: 0.88, tech: 'pulse' },
          { t: 10.5, iv: 0, d: 0.75, w: 0.86, tech: 'pulse' },
        ]
      : [
          { t: 0, iv: 0, d: 1.0, w: 1.0, tech: 'pulse' },
          { t: 2.25, iv: 12, d: 0.6, w: 0.78, tech: 'pulse' },
          { t: 4.5, iv: 0, d: 0.85, w: 0.88, tech: 'pulse' },
          { t: 7.5, iv: fifth, d: 0.95, w: 0.92, tech: 'pulse' },
          { t: 10.5, iv: turn, d: 0.7, w: 0.84, tech: 'pulse' },
        ];
  } else if (profile.bassStyle === 'deep_sub') {
    // Way Down Noir: лаконичный, глубоко дышащий саб под бочку
    steps = [
      { t: 0, iv: 0, d: 1.4, w: 1.0, tech: 'pulse' },
      { t: 4.5, iv: 0, d: 0.8, w: 0.80, tech: 'pulse' },
      { t: 6, iv: barIn4 % 2 === 1 ? fifth : 0, d: 1.3, w: 0.90, tech: 'pulse' },
      { t: 10.5, iv: turn, d: 0.75, w: 0.82, tech: 'pulse' },
    ];
  } else if (profile.bassStyle === 'detroit_bounce') {
    // Way Down Bounce: прыгучий октавный электро-грув
    steps = [
      { t: 0, iv: 0, d: 0.85, w: 1.02, tech: 'pulse' },
      { t: 1.5, iv: 12, d: 0.6, w: 0.82, tech: 'pulse' },
      { t: 4.5, iv: 0, d: 0.75, w: 0.88, tech: 'pulse' },
      { t: 6, iv: third, d: 0.75, w: 0.86, tech: 'pulse' },
      { t: 7.5, iv: 12, d: 0.6, w: 0.86, tech: 'pulse' },
      { t: 9, iv: fifth, d: 0.85, w: 0.94, tech: 'pulse' },
      { t: 10.5, iv: turn, d: 0.65, w: 0.84, tech: 'pulse' },
    ];
  } else {
    // Way Down Shadow: тяжёлый, чёткий нуар-пульс (без диссонантных тритонов)
    steps = [
      { t: 0, iv: 0, d: 1.45, w: 1.04, tech: 'pulse' },
      { t: 4.5, iv: 0, d: 0.75, w: 0.84, tech: 'pulse' },
      { t: 7.5, iv: barIn4 === 3 ? third : fifth, d: 1.1, w: 0.94, tech: 'pulse' },
      { t: 10.5, iv: turn, d: 0.8, w: 0.86, tech: 'pulse' },
    ];
  }

  // Хроматический подход на последнем тике 4-го такта — фирменный пружинный разворот Yello обратно в тонику!
  if (barIn4 === 3) {
    steps = [
      ...steps.filter(s => s.t < 10.2),
      { t: 10.25, iv: turn, d: 0.52, w: 0.88, tech: 'pulse' },
      { t: 11.2, iv: 11, d: 0.50, w: 0.92, tech: 'pulse' },
    ];
  }

  return steps.map(s => ({
    type: 'bass',
    note: constrainBass(root + s.iv),
    time: s.t * TICK_TO_BEAT,
    duration: Math.min(0.95, s.d * 0.82) * TICK_TO_BEAT,
    weight: clamp(s.w * (0.9 + tension * 0.1), 0.72, 1.12),
    technique: (s.tech || 'pulse') as Technique,
    dynamics: (s.w >= 0.95 ? 'f' : 'mf') as Dynamics,
    phrasing: 'staccato' as Phrasing,
    params: {
      attack: 0.006,
      release: 0.19,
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

  let root = chord.rootNote + 12;
  while (root > 64) root -= 12;
  while (root < 52) root += 12;
  // Чистые упругие трезвучия без мутных maj7/min7 кластеров — классический Yello-стэб.
  const intervals = chord.chordType === 'minor' ? [0, 3, 7] : [0, 4, 7];
  const events: FractalEvent[] = [];

  const anchorTick = [1.5, 4.5, 7.5][((epoch % 3) + 3) % 3];
  const echoes = [0, 2.25, 4.5];

  echoes.forEach((delay, echoIdx) => {
    const t = anchorTick + delay;
    if (t >= TICKS_PER_BAR - 0.5) return;
    const decay = Math.pow(0.55, echoIdx);
    const voicing = echoIdx === 2 ? intervals.slice(0, 2) : intervals;
    voicing.forEach(iv => {
      events.push({
        type: 'accompaniment',
        note: root + iv,
        time: t * TICK_TO_BEAT,
        duration: (echoIdx === 0 ? 0.34 : 0.24) * TICK_TO_BEAT,
        weight: clamp((0.52 + tension * 0.12) * decay, 0.20, 0.68),
        technique: 'hit' as Technique,
        dynamics: echoIdx === 0 ? 'mf' : 'p',
        phrasing: 'staccato' as Phrasing,
        pan: echoIdx === 0 ? -0.55 : (echoIdx === 1 ? 0.58 : -0.35),
        params: {
          attack: 0.006,
          release: 0.24 + echoIdx * 0.12,
          isDubStab: true,
          echoTap: echoIdx,
        },
      });
    });
  });

  return events;
}

/**
 * Разряженный акустический пианист в духе Yello: только чистые аккордовые опоры.
 */
export function renderPsybientArpeggio(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: PsybientStyleProfile,
  seed: number
): FractalEvent[] {
  const sparseChance = clamp(profile.arpDensity * 0.62, 0.36, 0.56);
  if (epoch % 2 === 1 && tension < 0.62 && seededRand(seed + epoch, 309) > 0.32) return [];
  if (seededRand(seed + epoch, 307) > sparseChance) return [];

  let root = chord.rootNote + 12;
  while (root > 67) root -= 12;
  while (root < 55) root += 12;
  const third = chord.chordType === 'minor' ? 3 : 4;
  // Чистые пентатонические/трезвучные ступени (без maj7 столкновений).
  const scale = chord.chordType === 'minor' ? [0, third, 7, 10, 12] : [0, third, 7, 9, 12];
  const slots = epoch % 2 === 0 ? [1.5, 6.0, 9.75] : [3.0, 7.5, 10.5];
  const count = tension > 0.68 ? 3 : 2;
  const barIn4 = ((epoch % 4) + 4) % 4;

  const events: FractalEvent[] = [];
  for (let i = 0; i < count; i++) {
    const t = slots[i];
    const deg = scale[(i + barIn4) % scale.length];
    events.push({
      type: 'pianoAccompaniment',
      note: root + deg,
      time: t * TICK_TO_BEAT,
      duration: (i === count - 1 ? 1.8 : 1.1) * TICK_TO_BEAT,
      weight: clamp(0.40 + (i === 0 ? 0.06 : 0) + tension * 0.08, 0.34, 0.56),
      technique: 'hit' as Technique,
      dynamics: 'mp' as Dynamics,
      phrasing: 'legato' as Phrasing,
      pan: i % 2 === 0 ? -0.26 : 0.26,
      params: {
        attack: 0.012,
        release: 0.90,
        isPsybientSparsePiano: true,
      },
    });
  }

  if (seededRand(seed + epoch, 317) < 0.28) {
    events.push({
      type: 'pianoAccompaniment',
      note: root + third,
      time: slots[0] * TICK_TO_BEAT,
      duration: 2.2 * TICK_TO_BEAT,
      weight: 0.36,
      technique: 'hit' as Technique,
      dynamics: 'p' as Dynamics,
      phrasing: 'legato' as Phrasing,
      pan: 0.14,
      params: { attack: 0.014, release: 0.95, isPsybientSparsePiano: true },
    });
  }

  return events;
}

/**
 * Запоминающийся 4-тактовый синт-хук в духе Yello («Way Down» / «Oh Yeah» / «The Race»):
 * цепкий повторяющийся мотив в чистой минорной/мажорной пентатонике, вместо случайных нот.
 */
export function renderPsybientFallbackMelody(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: PsybientStyleProfile,
  seed: number
): FractalEvent[] {
  const phraseIdx = Math.floor(epoch / 4);
  const barIn4 = ((epoch % 4) + 4) % 4;
  const isMinor = chord.chordType === 'minor';

  let baseRoot = chord.rootNote + 12;
  while (baseRoot > 69) baseRoot -= 12;
  while (baseRoot < 57) baseRoot += 12;

  const third = isMinor ? 3 : 4;
  const fifth = 7;
  const color = isMinor ? 10 : 9;
  const archetype = Math.floor(seededRand(seed + phraseIdx * 17, 613) * 6);

  type HookStep = { t: number; iv: number; d: number; w: number; tech?: Technique };
  let steps: HookStep[] = [];

  if (archetype === 0) {
    // 1. Way Down Noir Hook: лаконичный вопрос-ответ с фирменными паузами
    steps = barIn4 === 0
      ? [{ t: 0, iv: 0, d: 1.5, w: 0.88 }, { t: 4.5, iv: fifth, d: 1.2, w: 0.92 }, { t: 7.5, iv: third, d: 1.8, w: 0.86 }]
      : barIn4 === 1
        ? [{ t: 1.5, iv: fifth, d: 1.2, w: 0.88 }, { t: 4.5, iv: color, d: 1.5, w: 0.94 }, { t: 9, iv: fifth, d: 1.8, w: 0.86 }]
        : barIn4 === 2
          ? [{ t: 0, iv: 12, d: 1.8, w: 0.96 }, { t: 4.5, iv: color, d: 1.0, w: 0.88 }, { t: 7.5, iv: fifth, d: 1.8, w: 0.90 }]
          : [{ t: 0, iv: third, d: 1.2, w: 0.86 }, { t: 4.5, iv: 0, d: 3.0, w: 0.90 }];
  } else if (archetype === 1) {
    // 2. Boris Blank Bounce: игривая октавно-квинтовая перекличка
    steps = barIn4 % 2 === 0
      ? [{ t: 0, iv: fifth, d: 0.9, w: 0.88 }, { t: 3, iv: fifth, d: 0.9, w: 0.82 }, { t: 6, iv: color, d: 1.2, w: 0.92 }, { t: 9, iv: 12, d: 1.5, w: 0.94 }]
      : barIn4 === 1
        ? [{ t: 0, iv: color, d: 1.0, w: 0.90 }, { t: 4.5, iv: fifth, d: 1.5, w: 0.88 }, { t: 9, iv: third, d: 1.5, w: 0.84 }]
        : [{ t: 0, iv: fifth, d: 1.0, w: 0.88 }, { t: 3, iv: third, d: 1.0, w: 0.84 }, { t: 6, iv: 0, d: 2.8, w: 0.90 }];
  } else if (archetype === 2) {
    // 3. Midnight Cruise: широкая, уверенная мелодия поверх электро-грува
    steps = barIn4 === 0
      ? [{ t: 0, iv: third, d: 2.2, w: 0.88 }, { t: 6, iv: fifth, d: 2.5, w: 0.92 }]
      : barIn4 === 1
        ? [{ t: 0, iv: fifth, d: 2.0, w: 0.90 }, { t: 4.5, iv: color, d: 2.2, w: 0.94 }]
        : barIn4 === 2
          ? [{ t: 0, iv: 12, d: 2.4, w: 0.96 }, { t: 6, iv: fifth, d: 2.2, w: 0.88 }]
          : [{ t: 0, iv: third, d: 1.5, w: 0.84 }, { t: 4.5, iv: 0, d: 3.2, w: 0.90 }];
  } else if (archetype === 3) {
    // 4. Electro Staccato Call: чёткий танцевальный хук на 4 ноты
    steps = barIn4 % 2 === 0
      ? [{ t: 1.5, iv: 0, d: 0.8, w: 0.86 }, { t: 3, iv: third, d: 0.8, w: 0.88 }, { t: 6, iv: fifth, d: 1.2, w: 0.94 }, { t: 9.75, iv: color, d: 1.0, w: 0.90 }]
      : [{ t: 1.5, iv: fifth, d: 0.9, w: 0.90 }, { t: 4.5, iv: third, d: 1.0, w: 0.86 }, { t: 7.5, iv: 0, d: 2.0, w: 0.92 }];
  } else if (archetype === 4) {
    // 5. Oh Yeah Punch: тяжёлая синкопированная брасс-перекличка с длинным хвостом
    steps = barIn4 % 2 === 0
      ? [{ t: 0, iv: 0, d: 1.8, w: 0.96 }, { t: 6, iv: color, d: 0.9, w: 0.92 }, { t: 7.5, iv: fifth, d: 2.0, w: 0.90 }]
      : barIn4 === 1
        ? [{ t: 0, iv: third, d: 1.2, w: 0.88 }, { t: 4.5, iv: 0, d: 1.0, w: 0.90 }, { t: 9, iv: fifth, d: 1.6, w: 0.88 }]
        : [{ t: 0, iv: 0, d: 0.9, w: 0.94 }, { t: 3, iv: 0, d: 0.9, w: 0.90 }, { t: 6, iv: 12, d: 2.6, w: 0.98 }];
  } else {
    // 6. The Race Engine: упругий восьмушечный разгон и резкий стоп в тонику
    steps = barIn4 === 0
      ? [{ t: 0, iv: 0, d: 0.7, w: 0.90 }, { t: 1.5, iv: third, d: 0.7, w: 0.86 }, { t: 3, iv: fifth, d: 0.8, w: 0.92 }, { t: 6, iv: color, d: 1.0, w: 0.94 }, { t: 9, iv: fifth, d: 1.2, w: 0.88 }]
      : barIn4 === 1
        ? [{ t: 0, iv: 12, d: 0.9, w: 0.96 }, { t: 3, iv: color, d: 0.8, w: 0.90 }, { t: 6, iv: fifth, d: 1.2, w: 0.92 }, { t: 9.75, iv: third, d: 0.9, w: 0.86 }]
        : barIn4 === 2
          ? [{ t: 1.5, iv: fifth, d: 0.8, w: 0.90 }, { t: 4.5, iv: color, d: 0.8, w: 0.92 }, { t: 7.5, iv: 12, d: 1.5, w: 0.96 }]
          : [{ t: 0, iv: third, d: 0.8, w: 0.88 }, { t: 2.25, iv: fifth, d: 0.8, w: 0.90 }, { t: 4.5, iv: 0, d: 2.8, w: 0.96 }];
  }

  const phraseMin = Math.min(...steps.map(s => baseRoot + s.iv));
  const phraseMax = Math.max(...steps.map(s => baseRoot + s.iv));
  let shift = 0;
  if (phraseMin < profile.melodyFloor) shift = 12;
  else if (phraseMax > profile.melodyCeiling) shift = -12;

  return steps.map((s) => ({
    type: 'melody',
    note: baseRoot + s.iv + shift,
    time: s.t * TICK_TO_BEAT,
    duration: s.d * TICK_TO_BEAT,
    weight: clamp(s.w * (0.94 + tension * 0.08), 0.78, 0.98),
    technique: (s.tech || 'pick') as Technique,
    dynamics: tension > 0.6 ? 'mf' : 'mp',
    phrasing: 'legato' as Phrasing,
    params: {
      attack: profile.melodyAttack,
      release: profile.melodyRelease,
      isYelloHook: true,
    },
  }));
}

/**
 * Разряженный гармонический слой — только чистые трезвучия (никаких уменьшённых [0,3,6] и maj7).
 */
export function renderPsybientHarmony(
  epoch: number,
  chord: GhostChord,
  tension: number,
  profile: PsybientStyleProfile,
  seed: number
): { events: FractalEvent[]; timbre: string } | null {
  if (epoch % 2 === 1 && tension < 0.72) return null;
  if (seededRand(seed + epoch, 401) > profile.harmonyChance) return null;

  const timbreIdx = Math.floor(seededRand(seed, Math.floor(epoch / 4) * 37 + 409) * profile.harmonyTimbres.length);
  const timbre = profile.harmonyTimbres[timbreIdx];
  let root = chord.rootNote + 12;
  while (root > 64) root -= 12;
  while (root < 52) root += 12;
  const third = chord.chordType === 'minor' ? 3 : 4;
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const pc = ((chord.rootNote % 12) + 12) % 12;
  const chordName = names[pc] + (chord.chordType === 'minor' ? 'm' : '');

  if (timbre === 'guitarChords' || timbre === 'yamahaChords') {
    const events: FractalEvent[] = [{
      type: 'harmony',
      note: root,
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

  // Чистое, собранное трезвучие (опционально b7 только в миноре при высоком напряжении).
  const intervals = (chord.chordType === 'minor' && tension > 0.72)
    ? [0, third, 7, 10]
    : [0, third, 7];

  const events: FractalEvent[] = intervals.map((iv, i) => ({
    type: 'harmony',
    note: root + iv,
    time: i === 0 ? 0 : 0.08 * i,
    duration: 3.1,
    weight: clamp(profile.harmonyWeight + tension * 0.06 - i * 0.04, 0.28, 0.56),
    technique: 'swell' as Technique,
    dynamics: tension > 0.68 ? 'mf' : 'p',
    phrasing: 'legato' as Phrasing,
    chordName,
    params: {
      attack: timbre === 'violin' ? 0.45 : 0.24,
      release: 1.4,
      chordName,
      psybientHarmony: true,
    },
  }));

  return { events, timbre };
}
