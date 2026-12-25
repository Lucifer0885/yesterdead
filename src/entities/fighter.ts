import type * as Phaser from 'phaser';
import type { Intent } from '../logic/intent';
import { Actor, type Arena, type Side } from './actor';
import { type Arms, damageAt, WEAPONS, type Weapon } from './weapons';

type Phase = 'free' | 'windup' | 'strike' | 'recovery' | 'roll';

const WALK_SPEED = 94;
const ROLL_SPEED = 235;
const ROLL_MS = 250;
const THRUST_ARC = 0.8;

/** Timing that differs between the player and a ghost. */
export interface FighterStyle {
  /** Share of normal walking speed. */
  speed: number;
  extraWindup: number;
  /** Aim locks this long before the blow lands. */
  commitMs: number;
  /** Multiplies the weapon's recovery. */
  recovery: number;
  rollCooldown: number;
  safeAfterHit: number;
}

export const PLAYER_STYLE: FighterStyle = {
  speed: 1, extraWindup: 0, commitMs: 0, recovery: 1, rollCooldown: 520, safeAfterHit: 800,
};

export interface FighterOptions {
  texture: 'player' | 'ghost' | 'stranger';
  side: Side;
  name: string;
  maxHp: number;
  arms: Arms;
  style: FighterStyle;
  alpha: number;
}

/** A weapon-wielding, rolling character: the player, or a ghost of one. */
export class Fighter extends Actor {
  arms: Arms;
  aim = 0;
  /** Attacks started so far. */
  attacks = 0;
  private phase: Phase = 'free';
  private phaseStart = 0;
  private phaseEnd = 0;
  private rollAngle = 0;
  private rollReadyAt = 0;
  private swingSide = 1;
  private struck = new Set<Actor>();
  private readonly held: Phaser.GameObjects.Image;

  constructor(
    arena: Arena & Phaser.Scene,
    x: number,
    y: number,
    private readonly options: FighterOptions,
  ) {
    super(arena, x, y, options.texture, options.side, options.name, options.maxHp, 5);
    this.arms = options.arms;
    this.held = arena.add.image(x, y, this.arms.id).setOrigin(0, 0.5);
  }

  get weapon(): Weapon {
    return WEAPONS[this.arms.id];
  }

  get canRoll(): boolean {
    return this.phase !== 'roll' && this.arena.now >= this.rollReadyAt;
  }

  get isFree(): boolean {
    return this.phase === 'free';
  }

  /** Time until a blow in progress lands, or null when not attacking. */
  get msToHit(): number | null {
    if (this.phase === 'strike') return 0;
    return this.phase === 'windup' ? Math.max(0, this.phaseEnd - this.arena.now) : null;
  }

  /** The hero has hearts, not hit points, so blows against them count in hearts. */
  private get blow(): number {
    if (this.side === 'player') return damageAt(this.arms);
    return this.arms.id === 'hammer' ? 2 : 1;
  }

  /** How far the roll has recovered: 0 just used, 1 ready. */
  get rollCharge(): number {
    const left = this.rollReadyAt - this.arena.now;
    return Math.min(1, Math.max(0, 1 - left / this.options.style.rollCooldown));
  }

  equip(arms: Arms): void {
    this.arms = arms;
    this.held.setTexture(arms.id);
    this.enter('free', 0);
  }

  act(intent: Intent, deltaMs: number): void {
    const now = this.arena.now;
    const { style } = this.options;
    const length = Math.hypot(intent.moveX, intent.moveY);
    const mx = length > 0 ? intent.moveX / length : 0;
    const my = length > 0 ? intent.moveY / length : 0;

    // A roll cuts an attack short, so dodging is always an option.
    if (intent.roll && this.canRoll) {
      this.rollAngle = length > 0 ? Math.atan2(my, mx) : intent.aim;
      this.enter('roll', ROLL_MS);
      this.rollReadyAt = now + this.options.style.rollCooldown;
      this.safeUntil = Math.max(this.safeUntil, now + ROLL_MS);
      this.arena.sfx('roll');
    }
    if (this.phase !== 'free' && now >= this.phaseEnd) this.advance();
    if (this.phase === 'free' && intent.attack) {
      this.enter('windup', this.weapon.windup + style.extraWindup);
      this.attacks++;
    }
    // Aim locks once the blow is on its way.
    if (this.phase === 'free' || (this.phase === 'windup' && now <= this.phaseEnd - style.commitMs)) this.aim = intent.aim;

    let vx = mx * WALK_SPEED * style.speed;
    let vy = my * WALK_SPEED * style.speed;
    if (this.phase === 'roll') {
      vx = Math.cos(this.rollAngle) * ROLL_SPEED;
      vy = Math.sin(this.rollAngle) * ROLL_SPEED;
    } else if (this.phase !== 'free') {
      vx *= 0.45;
      vy *= 0.45;
      if (this.phase === 'strike' && this.weapon.kind === 'melee') {
        vx += Math.cos(this.aim) * this.weapon.lunge;
        vy += Math.sin(this.aim) * this.weapon.lunge;
      }
    }
    if (this.phase === 'strike' && this.weapon.kind === 'melee') {
      this.arena.swing(this, { ...this.weapon, damage: this.blow, aim: this.aim }, this.struck);
    }
    this.drive(vx, vy, deltaMs);
    this.pose(length > 0);
  }

  private enter(phase: Phase, ms: number): void {
    this.phase = phase;
    this.phaseStart = this.arena.now;
    this.phaseEnd = this.arena.now + ms;
  }

  private advance(): void {
    const weapon = this.weapon;
    if (this.phase === 'windup') {
      this.enter('strike', weapon.strike);
      if (this.side === 'foe') this.arena.threatened(this);
      this.struck.clear();
      this.swingSide *= -1;
      if (weapon.kind === 'ranged') {
        this.arena.shoot(this, {
          texture: 'arrow', angle: this.aim, speed: weapon.shotSpeed,
          damage: this.blow, knockback: weapon.knockback,
        });
        this.arena.sfx('shoot');
      } else {
        this.arena.sfx('swing');
      }
    } else if (this.phase === 'strike') {
      this.enter('recovery', weapon.recovery * this.options.style.recovery);
    } else {
      this.enter('free', 0);
    }
  }

  private get progress(): number {
    return Math.min(1, (this.arena.now - this.phaseStart) / Math.max(1, this.phaseEnd - this.phaseStart));
  }

  private pose(walking: boolean): void {
    const now = this.arena.now;
    this.setFlipX(Math.cos(this.aim) < 0);
    if (this.phase === 'roll') this.angle = this.progress * 360 * (Math.cos(this.rollAngle) < 0 ? -1 : 1);
    else this.angle = walking ? Math.sin(now / 60) * 5 : 0;
    this.setAlpha(now < this.safeUntil && this.phase !== 'roll' && Math.floor(now / 70) % 2 ? 0.35 : this.options.alpha);

    let turn = 0;
    let distance = 4;
    const weapon = this.weapon;
    if (weapon.kind === 'melee' && weapon.arc > THRUST_ARC) {
      const half = weapon.arc / 2;
      if (this.phase === 'windup') turn = -half * this.progress;
      if (this.phase === 'strike') turn = -half + weapon.arc * this.progress;
      if (this.phase === 'recovery') turn = half * (1 - this.progress);
      turn *= this.swingSide * (this.phase === 'windup' ? -1 : 1);
      if (this.phase === 'strike') distance = 9;
    } else {
      if (this.phase === 'windup') distance = 4 - 5 * this.progress;
      if (this.phase === 'strike') distance = weapon.kind === 'melee' ? 15 : 2;
      if (this.phase === 'recovery') distance = 4 + (weapon.kind === 'melee' ? 11 : 0) * (1 - this.progress);
    }
    const angle = this.aim + turn;
    this.held
      .setVisible(this.phase !== 'roll')
      .setPosition(this.x + Math.cos(angle) * distance, this.y + 2 + Math.sin(angle) * distance)
      .setRotation(angle)
      .setDepth(this.depth + (Math.sin(angle) < -0.3 ? -0.5 : 0.5));
  }

  /** The pale smear behind a wide swing or a thrust. */
  drawTrail(g: Phaser.GameObjects.Graphics): void {
    const weapon = this.weapon;
    if (this.phase !== 'strike' || weapon.kind !== 'melee') return;
    if (weapon.arc > THRUST_ARC) {
      const from = this.aim - (weapon.arc / 2) * this.swingSide;
      const to = from + weapon.arc * this.progress * this.swingSide;
      g.lineStyle(5, 0xefe3c8, 0.55);
      g.beginPath();
      g.arc(this.x, this.y + 1, weapon.reach - 3, from, to, this.swingSide < 0);
      g.strokePath();
    } else {
      const cos = Math.cos(this.aim);
      const sin = Math.sin(this.aim);
      g.lineStyle(3, 0xefe3c8, 0.5);
      g.lineBetween(this.x + cos * 14, this.y + 2 + sin * 14, this.x + cos * weapon.reach, this.y + 2 + sin * weapon.reach);
    }
  }

  /** Shows where a ghost's coming attack will land. */
  drawWarning(g: Phaser.GameObjects.Graphics): void {
    if (this.phase !== 'windup') return;
    const { weapon, aim, progress } = this;
    const reach = weapon.kind === 'melee' ? weapon.reach + 6 : 150;
    const colour = this.options.texture === 'stranger' ? 0xd3a6ea : 0x9fe0dc;
    if (weapon.kind === 'melee' && weapon.arc > THRUST_ARC) {
      g.fillStyle(colour, 0.15 + 0.25 * progress);
      g.slice(this.x, this.y, reach * progress, aim - weapon.arc / 2, aim + weapon.arc / 2);
      g.fillPath();
    } else {
      g.lineStyle(weapon.kind === 'melee' ? 9 : 4, colour, 0.15 + 0.25 * progress);
      g.lineBetween(this.x, this.y, this.x + Math.cos(aim) * reach * progress, this.y + Math.sin(aim) * reach * progress);
    }
  }

  onHurt(): void {
    this.safeUntil = this.arena.now + this.options.style.safeAfterHit;
  }

  override destroy(fromScene?: boolean): void {
    this.held?.destroy();
    super.destroy(fromScene);
  }
}
