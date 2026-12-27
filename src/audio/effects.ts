/** Every sound effect, as layers of tones and filtered noise. Nothing here is a recording. */
import { type Mixer, noiseFor } from './mixer';

interface Layer {
  /** Seconds after the sound starts. */
  at?: number;
  attack?: number;
  /** Seconds to fade out after the attack. */
  fade: number;
  gain: number;
  /** Start and end frequency: of the tone, or of the filter over the noise. */
  hz: number | [from: number, to: number];
}
interface Tone extends Layer {
  wave: OscillatorType;
  /** Cuts everything above this. */
  below?: number;
  /** Wobbles this many times a second, by this share of the pitch. */
  wobble?: [rate: number, depth: number];
}
interface Noise extends Layer {
  noise: BiquadFilterType;
  q?: number;
}
interface Sound {
  /** Evens out how loud the effects are. Filtered noise is quiet by nature. */
  level?: number;
  layers: (Tone | Noise)[];
  /** Share sent into the room for an echo. */
  room?: number;
  /** How much the pitch differs each time. */
  vary?: number;
}

/** Struck metal: overtones that do not line up. */
const metal = (hz: number, fade: number, gain: number, at = 0): Tone[] =>
  [[1, 1], [2.76, 0.6], [5.4, 0.35], [8.93, 0.18]].map(([ratio, share]) =>
    ({ wave: 'sine', hz: hz * ratio, fade: fade / Math.sqrt(ratio), gain: gain * share, at }));

/** A big bell: a hum below, a minor third above. */
const bell = (hz: number, fade: number, gain: number): Tone[] =>
  [[0.5, 0.7, 1.3], [1, 1, 1], [1.19, 0.6, 0.8], [1.5, 0.35, 0.6], [2, 0.6, 0.5], [2.74, 0.25, 0.3], [3.76, 0.15, 0.2]].map(([ratio, share, long]) =>
    ({ wave: 'sine', hz: hz * ratio, fade: fade * long, gain: gain * share }));

const thump = (from: number, to: number, fade: number, gain: number, at = 0): Tone => ({ wave: 'sine', hz: [from, to], fade, gain, at });
const click = (hz: number, gain: number, at = 0, fade = 0.02): Noise => ({ noise: 'bandpass', hz, q: 1.6, fade, gain, at });
const air = (from: number, to: number, attack: number, fade: number, gain: number, q = 1.1): Noise =>
  ({ noise: 'bandpass', hz: [from, to], q, attack, fade, gain });

const EFFECTS = {
  // The hero's weapons
  swing: { level: 2.2, layers: [air(500, 2600, 0.045, 0.11, 0.55), { noise: 'highpass', hz: 5200, attack: 0.04, fade: 0.06, gain: 0.05 }], room: 0.08, vary: 0.12 },
  thrust: { level: 2.8, layers: [air(1300, 3800, 0.02, 0.09, 0.5, 1.8), thump(210, 110, 0.07, 0.12)], room: 0.06, vary: 0.1 },
  slam: {
    level: 0.9,
    layers: [air(240, 900, 0.05, 0.16, 0.6), thump(130, 34, 0.38, 0.6, 0.07), { noise: 'lowpass', hz: [900, 120], fade: 0.3, gain: 0.45, at: 0.07 }, click(1500, 0.25, 0.07)],
    room: 0.2, vary: 0.08,
  },
  bow: {
    level: 2.2,
    layers: [{ wave: 'triangle', hz: [330, 165], fade: 0.14, gain: 0.3, wobble: [38, 0.04] }, click(2600, 0.4), air(2400, 5200, 0.02, 0.1, 0.16)],
    room: 0.08, vary: 0.08,
  },
  // Blows
  hit: {
    level: 2,
    layers: [{ noise: 'lowpass', hz: [4200, 350], fade: 0.08, gain: 0.5 }, thump(210, 62, 0.13, 0.5), click(1700, 0.45, 0.004, 0.03)],
    room: 0.08, vary: 0.16,
  },
  thud: {
    level: 1.8,
    layers: [{ noise: 'lowpass', hz: [2200, 160], fade: 0.16, gain: 0.6 }, thump(150, 38, 0.26, 0.65), click(900, 0.5, 0.005, 0.05)],
    room: 0.16, vary: 0.1,
  },
  // Bones coming apart
  kill: {
    level: 1.8,
    layers: [
      thump(170, 40, 0.24, 0.5), { noise: 'lowpass', hz: [3000, 200], fade: 0.16, gain: 0.4 },
      click(2300, 0.5, 0.05), click(1500, 0.45, 0.1), click(2900, 0.32, 0.17), click(1900, 0.22, 0.26),
      { wave: 'sine', hz: [520, 210], attack: 0.05, fade: 0.36, gain: 0.05, at: 0.04, wobble: [7, 0.03] },
    ],
    room: 0.25, vary: 0.14,
  },
  hurt: {
    level: 1.8,
    layers: [
      thump(150, 42, 0.3, 0.7), { noise: 'lowpass', hz: [1800, 180], fade: 0.2, gain: 0.5 },
      { wave: 'sawtooth', hz: [230, 95], fade: 0.24, gain: 0.2, below: 850 }, click(1200, 0.4, 0, 0.04),
    ],
    room: 0.2, vary: 0.06,
  },
  // Moving
  roll: { level: 2.8, layers: [air(320, 1150, 0.05, 0.16, 0.4, 0.8), { noise: 'lowpass', hz: [500, 140], fade: 0.09, gain: 0.35, at: 0.2 }], room: 0.05, vary: 0.1 },
  dodge: {
    level: 1.25,
    layers: [
      { wave: 'sine', hz: 880, attack: 0.01, fade: 0.42, gain: 0.13 }, { wave: 'sine', hz: 1318.5, attack: 0.01, fade: 0.5, gain: 0.12, at: 0.06 },
      { wave: 'sine', hz: 1760, attack: 0.01, fade: 0.5, gain: 0.06, at: 0.12 }, air(5200, 1600, 0.01, 0.18, 0.18),
    ],
    room: 0.4, vary: 0,
  },
  deny: { level: 2.5, layers: [{ wave: 'triangle', hz: [150, 105], fade: 0.07, gain: 0.22 }, click(500, 0.14)], vary: 0.03 },
  step: { level: 3, layers: [{ noise: 'lowpass', hz: [900, 220], fade: 0.045, gain: 0.13 }, click(1900, 0.045, 0.008)], room: 0.12, vary: 0.25 },
  stepWet: { level: 2, layers: [{ noise: 'bandpass', hz: [500, 1500], q: 2.4, attack: 0.012, fade: 0.07, gain: 0.17 }], room: 0.2, vary: 0.25 },
  stepSoft: { level: 2, layers: [{ noise: 'lowpass', hz: [600, 260], attack: 0.01, fade: 0.06, gain: 0.16 }, { noise: 'highpass', hz: 4000, attack: 0.01, fade: 0.04, gain: 0.02 }], vary: 0.25 },
  stepMetal: { level: 1.3, layers: [{ noise: 'lowpass', hz: [1200, 300], fade: 0.04, gain: 0.12 }, ...metal(410, 0.07, 0.03)], room: 0.12, vary: 0.2 },
  stepSnow: { level: 1.1, layers: [{ noise: 'bandpass', hz: [2100, 1100], q: 0.9, attack: 0.018, fade: 0.075, gain: 0.13 }], room: 0.05, vary: 0.25 },
  // Finding things
  pickup: { level: 1.6, layers: [...metal(660, 0.2, 0.13), ...metal(990, 0.32, 0.13, 0.07)], room: 0.2, vary: 0.02 },
  xp: { level: 1.3, layers: [{ wave: 'triangle', hz: 587.3, attack: 0.004, fade: 0.13, gain: 0.13 }, { wave: 'sine', hz: 1174.7, attack: 0.004, fade: 0.2, gain: 0.08 }, click(4200, 0.08)], room: 0.18, vary: 0 },
  ready: { level: 1.25, layers: [{ wave: 'sine', hz: 740, fade: 0.14, gain: 0.12 }, { wave: 'sine', hz: 1108, fade: 0.26, gain: 0.12, at: 0.06 }], room: 0.25, vary: 0 },
  level: {
    layers: [[293.7, 0], [440, 0.09], [587.3, 0.18], [880, 0.27]].flatMap(([hz, at]): Tone[] => [
      { wave: 'triangle', hz, at, attack: 0.008, fade: 0.55, gain: 0.17 }, { wave: 'sine', hz: hz * 2, at, attack: 0.008, fade: 0.35, gain: 0.06 },
    ]),
    room: 0.4, vary: 0,
  },
  stairs: {
    level: 1.1,
    layers: [
      ...[0, 0.17, 0.34, 0.51].map((at, i): Noise => ({ noise: 'lowpass', hz: [1000 - i * 190, 180], fade: 0.09, gain: 0.42 - i * 0.08, at })),
      { wave: 'sine', hz: [196, 65], attack: 0.1, fade: 0.8, gain: 0.2 },
    ],
    room: 0.5, vary: 0.04,
  },
  // Enemies
  warn: { level: 3.5, layers: [{ wave: 'triangle', hz: [560, 700], attack: 0.01, fade: 0.09, gain: 0.13 }, { wave: 'sine', hz: [1120, 1400], attack: 0.01, fade: 0.06, gain: 0.04 }], room: 0.1, vary: 0.06 },
  shoot: { level: 2.8, layers: [{ noise: 'bandpass', hz: [1400, 480], q: 2.6, attack: 0.008, fade: 0.11, gain: 0.55 }, thump(310, 120, 0.09, 0.2)], room: 0.12, vary: 0.14 },
  crash: {
    level: 1.1,
    layers: [thump(95, 28, 0.5, 0.75), { noise: 'lowpass', hz: [2600, 110], fade: 0.42, gain: 0.6 }, click(800, 0.4, 0, 0.06), click(1300, 0.22, 0.13, 0.04), click(1000, 0.16, 0.22, 0.04)],
    room: 0.35, vary: 0.08,
  },
  clang: { level: 1.6, layers: [...metal(620, 0.4, 0.2), click(3600, 0.45)], room: 0.3, vary: 0.08 },
  dig: {
    layers: [air(700, 1900, 0.05, 0.12, 0.3, 0.8), { noise: 'lowpass', hz: [800, 150], fade: 0.24, gain: 0.5, at: 0.08 }, thump(110, 50, 0.16, 0.3, 0.08), click(1500, 0.16, 0.2), click(1150, 0.12, 0.27)],
    room: 0.15, vary: 0.14,
  },
  wail: {
    level: 0.8,
    layers: [
      { wave: 'sine', hz: [640, 330], attack: 0.12, fade: 0.75, gain: 0.15, wobble: [5.5, 0.03] }, { wave: 'triangle', hz: [645, 326], attack: 0.16, fade: 0.65, gain: 0.07, wobble: [6.3, 0.035] },
      { noise: 'bandpass', hz: [1300, 600], q: 5, attack: 0.15, fade: 0.6, gain: 0.3 },
    ],
    room: 0.6, vary: 0.08,
  },
  song: {
    level: 1.1,
    layers: [
      { wave: 'triangle', hz: [440, 587], attack: 0.09, fade: 0.55, gain: 0.13, wobble: [5, 0.015] }, { wave: 'sine', hz: [660, 880], attack: 0.12, fade: 0.5, gain: 0.07, wobble: [5.4, 0.015] },
      { noise: 'bandpass', hz: 1500, q: 8, attack: 0.1, fade: 0.4, gain: 0.2 },
    ],
    room: 0.6, vary: 0.05,
  },
  flame: {
    level: 1.6,
    layers: [{ noise: 'bandpass', hz: [260, 900], q: 0.7, attack: 0.08, fade: 0.5, gain: 0.55 }, thump(60, 90, 0.4, 0.25), click(3200, 0.12, 0.1, 0.01), click(2500, 0.14, 0.19, 0.01), click(3700, 0.1, 0.31, 0.01), click(2800, 0.08, 0.42, 0.01)],
    room: 0.12, vary: 0.12,
  },
  crack: {
    level: 2,
    layers: [click(4200, 0.7, 0, 0.03), click(2600, 0.5, 0.035, 0.05), click(5200, 0.34, 0.08, 0.03), ...metal(1850, 0.2, 0.06), thump(240, 70, 0.14, 0.3)],
    room: 0.4, vary: 0.12,
  },
  bell: { level: 0.9, layers: [...bell(233, 1.7, 0.24), click(2200, 0.25)], room: 0.5, vary: 0.01 },
  organ: {
    level: 0.9,
    layers: [[1, 0.13], [1.189, 0.1], [1.498, 0.1], [2, 0.09], [3, 0.05], [4, 0.04]].map(([ratio, gain]): Tone =>
      ({ wave: 'triangle', hz: 98 * ratio, attack: 0.03, fade: 0.75, gain, wobble: [6, 0.004] })).concat([{ wave: 'sawtooth', hz: 49, attack: 0.03, fade: 0.7, gain: 0.12, below: 420 }]),
    room: 0.55, vary: 0,
  },
  deep: {
    level: 0.7,
    layers: [
      thump(78, 30, 1.5, 0.7), { noise: 'lowpass', hz: [420, 70], attack: 0.12, fade: 1.2, gain: 0.8 },
      { wave: 'sawtooth', hz: [58, 41], attack: 0.15, fade: 1.2, gain: 0.25, below: 260, wobble: [9, 0.03] },
    ],
    room: 0.5, vary: 0.05,
  },
} satisfies Record<string, Sound>;

export type SoundName = keyof typeof EFFECTS;
export const SOUND_NAMES = Object.keys(EFFECTS) as SoundName[];

const SILENT = 0.0001;

/** Plays one effect at a time of the mixer's clock. `tune` multiplies its pitch. */
export function playEffect({ context, effects, effectsRoom }: Mixer, name: SoundName, start = context.currentTime, tune = 1): void {
  const { layers, level = 1, room = 0, vary = 0.06 }: Sound = EFFECTS[name];
  const pitch = tune * (1 + (Math.random() * 2 - 1) * vary);
  const out = context.createGain();
  out.gain.value = level;
  out.connect(effects);
  if (room > 0) {
    const send = context.createGain();
    send.gain.value = room;
    out.connect(send).connect(effectsRoom);
  }
  for (const layer of layers) {
    const { at = 0, attack = 0.002, fade, gain } = layer;
    const [from, to] = typeof layer.hz === 'number' ? [layer.hz, layer.hz] : layer.hz;
    const begin = start + at;
    const end = begin + attack + fade;
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(SILENT, begin);
    envelope.gain.exponentialRampToValueAtTime(gain, begin + attack);
    envelope.gain.exponentialRampToValueAtTime(SILENT, end);
    envelope.connect(out);
    const slide = (param: AudioParam) => {
      param.setValueAtTime(from * pitch, begin);
      if (to !== from) param.exponentialRampToValueAtTime(to * pitch, end);
    };
    if ('wave' in layer) {
      const tone = context.createOscillator();
      tone.type = layer.wave;
      slide(tone.frequency);
      if (layer.wobble) {
        const [rate, depth] = layer.wobble;
        const wobble = context.createOscillator();
        const amount = context.createGain();
        wobble.frequency.value = rate;
        // In cents, so it keeps its size as the pitch slides.
        amount.gain.value = 1200 * Math.log2(1 + depth);
        wobble.connect(amount).connect(tone.detune);
        wobble.start(begin);
        wobble.stop(end);
      }
      if (layer.below) {
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = layer.below;
        tone.connect(filter).connect(envelope);
      } else tone.connect(envelope);
      tone.start(begin);
      tone.stop(end);
    } else {
      const source = context.createBufferSource();
      source.buffer = noiseFor(context);
      source.loop = true;
      const filter = context.createBiquadFilter();
      filter.type = layer.noise;
      filter.Q.value = layer.q ?? 0.7;
      slide(filter.frequency);
      source.connect(filter).connect(envelope);
      source.start(begin, Math.random() * 1.9);
      source.stop(end);
    }
  }
}
