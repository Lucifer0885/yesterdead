import type * as Phaser from 'phaser';
import { type FoeKind, type FoeStats, statsOn } from '../logic/foes';
import { angleBetween } from '../logic/hit';
import { Actor, type Arena } from './actor';

export type Stage = Arena & Phaser.Scene;
type Mood = 'asleep' | 'hunt' | 'windup' | 'attack' | 'recover';

/** Where the hero is, seen from a foe. */
export interface Sight {
  toHero: number;
  distance: number;
  sees: boolean;
}

const NOTICE_RANGE = 150;
const STAGGER_MS = 220;
/** The colour of every warning, so it is learned once. */
export const WARNING = 0xf0b541;

/**
 * Sleeps, hunts, warns, attacks and rests, in that order. Each kind fills in
 * its own attack; every one of them shows a warning before it can hurt.
 */
export abstract class Foe extends Actor {
  protected mood: Mood = 'asleep';
  protected moodStart = 0;
  protected moodEnd = 0;
  protected aim = 0;
  protected strafe = Math.random() < 0.5 ? 1 : -1;
  protected readonly struck = new Set<Actor>();
  protected readonly stats: FoeStats;
  /** Aim locks this long before the attack, which is the moment to dodge. */
  protected readonly commitMs: number = 160;
  /** A hymn protects it from the next hit. */
  warded = false;
  private vx = 0;
  private vy = 0;

  constructor(arena: Stage, x: number, y: number, readonly kind: FoeKind, texture: string = kind) {
    const stats = statsOn(kind, arena.floor);
    super(arena, x, y, texture, 'foe', stats.name, stats.hp, stats.radius);
    this.stats = stats;
  }

  get awake(): boolean {
    return this.mood !== 'asleep';
  }

  think(deltaMs: number): void {
    const { arena } = this;
    const { hero } = arena;
    const sight: Sight = {
      toHero: Math.atan2(hero.y - this.y, hero.x - this.x),
      distance: Math.hypot(hero.x - this.x, hero.y - this.y),
      sees: arena.canSee(this, hero),
    };
    this.vx = this.vy = 0;

    switch (this.mood) {
      case 'asleep':
        if (this.notices(sight)) this.wake();
        break;
      case 'hunt':
        if (arena.now >= this.moodEnd && this.wantsToAttack(sight)) {
          this.aim = sight.toHero;
          this.enter('windup', this.times.windup);
          arena.sfx('warn');
        } else {
          this.hunt(sight, deltaMs);
        }
        break;
      case 'windup':
        if (arena.now <= this.moodEnd - this.commitMs) this.aim += angleBetween(this.aim, sight.toHero) * Math.min(1, deltaMs / 90);
        if (arena.now >= this.moodEnd) {
          this.struck.clear();
          this.enter('attack', this.times.attack);
          this.release(sight);
        }
        break;
      case 'attack':
        this.attack(sight, deltaMs);
        // The attack may have ended itself.
        if (this.mood === 'attack' && arena.now >= this.moodEnd) {
          this.enter('recover', this.times.recovery);
          this.finish();
        }
        break;
      case 'recover':
        if (arena.now >= this.moodEnd) this.enter('hunt', 0);
        break;
    }

    this.drive(this.vx, this.vy, deltaMs);
    if (this.awake) this.setFlipX(Math.cos(this.mood === 'hunt' ? sight.toHero : this.aim) < 0);
    this.pose(this.vx !== 0 || this.vy !== 0);
  }

  // --- What each kind fills in --------------------------------------------

  /** Whether something sleeping wakes up. */
  protected notices({ sees, distance }: Sight): boolean {
    return sees && distance < NOTICE_RANGE;
  }

  /** How long each part of the coming attack takes. */
  protected get times(): Pick<FoeStats, 'windup' | 'attack' | 'recovery'> {
    return this.stats;
  }

  protected wantsToAttack({ sees, distance }: Sight): boolean {
    return sees && distance < this.stats.attackRange;
  }

  protected hunt(_sight: Sight, _deltaMs: number): void {
    this.go(this.wayToHero());
  }

  /** The moment the warning ends. */
  protected release(_sight: Sight): void {
    this.arena.threatened(this);
  }

  /** Every frame of the attack. */
  protected attack(_sight: Sight, _deltaMs: number): void {}

  /** The moment the attack has run its course. */
  protected finish(): void {}

  /** Shows where the coming attack will land. Progress goes from 0 to 1. */
  protected abstract warn(g: Phaser.GameObjects.Graphics, progress: number): void;

  /** Anything else on the ground, in any mood. */
  protected mark(_g: Phaser.GameObjects.Graphics): void {}

  protected pose(walking: boolean): void {
    const { now } = this.arena;
    if (this.mood === 'windup') this.angle = Math.sin(now / 18) * 4;
    else this.angle = walking ? Math.sin(now / 85) * 6 : 0;
  }

  /** Called by the scene when this foe is killed for good. */
  onDeath(): void {}

  /** Called when a blow would kill. True if it only goes down for now. */
  falls(): boolean {
    return false;
  }

  /** How much of a blow gets through. The angle is the way the blow travels. */
  absorb(amount: number, _angle: number): number {
    if (!this.warded) return amount;
    this.warded = false;
    this.arena.sfx('clang');
    return 0;
  }

  // --- Tools for them -----------------------------------------------------

  protected go(angle: number, speed = this.stats.speed): void {
    this.vx = Math.cos(angle) * speed;
    this.vy = Math.sin(angle) * speed;
  }

  /** Backs away while circling, rather than standing still. */
  protected keepAway(toHero: number): void {
    this.go(toHero + Math.PI - 0.9 * this.strafe);
    if (!this.body.blocked.none) this.strafe *= -1;
  }

  protected enter(mood: Mood, ms: number): void {
    this.mood = mood;
    this.moodStart = this.arena.now;
    this.moodEnd = this.arena.now + ms;
  }

  /** How far into this mood it is, 0 to 1. */
  protected get progress(): number {
    return Math.min(1, (this.arena.now - this.moodStart) / Math.max(1, this.moodEnd - this.moodStart));
  }

  private wake(): void {
    // A short random delay keeps a group from attacking in step.
    this.enter('hunt', 250 + Math.random() * 500);
  }

  drawWarning(g: Phaser.GameObjects.Graphics): void {
    if (this.mood === 'windup') this.warn(g, this.progress);
    this.mark(g);
    if (this.warded) {
      g.lineStyle(2, 0xbff4ee, 0.85);
      g.strokeCircle(this.x, this.y, this.radius + 7);
    }
  }

  daze(ms: number): void {
    this.enter('recover', ms);
  }

  onHurt(): void {
    if (this.mood === 'asleep') this.wake();
    else if (!this.stats.heavy) this.enter('recover', STAGGER_MS);
  }
}

// --- Warnings several kinds share -----------------------------------------

type Pen = Phaser.GameObjects.Graphics;
interface Spot { x: number; y: number }

export function warnCone(g: Pen, { x, y }: Spot, aim: number, reach: number, arc: number, progress: number): void {
  g.fillStyle(WARNING, 0.15 + 0.25 * progress);
  g.slice(x, y, reach * progress, aim - arc / 2, aim + arc / 2);
  g.fillPath();
}

export function warnLine(g: Pen, { x, y }: Spot, aim: number, length: number, width: number, progress: number): void {
  g.lineStyle(width, WARNING, 0.12 + 0.2 * progress);
  g.lineBetween(x, y, x + Math.cos(aim) * length * progress, y + Math.sin(aim) * length * progress);
}

export function warnCircle(g: Pen, { x, y }: Spot, radius: number, progress: number): void {
  g.fillStyle(WARNING, 0.1 + 0.18 * progress);
  g.fillCircle(x, y, radius * progress);
  g.lineStyle(1, WARNING, 0.5);
  g.strokeCircle(x, y, radius);
}

/** A glow in front of something about to shoot. */
export function warnShot(g: Pen, { x, y }: Spot, aim: number, progress: number): void {
  g.fillStyle(WARNING, 0.9);
  g.fillCircle(x + Math.cos(aim) * 9, y + Math.sin(aim) * 9, 1 + 2.5 * progress);
}
