import type { Note } from "@/types/music";
import { vault } from './audio-cache';

/**
 * @fileOverview Violin Sampler Player V5.1 — "Expressive Bowing & Lazy Load Safety".
 * #ЧТО:
 *   - Добавлена дедупликация загрузки (`loadingPromises`), чтобы параллельные вызовы
 *     `loadInstrument('violin', VIOLIN_SAMPLES)` не качали файлы дважды.
 *   - Добавлена мягкая смычковая огибающая: `params.attack` (по умолчанию `0.08s`, до `0.85s`)
 *     и `params.release` (по умолчанию `1.2s`), а также длинный хвост до `7.5s`.
 *   - Поддержка `pan` через `StereoPannerNode` (если задан) с полной очисткой узлов в `cleanup()`.
 *   - Добавлен `cancelScheduledValues(now)` в `setPreampGain` и `setVolume`.
 * #ЗАЧЕМ: Сделать звучание реальных скрипичных сэмплов из `public/assets/violin-samples`
 *         певучим и органичным в `ambient` (без резкой 5мс атаки).
 * #ЭФФЕКТ: Мягкое вступление смычка, живые velocity-слои, стерео-посадка в гармонии и отсутствие утечек.
 */
type VelocitySample = {
    velocity: number;
    file: string;
};

type SamplerInstrument = {
    buffers: Map<number, { velocity: number; buffer: AudioBuffer }[]>;
};

export class ViolinSamplerPlayer {
    private audioContext: AudioContext;
    private outputNode: GainNode;
    private instruments = new Map<string, SamplerInstrument>();
    private loadingPromises = new Map<string, Promise<boolean>>();
    public isInitialized = false;
    private preamp: GainNode;
    private hpf: BiquadFilterNode;
    private activeSources: Set<AudioBufferSourceNode> = new Set();
    private activeCleanups: Map<AudioBufferSourceNode, () => void> = new Map();

    constructor(audioContext: AudioContext, destination: AudioNode) {
        this.audioContext = audioContext;
        this.outputNode = this.audioContext.createGain();
        this.preamp = this.audioContext.createGain();
        this.preamp.gain.value = 0.0725;
        this.hpf = this.audioContext.createBiquadFilter();
        this.hpf.type = 'highpass';
        this.hpf.frequency.value = 150;
        this.preamp.connect(this.hpf);
        this.hpf.connect(this.outputNode);
        this.outputNode.connect(destination);
    }

    private enforceSamplerQuota(maxAllowed = 24) {
        while (this.activeSources.size >= maxAllowed) {
            const oldest = this.activeSources.values().next().value;
            if (!oldest) break;
            const cleanup = this.activeCleanups.get(oldest);
            try {
                oldest.onended = null;
                oldest.stop();
            } catch (e) {}
            if (cleanup) cleanup();
            else {
                this.activeSources.delete(oldest);
                this.activeCleanups.delete(oldest);
            }
        }
    }

    public setPreampGain(gain: number) {
        if (isFinite(gain)) {
            const now = this.audioContext.currentTime;
            this.preamp.gain.cancelScheduledValues(now);
            this.preamp.gain.setTargetAtTime(gain, now, 0.02);
        }
    }

    public setVolume(volume: number) {
        if (!isFinite(volume)) return;
        const now = this.audioContext.currentTime;
        this.outputNode.gain.cancelScheduledValues(now);
        this.outputNode.gain.setTargetAtTime(volume, now, 0.01);
    }

    async loadInstrument(instrumentName: string, sampleMap: Record<string, VelocitySample[]>): Promise<boolean> {
        if (this.instruments.has(instrumentName)) {
            return true;
        }
        const existingPromise = this.loadingPromises.get(instrumentName);
        if (existingPromise) return existingPromise;

        const promise = (async () => {
            try {
                const loadedBuffers = new Map<number, { velocity: number; buffer: AudioBuffer }[]>();
                const loadPromises = Object.entries(sampleMap).flatMap(([noteStr, samples]) => {
                    const midi = this.noteToMidi(noteStr);
                    if (midi === null) return [];
                    if (!loadedBuffers.has(midi)) loadedBuffers.set(midi, []);

                    return samples.map(async (sample) => {
                        try {
                            const arrayBuffer = await vault.fetch(sample.file);
                            const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer.slice(0));
                            loadedBuffers.get(midi)!.push({ velocity: sample.velocity, buffer: audioBuffer });
                        } catch (error) {}
                    });
                });
                await Promise.all(loadPromises);
                for (const [midi, samples] of loadedBuffers.entries()) {
                    if (samples.length === 0) loadedBuffers.delete(midi);
                    else samples.sort((a, b) => a.velocity - b.velocity);
                }
                if (loadedBuffers.size === 0) return false;
                this.instruments.set(instrumentName, { buffers: loadedBuffers });
                this.isInitialized = true;
                return true;
            } catch (error) {
                return false;
            } finally {
                this.loadingPromises.delete(instrumentName);
            }
        })();

        this.loadingPromises.set(instrumentName, promise);
        return promise;
    }

    public schedule(notes: (Note & { params?: any })[], time: number) {
        const instrument = this.instruments.get('violin');
        if (!this.isInitialized || !instrument) return;

        notes.forEach(note => {
            const { buffer, midi: sampleMidi } = this.findBestSample(instrument, note.midi, note.velocity);
            if (!buffer) return;
            const now = this.audioContext.currentTime;
            const playTime = Math.max(time + note.time, now + 0.005);

            const velocity = note.velocity ?? 0.7;
            const duration = Math.max(0.25, note.duration || 1.0);
            if (!isFinite(velocity) || !isFinite(note.midi) || !isFinite(sampleMidi)) return;

            this.enforceSamplerQuota();
            const source = this.audioContext.createBufferSource();
            source.buffer = buffer;
            const gainNode = this.audioContext.createGain();
            let panNode: StereoPannerNode | null = null;

            const playbackRate = Math.pow(2, (note.midi - sampleMidi) / 12);
            if (!isFinite(playbackRate)) return;

            const rawAttack = Number(note.params?.attack);
            const attack = isFinite(rawAttack) ? Math.max(0.02, Math.min(0.85, rawAttack)) : 0.08;
            const rawRelease = Number(note.params?.release);
            const release = isFinite(rawRelease) ? Math.max(0.25, Math.min(2.2, rawRelease)) : 1.2;

            gainNode.gain.setValueAtTime(0.0001, playTime);
            gainNode.gain.linearRampToValueAtTime(Math.max(0.001, velocity), playTime + attack);

            source.connect(gainNode);
            if (typeof note.pan === 'number' && isFinite(note.pan) && this.audioContext.createStereoPanner) {
                panNode = this.audioContext.createStereoPanner();
                panNode.pan.setValueAtTime(Math.max(-1, Math.min(1, note.pan)), playTime);
                gainNode.connect(panNode);
                panNode.connect(this.preamp);
            } else {
                gainNode.connect(this.preamp);
            }

            source.playbackRate.value = playbackRate;
            const releaseStart = playTime + Math.max(duration, attack + 0.1);
            const tail = Math.min(7.5, Math.max(duration, attack + 0.1) + release * 3.5 + 0.4);
            const stopTime = playTime + tail;
            gainNode.gain.setTargetAtTime(0.0001, releaseStart, release * 0.55);

            source.start(playTime);
            source.stop(stopTime);

            const cleanup = () => {
                this.activeSources.delete(source);
                this.activeCleanups.delete(source);
                source.onended = null;
                try { source.disconnect(); } catch (e) {}
                try { gainNode.disconnect(); } catch (e) {}
                if (panNode) {
                    try { panNode.disconnect(); } catch (e) {}
                }
            };
            this.activeSources.add(source);
            this.activeCleanups.set(source, cleanup);
            source.onended = cleanup;
        });
    }

    private findBestSample(instrument: SamplerInstrument, targetMidi: number, targetVelocity: number = 0.7): { buffer: AudioBuffer | null, midi: number } {
        const availableMidiNotes = Array.from(instrument.buffers.keys());
        if (availableMidiNotes.length === 0) return { buffer: null, midi: targetMidi };
        const closestMidi = availableMidiNotes.reduce((prev, curr) =>
            Math.abs(curr - targetMidi) < Math.abs(prev - targetMidi) ? curr : prev
        );
        const velocityLayers = instrument.buffers.get(closestMidi);
        if (!velocityLayers || velocityLayers.length === 0) return { buffer: null, midi: closestMidi };
        const bestSample = velocityLayers.find(sample => sample.velocity >= targetVelocity) || velocityLayers[velocityLayers.length - 1];
        return { buffer: bestSample.buffer, midi: closestMidi };
    }

    private noteToMidi(note: string): number | null {
        const match = note.match(/([A-G])([#b]?)(-?d+)/);
        if (!match) return null;
        const noteName = `${match[1].toUpperCase()}${match[2]}`;
        const octave = parseInt(match[3], 10);
        const noteMap: Record<string, number> = { 'C': 0, 'C#': 1, 'DB': 1, 'D': 2, 'D#': 3, 'EB': 3, 'E': 4, 'F': 5, 'F#': 6, 'GB': 6, 'G': 7, 'G#': 8, 'AB': 8, 'A': 9, 'A#': 10, 'BB': 10, 'B': 11 };
        return 12 * (octave + 1) + (noteMap[noteName] ?? 0);
    }

    public stopAll() {
        const entries = Array.from(this.activeCleanups.entries());
        this.activeCleanups.clear();
        this.activeSources.clear();
        entries.forEach(([source, cleanup]) => {
            try {
                source.onended = null;
                source.stop();
            } catch (e) {}
            cleanup();
        });
    }

    public dispose() {
        this.stopAll();
        this.preamp.disconnect();
        this.hpf.disconnect();
        this.outputNode.disconnect();
    }
}
