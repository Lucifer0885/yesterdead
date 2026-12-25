import { type Note, NOTES } from '../story';

const KEY = 'yesterdead.notes.v1';

/** The ids of real notes in saved data, in story order. */
export const readNotes = (value: unknown): string[] =>
  Array.isArray(value) ? NOTES.map((note) => note.id).filter((id) => value.includes(id)) : [];

/** The notes found so far. They stay found when the player dies. */
export class Journal {
  /** Kept in memory too, for when the browser saves nothing. */
  private found: Set<string>;

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>) {
    this.found = new Set(this.read());
  }

  has(note: Note): boolean {
    return this.found.has(note.id);
  }

  /** The next note this place has to give, if any is left. */
  nextIn(place: string): Note | null {
    return NOTES.find((note) => note.place === place && !this.has(note)) ?? null;
  }

  add(note: Note): void {
    this.replaceAll([...this.found, note.id]);
  }

  all(): string[] {
    return readNotes([...this.found]);
  }

  replaceAll(ids: string[]): void {
    this.found = new Set(ids);
    try {
      this.storage.setItem(KEY, JSON.stringify([...this.found]));
    } catch {
      // Storage is full or switched off. The notes last until the page closes.
    }
  }

  get count(): number {
    return this.found.size;
  }

  get complete(): boolean {
    return this.found.size === NOTES.length;
  }

  private read(): string[] {
    try {
      return readNotes(JSON.parse(this.storage.getItem(KEY) ?? '[]'));
    } catch {
      return [];
    }
  }
}
