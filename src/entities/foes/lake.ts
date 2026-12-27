/** What Wren went through the ice into. It has come indoors to collect her. */
import type * as Phaser from 'phaser';
import type { FoeKind } from '../../logic/foes';
import { crackAngles, type LakeMove, nextMove, onCrack } from '../../logic/lake';
import { type Sight, type Stage, WARNING, warnCircle, warnCone } from '../foe';
import { Boss, type Timing } from './boss';

interface Hole { x: number; y: number; warnAt: number; openAt: number; until: number; open: boolean }

type Move = LakeMove | 'sink' | 'freeze' | 'shatter';

const MOVES: Record<Move | 'rise', Timing> = {
  rise: { windup: 0, attack: 1300, rest: 700 },
  sink: { windup: 0, attack: 3000, rest: 1300 },
  slap: { windup: 480, attack: 170, rest: 800 },
  break: { windup: 450, attack: 120, rest: 1200 },
  crack: { windup: 850, attack: 260, rest: 1000 },
  freeze: { windup: 1600, attack: 300, rest: 1300 },
  shatter: { windup: 800, attack: 240, rest: 1600 },
  pull: { windup: 500, attack: 1700, rest: 1600 },
};

const SLAP = { reach: 44, arc: 2.3 };
const HOLE = { radius: 17, warnMs: 800, apartMs: 380, lastsMs: 4500 };
const CRACK = { length: 240, width: 9 };
/** The whole floor freezes at once, except for a few places. */
const THAW = { radius: 24, near: 62 };
/** Cracks three times in a row, with holes opening in between. */
const SHATTER = { again: 2, windupMs: 560, holes: 2 };
/** Slower than walking, so it can be walked out of, but not while fighting. */
const PULL_SPEED = 58;
const BURST = { radius: 46, damage: 2 };
const SURFACE = { radius: 34, warnMs: 950 };
/** Knockback fades over this long, see Actor.drive. */
const FADE_MS = 70;

const WATER = 0x0b1626;
const ICE = 0xdbe9f5;

export class Lake extends Boss<Move> {
  protected readonly moves = MOVES;
  protected override readonly commitMs = 260;
  protected readonly learned = ['freeze', 'shatter'] as const;
  /** Where the floor stays warm. */
  private thaws: { x: number; y: number }[] = [];
  private shatters = 0;
  private holes: Hole[] = [];
  private cracks: number[] = [];
  /** At its angriest it cracks the ice a second time, between the first lines. */
  private cracksAgain = false;
  private calledUp = false;
  private surfacing = false;

  constructor(arena: Stage, x: number, y: number, kind: FoeKind, texture?: string) {
    super(arena, x, y, kind, texture);
    this.setVisible(false);
  }

  protected override get hidden(): boolean {
    return super.hidden || (this.mood === 'attack' && this.doing === 'sink');
  }

  protected override start(move: Move | 'rise'): void {
    this.calledUp = this.surfacing = false;
    super.start(move);
  }

  override think(deltaMs: number): void {
    super.think(deltaMs);
    this.breakIce();
  }

  protected choose({ distance }: Sight): Move {
    const { last } = this;
    const known = last === 'sink' || last === 'freeze' || last === 'shatter' ? null : last;
    const near = nextMove(known, distance, this.stage, this.rng) === 'slap';
    const move = near ? 'slap' : this.fresh(this.stage > 0 ? ['break', 'crack', 'pull'] : ['break', 'crack']);
    this.shatters = move === 'shatter' ? SHATTER.again : 0;
    if (move === 'freeze') this.leaveWarm();
    this.cracksAgain = move === 'crack' && this.stage === 2;
    return move;
  }

  /** One place the hero can walk to in time, and one anywhere. */
  private leaveWarm(): void {
    const { hero } = this.arena;
    const angle = this.rng.int(0, 628) / 100;
    const near = this.within(hero.x + Math.cos(angle) * THAW.near, hero.y + Math.sin(angle) * THAW.near, THAW.radius);
    this.thaws = [near, this.within(...this.anywhere, THAW.radius)];
  }

  private get anywhere(): [x: number, y: number] {
    const { x, y } = this.spotAwayFrom(this.arena.hero);
    return [x, y];
  }

  protected override release(sight: Sight): void {
    const { arena } = this;
    arena.threatened(this);
    switch (this.doing) {
      case 'slap':
        arena.sfx('swing');
        break;
      case 'break':
        this.weaken(3 + this.stage);
        break;
      case 'freeze':
        arena.sfx('crack');
        arena.shake(0.01);
        if (!this.thaws.some(({ x, y }) => Math.hypot(arena.hero.x - x, arena.hero.y - y) < THAW.radius)) {
          arena.strike(this, 1, sight.toHero, 60);
        }
        break;
      case 'shatter':
        if (this.shatters === SHATTER.again) this.weaken(SHATTER.holes + this.stage);
        this.crackOpen();
        break;
      case 'crack':
        this.crackOpen();
        break;
      case 'pull':
        arena.sfx('wail');
        break;
    }
  }

  private crackOpen(): void {
    this.cracks = crackAngles(this.aim, 6 + this.stage);
    this.arena.sfx('crack');
    this.arena.shake(0.006);
  }

  protected override attack({ toHero, distance }: Sight, deltaMs: number): void {
    const { arena } = this;
    const { hero } = arena;
    switch (this.doing) {
      case 'slap':
        arena.swing(this, { aim: this.aim, ...SLAP, damage: 1, knockback: 300 }, this.struck);
        break;
      case 'shatter':
      case 'crack':
        if (!this.struck.has(hero) && this.cracks.some((angle) => onCrack(hero.x - this.x, hero.y - this.y, angle, CRACK.length, CRACK.width))) {
          this.struck.add(hero);
          arena.strike(this, 1, toHero, 160);
        }
        break;
      case 'pull':
        if (distance > this.radius + 8 && !hero.rolling) hero.push(toHero + Math.PI, PULL_SPEED * (deltaMs / FADE_MS));
        break;
      case 'sink':
        this.stayUnder();
        break;
    }
  }

  protected override finish(): void {
    const { arena } = this;
    if (this.doing === 'pull') {
      arena.threatened(this);
      arena.blast(this, BURST.radius, BURST.damage, 320);
      arena.sfx('crash');
      arena.shake(0.008);
    } else if (this.doing === 'rise' || this.doing === 'sink') {
      arena.blast(this, SURFACE.radius, 1, 300);
      arena.sfx('crash');
      arena.shake(0.01);
    } else if (this.doing === 'crack' && this.cracksAgain) {
      this.cracksAgain = false;
      this.aim += Math.PI / this.cracks.length;
      this.enter('windup', 650);
    } else if (this.doing === 'shatter' && this.shatters > 0) {
      this.shatters--;
      this.enter('windup', SHATTER.windupMs);
    }
  }

  /** Under the ice it sends up the drowned, then comes up where you are. */
  private stayUnder(): void {
    const { arena } = this;
    const { hero } = arena;
    if (!this.calledUp && this.progress > 0.2) {
      this.calledUp = true;
      this.call('husk', 1 + this.stage);
      arena.sfx('dig');
    }
    if (!this.surfacing && this.moodEnd - arena.now < SURFACE.warnMs) {
      this.surfacing = true;
      const { x, y } = this.within(hero.x, hero.y, this.radius + 6);
      this.setPosition(x, y);
      arena.sfx('warn');
    }
  }

  /** Picks where the ice will go, one spot after another. The spots are only chosen as their turn comes. */
  private weaken(count: number): void {
    const { now } = this.arena;
    for (let i = 0; i < count; i++) {
      const warnAt = now + i * HOLE.apartMs;
      this.holes.push({ x: NaN, y: NaN, warnAt, openAt: warnAt + HOLE.warnMs, until: warnAt + HOLE.warnMs + HOLE.lastsMs, open: false });
    }
  }

  private breakIce(): void {
    const { arena } = this;
    const { hero, now } = arena;
    this.holes = this.holes.filter((hole) => now < hole.until);
    for (const hole of this.holes) {
      if (now < hole.warnAt) continue;
      if (Number.isNaN(hole.x)) Object.assign(hole, this.within(hero.x, hero.y, 4));
      if (now < hole.openAt) continue;
      const inside = Math.hypot(hero.x - hole.x, hero.y + 4 - hole.y) < HOLE.radius;
      if (!hole.open) {
        hole.open = true;
        arena.sfx('crack');
        if (inside) arena.strike(this, 1, Math.atan2(hero.y - hole.y, hero.x - hole.x), 200);
      } else if (inside && hero.alive && now >= hero.safeUntil) {
        // Open water still bites, but rolling across it is fine.
        arena.strike(this, 1, Math.atan2(hero.y - hole.y, hero.x - hole.x), 120);
      }
    }
  }

  protected onStage(): void {
    this.cracksAgain = false;
    this.shatters = 0;
    this.start('sink');
    this.arena.sfx('deep');
  }

  // --- How it looks -------------------------------------------------------

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    if (this.doing === 'slap') warnCone(g, this, this.aim, SLAP.reach + 4, SLAP.arc, progress);
    if (this.doing === 'pull') warnCircle(g, this, BURST.radius, progress);
    if (this.doing === 'freeze') this.drawFrost(g, WARNING, 0.06 + 0.2 * progress);
    if (this.doing === 'crack' || this.doing === 'shatter') {
      const long = CRACK.length * Math.min(1, progress * 1.6);
      g.lineStyle(CRACK.width * 2, 0xf0b541, 0.1 + 0.2 * progress);
      for (const angle of crackAngles(this.aim, 6 + this.stage)) {
        const reach = this.toWall(angle, long);
        g.lineBetween(this.x, this.y, this.x + Math.cos(angle) * reach, this.y + Math.sin(angle) * reach);
      }
    }
  }

  protected override mark(g: Phaser.GameObjects.Graphics): void {
    const { now } = this.arena;
    for (const { x, y, warnAt, openAt, until, open } of this.holes) {
      if (now < warnAt || Number.isNaN(x)) continue;
      if (!open) {
        warnCircle(g, { x, y }, HOLE.radius, (now - warnAt) / (openAt - warnAt));
        continue;
      }
      // Freezes over from the edge before it is gone, and the ring shows how far it still bites.
      const left = Math.min(1, (until - now) / 500);
      g.fillStyle(WATER, 0.92 * left);
      g.fillCircle(x, y, HOLE.radius);
      g.lineStyle(2, ICE, 0.75 * left);
      g.strokeCircle(x, y, HOLE.radius);
    }
    if (this.mood !== 'attack') return;
    if (this.doing === 'freeze') this.drawFrost(g, ICE, 0.75 * (1 - this.progress));
    if (this.doing === 'crack' || this.doing === 'shatter') this.drawSpikes(g);
    if (this.doing === 'pull') {
      warnCircle(g, this, BURST.radius, this.progress);
      g.lineStyle(2, 0x5f7fae, 0.7);
      for (let i = 0; i < 4; i++) {
        // Rings close in on it, to show which way the water goes.
        g.strokeCircle(this.x, this.y, 14 + 70 * (1 - ((now / 900 + i / 4) % 1)));
      }
    }
    if (this.hidden) {
      const left = this.moodEnd - now;
      const size = this.doing === 'rise' ? this.progress : 1;
      if (left < SURFACE.warnMs) warnCircle(g, this, SURFACE.radius, 1 - left / SURFACE.warnMs);
      if (this.doing === 'sink' && !this.surfacing) return;
      g.fillStyle(WATER, 0.9);
      g.fillEllipse(this.x, this.y + 6, 36 * size, 20 * size);
    }
  }

  /** The whole room, with the warm places on top. */
  private drawFrost(g: Phaser.GameObjects.Graphics, colour: number, alpha: number): void {
    const { pond } = this;
    g.fillStyle(colour, alpha);
    g.fillRect(pond.x, pond.y, pond.w, pond.h);
    for (const { x, y } of this.thaws) {
      g.fillStyle(0x17344a, 0.75);
      g.fillCircle(x, y, THAW.radius);
      g.lineStyle(3, 0xbff4ee, 0.95);
      g.strokeCircle(x, y, THAW.radius);
    }
  }

  private drawSpikes(g: Phaser.GameObjects.Graphics): void {
    const { pond } = this;
    const tall = 11 * Math.sin(Math.PI * Math.min(1, this.progress + 0.15));
    for (const angle of this.cracks) {
      for (let along = 16; along < CRACK.length; along += 11) {
        const x = this.x + Math.cos(angle) * along;
        const y = this.y + Math.sin(angle) * along;
        if (x < pond.x || y < pond.y || x > pond.x + pond.w || y > pond.y + pond.h) break;
        g.fillStyle(along % 2 ? ICE : 0x8fb8e8, 0.95);
        g.fillTriangle(x - 4, y + 3, x + 4, y + 3, x + (along % 3) - 1, y + 3 - tall);
      }
    }
  }

  protected override pose(walking: boolean): void {
    super.pose(walking);
    // It leans rather than waddles.
    if (this.mood !== 'windup') this.angle = walking ? Math.sin(this.arena.now / 260) * 3 : 0;
    this.setVisible(this.exposed);
  }
}
