/** What every boss shares. Each one holds the stairs of its place until it is beaten. */
import type * as Phaser from 'phaser';
import { type FoeKind, lapOf } from '../../logic/foes';
import { stageOf } from '../../logic/lake';
import { Rng } from '../../logic/rng';
import { Foe, type Sight, type Stage, warnCircle } from '../foe';

/** The room it fights in, in world units. */
export interface Pond { x: number; y: number; w: number; h: number }

/** Milliseconds: the warning, the move itself, and the rest after it, which is the time to hit it. */
export interface Timing { windup: number; attack: number; rest: number }

/** Something about to land on a spot. */
interface Drop { x: number; y: number; radius: number; warnAt: number; landAt: number; onLand: () => void }

/** It walks for this long between moves. */
const STRIDE_MS = 550;
/** A stunning blow only works this often, or it would never get to move. */
const DAZE_EVERY_MS = 6000;
/** From this lap on it sometimes goes from one move straight into the next. */
const COMBO = { lap: 3, chance: 0.35, restMs: 150 };

export abstract class Boss<M extends string = string> extends Foe {
  protected abstract readonly moves: Record<M | 'rise', Timing>;
  /** Moves it only knows from the second and the third meeting on. */
  protected abstract readonly learned: readonly [M, M];
  private readonly lap: number;
  private readonly shown = new Set<M>();
  private combo = false;
  protected readonly rng = new Rng(Math.floor(Math.random() * 2 ** 32));
  protected pond: Pond = { x: 0, y: 0, w: 0, h: 0 };
  protected doing: M | 'rise' = 'rise';
  protected last: M | null = null;
  /** 0, 1 or 2: one more with every third of its health that is gone. */
  protected stage = 0;
  private drops: Drop[] = [];
  private dazedAt = -Infinity;

  constructor(arena: Stage, x: number, y: number, kind: FoeKind, texture?: string) {
    super(arena, x, y, kind, texture);
    this.lap = lapOf(arena.floor);
    this.setImmovable(true);
  }

  /** The fight starts. */
  rise(pond: Pond): void {
    this.pond = pond;
    this.start('rise');
    this.arena.sfx('deep');
  }

  protected abstract choose(sight: Sight): M;

  /** A third of its health is gone. */
  protected abstract onStage(): void;

  /** Out of reach, for as long as this move lasts. */
  protected get hidden(): boolean {
    return this.mood === 'attack' && this.doing === 'rise';
  }

  override get exposed(): boolean {
    return this.awake && !this.hidden;
  }

  /** It waits until the scene wakes it. */
  protected override notices(): boolean {
    return false;
  }

  protected override get times() {
    const { windup, attack, rest } = this.moves[this.doing];
    // Each stage leaves less time to rest, but always some.
    const recovery = this.combo ? COMBO.restMs : rest * (1 - 0.15 * this.stage) * Math.max(0.55, 1 - 0.12 * this.lap);
    return { windup: windup * Math.max(0.8, 1 - 0.07 * this.lap), attack, recovery };
  }

  /** Goes straight into a move, without a warning of its own. */
  protected start(move: M | 'rise'): void {
    this.doing = move;
    this.combo = false;
    this.struck.clear();
    this.enter('attack', this.times.attack);
  }

  /** One of these or of what it has learned since, but never the last move again. What is new comes first. */
  protected fresh(moves: M[]): M {
    const learned = this.learned.slice(0, this.lap);
    const unseen = learned.find((move) => !this.shown.has(move));
    if (unseen === undefined) return this.rng.pick([...moves, ...learned].filter((move) => move !== this.last));
    this.shown.add(unseen);
    return unseen;
  }

  protected override wantsToAttack(sight: Sight): boolean {
    if (this.arena.now - this.moodStart < (this.combo ? COMBO.restMs : STRIDE_MS)) return false;
    this.doing = this.last = this.choose(sight);
    this.combo = !this.combo && this.lap >= COMBO.lap && this.rng.chance(COMBO.chance);
    return true;
  }

  override think(deltaMs: number): void {
    super.think(deltaMs);
    const { now } = this.arena;
    const landing = this.drops.filter((drop) => now >= drop.landAt);
    this.drops = this.drops.filter((drop) => now < drop.landAt);
    for (const { x, y, radius, onLand } of landing) {
      onLand();
      this.strikeIn(x, y, radius);
    }
  }

  /** Marks a spot now or a little later, and hits whoever is still on it. */
  protected fall(x: number, y: number, radius: number, delayMs: number, warnMs: number, onLand: () => void): void {
    const { pond, arena } = this;
    if (x < pond.x || y < pond.y || x > pond.x + pond.w || y > pond.y + pond.h) return;
    this.drops.push({ x, y, radius, warnAt: arena.now + delayMs, landAt: arena.now + delayMs + warnMs, onLand });
  }

  protected strikeIn(x: number, y: number, radius: number): void {
    const { hero } = this.arena;
    if (Math.hypot(hero.x - x, hero.y + 4 - y) < radius) this.arena.strike(this, 1, Math.atan2(hero.y - y, hero.x - x), 200);
  }

  protected override mark(g: Phaser.GameObjects.Graphics): void {
    const { now } = this.arena;
    for (const { x, y, radius, warnAt, landAt } of this.drops) {
      if (now >= warnAt) warnCircle(g, { x, y }, radius, (now - warnAt) / (landAt - warnAt));
    }
  }

  /** Sends for help, away from the hero. More of it each lap, though one singer is always enough. */
  protected call(kind: FoeKind, count: number): void {
    const more = kind === 'chorister' ? 0 : Math.min(2, this.lap);
    for (let i = 0; i < count + more; i++) {
      const { x, y } = this.spotAwayFrom(this.arena.hero);
      this.arena.spawn(kind, x, y);
    }
  }

  protected spotAwayFrom(hero: { x: number; y: number }): { x: number; y: number } {
    const { pond, rng } = this;
    let best = { x: pond.x + pond.w / 2, y: pond.y + pond.h / 2 };
    const away = (at: { x: number; y: number }) => Math.hypot(at.x - hero.x, at.y - hero.y);
    for (let attempt = 0; attempt < 12; attempt++) {
      const spot = { x: rng.int(pond.x + 14, pond.x + pond.w - 14), y: rng.int(pond.y + 14, pond.y + pond.h - 14) };
      if (away(spot) > 65) return spot;
      if (away(spot) > away(best)) best = spot;
    }
    return best;
  }

  protected within(x: number, y: number, edge: number): { x: number; y: number } {
    const { pond } = this;
    return {
      x: Math.min(pond.x + pond.w - edge, Math.max(pond.x + edge, x)),
      y: Math.min(pond.y + pond.h - edge, Math.max(pond.y + edge, y)),
    };
  }

  /** How far a line from here runs before it meets the wall. */
  protected toWall(angle: number, most: number): number {
    const { pond } = this;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const acrossX = Math.abs(cos) < 0.001 ? Infinity : ((cos > 0 ? pond.x + pond.w : pond.x) - this.x) / cos;
    const acrossY = Math.abs(sin) < 0.001 ? Infinity : ((sin > 0 ? pond.y + pond.h : pond.y) - this.y) / sin;
    return Math.max(0, Math.min(most, acrossX, acrossY));
  }

  protected override hunt({ distance }: Sight, _deltaMs: number): void {
    if (distance > 30) this.go(this.wayToHero());
  }

  // --- Being hit ----------------------------------------------------------

  override push(angle: number, speed: number): void {
    super.push(angle, speed * 0.12);
  }

  override daze(ms: number): void {
    if (this.hidden || this.arena.now < this.dazedAt + DAZE_EVERY_MS) return;
    this.dazedAt = this.arena.now;
    super.daze(ms);
  }

  override onHurt(): void {
    const stage = stageOf(this.hp, this.maxHp);
    if (stage <= this.stage) return;
    this.stage = stage;
    this.onStage();
  }
}
