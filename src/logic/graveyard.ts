import type { Arms } from '../entities/weapons';
import type { Habits } from './habits';
import { isArms, isHabits } from './shared';

/** Everything needed to bring a dead character back as an enemy. */
export interface GhostRecord {
  arms: Arms;
  habits: Habits;
  kills: number;
  killer: string;
  diedAt: number;
}

const KEY = 'yesterdead.ghosts.v1';

/** Saved data can be old, damaged or edited, so nothing is taken on trust. */
function isGhost(value: unknown): value is GhostRecord {
  const ghost = value as GhostRecord | null;
  return !!ghost && isArms(ghost.arms) && isHabits(ghost.habits) && typeof ghost.killer === 'string' &&
    Number.isFinite(ghost.kills) && Number.isFinite(ghost.diedAt);
}

/** Keeps the latest ghost for each floor. */
export class Graveyard {
  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>) {}

  ghostOn(floor: number): GhostRecord | null {
    const ghost = this.read()[String(floor)];
    return isGhost(ghost) ? ghost : null;
  }

  bury(floor: number, ghost: GhostRecord): void {
    this.write({ ...this.read(), [floor]: ghost });
  }

  putToRest(floor: number): void {
    const ghosts = this.read();
    delete ghosts[String(floor)];
    this.write(ghosts);
  }

  private read(): Record<string, unknown> {
    try {
      const data: unknown = JSON.parse(this.storage.getItem(KEY) ?? '{}');
      return data && typeof data === 'object' && !Array.isArray(data) ? { ...data } : {};
    } catch {
      return {};
    }
  }

  private write(ghosts: Record<string, unknown>): void {
    try {
      this.storage.setItem(KEY, JSON.stringify(ghosts));
    } catch {
      // Storage is full or switched off. The game still works, without this ghost.
    }
  }
}
