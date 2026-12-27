/** Small synthesised sound effects, so there are no audio files to load. */
let audio: AudioContext | null = null;
let muted = false;

type Shape = [wave: OscillatorType, from: number, to: number, seconds: number, volume: number];

const SOUNDS = {
  swing: ['triangle', 420, 140, 0.09, 0.12],
  hit: ['square', 220, 70, 0.1, 0.12],
  kill: ['sawtooth', 260, 40, 0.24, 0.13],
  hurt: ['sawtooth', 160, 50, 0.3, 0.2],
  roll: ['sine', 180, 420, 0.13, 0.1],
  shoot: ['triangle', 700, 260, 0.1, 0.12],
  warn: ['square', 520, 620, 0.07, 0.04],
  crash: ['sawtooth', 90, 30, 0.35, 0.22],
  pickup: ['sine', 440, 880, 0.16, 0.14],
  ready: ['sine', 700, 1050, 0.1, 0.1],
  clang: ['square', 940, 520, 0.09, 0.07],
  dig: ['sawtooth', 120, 60, 0.2, 0.1],
  wail: ['sine', 620, 330, 0.6, 0.11],
  song: ['triangle', 440, 660, 0.45, 0.09],
  flame: ['sawtooth', 70, 130, 0.5, 0.1],
  crack: ['square', 1500, 160, 0.16, 0.07],
  bell: ['sine', 610, 590, 1.4, 0.16],
  organ: ['square', 98, 96, 0.55, 0.07],
  deep: ['sine', 75, 38, 1.3, 0.24],
  level: ['triangle', 330, 990, 0.4, 0.16],
  stairs: ['sine', 330, 90, 0.5, 0.18],
} satisfies Record<string, Shape>;

export type SoundName = keyof typeof SOUNDS;

/** Browsers only allow audio after a click or key press. */
export function unlockSound(): void {
  audio ??= new AudioContext();
  if (audio.state === 'suspended') void audio.resume();
}

export function toggleMute(): boolean {
  muted = !muted;
  return muted;
}

export function play(name: SoundName): void {
  if (!audio || muted) return;
  const [wave, from, to, seconds, volume] = SOUNDS[name];
  const start = audio.currentTime;
  const pitch = 0.94 + Math.random() * 0.12;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(from * pitch, start);
  oscillator.frequency.exponentialRampToValueAtTime(to * pitch, start + seconds);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(start);
  oscillator.stop(start + seconds);
}
