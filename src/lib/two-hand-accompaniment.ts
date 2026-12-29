/**
 * @fileOverview Two-Hand Accompaniment Engine V1.0 (Pilot: Cyber Blues).
 * #ЗАЧЕМ: Добавляет "левую руку" (унисон с басом, неспешные пассажи, арпеджио, ответы),
 *         не изменяя основную партию правой руки из аксиомы и удерживая минимум голосов.
 */

import type { FractalEvent, GhostChord, InstrumentPart } from '@/types/music';

export interface TwoHandContext {
  genre: string;
  mood?: string;
  epoch: number;
  seed: number;
  tension: number;
  chord: GhostChord;
  bassEvents: FractalEvent[];
  rightHandEvents: FractalEvent[];
  isSoloistResting?: boolean;
  melodyNoteCount?: number;
  target?: InstrumentPart;
  maxNotes?: number;
  constrainNote?: (note: number) => number;
}

const LEFT_HAND_MIN_MIDI = 40; // E2 — выше басового гула
const LEFT_HAND_MAX_MIDI = 62; // D4 — ниже основной мелодии

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

const pseudoRand = (seed: number, epoch: number, salt: number): number => {
  let x = (Math.imul(seed | 0, 374761393) + Math.imul(epoch | 0, 668265263) + Math.imul(salt | 0, 2147483647)) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
};

const defaultConstrainLeftHand = (midi: number): number => {
  let n = Math.round(midi);
  while (n < LEFT_HAND_MIN_MIDI) n += 12;
  while (n > LEFT_HAND_MAX_MIDI) n -= 12;
  return n;
};

const eventKey = (time: number, note: number): string =>
  `${Math.round(time * 20)}:${Math.round(note)}`;

const buildOccupiedSet = (events: FractalEvent[]): Set<string> => {
  const occupied = new Set<string>();
  for (const e of events) {
    occupied.add(eventKey(e.time, e.note));
  }
  return occupied;
};

const buildOccupiedTimes = (events: FractalEvent[]): Set<number> => {
  const times = new Set<number>();
  for (const e of events) {
    times.add(Math.round(e.time * 4)); // сетка 1/4 доли
  }
  return times;
};

const isDownbeat = (time: number): boolean => {
  const mod = Math.abs(time - Math.round(time));
  return mod < 0.08;
};

/**
 * Генерирует партию "левой руки" для одного такта.
 * Правая рука (аксиома) остаётся нетронутой.
 */
export function generateLeftHandLayer(ctx: TwoHandContext): FractalEvent[] {
  const g = String(ctx.genre || 'ambient').toLowerCase();
  const isCyberBlues = g === 'cyber_blues';
  const isDarkTrance = (g === 'trance' && String(ctx.mood || '').toLowerCase() === 'dark') || g === 'foundry';
  const target: InstrumentPart = ctx.target ?? 'accompaniment';
  const constrain = ctx.constrainNote ?? defaultConstrainLeftHand;
  const maxNotes = (isCyberBlues || isDarkTrance)
    ? clamp(ctx.maxNotes ?? 12, 1, 16)
    : clamp(ctx.maxNotes ?? 4, 1, 6);
  const tension = clamp(ctx.tension ?? 0.5, 0, 1);
  const occupied = buildOccupiedSet(ctx.rightHandEvents);

  // "Дыхание": на совсем низком напряжении и не в паузе солиста иногда пропускаем такт
  // Для Cyber Blues и Dark Trance не пропускаем такты, пока играет бас — держим гипнотическую/тяжёлую основу.
  if (!isCyberBlues && !isDarkTrance && tension < 0.2 && !ctx.isSoloistResting && ctx.epoch % 4 === 3) {
    return [];
  }

  let candidates: FractalEvent[] = [];

  if (isDarkTrance) {
    candidates = buildDarkTranceLeftHand(ctx, target, maxNotes, tension);
  } else if (g === 'cyber_blues' || g === 'blues') {
    candidates = buildBluesLeftHand(ctx, target, constrain, maxNotes, tension);
  } else if (g === 'ambient' || g === 'psybient') {
    candidates = buildAmbientArpLeftHand(ctx, target, constrain, Math.min(maxNotes, 3), tension);
  } else if (g === 'reggae') {
    candidates = buildReggaeBubbleLeftHand(ctx, target, constrain, Math.min(maxNotes, 2), tension);
  } else if (g === 'trance' || g === 'foundry') {
    candidates = buildOstinatoLeftHand(ctx, target, constrain, Math.min(maxNotes, 4), tension);
  }

  // Дедупликация против правой руки + жёсткий лимит нот на такт
  const result: FractalEvent[] = [];
  const selfSeen = new Set<string>();
  for (const ev of candidates.sort((a, b) => a.time - b.time)) {
    const key = eventKey(ev.time, ev.note);
    if (occupied.has(key) || selfSeen.has(key)) continue;
    selfSeen.add(key);
    result.push(ev);
    if (result.length >= maxNotes) break;
  }

  return result;
}

/**
 * Cyber Blues / Blues:
 * - Основной режим: унисон левой руки с басовым риффом на октаву выше (+12), мягче по весу.
 * - Контрастный режим (пауза солиста / разреженный такт): короткий блюзовый проигрыш-ответ.
 */
function buildBluesLeftHand(
  ctx: TwoHandContext,
  target: InstrumentPart,
  constrain: (n: number) => number,
  maxNotes: number,
  tension: number
): FractalEvent[] {
  const { bassEvents, epoch, seed, chord, isSoloistResting, melodyNoteCount = 0 } = ctx;
  const isCyberBlues = String(ctx.genre || '').toLowerCase() === 'cyber_blues';
  // Для Cyber Blues всегда дублируем бас по максимуму; answer — только когда баса вообще нет.
  const shouldPlayAnswer = isCyberBlues
    ? bassEvents.length === 0
    : (isSoloistResting || melodyNoteCount <= 1) && (bassEvents.length === 0 || epoch % 2 === 1);

  const constrainCyberUnison = (midi: number): number => {
    let n = Math.round(midi);
    while (n < 31) n += 12; // G1: держим полный диапазон баса для максимального унисона
    while (n > 58) n -= 12; // A#3: держим ниже основной мелодии
    return n;
  };
  const constrainCyberBaritone = (midi: number): number => {
    let n = Math.round(midi);
    while (n < 38) n += 12; // D2: для генеративных answer-фраз при отсутствии баса
    while (n > 58) n -= 12;
    return n;
  };

  // Режим 1: неспешный блюзовый ответ/проигрыш в паузах
  if (shouldPlayAnswer) {
    const scale = chord.chordType === 'minor' ? [0, 3, 5, 6, 7, 10] : [0, 3, 4, 5, 7, 10];
    const baseRoot = chord.rootNote - 12;
    const count = pseudoRand(seed, epoch, 11) > 0.45 ? 3 : 2;
    const ascending = pseudoRand(seed, epoch, 23) >= 0.5;
    const stepTimes = count === 3 ? [1.5, 2.5, 3.25] : [2.0, 3.0];
    const indices = ascending ? [0, 2, 4] : [4, 2, 0];

    return stepTimes.slice(0, count).map((time, i) => ({
      type: target,
      note: isCyberBlues
        ? constrainCyberBaritone(constrain(baseRoot + scale[indices[i % indices.length]]))
        : defaultConstrainLeftHand(constrain(baseRoot + scale[indices[i % indices.length]])),
      time,
      duration: isCyberBlues ? 0.65 : 0.75,
      weight: isCyberBlues ? clamp(0.48 + tension * 0.16, 0.42, 0.72) : clamp(0.38 + tension * 0.14, 0.3, 0.58),
      technique: 'pick',
      dynamics: isCyberBlues ? 'mf' : 'p',
      phrasing: isCyberBlues ? 'staccato' : 'legato',
      pan: isCyberBlues ? -0.28 : -0.22,
      params: {
        attack: isCyberBlues ? 0.008 : 0.03,
        release: isCyberBlues ? 0.45 : 0.7,
        drive: isCyberBlues ? clamp(0.56 + tension * 0.16, 0.52, 0.76) : 0.35,
        hand: 'left',
        handRole: 'answer'
      }
    }));
  }

  // Режим 2: унисон левой руки с басовой партией (для Cyber Blues — умный баритон-унисон)
  if (bassEvents.length === 0) return [];

  const uniqueBass: FractalEvent[] = [];
  const seenTimes = new Set<number>();
  const prioritized = [...bassEvents].sort((a, b) => {
    const da = isDownbeat(a.time) ? 0 : 1;
    const db = isDownbeat(b.time) ? 0 : 1;
    if (da !== db) return da - db;
    return (b.weight || 0) - (a.weight || 0);
  });

  for (const b of prioritized) {
    const slot = Math.round(b.time * 8);
    if (seenTimes.has(slot)) continue;
    seenTimes.add(slot);
    uniqueBass.push(b);
    if (uniqueBass.length >= maxNotes) break;
  }

  const unisonDrive = isCyberBlues
    ? clamp(0.80 + tension * 0.14, 0.78, 0.95)
    : clamp(0.38 + tension * 0.18, 0.3, 0.6);
  const weightScale = isCyberBlues ? 0.92 : 0.58;
  const weightCap = isCyberBlues ? 1.0 : 0.62;
  const unisonAttack = isCyberBlues ? 0.003 : 0.015;

  const isSparsePause = Boolean(isSoloistResting || melodyNoteCount <= 2);
  const isHighTension = tension >= 0.70;
  const isLowTension = tension < 0.35;
  const maxSpicePerBar = isSparsePause ? 2 : 1;
  let spiceUsed = 0;

  const sortedBass = uniqueBass.sort((a, b) => a.time - b.time);

  return sortedBass.map((b, idx) => {
    const baseNote = Math.round(b.note);
    let leftNote: number;
    let handRole: string;
    let weightMod = 1.0;

    if (isCyberBlues) {
      // Основа — полный прямой унисон с басом в той же октаве.
      leftNote = constrainCyberUnison(baseNote);
      handRole = 'max_bass_unison';

      // Сильную первую долю всегда держим монолитным унисоном; специи — на остальных долях.
      const canSpice = b.time >= 0.08 && spiceUsed < maxSpicePerBar;
      if (canSpice) {
        const roll = pseudoRand(seed, epoch, 300 + idx);
        const isLastNote = idx === sortedBass.length - 1;
        let spice: 'none' | 'fifth' | 'octave' = 'none';

        if (isSparsePause) {
          if (roll < 0.24) spice = 'octave';
          else if (roll < 0.42) spice = 'fifth';
        } else if (isHighTension) {
          if (roll < 0.22) spice = 'fifth';
          else if (roll < 0.34) spice = 'octave';
        } else if (isLowTension) {
          if (roll < 0.18) spice = 'octave';
        } else if (isLastNote || !isDownbeat(b.time)) {
          if (roll < 0.08) spice = 'fifth';
          else if (roll < 0.12) spice = 'octave';
        }

        if (spice === 'fifth') {
          leftNote = constrainCyberUnison(baseNote + 7);
          handRole = 'fifth_spice';
          weightMod = 1.04;
          spiceUsed++;
        } else if (spice === 'octave') {
          leftNote = constrainCyberUnison(baseNote + 12);
          handRole = 'octave_spice';
          weightMod = 0.94;
          spiceUsed++;
        }
      }
    } else {
      leftNote = defaultConstrainLeftHand(baseNote + 12);
      handRole = 'unison';
    }

    return {
      type: target,
      note: leftNote,
      time: b.time,
      duration: clamp((b.duration || 0.4) * (isCyberBlues ? 0.92 : 0.85), 0.16, 1.8),
      weight: clamp((b.weight || 0.85) * weightScale * weightMod, isCyberBlues ? 0.55 : 0.28, weightCap),
      technique: 'pick',
      dynamics: isCyberBlues ? 'ff' : 'mf',
      phrasing: 'staccato',
      pan: isCyberBlues ? -0.22 : -0.25,
      params: {
        attack: unisonAttack,
        release: isCyberBlues ? 0.28 : 0.35,
        drive: unisonDrive,
        hand: 'left',
        handRole
      }
    };
  });
}

/**
 * Dark Trance:
 * - Основа: гипнотический прямой унисон с роллинг-басом (без блюзовых пауз-ответов).
 * - Артикуляция: очень короткий gated/acid стаккато-импульс + чередующееся стерео-панорамирование (±0.26).
 * - Специи: редкие октавные (+12) и квинтовые (+7) всплески по напряжению и паузам солиста.
 */
function buildDarkTranceLeftHand(
  ctx: TwoHandContext,
  target: InstrumentPart,
  maxNotes: number,
  tension: number
): FractalEvent[] {
  const { bassEvents, epoch, seed, isSoloistResting, melodyNoteCount = 0 } = ctx;
  if (bassEvents.length === 0) return [];

  const constrainDarkTrance = (midi: number): number => {
    let n = Math.round(midi);
    while (n < 28) n += 12; // E1: полный диапазон транс-баса
    while (n > 55) n -= 12; // G3: ниже основной лид-мелодии
    return n;
  };

  const uniqueBass: FractalEvent[] = [];
  const seenTimes = new Set<number>();
  const prioritized = [...bassEvents].sort((a, b) => {
    const da = isDownbeat(a.time) ? 0 : 1;
    const db = isDownbeat(b.time) ? 0 : 1;
    if (da !== db) return da - db;
    return (b.weight || 0) - (a.weight || 0);
  });

  for (const b of prioritized) {
    const slot = Math.round(b.time * 8);
    if (seenTimes.has(slot)) continue;
    seenTimes.add(slot);
    uniqueBass.push(b);
    if (uniqueBass.length >= maxNotes) break;
  }

  const isSparsePause = Boolean(isSoloistResting || melodyNoteCount <= 2);
  const isHighTension = tension >= 0.70;
  const isLowTension = tension < 0.35;
  const maxSpicePerBar = (isSparsePause || isHighTension) ? 2 : 1;
  let spiceUsed = 0;

  const sortedBass = uniqueBass.sort((a, b) => a.time - b.time);
  const acidDrive = clamp(0.72 + tension * 0.18, 0.70, 0.92);

  return sortedBass.map((b, idx) => {
    const baseNote = Math.round(b.note);
    let leftNote = constrainDarkTrance(baseNote);
    let handRole = 'dark_trance_unison';
    let weightMod = 1.0;

    // Первую долю всегда держим железным унисоном с бочкой и басом.
    const isOffbeat = !isDownbeat(b.time);
    if (b.time >= 0.08 && spiceUsed < maxSpicePerBar) {
      const roll = pseudoRand(seed, epoch, 500 + idx);
      let spice: 'none' | 'octave' | 'fifth' = 'none';

      if (isHighTension && isOffbeat) {
        if (roll < 0.24) spice = 'octave';
        else if (roll < 0.36) spice = 'fifth';
      } else if (isSparsePause && isOffbeat) {
        if (roll < 0.20) spice = 'octave';
        else if (roll < 0.34) spice = 'fifth';
      } else if (isLowTension && isOffbeat) {
        if (roll < 0.18) spice = 'octave';
      } else if (isOffbeat) {
        if (roll < 0.08) spice = 'octave';
        else if (roll < 0.12) spice = 'fifth';
      }

      if (spice === 'octave') {
        leftNote = constrainDarkTrance(baseNote + 12);
        handRole = 'acid_octave_spice';
        weightMod = 0.98;
        spiceUsed++;
      } else if (spice === 'fifth') {
        leftNote = constrainDarkTrance(baseNote + 7);
        handRole = 'dark_fifth_spice';
        weightMod = 1.04;
        spiceUsed++;
      }
    }

    return {
      type: target,
      note: leftNote,
      time: b.time,
      duration: clamp((b.duration || 0.25) * 0.80, 0.12, 0.72),
      weight: clamp((b.weight || 0.85) * 0.96 * weightMod, 0.58, 1.0),
      technique: 'hit',
      dynamics: 'ff',
      phrasing: 'staccato',
      pan: idx % 2 === 0 ? -0.28 : 0.28, // гипнотическое чередование L/R вокруг центрального баса
      params: {
        attack: 0.002,
        release: 0.16,
        drive: acidDrive,
        hand: 'left',
        handRole
      }
    };
  });
}

/**
 * Ambient / Psybient: редкие неспешные арпеджио на свободных долях (готово к подключению).
 */
function buildAmbientArpLeftHand(
  ctx: TwoHandContext,
  target: InstrumentPart,
  constrain: (n: number) => number,
  maxNotes: number,
  tension: number
): FractalEvent[] {
  const occupiedTimes = buildOccupiedTimes(ctx.rightHandEvents);
  const intervals = ctx.chord.chordType === 'minor' ? [0, 3, 7, 10] : [0, 4, 7, 11];
  const candidateTimes = [0.5, 1.5, 2.5, 3.25].filter(t => !occupiedTimes.has(Math.round(t * 4)));
  const count = Math.min(maxNotes, candidateTimes.length, tension > 0.5 ? 3 : 2);
  const baseRoot = ctx.chord.rootNote - 12;

  return candidateTimes.slice(0, count).map((time, i) => ({
    type: target,
    note: defaultConstrainLeftHand(constrain(baseRoot + intervals[(i + ctx.epoch) % intervals.length])),
    time,
    duration: 1.4,
    weight: clamp(0.3 + tension * 0.14, 0.25, 0.5),
    technique: 'swell',
    dynamics: 'p',
    phrasing: 'legato',
    pan: -0.25,
    params: { attack: 0.18, release: 1.4, hand: 'left', handRole: 'arp' }
  }));
}

/**
 * Reggae: скупая ответная поддержка на слабых долях (готово к подключению).
 */
function buildReggaeBubbleLeftHand(
  ctx: TwoHandContext,
  target: InstrumentPart,
  constrain: (n: number) => number,
  maxNotes: number,
  tension: number
): FractalEvent[] {
  const third = ctx.chord.chordType === 'minor' ? 3 : 4;
  const slots = [
    { time: 1.5, offset: third },
    { time: 3.5, offset: 7 }
  ];
  const baseRoot = ctx.chord.rootNote - 12;

  return slots.slice(0, maxNotes).map(s => ({
    type: target,
    note: defaultConstrainLeftHand(constrain(baseRoot + s.offset)),
    time: s.time,
    duration: 0.3,
    weight: clamp(0.36 + tension * 0.12, 0.28, 0.52),
    technique: 'hit',
    dynamics: 'mf',
    phrasing: 'staccato',
    pan: -0.22,
    params: { attack: 0.01, release: 0.22, hand: 'left', handRole: 'bubble' }
  }));
}

/**
 * Trance / Foundry: октавно-квинтовая остинато-подложка от баса (готово к подключению).
 */
function buildOstinatoLeftHand(
  ctx: TwoHandContext,
  target: InstrumentPart,
  constrain: (n: number) => number,
  maxNotes: number,
  tension: number
): FractalEvent[] {
  const baseRoot = ctx.bassEvents[0] ? ctx.bassEvents[0].note + 12 : ctx.chord.rootNote - 12;
  const slots = [0, 1, 2, 3];
  const offsets = [0, 7, 12, 7];

  return slots.slice(0, maxNotes).map((time, i) => ({
    type: target,
    note: defaultConstrainLeftHand(constrain(baseRoot + offsets[i % offsets.length])),
    time,
    duration: 0.45,
    weight: clamp(0.38 + tension * 0.18, 0.3, 0.6),
    technique: 'pulse',
    dynamics: 'mf',
    phrasing: 'staccato',
    pan: -0.2,
    params: { attack: 0.01, release: 0.3, hand: 'left', handRole: 'ostinato' }
  }));
}
