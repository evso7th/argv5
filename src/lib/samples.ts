import type { Note, MelodyInstrument, InstrumentType } from "@/types/music";

type VelocitySample = {
    velocity: number;
    file: string;
};

/**
 * #ЗАЧЕМ: Библиотека сэмплов фортепиано.
 * #ЧТО: ПЛАН №3500 — Восстановление ноты A2 согласно assets_registry.txt.
 */
export const PIANO_SAMPLES: Record<string, string> = {
    'D6': '/assets/piano_samples/448604__piano_sust_pedal__d6.ogg',
    'G7': '/assets/piano_samples/448556__piano_sust_pedal__g7.ogg',
    'B7': '/assets/piano_samples/448535__piano_sust_pedal__b7.ogg',
    'G1': '/assets/piano_samples/448591__piano_sust_pedal__g1.ogg',
    'D5': '/assets/piano_samples/448619__piano_sust_pedal__d5.ogg',
    'A1': '/assets/piano_samples/448578__piano_sust_pedal__a1.ogg',
    'A0': '/assets/piano_samples/448579__piano_sust_pedal__a0.ogg',
    'E7': '/assets/piano_samples/448610__piano_sust_pedal__e7.ogg',
    'F1': '/assets/piano_samples/448586__piano_sust_pedal__f1.ogg',
    'E5': '/assets/piano_samples/448612__piano_sust_pedal__e5.ogg',
    'A7': '/assets/piano_samples/448566__piano_sust_pedal__a7.ogg',
    'G4': '/assets/piano_samples/448592__piano_sust_pedal__g4.ogg',
    'C5': '/assets/piano_samples/448532__piano_sust_pedal__c5.ogg',
    'A3': '/assets/piano_samples/448562__piano_sust_pedal__a3.ogg',
    'A2': '/assets/piano_samples/448571__piano_sust_pedal__a2.ogg', // ВОССТАНОВЛЕНО
    'C2': '/assets/piano_samples/448547__piano_sust_pedal__c2.ogg',
    'F5': '/assets/piano_samples/448582__piano_sust_pedal__f5.ogg',
    'C3': '/assets/piano_samples/448538__piano_sust_pedal__c3.ogg',
    'E1': '/assets/piano_samples/448616__piano_sust_pedal__e1.ogg',
    'G3': '/assets/piano_samples/448593__piano_sust_pedal__g3.ogg',
    'F6': '/assets/piano_samples/448583__piano_sust_pedal__f6.ogg',
    'D2': '/assets/piano_samples/448607__piano_sust_pedal__d2.ogg',
    'E6': '/assets/piano_samples/448611__piano_sust_pedal__e6.ogg',
    'G2': '/assets/piano_samples/448590__piano_sust_pedal__g2.ogg',
    'A5': '/assets/piano_samples/448560__piano_sust_pedal__a5.ogg',
    'F2': '/assets/piano_samples/448588__piano_sust_pedal__f2.ogg',
    'B1': '/assets/piano_samples/448564__piano_sust_pedal__b1.ogg',
    'G5': '/assets/piano_samples/448599__piano_sust_pedal__g5.ogg',
    'E3': '/assets/piano_samples/448614__piano_sust_pedal__e3.ogg',
    'A6': '/assets/piano_samples/448567__piano_sust_pedal__a6.ogg',
    'C1': '/assets/piano_samples/448544__piano_sust_pedal__c1.ogg',
    'E4': '/assets/piano_samples/448613__piano_sust_pedal__e4.ogg',
    'E2': '/assets/piano_samples/448615__piano_sust_pedal__e2.ogg',
    'B6': '/assets/piano_samples/448534__piano_sust_pedal__b6.ogg',
    'F3': '/assets/piano_samples/448589__piano_sust_pedal__f3.ogg',
    'D3': '/assets/piano_samples/448601__piano_sust_pedal__d3.ogg',
    'A4': '/assets/piano_samples/448561__piano_sust_pedal__a4.ogg',
    'D1': '/assets/piano_samples/448606__piano_sust_pedal__d1.ogg',
    'C8': '/assets/piano_samples/448543__piano_sust_pedal__c8.ogg',
    'B2': '/assets/piano_samples/448569__piano_sust_pedal__b2.ogg',
    'B3': '/assets/piano_samples/448568__piano_sust_pedal__b3.ogg',
    'F7': '/assets/piano_samples/448596__piano_sust_pedal__f7.ogg',
    'B4': '/assets/piano_samples/448536__piano_sust_pedal__b4.ogg',
    'C7': '/assets/piano_samples/448550__piano_sust_pedal__c7.ogg',
    'D4': '/assets/piano_samples/448602__piano_sust_pedal__d4.ogg',
    'G6': '/assets/piano_samples/448598__piano_sust_pedal__g6.ogg',
    'F4': '/assets/piano_samples/448585__piano_sust_pedal__f4.ogg',
    'C4': '/assets/piano_samples/448549__piano_sust_pedal__c4.ogg',
    'B5': '/assets/piano_samples/448537__piano_sust_pedal__b5.ogg',
    'C6': '/assets/piano_samples/448533__piano_sust_pedal__c6.ogg',
    'D7': '/assets/piano_samples/448605__piano_sust_pedal__d7.ogg',
    'B0': '/assets/piano_samples/448565__piano_sust_pedal__b0.ogg',
};

/**
 * #ЧТО: Заполненная карта сэмплов скрипки VIOLIN_SAMPLES (24 ноты G2–B5, 32 уникальных MP3, ~1.4 МБ).
 * #ЗАЧЕМ: Подключить реальные сэмплы из public/assets/violin-samples в готовый ViolinSamplerPlayer
 *         (пропущен только дубль e-5 (1).mp3 и обрезанный 8.1K a-3-lowered.mp3).
 * #ЭФФЕКТ: Живая многослойная скрипка (velocity-слои gentle/lowered/base/voiced/vibrating/long)
 *          доступна для слоя harmony в Ambient и других жанрах.
 */
export const VIOLIN_SAMPLES: Record<string, VelocitySample[]> = {
    'G2': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-g-2.mp3' },
    ],
    'A2': [
        { velocity: 0.55, file: '/assets/violin-samples/violin-arco-vibrato-single-a-2-lowered.mp3' },
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-a-2.mp3' },
    ],
    'B2': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-b-2.mp3' },
    ],
    'C3': [
        { velocity: 0.45, file: '/assets/violin-samples/violin-arco-vibrato-single-c-3-gentle.mp3' },
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-c-3.mp3' },
    ],
    'D3': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-d-3.mp3' },
        { velocity: 0.95, file: '/assets/violin-samples/violin-arco-vibrato-single-d-3-vibrating.mp3' },
    ],
    'E3': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-e-3.mp3' },
    ],
    'F3': [
        { velocity: 0.55, file: '/assets/violin-samples/violin-arco-vibrato-single-f-3-lowered.mp3' },
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-f-3.mp3' },
    ],
    'G3': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-g-3.mp3' },
    ],
    'A3': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-a-3.mp3' },
    ],
    'B3': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-b-3.mp3' },
    ],
    'C4': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-c-4.mp3' },
        { velocity: 0.95, file: '/assets/violin-samples/violin-arco-vibrato-single-c-4-voiced.mp3' },
    ],
    'D4': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-d-4.mp3' },
    ],
    'E4': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-e-4.mp3' },
    ],
    'F4': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-f-4.mp3' },
    ],
    'G4': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-g-4.mp3' },
    ],
    'A4': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-a-4.mp3' },
    ],
    'B4': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-b-4.mp3' },
    ],
    'C5': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-c-5.mp3' },
        { velocity: 0.95, file: '/assets/violin-samples/violin-arco-vibrato-single-c-5-vibrating.mp3' },
    ],
    'D5': [
        { velocity: 0.55, file: '/assets/violin-samples/violin-arco-vibrato-single-d-5-lowered.mp3' },
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-d-5.mp3' },
    ],
    'E5': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-e-5.mp3' },
    ],
    'F5': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-f-5.mp3' },
    ],
    'G5': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-g-5.mp3' },
    ],
    'A5': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-a-5.mp3' },
        { velocity: 0.95, file: '/assets/violin-samples/violin-arco-vibrato-single-a-5-long.mp3' },
    ],
    'B5': [
        { velocity: 0.78, file: '/assets/violin-samples/violin-arco-vibrato-single-b-5.mp3' },
    ],
};
export const FLUTE_SAMPLES: Record<string, VelocitySample[]> = {};

export const ACOUSTIC_GUITAR_CHORD_SAMPLES: Record<string, string[]> = {};

export type GuitarTechniqueSamples = {
  pluck?: string;
  pick?: string;
  harm?: string;
};

export const ACOUSTIC_GUITAR_SOLO_SAMPLES: Record<string, GuitarTechniqueSamples> = {
    'E2': {
        pick: '/assets/acoustic_guitar_samples/8396_speedy_clean_e_str_pick.mp3',
        pluck: '/assets/acoustic_guitar_samples/8397_speedy_clean_e_str_pluck.mp3',
        harm: '/assets/acoustic_guitar_samples/8395_speedy_clean_e_harm.mp3'
    },
    'A2': {
        pick: '/assets/acoustic_guitar_samples/8382_speedy_clean_a_str_pick.mp3',
        pluck: '/assets/acoustic_guitar_samples/8383_speedy_clean_a_str_pluck.mp3',
        harm: '/assets/acoustic_guitar_samples/8381_speedy_clean_a_harm.mp3'
    },
    'D3': {
        pick: '/assets/acoustic_guitar_samples/8388_speedy_clean_d_str_pick.mp3',
        pluck: '/assets/acoustic_guitar_samples/8389_speedy_clean_d_str_pluck.mp3',
        harm: '/assets/acoustic_guitar_samples/8387_speedy_clean_d_harm.mp3'
    },
    'G3': {
        pick: '/assets/acoustic_guitar_samples/8402_speedy_clean_g_str_pick.mp3',
        pluck: '/assets/acoustic_guitar_samples/8403_speedy_clean_g_str_pluck.mp3',
        harm: '/assets/acoustic_guitar_samples/8401_speedy_clean_g_harm1.mp3'
    },
    'B3': {
        pick: '/assets/acoustic_guitar_samples/8385_speedy_clean_b_str_pick.mp3',
        pluck: '/assets/acoustic_guitar_samples/8386_speedy_clean_b_str_pluck.mp3',
        harm: '/assets/acoustic_guitar_samples/8384_speedy_clean_b_harm.mp3'
    },
    'E4': {
        pick: '/assets/acoustic_guitar_samples/8393_speedy_clean_e1st_str_pick.mp3',
        pluck: '/assets/acoustic_guitar_samples/8394_speedy_clean_e1st_str_pluck.mp3',
        harm: '/assets/acoustic_guitar_samples/8392_speedy_clean_e1st_harm.mp3'
    },
};

export const ACOUSTIC_GUITAR_SLIDE_SAMPLES: string[] = [
    '/assets/acoustic_guitar_samples/8398_speedy_clean_finger_slide2_delay.mp3',
    '/assets/acoustic_guitar_samples/8399_speedy_clean_finger_slide_delay.mp3'
];

/**
 * #ЧТО: Хроматические карты сэмплов саксофона (MTG Freesound OGG):
 *   - TENOR_SAX_SAMPLES: 33 полутона G#2–E5 (MIDI 44–76), 2 слоя = 66 OGG (4.0 МБ).
 *   - BARITONE_SAX_SAMPLES: 22 полутона C2–A3 (MIDI 36–57), 2 лучших слоя = 44 OGG (~1.8 МБ).
 * #ЗАЧЕМ: Freesound удаляет символ '#' из имён файлов, поэтому привязка к MIDI проверена по ID и букве+октаве.
 * #ЭФФЕКТ: Точная хроматическая интонация тенора и баритона с ленивой загрузкой по требованию.
 */
export const TENOR_SAX_SAMPLES: Record<number, VelocitySample[]> = {
    44: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359181__mtg__sax-tenor-g2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359214__mtg__sax-tenor-g2.ogg' },
    ],
    45: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359182__mtg__sax-tenor-a2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359215__mtg__sax-tenor-a2.ogg' },
    ],
    46: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359183__mtg__sax-tenor-a2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359216__mtg__sax-tenor-a2.ogg' },
    ],
    47: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359184__mtg__sax-tenor-b2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359217__mtg__sax-tenor-b2.ogg' },
    ],
    48: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359185__mtg__sax-tenor-c3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359218__mtg__sax-tenor-c3.ogg' },
    ],
    49: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359186__mtg__sax-tenor-c3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359219__mtg__sax-tenor-c3.ogg' },
    ],
    50: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359187__mtg__sax-tenor-d3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359220__mtg__sax-tenor-d3.ogg' },
    ],
    51: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359188__mtg__sax-tenor-d3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359221__mtg__sax-tenor-d3.ogg' },
    ],
    52: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359189__mtg__sax-tenor-e3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359222__mtg__sax-tenor-e3.ogg' },
    ],
    53: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359190__mtg__sax-tenor-f3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359223__mtg__sax-tenor-f3.ogg' },
    ],
    54: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359191__mtg__sax-tenor-f3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359224__mtg__sax-tenor-f3.ogg' },
    ],
    55: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359192__mtg__sax-tenor-g3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359225__mtg__sax-tenor-g3.ogg' },
    ],
    56: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359193__mtg__sax-tenor-g3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359226__mtg__sax-tenor-g3.ogg' },
    ],
    57: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359194__mtg__sax-tenor-a3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359227__mtg__sax-tenor-a3.ogg' },
    ],
    58: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359195__mtg__sax-tenor-a3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359228__mtg__sax-tenor-a3.ogg' },
    ],
    59: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359196__mtg__sax-tenor-b3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359229__mtg__sax-tenor-b3.ogg' },
    ],
    60: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359197__mtg__sax-tenor-c4.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359230__mtg__sax-tenor-c4.ogg' },
    ],
    61: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359198__mtg__sax-tenor-c4.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359231__mtg__sax-tenor-c4.ogg' },
    ],
    62: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359199__mtg__sax-tenor-d4.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359232__mtg__sax-tenor-d4.ogg' },
    ],
    63: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359200__mtg__sax-tenor-d4.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359233__mtg__sax-tenor-d4.ogg' },
    ],
    64: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359201__mtg__sax-tenor-e4.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359234__mtg__sax-tenor-e4.ogg' },
    ],
    65: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359202__mtg__sax-tenor-f4.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359235__mtg__sax-tenor-f4.ogg' },
    ],
    66: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359203__mtg__sax-tenor-f4.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359236__mtg__sax-tenor-f4.ogg' },
    ],
    67: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359204__mtg__sax-tenor-g4.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359237__mtg__sax-tenor-g4.ogg' },
    ],
    68: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359205__mtg__sax-tenor-g4.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359238__mtg__sax-tenor-g4.ogg' },
    ],
    69: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359206__mtg__sax-tenor-a4.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359239__mtg__sax-tenor-a4.ogg' },
    ],
    70: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359207__mtg__sax-tenor-a4.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359240__mtg__sax-tenor-a4.ogg' },
    ],
    71: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359208__mtg__sax-tenor-b4.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359241__mtg__sax-tenor-b4.ogg' },
    ],
    72: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359209__mtg__sax-tenor-c5.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359242__mtg__sax-tenor-c5.ogg' },
    ],
    73: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359210__mtg__sax-tenor-c5.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359243__mtg__sax-tenor-c5.ogg' },
    ],
    74: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359211__mtg__sax-tenor-d5.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359244__mtg__sax-tenor-d5.ogg' },
    ],
    75: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359212__mtg__sax-tenor-d5.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359245__mtg__sax-tenor-d5.ogg' },
    ],
    76: [
        { velocity: 0.68, file: '/assets/sax-samples/sax-tenor/359213__mtg__sax-tenor-e5.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-tenor/359246__mtg__sax-tenor-e5.ogg' },
    ],
};

export const BARITONE_SAX_SAMPLES: Record<number, VelocitySample[]> = {
    36: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359964__mtg__sax-baritone-c2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/359986__mtg__sax-baritone-c2.ogg' },
    ],
    37: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359965__mtg__sax-baritone-c2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/359987__mtg__sax-baritone-c2.ogg' },
    ],
    38: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359966__mtg__sax-baritone-d2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/359988__mtg__sax-baritone-d2.ogg' },
    ],
    39: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359967__mtg__sax-baritone-d2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/359989__mtg__sax-baritone-d2.ogg' },
    ],
    40: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359968__mtg__sax-baritone-e2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/359990__mtg__sax-baritone-e2.ogg' },
    ],
    41: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359969__mtg__sax-baritone-f2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/359991__mtg__sax-baritone-f2.ogg' },
    ],
    42: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359970__mtg__sax-baritone-f2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/359992__mtg__sax-baritone-f2.ogg' },
    ],
    43: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359971__mtg__sax-baritone-g2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/359993__mtg__sax-baritone-g2.ogg' },
    ],
    44: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359972__mtg__sax-baritone-g2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/359994__mtg__sax-baritone-g2.ogg' },
    ],
    45: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359973__mtg__sax-baritone-a2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/359995__mtg__sax-baritone-a2.ogg' },
    ],
    46: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359974__mtg__sax-baritone-a2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/359996__mtg__sax-baritone-a2.ogg' },
    ],
    47: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359975__mtg__sax-baritone-b2.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/359997__mtg__sax-baritone-b2.ogg' },
    ],
    48: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359976__mtg__sax-baritone-c3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/359998__mtg__sax-baritone-c3.ogg' },
    ],
    49: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359977__mtg__sax-baritone-c3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/359999__mtg__sax-baritone-c3.ogg' },
    ],
    50: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359978__mtg__sax-baritone-d3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/360000__mtg__sax-baritone-d3.ogg' },
    ],
    51: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359979__mtg__sax-baritone-d3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/360001__mtg__sax-baritone-d3.ogg' },
    ],
    52: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359980__mtg__sax-baritone-e3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/360002__mtg__sax-baritone-e3.ogg' },
    ],
    53: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359981__mtg__sax-baritone-f3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/360003__mtg__sax-baritone-f3.ogg' },
    ],
    54: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359982__mtg__sax-baritone-f3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/360004__mtg__sax-baritone-f3.ogg' },
    ],
    55: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359983__mtg__sax-baritone-g3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/360005__mtg__sax-baritone-g3.ogg' },
    ],
    56: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359984__mtg__sax-baritone-g3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/360006__mtg__sax-baritone-g3.ogg' },
    ],
    57: [
        { velocity: 0.62, file: '/assets/sax-samples/sax-baritone/359985__mtg__sax-baritone-a3.ogg' },
        { velocity: 0.96, file: '/assets/sax-samples/sax-baritone/360007__mtg__sax-baritone-a3.ogg' },
    ],
};
