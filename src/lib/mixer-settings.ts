/**
 * @fileOverview Единый декларативный пульт громкости AuraGroove (V7.3 — чистый микс Cyber Blues (без конфликта овердрайвов) + configVersion 10).
 *
 * КАК ПОЛЬЗОВАТЬСЯ (всё в одном файле, изменения сразу влияют на звук):
 *   1. `master`          — общая громкость всего приложения.
 *   2. `sources`         — "железный" уровень каждого источника звука (преамп).
 *                          Именно здесь задаётся базовая громкость гитар, синтов,
 *                          аккомпанемента, баса, пианино и струнных.
 *   3. `globalChannels`  — глобальный множитель для каждого канала-музыканта.
 *                          Применяется РОВНО ОДИН РАЗ на шине канала.
 *   4. `genreTrim`       — поправка громкости ПО ЖАНРАМ (множитель 0.0–2.0).
 *                          Действует ВСЕГДА поверх слайдеров и сохранённых пресетов!
 *                          Например: `blues: { melody: 0.7 }` сделает мелодию
 *                          в блюзе на 30% тише, даже если ползунок стоит на 50%.
 *   5. `genreFaders`     — стартовые положения ползунков в Studio Mixer (0.0–1.0).
 *                          Используются фабричными пресетами и кнопкой Reset.
 *
 * Примечание: при изменении `sources` увеличьте `configVersion`, чтобы браузер
 * не перекрыл новые значения старым снимком калибровки из localStorage.
 */

import type { Genre, SoundMix } from '@/types/music';

export type MixerChannel =
  | 'bass'
  | 'melody'
  | 'accompaniment'
  | 'drums'
  | 'sparkles'
  | 'sfx'
  | 'harmony'
  | 'pianoAccompaniment';

export type GenreTrim = Partial<Record<MixerChannel, number>>;

export const MIXER_SETTINGS = {
  /** Увеличьте на +1, если хотите сбросить старую калибровку в localStorage. */
  configVersion: 10,

  /** 1. Глобальная мастер-громкость. */
  master: 0.75,

  /**
   * 2. Базовые уровни источников звука (преампы железа/движков).
   *
   * Ориентир для гитарных сэмплеров: `telecaster` = 0 дБ,
   * остальные 3 сэмплера уже выровнены относительно него в `guitar-loudness.ts`.
   * Поэтому здесь им заданы одинаковые комфортные значения ~0.09–0.12.
   */
  sources: {
    // --- Гитарные сэмплеры (мелодия) ---
    telecaster: 0.09,       // раньше прыгал до 0.50 (было в 6.7× громче конструктора!)
    darkTelecaster: 0.09,   // выровнен с telecaster через GUITAR_LOUDNESS_TRIM_DB (-11.9 дБ)
    blackAcoustic: 0.11,    // выровнен через GUITAR_LOUDNESS_TRIM_DB (-3.0 дБ)
    cs80: 0.11,             // выровнен через GUITAR_LOUDNESS_TRIM_DB (-4.2 дБ)

    // --- Синтезаторные движки ---
    melodySynth: 0.20,      // гитарные/органные/синт-соло (shineOn, muffLead, foundry...)
    accompaniment: 0.22,    // пэды, органы и аккомпанемент (снижено более чем в 2 раза от 0.50)
    pianoAccompaniment: 0.48, // фортепиано / Rhodes
    bass: 0.50,             // бас (выровнен после снятия двойного умножения roleBalance)

    // --- Гармония / ансамбль ---
    orchestral: 0.45,       // скрипка
    chords: 0.60,           // аккордовые гитары (guitarChords / yamahaChords)
  },

  /**
   * 3. Глобальный баланс каналов-музыкантов (применяется ОДИН раз на шине канала).
   * 1.0 = без изменений, 0.5 = в 2 раза тише, 0.0 = тишина.
   */
  globalChannels: {
    bass: 0.72,
    melody: 0.42,
    accompaniment: 0.38,
    pianoAccompaniment: 0.55,
    harmony: 0.55,
    drums: 1.00,
    sparkles: 0.35,
    sfx: 0.35,
  } as Record<MixerChannel, number>,

  /**
   * 4. Жанровые поправки (реальный множитель поверх слайдеров и пресетов!).
   * Всё, что здесь не указано, считается равным 1.0.
   */
  genreTrim: {
    default: {
      bass: 1.0,
      melody: 1.0,
      accompaniment: 1.0,
      pianoAccompaniment: 1.0,
      harmony: 1.0,
      drums: 1.0,
      sparkles: 1.0,
      sfx: 1.0,
    },
    ambient: {
      melody: 3.20,             // компенсирует неприменённый trim гитары (+7.5 дБ), выводит мелодию над ландшафтом
      accompaniment: 0.92,      // дышащее органно-пэдовое полотно (Shine On / Echoes / Us and Them)
      pianoAccompaniment: 0.86, // противофазный органно-пэдовый подголосок / деликатный Rhodes
      harmony: 0.58,            // деликатная гитарная краска
      bass: 0.85,               // собранный чистый фундамент (без гула)
      drums: 0.62,              // тихая воздушная перкуссия
      sfx: 0.55,                // дальняя атмосфера
      sparkles: 0.55,           // лёгкая пыльца сверху
    },
    blues: {
      melody: 0.75,
      accompaniment: 0.85,
      harmony: 1.0,
      pianoAccompaniment: 1.0,
    },
    cyber_blues: {
      melody: 2.25,             // компенсирует тихий преамп melodySynth (0.20*0.42): фузз-лид выходит на передний план
      accompaniment: 1.50,      // компенсирует тихий преамп accompaniment (0.22*0.38): стена рифф-гитар и B3
      bass: 1.05,               // мощный Geezer muff-бас
      harmony: 0.36,            // телекастер-аккорды — только поддержка, не перекрывают рифф
      pianoAccompaniment: 0.28, // лёгкая грязь sb_ep_rhodes_warm вместо громкого чистого пиано
      drums: 1.22,              // тяжёлый стомп ударных Bonham/Ward
      sfx: 0.14,                // минимум эмбиент-шума
      sparkles: 0.06,           // минимум колокольчиков/блеска
    },
    trance: {
      melody: 0.85,
      accompaniment: 0.85,
    },
    psybient: {
      melody: 0.85,
      accompaniment: 0.85,
      drums: 0.50, // в 2 раза тише ударные и перкуссия
      harmony: 0.90,
      pianoAccompaniment: 0.95,
    },
    foundry: {
      melody: 0.95,
      accompaniment: 1.05,
      harmony: 0.95,
      sfx: 0.65,
      sparkles: 0.65,
    },
    reggae: {
      melody: 0.85,
      accompaniment: 0.85,
      bass: 1.05,
    },
  } as Record<string, GenreTrim>,

  /**
   * 5. Стартовые позиции ползунков в Studio Mixer по жанрам (0.0–1.0).
   * Благодаря нормализованным `sources` и `globalChannels` рабочая зона
   * ползунков теперь комфортно находится около 40–65%, а не на 10%.
   */
  genreFaders: {
    default: {
      bass: 0.52,
      melody: 0.50,
      accompaniment: 0.45,
      drums: 0.50,
      sparkles: 0.30,
      sfx: 0.22,
      harmony: 0.48,
      pianoAccompaniment: 0.48,
    },
    ambient: {
      bass: 0.52,
      melody: 0.50,
      accompaniment: 0.48,
      drums: 0.44,
      sparkles: 0.30,
      sfx: 0.22,
      harmony: 0.42,
      pianoAccompaniment: 0.48,
    },
    blues: {
      bass: 0.54,
      melody: 0.48,
      accompaniment: 0.42,
      drums: 0.40,
      sparkles: 0.05,
      sfx: 0.05,
      harmony: 0.58,
      pianoAccompaniment: 0.55,
    },
    cyber_blues: {
      bass: 0.50,
      melody: 0.48,
      accompaniment: 0.46,
      drums: 0.60,
      sparkles: 0.35,
      sfx: 0.35,
      harmony: 0.52,
      pianoAccompaniment: 0.44,
    },
    trance: {
      bass: 0.62,
      melody: 0.52,
      accompaniment: 0.48,
      drums: 0.64,
      sparkles: 0.32,
      sfx: 0.24,
      harmony: 0.46,
      pianoAccompaniment: 0.44,
    },
    psybient: {
      bass: 0.60,
      melody: 0.52,
      accompaniment: 0.46,
      drums: 0.58,
      sparkles: 0.36,
      sfx: 0.22,
      harmony: 0.48,
      pianoAccompaniment: 0.48,
    },
    foundry: {
      bass: 0.64,
      melody: 0.50,
      accompaniment: 0.48,
      drums: 0.66,
      sparkles: 0.32,
      sfx: 0.30,
      harmony: 0.46,
      pianoAccompaniment: 0.44,
    },
    reggae: {
      bass: 0.68,
      melody: 0.50,
      accompaniment: 0.46,
      drums: 0.58,
      sparkles: 0.18,
      sfx: 0.16,
      harmony: 0.46,
      pianoAccompaniment: 0.46,
    },
  } as Record<string, SoundMix>,

  // ── Совместимость со старыми ссылками в коде и тестах ──
  get samplerDefaults() {
    return {
      master: this.master,
      acoustic: this.sources.blackAcoustic,
      electric: this.sources.melodySynth,
      piano: this.sources.accompaniment,
      orchestral: this.sources.orchestral,
      chords: this.sources.chords,
      bass: this.sources.bass,
      cs80: this.sources.cs80,
    };
  },

  get roleBalance(): Record<string, number> {
    return this.globalChannels;
  },

  get genreBalance(): Record<string, SoundMix> {
    return this.genreFaders;
  },
};

/**
 * Единая формула усиления шины канала (без двойного умножения):
 *   gain = слайдер_пользователя × глобальный_вес_канала × жанровая_поправка
 */
export function getChannelBusGain(
  channel: string,
  faderVolume: number,
  genre?: Genre | string | null
): number {
  const safeFader = Number.isFinite(faderVolume) ? faderVolume : 0;
  const globalWeight =
    (MIXER_SETTINGS.globalChannels as Record<string, number>)[channel] ?? 1.0;
  const genreMap =
    (genre && MIXER_SETTINGS.genreTrim[genre]) || MIXER_SETTINGS.genreTrim.default;
  const genreMult =
    (genreMap as Record<string, number | undefined>)[channel] ??
    (MIXER_SETTINGS.genreTrim.default as Record<string, number | undefined>)[channel] ??
    1.0;
  return safeFader * globalWeight * genreMult;
}

/** Возвращает стартовые положения фейдеров для указанного жанра. */
export function getGenreFaders(genre?: Genre | string | null): SoundMix {
  return (
    (genre && MIXER_SETTINGS.genreFaders[genre]) || MIXER_SETTINGS.genreFaders.default
  );
}
