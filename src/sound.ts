/** The game's way to the speakers. All of it is synthesised, so there are no audio files to load. */
import { playEffect, type SoundName } from './audio/effects';
import { createMixer, type Mixer } from './audio/mixer';
import { Music } from './audio/music';
import { type Channel, saveVolume, volumeOf } from './audio/volumes';
import type { Mood, Tune } from './logic/score';

export type { SoundName } from './audio/effects';

/** The same effect twice in this time is one louder effect, and nobody needs that. */
const TOGETHER = 0.035;

let audio: AudioContext | null = null;
let mixer: Mixer | null = null;
let music: Music | null = null;
let muted = false;
let place = 'crypt';
let tune: Tune = 'title';
let muffled = false;
const lastPlayed = new Map<SoundName, number>();

/** Squared, because ears hear loudness that way. */
function applyVolumes(): void {
  if (!mixer) return;
  for (const channel of ['music', 'effects'] as const) {
    mixer[channel].gain.setTargetAtTime(muted ? 0 : volumeOf(channel) ** 2, mixer.context.currentTime, 0.03);
  }
}

/** Browsers only allow audio after a click or key press. */
export function unlockSound(): void {
  if (!audio) {
    audio = new AudioContext();
    mixer = createMixer(audio);
    mixer.setPlace(place);
    mixer.muffle(muffled);
    music = new Music(mixer);
    music.play(tune);
    applyVolumes();
  }
  if (audio.state === 'suspended' && !document.hidden) void audio.resume();
}

for (const event of ['pointerdown', 'keydown']) addEventListener(event, unlockSound, { capture: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) void audio?.suspend();
  else void audio?.resume();
});

export function toggleMute(): boolean {
  muted = !muted;
  applyVolumes();
  return muted;
}

export function setVolume(channel: Channel, value: number): void {
  saveVolume(channel, value);
  applyVolumes();
}

export function play(name: SoundName, tune = 1): void {
  if (!mixer || audio?.state !== 'running' || muted) return;
  const now = mixer.context.currentTime;
  if (now - (lastPlayed.get(name) ?? -1) < TOGETHER) return;
  lastPlayed.set(name, now);
  playEffect(mixer, name, now, tune);
}

/** Sets the echo of a place, and its music. The title screen has a place behind it, but a tune of its own. */
export function enterPlace(id: string, title: boolean): void {
  place = id;
  tune = title ? 'title' : (id as Tune);
  mixer?.setPlace(place);
  music?.play(tune);
}

export const setMood = (mood: Mood): void => music?.setMood(mood);

export function muffleMusic(on: boolean): void {
  if (on === muffled) return;
  muffled = on;
  mixer?.muffle(on);
}
