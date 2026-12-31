/**
 * @fileOverview Pure Declarative Heritage Genetics Engine (`heritage-genetics.ts`).
 * #ЧТО: Изолированный функциональный слой музыкальной генетики, работающий поверх результата
 *       `fractalMusicEngine.evolve()` без изменения кода 7 жанровых «мозгов»:
 *       - строгий подбор совместимых родителей (`ignored !== true`, жанр, настроение, tension);
 *       - два музыкальных кроссовера («Ритм×Контур» и «Вопрос×Ответ») с темой на 4–8 тактов;
 *       - диатонические (ладовые) мутации вместо хроматических поломок;
 *       - турнирный жанрово-ладовый арбитр красоты (`scoreMelodyCandidate`);
 *       - жёсткая защита инвариантов (полифония рук и обязательная мелодия).
 * #ЗАЧЕМ: Сделать музыку более красивой, уникальной и верной жанру/настроению при нулевой
 *         переделке работающего ядра и мгновенном 1-в-1 откате через флаг `enabled: false`.
 * #ЭФФЕКТ: Веса кроссовера и арбитра калибруются отдельно под жанр и настроение, с анти-фальшь гейтом
 *          консонанса и дедупликацией слотов; при выключении `enabled` возвращается исходный результат 1-в-1.
 */

import type { FractalEvent, Genre, GhostChord, Mood } from '@/types/music';
import {
  DEFAULT_GENETICS_FLAGS,
  SCALE_TEMPLATES_BY_MOOD_GROUP,
  getResolvedGeneticsProfile,
  getMoodGroup,
  isGenreCompatible,
  type CrossoverStrategy,
  type DiatonicMutationStrategy,
  type GeneticsFlags,
  type GenreGeneticsProfile,
} from './genetics-config';
import {
  DEGREE_TO_SEMITONE,
  MODE_SEMITONES,
  TICK_TO_BEAT,
  TICKS_PER_BAR,
  decompressCompactPhrase,
} from './music-theory';

export interface GeneticsBarContext {
  genre: Genre | string;
  mood: Mood | string;
  barCount: number;
  barDuration: number;
  seed: number;
  tension: number;
  currentChord: GhostChord | null | undefined;
  nativeScale?: string | null;
  activeAnchorId?: string | null;
  cloudAxioms: any[];
  useHeritage: boolean;
  /** Если true — строгий режим одного выбранного донора: кроссовер выключен, бережная полировка. */
  isStrictAnchor?: boolean;
  flags?: Partial<GeneticsFlags>;
}

export interface GeneticsDiagnostic {
  applied: boolean;
  strategy: string;
  score: number;
  originalScore: number;
  parentId?: string | null;
  candidatesEvaluated: number;
}

export interface GeneticsResult {
  events: FractalEvent[];
  meta: GeneticsDiagnostic;
}

interface ThemeState {
  seed: number;
  genre: string;
  mood: string;
  blockIndex: number;
  chosenStrategy: string;
  parentAxiom: any | null;
  parentId: string | null;
}

const BLUE_INTERVALS = new Set([3, 6, 10]); // b3, b5, b7
const CONSONANT_INTERVALS = new Set([0, 3, 4, 5, 7, 8, 9]);

function createSeededRng(seed: number): () => number {
  let state = (Math.floor(seed) >>> 0) || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function mod12(n: number): number {
  return ((Math.round(n) % 12) + 12) % 12;
}

function isMelodyEvent(e: FractalEvent): boolean {
  return e.type === 'melody';
}

function isBassEvent(e: FractalEvent): boolean {
  return e.type === 'bass';
}

export function resolveScaleSemitones(
  nativeScale: string | null | undefined,
  mood: Mood | string,
  genre: Genre | string
): number[] {
  const s = String(nativeScale || '').toLowerCase().trim();
  if (s.includes('blues')) return [0, 3, 5, 6, 7, 10];
  if (s.includes('pentatonic') && s.includes('min')) return [0, 3, 5, 7, 10];
  if (s.includes('pentatonic') && s.includes('maj')) return [0, 2, 4, 7, 9];
  for (const modeName of Object.keys(MODE_SEMITONES)) {
    if (s.includes(modeName)) return MODE_SEMITONES[modeName];
  }
  if (s.includes('major') || s.includes('maj')) return MODE_SEMITONES.ionian;
  if (s.includes('minor') || s.includes('min')) return MODE_SEMITONES.aeolian;
  if (String(genre).toLowerCase() === 'blues') return [0, 3, 5, 6, 7, 10];
  const group = getMoodGroup(mood);
  return SCALE_TEMPLATES_BY_MOOD_GROUP[group] || MODE_SEMITONES.aeolian;
}

function getChordPitchClasses(chord: GhostChord | null | undefined, profile: GenreGeneticsProfile): Set<number> {
  const root = mod12(chord?.rootNote ?? 60);
  const t = chord?.chordType || 'minor';
  const pcs = new Set<number>([root, mod12(root + 7)]);
  if (t === 'major' || t === 'dominant') pcs.add(mod12(root + 4));
  else pcs.add(mod12(root + 3));
  if (t === 'diminished') {
    pcs.delete(mod12(root + 7));
    pcs.add(mod12(root + 6));
  }
  if (t === 'dominant' || profile.allowBlueNotes) {
    pcs.add(mod12(root + 10));
  }
  return pcs;
}

function snapToScale(note: number, rootPc: number, scale: number[], bounds: { min: number; max: number }): number {
  let n = Math.round(note);
  while (n < bounds.min) n += 12;
  while (n > bounds.max) n -= 12;

  const rel = mod12(n - rootPc);
  if (scale.includes(rel)) return n;

  let bestDelta = 12;
  for (const deg of scale) {
    let diff = deg - rel;
    if (diff > 6) diff -= 12;
    if (diff < -6) diff += 12;
    if (Math.abs(diff) < Math.abs(bestDelta)) bestDelta = diff;
  }
  let snapped = n + bestDelta;
  while (snapped < bounds.min) snapped += 12;
  while (snapped > bounds.max) snapped -= 12;
  return snapped;
}

function snapToChordTone(note: number, chordPcs: Set<number>, bounds: { min: number; max: number }): number {
  let n = Math.round(note);
  let best = n;
  let bestDist = 99;
  for (let d = -6; d <= 6; d++) {
    const cand = n + d;
    if (chordPcs.has(mod12(cand)) && Math.abs(d) < bestDist) {
      bestDist = Math.abs(d);
      best = cand;
    }
  }
  while (best < bounds.min) best += 12;
  while (best > bounds.max) best -= 12;
  return best;
}

function cloneEvent(e: FractalEvent): FractalEvent {
  return {
    ...e,
    params: e.params ? { ...e.params } : undefined,
  };
}

function parseAxiomNotes(axiom: any): Array<{ t: number; d: number; semitone: number }> {
  if (!axiom || !Array.isArray(axiom.phrase) || axiom.phrase.length === 0) return [];
  try {
    const isObjectPhrase = typeof axiom.phrase[0] === 'object' && axiom.phrase[0] !== null;
    const rawList = isObjectPhrase ? axiom.phrase : decompressCompactPhrase(axiom.phrase);
    if (!Array.isArray(rawList)) return [];
    return rawList
      .filter((n) => n && typeof n.t === 'number' && isFinite(n.t))
      .map((n) => ({
        t: n.t,
        d: Math.max(0.5, Number(n.d) || 1),
        semitone: typeof n.deg === 'number' ? n.deg : (DEGREE_TO_SEMITONE[n.deg] ?? 0),
      }))
      .sort((a, b) => a.t - b.t);
  } catch {
    return [];
  }
}

export function pickCompatibleParentAxiom(
  cloudAxioms: any[],
  role: 'melody' | 'pianoAccompaniment',
  context: { genre: string; mood: string; tension: number; activeAnchorId?: string | null },
  profile: GenreGeneticsProfile,
  rng: () => number
): any | null {
  if (!Array.isArray(cloudAxioms) || cloudAxioms.length === 0) return null;
  const moodGroup = getMoodGroup(context.mood);
  const anchorNorm = String(context.activeAnchorId || '').toLowerCase().trim();

  const matchesRole = (ax: any) => {
    const r = String(ax?.role || '').toLowerCase();
    if (role === 'melody') return r === 'melody';
    return r.includes('piano') || r.includes('accomp');
  };

  const baseCandidates = cloudAxioms.filter((ax) => {
    if (!ax || ax.ignored === true) return false;
    if (!matchesRole(ax)) return false;
    return isGenreCompatible(context.genre, ax.genre, profile.compatibleGenres);
  });
  if (baseCandidates.length === 0) return null;

  // Сначала ищем совпадение по группе настроения, затем по напряжению и отличию от текущего донора (для уникальности).
  const moodMatched = baseCandidates.filter((ax) => {
    const mList = Array.isArray(ax.mood) ? ax.mood : (ax.mood ? [ax.mood] : []);
    if (mList.length === 0) return true;
    return mList.some((m: string) => getMoodGroup(m) === moodGroup || String(m).toLowerCase() === String(context.mood).toLowerCase());
  });
  const pool = moodMatched.length > 0 ? moodMatched : baseCandidates;

  const crossComp = anchorNorm
    ? pool.filter((ax) => String(ax.compositionId || '').toLowerCase().trim() !== anchorNorm)
    : pool;
  const finalPool = crossComp.length > 0 ? crossComp : pool;

  const scored = finalPool
    .map((ax) => {
      const vecT = typeof ax.vector?.t === 'number' ? ax.vector.t : 0.5;
      const diff = Math.abs(vecT - context.tension) + rng() * 0.14;
      return { ax, diff };
    })
    .sort((a, b) => a.diff - b.diff);

  const topK = Math.min(8, scored.length);
  return scored[Math.floor(rng() * topK)].ax;
}

function applyDiatonicInversion(
  melody: FractalEvent[],
  rootPc: number,
  scale: number[],
  bounds: { min: number; max: number }
): FractalEvent[] {
  if (melody.length < 2) return melody.map(cloneEvent);
  const pivot = melody[0].note;
  return melody.map((e) => {
    const inverted = pivot - (e.note - pivot);
    return {
      ...cloneEvent(e),
      note: snapToScale(inverted, rootPc, scale, bounds),
    };
  });
}

function applyOctaveEcho(
  melody: FractalEvent[],
  bounds: { min: number; max: number },
  rng: () => number
): FractalEvent[] {
  if (melody.length < 2) return melody.map(cloneEvent);
  return melody.map((e, i) => {
    const next = cloneEvent(e);
    if (i === 0 || rng() > 0.45) return next;
    if (next.note - 12 >= bounds.min) next.note -= 12;
    else if (next.note + 12 <= bounds.max) next.note += 12;
    return next;
  });
}

function applyChordTonePull(
  melody: FractalEvent[],
  chordPcs: Set<number>,
  bounds: { min: number; max: number }
): FractalEvent[] {
  return melody.map((e) => {
    const next = cloneEvent(e);
    const beatPos = e.time % 4;
    const isStrongBeat = Math.abs(beatPos) < 0.25 || Math.abs(beatPos - 2) < 0.25;
    if (isStrongBeat && !chordPcs.has(mod12(next.note))) {
      next.note = snapToChordTone(next.note, chordPcs, bounds);
    }
    return next;
  });
}

function applyPassingTone(
  melody: FractalEvent[],
  rootPc: number,
  scale: number[],
  bounds: { min: number; max: number },
  profile: GenreGeneticsProfile
): FractalEvent[] {
  const sorted = melody.map(cloneEvent).sort((a, b) => a.time - b.time);
  if (sorted.length === 0 || sorted.length >= profile.targetDensity.max) return sorted;

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    const interval = b.note - a.note;
    const gap = b.time - a.time;
    if (Math.abs(interval) >= 3 && Math.abs(interval) <= 7 && gap >= 0.9) {
      const midNote = snapToScale(a.note + Math.sign(interval) * 2, rootPc, scale, bounds);
      const pass: FractalEvent = {
        ...cloneEvent(a),
        note: midNote,
        time: a.time + gap * 0.5,
        duration: Math.max(0.2, Math.min(a.duration * 0.55, gap * 0.45)),
        weight: Math.max(0.25, a.weight * 0.72),
        dynamics: 'p',
        params: { ...(a.params || {}), isGeneticPassing: true },
      };
      sorted.splice(i + 1, 0, pass);
      break;
    }
  }
  return sorted;
}

function applyGentleJitter(melody: FractalEvent[], barDurationBeats: number, rng: () => number): FractalEvent[] {
  const maxBeat = Math.max(1, barDurationBeats - 0.15);
  return melody.map((e) => {
    const next = cloneEvent(e);
    if (next.time < 0.2) return next; // Сохраняем сильную долю такта
    const shift = (rng() - 0.5) * 0.18;
    next.time = Math.max(0.15, Math.min(maxBeat, next.time + shift));
    return next;
  });
}

function applyRhythmicStretch(melody: FractalEvent[], barBeats: number): FractalEvent[] {
  const sorted = melody.map(cloneEvent).sort((a, b) => a.time - b.time);
  return sorted.map((e, i) => {
    const nextStart = i < sorted.length - 1 ? sorted[i + 1].time : barBeats;
    const maxDur = Math.max(0.2, nextStart - e.time - 0.05);
    return {
      ...e,
      duration: Math.min(maxDur, Math.max(e.duration, e.duration * 1.35)),
    };
  });
}

function crossoverRhythmContour(
  melody: FractalEvent[],
  parentAxiom: any,
  barOffset: number,
  rootPc: number,
  scale: number[],
  bounds: { min: number; max: number }
): FractalEvent[] {
  const parentNotes = parseAxiomNotes(parentAxiom);
  if (parentNotes.length === 0 || melody.length === 0) return melody.map(cloneEvent);

  const maxTick = Math.max(TICKS_PER_BAR, Math.ceil((parentNotes[parentNotes.length - 1].t + 1) / TICKS_PER_BAR) * TICKS_PER_BAR);
  const startTick = ((barOffset * TICKS_PER_BAR) % maxTick);
  const slice = parentNotes.filter((n) => n.t >= startTick && n.t < startTick + TICKS_PER_BAR);
  const contour = slice.length > 0 ? slice : parentNotes;

  return melody.map((e, i) => {
    const donor = contour[i % contour.length];
    const targetNote = snapToScale(rootPc + 60 - mod12(60) + donor.semitone, rootPc, scale, bounds);
    // Выбираем октаву, ближайшую к исходной ноте, чтобы сохранить плавное голосоведение.
    let best = targetNote;
    for (const shift of [-12, 0, 12]) {
      const cand = targetNote + shift;
      if (cand >= bounds.min && cand <= bounds.max && Math.abs(cand - e.note) < Math.abs(best - e.note)) {
        best = cand;
      }
    }
    return {
      ...cloneEvent(e),
      note: best,
      params: { ...(e.params || {}), geneticCrossover: 'rhythm_contour' },
    };
  });
}

function crossoverCallResponse(
  melody: FractalEvent[],
  parentAxiom: any,
  barOffset: number,
  rootPc: number,
  chordPcs: Set<number>,
  scale: number[],
  bounds: { min: number; max: number }
): FractalEvent[] {
  const parentNotes = parseAxiomNotes(parentAxiom);
  if (parentNotes.length === 0 || melody.length === 0) return melody.map(cloneEvent);

  const sorted = melody.map(cloneEvent).sort((a, b) => a.time - b.time);
  const callHalf = sorted.filter((e) => e.time < 2.0);
  const fallbackTemplate = sorted[sorted.length - 1];

  const maxTick = Math.max(TICKS_PER_BAR, Math.ceil((parentNotes[parentNotes.length - 1].t + 1) / TICKS_PER_BAR) * TICKS_PER_BAR);
  const startTick = ((barOffset * TICKS_PER_BAR) % maxTick);
  const barDonor = parentNotes.filter((n) => n.t >= startTick + 6 && n.t < startTick + TICKS_PER_BAR);
  const donorSlice = (barDonor.length > 0 ? barDonor : parentNotes.slice(-2)).slice(0, 3);

  const response: FractalEvent[] = donorSlice.map((dn, idx) => {
    const rawTick = ((dn.t % TICKS_PER_BAR) + TICKS_PER_BAR) % TICKS_PER_BAR;
    const beat = 2.0 + Math.min(1.75, (rawTick % 6) * TICK_TO_BEAT);
    let note = snapToScale(rootPc + 60 - mod12(60) + dn.semitone, rootPc, scale, bounds);
    while (note < bounds.min) note += 12;
    while (note > bounds.max) note -= 12;
    if (idx === donorSlice.length - 1) {
      // Последняя нота ответа мягко разрешается к устойчивому тону аккорда.
      note = snapToChordTone(note, chordPcs, bounds);
    }
    return {
      ...cloneEvent(fallbackTemplate),
      note,
      time: beat,
      duration: Math.max(0.25, Math.min(1.6, dn.d * TICK_TO_BEAT)),
      params: { ...(fallbackTemplate.params || {}), geneticCrossover: 'call_response' },
    };
  });

  const merged = [...callHalf, ...response].sort((a, b) => a.time - b.time);
  // Исключаем случайное наслоение нот в одном и том же слоте (< 0.06 доли).
  const deduped: FractalEvent[] = [];
  for (const ev of merged) {
    const prev = deduped[deduped.length - 1];
    if (prev && Math.abs(ev.time - prev.time) < 0.06) {
      if ((ev.weight ?? 0) > (prev.weight ?? 0)) deduped[deduped.length - 1] = ev;
      continue;
    }
    deduped.push(ev);
  }
  return deduped.length > 0 ? deduped : sorted;
}

function measureConsonance(
  sorted: FractalEvent[],
  bassNotes: number[],
  rootPc: number,
  profile: GenreGeneticsProfile,
  chordPcs: Set<number>
): number {
  if (sorted.length === 0) return 0;
  let consSum = 0;
  for (const e of sorted) {
    const notePc = mod12(e.note);
    const relRoot = mod12(e.note - rootPc);
    const beatPos = e.time % 4;
    const strong = Math.abs(beatPos) < 0.25 || Math.abs(beatPos - 2) < 0.25;
    let s = 0.55;
    if (chordPcs.has(notePc)) s = 1.0;
    else if (CONSONANT_INTERVALS.has(relRoot)) s = 0.85;
    else if (profile.allowBlueNotes && BLUE_INTERVALS.has(relRoot)) s = 0.88;
    else if (relRoot === 1 || relRoot === 11) s = strong ? 0.15 : 0.45;
    else if (relRoot === 6) s = profile.allowBlueNotes ? 0.82 : (strong ? 0.25 : 0.55);

    if (bassNotes.length > 0) {
      const nearestBass = bassNotes[0];
      const ivBass = mod12(e.note - nearestBass);
      if (strong && (ivBass === 1 || ivBass === 11)) s *= 0.65;
    }
    consSum += s;
  }
  return consSum / sorted.length;
}

function pickWeightedMutationKeys(
  weights: Record<DiatonicMutationStrategy, number>,
  count: number,
  rng: () => number
): DiatonicMutationStrategy[] {
  const pool: Array<{ key: DiatonicMutationStrategy; w: number }> = ([
    'diatonic_inversion',
    'octave_echo',
    'chord_tone_pull',
    'passing_tone',
    'gentle_jitter',
    'rhythmic_stretch',
  ] as DiatonicMutationStrategy[])
    .map((key) => ({ key, w: Math.max(0, weights[key] || 0) }))
    .filter((item) => item.w > 0);

  const picked: DiatonicMutationStrategy[] = [];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const total = pool.reduce((s, item) => s + item.w, 0);
    if (total <= 0) break;
    let r = rng() * total;
    let idx = 0;
    for (; idx < pool.length - 1; idx++) {
      r -= pool[idx].w;
      if (r <= 0) break;
    }
    picked.push(pool[idx].key);
    pool.splice(idx, 1);
  }
  return picked;
}

export function scoreMelodyCandidate(
  melody: FractalEvent[],
  baseMelody: FractalEvent[],
  bassNotes: number[],
  chord: GhostChord | null | undefined,
  profile: GenreGeneticsProfile,
  chordPcs: Set<number>
): number {
  if (melody.length === 0) return 0;
  const sorted = [...melody].sort((a, b) => a.time - b.time);
  const rootPc = mod12(chord?.rootNote ?? 60);
  const w = profile.arbiterWeights;

  // 1. Консонанс с аккордом и басом (уважаем блюзовые ступени там, где это по жанру).
  const consonance = measureConsonance(sorted, bassNotes, rootPc, profile, chordPcs);

  // 2. Певучесть / плавность интервалов.
  let smooth = 1.0;
  if (sorted.length > 1) {
    let smSum = 0;
    for (let i = 1; i < sorted.length; i++) {
      const leap = Math.abs(sorted[i].note - sorted[i - 1].note);
      if (leap <= 4) smSum += 1.0;
      else if (leap <= 7) smSum += 0.82;
      else if (leap <= 12) smSum += 0.55;
      else smSum += 0.22;
    }
    smooth = smSum / (sorted.length - 1);
  }

  // 3. Опора сильных долей на аккордовые тоны.
  const strongNotes = sorted.filter((e) => {
    const bp = e.time % 4;
    return Math.abs(bp) < 0.25 || Math.abs(bp - 2) < 0.25;
  });
  const chordAnchor = strongNotes.length > 0
    ? strongNotes.filter((e) => chordPcs.has(mod12(e.note))).length / strongNotes.length
    : 0.7;

  // 4. Попадание в плотность жанра.
  const { min, max } = profile.targetDensity;
  let densityFit = 1.0;
  if (sorted.length < min) densityFit = Math.max(0.2, sorted.length / min);
  else if (sorted.length > max) densityFit = Math.max(0.2, max / sorted.length);

  // 5. Жанровый почерк (простор для Ambient / офф-бит для Reggae / дыхание для Blues).
  let genreGroove = 0.75;
  if (profile.preferSustain) {
    const avgDur = sorted.reduce((acc, e) => acc + e.duration, 0) / sorted.length;
    genreGroove = Math.min(1.0, avgDur / 1.4);
  } else if (profile.preferOffbeat) {
    const offCount = sorted.filter((e) => (e.time % 1) >= 0.3 && (e.time % 1) <= 0.75).length;
    genreGroove = Math.min(1.0, 0.35 + (offCount / sorted.length) * 0.75);
  } else {
    const firstIsFresh = sorted[0].time <= 2.5;
    genreGroove = firstIsFresh ? 0.9 : 0.6;
  }

  // 6. Попадание в комфортный регистр (уважает Velvet Standard).
  const inRange = sorted.filter((e) => e.note >= profile.registerBounds.min && e.note <= profile.registerBounds.max).length;
  const registerFit = inRange / sorted.length;

  // 7. Деликатный бонус за новизну (чтобы вариация отличалась, но не ценой гармонии).
  const sig = (arr: FractalEvent[]) => arr.map((e) => `${Math.round(e.note)}@${e.time.toFixed(1)}`).join('|');
  const uniqueness = sig(sorted) !== sig(baseMelody) ? 1.0 : 0.45;

  return (
    consonance * w.consonance +
    smooth * w.smoothness +
    chordAnchor * w.chordAnchor +
    densityFit * w.densityFit +
    genreGroove * w.genreGroove +
    registerFit * w.registerFit +
    uniqueness * w.uniqueness
  );
}

export function enforcePartPolyphonyInvariant(
  events: FractalEvent[],
  profile: GenreGeneticsProfile
): FractalEvent[] {
  const limits = profile.maxSimultaneousByPart;
  if (!limits || Object.keys(limits).length === 0) return events;

  const slotCounts = new Map<string, number>();
  return events.filter((e) => {
    const part = String(e.type);
    const maxSim = limits[part];
    if (!maxSim) return true;
    const slotKey = `${part}:${Math.round(e.time * 8)}`;
    const count = slotCounts.get(slotKey) || 0;
    if (count >= maxSim) return false;
    slotCounts.set(slotKey, count + 1);
    return true;
  });
}

function applyStrategy(
  strategy: string,
  melody: FractalEvent[],
  parentAxiom: any | null,
  barOffset: number,
  rootPc: number,
  chordPcs: Set<number>,
  scale: number[],
  bounds: { min: number; max: number },
  profile: GenreGeneticsProfile,
  rng: () => number
): FractalEvent[] {
  if (strategy === 'rhythm_contour' && parentAxiom) {
    return crossoverRhythmContour(melody, parentAxiom, barOffset, rootPc, scale, bounds);
  }
  if (strategy === 'call_response' && parentAxiom) {
    return crossoverCallResponse(melody, parentAxiom, barOffset, rootPc, chordPcs, scale, bounds);
  }
  if (strategy === 'diatonic_inversion') {
    return applyDiatonicInversion(melody, rootPc, scale, bounds);
  }
  if (strategy === 'octave_echo') {
    return applyOctaveEcho(melody, bounds, rng);
  }
  if (strategy === 'chord_tone_pull') {
    return applyChordTonePull(melody, chordPcs, bounds);
  }
  if (strategy === 'passing_tone') {
    return applyPassingTone(melody, rootPc, scale, bounds, profile);
  }
  if (strategy === 'gentle_jitter') {
    return applyGentleJitter(melody, 4, rng);
  }
  if (strategy === 'rhythmic_stretch') {
    return applyRhythmicStretch(melody, 4);
  }
  return melody.map(cloneEvent);
}

export class HeritageGeneticsEngine {
  private themeState: ThemeState | null = null;

  public reset(): void {
    this.themeState = null;
  }

  public apply(events: FractalEvent[], context: GeneticsBarContext): GeneticsResult {
    const flags: GeneticsFlags = { ...DEFAULT_GENETICS_FLAGS, ...(context.flags || {}) };

    // Мгновенный 1-в-1 откат: при выключенном главном флаге не создаём копий и не меняем ни одной ноты.
    if (!flags.enabled || (!flags.crossover && !flags.diatonicMutations && !flags.beautyArbiter)) {
      return {
        events,
        meta: { applied: false, strategy: 'disabled', score: 0, originalScore: 0, candidatesEvaluated: 0 },
      };
    }

    const profile = getResolvedGeneticsProfile(context.genre, context.mood);
    const baseMelody = events.filter(isMelodyEvent);
    if (baseMelody.length === 0) {
      return {
        events: enforcePartPolyphonyInvariant(events, profile),
        meta: { applied: false, strategy: 'no_melody', score: 0, originalScore: 0, candidatesEvaluated: 0 },
      };
    }

    const otherEvents = events.filter((e) => !isMelodyEvent(e));
    const bassNotes = events.filter(isBassEvent).map((e) => e.note);
    const rootPc = mod12(context.currentChord?.rootNote ?? 60);
    const chordPcs = getChordPitchClasses(context.currentChord, profile);
    const scale = resolveScaleSemitones(context.nativeScale, context.mood, context.genre);
    const blockIndex = Math.floor(context.barCount / Math.max(1, profile.themeLengthBars));
    const barInTheme = context.barCount % Math.max(1, profile.themeLengthBars);
    const rng = createSeededRng(context.seed + blockIndex * 7919 + context.barCount * 101);

    const needsNewTheme =
      !this.themeState ||
      this.themeState.seed !== context.seed ||
      this.themeState.genre !== String(context.genre) ||
      this.themeState.mood !== String(context.mood) ||
      this.themeState.blockIndex !== blockIndex;

    if (needsNewTheme) {
      const parentAxiom = (flags.crossover && context.useHeritage && !context.isStrictAnchor)
        ? pickCompatibleParentAxiom(
            context.cloudAxioms,
            'melody',
            {
              genre: String(context.genre),
              mood: String(context.mood),
              tension: context.tension,
              activeAnchorId: context.activeAnchorId,
            },
            profile,
            rng
          )
        : null;

      this.themeState = {
        seed: context.seed,
        genre: String(context.genre),
        mood: String(context.mood),
        blockIndex,
        chosenStrategy: 'none',
        parentAxiom,
        parentId: parentAxiom?.id || null,
      };
    }

    const state = this.themeState!;
    const originalScore = scoreMelodyCandidate(baseMelody, baseMelody, bassNotes, context.currentChord, profile, chordPcs);
    const originalConsonance = measureConsonance([...baseMelody].sort((a, b) => a.time - b.time), bassNotes, rootPc, profile, chordPcs);
    const minAllowedConsonance = Math.min(0.65, originalConsonance - 0.04);

    // Собираем компактный турнир кандидатов (3–5 вариантов) с реальным учётом калиброванных весов жанр×настроение.
    const candidates: Array<{ strategy: string; melody: FractalEvent[]; score: number; consonance: number }> = [
      { strategy: 'original', melody: baseMelody, score: originalScore, consonance: originalConsonance },
    ];

    if (needsNewTheme || !flags.beautyArbiter) {
      const pool: string[] = [];
      if (flags.crossover && state.parentAxiom && !context.isStrictAnchor) {
        const cw = profile.crossoverWeights;
        const activeCrossoverProb = Math.max(0, 1 - (cw.none || 0));
        if (rng() <= activeCrossoverProb) {
          const crossTotal = (cw.rhythm_contour || 0) + (cw.call_response || 0);
          if (crossTotal > 0) {
            const first = (rng() * crossTotal <= (cw.rhythm_contour || 0)) ? 'rhythm_contour' : 'call_response';
            const second = first === 'rhythm_contour' ? 'call_response' : 'rhythm_contour';
            if ((cw[first] || 0) > 0) pool.push(first);
            if ((cw[second] || 0) > 0) pool.push(second);
          }
        }
      }
      if (flags.diatonicMutations) {
        pool.push(...pickWeightedMutationKeys(profile.mutationWeights, 2, rng));
      }

      for (const strategy of pool) {
        const mutated = applyStrategy(
          strategy,
          baseMelody,
          state.parentAxiom,
          barInTheme,
          rootPc,
          chordPcs,
          scale,
          profile.registerBounds,
          profile,
          rng
        );
        if (mutated.length === 0) continue;
        const cons = measureConsonance([...mutated].sort((a, b) => a.time - b.time), bassNotes, rootPc, profile, chordPcs);
        const baseScore = scoreMelodyCandidate(mutated, baseMelody, bassNotes, context.currentChord, profile, chordPcs);
        // Небольшой приоритет реальному кроссоверу (2 родителя) только при прохождении гейта консонанса.
        const crossoverBonus = (strategy === 'rhythm_contour' || strategy === 'call_response') && cons >= minAllowedConsonance
          ? (profile.crossoverWeights[strategy] || 0) * 0.14
          : 0;
        candidates.push({ strategy, melody: mutated, score: baseScore + crossoverBonus, consonance: cons });
      }
    } else if (state.chosenStrategy !== 'original') {
      // Внутри 4–8 тактов темы держим победившую стратегию для узнаваемости и связности фразы.
      const repeated = applyStrategy(
        state.chosenStrategy,
        baseMelody,
        state.parentAxiom,
        barInTheme,
        rootPc,
        chordPcs,
        scale,
        profile.registerBounds,
        profile,
        rng
      );
      if (repeated.length > 0) {
        const cons = measureConsonance([...repeated].sort((a, b) => a.time - b.time), bassNotes, rootPc, profile, chordPcs);
        const s = scoreMelodyCandidate(repeated, baseMelody, bassNotes, context.currentChord, profile, chordPcs);
        candidates.push({ strategy: state.chosenStrategy, melody: repeated, score: s, consonance: cons });
      }
    }

    let winner = candidates[0];
    if (flags.beautyArbiter) {
      for (const cand of candidates) {
        // Анти-фальшь: новизна/мутация НИКОГДА не побеждает, если роняет консонанс ниже порога безопасности.
        if (cand.strategy !== 'original' && cand.consonance < minAllowedConsonance) continue;
        if (cand.score > winner.score) winner = cand;
      }
    } else if (candidates.length > 1) {
      // Без арбитра выбираем детерминированно первую активную трансформацию (для A/B-сравнения).
      winner = candidates[1];
    }

    if (needsNewTheme) {
      state.chosenStrategy = winner.strategy;
    }

    // Гарантируем, что обязательная мелодия никогда не пропадает.
    const finalMelody = winner.melody.length > 0 ? winner.melody : baseMelody;
    const merged = enforcePartPolyphonyInvariant([...otherEvents, ...finalMelody], profile);

    return {
      events: merged,
      meta: {
        applied: winner.strategy !== 'original',
        strategy: winner.strategy,
        score: Number(winner.score.toFixed(3)),
        originalScore: Number(originalScore.toFixed(3)),
        parentId: state.parentId,
        candidatesEvaluated: candidates.length,
      },
    };
  }
}

export type { CrossoverStrategy, DiatonicMutationStrategy };
