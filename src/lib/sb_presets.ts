/**
 * @fileOverview Cyber Blues Presets Library V2.2 — "Clean B3 + Warm Tube Guitar Separation".
 * #ЗАЧЕМ: По второй записи пользователя (`AuraGroove_2026-12-31__1__01030738.webm`) наложение
 *         жёстких `muff`/`fuzz` овердрайвов (`preGain: 3.0–5.0`) одновременно на гитаре, органе,
 *         Rhodes и басе давало сильную грязь и шипящую интермодуляционную кашу в середине.
 * #ЧТО:
 *   - Все перегрузы переведены с жёсткого квадратичного `muff`/`fuzz` на мягкое ламповое
 *     насыщение `soft` (без кислотного верхнего зуда).
 *   - Органы (`sb_organ*`), Rhodes (`sb_ep_rhodes_warm`) и пэды очищены (`preGain: 1.0`,
 *     `amount: 0.12–0.28`, `hpf: 200–210 Hz`, `mud: -5.5 dB`) — тёплый Hammond B3 ложится
 *     под гитару, не конфликтуя по грязи.
 *   - Гитары держат собранный роковый кранч (`preGain: 1.9–2.4`, `amount: 0.58–0.72`,
 *     `cabCap: 3200–3600 Hz`, `mud: -4.5..-5.0 dB`, `hpf: 105–140 Hz`).
 * #ЭФФЕКТ: Чистое студийное разделение в духе Black Sabbath / Deep Purple: поющая перегруженная
 *          гитара, тёплый собранный B3-орган и плотный не-грязный бас.
 */
export const SB_PRESETS = {
  // ───── PADS & SYNTHS (Dynamic Group: dynamicPad) ─────
  sb_synth: {
    type: 'synth',
    name: 'Cyber Doom Lead',
    volume: 0.54,
    osc: [
      { type: 'sawtooth', detune: -7, octave: -1, gain: 0.58 },
      { type: 'sawtooth', detune: +7, octave: -1, gain: 0.48 },
      { type: 'triangle', detune: 0, octave: -2, gain: 0.42 }
    ],
    noise: { on: false, gain: 0 },
    adsr: { a: 0.006, d: 0.28, s: 0.78, r: 0.34 },
    lpf: { cutoff: 3400, q: 1.8 },
    hpf: 185,
    mud: { freq: 320, gainDb: -4.8 },
    lfo: { rate: 2.2, amount: 320, target: 'filter' },
    drive: { type: 'soft', amount: 0.38, preGain: 1.35, boost: false, cabCap: 3300 },
    reverbMix: 0.04
  },
  sb_synth_ambient_pad_lush: {
    type: 'synth',
    name: 'Cyber Doom Wall',
    volume: 0.48,
    osc: [
      { type: 'sawtooth', detune: -6, octave: -1, gain: 0.55 },
      { type: 'triangle', detune: +6, octave: -1, gain: 0.48 }
    ],
    adsr: { a: 0.08, d: 0.6, s: 0.78, r: 0.68 },
    lpf: { cutoff: 2300, q: 1.3 },
    hpf: 210,
    mud: { freq: 320, gainDb: -5.5 },
    drive: { type: 'soft', amount: 0.22, preGain: 1.0, boost: false, cabCap: 2500 },
    reverbMix: 0.06
  },
  sb_synth_cave_pad: {
    type: 'synth',
    name: 'Cyber Abyssal Wall',
    volume: 0.48,
    osc: [
      { type: 'sawtooth', detune: -8, octave: -1, gain: 0.52 },
      { type: 'sine', detune: 0, octave: -2, gain: 0.56 }
    ],
    adsr: { a: 0.14, d: 0.8, s: 0.80, r: 0.85 },
    lpf: { cutoff: 1900, q: 1.4 },
    hpf: 195,
    mud: { freq: 300, gainDb: -5.5 },
    drive: { type: 'soft', amount: 0.24, preGain: 1.0, boost: false, cabCap: 2300 },
    reverbMix: 0.08
  },

  // ───── ORGANS (Clean/Warm Hammond B3 — NO fizz clash with guitars!) ─────
  sb_organ: {
    type: 'synth',
    name: 'Cyber Warm B3 (Lord)',
    volume: 0.52,
    osc: [
      { type: 'sine', octave: 0, detune: 0, gain: 0.70 },
      { type: 'triangle', octave: 0, detune: 3, gain: 0.34 },
      { type: 'sine', octave: 1, detune: -3, gain: 0.24 },
      { type: 'sine', octave: -1, detune: 0, gain: 0.26 }
    ],
    adsr: { a: 0.008, d: 0.10, s: 0.88, r: 0.26 },
    lpf: { cutoff: 3100, q: 1.4 },
    hpf: 210,
    mud: { freq: 340, gainDb: -5.5 },
    drive: { type: 'soft', amount: 0.22, preGain: 1.0, boost: false, cabCap: 2900 },
    reverbMix: 0.06
  },
  sb_organ_prog: {
    type: 'synth',
    name: 'Cyber Doom Prog B3',
    volume: 0.54,
    osc: [
      { type: 'sine', octave: 0, detune: 0, gain: 0.66 },
      { type: 'triangle', octave: 0, detune: -4, gain: 0.36 },
      { type: 'sawtooth', octave: 1, detune: 4, gain: 0.18 },
      { type: 'sine', octave: -1, detune: 0, gain: 0.24 }
    ],
    adsr: { a: 0.008, d: 0.10, s: 0.88, r: 0.28 },
    lpf: { cutoff: 3200, q: 1.5 },
    hpf: 210,
    mud: { freq: 340, gainDb: -5.5 },
    drive: { type: 'soft', amount: 0.28, preGain: 1.0, boost: false, cabCap: 3000 },
    reverbMix: 0.07
  },
  sb_organ_soft_jazz: {
    type: 'synth',
    name: 'Cyber Clean Jazz B3',
    volume: 0.50,
    osc: [
      { type: 'sine', octave: 0, detune: 0, gain: 0.72 },
      { type: 'triangle', octave: 1, detune: 0, gain: 0.22 },
      { type: 'sine', octave: 0, detune: 4, gain: 0.20 }
    ],
    adsr: { a: 0.010, d: 0.12, s: 0.84, r: 0.24 },
    lpf: { cutoff: 2600, q: 1.2 },
    hpf: 210,
    mud: { freq: 340, gainDb: -5.5 },
    drive: { type: 'soft', amount: 0.14, preGain: 1.0, boost: false, cabCap: 2600 },
    reverbMix: 0.05
  },

  // ───── GUITARS (Warm analog tube crunch — the ONLY distorted hero!) ─────
  sb_guitar_clean: {
    type: 'guitar',
    name: 'Cyber Outlaw Crunch',
    volume: 0.58,
    osc: { width: 0.52 },
    adsr: { a: 0.003, d: 0.26, s: 0.58, r: 0.36 },
    lpf: 3400,
    hpf: 140,
    mud: { freq: 330, gainDb: -5.0 },
    pluckBrightness: 0.70,
    attackTransient: 0.14,
    reverbMix: 0.025,
    drive: { type: 'soft', amount: 0.58, preGain: 1.9, boost: false, cabCap: 3200 },
    calibrationTrimDb: 2.2
  },
  sb_guitar_shineOn: {
    type: 'guitar',
    name: 'Cyber Doom Shine',
    volume: 0.62,
    osc: { width: 0.48 },
    drive: { type: 'soft', amount: 0.62, preGain: 2.0, boost: false, cabCap: 3600 },
    post: { lpf: 3800 },
    hpf: 115,
    mud: { freq: 360, gainDb: -4.5 },
    adsr: { a: 0.004, d: 0.38, s: 0.64, r: 1.3 },
    delay: { time: 0.28, fb: 0.18, mix: 0.15 },
    reverbMix: 0.035,
    attackTransient: 0.16,
    pluckBrightness: 0.74,
    vibrato: { rate: 5.6, depthCents: 18, delay: 0.28 },
    calibrationTrimDb: 4.8
  },
  sb_guitar_muffLead: {
    type: 'guitar',
    name: 'Cyber Doom Lead',
    volume: 0.64,
    osc: { width: 0.54 },
    drive: { type: 'soft', amount: 0.72, preGain: 2.4, boost: true, cabCap: 3400 },
    post: { lpf: 3600 },
    hpf: 110,
    mud: { freq: 360, gainDb: -4.5 },
    adsr: { a: 0.004, d: 0.42, s: 0.68, r: 1.5 },
    delay: { time: 0.24, fb: 0.16, mix: 0.11 },
    reverbMix: 0.03,
    attackTransient: 0.14,
    pluckBrightness: 0.72,
    vibrato: { rate: 5.4, depthCents: 20, delay: 0.24 },
    calibrationTrimDb: 4.2
  },

  sb_ep_rhodes_warm: {
    type: 'synth',
    name: 'Cyber Warm Rhodes',
    volume: 0.48,
    osc: [
      { type: 'sine', octave: 0, detune: 0, gain: 0.68 },
      { type: 'triangle', octave: 1, detune: 0, gain: 0.22 }
    ],
    adsr: { a: 0.008, d: 0.26, s: 0.58, r: 0.34 },
    lpf: { cutoff: 2400, q: 1.1 },
    hpf: 200,
    mud: { freq: 320, gainDb: -5.0 },
    reverbMix: 0.03,
    drive: { type: 'soft', amount: 0.12, preGain: 1.0, boost: false, cabCap: 2400 }
  }
};
