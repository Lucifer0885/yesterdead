import { Graveyard } from './logic/graveyard';
import { Journal } from './logic/journal';
import type { Mode } from './logic/modes';
import { StorySave } from './logic/progress';

/** Looked up on use, because just touching localStorage throws in some private modes. */
const storage = {
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
};

/** Each mode has its own ghosts. */
export const graveyards: Record<Mode, Graveyard> = {
  story: new Graveyard(storage, 'yesterdead.story.ghosts.v1'),
  grave: new Graveyard(storage, 'yesterdead.ghosts.v1'),
};
export const journal = new Journal(storage);
export const storySave = new StorySave(storage);
