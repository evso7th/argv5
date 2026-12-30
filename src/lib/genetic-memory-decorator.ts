/**
 * @fileOverview Genetic Memory Decorator V4.2 — "Strict Heritage Isolation".
 * #ЧТО: Добавлен опциональный контекст (`useHeritage`, `mood`, `activeAnchorId`, `strictIsolation`).
 *       При `useHeritage === false` декоратор полностью отключается; при `strictIsolation !== false`
 *       пул аксиом предварительно фильтруется по `ignored !== true`, совместимым жанрам и группе настроения.
 * #ЗАЧЕМ: Ранее декоратор подмешивал случайные чужие аксиомы в любой жанр (кроме ambient/psybient)
 *         и даже при выключенном режиме Наследия, нарушая стиль и тональность.
 * #ЭФФЕКТ: Вкрапления памяти теперь всегда соответствуют текущему жанру/настроению и выключаются вместе с Наследием.
 */
import { FractalEvent } from '@/types/music';
import { getGeneticsProfile, getMoodGroup, isGenreCompatible } from './genetics-config';
import { 
    findGeneticFillerAxiom, 
    decompressCompactPhrase, 
    TICK_TO_BEAT, 
    TICKS_PER_BAR, 
    DEGREE_TO_SEMITONE 
} from './music-theory';

interface FillerState {
    axiom: any;
    iteration: number; 
    currentBar: number; 
    maxBars: number;
}

let pianoFillerState: FillerState | null = null;
let melodyFillerState: FillerState | null = null;

export class GeneticMemoryDecorator {
    public static reset() {
        pianoFillerState = null;
        melodyFillerState = null;
    }

    public static fillGaps(
        events: FractalEvent[],
        genre: string,
        tension: number,
        cloudAxioms: any[],
        rootNote: number,
        entropy: number = 0,
        options?: { useHeritage?: boolean; mood?: string; activeAnchorId?: string | null; strictIsolation?: boolean }
    ): FractalEvent[] {
        const isFoundry = genre === 'foundry';
        const isHighEnergy = genre === 'psybient' || isFoundry || genre === 'trance';

        // Уважаем выключение Наследия пользователем.
        if (options?.useHeritage === false) {
            pianoFillerState = null;
            melodyFillerState = null;
            return events;
        }

        // В эмбиенте и нейроспейсе не заливаем паузы случайными чужими аксиомами (ломают тональность и грув).
        const gLower = String(genre).toLowerCase();
        if (gLower === 'ambient' || gLower === 'psybient') {
            pianoFillerState = null;
            melodyFillerState = null;
            return events;
        }

        let eligibleAxioms = Array.isArray(cloudAxioms) ? cloudAxioms : [];
        if (options?.strictIsolation !== false && eligibleAxioms.length > 0) {
            const profile = getGeneticsProfile(genre);
            const moodGroup = options?.mood ? getMoodGroup(options.mood) : null;
            eligibleAxioms = eligibleAxioms.filter((ax) => {
                if (!ax || ax.ignored === true) return false;
                if (!isGenreCompatible(genre, ax.genre, profile.compatibleGenres)) return false;
                if (moodGroup) {
                    const moods = Array.isArray(ax.mood) ? ax.mood : (ax.mood ? [ax.mood] : []);
                    if (moods.length > 0 && !moods.some((m: string) => getMoodGroup(m) === moodGroup)) {
                        return false;
                    }
                }
                return true;
            });
        }

        // --- 1. PIANO FILLER ---
        const hasPiano = events.some(e => e.type === 'pianoAccompaniment');
        if (hasPiano) {
            pianoFillerState = null;
        } else {
            try {
                if (pianoFillerState && pianoFillerState.iteration > 0 && pianoFillerState.iteration % 2 === 0 && pianoFillerState.currentBar === 0) {
                    const candidate = findGeneticFillerAxiom(eligibleAxioms, 'pianoAccompaniment', tension, entropy);
                    if (candidate && candidate.id !== pianoFillerState.axiom.id) {
                        pianoFillerState = this.createState(candidate);
                    }
                }

                if (!pianoFillerState) {
                    const best = findGeneticFillerAxiom(eligibleAxioms, 'pianoAccompaniment', tension, entropy);
                    if (best) pianoFillerState = this.createState(best);
                }
                if (pianoFillerState) {
                    const filler = this.renderCurrentBar(pianoFillerState, 'pianoAccompaniment', rootNote, 24, false, 0.4, entropy);
                    if (filler.length > 0) events.push(...filler);
                    this.advanceState(pianoFillerState);
                    if (pianoFillerState.iteration >= 16) pianoFillerState = null; 
                }
            } catch (e) {
                pianoFillerState = null;
            }
        }

        // --- 2. SHADOW MELODIST ---
        const melodyEvents = events.filter(e => e.type === 'melody');
        const isMelodySilent = melodyEvents.length < 2;

        if (isMelodySilent) {
            try {
                const shadowChance = (Math.sin(entropy * 123.45) + 1) / 2;
                const shouldActivateShadow = shadowChance < 0.35;

                if (shouldActivateShadow) {
                    if (melodyFillerState && melodyFillerState.iteration > 0 && melodyFillerState.iteration % 2 === 0 && melodyFillerState.currentBar === 0) {
                        const candidate = findGeneticFillerAxiom(eligibleAxioms, 'melody', tension, entropy + 100);
                        if (candidate && candidate.id !== melodyFillerState.axiom.id) {
                            melodyFillerState = this.createState(candidate);
                        }
                    }

                    if (!melodyFillerState) {
                        const best = findGeneticFillerAxiom(eligibleAxioms, 'melody', tension, entropy + 100);
                        if (best) melodyFillerState = this.createState(best);
                    }

                    if (melodyFillerState) {
                        const shadowFills = this.renderCurrentBar(
                            melodyFillerState, 
                            'melody', 
                            rootNote, 
                            12, 
                            isHighEnergy, 
                            isFoundry ? 0.6 : 0.5,
                            entropy
                        );
                        
                        if (shadowFills.length > 0) {
                            shadowFills.forEach(f => {
                                if (!f.params) f.params = {};
                                f.params.isShadowMelodist = true;
                                f.pan = (f.pan || 0) + 0.2;
                            });
                            events.push(...shadowFills);
                        } else {
                            melodyFillerState = null;
                        }
                        
                        if (melodyFillerState) {
                            this.advanceState(melodyFillerState);
                            if (melodyFillerState.iteration >= 8) melodyFillerState = null;
                        }
                    }
                }
            } catch (e) {
                melodyFillerState = null;
            }
        } else {
            melodyFillerState = null;
        }

        return events;
    }

    private static createState(axiom: any): FillerState {
        const phrase = decompressCompactPhrase(axiom.phrase);
        let maxT = 0;
        phrase.forEach(n => { if (n.t > maxT) maxT = n.t; });
        const maxBars = Math.max(1, Math.ceil((maxT + 1) / TICKS_PER_BAR));
        
        return {
            axiom,
            iteration: 0,
            currentBar: 0,
            maxBars: maxBars
        };
    }

    private static renderCurrentBar(state: FillerState, type: string, root: number, octShift: number, isHighEnergy: boolean = false, weightMult: number = 0.6, entropy: number = 0): FractalEvent[] {
        if (!state.axiom || !state.axiom.phrase) return [];
        const phrase = decompressCompactPhrase(state.axiom.phrase);
        const barOffset = state.currentBar * TICKS_PER_BAR;
        const barNotes = phrase.filter(n => n.t >= barOffset && n.t < barOffset + TICKS_PER_BAR);

        return barNotes.map((n, i) => {
            const tickInBar = n.t - barOffset;
            const isGolden = [0, 3, 6, 9].includes(tickInBar);
            
            // #ЗАЧЕМ: Ситирование через детерминированный шум на основе энтропии и индекса ноты.
            const sieveNoise = (Math.sin(entropy + i * 78.9) + 1) / 2;
            if (!isGolden && sieveNoise < 0.5) return null;

            return {
                type: type as any,
                note: root + octShift + (DEGREE_TO_SEMITONE[n.deg] || 0),
                time: tickInBar * TICK_TO_BEAT,
                duration: n.d * TICK_TO_BEAT,
                weight: weightMult,
                technique: 'hit' as any,
                dynamics: 'p',
                phrasing: 'legato',
                params: { 
                    isEcho: true, 
                    hpCutoff: isHighEnergy ? 800 : undefined 
                }
            };
        }).filter(Boolean) as FractalEvent[];
    }

    private static advanceState(state: FillerState) {
        state.currentBar++;
        if (state.currentBar >= state.maxBars) {
            state.iteration++;
            state.currentBar = 0;
        }
    }
}
