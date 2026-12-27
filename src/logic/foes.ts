/** Who lives where. Numbers and words only: how each one fights is in entities/foes. */
import type { Rng } from './rng';
import type { UpgradeId } from './upgrades';

export interface FoeStats {
  /** Shown as "A Husk got you", so it must start with a consonant. */
  name: string;
  hp: number;
  radius: number;
  speed: number;
  /** Starts an attack when the hero is visible and this close. */
  attackRange: number;
  windup: number;
  attack: number;
  recovery: number;
  /** Heavy foes are not interrupted by being hit. */
  heavy: boolean;
  xp: number;
  /** One of a kind, so it goes by its name alone. */
  boss?: true;
  /** Told once, the first time it is met. The story part is left out of Fresh Grave. */
  story?: string;
  hint?: string;
}

export const FOES = {
  // Anywhere
  husk: { name: 'Husk', hp: 6, radius: 5, speed: 52, attackRange: 28, windup: 400, attack: 170, recovery: 520, heavy: false, xp: 1 },
  spitter: { name: 'Spitter', hp: 4, radius: 5, speed: 44, attackRange: 135, windup: 550, attack: 60, recovery: 1100, heavy: false, xp: 1 },
  ram: { name: 'Ram', hp: 12, radius: 6, speed: 34, attackRange: 115, windup: 700, attack: 750, recovery: 600, heavy: true, xp: 2 },
  // The Crypt
  gravedigger: {
    name: 'Gravedigger', hp: 7, radius: 5, speed: 46, attackRange: 130, windup: 500, attack: 1500, recovery: 1000, heavy: false, xp: 2,
    story: 'He dug yours before breakfast.', hint: 'He tunnels. Keep off the spot where the ground breaks.',
  },
  pallbearer: {
    name: 'Pallbearer', hp: 10, radius: 6, speed: 40, attackRange: 36, windup: 520, attack: 240, recovery: 950, heavy: true, xp: 2,
    story: 'They carried you down this morning and expect you to stay.', hint: 'The coffin lid stops blows from the front. Get behind it, or wait for the shove.',
  },
  // The Drowned Chapel
  mourner: {
    name: 'Mourner', hp: 6, radius: 5, speed: 40, attackRange: 72, windup: 700, attack: 700, recovery: 1200, heavy: false, xp: 1,
    story: 'She came to your funeral, and nobody told her it was over.', hint: 'Roll through the wail as it reaches you.',
  },
  chorister: {
    name: 'Chorister', hp: 4, radius: 5, speed: 46, attackRange: 125, windup: 800, attack: 60, recovery: 1700, heavy: false, xp: 1,
    story: 'Still on the second hymn.', hint: 'The hymn shields others from one hit. Stop the singer first.',
  },
  // The Root Garden
  hound: {
    name: 'Hound', hp: 5, radius: 5, speed: 80, attackRange: 74, windup: 360, attack: 270, recovery: 750, heavy: false, xp: 2,
    story: "Gran's dog was put in this soil. It never learned to stay buried.", hint: 'It gets up again, unless you hit it while it is down.',
  },
  hired: {
    name: 'Hired knife', hp: 5, radius: 5, speed: 62, attackRange: 46, windup: 400, attack: 150, recovery: 1000, heavy: false, xp: 2,
    story: 'Somebody paid him to do it from the front and be quick.', hint: 'Look for a shadow with nobody in it. He shows himself when he strikes.',
  },
  // The Foundry
  slag: {
    name: 'Slag', hp: 7, radius: 6, speed: 36, attackRange: 62, windup: 560, attack: 320, recovery: 800, heavy: false, xp: 2,
    story: 'Poured the same day as the knife. It never finished cooling.', hint: 'It leaves fire where it lands, and splits when it dies.',
  },
  cinder: { name: 'Cinder', hp: 2, radius: 4, speed: 66, attackRange: 26, windup: 420, attack: 150, recovery: 600, heavy: false, xp: 0 },
  bellows: {
    name: 'Bellows', hp: 10, radius: 6, speed: 32, attackRange: 70, windup: 800, attack: 650, recovery: 1200, heavy: true, xp: 2,
    story: 'The smith went home. Nobody told the fire.', hint: 'After the deep breath comes the flame. Get beside it.',
  },
  // The Winter Hall
  dancer: {
    name: 'Dancer', hp: 8, radius: 5, speed: 48, attackRange: 120, windup: 600, attack: 2400, recovery: 1500, heavy: true, xp: 2,
    story: 'The same song all evening, and nobody has sat down.', hint: 'It spins off the walls until it is dizzy. Hit it then.',
  },
  dragger: {
    name: 'Dragger', hp: 9, radius: 6, speed: 40, attackRange: 118, windup: 620, attack: 380, recovery: 1000, heavy: true, xp: 2,
    story: 'He is here to drag the lake for a girl who is still upstairs.', hint: 'The hook pulls you in. Roll away before the swing.',
  },
  // One boss for each, at the stairs. How long their moves take is with the moves.
  sexton: {
    name: 'The Sexton', hp: 55, radius: 7, speed: 38, attackRange: 400, windup: 500, attack: 200, recovery: 1000, heavy: true, xp: 8, boss: true,
    story: 'He counted the coffins tonight and one of them was light.', hint: 'Graves open in rows. Step out of the row, and hit him while he leans on the spade.',
  },
  organ: {
    name: 'The Organ', hp: 90, radius: 13, speed: 0, attackRange: 400, windup: 500, attack: 200, recovery: 1000, heavy: true, xp: 12, boss: true,
    story: 'It knows two hymns, one for each of you.', hint: 'It cannot move. Slip between the notes, and find the gap in the wave.',
  },
  paid: {
    name: 'The Paid Man', hp: 115, radius: 5, speed: 66, attackRange: 400, windup: 500, attack: 200, recovery: 1000, heavy: true, xp: 16, boss: true,
    story: 'You told him not to listen if you tried to talk him out of it.', hint: 'When there are several of him, stand between the lines. Then he has to stop for breath.',
  },
  forge: {
    name: 'The Forge', hp: 150, radius: 11, speed: 28, attackRange: 400, windup: 500, attack: 200, recovery: 1000, heavy: true, xp: 20, boss: true,
    story: 'It is still working on your order. You paid double.', hint: 'Make it charge into a wall, then hit it. Close in, you can outrun the flame.',
  },
  lake: {
    name: 'The Lake', hp: 180, radius: 9, speed: 34, attackRange: 400, windup: 500, attack: 200, recovery: 1000, heavy: true, xp: 25, boss: true,
    story: 'It was promised a girl at nine, and it has come indoors to look for her.',
    hint: 'The ice breaks where you stand, so keep moving. Hit it while it rests.',
  },
} satisfies Record<string, FoeStats>;

export type FoeKind = keyof typeof FOES;
export const FOE_KINDS = Object.keys(FOES) as FoeKind[];
export const statsOf = (kind: FoeKind): FoeStats => FOES[kind];

/** Chances per place. Each has two of its own, and some of the common dead between them. */
export const ROSTERS: Record<string, Partial<Record<FoeKind, number>>> = {
  crypt: { husk: 4, gravedigger: 2, pallbearer: 2, spitter: 1 },
  chapel: { husk: 3, mourner: 3, chorister: 2, spitter: 1 },
  garden: { husk: 2, hound: 3, hired: 2, ram: 1 },
  foundry: { husk: 2, slag: 3, bellows: 2, ram: 1 },
  winter: { husk: 2, dancer: 3, dragger: 2, spitter: 1 },
};

/** More than this many of a kind in one room is a slog rather than a fight. */
const ROOM_LIMIT: Partial<Record<FoeKind, number>> = { chorister: 1, pallbearer: 2, bellows: 2, dancer: 2, dragger: 2, hired: 2, gravedigger: 2 };

/** Who holds the stairs of each place, the least floor the fight needs, in tiles, and the keepsake it leaves. */
export const BOSSES: Record<string, { kind: FoeKind; room: { w: number; h: number }; leaves: UpgradeId }> = {
  crypt: { kind: 'sexton', room: { w: 11, h: 9 }, leaves: 'pencil' },
  chapel: { kind: 'organ', room: { w: 12, h: 10 }, leaves: 'hymn' },
  garden: { kind: 'paid', room: { w: 11, h: 9 }, leaves: 'shadow' },
  foundry: { kind: 'forge', room: { w: 13, h: 9 }, leaves: 'coal' },
  winter: { kind: 'lake', room: { w: 12, h: 10 }, leaves: 'coat' },
};

// --- The days start over --------------------------------------------------

/** How many times the days have started over: 0 on the first five floors, 1 on the next five. */
export const lapOf = (floor: number): number => Math.floor((floor - 1) / Object.keys(BOSSES).length);

/** From this lap on, every blow from an enemy takes one heart more. */
export const HEAVY_LAP = 2;

/** After the first lap a boss goes by how deep it is, or the first one back would be weaker than the last one was. */
const BOSS_DEPTH = { from: 180, each: 45 };

/** What a kind is like on this floor. */
export function statsOn(kind: FoeKind, floor: number): FoeStats {
  const stats = statsOf(kind);
  const lap = lapOf(floor);
  if (stats.boss) return lap === 0 ? stats : { ...stats, hp: BOSS_DEPTH.from + BOSS_DEPTH.each * (floor - Object.keys(BOSSES).length) };
  return {
    ...stats,
    hp: Math.round(stats.hp * (1 + 0.1 * (floor - 1) + 0.7 * lap)),
    speed: stats.speed * Math.min(1.25, 1 + 0.08 * lap),
    windup: stats.windup * Math.max(0.7, 1 - 0.1 * lap),
    recovery: stats.recovery * Math.max(0.5, 1 - 0.2 * lap),
  };
}

/** How many wait in a room of this many tiles. */
export function crowd(floor: number, tiles: number, rng: Pick<Rng, 'int'>): number {
  const lap = lapOf(floor);
  const most = Math.min(12, 7 + 2 * lap, Math.max(3, Math.floor(tiles / 7)));
  return Math.min(most, rng.int(2, 3) + Math.floor(floor / 2) + lap);
}

export function fillRoom(place: string, count: number, rng: Pick<Rng, 'pick'>): FoeKind[] {
  const roster = ROSTERS[place];
  const bag = (Object.keys(roster) as FoeKind[]).flatMap((kind) => Array<FoeKind>(roster[kind] ?? 0).fill(kind));
  const chosen: FoeKind[] = [];
  while (chosen.length < count) {
    chosen.push(rng.pick(bag.filter((kind) => chosen.filter((other) => other === kind).length < (ROOM_LIMIT[kind] ?? Infinity))));
  }
  return chosen;
}
