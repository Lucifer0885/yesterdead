import type * as Phaser from 'phaser';
import { nextStep } from '../logic/grid';
import { angleBetween } from '../logic/hit';
import { TILE } from '../textures';
import { Actor, type Arena } from './actor';

export type FoeKind = 'husk' | 'spitter' | 'ram';

interface FoeStats {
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
}

export const FOES: Record<FoeKind, FoeStats> = {
  husk: { name: 'Husk', hp: 6, radius: 5, speed: 52, attackRange: 28, windup: 400, attack: 170, recovery: 520, heavy: false },
  spitter: { name: 'Spitter', hp: 4, radius: 5, speed: 44, attackRange: 135, windup: 550, attack: 60, recovery: 1100, heavy: false },
  ram: { name: 'Ram', hp: 12, radius: 6, speed: 34, attackRange: 115, windup: 700, attack: 750, recovery: 600, heavy: true },
};

const NOTICE_RANGE = 150;
const CHARGE_SPEED = 265;
const WALL_STUN_MS = 1300;
const STAGGER_MS = 220;

type Mood = 'asleep' | 'hunt' | 'windup' | 'attack' | 'recover';

export class Foe extends Actor {
  private mood: Mood = 'asleep';
  private moodStart = 0;
  private moodEnd = 0;
  private aim = 0;
  private strafe = Math.random() < 0.5 ? 1 : -1;
  private struck = new Set<Actor>();
  private readonly stats: FoeStats;

  constructor(arena: Arena & Phaser.Scene, x: number, y: number, readonly kind: FoeKind) {
    const stats = FOES[kind];
    super(arena, x, y, kind, 'foe', stats.name, stats.hp, stats.radius);
    this.stats = stats;
  }

  think(deltaMs: number): void {
    const { arena, stats } = this;
    const hero = arena.hero;
    const toHero = Math.atan2(hero.y - this.y, hero.x - this.x);
    const distance = Math.hypot(hero.x - this.x, hero.y - this.y);
    const sees = arena.canSee(this, hero);
    let vx = 0;
    let vy = 0;
    const go = (angle: number, speed: number) => {
      vx = Math.cos(angle) * speed;
      vy = Math.sin(angle) * speed;
    };

    switch (this.mood) {
      case 'asleep':
        if (sees && distance < NOTICE_RANGE) this.wake();
        break;

      case 'hunt':
        if (sees && distance < stats.attackRange && arena.now >= this.moodEnd) {
          this.aim = toHero;
          this.enter('windup', stats.windup);
          arena.sfx('warn');
        } else if (this.kind === 'spitter' && sees && distance < 95) {
          // Backs away while circling, rather than standing still.
          go(toHero + Math.PI - 0.9 * this.strafe, stats.speed);
          if (!this.body.blocked.none) this.strafe *= -1;
        } else {
          go(sees ? toHero : this.pathAngle(toHero), stats.speed);
        }
        break;

      case 'windup': {
        // Keeps turning at first, then commits, which is the moment to dodge.
        const committed = arena.now > this.moodEnd - (this.kind === 'ram' ? 260 : 160);
        if (!committed) this.aim += angleBetween(this.aim, toHero) * Math.min(1, deltaMs / 90);
        if (arena.now >= this.moodEnd) this.release();
        break;
      }

      case 'attack':
        if (this.kind === 'spitter') {
          if (arena.now >= this.moodEnd) this.enter('recover', stats.recovery);
          break;
        }
        go(this.aim, this.kind === 'ram' ? CHARGE_SPEED : 190);
        arena.swing(this, {
          aim: this.aim, reach: this.kind === 'ram' ? 9 : 11, arc: Math.PI,
          damage: this.kind === 'ram' ? 2 : 1, knockback: this.kind === 'ram' ? 330 : 180,
        }, this.struck);
        if (this.kind === 'ram' && !this.body.blocked.none && arena.now > this.moodStart + 60) {
          arena.shake(0.008);
          arena.sfx('crash');
          this.push(this.aim + Math.PI, 140);
          this.enter('recover', WALL_STUN_MS);
        } else if (arena.now >= this.moodEnd) {
          this.enter('recover', stats.recovery);
        }
        break;

      case 'recover':
        if (arena.now >= this.moodEnd) this.enter('hunt', 0);
        break;
    }

    this.drive(vx, vy, deltaMs);
    if (this.mood !== 'asleep') this.setFlipX(Math.cos(this.mood === 'hunt' ? toHero : this.aim) < 0);
    if (this.mood === 'windup') this.angle = Math.sin(arena.now / 18) * 4;
    else if (this.mood === 'recover' && this.kind === 'ram') this.angle = Math.sin(arena.now / 120) * 9;
    else this.angle = vx || vy ? Math.sin(arena.now / 85) * 6 : 0;
  }

  private wake(): void {
    // A short random delay keeps a group from attacking in step.
    this.enter('hunt', 250 + Math.random() * 500);
  }

  private pathAngle(fallback: number): number {
    const at = { x: Math.floor(this.x / TILE), y: Math.floor(this.y / TILE) };
    const step = nextStep(this.arena.grid, this.arena.pathToHero, at);
    if (!step) return fallback;
    return Math.atan2((step.y + 0.5) * TILE - this.y, (step.x + 0.5) * TILE - this.x);
  }

  private release(): void {
    this.struck.clear();
    this.enter('attack', this.stats.attack);
    if (this.kind !== 'spitter') this.arena.threatened(this);
    if (this.kind === 'spitter') {
      this.arena.shoot(this, { texture: 'spit', angle: this.aim, speed: 125, damage: 1, knockback: 130 });
      this.arena.sfx('shoot');
    }
  }

  private enter(mood: Mood, ms: number): void {
    this.mood = mood;
    this.moodStart = this.arena.now;
    this.moodEnd = this.arena.now + ms;
  }

  /** Shows where a coming attack will land. */
  drawWarning(g: Phaser.GameObjects.Graphics): void {
    if (this.mood !== 'windup') return;
    const progress = Math.min(1, (this.arena.now - this.moodStart) / this.stats.windup);
    const cos = Math.cos(this.aim);
    const sin = Math.sin(this.aim);
    if (this.kind === 'ram') {
      g.lineStyle(12, 0xf0b541, 0.12 + 0.2 * progress);
      g.lineBetween(this.x, this.y, this.x + cos * 150 * progress, this.y + sin * 150 * progress);
    } else if (this.kind === 'husk') {
      g.fillStyle(0xf0b541, 0.15 + 0.25 * progress);
      g.slice(this.x, this.y, 30 * progress, this.aim - 0.6, this.aim + 0.6);
      g.fillPath();
    } else {
      g.fillStyle(0xf0b541, 0.9);
      g.fillCircle(this.x + cos * 9, this.y + sin * 9, 1 + 2.5 * progress);
    }
  }

  onHurt(): void {
    if (this.mood === 'asleep') this.wake();
    else if (!this.stats.heavy) this.enter('recover', STAGGER_MS);
  }
}
