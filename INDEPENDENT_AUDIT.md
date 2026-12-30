# Независимая инженерная и генетическая оценка проекта AuraGroove V3 (`v 2.0.1. CC BY 4.0`)

> **Дата аудита:** 2026-12-30  
> **Объект:** текущее состояние локальной кодовой базы (`src/`, `next.config.js`, `tsconfig.json`, `firestore.rules`, `package.json`, документация).  
> **Метод:** статический анализ кода, метрики, проверка `npx tsc --noEmit`, проверка потоков данных (end-to-end от Firestore/IndexedDB до воркера и жанровых «мозгов»). Без маркетинговых оценок и без домыслов — только подтверждённые кодом факты.

---

## Краткое резюме (Executive Summary)

| Направление | Оценка (из 10) | Короткий вердикт |
| --- | :---: | --- |
| **Звуковая концепция и архитектура ядра** | **8.0 / 10** | Сильная идея (гибрид сэмплеров + Web Audio + Web Worker + блюпринты + детерминированный PRNG). |
| **Инженерное качество и сопровождаемость** | **4.5 / 10** | Рабочий прототип уровня «боевой R&D», но накопился большой техдолг: 846 ошибок `tsc`, 382 `any`, мёртвые дубликаты, отсутствие CI-гейтов и слабое покрытие проверками. |
| **Безопасность (Firestore Rules)** | **3.5 / 10** | Неиспользуемый `isAdmin()`, открытая запись в `heritage_axioms` для любого авторизованного пользователя, открытое создание `masterpieces` без валидации схемы. |
| **Офлайн-архитектура ДНК (Heritage Cache)** | **4.0 / 10** | `loadDnaCache()` вызывается, но `saveDnaCache()` **нигде не вызывается** — запись в IndexedDB `AuraGrooveDNA` оборвана. |
| **Генетическое скрещивание (Crossover)** | **1.5 / 10** | Классического генетического скрещивания (кроссовера двух родителей, фитнес-отбора, поколений) **в коде нет**. Это скорее «коллаж/подбор сиблингов». |
| **Мутации (Mutations)** | **4.5 / 10** | Реализованы базовые музыкальные трансформации (`invertPhrase`, `retrogradePhrase`, `applyRhythmicJitter`, `density_guard`), но неравномерно по жанрам и местами отключены или импортированы впустую. |
| **Работа с Наследием (Heritage / Axioms)** | **6.5 / 10** | Лучше всего реализованная часть из «генетической» триады (единый пул `heritage_axioms`, `activeAnchorId`, подбор `sibling` по `compositionId` и `barOffset`, `nativeBpm/Key/Scale`), но есть системные баги фильтрации и утечек между треками. |

---

## Часть 1. Независимая инженерная оценка проекта

### 1.1. Количественный профиль кодовой базы
- **Файлов TypeScript/TSX в `src/`:** `225`
- **Суммарный объём `src/`:** `42 576` строк кода
- **Ошибок `npx tsc --noEmit`:** **`846`** (скрыты от сборки флагами `typescript.ignoreBuildErrors: true` и `eslint.ignoreDuringBuilds: true` в `next.config.js`)
- **Использований `any` (`: any` / `as any`):** `382`
- **Вызовов `console.log/warn/error`:** `57`
- **Маркеров `TODO`/`FIXME`/`HACK`:** `0`
- **Файлов тестов:** `8` (продублированы в `src/lib/batch1..4.test.ts` и `src/__tests__/batch1..4.test.ts`), при этом в `package.json` **нет скрипта `test`**.
- **Размер `public/`:** `174 MB` (богатая библиотека сэмплов).
- **Самые крупные файлы:**
  - `src/app/hypercube-dashboard/page.tsx` — `1402` строки (монолитный экран)
  - `src/components/AuraGrooveRoute.tsx` — `1267` строк (монолитный плеер)
  - `src/lib/cyber-blues-brain.ts` — `1128` строк
  - `src/lib/ambient-styles.ts` — `978` строк
  - `src/hooks/use-aura-groove.ts` — `978` строк
  - `src/lib/classic-blues-style.ts` — `895` строк
  - `src/contexts/audio-engine-context.tsx` — `849` строк
  - `src/lib/blues-brain.ts` — `827` строк
  - `src/app/hypercube-dashboard/page.backup.tsx` — `806` строк (**мёртвая резервная копия в `src/app/`**)

### 1.2. Сильные инженерные стороны
1. **Грамотное разделение вычислений и звука:** генерация партий вынесена в Web Worker (`src/app/ambient.worker.ts`), воспроизведение идёт через Web Audio API / сэмплеры с lookahead-расписанием.
2. **Детерминированная основа (seeded PRNG):** `FractalMusicEngine` и `calculateMusiNum` позволяют воспроизводимо отлаживать музыкальные партии по `seed`.
3. **Гетерогенный звуковой движок:** сочетание лёгких синтезаторов (для баса/органов/пэдов) и реальных сэмплеров (гитары, аккорды, ударные, эффекты) — правильный архитектурный компромисс между реалистичностью и CPU.
4. **Защитные механизмы стабильности:** добавлены лимиты/квоты голосов, защита бочки от спама в `drum-machine.ts`, изоляция менеджеров через `try/catch` в `scheduleEvents()`, перепривязка расписания в воркере.
5. **Единый живой источник контекста (`project_spec.md`):** проект начал фиксировать архитектурные решения, лимиты и журнал багов в одном файле.

### 1.3. Критические и серьёзные инженерные проблемы
1. **Отключена проверка типов и линта на сборке (`next.config.js`):**
   - `typescript.ignoreBuildErrors: true` и `eslint.ignoreDuringBuilds: true` маскируют **`846` реальных ошибок TS**, среди которых:
     - отсутствующие экспорты в `@/types/music` (`Note`, `Dynamics`, `Phrasing`), ломающие строгую типизацию сэмплеров (`sampler-player.ts`, `telecaster-chords-sampler.ts`, `yamaha-chords-sampler.ts`, `violin-sampler-player.ts`, `shadow-bassist.ts`);
     - несовместимые поля (`InstrumentHints.sfx`, `dynamics: "ff"`, `ArrayBufferLike` vs `ArrayBuffer`);
     - мёртвый файл `src/routes/index.tsx`, импортирующий несуществующие `react-router-dom`, `@/lib/constants`, `@/lib/suite-factory`, `@/lib/dna`.
2. **Недоделанные правила безопасности Firestore (`firestore.rules`):**
   - Функция `isAdmin()` объявлена с захардкоженным UID `ER24LvlifBafiYPf5sLRkYW0aUD3`, **но нигде не используется**.
   - `match /heritage_axioms/{id}` разрешает `allow write: if isAuthenticated();` — любой авторизованный пользователь может перезаписать или удалить всю Золотую Базу.
   - `match /masterpieces/{id}` разрешает `allow create: if true;` без проверки типов, размеров полей и защиты от спама.
   - `match /telemetry_daily/{id}` разрешает `allow create, update: if true;` без ограничений.
   - Глобальный фолбэк `match /{document=**}` разрешает чтение всему миру и запись любому авторизованному пользователю.
3. **Сломана запись локального кэша ДНК (`src/lib/dna-cache.ts`):**
   - `loadDnaCache()` вызывается в `audio-engine-context.tsx` и `OfflineSyncCenter.tsx`, **но `saveDnaCache()` не вызывается вообще нигде в `src/`** (и других записей в IndexedDB `AuraGrooveDNA` в `src/` нет).
   - Следовательно, заявленная «30-дневная 100% автономность Masterforge Vault» для свежих клиентов без заранее заполненного кэша ДНК не сработает так, как описано в справке.
4. **Неэффективный ограничитель плотности в `FractalMusicEngine.evolve()` (`src/lib/fractal-music-engine.ts:413-421`):**
   - `maxEventsCap` (25 или 52 события) перечисляет все 7 обязательных партий + `drum*` + `hand === 'left'` в `priorityOrder` и всегда возвращает `true`.
   - По факту фильтр может выбросить **только `sparkles`** — защитить движок от всплесков нот в основных партиях он не способен.
5. **Огромное количество мёртвого кода и мусора в репозитории:**
   - В `src/` лежат неиспользуемые дубликаты: `src/lib/ambient.worker.ts` (рядом с активным `src/app/ambient.worker.ts`), `src/app/aura-groove-v2.tsx` и `src/components/aura-groove-v2.tsx`, `src/app/hypercube-dashboard/page.backup.tsx` (806 строк), `src/routes/index.tsx` (от React Router), двойные наборы тестов `src/lib/batch*.test.ts` и `src/__tests__/batch*.test.ts`.
   - В корне проекта лежат десятки старых текстовых дампов, `.docx`, `.sh`, `page.tsx.txt`, файл `c` (~1.5 MB), корневые `lib/`, `home/`, `favicon.ico`.
6. **Монолитные UI-файлы и слабая наблюдаемость:**
   - `hypercube-dashboard/page.tsx` (1402 строки) и `AuraGrooveRoute.tsx` (1267 строк) совмещают бизнес-логику, аудио, Firestore, модалки и рендер.
   - `package.json` не содержит скрипта `test`, а `next-env`/`tsconfig` включает `.next-dev/types/**/*.ts`.
7. **Расхождение документации и кода:**
   - `SOCIAL_CONTRACT.md` / `SYSTEM_PROTOCOL.md` декларируют «полную заморозку кода» и «запрет изменений», хотя активно идут правки и багфиксы движка.
   - `docs/DNA_RULES.md` обещает blacklist из **7 треков** — в коде `ambient.worker.ts:154` хранится история до **100 треков**.
   - `README.md` называет проект `AuraGroove V2`, `project_spec.md` — `AuraGroove V3`, а версия приложения — `v 2.0.1. CC BY 4.0`.
   - `src/lib/firebase-service.ts:29` делает `JSON.parse(JSON.stringify(data.instrumentSettings || {}))` — проглатывает `undefined`/спецтипы, а `catch (e) {}` в `saveProjectDocument` / `saveHeritageAxiom` / `refreshCloudAxioms` молча скрывает сбои.
8. **Незадекларированные поля конфигурации и неиспользуемые аргументы:**
   - В `FractalMusicEngine.evolve()` (строка 285) читаются `this.config.instrumentSettings` и `this.config.textureSettings` через `as any`, хотя их нет в `interface EngineConfig`.
   - `this.foundryBrain.updateCloudAxioms(...)` (строка 205) не получает `selectedIds`, в отличие от остальных 6 «мозгов».
   - `generateExternalImpulse()` — пустая заглушка.
   - В `src/hooks/use-aura-groove.ts:892` наружу экспортируются заглушки: `selectedCompositionIds: []`, `toggleCompositionFilter: () => {}`, `clearCompositionFilters: () => {}` (пользовательский фильтр композиций не подключён).

### 1.4. Приоритетный план инженерного оздоровления
1. **P0 (Надёжность и безопасность):** починить `firestore.rules` (использовать `isAdmin()` / роли для `heritage_axioms`, добавить валидацию схемы для `masterpieces` и `telemetry_daily`); подключить `saveDnaCache()` после загрузки из Firestore и в `OfflineSyncCenter`.
2. **P0 (Типобезопасность):** восстановить недостающие экспорты типов в `src/types/music.ts`, убрать/архивировать мёртвые файлы (`src/routes/index.tsx`, `page.backup.tsx`, `src/lib/ambient.worker.ts`), последовательно снизить число ошибок `tsc` с 846 до 0 и затем выключить `ignoreBuildErrors`.
3. **P1 (Чистота и тесты):** перевести дубли тестов в единый `src/__tests__/` и добавить `"test"` в `package.json`; починить `maxEventsCap` в `FractalMusicEngine` (реальный потолок на ноты за такт для аккомпанемента/гармонии, сохраняя минимум 1–2 ноты на каждую из 7 партий).
4. **P2 (Модульность):** разбить `AuraGrooveRoute.tsx` и `hypercube-dashboard/page.tsx` на подкомпоненты, вынести старые `.txt`/`.docx`/`.sh` из корня в отдельную папку `archive/` или удалить после согласования.

---

## Часть 2. Независимая оценка генетического скрещивания, мутаций и работы с Наследием

### 2.1. Что реально реализовано (а не написано в документации)

Ниже — честное сопоставление заявленной «генетической терминологии» и фактического кода.

| Концепт из документации | Реальность в коде | Статус |
| --- | --- | :---: |
| **Генетическое скрещивание (crossover)** seed с шедеврами (`masterpieces`) | `masterpieces` **нигде не читается** генератором. Поле `masterpieces?: any[]` объявлено в `EngineConfig` (`fractal-music-engine.ts:77`) и `types/music.ts:193`, но в `FractalMusicEngine`, воркере и всех 7 «мозгах» не используется. `ancestor?: any` (`fractal-music-engine.ts:67`) тоже не читается. | **НЕ РЕАЛИЗОВАНО** |
| **Фитнес-функция (`beautyScore`) и естественный отбор** | `calculateBeautyScore()` (`fractal-music-engine.ts:215-234`) считает среднюю резонансную оценку по **захардкоженной** матрице `MelancholicMinorK` (независимо от настроения/лада!). Результат нигде не используется для отбора, ранжирования или мутаций — он просто отправляется в UI/логи. В `blues-brain.ts` вообще возвращается константа `0.5`. | **ТОЛЬКО ТЕЛЕМЕТРИЯ** |
| **Мутации фраз (`inversion`, `retrograde`, `jitter`, `density_guard`)** | Реальные функции существуют в `src/lib/music-theory.ts:258-278`: `invertPhrase`, `retrogradePhrase`, `applyRhythmicJitter`. Применяются по-разному в 7 «мозгах» (подробно ниже). | **ЧАСТИЧНО (СИЛЬНО НЕРАВНОМЕРНО)** |
| **Работа с Наследием (`heritage_axioms`, `activeAnchorId`, siblings)** | Реально работает: загрузка из Firestore, привязка донора (`activeAnchorId`), передача `nativeBpm`/`nativeKey`/`nativeScale`/`nativeRoot` в `SuiteDNA`, подбор «родственных» дорожек (`compositionId` + `barOffset`), история `sessionAxiomHistory` (до 500 id) и `playedTrackHistory` (до 100 треков). | **РЕАЛИЗОВАНО (С БАГАМИ)** |
| **Генетический декоратор памяти (`GeneticMemoryDecorator`)** | Работает поверх сгенерированного такта в `ambient.worker.ts:375`. Вставляет случайные фрагменты `pianoAccompaniment` / `melody` из общего `cloudAxiomPool` по близости `vector.t` к `tension`. | **РАБОТАЕТ, НО НАРУШАЕТ ИЗОЛЯЦИЮ** |
| **Детерминированный выбор донора** | В `ambient.worker.ts:146` выбор трека-донора использует `Math.random()`, а не seeded PRNG. | **НЕДЕТЕРМИНИРОВАННО** |
| **Blacklist 7 треков (`docs/DNA_RULES.md`)** | В `ambient.worker.ts:154` хранится до 100 ID треков (`> 100`). | **РАСХОЖДЕНИЕ С ДОКОЙ** |
| **Фильтр композиций (`selectedCompositionIds`)** | В `use-aura-groove.ts:892` передаётся заглушка `[]` и пустые колбэки; `dark-foundry-brain.ts` не принимает параметр вовсе. | **СЛОМАНО / НЕ ПОДКЛЮЧЕНО** |

---

### 2.2. Детальный разбор 3 подсистем

#### А. Генетическое скрещивание (Crossover) — **1.5 / 10**
В текущем коде **настоящего генетического скрещивания нет**:
- Нет операции рекомбинации геномов двух родителей (например, ритмический скелет от аксиомы A + звуковысотный контур от аксиомы B, либо одно-/двухточечный кроссовер тактов/фраз, либо скрещивание `SuiteDNA` двух `masterpieces`).
- Пользовательские «лайки» (`masterpieces`) сохраняются в Firestore (`saveMasterpiece`), отображаются в `DNA Auditor` и считаются в `OfflineSyncCenter`, **но полностью замкнуты сами на себе** — обратная связь (эволюция репертуара на основе понравившихся треков) не реализована.
- Даже `ancestor?: any` в `EngineConfig` не участвует в `generateSuiteDNA()`.
- **Фактическая природа системы сегодня:** это не эволюционный/генетический алгоритм, а **детерминированный процедурный аранжировщик с библиотекой донорских MIDI-фрагментов (Heritage) и случайным подбором родственных дорожек**.

#### Б. Мутации (Mutations) — **4.5 / 10**
Базовые операторы в `src/lib/music-theory.ts:258-278` просты и рабочие, но имеют важные музыкальные и архитектурные ограничения:
1. **Хроматическая, а не диатоническая инверсия (`invertPhrase`):** отражает ступень через `-semitone` относительно тоники (`DEGREE_TO_SEMITONE[n.deg]`), что часто выбрасывает ноты из лада (мажор превращается во фригийский/неожиданный диссонанс). Поэтому в `ambient-brain.ts` и `psybient-brain.ts` её уже пришлось отключить!
2. **Ретроград (`retrogradePhrase`):** честно разворачивает тайминги (`maxT - (t + d)`), но может ломать грув сильных долей и фразировку затактов.
3. **Джиттер (`applyRhythmicJitter`):** сдвигает каждую ноту на `-1, 0, +1` тик с `Math.max(0, n.t + jitter)` без проверки наложений, выхода за такт и без сохранения сильных долей.
4. **Крайне неравномерное подключение по «мозгам»:**
   - `blues-brain.ts`: полный набор (`inversion`, `retrograde`, `jitter`, `density_guard`; для `classicProfile` — бережный `selectClassicMutation`: `jitter`/`density_guard`/`inversion`).
   - `cyber-blues-brain.ts`: полный набор (`inversion`, `retrograde`, `jitter`, `density_guard`).
   - `trance-brain.ts` и `reggae-brain.ts`: `inversion`, `retrograde`, `jitter`.
   - `ambient-brain.ts`: фактически **только `jitter`** (инверсия и ретроград отключены комментарием).
   - `psybient-brain.ts`: **`applyMutationLogic()` возвращает копию `[...phrase]` без изменений**, а `mutationPool` везде `['none']` — мутации полностью выключены.
   - `dark-foundry-brain.ts`: **импортирует** `invertPhrase`, `retrogradePhrase`, `applyRhythmicJitter`, **но ни разу не вызывает**.

#### В. Работа с Наследием (Heritage / Axioms) — **6.5 / 10**
Это самая зрелая и реально полезная часть системы:
- **Что сделано хорошо:**
  - Чёткая схема аксиом в Firestore (`compositionId`, `role`, `genre`, `mood`, `barOffset`, `vector`, `nativeBpm`, `nativeKey`, `nativeScale`, `preferredInstrument`, `ignored`, `phrase`).
  - В `ambient.worker.ts` сохраняется точный контекст донорского трека (`nativeRoot`, `nativeBpm`, `nativeScale`, `nativeKey`) и передаётся в `generateSuiteDNA()`.
  - `blues-brain.ts` и `trance-brain.ts` честно подбирают сиблингов (`bass`, `accomp`, `piano`) по `compositionId` + `barOffset`.
  - В `ambient.worker.ts:356-369` ведётся история проигранных аксиом (`sessionAxiomHistory`, до 500 id) и треков (`playedTrackHistory`, до 100 id).
- **Конкретные баги и архитектурные дыры, найденные в коде:**
  1. **`ambient.worker.ts:122-126` не фильтрует `ax.ignored === true`:** трек, помеченный в DNA Auditor как проигнорированный, всё равно может быть выбран в качестве `activeAnchorId`.
  2. **`GeneticMemoryDecorator.fillGaps()` (`ambient.worker.ts:375`) игнорирует `useHeritage === false`:** даже если пользователь явно выключил Наследие, декоратор продолжает подмешивать чужие аксиомы из `cloudAxiomPool` (кроме `ambient` и `psybient`). Более того, он не учитывает `genre`, `mood`, `compositionId`, `selectedCompositionIds` и берёт случайный фрагмент только по близости `vector.t` к `tension`.
  3. **Утечка баса между треками в `trance-brain.ts:193-194` (и аналогично `reggae-brain.ts:182`, `psybient-brain.ts:218`):** `if (bass) this.currentBassAxiom = ...` — если у нового донора нет бас-сиблинга, **старый `currentBassAxiom` не очищается** (в `trance-brain.ts` и `psybient-brain.ts`; в `reggae-brain.ts` очищается в начале `selectNextAxiom`).
  4. **Недетерминированный выбор донора (`ambient.worker.ts:146`):** `Math.random()` вместо seeded PRNG ломает воспроизводимость трека по одному и тому же `seed`.
  5. **`saveDnaCache()` нигде не вызывается:** свежие клиенты не сохраняют `heritage_axioms` и `masterpieces` в IndexedDB автоматически.
  6. **Рассинхрон между `selectedCompositionIds` и UI:** фильтр в `use-aura-groove.ts:892` фактически отключён (пустая заглушка), а `dark-foundry-brain.ts` не принимает его вовсе.
  7. **`useHeritage` vs `use-aura-groove`:** в `ambient-brain.ts` и других мозгах дублируется одна и та же логика выбора анкора и сиблингов (копипаста в 7 файлах вместо единого `HeritageSelector`).

---

### 2.3. Как превратить текущую систему в настоящее (и музыкальное) генетическое ядро

Если стоит цель, чтобы «генетическое скрещивание» и «мутации» действительно работали и улучшали музыку:

1. **Замкнуть петлю `masterpieces` (реальный отбор и скрещивание):**
   - Подключить `masterpieces` в `EngineConfig` и при инициализации `SuiteDNA` в 30–50% запусков скрещивать текущий `seed` с подходящим по жанру/настроению шедевром (наследовать темп, распределение плотности, `tensionMap`, профиль тембров, гармонические переходы Маркова).
2. **Добавить настоящий музыкальный кроссовер аксиом (`crossoverPhrases(a, b)`):**
   - **Ритмический × мелодический кроссовер:** брать ритмическую сетку (`t`, `d`) от одной аксиомы и последовательность ступеней (`deg`, `tech`) от другой того же жанра/лада.
   - **Двухточечный тактовый кроссовер:** 1-я половина фразы (вопрос) от донора A, 2-я половина (ответ) от донора B в общей тональности/ладу.
3. **Сделать мутации диатоническими и безопасными:**
   - Заменить хроматическую инверсию `-semitone` на **инверсию по ступеням активного лада** (`scale`-aware inversion).
   - Ограничить `jitter` долей такта/грува (не ломать сильные доли `0, 6` и не выходить за `TICKS_PER_BAR`), добавить музыкальные мутации: октавный сдвиг мотива, вариация длительностей (augmentation/diminution), смена артикуляции, добавление проходной ноты из пентатоники.
4. **Вынести единый `HeritageSelector` и починить 4 бага:**
   - Учитывать `ax.ignored !== true` в `ambient.worker.ts:122`.
   - Передать `useHeritage` и фильтры `genre`/`mood`/`compositionId` в `GeneticMemoryDecorator.fillGaps()`.
   - Сбрасывать `this.currentBassAxiom = []` в `trance-brain.ts` и `psybient-brain.ts` перед подбором нового донора.
   - Заменить `Math.random()` в `pickActiveAnchor()` на seeded PRNG.
5. **Починить `calculateBeautyScore()`:**
   - Учитывать фактический лад/настроение вместо захардкоженной `MelancholicMinorK` и использовать оценку для **отбора лучшего кандидата из 3–5 сгенерированных вариаций такта** (mini tournament selection).
6. **Восстановить запись `saveDnaCache()`**, чтобы Наследие реально жило офлайн в IndexedDB.

---

## Итоговый вывод

**AuraGroove V3** — амбициозный и живой проект с действительно сильной аудио-архитектурой (Web Worker, гибридный движок, блюпринты, Наследие с `nativeBpm/Key/Scale` и сиблингами).  
С инженерной точки зрения проект требует **санации** (типизация, правила Firestore, подключение `saveDnaCache`, уборка дубликатов и мёртвого кода, реальный `maxEventsCap`).  
С точки зрения «генетики» **на сегодняшний день честно называть систему «алгоритмическим аранжировщиком с базой донорского Наследия и базовыми трансформациями фраз»**, а не генетическим алгоритмом со скрещиванием и эволюцией — фундамент для настоящего кроссовера и фитнес-отбора уже почти готов, но сама эволюционная петля (`masterpieces`, `beautyScore`, `crossover`) пока не замкнута.
