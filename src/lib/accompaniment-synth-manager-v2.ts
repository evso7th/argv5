/**
 * @fileOverview Accompaniment Synth Manager V2.8 (Power Chord Dry Gate & SB Instant Switch) — "Cleanup Hygiene & Ambient Pad Discipline".
 * #ЧТО:
 *   - Ключи отложенной очистки переведены с `Date.now()` на монотонный счётчик `cleanupSeq`,
 *     добавлен флаг `disposed` для защиты от гонки при асинхронном `loadInstrument()`.
 *   - Для событий `isOneFinger === true` / `staccato` сохранено короткое удлинение `+ 0.12с`
 *     (теперь действует и на одноголосные пэды Ambient).
 *   - Снижение HPF до `42 Гц` применяется только к левой руке без `isAmbientPad`, чтобы пэды не гудели.
 * #ЗАЧЕМ: Убрать потерю ссылок `AbortController`/таймеров при частых сменах пресетов и не допустить
 *         перегруза низкими частотами на пэдах Ambient.
 * #ЭФФЕКТ: Чистая утилизация старых инструментов без утечек и разборчивый пэд-слой.
 */
import type { FractalEvent } from '@/types/fractal';
import type { PlayableNote as Note } from "@/types/music";
import { buildMultiInstrument } from './instrument-factory';
import { UNIFIED_V2_REGISTRY, V1_TO_V2_PRESET_MAP } from './presets-v2';
import { normalizeEventType } from './music-theory';
import { MIXER_SETTINGS } from './mixer-settings';
import type { BlackGuitarSampler } from './black-guitar-sampler';
import type { TelecasterGuitarSampler } from './telecaster-guitar-sampler';

export class AccompanimentSynthManagerV2 {
    private audioContext: AudioContext;
    private destination: AudioNode;
    public isInitialized = false;
    private instrument: any | null = null;
    private activePresetName: string = 'none';
    private preamp: GainNode;
    private isChangingInstrument = false;
    private disposed = false;
    private cleanupSeq = 0;
    private cleanupControllers = new Map<string, AbortController>();

    private telecasterSampler: TelecasterGuitarSampler;
    private blackAcousticSampler: BlackGuitarSampler;

    constructor(
        audioContext: AudioContext, 
        destination: AudioNode,
        telecasterSampler: TelecasterGuitarSampler,
        blackAcousticSampler: BlackGuitarSampler
    ) {
        this.audioContext = audioContext;
        this.destination = destination;
        this.telecasterSampler = telecasterSampler;
        this.blackAcousticSampler = blackAcousticSampler;

        this.preamp = this.audioContext.createGain();
        // #ЗАЧЕМ: Тонкая настройка начальной громкости.
        this.preamp.gain.value = MIXER_SETTINGS.sources.accompaniment;
        this.preamp.connect(this.destination);
    }

    async init() {
        if (this.isInitialized) return;
        await this.setInstrument('organ_soft_jazz');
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
    
    private async loadInstrument(presetName: string, instrumentType: 'synth' | 'organ' | 'guitar' = 'synth') {
        if (this.disposed || this.isChangingInstrument) return;
        this.isChangingInstrument = true;

        const preset = UNIFIED_V2_REGISTRY[presetName];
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

            const oldInst = this.instrument;
            this.instrument = newInstrument;
            this.activePresetName = presetName;

            if (oldInst) {
                this.scheduleCleanup(oldInst, 2500, 'loadInstrument');
            }
        } catch (error) {
            // error logged centrally
        } finally {
            this.isChangingInstrument = false;
        }
    }

    public schedule(events: FractalEvent[], barStartTime: number, tempo: number, barCount: number, instrumentHint?: string) {
        if (!isFinite(barStartTime) || !isFinite(tempo) || tempo <= 0) return;
        if (barStartTime + 0.15 < this.audioContext.currentTime) {
            return;
        }
        const boundedTempo = Math.max(20, Math.min(300, tempo));
        const beatDuration = 60 / boundedTempo;
        const filtered = events.filter(e => normalizeEventType(e).has('accompaniment'));

        const notesToPlay: Note[] = filtered.map(e => {
            const isLeftHand = e.params?.hand === 'left';
            const isPowerChord = e.params?.isPowerChord === true;
            const isShort = isPowerChord || isLeftHand || e.phrasing === 'staccato' || e.params?.isOneFinger === true;
            const extraDuration = isPowerChord ? 0.08 : (isShort ? 0.12 : 1.5);
            return {
                midi: e.note,
                time: e.time * beatDuration,
                duration: (e.duration * beatDuration) + extraDuration,
                velocity: e.weight,
                technique: e.technique,
                pan: e.pan,
                params: e.params
            };
        });

        if (instrumentHint && instrumentHint !== this.activePresetName && !this.isChangingInstrument) {
            const mappedHint = V1_TO_V2_PRESET_MAP[instrumentHint] || instrumentHint;
            if (mappedHint !== this.activePresetName) {
                const isImmediateRockSwitch = mappedHint.startsWith('sb_') && !this.activePresetName.startsWith('sb_');
                if (isImmediateRockSwitch || notesToPlay.length === 0 || this.activePresetName === 'none' || barCount % 4 === 0) {
                    this.setInstrument(mappedHint);
                }
            }
        }

        if (this.activePresetName === 'none') return;
        if (notesToPlay.length === 0) return;

        if (this.activePresetName === 'blackAcoustic') {
            this.blackAcousticSampler.schedule(notesToPlay, barStartTime, tempo);
            return;
        }
        if (this.activePresetName === 'telecaster') {
            this.telecasterSampler.schedule(notesToPlay, barStartTime, tempo);
            return;
        }

        if (!this.instrument) return;

        // Открываем нижний регистр HPF только для не-пэдовой левой руки (басовый унисон в блюзе).
        const hasPowerChords = notesToPlay.some(n => n.params?.isPowerChord === true);
        const hasBassUnisonLeftHand = notesToPlay.some(n => n.params?.hand === 'left' && !n.params?.isAmbientPad);
        if (this.instrument.setHpf) {
            const targetHpf = hasPowerChords ? 95 : (hasBassUnisonLeftHand ? 42 : (this.instrument.preset?.hpf ?? 140));
            this.instrument.setHpf(targetHpf);
        }

        notesToPlay.forEach(note => {
            const rawNoteOnTime = barStartTime + note.time;
            const now = this.audioContext.currentTime;
            if (rawNoteOnTime + 0.05 < now) {
                return;
            }
            const noteOnTime = Math.max(rawNoteOnTime, now + 0.005);
            if (this.instrument.setPan && note.pan !== undefined) {
                this.instrument.setPan(note.pan);
            }
            if (note.params?.filterCutoff && this.instrument.setParam) {
                this.instrument.setParam('filterCutoff', note.params.filterCutoff);
                this.instrument.setParam('lpf', note.params.filterCutoff);
            }
            if (isFinite(note.duration) && note.duration > 0) {
                 this.instrument.noteOn(note.midi, noteOnTime, note.velocity, note.duration, note.params);
            }
        });
    }
    
    public async setInstrument(instrumentName: string) {
       if (instrumentName === this.activePresetName) return;

       const newPreset = UNIFIED_V2_REGISTRY[instrumentName];
       if (newPreset) {
           await this.loadInstrument(instrumentName, (newPreset as any).type || 'synth');
       } else {
           if (this.instrument) {
               const oldInst = this.instrument;
               this.scheduleCleanup(oldInst, 2500, 'setInstrument');
               this.instrument = null;
           }
           this.activePresetName = instrumentName;
       }
    }

    public allNotesOff() {
        if (this.instrument && this.instrument.allNotesOff) {
            this.instrument.allNotesOff();
        }
    }

    public stop() { this.allNotesOff(); }

    public dispose() {
        this.disposed = true;
        this.stop();
        for (const controller of Array.from(this.cleanupControllers.values())) {
            controller.abort();
        }
        this.cleanupControllers.clear();
        if (this.instrument && this.instrument.dispose) {
            this.instrument.dispose();
            this.instrument = null;
        }
        this.preamp.disconnect();
    }
}
