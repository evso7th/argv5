import type { FractalEvent } from '@/types/fractal';
import type { Note } from "@/types/music";
/**
 * #ЧТО: Добавлена ленивая автозагрузка VIOLIN_SAMPLES при первом обращении к 'violin' и передача pan.
 * #ЗАЧЕМ: Не утяжелять холодный старт (audio-engine-context вызывает init(true)), но гарантировать живую скрипку в harmony.
 * #ЭФФЕКТ: При первом появлении 'violin' в Ambient сэмплы подгружаются один раз (~1.4 МБ) и дальше звучат мгновенно.
 */
import { ViolinSamplerPlayer } from './violin-sampler-player';
import { TelecasterChordsSampler } from './telecaster-chords-sampler';
import { YamahaChordsSampler } from './yamaha-chords-sampler';
import { buildMultiInstrument } from './instrument-factory';
import { V2_PRESETS, V1_TO_V2_PRESET_MAP } from './presets-v2';
import { VIOLIN_SAMPLES } from "@/lib/samples";

/**
 * @fileOverview Менеджер слоя гармонии V6.4 — "Leak Protection & Safe Dispose".
 * #ЧТО: Добавлен флаг `disposed` для утилизации поздно загруженного синта и безопасный снимок
 *       `cleanupControllers` при `dispose()`.
 * #ЗАЧЕМ: Исключить утечку узлов и гонки при закрытии/перезапуске аудиодвижка.
 * #ЭФФЕКТ: Чистая очистка ресурсов слоя гармонии за длинные сессии.
 */
export class HarmonySynthManager {
    private audioContext: AudioContext;
    private destination: AudioNode;
    private activeInstrumentName: string = 'guitarChords';
    public isInitialized = false;
    private isFullyInitialized = false;

    private guitarChords: TelecasterChordsSampler;
    private yamahaChords: YamahaChordsSampler;
    private violin: ViolinSamplerPlayer;

    private synth: any | null = null;
    private activeSynthPreset: string = 'none';
    private isChangingSynth = false;
    private disposed = false;
    private cleanupControllers: Set<AbortController> = new Set();

    constructor(audioContext: AudioContext, destination: AudioNode) {
        this.audioContext = audioContext;
        this.destination = destination;

        this.guitarChords = new TelecasterChordsSampler(audioContext, this.destination);
        this.yamahaChords = new YamahaChordsSampler(audioContext, this.destination);
        this.violin = new ViolinSamplerPlayer(audioContext, this.destination);
    }

    async init(minimal = false) {
        if (this.isFullyInitialized) return;
        if (minimal && this.isInitialized) return;
        
        if (minimal) {
            await this.guitarChords.init(true);
            this.isInitialized = true;
        } else {
            await Promise.all([
                this.guitarChords.init(false),
                this.yamahaChords.init(false),
                this.violin.loadInstrument('violin', VIOLIN_SAMPLES)
            ]);
            this.isInitialized = true;
            this.isFullyInitialized = true;
        }
    }
    
    public setPreampGains(orchestralGain: number, chordsGain: number) {
        this.violin.setPreampGain(orchestralGain);
        this.guitarChords.setPreampGain(chordsGain);
        this.yamahaChords.setPreampGain(chordsGain);
    }

    private scheduleCleanup(inst: any, delayMs: number) {
        const controller = new AbortController();
        const signal = controller.signal;
        this.cleanupControllers.add(controller);

        const timeoutId = setTimeout(() => {
            this.cleanupControllers.delete(controller);
            if (!signal.aborted) {
                try {
                    if (inst.dispose) {
                        inst.dispose();
                    }
                } catch (e) {}
            }
        }, delayMs);

        signal.addEventListener('abort', () => {
            clearTimeout(timeoutId);
            this.cleanupControllers.delete(controller);
        }, { once: true });
    }

    private async loadSynth(presetName: string) {
        if (this.isChangingSynth) return;
        this.isChangingSynth = true;

        if (this.synth) {
            const oldSynth = this.synth;
            this.scheduleCleanup(oldSynth, 2500);
            this.synth = null;
        }

        const mappedName = V1_TO_V2_PRESET_MAP[presetName] || presetName;
        const preset = V2_PRESETS[mappedName as keyof typeof V2_PRESETS];
        if (!preset) {
            this.isChangingSynth = false;
            return;
        }

        try {
            const nextSynth = await buildMultiInstrument(this.audioContext, {
                type: (preset as any).type || 'synth',
                preset: preset,
                output: this.destination
            });
            if (this.disposed) {
                try { nextSynth.dispose?.(); } catch (e) {}
                return;
            }
            this.synth = nextSynth;
            this.activeSynthPreset = presetName;
        } catch (e) {} finally {
            this.isChangingSynth = false;
        }
    }

    public async schedule(events: FractalEvent[], barStartTime: number, tempo: number, instrumentHint?: string, barCount: number = 0) {
        if (!this.isInitialized) return;
        
        const targetInstrument = instrumentHint || this.activeInstrumentName;
        if (targetInstrument === 'none' || targetInstrument === 'flute' || targetInstrument === 'piano') return;

        const harmonyEvents = events.filter(e => e.type === 'harmony');
        if (harmonyEvents.length === 0) return;

        const beatDuration = 60 / tempo;
        const notes: (Note & { chordName?: string, params?: any })[] = harmonyEvents.map(event => ({
            midi: event.note,
            time: event.time * beatDuration,
            duration: event.duration * beatDuration,
            velocity: event.weight,
            chordName: event.chordName,
            pan: event.pan,
            params: event.params,
        }));

        let effectiveInstrument = targetInstrument;
        if (targetInstrument === 'guitarChords') {
            effectiveInstrument = (barCount % 2 === 0) ? 'yamahaChords' : 'guitarChords';
        } else if (targetInstrument === 'telecasterChords') {
            effectiveInstrument = 'guitarChords';
        }

        const isSampler = ['guitarChords', 'telecasterChords', 'yamahaChords', 'violin'].includes(effectiveInstrument);

        if (isSampler) {
            switch (effectiveInstrument) {
                case 'guitarChords':
                case 'telecasterChords':
                    this.guitarChords.schedule(notes, barStartTime);
                    break;
                case 'yamahaChords': this.yamahaChords.schedule(notes, barStartTime); break;
                case 'violin':
                    if (!this.violin.isInitialized) {
                        void this.violin.loadInstrument('violin', VIOLIN_SAMPLES);
                    } else {
                        this.violin.schedule(notes, barStartTime);
                    }
                    break;
            }
        } else {
            if (this.activeSynthPreset !== effectiveInstrument) {
                await this.loadSynth(effectiveInstrument);
            }
            if (this.synth) {
                notes.forEach(note => {
                    this.synth.noteOn(note.midi, barStartTime + note.time, note.velocity, note.duration);
                });
            }
        }
    }

    public async setInstrument(instrumentName: string) {
        if (!this.isInitialized) return;
        this.activeInstrumentName = instrumentName;
        if (instrumentName === 'violin' && !this.violin.isInitialized) {
            await this.violin.loadInstrument('violin', VIOLIN_SAMPLES);
        }
        
        const isSampler = ['guitarChords', 'telecasterChords', 'yamahaChords', 'violin'].includes(instrumentName);
        if (!isSampler && instrumentName !== 'none' && instrumentName !== 'flute' && instrumentName !== 'piano') {
            await this.loadSynth(instrumentName);
        }
    }

    public setVolume(volume: number) {
        this.guitarChords.setVolume(volume);
        this.yamahaChords.setVolume(volume);
        this.violin.setVolume(volume);
        if (this.synth) this.synth.setVolume(volume);
    }

    public allNotesOff() {
        this.guitarChords.stopAll();
        this.yamahaChords.stopAll();
        this.violin.stopAll();
        if (this.synth) this.synth.allNotesOff();
    }

    public stop() { this.allNotesOff(); }
    public dispose() {
        this.disposed = true;
        this.stop();
        Array.from(this.cleanupControllers).forEach(controller => controller.abort());
        this.cleanupControllers.clear();
        this.guitarChords.dispose();
        this.yamahaChords.dispose();
        this.violin.dispose();
        if (this.synth && this.synth.dispose) {
            this.synth.dispose();
            this.synth = null;
        }
    }
}
