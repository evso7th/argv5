import type { Note } from '@/types/music';
import { vault } from './audio-cache';

/**
 * @fileOverview Saxophone Sampler Player V1.0 — "Chromatic Multi-Layer Tenor & Baritone".
 * #ЧТО:
 *   - Хроматический сэмплер для реальных MTG Freesound OGG-записей саксофона (`tenor` / `baritone`).
 *   - Ленивая загрузка с дедупликацией (`loadingPromise`) через `vault.fetch()`, нулевой удар по холодному старту.
 *   - Тёплая тембровая цепь: `hpf` (`135 Hz` тенор / `120 Hz` баритон) + мягкий `lpf` (`5200 Hz` / `3600 Hz`).
 *   - Плавная тростевая огибающая (`params.attack` / `params.release`), `StereoPannerNode`, квота голосов
 *     (`8` мобильные / `16` ПК), `cancelScheduledValues(now)`, полная очистка узлов в `cleanup()`.
 * #ЗАЧЕМ: Добавить живой бархатный тенор и глубокий нуарный баритон-саксофон в Blues, Cyber Blues и Ambient.
 * #ЭФФЕКТ: Точная хроматическая интонация (без искажения питч-шифтом), живое дыхание и отсутствие утечек.
 */
export type SaxVelocitySample = {
    velocity: number;
    file: string;
};

export type SaxVoiceKind = 'tenor' | 'baritone';

const isMobileDevice = typeof navigator !== 'undefined' && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

export class SaxSamplerPlayer {
    private audioContext: AudioContext;
    private outputNode: GainNode;
    private preamp: GainNode;
    private hpf: BiquadFilterNode;
    private lpf: BiquadFilterNode;
    private kind: SaxVoiceKind;
    private sampleMap: Record<number, SaxVelocitySample[]>;
    private buffers = new Map<number, { velocity: number; buffer: AudioBuffer }[]>();
    private loadingPromise: Promise<boolean> | null = null;
    public isInitialized = false;
    private disposed = false;
    private basePreamp: number;
    private activeSources: Set<AudioBufferSourceNode> = new Set();
    private activeCleanups: Map<AudioBufferSourceNode, () => void> = new Map();

    constructor(
        audioContext: AudioContext,
        destination: AudioNode,
        kind: SaxVoiceKind,
        sampleMap: Record<number, SaxVelocitySample[]>
    ) {
        this.audioContext = audioContext;
        this.kind = kind;
        this.sampleMap = sampleMap;
        this.basePreamp = kind === 'tenor' ? 0.78 : 0.72;

        this.outputNode = this.audioContext.createGain();
        this.outputNode.gain.value = 1.0;

        this.preamp = this.audioContext.createGain();
        this.preamp.gain.value = this.basePreamp;

        this.hpf = this.audioContext.createBiquadFilter();
        this.hpf.type = 'highpass';
        this.hpf.frequency.value = kind === 'tenor' ? 135 : 120;
        this.hpf.Q.value = 0.7;

        this.lpf = this.audioContext.createBiquadFilter();
        this.lpf.type = 'lowpass';
        this.lpf.frequency.value = kind === 'tenor' ? 5200 : 3600;
        this.lpf.Q.value = 0.6;

        this.preamp.connect(this.hpf);
        this.hpf.connect(this.lpf);
        this.lpf.connect(this.outputNode);
        this.outputNode.connect(destination);
    }

    private enforceQuota() {
        const maxAllowed = isMobileDevice ? 8 : 16;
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
        if (!isFinite(gain) || this.disposed) return;
        const now = this.audioContext.currentTime;
        this.preamp.gain.cancelScheduledValues(now);
        this.preamp.gain.setTargetAtTime(Math.max(0, gain * this.basePreamp), now, 0.02);
    }

    public setVolume(volume: number) {
        if (!isFinite(volume) || this.disposed) return;
        const now = this.audioContext.currentTime;
        this.outputNode.gain.cancelScheduledValues(now);
        this.outputNode.gain.setTargetAtTime(Math.max(0, volume), now, 0.015);
    }

    public async load(): Promise<boolean> {
        if (this.isInitialized) return true;
        if (this.disposed) return false;
        if (this.loadingPromise) return this.loadingPromise;

        this.loadingPromise = (async () => {
            try {
                const entries = Object.entries(this.sampleMap);
                const nextBuffers = new Map<number, { velocity: number; buffer: AudioBuffer }[]>();
                await Promise.all(entries.flatMap(([midiStr, layers]) => {
                    const midi = Number(midiStr);
                    if (!isFinite(midi)) return [];
                    if (!nextBuffers.has(midi)) nextBuffers.set(midi, []);
                    return layers.map(async (layer) => {
                        try {
                            const arr = await vault.fetch(layer.file);
                            if (this.disposed) return;
                            const decoded = await this.audioContext.decodeAudioData(arr.slice(0));
                            if (this.disposed) return;
                            nextBuffers.get(midi)!.push({ velocity: layer.velocity, buffer: decoded });
                        } catch (e) {}
                    });
                }));
                if (this.disposed) return false;
                for (const [midi, list] of nextBuffers.entries()) {
                    if (list.length === 0) nextBuffers.delete(midi);
                    else list.sort((a, b) => a.velocity - b.velocity);
                }
                if (nextBuffers.size === 0) return false;
                this.buffers = nextBuffers;
                this.isInitialized = true;
                return true;
            } catch (e) {
                return false;
            } finally {
                this.loadingPromise = null;
            }
        })();

        return this.loadingPromise;
    }

    private findClosestSample(targetMidi: number, targetVelocity: number): { buffer: AudioBuffer | null; midi: number } {
        const available = Array.from(this.buffers.keys());
        if (available.length === 0) return { buffer: null, midi: targetMidi };
        const closest = available.reduce((prev, curr) =>
            Math.abs(curr - targetMidi) < Math.abs(prev - targetMidi) ? curr : prev
        );
        const layers = this.buffers.get(closest);
        if (!layers || layers.length === 0) return { buffer: null, midi: closest };
        const chosen = layers.find(l => l.velocity >= targetVelocity) || layers[layers.length - 1];
        return { buffer: chosen.buffer, midi: closest };
    }

    public schedule(notes: (Note & { params?: any })[], barStartTime: number, _tempo?: number) {
        if (this.disposed) return;
        if (!this.isInitialized) {
            void this.load();
            return;
        }
        const now = this.audioContext.currentTime;

        notes.forEach(note => {
            const rawStart = barStartTime + note.time;
            if (rawStart + 0.08 < now) return;
            const playTime = Math.max(rawStart, now + 0.005);

            const targetMidi = note.midi;
            const velocity = Math.max(0.05, Math.min(1.0, note.velocity ?? 0.72));
            const duration = Math.max(0.18, note.duration || 0.9);
            if (!isFinite(targetMidi) || !isFinite(velocity) || !isFinite(duration)) return;

            const { buffer, midi: sampleMidi } = this.findClosestSample(targetMidi, velocity);
            if (!buffer) return;

            const playbackRate = Math.pow(2, (targetMidi - sampleMidi) / 12);
            if (!isFinite(playbackRate) || playbackRate <= 0.25 || playbackRate > 4) return;

            this.enforceQuota();

            const source = this.audioContext.createBufferSource();
            source.buffer = buffer;
            source.playbackRate.value = playbackRate;

            const gainNode = this.audioContext.createGain();
            let panNode: StereoPannerNode | null = null;

            const rawAttack = Number(note.params?.attack);
            const defaultAttack = this.kind === 'tenor' ? 0.055 : 0.075;
            const attack = isFinite(rawAttack) ? Math.max(0.02, Math.min(0.45, rawAttack)) : defaultAttack;
            const rawRelease = Number(note.params?.release);
            const defaultRelease = this.kind === 'tenor' ? 0.55 : 0.65;
            const release = isFinite(rawRelease) ? Math.max(0.20, Math.min(2.0, rawRelease)) : defaultRelease;

            gainNode.gain.setValueAtTime(0.0001, playTime);
            gainNode.gain.linearRampToValueAtTime(velocity, playTime + attack);

            source.connect(gainNode);
            if (typeof note.pan === 'number' && isFinite(note.pan) && this.audioContext.createStereoPanner) {
                panNode = this.audioContext.createStereoPanner();
                panNode.pan.setValueAtTime(Math.max(-1, Math.min(1, note.pan)), playTime);
                gainNode.connect(panNode);
                panNode.connect(this.preamp);
            } else {
                gainNode.connect(this.preamp);
            }

            const releaseStart = playTime + Math.max(duration * 0.85, attack + 0.08);
            const tail = Math.min(6.0, Math.max(duration * 0.85, attack + 0.08) + release * 3.8 + 0.2);
            const stopTime = playTime + tail;
            gainNode.gain.setTargetAtTime(0.0001, releaseStart, release * 0.5);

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
        this.disposed = true;
        this.stopAll();
        try { this.preamp.disconnect(); } catch (e) {}
        try { this.hpf.disconnect(); } catch (e) {}
        try { this.lpf.disconnect(); } catch (e) {}
        try { this.outputNode.disconnect(); } catch (e) {}
        this.buffers.clear();
    }
}
