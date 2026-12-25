import type { Arms } from '../entities/weapons';
import type { Habits } from './habits';
import { isArms, isHabits } from './shared';
import { isUpgrades, type UpgradeId } from './upgrades';

/** Everything needed to bring a dead character back as an enemy. */
export interface GhostRecord {
  arms: Arms;
  habits: Habits;
  upgrades: UpgradeId[];
  kills: number;
  killer: string;
  diedAt: number;
  /** Story only: the experience it took from the player. */
  xp: number;
}

/** Saved data can be old, damaged or edited, so nothing is taken on trust. */
function readGhost(value: unknown): GhostRecord | null {
  const ghost = value as GhostRecord | null;
  const sound = !!ghost && isArms(ghost.arms) && isHabits(ghost.habits) && typeof ghost.killer === 'string' &&
    Number.isFinite(ghost.kills) && Number.isFinite(ghost.diedAt);
  if (!sound) return null;
  // Older ghosts have no upgrades and hold no experience.
  const { upgrades = [], xp = 0 } = ghost;
  return isUpgrades(upgrades) && Number.isInteger(xp) && xp >= 0 && xp < 1e5 ? { ...ghost, upgrades, xp } : null;
}

/** The sound ghosts in saved data, by floor. */
export function readGhosts(value: unknown): Record<string, GhostRecord> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const ghosts: Record<string, GhostRecord> = {};
  for (const [floor, saved] of Object.entries(value)) {
    const ghost = readGhost(saved);
    if (ghost && /^[1-9]\d{0,2}$/.test(floor)) ghosts[floor] = ghost;
  }
  return ghosts;
}

/** Keeps the latest ghost for each floor. */
export class Graveyard {
  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>, private readonly key: string) {}

  ghostOn(floor: number): GhostRecord | null {
    return readGhost(this.read()[String(floor)]);
  }

  bury(floor: number, ghost: GhostRecord): void {
    this.write({ ...this.read(), [floor]: ghost });
  }

  putToRest(floor: number): void {
    const ghosts = this.read();
    delete ghosts[String(floor)];
    this.write(ghosts);
  }

  all(): Record<string, GhostRecord> {
    return readGhosts(this.read());
  }

  replaceAll(ghosts: Record<string, GhostRecord>): void {
    this.write(ghosts);
  }

  private read(): Record<string, unknown> {
    try {
      const data: unknown = JSON.parse(this.storage.getItem(this.key) ?? '{}');
      return data && typeof data === 'object' && !Array.isArray(data) ? { ...data } : {};
    } catch {
      return {};
    }
  }

  private write(ghosts: Record<string, unknown>): void {
    try {
      this.storage.setItem(this.key, JSON.stringify(ghosts));
    } catch {
      // Storage is full or switched off. The game still works, without this ghost.
    }
  }
}
