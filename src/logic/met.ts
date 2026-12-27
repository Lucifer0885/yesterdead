import { FOE_KINDS, type FoeKind } from './foes';

const KEY = 'yesterdead.met.v1';

/** Which enemies the player has been told about, so each is only introduced once. */
export class Met {
  private readonly kinds: Set<FoeKind>;

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>) {
    let saved: unknown = null;
    try {
      saved = JSON.parse(storage.getItem(KEY) ?? '[]');
    } catch {
      // Unreadable, so everyone is introduced again.
    }
    this.kinds = new Set(Array.isArray(saved) ? FOE_KINDS.filter((kind) => (saved as unknown[]).includes(kind)) : []);
  }

  has(kind: FoeKind): boolean {
    return this.kinds.has(kind);
  }

  add(kind: FoeKind): void {
    this.kinds.add(kind);
    try {
      this.storage.setItem(KEY, JSON.stringify([...this.kinds]));
    } catch {
      // Storage is full or switched off. It lasts until the page closes.
    }
  }
}
