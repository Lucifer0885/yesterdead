/** What the soil gave back, and the man who was paid to put you in it. */
import type * as Phaser from 'phaser';
import { angleBetween } from '../../logic/hit';
import { Foe, type Sight, warnLine } from '../foe';

const DOWN_MS = 2600;

/** Circles, pounces, and gets up once after being killed. */
export class Hound extends Foe {
  private lives = 1;
  private downUntil = 0;

  private get down(): boolean {
    return this.arena.now < this.downUntil;
  }

  override falls(): boolean {
    if (this.lives === 0) return false;
    this.lives--;
    this.downUntil = this.arena.now + DOWN_MS;
    // Still there to be hit, and any hit is enough.
    this.hp = 0.01;
    this.enter('recover', DOWN_MS);
    return true;
  }

  override think(deltaMs: number): void {
    if (this.downUntil === 0) {
      super.think(deltaMs);
    } else if (this.down) {
      this.drive(0, 0, deltaMs);
      const left = this.downUntil - this.arena.now;
      this.setAngle(left < 700 ? 180 + Math.sin(this.arena.now / 25) * 8 : 180).setAlpha(0.75);
    } else {
      this.downUntil = 0;
      this.hp = Math.ceil(this.maxHp * 0.6);
      this.setAlpha(1);
      this.arena.sfx('warn');
      this.enter('hunt', 300);
    }
  }

  protected override hunt({ sees, distance, toHero }: Sight): void {
    if (sees && distance < 58) this.keepAway(toHero);
    else this.go(this.wayToHero() + (sees && distance < 95 ? 0.7 * this.strafe : 0));
  }

  protected override attack(): void {
    this.go(this.aim, 300);
    this.arena.swing(this, { aim: this.aim, reach: 10, arc: Math.PI, damage: 1, knockback: 170 }, this.struck);
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    warnLine(g, this, this.aim, 88, 9, progress);
  }

  protected override mark(g: Phaser.GameObjects.Graphics): void {
    if (!this.down) return;
    // Runs out as it is about to get up.
    const left = (this.downUntil - this.arena.now) / DOWN_MS;
    g.lineStyle(2, 0x9cc45a, 0.8);
    g.beginPath();
    g.arc(this.x, this.y, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
    g.strokePath();
  }
}

/** Tired of waiting for you to look his way. */
const PATIENCE_MS = 2600;
const FRONT = 0.9;

/** All but unseen until he strikes, and works from the front as he was paid to. */
export class HiredKnife extends Foe {
  private inFront({ toHero }: Sight): number {
    return angleBetween(this.arena.hero.aim, toHero + Math.PI);
  }

  protected override wantsToAttack(sight: Sight): boolean {
    return super.wantsToAttack(sight) && (Math.abs(this.inFront(sight)) < FRONT || this.arena.now > this.moodEnd + PATIENCE_MS);
  }

  protected override hunt(sight: Sight): void {
    const off = this.inFront(sight);
    if (!sight.sees || sight.distance > 60) this.go(this.wayToHero());
    // Slips round to the side the hero is facing.
    else if (Math.abs(off) > FRONT) this.go(sight.toHero + (off > 0 ? 1.4 : -1.4), 84);
    else this.go(sight.toHero);
  }

  protected override attack(): void {
    this.go(this.aim, 330);
    this.arena.swing(this, { aim: this.aim, reach: 14, arc: 0.9, damage: 1, knockback: 150 }, this.struck);
  }

  protected override pose(walking: boolean): void {
    super.pose(walking);
    const goal = this.mood === 'hunt' ? 0.13 : 1;
    this.setAlpha(goal > this.alpha ? goal : Math.max(goal, this.alpha - 0.05));
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    warnLine(g, this, this.aim, 62, 5, progress);
  }
}
