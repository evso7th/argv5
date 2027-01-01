# Project Specification — AuraGroove V3 (`project_spec.md`)

> **Назначение документа:** единый актуальный источник правды об архитектуре, текущем состоянии, решённых проблемах и рабочих правилах проекта **AuraGroove V3**.  
> **Дата фиксации:** 2026-12-30  
> **Версия пакета:** `aura-groove-v3@2.0.1` (`v 2.0.1. CC BY 4.0`, лицензия `CC-BY-4.0`)

---

## 1. Обязательные правила работы над проектом

1. **Актуализация `project_spec.md`:** при каждом значимом изменении кода, архитектуры, лимитов, правил генерации или исправлении ошибок вносить соответствующее обновление в этот файл.
2. **Обязательные комментарии в начале изменяемых файлов:** при любых правках в коде добавлять в начало файла (в шапку/docblock) структурированный комментарий:
   - **Что менялось / добавлялось** (конкретные функции, лимиты, логика, защитные условия).
   - **Зачем** (какую проблему, баг, утечку или требование решает правка).
   - **Какой эффект должен быть достигнут** (ожидаемое поведение звука, производительности, стабильности или UI).
3. **Неприкосновенные лимиты и ограничения:**
   - Глобальный лимит голосов по умолчанию и **минимальный порог** при чтении из `localStorage`: **`256` на ПК**, **`64` на мобильных**. Искусственно занижать дефолтные лимиты и квоты сэмплеров запрещено.
   - Не удалять файлы без явного разрешения пользователя (исключение — дубликаты, ломающие сборку/роутинг, как `public/favicon.ico`, конфликтовавший с `src/app/favicon.ico`).
   - Активный воркер генерации — **`src/app/ambient.worker.ts`** (`src/lib/ambient.worker.ts` не используется и остаётся нетронутым).
   - Точный BPM донорских треков (Heritage) сохраняется без искажений.
   - Стабильность аудио-ядра достигается **очисткой утечек, контролем жизненного цикла нод и оптимизацией CPU/RAM**, а не урезанием полифонии ниже заданного минимума.
   - **Обязательный полный ансамбль во всех жанрах и настроениях:** в любом жанре и любом настроении должны играть все 7 партий — `bass`, `melody`, `accompaniment`, `pianoAccompaniment`, `harmony`, `sfx`, `drums` (характер, плотность и тембры различаются по жанру и настроению, а пользовательский мьют в UI по-прежнему отключает конкретную партию). Мелодия обязательна в каждом такте.

---

## 2. Технологический стек и конфигурация

- **Фреймворк:** Next.js `15.0.7` (App Router), React `18.3.1`, TypeScript `5`.
- **Стилизация и UI:** Tailwind CSS `3.4.1`, Radix UI, `lucide-react`, Recharts, `@dnd-kit/*`.
- **Аудио:** Web Audio API (основной тракт), `tone` `15.0.4`, `@tonejs/midi` `2.0.28`, Web Worker (`src/app/ambient.worker.ts`).
- **PWA и офлайн:** `next-pwa` `5.6.0` (отключён в dev), `workbox-window`, `idb`, `public/manifest.json`, `public/sw.js`.
- **Облако и данные:** Firebase `11.9.1` (Auth/Firestore, конфигурация в `src/firebase/*`, правила `firestore.rules`).
- **Скрипты (`package.json`):**
  - `dev`: `next dev -p 3000 -H 0.0.0.0`
  - `build`: `next build`
  - `start`: `next start`
  - `lint`: `next lint`
  - `typecheck`: `tsc --noEmit`
- **Конфигурация Next.js (`next.config.js`):**
  - Раздельные каталоги сборки: `distDir: isDev ? '.next-dev' : '.next'` (чтобы `next dev` и `next build` не конфликтовали).
  - `output: 'standalone'`.
  - `typescript.ignoreBuildErrors: true`, `eslint.ignoreDuringBuilds: true` (основная проверка типов/синтаксиса — вручную через `ts.transpileModule` / `tsc --noEmit`).
  - `images.unoptimized: true`.
- **Среда AI Studio / Preview:**
  - `metadata.json`: имя `AuraGroove`, описание `AI-powered ambient music generator`.
  - Порт dev-сервера: `3000`.
  - Изменения в контейнере локальные (контейнер не является git-репозиторием; удалённый репозиторий пользователя `https://github.com/evso7th/argv5.git`).

---

## 3. Структура проекта и маршруты

### 3.1. Маршруты (`src/app/`)
| Маршрут | Назначение |
| --- | --- |
| `/` (`src/app/page.tsx`) | Стартовая страница / вход в приложение |
| `/home` (`src/app/home/`) | Главный экран |
| `/aura-groove` (`src/app/aura-groove/`) | Основной генеративный аудио-плеер и микшер (`AuraGrooveRoute.tsx`) |
| `/calibrate` (`src/app/calibrate/`) | Калибровка громкости инструментов и тракта |
| `/hypercube-dashboard` (`src/app/hypercube-dashboard/`) | Панель гиперкуба / аналитики состояния |
| `/timbre-lab` (`src/app/timbre-lab/`) | Лаборатория тембров и пресетов |
| `/favicon.ico` (`src/app/favicon.ico`) | Оригинальная многоразмерная ICO-иконка (16×16, 32×32, 48×48, 15 KB) |

Прочие ключевые файлы в `src/app/`:
- `layout.tsx` — корневой лейаут, `Providers`, `Toaster`, шрифт Montserrat, PWA meta-теги.
- `globals.css` — глобальные стили и цветовая тема (dark mode).
- `ambient.worker.ts` — **активный** Web Worker планировщика тактов и генератора событий.

### 3.2. Ключевые директории
- `src/components/` — UI и визуализаторы:
  - `AuraGrooveRoute.tsx` (включая слайдер лимита голосов: `min={32} max={512} step={8}`, микшер, EQ и настройки),
  - `aura-groove.tsx`, `aura-groove-v2.tsx`,
  - `aura-visualizer.tsx`, `SpectrumAnalyzer.tsx`, `lava-lamp.tsx`, `liquid-nebula.tsx`, `orbital-animation.tsx`,
  - `OfflineSyncCenter.tsx`, `Providers.tsx`, `FirebaseErrorListener.tsx`, `ui/*`.
- `src/contexts/` — `audio-engine-context.tsx` (центральный оркестратор Web Audio API, планировщик lookahead, инициализация синтезаторов и сэмплеров, лимит голосов, preview и фоновый режим).
- `src/hooks/` — `use-aura-groove.ts`, `use-mobile.tsx`, `use-toast.ts`.
- `src/types/` — `music.ts`, `fractal.ts`, `blueprints.ts`, `index.ts`.
- `src/firebase/` — инициализация Firebase, провайдеры, auth/firestore утилиты, `error-emitter.ts`.
- `src/lib/` — музыкальный движок, жанровые «мозги», стили, фабрика инструментов, сэмплеры, барабаны, кэши и вспомогательные сервисы.
- `src/lib/assets/` — риффы, барабанные киты, `drum-fill-registry.ts` (`ShadowDrummer`), голосоведения гитар, `mixer-seeds.json`.
- `src/lib/blueprints/` — структурные чертежи (`ambient`, `blues`, `bridges`, `foundry`, `reggae`, `trance`, `index.ts`).
- `public/` — `manifest.json`, `sw.js`, `workbox-4754cb34.js`, `audio-manifest.json`, `sfx-manifest.json`, `sparkles-manifest.json`, `assets/`, `workers/`, `worklets/`, `melody-frame.html`, `rhythm-frame.html`.

---

## 4. Архитектура генерации музыки (Worker + FractalMusicEngine)

### 4.1. Поток генерации такта
1. `AudioEngineContext` (`src/contexts/audio-engine-context.tsx`) управляет `AudioContext`, lookahead-расписанием и связью с воркером `src/app/ambient.worker.ts`.
2. Воркер держит состояние `Scheduler` (`settings`, `sessionAxiomHistory` с лимитом 500 записей и др.), вызывает `fractalMusicEngine.evolve(...)` и отправляет готовые события такта (`FractalEvent[]`) обратно в основной поток.
3. Обновление `sessionAxiomHistory` в воркере отправляется в `fractalMusicEngine.updateConfig(...)` только тогда, когда история реально пополнилась (предотвращает сбросы и трэшинг состояния на каждом такте).
4. `FractalMusicEngine` (`src/lib/fractal-music-engine.ts`) выбирает блюпринт (`BLUEPRINT_LIBRARY[genre][mood]`), маршрутизирует генерацию в соответствующий жанровый мозг и ограничивает плотность событий (`maxEventsCap`: `52` для `ambient`, `psybient`, `foundry`, `reggae`, `cyber_blues`, классического блюза и dark trance; `25` для остальных).

### 4.2. Жанровые «мозги» (`src/lib/*-brain.ts`)
| Жанр | Класс и файл | Стили / особенности |
| --- | --- | --- |
| `ambient` | `AmbientBrain` (`ambient-brain.ts`) | `ambient-styles.ts`: пады, арпеджио, бас, перкуссия, фортепианные пробежки, мини-соло, `renderAmbientFallbackMelody`, адаптация камео шедевров |
| `psybient` (Neurospace) | `PsybientBrain` (`psybient-brain.ts`) | `psybient-styles.ts`: профили `cbl_suduaya`, `zero_cult`, `deepchord_fluxion`, `claro_detroit`, `kalya_monolake`; ладовая привязка `YELLO_MINOR_PCS` / `YELLO_MAJOR_PCS`, dub-стэбы, Yello-грув |
| `trance` | `TranceBrain` (`trance-brain.ts`) | Арпеджио, энергетические секции и аксиомы |
| `foundry` | `DarkFoundryBrain` (`dark-foundry-brain.ts`) | Индустриальный тракт (`foundry-styles.ts`, `foundry-presets.ts`) |
| `blues` | `BluesBrain` (`blues-brain.ts`) | `classic-blues-style.ts`, блюзовые риффы и соло |
| `cyber_blues` | `CyberBluesBrain` (`cyber-blues-brain.ts`) | Кибер-блюз |
| `reggae` | `ReggaeBrain` (`reggae-brain.ts`) | `reggae-styles.ts`, регги-грув и орган |

Дополнительные слои:
- `GeneticMemoryDecorator` (`src/lib/genetic-memory-decorator.ts`) — протокол заполнения пауз из облачных аксиом (`pianoAccompaniment` / `melody`). **Для `ambient` и `psybient` полностью отключён**, чтобы чужие аксиомы не ломали тональность и грув.
- `ShadowBassist` (`src/lib/shadow-bassist.ts`) — поддержка басовой линии.
- `ShadowDrummer` (`src/lib/assets/drum-fill-registry.ts`) — декоратор барабанных сбивок (`ShadowDrummer.decorate(events, barCount, tension, genre, feel)`).

### 4.3. Защита от трэшинга `soloistBusyUntilBar`
Во всех жанровых мозгах (`ambient-brain.ts`, `psybient-brain.ts`, `trance-brain.ts`, `dark-foundry-brain.ts`, а также изначально в `blues-brain.ts`, `cyber-blues-brain.ts`, `reggae-brain.ts`) метод `updateCloudAxioms` сбрасывает `soloistBusyUntilBar = -1` **только при реальном изменении** (`wasEmpty || anchorChanged || heritageChanged`), а не на каждом такте. В `AmbientBrain.selectNextAxioms` установлен backoff `soloistBusyUntilBar = epoch + 4`.

---

## 5. Архитектура Web Audio движка, лимиты и квоты

### 5.1. Планировщик (`src/contexts/audio-engine-context.tsx`)
- **Lookahead и re-anchor:**
  - `lookahead = isMobile ? 0.85 : (isBackground ? 1.2 : 0.55)` сек.
  - `reanchorGap = isMobile ? 0.35 : (isBackground ? 0.6 : 0.2)` сек.
  - Повторная привязка (`reanchor`) выполняется только когда расписание реально отстало (`scheduleTime < now + 0.04`).
- **Сборка завершённых голосов:** интервал `collectExpiredVoices` — `750ms` на мобильных и `500ms` на ПК.
- **Предпрослушивание (`startPreview`):** предыдущий `previewInstrumentRef` корректно освобождается перед запуском нового.
- **Инициализация сэмплеров:** `foundryDrumMachine.init` выполняется цепочкой после `drumMachine.init`, а `darkTelecaster.init` — после `telecaster.init`, чтобы избежать одновременных пиков декодирования `.ogg` на старте.

### 5.2. Глобальный лимит голосов (`audio-engine-context.tsx`, `instrument-factory.ts`)
- **ПК (desktop):** дефолт и минимальный порог = **`256`** голосов.
- **Мобильные:** дефолт и минимальный порог = **`64`** голосов.
- При загрузке из `localStorage` (`VOICE_LIMIT_KEY`) применяется нижний порог: `finalLimit = Math.max(defaultLimit, val)`.
- Слайдер в UI (`AuraGrooveRoute.tsx:978-983`): диапазон `min={32}`, `max={512}`, `step={8}`.
- В `instrument-factory.ts`:
  - `let globalVoiceLimit = 256;`
  - `remainingGlobalLimit = Math.max(32, globalVoiceLimit - melodies.length);`
  - При сильном превышении лимита (`+6` на мобильных / `+12` на ПК) лишние голоса останавливаются жёстко (`immediate = true`), без длинного хвоста.
  - Применено реальное ограничение релиза `cappedRelease` к `releaseTau` и времени освобождения голоса.
  - Для гитарных пик-транзиентов добавлена явная остановка `tSrc.stop(now + 0.08)`.
  - Для `WaveShaperNode` выставлено `oversample = 'none'` (снижение нагрузки на CPU).
- `src/lib/mobile-instrument-factory.ts` содержит неиспользуемую константу `MOBILE_VOICE_LIMIT = 48` (модуль сейчас отключён в `audio-engine-context.tsx`).

### 5.3. Квоты сэмплеров и барабанов (синхронный `enforceSamplerQuota`)
Перед запуском каждого нового сэмпла вызывается `enforceSamplerQuota()`, которая синхронно чистит самые старые источники из `activeSources` / `activeCleanups`, оставляя `maxAllowed - 1` слотов (после добавления новой ноты число активных источников не превышает `maxAllowed`).

| Модуль | Файл | Лимит ПК | Лимит мобильные | Доп. оптимизации |
| --- | --- | --- | --- | --- |
| `DrumMachine` | `src/lib/drum-machine.ts` | `64` | `32` | Общий кэш `sharedDrumBufferCache` (`WeakMap`), лимит длительности `4.0s`, пропуск `StereoPannerNode` при `|pan| <= 0.01` |
| `BlackGuitarSampler` | `src/lib/black-guitar-sampler.ts` | `32` | `12` | Синхронный `enforceSamplerQuota()` |
| `TelecasterGuitarSampler` | `src/lib/telecaster-guitar-sampler.ts` | `32` | `12` | Экспорт `sharedTelecasterBufferCache` (`WeakMap`), `oversample = 'none'` |
| `DarkTelecasterSampler` | `src/lib/dark-telecaster-sampler.ts` | `12` | `12` | Переиспользует `sharedTelecasterBufferCache` (без повторного декодирования 27× `.ogg`), `oversample = 'none'` |
| `CS80GuitarSampler` | `src/lib/cs80-guitar-sampler.ts` | `12` | `12` | Синхронный `enforceSamplerQuota()` |
| `SamplerPlayer` | `src/lib/sampler-player.ts` | `24` | `24` | Синхронный `enforceSamplerQuota()` |
| `SparklePlayer` | `src/lib/sparkle-player.ts` | `24` | `24` | Синхронный `enforceSamplerQuota()` |
| `SfxSynthManager` | `src/lib/sfx-synth-manager.ts` | `24` | `24` | LRU-кэш буферов (`24` мобильные / `48` ПК), лимит воспроизведения `10.0s` с мягким затуханием |
| `TelecasterChordsSampler` | `src/lib/telecaster-chords-sampler.ts` | `12` | `12` | Синхронный `enforceSamplerQuota()` |
| `YamahaChordsSampler` | `src/lib/yamaha-chords-sampler.ts` | `12` | `12` | Синхронный `enforceSamplerQuota()` |
| `ViolinSamplerPlayer` | `src/lib/violin-sampler-player.ts` | `24` | `24` | Синхронный `enforceSamplerQuota()` |

### 5.4. Менеджеры синтезаторов
- `HarmonySynthManager` (`src/lib/harmony-synth-manager.ts`): добавлен флаг `isChangingSynth`, исключающий параллельные гонки `loadSynth` и утечки старых графов; задержка утилизации сокращена с `10s` до `2.5s`.
- `MelodySynthManagerV2` (`src/lib/melody-synth-manager-v2.ts`): дублирующее наслоение транзиентов `blackAcousticSampler` ограничено только для `!isMobileDevice`; задержка утилизации сокращена с `5s` до `2.5s`.
- `AccompanimentSynthManagerV2` (`src/lib/accompaniment-synth-manager-v2.ts`): задержка утилизации сокращена с `5s` до `2.5s`.

---

## 6. Журнал решённых проблем

### 6.1. Ошибка запуска/сборки (`error: Script not found "build"`)
- **Проблема:** сбой деплоя / dev-сервера в среде, ожидающей корректные скрипты Next.js.
- **Решение:** проверены и подтверждены скрипты `dev`, `build`, `start` в `package.json`, разделён `distDir` (`.next-dev` vs `.next`) в `next.config.js`.

### 6.2. Переработка Ambient (каша без мелодии → мелодия над текстурами)
- **Проблема:** в `ambient` смешивались текстуры и случайные вставки из чужих аксиом («каша»), после первой переделки мелодия пропадала полностью.
- **Решение:**
  - В `GeneticMemoryDecorator` отключена заливка пауз случайными аксиомами для `ambient` и `psybient`.
  - В `ambient-brain.ts` и `ambient-styles.ts` выстроена чёткая роль `melody` (певучая линия над падами/текстурами с `renderAmbientFallbackMelody`, без агрессивных мутаций).
- **Проверка:** подтверждено наличие мелодии в такте 0 (`AMBIENT bar0Mel: 3`).

### 6.3. Neurospace (`psybient`): уход от атонального джаза к Yello-груву
- **Проблема:** режим Neurospace звучал как атональный авангардный джаз (диссонансы, тритоны, `b2`, `maj7/dim`, чужие вставки).
- **Решение (`src/lib/genetic-memory-decorator.ts`, `src/lib/psybient-brain.ts`, `src/lib/psybient-styles.ts`):**
  - Отключён `GeneticMemoryDecorator` для `psybient`.
  - Добавлена квантизация высоты в Yello-лады (`YELLO_MINOR_PCS = [0, 2, 3, 5, 7, 10]`, `YELLO_MAJOR_PCS = [0, 2, 4, 7, 9]`) через `snapSemitoneToYelloScale`.
  - Очищены басовые линии и аккомпанемент от диссонирующих скачков и унисон-конфликтов.
- **Проверка (E2E по `dreamy`, `melancholic`, `calm`, `joyful`, `dark`):** `filler=0`, `badBass=0`, `tritones=0`, `maj7/dim=0`, `b2=0`, `unisonBass=0`, `shadowDrumFills=4`, `16/16` мелодических тактов, heritage-проверка `OUT_OF_SCALE: []`.
- **Известная особенность:** настроения `dreamy`, `calm`, `contemplative` используют общие `trance`-блюпринты, где мелодия намеренно отключена на секциях intro/build.

### 6.4. Утечки Web Audio, заикания со 2-го такта и падения через ~5 минут
- **Проблема:** тяжёлые утечки аудио-нод, двойное декодирование одних и тех же `.ogg` буферов, конкурентные `loadSynth`, бесконечные/длинные хвосты релизов, перманентный трэшинг `soloistBusyUntilBar = -1` на каждом такте, агрессивный `reanchor` планировщика.
- **Решение:**
  1. Исправлен сброс `soloistBusyUntilBar` в `ambient-brain.ts`, `psybient-brain.ts`, `trance-brain.ts`, `dark-foundry-brain.ts` + backoff `epoch + 4` + ленивое обновление `sessionAxiomHistory` в `src/app/ambient.worker.ts`.
  2. `instrument-factory.ts`: реальное применение `cappedRelease`, остановка транзиентов `tSrc.stop(now + 0.08)`, `shaper.oversample = 'none'`, жёсткий срез сильного перебора голосов, облегчение GC в `collectExpiredVoices`.
  3. `harmony-synth-manager.ts`: защита `isChangingSynth`, ускоренная утилизация `2.5s`.
  4. `melody-synth-manager-v2.ts`, `accompaniment-synth-manager-v2.ts`: ускоренная утилизация `2.5s`, отключение дублирующего транзиент-слоя на мобильных.
  5. `drum-machine.ts`: `sharedDrumBufferCache` (`WeakMap`), лимит `4.0s`, пропуск лишнего `StereoPannerNode`.
  6. `telecaster-guitar-sampler.ts` и `dark-telecaster-sampler.ts`: общий `sharedTelecasterBufferCache` (`WeakMap`), `oversample = 'none'`, цепочечная инициализация.
  7. `sfx-synth-manager.ts`: LRU-лимит кэша (`24` мобильные / `48` ПК), кап длительности `10.0s`.
  8. Синхронный `enforceSamplerQuota()` во всех 10 сэмплерах и в `DrumMachine`.
  9. `audio-engine-context.tsx`: сглаженный lookahead/re-anchor, освобождение `previewInstrumentRef`, спокойный интервал `collectExpiredVoices` (`750ms` / `500ms`).

### 6.5. Возврат дефолтных лимитов голосов (`256` ПК / `64` мобильные) и квот сэмплеров
- **Причина:** пользователь явно зафиксировал требование не урезать лимиты — `256` (ПК) и `64` (мобильные) являются дефолтным минимумом.
- **Решение (11 файлов):** восстановлены `voiceLimitRef`/`useState`/пол `localStorage` (`256`/`64`), `globalVoiceLimit = 256`, `remainingGlobalLimit >= 32`, `DrumMachine` (`64`/`32`), а также квоты `BlackGuitar`/`Telecaster` (`32`/`12`), `Sampler`/`Sparkle`/`SFX`/`Violin` (`24`), `TelecasterChords`/`YamahaChords` (`12`). Все утечные и CPU-фиксы сохранены.
- **Проверка:** `TRANSPILE: 11 FILES, ERRORS: 0`, нагрузочный тест квот на 80 нот подтвердил точное соблюдение всех 10 порогов (`maxAllowed - 1` перед вставкой новой ноты).

### 6.6. Ошибка `○ Compiling /_error ...` (HTTP 500 на `/favicon.ico`)
- **Причина:** в проекте одновременно существовали `public/favicon.ico` (дубликат PNG 512×512, 254 KB, созданный другой сессией) и оригинальный `src/app/favicon.ico` (настоящий ICO 16/32/48, 15 KB). Next.js 15 App Router возвращал 500:
  `Error: A conflicting public file and page file was found for path /favicon.ico (conflicting-public-file-page)`.
- **Решение:** удалён конфликтующий дубликат `public/favicon.ico`. Оригинальный `src/app/favicon.ico` (а также копии `favicon.ico` в корне и `dist/`) оставлены нетронутыми.
- **Проверка:**
  - Конфликтов между `public/` и `src/app/`: `[]`.
  - `/favicon.ico` -> `200 OK` (`content-type: image/x-icon`).
  - `/`, `/home`, `/aura-groove`, `/calibrate`, `/hypercube-dashboard`, `/timbre-lab` и все подключённые JS/CSS/изображения/манифесты -> `200 OK`.

### 6.7. Обязательный полный ансамбль (все 7 партий и мелодия) во всех жанрах и настроениях
- **Проблема:** аудит по матрице `7 жанров × 9 настроений` выявил:
  - `psybient/dreamy`, `psybient/calm`, `foundry/dreamy`, `foundry/calm` не содержали `melody`, `pianoAccompaniment`, `harmony` (выключены в общих `trance`-блюпринтах);
  - `trance` во всех настроениях кроме `dark` не генерировал `accompaniment`, `pianoAccompaniment`, `harmony` и почти не имел ударных;
  - `blues` не имел `sfx` (запрет `isProhibitedGenre` в `fractal-music-engine.ts` + отсутствие генератора SFX в `blues-brain.ts`);
  - в `blues/calm`, `cyber_blues/calm`, `reggae` условие `tension < 0.1` / `0.14` отправляло солиста в долгую паузу (до `3/24` тактов с мелодией);
  - в `fractal-music-engine.ts` `evolve()` возвращал необработанный `result.events` вместо `this.lastEvents`, из-за чего фильтр плотности и страховочные события не применялись;
  - при мьюте барабанов фолбэк `partSettings` ошибочно глушил прочие партии без явных настроек.
- **Решение (во все 5 файлов добавлены обязательные шапки-комментарии что/зачем/эффект):**
  1. `src/lib/fractal-music-engine.ts`: введён список `CORE_ENSEMBLE_PARTS` из 7 обязательных партий (активны с 0-го такта во всех секциях при не-выключенном UI), снят запрет на `sfx`/`sparkles` для `blues` и `reggae`, исправлен поиск `partSettings`, защищены все 7 партий при `maxEventsCap`, добавлен мягкий страховочный отклик мелодии для пустых тактов/бриджей, `evolve()` теперь возвращает именно `this.lastEvents`.
  2. `src/lib/trance-brain.ts`: снят барьер `if (isDarkTrance)` — ударные, гармония, пиано и аккомпанемент теперь генерируются для всех настроений `trance` с дифференциацией по характеру (`dark`, мягкие `calm/dreamy/contemplative`, яркие `joyful/enthusiastic/epic`, прочие); `renderAtmosphericEvents` учитывает `hints.sfx`.
  3. `src/lib/blues-brain.ts`: убрана постоянная пауза солиста при `tension < 0.1`, добавлена деликатная генерация `sfx` (`texture`/`glass`/`metal`) при `hints.sfx`.
  4. `src/lib/cyber-blues-brain.ts`: убрана постоянная пауза солиста при `tension < 0.1`, добавлен регулярный триггер `sfx` (`epoch % 4 === 0`).
  5. `src/lib/reggae-brain.ts`: убрана постоянная пауза солиста при `tension < 0.14`.
- **Проверка:** `TRANSPILE: 5 FILES, ERRORS: 0`; полная матрица `63/63` (`7` жанров × `9` настроений × `24` такта): `failed=0`, все 7 партий активны в каждой комбинации, мелодия присутствует в `24/24` тактах; `MUTE_TEST` подтвердил, что отключение барабанов глушит только барабаны (`drumCount=0`, `melodyCount=17`).

### 6.8. Частый стук только одной бочкой (без остальных инструментов)
- **Причины (4 найденных узла):**
  1. `src/lib/cyber-blues-brain.ts`: при декодировании компактных drum-аксиом Наследия `[tick, dur, deg, tech]` условие `val >= 24 ? val : 36` превращало **все** удары со значением `< 24` в `note: 36` (`drum_kick_reso`); в `renderHybridDrums` отсутствующий `note/midi` также падал в `36` без защиты от спама бочкой.
  2. `src/contexts/audio-engine-context.tsx`: в `scheduleEvents()` барабаны планировались первыми **без `try/catch`** вокруг остальных менеджеров — сбой в любом следующем слое обрывал весь остальной ансамбль, оставляя слышной только бочку/барабаны.
  3. `src/app/ambient.worker.ts`: при задержке потока/вкладки на 1–2 такта планировщик возвращал `25ms` и «выстреливал» такты очередью, наслаивая удары бочки.
  4. `src/lib/drum-machine.ts`: в `BLUES_KIT_CORE` не хватало `25678__walter_odington__avalanche-hat` и `drum_deep_tech_kick` (используемых `foundry`), фолбэк неизвестного kick вёл на громкий `drum_foundry_quality`, не было защиты от слишком частых/дублирующихся бочек.
- **Решение (во все 4 файла добавлены обязательные шапки-комментарии что/зачем/эффект):**
  1. `src/lib/cyber-blues-brain.ts`: не-MIDI значения `< 24` больше не превращаются в бочку `36`; отсутствующий `note/midi` игнорируется; добавлена дедупликация бочки (`>= 0.15` доли) и отбраковка повреждённых аксиом (`>= 5` бочек без других барабанов или `> 8` бочек за такт).
  2. `src/lib/drum-machine.ts`: добавлены `25678__walter_odington__avalanche-hat` и `drum_deep_tech_kick` в `BLUES_KIT_CORE`, фолбэк kick переведён на `kick_soft`, добавлены `safeTempo` (`20..300`), минимальный зазор между бочками `0.10s` и кап `<= 8` бочек за такт. Лимиты голосов (`64` ПК / `32` мобильные) сохранены.
  3. `src/contexts/audio-engine-context.tsx`: добавлен `safeTempo` и индивидуальный `try/catch` вокруг каждого менеджера в `scheduleEvents()`.
  4. `src/app/ambient.worker.ts`: при остатке `< stepMs * 0.25` расписание мягко перепривязывается к `now + stepMs` (минимум `100ms`), исключая очереди по `25ms`.
- **Проверка:** `TRANSPILE: 4 FILES, ERRORS: 0`; `TEST1_COMPACT: { kicks1: 2, snares1: 2, hats1: 7 }`; `TEST2_OBJ_SPAM: { kicks2: 2, snares2: 2 }`; `TEST3_DM_GUARD: { count: 4, minGap: 0.125 }`; `TEST4_MISSING_FROM_CORE: []`; `ALL_DRUM_GUARDS_OK: true`; `/aura-groove -> 200`.

### 6.9. Заикания и перегруз аккордами в Cafe's Blues (`blues`) — возврат игры «одним пальцем»
- **Причины (4 найденных узла):**
  1. `src/lib/classic-blues-style.ts`: `renderClassicConversationalComp()` играл 2–3-нотные аккорды × 4 удара (`8–12` нот/такт), `renderClassicUnisonLock()` — 3-нотные пауэр-аккорды (`9` нот/такт), а `renderClassicPianoAnswer()` не имел строгой слотовой дедупликации.
  2. `src/lib/blues-brain.ts`: `renderConversationalAccompaniment()` в 30% тактов наслаивал полные 4-нотные септаккорды (`duration: 3.0`, `release: 2.5s`), аксиомы Наследия аккомпанемента пропускали аккордовые пачки без моно-дедупликации, а `instrumentOverrides.melody` в `classicProfile` не удерживался на паузах солиста (вызывая пересоздание графа `guitar_shineOn` ↔ `organ_soft_jazz`).
  3. `src/lib/accompaniment-synth-manager-v2.ts` и `src/lib/piano-accompaniment-manager.ts`: жёсткое добавление `+ 1.5с` (и `+ 0.5с` для пиано) ко всем коротким нотам превращало удары в перекрывающиеся хвосты по `63–74` одновременных нот (`85–123` осциллятора).
  4. `src/lib/music-theory.ts`: алиасы органов `organ_jimmy_smith` и `organ_prog` не находились в реестре и падали в тяжёлый 3-осцилляторный пила-пэд `'synth'` (втрое выше нагрузка), а `telecasterChords` отсутствовал в белом списке сэмплеров.
- **Решение (во все 5 файлов добавлены обязательные шапки-комментарии что/зачем/эффект):**
  1. `src/lib/classic-blues-style.ts` (`V1.1`): `renderClassicConversationalComp()`, `renderClassicUnisonLock()` и `renderClassicPianoAnswer()` переведены в строгий одноголосный режим («одним пальцем» — макс. 1 нота на слот, до 3 ударов/такт, короткий релиз, `phrasing: 'staccato'`, `params.isOneFinger: true`).
  2. `src/lib/blues-brain.ts` (`V89.8`): добавлен `enforceOneFinger()` для обеих рук (`accompaniment` и `pianoAccompaniment`, включая аксиомы Наследия), переведён `renderConversationalAccompaniment()` в моно-режим (1 нота на удар, `release: 0.65s`), закреплён `instrumentOverrides.melody` на паузах солиста в `classicProfile`, исключена нарезка `accompaniment`/`pianoAccompaniment` в `rippleLongNote`.
  3. `src/lib/accompaniment-synth-manager-v2.ts` (`V2.6`): для `staccato`/`isOneFinger` добавочный хвост уменьшен с `1.5с` до `0.12с` (длинные пады других жанров не затронуты).
  4. `src/lib/piano-accompaniment-manager.ts` (`V2.6`): для `isOneFinger` добавочный хвост уменьшен с `0.5с` до `0.12с`.
  5. `src/lib/music-theory.ts` (`V9.0`): добавлен `telecasterChords` в список сэмплеров; `organ_jimmy_smith` и `organ_prog` направляются в лёгкий 1-осцилляторный `'organ'`.
- **Проверка:** `TRANSPILE: 5 FILES, ERRORS: 0`; `TIMBRE_MAP: { organ_jimmy_smith: 'organ', organ_prog: 'organ', telecasterChords: 'telecasterChords' }`; все 9 настроений `blues` × 24 такта: `maxAccSimult=1`, `maxPiaSimult=1`, `melBars=24/24`, `missing=[]`, `melSw` снизился с `5` до `1` (`calm`/`epic`), пиковые осцилляторы упали (`calm`: `85→63`, `joyful`: `116→70`, `epic`: `120→87`, `enthusiastic`: `123→84`, `dreamy`: `63→50`); `HERITAGE_STRESS: { hMaxAccSim: 1, hMaxPiaSim: 1 }`; `ALL_CAFE_BLUES_OK: true`; `/aura-groove -> 200`.

### 6.10. Синусоидальное заполнение шкалы прогресса над тулбаром
- **Задача:** сохранить исходную тонкую линию `1px` (`bg-white/10`) посередине по вертикали и рисовать прогресс проигрывания поверх неё частой плавной синусоидой (в стиле Google Play / Yandex Music).
- **Решение (добавлены шапка-комментарий в `src/components/AuraGrooveRoute.tsx`):**
  1. `src/components/AuraGrooveRoute.tsx` (`V17.9`): обёртка прогресс-бара (`top-[71%]`, `-translate-y-1/2`, `h-[14px]`) оставляет базовую линию `1px` строго по центру, а поверх неё выводит бесшовный SVG-поток из 28 периодов синусоиды (период `14px`, цвет `hudColor`, обрезка по `progressPct%`, анимация работает при `optimisticIsPlaying` и ставится на паузу при остановке).
  2. `src/app/globals.css`: добавлены GPU-кейфреймы `@keyframes progress-wave-scroll` (`translate3d(-14px, 0, 0)`) и уважение к `prefers-reduced-motion`.

### 6.11. Единое обновление версии проекта до `v 2.0.1. CC BY 4.0`
- **Задача:** заменить номер версии проекта везде на `v 2.0.1. CC BY 4.0`.
- **Решение (во все изменённые файлы кода добавлены/обновлены шапки-комментарии что/зачем/эффект):**
  1. `package.json`: `"version": "2.0.1"` (валидный semver без пробелов и текста лицензии) + `"license": "CC-BY-4.0"`.
  2. UI-компоненты и встроенная справка: `src/app/page.tsx` (`v 2.0.1. CC BY 4.0`), `src/components/AuraGrooveRoute.tsx` (`AuraGroove v 2.0.1. CC BY 4.0`), `src/app/hypercube-dashboard/page.tsx` (`Masterforge Root Terminal | v 2.0.1. CC BY 4.0`), `src/lib/info-docs.ts` (все упоминания в RU/EN руководствах, дисклеймерах и credits).
  3. Документация и журналы: `src/SOCIAL_CONTRACT.md`, `src/SYSTEM_PROTOCOL.md`, `src/lib/project_history.md` (новая запись сверху с сохранением истории), `CODEBASE_SPECIFICATION.md`, `docs/DNA_RULES.md`, `docs/TECHNICAL_OVERVIEW.md`, `TECHNICAL_OVERVIEW.md`, `INFO_CENTER_EN.md`, `INFO_CENTER_RU.md`, `USER_MANUAL_EN.md`, `USER_MANUAL_RU.md`, `userguide_eng.txt`, `userguide_rus.txt`, `project_spec.md`.
- **Не тронуто намеренно:** внутренние версии отдельных модулей в docblock (например `yamaha-chords-sampler.ts` V1.8), lock-файлы, зависимости и исторические записи прошлых релизов в `src/lib/project_history.md`.

### 6.12. Снижение частоты синусоиды прогресс-бара в 3 раза и независимый аудит (`INDEPENDENT_AUDIT.md`)
- **UI-правка синусоиды (`src/components/AuraGrooveRoute.tsx`, `src/app/globals.css`):**
  - Период волны увеличен с `14px` до `42px` (частота снижена ровно в 3 раза), число бесшовных циклов `10` (`width=420px`), амплитуда сохранена (`y=7 ± 3.6px`), скорость дрейфа сохранена (`3.6s` на `42px` вместо `1.2s` на `14px`), `@keyframes progress-wave-scroll` обновлён на `translate3d(-42px, 0, 0)`.
- **Независимая оценка (`INDEPENDENT_AUDIT.md`):**
  - Выполнены независимая инженерная оценка (включая замеры `npx tsc --noEmit`: 846 ошибок под `ignoreBuildErrors: true`, `382` `any`, `firestore.rules`, невызываемый `saveDnaCache()`, неэффективный `maxEventsCap`, мёртвые дубликаты) и независимая оценка генетического скрещивания, мутаций и работы с Наследием.

### 6.13. Декларативная музыкальная генетика с мгновенным откатом (без переделки 7 «мозгов»)
- **Архитектура:** вся новая логика вынесена в 3 изолированных декларативных модуля; **ни один из 7 рабочих жанровых «мозгов» не изменён (0 строк правок)**.
- **Новые файлы:**
  1. `src/lib/genetics-config.ts`: единый манифест флагов (`enabled`, `crossover`, `diatonicMutations`, `beautyArbiter`, `masterpieceEvolution`, `strictHeritageIsolation`, с чтением из `localStorage` ключ `AuraGroove_GeneticsFlags`) и декларативные таблицы `GENETICS_PROFILES` для 7 жанров и 3 групп настроений (`light`/`neutral`/`dark`), включая жёсткий инвариант `blues: { accompaniment: 1, pianoAccompaniment: 1 }`.
  2. `src/lib/heritage-genetics.ts`: чистый функциональный слой — строгий подбор совместимых родителей (`ignored !== true`, `genre`, `mood`, `vector.t`), два музыкальных кроссовера (`rhythm_contour`, `call_response`) с удержанием темы на `4–8` тактов, диатонические мутации по активному ладу и турнирный жанрово-ладовый арбитр красоты (`scoreMelodyCandidate`).
  3. `src/lib/masterpiece-evolution.ts`: чистый адаптер наследования характера (`baseTempo` в рамках жанра без искажения `nativeBpm` донора, `tensionMap`) от лайкнутых `masterpieces` под отдельным флагом `masterpieceEvolution`.
- **Минимальные точки подключения (с обязательными шапками-комментариями):**
  1. `src/lib/genetic-memory-decorator.ts` (`V4.2`): учитывает `useHeritage`, `ignored !== true`, совместимые жанры и группу настроения.
  2. `src/lib/fractal-music-engine.ts`: 5-строчный вызов `evolveSuiteDnaFromMasterpieces()` поверх `generateSuiteDNA()`.
  3. `src/app/ambient.worker.ts` (`V9.4`): исключение `ignored === true` и детерминированный PRNG в `pickActiveAnchor()`, передача контекста в `GeneticMemoryDecorator`, декоратор `HeritageGeneticsEngine` поверх `evolve()`, команды `update_masterpieces` и `update_genetics_flags`.
  4. `src/contexts/audio-engine-context.tsx`: подключён `saveDnaCache()` после загрузки `heritage_axioms` + `masterpieces` из Firestore и синхронизация `masterpieces` / `geneticsFlags` с воркером.
- **Мгновенный откат:** при `enabled: false` (или `masterpieceEvolution: false` отдельно) возвращаются исходные данные 1-в-1 без единого изменения.

### 6.14. Устранение 40-минутных утечек аудио, плавный релиз мелодии до `5s`, Ambient «одним пальцем» и `.gitignore` для `next.config.js`
- **GitHub sync (`/.gitignore`):** добавлен `/next.config.js` (в контейнере нет `.git`, поэтому при уже отслеживаемом файле в удалённом репозитории требуется один раз выполнить `git rm --cached next.config.js`).
- **Утечки за 40+ минут работы и деградация звука (найдены и устранены во всех ключевых узлах):**
  1. `src/lib/instrument-factory.ts` (`V34.3`): добавлен потолок `MAX_FADING_VOICES` (`64` ПК / `24` мобильные) с синхронной очисткой просроченных голосов в `enforceVoiceLimit()`; добавлен `setParamSmooth()` (`cancelScheduledValues(now)` + `setTargetAtTime`) и дедупликация `lastPan`, `lastHpf`, `lastVolume` для остановки бесконечного роста очереди `AudioParamTimeline`. Глобальные лимиты `256` / `64` сохранены.
  2. `src/lib/piano-accompaniment-manager.ts` (`V2.7`): в `dispose()` исправлена утечка Rhodes (`dispose()` вместо `disconnect()` + `null`), проброшены `e.params` (флаги `isOneFinger`, `hand`, `release`) в `rhodesInstrument.noteOn(...)`.
  3. `src/lib/accompaniment-synth-manager-v2.ts` (`V2.7`), `src/lib/melody-synth-manager-v2.ts` (`V2.8`), `src/lib/harmony-synth-manager.ts` (`V6.4`): монотонный `cleanupSeq` вместо `Date.now()`-коллизий ключей, удаление ключей в таймере и abort-хендлере, `disposed`-гвард после `await`, безопасная очистка через `Array.from(...)`. Для пэдов Ambient (`n.params?.isAmbientPad`) отключено искусственное снижение HPF до `42 Hz`.
  4. `src/lib/drum-machine.ts` (`V8.1`): добавлен `dispose()` (`stop()` + `preamp.disconnect()`).
  5. `src/lib/dark-telecaster-sampler.ts` (`V6.5`): в `dispose()` добавлены пропущенные `this.overdrive.disconnect()` и `this.toneFilter.disconnect()`; во всех 4 гитарных сэмплерах (`black`, `telecaster`, `darkTelecaster`, `cs80`) добавлен `cancelScheduledValues(now)` в `setOutputTrim()` и `setPreampGain()`.
  6. `src/contexts/audio-engine-context.tsx` (`V105.4`): `cancelScheduledValues(now)` в `setEQGainCallback`, обработчик `visibilitychange` для немедленного `collectExpiredVoices()` при возврате вкладки из фона, полное освобождение всех 13 менеджеров/сэмплеров, `previewTimeoutRef`, `previewInstrumentRef`, `mediaRecorderRef` и всех шинных узлов в unmount-cleanup.
- **Плавное затухание релизов мелодии (до `5.0s` на ПК без резкого обрыва):**
  - `src/lib/instrument-factory.ts`: на ПК `activeDur <= 4.0s`, `releaseTime` в `[2.4, 5.0]s`, `releaseTau = cappedRelease / 5.0`, `expirationTime = releaseStart + cappedRelease + 0.25` (затухание `-43.5 dB` до `osc.stop()`); на мобильных `activeDur <= 2.6s`, `releaseTime` в `[1.2, 2.2]s`.
  - 4 сэмплера мелодии (`black-guitar-sampler.ts` `V7.0`, `telecaster-guitar-sampler.ts` `V6.6`, `dark-telecaster-sampler.ts` `V6.5`, `cs80-guitar-sampler.ts` `V6.8`): на ПК хвост `>= 5.0s` (до `7.0s` при длинных нотах/буферах), `fadeLen = stopTime - releaseStart`, `releaseTau = fadeLen / 5.0` (равномерное затухание до `0.0067` / `-43.5 dB` ровно к `stopTime`). Квоты сэмплеров (`32/12` и `12`) и `isTransientMode` сохранены.
  - `src/lib/ambient-styles.ts` (`V1.1`) и `src/lib/ambient-brain.ts` (`V140.1`): кап релиза мелодии поднят до `2.8s` (фолбэк) / `3.2s` (Heritage).
- **Ambient — игра «одним пальцем» в обе руки (`accompaniment` и `pianoAccompaniment`):**
  - `src/lib/ambient-styles.ts` (`V1.1`): `renderAmbientPadChords()` выдаёт **1 поющий тон пэда за такт** (чередование корня, квинты и терции по тактам, `duration: 2.8`, `attack: 0.35`, `release: 1.15`, `isOneFinger: true, hand: 'left'`); арпеджио и пробежки `pianoAccompaniment` помечены `isOneFinger: true, hand: 'right'` с укороченными релизами (`0.75s` / `0.65s`).
  - `src/lib/ambient-brain.ts` (`V140.1`): добавлен `enforceOneFinger()` для обеих рук (включая Heritage-аксиомы с обрезкой перекрытия перед следующей нотой), пэды больше **не наслаиваются** поверх Heritage-аккомпанемента.
  - `src/lib/genetics-config.ts`: закреплён инвариант `ambient.maxSimultaneousByPart: { accompaniment: 1, pianoAccompaniment: 1 }`.
- **Проверка:** `TRANSPILE CHECK FILES: 14 ERRORS: 0`; все 4 сэмплера подтвердили `totalSec=5.5s` (короткая) / `5.47s` (длинная), `decayAtStop=0.0067` (`-43.5 dB`), `preampCancelled=true`, `trimCancelled=true`; `darkDisconnectsOverdriveAndTone=true`; Ambient (9 настроений × 24 такта + Heritage-стресс) и Blues (`calm`, `dreamy`, `joyful` × 24 такта): `maxAccSimult=1`, `maxPiaSimult=1`, `missingMel=0`, `missingOneFinger=0`; маршруты `/`, `/aura-groove`, `/hypercube-dashboard` -> `200`.

---

### 6.15. Завершение генетики: Заход 2 (`masterpieces` → `SuiteDNA` + `saveDnaCache()`) и Заход 3 (калибровка жанр×настроение + матрица `63/63`)
- **Заход 2 — замкнута живая обратная связь «лайк → SuiteDNA → кэш»:**
  1. `src/lib/dna-cache.ts`: добавлены `saveMasterpiecesOnlyToDnaCache()` (не затирает закэшированные `axioms`) и `appendMasterpieceToDnaCache()` (мгновенная дозапись лайков с дедупликацией и капом `500`).
  2. `src/lib/masterpiece-evolution.ts`: приоритет живых `User_Like` над `AI_Arbiter`, использование калиброванного профиля `getResolvedGeneticsProfile(genre, mood)`, сохранение `hasHeritageBpm` без искажений, проброс `evolvedFromMasterpieceId`, `evolvedOrigin`, `evolvedDensityBias` в `SuiteDNA`.
  3. `src/contexts/audio-engine-context.tsx`, `src/hooks/use-aura-groove.ts`, `src/app/ambient.worker.ts`: добавлен `registerMasterpiece()` (лайк сразу попадает в IndexedDB и воркер без перезагрузки), в `SCORE_READY` проброшены `evolvedFromMasterpieceId` и `geneticStrategy`.
- **Заход 3 — декларативная калибровка весов арбитра и кроссовера под жанр И настроение (`0` строк правок в 7 «мозгах»):**
  1. `src/lib/genetics-config.ts`: для всех 7 жанров добавлены `moodOverrides` по 3 группам настроений (`light` / `neutral` / `dark`) и нормализатор `getResolvedGeneticsProfile(genre, mood)` (суммы `crossoverWeights`, `mutationWeights`, `arbiterWeights` строго `1.0`, инварианты полифонии `ambient`/`blues` сохранены).
  2. `src/lib/heritage-genetics.ts`:
     - исправлен критичный баг `parseAxiomNotes()`, где объектные фразы `[{ t, d, deg }]` ломались в `decompressCompactPhrase()` и выключали кроссовер;
     - калиброванные веса `crossoverWeights` и `mutationWeights` теперь реально управляют вероятностью кроссовера и выбором мутаций;
     - исправлена проверка `chordPcs.has(mod12(e.note))`, добавлен анти-фальшь гейт консонанса (`>= min(0.65, orig - 0.04)`) и дедупликация слотов (`< 0.06` доли) в `crossoverCallResponse`;
     - кроссовер двух родителей получает небольшой приоритет (`0.14 * weight`) только при прохождении гейта консонанса.
- **Проверка:** `transpileErrors: 0` (7 файлов), `normFail: 0` (21 профиль жанр×группа настроения), `moodDiffOk: true`, `rollbackOk: true`, `mpChecks` все `true`. Полная матрица **`63/63` (`7` жанров × `9` настроений × `24` такта = `1 512` тактов)**: `emptyBars: 0`, `melodyMissing: 0`, `missingCoreCombos: 0`, `invariantViolations: 0`, `totalApplied: 975`, `evolvedHits: 9/9` по каждому жанру. Распределение стратегий: `original: 537`, `rhythm_contour: 342`, `call_response: 297`, `chord_tone_pull: 111`, `diatonic_inversion: 97`, `passing_tone: 64`, `octave_echo: 33`, `rhythmic_stretch: 18`, `gentle_jitter: 13`. Маршруты `/`, `/aura-groove`, `/hypercube-dashboard` -> `200`.

---

### 6.16. Преобразование `cyber_blues` в тяжёлый рок-блюз (Black Sabbath & Cyber Outlaw Blues)
- **Корень проблемы:**
  - В `src/lib/music-theory.ts` (`resolveSemanticTimbre`) жанр `cyber_blues` ошибочно маршрутизировался через префикс Foundry (`fo*`) вместо готовых doom/blues-rock пресетов `SB_PRESETS` (`sb_*`), а алиас `sb_organ_prog` вообще отсутствовал в реестре.
  - В `src/lib/melody-synth-manager-v2.ts` слой плотного гитарного тела срабатывал только для `guitar_muffLead`/`guitar_shineOn`, пропуская `sb_guitar_muffLead`/`sb_guitar_shineOn`.
  - В `src/lib/cyber-blues-brain.ts` общие блюпринты `blues/*` протаскивали мягкие тембры (`bass_jazz_warm`, `organ`, `piano`), фильтр `useNarrativeFilter` обрезал не-golden ноты аксиом Наследия до `weight: 0.3, durationScale: 0.4`, а в SFX преобладал `bongo` (`0.36`).
- **Что изменено:**
  1. `src/lib/bass-presets.ts`: добавлен пресет **`bass_sabbath_fuzz`** (суб-синус + рычащая пила, `drive: { type: 'muff', amount: 0.62, tone: 1450 }`, вырез мути `240 Hz -4.2 dB`, лёгкая атака медиатором).
  2. `src/lib/sb_presets.ts` (V2.0): добавлены хирургические `hpf`/`mud`-срезы на всех `sb_*` пресетах, подтянуты огибающие пэдов против размазывания аккордов, усилен перегруз Rhodes и добавлен недостающий **`sb_organ_prog`** (Jon Lord / Doom Prog B3, `muff: 0.95`).
  3. `src/lib/music-theory.ts` (V9.1): выделена прямая маршрутизация `cyber_blues` → `sb_*` + `darkTelecaster` + `telecasterChords` + `bass_sabbath_fuzz`/`bass_rock_pick` (включая пустые/служебные хинты `none`/`melody`/`accomp` для баса). Поведение `foundry`, `blues`, `ambient`, `trance`, `psybient`, `reggae` не изменено.
  4. `src/lib/melody-synth-manager-v2.ts` (V2.9): гитарное наслоение на десктопе расширено на `sb_guitar_muffLead` и `sb_guitar_shineOn`.
  5. `src/lib/cyber-blues-brain.ts` (V2.0):
     - добавлены 3 профиля для всех 9 настроений: **`doom`** (`dark`/`gloomy`/`melancholic`/`anxious` — Black Sabbath half-time sludge + тритон `b5`), **`outlaw`** (`epic`/`enthusiastic`/`joyful` — драйвовый biker rock-blues), **`desert`** (`calm`/`dreamy`/`contemplative` — гипнотический stoner blues-rock);
     - жёсткие `instrumentOverrides` для всех 5 мелодических партий с полным уважением к `preferredInstrument` Наследия (через `sb_*`);
     - усилено звучание аксиом Наследия: мелодия не режется в короткие точки, получает `drive` и редкие квинтовые/тритоновые дабл-стопы; аккомпанемент Наследия утолщается в баритоновые пауэр-аккорды (`+7` / `+6`); бас Наследия получает muff-драйв (`0.70..0.92`);
     - профильные генеративные бас-риффы и барабанные грувы (с сохранением анти-пулемёт гарда бочки), хриплый Rhodes/B3 вместо бледной тени, тёмный outlaw SFX (`metal`/`wood`/`glass`/`voice`).
  6. `src/lib/mixer-settings.ts` (V7.1): сбалансирован `genreTrim.cyber_blues` (`melody: 0.90`, `accompaniment: 1.05`, `bass: 1.05`, `harmony: 0.92`, `pianoAccompaniment: 0.78`, `drums: 0.82`, `sfx: 0.42`, `sparkles: 0.32`).
- **Проверка:** `ts.transpileModule` — `6` файлов, `ERRORS: 0`; `resolveSemanticTimbre` для `cyber_blues` — `bad: 0`, `foLeaks: 0`; `foundry` → `foorgan`, `blues` → `organ`, `sb_organ_prog` присутствует в `UNIFIED_V2_REGISTRY`. Прогон `CyberBluesBrain` по `9` настроениям × `24` такта (`216` тактов): генеративный режим (`badOverrides: 0`, `tritoneBars: 56`, `powerChordBars: 190`, `maxKickInBar: 4`, `kickOnlyBars: 0`, `minMelWeight: 0.80`) и режим с аксиомами Наследия + битым kick-spam барабаном (`badOverrides: 0`, `tritoneBars: 54`, `powerChordBars: 203`, `maxKickInBar: 4`, `kickOnlyBars: 0`, `minMelWeight: 0.80`). Регрессия: `Blues` (`maxAccSimult: 1, maxPiaSimult: 1`), `Ambient` (`maxAccOverlap: 1, maxPiaOverlap: 1`).

---

### 6.17. Разбор реальной записи `cyber_blues` и устранение «робкого эмбиентного» звучания
- **Диагноз по записи пользователя (`AuraGroove_2026-12-31_034376a8.webm`):**
  1. `rippleLongNote()` в `cyber-blues-brain.ts` перехватывал все длинные ноты (бас, мелодию, аксиомы Наследия, пауэр-аккорды, Rhodes), превращая их в медленные эмбиент-волны (`attack: 0.8s, release: 2.5s`) со случайными нотами.
  2. `sb_synth_ambient_pad_lush` (`a: 0.38s, lpf: 1400 Hz`) глушил пауэр-аккорды на `E2` до ~`784 Hz`, а `accompaniment-synth-manager-v2.ts` добавлял `+1.5s` хвоста на каждый не-staccato аккорд.
  3. `WaveShaper` в `instrument-factory.ts` не имел `preGain` и почти не входил в жёсткий перегруз на входе `level ≈ 0.22`.
  4. `pianoAccompanimentManager` игнорировал `sb_ep_rhodes_warm` / `sb_organ_soft_jazz` и всегда играл чистый `V2_PRESETS.ep_rhodes`.
  5. Реальный баланс каналов в `mixer-settings.ts` держал `melodySynth` (`0.075`) в 4 раза тише `harmony` (`0.304`) и `piano` (`0.206`), а старый `configVersion: 8` сохранял `drums: 0.50` в `localStorage`.
  6. В `fractal-music-engine.ts` конструктор `CyberBluesBrain` получал неверные аргументы, а `DarkBluesBlueprint` запускал `cyber_blues` на сонных `62 BPM`.
- **Что исправлено:**
  1. `src/lib/cyber-blues-brain.ts` (V2.1): убраны все вызовы `rippleLongNote`, пэд-аккомпанемент заменён на мгновенную ритм-гитару `sb_guitar_clean` и рычащий B3 (`sb_organ` / `sb_organ_prog` / `sb_organ_soft_jazz`), добавлен флаг `isPowerChord: true`, усилены ударные Bonham/Ward (`drum_kick_reverb`, плотный бэкбит `3/9`, `drum_snare_off`, `isHeavyRock: true`).
  2. `src/lib/instrument-factory.ts` (V34.4): добавлена опциональная поддержка `drive.preGain` (`1.0–6.0` с компенсацией RMS) и открытый `sustainCutoff` (`2200–5200 Hz`) только для high-gain пресетов; остальные жанры не затронуты.
  3. `src/lib/sb_presets.ts` (V2.1) и `src/lib/bass-presets.ts`: задан `preGain` (`2.8–5.0` на `sb_*`, `3.2` на `bass_sabbath_fuzz`), открыты `lpf`/`cabCap` (`3400–5000 Hz`), уплотнены атаки.
  4. `src/lib/accompaniment-synth-manager-v2.ts` (V2.8): `isPowerChord` исключает `+1.5s` размытие, мгновенное переключение в `sb_*`, HPF `95 Hz` на пауэр-аккордах.
  5. `src/lib/piano-accompaniment-manager.ts` (V2.8) и `src/contexts/audio-engine-context.tsx`: динамическая загрузка `sb_ep_rhodes_warm` / `sb_organ_soft_jazz` для `cyber_blues`.
  6. `src/lib/drum-machine.ts`: при `isHeavyRock: true` тарелки и открытый/закрытый хэт не давятся до `0.34/0.38`.
  7. `src/lib/mixer-settings.ts` (V7.2): `configVersion: 9` (сброс старого кэша в браузере), реальная перебалансировка `cyber_blues` (`melody: 2.35 → 0.197`, `accompaniment: 2.10 → 0.176`, `bass: 1.15 → 0.414`, `drums: 1.35`, `harmony: 0.42 → 0.139`, `pianoAccompaniment: 0.35 → 0.092`, `sfx: 0.16`, `sparkles: 0.08`).
  8. `src/lib/fractal-music-engine.ts`: исправлен вызов конструктора `CyberBluesBrain`, добавлен нижний порог темпа без явного Heritage BPM (`doom: 78`, `desert: 84`, `outlaw: 98`).
- **Проверка:** `ts.transpileModule` — `10` файлов, `ERRORS: 0`; `Engine dark baseTempo: 78`, `epic: 98`; `slowAttacks: 0`, `padWalls: 0`, `powerMarked: 1323/1485`, `heavyDrums: 2943`, `maxKick: 4`, `kickOnly: 0`; регрессия `Blues` (`1/1`), `Ambient` (`1/1`); маршруты `/`, `/aura-groove`, `/hypercube-dashboard` → `200`.

---

### 6.18. Разделение овердрайвов гитары и органа в `cyber_blues` (устранение грязи)
- **Диагноз по второй записи (`AuraGroove_2026-12-31__1__01030738.webm`):** темп, кач и вес ударных стали заметно лучше, но одновременные жёсткие `muff`/`fuzz` овердрайвы (`preGain: 3.0–5.0`) на гитаре, органе, Rhodes и басе — плюс `eventParams.drive: 0.80–1.0` из `cyber-blues-brain.ts` и `two-hand-accompaniment.ts`, перекрывавшие настройки пресетов — давали интермодуляционную кашу и верхний зуд в середине.
- **Что исправлено:**
  1. `src/lib/sb_presets.ts` (V2.2): все `sb_*` переведены с жёсткого `muff`/`fuzz` на мягкое ламповое насыщение `soft`. Органы (`sb_organ*`), Rhodes (`sb_ep_rhodes_warm`) и пэды очищены (`preGain: 1.0`, `amount: 0.12–0.28`, `hpf: 200–210 Hz`, `mud: -5.5 dB`). Гитары держат собранный кранч (`preGain: 1.9–2.4`, `amount: 0.58–0.72`, `cabCap: 3200–3600 Hz`, `mud: -4.5..-5.0 dB`).
  2. `src/lib/bass-presets.ts`: `bass_sabbath_fuzz` переведён на собранный `soft` драйв (`preGain: 1.35`, `amount: 0.35`, `cutoff: 1250 Hz`, вырез `240 Hz -5.5 dB`).
  3. `src/lib/cyber-blues-brain.ts` (V2.2): добавлен финальный лимитер `eventParams.drive` перед возвратом такта — на орган и Rhodes тяжёлый драйв больше никогда не попадает (`pianoAccompaniment <= 0.14`, `organ <= 0.26`, `bass: 0.24–0.42`, `guitar accomp: 0.45–0.62`, `melody: 0.52–0.74`), 3-нотные пауэр-аккорды сужены до чистых 2-нотных квинт/тритонов.
  4. `src/lib/drum-machine.ts`: слегка прибраны тарелки/хэты на `isHeavyRock` (`open_hh: 0.50`, `hat: 0.46`, `ride/crash: 1.0`), чтобы не шипеть вместе с гитарой.
  5. `src/lib/mixer-settings.ts` (V7.3): `configVersion: 10`, добавлен воздух в миксе `cyber_blues` (`accompaniment: 1.50`, `melody: 2.25`, `drums: 1.22`, `bass: 1.05`, `harmony: 0.36`, `pianoAccompaniment: 0.28`, `sfx: 0.14`, `sparkles: 0.06`).
- **Проверка:** `ts.transpileModule` — `5` файлов, `ERRORS: 0`; `NON_SOFT_SB: []`; потолки `eventParams.drive` по `9 × 24` тактам: `maxOrganDrive: 0.23`, `maxPianoDrive: 0.14`, `maxBassDrive: 0.42`, `maxGuitarAccDrive: 0.62`, `maxMelodyDrive: 0.66`; `configVersion: 10`; маршруты `/`, `/aura-groove`, `/hypercube-dashboard` → `200`.

### 6.19. Cyber Blues V2.3 — драматургия актов солиста и контраст «чистый солист над перегруженной подложкой» (2026-12-31)
- **Запрос пользователя:** периодически переключать тяжёлую гитару в `cyber_blues` на чистый `guitar_shineOn`, сэмпловый `cs80` и чистые органы (`organ`, `organ_soft_jazz`) по живой, вариативной от трека к треку драматургии (привязанной к `T` и 4-тактовой/12-тактовой сетке, без жёстких границ вроде «12–24»), включая красивый контраст чистого органного соло над тёплой перегруженной подложкой (`sb_synth_ambient_pad_lush`).
- **Что сделано в `src/lib/cyber-blues-brain.ts` (V2.3):**
  1. Введены 6 актов солиста (`CyberSoloistAct`): `sb_lead` (`sb_guitar_muffLead`), `sb_shine` (`sb_guitar_shineOn`), `clean_shine` (`guitar_shineOn`), `cs80_lead` (`cs80`), `organ_prog` (`organ`), `organ_jazz` (`organ_soft_jazz`) с калибровкой громкости (`ACT_MELODY_WEIGHT_SCALE`).
  2. Вариативная длительность актов **8 / 12 / 16 тактов** (строго кратно 4 тактам для синхронного переключения с `melody-synth-manager-v2` и `accompaniment-synth-manager-v2`), выбор акта и подложки определяется от `seed` и коридора напряжения `T` (низкое `< 0.42`, среднее `0.42–0.72`, высокое `> 0.72`) с защитой от повторов (кроме пика `sb_lead` при `T >= 0.78`).
  3. **Равномерный хеш `dramaturgyHash`:** при проверке симуляцией выяснилось, что `calculateMusiNum` (сумма цифр) кластеризует значения в диапазоне `0..35` и не даёт сработать альтернативным подложкам; заменён на детерминированный 32-битный хеш в `pickAccompForAct`, `pickNextSoloistAct` и `ensureSoloistAct`.
  4. **Зеркальные подложки без конфликта перегрузов:** `organ_prog` → `sb_synth_ambient_pad_lush` (тёплый перегруженный пэд, `drive 0.30–0.44`, `lpf: 2100 Hz`) / `sb_guitar_clean` / баритоновый `sb_organ_prog` на октаву ниже; `organ_jazz` → `sb_synth_ambient_pad_lush` / `sb_guitar_clean`; `cs80_lead` → `sb_synth_ambient_pad_lush` / `sb_guitar_clean`; `clean_shine` → `sb_organ_soft_jazz` / `sb_synth_ambient_pad_lush`; `sb_shine` и `sb_lead` → `sb_guitar_clean` / `sb_organ_soft_jazz` / `sb_organ`.
  5. **Фразировка, регистры и защита на мостах (`isBridge`):** органное соло поднято в `C4–F#5` (`MIDI 60–78`, `drive: 0`, без дабл-стопов); `cs80` — `legato`, `duration ×1.45`, `drive: 0`, без дабл-стопов; `clean_shine` — `duration ×1.25`, `drive: 0.22`; `pianoAccompaniment` на чистых/органных актах смягчён (`weight <= 0.36`, `drive: 0.14`); любой органный аккомпанемент (включая `isBridge`) зажат в баритон `38–58` (`D2–A#3`), чтобы не мутить бас; `isBridge` синхронизирован с драйвом активного акта.
  6. **Вдох перед сменой солиста:** на такте `endBar - 1` подрезаются поздние мелодические ноты (`> 3.1`) и добавляется мягкий томовый переход (`Mid_Tom` / `Low_Tom` на `3.0 / 3.5`); активный акт и подложка отображаются в `narrative`.
- **Проверка (12 seed × 9 настроений × 48 тактов = 5 184 такта + 108 bridge-тактов):**
  - `ts.transpileModule` — `ERRORS: 0`; `fo*` утечки: `0`; невалидные пресеты: `[]`; нарушения на мостах: `0`.
  - Присутствуют все 6 солистов: `sb_guitar_muffLead` (`1 320`), `sb_guitar_shineOn` (`936`), `organ_soft_jazz` (`900`), `organ` (`804`), `guitar_shineOn` (`720`), `cs80` (`504`); разные стартовые акты по seed (`ORGAN_JAZZ`, `CS80_LEAD`, `SB_LEAD`, `SB_SHINE`, `CLEAN_SHINE`).
  - Все зеркальные подложки реально срабатывают (включая `sb_synth_ambient_pad_lush` под `ORGAN_PROG`/`ORGAN_JAZZ`/`CS80_LEAD`, `sb_organ_prog` баритон и `sb_guitar_clean`).
  - Диапазоны: соло-орган `62..78`, орган-аккомпанемент `38..58`, пэд `38..58`, пэд под органом `drive 0.345..0.410` (`cutoff: 2100`), пэд под другими `0.260..0.312`.
  - Переходы с томом: `405 / 405`; `kickOnlyBars: 0`; `maxKickInBar: 4`; маршруты `/`, `/aura-groove`, `/hypercube-dashboard` → `200`.

### 6.20. Dark Trance V2.0 — драматургия актов солиста в чисто электронном характере (2026-12-31)
- **Запрос пользователя:** перенести удачную драматургию смены солистов из Cyber Blues в Dark Trance (`trance` / `dark`), строго сохранив трансовый электронный характер (без блюза, рока и гитар).
- **Что сделано в `src/lib/trance-brain.ts` (V2.0):**
  1. Введены **6 чисто электронных актов солиста (`TranceSoloistAct`)**: `acid_lead` (`sb_synth`), `hypno_synth` (`fosynth`), `cs80_voyage` (`cs80`), `cathedral_organ` (`organ`), `glass_organ` (`organ_soft_jazz`), `cave_pad_lead` (`fosynthcavepad`). Вариативная длительность **8 / 12 / 16 тактов** (кратно 4 тактам), выбор по равномерному хешу `dramaturgyHash`, `seed` и коридорам напряжения `T` (`< 0.42`, `0.42–0.72`, `> 0.72`) с защитой от повторов (удержание `acid_lead` на пике `T >= 0.80`).
  2. **Зеркальные электронные подложки без каши:** чистый соборный `cathedral_organ` над тёплым перегруженным `sb_synth_ambient_pad_lush` (`drive 0.28–0.38`, `cutoff: 2100 Hz`) / `sb_synth_cave_pad` / `fosynth`; `cs80_voyage` над `sb_synth_ambient_pad_lush` / `fosynth`; `acid_lead` над широкими пэдами (`fosynthambientpadlush`, `synth_ambient_pad_lush`, `sb_synth_cave_pad`); `hypno_synth` и `glass_organ` / `cave_pad_lead` со своими комплементарными пэдами и приглушёнными органами.
  3. **Убрана гитара из Dark Trance:** `harmony` переведена с `guitarChords` на чистые синтезаторные пэды из `V2_PRESETS` (`synth_ambient_pad_lush` / `synth`, `drive: 0`). Электронный бас переключается между `bass_trance_acid`, `bass_cs80`, `bass_ambient_dark` и `bass_808`. Клавишный слой (`pianoAccompaniment`) ограничен `drive <= 0.14` и смягчён (`weight <= 0.38`) на чистых/органных/`cs80`/`cave`-актах.
  4. **Чистое разделение регистров и фразировки:** соло-органы подняты в `60–79` / `62–81` (`drive: 0`, одиночные ноты), подложки аккомпанемента зажаты в `38–58` (`D2–A#3`), `cs80_voyage` и `cave_pad_lead` — долгие `legato`-линии, `hypno_synth` — пульсирующие мотивы, `acid_lead` — резонансный прорезающий лид (`lpf: 3000–4400 Hz`).
  5. **Трансовый переход вместо рок-томов:** на `endBar - 1` подрезаются поздние хвосты мелодии (`> 3.25`) и вместо стандартного 4-тактового филла запускается плотный электронный снейр-ролл с лифтом открытого хэта. В `narrative` выводится активный акт и подложка.
  6. **Попутный фикс не-dark настроений:** несуществующий пресет `synth_pluck` заменён на рабочий `fosynth`; остальные настроения `trance` сохранены без изменений.
- **Проверка (`24 seed × 48 тактов = 1 152 такта Dark Trance` + `8 не-dark настроений × 16 тактов`):**
  - `ts.transpileModule` — `ERRORS: 0`; пустых тактов мелодии: `0`; `kickOnlyBars: 0`; `maxKickInBar: 4`.
  - Все 6 солистов: `sb_synth` (`256`), `fosynth` (`232`), `cs80` (`212`), `organ` (`172`), `organ_soft_jazz` (`164`), `fosynthcavepad` (`116`); разные стартовые акты по `seed`.
  - Утечки гитар/блюза/рока: `[]`; невалидные пресеты: `[]`; нарушения/ошибки: `0`.
  - Диапазоны: соло-орган `60..73`, аккомпанемент `39..52`, тёплый пэд под органом `drive 0.308..0.370` (`cutoff: 2100`).
  - Снейр-ролл на переходах: `85 / 85`; не-dark настроения (`8 × 16`): `0` проблем.
  - Маршруты `/`, `/aura-groove`, `/hypercube-dashboard` → `HTTP 200`.

### 6.21. Dark Trance V2.1 — электрогитарные аллюзии на роковые корни (~18%) (2026-12-31)
- **Запрос пользователя:** вернуть электрические гитары в мелодию Dark Trance как выразительную аллюзию на роковые корни, сохранив основу транса.
- **Что сделано в `src/lib/trance-brain.ts` (V2.1):**
  1. К 6 электронным актам добавлены 2 дозированных электрогитарных акта-камео (`TranceSoloistAct` = **8 актов**):
     - `shine_echo` (`guitar_shineOn`) — прозрачная, певучая электрогитара в низком/среднем `T` (одиночные ноты `57–81`, `drive: 0.22`, `duration ×1.30`) над `sb_synth_ambient_pad_lush` / `fosynthambientpadlush` и `bass_ambient_dark` / `bass_cs80`.
     - `dark_guitar_lead` (`sb_guitar_muffLead`) — выразительный рок-лид в среднем/высоком `T` (`55–79`, `drive: 0.50–0.64`, `lpf: 3000–3800 Hz`) строго поверх чистой электронной подложки (`fosynthambientpadlush`, `sb_synth_cave_pad`, `foorgansoftjazz`) и электронного баса (`bass_trance_acid`, `bass_cs80`).
  2. Подложки под гитарами прибраны (`drive <= 0.24`, `weight <= 0.56`), `harmony` остаётся чисто синтезаторной (`synth_ambient_pad_lush` / `synth`), барабаны и снейр-ролл переходы остаются 100% трансовыми.
- **Проверка (`24 seed × 48 тактов = 1 152 такта Dark Trance`):**
  - `ts.transpileModule` — `ERRORS: 0`; пустых тактов мелодии: `0`; нарушений/проблем: `0`.
  - Баланс: **81.6% электроника / 18.4% электрогитарные акты** (`guitar_shineOn: 120`, `sb_guitar_muffLead: 92`).
  - Не-мелодийные утечки гитар/рока: `[]`; невалидные пресеты: `[]`; снейр-ролл на переходах: `85 / 85`; `kickOnlyBars: 0`, `maxKickInBar: 4`.
  - Маршруты `/`, `/aura-groove`, `/hypercube-dashboard` → `HTTP 200`.

### 6.22. Подключение живой скрипки `public/assets/violin-samples` в `Ambient` (2027-01-01)
- **Запрос пользователя:** подключить загруженные 34 MP3-сэмпла скрипки в `ViolinSamplerPlayer` и аккуратно добавить скрипку в слой `harmony` жанра `ambient` в пару к аккордам.
- **Проверка ассетов:** в `public/assets/violin-samples` (`1.5 МБ`) найдено `24` чистые ноты `G2–B5`, `33` уникальных хеша (пропущены только дубль `e-5 (1).mp3` и обрезанный `8.1K` `a-3-lowered.mp3` → **32 чистых файла, `1.43 МБ`**).
- **Что сделано:**
  1. `src/lib/samples.ts`: заполнен `VIOLIN_SAMPLES` (24 ноты `G2–B5`, velocity-слои `gentle: 0.45`, `lowered: 0.55`, `base: 0.78`, `voiced/vibrating/long: 0.95`).
  2. `src/lib/violin-sampler-player.ts` (V5.1): добавлена дедупликация загрузки (`loadingPromises`), мягкая смычковая огибающая (`params.attack` / `params.release`, хвост до `7.5s`), поддержка `pan` (`StereoPannerNode`) с очисткой и `cancelScheduledValues(now)`.
  3. `src/lib/harmony-synth-manager.ts`: ленивая автозагрузка `VIOLIN_SAMPLES` при первом обращении к `'violin'` (не замедляет холодный старт) и проброс `event.pan`.
  4. `src/lib/ambient-styles.ts`: `'violin'` добавлена в `harmonyTimbres` во всех профилях `ambient` рядом с аккордами, кластеризующийся `calculateMusiNum` заменён на равномерный хеш, смягчены `attack: 0.32` / `release: 1.35` и чередование панорамы.
- **Проверка:** `ts.transpileModule` — `4/4` файла, `ERRORS=0`; `VIOLIN_SAMPLES`: `24` ноты, `32` файла, `missing=0`, `small=0`, `1.43 МБ`; симуляция `renderAmbientHarmonySpice` (6 настроений × 24 seed × 32 такта): `violin: 399`, `guitarChords: 526`, `yamahaChords: 291`, `telecasterChords: 158`, диапазон `MIDI 60..67`; `MP3 A4` и `/`, `/aura-groove`, `/hypercube-dashboard` → `HTTP 200`.

### 6.23. Подключение живых саксофонов `sax_tenor` и `sax_baritone` (2027-01-01)
- **Запрос пользователя:** подключить загруженные MTG Freesound `.ogg`-паки из `public/assets/sax-samples/sax-tenor` (`66` файлов, `4.00 МБ`) и `public/assets/sax-samples/sax-baritone` (`100` файлов, из них `44` чистых в 2 полных слоях, `1.67 МБ`) как ленивые хроматические сэмплеры мелодии.
- **Важный нюанс именования:** в исходных `.ogg`-файлах Freesound удалён символ `#` (например, `359181__mtg__sax-tenor-g2.ogg` — это `G#2` / MIDI `44`, а `a2` встречается дважды для `A2` и `A#2`). Хроматическая привязка выполнена строго по последовательному Freesound ID и проверена автоматической сверкой `letter + octave` — **`110/110` файлов, `pitchMismatch=0`**.
- **Что сделано:**
  1. `src/lib/sax-sampler-player.ts` (NEW, V1.0): выделенный хроматический многослойный `SaxSamplerPlayer` (`tenor` / `baritone`), ленивый `load()` через `vault.fetch()` с дедупликацией `loadingPromise`, тёплый тракт трости (`preamp → hpf [135/120 Hz] → lpf [5200/3600 Hz] → outputNode`), мягкая огибающая (`attack`/`release`, хвост до `6.0s`), `StereoPannerNode`, квота голосов (`8` мобильные / `16` ПК), `cancelScheduledValues(now)` и полная очистка (`cleanup` / `stopAll` / `dispose`).
  2. `src/lib/samples.ts`: добавлены хроматические карты `TENOR_SAX_SAMPLES` (`33` полутона, MIDI `44..76` / `G#2..E5`, 2 слоя `vel 0.68 / 0.96` = `66` `.ogg`, `4.00 МБ`) и `BARITONE_SAX_SAMPLES` (`22` полутона, MIDI `36..57` / `C2..A3`, 2 полных слоя `vel 0.62 / 0.96` = `44` `.ogg`, `1.67 МБ`; лишние неполные циклы на диске не удалялись).
  3. `src/lib/melody-synth-manager-v2.ts`: внутренние экземпляры `saxTenorSampler` и `saxBaritoneSampler` (для `partName === 'melody'`, без ломающих изменений конструктора), ленивый `.load()` при переключении, маршрутизация `schedule()`, пропорциональный `setPreampGain()`, очистка в `allNotesOff()` / `dispose()`.
  4. `src/lib/cyber-blues-brain.ts` (V2.4): добавлены 2 чистых одноголосных акта солиста — `tenor_noir` (`sax_tenor`, MIDI `48–74`, `attack: 0.06`, `release: 0.65`, `duration ×1.28`, `drive: 0`) и `baritone_growl` (`sax_baritone`, MIDI `40–57`, `attack: 0.08`, `release: 0.72`, `duration ×1.20`, `drive: 0`) над чистыми подложками и смягчённым Rhodes (`<= 0.36`).
  5. `src/lib/blues-brain.ts` (V89.9): по-квадратная ротация в `classicProfile` — каждый 3-й 12-тактовый квадрат играет `sax_tenor` (одноголосно, MIDI `48–74`, `duration ×1.22`, `attack: 0.06`, `release: 0.65`, `drive: 0`, подпись `Tenor Sax`). Двуручный инвариант «одним пальцем» полностью сохранён.
  6. `src/lib/ambient-brain.ts` (V140.2) и `src/lib/psybient-brain.ts` (V44.6): `'sax_tenor'` и `'sax_baritone'` добавлены в `PLAYABLE_MELODY_SAMPLERS`; в `Ambient` в `dark` / `melancholic` / `contemplative` / `dreamy` ~25% мини-соло звучат как нуарное камео `sax_tenor` (одноголосно, MIDI `48–72`, `attack: 0.14`, `release: 1.1`, `drive: 0`, подпись `Tenor Sax · ...`).
- **Проверка:**
  - `ts.transpileModule`: `7/7` файлов, `ERRORS=0`.
  - Сверка ассетов: `TENOR_SAX_SAMPLES` `33/33` (MIDI `44..76`, `66` файлов, `missing=0`, `tiny=0`, `pitchMismatch=0`, `4.00 МБ`); `BARITONE_SAX_SAMPLES` `22/22` (MIDI `36..57`, `44` файла, `missing=0`, `tiny=0`, `pitchMismatch=0`, `1.67 МБ`).
  - HTTP-проверки: `/`, `/aura-groove`, `/hypercube-dashboard` → `HTTP 200`; `tenor g2.ogg` → `HTTP 200 (58739B)`; `baritone c2.ogg` → `HTTP 200 (36160B)`.
  - Симуляция `CyberBluesBrain` V2.4 (`12 seed × 9 настроений × 48 тактов = 5 184 такта`): `sax_tenor: 576` тактов (`1 037` нот), `sax_baritone: 440` тактов (`803` ноты), вместе с остальными 6 актами; `rangeBad=0`, `drive>0: 0`, `poly=0`, `foLeaks=0`, `badEvents=0`, все пресеты валидны.
  - Симуляция `BluesBrain` V89.9 (`6 seed × 5 настроений × 36 тактов = 1 080 тактов`): `saxBars: 72` (`195` нот, `65` с меткой `Tenor Sax`, `7` пауз `Breath`); `rangeBad=0`, `drive>0: 0`, `poly=0`, нарушения «одним пальцем»: `0 / 0`.
  - Симуляция `AmbientBrain` V140.2 (`8 seed × 4 настроения × 48 тактов = 1 536 тактов`): `saxCameoBars: 19` (`107` нот, `labelHits: 19/19`); `rangeBad=0`, `drive>0: 0`, `poly=0`, нарушения «одним пальцем»: `0 / 0`.

### 6.24. Медленная манера Алвина Ли (*Motel Blues* / *Real Life Blues*) в `Blues` и `Cyber Blues` (2027-01-01)
- **Запрос пользователя:** добавить для `blues` и `cyber_blues` медленную манеру исполнения Алвина Ли в духе *The Bluest Blues*, *Motel Blues* и *Real Life Blues* для спокойного (`calm`) и тёмного (`dark`) настроений.
- **Что сделано:**
  1. `src/lib/classic-blues-style.ts` (V1.2):
     - В `CLASSIC_BLUES_MOODS` впервые добавлено настроение **`dark`** как **`Real Life Blues (Alvin Lee)`** (`shuffleStrength: 0.62`, `leadDrive: 0.44`, `bendBias: 0.84`, `turnaroundRunChance: 0.44`, `preferredLead: 'guitar_shineOn'`, `alvinSlowBurn: true`).
     - `calm` обновлён до **`Motel Blues (Alvin Lee)`** (`shuffleStrength: 0.54`, больше воздуха в аккомпанементе, `leadDrive: 0.34`, `bendBias: 0.86`, `turnaroundRunChance: 0.36`, `alvinSlowBurn: true`).
     - `enthusiastic` (`Alvin Lee Drive` — быстрый буги) оставлен без изменений.
     - Добавлен хелпер **`applyAlvinLeeSlowBurn()`**: строгая одноголосная артикуляция, длинные певучие ноты с широким `bn`/`vb` и тёплым ES-335 кранчем (`0.30..0.48`), равномерный 32-битный хеш `alvinSlowHash`, дозированный 4-нотный прострел (`2.44..2.98` → посадка в долгий `bn` на `3.18`, `duration: 0.76`) раз в 2–4 такта и на turnaround `10–11` с защитой от повтора подряд (`prevTriggered`).
  2. `src/lib/blues-brain.ts` (V90.0): `applyAlvinLeeSlowBurn()` вызывается в `classicProfile` при `alvinSlowBurn && !isClassicTenorSaxChorus && !isSoloistResting` — квадраты `sax_tenor` и двуручный инвариант «одним пальцем» полностью сохранены.
  3. `src/lib/cyber-blues-brain.ts` (V2.5): добавлен 9-й акт солиста **`alvin_slow`** (`sb_guitar_shineOn`, тёплый ES-335 кранч `drive: 0.38..0.48`, певучий регистр `MIDI 52–79`, одноголосный, `isCleanSoloAct`) с повышенным весом в `desert` (`calm`/`dreamy`/`contemplative`) и `doom` (`dark`/`gloomy`/`melancholic`/`anxious`), прозрачными подложками (`sb_organ_soft_jazz` / `sb_synth_ambient_pad_lush` / `sb_guitar_clean`) и той же дозированной механикой 4-нотных прострелов.
- **Проверка:**
  - `ts.transpileModule`: `3/3` файла, `ERRORS=0`.
  - Симуляция `BluesBrain` V90.0 (`12 seed × 36 тактов` на настроение):
    - `calm` (*Motel Blues*): `saxBars: 144`, `alvinBars: 276`, `burstBars: 62`, `consecutiveBursts: 0`, `driveBad: 0`, `melPoly/accPoly/pianoPoly: 0/0/0`.
    - `dark` (*Real Life Blues*): `saxBars: 144`, `alvinBars: 274`, `burstBars: 74`, `consecutiveBursts: 0`, `driveBad: 0`, `melPoly/accPoly/pianoPoly: 0/0/0`.
    - `enthusiastic` (*Alvin Lee Drive*): не затронут (`alvinBars: 0`, `melPoly/accPoly/pianoPoly: 0/0/0`).
  - Симуляция `CyberBluesBrain` V2.5 (`12 seed × 9 настроений × 48 тактов = 5 184 такта`): `alvinBars: 710` (`1 981` нота, `contemplative: 159`, `calm: 153`, `melancholic: 134`, `dreamy: 100`, `anxious: 90`, `dark: 74`), `burstBars: 127`, `consecutiveBursts: 0`, `rangeBad: 0`, `driveBad: 0`, `poly: 0`, `foLeaks: 0`, `badEvents: 0`.
  - Маршруты `/`, `/aura-groove`, `/hypercube-dashboard` → `HTTP 200`.

### 6.25. Перевод NeuroSpace (`psybient`) в полноценную манеру Yello (V3.0 / V45.0, 2027-01-01)
- **Запрос пользователя:** довести NeuroSpace (`psybient`) до выразительной, узнаваемой манеры Yello.
- **Что сделано:**
  1. `src/lib/psybient-styles.ts` (V3.0 — *Full Yello Electro-Noir Theatre*):
     - Обновлены все 5 стилевых профилей под Yello-палитру с живыми саксофонами (`sax_tenor`, `sax_baritone`), `cs80`, `ep_rhodes`, `synth` и чистым `guitar_shineOn` (убран фузз `guitar_muffLead` в `kalya_monolake`):
       * `dreamy` → `Yello Velvet (Stella)`, `melancholic`/`gloomy` → `Yello Midnight Noir`, `calm`/`contemplative` → `Yello Way Down Spy`, `joyful`/`enthusiastic` → `Yello The Race Bounce`, `dark`/`anxious`/`epic` → `Yello Rubberbandman`.
     - В ударных добавлен **`isStopDrop`** на `barIn8 === 3` (`tension >= 0.45`), расширено `air break` (`barIn8 === 7`), кластеризующийся `calculateMusiNum` на `loadedTubes` / `loadedPerc` / `timbreIdx` заменён на равномерный `seededRand`, добавлен парный пинг-понг пикап `cowbell + tube` в конце 4-го такта.
     - Бас сжат до упругого октавного слэпа (`release: 0.19`) с **хроматическим подходом `iv: 11`** на `tick 11.2` каждого 4-го такта.
     - Аккорд-стэбы ускорены и очищены (`attack: 0.006`, `release: 0.24 + echoIdx * 0.12`, пинг-понг `pan: -0.55 / +0.58 / -0.35`, сдвиг `anchorTick` `[1.5, 4.5, 7.5]`).
     - К 4 архетипам 4-тактовых Yello-хуков добавлены ещё 2 (*Oh Yeah Punch* и *The Race Engine* — итого **6 архетипов**).
  2. `src/lib/psybient-brain.ts` (V45.0 — *Yello Act Director + Hybrid Hook Engine*):
     - Добавлен детерминированный режиссёр **6 солирующих актов** (`YelloSoloistAct`: `yello_synth_hook`, `yello_cs80_noir`, `yello_sax_tenor`, `yello_sax_baritone`, `yello_rhodes_spy`, `yello_twang_guitar`) блоками по 8 / 12 тактов на равномерном `yelloHash` без повторов подряд.
     - Гибридный движок хуков: чётные 4-тактовые фразы (а также `yello_sax_baritone` и `yello_synth_hook`) играют фирменные Yello-хуки, нечётные аккуратно вплетают квантованные в лад Yello аксиомы Наследия.
     - Строгая одноголосная артикуляция, точные диапазоны (`sax_tenor 48–74`, `sax_baritone 40–57`, `ep_rhodes 52–76`, `cs80/synth/twang 54–79`), `drive: 0` на саксофонах/`cs80`/`ep_rhodes`, сдержанный `drive: 0.16` на `guitar_shineOn`, подрезка хвостов аккомпанемента на `air break` (`barIn8 === 7`) и панорамированная перкуссионная пунктуация `sfx`/`sparkles`.
- **Проверка:**
  - `ts.transpileModule`: `2/2` файла, `ERRORS=0`.
  - Симуляция (`12 seed × 9 настроений × 48 тактов = 5 184 такта`):
    - Распределение всех 6 актов: `sax_tenor: 1 180`, `cs80: 1 072`, `guitar_shineOn: 840`, `synth: 816`, `ep_rhodes: 664`, `sax_baritone: 612`.
    - `emptyMelodyBars: 0`, `melPoly: 0`, `rangeBad: 0`, `driveBad: 0`, `muffLeaks: 0`, `badEvents: 0`.
    - `airBreakBars: 324`, `stopDropBars: 540`, `chromaticWalkIns: 216`.
  - Гибридная проверка с реальной компактной аксиомой Наследия (`32` такта): `hookBars=20`, `heritageBars=12`, `walkIns=4/8`.
  - Маршруты `/`, `/aura-groove`, `/hypercube-dashboard` → `HTTP 200`.

### 6.26. Устранение постоянного «ширк-ширк» в ударных `Reggae` (V1.1 — Clean Tight Hats, 2027-01-01)
- **Запрос пользователя:** убрать постоянное шуршание («ширк-ширк»), слышимое только в ударных регги.
- **Причина (подтверждена замерами `ffprobe`/`ffmpeg`):** `DrumMachine.triggerAttack` проигрывает полную длину сэмпла (до `4.0s`, игнорируя `event.duration`), а в `DRUM_SAMPLE_TRIM` нет обрезки для хай-хэтов. В `reggae-styles.ts` использовались три громких/длинных щёточных и открытых хэта:
  - `25688__walter_odington__brushed-bell-hat.ogg` (`dur=0.31s`, `active=300ms`, `mean=-5.6dB`, `hi(>3k)=-7.2dB` — на `+20dB` громче рабочего барабана `snare.ogg` `-32.1dB`) — основной off-beat хэт в `space_dub` (`dreamy`).
  - `closed_hi_hat_ghost.ogg` (`dur=0.73s`, `active=300ms`, `mean=-15.0dB`, `hi(>3k)=-17.5dB`) — 8× на такт в `midnight_roots` (`melancholic`/`gloomy`).
  - `open_hh_top2.ogg` (`dur=1.15s`, `pk=0.0dB`, `hi-low=+30.4dB`) — звучал 4× каждый такт в `heavy_steppers` (`dark`/`anxious`) с `weight: 0.60–0.72` плюс открытые off-beat акценты в остальных 4 стилях.
  - Перкуссия `perc-001/005/006/012` проверена и оставлена без изменений — она тёплая/низкочастотная (`hi(>3k)=-37..-51dB`, у `perc-006` `low=-25.2dB`, `hi=-51.4dB`).
- **Что сделано:**
  1. `src/lib/reggae-styles.ts` (V1.1 — *Clean Tight Hats*, docblock обновлён):
     - Во всех 5 профилях `REGGAE_PROFILES` поля `hatClosedSample` и `hatOpenSample` переведены только на короткие сухие 100мс-хэты: `drum_25687__walter_odington__blip-hat` (`dur=0.19s`, `active=100ms` — `space_dub`, `midnight_roots`, `heavy_steppers`) и `drum_25693__walter_odington__hackney-hat-1` (`dur=0.16s`, `active=100ms` — `roots_onedrop`, `rockers_major` и все слоты `hatOpenSample`).
     - В `renderReggaeDrums()` сняты все флаги `open = true` (включая 4×/такт в `heavy_steppers`) и смягчены уровни хэтов (`0.38–0.48` на слабых долях, `0.24–0.26` на сильных).
     - Правка локализована строго в `src/lib/reggae-styles.ts`; `drum-machine.ts` и остальные жанры не затронуты.
- **Проверка:**
  - `ts.transpileModule` (`src/lib/reggae-styles.ts`): `TRANSPILE_ERRORS=0`.
  - Симуляция `10 настроений × 8 seed × 16 тактов = 1 280 тактов`: `bannedHits=0`, используются только `drum_25693__walter_odington__hackney-hat-1` (`5 120`) и `drum_25687__walter_odington__blip-hat` (`4 608`).
  - Маршруты `/`, `/aura-groove`, `/hypercube-dashboard` → `HTTP 200`.

### 6.27. `Cyber Blues` V2.7 — больше чистой/акустической гитары и органных соло, меньше фузза (2027-01-01)
- **Запрос пользователя:** добавить в мелодию `cyber_blues` больше чистой гитары (включая живые акустические сэмплы) и чаще пускать органные соло, снизить избыток гитарного фузза, от которого устают уши.
- **Что сделано (`src/lib/cyber-blues-brain.ts` V2.7, docblock обновлён):**
  1. Режиссёр актов солиста (`CyberSoloistAct`) расширен с 9 до **11 актов**: добавлены два живых сэмплерных акта (оба уже инициализированы в `audio-engine-context.tsx` и маршрутизируются в `MelodySynthManagerV2`):
     - **`acoustic_solo` → `blackAcoustic`** (`193` OGG в `public/assets/acoustic_guitar_samples/black/ord/`, диапазон `MIDI 52–76`, `scale: 1.08`, `drive: 0`, строгая одноголосность, подложка — только `sb_organ_soft_jazz` или `sb_synth_ambient_pad_lush`).
     - **`tele_clean` → `telecaster`** (`45` OGG в `public/assets/acoustic_guitar_samples/telecaster/`, диапазон `MIDI 52–79`, `scale: 0.98`, `drive: 0`, строгая одноголосность, прозрачная подложка).
  2. Перебалансированы коридоры `pickNextSoloistAct()`:
     - Убран повтор `sb_lead` подряд на высоком напряжении (`a !== prevAct`).
     - Чистая/акустическая гитара и органы (`organ_prog`, `organ_jazz`) стали основой мелодии во всех диапазонах напряжения `T`, а фузз `sb_lead` оставлен редким контрастом.
     - На чистых гитарных актах и `organ_jazz` бас переводится на чистый `bass_rock_pick` (`drive: 0.12–0.24`).
  3. Снижены потолки `drive` во избежание усталости ушей: `sb_lead` (`0.42–0.58`), `sb_shine` (`0.36–0.46`), `alvin_slow` (`0.32–0.42`), `clean_shine` (`0.08`), аккомпанемент `sb_guitar_clean` (`0.22–0.44`), мосты (`0.26–0.40`) и `isPeakUnison` (`0.42–0.56`).
- **Проверка:**
  - `ts.transpileModule` (`src/lib/cyber-blues-brain.ts`): `TRANSPILE_ERRORS=0`.
  - Симуляция `10 настроений × 12 seed × 48 тактов = 5 760 тактов`:
    - **Чистые/акустические гитары `36.9%`** (`telecaster: 756`, `blackAcoustic: 748`, `guitar_shineOn: 624`).
    - **Органные соло `25.6%`** (`organ: 844`, `organ_soft_jazz: 632`).
    - **Саксофоны и CS-80 `17.9%`** (`sax_baritone: 480`, `cs80: 292`, `sax_tenor: 260`).
    - **Тёплый ES-335 кранч `10.9%`** (`sb_shine: 452`, `alvin_slow: 176`).
    - **Фузз `sb_lead` `8.6%`** (`sb_guitar_muffLead: 496`).
    - `polyBad=0`, `rangeBad=0`, `driveBad=0`, `badEvents=0`, `maxSbLeadDrive=0.50`, `maxAccDrive=0.44`.
  - Маршруты `/`, `/aura-groove`, `/hypercube-dashboard` и проверочные сэмплы `black/ord/` и `telecaster/` → `HTTP 200`.

### 6.28. `Slow Fusion` (`ambient`) V2.0 / V141.0 — дышащее органно-пэдовое полотно (*Shine On* / *Echoes* / *Us and Them*, 2027-01-01)
- **Запрос пользователя:** добавить больше дышащих органно-пэдовых структур в аккомпанемент Slow Fusion (`ambient`) по референсам *Shine On You Crazy Diamond*, *Echoes* и *Us and Them*, полностью сохранив мелодику.
- **Что сделано:**
  1. `src/lib/ambient-styles.ts` (V2.0, docblock обновлён):
     - Во все 5 профилей (`shine_on_horizon`, `good_earth_prog`, `echoes_moon`, `solar_prog`, `cosmic_monolith`) добавлены ротируемые палитры `padPalette` и `upperPadPalette` (`synth_ambient_pad_lush`, `organ_soft_jazz`, `organ`, `synth`, `ep_rhodes`) и функция **`getAmbientOrganPadPair()`** (8-тактовые блоки, строгое противофазное чередование органа и пэда).
     - `renderAmbientPadChords()` переработан с 1 одиночной ноты (`duration: 2.8`) на **дышащую 4-тактовую 2–3-голосную органно-пэдовую фактуру** (вдох: открытая квинта + поздняя терция; цветение: `add9`/`m7`; зависание: `sus4`/`7`; выдох: просторная квинта) с `isAmbientPad: true`, `isOrganPadBreath: true`, `hand: 'left'` (короткий `extraDuration: 0.12` и чистый HPF `150–160 Hz`).
     - `renderAmbientArpeggio()` теперь на органных/пэдовых пресетах (`organ`, `organ_soft_jazz`, `synth*`) играет мягкие 2-голосные противофазные дыхания (`MIDI 55–76`, `±0.42`), а на `ep_rhodes` оставляет деликатные капли *Echoes* / *Us and Them*; `arpChance` поднят до `0.86–0.90`.
     - Все генераторы мелодии (`renderAmbientFallbackMelody`, `renderAmbientMiniSolo`, `adaptMasterpieceCameo`) не затронуты.
  2. `src/lib/ambient-brain.ts` (V141.0, docblock обновлён):
     - Применяет 8-тактовую пару `getAmbientOrganPadPair()` в `accompaniment` и `pianoAccompaniment`.
     - В `accompaniment` передаёт 2–3-голосное дыхание пэда/органа, а при наличии Heritage-аккомпанемента добавляет 1 нижнюю дышащую опору пэда/органа (`<= 3` голоса за такт).
     - Вся логика мелодии (Heritage, `renderAmbientFallbackMelody`, `renderAmbientMiniSolo`, нуарные камео `sax_tenor`) сохранена без изменений.
  3. `src/lib/mixer-settings.ts` (`genreTrim.ambient`, без сброса пользовательских слайдеров): `accompaniment: 0.62 → 0.92`, `pianoAccompaniment: 0.64 → 0.86`; `melody: 3.20` оставлена без изменений.
- **Проверка:**
  - `ts.transpileModule` (`ambient-styles.ts`, `ambient-brain.ts`, `mixer-settings.ts`): `TRANSPILE_ERRORS=0` на всех 3 файлах.
  - Симуляция `10 настроений × 12 seed × 48 тактов = 5 760 тактов`:
    - `PAD_PRESETS`: `synth_ambient_pad_lush: 2 344`, `organ: 1 456`, `organ_soft_jazz: 1 424`, `synth: 536` (`100.0%` орган/пэд).
    - `UPPER_PRESETS`: `synth_ambient_pad_lush: 1 712`, `organ_soft_jazz: 1 704`, `organ: 1 176`, `ep_rhodes: 1 168` (`79.7%` орган/пэд + `20.3%` капли Rhodes).
    - `counterPhase=100.0%`, `emptyMel=0`, `emptyAcc=0`, `maxAccVoices=3`, `maxUpperVoicesNonRun=3`, `badHpfFlag=0`, `badEvents=0`.
  - Проверка смешивания с Heritage (`16` тактов): `barsWithBreath=16/16`, `maxAcc=3`.
  - Маршруты `/`, `/aura-groove`, `/hypercube-dashboard` → `HTTP 200`.

---

## 7. История изменений спецификации

| Дата | Раздел / изменение |
| --- | --- |
| 2026-12-30 | Первичная полная фиксация состояния проекта AuraGroove V3, всех архитектурных узлов, лимитов, квот, журнала решённых проблем и обязательных правил документирования и комментирования файлов. |
| 2026-12-30 | Добавлено требование полного ансамбля из 7 партий (включая обязательную мелодию в каждом такте) для всех жанров и настроений; обновлены 5 модулей генератора и зафиксирована полная проверка матрицы `63/63` (раздел 6.7). |
| 2026-12-30 | Устранена проблема частого стука одной бочкой без остальных инструментов (раздел 6.8): исправлено декодирование drum-аксиом в `cyber-blues-brain.ts`, добавлен анти-спам гард бочки и недостающие сэмплы в `drum-machine.ts`, изоляция менеджеров `try/catch` в `audio-engine-context.tsx` и защита от 25мс-очередей в `ambient.worker.ts`. |
| 2026-12-30 | Устранены заикания и перегруз аккордами в Cafe's Blues (раздел 6.9): возвращена игра «одним пальцем» на обеих руках (`accompaniment` и `pianoAccompaniment`), убрано искусственное растяжение коротких нот (`+1.5с` / `+0.5с`), стабилизирован тембр лида на паузах, исправлен маппинг `organ_jimmy_smith`, `organ_prog` и `telecasterChords`. |
| 2026-12-30 | Реализовано синусоидальное заполнение шкалы прогресса над тулбаром поверх неизменной линии `1px` (раздел 6.10). |
| 2026-12-30 | Номер версии проекта обновлён везде на `v 2.0.1. CC BY 4.0`; в `package.json` установлен валидный semver `"2.0.1"` и `"license": "CC-BY-4.0"` (раздел 6.11). |
| 2026-12-30 | Частота синусоиды прогресс-бара снижена в 3 раза (период `42px`, `3.6s`); добавлен файл независимого инженерного и генетического аудита `INDEPENDENT_AUDIT.md` (раздел 6.12). |
| 2026-12-30 | Внедрена декларативная музыкальная генетика с мгновенным откатом (`genetics-config.ts`, `heritage-genetics.ts`, `masterpiece-evolution.ts`), исправлена изоляция `GeneticMemoryDecorator`, `ignored`-фильтр и PRNG в воркере, восстановлена запись `saveDnaCache()` — 0 строк правок в 7 жанровых «мозгах» (раздел 6.13). |
| 2026-12-31 | Исключён `/next.config.js` из `.gitignore`, устранены 40-минутные утечки аудиографа и `AudioParamTimeline`, сделан плавный релиз мелодии до `5s` (`instrument-factory.ts` и 4 гитарных сэмплера), Ambient переведён на игру «одним пальцем» в обе руки без наслоения пэдов (раздел 6.14). |
| 2026-12-31 | Завершена генетика (Заход 2 + Заход 3): мгновенная запись лайков в IndexedDB/воркер (`registerMasterpiece`), приоритет `User_Like`, калибровка весов арбитра и кроссовера под все 7 жанров × 3 группы настроений, исправлен парсинг объектных фраз в кроссовере и добавлен анти-фальшь гейт; матрица `63/63` (`1 512` тактов) пройдена с нулём пустых/фальшивых тактов (раздел 6.15). |
| 2026-12-31 | `cyber_blues` преобразован в тяжёлый рок-блюз (Black Sabbath & Cyber Outlaw Blues): добавлены `bass_sabbath_fuzz` и `sb_organ_prog`, исправлена маршрутизация `fo*` → `sb_*` в `music-theory.ts`, добавлены профили `doom`/`outlaw`/`desert`, усилено звучание аксиом Наследия (полновесные риффы, дабл-стопы, пауэр-аккорды, muff-бас), откалиброван микс (раздел 6.16). |
| 2026-12-31 | По реальной аудиозаписи `cyber_blues` устранены 6 причин «робкого эмбиента»: убран `rippleLongNote`, добавлен настоящий high-gain `preGain` и открытый `cabCap` на `sb_*` / `bass_sabbath_fuzz`, убран `+1.5s` хвост на пауэр-аккордах, подключены `sb_*` в `pianoAccompanimentManager`, усилены рок-ударные, перебалансирован микс (`configVersion: 9`) и исправлен конструктор/темп в `fractal-music-engine.ts` (раздел 6.17). |
| 2026-12-31 | По второй записи `cyber_blues` убрана грязь от наложения овердрайвов: все `sb_*` и `bass_sabbath_fuzz` переведены на мягкое ламповое `soft`-насыщение, органы и Rhodes очищены (`preGain: 1.0`, `drive <= 0.26/0.14`), в `cyber-blues-brain.ts` добавлен лимитер `eventParams.drive`, 3-нотные пауэр-аккорды сужены до квинт/тритонов, прибраны тарелки и обновлён микс (`configVersion: 10`, раздел 6.18). |
| 2026-12-31 | Cyber Blues V2.3 — драматургия актов солиста и контраст «чистый солист над тёплым перегруженным пэдом» (раздел 6.19): 6 актов (`sb_lead`, `sb_shine`, `clean_shine`, `cs80_lead`, `organ_prog`, `organ_jazz`), равномерный хеш `dramaturgyHash`, зеркальные подложки без грязи, баритон-ограничение органа `38–58` и выравнивание мостов `isBridge`, томовый вдох на `endBar - 1`; проверено на `5 184` тактах + `108` bridge-тактах (`0` ошибок/нарушений). |
| 2026-12-31 | Dark Trance V2.0 — драматургия актов солиста в чисто электронном характере (раздел 6.20): 6 актов (`acid_lead`, `hypno_synth`, `cs80_voyage`, `cathedral_organ`, `glass_organ`, `cave_pad_lead`), зеркальные пэды/органы, синтезаторная гармония вместо `guitarChords`, 4 электронных баса, трансовый снейр-ролл на переходах, фикс `synth_pluck` → `fosynth`; проверено на `1 152` тактах Dark Trance + `128` тактах не-dark настроений (`0` ошибок/утечек). |
| 2026-12-31 | Dark Trance V2.1 — электрогитарные аллюзии на роковые корни (раздел 6.21): добавлены акты `shine_echo` (`guitar_shineOn`) и `dark_guitar_lead` (`sb_guitar_muffLead`) с чистыми электронными подложками и басом; баланс `81.6%` электроника / `18.4%` гитары (`0` ошибок и утечек). |
| 2027-01-01 | Подключена живая скрипка `public/assets/violin-samples` (раздел 6.22): `VIOLIN_SAMPLES` (24 ноты `G2–B5`, 32 чистых MP3, `1.43 МБ`), мягкий смычок + `pan` + дедуп загрузки в `violin-sampler-player.ts`, ленивая загрузка в `harmony-synth-manager.ts`, чередование скрипки и аккордов во всех профилях `ambient`. |
| 2027-01-01 | Подключены живые саксофоны `sax_tenor` и `sax_baritone` (раздел 6.23): `SaxSamplerPlayer` V1.0, точные хроматические карты `TENOR_SAX_SAMPLES` (`33` полутона, `66` OGG) и `BARITONE_SAX_SAMPLES` (`22` полутона, `44` OGG), ленивая маршрутизация в `MelodySynthManagerV2`, интеграция в `Cyber Blues` V2.4, `Blues` V89.9, `Ambient` V140.2 и `Psybient` V44.6 (`0` ошибок/нарушений). |
| 2027-01-01 | Добавлена медленная манера Алвина Ли (раздел 6.24): *Motel Blues* (`calm`) и *Real Life Blues* (`dark`, добавлен в `CLASSIC_BLUES_MOODS`) в `classic-blues-style.ts` V1.2 / `blues-brain.ts` V90.0 + акт `alvin_slow` в `cyber-blues-brain.ts` V2.5 (`desert`/`doom`) с воздухом, долгими бендами и дозированными 4-нотными прострелами (`consecutiveBursts: 0`, `0` ошибок/нарушений). |
| 2027-01-01 | NeuroSpace (`psybient`) переведён в полноценную манеру Yello (раздел 6.25): `psybient-styles.ts` V3.0 (5 Yello-профилей, `stop-drop`, парный пинг-понг пикап, хроматический бас-подход, 6 архетипов хуков, `seededRand`) и `psybient-brain.ts` V45.0 (режиссёр 6 актов включая `sax_tenor`/`sax_baritone`/`cs80`, гибридный движок хуков, строгая одноголосность; `5 184` такта, `0` ошибок/утечек). |
| 2027-01-01 | Убрано «ширк-ширк» в ударных `Reggae` (раздел 6.26): в `reggae-styles.ts` V1.1 заменены необрезанные щёточные/длинные/открытые хэты (`brushed-bell-hat` `-5.6dB`, `closed_hi_hat_ghost` `0.73s`, `open_hh_top2` `1.15s` 4×/такт в `heavy_steppers`) на сухие 100мс `blip-hat` и `hackney-hat-1`, сняты флаги `open`, смягчены уровни; проверено на `1 280` тактах (`bannedHits=0`, `TRANSPILE_ERRORS=0`, `HTTP 200`). |
| 2027-01-01 | `Cyber Blues` V2.7 (раздел 6.27): добавлены живые сэмплерные акты `acoustic_solo` (`blackAcoustic`, `193` OGG) и `tele_clean` (`telecaster`, `45` OGG), усилена доля органных соло (`25.6%`) и чистых гитар (`36.9%`), фузз `sb_lead` снижен до `8.6%` (`maxSbLeadDrive=0.50`, `maxAccDrive=0.44`); проверено на `5 760` тактах (`0` ошибок/нарушений, `HTTP 200`). |
| 2027-01-01 | `Slow Fusion` (`ambient`) V2.0 / V141.0 (раздел 6.28): дышащее органно-пэдовое полотно (*Shine On* / *Echoes* / *Us and Them*) — 8-тактовое противофазное чередование органа и пэда (`counterPhase=100%`), 2–3-голосная дыхательная фактура с контролируемым хвостом и Heritage-опорой, `genreTrim.ambient` (`accompaniment: 0.92`, `pianoAccompaniment: 0.86`), мелодика полностью сохранена; проверено на `5 760` тактах (`0` ошибок, `HTTP 200`). |
