/** The dead that turn up anywhere. */
import type * as Phaser from 'phaser';
import { Foe, type Sight, warnCone, warnLine, warnShot } from '../foe';

const CHARGE_SPEED = 265;
const WALL_STUN_MS = 1300;

/** A short lunge. */
export class Husk extends Foe {
  protected override attack(): void {
    this.go(this.aim, 190);
    this.arena.swing(this, { aim: this.aim, reach: 11, arc: Math.PI, damage: 1, knockback: 180 }, this.struck);
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    warnCone(g, this, this.aim, 30, 1.2, progress);
  }
}

/** Keeps its distance and shoots. */
export class Spitter extends Foe {
  protected override hunt({ sees, distance, toHero }: Sight): void {
    if (sees && distance < 95) this.keepAway(toHero);
    else this.go(this.wayToHero());
  }

  protected override release(): void {
    this.arena.shoot(this, { texture: 'spit', angle: this.aim, speed: 125, damage: 1, knockback: 130 });
    this.arena.sfx('shoot');
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    warnShot(g, this, this.aim, progress);
  }
}

/** Charges across the room and stuns itself on walls. */
export class Ram extends Foe {
  protected override readonly commitMs = 260;

  protected override attack(): void {
    const { arena } = this;
    this.go(this.aim, CHARGE_SPEED);
    arena.swing(this, { aim: this.aim, reach: 9, arc: Math.PI, damage: 2, knockback: 330 }, this.struck);
    if (this.body.blocked.none || arena.now <= this.moodStart + 60) return;
    arena.shake(0.008);
    arena.sfx('crash');
    this.push(this.aim + Math.PI, 140);
    this.enter('recover', WALL_STUN_MS);
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    warnLine(g, this, this.aim, 150, 12, progress);
  }

  protected override pose(walking: boolean): void {
    if (this.mood === 'recover') this.angle = Math.sin(this.arena.now / 120) * 9;
    else super.pose(walking);
  }
}
