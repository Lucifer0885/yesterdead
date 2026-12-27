/** Plays the score with synthesised instruments, a moment ahead of the clock. */
import { LOOP, type Mood, type Note, notesAt, stepSeconds, type Tune } from '../logic/score';
import { type Mixer, noiseFor } from './mixer';

const AHEAD = 0.35;
const EVERY_MS = 90;
/** A fight must be over this long before the drums stop, in seconds. */
const CALM_AFTER = 4;
const CHANGE = 0.9;
/** Keeps the music behind the effects at the same volume setting. */
const BACKGROUND = 0.36;

const hertz = (pitch: number): number => 440 * 2 ** ((pitch - 69) / 12);

interface Partial { ratio: number; gain: number; wave?: OscillatorType; detune?: number; /** Share of the fade this one lasts. */ lasts?: number }
interface Instrument {
  partials: Partial[];
  attack: number;
  /** Held for the length of the note, then fades over this. Struck instruments ignore the length. */
  release: number;
  struck?: true;
  gain: number;
  room: number;
  /** Opens at the first frequency and closes to the second, in Hz. */
  filter?: [from: number, to: number];
  /** Trembles this often a second. */
  tremble?: number;
}

const INSTRUMENTS: Record<Exclude<Note['voice'], 'drum' | 'brush' | 'tick'>, Instrument> = {
  pad: {
    partials: [{ ratio: 1, gain: 0.5, wave: 'sawtooth', detune: -7 }, { ratio: 1, gain: 0.5, wave: 'sawtooth', detune: 7 }, { ratio: 0.5, gain: 0.4, wave: 'triangle' }],
    attack: 0.7, release: 1.3, gain: 0.1, room: 0.5, filter: [900, 480],
  },
  organ: {
    partials: [{ ratio: 0.5, gain: 0.4 }, { ratio: 1, gain: 1 }, { ratio: 2, gain: 0.5 }, { ratio: 3, gain: 0.22 }, { ratio: 4, gain: 0.16 }, { ratio: 1, gain: 0.3, detune: 6 }],
    attack: 0.09, release: 0.35, gain: 0.1, room: 0.6,
  },
  bell: {
    partials: [{ ratio: 0.5, gain: 0.5 }, { ratio: 1, gain: 1 }, { ratio: 1.19, gain: 0.4, lasts: 0.7 }, { ratio: 2, gain: 0.45, lasts: 0.5 }, { ratio: 2.74, gain: 0.2, lasts: 0.3 }, { ratio: 5.4, gain: 0.08, lasts: 0.12 }],
    attack: 0.004, release: 3.2, struck: true, gain: 0.15, room: 0.6,
  },
  box: {
    partials: [{ ratio: 1, gain: 1 }, { ratio: 2, gain: 0.12, lasts: 0.6 }, { ratio: 3, gain: 0.18, lasts: 0.35 }, { ratio: 6.27, gain: 0.1, lasts: 0.1 }],
    attack: 0.002, release: 1.7, struck: true, gain: 0.17, room: 0.45,
  },
  pluck: {
    partials: [{ ratio: 1, gain: 0.7, wave: 'triangle' }, { ratio: 1, gain: 0.35, wave: 'sawtooth', detune: 5 }],
    attack: 0.003, release: 0.75, struck: true, gain: 0.22, room: 0.3, filter: [2800, 380],
  },
  bass: {
    partials: [{ ratio: 1, gain: 1 }, { ratio: 2, gain: 0.35, wave: 'triangle' }, { ratio: 3, gain: 0.08 }],
    attack: 0.02, release: 0.3, gain: 0.3, room: 0.08,
  },
  anvil: {
    partials: [{ ratio: 2, gain: 0.8 }, { ratio: 5.52, gain: 0.6, lasts: 0.6 }, { ratio: 10.8, gain: 0.35, lasts: 0.35 }, { ratio: 17.9, gain: 0.18, lasts: 0.2 }],
    attack: 0.002, release: 0.9, struck: true, gain: 0.12, room: 0.5,
  },
  strings: {
    partials: [{ ratio: 1, gain: 0.5, wave: 'sawtooth', detune: -9 }, { ratio: 1, gain: 0.5, wave: 'sawtooth', detune: 8 }, { ratio: 2, gain: 0.15, wave: 'sawtooth' }],
    attack: 0.12, release: 0.4, gain: 0.1, room: 0.5, filter: [2100, 1300], tremble: 11,
  },
};

const SILENT = 0.0001;

function playTone(mixer: Mixer, bus: Bus, instrument: Instrument, { pitch, force }: Note, start: number, seconds: number): void {
  const { context } = mixer;
  const { attack, release, struck, filter, tremble } = instrument;
  const peak = instrument.gain * force;
  const held = struck ? attack : Math.max(attack, seconds);
  const end = start + held + release;
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(SILENT, start);
  envelope.gain.linearRampToValueAtTime(peak, start + attack);
  envelope.gain.setValueAtTime(peak, start + held);
  envelope.gain.exponentialRampToValueAtTime(SILENT, end);
  envelope.connect(bus.dry);
  const send = context.createGain();
  send.gain.value = instrument.room;
  envelope.connect(send).connect(bus.room);

  let into: AudioNode = envelope;
  if (tremble) {
    const shake = context.createGain();
    shake.gain.value = 0.7;
    const rate = context.createOscillator();
    const depth = context.createGain();
    rate.frequency.value = tremble;
    depth.gain.value = 0.3;
    rate.connect(depth).connect(shake.gain);
    rate.start(start);
    rate.stop(end);
    shake.connect(into);
    into = shake;
  }
  if (filter) {
    const cut = context.createBiquadFilter();
    cut.type = 'lowpass';
    cut.frequency.setValueAtTime(filter[0], start);
    cut.frequency.exponentialRampToValueAtTime(filter[1], end);
    cut.connect(into);
    into = cut;
  }
  for (const { ratio, gain, wave = 'sine', detune = 0, lasts = 1 } of instrument.partials) {
    const tone = context.createOscillator();
    tone.type = wave;
    tone.frequency.value = hertz(pitch) * ratio;
    tone.detune.value = detune;
    const level = context.createGain();
    level.gain.setValueAtTime(gain, start);
    const last = struck ? start + attack + release * lasts : end;
    if (struck && lasts < 1) level.gain.exponentialRampToValueAtTime(SILENT, last);
    tone.connect(level).connect(into);
    tone.start(start);
    tone.stop(last);
  }
}

function playNoise(mixer: Mixer, bus: Bus, start: number, type: BiquadFilterType, hz: number, attack: number, fade: number, gain: number, room: number): void {
  const { context } = mixer;
  const source = context.createBufferSource();
  source.buffer = noiseFor(context);
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = hz;
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(SILENT, start);
  envelope.gain.linearRampToValueAtTime(gain, start + attack);
  envelope.gain.exponentialRampToValueAtTime(SILENT, start + attack + fade);
  const send = context.createGain();
  send.gain.value = room;
  source.connect(filter).connect(envelope).connect(bus.dry);
  envelope.connect(send).connect(bus.room);
  source.start(start, Math.random() * 1.8);
  source.stop(start + attack + fade);
}

export function playNote(mixer: Mixer, bus: Bus, note: Note, start: number, seconds: number): void {
  const { voice, force } = note;
  if (voice === 'brush') playNoise(mixer, bus, start, 'highpass', 5200, 0.012, 0.07, 0.16 * force, 0.1);
  else if (voice === 'tick') playNoise(mixer, bus, start, 'bandpass', 2400, 0.001, 0.035, 0.5 * force, 0.7);
  else if (voice === 'drum') {
    const { context } = mixer;
    const tone = context.createOscillator();
    const envelope = context.createGain();
    tone.frequency.setValueAtTime(118, start);
    tone.frequency.exponentialRampToValueAtTime(44, start + 0.16);
    envelope.gain.setValueAtTime(0.75 * force, start);
    envelope.gain.exponentialRampToValueAtTime(SILENT, start + 0.42);
    const send = context.createGain();
    send.gain.value = 0.25;
    tone.connect(envelope).connect(bus.dry);
    envelope.connect(send).connect(bus.room);
    tone.start(start);
    tone.stop(start + 0.42);
    playNoise(mixer, bus, start, 'lowpass', 700, 0.002, 0.07, 0.3 * force, 0.2);
  } else playTone(mixer, bus, INSTRUMENTS[voice], note, start, seconds);
}

/** One tune's way out, so an old tune can fade under a new one. */
export interface Bus { dry: GainNode; room: GainNode }

export function createBus({ context, music, musicRoom }: Mixer): Bus {
  const dry = context.createGain();
  const room = context.createGain();
  dry.gain.value = room.gain.value = BACKGROUND;
  dry.connect(music);
  room.connect(musicRoom);
  return { dry, room };
}

export class Music {
  private tune: Tune | null = null;
  private bus: Bus | null = null;
  private step = 0;
  private nextAt = 0;
  private mood: Mood = 0;
  private wanted: Mood = 0;
  private wantedAt = 0;

  constructor(private readonly mixer: Mixer) {
    setInterval(() => this.schedule(), EVERY_MS);
  }

  play(tune: Tune): void {
    if (tune === this.tune) return;
    const { context } = this.mixer;
    const now = context.currentTime;
    if (this.bus) {
      const old = this.bus;
      for (const { gain } of [old.dry, old.room]) gain.setTargetAtTime(0, now, CHANGE / 3);
      setTimeout(() => {
        old.dry.disconnect();
        old.room.disconnect();
      }, CHANGE * 4000);
    }
    this.bus = createBus(this.mixer);
    this.tune = tune;
    this.step = 0;
    this.mood = this.wanted = 0;
    this.nextAt = now + CHANGE;
  }

  /** Danger is heard at once. Calm takes a while. */
  setMood(mood: Mood): void {
    if (mood === this.wanted) return;
    this.wanted = mood;
    this.wantedAt = this.mixer.context.currentTime;
  }

  private schedule(): void {
    const { context } = this.mixer;
    if (!this.tune || !this.bus || context.state !== 'running') return;
    // After a long stall, carry on from now instead of catching up.
    if (this.nextAt < context.currentTime) this.nextAt = context.currentTime + 0.05;
    while (this.nextAt < context.currentTime + AHEAD) {
      if (this.wanted > this.mood || context.currentTime - this.wantedAt > CALM_AFTER) this.mood = this.wanted;
      const seconds = stepSeconds(this.tune, this.mood);
      for (const note of notesAt(this.tune, this.step, this.mood)) playNote(this.mixer, this.bus, note, this.nextAt, note.length * seconds);
      this.step = (this.step + 1) % LOOP;
      this.nextAt += seconds;
    }
  }
}
