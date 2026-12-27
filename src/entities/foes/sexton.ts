/** The Crypt, today. He keeps the graves, and one of them is empty. */
import type * as Phaser from 'phaser';
import { type Sight, warnCircle, warnCone, warnShot } from '../foe';
import { drawStone } from '../stone';
import { Boss } from './boss';

type Move = 'dig' | 'graves' | 'earth' | 'toll' | 'plot' | 'burrow';

const SPADE = { reach: 40, arc: 2 };
const GRAVE = { radius: 14, apart: 25, count: 7, apartMs: 120, warnMs: 680, standsMs: 900 };
/** A plot of graves that opens around the hero, from the middle out. */
const PLOT = { rings: [{ away: 0, graves: 1 }, { away: 30, graves: 7 }, { away: 59, graves: 13 }], apartMs: 560 };
const BURROW = { times: 4, apartMs: 700, radius: 21, warnMs: 620 };

export class Sexton extends Boss<Move> {
  protected readonly moves = {
    rise: { windup: 0, attack: 900, rest: 500 },
    dig: { windup: 540, attack: 170, rest: 850 },
    graves: { windup: 450, attack: 120, rest: 1500 },
    earth: { windup: 520, attack: 80, rest: 950 },
    plot: { windup: 480, attack: 1500, rest: 1300 },
    burrow: { windup: 420, attack: 2800, rest: 1500 },
    toll: { windup: 0, attack: 1000, rest: 500 },
  };
  protected readonly learned = ['plot', 'burrow'] as const;
  private dug = 0;
  private stones: { x: number; y: number; until: number }[] = [];

  protected override get hidden(): boolean {
    return super.hidden || (this.mood === 'attack' && this.doing === 'burrow');
  }

  protected choose({ distance }: Sight): Move {
    if (distance < 38 && this.last !== 'dig' && this.rng.chance(0.65)) return 'dig';
    return this.fresh(['graves', 'earth']);
  }

  protected override release(): void {
    const { arena } = this;
    arena.threatened(this);
    this.dug = 0;
    if (this.doing === 'burrow') arena.sfx('dig');
    if (this.doing === 'plot') this.openPlot();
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
      this.open(x, y, i * GRAVE.apartMs);
    }
  }

  private open(x: number, y: number, delayMs: number, radius = GRAVE.radius, warnMs = GRAVE.warnMs): void {
    this.fall(x, y, radius, delayMs, warnMs, () => {
      this.stones.push({ x, y, until: this.arena.now + GRAVE.standsMs });
      this.arena.sfx('dig');
    });
  }

  private openPlot(): void {
    const { x, y } = this.arena.hero;
    PLOT.rings.forEach(({ away, graves }, ring) => {
      for (let i = 0; i < graves; i++) {
        const angle = (i * Math.PI * 2) / graves;
        this.open(x + Math.cos(angle) * away, y + Math.sin(angle) * away, ring * PLOT.apartMs, GRAVE.radius + 1);
      }
    });
  }

  protected override attack(): void {
    if (this.doing === 'dig') this.arena.swing(this, { aim: this.aim, ...SPADE, damage: 1, knockback: 280 }, this.struck);
    // Under the floor he comes up wherever the hero is standing, and stays up after the last.
    if (this.doing !== 'burrow' || this.dug >= BURROW.times || this.arena.now - this.moodStart < this.dug * BURROW.apartMs) return;
    this.dug++;
    const { x, y } = this.within(this.arena.hero.x, this.arena.hero.y, this.radius + 4);
    this.open(x, y, 0, BURROW.radius, BURROW.warnMs);
    this.setPosition(x, y);
  }

  /** He rings for the dead, and one of them comes. */
  protected onStage(): void {
    this.start('toll');
    this.arena.sfx('bell');
    this.call('husk', 1);
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    if (this.doing === 'dig') warnCone(g, this, this.aim, SPADE.reach + 4, SPADE.arc, progress);
    if (this.doing === 'plot') warnCircle(g, this.arena.hero, 66, progress);
    if (this.doing === 'burrow') warnCircle(g, this, 16, progress);
    if (this.doing === 'earth') for (const turn of this.throws) warnShot(g, this, this.aim + turn, progress);
    if (this.doing === 'graves') for (const turn of this.rows) warnShot(g, this, this.aim + turn, progress);
  }

  protected override mark(g: Phaser.GameObjects.Graphics): void {
    super.mark(g);
    const { now } = this.arena;
    this.stones = this.stones.filter(({ until }) => now < until);
    for (const { x, y, until } of this.stones) {
      const up = Math.min(1, (until - now) / 250, (GRAVE.standsMs - (until - now)) / 60);
      drawStone(g, x, y, up);
    }
    if (this.mood === 'attack' && this.doing === 'toll') {
      g.lineStyle(2, 0xf0b541, 0.6 * (1 - this.progress));
      g.strokeCircle(this.x, this.y, 12 + 50 * this.progress);
    }
  }

  protected override pose(walking: boolean): void {
    super.pose(walking);
    this.setVisible(!(this.mood === 'attack' && this.doing === 'burrow'));
  }
}
