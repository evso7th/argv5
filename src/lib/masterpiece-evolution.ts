/**
 * @fileOverview Masterpiece Evolution Adapter (`masterpiece-evolution.ts`).
 * #ЧТО: Изолированный чистый адаптер, который при включённом флаге `masterpieceEvolution`
 *       наследует эстетический характер (`baseTempo`, `tensionMap`, метаданные происхождения)
 *       от подходящего по жанру и настроению трека из `masterpieces` поверх готового `SuiteDNA`.
 * #ЗАЧЕМ: Замкнуть обратную связь «лайк пользователя -> характер будущих треков» с приоритетом
 *         живых пользовательских лайков (`User_Like`) над автонаходками (`AI_Arbiter`),
 *         используя калиброванный профиль жанр×настроение и мгновенный 1-в-1 откат.
 * #ЭФФЕКТ: Лайки реально формируют эволюцию оркестра в пределах рамок жанра и настроения,
 *          не искажая BPM явно выбранного Heritage-донора и оставаясь полностью воспроизводимыми по `seed`.
 */

import type { Genre, Mood, SuiteDNA } from '@/types/music';
import {
  DEFAULT_GENETICS_FLAGS,
  getMoodGroup,
  getResolvedGeneticsProfile,
  isGenreCompatible,
  type GeneticsFlags,
} from './genetics-config';

export interface EvolvedSuiteDNA extends SuiteDNA {
  evolvedFromMasterpieceId?: string;
  evolvedOrigin?: string;
  evolvedDensityBias?: number;
}

function seededPickIndex(seed: number, length: number): number {
  if (length <= 1) return 0;
  let s = (Math.floor(seed) >>> 0) || 1;
  s = (s * 1664525 + 1013904223) >>> 0;
  return s % length;
}

function seededUnit(seed: number): number {
  let s = ((Math.floor(seed) + 9973) >>> 0) || 1;
  s = (s * 1664525 + 1013904223) >>> 0;
  return s / 4294967296;
}

export function evolveSuiteDnaFromMasterpieces(
  dna: SuiteDNA,
  options: {
    genre: Genre | string;
    mood: Mood | string;
    seed: number;
    masterpieces?: any[];
    hasHeritageBpm?: boolean;
    flags?: Partial<GeneticsFlags>;
  }
): EvolvedSuiteDNA {
  const flags: GeneticsFlags = { ...DEFAULT_GENETICS_FLAGS, ...(options.flags || {}) };

  // Мгновенный откат: возвращаем исходный объект SuiteDNA без изменений.
  if (!flags.enabled || !flags.masterpieceEvolution) return dna;
  if (!Array.isArray(options.masterpieces) || options.masterpieces.length === 0) return dna;

  const profile = getResolvedGeneticsProfile(options.genre, options.mood);
  if (seededUnit(options.seed) > profile.evolution.chance) return dna;

  const targetMood = String(options.mood || '').toLowerCase();
  const targetMoodGroup = getMoodGroup(targetMood);

  const genreMatched = options.masterpieces.filter((m) =>
    m && isGenreCompatible(String(options.genre), m.genre, profile.compatibleGenres)
  );
  if (genreMatched.length === 0) return dna;

  const exactMood = genreMatched.filter((m) => String(m.mood || '').toLowerCase() === targetMood);
  const groupMood = genreMatched.filter((m) => getMoodGroup(String(m.mood || '')) === targetMoodGroup);
  const basePool = exactMood.length > 0 ? exactMood : (groupMood.length > 0 ? groupMood : genreMatched);

  // Живые пользовательские лайки (`User_Like`) имеют приоритет над `AI_Arbiter`.
  const userLikes = basePool.filter((m) => m.origin !== 'AI_Arbiter');
  const pool = userLikes.length > 0 ? userLikes : basePool;

  const chosen = pool[seededPickIndex(options.seed, pool.length)];
  if (!chosen) return dna;

  // Темп наследуем бережно и НИКОГДА не ломаем точный BPM явно выбранного донора Heritage.
  let nextTempo = dna.baseTempo;
  const mpBpm = Number(chosen.bpm);
  if (!options.hasHeritageBpm && isFinite(mpBpm) && mpBpm > 20) {
    const [minBpm, maxBpm] = profile.evolution.bpmRange;
    const weight = chosen.origin === 'AI_Arbiter' ? 0.25 : 0.38;
    const blended = dna.baseTempo * (1 - weight) + mpBpm * weight;
    const maxDrift = dna.baseTempo * profile.evolution.maxBpmDriftPct;
    const driftClamped = Math.max(dna.baseTempo - maxDrift, Math.min(dna.baseTempo + maxDrift, blended));
    nextTempo = Math.round(Math.max(minBpm, Math.min(maxBpm, driftClamped)));
  }

  // Плавный сдвиг tensionMap в сторону плотности понравившегося трека.
  let nextTensionMap = dna.tensionMap;
  let evolvedDensityBias: number | undefined;
  const mpDensity = Number(chosen.density);
  if (isFinite(mpDensity) && mpDensity >= 0 && mpDensity <= 1 && Array.isArray(dna.tensionMap)) {
    const blend = chosen.origin === 'AI_Arbiter' ? profile.evolution.tensionBlend * 0.65 : profile.evolution.tensionBlend;
    evolvedDensityBias = Number(mpDensity.toFixed(3));
    nextTensionMap = dna.tensionMap.map((t) =>
      Math.max(0.05, Math.min(0.95, t * (1 - blend) + mpDensity * blend))
    );
  }

  return {
    ...dna,
    baseTempo: nextTempo,
    tensionMap: nextTensionMap,
    evolvedFromMasterpieceId: String(chosen.id || `seed-${chosen.seed || 'unknown'}`),
    evolvedOrigin: String(chosen.origin || 'User_Like'),
    ...(evolvedDensityBias !== undefined ? { evolvedDensityBias } : {}),
  };
}
