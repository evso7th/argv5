/**
 * @fileOverview Instrument Factory V34.4 (opt-in drive.preGain + high-gain guitar sustain) — "Long-Session Leak Guard & Smooth 5s Melody Release".
 * #ЧТО:
 *   - Добавлен жёсткий лимит на `fadingVoices` (`MAX_FADING_VOICES = 64` ПК / `24` мобильные) и
 *     синхронная очистка просроченных затухающих голосов в `enforceVoiceLimit()`.
 *   - В `buildMultiInstrument` (`applyTone`, `setVolume`, `setPan`, `setHpf`) добавлены
 *     `cancelScheduledValues(now)` и дедупликация неизменных значений, чтобы не раздувать
 *     C++ очередь событий `AudioParamTimeline` за 40+ минут работы.
 *   - Для `isMelody` на ПК увеличен плавный релиз до `5.0с` (`MELODY_RELEASE_DESKTOP_MAX = 5.0`,
 *     экспоненциальный спад `tau = release / 5` до `-43.5 дБ` к моменту `osc.stop()`).
 *     Лимиты голосов (`256` ПК / `64` мобильные) и мобильные квоты сохранены.
 * #ЗАЧЕМ: Устранить накопление мусора в памяти/аудио-потоке за длинные сессии и убрать
 *         резкие обрывы релизов мелодии.
 * #ЭФФЕКТ: Стабильная память при 40+ минутах воспроизведения и бархатные хвосты мелодии.
 */

import { dbToGain } from './guitar-loudness';
import { buildMobileInstrument } from './mobile-instrument-factory';
import { ensureGuitarPickTransients, getLoadedPickTransient } from './guitar-pick-transients';

// ───── TYPES ─────

export type ParamLink = { src: AudioNode; param: AudioParam };
export type NodeLink = { src: AudioNode; dest: AudioNode };

export type VoiceRecord = {
  nodes: AudioNode[];
  paramLinks: ParamLink[];
  nodeLinks: NodeLink[];
  voiceState: { node: GainNode; startTime: number };
  disposed: boolean;
  type: string;
  role: string | null;
  instrumentId: string;
  expirationTime: number;
  ctx: AudioContext;
  hardStopTime?: number;
  hardKilled?: boolean;
};

export interface InstrumentAPI {
  connect: (dest?: AudioNode) => void;
  disconnect: () => void;
  noteOn: (midi: number, when?: number, velocity?: number, duration?: number, params?: any) => void;
  allNotesOff: () => void;
  setPreset: (p: any) => void;
  setVolume: (level: number) => void;
  setPan?: (pan: number) => void;
  setHpf?: (freq: number) => void;
  dispose: () => void;
  readonly preset: any;
}

// ───── GLOBAL IMPLEMENTATION SWITCH ─────
let useMobileMode = false;
export const setMobileMode = (val: boolean) => { useMobileMode = val; };

// ───── GLOBAL STATE & LIMITS ─────

export const globalActiveVoices = new Set<VoiceRecord>();
export const fadingVoices = new Set<VoiceRecord>();
let globalVoiceLimit = 256;
const MAX_MELODY_VOICES = 32;

const STEAL_FADE_SEC = 0.25; 
const TEXT_SEED = 0x9E3779B9;
let instrumentCounter = 0;

const isMobileDevice = typeof navigator !== 'undefined' && (
  /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
);

const VALID_OSC_TYPES = ['sine', 'square', 'sawtooth', 'triangle'];

const ENABLE_RELEASE_CAP = true;
const RELEASE_CAP_DESKTOP: Record<string, number> = { guitar: 2.5, organ: 1.0, synth: 3.5, bass: 1.2 };
const RELEASE_CAP_MOBILE:  Record<string, number> = { guitar: 1.5, organ: 0.6, synth: 2.0, bass: 0.8 };
const MELODY_RELEASE_DESKTOP_MAX = 5.0;
const MELODY_RELEASE_DESKTOP_MIN = 2.4;
const MELODY_RELEASE_MOBILE_MAX = 2.2;
const MELODY_RELEASE_MOBILE_MIN = 1.2;
const MAX_FADING_VOICES = isMobileDevice ? 24 : 64;

const STEAL_PRIORITY: Record<string, number> = {
  'sparkle': 0,
  'sparkles': 0,
  'sfx': 0,
  'accompaniment': 1,
  'harmony': 1,
  'pianoAccompaniment': 1,
  'bass': 2,
  'melody': 3,
  'drums': 3
};

const ROLE_ALIASES: Record<string, string> = {
  sparkle: 'sparkles', rhodes: 'pianoAccompaniment', piano: 'pianoAccompaniment'
};

// ───── MATH & PRNG ─────

const mulberry32 = (a: number) => () => {
  a |= 0; a = (a + 0x6D2B79F5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const hash32 = (...nums: number[]) => {
  let h = 0x811c9dc5;
  for (const n of nums) { h ^= (n | 0); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
};

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const normalizeRole = (r?: string | null) => (r ? (ROLE_ALIASES[r] ?? r) : null);

// ───── DSP HELPERS ─────

const curveCache = new Map<string, Float32Array>();
const MAX_CURVES = 64; 
const DRIVE_REF_LEVEL = 0.45;

const shapeAt = (type: string, x: number, k: number) => {
    if (type === 'muff' || type === 'fuzz') return Math.tanh(x * k);
    return x / (1 + k * Math.abs(x));
};

const getDriveCurve = (type: string, amount: number): Float32Array => {
    const q = Math.round(amount * 100) / 100;
    const key = `${type}:${q}:v31`;
    const hit = curveCache.get(key); if (hit) return hit;
    
    if (curveCache.size >= MAX_CURVES) {
        const first = curveCache.keys().next().value;
        if (first) curveCache.delete(first);
    }

    const n = 4096, c = new Float32Array(n);
    const k = (type === 'muff' || type === 'fuzz') ? 1 + q * 9 : q * 4;
    const refOut = shapeAt(type, DRIVE_REF_LEVEL, k);
    const norm = Math.abs(refOut) > 1e-6 ? DRIVE_REF_LEVEL / refOut : 1;
    
    for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        c[i] = clamp(shapeAt(type, x, k) * norm, -1.5, 1.5);
    }
    curveCache.set(key, c);
    return c;
};

// ───── PURGE & CLEANUP ─────

export const hardKill = (v: VoiceRecord) => {
  if (!v || v.hardKilled) return;
  v.hardKilled = true;
  
  globalActiveVoices.delete(v);
  fadingVoices.delete(v);

  if (v.paramLinks) {
    for (let i = 0; i < v.paramLinks.length; i++) {
        const link = v.paramLinks[i];
        try { if (link.src && link.param) link.src.disconnect(link.param); } catch (e) {} 
    }
  }
  
  if (v.nodeLinks) {
    for (let i = 0; i < v.nodeLinks.length; i++) {
        const link = v.nodeLinks[i];
        try { if (link.src && link.dest) link.src.disconnect(link.dest); } catch (e) {} 
    }
  }
  
  if (v.nodes) {
    for (let i = 0; i < v.nodes.length; i++) {
      const n = v.nodes[i];
      try {
        if (n instanceof OscillatorNode || n instanceof AudioBufferSourceNode) {
          n.onended = null;
          try { n.stop(); } catch(e) {}
        }
        n.disconnect();
      } catch (e) {}
    }
  }
  
  v.nodes = []; v.paramLinks = []; v.nodeLinks = [];
  v.voiceState = null as any; 
  v.instrumentId = '';
  v.ctx = null as any;
  v.disposed = true;
};

export const setGlobalVoiceLimit = (limit: number) => {
  if (isFinite(limit) && limit > 0) globalVoiceLimit = limit;
};

export const globalAllNotesOff = () => {
  const active = Array.from(globalActiveVoices);
  const fading = Array.from(fadingVoices);
  for (const v of active) hardKill(v);
  for (const v of fading) hardKill(v);
};

export const globalPurge = () => {
    globalAllNotesOff();
    curveCache.clear();
    instrumentCounter = 0;
};

export const deepCleanup = (voiceRecord: VoiceRecord, immediate = false) => {
  if (!voiceRecord || voiceRecord.disposed) return;
  
  const ctx = voiceRecord.ctx;
  if (immediate || !voiceRecord.voiceState?.node || !ctx || ctx.state === 'closed') { 
    hardKill(voiceRecord); return; 
  }

  voiceRecord.disposed = true;
  globalActiveVoices.delete(voiceRecord);

  const gain = voiceRecord.voiceState.node;
  const t = ctx.currentTime;
  const stopAt = t + STEAL_FADE_SEC;

  try {
    const cur = gain.gain.value;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(cur, t);
    gain.gain.linearRampToValueAtTime(0, stopAt);
  } catch (e) { 
    hardKill(voiceRecord); return; 
  }

  if (voiceRecord.nodes) {
    for (let i = 0; i < voiceRecord.nodes.length; i++) {
      const n = voiceRecord.nodes[i];
      if (n instanceof OscillatorNode || n instanceof AudioBufferSourceNode) { 
        try { n.onended = null; n.stop(stopAt + 0.005); } catch(e) {}
      }
    }
  }
  voiceRecord.hardStopTime = stopAt + 0.01;
  while (fadingVoices.size >= MAX_FADING_VOICES) {
    const oldestFading = fadingVoices.values().next().value;
    if (!oldestFading) break;
    hardKill(oldestFading);
  }
  fadingVoices.add(voiceRecord);
};

export const collectExpiredVoices = (audioCtxTime: number) => {
  if (fadingVoices.size > 0) {
    const toKill: VoiceRecord[] = [];
    for (const v of fadingVoices) {
      if (v.hardStopTime && v.hardStopTime <= audioCtxTime) toKill.push(v);
    }
    for (let i = 0; i < toKill.length; i++) hardKill(toKill[i]);
  }
  
  if (globalActiveVoices.size > 0) {
    const toClean: VoiceRecord[] = [];
    for (const voice of globalActiveVoices) {
      const isExpired = isFinite(voice.expirationTime) ? voice.expirationTime <= audioCtxTime : true;
      if (isExpired || voice.disposed) toClean.push(voice);
    }
    for (let i = 0; i < toClean.length; i++) deepCleanup(toClean[i], true);
  }
};

export const enforceVoiceLimit = (ctx: AudioContext) => {
  const now = ctx.currentTime;
  if (fadingVoices.size > 0) {
    const expiredFading: VoiceRecord[] = [];
    for (const fv of fadingVoices) {
      if (!fv.hardStopTime || fv.hardStopTime <= now) expiredFading.push(fv);
    }
    for (let i = 0; i < expiredFading.length; i++) hardKill(expiredFading[i]);
  }
  const currentCount = globalActiveVoices.size;
  if (currentCount <= globalVoiceLimit) return;
  const killable: VoiceRecord[] = [];
  
  for (const v of globalActiveVoices) {
      if (!v.disposed && v.voiceState.startTime <= now) {
          killable.push(v);
      }
  }

  if (killable.length === 0) return;

  if (isMobileDevice) {
      killable.sort((a, b) => (a.voiceState.startTime) - (b.voiceState.startTime));
      const toKill = Math.min(killable.length, currentCount - globalVoiceLimit);
      const immediate = currentCount > globalVoiceLimit + 6;
      for (let i = 0; i < toKill; i++) deepCleanup(killable[i], immediate);
      return;
  }
  
  const melodies: VoiceRecord[] = [];
  const others: VoiceRecord[] = [];
  for (let i = 0; i < killable.length; i++) {
      if (killable[i].role === 'melody') melodies.push(killable[i]);
      else others.push(killable[i]);
  }
  
  if (melodies.length > MAX_MELODY_VOICES) {
    const toKill = melodies.length - MAX_MELODY_VOICES;
    melodies.sort((a, b) => a.voiceState.startTime - b.voiceState.startTime);
    for (let i = 0; i < toKill; i++) deepCleanup(melodies[i]);
  }
  
  const remainingGlobalLimit = Math.max(32, globalVoiceLimit - melodies.length);
  if (others.length > remainingGlobalLimit) {
      const toKill = others.length - remainingGlobalLimit;
      const immediate = currentCount > globalVoiceLimit + 12;
      others.sort((a, b) => {
          const prioA = STEAL_PRIORITY[a.role ?? a.type] ?? 1;
          const prioB = STEAL_PRIORITY[b.role ?? b.type] ?? 1;
          if (prioA !== prioB) return prioA - prioB;
          return a.voiceState.startTime - b.voiceState.startTime;
      });
      for (let i = 0; i < toKill; i++) deepCleanup(others[i], immediate);
  }
};

// ───── INSTRUMENT LOGIC ─────

const resolveBaseCutoff = (p: any): number => {
    if (typeof p?.lpf === 'number') return p.lpf;
    const v = p?.lpf?.cutoff ?? p?.filter?.cutoff ?? p?.post?.lpf ?? 2000;
    return isFinite(v) ? v : 2000;
};

const resolveQ = (p: any): number => {
    const v = p?.lpf?.q ?? p?.filter?.q ?? 0.7;
    return isFinite(v) ? v : 0.7;
};

const createIndependentVoice = (
  ctx: AudioContext, type: string, preset: any, output: AudioNode, midi: number, when: number, velocity: number, duration: number, instrumentId: string, eventParams: any = null, role: string | null = null, extras?: { rand?: () => number; vibBus?: AudioNode; lfoBus?: AudioNode } 
) => {
  if (!isFinite(midi) || isNaN(midi)) return null;
  if (!isFinite(when) || !isFinite(duration) || !isFinite(velocity)) return null;

  enforceVoiceLimit(ctx);
  
  const f0 = midiToHz(midi);
  const p = preset || {}; 
  const a = p.adsr || p;
  
  let adsr = {
    a: isFinite(eventParams?.attack) ? eventParams.attack : (isFinite(a.a) ? a.a : (isFinite(a.attack) ? a.attack : 0.01)),
    d: isFinite(eventParams?.decay) ? eventParams.decay : (isFinite(a.d) ? a.d : (isFinite(a.decay) ? a.decay : 0.1)),
    s: isFinite(eventParams?.sustain) ? eventParams.sustain : (isFinite(a.s) ? a.s : (isFinite(a.sustain) ? a.sustain : 0.7)),
    r: isFinite(eventParams?.release) ? eventParams.release : (isFinite(a.r) ? a.r : (isFinite(a.release) ? a.release : 0.3))
  };
  
  const now = Math.max(when, ctx.currentTime);
  const rand = extras?.rand ?? Math.random; 
  const balanceKey = (normalizeRole(role) ?? type);
  const isMelody = balanceKey === 'melody';
  const h = p.humanize ?? {};
  const randomDetune = (rand() * 2 - 1) * (h.pitchCents ?? 0) + (eventParams?.detune ?? 0);

  const isLowCapacity = globalVoiceLimit <= 64;
  let activeDur = duration;
  let releaseTime = adsr.r;

  if (isMelody) {
    activeDur = Math.min(duration, isLowCapacity ? 2.6 : 4.0);
    if (isLowCapacity) {
      releaseTime = clamp(Math.max(adsr.r, MELODY_RELEASE_MOBILE_MIN), MELODY_RELEASE_MOBILE_MIN, MELODY_RELEASE_MOBILE_MAX);
    } else {
      releaseTime = clamp(Math.max(adsr.r, MELODY_RELEASE_DESKTOP_MIN), MELODY_RELEASE_DESKTOP_MIN, MELODY_RELEASE_DESKTOP_MAX);
    }
  }

  const rawAttack = (type === 'guitar' && adsr.a <= 0.025) ? Math.min(adsr.a, 0.006) : adsr.a;
  const attackTime = clamp(Math.min(rawAttack, activeDur * 0.4), type === 'bass' ? 0.005 : (type === 'guitar' ? 0.002 : 0.001), 8);
  const decayTau = Math.max(adsr.d / 3, 0.001);
  const noteOffTime = now + Math.max(activeDur, attackTime + 0.002);
  const releaseStart = Math.max(noteOffTime, now + attackTime + 0.002);

  const capTable = isLowCapacity ? RELEASE_CAP_MOBILE : RELEASE_CAP_DESKTOP;
  const effectiveCap = isMelody
    ? (isLowCapacity ? MELODY_RELEASE_MOBILE_MAX : MELODY_RELEASE_DESKTOP_MAX)
    : (capTable[type] ?? 4.0);
  const cappedRelease = ENABLE_RELEASE_CAP ? Math.min(releaseTime, effectiveCap) : releaseTime;
  const releaseTau = Math.max(isMelody ? (cappedRelease / 5.0) : (cappedRelease / 3.0), 0.025);
  const expirationTime = isMelody
    ? releaseStart + cappedRelease + 0.25
    : releaseStart + releaseTau * 5 + 0.08;

  const level = clamp(velocity * 0.25, 0, 1.0);

  const voiceGain = ctx.createGain();
  const nodes: AudioNode[] = [voiceGain];
  const paramLinks: ParamLink[] = [];
  const nodeLinks: NodeLink[] = [];

  const oscs: OscillatorNode[] = [];
  if (type === 'guitar') {
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(getGuitarWave(ctx, p.osc?.width || 0.45));
    osc.frequency.setValueAtTime(f0, now);
    // String pick pitch pluck: sharp deflection settles back to nominal pitch over ~25-32 ms
    const pluckCents = clamp(10 + velocity * 14, 8, 28);
    const pluckDur = 0.022 + clamp(velocity, 0, 1) * 0.012;
    osc.detune.setValueAtTime(randomDetune + pluckCents, now);
    osc.detune.linearRampToValueAtTime(randomDetune, now + pluckDur);
    osc.connect(voiceGain); osc.start(now); osc.stop(expirationTime);
    nodes.push(osc); oscs.push(osc);
  } else if (type === 'organ') {
    const osc = ctx.createOscillator();
    const baseDrawbars = Array.isArray(p.drawbars) ? [...p.drawbars] : [0, 8, 8, 0, 0, 0, 0, 0, 0];
    // Для левой руки (басовый унисон) включаем основной тон (16'), иначе ноты ниже 150 Гц теряют фундамент.
    if (eventParams?.hand === 'left') {
      baseDrawbars[0] = Math.max(baseDrawbars[0] || 0, 7);
    }
    osc.setPeriodicWave(getOrganWave(ctx, baseDrawbars));
    osc.frequency.setValueAtTime(f0, now);
    osc.detune.setValueAtTime(randomDetune, now);
    osc.connect(voiceGain); osc.start(now); osc.stop(expirationTime);
    nodes.push(osc); oscs.push(osc);
  } else {
    const oscDefs = Array.isArray(p.osc || p.oscs) ? (p.osc || p.oscs) : [p.osc || { type: 'sawtooth', gain: 0.5 }];
    oscDefs.forEach((o: any) => {
      const osc = ctx.createOscillator();
      const typeStr = String(o.type || 'sawtooth').toLowerCase();
      osc.type = VALID_OSC_TYPES.includes(typeStr) ? (typeStr as OscillatorType) : 'sawtooth';
      osc.frequency.setValueAtTime(f0 * Math.pow(2, o.octave || 0), now);
      osc.detune.setValueAtTime((o.detune || 0) + randomDetune, now);
      const g = ctx.createGain(); g.gain.value = o.gain ?? 0.5;
      osc.connect(g).connect(voiceGain);
      osc.start(now); osc.stop(expirationTime);
      nodes.push(osc, g); oscs.push(osc);
    });
  }

  if (extras?.vibBus) {
      const vg = ctx.createGain(); vg.gain.value = p.vibrato?.depthCents || 0;
      extras.vibBus.connect(vg); for (const o of oscs) vg.connect(o.detune);
      nodes.push(vg); nodeLinks.push({ src: extras.vibBus, dest: vg });
  }

  let chainHead: AudioNode = voiceGain;
  let preDriveTarget: AudioNode | null = null;
  const driveAmount = type === 'bass'
    ? clamp(eventParams?.drive != null ? eventParams.drive * 0.62 : 0.2, 0.2, 0.45)
    : (eventParams?.drive ?? p.drive?.amount ?? 0);
  
  if (p.drive?.boost && !isLowCapacity) {
      const booster = ctx.createBiquadFilter();
      booster.type = 'peaking';
      booster.frequency.value = 800;
      booster.Q.value = 1.4;
      booster.gain.value = 8;
      chainHead.connect(booster);
      chainHead = booster;
      preDriveTarget = booster;
      nodes.push(booster);
  }

  if (driveAmount > 0.01) {
    const preGainVal = isFinite(p.drive?.preGain) ? clamp(p.drive.preGain, 1.0, 6.0) : 1.0;
    if (preGainVal > 1.01) {
      const pre = ctx.createGain();
      pre.gain.value = preGainVal;
      chainHead.connect(pre);
      chainHead = pre;
      if (!preDriveTarget) preDriveTarget = pre;
      nodes.push(pre);
    }
    const shaper = ctx.createWaveShaper();
    shaper.curve = getDriveCurve(p.drive?.type || 'soft', driveAmount);
    shaper.oversample = 'none';
    chainHead.connect(shaper);
    chainHead = shaper;
    if (!preDriveTarget) preDriveTarget = shaper;
    nodes.push(shaper);
    if (preGainVal > 1.01) {
      // Компенсируем рост RMS от жёсткого клиппинга, сохраняя плотный фузз/овердрайв без перегруза шины.
      const postTrim = ctx.createGain();
      postTrim.gain.value = clamp(1.0 / Math.sqrt(preGainVal), 0.42, 0.85);
      chainHead.connect(postTrim);
      chainHead = postTrim;
      nodes.push(postTrim);
    }
  }

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  const baseCutoff = resolveBaseCutoff(p);
  const presetQ = p?.lpf?.q ?? p?.filter?.q;
  filter.Q.value = (type === 'guitar' && !isFinite(presetQ)) ? 1.1 : resolveQ(p);
  let finalCutoff = baseCutoff * Math.pow(2, (midi - 60) * 0.5 / 12);
  
  if (p.drive?.cabCap) {
      finalCutoff = Math.min(finalCutoff, p.drive.cabCap);
  }

  if (type === 'guitar') {
      // Guitar filter envelope: bright pick strike decays quickly into warm body resonance
      const brightness = clamp(isFinite(p.pluckBrightness) ? p.pluckBrightness : 0.65, 0.2, 1.0);
      const isHighGain = isFinite(p.drive?.preGain) && p.drive.preGain > 1.5;
      const sustainCutoff = isHighGain
        ? clamp(Math.max(finalCutoff * (0.78 + brightness * 0.18), 2200), 2200, 5200)
        : clamp(finalCutoff * (0.48 + brightness * 0.22), 900, 4200);
      const maxPeak = p.drive?.cabCap ? Math.min(p.drive.cabCap * 1.35, 9500) : 9500;
      const peakCutoff = clamp(Math.max(finalCutoff * (1.25 + brightness * 0.65), sustainCutoff * 1.9), sustainCutoff + 100, maxPeak);
      const envDecay = 0.055 + brightness * 0.065;
      filter.frequency.setValueAtTime(peakCutoff, now);
      filter.frequency.exponentialRampToValueAtTime(sustainCutoff, now + envDecay);

      // Layer real 22 ms Telecaster pick transient directly before drive/filter
      const pick = getLoadedPickTransient(ctx, midi);
      if (pick && typeof ctx.createBufferSource === 'function') {
          const transientTarget = preDriveTarget ?? filter;
          const tSrc = ctx.createBufferSource();
          tSrc.buffer = pick.buffer;
          tSrc.playbackRate.value = pick.playbackRate;

          const tHpf = ctx.createBiquadFilter();
          tHpf.type = 'highpass';
          tHpf.frequency.value = 500;
          tHpf.Q.value = 0.707;

          const tGain = ctx.createGain();
          const presetTransient = isFinite(p.attackTransient)
              ? clamp(0.45 + p.attackTransient * 3.0, 0.35, 1.25)
              : clamp(0.50 + brightness * 0.45, 0.45, 0.95);
          const driveBoost = driveAmount > 0.4 ? 1.15 : 1.0;
          tGain.gain.setValueAtTime(clamp(level * presetTransient * driveBoost, 0.02, 1.5), now);

          tSrc.connect(tHpf);
          tHpf.connect(tGain);
          tGain.connect(transientTarget);
          tSrc.onended = () => {
              tSrc.onended = null;
              try { tSrc.disconnect(); tHpf.disconnect(); tGain.disconnect(); } catch (e) {}
          };
          tSrc.start(now);
          tSrc.stop(now + 0.08);
          nodes.push(tSrc, tHpf, tGain);
      }
  } else {
      filter.frequency.value = clamp(finalCutoff, 60, 16000);
  }
  if (extras?.lfoBus) { 
      extras.lfoBus.connect(filter.frequency); 
      paramLinks.push({ src: extras.lfoBus, param: filter.frequency }); 
  }

  chainHead.connect(filter);
  chainHead = filter;
  nodes.push(filter);

  chainHead.connect(output);
  
  voiceGain.gain.setValueAtTime(0.0001, now);
  voiceGain.gain.linearRampToValueAtTime(level, now + attackTime);
  voiceGain.gain.setTargetAtTime(level * adsr.s, now + attackTime, decayTau);
  voiceGain.gain.setTargetAtTime(0.0001, releaseStart, releaseTau);

  const record: VoiceRecord = {
    nodes, paramLinks, nodeLinks, voiceState: { node: voiceGain, startTime: now },
    disposed: false, type, role: balanceKey, instrumentId, expirationTime, ctx
  };
  if (oscs[0]) oscs[0].onended = () => deepCleanup(record, true);
  globalActiveVoices.add(record);
  return record; 
};

const getGuitarWave = (ctx: AudioContext, width: number): PeriodicWave =>
  getCachedWave(ctx, `g:${Math.round(width * 1e4) / 1e4}:v25`, () => {
    const real = new Float32Array(65), imag = new Float32Array(65);
    for (let n = 1; n < 65; n++) {
      let amplitude = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * width);
      if (n % 2 !== 0) amplitude *= 1.5;
      real[n] = amplitude;
    }
    return ctx.createPeriodicWave(real, imag);
  });

const getOrganWave = (ctx: AudioContext, drawbars: number[]): PeriodicWave =>
  getCachedWave(ctx, `o:${drawbars.join(',')}`, () => {
    const real = new Float32Array(17), imag = new Float32Array(17);
    const indices = [1, 3, 2, 4, 6, 8, 10, 12, 16];
    drawbars.forEach((v: number, i: number) => { if (v > 0) real[indices[i]] = v / 8; });
    return ctx.createPeriodicWave(real, imag);
  });

const getCachedWave = (ctx: AudioContext, key: string, build: () => PeriodicWave): PeriodicWave => {
  let perCtx = waveCache.get(ctx);
  if (!perCtx) { perCtx = new Map(); waveCache.set(ctx, perCtx); }
  let wave = perCtx.get(key);
  if (!wave) { wave = build(); perCtx.set(key, wave); }
  return wave;
};

const waveCache = new WeakMap<AudioContext, Map<string, PeriodicWave>>();
const HPF_BY_TYPE: Record<string, number> = { bass: 35, guitar: 95, organ: 140, synth: 150 };

export async function buildMultiInstrument(ctx: AudioContext, config: { type?: string, preset?: any, output?: AudioNode, role?: string | null, seed?: number } = {}): Promise<InstrumentAPI> {
  // #ЗАЧЕМ: Динамическая подмена реализации.
  if (useMobileMode) {
      return buildMobileInstrument(ctx, config);
  }

  const { type = 'synth', preset = {} as any, output = ctx.destination, role = null, seed } = config;
  if (type === 'guitar') {
    void ensureGuitarPickTransients(ctx);
  }
  
  const instSeed = isFinite(seed as number) ? hash32(seed as number, instrumentCounter++) : (Math.random() * 4294967296) >>> 0;
  const instrumentId = `inst_${instSeed.toString(36)}`;
  let noteCounter = 0;
  let currentPreset = { ...preset };
  const instrumentGain = ctx.createGain();
  instrumentGain.gain.value = isFinite(currentPreset.volume) ? currentPreset.volume : 0.5;

  let currentOut: AudioNode = output;
  let destroyed = false;

  const panner = ctx.createStereoPanner();
  const hpf = ctx.createBiquadFilter(); hpf.type = 'highpass';
  const mudCut = ctx.createBiquadFilter(); mudCut.type = 'peaking';
  const cabBody = type === 'guitar' ? ctx.createBiquadFilter() : null;
  const cabPresence = type === 'guitar' ? ctx.createBiquadFilter() : null;
  const cabRollOff = type === 'guitar' ? ctx.createBiquadFilter() : null;

  if (cabBody) { cabBody.type = 'peaking'; cabBody.frequency.value = 190; cabBody.Q.value = 1.0; }
  if (cabPresence) { cabPresence.type = 'peaking'; cabPresence.frequency.value = 2650; cabPresence.Q.value = 1.2; }
  if (cabRollOff) { cabRollOff.type = 'lowpass'; cabRollOff.Q.value = 0.85; }

  let lastPan = 0;
  let lastHpf = Number.NaN;
  let lastVolume = instrumentGain.gain.value;

  const setParamSmooth = (param: AudioParam, value: number, tc: number, now: number) => {
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, tc);
  };

  const applyTone = (p: any) => {
    if (destroyed) return;
    const now = ctx.currentTime;
    const mudFreq = isFinite(p?.mud?.freq) ? p.mud.freq : (type === 'bass' ? 220 : (type === 'guitar' ? 380 : 280));
    const mudGain = isFinite(p?.mud?.gainDb) ? p.mud.gainDb : (type === 'bass' ? -2.5 : (type === 'guitar' ? -3.5 : -4.5));
    const mudQ = isFinite(p?.mud?.q) ? p.mud.q : 1.0;
    const hpfFreq = p?.hpf ?? HPF_BY_TYPE[type] ?? 80;
    setParamSmooth(mudCut.frequency, mudFreq, 0.03, now);
    setParamSmooth(mudCut.gain, mudGain, 0.03, now);
    setParamSmooth(mudCut.Q, mudQ, 0.03, now);
    setParamSmooth(hpf.frequency, hpfFreq, 0.03, now);
    lastHpf = hpfFreq;

    if (cabBody) {
      setParamSmooth(cabBody.gain, isFinite(p?.cab?.bodyDb) ? clamp(p.cab.bodyDb, -6, 6) : 2.5, 0.03, now);
    }
    if (cabPresence) {
      const bright = isFinite(p?.pluckBrightness) ? clamp(p.pluckBrightness, 0.2, 1.0) : 0.65;
      setParamSmooth(cabPresence.gain, 1.5 + bright * 2.5, 0.03, now);
    }
    if (cabRollOff) {
      const rollFreq = clamp(p?.drive?.cabCap ?? p?.post?.lpf ?? 4200, 1800, 7500);
      setParamSmooth(cabRollOff.frequency, rollFreq, 0.03, now);
    }
  };

  instrumentGain.connect(hpf);
  hpf.connect(mudCut);
  if (cabBody && cabPresence && cabRollOff) {
    mudCut.connect(cabBody);
    cabBody.connect(cabPresence);
    cabPresence.connect(cabRollOff);
    cabRollOff.connect(panner);
  } else {
    mudCut.connect(panner);
  }
  panner.connect(currentOut);
  applyTone(currentPreset);

  const killOwn = (immediate: boolean) => {
    const active = Array.from(globalActiveVoices);
    const fading = Array.from(fadingVoices);
    for (let i = 0; i < active.length; i++) {
        if (active[i].instrumentId === instrumentId) deepCleanup(active[i], immediate);
    }
    for (let i = 0; i < fading.length; i++) {
        if (fading[i].instrumentId === instrumentId) hardKill(fading[i]);
    }
  };

  return {
    get preset() { return currentPreset; },
    noteOn: (midi, when = ctx.currentTime, velocity = 1.0, duration = 1.0, params = null) => {
      if (destroyed || !ctx || ctx.state === 'closed') return;
      if (!isFinite(midi) || isNaN(midi)) return;
      const noteSeed = hash32(instSeed, noteCounter++, midi, params?.tick ?? 0);
      createIndependentVoice(ctx, type, currentPreset, instrumentGain, midi, when, velocity, duration,
        instrumentId, params, normalizeRole(params?.role ?? role ?? null), 
        { rand: mulberry32(noteSeed) });
    },
    allNotesOff: () => killOwn(false),
    setPreset: (p) => { if (destroyed) return; currentPreset = { ...p }; const v = p.volume ?? 0.5; const now = ctx.currentTime; if (Math.abs(v - lastVolume) > 1e-4) { lastVolume = v; setParamSmooth(instrumentGain.gain, v, 0.05, now); } applyTone(p); },
    setVolume: (v) => { if (destroyed || !isFinite(v)) return; const clamped = clamp(v, 0, 1.5); if (Math.abs(clamped - lastVolume) <= 1e-4) return; lastVolume = clamped; setParamSmooth(instrumentGain.gain, clamped, 0.02, ctx.currentTime); },
    setPan: (panVal) => { if (destroyed || !isFinite(panVal)) return; const clamped = clamp(panVal, -1, 1); if (Math.abs(clamped - lastPan) <= 0.005) return; lastPan = clamped; setParamSmooth(panner.pan, clamped, 0.01, ctx.currentTime); },
    setHpf: (freq) => { if (destroyed || !isFinite(freq)) return; const clamped = clamp(freq, 25, 2000); if (isFinite(lastHpf) && Math.abs(clamped - lastHpf) <= 0.5) return; lastHpf = clamped; setParamSmooth(hpf.frequency, clamped, 0.015, ctx.currentTime); },
    dispose: () => { 
        destroyed = true; 
        killOwn(true); 
        try { 
            if (instrumentGain) instrumentGain.disconnect();
            if (hpf) hpf.disconnect();
            if (mudCut) mudCut.disconnect();
            if (cabBody) cabBody.disconnect();
            if (cabPresence) cabPresence.disconnect();
            if (cabRollOff) cabRollOff.disconnect();
            if (panner) panner.disconnect();
        } catch (e) {} 
        currentOut = null as any; 
    },
    disconnect: () => { 
        try { 
            if (instrumentGain) instrumentGain.disconnect();
            if (hpf) hpf.disconnect();
            if (mudCut) mudCut.disconnect();
            if (cabBody) cabBody.disconnect();
            if (cabPresence) cabPresence.disconnect();
            if (cabRollOff) cabRollOff.disconnect();
            if (panner) panner.disconnect();
        } catch (e) {} 
    },
    connect: (dest) => { if (destroyed || !dest) return; currentOut = dest; try { panner.connect(dest); } catch (e) {} }
  };
}
