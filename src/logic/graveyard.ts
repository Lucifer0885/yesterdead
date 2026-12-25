import { type Arms, MAX_LEVEL, WEAPON_IDS } from '../entities/weapons';
import type { Habits } from './habits';

/** Everything needed to bring a dead character back as an enemy. */
export interface GhostRecord {
  arms: Arms;
  habits: Habits;
  kills: number;
  killer: string;
  diedAt: number;
}

/** Shorter runs leave no ghost, so dying on purpose is not worth it. */
export const KILLS_FOR_GHOST = 5;

const KEY = 'yesterdead.ghosts.v1';

const isNumber = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && value >= min && value <= max;

/** Saved data can be old, damaged or edited, so nothing is taken on trust. */
function isGhost(value: unknown): value is GhostRecord {
  const ghost = value as GhostRecord | null;
  const habits = ghost?.habits;
  return (
    !!ghost && !!habits && !!habits.rolls && !!ghost.arms &&
    WEAPON_IDS.includes(ghost.arms.id) &&
    Number.isInteger(ghost.arms.level) && isNumber(ghost.arms.level, 0, MAX_LEVEL) &&
    isNumber(habits.range, 0, 1000) && isNumber(habits.pace, 0, 100) &&
    isNumber(habits.dodge, 0, 1) && isNumber(habits.strafe, 0, 1) &&
    isNumber(habits.rolls.toward, 0, 1) && isNumber(habits.rolls.side, 0, 1) && isNumber(habits.rolls.away, 0, 1) &&
    isNumber(ghost.kills, 0, 1e6) && typeof ghost.killer === 'string' && isNumber(ghost.diedAt, 0, 1e15)
  );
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
