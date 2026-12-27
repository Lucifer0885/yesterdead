import * as Phaser from 'phaser';
import type { FoeKind } from '../logic/foes';
import { type Grid, lineOfSight, nextStep } from '../logic/grid';
import type { SoundName } from '../sound';
import { TILE } from '../tiles';
import type { Fighter } from './fighter';
import type { Foe } from './foe';

export type Side = 'player' | 'foe';

export interface Shot {
  texture: 'arrow' | 'spit' | 'wind' | 'bubble' | 'clod' | 'knife';
  angle: number;
  speed: number;
  damage: number;
  knockback: number;
  /** Gone after this long. */
  lifeMs?: number;
  /** Walls it can still bounce off. */
  bounces?: number;
  /** Flies on through whatever it hits. */
  through?: boolean;
  /** Multiplies the damage after each enemy it goes through. */
  gain?: number;
}

export interface Swing {
  aim: number;
  reach: number;
  arc: number;
  damage: number;
  knockback: number;
}

/** What actors need from the scene they fight in. */
export interface Arena {
  /** Game time in ms. It stops during pauses and hit-stop. */
  readonly now: number;
  readonly grid: Grid;
  /** How deep this is. Enemies go by it. */
  readonly floor: number;
  readonly hero: Fighter;
  /** Steps from each tile to the hero. */
  readonly pathToHero: Int16Array;
  canSee(from: Actor, to: Actor): boolean;
  /** Hits every enemy of the attacker in the swing that is not in `struck` yet. */
  swing(attacker: Actor, swing: Swing, struck: Set<Actor>): void;
  shoot(attacker: Actor, shot: Shot): void;
  /** Hits every enemy of the attacker within the radius that is not in `struck`. */
  blast(attacker: Actor, radius: number, damage: number, knockback: number, struck?: Set<Actor>): void;
  /** Whether the target slips a blow that would land now. */
  dodges(target: Actor): boolean;
  /** Hits the hero, unless they slip it. */
  strike(attacker: Actor, damage: number, angle: number, knockback: number): void;
  /** Sets a patch of floor on fire. It hurts the hero and nobody else. */
  burn(attacker: Actor, x: number, y: number, radius: number, ms: number): void;
  /** Other foes in sight of this one. */
  foesNear(foe: Foe, radius: number): Foe[];
  spawn(kind: FoeKind, x: number, y: number): Foe;
  sfx(name: SoundName): void;
  shake(strength: number): void;
  /** A foe's close attack was just let loose. */
  threatened(by: Actor): void;
}

/** Anything that can move, be hit and die. */
export abstract class Actor extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;
  hp: number;
  safeUntil = 0;
  private knockX = 0;
  private knockY = 0;
  private flashUntil = 0;
  private readonly shadow: Phaser.GameObjects.Image;

  constructor(
    protected readonly arena: Arena & Phaser.Scene,
    x: number,
    y: number,
    texture: string,
    readonly side: Side,
    readonly displayName: string,
    public maxHp: number,
    readonly radius: number,
    frame?: string,
  ) {
    super(arena, x, y, texture, frame);
    this.hp = maxHp;
    arena.add.existing(this);
    arena.physics.add.existing(this);
    this.body.setCircle(radius, this.width / 2 - radius, this.height / 2 - radius);
    this.shadow = arena.add.image(x, y, 'shadow').setDepth(-5);
  }

  get alive(): boolean {
    return this.hp > 0;
  }

  /** Whether anything can hit it right now. */
  get exposed(): boolean {
    return true;
  }

  /** Sets this frame's speed; knockback is added on top and fades out. */
  protected drive(vx: number, vy: number, deltaMs: number): void {
    this.setVelocity(vx + this.knockX, vy + this.knockY);
    const fade = Math.exp(-deltaMs / 70);
    this.knockX *= fade;
    this.knockY *= fade;
    this.setDepth(this.y);
    this.shadow.setPosition(this.x, this.y + this.height / 2 - 1);
    if (this.flashUntil && this.arena.now >= this.flashUntil) {
      this.flashUntil = 0;
      this.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    }
  }

  /** Which way to walk to reach the hero: straight if the whole body fits, else along the path. */
  protected wayToHero(): number {
    const { grid, hero, pathToHero } = this.arena;
    const straight = Math.atan2(hero.y - this.y, hero.x - this.x);
    const sideX = Math.sin(straight) * (this.radius + 1);
    const sideY = -Math.cos(straight) * (this.radius + 1);
    const fits = [1, -1].every((side) =>
      lineOfSight(grid, TILE, this.x + sideX * side, this.y + sideY * side, hero.x, hero.y));
    if (fits) return straight;
    const at = { x: Math.floor(this.x / TILE), y: Math.floor(this.y / TILE) };
    // Caught on a corner: back to the middle of the tile, then on.
    const next = this.body.blocked.none ? nextStep(grid, pathToHero, at) : at;
    if (!next) return straight;
    return Math.atan2((next.y + 0.5) * TILE - this.y, (next.x + 0.5) * TILE - this.x);
  }

  push(angle: number, speed: number): void {
    this.knockX += Math.cos(angle) * speed;
    this.knockY += Math.sin(angle) * speed;
  }

  flash(colour: number, ms: number): void {
    this.flashUntil = this.arena.now + ms;
    this.setTint(colour).setTintMode(Phaser.TintModes.FILL);
  }

  /** Called after damage that did not kill. */
  abstract onHurt(): void;

  /** Stops whatever it was doing, for a while. */
  abstract daze(ms: number): void;

  override destroy(fromScene?: boolean): void {
    this.shadow?.destroy();
    super.destroy(fromScene);
  }
}
