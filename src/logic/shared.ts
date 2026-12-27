/** Data that travels between the game and the server, and the checks on it. */
import { type Arms, MAX_LEVEL, WEAPON_IDS } from '../entities/weapons';
import type { Habits } from './habits';
import { isMode, type Mode } from './modes';
import { isKeepsake, isUpgrades, type UpgradeId } from './upgrades';

/** Shorter runs leave no ghost, so dying on purpose is not worth it. */
export const KILLS_FOR_GHOST = 5;
export const NAME_LENGTH = 16;
/** Stands in for the killer when a run ends with the story. Such a run leaves no ghost. */
export const AT_REST = 'nobody';
/** Stands in for the killer when the player walked away from a run. It counts like any other, and leaves a ghost. */
export const WALKED_AWAY = 'walking away';

export interface RunReport {
  /** Made by the game, so a repeated send is only counted once. */
  id: string;
  mode: Mode;
  /** Random and private: it is never sent to other players. */
  player: string;
  name: string;
  floor: number;
  kills: number;
  killer: string;
  /** The shared ghost that ended the run, if one did. */
  killerGhost: string | null;
  arms: Arms;
  upgrades: UpgradeId[];
  habits: Habits;
  seconds: number;
}

/** Story players only meet ghosts with at most this many more upgrades than they have. */
export const GHOST_LEAD = 2;

export interface SharedGhost {
  id: string;
  name: string;
  arms: Arms;
  upgrades: UpgradeId[];
  habits: Habits;
  victims: number;
}

export interface Score {
  rank: number;
  name: string;
  floor: number;
  kills: number;
  arms: Arms;
  you: boolean;
}

export interface Leaderboard {
  top: Score[];
  /** The player's own best, when it is not in the top list. */
  you: Score | null;
}

export interface RunResult {
  /** Place of the player's best run, and how many players there are. */
  rank: number;
  players: number;
}

type Loose = Record<string, unknown>;

const isObject = (value: unknown): value is Loose => typeof value === 'object' && value !== null && !Array.isArray(value);
const inRange = (value: unknown, min: number, max: number) => typeof value === 'number' && value >= min && value <= max;
const isCount = (value: unknown, min: number, max: number) => Number.isInteger(value) && inRange(value, min, max);
export const isId = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f-]{36}$/.test(value);

export function isArms(value: unknown): value is Arms {
  return isObject(value) && (WEAPON_IDS as unknown[]).includes(value.id) && isCount(value.level, 0, MAX_LEVEL);
}

export function isHabits(value: unknown): value is Habits {
  if (!isObject(value) || !isObject(value.rolls)) return false;
  const { toward, side, away } = value.rolls;
  return (
    inRange(value.range, 0, 1000) && inRange(value.pace, 0, 100) && inRange(value.dodge, 0, 1) &&
    inRange(value.strafe, 0, 1) && inRange(toward, 0, 1) && inRange(side, 0, 1) && inRange(away, 0, 1)
  );
}

/** Keeps letters, digits, spaces and a little punctuation, from any language. */
export function cleanName(value: unknown): string {
  if (typeof value !== 'string') return 'Nameless';
  const cleaned = value.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} _.'-]/gu, '').replace(/\s+/g, ' ').trim();
  return [...cleaned].slice(0, NAME_LENGTH).join('').trim() || 'Nameless';
}

/**
 * Returns the run if it could have happened, or null. This stops nonsense, not
 * a determined cheat: the score is still whatever the browser says it is.
 */
export function readRun(value: unknown): RunReport | null {
  if (!isObject(value)) return null;
  const { id, mode, player, floor, kills, killer, killerGhost, arms, upgrades, habits, seconds } = value;
  if (!isId(id) || !isMode(mode) || !isId(player) || !isArms(arms) || !isUpgrades(upgrades) || !isHabits(habits)) return null;
  if (killerGhost !== null && !isId(killerGhost)) return null;
  if (typeof killer !== 'string' || !/^[a-z ]{1,20}$/.test(killer)) return null;
  if (!isCount(floor, 1, 999) || !isCount(kills, 0, 99_999) || !inRange(seconds, 0, 1e6)) return null;
  const run = { id, mode, player, name: cleanName(value.name), floor, kills, killer, killerGhost, arms, upgrades, habits, seconds } as RunReport;
  // The deepest floors hold about 200 enemies, and nobody kills four a second for long.
  if (run.kills > run.floor * 200 || run.kills > 10 + run.seconds * 4 || run.seconds < (run.floor - 1) * 2) return null;
  if (run.mode === 'grave') {
    // From nothing, each upgrade takes a level, and each level more than one kill's worth, ghosts aside.
    // Keepsakes come on top, at most one a floor.
    const keepsakes = run.upgrades.filter(isKeepsake).length;
    if (run.upgrades.length - keepsakes > run.kills || keepsakes > Math.min(run.floor, run.kills)) return null;
  }
  return run;
}
