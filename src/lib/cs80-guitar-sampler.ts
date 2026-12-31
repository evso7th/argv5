import type { Note } from "@/types/music";
import { dbToGain } from './guitar-loudness';
import { vault } from './audio-cache';

/**
 * @fileOverview Yamaha CS-80 Sampler V6.8 — "Smooth Release & Clean Params".
 * #ЗАЧЕМ: Устранение раздутия AudioParamTimeline и обрыва длинных мелодических хвостов CS-80.
 * #ЧТО:
 *   - В `setOutputTrim()` и `setPreampGain()` добавлен `cancelScheduledValues(now)`.
 *   - В `playSample()` релиз растягивается до `5.0s` (ПК, хвост до `7.0s`) с `tau = fadeLen / 5.0` (-43.5 dB к `stopTime`).
 * #ЭФФЕКТ: Длинное певучее затухание без щелчков и без накопления событий автоматизации.
 */

const CS80_NOTE_NAMES = ["c", "c", "d", "eb", "e", "f", "f", "g", "g", "a", "bb", "b"];

const getCS80Path = (layer: 1 | 2, midi: number) => {
    const octave = Math.floor(midi / 12) - 1;
    const name = CS80_NOTE_NAMES[midi % 12];
    const layerFolder = layer === 1 ? "norm_notes" : "long_notes";
    return `/assets/acoustic_guitar_samples/CS80/${layerFolder}/cs-80-guitar-${layer}-${midi}-${name}${octave}-vel-127.ogg`;
};

type CS80Layer = {
    norm: AudioBuffer;
    long: AudioBuffer;
};

export class CS80GuitarSampler {
    private audioContext: AudioContext;
    private destination: AudioNode;
    private buffers = new Map<number, CS80Layer>();
    public isInitialized = false;
    private isLoading = false;
    private preamp: GainNode;
    private hpf: BiquadFilterNode;
    private outputTrim: GainNode;
    private activeSources: Set<AudioBufferSourceNode> = new Set();
    private activeCleanups: Map<AudioBufferSourceNode, () => void> = new Map();

    constructor(audioContext: AudioContext, destination: AudioNode) {
        this.audioContext = audioContext;
        this.destination = destination;
        this.preamp = this.audioContext.createGain();
        this.preamp.gain.value = 0.4; 

        this.hpf = this.audioContext.createBiquadFilter();
        this.hpf.type = 'highpass';
        this.hpf.frequency.value = 150;

        this.outputTrim = this.audioContext.createGain();
        this.outputTrim.gain.value = 1.0;

        this.preamp.connect(this.hpf);
        this.hpf.connect(this.outputTrim);
        this.outputTrim.connect(this.destination);
    }

    private enforceSamplerQuota(maxAllowed = 12) {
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

    public setOutputTrim(db: number) {
        if (!isFinite(db)) return;
        const now = this.audioContext.currentTime;
        this.outputTrim.gain.cancelScheduledValues(now);
        this.outputTrim.gain.setTargetAtTime(dbToGain(db), now, 0.02);
    }

    public setPreampGain(gain: number) {
        if (!isFinite(gain)) return;
        const now = this.audioContext.currentTime;
        this.preamp.gain.cancelScheduledValues(now);
        this.preamp.gain.setTargetAtTime(gain, now, 0.02);
    }

    async init(): Promise<boolean> {
        if (this.isInitialized || this.isLoading) return true;
        this.isLoading = true;
        
        try {
            const loadSample = async (url: string) => {
                const arrayBuffer = await vault.fetch(url);
                if (!arrayBuffer) return null;
                return await this.audioContext.decodeAudioData(arrayBuffer.slice(0));
            };

            const loadPromises: Promise<void>[] = [];
            for (let midi = 36; midi <= 96; midi++) {
                loadPromises.push((async () => {
                    const norm = await loadSample(getCS80Path(1, midi));
                    const long = await loadSample(getCS80Path(2, midi));
                    if (norm && long) {
                        this.buffers.set(midi, { norm, long });
                    }
                })());
            }

            await Promise.all(loadPromises);
            this.isInitialized = true;
            this.isLoading = false;
            return true;
        } catch (error) {
            this.isLoading = false;
            return false;
        }
    }

    public schedule(notes: Note[], time: number, tempo: number = 72) {
        if (!this.isInitialized) return;
        const barDuration = (60 / tempo) * 4;

        notes.forEach(note => {
            const layer = this.buffers.get(note.midi);
            const isLong = (note.duration || 0) >= barDuration;

            if (!layer) {
                this.playClosest(note, time, isLong, tempo);
                return;
            }

            const buffer = isLong ? layer.long : layer.norm;
            this.playSample(buffer, note.midi, note.midi, time + note.time, note.velocity || 0.7, note.duration || 1.0, tempo);
        });
    }

    private playClosest(note: Note, time: number, isLong: boolean, tempo: number = 72) {
        const keys = Array.from(this.buffers.keys());
        if (keys.length === 0) return;
        const targetMidi = note.midi;
        const closestMidi = keys.reduce((prev, curr) => 
            Math.abs(curr - targetMidi) < Math.abs(prev - targetMidi) ? curr : prev
        );
        const layer = this.buffers.get(closestMidi);
        if (!layer) return;

        const buffer = isLong ? layer.long : layer.norm;
        this.playSample(buffer, closestMidi, targetMidi, time + note.time, note.velocity || 0.7, note.duration || 1.0, tempo);
    }

    private playSample(buffer: AudioBuffer, sampleMidi: number, targetMidi: number, startTime: number, velocity: number, duration: number, tempo: number = 72) {
        if (!isFinite(startTime) || !isFinite(velocity)) return;
        
        const now = this.audioContext.currentTime;
        const playTime = Math.max(startTime, now + 0.005);

        this.enforceSamplerQuota();

        const source = this.audioContext.createBufferSource();
        source.buffer = buffer;
        const gainNode = this.audioContext.createGain();

        source.connect(gainNode).connect(this.preamp);

        const pitchRate = Math.pow(2, (targetMidi - sampleMidi) / 12);
        const safeRate = isFinite(pitchRate) && pitchRate > 0 ? pitchRate : 1.0;
        source.playbackRate.value = safeRate;

        gainNode.gain.setValueAtTime(0, playTime);
        gainNode.gain.linearRampToValueAtTime(velocity, playTime + 0.01);

        const isMobile = typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
        const bufDur = isFinite(buffer.duration) && buffer.duration > 0 ? buffer.duration / safeRate : 5.0;
        const maxTotalSec = isMobile ? 5.0 : Math.max(5.0, Math.min(Math.max(bufDur, 5.0), 7.0));
        const safeDur = Math.max(0.05, isFinite(duration) ? duration : 1.0);
        const releaseStartOffset = Math.min(safeDur, Math.max(0.05, maxTotalSec - (isMobile ? 0.6 : 1.2)));
        const releaseStart = playTime + releaseStartOffset;
        const stopOffset = Math.min(maxTotalSec, releaseStartOffset + (isMobile ? 1.8 : 5.0));
        const stopTime = playTime + stopOffset;
        const fadeLen = Math.max(0.25, stopTime - releaseStart);
        const releaseTau = fadeLen / 5.0;
        gainNode.gain.setTargetAtTime(0.0001, releaseStart, releaseTau);

        source.start(playTime);
        source.stop(stopTime);

        const cleanup = () => {
            this.activeSources.delete(source);
            this.activeCleanups.delete(source);
            source.onended = null;
            try { source.disconnect(); } catch (e) {}
            try { gainNode.disconnect(); } catch (e) {}
        };
        this.activeSources.add(source);
        this.activeCleanups.set(source, cleanup);
        source.onended = cleanup;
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

    public dispose() { this.stopAll(); this.preamp.disconnect(); this.hpf.disconnect(); this.outputTrim.disconnect(); }
}
