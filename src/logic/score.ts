/**
 * The music, as notes. Everything is built on one tune written for this game,
 * Wren's hymn. The days run in reverse, so the Crypt has it backwards and in
 * pieces, and each place further down has more of it, until the Winter Hall
 * plays it whole.
 */
export type Voice = 'pad' | 'organ' | 'bell' | 'box' | 'pluck' | 'bass' | 'anvil' | 'drum' | 'brush' | 'tick' | 'strings';

/** 0 exploring, 1 fighting, 2 a boss. */
export type Mood = 0 | 1 | 2;

export interface Note {
  voice: Voice;
  /** MIDI number. Drums ignore it. */
  pitch: number;
  /** In steps. */
  length: number;
  /** 0 to 1. */
  force: number;
}

/** Three beats to a bar, two steps to a beat. */
export const BAR = 6;
const BARS = 8;
export const TUNE = BAR * BARS;
/** The tune goes round this often before everything repeats. */
const ROUNDS = 4;
export const LOOP = TUNE * ROUNDS;

/** Scale step and length. */
const HYMN: [degree: number, steps: number][] = [
  [0, 2], [2, 2], [4, 2],
  [5, 4], [4, 2],
  [3, 2], [2, 2], [1, 2],
  [2, 6],
  [4, 2], [5, 2], [7, 2],
  [8, 3], [7, 1], [5, 2],
  [4, 2], [1, 2], [2, 2],
  [0, 6],
];
/** The root of the chord under each bar. */
const CHORDS = [0, 5, 6, 2, 0, 3, 4, 0];

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];

interface Arrangement {
  /** Beats a minute. */
  tempo: number;
  root: number;
  scale: number[];
  backwards?: true;
  tune: { voice: Voice; octave: number; force: number; rounds: number[]; /** Only the first note of each bar. */ pieces?: true };
  /** A second voice, two steps of the scale below. */
  under?: { voice: Voice; octave: number; force: number; rounds: number[] };
  chords: { voice: Voice; octave: number; force: number };
  /** Notes of the chord, one per step. -1 rests. */
  ripple?: { voice: Voice; octave: number; force: number; rounds: number[]; pattern: number[] };
  bass: { every: number; force: number };
  /** Struck now and then, on these steps of two bars. */
  colour?: { voice: Voice; octave: number; force: number; steps: number[] };
}

const ARRANGEMENTS = {
  title: {
    tempo: 58, root: 57, scale: MINOR,
    tune: { voice: 'box', octave: 1, force: 0.6, rounds: [0, 2] },
    chords: { voice: 'pad', octave: 0, force: 0.45 },
    bass: { every: 2, force: 0.35 },
  },
  crypt: {
    tempo: 63, root: 50, scale: MINOR, backwards: true,
    tune: { voice: 'bell', octave: 1, force: 0.5, rounds: [0, 1, 3], pieces: true },
    chords: { voice: 'pad', octave: 0, force: 0.55 },
    bass: { every: 1, force: 0.5 },
    colour: { voice: 'drum', octave: 0, force: 0.18, steps: [0, 1] },
  },
  chapel: {
    tempo: 58, root: 55, scale: DORIAN, backwards: true,
    tune: { voice: 'organ', octave: 1, force: 0.45, rounds: [0, 2] },
    chords: { voice: 'organ', octave: 0, force: 0.32 },
    ripple: { voice: 'box', octave: 2, force: 0.2, rounds: [1, 3], pattern: [0, -1, 2, -1, 1, -1] },
    bass: { every: 1, force: 0.45 },
    colour: { voice: 'tick', octave: 0, force: 0.3, steps: [3, 10] },
  },
  garden: {
    tempo: 82, root: 52, scale: DORIAN,
    tune: { voice: 'pluck', octave: 1, force: 0.6, rounds: [1, 3], pieces: true },
    chords: { voice: 'pad', octave: 0, force: 0.35 },
    ripple: { voice: 'pluck', octave: 0, force: 0.36, rounds: [0, 1, 2, 3], pattern: [0, 2, 1, 3, 2, 1] },
    bass: { every: 1, force: 0.45 },
    colour: { voice: 'brush', octave: 0, force: 0.16, steps: [2, 5, 8, 11] },
  },
  foundry: {
    tempo: 88, root: 48, scale: PHRYGIAN,
    tune: { voice: 'strings', octave: 1, force: 0.4, rounds: [1, 2] },
    chords: { voice: 'pad', octave: 0, force: 0.45 },
    ripple: { voice: 'bass', octave: -1, force: 0.3, rounds: [0, 1, 2, 3], pattern: [0, -1, 0, 2, -1, 0] },
    bass: { every: 1, force: 0.4 },
    colour: { voice: 'anvil', octave: 1, force: 0.26, steps: [4, 9, 10] },
  },
  winter: {
    tempo: 70, root: 57, scale: MINOR,
    tune: { voice: 'box', octave: 1, force: 0.6, rounds: [0, 1, 2] },
    under: { voice: 'strings', octave: 0, force: 0.26, rounds: [1, 2] },
    chords: { voice: 'pad', octave: 0, force: 0.42 },
    ripple: { voice: 'box', octave: 1, force: 0.24, rounds: [3], pattern: [0, 1, 2, 3, 2, 1] },
    bass: { every: 1, force: 0.42 },
  },
} satisfies Record<string, Arrangement>;

export type Tune = keyof typeof ARRANGEMENTS;
export const TUNES = Object.keys(ARRANGEMENTS) as Tune[];

interface Placed { at: number; degree: number; steps: number }

const FORWARDS: Placed[] = [];
for (let at = 0, i = 0; i < HYMN.length; at += HYMN[i][1], i++) FORWARDS.push({ at, degree: HYMN[i][0], steps: HYMN[i][1] });
const BACKWARDS = FORWARDS.map((note) => ({ ...note, at: TUNE - note.at - note.steps }));

/** Everything speeds up for a boss. */
export function stepSeconds(tune: Tune, mood: Mood): number {
  return 30 / (ARRANGEMENTS[tune].tempo * [1, 1.08, 1.32][mood]);
}

export const scaleOf = (tune: Tune): Set<number> =>
  new Set(ARRANGEMENTS[tune].scale.map((interval) => (ARRANGEMENTS[tune].root + interval) % 12));

/** The notes that start on this step. */
export function notesAt(tune: Tune, step: number, mood: Mood): Note[] {
  const arrangement: Arrangement = ARRANGEMENTS[tune];
  const { root, scale, backwards, chords, ripple, bass, colour, under } = arrangement;
  const inLoop = step % LOOP;
  const round = Math.floor(inLoop / TUNE);
  const at = inLoop % TUNE;
  const bar = Math.floor(at / BAR);
  const beat = at % BAR;
  const chord = CHORDS[backwards ? BARS - 1 - bar : bar];
  const notes: Note[] = [];
  const add = (voice: Voice, degree: number, octave: number, length: number, force: number) => {
    const pitch = root + 12 * (octave + Math.floor(degree / 7)) + scale[((degree % 7) + 7) % 7];
    notes.push({ voice, pitch, length, force });
  };

  if (beat === 0) {
    for (const tone of [0, 2, 4]) add(chords.voice, (chord + tone) % 7, chords.octave, BAR, chords.force);
    if (bar % bass.every === 0) add('bass', chord % 7, -1, BAR * bass.every - 1, bass.force);
  }
  for (const line of [arrangement.tune, under]) {
    if (!line?.rounds.includes(round)) continue;
    const played = (backwards ? BACKWARDS : FORWARDS).filter((note) => note.at === at);
    if (line === arrangement.tune && arrangement.tune.pieces && beat !== 0) continue;
    for (const { degree, steps } of played) add(line.voice, line === under ? degree - 2 : degree, line.octave, steps, line.force);
  }
  if (ripple?.rounds.includes(round)) {
    const tone = ripple.pattern[beat];
    if (tone >= 0) add(ripple.voice, chord % 7 + [0, 2, 4, 7][tone], ripple.octave, 1.5, ripple.force * (beat === 0 ? 1.2 : 1));
  }
  if (colour?.steps.includes(at % (BAR * 2))) add(colour.voice, chord % 7, colour.octave, 1, colour.force);

  if (mood >= 1) {
    if (beat === 0) add('drum', 0, 0, 1, 0.55);
    if (beat === 3) add('drum', 0, 0, 1, mood === 2 ? 0.5 : 0.28);
    if (beat % 2 === 1 || mood === 2) add('brush', 0, 0, 1, beat === 5 ? 0.3 : 0.2);
    add('bass', chord % 7 + (beat === 4 ? 4 : 0), -1, 0.8, beat % 2 === 0 ? 0.34 : 0.2);
  }
  if (mood === 2) {
    if (beat === 5 && bar % 2 === 1) add('drum', 0, 0, 1, 0.4);
    if (beat === 0) for (const tone of [0, 4]) add('strings', chord % 7 + tone, 1, BAR, 0.3);
    if (beat === 2 || beat === 5) add('tick', 0, 0, 1, 0.35);
  }
  return notes;
}
