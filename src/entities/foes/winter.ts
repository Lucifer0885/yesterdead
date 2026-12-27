/** Guests at the party, and a man who came four days too early. */
import type * as Phaser from 'phaser';
import { Foe, type Sight, warnCone, warnLine } from '../foe';

/** Waltzes from wall to wall, then has to stop for breath. */
export class Dancer extends Foe {
  private lastTurn = 0;

  protected override attack(): void {
    const { arena, body } = this;
    let x = Math.cos(this.aim);
    let y = Math.sin(this.aim);
    if (!body.blocked.none && arena.now > this.lastTurn + 90) {
      if (body.blocked.left) x = Math.abs(x);
      if (body.blocked.right) x = -Math.abs(x);
      if (body.blocked.up) y = Math.abs(y);
      if (body.blocked.down) y = -Math.abs(y);
      this.aim = Math.atan2(y, x);
      this.lastTurn = arena.now;
      this.struck.clear();
    }
    this.go(this.aim, 150);
    arena.swing(this, { aim: this.aim, reach: 13, arc: Math.PI * 2, damage: 1, knockback: 200 }, this.struck);
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    warnLine(g, this, this.aim, 120, 14, progress);
  }

  protected override mark(g: Phaser.GameObjects.Graphics): void {
    if (this.mood !== 'attack') return;
    const turn = this.arena.now / 70;
    g.lineStyle(3, 0xefe3c8, 0.55);
    for (const side of [0, Math.PI]) {
      g.beginPath();
      g.arc(this.x, this.y, 13, turn + side, turn + side + 1.6);
      g.strokePath();
    }
  }

  protected override pose(walking: boolean): void {
    if (this.mood === 'attack') {
      this.angle = 0;
      this.setFlipX(Math.floor(this.arena.now / 80) % 2 === 0);
    } else if (this.mood === 'recover') {
      this.angle = Math.sin(this.arena.now / 140) * 12;
    } else {
      super.pose(walking);
    }
  }
}

const ROPE = 135;
/** Knockback fades as it goes, so this turns a distance into a push that covers it. */
const HAUL = 1 / 0.07;
const SWING_REACH = 27;

/** Hooks you, hauls you in, then swings. The hook itself does no harm. */
export class Dragger extends Foe {
  private caught = false;
  private hook = 0;

  protected override release(): void {
    this.hook = 0;
    if (this.caught) this.arena.threatened(this);
    this.arena.sfx(this.caught ? 'swing' : 'shoot');
  }

  protected override attack({ distance, toHero, sees }: Sight): void {
    const { arena } = this;
    if (this.caught) {
      arena.swing(this, { aim: this.aim, reach: SWING_REACH, arc: 2.2, damage: 2, knockback: 260 }, this.struck);
      if (this.progress > 0.5) this.moodEnd = arena.now;
      return;
    }
    this.hook = ROPE * this.progress;
    const { hero } = arena;
    const end = this.hookEnd();
    if (!sees || this.struck.has(hero) || Math.hypot(end.x - hero.x, end.y - hero.y) > 11) return;
    this.struck.add(hero);
    if (arena.dodges(hero)) return;
    hero.push(toHero + Math.PI, Math.min(850, Math.max(0, distance - 17) * HAUL));
    arena.sfx('clang');
    this.caught = true;
    this.enter('windup', 480);
  }

  protected override finish(): void {
    this.caught = false;
  }

  override daze(ms: number): void {
    this.caught = false;
    super.daze(ms);
  }

  private hookEnd(): { x: number; y: number } {
    return { x: this.x + Math.cos(this.aim) * this.hook, y: this.y + Math.sin(this.aim) * this.hook };
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    if (this.caught) warnCone(g, this, this.aim, SWING_REACH + 5, 2.2, progress);
    else warnLine(g, this, this.aim, ROPE, 4, progress);
  }

  protected override mark(g: Phaser.GameObjects.Graphics): void {
    if (this.mood !== 'attack' || this.caught) return;
    const end = this.hookEnd();
    g.lineStyle(1, 0xc9b48a, 1);
    g.lineBetween(this.x, this.y, end.x, end.y);
    g.lineStyle(2, 0xc9d1d6, 1);
    g.beginPath();
    g.arc(end.x, end.y, 4, this.aim - 2.2, this.aim + 1.2);
    g.strokePath();
  }
}
