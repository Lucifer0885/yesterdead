/** XP lying on the floor. Enemies drop it, and the hero has to walk over it. */
import type * as Phaser from 'phaser';
import type { Fighter } from '../entities/fighter';
import { splitXp } from '../logic/upgrades';

/** What they need from the scene. */
export interface ShardHost {
  readonly now: number;
  readonly hero: Fighter;
  readonly calm: boolean;
  image(x: number, y: number, texture: string): Phaser.GameObjects.Image;
  /** No wall between two points. */
  clear(from: { x: number; y: number }, to: { x: number; y: number }): boolean;
  /** `streak` counts the pieces picked up in one go, from 0. */
  collect(xp: number, streak: number): void;
}

interface Shard {
  image: Phaser.GameObjects.Image;
  xp: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
  x: number;
  y: number;
  droppedAt: number;
  /** When the hero came close enough. From then on it follows. */
  pulledAt: number | null;
}

/** How long a piece flies before it lands and can be picked up. */
const FLIGHT_MS = 340;
const HOP = 14;
/** Close enough to count as walking over it. A little wider than the hero, so nobody has to aim. */
const PULL_RANGE = 26;
const TOUCH_RANGE = 9;
const PULL = { speed: 130, gain: 0.9 };
/** One piece at a time, so a pile is a run of notes and not one noise. */
const BETWEEN_MS = 45;
const STREAK_MS = 900;
/** Pieces worth this much look bigger. */
const BIG = 3;

export class Shards {
  private shards: Shard[] = [];
  private nextAt = 0;
  private lastAt = -Infinity;
  private streak = 0;

  constructor(private readonly host: ShardHost) {}

  /** XP still on the floor. */
  get left(): number {
    return this.shards.reduce((sum, { xp }) => sum + xp, 0);
  }

  get places(): { x: number; y: number }[] {
    return this.shards.map(({ x, y }) => ({ x, y }));
  }

  drop(xp: number, { x, y }: { x: number; y: number }): void {
    const { host } = this;
    const pieces = splitXp(xp);
    const turn = Math.random() * Math.PI * 2;
    pieces.forEach((worth, i) => {
      const angle = turn + (i / pieces.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.6;
      const far = 10 + Math.random() * (6 + pieces.length * 2);
      const from = { x, y };
      const spot = { x: x + Math.cos(angle) * far, y: y + Math.sin(angle) * far * 0.8 };
      const to = host.clear(from, spot) ? spot : from;
      const image = host.image(x, y, worth >= BIG ? 'shard-big' : 'shard');
      this.shards.push({ image, xp: worth, from, to, x, y, droppedAt: host.now, pulledAt: null });
    });
  }

  update(stepMs: number): void {
    const { host } = this;
    const { now, hero } = host;
    this.shards = this.shards.filter((shard) => {
      const age = now - shard.droppedAt;
      if (age < FLIGHT_MS) {
        const t = age / FLIGHT_MS;
        const out = 1 - (1 - t) ** 2;
        shard.x = shard.from.x + (shard.to.x - shard.from.x) * out;
        shard.y = shard.from.y + (shard.to.y - shard.from.y) * out;
        shard.image.setPosition(shard.x, shard.y - (host.calm ? 0 : HOP * 4 * t * (1 - t)));
        return true;
      }
      const away = Math.hypot(hero.x - shard.x, hero.y - shard.y);
      if (hero.alive && shard.pulledAt === null && (away < TOUCH_RANGE || (away < PULL_RANGE && host.clear(hero, shard)))) shard.pulledAt = now;
      if (hero.alive && shard.pulledAt !== null) {
        const reach = ((PULL.speed + (now - shard.pulledAt) * PULL.gain) * stepMs) / 1000;
        const share = away > 0 ? Math.min(1, reach / away) : 1;
        shard.x += (hero.x - shard.x) * share;
        shard.y += (hero.y - shard.y) * share;
        if (away - reach < TOUCH_RANGE && now >= this.nextAt) {
          this.take(shard);
          return false;
        }
      }
      const bob = host.calm || shard.pulledAt !== null ? 0 : Math.sin(now / 260 + shard.to.x) * 1.5;
      shard.image.setPosition(shard.x, shard.y + bob);
      return true;
    });
  }

  private take({ image, xp }: Shard): void {
    const { now } = this.host;
    this.streak = now - this.lastAt < STREAK_MS ? this.streak + 1 : 0;
    this.lastAt = now;
    this.nextAt = now + BETWEEN_MS;
    image.destroy();
    this.host.collect(xp, this.streak);
  }
}
