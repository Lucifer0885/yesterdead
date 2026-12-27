/** The Crypt, today. He keeps the graves, and one of them is empty. */
import type * as Phaser from 'phaser';
import { type Sight, warnCone, warnShot } from '../foe';
import { Boss } from './boss';

type Move = 'dig' | 'graves' | 'earth' | 'toll';

const SPADE = { reach: 40, arc: 2 };
const GRAVE = { radius: 14, apart: 25, count: 7, apartMs: 120, warnMs: 680, standsMs: 900 };

export class Sexton extends Boss<Move> {
  protected readonly moves = {
    rise: { windup: 0, attack: 900, rest: 500 },
    dig: { windup: 540, attack: 170, rest: 850 },
    graves: { windup: 450, attack: 120, rest: 1500 },
    earth: { windup: 520, attack: 80, rest: 950 },
    toll: { windup: 0, attack: 1000, rest: 500 },
  };
  private stones: { x: number; y: number; until: number }[] = [];

  protected choose({ distance }: Sight): Move {
    if (distance < 38 && this.last !== 'dig' && this.rng.chance(0.65)) return 'dig';
    return this.fresh(['graves', 'earth']);
  }

  protected override release(): void {
    const { arena } = this;
    arena.threatened(this);
    if (this.doing === 'dig') arena.sfx('swing');
    if (this.doing === 'graves') {
      arena.sfx('dig');
      for (const turn of this.rows) this.openRow(this.aim + turn);
    }
    if (this.doing === 'earth') {
      arena.sfx('shoot');
      for (const turn of this.throws) {
        arena.shoot(this, { texture: 'clod', angle: this.aim + turn, speed: 105, damage: 1, knockback: 120 });
      }
    }
  }

  /** One row of graves at first, then two with a path between them, then three. */
  private get rows(): number[] {
    return [[0], [-0.3, 0.3], [-0.6, 0, 0.6]][this.stage];
  }

  private get throws(): number[] {
    return this.stage === 0 ? [-0.3, 0, 0.3] : [-0.56, -0.28, 0, 0.28, 0.56];
  }

  /** Graves open one after another, walking towards the hero and on past them. */
  private openRow(angle: number): void {
    for (let i = 1; i <= GRAVE.count; i++) {
      const x = this.x + Math.cos(angle) * GRAVE.apart * i;
      const y = this.y + Math.sin(angle) * GRAVE.apart * i;
      this.fall(x, y, GRAVE.radius, i * GRAVE.apartMs, GRAVE.warnMs, () => {
        this.stones.push({ x, y, until: this.arena.now + GRAVE.standsMs });
        this.arena.sfx('dig');
      });
    }
  }

  protected override attack(): void {
    if (this.doing === 'dig') this.arena.swing(this, { aim: this.aim, ...SPADE, damage: 1, knockback: 280 }, this.struck);
  }

  /** He rings for the dead, and one of them comes. */
  protected onStage(): void {
    this.start('toll');
    this.arena.sfx('bell');
    this.call('husk', 1);
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    if (this.doing === 'dig') warnCone(g, this, this.aim, SPADE.reach + 4, SPADE.arc, progress);
    if (this.doing === 'earth') for (const turn of this.throws) warnShot(g, this, this.aim + turn, progress);
    if (this.doing === 'graves') for (const turn of this.rows) warnShot(g, this, this.aim + turn, progress);
  }

  protected override mark(g: Phaser.GameObjects.Graphics): void {
    super.mark(g);
    const { now } = this.arena;
    this.stones = this.stones.filter(({ until }) => now < until);
    for (const { x, y, until } of this.stones) {
      const up = Math.min(1, (until - now) / 250, (GRAVE.standsMs - (until - now)) / 60);
      g.fillStyle(0x17131d, 0.8 * up);
      g.fillEllipse(x, y + 4, 22, 11);
      g.fillStyle(0x8a7a84, up);
      g.fillRect(x - 5, y + 4 - 13 * up, 10, 13 * up);
      g.fillStyle(0xc9b9c4, up);
      g.fillRect(x - 4, y + 2 - 13 * up, 8, 2);
    }
    if (this.mood === 'attack' && this.doing === 'toll') {
      g.lineStyle(2, 0xf0b541, 0.6 * (1 - this.progress));
      g.strokeCircle(this.x, this.y, 12 + 50 * this.progress);
    }
  }
}
