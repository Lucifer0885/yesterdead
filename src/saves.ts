import { Graveyard } from './logic/graveyard';
import { Journal } from './logic/journal';

/** Looked up on use, because just touching localStorage throws in some private modes. */
const storage = {
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
};

export const graveyard = new Graveyard(storage);
export const journal = new Journal(storage);
