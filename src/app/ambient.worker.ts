/**
 * @file AuraGroove Music Worker V9.4 — "Declarative Genetics & Clean Heritage".
 * #ЧТО:
 *   - В `pickActiveAnchor()` исключаются аксиомы с `ignored === true`, а выбор донора переведён
 *     с `Math.random()` на детерминированный PRNG по `seed`.
 *   - В `GeneticMemoryDecorator.fillGaps()` передаются `useHeritage`, `mood`, `activeAnchorId`, `strictIsolation`.
 *   - Поверх `evolve()` подключён изолированный слой `HeritageGeneticsEngine` (мгновенный откат через `geneticsFlags.enabled = false`).
 *   - Добавлены команды `update_masterpieces` и `update_genetics_flags`; в `SCORE_READY` проброшены
 *     `evolvedFromMasterpieceId` и `geneticStrategy` для прозрачной диагностики эволюции.
 * #ЗАЧЕМ: Чистое Наследие, воспроизводимость по `seed`, настоящие музыкальные кроссоверы/мутации
 *         и мгновенный откат без вмешательства в код 7 жанровых «мозгов».
 * #ЭФФЕКТ: Ноль чужих жанров/игнорируемых треков, эволюция тем и лайков под флагом безопасности.
 */
import type { WorkerSettings, Mood, Genre, InstrumentPart } from '@/types/music';
import { FractalMusicEngine } from '@/lib/fractal-music-engine';
import type { FractalEvent, InstrumentHints, NavigationInfo } from '@/types/fractal';
import { getBlueprint } from '@/lib/blueprints';
import { normalizeStr, keyToMidiRoot, clampHeritageBpm } from '@/lib/music-theory';
import { ShadowDrummer } from '@/lib/assets/drum-fill-registry';
import { GeneticMemoryDecorator } from '@/lib/genetic-memory-decorator';
import { DEFAULT_GENETICS_FLAGS, type GeneticsFlags } from '@/lib/genetics-config';
import { HeritageGeneticsEngine } from '@/lib/heritage-genetics';

const heritageGenetics = new HeritageGeneticsEngine();

let fractalMusicEngine: FractalMusicEngine | undefined;
let lastSparkleTime = -Infinity;

function generateTrueSeed(): number {
    const array = new Uint32Array(1);
    self.crypto.getRandomValues(array);
    return array[0];
}

function shouldAddSparkle(currentTime: number, density: number): boolean {
    const timeSinceLast = currentTime - lastSparkleTime;
    const minTime = 20; 
    const maxTime = 60; 
    if (timeSinceLast < minTime) return false;
    if (density > 0.85) return false; 
    const chance = ((timeSinceLast - minTime) / (maxTime - minTime)) * (1.1 - density);
    return Math.random() < chance;
}

const Scheduler = {
    loopId: null as any,
    isRunning: false,
    barCount: 0,
    suiteCount: 0,
    sessionLickHistory: [] as string[],
    sessionAxiomHistory: [] as string[], 
    cloudAxiomPool: [] as any[], 
    masterpiecesPool: [] as any[],
    geneticsFlags: { ...DEFAULT_GENETICS_FLAGS } as Partial<GeneticsFlags>,
    filterRotationIndex: 0,
    playedTrackHistory: [] as string[],
    awaitingDirective: false,
    awaitingSince: 0,
    bpmLocked: false,
    nextTickAtMs: 0,

    settings: {
        bpm: 75,
        score: 'neuro_f_matrix', 
        genre: 'ambient' as Genre,
        drumSettings: { pattern: 'composer', enabled: true, kickVolume: 1.0, volume: 0.5 },
        instrumentSettings: { 
            bass: { name: "bass_jazz_warm", volume: 0.5, technique: 'walking' as any },
            melody: { name: "blackAcoustic", volume: 0.5 },
            accompaniment: { name: "organ_soft_jazz", volume: 0.5 },
            harmony: { name: "violin", volume: 0.5 },
            pianoAccompaniment: { name: "piano", volume: 0.5 }
        },
        textureSettings: {
            sparkles: { enabled: true, volume: 0.5 },
            sfx: { enabled: true, volume: 0.5 },
        },
        density: 0.5,
        composerControlsInstruments: true,
        useHeritage: true, 
        mood: 'melancholic' as Mood,
        introBars: 8, 
        sessionLickHistory: [],
        selectedCompositionIds: [],
        seed: generateTrueSeed(),
        route: [],
        activeRouteIndex: 0
    } as WorkerSettings,

    get barDuration() { 
        const safeBpm = Math.max(30, this.settings.bpm || 75);
        return (60 / safeBpm) * 4; 
    },

    pickActiveAnchor(): { id: string | null, nativeRoot: number | null, nativeBpm: number | null, nativeScale: string | null, nativeKey: string | null } {
        if (!this.settings.useHeritage) return { id: null, nativeRoot: null, nativeBpm: null, nativeScale: null, nativeKey: null }; 

        const manualFilter = this.settings.selectedCompositionIds || [];
        let pickedId: string | null = null;

        if (manualFilter.length > 0) {
            const idx = this.filterRotationIndex % manualFilter.length;
            pickedId = manualFilter[idx];
        } 
        else if (this.cloudAxiomPool.length > 0) {
            const uiGenre = this.settings.genre;
            const uiMood = this.settings.mood;
            
            const isAllowedGenre = (g: string): boolean => {
                const gl = String(g || '').toLowerCase();
                if (uiGenre === 'cyber_blues') {
                    return ['blues', 'heavy_blues_rock', 'garage_blues', 'stoner_rock', 'blues_rock', 'cyber_blues'].includes(gl);
                }
                if (uiGenre === 'blues') {
                    return gl.includes('blues');
                }
                if (uiGenre === 'psybient') {
                    return ['psybient', 'trance', 'downtempo', 'neurospace'].includes(gl);
                }
                if (uiGenre === 'trance') {
                    return ['trance', 'psybient', 'neurospace'].includes(gl);
                }
                if (uiGenre === 'reggae') {
                    return ['reggae', 'dub', 'roots', 'ska'].includes(gl);
                }
                if (uiGenre === 'foundry') {
                    return ['foundry', 'trance', 'psybient', 'neurospace', 'industrial', 'psytrance', 'dark_trance', 'rock', 'progressive', 'stoner_rock', 'hard_rock', 'blues_rock', 'heavy_blues_rock'].includes(gl)
                        || gl.includes('trance') || gl.includes('psybient') || gl.includes('foundry') || gl.includes('rock') || gl.includes('industrial');
                }
                return gl === uiGenre.toLowerCase();
            };

            const genreMatchedAxioms = this.cloudAxiomPool.filter(ax => {
                if (!ax || ax.ignored === true) return false;
                const genres = (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).map(g => String(g || '').toLowerCase());
                return genres.some(isAllowedGenre);
            });

            const moodMatchedAxioms = genreMatchedAxioms.filter(ax => {
                const moods = (Array.isArray(ax.mood) ? ax.mood : [ax.mood]).filter((m: any) => m != null && m !== '');
                return moods.length === 0 || moods.includes(uiMood);
            });

            const matchingAxioms = moodMatchedAxioms.length > 0
                ? moodMatchedAxioms
                : (uiGenre === 'foundry' ? genreMatchedAxioms : []);

            if (matchingAxioms.length > 0) {
                const uniqueIds = Array.from(new Set(matchingAxioms.map(ax => normalizeStr(ax.compositionId))));
                const freshCandidates = uniqueIds.filter(id => !this.playedTrackHistory.includes(id));
                const pool = freshCandidates.length > 0 ? freshCandidates : uniqueIds;
                
                if (freshCandidates.length === 0) {
                    this.playedTrackHistory = this.playedTrackHistory.filter(id => !uniqueIds.includes(id));
                }

                const pickSeed = ((Math.floor(this.settings.seed || 1) + this.filterRotationIndex * 7919 + this.suiteCount * 101) >>> 0) || 1;
                const deterministicIdx = ((pickSeed * 1664525 + 1013904223) >>> 0) % pool.length;
                pickedId = pool[deterministicIdx];
            }
        }

        if (pickedId) {
            const normalizedId = normalizeStr(pickedId);
            if (!this.playedTrackHistory.includes(normalizedId)) {
                this.playedTrackHistory.push(normalizedId);
                if (this.playedTrackHistory.length > 100) this.playedTrackHistory.shift();
                self.postMessage({ type: 'HISTORY_UPDATE', payload: this.playedTrackHistory });
            }

            const compAxioms = this.cloudAxiomPool.filter(ax => ax && normalizeStr(ax.compositionId) === normalizedId);
            const bpmAx = compAxioms.find(ax => ax.nativeBpm ?? ax.bpm);
            const keyAx = compAxioms.find(ax => ax.nativeKey ?? ax.key);
            const scaleAx = compAxioms.find(ax => ax.nativeScale ?? ax.scale);

            const nativeBpmVal = Number(bpmAx?.nativeBpm ?? bpmAx?.bpm);
            const nativeKeyVal = (keyAx?.nativeKey ?? keyAx?.key) || null;
            const nativeScaleVal = (scaleAx?.nativeScale ?? scaleAx?.scale) || null;

            return {
                id: pickedId,
                nativeRoot: keyToMidiRoot(nativeKeyVal),
                nativeBpm: isFinite(nativeBpmVal) && nativeBpmVal > 0 ? nativeBpmVal : null,
                nativeScale: nativeScaleVal,
                nativeKey: nativeKeyVal
            };
        }

        return { id: null, nativeRoot: null, nativeBpm: null, nativeScale: null, nativeKey: null };
    },

    initializeEngine(settings: WorkerSettings, resetBarCount: boolean = true) {
        this.awaitingDirective = false;
        if (resetBarCount) {
            this.barCount = 0;
            GeneticMemoryDecorator.reset();
            heritageGenetics.reset();
        }
        
        const blueprint = getBlueprint(settings.genre, settings.mood);
        const seed = settings.seed || generateTrueSeed();
        
        const anchorInfo = this.pickActiveAnchor();
        const isImprovising = (settings.selectedCompositionIds || []).length === 0;

        const finalSettings = {
            ...settings,
            seed: seed,
            activeAnchorId: anchorInfo.id, 
            activeAnchorRoot: anchorInfo.nativeRoot,
            activeAnchorBpm: anchorInfo.nativeBpm,
            activeAnchorScale: anchorInfo.nativeScale,
            activeAnchorKey: anchorInfo.nativeKey,
            sessionLickHistory: this.sessionLickHistory,
            sessionAxiomHistory: this.sessionAxiomHistory, 
            cloudAxioms: this.cloudAxiomPool,
            masterpieces: this.masterpiecesPool,
            geneticsFlags: this.geneticsFlags,
            isImprovising: isImprovising
        };

        fractalMusicEngine = new FractalMusicEngine(finalSettings, blueprint);
        fractalMusicEngine.initialize(true); 
        
        const inheritedBpm = fractalMusicEngine.config.tempo;
        if (inheritedBpm && inheritedBpm !== this.settings.bpm) {
            this.settings.bpm = inheritedBpm;
            self.postMessage({ type: 'BPM_SYNC', payload: inheritedBpm });
        }
        
        this.bpmLocked = true; 
    },

    nowMs(): number {
        return (typeof performance !== 'undefined' && typeof performance.now === 'function')
            ? performance.now()
            : Date.now();
    },

    nextLoop() {
        if (!this.isRunning) return;
        if (this.loopId) clearTimeout(this.loopId);
        this.nextTickAtMs = this.nowMs();

        const run = () => {
            if (!this.isRunning) return;
            const nextDelay = this.tick();
            this.loopId = setTimeout(run, nextDelay);
        };
        run();
    },

    start() {
        if (this.isRunning) return;
        this.isRunning = true;
        this.nextTickAtMs = 0;

        if (!fractalMusicEngine) {
            this.initializeEngine(this.settings);
        }
        this.nextLoop();
    },

    stop() {
        this.isRunning = false;
        this.bpmLocked = false; 
        if (this.loopId) {
            clearTimeout(this.loopId);
            this.loopId = null;
        }
    },
    
    reset() {
        this.stop();
        this.initializeEngine(this.settings, true);
        this.start();
    },

    updateSettings(newSettings: Partial<WorkerSettings>) {
       if (this.bpmLocked && newSettings.bpm !== undefined) {
           delete newSettings.bpm;
       }

       const seedChanged = newSettings.seed !== undefined && newSettings.seed !== this.settings.seed;
       const filterChanged = newSettings.selectedCompositionIds !== undefined && JSON.stringify(newSettings.selectedCompositionIds) !== JSON.stringify(this.settings.selectedCompositionIds);
       const genreOrMoodChanged = (newSettings.genre && newSettings.genre !== this.settings.genre) || (newSettings.mood && newSettings.mood !== this.settings.mood);
       const useHeritageChanged = newSettings.useHeritage !== undefined && newSettings.useHeritage !== this.settings.useHeritage;
       const routeIndexChanged = newSettings.activeRouteIndex !== undefined && newSettings.activeRouteIndex !== this.settings.activeRouteIndex;
       
       const forceReset = this.awaitingDirective && (routeIndexChanged || seedChanged);
       
       this.settings = { ...this.settings, ...newSettings };
       
       if (seedChanged || genreOrMoodChanged || filterChanged || useHeritageChanged || routeIndexChanged || forceReset) {
           this.bpmLocked = false; 
           if (filterChanged || genreOrMoodChanged || routeIndexChanged) {
               this.filterRotationIndex = 0;
           } else if (seedChanged) {
               this.filterRotationIndex++;
           }

           this.initializeEngine(this.settings, seedChanged || genreOrMoodChanged || forceReset);
           
           // #ЗАЧЕМ: Если мы ждали команды, а она пришла извне (смена трека в UI), 
           // нужно немедленно запустить цикл заново, не дожидаясь окончания таймаута перехода.
           if (this.isRunning) {
               this.nextLoop();
           }
       } else if (fractalMusicEngine) {
           fractalMusicEngine.updateConfig(this.settings);
       }
    },

    updateCloudAxioms(axioms: any[]) {
        const wasEmpty = this.cloudAxiomPool.length === 0;
        this.cloudAxiomPool = axioms || [];
        
        if (wasEmpty && this.cloudAxiomPool.length > 0 && this.settings.useHeritage) {
            this.initializeEngine(this.settings, true);
        } else if (fractalMusicEngine) {
            fractalMusicEngine.updateConfig({ cloudAxioms: axioms } as any);
        }
    },

    tick(): number {
        if (!this.isRunning || !fractalMusicEngine) return 1000;

        const totalBars = fractalMusicEngine.navigator?.totalBars || 144;
        
        if (this.barCount >= totalBars) {
             if (!this.awaitingDirective) {
                 this.suiteCount++;
                 const isDeepClean = this.suiteCount % 10 === 0;
                 
                 self.postMessage({ 
                    type: 'SUITE_TRANSITION', 
                    payload: { isDeepClean } 
                 });

                 this.bpmLocked = false;
                 this.awaitingDirective = true;
                 this.awaitingSince = Date.now();
                 
                 return isDeepClean ? 11000 : 6000; 
             }
             
             const elapsed = Date.now() - this.awaitingSince;
             const isDeep = this.suiteCount % 10 === 0;
             const targetWait = isDeep ? 10500 : 5500;

             if (elapsed > targetWait) {
                 this.filterRotationIndex++;
                 this.settings.seed = generateTrueSeed();
                 this.initializeEngine(this.settings, true);
                 return 2000;
             }
             return 1000; 
        }

        try {
            let payload = fractalMusicEngine.evolve(this.barDuration, this.barCount);

            if (payload.newBpm && isFinite(payload.newBpm) && this.settings.useHeritage) {
                const targetBpm = clampHeritageBpm(payload.newBpm, null, this.settings.bpm);
                if (Math.round(targetBpm) !== Math.round(this.settings.bpm)) {
                    this.settings.bpm = targetBpm;
                    fractalMusicEngine.config.tempo = targetBpm;
                    self.postMessage({ type: 'BPM_SYNC', payload: targetBpm });
                }
            }
            
            if (payload.activeAxioms) {
                let historyChanged = false;
                Object.values(payload.activeAxioms).forEach((id: any) => {
                    if (typeof id === 'string' && id !== 'none' && id.length > 5) {
                        if (!this.sessionAxiomHistory.includes(id)) {
                            this.sessionAxiomHistory.push(id);
                            if (this.sessionAxiomHistory.length > 500) this.sessionAxiomHistory.shift();
                            historyChanged = true;
                        }
                    }
                });
                if (historyChanged) {
                    fractalMusicEngine.updateConfig({ sessionAxiomHistory: this.sessionAxiomHistory } as any);
                }
            }

            const foundChord = fractalMusicEngine.suiteDNA?.harmonyTrack.find(chord => this.barCount >= chord.bar && this.barCount < chord.bar + chord.durationBars);
            const currentChord = foundChord || fractalMusicEngine.suiteDNA?.harmonyTrack[0];
            const currentRoot = currentChord?.rootNote || 60;
            const strictIsolation = (this.geneticsFlags.strictHeritageIsolation ?? DEFAULT_GENETICS_FLAGS.strictHeritageIsolation);

            const memorizedEvents = GeneticMemoryDecorator.fillGaps(
                payload.events,
                this.settings.genre,
                payload.tension,
                this.cloudAxiomPool,
                currentRoot,
                (this.settings.seed || 0) + this.barCount,
                {
                    useHeritage: this.settings.useHeritage,
                    mood: this.settings.mood,
                    activeAnchorId: fractalMusicEngine.config.activeAnchorId,
                    strictIsolation,
                }
            );

            const geneticResult = heritageGenetics.apply(memorizedEvents, {
                genre: this.settings.genre,
                mood: this.settings.mood,
                barCount: this.barCount,
                barDuration: this.barDuration,
                seed: this.settings.seed || 1,
                tension: payload.tension,
                currentChord,
                nativeScale: fractalMusicEngine.config.activeAnchorScale,
                activeAnchorId: fractalMusicEngine.config.activeAnchorId,
                cloudAxioms: this.cloudAxiomPool,
                useHeritage: this.settings.useHeritage,
                isStrictAnchor: (this.settings.selectedCompositionIds || []).length > 0,
                flags: this.geneticsFlags,
            });

            const decoratedEvents = ShadowDrummer.decorate(
                geneticResult.events,
                this.barCount,
                payload.tension,
                this.settings.genre,
                fractalMusicEngine.suiteDNA?.rhythmicFeel || 'straight'
            );

            self.postMessage({ 
                type: 'SCORE_READY', 
                payload: {
                    events: decoratedEvents,
                    instrumentHints: payload.instrumentHints || {},
                    barDuration: this.barDuration,
                    barCount: this.barCount,
                    totalBars: totalBars,
                    actualBpm: Math.round(this.settings.bpm),
                    seed: this.settings.seed,
                    beautyScore: geneticResult.meta.applied ? geneticResult.meta.score : payload.beautyScore,
                    trackName: payload.trackName || 'Generative',
                    sectionName: payload.sectionName || 'Sequence',
                    tension: payload.tension,
                    evolvedFromMasterpieceId: (fractalMusicEngine.suiteDNA as any)?.evolvedFromMasterpieceId,
                    geneticStrategy: geneticResult.meta.strategy
                }
            });

            const currentTime = this.barCount * this.barDuration;
            if (this.settings.textureSettings.sparkles.enabled) {
                if (shouldAddSparkle(currentTime, this.settings.density)) {
                     self.postMessage({ type: 'sparkles', time: 0 });
                     lastSparkleTime = currentTime;
                }
            }

            this.barCount++;
            const stepMs = this.barDuration * 1000;
            const now = this.nowMs();
            const candidateNext = this.nextTickAtMs + stepMs;
            if (this.nextTickAtMs === 0 || candidateNext - now < stepMs * 0.25 || now - this.nextTickAtMs > stepMs * 2) {
                // Мягко перепривязываемся, чтобы после задержек не было пулемётных очередей по 25мс
                this.nextTickAtMs = now + stepMs;
            } else {
                this.nextTickAtMs = candidateNext;
            }
            return Math.max(100, Math.round(this.nextTickAtMs - now));

        } catch (e) {
            console.error('[Worker Critical] tick failure:', e);
            this.barCount++;
            return 1000;
        }
    }
};

self.onmessage = (event: MessageEvent) => {
    if (!event.data || !event.data.command) return;
    const { command, data } = event.data;
    try {
        switch (command) {
            case 'init': 
                Scheduler.settings = { ...Scheduler.settings, ...data }; 
                if (data.sessionLickHistory) Scheduler.sessionLickHistory = data.sessionLickHistory;
                if (data.sessionAxiomHistory) Scheduler.sessionAxiomHistory = data.sessionAxiomHistory;
                if (data.playedTrackHistory) Scheduler.playedTrackHistory = data.playedTrackHistory.map((h: any) => normalizeStr(String(h)));
                break;
            case 'start': Scheduler.start(); break;
            case 'stop': Scheduler.stop(); break;
            case 'reset': Scheduler.reset(); break;
            case 'update_settings': Scheduler.updateSettings(data); break;
            case 'update_cloud_axioms': Scheduler.updateCloudAxioms(data); break;
            case 'update_masterpieces':
                Scheduler.masterpiecesPool = Array.isArray(data) ? data : [];
                if (fractalMusicEngine) fractalMusicEngine.updateConfig({ masterpieces: Scheduler.masterpiecesPool });
                break;
            case 'update_genetics_flags':
                Scheduler.geneticsFlags = { ...DEFAULT_GENETICS_FLAGS, ...(data || {}) };
                if (fractalMusicEngine) fractalMusicEngine.updateConfig({ geneticsFlags: Scheduler.geneticsFlags });
                break;
        }
    } catch (e) {
        self.postMessage({ type: 'error', error: String(e) });
    }
};