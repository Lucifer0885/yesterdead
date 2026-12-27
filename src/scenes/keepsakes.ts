/** What the five keepsakes do. Each works by itself: there is nothing extra to press. */
import type * as Phaser from 'phaser';
import type { Actor } from '../entities/actor';
import type { Fighter } from '../entities/fighter';
import { drawStone } from '../entities/stone';
import { GROWTH } from '../logic/upgrades';
import type { SoundName } from '../sound';

/** What they need from the scene. */
export interface Host {
  readonly now: number;
  readonly hero: Fighter;
  /** Everything the hero could hit right now. */
  targets(): Actor[];
  /** Hurts an enemy on the hero's behalf. A soft hurt does not push, stagger or stop the game for a moment. */
  hurt(target: Actor, amount: number, angle: number, knockback: number, soft: boolean): void;
  sfx(name: SoundName): void;
  sparks(x: number, y: number, count: number): void;
}

const STONE = { waitMs: 300, standsMs: 800 };
/** Safe for this long after the hymn takes a hit. */
const HYMN_SAFE_MS = 500;
const SHADOW = { waitMs: 420, fadeMs: 180, radius: 28 };
const COAL = { ticks: 3, everyMs: 500 };
const COAT = { radius: 90, ms: 2000 };

interface Stone { x: number; y: number; upAt: number; up: boolean }
interface Shadow { x: number; y: number; strikeAt: number; struck: boolean; left: boolean }

/** Made new on every floor, so the hymn and the coat are ready again on each. */
export class Keepsakes {
  private stones: Stone[] = [];
  private shadows: Shadow[] = [];
  private nextShadowAt = 0;
  private hymnAt = 0;
  private hits = 0;
  private readonly burning = new Map<Actor, { ticks: number; nextAt: number }>();
  private coatUsed = false;
  private frost: { x: number; y: number; at: number } | null = null;

  constructor(private readonly host: Host) {}

  // --- What the scene reports -----------------------------------------------

  rolled(): void {
    const { now, hero } = this.host;
    const shadow = hero.grown('shadow');
    if (!shadow || now < this.nextShadowAt) return;
    this.nextShadowAt = now + shadow.everyMs;
    this.shadows.push({ x: hero.x, y: hero.y, strikeAt: now + SHADOW.waitMs, struck: false, left: Math.cos(hero.aim) < 0 });
  }

  killed({ x, y }: { x: number; y: number }): void {
    if (this.host.hero.has('pencil')) this.stones.push({ x, y, upAt: this.host.now + STONE.waitMs, up: false });
  }

  /** The hero's own blow landed on something and did not kill it. */
  landed(target: Actor): void {
    const { now, hero } = this.host;
    const coal = hero.grown('coal');
    if (!coal || ++this.hits % coal.hits !== 0) return;
    this.burning.set(target, { ticks: COAL.ticks, nextAt: now + COAL.everyMs });
    this.host.sfx('flame');
  }

  /** True if the hymn took the blow instead of the hero. */
  shields(): boolean {
    const { now, hero } = this.host;
    const hymn = hero.grown('hymn');
    if (!hymn || now < this.hymnAt) return false;
    this.hymnAt = now + hymn;
    hero.safeUntil = now + HYMN_SAFE_MS;
    this.host.sfx('clang');
    return true;
  }

  /** The hearts the coat leaves the hero after a killing blow, or 0. Works once. */
  saves(): number {
    const { now, hero } = this.host;
    const hearts = hero.grown('coat');
    if (!hearts || this.coatUsed) return 0;
    this.coatUsed = true;
    this.frost = { x: hero.x, y: hero.y, at: now };
    for (const target of this.host.targets()) {
      if (Math.hypot(target.x - hero.x, target.y - hero.y) < COAT.radius) target.daze(COAT.ms);
    }
    this.host.sfx('crack');
    return hearts;
  }

  // --- Every frame ----------------------------------------------------------

  update(): void {
    const { host } = this;
    const { now } = host;
    for (const stone of this.stones) {
      if (stone.up || now < stone.upAt) continue;
      stone.up = true;
      host.sfx('dig');
      const { radius, damage } = host.hero.grown('pencil') ?? GROWTH.pencil[0];
      this.around(stone, radius, damage, 170);
    }
    this.stones = this.stones.filter(({ upAt }) => now < upAt + STONE.standsMs);

    for (const shadow of this.shadows) {
      if (shadow.struck || now < shadow.strikeAt) continue;
      shadow.struck = true;
      host.sfx('swing');
      this.around(shadow, SHADOW.radius, (host.hero.grown('shadow') ?? GROWTH.shadow[0]).damage, 130);
    }
    this.shadows = this.shadows.filter(({ strikeAt }) => now < strikeAt + SHADOW.fadeMs);

    for (const [target, burn] of [...this.burning]) {
      if (!target.alive || !target.active || burn.ticks === 0) {
        this.burning.delete(target);
      } else if (now >= burn.nextAt && host.targets().includes(target)) {
        burn.ticks--;
        burn.nextAt = now + COAL.everyMs;
        host.sparks(target.x, target.y, 3);
        host.hurt(target, (host.hero.grown('coal') ?? GROWTH.coal[0]).damage, 0, 0, true);
      }
    }
    if (this.hymnAt > 0 && now >= this.hymnAt) {
      this.hymnAt = 0;
      host.sfx('ready');
    }
  }

  private around(at: { x: number; y: number }, radius: number, damage: number, knockback: number): void {
    for (const target of this.host.targets()) {
      const dx = target.x - at.x;
      const dy = target.y - at.y;
      if (Math.hypot(dx, dy) < radius + target.radius && this.host.now >= target.safeUntil) {
        this.host.hurt(target, damage, Math.atan2(dy, dx), knockback, false);
      }
    }
  }

  /** Pale or orange, never the yellow of warnings, because none of this can hurt the hero. */
  draw(g: Phaser.GameObjects.Graphics): void {
    const { now, hero } = this.host;
    for (const { x, y, upAt, up } of this.stones) {
      if (!up) {
        g.lineStyle(1, 0xc9b9c4, 0.5);
        g.strokeEllipse(x, y + 4, 22, 11);
      } else {
        drawStone(g, x, y, Math.min(1, (now - upAt) / 60, (upAt + STONE.standsMs - now) / 250));
      }
    }
    for (const { x, y, strikeAt, struck, left } of this.shadows) {
      const fade = struck ? Math.max(0, 1 - (now - strikeAt) / SHADOW.fadeMs) : 1;
      g.fillStyle(0x1b1420, 0.75 * fade);
      g.fillRect(x - 4, y - 7, 8, 3);
      g.fillRect(x - 5, y - 4, 10, 10);
      g.fillStyle(0x9fe0dc, fade);
      g.fillRect(x + (left ? -3 : 0), y - 3, 1, 1);
      g.fillRect(x + (left ? 0 : 3), y - 3, 1, 1);
      if (struck) {
        g.lineStyle(3, 0x9fe0dc, 0.8 * fade);
        g.strokeCircle(x, y, SHADOW.radius * (1.1 - 0.4 * fade));
      }
    }
    for (const [target] of this.burning) {
      if (!target.active) continue;
      for (let i = 0; i < 3; i++) {
        const tall = 4 + 3 * Math.sin(now / 60 + i * 2);
        g.fillStyle(i === 1 ? 0xffd873 : 0xf08a3c, 0.95);
        g.fillRect(target.x - 9 + i * 8, target.y + target.height / 2 - tall, 3, tall);
      }
    }
    if (hero.alive && hero.has('hymn') && now >= this.hymnAt) {
      g.lineStyle(1, 0xbff4ee, 0.7);
      g.strokeCircle(hero.x, hero.y, hero.radius + 7);
    }
    if (this.frost) {
      const gone = (now - this.frost.at) / 700;
      if (gone >= 1) this.frost = null;
      else {
        g.fillStyle(0xdbe9f5, 0.35 * (1 - gone));
        g.fillCircle(this.frost.x, this.frost.y, COAT.radius * Math.min(1, gone * 4));
      }
    }
  }
}
