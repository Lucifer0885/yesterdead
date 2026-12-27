/** What Wren went through the ice into. It has come indoors to collect her. */
import type * as Phaser from 'phaser';
import type { FoeKind } from '../../logic/foes';
import { crackAngles, type LakeMove, nextMove, onCrack, stageOf } from '../../logic/lake';
import { Rng } from '../../logic/rng';
import type { Actor } from '../actor';
import { Foe, type Sight, type Stage, warnCircle, warnCone } from '../foe';

/** The room it fights in, in world units. */
export interface Pond { x: number; y: number; w: number; h: number }

interface Hole { x: number; y: number; warnAt: number; openAt: number; until: number; open: boolean }

type Doing = LakeMove | 'rise' | 'sink';

/** Milliseconds: the warning, the move itself, and the rest after it, which is the time to hit it. */
const MOVES: Record<Doing, { windup: number; attack: number; rest: number }> = {
  rise: { windup: 0, attack: 1300, rest: 700 },
  sink: { windup: 0, attack: 3000, rest: 1300 },
  slap: { windup: 480, attack: 170, rest: 800 },
  break: { windup: 450, attack: 120, rest: 1200 },
  crack: { windup: 850, attack: 260, rest: 1000 },
  pull: { windup: 500, attack: 1700, rest: 1600 },
};

const SLAP = { reach: 44, arc: 2.3 };
const HOLE = { radius: 17, warnMs: 800, apartMs: 380, lastsMs: 4500 };
const CRACK = { length: 240, width: 9 };
/** Slower than walking, so it can be walked out of, but not while fighting. */
const PULL_SPEED = 58;
const BURST = { radius: 46, damage: 2 };
const SURFACE = { radius: 34, warnMs: 950 };
/** It walks at you for this long between moves. */
const STRIDE_MS = 550;
/** A stunning blow only works this often, or it would never get to move. */
const DAZE_EVERY_MS = 6000;
/** Knockback fades over this long, see Actor.drive. */
const FADE_MS = 70;

const WATER = 0x0b1626;
const ICE = 0xdbe9f5;

export class Lake extends Foe {
  protected override readonly commitMs = 260;
  private readonly rng = new Rng(Math.floor(Math.random() * 2 ** 32));
  private pond: Pond = { x: 0, y: 0, w: 0, h: 0 };
  private doing: Doing = 'rise';
  private last: LakeMove | null = null;
  private stage = 0;
  private holes: Hole[] = [];
  private cracks: number[] = [];
  /** At its angriest it cracks the ice a second time, between the first lines. */
  private cracksAgain = false;
  private calledUp = false;
  private surfacing = false;
  private dazedAt = -Infinity;

  constructor(arena: Stage, x: number, y: number, kind: FoeKind, texture?: string) {
    super(arena, x, y, kind, texture);
    this.setVisible(false);
    // Nothing shoves a lake aside.
    this.setImmovable(true);
  }

  /** The fight starts. */
  rise(pond: Pond): void {
    this.pond = pond;
    this.start('rise');
    this.arena.sfx('deep');
  }

  private get under(): boolean {
    return !this.awake || (this.mood === 'attack' && (this.doing === 'sink' || this.doing === 'rise'));
  }

  override get exposed(): boolean {
    return !this.under;
  }

  /** It waits under the ice until the scene wakes it. */
  protected override notices(): boolean {
    return false;
  }

  protected override get times() {
    const { windup, attack, rest } = MOVES[this.doing];
    // Each stage leaves less time to rest, but always some.
    return { windup, attack, recovery: rest * (1 - 0.15 * this.stage) };
  }

  private start(move: 'rise' | 'sink'): void {
    this.doing = move;
    this.calledUp = this.surfacing = false;
    this.struck.clear();
    this.enter('attack', MOVES[move].attack);
  }

  override think(deltaMs: number): void {
    super.think(deltaMs);
    this.breakIce();
  }

  protected override wantsToAttack({ distance }: Sight): boolean {
    if (this.arena.now - this.moodStart < STRIDE_MS) return false;
    const move = nextMove(this.last, distance, this.stage, this.rng);
    this.doing = this.last = move;
    this.cracksAgain = move === 'crack' && this.stage === 2;
    return true;
  }

  protected override release(): void {
    const { arena } = this;
    arena.threatened(this);
    switch (this.doing) {
      case 'slap':
        arena.sfx('swing');
        break;
      case 'break':
        this.weaken(3 + this.stage);
        break;
      case 'crack':
        this.cracks = crackAngles(this.aim, 6 + this.stage);
        arena.sfx('crack');
        arena.shake(0.006);
        break;
      case 'pull':
        arena.sfx('wail');
        break;
    }
  }

  protected override attack({ toHero, distance }: Sight, deltaMs: number): void {
    const { arena } = this;
    const { hero } = arena;
    switch (this.doing) {
      case 'slap':
        arena.swing(this, { aim: this.aim, ...SLAP, damage: 1, knockback: 300 }, this.struck);
        break;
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
    }
  }

  /** Under the ice it sends up the drowned, then comes up where you are. */
  private stayUnder(): void {
    const { arena } = this;
    const { hero } = arena;
    if (!this.calledUp && this.progress > 0.2) {
      this.calledUp = true;
      for (let i = 0; i < 1 + this.stage; i++) {
        const { x, y } = this.spotAwayFrom(hero);
        arena.spawn('husk', x, y);
      }
      arena.sfx('dig');
    }
    if (!this.surfacing && this.moodEnd - arena.now < SURFACE.warnMs) {
      this.surfacing = true;
      const { x, y } = this.within(hero.x, hero.y, this.radius + 6);
      this.setPosition(x, y);
      arena.sfx('warn');
    }
  }

  private spotAwayFrom(hero: Actor): { x: number; y: number } {
    const { pond, rng } = this;
    let best = { x: pond.x + pond.w / 2, y: pond.y + pond.h / 2 };
    for (let attempt = 0; attempt < 12; attempt++) {
      const spot = { x: rng.int(pond.x + 14, pond.x + pond.w - 14), y: rng.int(pond.y + 14, pond.y + pond.h - 14) };
      const away = (at: { x: number; y: number }) => Math.hypot(at.x - hero.x, at.y - hero.y);
      if (away(spot) > 65) return spot;
      if (away(spot) > away(best)) best = spot;
    }
    return best;
  }

  private within(x: number, y: number, edge: number): { x: number; y: number } {
    const { pond } = this;
    return {
      x: Math.min(pond.x + pond.w - edge, Math.max(pond.x + edge, x)),
      y: Math.min(pond.y + pond.h - edge, Math.max(pond.y + edge, y)),
    };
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

  // --- Being hit ----------------------------------------------------------

  override push(angle: number, speed: number): void {
    super.push(angle, speed * 0.12);
  }

  override daze(ms: number): void {
    if (this.under || this.arena.now < this.dazedAt + DAZE_EVERY_MS) return;
    this.dazedAt = this.arena.now;
    super.daze(ms);
  }

  override onHurt(): void {
    const stage = stageOf(this.hp, this.maxHp);
    if (stage <= this.stage) return;
    this.stage = stage;
    this.cracksAgain = false;
    this.start('sink');
    this.arena.sfx('deep');
  }

  // --- How it looks -------------------------------------------------------

  protected override hunt({ distance }: Sight): void {
    if (distance > 30) this.go(this.wayToHero());
  }

  protected warn(g: Phaser.GameObjects.Graphics, progress: number): void {
    if (this.doing === 'slap') warnCone(g, this, this.aim, SLAP.reach + 4, SLAP.arc, progress);
    if (this.doing === 'pull') warnCircle(g, this, BURST.radius, progress);
    if (this.doing === 'crack') {
      const long = CRACK.length * Math.min(1, progress * 1.6);
      g.lineStyle(CRACK.width * 2, 0xf0b541, 0.1 + 0.2 * progress);
      for (const angle of crackAngles(this.aim, 6 + this.stage)) {
        // Stops at the walls, where the ice does.
        const end = this.within(this.x + Math.cos(angle) * long, this.y + Math.sin(angle) * long, 0);
        const reach = Math.min(
          long,
          Math.abs(Math.cos(angle)) > 0.001 ? (end.x - this.x) / Math.cos(angle) : Infinity,
          Math.abs(Math.sin(angle)) > 0.001 ? (end.y - this.y) / Math.sin(angle) : Infinity,
        );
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
    if (!this.awake || this.mood !== 'attack') return;
    if (this.doing === 'crack') this.drawSpikes(g);
    if (this.doing === 'pull') {
      warnCircle(g, this, BURST.radius, this.progress);
      g.lineStyle(2, 0x5f7fae, 0.7);
      for (let i = 0; i < 4; i++) {
        // Rings close in on it, to show which way the water goes.
        g.strokeCircle(this.x, this.y, 14 + 70 * (1 - ((now / 900 + i / 4) % 1)));
      }
    }
    if (this.under) {
      const left = this.moodEnd - now;
      const size = this.doing === 'rise' ? this.progress : 1;
      if (left < SURFACE.warnMs) warnCircle(g, this, SURFACE.radius, 1 - left / SURFACE.warnMs);
      if (this.doing === 'sink' && !this.surfacing) return;
      g.fillStyle(WATER, 0.9);
      g.fillEllipse(this.x, this.y + 6, 36 * size, 20 * size);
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
    this.setVisible(!this.under);
  }
}
