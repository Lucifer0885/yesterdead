/** The Foundry, three days ago. The smith went home and the work did not stop. */
import type * as Phaser from 'phaser';
import { onCrack } from '../../logic/lake';
import { type Sight, WARNING, warnCircle, warnLine } from '../foe';
import { Boss } from './boss';

type Move = 'stamp' | 'charge' | 'pour' | 'sweep' | 'stoke';

const STAMP_RADIUS = 46;
const CHARGE_SPEED = 185;
const TRAIL = { apart: 22, radius: 11, ms: 2600 };
const POUR = { from: 26, apart: 19, reach: 200, radius: 12, ms: 2600 };
/** The jet turns too fast to outrun at its tip, but not close in. */
const JET = { from: 14, length: 92, width: 9, turn: 2.1 };

export class Forge extends Boss<Move> {
  protected readonly moves = {
    rise: { windup: 0, attack: 1300, rest: 500 },
    stamp: { windup: 640, attack: 120, rest: 1000 },
    charge: { windup: 800, attack: 1600, rest: 1900 },
    pour: { windup: 750, attack: 620, rest: 1300 },
    sweep: { windup: 800, attack: 2700, rest: 1500 },
    stoke: { windup: 0, attack: 1000, rest: 500 },
  };
  private poured = 0;
  private lit = { x: 0, y: 0 };
  private jet = 0;

  protected choose({ distance }: Sight): Move {
    if (distance < 42 && this.last !== 'stamp' && this.rng.chance(0.55)) return 'stamp';
    return this.fresh(this.stage > 0 ? ['charge', 'pour', 'sweep'] : ['charge', 'pour']);
  }

  private get lanes(): number[] {
    return this.stage === 0 ? [-0.45, 0, 0.45] : [-0.8, -0.4, 0, 0.4, 0.8];
  }

  protected override release(): void {
    const { arena } = this;
    arena.threatened(this);
    this.poured = 0;
    this.lit = { x: this.x, y: this.y };
    // It starts off to one side, never on top of the hero.
    this.jet = this.aim - 1.3 * this.strafe;
    if (this.doing === 'stamp') {
      arena.blast(this, STAMP_RADIUS, 1, 320);
      arena.sfx('crash');
      arena.shake(0.009);
    } else arena.sfx('flame');
  }

  protected override attack({ toHero }: Sight, deltaMs: number): void {
    const { arena, body } = this;
    const { hero } = arena;
    if (this.doing === 'charge') {
      this.go(this.aim, CHARGE_SPEED);
      arena.swing(this, { aim: this.aim, reach: 15, arc: Math.PI * 2, damage: 1, knockback: 320 }, this.struck);
      if (Math.hypot(this.x - this.lit.x, this.y - this.lit.y) > TRAIL.apart) {
        this.lit = { x: this.x, y: this.y };
        arena.burn(this, this.x, this.y + 6, TRAIL.radius, TRAIL.ms);
      }
      if (!body.blocked.none && this.progress > 0.05) {
        this.moodEnd = arena.now;
        arena.sfx('crash');
        arena.shake(0.012);
      }
    }
    if (this.doing === 'pour') {
      const count = Math.floor((POUR.reach - POUR.from) / POUR.apart);
      while (this.poured < count * this.progress) {
        const along = POUR.from + this.poured++ * POUR.apart;
        for (const turn of this.lanes) {
          const angle = this.aim + turn;
          if (along < this.toWall(angle, POUR.reach) - 4) {
            arena.burn(this, this.x + Math.cos(angle) * along, this.y + Math.sin(angle) * along, POUR.radius, POUR.ms);
          }
        }
      }
    }
    if (this.doing === 'sweep') {
      this.jet += (JET.turn * this.strafe * deltaMs) / 1000;
      if (onCrack(hero.x - this.x, hero.y - this.y, this.jet, JET.length, JET.width + 2) && arena.now >= hero.safeUntil) {
        arena.strike(this, 1, toHero, 160);
      }
    }
  }

  protected override finish(): void {
    if (this.doing === 'sweep') this.strafe *= -1;
  }

  /** It feeds itself, and some of the coals get up. */
  protected onStage(): void {
    this.start('stoke');
    this.arena.sfx('flame');
    this.call('cinder', 1 + this.stage);
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    if (this.doing === 'stamp') warnCircle(g, this, STAMP_RADIUS, progress);
    if (this.doing === 'charge') warnLine(g, this, this.aim, this.toWall(this.aim, 300), 26, progress);
    if (this.doing === 'pour') for (const turn of this.lanes) warnLine(g, this, this.aim + turn, this.toWall(this.aim + turn, POUR.reach), 18, progress);
    if (this.doing === 'sweep') {
      // Where the jet comes out, and an arrow for the way it will turn.
      const start = this.aim - 1.3 * this.strafe;
      warnLine(g, this, start, JET.length, JET.width * 2, progress);
      g.lineStyle(3, WARNING, 0.3 + 0.4 * progress);
      g.beginPath();
      g.arc(this.x, this.y, JET.length * 0.7, start, start + 1.1 * progress * this.strafe, this.strafe < 0);
      g.strokePath();
    }
  }

  protected override mark(g: Phaser.GameObjects.Graphics): void {
    super.mark(g);
    if (this.mood !== 'attack' || this.doing !== 'sweep') return;
    const { now } = this.arena;
    for (let along = JET.from; along < JET.length; along += 8) {
      const size = 5 + (along / JET.length) * 9 + Math.sin(now / 40 + along) * 1.5;
      g.fillStyle(along % 3 === 0 ? 0xffd873 : along % 2 ? 0xc2431f : 0xf08a3c, 0.9);
      g.fillRect(this.x + Math.cos(this.jet) * along - size / 2, this.y + Math.sin(this.jet) * along - size / 2, size, size);
    }
  }

  protected override pose(walking: boolean): void {
    super.pose(walking);
    if (this.mood !== 'windup') this.angle = walking ? Math.sin(this.arena.now / 180) * 3 : 0;
  }
}
