/**
 * @fileOverview Audio Engine Context V105.4 — "Full Unmount Cleanup & Visibility GC".
 * #ЗАЧЕМ: За 40+ минут работы в фоне и при перемонтировании накапливались неочищенные менеджеры,
 *         таймеры и события автоматизации EQ, ухудшая отклик и звук.
 * #ЧТО:
 *   - Сохранена изоляция планировщика `try/catch` и безопасный `safeTempo` (`20..300 BPM`).
 *   - В `setEQGainCallback` добавлен `cancelScheduledValues(now)`.
 *   - В цикл сборки мусора добавлен обработчик `visibilitychange` для немедленного `collectExpiredVoices()`
 *     при возвращении вкладки из фона.
 *   - Подключён `registerMasterpiece()` + `saveMasterpiecesOnlyToDnaCache()`: каждый лайк
 *     мгновенно кэшируется в IndexedDB и отправляется в воркер без перезагрузки.
 *   - В unmount-очистке вызывается `.dispose()` на всех 13 менеджерах/сэмплерах, останавливаются
 *     `previewTimeoutRef`, `previewInstrumentRef`, `mediaRecorderRef` и отключаются все шинные узлы.
 *   - Дефолтные лимиты голосов сохранены: `256` (ПК) / `64` (мобильные).
 * #ЭФФЕКТ: Чистое освобождение ресурсов при длительных сессиях и переходах без деградации звука.
 */
'use client';

import React, { createContext, useContext, useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { useToast } from "@/hooks/use-toast";
import type { WorkerSettings, InstrumentPart, BassTechnique, TextureSettings, InstrumentHints } from '@/types/music';
import { DrumMachine } from '@/lib/drum-machine';
import { AccompanimentSynthManagerV2 } from '@/lib/accompaniment-synth-manager-v2';
import { MelodySynthManagerV2 } from '@/lib/melody-synth-manager-v2';
import { HarmonySynthManager } from '@/lib/harmony-synth-manager';
import { PianoAccompanimentManager } from '@/lib/piano-accompaniment-manager';
import { SparklePlayer } from '@/lib/sparkle-player';
import { SfxSynthManager } from '@/lib/sfx-synth-manager';
import { BlackGuitarSampler } from '@/lib/black-guitar-sampler';
import { TelecasterGuitarSampler } from '@/lib/telecaster-guitar-sampler';
import { DarkTelecasterSampler } from '@/lib/dark-telecaster-sampler';
import { CS80GuitarSampler } from '@/lib/cs80-guitar-sampler';
import { GUITAR_LOUDNESS_TRIM_DB } from '@/lib/guitar-loudness';
import { loadDnaCache, saveDnaCache, saveMasterpiecesOnlyToDnaCache, appendMasterpieceToDnaCache } from '@/lib/dna-cache';
import { resolveGeneticsFlags } from '@/lib/genetics-config';
import { BroadcastEngine } from '@/lib/broadcast-engine';
import { backgroundMediaService } from '@/lib/background-media-service';
import { 
    buildMultiInstrument, 
    type InstrumentAPI, 
    setGlobalVoiceLimit, 
    globalAllNotesOff, 
    collectExpiredVoices,
    globalPurge
} from '@/lib/instrument-factory';
import type { FractalEvent } from '@/types/fractal';
import { collection, getDocs, query } from 'firebase/firestore';
import { useFirestore } from '@/firebase/provider';
import { V1_TO_V2_PRESET_MAP } from '@/lib/presets-v2';
import { BASS_PRESETS } from '@/lib/bass-presets';
import { MIXER_SETTINGS, getChannelBusGain } from '@/lib/mixer-settings';

const VOICE_LIMIT_KEY = 'AuraGroove_VoiceLimit';
const isMobile = typeof navigator !== 'undefined' && (
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
);

interface AudioEngineContextType {
  isInitialized: boolean;
  isInitializing: boolean;
  isPlaying: boolean;
  isRecording: boolean;
  isBroadcastActive: boolean;
  isPreviewPlaying: boolean;
  isPreviewLooping: boolean;
  backgroundLoadInProgress: boolean;
  backgroundLoadComplete: boolean;
  availableCompositions: { id: string; count: number; genres: string[]; moods: string[] }[];
  currentBar: number;
  totalBars: number;
  currentTrackName: string;
  tension: number;
  dnaSourcePreference: 'cache' | 'network';
  setDnaSourcePreference: (pref: 'cache' | 'network') => void;
  initialize: () => Promise<boolean>;
  setIsPlaying: (playing: boolean) => void;
  updateSettings: (settings: Partial<WorkerSettings>) => void;
  refreshCloudAxioms: () => Promise<void>;
  syncDna: () => Promise<void>;
  registerMasterpiece: (mp: any) => void;
  resetWorker: () => void;
  setVolume: (part: string, volume: number) => void;
  setInstrument: (part: 'bass' | 'melody' | 'accompaniment' | 'harmony' | 'pianoAccompaniment', name: any) => void;
  setBassTechnique: (technique: BassTechnique) => void;
  setTextureSettings: (settings: Omit<TextureSettings, 'pads' | 'sfx'>) => void;
  setEQGain: (bandIndex: number, gain: number) => void;
  setCalibrationGain: (key: string, value: number) => void;
  calibrationGains: Record<string, number>;
  voiceLimit: number;
  setVoiceLimit: (limit: number) => void;
  startMasterFadeOut: (durationInSeconds: number) => void;
  cancelMasterFadeOut: () => void;
  startRecording: (prefix?: string) => void;
  stopRecording: () => void;
  toggleBroadcast: () => void;
  triggerVinyl: () => void;
  getWorker: () => Worker | null;
  playRawEvents: (events: FractalEvent[], instrumentHints?: InstrumentHints, tempo?: number) => void;
  stopAllSounds: () => void;
  startPreview: (preset: any, type: string, loop: boolean) => Promise<void>;
  stopPreview: () => void;
  updatePreviewPreset: (preset: any) => void;
  togglePreviewLoop: () => void;
  applyFullMix: () => void;
}

const AudioEngineContext = createContext<AudioEngineContextType | null>(null);

export const useAudioEngine = () => {
  const context = useContext(AudioEngineContext);
  if (!context) throw new Error('useAudioEngine must be used within an AudioEngineProvider');
  return context;
};

export const AudioEngineProvider = ({ children }: { children: React.ReactNode }) => {
  const db = useFirestore();
  const { toast } = useToast();

  const [isInitialized, setIsInitialized] = useState(false);
  const isInitializedRef = useRef(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const isPlayingRef = useRef(false); 
  const [isPlaying, setIsPlayingState] = useState(false);
  
  const [isRecording, setIsRecordingState] = useState(false);
  const [isBroadcastActive, setIsBroadcastActive] = useState(false);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [isPreviewLooping, setIsPreviewLooping] = useState(false);
  const [availableCompositions, setAvailableCompositions] = useState<{ id: string; count: number; genres: string[]; moods: string[] }[]>([]);
  const [backgroundLoadInProgress, setBackgroundLoadInProgress] = useState(false);
  const [backgroundLoadComplete, setBackgroundLoadComplete] = useState(false);
  const [tension, setTension] = useState(0.5);

  const voiceLimitRef = useRef(isMobile ? 64 : 256);
  const [voiceLimit, setVoiceLimitState] = useState<number>(isMobile ? 64 : 256);
  
  const [dnaSourcePreference, setDnaSourcePreference] = useState<'cache' | 'network'>('cache');
  const [currentBar, setCurrentBar] = useState(0);
  const [totalBars, setTotalBars] = useState(144);
  const [currentTrackName, setCurrentTrackName] = useState('Generative Suite');

  const initializationInFlightRef = useRef(false);
  const workerRef = useRef<Worker | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const settingsRef = useRef<WorkerSettings | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  
  const drumMachineRef = useRef<DrumMachine | null>(null);
  const foundryDrumMachineRef = useRef<DrumMachine | null>(null); 
  const foundryDrumsGainNodeRef = useRef<GainNode | null>(null);

  const accompanimentManagerV2Ref = useRef<AccompanimentSynthManagerV2 | null>(null);
  const melodyManagerV2Ref = useRef<MelodySynthManagerV2 | null>(null);
  const bassManagerV2Ref = useRef<MelodySynthManagerV2 | null>(null);
  const harmonyManagerRef = useRef<HarmonySynthManager | null>(null);
  const pianoAccompanimentManagerRef = useRef<PianoAccompanimentManager | null>(null);
  const sparklePlayerRef = useRef<SparklePlayer | null>(null);
  const sfxSynthManagerRef = useRef<SfxSynthManager | null>(null);
  const blackGuitarSamplerRef = useRef<BlackGuitarSampler | null>(null);
  const telecasterSamplerRef = useRef<TelecasterGuitarSampler | null>(null);
  const darkTelecasterSamplerRef = useRef<DarkTelecasterSampler | null>(null);
  const iCs80SamplerRef = useRef<CS80GuitarSampler | null>(null);
  
  const masterGainNodeRef = useRef<GainNode | null>(null);
  const samplersMasterGainRef = useRef<GainNode | null>(null);
  const speakerGainNodeRef = useRef<GainNode | null>(null);
  const broadcastEngineRef = useRef<BroadcastEngine | null>(null);
  const masterLimiterRef = useRef<DynamicsCompressorNode | null>(null);

  const gainNodesRef = useRef<Record<string, GainNode | null>>({
    bass: null, melody: null, accompaniment: null, sfx: null, drums: null, sparkles: null, pianoAccompaniment: null, harmony: null
  });
  const eqNodesRef = useRef<BiquadFilterNode[]>([]);
  const nextBarTimeRef = useRef<number>(0);
  const previewInstrumentRef = useRef<InstrumentAPI | null>(null);
  const previewTimeoutRef = useRef<any>(null);
  const applyMixTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loopingRef = useRef(false);

  const [calibrationGains, setCalibrationGains] = useState<Record<string, number>>({ 
      master: MIXER_SETTINGS.samplerDefaults.master, 
      acoustic: MIXER_SETTINGS.samplerDefaults.acoustic, 
      electric: MIXER_SETTINGS.samplerDefaults.electric, 
      piano: MIXER_SETTINGS.samplerDefaults.piano, 
      orchestral: MIXER_SETTINGS.samplerDefaults.orchestral, 
      chords: MIXER_SETTINGS.samplerDefaults.chords, 
      bass: MIXER_SETTINGS.samplerDefaults.bass, 
      cs80: MIXER_SETTINGS.samplerDefaults.cs80 
  });

  const calibrationGainsRef = useRef(calibrationGains);
  useEffect(() => {
    calibrationGainsRef.current = calibrationGains;
  }, [calibrationGains]);

  const stopAllSounds = useCallback(() => {
    globalAllNotesOff();
    
    const managers = [
        melodyManagerV2Ref.current, 
        bassManagerV2Ref.current, 
        accompanimentManagerV2Ref.current, 
        harmonyManagerRef.current, 
        pianoAccompanimentManagerRef.current,
        sfxSynthManagerRef.current,
        sparklePlayerRef.current,
        drumMachineRef.current,
        foundryDrumMachineRef.current,
        blackGuitarSamplerRef.current,
        telecasterSamplerRef.current,
        darkTelecasterSamplerRef.current,
        iCs80SamplerRef.current
    ];

    for (let i = 0; i < managers.length; i++) {
        const manager = managers[i];
        try {
            if (manager && (manager as any).stop) (manager as any).stop();
            if (manager && (manager as any).allNotesOff) (manager as any).allNotesOff();
            if (manager && (manager as any).stopAll) (manager as any).stopAll();
        } catch (e) {}
    }

    globalPurge(); 
  }, []);

  const triggerVinyl = useCallback(() => {
      if (sfxSynthManagerRef.current && audioContextRef.current) {
          sfxSynthManagerRef.current.triggerManual('vinyl', audioContextRef.current.currentTime + 0.1, 0.4);
      }
  }, []);

  const triggerStreamPulse = useCallback(() => {
      const ctx = audioContextRef.current;
      if (!ctx || !masterGainNodeRef.current) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const pulseGain = ctx.createGain();
      osc.frequency.value = 440;
      pulseGain.gain.value = 0;
      osc.connect(pulseGain).connect(masterGainNodeRef.current);
      pulseGain.gain.setValueAtTime(0, now);
      pulseGain.gain.linearRampToValueAtTime(0.01, now + 0.01); 
      pulseGain.gain.linearRampToValueAtTime(0, now + 0.2);
      osc.onended = () => {
          osc.onended = null;
          try {
              osc.disconnect();
              pulseGain.disconnect();
          } catch (e) {}
      };
      osc.start(now);
      osc.stop(now + 0.25);
  }, []);

  const applyCalibration = useCallback((gains: Record<string, number>) => {
      if (!audioContextRef.current) return;
      const now = audioContextRef.current.currentTime;
      const m = gains.master ?? MIXER_SETTINGS.samplerDefaults.master;
      
      if (masterGainNodeRef.current) {
          masterGainNodeRef.current.gain.cancelScheduledValues(now);
          masterGainNodeRef.current.gain.setTargetAtTime(m, now, 0.05);
      }
      
      const defaults = MIXER_SETTINGS.samplerDefaults;
      const src = MIXER_SETTINGS.sources;
      const scaleOf = (val: number | undefined, def: number) =>
          def > 0 && isFinite(val as number) && (val as number) > 0 ? (val as number) / def : 1.0;

      const electricScale = scaleOf(gains.electric, defaults.electric);
      const acousticScale = scaleOf(gains.acoustic, defaults.acoustic);
      const pianoScale = scaleOf(gains.piano, defaults.piano);
      const bassScale = scaleOf(gains.bass, defaults.bass);
      const cs80Scale = scaleOf(gains.cs80, defaults.cs80);
      const orchestralScale = scaleOf(gains.orchestral, defaults.orchestral);
      const chordsScale = scaleOf(gains.chords, defaults.chords);

      blackGuitarSamplerRef.current?.setPreampGain(src.blackAcoustic * acousticScale);
      telecasterSamplerRef.current?.setPreampGain(src.telecaster * electricScale);
      darkTelecasterSamplerRef.current?.setPreampGain(src.darkTelecaster * electricScale);
      iCs80SamplerRef.current?.setPreampGain(src.cs80 * cs80Scale);

      melodyManagerV2Ref.current?.setPreampGain(src.melodySynth * electricScale);
      accompanimentManagerV2Ref.current?.setPreampGain(src.accompaniment * pianoScale);
      bassManagerV2Ref.current?.setPreampGain(src.bass * bassScale);

      pianoAccompanimentManagerRef.current?.setVolume(src.pianoAccompaniment * pianoScale);

      harmonyManagerRef.current?.setPreampGains(
          src.orchestral * orchestralScale,
          src.chords * chordsScale
      );
  }, []);

  const setCalibrationGain = useCallback((key: string, val: number) => {
      setCalibrationGains(prev => {
          const next = { ...prev, [key]: val };
          localStorage.setItem('AuraGroove_Calibration', JSON.stringify({ ...next, _v: MIXER_SETTINGS.configVersion }));
          applyCalibration(next);
          return next;
      });
  }, [applyCalibration]);

  const setVolumeCallback = useCallback((part: string, volume: number) => {
    if (!isFinite(volume)) return;
    if (part === 'master') {
        setCalibrationGain('master', volume);
        return;
    }
    
    const activeGenre = settingsRef.current?.genre;
    const now = audioContextRef.current?.currentTime || 0;
    const gainNode = gainNodesRef.current[part];
    if (gainNode && audioContextRef.current) {
        const targetGain = getChannelBusGain(part, volume, activeGenre);
        gainNode.gain.cancelScheduledValues(now);
        gainNode.gain.setTargetAtTime(targetGain, now, 0.015);
    }

    if (part === 'drums' && foundryDrumsGainNodeRef.current && audioContextRef.current) {
        const targetDrumGain = getChannelBusGain('drums', volume, activeGenre) * 0.57;
        foundryDrumsGainNodeRef.current.gain.cancelScheduledValues(now);
        foundryDrumsGainNodeRef.current.gain.setTargetAtTime(targetDrumGain, now, 0.015);
    }
  }, [setCalibrationGain]);

  const setEQGainCallback = useCallback((idx: number, val: number) => {
    if (eqNodesRef.current[idx] && audioContextRef.current) {
      const now = audioContextRef.current.currentTime;
      eqNodesRef.current[idx].gain.cancelScheduledValues(now);
      eqNodesRef.current[idx].gain.setTargetAtTime(val, now, 0.02);
    }
  }, []);

  const scheduleEvents = useCallback((events: FractalEvent[], barStartTime: number, tempo: number, barCount: number, totalBars: number, instrumentHints?: InstrumentHints) => {
    if (!Array.isArray(events) || !masterGainNodeRef.current || !audioContextRef.current) return;
    
    const ctx = audioContextRef.current;
    const safeTempo = isFinite(tempo) && tempo > 0 ? Math.max(20, Math.min(300, tempo)) : 75;
    const targetMasterGain = calibrationGainsRef.current.master;
    const barDuration = (60 / safeTempo) * 4;

    if (barCount === 0) {
        masterGainNodeRef.current.gain.cancelScheduledValues(barStartTime);
        masterGainNodeRef.current.gain.setValueAtTime(0, barStartTime);
        masterGainNodeRef.current.gain.linearRampToValueAtTime(targetMasterGain, barStartTime + (6 * barDuration));
    } else if (barCount === totalBars - 2) {
        masterGainNodeRef.current.gain.cancelScheduledValues(barStartTime);
        masterGainNodeRef.current.gain.setValueAtTime(targetMasterGain, barStartTime);
        masterGainNodeRef.current.gain.linearRampToValueAtTime(0.0001, barStartTime + (2 * barDuration));
    }

    const kickHitTimes: number[] = [];
    for (let i = 0; i < events.length; i++) {
        const event = events[i];
        const et = Array.isArray(event.type) ? event.type[0] : event.type;
        if (String(et).toLowerCase().includes('kick')) {
            const beatDuration = 60 / safeTempo;
            kickHitTimes.push(barStartTime + (event.time * beatDuration));
        }
    }

    if (kickHitTimes.length > 0 && gainNodesRef.current.bass && settingsRef.current) {
        const now = ctx.currentTime;
        const bassGain = gainNodesRef.current.bass.gain;
        const userVol = settingsRef.current.instrumentSettings.bass.volume ?? 0.5;
        const baseVol = getChannelBusGain('bass', userVol, settingsRef.current.genre);

        // Cancel once per bar instead of per kick so earlier kicks in the bar are not erased
        bassGain.cancelScheduledValues(Math.max(barStartTime, now));
        kickHitTimes.sort((a, b) => a - b);
        for (const hitTime of kickHitTimes) {
            const safeHitTime = Math.max(hitTime, now);
            bassGain.setTargetAtTime(baseVol * 0.7, safeHitTime, 0.015);
            bassGain.setTargetAtTime(baseVol, safeHitTime + 0.08, 0.05);
        }
    }

    const isFoundry = settingsRef.current?.genre === 'foundry';
    try {
        if (isFoundry && foundryDrumMachineRef.current) foundryDrumMachineRef.current.schedule(events, barStartTime, safeTempo);
        else if (drumMachineRef.current) drumMachineRef.current.schedule(events, barStartTime, safeTempo);
    } catch (e) { console.error('[AudioEngine] drums schedule failed:', e); }

    try { if (bassManagerV2Ref.current) bassManagerV2Ref.current.schedule(events, barStartTime, safeTempo, instrumentHints?.bass, barCount); }
    catch (e) { console.error('[AudioEngine] bass schedule failed:', e); }

    try { if (accompanimentManagerV2Ref.current) accompanimentManagerV2Ref.current.schedule(events, barStartTime, safeTempo, barCount, instrumentHints?.accompaniment); }
    catch (e) { console.error('[AudioEngine] accompaniment schedule failed:', e); }

    try { if (melodyManagerV2Ref.current) melodyManagerV2Ref.current.schedule(events, barStartTime, safeTempo, instrumentHints?.melody, barCount); }
    catch (e) { console.error('[AudioEngine] melody schedule failed:', e); }

    try { if (harmonyManagerRef.current) harmonyManagerRef.current.schedule(events, barStartTime, safeTempo, instrumentHints?.harmony as any, barCount); }
    catch (e) { console.error('[AudioEngine] harmony schedule failed:', e); }

    try {
        if (pianoAccompanimentManagerRef.current) { 
            pianoAccompanimentManagerRef.current.setInstrumentType(instrumentHints?.pianoAccompaniment === 'piano' ? 'acoustic' : 'rhodes', instrumentHints?.pianoAccompaniment); 
            pianoAccompanimentManagerRef.current.schedule(events, barStartTime, safeTempo, barCount); 
        }
    } catch (e) { console.error('[AudioEngine] piano schedule failed:', e); }

    try {
        if (sparklePlayerRef.current) {
            for (let i = 0; i < events.length; i++) {
                if (events[i].type === 'sparkles') sparklePlayerRef.current.playRandomSparkle(barStartTime + (events[i].time * (60 / safeTempo))); 
            }
        }
    } catch (e) { console.error('[AudioEngine] sparkles schedule failed:', e); }

    try { if (sfxSynthManagerRef.current) sfxSynthManagerRef.current.trigger(events, barStartTime, safeTempo); }
    catch (e) { console.error('[AudioEngine] sfx schedule failed:', e); }
  }, []);

  const applyAxiomsToEngine = useCallback((rawAxioms: any[]) => {
    workerRef.current?.postMessage({ command: 'update_cloud_axioms', data: rawAxioms });
    const compMeta: Record<string, { count: number, genres: Set<string>, moods: Set<string> }> = {};
    rawAxioms.forEach(data => {
        const compId = data.compositionId;
        if (compId) {
            if (!compMeta[compId]) compMeta[compId] = { count: 0, genres: new Set(), moods: new Set() };
            compMeta[compId].count++;
            (Array.isArray(data.genre) ? data.genre : [data.genre]).forEach((g: string) => compMeta[compId].genres.add(g));
            (Array.isArray(data.mood) ? data.mood : [data.mood]).forEach((m: string) => compMeta[compId].moods.add(m));
        }
    });
    setAvailableCompositions(Object.entries(compMeta).map(([id, info]) => ({ id, count: info.count, genres: Array.from(info.genres), moods: Array.from(info.moods) })).sort((a,b) => a.id.localeCompare(b.id)));
  }, []);

  const refreshCloudAxioms = useCallback(async () => {
    if (!db) return;
    try {
      const [axSnap, mpSnap] = await Promise.all([
        getDocs(query(collection(db, 'heritage_axioms'))),
        getDocs(query(collection(db, 'masterpieces'))).catch(() => null),
      ]);
      const rawAxioms = axSnap.docs.map(d => ({ ...d.data(), id: d.id }));
      const rawMasterpieces = mpSnap ? mpSnap.docs.map(d => ({ ...d.data(), id: d.id })) : [];
      if (rawAxioms.length > 0) {
          applyAxiomsToEngine(rawAxioms);
          void saveDnaCache(rawAxioms, rawMasterpieces, Date.now());
      } else if (rawMasterpieces.length > 0) {
          void saveMasterpiecesOnlyToDnaCache(rawMasterpieces, Date.now());
      }
      workerRef.current?.postMessage({ command: 'update_masterpieces', data: rawMasterpieces });
      workerRef.current?.postMessage({ command: 'update_genetics_flags', data: resolveGeneticsFlags() });
    } catch (e) {}
  }, [db, applyAxiomsToEngine]);

  const registerMasterpiece = useCallback((mp: any) => {
    if (!mp) return;
    void appendMasterpieceToDnaCache(mp, Date.now()).then((updated) => {
      if (updated.length > 0) {
        workerRef.current?.postMessage({ command: 'update_masterpieces', data: updated });
      }
    });
  }, []);

  const loadDnaFromCache = useCallback(async (): Promise<boolean> => {
    const cache = await loadDnaCache();
    workerRef.current?.postMessage({ command: 'update_genetics_flags', data: resolveGeneticsFlags() });
    if (cache.masterpieces && cache.masterpieces.length > 0) {
      workerRef.current?.postMessage({ command: 'update_masterpieces', data: cache.masterpieces });
    }
    if (cache.axioms && cache.axioms.length > 0) {
      applyAxiomsToEngine(cache.axioms);
      return true;
    }
    return false;
  }, [applyAxiomsToEngine]);

  const applyFullMix = useCallback(() => {
    if (!isInitialized || !settingsRef.current) return;
    const s = settingsRef.current;
    
    setVolumeCallback('master', calibrationGains.master);
    setVolumeCallback('bass', s.instrumentSettings.bass.volume);
    setVolumeCallback('melody', s.instrumentSettings.melody.volume);
    setVolumeCallback('accompaniment', s.instrumentSettings.accompaniment.volume);
    setVolumeCallback('pianoAccompaniment', s.instrumentSettings.pianoAccompaniment.volume);
    setVolumeCallback('harmony', s.instrumentSettings.harmony.volume);
    setVolumeCallback('sparkles', s.textureSettings.sparkles.enabled ? s.textureSettings.sparkles.volume : 0);
    setVolumeCallback('sfx', s.textureSettings.sfx.enabled ? s.textureSettings.sfx.volume : 0);
    setVolumeCallback('drums', s.drumSettings.enabled ? s.drumSettings.volume : 0);
  }, [isInitialized, setVolumeCallback, calibrationGains]);

  const initialize = useCallback(async () => {
    if (isInitializedRef.current || initializationInFlightRef.current) return true;
    if (audioContextRef.current && audioContextRef.current.state === 'closed') audioContextRef.current = null;

    initializationInFlightRef.current = true; setIsInitializing(true);
    try {
        const AudioCtx = (typeof window !== 'undefined') ? (window.AudioContext || (window as any).webkitAudioContext) : null;
        if (!AudioCtx) throw new Error("No AudioContext support");
        
        if (!audioContextRef.current) audioContextRef.current = new AudioCtx({ latencyHint: 'playback' });
        const context = audioContextRef.current!; 
        if (context.state === 'suspended') await context.resume();

        context.onstatechange = () => {
            if ((context.state === 'suspended' || (context.state as string) === 'interrupted') && isPlayingRef.current) {
                context.resume().catch(() => {});
            }
        };

        // Step 8 (Option A): keep full instrument-factory synthesis on mobile (no degraded mobile-instrument-factory).

        setGlobalVoiceLimit(voiceLimitRef.current);
        masterGainNodeRef.current = context.createGain(); 
        samplersMasterGainRef.current = context.createGain(); 
        speakerGainNodeRef.current = context.createGain();
        speakerGainNodeRef.current.gain.value = 1.0; 

        const masterHPF = context.createBiquadFilter();
        masterHPF.type = 'highpass'; masterHPF.frequency.value = 35; masterHPF.Q.value = 0.707;
        
        const eqFrequencies = [60, 125, 250, 500, 1000, 2000, 4000];
        const eqNodes: BiquadFilterNode[] = [];
        let lastNode: AudioNode = samplersMasterGainRef.current;
        
        eqFrequencies.forEach((freq, i) => {
            const filter = context.createBiquadFilter();
            filter.type = (i === 0) ? 'lowshelf' : (i === eqFrequencies.length - 1 ? 'highshelf' : 'peaking');
            filter.frequency.value = freq;
            filter.gain.value = 0; 
            lastNode.connect(filter);
            lastNode = filter;
            eqNodes.push(filter);
        });
        eqNodesRef.current = eqNodes;

        lastNode.connect(masterGainNodeRef.current); 
        masterGainNodeRef.current.connect(masterHPF);

        const masterLimiter = context.createDynamicsCompressor();
        masterLimiter.threshold.value = -3; masterLimiter.knee.value = 6; masterLimiter.ratio.value = 12;
        masterLimiter.attack.value = 0.005; masterLimiter.release.value = 0.18;
        masterLimiterRef.current = masterLimiter;

        masterHPF.connect(masterLimiter);
        
        masterLimiter.connect(speakerGainNodeRef.current); 
        speakerGainNodeRef.current.connect(context.destination);
        
        const recDest = context.createMediaStreamDestination(); 
        masterLimiter.connect(recDest);
        recDestRef.current = recDest;
        broadcastEngineRef.current = new BroadcastEngine(context, recDest.stream);

        foundryDrumsGainNodeRef.current = context.createGain();
        foundryDrumsGainNodeRef.current.gain.value = 0.5 * 0.65 * 0.57; 
        foundryDrumsGainNodeRef.current.connect(masterGainNodeRef.current!);

        ['bass', 'melody', 'accompaniment', 'drums', 'sparkles', 'sfx', 'harmony', 'pianoAccompaniment'].forEach(p => {
            gainNodesRef.current[p] = context.createGain(); 
            gainNodesRef.current[p]!.connect(['melody', 'harmony'].includes(p) ? samplersMasterGainRef.current! : masterGainNodeRef.current!); 
        });

        drumMachineRef.current = new DrumMachine(context, gainNodesRef.current.drums!);
        foundryDrumMachineRef.current = new DrumMachine(context, foundryDrumsGainNodeRef.current!);
        blackGuitarSamplerRef.current = new BlackGuitarSampler(context, gainNodesRef.current.melody);
        telecasterSamplerRef.current = new TelecasterGuitarSampler(context, gainNodesRef.current.melody);
        darkTelecasterSamplerRef.current = new DarkTelecasterSampler(context, gainNodesRef.current.melody);
        iCs80SamplerRef.current = new CS80GuitarSampler(context, gainNodesRef.current.melody);
        accompanimentManagerV2Ref.current = new AccompanimentSynthManagerV2(context, gainNodesRef.current.accompaniment, telecasterSamplerRef.current!, blackGuitarSamplerRef.current!);
        melodyManagerV2Ref.current = new MelodySynthManagerV2(context, gainNodesRef.current.melody, telecasterSamplerRef.current!, blackGuitarSamplerRef.current!, darkTelecasterSamplerRef.current!, iCs80SamplerRef.current!, 'melody');
        bassManagerV2Ref.current = new MelodySynthManagerV2(context, gainNodesRef.current.bass, telecasterSamplerRef.current!, blackGuitarSamplerRef.current!, darkTelecasterSamplerRef.current!, iCs80SamplerRef.current!, 'bass');
        harmonyManagerRef.current = new HarmonySynthManager(context, gainNodesRef.current.harmony);
        pianoAccompanimentManagerRef.current = new PianoAccompanimentManager(context, gainNodesRef.current.pianoAccompaniment);
        sparklePlayerRef.current = new SparklePlayer(context, gainNodesRef.current.sparkles!, isMobile ? 16 : 32);
        sfxSynthManagerRef.current = new SfxSynthManager(context, gainNodesRef.current.sfx!);

        blackGuitarSamplerRef.current.setOutputTrim(GUITAR_LOUDNESS_TRIM_DB.blackAcoustic);
        telecasterSamplerRef.current.setOutputTrim(GUITAR_LOUDNESS_TRIM_DB.telecaster);
        darkTelecasterSamplerRef.current.setOutputTrim(GUITAR_LOUDNESS_TRIM_DB.darkTelecaster);
        iCs80SamplerRef.current.setOutputTrim(GUITAR_LOUDNESS_TRIM_DB.cs80);

        const initPromises = [
            drumMachineRef.current.init(true).then(() => foundryDrumMachineRef.current!.init(true)),
            blackGuitarSamplerRef.current.init(true),
            telecasterSamplerRef.current.init().then(() => darkTelecasterSamplerRef.current!.init()),
            iCs80SamplerRef.current.init(),
            accompanimentManagerV2Ref.current.init(), melodyManagerV2Ref.current.init(), bassManagerV2Ref.current.init(),
            harmonyManagerRef.current.init(true), pianoAccompanimentManagerRef.current.init(), sparklePlayerRef.current.init(isMobile ? 6 : 10),
            sfxSynthManagerRef.current.init(isMobile ? 4 : 8)
        ];

        await Promise.all(initPromises);

        if (workerRef.current) {
            workerRef.current.terminate();
            workerRef.current = null;
        }
        workerRef.current = new Worker(new URL('@/app/ambient.worker.ts', import.meta.url), { type: 'module' });
        workerRef.current.onmessage = (e) => {
            const { type, payload } = e.data;
            if (type === 'SCORE_READY' && payload) {
                if (!isPlayingRef.current) return;
                const ctx = audioContextRef.current!;
                setCurrentBar(payload.barCount);
                setTotalBars(prev => (prev === payload.totalBars ? prev : payload.totalBars));
                if (payload.trackName) setCurrentTrackName(prev => (prev === payload.trackName ? prev : payload.trackName));
                if (isFinite(payload.tension)) setTension(prev => (Math.abs(prev - payload.tension) > 0.01 ? payload.tension : prev));
                let scheduleTime = nextBarTimeRef.current;
                const now = ctx.currentTime;
                const tempo = payload.actualBpm || 75;
                const isBackground = typeof document !== 'undefined' && document.hidden;

                const lookahead = isMobile ? 0.85 : (isBackground ? 1.2 : 0.55);
                const reanchorGap = isMobile ? 0.35 : (isBackground ? 0.6 : 0.2);

                if (payload.barCount === 0) {
                    scheduleTime = now + lookahead;
                } else if (scheduleTime < now + 0.04) {
                    // Мягкое выравнивание без многосекундных скачков тишины
                    scheduleTime = now + reanchorGap;
                }
                scheduleEvents(payload.events, scheduleTime, tempo, payload.barCount, payload.totalBars, payload.instrumentHints);
                nextBarTimeRef.current = scheduleTime + payload.barDuration;
            } else if (type === 'SUITE_TRANSITION') { 
                const isDeep = e.data.payload?.isDeepClean;
                stopAllSounds(); 
                if (isDeep) globalPurge(); 
                triggerVinyl(); 
                nextBarTimeRef.current = 0; 
                window.dispatchEvent(new CustomEvent('AG_SUITE_TRANSITION'));
            } else if (type === 'HISTORY_UPDATE' && payload) {
                localStorage.setItem('AuraGroove_History', JSON.stringify(payload));
            } else if (type === 'sparkles' && e.data.time !== undefined) {
                sparklePlayerRef.current?.playRandomSparkle(nextBarTimeRef.current + e.data.time);
            }
        };

        if (settingsRef.current) {
            workerRef.current.postMessage({ command: 'init', data: settingsRef.current });
        }
        
        if (dnaSourcePreference === 'network' && typeof navigator !== 'undefined' && navigator.onLine) await refreshCloudAxioms();
        else { const i = await loadDnaFromCache(); if (!i) void refreshCloudAxioms(); }
        
        applyCalibration(calibrationGainsRef.current);
        isInitializedRef.current = true;
        setIsInitialized(true); setIsInitializing(false); initializationInFlightRef.current = false;
        
        if (applyMixTimeoutRef.current) clearTimeout(applyMixTimeoutRef.current);
        applyMixTimeoutRef.current = setTimeout(() => {
            applyMixTimeoutRef.current = null;
            applyFullMix();
        }, 100);

        return true;
    } catch (e) { setIsInitializing(false); initializationInFlightRef.current = false; return false; }
  }, [refreshCloudAxioms, loadDnaFromCache, applyCalibration, applyFullMix, triggerVinyl, dnaSourcePreference, scheduleEvents, stopAllSounds]);

  const handleTogglePlay = useCallback(async (playing: boolean) => {
      if (playing) {
          if (!isInitializedRef.current) {
              const success = await initialize();
              if (!success) return;
          }
      }

      const context = audioContextRef.current; if (!context || !workerRef.current) return;
      
      if (playing) { 
          if (context.state === 'suspended') await context.resume(); 
          setIsPlayingState(true); isPlayingRef.current = true;
          await backgroundMediaService.enableSilentPlayback();
          await backgroundMediaService.requestWakeLock();
          
          if (masterGainNodeRef.current) {
              masterGainNodeRef.current.gain.cancelScheduledValues(context.currentTime);
              masterGainNodeRef.current.gain.setTargetAtTime(calibrationGainsRef.current.master, context.currentTime, 0.05); 
          }
          
          if (broadcastEngineRef.current?.isActive()) {
              broadcastEngineRef.current.poke();
          } else if (masterLimiterRef.current && speakerGainNodeRef.current) {
              try {
                  masterLimiterRef.current.connect(speakerGainNodeRef.current);
              } catch(e) {}
          }

          stopAllSounds(); nextBarTimeRef.current = 0;
          if (settingsRef.current) {
              const { bpm: _bpm, ...syncSettings } = settingsRef.current;
              workerRef.current.postMessage({ command: 'update_settings', data: syncSettings });
          }
          workerRef.current.postMessage({ command: 'start' }); 
      } else { 
          setIsPlayingState(false); isPlayingRef.current = false;
          backgroundMediaService.disable(); backgroundMediaService.releaseWakeLock();

          if (masterGainNodeRef.current) {
              masterGainNodeRef.current.gain.cancelScheduledValues(context.currentTime);
              masterGainNodeRef.current.gain.setValueAtTime(0, context.currentTime); 
          }
          workerRef.current.postMessage({ command: 'stop' }); 
          stopAllSounds(); 

          if (broadcastEngineRef.current?.isActive()) {
              broadcastEngineRef.current.stop();
              try {
                  masterLimiterRef.current?.connect(speakerGainNodeRef.current!);
              } catch(e) {}
              setIsBroadcastActive(false);
          }
      }
  }, [isInitialized, initialize, stopAllSounds, triggerStreamPulse]);

  const toggleBroadcastCallback = useCallback(async () => {
      if (!isInitialized) { const s = await initialize(); if (!s) return; }
      if (broadcastEngineRef.current && audioContextRef.current && speakerGainNodeRef.current) {
          const now = audioContextRef.current.currentTime;
          if (isBroadcastActive) {
              broadcastEngineRef.current.stop();
              try {
                  masterLimiterRef.current?.connect(speakerGainNodeRef.current!);
              } catch(e) {}
              setIsBroadcastActive(false);
          } else {
              triggerStreamPulse();
              const started = await broadcastEngineRef.current.start();
              if (started) {
                  try {
                      masterLimiterRef.current?.disconnect(speakerGainNodeRef.current!);
                  } catch(e) {}
                  setIsBroadcastActive(true);
              } else {
                  setIsBroadcastActive(false);
              }
          }
      }
  }, [isInitialized, initialize, isBroadcastActive, triggerStreamPulse]);

  const stopPreview = useCallback(() => { 
      if (previewTimeoutRef.current) clearTimeout(previewTimeoutRef.current); 
      if (previewInstrumentRef.current) { 
          previewInstrumentRef.current.allNotesOff(); 
          previewInstrumentRef.current.dispose(); 
          previewInstrumentRef.current = null; 
      } 
      setIsPreviewPlaying(false); 
  }, []);

  const startPreview = useCallback(async (p: any, t: any, l: any) => { 
      if (!isInitialized) await initialize(); 
      if (previewTimeoutRef.current) { clearTimeout(previewTimeoutRef.current); previewTimeoutRef.current = null; }
      if (previewInstrumentRef.current) {
          try { previewInstrumentRef.current.allNotesOff(); previewInstrumentRef.current.dispose(); } catch (e) {}
          previewInstrumentRef.current = null;
      }
      loopingRef.current = l; 
      setIsPreviewPlaying(true); 
      const pi = await buildMultiInstrument(audioContextRef.current!, { type: t, preset: p, output: masterGainNodeRef.current! }); 
      previewInstrumentRef.current = pi; 
      const ss = () => { 
          if (!previewInstrumentRef.current) return;
          const n = audioContextRef.current!.currentTime + 0.1; 
          [{m:60,t:0,d:0.5},{m:64,t:0.5,d:0.5},{m:67,t:1,d:1},{m:72,t:2,d:2}].forEach(note => { pi.noteOn(note.m, n + note.t, 0.8, note.d); }); 
          if (loopingRef.current) previewTimeoutRef.current = setTimeout(ss, 4000); 
          else previewTimeoutRef.current = setTimeout(() => setIsPreviewPlaying(false), 4000); 
      }; 
      ss(); 
  }, [isInitialized, initialize]);

  const updatePreviewPreset = useCallback((p: any) => { 
      previewInstrumentRef.current?.setPreset(p); 
  }, []);

  const togglePreviewLoop = useCallback(() => { 
      loopingRef.current = !loopingRef.current; 
      setIsPreviewLooping(loopingRef.current); 
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedCal = localStorage.getItem('AuraGroove_Calibration');
    if (savedCal) {
        try {
            const parsed = JSON.parse(savedCal);
            if (parsed && parsed._v === MIXER_SETTINGS.configVersion) {
                const { _v, ...gains } = parsed;
                setCalibrationGains(prev => ({ ...prev, ...gains }));
            } else {
                localStorage.removeItem('AuraGroove_Calibration');
            }
        } catch(e) {}
    }
    const defaultLimit = isMobile ? 64 : 256;
    const savedLimit = localStorage.getItem(VOICE_LIMIT_KEY);
    let finalLimit = defaultLimit;
    if (savedLimit) {
        const val = parseInt(savedLimit, 10);
        if (isFinite(val)) finalLimit = Math.max(defaultLimit, val);
    }
    setVoiceLimitState(finalLimit);
    voiceLimitRef.current = finalLimit;
    setGlobalVoiceLimit(finalLimit);
  }, []);

  useEffect(() => {
    if (isPlaying && isInitialized) {
        const flushExpired = () => {
            if (isPlayingRef.current && audioContextRef.current) {
                collectExpiredVoices(audioContextRef.current.currentTime);
            }
        };
        const interval = setInterval(flushExpired, isMobile ? 750 : 500);
        const onVisibility = () => {
            if (typeof document !== 'undefined' && !document.hidden) flushExpired();
        };
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', onVisibility);
        }
        return () => {
            clearInterval(interval);
            if (typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', onVisibility);
            }
        };
    }
  }, [isPlaying, isInitialized]);

  useEffect(() => {
    return () => {
        if (applyMixTimeoutRef.current) { clearTimeout(applyMixTimeoutRef.current); applyMixTimeoutRef.current = null; }
        if (previewTimeoutRef.current) { clearTimeout(previewTimeoutRef.current); previewTimeoutRef.current = null; }
        if (previewInstrumentRef.current) {
            try { previewInstrumentRef.current.allNotesOff(); previewInstrumentRef.current.dispose(); } catch (e) {}
            previewInstrumentRef.current = null;
        }
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            try { mediaRecorderRef.current.stop(); } catch (e) {}
        }
        mediaRecorderRef.current = null;
        if (broadcastEngineRef.current?.isActive()) broadcastEngineRef.current.stop();
        if (workerRef.current) { workerRef.current.terminate(); workerRef.current = null; }

        const managerRefs = [
            melodyManagerV2Ref,
            bassManagerV2Ref,
            accompanimentManagerV2Ref,
            harmonyManagerRef,
            pianoAccompanimentManagerRef,
            sfxSynthManagerRef,
            sparklePlayerRef,
            blackGuitarSamplerRef,
            telecasterSamplerRef,
            darkTelecasterSamplerRef,
            iCs80SamplerRef,
            drumMachineRef,
            foundryDrumMachineRef
        ];
        managerRefs.forEach((ref) => {
            try { (ref.current as any)?.dispose?.(); } catch (e) {}
            ref.current = null;
        });

        eqNodesRef.current.forEach((node) => { try { node.disconnect(); } catch (e) {} });
        eqNodesRef.current = [];
        Object.keys(gainNodesRef.current).forEach((k) => {
            try { gainNodesRef.current[k]?.disconnect(); } catch (e) {}
            gainNodesRef.current[k] = null;
        });
        [foundryDrumsGainNodeRef, samplersMasterGainRef, masterGainNodeRef, speakerGainNodeRef, masterLimiterRef].forEach((ref) => {
            try { ref.current?.disconnect(); } catch (e) {}
            ref.current = null;
        });
        recDestRef.current = null;

        globalPurge(); 
        if (audioContextRef.current) { audioContextRef.current.close().catch(() => {}); audioContextRef.current = null; }
        backgroundMediaService.disable(); backgroundMediaService.releaseWakeLock();
    };
  }, []);

  const setVoiceLimitWithSave = useCallback((limit: number) => {
      setVoiceLimitState(limit);
      voiceLimitRef.current = limit;
      setGlobalVoiceLimit(limit);
      localStorage.setItem(VOICE_LIMIT_KEY, limit.toString());
  }, []);

  const contextValue = useMemo(() => ({
      isInitialized, isInitializing, isPlaying, isRecording, isBroadcastActive, isPreviewPlaying, isPreviewLooping, backgroundLoadInProgress, backgroundLoadComplete, availableCompositions, initialize,
      voiceLimit, setVoiceLimit: setVoiceLimitWithSave, currentBar, totalBars, currentTrackName, tension,
      dnaSourcePreference, setDnaSourcePreference,
      setIsPlaying: handleTogglePlay,
      updateSettings: (s: any) => { 
        const currentSettings = settingsRef.current || {} as WorkerSettings;
        const prevGenre = currentSettings.genre;
        settingsRef.current = { ...currentSettings, ...s }; 
        if (s.genre && s.genre !== prevGenre && isInitialized) {
          applyFullMix();
        }
        if (workerRef.current) { 
          workerRef.current.postMessage({ command: 'update_settings', data: s }); 
        } 
      },
      refreshCloudAxioms, syncDna: refreshCloudAxioms, registerMasterpiece, getWorker: () => workerRef.current, resetWorker: () => { stopAllSounds(); nextBarTimeRef.current = 0; setCurrentBar(0); workerRef.current?.postMessage({ command: 'reset' }); },
      setVolume: setVolumeCallback, 
      setInstrument: async (part: any, name: any) => { if (!isInitialized) return; const p = (V1_TO_V2_PRESET_MAP as any)[name] || name; if (part === 'bass' && bassManagerV2Ref.current) await bassManagerV2Ref.current.setInstrument(p || name); else if (part === 'melody' && melodyManagerV2Ref.current) await melodyManagerV2Ref.current.setInstrument(p || name); else if (part === 'accompaniment' && accompanimentManagerV2Ref.current) await accompanimentManagerV2Ref.current.setInstrument(p || name); else if (part === 'harmony' && harmonyManagerRef.current) await harmonyManagerRef.current.setInstrument(p || name); },
      setBassTechnique: () => {}, setTextureSettings: (s: any) => { setVolumeCallback('sparkles', s.sparkles.enabled ? s.sparkles.volume : 0); setVolumeCallback('sfx', s.sfx.enabled ? s.sfx.volume : 0); },
      setEQGain: setEQGainCallback, 
      setCalibrationGain, calibrationGains, startMasterFadeOut: () => {}, cancelMasterFadeOut: () => {}, 
      startRecording: (prefix?: string) => { if (!recDestRef.current || isRecording) return; recordedChunksRef.current = []; const mediaRecorder = new MediaRecorder(recDestRef.current.stream); mediaRecorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunksRef.current.push(e.data); }; mediaRecorder.onstop = () => { const blob = new Blob(recordedChunksRef.current, { type: 'audio/webm' }); recordedChunksRef.current = []; const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `${prefix ? prefix + '_' : ''}AuraGroove_${new Date().toISOString().split('T')[0]}.webm`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }; mediaRecorder.start(); mediaRecorderRef.current = mediaRecorder; setIsRecordingState(true); }, 
      stopRecording: () => { if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') { mediaRecorderRef.current.stop(); setIsRecordingState(false); } },
      toggleBroadcast: toggleBroadcastCallback, triggerVinyl,
      playRawEvents: (ev: any, h: any, t: any) => { if(audioContextRef.current) scheduleEvents(ev, audioContextRef.current.currentTime + 0.1, t || 72, 0, 144, h); },
      stopAllSounds, 
      startPreview, 
      stopPreview, 
      updatePreviewPreset, 
      togglePreviewLoop,
      applyFullMix 
  }), [
      isInitialized, isInitializing, isPlaying, isRecording, isBroadcastActive, availableCompositions, initialize, voiceLimit, handleTogglePlay, refreshCloudAxioms,
      setVolumeCallback, calibrationGains, setCalibrationGain, toggleBroadcastCallback, triggerVinyl,
      stopAllSounds, currentBar, totalBars, currentTrackName, tension, scheduleEvents,
      dnaSourcePreference, isPreviewPlaying, isPreviewLooping, startPreview, stopPreview, updatePreviewPreset, togglePreviewLoop,
      setEQGainCallback, applyFullMix, setVoiceLimitWithSave, registerMasterpiece
  ]);

  return <AudioEngineContext.Provider value={contextValue}>{children}</AudioEngineContext.Provider>;
};

