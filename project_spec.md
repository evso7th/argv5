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
