/** The Root Garden, two days ago. You paid him half, and told him not to listen. */
import type * as Phaser from 'phaser';
import type { FoeKind } from '../../logic/foes';
import { onCrack } from '../../logic/lake';
import { type Sight, type Stage, warnCone, warnLine, warnShot } from '../foe';
import { Boss } from './boss';

type Move = 'cut' | 'dash' | 'knives' | 'shadows' | 'lanes' | 'scatter';

const CUT = { reach: 27, arc: 1.9 };
const DASH = { speed: 520, length: 135, againMs: 380 };
const KNIFE_SPREAD = 0.24;
const SHADOW = { away: 62, length: 128, width: 8, strikeMs: 900 };

/** Shadows that run the whole room side by side, first one way and then across. */
const LANES = { apart: 34, width: 8, firstMs: 850, apartMs: 800, warnMs: 700 };
const SCATTER = { knives: 10, speed: 135, lifeMs: 3200 };

interface Shadow { x: number; y: number; angle: number }
interface Lane extends Shadow { length: number; at: number }

export class PaidMan extends Boss<Move> {
  protected override readonly commitMs = 190;
  protected readonly moves = {
    rise: { windup: 0, attack: 1000, rest: 500 },
    cut: { windup: 380, attack: 130, rest: 700 },
    dash: { windup: 520, attack: 260, rest: 1200 },
    knives: { windup: 460, attack: 60, rest: 850 },
    lanes: { windup: 500, attack: 1900, rest: 1500 },
    scatter: { windup: 650, attack: 80, rest: 1300 },
    shadows: { windup: 500, attack: 1100, rest: 1500 },
  };
  protected readonly learned = ['lanes', 'scatter'] as const;
  private lanes: Lane[] = [];
  /** Waves of lanes that have already struck. */
  private waves = 0;
  private dashes = 0;
  private shadows: Shadow[] = [];
  private lunged = false;

  constructor(arena: Stage, x: number, y: number, kind: FoeKind, texture?: string) {
    super(arena, x, y, kind, texture);
    this.setVisible(false);
  }

  protected override get hidden(): boolean {
    return super.hidden || (this.mood === 'attack' && (this.doing === 'shadows' || this.doing === 'lanes'));
  }

  protected choose({ distance }: Sight): Move {
    if (distance < 30 && this.last !== 'cut' && this.rng.chance(0.6)) return 'cut';
    const move = this.fresh(['dash', 'knives', 'shadows']);
    if (move === 'dash') this.dashes = this.stage;
    return move;
  }

  protected override release(): void {
    const { arena } = this;
    arena.threatened(this);
    if (this.doing === 'shadows') this.split();
    else if (this.doing === 'lanes') this.lineUp();
    else if (this.doing === 'scatter') {
      arena.sfx('shoot');
      for (const turn of this.around) {
        arena.shoot(this, { texture: 'knife', angle: this.aim + turn, speed: SCATTER.speed, damage: 1, knockback: 90, bounces: 1, lifeMs: SCATTER.lifeMs });
      }
    } else if (this.doing === 'knives') {
      arena.sfx('shoot');
      for (const turn of this.fan) {
        arena.shoot(this, { texture: 'knife', angle: this.aim + turn, speed: 165, damage: 1, knockback: 90 });
      }
    } else arena.sfx('swing');
  }

  private get fan(): number[] {
    const count = 3 + 2 * this.stage;
    return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * KNIFE_SPREAD);
  }

  private get around(): number[] {
    const count = SCATTER.knives + 2 * this.stage;
    return Array.from({ length: count }, (_, i) => (i * Math.PI * 2) / count);
  }

  private lineUp(): void {
    const { pond, rng, arena } = this;
    this.waves = 0;
    this.lanes = [];
    [false, true].forEach((down, wave) => {
      const [across, length] = down ? [pond.w, pond.h] : [pond.h, pond.w];
      for (let along = rng.int(8, LANES.apart - 4); along < across; along += LANES.apart) {
        const back = rng.chance(0.5);
        const at = arena.now + LANES.firstMs + wave * LANES.apartMs;
        const angle = (down ? Math.PI / 2 : 0) + (back ? Math.PI : 0);
        const end = back ? length : 0;
        this.lanes.push({ x: pond.x + (down ? along : end), y: pond.y + (down ? end : along), angle, length, at });
      }
    });
    arena.sfx('roll');
  }

  /** Several of him around the hero, all looking the same way in. */
  private split(): void {
    const { hero } = this.arena;
    const count = 3 + this.stage;
    const turn = this.rng.int(0, 628) / 100;
    this.lunged = false;
    this.shadows = Array.from({ length: count }, (_, i) => {
      const angle = turn + (i * Math.PI * 2) / count;
      const at = this.within(hero.x + Math.cos(angle) * SHADOW.away, hero.y + Math.sin(angle) * SHADOW.away, 8);
      return { ...at, angle: Math.atan2(hero.y - at.y, hero.x - at.x) };
    });
    this.arena.sfx('roll');
  }

  protected override attack({ toHero }: Sight): void {
    const { arena, body } = this;
    const { hero } = arena;
    if (this.doing === 'cut') arena.swing(this, { aim: this.aim, ...CUT, damage: 1, knockback: 200 }, this.struck);
    if (this.doing === 'dash') {
      this.go(this.aim, DASH.speed);
      arena.swing(this, { aim: this.aim, reach: 11, arc: Math.PI * 2, damage: 1, knockback: 200 }, this.struck);
      if (!body.blocked.none && this.progress > 0.2) this.moodEnd = arena.now;
    }
    if (this.doing === 'lanes' && this.waves < 2 && arena.now >= LANES.firstMs + this.waves * LANES.apartMs + this.moodStart) {
      const due = this.moodStart + LANES.firstMs + this.waves++ * LANES.apartMs;
      arena.sfx('swing');
      const hit = this.lanes.find(({ x, y, angle, length, at }) => Math.abs(at - due) < 1 && onCrack(hero.x - x, hero.y - y, angle, length, LANES.width));
      if (hit) arena.strike(this, 1, hit.angle, 180);
    }
    if (this.doing === 'shadows' && !this.lunged && arena.now - this.moodStart > SHADOW.strikeMs) {
      this.lunged = true;
      arena.sfx('swing');
      if (this.shadows.some(({ x, y, angle }) => onCrack(hero.x - x, hero.y - y, angle, SHADOW.length, SHADOW.width))) {
        arena.strike(this, 1, toHero, 180);
      }
    }
  }

  protected override finish(): void {
    if (this.doing === 'dash' && this.dashes > 0) {
      this.dashes--;
      this.enter('windup', DASH.againMs);
    }
    if (this.doing === 'lanes') {
      const { x, y } = this.spotAwayFrom(this.arena.hero);
      this.setPosition(x, y);
      this.lanes = [];
    }
    if (this.doing === 'shadows') {
      // Only one of them was real.
      const { x, y } = this.shadows[0];
      this.setPosition(x, y);
      this.shadows = [];
    }
  }

  protected onStage(): void {
    this.dashes = 0;
    this.last = 'shadows';
    this.start('shadows');
    this.split();
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    if (this.doing === 'cut') warnCone(g, this, this.aim, CUT.reach + 4, CUT.arc, progress);
    if (this.doing === 'dash') warnLine(g, this, this.aim, this.toWall(this.aim, DASH.length), 14, progress);
    if (this.doing === 'scatter') for (const turn of this.around) warnShot(g, this, this.aim + turn, progress);
    if (this.doing === 'knives') for (const turn of this.fan) warnShot(g, this, this.aim + turn, progress);
  }

  protected override mark(g: Phaser.GameObjects.Graphics): void {
    super.mark(g);
    if (this.mood !== 'attack') return;
    if (this.doing === 'rise') {
      g.fillStyle(0x080a08, 0.8);
      g.fillEllipse(this.x, this.y + 6, 16 * this.progress, 8 * this.progress);
    }
    const since = this.arena.now - this.moodStart;
    if (this.doing === 'lanes') {
      for (const { x, y, angle, length, at } of this.lanes) {
        const left = at - this.arena.now;
        if (left > 0) {
          if (left > LANES.warnMs) continue;
          warnLine(g, { x, y }, angle, length, LANES.width * 2, Math.min(1, 1.5 * (1 - left / LANES.warnMs)));
          this.drawShadow(g, x, y);
        } else if (left > -200) {
          g.lineStyle(4, 0xefe3c8, 0.9 * (1 + left / 200));
          g.lineBetween(x, y, x + Math.cos(angle) * length, y + Math.sin(angle) * length);
        }
      }
      return;
    }
    for (const { x, y, angle } of this.shadows) {
      if (this.lunged) {
        const gone = Math.min(1, (since - SHADOW.strikeMs) / 200);
        g.lineStyle(4, 0xefe3c8, 0.9 * (1 - gone));
        g.lineBetween(x, y, x + Math.cos(angle) * SHADOW.length, y + Math.sin(angle) * SHADOW.length);
        continue;
      }
      warnLine(g, { x, y }, angle, SHADOW.length, SHADOW.width * 2, Math.min(1, since / (SHADOW.strikeMs * 0.7)));
      this.drawShadow(g, x, y);
    }
  }

  private drawShadow(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    g.fillStyle(0x101a10, 0.9);
    g.fillRect(x - 4, y - 7, 8, 13);
    g.fillRect(x - 3, y - 9, 6, 2);
    g.fillStyle(0xf0b541, 1);
    g.fillRect(x - 2, y - 6, 1, 1);
    g.fillRect(x + 1, y - 6, 1, 1);
  }

  protected override pose(walking: boolean): void {
    super.pose(walking);
    this.setVisible(this.exposed);
    this.setAlpha(this.mood === 'windup' && (this.doing === 'shadows' || this.doing === 'lanes') ? 1 - 0.8 * this.progress : 1);
  }
}
