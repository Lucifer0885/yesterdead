/** Work the smith left hot on the day of the knife. */
import type * as Phaser from 'phaser';
import { angleBetween } from '../../logic/hit';
import { Foe, type Sight, warnCircle, warnCone } from '../foe';

/** Leaps, lands in fire, and splits in two when it dies. */
export class Slag extends Foe {
  protected override attack({ distance }: Sight): void {
    // It is in the air until it lands.
    if (distance > 4) this.go(this.aim, 185);
  }

  protected override finish(): void {
    this.arena.blast(this, 17, 1, 180);
    this.arena.burn(this, this.x, this.y, 14, 2400);
    this.arena.sfx('hit');
  }

  override onDeath(): void {
    for (const side of [-1, 1]) this.arena.spawn('cinder', this.x + side * 4, this.y).push(side > 0 ? 0 : Math.PI, 190);
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    const leap = (185 * this.stats.attack) / 1000;
    warnCircle(g, { x: this.x + Math.cos(this.aim) * leap, y: this.y + Math.sin(this.aim) * leap }, 17, progress);
  }

  protected override pose(walking: boolean): void {
    this.angle = 0;
    const squash = this.mood === 'windup' ? 0.25 * this.progress : walking ? 0.1 * Math.sin(this.arena.now / 90) : 0;
    const air = this.mood === 'attack' ? Math.sin(Math.PI * this.progress) * 0.35 : 0;
    this.setScale(1 + squash + air, 1 - squash + air);
  }
}

/** What is left of a slag. */
export class Cinder extends Foe {
  protected override attack(): void {
    this.go(this.aim, 180);
    this.arena.swing(this, { aim: this.aim, reach: 8, arc: Math.PI, damage: 1, knockback: 110 }, this.struck);
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    warnCone(g, this, this.aim, 26, 1.1, progress);
  }
}

const FLAME_REACH = 80;
const FLAME_ARC = 0.75;

/** Breathes in, then out: a cone of fire that leaves the floor burning. */
export class Bellows extends Foe {
  protected override readonly commitMs = 300;
  private lit = 0;

  protected override release(): void {
    this.lit = 0;
    this.arena.threatened(this);
    this.arena.sfx('flame');
  }

  protected override attack({ toHero }: Sight, deltaMs: number): void {
    const { arena, progress } = this;
    const turn = angleBetween(this.aim, toHero);
    this.aim += Math.sign(turn) * Math.min(Math.abs(turn), (0.5 * deltaMs) / 1000);
    const reach = FLAME_REACH * Math.min(1, progress * 2.5);
    arena.swing(this, { aim: this.aim, reach, arc: FLAME_ARC, damage: 1, knockback: 120 }, this.struck);
    if (progress > (this.lit + 1) * 0.3 && this.lit < 3) {
      this.lit++;
      const away = 14 + this.lit * 17;
      const angle = this.aim + (Math.random() - 0.5) * 0.5;
      const spot = { x: this.x + Math.cos(angle) * away, y: this.y + Math.sin(angle) * away };
      arena.burn(this, spot.x, spot.y, 10, 2200);
    }
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    warnCone(g, this, this.aim, FLAME_REACH, FLAME_ARC, progress);
  }

  protected override mark(g: Phaser.GameObjects.Graphics): void {
    if (this.mood !== 'attack') return;
    const reach = FLAME_REACH * Math.min(1, this.progress * 2.5);
    for (let i = 0; i < 16; i++) {
      const along = ((i * 0.27 + this.arena.now / 260) % 1) * reach;
      const angle = this.aim + (((i * 7) % 16) / 15 - 0.5) * FLAME_ARC;
      g.fillStyle(along > reach * 0.6 ? 0xc2431f : along > reach * 0.3 ? 0xf08a3c : 0xffd873, 0.85);
      const size = 3 + Math.round((along / reach) * 5);
      g.fillRect(this.x + Math.cos(angle) * (8 + along * 0.9) - size / 2, this.y + Math.sin(angle) * (8 + along * 0.9) - size / 2, size, size);
    }
  }

  protected override pose(walking: boolean): void {
    super.pose(walking);
    const full = this.mood === 'windup' ? this.progress : this.mood === 'attack' ? 1 - this.progress : 0;
    this.setScale(1 + 0.35 * full);
  }
}
