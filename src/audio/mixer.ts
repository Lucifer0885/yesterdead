/** Where all sound goes: effects and music each have a volume, and share one room. */

/** How long a sound hangs in the air of each place, in seconds, and how bright its echo is in Hz. */
const ROOMS: Record<string, [seconds: number, brightness: number]> = {
  crypt: [1.7, 2200], chapel: [3, 3200], garden: [0.6, 2600], foundry: [1.3, 4200], winter: [2.4, 6000],
};
const LIMIT = { threshold: -14, knee: 8, ratio: 8, attack: 0.003, release: 0.16 };
const OPEN_HZ = 18_000;
const MUFFLED_HZ = 650;

export interface Mixer {
  context: BaseAudioContext;
  effects: GainNode;
  music: GainNode;
  /** Echoes, by where the sound came from, so each volume also turns down its echo. */
  effectsRoom: GainNode;
  musicRoom: GainNode;
  setPlace(place: string): void;
  /** Music sounds like it comes from the next room. */
  muffle(muffled: boolean): void;
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();

/** Two seconds of white noise, made once. */
export function noiseFor(context: BaseAudioContext): AudioBuffer {
  let noise = noises.get(context);
  if (!noise) {
    noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    noises.set(context, noise);
  }
  return noise;
}

/** The echo of a room, as noise that fades and gets duller. */
function echo(context: BaseAudioContext, seconds: number, brightness: number): AudioBuffer {
  const { sampleRate } = context;
  const buffer = context.createBuffer(2, Math.ceil(seconds * sampleRate), sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const samples = buffer.getChannelData(channel);
    let last = 0;
    for (let i = 0; i < samples.length; i++) {
      const t = i / samples.length;
      const hz = brightness * (1 - 0.8 * t);
      const follow = 1 - Math.exp((-2 * Math.PI * hz) / sampleRate);
      last += follow * (Math.random() * 2 - 1 - last);
      samples[i] = last * 10 ** (-3 * t) * Math.min(1, i / (0.004 * sampleRate));
    }
  }
  return buffer;
}

export function createMixer(context: BaseAudioContext): Mixer {
  const limiter = context.createDynamicsCompressor();
  for (const [name, value] of Object.entries(LIMIT)) limiter[name as keyof typeof LIMIT].value = value;
  limiter.connect(context.destination);
  const gain = (value: number, to: AudioNode) => {
    const node = context.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  };
  const effects = gain(1, limiter);
  const door = context.createBiquadFilter();
  door.type = 'lowpass';
  door.frequency.value = OPEN_HZ;
  door.connect(limiter);
  const music = gain(1, door);

  const rooms = [effects, music].map((out) => {
    const convolver = context.createConvolver();
    convolver.connect(out);
    return { convolver, input: gain(1, convolver) };
  });
  let current = '';
  const mixer: Mixer = {
    context, effects, music, effectsRoom: rooms[0].input, musicRoom: rooms[1].input,
    setPlace(place) {
      if (place === current) return;
      current = place;
      const buffer = echo(context, ...(ROOMS[place] ?? ROOMS.crypt));
      for (const { convolver } of rooms) convolver.buffer = buffer;
    },
    muffle(muffled) {
      door.frequency.setTargetAtTime(muffled ? MUFFLED_HZ : OPEN_HZ, context.currentTime, 0.12);
    },
  };
  mixer.setPlace('crypt');
  return mixer;
}
