/** The congregation at your funeral, still holding it under water. */
import type * as Phaser from 'phaser';
import { Foe, type Sight, warnCircle, warnShot } from '../foe';

const WAIL_RADIUS = 88;

/** A ring of sound that has to be rolled through, or run from. */
export class Mourner extends Foe {
  private ring = 0;

  protected override release(): void {
    this.ring = 0;
    this.arena.threatened(this);
    this.arena.sfx('wail');
  }

  protected override attack({ distance, toHero, sees }: Sight): void {
    const { arena } = this;
    const before = this.ring;
    this.ring = WAIL_RADIUS * this.progress;
    const reached = distance >= before - 6 && distance <= this.ring + 4;
    if (reached && sees && !this.struck.has(arena.hero)) {
      // Once it has passed it is gone, whether it hurt or not.
      this.struck.add(arena.hero);
      arena.strike(this, 1, toHero, 200);
    }
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    warnCircle(g, this, WAIL_RADIUS, progress);
  }

  protected override mark(g: Phaser.GameObjects.Graphics): void {
    if (this.mood !== 'attack') return;
    g.lineStyle(5, 0xbff4ee, 0.75 - 0.4 * this.progress);
    g.strokeCircle(this.x, this.y, this.ring);
  }
}

const HYMN_RADIUS = 115;

/** Shields everyone nearby from one hit, and only fights when there is nobody to sing for. */
export class Chorister extends Foe {
  private singing = false;

  private audience(): Foe[] {
    return this.arena.foesNear(this, HYMN_RADIUS).filter((foe) => foe.awake && !foe.warded && foe.kind !== this.kind);
  }

  protected override wantsToAttack(sight: Sight): boolean {
    this.singing = this.audience().length > 0;
    return this.singing || super.wantsToAttack(sight);
  }

  protected override hunt({ sees, distance, toHero }: Sight): void {
    if (sees && distance < 100) this.keepAway(toHero);
    else if (!sees || distance > 130) this.go(this.wayToHero());
  }

  protected override release(): void {
    if (this.singing) {
      for (const foe of this.audience()) foe.warded = true;
      this.arena.sfx('song');
    } else {
      this.arena.shoot(this, { texture: 'bubble', angle: this.aim, speed: 95, damage: 1, knockback: 130 });
      this.arena.sfx('shoot');
    }
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    if (!this.singing) {
      warnShot(g, this, this.aim, progress);
      return;
    }
    // Not yellow: this one does not hurt.
    g.lineStyle(2, 0xbff4ee, 0.2 + 0.5 * progress);
    g.strokeCircle(this.x, this.y, 10 + 4 * Math.sin(this.arena.now / 60));
    for (const foe of this.audience()) g.lineBetween(this.x, this.y, this.x + (foe.x - this.x) * progress, this.y + (foe.y - this.y) * progress);
  }
}
