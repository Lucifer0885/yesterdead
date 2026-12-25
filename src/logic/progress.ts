import { MAX_LEVEL, WEAPON_IDS, type WeaponId } from '../entities/weapons';
import { type Growth, isUpgrades, type UpgradeId, xpFor } from './upgrades';

const KEY = 'yesterdead.story.v1';

/** The best level reached with each weapon the player has carried. */
export type Armory = Partial<Record<WeaponId, number>>;

/** What Story keeps between runs. */
export interface Progress {
  growth: Growth;
  upgrades: UpgradeId[];
  armory: Armory;
}

export const freshStart = (): Progress => ({ growth: { level: 1, xp: 0, picks: 0 }, upgrades: [], armory: { sword: 0 } });

const isCount = (value: unknown, max: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;

/** Saved data can be old, damaged or edited, so each part is checked and only sound parts are kept. */
export function readProgress(value: unknown): Progress {
  const fresh = freshStart();
  if (!value || typeof value !== 'object') return fresh;
  const { growth, upgrades, armory } = value as Partial<Record<keyof Progress, unknown>>;
  const { level, xp, picks } = (growth ?? {}) as Partial<Growth>;
  const goodGrowth = isCount(level, 999) && level >= 1 && isCount(xp, xpFor(level) - 1) && isCount(picks, level - 1);
  const levels = (armory ?? {}) as Record<string, unknown>;
  const carried = WEAPON_IDS.filter((id) => isCount(levels[id], MAX_LEVEL)).map((id) => [id, levels[id]]);
  return {
    growth: goodGrowth ? { level, xp, picks } : fresh.growth,
    upgrades: isUpgrades(upgrades) ? upgrades : fresh.upgrades,
    armory: { ...fresh.armory, ...Object.fromEntries(carried) },
  };
}

export class StorySave {
  /** Kept in memory too, for when the browser saves nothing. */
  private progress: Progress;

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>) {
    let saved: unknown = null;
    try {
      saved = JSON.parse(storage.getItem(KEY) ?? 'null');
    } catch {
      // Unreadable, so the story starts from the beginning.
    }
    this.progress = readProgress(saved);
  }

  load(): Progress {
    return structuredClone(this.progress);
  }

  save({ growth, upgrades, armory }: Progress): void {
    this.progress = structuredClone({ growth, upgrades, armory });
    try {
      this.storage.setItem(KEY, JSON.stringify(this.progress));
    } catch {
      // Storage is full or switched off. Progress lasts until the page closes.
    }
  }
}
