import type * as Phaser from 'phaser';
import { Actor, type Arena, type Side } from './actor';
import { WEAPONS, type Weapon, type WeaponId } from './weapons';

/** What a fighter wants to do this frame, from the keyboard or from an AI. */
export interface Intent {
  moveX: number;
  moveY: number;
  aim: number;
  attack: boolean;
  roll: boolean;
}

type Phase = 'free' | 'windup' | 'strike' | 'recovery' | 'roll';

const WALK_SPEED = 94;
const ROLL_SPEED = 235;
const ROLL_MS = 250;
const ROLL_COOLDOWN_MS = 520;
const HURT_SAFE_MS = 800;
const THRUST_ARC = 0.8;

/** A weapon-wielding, rolling character. Ghosts will use this class too. */
export class Fighter extends Actor {
  weaponId: WeaponId;
  aim = 0;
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
    side: Side,
    name: string,
    maxHp: number,
    weaponId: WeaponId,
  ) {
    super(arena, x, y, 'player', side, name, maxHp, 5);
    this.weaponId = weaponId;
    this.held = arena.add.image(x, y, weaponId).setOrigin(0, 0.5);
  }

  get weapon(): Weapon {
    return WEAPONS[this.weaponId];
  }

  get canRoll(): boolean {
    return this.phase !== 'roll' && this.arena.now >= this.rollReadyAt;
  }

  equip(id: WeaponId): void {
    this.weaponId = id;
    this.held.setTexture(id);
    this.enter('free', 0);
  }

  act(intent: Intent, deltaMs: number): void {
    const now = this.arena.now;
    const length = Math.hypot(intent.moveX, intent.moveY);
    const mx = length > 0 ? intent.moveX / length : 0;
    const my = length > 0 ? intent.moveY / length : 0;

    // A roll cuts an attack short, so dodging is always an option.
    if (intent.roll && this.canRoll) {
      this.rollAngle = length > 0 ? Math.atan2(my, mx) : intent.aim;
      this.enter('roll', ROLL_MS);
      this.rollReadyAt = now + ROLL_COOLDOWN_MS;
      this.safeUntil = Math.max(this.safeUntil, now + ROLL_MS);
      this.arena.sfx('roll');
    }
    if (this.phase !== 'free' && now >= this.phaseEnd) this.advance();
    if (this.phase === 'free' && intent.attack) this.enter('windup', this.weapon.windup);
    // Aim locks once the blow is on its way.
    if (this.phase === 'free' || this.phase === 'windup') this.aim = intent.aim;

    let vx = mx * WALK_SPEED;
    let vy = my * WALK_SPEED;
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
      this.arena.swing(this, { ...this.weapon, aim: this.aim }, this.struck);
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
      this.struck.clear();
      this.swingSide *= -1;
      if (weapon.kind === 'ranged') {
        this.arena.shoot(this, {
          texture: 'arrow', angle: this.aim, speed: weapon.shotSpeed,
          damage: weapon.damage, knockback: weapon.knockback,
        });
        this.arena.sfx('shoot');
      } else {
        this.arena.sfx('swing');
      }
    } else if (this.phase === 'strike') {
      this.enter('recovery', weapon.recovery);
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
    this.setAlpha(now < this.safeUntil && this.phase !== 'roll' && Math.floor(now / 70) % 2 ? 0.35 : 1);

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

  onHurt(): void {
    this.safeUntil = this.arena.now + HURT_SAFE_MS;
  }

  override destroy(fromScene?: boolean): void {
    this.held?.destroy();
    super.destroy(fromScene);
  }
}
