/**
 * @fileOverview [V2.9 Cyber Blues SB Guitar Layering] Melody Synth Manager V2.8 — "Cleanup Hygiene & Safe Dispose".
 * #ЧТО: Ключи отложенной очистки переведены с `Date.now()` на монотонный счётчик `cleanupSeq`,
 *       добавлен флаг `disposed` для утилизации инструмента при завершении загрузки после `dispose()`.
 * #ЗАЧЕМ: Исключить потерю таймеров/`AbortController` и утечку узлов при частых переключениях тембров.
 * #ЭФФЕКТ: Стабильная память при длительных сессиях с сохранением всех сэмплерных маршрутов.
 */
import type { FractalEvent } from '@/types/fractal';
import type { PlayableNote as Note } from "@/types/music";
import { buildMultiInstrument } from './instrument-factory';
import { UNIFIED_V2_REGISTRY, V1_TO_V2_PRESET_MAP } from './presets-v2';
import { BASS_PRESETS } from './bass-presets';
import { normalizeEventType } from './music-theory';
import { MIXER_SETTINGS } from './mixer-settings';
import type { BlackGuitarSampler } from './black-guitar-sampler';
import type { TelecasterGuitarSampler } from './telecaster-guitar-sampler';
import type { DarkTelecasterSampler } from './dark-telecaster-sampler';
import type { CS80GuitarSampler } from './cs80-guitar-sampler';
import { SaxSamplerPlayer } from './sax-sampler-player';
import { TENOR_SAX_SAMPLES, BARITONE_SAX_SAMPLES } from './samples';

const isMobileDevice = typeof navigator !== 'undefined' && (
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
);

export class MelodySynthManagerV2 {
    private audioContext: AudioContext;
    private destination: AudioNode;
    public isInitialized = false;
    private partName: 'melody' | 'bass';

    private synth: any | null = null;
    private telecasterSampler: TelecasterGuitarSampler;
    private blackAcousticSampler: BlackGuitarSampler;
    private darkTelecasterSampler: DarkTelecasterSampler;
    private cs80Sampler: CS80GuitarSampler;
    private saxTenorSampler: SaxSamplerPlayer | null = null;
    private saxBaritoneSampler: SaxSamplerPlayer | null = null;

    private activePresetName: string = 'none';
    private preamp: GainNode;
    private isChangingInstrument = false;
    private disposed = false;
    private cleanupSeq = 0;
    private cleanupControllers = new Map<string, AbortController>();

    constructor(
        audioContext: AudioContext, 
        destination: AudioNode,
        telecasterSampler: TelecasterGuitarSampler,
        blackAcousticSampler: BlackGuitarSampler,
        darkTelecasterSampler: DarkTelecasterSampler,
        cs80Sampler: CS80GuitarSampler,
        partName: 'melody' | 'bass'
    ) {
        this.audioContext = audioContext;
        this.destination = destination;
        this.telecasterSampler = telecasterSampler;
        this.blackAcousticSampler = blackAcousticSampler;
        this.darkTelecasterSampler = darkTelecasterSampler;
        this.cs80Sampler = cs80Sampler;
        this.partName = partName;
        if (partName === 'melody') {
            this.saxTenorSampler = new SaxSamplerPlayer(audioContext, destination, 'tenor', TENOR_SAX_SAMPLES);
            this.saxBaritoneSampler = new SaxSamplerPlayer(audioContext, destination, 'baritone', BARITONE_SAX_SAMPLES);
        }

        this.preamp = this.audioContext.createGain();
        // #ЗАЧЕМ: Тонкая настройка начальной громкости.
        this.preamp.gain.value = this.partName === 'bass'
            ? MIXER_SETTINGS.sources.bass
            : MIXER_SETTINGS.sources.melodySynth;
        this.preamp.connect(this.destination);
    }

    async init() {
        if (this.isInitialized) return;
        const initialPresetName = this.partName === 'bass' ? 'bass_jazz_warm' : 'telecaster';
        await this.setInstrument(initialPresetName);
        this.isInitialized = true;
    }

    public setPreampGain(gain: number) {
        if (isFinite(gain)) {
            this.preamp.gain.cancelScheduledValues(this.audioContext.currentTime);
            this.preamp.gain.setTargetAtTime(gain, this.audioContext.currentTime, 0.02);
        }
    }

    private scheduleCleanup(inst: any, delayMs: number, prefix: string) {
        const id = `${prefix}-${++this.cleanupSeq}`;
        const controller = new AbortController();
        this.cleanupControllers.set(id, controller);

        const timeoutId = setTimeout(() => {
            this.cleanupControllers.delete(id);
            try { 
                if (inst && inst.dispose) {
                    inst.dispose();
                }
            } catch (e) {}
        }, delayMs);

        controller.signal.addEventListener('abort', () => {
            clearTimeout(timeoutId);
            this.cleanupControllers.delete(id);
        }, { once: true });
    }

    private async loadInstrument(presetName: string, instrumentType: 'bass' | 'synth' | 'organ' | 'guitar' = 'synth') {
        if (this.disposed || this.isChangingInstrument) return;
        this.isChangingInstrument = true;

        const preset = instrumentType === 'bass'
            ? BASS_PRESETS[presetName as keyof typeof BASS_PRESETS]
            : UNIFIED_V2_REGISTRY[presetName];

        if (!preset) {
            this.isChangingInstrument = false;
            return;
        }
        
        try {
            const newInstrument = await buildMultiInstrument(this.audioContext, {
                type: instrumentType,
                preset: preset,
                output: this.preamp
            });
            
            if (this.disposed) {
                try { newInstrument.dispose?.(); } catch (e) {}
                return;
            }

            const oldInst = this.synth;
            this.synth = newInstrument;
            this.activePresetName = presetName;

            if (oldInst) {
                this.scheduleCleanup(oldInst, 2500, 'loadInstrument');
            }
        } catch (error) {
            // Error logged centrally
        } finally {
            this.isChangingInstrument = false;
        }
    }

    public schedule(events: FractalEvent[], barStartTime: number, tempo: number, instrumentHint?: string, barCount: number = 0) {
        if (!isFinite(barStartTime) || !isFinite(tempo) || tempo <= 0) return;
        if (barStartTime + 0.15 < this.audioContext.currentTime) return;

        const boundedTempo = Math.max(20, Math.min(300, tempo));
        const beatDuration = 60 / boundedTempo;

        const notesToPlay = events.filter(e => normalizeEventType(e).has(this.partName)).map(e => {
            const extraDuration = this.partName === 'bass' ? 0.6 : 1.2; 
            return { 
                midi: e.note, 
                time: e.time * beatDuration, 
                duration: (e.duration * beatDuration) + extraDuration, 
                velocity: e.weight, 
                technique: e.technique, 
                pan: e.pan, 
                params: { ...e.params, tempo: boundedTempo, technique: e.technique }
            };
        });
        
        let finalHint = instrumentHint;
        const samplers = ['blackAcoustic', 'telecaster', 'darkTelecaster', 'cs80', 'sax_tenor', 'sax_baritone'];
        
        if (finalHint && finalHint !== this.activePresetName && !this.isChangingInstrument) {
            // Если хинт - конкретный сэмплер, переключаем мгновенно. 
            // Иначе (для синтезаторов) ждем начала фразы (каждые 4 такта).
            const isSampler = samplers.includes(finalHint);
            const isPhraseBoundary = barCount % 4 === 0;

            if (isSampler || notesToPlay.length === 0 || isPhraseBoundary || this.activePresetName === 'none') {
                this.setInstrument(finalHint);
            }
        }

        if (this.activePresetName === 'none') return;
        if (notesToPlay.length === 0) return;

        const currentActive = this.activePresetName;
        
        // --- SAMPLER ROUTING ---
        if (currentActive === 'cs80') {
            this.cs80Sampler.schedule(notesToPlay, barStartTime, tempo);
            return;
        }
        if (currentActive === 'sax_tenor' && this.saxTenorSampler) {
            this.saxTenorSampler.schedule(notesToPlay, barStartTime, tempo);
            return;
        }
        if (currentActive === 'sax_baritone' && this.saxBaritoneSampler) {
            this.saxBaritoneSampler.schedule(notesToPlay, barStartTime, tempo);
            return;
        }
        if (currentActive === 'blackAcoustic') {
            this.blackAcousticSampler.schedule(notesToPlay, barStartTime, tempo);
            return;
        }
        if (currentActive === 'telecaster') {
            this.telecasterSampler.schedule(notesToPlay, barStartTime, tempo);
            return;
        }
        if (currentActive === 'darkTelecaster') {
            this.darkTelecasterSampler.schedule(notesToPlay, barStartTime, tempo);
            return;
        }
        
        if (!this.synth) return;
        
        // Layering for dirty guitar feel (desktop only to keep mobile audio light)
        if (!isMobileDevice && this.partName === 'melody' && (currentActive === 'guitar_muffLead' || currentActive === 'guitar_shineOn' || currentActive === 'sb_guitar_muffLead' || currentActive === 'sb_guitar_shineOn')) { 
            this.blackAcousticSampler.schedule(notesToPlay, barStartTime, tempo, true);
        }
        
        notesToPlay.forEach(note => {
            const rawNoteOnTime = barStartTime + note.time;
            const now = this.audioContext.currentTime;
            if (rawNoteOnTime + 0.05 < now) return;
            const noteOnTime = Math.max(rawNoteOnTime, now + 0.005);
            if (this.synth.setPan && note.pan !== undefined) this.synth.setPan(note.pan);
            if (isFinite(note.duration) && note.duration > 0) {
                 this.synth.noteOn(note.midi, noteOnTime, note.velocity, note.duration, note.params);
            }
        });
    }
    
    public async setInstrument(instrumentName: string) {
       if (instrumentName === this.activePresetName) return;
       
       const isBassPart = this.partName === 'bass';
       const samplers = ['blackAcoustic', 'telecaster', 'darkTelecaster', 'cs80', 'sax_tenor', 'sax_baritone'];
       
       if (samplers.includes(instrumentName)) {
           if (instrumentName === 'sax_tenor' && this.saxTenorSampler && !this.saxTenorSampler.isInitialized) {
               void this.saxTenorSampler.load();
           }
           if (instrumentName === 'sax_baritone' && this.saxBaritoneSampler && !this.saxBaritoneSampler.isInitialized) {
               void this.saxBaritoneSampler.load();
           }
           // Если это сэмплер, гасим синт и переключаем флаг
           if (this.synth) {
               const old = this.synth;
               this.scheduleCleanup(old, 2500, 'to-sampler');
               this.synth = null;
           }
           this.activePresetName = instrumentName;
           return;
       }

       const preset = isBassPart
           ? BASS_PRESETS[instrumentName as keyof typeof BASS_PRESETS]
           : UNIFIED_V2_REGISTRY[instrumentName];

       if (preset) {
           await this.loadInstrument(instrumentName, isBassPart ? 'bass' : (preset.type || 'synth'));
       } else {
           console.warn(`[MelodySynthManagerV2:${this.partName}] Unknown preset "${instrumentName}", keeping "${this.activePresetName}"`);
       }
    }

    public allNotesOff() {
        if (this.synth && this.synth.allNotesOff) this.synth.allNotesOff();
        this.telecasterSampler.stopAll();
        this.blackAcousticSampler.stopAll();
        this.darkTelecasterSampler.stopAll();
        this.cs80Sampler.stopAll();
        this.saxTenorSampler?.stopAll();
        this.saxBaritoneSampler?.stopAll();
    }

    public stop() { this.allNotesOff(); }

    public dispose() {
        this.disposed = true;
        this.stop();
        for (const controller of Array.from(this.cleanupControllers.values())) controller.abort();
        this.cleanupControllers.clear();
        if (this.synth && this.synth.dispose) {
            this.synth.dispose();
            this.synth = null;
        }
        this.saxTenorSampler?.dispose();
        this.saxBaritoneSampler?.dispose();
        this.preamp.disconnect();
    }
}
