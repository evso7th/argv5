/**
 * @fileOverview Universal Music Theory Utilities V9.1 — "Cyber Blues Sabbath SB Routing".
 * #ЗАЧЕМ: Для жанра `cyber_blues` функция `resolveSemanticTimbre` ошибочно использовала префикс
 *         Foundry (`fo`) вместо пресетов Black Sabbath / Cyber Outlaw (`sb_`), из-за чего
 *         инструменты Наследия звучали индустриально или сбрасывались в чистые пресеты, а не
 *         в тяжёлый рок-блюз. Кроме того, отсутствовал роутинг тяжёлого баса `bass_sabbath_fuzz`.
 * #ЧТО:
 *   - Для `cyber_blues` префикс переключён на `sb_` с явным маппингом гитар (`sb_guitar_shineOn`,
 *     `sb_guitar_muffLead`, `sb_guitar_clean`, `darkTelecaster`), органов (`sb_organ`, `sb_organ_prog`,
 *     `sb_organ_soft_jazz`), пэдов (`sb_synth*`), Rhodes (`sb_ep_rhodes_warm`) и баса (`bass_sabbath_fuzz` / `bass_rock_pick`).
 *   - В `safePool` баса добавлены `bass_sabbath_fuzz` и `bass_rock_pick`.
 *   - Сохранена логика всех остальных жанров (`foundry`, `blues`, `ambient`, `trance`, `psybient`, `reggae`).
 * #ЭФФЕКТ: Аксиомы Наследия для Cyber Blues всегда получают аутентичные тембры Black Sabbath и Cyber Outlaw Blues.
 */

import type { 
    FractalEvent, 
    Mood, 
    Genre, 
    GhostChord, 
    SuiteDNA, 
    NavigationInfo,
    TensionProfile,
    AxiomVector
} from '@/types/music';
import { getChordNameForBar, getDynastyForMood } from './blues-theory';
import { V2_PRESETS, V1_TO_V2_PRESET_MAP, BASS_PRESET_MAP, UNIFIED_V2_REGISTRY } from './presets-v2';
import { BASS_PRESETS } from './bass-presets';
import { buildArchetypeTensionMap } from './tension-archetypes';

// ───── GLOBAL CHRONOS CONSTANTS ─────
export const TICKS_PER_BAR = 12;
export const BEATS_PER_BAR = 4;
export const TICK_TO_BEAT = BEATS_PER_BAR / TICKS_PER_BAR; // 0.3333...

export const MODE_SEMITONES: Record<string, number[]> = {
    ionian: [0, 2, 4, 5, 7, 9, 11],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    phrygian: [0, 1, 3, 5, 7, 8, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11],
    mixolydian: [0, 2, 4, 5, 7, 9, 10],
    aeolian: [0, 2, 3, 5, 7, 8, 10],
    locrian: [0, 1, 3, 5, 6, 8, 10]
};

export const DEGREE_TO_SEMITONE: Record<string, number> = {
    'R': 0, 'b2': 1, '2': 2, 'b3': 3, '3': 4, '4': 5, '#4': 6, '5': 7,
    'b6': 8, '6': 9, 'b7': 10, '7': 11, 'R+8': 12, '9': 14, '11': 17
};

export const DEGREE_KEYS = Object.keys(DEGREE_TO_SEMITONE);
export const TECHNIQUE_KEYS = ['pick', 'sl', 'h/p', 'bn', 'vb', 'gr', 'ds', 'harm', 'pick', 'hit', 'swell'];

export const SEMITONE_TO_DEGREE: Record<number, string> = {
    0: 'R', 1: 'b2', 2: '2', 3: 'b3', 4: '3', 5: '4', 6: '#4', 7: '5',
    8: 'b6', 9: '6', 10: 'b7', 11: '7', 12: 'R+8', 14: '9', 17: '11'
};

const DYNAMIC_GROUP_ALIASES: Record<string, string> = {
    'leadmorph': 'dynamiclead',
    'guitardynamic': 'dynamiclead',
    'dynamicguitar': 'dynamiclead',
    'hybrid1': 'dynamichybrid1',
    'hybrid2': 'dynamichybrid2',
    'blackshine': 'dynamicblackshine',
    'dynamicrhodes': 'dynamic_piano_dual',
    'shineonmufflead': 'dynamiclead',
    'blackcs80tele': 'dynamichybrid1',
    'telecs80shine': 'dynamichybrid2',
    'blackcs80shine': 'dynamicblackshine'
};

export function findGeneticFillerAxiom(pool: any[], role: string, tension: number, entropy: number = 0): any | null {
    if (!pool || pool.length === 0) return null;
    const rolePool = pool.filter(ax => {
        if (ax.ignored) return false;
        const axRole = (ax.role || '').toLowerCase();
        if (role === 'pianoAccompaniment') return axRole.includes('piano') || axRole.includes('accomp');
        if (role === 'melody') return axRole === 'melody';
        return false;
    });
    if (rolePool.length === 0) return null;
    const candidates = rolePool.map(ax => {
        const noise = (Math.sin(entropy * 543.21) + 1) / 2; 
        return { ax, diff: Math.abs((ax.vector?.t || 0.5) - tension) + (noise * 0.12) };
    });
    candidates.sort((a, b) => a.diff - b.diff);
    const windowSize = Math.min(15, candidates.length);
    const topCandidates = candidates.slice(0, windowSize);
    const pickIdx = Math.abs(Math.floor(entropy)) % windowSize;
    return topCandidates[pickIdx].ax;
}

export function resolveSemanticTimbre(hint: any, tension: number, part: string, genre: Genre = 'ambient'): string {
    const isCyberBlues = genre === 'cyber_blues';
    const isFoundry = genre === 'foundry';
    const isMelody = part === 'melody';
    const isPiano = part === 'pianoAccompaniment';
    const isAccomp = part === 'accompaniment' || isPiano || part === 'harmony';
    const getMelodyFallback = () => isCyberBlues
        ? (tension < 0.52 ? 'sb_guitar_shineOn' : 'sb_guitar_muffLead')
        : (tension < 0.7 ? 'guitar_shineOn' : 'guitar_muffLead');
    const getAccompFallback = () => {
        if (isCyberBlues) {
            if (isPiano) return tension < 0.65 ? 'sb_ep_rhodes_warm' : 'sb_organ_soft_jazz';
            if (part === 'harmony') return 'telecasterChords';
            return tension < 0.42 ? 'sb_organ_soft_jazz' : (tension < 0.78 ? 'sb_organ' : 'sb_organ_prog');
        }
        return isFoundry ? 'foorgansoftjazz' : 'organ_soft_jazz';
    };

    try {
        if (!hint || hint === 'none' || hint === 'melody' || hint === 'accomp') {
            if (part === 'bass') return isCyberBlues ? (tension < 0.35 ? 'bass_rock_pick' : 'bass_sabbath_fuzz') : 'bass_blues';
            if (isMelody) return getMelodyFallback();
            if (isAccomp) return getAccompFallback();
            return isCyberBlues ? 'sb_synth' : 'synth';
        }
        
        let targetHint = hint;
        if (typeof hint === 'object' && !Array.isArray(hint)) {
            if (tension < 0.4) targetHint = hint.low || hint.mid || hint.high;
            else if (tension < 0.75) targetHint = hint.mid || hint.low || hint.high;
            else targetHint = hint.high || hint.mid || hint.low;
        }

        if (!targetHint || targetHint === 'none') {
            if (isMelody) return getMelodyFallback();
            if (isAccomp) return getAccompFallback();
            return 'none';
        }
        
        let clean = normalizeStr(targetHint);
        if (DYNAMIC_GROUP_ALIASES[clean]) clean = DYNAMIC_GROUP_ALIASES[clean];

        if (part === 'bass') {
            const safePool = ['bass_jazz_warm', 'bass_ambient', 'bass_jazz_fretless', 'bass_blues', 'bass_house', 'bass_808', 'bass_rock_pick', 'bass_sabbath_fuzz', 'cs80', 'telecaster'];
            if (isCyberBlues) {
                if (clean === 'bassrockpick' || clean === 'rockpick') return tension < 0.45 ? 'bass_rock_pick' : 'bass_sabbath_fuzz';
                if (clean === 'basssabbathfuzz' || clean === 'sabbathfuzz') return 'bass_sabbath_fuzz';
                return tension < 0.35 ? 'bass_rock_pick' : 'bass_sabbath_fuzz';
            }
            if (clean === 'dynamicbass') {
                if (tension < 0.35) return 'bass_ambient';
                if (tension < 0.65) return 'bass_jazz_warm';
                if (tension < 0.85) return 'bass_jazz_fretless';
                return 'bass_blues';
            }
            if (safePool.includes(clean)) return clean;
            const mapped = BASS_PRESET_MAP[targetHint] || BASS_PRESET_MAP[clean];
            if (mapped && safePool.includes(mapped)) return mapped;
            return 'bass_blues';
        }

        // Выделенная маршрутизация Cyber Blues -> Black Sabbath / Cyber Outlaw (sb_*)
        if (isCyberBlues) {
            if (part === 'harmony') return 'telecasterChords';
            if (clean === 'dynamicorgan' || clean === 'organjimmysmith' || clean === 'organprog') {
                if (tension < 0.35) return 'sb_organ_soft_jazz';
                if (tension < 0.72) return 'sb_organ';
                return 'sb_organ_prog';
            }
            if (clean === 'dynamicpad' || clean.includes('pad')) {
                if (tension < 0.35) return 'sb_synth';
                if (tension < 0.72) return 'sb_synth_ambient_pad_lush';
                return 'sb_synth_cave_pad';
            }
            if (clean === 'dynamiclead' || clean.includes('mufflead')) return 'sb_guitar_muffLead';
            if (clean.includes('shineon') || clean.includes('electricguitar')) {
                return tension < 0.62 ? 'sb_guitar_shineOn' : 'sb_guitar_muffLead';
            }
            if (clean === 'dynamichybrid1' || clean === 'dynamichybrid2' || clean === 'dynamicblackshine') {
                if (tension < 0.35) return 'darkTelecaster';
                if (tension < 0.68) return 'sb_guitar_shineOn';
                return 'sb_guitar_muffLead';
            }
            if (clean === 'darktelecaster') return 'darkTelecaster';
            if (clean === 'telecaster') return isMelody ? 'darkTelecaster' : 'sb_guitar_clean';
            if (clean === 'telecasterchords' || clean === 'guitarchords' || clean === 'yamahachords') {
                return isMelody ? 'sb_guitar_shineOn' : 'telecasterChords';
            }
            if (clean === 'blackacoustic' || clean === 'acousticguitar' || clean === 'guitarclean' || clean === 'sbguitarclean') {
                return isMelody ? 'darkTelecaster' : 'sb_guitar_clean';
            }
            if (clean === 'cs80') return isMelody ? 'sb_guitar_shineOn' : 'sb_synth_ambient_pad_lush';
            if (clean.includes('rhodes') || clean.includes('piano') || clean.includes('ep')) {
                return isMelody ? 'sb_guitar_shineOn' : 'sb_ep_rhodes_warm';
            }
            if (clean.includes('organ')) {
                return clean.includes('soft') || clean.includes('jazz')
                    ? (tension < 0.65 ? 'sb_organ_soft_jazz' : 'sb_organ')
                    : (tension >= 0.78 ? 'sb_organ_prog' : 'sb_organ');
            }
            if (clean.includes('synth') || clean.includes('lead')) {
                return isMelody ? 'sb_guitar_muffLead' : 'sb_synth';
            }
            const sbTarget = clean.startsWith('sb') ? clean : 'sb' + clean;
            const regKeys = Object.keys(UNIFIED_V2_REGISTRY);
            const matchedSb = regKeys.find(k => k.startsWith('sb_') && normalizeStr(k) === sbTarget);
            if (matchedSb) return matchedSb;
            return isMelody ? getMelodyFallback() : getAccompFallback();
        }

        const prefix = isFoundry ? 'fo' : '';
        if (clean === 'dynamicorgan') {
            if (tension < 0.4) return prefix ? 'foorgansoftjazz' : 'organ_soft_jazz';
            if (tension < 0.75) return prefix ? 'foorgan' : 'organ';
            return prefix ? 'foorgan' : 'sb_organ_prog'; 
        }
        if (clean === 'dynamicpad') {
            if (tension < 0.4) return prefix ? 'fosynth' : 'synth'; 
            if (tension < 0.75) return prefix ? 'fosynthambientpadlush' : 'synth_ambient_pad_lush';
            return prefix ? 'fosynthcavepad' : 'synth_cave_pad';
        }
        if (clean === 'dynamiclead') return tension < 0.6 ? 'guitar_shineOn' : 'guitar_muffLead';
        if (clean === 'dynamichybrid1') {
            if (tension < 0.35) return 'blackAcoustic';
            if (tension < 0.7) return 'cs80';
            return 'telecaster';
        }
        if (clean === 'dynamichybrid2') {
            if (tension < 0.35) return 'telecaster';
            if (tension < 0.7) return 'cs80';
            return 'guitar_shineOn';
        }
        if (clean === 'dynamicblackshine') {
            if (tension < 0.35) return 'blackAcoustic';
            if (tension < 0.7) return 'cs80';
            return 'guitar_shineOn';
        }

        const samplers = ['blackacoustic', 'telecaster', 'darktelecaster', 'cs80', 'yamahachords', 'guitarchords', 'telecasterchords'];
        if (samplers.includes(clean)) {
            if (clean === 'blackacoustic') return 'blackAcoustic';
            if (clean === 'darktelecaster') return 'darkTelecaster';
            if (clean === 'yamahachords') return 'yamahaChords';
            if (clean === 'guitarchords') return 'guitarChords';
            if (clean === 'telecasterchords') return 'telecasterChords';
            return clean;
        }
        if (clean === 'organjimmysmith' || clean === 'organprog') {
            return prefix ? 'foorgan' : 'organ';
        }

        const mappedRaw = typeof targetHint === 'string' ? V1_TO_V2_PRESET_MAP[targetHint] : undefined;
        const mappedClean = V1_TO_V2_PRESET_MAP[clean];
        const candidates = [
            prefix + clean,
            ...(typeof targetHint === 'string' ? [prefix + targetHint, targetHint] : []),
            clean,
            ...(mappedRaw ? [mappedRaw] : []),
            ...(mappedClean ? [mappedClean] : []),
            (mappedClean || clean).replace(/_/g, '')
        ];
        for (const cand of candidates) {
            if (cand in UNIFIED_V2_REGISTRY || cand in BASS_PRESETS) return cand;
        }
        // Регистронезависимый поиск без подчёркиваний (guitar_shineOn, guitar_muffLead, foguitar_muffLead)
        const prefTargets = prefix ? [prefix + clean, clean] : [clean];
        const regKeys = Object.keys(UNIFIED_V2_REGISTRY);
        for (const t of prefTargets) {
            const matched = regKeys.find(k => normalizeStr(k) === t);
            if (matched) return matched;
        }

        return mappedRaw || mappedClean || 'synth';
    } catch (e) {
        return part === 'bass' ? (isCyberBlues ? 'bass_sabbath_fuzz' : 'bass_blues') : (isCyberBlues ? 'sb_synth' : 'synth');
    }
}

export function normalizeStr(s: any): string {
    return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function keyToMidiRoot(key: string | null | undefined): number | null {
    if (!key) return null;
    const noteMap: Record<string, number> = { 'C':0,'C#':1,'Db':1,'D':2,'D#':3,'Eb':3,'E':4,'F':5,'F#':6,'GB':6,'G':7,'G#':8,'Ab':8,'A':9,'A#':10,'Bb':10,'B':11 };
    const rootName = key.match(/^[A-G][#b]?/)?.[0] || 'C';
    const offset = noteMap[rootName] || 0;
    return 48 + offset;
}

export function getWalkingDegree(epoch: number, seed: number): number {
    const steps = [0, 7, 9, 12, 7, 0, 14, 0]; 
    const idx = calculateMusiNum(epoch, 3, seed, steps.length);
    return steps[idx];
}

export function safeSemitoneToDegree(s: number): string {
    const norm = ((s % 12) + 12) % 12;
    const base = SEMITONE_TO_DEGREE[norm] || 'R';
    if (s >= 12 && base === 'R') return 'R+8';
    return base;
}

export function mergeIdenticalNotes(phrase: any[]): any[] {
    if (!phrase || phrase.length <= 1) return phrase || [];
    const sorted = [...phrase].sort((a, b) => a.t - b.t);
    const merged: any[] = [];
    let current = { ...sorted[0] };
    for (let i = 1; i < sorted.length; i++) {
        const next = sorted[i];
        if (next.deg === current.deg && Math.abs(next.t - (current.t + current.d)) < 0.01) {
            current.d += next.d;
        } else {
            merged.push(current);
            current = { ...next };
        }
    }
    merged.push(current);
    return merged;
}

export function decompressCompactPhrase(compact: number[]): any[] {
    const result = [];
    if (!compact) return [];
    for (let i = 0; i < compact.length; i += 4) {
        result.push({
            t: compact[i], d: compact[i+1],
            deg: DEGREE_KEYS[compact[i+2]] || 'R',
            tech: TECHNIQUE_KEYS[compact[i+3]] || 'pick'
        });
    }
    return result;
}

export function invertPhrase(phrase: any[]): any[] {
    if (phrase.length === 0) return phrase;
    return phrase.map(n => {
        const semitone = DEGREE_TO_SEMITONE[n.deg] || 0;
        const invertedSemitone = -semitone;
        return { ...n, deg: safeSemitoneToDegree(invertedSemitone) };
    });
}

export function retrogradePhrase(phrase: any[]): any[] {
    if (phrase.length === 0) return phrase;
    const maxT = Math.max(...phrase.map(n => n.t + n.d));
    return phrase.map(n => ({ ...n, t: maxT - (n.t + n.d) })).sort((a, b) => a.t - b.t);
}

export function applyRhythmicJitter(phrase: any[], seed: number): any[] {
    return phrase.map((n, i) => {
        const jitter = (calculateMusiNum(i, 3, seed, 3) - 1); 
        return { ...n, t: Math.max(0, n.t + jitter) };
    });
}

export function repairLegacyPhrase(compact: number[]): number[] {
    if (!compact || compact.length === 0) return [];
    const isLegacy = compact.length >= 3 && compact[2] > 20;
    if (!isLegacy) return compact;
    const repaired: number[] = [];
    const BASE_C4 = 60;
    for (let i = 0; i < compact.length; i += 4) {
        const t = compact[i]; const d = compact[i+1]; const midi = compact[i+2];
        const semitone = (midi - BASE_C4) % 12;
        const degName = SEMITONE_TO_DEGREE[semitone < 0 ? semitone + 12 : semitone] || 'R';
        const degIdx = DEGREE_KEYS.indexOf(degName);
        const techIdx = TECHNIQUE_KEYS.indexOf('pick');
        repaired.push(t, d, degIdx, techIdx);
    }
    return repaired;
}

export function normalizePhraseGroup(phrases: any[][]): void {
    let minT = Infinity;
    phrases.forEach(p => p.forEach(n => { if (n.t < minT) minT = n.t; }));
    if (minT !== Infinity && minT > 0) {
        phrases.forEach(p => p.forEach(n => { n.t -= minT; }));
    }
}

export function calculateMusiNum(step: number, base: number = 2, start: number = 0, modulo: number = 8): number {
    if (!isFinite(step) || modulo <= 0) return 0;
    let num = Math.abs(Math.floor(step + start));
    let sum = 0;
    while (num > 0) {
        sum += num % base;
        num = Math.floor(num / base);
    }
    return sum % modulo;
}

export function getScaleForMood(mood: Mood, key: number = 60): number[] {
    const root = key % 12;
    let mode = 'aeolian';
    if (mood === 'joyful' || mood === 'epic') mode = 'ionian';
    if (mood === 'enthusiastic' || mood === 'dreamy') mode = 'lydian';
    if (mood === 'melancholic') mode = 'dorian';
    if (mood === 'anxious') mode = 'phrygian';
    if (mood === 'dark' || mood === 'gloomy') mode = 'aeolian';
    const intervals = MODE_SEMITONES[mode] || MODE_SEMITONES.aeolian;
    return intervals.map(i => (root + i) % 12);
}

export function generateTensionMap(seed: number, totalBars: number, mood: Mood, parts?: any[], genre: Genre | string = 'default'): number[] {
    const { map } = buildArchetypeTensionMap(seed, totalBars, mood, genre, parts);
    return map;
}

export function pickWeightedDeterministic<T>(options: { name?: T, value?: T, weight: number }[], seed: number, epoch: number, offset: number): T {
    if (!options || options.length === 0) return null as any;
    const totalWeight = options.reduce((sum, opt) => sum + opt.weight, 0);
    const fractalVal = calculateMusiNum(epoch, 11, seed + offset, 100);
    const target = (fractalVal / 100) * totalWeight;
    let acc = 0;
    for (const opt of options) { acc += opt.weight; if (target <= acc) return (opt.name || opt.value) as T; }
    return (options[options.length - 1].name || options[options.length - 1].value) as T;
}

export type NormalizedHeritageScale =
    | 'minor'
    | 'major'
    | 'dorian'
    | 'phrygian'
    | 'mixolydian'
    | 'lydian'
    | 'harmonic_minor'
    | 'blues';

export function normalizeHeritageScale(scale?: string | null): NormalizedHeritageScale | null {
    if (!scale) return null;
    const s = String(scale).toLowerCase().trim();
    if (!s) return null;
    if (s.includes('harmonic')) return 'harmonic_minor';
    if (s.includes('phryg')) return 'phrygian';
    if (s.includes('dorian')) return 'dorian';
    if (s.includes('mixo')) return 'mixolydian';
    if (s.includes('lydian')) return 'lydian';
    if (s.includes('blues')) return 'blues';
    if (s.includes('maj') || s.includes('ionian')) return 'major';
    if (s.includes('min') || s.includes('aeol')) return 'minor';
    return null;
}

export function getHeritageHarmonyIntervals(scale?: string | null): number[] {
    switch (normalizeHeritageScale(scale)) {
        case 'major': return [0, 5, 7, 9, 2];
        case 'dorian': return [0, 5, 7, 10, 3];
        case 'phrygian': return [0, 1, 5, 7, 10];
        case 'mixolydian': return [0, 5, 7, 10, 2];
        case 'lydian': return [0, 2, 7, 9, 6];
        case 'harmonic_minor': return [0, 5, 7, 8, 3];
        case 'blues': return [0, 5, 7];
        case 'minor':
        default: return [0, 5, 7, 3, 10];
    }
}

export function getChordTypeForInterval(rootInterval: number, scale?: string | null): 'minor' | 'major' {
    const iv = ((rootInterval % 12) + 12) % 12;
    const norm = normalizeHeritageScale(scale) || 'minor';
    if (norm === 'major' || norm === 'lydian') {
        return [0, 2, 5, 7, 6].includes(iv) && iv !== 2 ? 'major' : 'minor';
    }
    if (norm === 'mixolydian') {
        return [0, 5, 10].includes(iv) ? 'major' : 'minor';
    }
    if (norm === 'dorian') {
        return [3, 5, 10].includes(iv) ? 'major' : 'minor';
    }
    if (norm === 'phrygian') {
        return [1, 3, 8, 10].includes(iv) ? 'major' : 'minor';
    }
    if (norm === 'harmonic_minor') {
        return [3, 7, 8].includes(iv) ? 'major' : 'minor';
    }
    if (norm === 'blues') {
        return 'minor';
    }
    // Natural minor / aeolian
    return [3, 8, 10].includes(iv) ? 'major' : 'minor';
}

export function clampHeritageBpm(
    nativeBpm: number | null | undefined,
    bpmRange?: [number, number] | null,
    fallbackBpm: number = 72
): number {
    const raw = Number(nativeBpm);
    if (!isFinite(raw) || raw < 20 || raw > 300) return fallbackBpm;
    return Math.round(raw);
}

export interface HeritageSuiteMeta {
    nativeRoot?: number | null;
    nativeBpm?: number | null;
    nativeScale?: string | null;
    nativeKey?: string | null;
    bpmRange?: [number, number] | null;
}

export function generateMarkovHarmony(totalBars: number, rootNote: number, seed: number, genre: string, nativeScale?: string | null): GhostChord[] {
    const track: GhostChord[] = [];
    const states = getHeritageHarmonyIntervals(nativeScale);
    let currentBar = 0;
    while (currentBar < totalBars) {
        const dur = [4, 8][calculateMusiNum(currentBar, 3, seed, 2)];
        const interval = currentBar === 0 ? 0 : states[calculateMusiNum(currentBar, 7, seed, states.length)];
        const chordType = getChordTypeForInterval(interval, nativeScale);
        track.push({ rootNote: rootNote + interval, chordType, bar: currentBar, durationBars: Math.min(dur, totalBars - currentBar) });
        currentBar += dur;
    }
    return track;
}

export function generateSuiteDNA(
    totalBars: number,
    mood: Mood,
    initialSeed: number,
    originalRandom: any,
    genre: Genre,
    blueprintParts: any[],
    heritageMeta?: HeritageSuiteMeta
): SuiteDNA {
    let key = 40 + calculateMidiRoot(initialSeed);
    if (heritageMeta?.nativeRoot !== null && heritageMeta?.nativeRoot !== undefined && isFinite(heritageMeta.nativeRoot)) {
        // Normalize Heritage root cleanly into MIDI octave 40..51 matching existing harmony range
        let normalized = Math.round(heritageMeta.nativeRoot);
        while (normalized > 51) normalized -= 12;
        while (normalized < 40) normalized += 12;
        key = normalized;
    }

    const effectiveScale = normalizeHeritageScale(heritageMeta?.nativeScale);
    const harmonyTrack = generateMarkovHarmony(totalBars, key, initialSeed, genre, effectiveScale);
    const baseTempo = clampHeritageBpm(heritageMeta?.nativeBpm, heritageMeta?.bpmRange, 72);
    const tensionMap = generateTensionMap(initialSeed, totalBars, mood, blueprintParts, genre);

    return {
        harmonyTrack,
        baseTempo,
        rhythmicFeel: 'shuffle',
        bassStyle: 'walking',
        drumStyle: 'shuffle_A',
        soloPlanMap: new Map(),
        tensionMap,
        activeAnchorRoot: heritageMeta?.nativeRoot ?? null,
        activeAnchorBpm: heritageMeta?.nativeBpm ?? null,
        activeAnchorScale: effectiveScale,
        nativeKey: heritageMeta?.nativeKey ?? null,
        nativeScale: effectiveScale
    };
}

function calculateMidiRoot(seed: number): number {
    const notes = [0, 1, 2, 3, 4, 5, 7, 8, 9, 10];
    return notes[seed % notes.length];
}

export function normalizeEventType(event: FractalEvent): Set<string> {
  const t = event.type || 'melody';
  return new Set(Array.isArray(t) ? t : [t]);
}
