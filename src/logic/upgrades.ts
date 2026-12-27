/** What a run can learn, and how fast. Pure rules: the effects live with the fighters and the scene. */
import { WEAPONS, type WeaponId } from '../entities/weapons';
import type { Mode } from './modes';
import type { Rng } from './rng';

interface Upgrade {
  name: string;
  text: string;
  /** Only works with this weapon. */
  weapon?: WeaponId;
  /** Works with anything but a bow. */
  melee?: true;
  /** How many levels it has, one for each time it is taken. One if missing. */
  max?: number;
  /** What it does from level 2 on, all levels together. */
  grown?: (level: number) => string;
  /** The limit in Story, where it would otherwise pile up for good. */
  storyMax?: number;
  /** Ghosts use it too. The others would hurt without a warning, or mean nothing to a ghost. */
  ghost?: true;
  /** Left behind by a boss, and never on offer. */
  keepsake?: true;
}

export const UPGRADES = {
  whirl: { name: 'Whirl', text: 'Every third swing hits all around you.', weapon: 'sword', ghost: true },
  windblade: { name: 'Wind blade', text: 'Every other swing throws a blade of air.', weapon: 'sword', ghost: true },
  flurry: { name: 'Flurry', text: 'After a kill you swing much faster for 3 seconds.', weapon: 'sword' },
  second: { name: 'Second thrust', text: 'A lighter thrust follows each one.', weapon: 'spear', ghost: true },
  running: { name: 'Running start', text: 'A thrust straight out of a roll goes further and does double damage.', weapon: 'spear' },
  pin: { name: 'Pin', text: 'Enemies with a wall behind them take 80% more damage and are stunned.', weapon: 'spear' },
  shockwave: { name: 'Shockwave', text: 'Each slam also hurts enemies further out.', weapon: 'hammer', ghost: true },
  daze: { name: 'Dazing blow', text: 'Anything you hit is stunned for a second, even rams.', weapon: 'hammer' },
  follow: { name: 'Follow-through', text: 'After a killing blow you can swing again at once.', weapon: 'hammer' },
  twin: { name: 'Twin arrows', text: 'You fire two lighter arrows at once.', weapon: 'bow', ghost: true },
  ricochet: { name: 'Ricochet', text: 'Arrows bounce off walls twice.', weapon: 'bow', ghost: true },
  through: { name: 'Clean through', text: 'Arrows go through enemies and keep flying.', weapon: 'bow' },
  riposte: { name: 'Riposte', text: 'Roll through an attack and your next one does double damage.' },
  swat: { name: 'Swat', text: 'Your swings send shots back at enemies.', melee: true },
  tumble: { name: 'Tumble', text: 'Rolling into enemies hurts them and knocks them away.' },
  harvest: { name: 'Harvest', text: 'Every tenth kill gives you a heart.' },
  spite: { name: 'Spite', text: 'When you are hit, everything near you is hurt and thrown back.' },
  heart: { name: 'Extra heart', text: 'You can hold one more heart, and it comes full.', grown: (level: number) => `You can hold ${level} more hearts than you started with.`, max: 3, storyMax: 2, ghost: true },
  edge: { name: 'Sharper edge', text: 'All your attacks do 15% more damage.', grown: (level: number) => `All your attacks do ${15 * level}% more damage in total.`, max: 5, storyMax: 2 },
  pencil: { name: 'The Sexton\'s pencil', text: 'A gravestone comes up where each enemy falls, and hurts the others beside it.', keepsake: true },
  hymn: { name: 'The second hymn', text: 'It shields you from one hit, then takes 30 seconds to come back. A pale ring shows it is ready.', keepsake: true },
  shadow: { name: 'The other half', text: 'When you roll, your shadow stays behind and strikes whoever is near it. It needs 2 seconds between strikes.', keepsake: true },
  coal: { name: 'A live coal', text: 'Every fourth hit you land sets the enemy on fire.', keepsake: true },
  coat: { name: 'Wren\'s coat', text: 'Once on each floor, a hit that would have killed you leaves you one heart and freezes everything near you.', keepsake: true },
} satisfies Record<string, Upgrade>;

export type UpgradeId = keyof typeof UPGRADES;
export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];
const about = (id: UpgradeId): Upgrade => UPGRADES[id];

export const timesTaken = (known: readonly UpgradeId[], id: UpgradeId): number => known.filter((other) => other === id).length;

/** The highest level it can reach. */
export function mostOf(id: UpgradeId, mode: Mode): number {
  const { max = 1, storyMax = max } = about(id);
  return mode === 'story' ? storyMax : max;
}

/** What it does at this level. */
export function describe(id: UpgradeId, level: number): string {
  const { text, grown } = about(id);
  return level > 1 && grown ? grown(level) : text;
}

/** Whether an upgrade does anything with this weapon in hand. */
export function fits(id: UpgradeId, weapon: WeaponId): boolean {
  const { weapon: only, melee } = about(id);
  return only ? only === weapon : !melee || WEAPONS[weapon].kind === 'melee';
}

export function kindOf(id: UpgradeId): string {
  const { weapon, melee, keepsake } = about(id);
  if (keepsake) return 'Keepsake';
  return weapon ? WEAPONS[weapon].name : melee ? 'Sword, spear, hammer' : 'Any weapon';
}

export const isKeepsake = (id: UpgradeId): boolean => about(id).keepsake === true;

/** What a ghost with this weapon still knows. */
export const ghostKnows = (known: readonly UpgradeId[], weapon: WeaponId): UpgradeId[] =>
  known.filter((id) => about(id).ghost && fits(id, weapon));

/** The name as it reads in the middle of a sentence. */
export const inSentence = (id: UpgradeId): string => UPGRADES[id].name.replace(/^(The|A)\b/, (word) => word.toLowerCase());

/** Names, with the level of the ones past their first. */
export function listUpgrades(known: readonly UpgradeId[]): string {
  return [...new Set(known)].map((id) => {
    const times = timesTaken(known, id);
    return times > 1 ? `${UPGRADES[id].name} level ${times}` : UPGRADES[id].name;
  }).join(', ');
}

/** Everything still to learn with this weapon in hand. */
export function openUpgrades(known: readonly UpgradeId[], weapon: WeaponId, mode: Mode): UpgradeId[] {
  return UPGRADE_IDS.filter((id) => {
    return !isKeepsake(id) && fits(id, weapon) && timesTaken(known, id) < mostOf(id, mode);
  });
}

/** Up to three to choose from: one for the weapon in hand, one for any weapon, and one more of either kind. */
export function offer(known: readonly UpgradeId[], weapon: WeaponId, mode: Mode, rng: Pick<Rng, 'int'>): UpgradeId[] {
  const open = openUpgrades(known, weapon, mode);
  const chosen: UpgradeId[] = [];
  const take = (wanted: (id: UpgradeId) => boolean) => {
    const pool = open.filter((id) => !chosen.includes(id) && wanted(id));
    if (pool.length > 0 && chosen.length < 3) chosen.push(pool[rng.int(0, pool.length - 1)]);
  };
  take((id) => about(id).weapon !== undefined);
  take((id) => about(id).weapon === undefined && about(id).max === undefined);
  for (let i = 0; i < 3; i++) take(() => true);
  return chosen;
}

export function isUpgrades(value: unknown): value is UpgradeId[] {
  return Array.isArray(value) && value.length <= 40 &&
    value.every((id) => (UPGRADE_IDS as unknown[]).includes(id)) &&
    (value as UpgradeId[]).every((id) => timesTaken(value as UpgradeId[], id) <= (about(id).max ?? 1));
}

// --- Experience -----------------------------------------------------------

/** For beating a ghost. What other enemies give is in foes.ts. */
export const GHOST_XP = 8;

export interface Growth {
  level: number;
  /** Earned since the last level. */
  xp: number;
  /** Levels gained but not yet spent on an upgrade. */
  picks: number;
}

/** Enough pieces to feel like a pile, few enough to pick up in one pass. */
const MAX_PIECES = 14;

/** XP as the pieces an enemy drops. They always add up to all of it. */
export function splitXp(xp: number): number[] {
  const count = Math.min(MAX_PIECES, xp);
  return Array.from({ length: count }, (_, i) => Math.floor(xp / count) + (i < xp % count ? 1 : 0));
}

export const xpFor = (level: number): number => 4 + level * 3;

export function gain(growth: Growth, amount: number): Growth {
  let { level, xp, picks } = growth;
  xp += amount;
  while (xp >= xpFor(level)) {
    xp -= xpFor(level);
    level++;
    picks++;
  }
  return { level, xp, picks };
}
