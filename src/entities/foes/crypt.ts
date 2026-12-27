/** The people who buried you this morning. */
import type * as Phaser from 'phaser';
import type { FoeKind } from '../../logic/foes';
import { angleBetween } from '../../logic/hit';
import { Foe, type Sight, type Stage, warnCircle, warnCone } from '../foe';

/** How long before surfacing it stops and the ground breaks. */
const SURFACE_MS = 520;
const TUNNEL_SPEED = 112;
const SURFACE_RADIUS = 21;

/** Goes under, follows you, and comes up where you stand. */
export class Gravedigger extends Foe {
  private get under(): boolean {
    return this.mood === 'attack';
  }

  override get exposed(): boolean {
    return !this.under;
  }

  private get surfacing(): boolean {
    return this.under && this.moodEnd - this.arena.now < SURFACE_MS;
  }

  protected override release(): void {
    this.arena.sfx('dig');
  }

  protected override attack({ distance }: Sight): void {
    if (this.surfacing) return;
    if (distance > 5) this.go(this.wayToHero(), TUNNEL_SPEED);
    // Right below: no need to use up the rest of the time.
    else this.moodEnd = Math.min(this.moodEnd, this.arena.now + SURFACE_MS);
  }

  protected override finish(): void {
    this.arena.threatened(this);
    this.arena.blast(this, SURFACE_RADIUS, 1, 220);
    this.arena.sfx('crash');
  }

  protected override pose(walking: boolean): void {
    super.pose(walking);
    this.setVisible(!this.under);
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    g.fillStyle(0x2b2030, 0.8);
    g.fillEllipse(this.x, this.y + 6, 20 * progress, 9 * progress);
  }

  protected override mark(g: Phaser.GameObjects.Graphics): void {
    if (!this.under) return;
    if (this.surfacing) warnCircle(g, this, SURFACE_RADIUS, 1 - (this.moodEnd - this.arena.now) / SURFACE_MS);
    const wobble = Math.sin(this.arena.now / 40);
    g.fillStyle(0x8a7a84, 1);
    g.fillEllipse(this.x, this.y + 3, 15 + wobble, 8);
    g.fillStyle(0x2b2030, 1);
    g.fillEllipse(this.x + wobble, this.y + 3, 8, 3);
  }
}

/** Slow enough that a player who circles it gets round the back. */
const TURN_SPEED = 2;
const COVER = 1.15;
const LEAK = 0.2;

/** Hides behind a coffin lid, and only drops it to shove. */
export class Pallbearer extends Foe {
  private readonly lid: Phaser.GameObjects.Image;

  constructor(arena: Stage, x: number, y: number, kind: FoeKind, texture?: string) {
    super(arena, x, y, kind, texture);
    this.lid = arena.add.image(x, y, 'lid');
  }

  private get covered(): boolean {
    return this.mood === 'hunt';
  }

  override absorb(amount: number, angle: number): number {
    const left = super.absorb(amount, angle);
    if (left === 0 || !this.covered || Math.abs(angleBetween(this.aim, angle + Math.PI)) > COVER) return left;
    this.arena.sfx('clang');
    return left * LEAK;
  }

  protected override wantsToAttack(sight: Sight): boolean {
    return super.wantsToAttack(sight) && Math.abs(angleBetween(this.aim, sight.toHero)) < 0.6;
  }

  protected override hunt({ sees, toHero }: Sight, deltaMs: number): void {
    const way = this.wayToHero();
    const turn = angleBetween(this.aim, sees ? toHero : way);
    const most = (TURN_SPEED * deltaMs) / 1000;
    this.aim += Math.max(-most, Math.min(most, turn));
    this.go(way, Math.abs(turn) > 1 ? this.stats.speed * 0.4 : this.stats.speed);
  }

  protected override attack(): void {
    this.go(this.aim, 200);
    this.arena.swing(this, { aim: this.aim, reach: 16, arc: 2, damage: 1, knockback: 380 }, this.struck);
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    warnCone(g, this, this.aim, 46, 1.3, progress);
  }

  protected override pose(walking: boolean): void {
    super.pose(walking);
    const out = { asleep: 0, hunt: 9, windup: 9 - 13 * this.progress, attack: 15, recover: 0 }[this.mood];
    const down = this.mood === 'recover' || this.mood === 'asleep';
    this.lid
      .setPosition(this.x + (down ? 9 : Math.cos(this.aim) * out), this.y + (down ? 3 : Math.sin(this.aim) * out))
      .setRotation(down ? 0.35 : this.aim)
      .setDepth(this.depth + (!down && Math.sin(this.aim) < -0.2 ? -0.5 : 0.5));
  }

  override destroy(fromScene?: boolean): void {
    this.lid?.destroy();
    super.destroy(fromScene);
  }
}
