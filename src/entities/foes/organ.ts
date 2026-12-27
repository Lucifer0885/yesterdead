/** The Drowned Chapel, yesterday. It never stopped playing for you. It cannot move, so the room does. */
import type * as Phaser from 'phaser';
import { type Sight, WARNING, warnCircle } from '../foe';
import { Boss } from './boss';

type Move = 'chord' | 'scale' | 'tide' | 'low' | 'choir';

const FULL = Math.PI * 2;
const CHORD = { notes: 13, apartMs: 560, speed: 78 };
const SCALE = { apartMs: 125, turn: 0.31, speed: 88 };
const TIDE = { speed: 92, half: 8, gap: 21 };
const LOW_RADIUS = 52;

/** A wave that crosses the room, with one gap in it. */
interface Tide { sideways: boolean; forward: boolean; gap: number }

export class Organ extends Boss<Move> {
  protected readonly moves = {
    rise: { windup: 0, attack: 1200, rest: 500 },
    chord: { windup: 700, attack: 1200, rest: 1500 },
    scale: { windup: 600, attack: 2300, rest: 1300 },
    tide: { windup: 950, attack: 2000, rest: 900 },
    low: { windup: 700, attack: 120, rest: 1100 },
    choir: { windup: 0, attack: 900, rest: 500 },
  };
  private played = 0;
  private spin = 1;
  private tide: Tide = { sideways: true, forward: true, gap: 0 };

  protected override get times() {
    const times = super.times;
    return this.doing === 'tide' ? { ...times, attack: (this.span / TIDE.speed) * 1000 } : times;
  }

  /** How far the wave has to go. */
  private get span(): number {
    return this.tide.sideways ? this.pond.w : this.pond.h;
  }

  protected choose({ distance }: Sight): Move {
    if (distance < 46 && this.last !== 'low' && this.rng.chance(0.55)) return 'low';
    const move = this.fresh(['chord', 'scale', 'tide']);
    this.spin = this.rng.chance(0.5) ? 1 : -1;
    if (move === 'tide') this.gather();
    return move;
  }

  /** The wave starts at the far wall, and the gap is near enough to reach. */
  private gather(): void {
    const { hero } = this.arena;
    const { pond, rng } = this;
    const sideways = rng.chance(0.5);
    const forward = sideways ? hero.x > pond.x + pond.w / 2 : hero.y > pond.y + pond.h / 2;
    const [at, from, length] = sideways ? [hero.y, pond.y, pond.h] : [hero.x, pond.x, pond.w];
    const gap = at + rng.int(35, 65) * (rng.chance(0.5) ? 1 : -1);
    const edge = TIDE.gap + 4;
    this.tide = { sideways, forward, gap: Math.min(from + length - edge, Math.max(from + edge, gap)) };
  }

  protected override release(): void {
    this.played = 0;
    this.arena.threatened(this);
    if (this.doing === 'tide') this.arena.sfx('flame');
    if (this.doing === 'low') {
      this.arena.blast(this, LOW_RADIUS, 1, 340);
      this.arena.sfx('organ');
      this.arena.shake(0.008);
    }
  }

  protected override attack(): void {
    const { arena } = this;
    const elapsed = arena.now - this.moodStart;
    if (this.doing === 'chord') {
      while (this.played * CHORD.apartMs <= elapsed && this.played < 2 + this.stage) {
        // Each ring fills the gaps of the one before.
        const notes = CHORD.notes + this.stage;
        for (let i = 0; i < notes; i++) this.note(this.aim + ((i + (this.played % 2) / 2) * FULL) / notes, CHORD.speed);
        this.played++;
        arena.sfx('organ');
      }
    }
    if (this.doing === 'scale') {
      while (this.played * SCALE.apartMs <= elapsed) {
        const arms = 2 + this.stage;
        for (let arm = 0; arm < arms; arm++) this.note(this.aim + 0.6 + this.played * SCALE.turn * this.spin + (arm * FULL) / arms, SCALE.speed);
        if (this.played++ % 3 === 0) arena.sfx('song');
      }
    }
    if (this.doing === 'tide') this.wash();
  }

  private note(angle: number, speed: number): void {
    this.arena.shoot(this, { texture: 'bubble', angle, speed, damage: 1, knockback: 110 });
  }

  private get front(): number {
    const { sideways, forward } = this.tide;
    const gone = this.span * this.progress;
    const from = sideways ? this.pond.x : this.pond.y;
    return forward ? from + gone : from + this.span - gone;
  }

  private wash(): void {
    const { arena, tide } = this;
    const { hero } = arena;
    const [along, across] = tide.sideways ? [hero.x, hero.y] : [hero.y, hero.x];
    if (this.struck.has(hero) || Math.abs(along - this.front) > TIDE.half + 3 || Math.abs(across - tide.gap) < TIDE.gap - 2) return;
    this.struck.add(hero);
    const push = tide.sideways ? (tide.forward ? 0 : Math.PI) : tide.forward ? Math.PI / 2 : -Math.PI / 2;
    arena.strike(this, 1, push, 260);
  }

  /** The choir stands up. Its hymn shields the organ too. */
  protected onStage(): void {
    this.start('choir');
    this.arena.sfx('song');
    this.call('chorister', 1);
  }

  protected override hunt(): void {}

  /** It is bolted to the floor. */
  override push(): void {}

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    if (this.doing === 'low') warnCircle(g, this, LOW_RADIUS, progress);
    if (this.doing === 'tide') this.drawBand(g, this.tide.forward ? 0 : this.span, 26 * progress, WARNING, 0.2 + 0.25 * progress);
    if (this.doing !== 'chord' && this.doing !== 'scale') return;
    const spokes = this.doing === 'chord' ? CHORD.notes + this.stage : 2 + this.stage;
    const turn = this.doing === 'chord' ? 0 : 0.6;
    g.lineStyle(this.doing === 'chord' ? 3 : 7, WARNING, 0.2 + 0.3 * progress);
    for (let i = 0; i < spokes; i++) {
      const angle = this.aim + turn + (i * FULL) / spokes;
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      g.lineBetween(this.x + cos * 20, this.y + sin * 20, this.x + cos * (20 + 26 * progress), this.y + sin * (20 + 26 * progress));
    }
  }

  protected override mark(g: Phaser.GameObjects.Graphics): void {
    super.mark(g);
    if (this.mood !== 'attack' || this.doing !== 'tide') return;
    const at = this.front - (this.tide.sideways ? this.pond.x : this.pond.y);
    this.drawBand(g, at, TIDE.half * 2, 0x3f7f80, 0.85);
    this.drawBand(g, at + (this.tide.forward ? TIDE.half - 2 : 2 - TIDE.half), 4, 0xbff4ee, 0.95);
  }

  /** A stripe across the whole room, except for the gap. */
  private drawBand(g: Phaser.GameObjects.Graphics, at: number, thick: number, colour: number, alpha: number): void {
    const { pond } = this;
    const { sideways, gap } = this.tide;
    const near = Math.max(0, at - thick / 2);
    const depth = Math.min(this.span, at + thick / 2) - near;
    g.fillStyle(colour, alpha);
    if (sideways) {
      g.fillRect(pond.x + near, pond.y, depth, gap - TIDE.gap - pond.y);
      g.fillRect(pond.x + near, gap + TIDE.gap, depth, pond.y + pond.h - gap - TIDE.gap);
    } else {
      g.fillRect(pond.x, pond.y + near, gap - TIDE.gap - pond.x, depth);
      g.fillRect(gap + TIDE.gap, pond.y + near, pond.x + pond.w - gap - TIDE.gap, depth);
    }
  }

  protected override pose(): void {
    const shaking = this.mood === 'windup' || (this.mood === 'attack' && this.doing !== 'tide');
    this.angle = shaking ? Math.sin(this.arena.now / 22) * 1.5 : 0;
    this.setFlipX(false);
  }
}
