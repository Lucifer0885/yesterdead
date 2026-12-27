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
  /** What it does at level 2 and up. Each time it is taken is one level. The numbers are in GROWTH. */
  more?: readonly string[];
  /** Plain numbers, with nothing new to do in a fight. */
  stat?: true;
  /** The limit in Story, where it would otherwise pile up for good. */
  storyMax?: number;
  /** Ghosts use it too. The others would hurt without a warning, or mean nothing to a ghost. */
  ghost?: true;
  /** Left behind by a boss each time it is beaten, and never on offer. */
  keepsake?: true;
}

export const UPGRADES = {
  whirl: { name: 'Whirl', text: 'Every third swing hits all around you.', weapon: 'sword', ghost: true,
    more: [
      'Every other swing hits all around you.',
      'Every swing hits all around you.',
    ],
  },
  windblade: { name: 'Wind blade', text: 'Every other swing throws a blade of air.', weapon: 'sword', ghost: true,
    more: [
      'Every swing throws a blade of air.',
      'Every swing throws a blade of air, and it does 50% more damage.',
    ],
  },
  flurry: { name: 'Flurry', text: 'After a kill you swing much faster for 3 seconds.', weapon: 'sword',
    more: [
      'After a kill you swing much faster for 4.5 seconds.',
      'After a kill you swing much faster for 6 seconds.',
    ],
  },
  second: { name: 'Second thrust', text: 'A lighter thrust follows each one.', weapon: 'spear', ghost: true,
    more: [
      'A second thrust follows each one, almost as strong as the first.',
      'A second thrust follows each one, just as strong as the first.',
    ],
  },
  running: { name: 'Running start', text: 'A thrust straight out of a roll goes further and does double damage.', weapon: 'spear',
    more: [
      'A thrust straight out of a roll goes further and does 2.5 times the damage.',
      'A thrust straight out of a roll goes further and does triple damage.',
    ],
  },
  pin: { name: 'Pin', text: 'Enemies with a wall behind them take 80% more damage and are stunned.', weapon: 'spear',
    more: [
      'Enemies with a wall behind them take 120% more damage and are stunned.',
      'Enemies with a wall behind them take 160% more damage and are stunned.',
    ],
  },
  shockwave: { name: 'Shockwave', text: 'Each slam also hurts enemies further out.', weapon: 'hammer', ghost: true,
    more: [
      'Each slam hurts enemies in a wider ring, and 30% harder.',
      'Each slam hurts enemies in a very wide ring, and 60% harder.',
    ],
  },
  daze: { name: 'Dazing blow', text: 'Anything you hit is stunned for a second, even rams.', weapon: 'hammer',
    more: [
      'Anything you hit is stunned for 1.5 seconds, even rams.',
      'Anything you hit is stunned for 2 seconds, even rams.',
    ],
  },
  follow: { name: 'Follow-through', text: 'After a killing blow you can swing again at once.', weapon: 'hammer',
    more: [
      'After a killing blow you can swing again at once, for 25% more damage.',
      'After a killing blow you can swing again at once, for 50% more damage.',
    ],
  },
  twin: { name: 'Twin arrows', text: 'You fire two lighter arrows at once.', weapon: 'bow', ghost: true,
    more: [
      'You fire three lighter arrows at once.',
      'You fire four lighter arrows at once.',
    ],
  },
  ricochet: { name: 'Ricochet', text: 'Arrows bounce off walls twice.', weapon: 'bow', ghost: true,
    more: [
      'Arrows bounce off walls four times.',
      'Arrows bounce off walls six times.',
    ],
  },
  through: { name: 'Clean through', text: 'Arrows go through enemies and keep flying.', weapon: 'bow',
    more: [
      'Arrows go through enemies, and do 25% more damage after each one.',
      'Arrows go through enemies, and do 50% more damage after each one.',
    ],
  },
  riposte: { name: 'Riposte', text: 'Roll through an attack and your next one does double damage.',
    more: [
      'Roll through an attack and your next one does 2.5 times the damage.',
      'Roll through an attack and your next one does triple damage.',
    ],
  },
  swat: { name: 'Swat', text: 'Your swings send shots back at enemies.', melee: true,
    more: [
      'Your swings send shots back at enemies, 50% harder.',
      'Your swings send shots back at enemies, twice as hard.',
    ],
  },
  tumble: { name: 'Tumble', text: 'Rolling into enemies hurts them and knocks them away.',
    more: [
      'Rolling into enemies knocks them away and hurts them 50% more.',
      'Rolling into enemies knocks them away and hurts them twice as much.',
    ],
  },
  harvest: { name: 'Harvest', text: 'Every tenth kill gives you a heart.',
    more: [
      'Every eighth kill gives you a heart.',
      'Every sixth kill gives you a heart.',
    ],
  },
  spite: { name: 'Spite', text: 'When you are hit, everything near you is hurt and thrown back.',
    more: [
      'When you are hit, everything near you is thrown back and hurt 50% more.',
      'When you are hit, everything in a wide ring is thrown back and hurt twice as much.',
    ],
  },
  heart: { name: 'Extra heart', text: 'You can hold one more heart, and it comes full.', stat: true, storyMax: 2, ghost: true,
    more: [
      'You can hold 2 more hearts than you started with.',
      'You can hold 3 more hearts than you started with.',
    ],
  },
  edge: { name: 'Sharper edge', text: 'All your attacks do 15% more damage.', stat: true, storyMax: 2,
    more: [
      'All your attacks do 30% more damage in total.',
      'All your attacks do 45% more damage in total.',
      'All your attacks do 60% more damage in total.',
      'All your attacks do 75% more damage in total.',
    ],
  },
  pencil: { name: 'The Sexton\'s pencil', text: 'A gravestone comes up where each enemy falls, and hurts the others beside it.', keepsake: true,
    more: [
      'A gravestone comes up where each enemy falls, and hurts the others around it twice as much.',
      'A gravestone comes up where each enemy falls, and hurts everything around it three times as much.',
    ],
  },
  hymn: { name: 'The second hymn', text: 'It shields you from one hit, then takes 30 seconds to come back. A pale ring shows it is ready.', keepsake: true,
    more: [
      'It shields you from one hit, then takes 20 seconds to come back. A pale ring shows it is ready.',
      'It shields you from one hit, then takes 12 seconds to come back. A pale ring shows it is ready.',
    ],
  },
  shadow: { name: 'The other half', text: 'When you roll, your shadow stays behind and strikes whoever is near it. It needs 2 seconds between strikes.', keepsake: true,
    more: [
      'When you roll, your shadow stays behind and strikes twice as hard. It needs 1.5 seconds between strikes.',
      'When you roll, your shadow stays behind and strikes three times as hard. It needs 1 second between strikes.',
    ],
  },
  coal: { name: 'A live coal', text: 'Every fourth hit you land sets the enemy on fire.', keepsake: true,
    more: [
      'Every third hit you land sets the enemy on fire, and it burns twice as hot.',
      'Every second hit you land sets the enemy on fire, and it burns three times as hot.',
    ],
  },
  coat: { name: 'Wren\'s coat', text: 'Once on each floor, a hit that would have killed you leaves you one heart and freezes everything near you.', keepsake: true,
    more: [
      'Once on each floor, a hit that would have killed you leaves you three hearts and freezes everything near you.',
      'Once on each floor, a hit that would have killed you leaves you five hearts and freezes everything near you.',
    ],
  },
} satisfies Record<string, Upgrade>;

/** How strong each upgrade is at levels 1, 2 and 3. */
export const GROWTH = {
  /** One swing in this many. */
  whirl: [3, 2, 1],
  /** One swing in this many, and the share of a blow each blade does. */
  windblade: [{ every: 2, share: 0.6 }, { every: 1, share: 0.6 }, { every: 1, share: 0.9 }],
  /** Milliseconds. */
  flurry: [3000, 4500, 6000],
  /** Share of the first thrust. */
  second: [0.6, 0.8, 1],
  /** Times the damage. */
  running: [2, 2.5, 3],
  pin: [1.8, 2.2, 2.6],
  shockwave: [{ radius: 62, share: 0.5 }, { radius: 74, share: 0.65 }, { radius: 86, share: 0.8 }],
  /** Milliseconds. */
  daze: [1000, 1500, 2000],
  /** Times the damage of the swing after a killing blow. */
  follow: [1, 1.25, 1.5],
  twin: [{ arrows: 2, share: 0.65 }, { arrows: 3, share: 0.55 }, { arrows: 4, share: 0.5 }],
  /** Walls. */
  ricochet: [2, 4, 6],
  /** Times the damage, again for each enemy an arrow has gone through. */
  through: [1, 1.25, 1.5],
  riposte: [2, 2.5, 3],
  /** Damage. */
  swat: [3, 4.5, 6],
  tumble: [3, 4.5, 6],
  /** One kill in this many. */
  harvest: [10, 8, 6],
  pencil: [{ radius: 27, damage: 2 }, { radius: 34, damage: 4 }, { radius: 41, damage: 6 }],
  /** Milliseconds until it is back. */
  hymn: [30_000, 20_000, 12_000],
  shadow: [{ everyMs: 2000, damage: 2 }, { everyMs: 1500, damage: 4 }, { everyMs: 1000, damage: 6 }],
  /** One hit in this many, and the damage of each of the three burns. */
  coal: [{ hits: 4, damage: 1 }, { hits: 3, damage: 2 }, { hits: 2, damage: 3 }],
  /** Hearts it leaves. */
  coat: [1, 3, 5],
  spite: [{ radius: 48, damage: 3 }, { radius: 48, damage: 4.5 }, { radius: 68, damage: 6 }],
} as const satisfies Partial<Record<UpgradeId, readonly unknown[]>>;
export type Growing = keyof typeof GROWTH;

export type UpgradeId = keyof typeof UPGRADES;
export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];
const about = (id: UpgradeId): Upgrade => UPGRADES[id];

export const timesTaken = (known: readonly UpgradeId[], id: UpgradeId): number => known.filter((other) => other === id).length;

/** The highest level it can reach. */
export function mostOf(id: UpgradeId, mode: Mode): number {
  const max = 1 + (about(id).more?.length ?? 0);
  const { storyMax = max } = about(id);
  return mode === 'story' ? storyMax : max;
}

/** What it does at this level. */
export function describe(id: UpgradeId, level: number): string {
  const { text, more = [] } = about(id);
  return more[Math.min(level - 1, more.length) - 1] ?? text;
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
  take((id) => about(id).weapon === undefined && !about(id).stat);
  for (let i = 0; i < 3; i++) take(() => true);
  return chosen;
}

export function isUpgrades(value: unknown): value is UpgradeId[] {
  return Array.isArray(value) && value.length <= 80 &&
    value.every((id) => (UPGRADE_IDS as unknown[]).includes(id)) &&
    (value as UpgradeId[]).every((id) => timesTaken(value as UpgradeId[], id) <= mostOf(id, 'grave'));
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
