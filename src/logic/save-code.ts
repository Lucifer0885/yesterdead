/** Turns a whole Story save into text that can be pasted into another browser, and back. */
import { NOTES } from '../story';
import { type GhostRecord, readGhosts } from './graveyard';
import { readNotes } from './journal';
import { freshStart, type Progress, readProgress } from './progress';
import { isKeepsake } from './upgrades';

export interface StoryData {
  progress: Progress;
  /** Ids of the notes found. */
  notes: string[];
  /** By floor. They hold XP, so they belong to the save. */
  ghosts: Record<string, GhostRecord>;
}

export const newStory = (): StoryData => ({ progress: freshStart(), notes: [], ghosts: {} });

export const isUntouched = (story: StoryData): boolean => JSON.stringify(story) === JSON.stringify(newStory());

const count = (n: number, thing: string): string => `${n} ${thing}${n === 1 ? '' : 's'}`;

export function describeStory({ progress, notes, ghosts }: StoryData): string {
  const { growth, upgrades, armory } = progress;
  const keepsakes = upgrades.filter(isKeepsake).length;
  return `Level ${growth.level}, ${count(new Set(upgrades).size - keepsakes, 'upgrade')}, ${keepsakes > 0 ? `${count(keepsakes, 'keepsake')}, ` : ''}${count(Object.keys(armory).length, 'weapon')}, ` +
    `${notes.length} of ${NOTES.length} notes, ${count(Object.keys(ghosts).length, 'ghost')} waiting.`;
}

/** Catches a code that was cut short or mistyped. FNV-1a, always 7 characters. */
function checksum(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(36).padStart(7, '0');
}

/** Habits are long fractions. Three decimals fight the same and make a much shorter code. */
const shorten = (_key: string, value: unknown): unknown => (typeof value === 'number' ? Math.round(value * 1000) / 1000 : value);

export function writeCode(story: StoryData): string {
  const bytes = new TextEncoder().encode(JSON.stringify(story, shorten));
  // Plain base64: the URL kind has underscores, which chat apps turn into italics.
  const body = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')).replace(/=+$/, '');
  return `YD1-${body}-${checksum(body)}`;
}

/** Null when the text holds no complete code. Line breaks and text around the code do no harm. */
export function readCode(text: string): StoryData | null {
  const [, body, sum] = /YD1-([A-Za-z0-9+/]+)-([0-9a-z]{7})/.exec(text.replace(/\s+/g, '')) ?? [];
  if (!body || checksum(body) !== sum) return null;
  try {
    const bytes = Uint8Array.from(atob(body), (char) => char.charCodeAt(0));
    const story: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!story || typeof story !== 'object') return null;
    const { progress, notes, ghosts } = story as Record<string, unknown>;
    return { progress: readProgress(progress), notes: readNotes(notes), ghosts: readGhosts(ghosts) };
  } catch {
    return null;
  }
}
