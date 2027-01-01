/**
 * @fileOverview Ambient Brain V141.0 — "Slow Fusion Wright Organ-Pad Canvas (Shine On / Echoes / Us & Them)".
 * #ЧТО:
 *   - В `accompaniment` и `pianoAccompaniment` подключено 8-тактовое противофазное чередование
 *     органа и тёплого пэда (`getAmbientOrganPadPair`: `synth_ambient_pad_lush`, `organ_soft_jazz`, `organ`, `synth`, `ep_rhodes`).
 *   - В `accompaniment` играет дышащая 2–3-голосная органно-пэдовая фактура (с контролируемым хвостом
 *     `isAmbientPad: true, hand: 'left'`, без наслоения аккордов); поверх Heritage-аккомпанемента
 *     добавляется мягкое 1-голосное дыхание пэда (итого не более 3 голосов за такт).
 *   - Вся логика мелодии (Heritage, `renderAmbientFallbackMelody`, `renderAmbientMiniSolo`, нуарные камео `sax_tenor`)
 *     сохранена полностью без изменений.
 * #ЗАЧЕМ: Пользователь попросил больше дышащих органно-пэдовых структур в аккомпанементе Slow Fusion
 *         по референсам *Shine On You Crazy Diamond*, *Echoes* и *Us and Them* с сохранением мелодики.
 * #ЭФФЕКТ: Обволакивающее дышащее органно-пэдовое полотно, на фоне которого свободно парит мелодия.
 */
import type {
    FractalEvent,
    GhostChord,
    Mood,
    SuiteDNA,
    NavigationInfo,
    InstrumentHints,
    InstrumentPart,
    Genre
} from '@/types/music';
import type { Dynamics, Phrasing, Technique } from '@/types/fractal';
import {
    calculateMusiNum,
    DEGREE_TO_SEMITONE,
    decompressCompactPhrase,
    mergeIdenticalNotes,
    resolveSemanticTimbre,
    TICKS_PER_BAR,
    TICK_TO_BEAT,
    normalizeStr,
    applyRhythmicJitter
} from './music-theory';
import { ShadowBassist } from './shadow-bassist';
import { UNIFIED_V2_REGISTRY } from './presets-v2';
import {
    adaptMasterpieceCameo,
    getAmbientOrganPadPair,
    getAmbientStyleProfile,
    renderAmbientArpeggio,
    renderAmbientBass,
    renderAmbientFallbackMelody,
    renderAmbientHarmonySpice,
    renderAmbientMiniSolo,
    renderAmbientPadChords,
    renderAmbientPercussion,
    renderAmbientPianoRun,
    wrapAmbientNote,
    type AmbientStyleProfile
} from './ambient-styles';

const PLAYABLE_MELODY_SAMPLERS = new Set(['blackAcoustic', 'telecaster', 'darkTelecaster', 'cs80', 'sax_tenor', 'sax_baritone']);
const NOIR_SAX_MOODS = new Set<Mood>(['dark', 'melancholic', 'contemplative', 'dreamy']);

export interface AmbientBrainConfig {
    activeAnchorId?: string | null;
    useHeritage?: boolean;
    cloudAxioms?: any[];
    selectedCompositionIds?: string[];
    activeAnchorRoot?: number | null;
    isImprovising?: boolean;
}

export class AmbientBrain {
    private seed: number = 0;
    private mood: Mood = 'calm';
    private genre: Genre = 'ambient';
    private config: AmbientBrainConfig = {};
    private random: { next: () => number; nextInt: (max: number) => number; };

    private sessionAnchorId: string | null = null;
    private currentTrackName: string = 'Shine On Horizon';
    private currentMutationType: string = 'none';

    private currentMelodyAxiom: { phrase: any[], id: string, bars: number, preferredInstrument?: string } | null = null;
    private currentBassAxiom: { phrase: any[], id: string } | null = null;
    private currentAccompAxioms: any[] = [];
    private currentAxiomMaxTick: number = 64;

    private sessionAxiomHistory: string[] = [];
    private soloistBusyUntilBar: number = 0;
    private axiomStartEpoch: number = 0;
    private nextMischiefBar: number = 4;
    private lastMischiefKind: 'none' | 'piano_run' | 'mini_solo' = 'none';

    constructor(seed: number = 1337, mood: Mood = 'calm', genre: Genre = 'ambient', useHeritage: boolean = true) {
        this.random = this.createSeededRandom(seed);
        this.seed = seed;
        this.mood = mood;
        this.genre = genre;
        this.config = { useHeritage, cloudAxioms: [], selectedCompositionIds: [] };
        this.currentAccompAxioms = [];
        this.currentTrackName = getAmbientStyleProfile(mood).label;
        this.nextMischiefBar = 4 + calculateMusiNum(seed, 19, mood.length, 3);
    }

    private createSeededRandom(seed: number) {
        let s = seed;
        return {
            next: () => { s = (s * 9301 + 49297) % 233280; return s / 233280; },
            nextInt: (max: number) => { s = (s * 9301 + 49297) % 233280; return Math.floor((s / 233280) * max); }
        };
    }

    public updateCloudAxioms(axioms: any[], activeAnchorId: string | null, useHeritage: boolean, axiomHistory: string[], selectedCompositionIds?: string[]) {
        const wasEmpty = !this.config.cloudAxioms || this.config.cloudAxioms.length === 0;
        const anchorChanged = (activeAnchorId ?? null) !== (this.config.activeAnchorId ?? null);
        const heritageChanged = (useHeritage ?? true) !== (this.config.useHeritage ?? true);
        this.config.cloudAxioms = axioms || [];
        this.config.activeAnchorId = activeAnchorId ?? null;
        this.config.useHeritage = useHeritage ?? true;
        this.sessionAxiomHistory = axiomHistory || [];
        this.config.selectedCompositionIds = selectedCompositionIds || [];
        if (this.config.activeAnchorId === null) this.sessionAnchorId = null;
        if ((wasEmpty || anchorChanged || heritageChanged) && this.config.cloudAxioms.length > 0 && this.config.useHeritage) {
            this.soloistBusyUntilBar = -1;
        }
    }

    private constrainBassOctave(midi: number): number {
        let note = midi;
        if (!isFinite(note)) return 36;
        while (note < 28) note += 12;
        while (note > 48) note -= 12;
        return note;
    }

    /**
     * Жёсткое правило «одним пальцем» для одной руки: не более 1 ноты на тайм-слот,
     * обрезка длительности предыдущей ноты перед следующей и кап числа нот за такт.
     */
    private enforceOneFinger(events: FractalEvent[], maxNotes: number, prefer: 'low' | 'high'): FractalEvent[] {
        if (!events || events.length === 0) return [];
        const bySlot = new Map<number, FractalEvent>();
        for (const ev of events) {
            if (!ev || !isFinite(ev.time) || !isFinite(ev.note)) continue;
            const slot = Math.round(ev.time * 8);
            const prev = bySlot.get(slot);
            if (!prev) {
                bySlot.set(slot, ev);
            } else {
                const betterPitch = prefer === 'low' ? ev.note < prev.note : ev.note > prev.note;
                const samePitch = ev.note === prev.note;
                if (betterPitch || (samePitch && (ev.weight ?? 0) > (prev.weight ?? 0))) {
                    bySlot.set(slot, ev);
                }
            }
        }
        const sorted = Array.from(bySlot.values()).sort((a, b) => a.time - b.time);
        const capped = sorted.slice(0, Math.max(1, maxNotes));
        for (let i = 0; i < capped.length - 1; i++) {
            const cur = capped[i];
            const next = capped[i + 1];
            const gap = next.time - cur.time;
            if (gap > 0 && cur.duration >= gap) {
                capped[i] = { ...cur, duration: Math.max(0.08, gap * 0.95) };
            }
        }
        return capped;
    }

    private getMosaicIndex(epoch: number, startEpoch: number, totalBars: number): number {
        if (totalBars <= 0) return 0;
        const startOffset = calculateMusiNum(this.seed, 13, 0, totalBars);
        return (Math.abs(epoch - startEpoch) + startOffset) % totalBars;
    }

    private phraseBarCount(phrase: any[]): number {
        if (!phrase || phrase.length === 0) return 4;
        let maxT = 0;
        for (const n of phrase) if (n.t > maxT) maxT = n.t;
        return Math.max(1, Math.floor(maxT / TICKS_PER_BAR) + 1);
    }

    private applyMutationLogic(phrase: any[], seed: number): any[] {
        // Сохраняем узнаваемость прог-мотива: только редкий мягкий jitter без destruct-инверсий.
        if (this.currentMutationType === 'jitter') return applyRhythmicJitter([...phrase], seed);
        return [...phrase];
    }

    private selectNextAxioms(epoch: number): number | undefined {
        if (!this.config.useHeritage || !this.config.cloudAxioms || this.config.cloudAxioms.length === 0) return undefined;

        this.currentMelodyAxiom = null;
        this.currentBassAxiom = null;
        this.currentAccompAxioms = [];

        const poolToUse = this.config.cloudAxioms.filter(ax => ax && ax.ignored !== true);
        let effectiveAnchor = this.config.activeAnchorId ? normalizeStr(this.config.activeAnchorId) : this.sessionAnchorId;

        let filteredPool = effectiveAnchor
            ? poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor)
            : poolToUse.filter(ax => (Array.isArray(ax.genre) ? ax.genre : [ax.genre]).some((g: any) => String(g || '').toLowerCase() === 'ambient'));

        if (filteredPool.length > 0) {
            let basePool = filteredPool.filter(ax => ax.role === 'melody');
            if (basePool.length === 0) basePool = filteredPool.filter(ax => ax.role && ax.role.toLowerCase().includes('accomp'));

            if (basePool.length > 0) {
                if (!effectiveAnchor) {
                    const firstChoice = basePool[calculateMusiNum(this.seed, 17, 0, basePool.length)];
                    if (firstChoice) {
                        this.sessionAnchorId = normalizeStr(firstChoice.compositionId);
                        effectiveAnchor = this.sessionAnchorId;
                        filteredPool = poolToUse.filter(ax => normalizeStr(ax.compositionId) === effectiveAnchor);
                        let anchorBase = filteredPool.filter(ax => ax.role === 'melody');
                        if (anchorBase.length === 0) anchorBase = filteredPool.filter(ax => ax.role && ax.role.toLowerCase().includes('accomp'));
                        if (anchorBase.length > 0) basePool = anchorBase;
                    }
                }
                const selected = basePool.find(ax => !this.sessionAxiomHistory.includes(ax.id)) || basePool[0];
                if (selected) {
                    this.sessionAxiomHistory.push(selected.id);
                    this.currentTrackName = selected.compositionId || getAmbientStyleProfile(this.mood).label;
                    const cid = normalizeStr(selected.compositionId);

                    const mPhrase = mergeIdenticalNotes(decompressCompactPhrase(selected.phrase));
                    this.currentMelodyAxiom = { ...selected, phrase: mPhrase };
                    const actualBars = selected.bars || this.phraseBarCount(mPhrase);

                    const bass = poolToUse.find(ax => ax.role === 'bass' && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset);
                    this.currentBassAxiom = bass ? { ...bass, phrase: decompressCompactPhrase(bass.phrase), id: bass.id } : null;

                    this.currentAccompAxioms = poolToUse
                        .filter(ax => (ax.role && (ax.role.toLowerCase().includes('accomp') || ax.role.toLowerCase().includes('piano'))) && normalizeStr(ax.compositionId) === cid && ax.barOffset === selected.barOffset)
                        .map(ax => ({ ...ax, phrase: decompressCompactPhrase(ax.phrase) }));

                    this.currentAxiomMaxTick = actualBars * TICKS_PER_BAR;
                    this.axiomStartEpoch = epoch;
                    this.soloistBusyUntilBar = epoch + Math.max(4, actualBars);
                    const rawBpm = Number(selected.nativeBpm ?? selected.bpm);
                    return isFinite(rawBpm) && rawBpm > 0 ? rawBpm : undefined;
                }
            }
        }
        this.soloistBusyUntilBar = epoch + 4;
        return undefined;
    }

    public generateBar(epoch: number, resChord: GhostChord, navInfo: NavigationInfo, dna: SuiteDNA, hints: InstrumentHints): any {
        const tension = dna.tensionMap?.[epoch] ?? 0.35;
        const profile = getAmbientStyleProfile(this.mood);
        let newBpm: number | undefined;
        if (epoch >= this.soloistBusyUntilBar) newBpm = this.selectNextAxioms(epoch);

        if (epoch % 4 === 0) {
            const idx = calculateMusiNum(epoch, 29, this.seed, profile.mutationPool.length);
            this.currentMutationType = profile.mutationPool[idx];
        }

        const events: FractalEvent[] = [];
        const instrumentOverrides: Partial<InstrumentHints> = {};

        const ensembleTotalBars = Math.max(1, Math.ceil(this.currentAxiomMaxTick / TICKS_PER_BAR));
        const ensembleAnchor = this.axiomStartEpoch || 0;
        const mosaicBar = this.getMosaicIndex(epoch, ensembleAnchor, ensembleTotalBars);

        const { padTimbre, upperTimbre } = getAmbientOrganPadPair(epoch, profile, this.seed);

        // 1. ACCOMPANIMENT = дышащее органно-пэдовое полотно (2–3 мягких голоса с контролируемым хвостом)
        let accompEvents: FractalEvent[] = [];
        let heritageAccompEvents: FractalEvent[] = [];
        if (hints.accompaniment) {
            instrumentOverrides.accompaniment = padTimbre;

            if (this.random.next() <= profile.accompBarChance) {
                this.currentAccompAxioms.forEach(ax => {
                    const role = String(ax.role || '').toLowerCase();
                    if (role.includes('piano')) return;
                    const layer = this.renderHeritageLayer(resChord, epoch, ax.phrase, 'accompaniment', tension, mosaicBar, profile);
                    heritageAccompEvents.push(...layer.map(ev => ({ ...ev, weight: Math.min(ev.weight, 0.42) })));
                });
            }

            const padEvents = renderAmbientPadChords(epoch, resChord, tension, profile, this.seed, padTimbre);
            if (heritageAccompEvents.length > 0) {
                const keptHeritage = this.enforceOneFinger(heritageAccompEvents, 2, 'low').map(ev => ({
                    ...ev,
                    params: {
                        ...(ev.params || {}),
                        isOneFinger: true,
                        hand: 'left',
                        isAmbientPad: true,
                        isOrganPadBreath: true,
                        release: Math.min(ev.params?.release ?? 1.15, 1.25),
                    },
                }));
                // Добавляем 1 нижнюю дышащую опору пэда/органа, чтобы полотно не проваливалось под Heritage
                const breathAnchor = padEvents[0]
                    ? [{ ...padEvents[0], weight: Math.min(padEvents[0].weight ?? 0.34, 0.36) }]
                    : [];
                accompEvents = [...keptHeritage, ...breathAnchor].slice(0, 3);
            } else {
                accompEvents = padEvents.slice(0, 3);
            }
            events.push(...accompEvents);
        }

        // --- ЛЁГКОЕ МУЗЫКАЛЬНОЕ «ХУЛИГАНСТВО» (пробежка по пианино / короткое соло / камео из мастерписа) ---
        let mischiefKind: 'none' | 'piano_run' | 'mini_solo' = 'none';
        let mischiefLabel: string | undefined;
        if (epoch >= this.nextMischiefBar && (hints.pianoAccompaniment || hints.melody)) {
            const wantPiano = hints.pianoAccompaniment && (this.lastMischiefKind === 'mini_solo' || !hints.melody || (this.lastMischiefKind === 'none' && this.random.next() < 0.55));
            mischiefKind = wantPiano ? 'piano_run' : 'mini_solo';
            this.lastMischiefKind = mischiefKind;
            const span = Math.max(0, profile.mischiefCooldownMax - profile.mischiefCooldownMin);
            const waitBars = profile.mischiefCooldownMin + 4 + Math.floor(this.random.next() * (span + 1));
            this.nextMischiefBar = epoch + waitBars;
        }

        // 2. PIANO ACCOMPANIMENT = противофазный органно-пэдовый подголосок или деликатные капли Rhodes
        if (hints.pianoAccompaniment) {
            instrumentOverrides.pianoAccompaniment = upperTimbre;
            let rawPianoEvents: FractalEvent[] = [];
            const isPianoRun = mischiefKind === 'piano_run';
            const isUpperOrganOrPad = upperTimbre.includes('organ') || upperTimbre.includes('pad') || upperTimbre === 'synth';
            if (isPianoRun) {
                const run = renderAmbientPianoRun(epoch, resChord, tension, profile, this.seed);
                mischiefLabel = run.label;
                rawPianoEvents = run.events;
            } else {
                const pianoAxioms = this.currentAccompAxioms.filter(ax => String(ax.role || '').toLowerCase().includes('piano'));
                pianoAxioms.forEach(ax => {
                    rawPianoEvents.push(...this.renderHeritageLayer(resChord, epoch, ax.phrase, 'pianoAccompaniment', tension, mosaicBar, profile));
                });
                if (rawPianoEvents.length === 0) {
                    rawPianoEvents = renderAmbientArpeggio(epoch, resChord, tension, profile, this.seed, upperTimbre);
                }
            }
            const pianoEvents = (isUpperOrganOrPad && !isPianoRun
                ? rawPianoEvents.slice(0, 2)
                : this.enforceOneFinger(rawPianoEvents, isPianoRun ? 7 : 4, 'high')
            ).map(ev => ({
                ...ev,
                params: {
                    ...(ev.params || {}),
                    isOneFinger: true,
                    hand: 'right',
                    release: Math.min(ev.params?.release ?? (isUpperOrganOrPad ? 1.05 : 0.85), isUpperOrganOrPad ? 1.15 : 0.92),
                },
            }));
            events.push(...pianoEvents);
        }

        // 3. BASS = чистый 1–2-нотный фундамент (НИКОГДА не дублирует аккорды пэда в суб-бас!)
        if (hints.bass) {
            const hBass = this.currentBassAxiom
                ? this.renderHeritageLayer(resChord, epoch, this.currentBassAxiom.phrase, 'bass', tension, mosaicBar, profile)
                : [];
            const gBass = renderAmbientBass(epoch, resChord, tension, profile, (n) => this.constrainBassOctave(n));
            const finalBass = ShadowBassist.render(
                [],
                hBass,
                gBass,
                (n) => this.constrainBassOctave(n),
                navInfo,
                resChord.rootNote,
                'ambient',
                epoch,
                tension
            );
            events.push(...finalBass);
        }

        // 4. MELODY = парящая психоделическо-прогрессивная тема (или короткое соло / камео из мастерписа!)
        if (hints.melody) {
            const melodyTimbre = tension > 0.65 ? profile.melodyPeakTimbre : profile.melodyDefaultTimbre;
            let melodyEvents: FractalEvent[] = [];
            if (mischiefKind === 'mini_solo') {
                const useTenorSaxCameo = NOIR_SAX_MOODS.has(this.mood) && (Math.abs(this.seed + epoch * 13) % 4 === 0);
                instrumentOverrides.melody = useTenorSaxCameo
                    ? 'sax_tenor'
                    : (profile.melodyDefaultTimbre === 'guitar_muffLead' ? 'guitar_shineOn' : melodyTimbre);
                const cameo = this.tryBuildMasterpieceCameo(epoch, resChord, tension, profile);
                const solo = cameo || renderAmbientMiniSolo(epoch, resChord, tension, profile, this.seed);
                if (useTenorSaxCameo && solo.events.length > 0) {
                    const bestBySlot = new Map<number, FractalEvent>();
                    for (const ev of solo.events) {
                        let note = Math.round(ev.note);
                        while (note < 48) note += 12;
                        while (note > 72) note -= 12;
                        const shaped: FractalEvent = {
                            ...ev,
                            note,
                            duration: Math.min(4.5, Math.max(0.55, (ev.duration || 0.8) * 1.18)),
                            phrasing: 'legato' as Phrasing,
                            params: { ...(ev.params || {}), attack: 0.14, release: 1.1, drive: 0 }
                        };
                        const slot = Math.round(shaped.time * 10);
                        const prev = bestBySlot.get(slot);
                        if (!prev || (shaped.weight ?? 0) > (prev.weight ?? 0)) {
                            bestBySlot.set(slot, shaped);
                        }
                    }
                    melodyEvents = Array.from(bestBySlot.values()).sort((a, b) => a.time - b.time);
                    mischiefLabel = `Tenor Sax · ${solo.label}`;
                } else {
                    mischiefLabel = solo.label;
                    melodyEvents = solo.events;
                }
            } else if (this.currentMelodyAxiom) {
                const resolved = this.currentMelodyAxiom.preferredInstrument
                    ? resolveSemanticTimbre(this.currentMelodyAxiom.preferredInstrument, tension, 'melody', 'ambient')
                    : melodyTimbre;
                instrumentOverrides.melody = (PLAYABLE_MELODY_SAMPLERS.has(resolved) || resolved in UNIFIED_V2_REGISTRY)
                    ? resolved
                    : melodyTimbre;
                melodyEvents = this.renderHeritageLayer(resChord, epoch, this.currentMelodyAxiom.phrase, 'melody', tension, mosaicBar, profile);
            }
            if (melodyEvents.length === 0) {
                instrumentOverrides.melody = melodyTimbre;
                melodyEvents = renderAmbientFallbackMelody(epoch, resChord, tension, profile, this.seed);
            }
            events.push(...melodyEvents);
        }

        // 5. HARMONY = ТОЛЬКО «перчик» теневой ритм-гитары (guitarChords / yamahaChords / telecasterChords)
        if (hints.harmony) {
            const spice = renderAmbientHarmonySpice(epoch, resChord, tension, profile, this.seed);
            if (spice) {
                instrumentOverrides.harmony = spice.timbre;
                events.push(...spice.events);
            }
        }

        // 6. ПЕРКУССИЯ вместо обычных ударных (perc, tube, bell, cowbell, brush, мягкие томы)
        events.push(...renderAmbientPercussion(epoch, tension, profile, this.seed));

        // 7. Дальние ландшафты: редкие texture / glass / sparkles (без спама голосами)
        events.push(...this.renderAtmosphericEvents(epoch, tension));

        return {
            events,
            tension,
            trackName: this.currentTrackName,
            newBpm,
            instrumentOverrides,
            activeAxioms: {
                ensemble: profile.label,
                ...(mischiefLabel ? { mischief: mischiefLabel } : {})
            }
        };
    }

    private tryBuildMasterpieceCameo(
        epoch: number,
        chord: GhostChord,
        tension: number,
        profile: AmbientStyleProfile
    ): { events: FractalEvent[]; label: string } | null {
        const pool = (this.config.cloudAxioms || []).filter(ax =>
            ax && ax.ignored !== true && ax.phrase &&
            (ax.role === 'melody' || String(ax.role || '').toLowerCase().includes('piano')) &&
            ax.id !== this.currentMelodyAxiom?.id
        );
        if (pool.length === 0 || this.random.next() > 0.48) return null;

        const chosen = pool[calculateMusiNum(epoch, 37, this.seed, pool.length)];
        const phrase = Array.isArray(chosen.phrase) && typeof chosen.phrase[0] === 'object'
            ? chosen.phrase
            : decompressCompactPhrase(chosen.phrase);
        const label = chosen.compositionId || 'Masterpiece';
        return adaptMasterpieceCameo(phrase, chord, tension, profile, this.seed, epoch, label);
    }

    private renderHeritageLayer(
        chord: GhostChord,
        epoch: number,
        phrase: any[],
        type: InstrumentPart,
        tension: number,
        mosaicBar: number,
        profile: AmbientStyleProfile
    ): FractalEvent[] {
        const mutated = this.applyMutationLogic(phrase, this.seed + epoch);
        const localBarCount = this.phraseBarCount(mutated);
        const offset = (Math.abs(mosaicBar) % localBarCount) * TICKS_PER_BAR;

        const isAccomp = type === 'accompaniment' || type === 'pianoAccompaniment';
        const isMelody = type === 'melody';

        const melodyProfile: AmbientStyleProfile = isMelody
            ? { ...profile, melodyFloor: Math.max(profile.melodyFloor, 62), melodyCeiling: Math.max(profile.melodyCeiling, 83) }
            : profile;

        const barNotes = mutated.filter(n => n.t >= offset && n.t < offset + TICKS_PER_BAR);
        return barNotes
            .map((n, idx) => {
                const tickInBar = n.t - offset;
                if (isAccomp && this.random.next() > profile.accompKeepProb) return null;

                const rawMidi = type === 'bass'
                    ? chord.rootNote - 12 + (DEGREE_TO_SEMITONE[n.deg] || 0)
                    : chord.rootNote + 12 + (DEGREE_TO_SEMITONE[n.deg] || 0);

                const isLastOrLong = idx === barNotes.length - 1 || (n.d || 0) >= 6;
                const tech: Technique = isMelody
                    ? ((n.tech || (isLastOrLong ? 'vb' : (idx === 0 ? 'swell' : 'hit'))) as Technique)
                    : 'swell';
                const dyn: Dynamics = isMelody
                    ? ((isLastOrLong || tension > 0.58) ? 'mf' : 'mp')
                    : 'p';

                return {
                    type,
                    note: type === 'bass' ? this.constrainBassOctave(rawMidi) : wrapAmbientNote(rawMidi, melodyProfile),
                    time: tickInBar * TICK_TO_BEAT,
                    duration: Math.max(isMelody ? 0.85 : 0.35, n.d * TICK_TO_BEAT),
                    weight: isMelody
                        ? Math.min(1.02, (isLastOrLong ? 0.90 : 0.82) + tension * 0.12)
                        : (type === 'pianoAccompaniment' ? 0.44 : 0.48),
                    technique: tech,
                    dynamics: dyn,
                    phrasing: 'legato' as Phrasing,
                    params: {
                        attack: isMelody ? Math.min(profile.melodyAttack, 0.03) : (type === 'accompaniment' ? 0.35 : 0.04),
                        release: isMelody ? Math.min(profile.melodyRelease, 3.2) : (type === 'accompaniment' ? 1.15 : 0.8),
                        ...(isAccomp ? {
                            isOneFinger: true,
                            hand: type === 'accompaniment' ? 'left' : 'right',
                            ...(type === 'accompaniment' ? { isAmbientPad: true } : {}),
                        } : {}),
                    }
                };
            })
            .filter(Boolean) as FractalEvent[];
    }

    private renderAtmosphericEvents(epoch: number, tension: number): FractalEvent[] {
        const events: FractalEvent[] = [];
        if (this.random.next() < 0.14) {
            events.push({
                type: 'sfx' as any,
                note: 60,
                time: this.random.next() * 2.5,
                duration: 3.6,
                weight: 0.36,
                technique: 'hit' as Technique,
                dynamics: 'p',
                phrasing: 'legato',
                params: {
                    rules: {
                        categories: [
                            { name: 'texture', weight: 0.50 },
                            { name: 'glass', weight: 0.30 },
                            { name: 'wood', weight: 0.12 },
                            { name: 'bongo', weight: 0.05 },
                            { name: 'laser', weight: 0.02 },
                            { name: 'voice', weight: 0.01 }
                        ]
                    }
                }
            });
        }
        if (this.random.next() < 0.22) {
            const sparkleCount = 2;
            for (let i = 0; i < sparkleCount; i++) {
                events.push({
                    type: 'sparkles' as any,
                    note: 60 + i,
                    time: 0.5 + i * 1.8,
                    duration: 2.8,
                    weight: 0.42,
                    technique: 'hit' as Technique,
                    dynamics: 'p',
                    phrasing: 'legato'
                });
            }
        }
        return events;
    }
}
