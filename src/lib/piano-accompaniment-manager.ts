// src/lib/piano-accompaniment-manager.ts
import type { Note } from "@/types/music";
import type { FractalEvent } from "@/types/fractal";
import { buildMultiInstrument, type InstrumentAPI } from './instrument-factory';
import { V2_PRESETS, UNIFIED_V2_REGISTRY } from './presets-v2';
import { SamplerPlayer } from './sampler-player';
import { PIANO_SAMPLES } from './samples';

/**
 * @fileOverview Piano Accompaniment Manager V2.8 (Dynamic SB Overdrive Preset) — "Dispose Leak Fix & Params Forwarding".
 * #ЧТО:
 *   - В `dispose()` вызов `rhodesInstrument.disconnect()` заменён на `rhodesInstrument.dispose()`.
 *   - В `schedule()` проброшены `e.params` (`isOneFinger`, `hand`, `attack`, `release`, `isAmbientArp`)
 *     в Rhodes `noteOn(..., { ...note.params, tempo })`.
 *   - Для одноголосных нот `isOneFinger === true` сохранено короткое удлинение `+ 0.12с`.
 * #ЗАЧЕМ: Устранить утечку активных голосов/узлов Rhodes при переключении/закрытии и не терять
 *         параметры огибающей и признак игры одним пальцем.
 * #ЭФФЕКТ: Ноль зависших узлов Rhodes и контролируемый короткий релиз арпеджио/аккомпанемента.
 */
export class PianoAccompanimentManager {
    private audioContext: AudioContext;
    private destination: AudioNode;
    public isInitialized = false;
    
    private rhodesInstrument: InstrumentAPI | null = null;
    private acousticSampler: SamplerPlayer;
    private currentMode: 'rhodes' | 'acoustic' = 'rhodes';
    private activeSynthPresetName: string = 'ep_rhodes';
    private isLoadingPreset = false;

    constructor(audioContext: AudioContext, destination: AudioNode) {
        this.audioContext = audioContext;
        this.destination = destination;
        this.acousticSampler = new SamplerPlayer(audioContext, destination);
    }

    async init() {
        if (this.isInitialized) return;
        
        try {
            // 1. Load Synth Rhodes
            this.rhodesInstrument = await buildMultiInstrument(this.audioContext, {
                type: 'synth',
                preset: V2_PRESETS.ep_rhodes,
                output: this.destination
            });

            // 2. Load Sampler Piano
            await this.acousticSampler.loadInstrument('piano', PIANO_SAMPLES);
            this.acousticSampler.setVolume(1.0);

            this.isInitialized = true;
        } catch (e) {
            console.error('[PianoManager] Init failed:', e);
        }
    }

    public setInstrumentType(type: 'rhodes' | 'acoustic', synthPresetName?: string) {
        this.currentMode = type;
        if (type === 'rhodes') {
            const desired = (synthPresetName && synthPresetName in UNIFIED_V2_REGISTRY) ? synthPresetName : 'ep_rhodes';
            if (desired !== this.activeSynthPresetName && !this.isLoadingPreset) {
                void this.loadSynthPreset(desired);
            }
        }
    }

    private async loadSynthPreset(presetName: string) {
        if (this.isLoadingPreset) return;
        const preset = UNIFIED_V2_REGISTRY[presetName];
        if (!preset) return;
        this.isLoadingPreset = true;
        try {
            const next = await buildMultiInstrument(this.audioContext, {
                type: (preset as any).type || 'synth',
                preset,
                output: this.destination
            });
            const old = this.rhodesInstrument;
            this.rhodesInstrument = next;
            this.activeSynthPresetName = presetName;
            if (old) old.dispose();
        } catch (e) {
            // keep previous instrument
        } finally {
            this.isLoadingPreset = false;
        }
    }
    
    public schedule(events: FractalEvent[], startTime: number, tempo: number, barCount: number = 0) {
        if (!this.isInitialized) return;
        
        const filteredEvents = events.filter(e => e.type === 'pianoAccompaniment');
        if (filteredEvents.length === 0) return;

        const beatDuration = 60 / tempo;
        const notes: (Note & { params?: any })[] = filteredEvents.map(e => ({
            midi: e.note,
            time: e.time * beatDuration,
            duration: (e.duration * beatDuration) + (e.params?.isOneFinger ? 0.12 : 0.5),
            velocity: e.weight,
            params: e.params
        }));

        if (this.currentMode === 'acoustic') {
            this.acousticSampler.schedule('piano', notes, startTime);
        } else if (this.rhodesInstrument) {
            notes.forEach(note => {
                const noteOnTime = startTime + note.time;
                if (isFinite(noteOnTime) && isFinite(note.duration) && note.duration > 0) {
                    this.rhodesInstrument!.noteOn(note.midi, noteOnTime, note.velocity, note.duration, { ...(note.params || {}), tempo });
                }
            });
        }
    }

    public setVolume(volume: number) {
        if (this.rhodesInstrument) this.rhodesInstrument.setVolume(volume);
        this.acousticSampler.setVolume(volume);
    }

    public allNotesOff() {
        if (this.rhodesInstrument) this.rhodesInstrument.allNotesOff();
        this.acousticSampler.stopAll();
    }

    public stop() { this.allNotesOff(); }
    public dispose() {
        this.stop();
        if (this.rhodesInstrument) {
            this.rhodesInstrument.dispose();
            this.rhodesInstrument = null;
        }
        this.acousticSampler.dispose();
    }
}
