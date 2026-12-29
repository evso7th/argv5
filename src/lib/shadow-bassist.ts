/**
 * @fileOverview Shadow Bassist V2.1 — "Ensemble Fill Engine".
 * #ЗАЧЕМ: Реализация интеллектуального унисона и жанровых переходов.
 */

import { FractalEvent, NavigationInfo, Technique, Dynamics, Phrasing } from '@/types/music';
import { TICK_TO_BEAT } from './music-theory';

export class ShadowBassist {
    /**
     * Рендерит финальный массив басовых событий.
     */
    public static render(
        accompEvents: FractalEvent[], 
        heritageEvents: FractalEvent[], 
        generativeEvents: FractalEvent[],
        constrainFn: (note: number) => number,
        navInfo?: NavigationInfo,
        rootNote: number = 60,
        genre: string = 'ambient',
        epoch?: number,
        tension: number = 0.5
    ): FractalEvent[] {
        const isTransition = navInfo?.isPartTransition === true;
        const gLower = String(genre).toLowerCase();
        const isBluesTurnaround = typeof epoch === 'number' && gLower.includes('blues') && (epoch % 4 === 3);
        const isPsybientTurnaround = typeof epoch === 'number' && gLower === 'psybient' && (epoch % 8 === 7 || (epoch % 4 === 3 && tension >= 0.65));

        // --- 1. ПОДГОТОВКА УНИСОНА ---
        const unisonEvents: FractalEvent[] = [];
        if (accompEvents.length > 0) {
            const timeMap = new Map<number, FractalEvent>();
            accompEvents.forEach(e => {
                const roundedTime = Math.round(e.time * 100) / 100;
                const existing = timeMap.get(roundedTime);
                if (!existing || e.note < existing.note) {
                    timeMap.set(roundedTime, e);
                }
            });

            Array.from(timeMap.values()).forEach(e => {
                unisonEvents.push({
                    ...e,
                    type: 'bass',
                    note: constrainFn(e.note - 12), 
                    technique: 'pulse',            
                    weight: Math.min(1.1, e.weight * 1.05),
                    params: { ...e.params, isUnison: true }
                });
            });
        }

        // --- 2. ВЫБОР ОСНОВЫ ---
        let baseBass = heritageEvents.length > 0 ? heritageEvents : generativeEvents;

        // --- 3. СЛИЯНИЕ С УНИСОНОМ ---
        let finalMix = [...baseBass];
        if (unisonEvents.length > 0) {
            const seenTimes = new Set(baseBass.map(b => Math.round(b.time * 100) / 100));
            unisonEvents.forEach(u => {
                const roundedU = Math.round(u.time * 100) / 100;
                if (!seenTimes.has(roundedU)) {
                    finalMix.push(u);
                }
            });
        }

        // --- 4. ПРИМЕНЕНИЕ ФИЛЛОВ НА ГРАНИЦАХ И РАЗВОРОТАХ КВАДРАТА ---
        if (isTransition || isBluesTurnaround || isPsybientTurnaround) {
            const fill = this.generateFill(genre, rootNote, constrainFn, epoch ?? 0, tension);
            // Заменяем вторую половину такта филлом, сохраняя грув на 1–2 долях
            finalMix = [...finalMix.filter(e => e.time < 2.0), ...fill];
        }

        return finalMix.sort((a, b) => a.time - b.time);
    }

    /**
     * Генерация жанровых басовых филлов.
     */
    private static generateFill(
        genre: string,
        root: number,
        constrain: (n: number) => number,
        epoch: number = 0,
        tension: number = 0.5
    ): FractalEvent[] {
        const fill: FractalEvent[] = [];
        const g = String(genre).toLowerCase();

        if (g.includes('reggae')) {
            [6, 8, 10, 11].forEach((t, i) => fill.push({
                type: 'bass', note: constrain(root - 12 + [0, 2, 3, 5][i]),
                time: t * TICK_TO_BEAT, duration: 0.3, weight: 1.1, 
                technique: 'pick', dynamics: 'f', phrasing: 'staccato'
            }));
        } else if (g.includes('blues')) {
            // Чередуем восходящий буги-проход, хроматический разворот и нисходящий блюзовый спуск.
            const patterns = [
                { ticks: [6, 7.5, 9, 10.5], offsets: [0, 4, 5, 7], dur: 0.32 },
                { ticks: [6, 8, 9, 10.5], offsets: [0, -2, -3, -5], dur: 0.34 },
                { ticks: [6, 7.5, 9, 10, 11], offsets: [7, 6, 5, 3, 0], dur: 0.24 },
            ];
            const picked = patterns[Math.abs(Math.floor(epoch / 4)) % patterns.length];
            const drive = Math.min(0.42, 0.24 + tension * 0.16);
            picked.ticks.forEach((t, i) => fill.push({
                type: 'bass',
                note: constrain(root - 12 + picked.offsets[i]),
                time: t * TICK_TO_BEAT,
                duration: picked.dur,
                weight: 0.96 + (i === picked.ticks.length - 1 ? 0.12 : 0),
                technique: 'pick',
                dynamics: 'f',
                phrasing: 'staccato',
                params: { isFill: true, attack: 0.008, drive }
            }));
        } else if (g === 'psybient' || g === 'trance' || g === 'foundry') {
            const isPsy = g === 'psybient';
            const offsets = isPsy ? [0, 7, 12, 7] : [0, 12, 0, 12];
            [6, 7.5, 9, 10.5].forEach((t, i) => fill.push({
                type: 'bass',
                note: constrain(root - 12 + offsets[i]),
                time: t * TICK_TO_BEAT,
                duration: isPsy ? 0.22 : 0.15,
                weight: isPsy ? Math.min(1.06, 0.88 + tension * 0.16) : 1.2,
                technique: 'pulse',
                dynamics: isPsy ? 'mf' : 'f',
                phrasing: 'staccato',
                params: { isFill: true, attack: 0.008 }
            }));
        } else {
            fill.push({
                type: 'bass', note: constrain(root - 12),
                time: 6 * TICK_TO_BEAT, duration: 2.0, weight: 0.8,
                technique: 'swell', dynamics: 'p', phrasing: 'legato'
            });
        }

        return fill;
    }
}
