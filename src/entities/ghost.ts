import type * as Phaser from 'phaser';
import { GhostBrain } from '../logic/ghost-brain';
import { nextStep } from '../logic/grid';
import type { Habits } from '../logic/habits';
import { inSwing } from '../logic/hit';
import type { SharedGhost } from '../logic/shared';
import { TILE } from '../textures';
import type { Arena } from './actor';
import { Fighter, type FighterStyle } from './fighter';
import { type Arms, WEAPONS } from './weapons';

/** Same moves as the player, but slowed enough to be read and answered. */
const GHOST_STYLE: FighterStyle = {
  speed: 0.8, extraWindup: 290, commitMs: 150, recovery: 1.6, rollCooldown: 1000, safeAfterHit: 120,
};
const NOTICE_RANGE = 150;
/** Left alone this long, your own ghost comes looking for you. */
const RESTLESS_MS = 40_000;

export class Ghost extends Fighter {
  awake = false;
  private readonly brain: GhostBrain;

  constructor(arena: Arena & Phaser.Scene, x: number, y: number, floor: number, record: { arms: Arms; habits: Habits }, readonly owner: SharedGhost | null) {
    super(arena, x, y, {
      texture: owner ? 'stranger' : 'ghost', side: 'foe', name: owner ? `${owner.name}’s ghost` : 'Your ghost', maxHp: 14 + floor * 2, arms: record.arms, style: GHOST_STYLE, alpha: 0.85,
    });
    const weapon = WEAPONS[record.arms.id];
    this.brain = new GhostBrain(record.habits, weapon.kind === 'melee' ? weapon.reach : 150);
  }

  think(deltaMs: number): void {
    const { arena } = this;
    const { hero } = arena;
    const dx = hero.x - this.x;
    const dy = hero.y - this.y;
    const distance = Math.hypot(dx, dy);
    const toHero = Math.atan2(dy, dx);
    const sees = arena.canSee(this, hero);
    if (!this.awake) {
      if ((sees && distance < NOTICE_RANGE) || this.hp < this.maxHp || (!this.owner && arena.now > RESTLESS_MS)) this.awake = true;
      this.act({ moveX: 0, moveY: 0, aim: this.aim, attack: false, roll: false }, deltaMs);
      return;
    }
    const at = { x: Math.floor(this.x / TILE), y: Math.floor(this.y / TILE) };
    const step = sees ? null : nextStep(arena.grid, arena.pathToHero, at);
    const path = step ? Math.atan2((step.y + 0.5) * TILE - this.y, (step.x + 0.5) * TILE - this.x) : toHero;
    this.act(
      this.brain.decide({
        now: arena.now, distance, toHero, path, sees,
        threatened: sees && this.isTargetOf(hero, -dx, -dy, distance),
        threatMs: hero.msToHit ?? 0,
        canRoll: this.canRoll, canAttack: this.isFree, blocked: !this.body.blocked.none,
      }),
      deltaMs,
    );
  }

  private isTargetOf(hero: Fighter, dx: number, dy: number, distance: number): boolean {
    if (hero.msToHit === null) return false;
    const { weapon } = hero;
    if (weapon.kind === 'melee') return inSwing(dx, dy, this.radius, hero.aim, weapon.reach + 14, weapon.arc + 0.4);
    return distance < 200 && inSwing(dx, dy, this.radius, hero.aim, 200, 0.3);
  }
}
