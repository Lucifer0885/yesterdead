import type * as Phaser from 'phaser';
import type { Facing } from '../hero-art';
import { inSwing } from '../logic/hit';
import type { Intent } from '../logic/intent';
import { fits, GROWTH, type Growing, timesTaken, type UpgradeId } from '../logic/upgrades';
import { Actor, type Arena, type Side } from './actor';
import { type Arms, damageAt, WEAPONS, type Weapon } from './weapons';

type Phase = 'free' | 'windup' | 'strike' | 'recovery' | 'roll';

const WALK_SPEED = 94;
const ROLL_SPEED = 235;
const ROLL_MS = 250;
const THRUST_ARC = 0.8;
const FULL_CIRCLE = Math.PI * 2;
/** After a roll that slipped an attack, the next one is ready this soon after it ends. */
const REWARD_MS = 60;
const STRIDE_MS = 95;
const BREATH_MS = 560;
const ECHO_MS = 45;
/** A thrust this soon after a roll counts as straight out of it. */
const RUNNING_MS = 260;

/** Timing that differs between the player and a ghost. */
export interface FighterStyle {
  /** Share of normal walking speed. */
  speed: number;
  extraWindup: number;
  /** Aim locks this long before the blow lands. */
  commitMs: number;
  /** Multiplies the weapon's recovery. */
  recovery: number;
  /** From the start of one roll to the next. */
  rollCooldown: number;
  safeAfterHit: number;
}

export const PLAYER_STYLE: FighterStyle = {
  speed: 1, extraWindup: 0, commitMs: 0, recovery: 1, rollCooldown: 1500, safeAfterHit: 800,
};

export interface FighterOptions {
  texture: 'player' | 'ghost' | 'stranger';
  side: Side;
  name: string;
  maxHp: number;
  arms: Arms;
  upgrades: readonly UpgradeId[];
  style: FighterStyle;
  alpha: number;
}

/** A weapon-wielding, rolling character: the player, or a ghost of one. */
export class Fighter extends Actor {
  arms: Arms;
  upgrades: readonly UpgradeId[];
  aim = 0;
  /** Attacks started so far. */
  attacks = 0;
  private phase: Phase = 'free';
  private phaseStart = 0;
  private phaseEnd = 0;
  private rollAngle = 0;
  private rollReadyAt = 0;
  /** Each roll is given back once at most. */
  private rewarded = false;
  private strideMs = 0;
  private stride = 1;
  private nextEchoAt = 0;
  private swingSide = 1;
  private struck = new Set<Actor>();
  /** Blows struck so far, for the upgrades that count them. */
  private blows = 0;
  /** Set for the length of one attack. */
  private whirling = false;
  private running = false;
  private followUp = false;
  private skipRecovery = false;
  /** Riposte: earned by a roll, spent on the next blow. */
  private primed = false;
  private power = 1;
  /** Follow-through: what the swing after a killing blow is multiplied by. */
  private momentum = 1;
  private lastRollEnd = -Infinity;
  private flurryUntil = 0;
  private readonly held: Phaser.GameObjects.Image;

  constructor(
    arena: Arena & Phaser.Scene,
    x: number,
    y: number,
    private readonly options: FighterOptions,
  ) {
    super(arena, x, y, options.texture, options.side, options.name, options.maxHp, 5, 'front-idle0');
    this.arms = options.arms;
    this.upgrades = options.upgrades;
    this.held = arena.add.image(x, y, this.arms.id).setOrigin(0, 0.5);
  }

  /** The weapon as it is being used right now. */
  get weapon(): Weapon {
    const weapon: Weapon = WEAPONS[this.arms.id];
    if (weapon.kind === 'ranged') return weapon;
    if (this.whirling) return { ...weapon, arc: FULL_CIRCLE, reach: weapon.reach + 4, lunge: 0 };
    if (this.running) return { ...weapon, reach: weapon.reach + 6, lunge: weapon.lunge * 3.5 };
    return weapon;
  }

  has(id: UpgradeId): boolean {
    return this.upgrades.includes(id) && fits(id, this.arms.id);
  }

  /** What an upgrade does at the level this fighter has it, or null without it. */
  grown<K extends Growing>(id: K): (typeof GROWTH)[K][number] | null {
    if (!this.has(id)) return null;
    const levels: readonly (typeof GROWTH)[K][number][] = GROWTH[id];
    return levels[Math.min(timesTaken(this.upgrades, id), levels.length) - 1];
  }

  get rolling(): boolean {
    return this.phase === 'roll';
  }

  /** Swat: whether a shot at this offset is caught by the swing in progress. */
  swats(dx: number, dy: number): boolean {
    const { weapon } = this;
    return this.phase === 'strike' && weapon.kind === 'melee' && this.has('swat') &&
      inSwing(dx, dy, 5, this.aim, weapon.reach, Math.max(weapon.arc, 1));
  }

  /** An attack passed through this fighter's roll. */
  rolledThrough(): void {
    if (this.rewarded) return;
    // Good timing is what the roll is for, so it costs nothing.
    this.rewarded = true;
    this.rollReadyAt = this.phaseEnd + REWARD_MS;
    this.arena.sfx('dodge');
    this.flash(0xbff4ee, 90);
    if (this.primed || !this.has('riposte')) return;
    this.primed = true;
    this.held.setTint(0xf0b541);
  }

  /** This fighter just killed something. */
  onKill(): void {
    this.flurryUntil = Math.max(this.flurryUntil, this.arena.now + (this.grown('flurry') ?? 0));
    const follow = this.grown('follow');
    if (follow === null || this.phase !== 'strike') return;
    this.skipRecovery = true;
    this.momentum = follow;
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
    if (this.side === 'player') return damageAt(this.arms) * (1 + 0.15 * timesTaken(this.upgrades, 'edge')) * this.power;
    return this.arms.id === 'hammer' ? 2 : 1;
  }

  get msToRoll(): number {
    return Math.max(0, this.rollReadyAt - this.arena.now);
  }

  /** How far the roll has recovered: 0 just used, 1 ready. */
  get rollCharge(): number {
    const left = this.rollReadyAt - this.arena.now;
    return Math.min(1, Math.max(0, 1 - left / this.options.style.rollCooldown));
  }

  equip(arms: Arms): void {
    this.arms = arms;
    this.held.setTexture(arms.id);
    this.momentum = 1;
    this.settle();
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
      this.settle();
      this.enter('roll', ROLL_MS);
      this.rollReadyAt = now + this.options.style.rollCooldown;
      this.rewarded = false;
      this.safeUntil = Math.max(this.safeUntil, now + ROLL_MS);
      this.arena.sfx('roll');
    }
    if (this.phase !== 'free' && now >= this.phaseEnd) this.advance();
    if (this.phase === 'free' && intent.attack) {
      this.whirling = this.blows % (this.grown('whirl') ?? Infinity) === (this.grown('whirl') ?? 0) - 1;
      this.running = this.has('running') && now - this.lastRollEnd < RUNNING_MS;
      this.enter('windup', this.weapon.windup * this.haste + style.extraWindup);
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
    this.pose(length > 0 ? Math.sign(mx * Math.cos(this.aim) + my * Math.sin(this.aim)) || 1 : 0, deltaMs);
  }

  private get haste(): number {
    return this.arena.now < this.flurryUntil ? 0.5 : 1;
  }

  /** Forgets everything that was special about the last attack. */
  private settle(): void {
    this.whirling = this.running = this.followUp = this.skipRecovery = false;
    this.power = 1;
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
      this.blows++;
      this.power = (this.primed ? this.grown('riposte') ?? 2 : 1) * (this.running ? this.grown('running') ?? 2 : 1) *
        (this.followUp ? this.grown('second') ?? 1 : 1) * this.momentum;
      this.momentum = 1;
      if (this.primed) {
        this.primed = false;
        this.held.clearTint();
      }
      if (weapon.kind === 'ranged') {
        this.loose(weapon.shotSpeed, weapon.knockback);
        this.arena.sfx('bow');
      } else {
        const wind = this.grown('windblade');
        if (wind && this.blows % wind.every === 0) {
          this.arena.shoot(this, {
            texture: 'wind', angle: this.aim, speed: 210, damage: this.softer(wind.share), knockback: 90, lifeMs: 430, through: true,
          });
        }
        this.arena.sfx(this.arms.id === 'hammer' ? 'slam' : weapon.arc > THRUST_ARC ? 'swing' : 'thrust');
      }
    } else if (this.phase === 'strike') {
      const shock = this.grown('shockwave');
      if (shock) {
        this.arena.blast(this, shock.radius, this.softer(shock.share), 220, this.struck);
        this.arena.shake(0.006);
      }
      if (this.has('second') && !this.followUp) {
        // A ghost's follow-up is slower, so it can be read.
        this.followUp = true;
        this.running = false;
        this.enter('windup', this.side === 'foe' ? 240 : 50);
      } else if (this.skipRecovery) {
        this.settle();
        this.enter('free', 0);
      } else {
        this.enter('recovery', weapon.recovery * this.options.style.recovery * this.haste);
      }
    } else {
      if (this.phase === 'roll') this.lastRollEnd = this.arena.now;
      this.settle();
      this.enter('free', 0);
    }
  }

  /** Part of a blow, though against the hero nothing does less than a heart. */
  private softer(share: number): number {
    return this.side === 'player' ? this.blow * share : 1;
  }

  private loose(speed: number, knockback: number): void {
    const { arrows, share } = this.grown('twin') ?? { arrows: 1, share: 1 };
    const gain = this.grown('through');
    for (let i = 0; i < arrows; i++) {
      this.arena.shoot(this, {
        texture: 'arrow', angle: this.aim + (i - (arrows - 1) / 2) * 0.08, speed, damage: arrows > 1 ? this.softer(share) : this.blow, knockback,
        bounces: this.grown('ricochet') ?? 0, through: gain !== null, gain: gain ?? 1,
      });
    }
  }

  private get progress(): number {
    return Math.min(1, (this.arena.now - this.phaseStart) / Math.max(1, this.phaseEnd - this.phaseStart));
  }

  /** Leaves fading copies behind a roll. */
  private echo(): void {
    const { arena } = this;
    if (arena.now < this.nextEchoAt) return;
    this.nextEchoAt = arena.now + ECHO_MS;
    const copy = arena.add.image(this.x, this.y, this.options.texture, 'roll').setRotation(this.rotation).setFlipX(this.flipX).setAlpha(0.35).setDepth(this.depth - 1);
    arena.tweens.add({ targets: copy, alpha: 0, duration: 200, onComplete: () => copy.destroy() });
  }

  /** `walking` is 0 when still, 1 forwards and -1 when backing away from where it looks. */
  private pose(walking: number, deltaMs: number): void {
    const now = this.arena.now;
    const up = Math.sin(this.aim);
    const left = Math.cos(this.aim) < 0;
    if (this.phase === 'roll') {
      const back = Math.cos(this.rollAngle) < 0;
      this.setFrame('roll').setFlipX(back);
      this.angle = this.progress * 360 * (back ? -1 : 1);
      this.echo();
    } else {
      const facing: Facing = up > 0.6 ? 'front' : up < -0.6 ? 'back' : 'side';
      this.setFlipX(facing === 'side' && left);
      if (walking) {
        this.strideMs += deltaMs * walking * this.options.style.speed;
        const stride = ((Math.floor(this.strideMs / STRIDE_MS) % 4) + 4) % 4;
        // Feet land on the even frames.
        if (stride !== this.stride && stride % 2 === 0 && this.side === 'player') this.arena.sfx('step');
        this.stride = stride;
        this.setFrame(`${facing}-walk${stride}`);
      } else {
        this.setFrame(`${facing}-idle${Math.floor(now / BREATH_MS) % 2}`);
      }
      // Leans back to swing, and into the blow.
      const lean = this.phase === 'windup' ? -7 * this.progress : this.phase === 'strike' ? 9 : 0;
      this.angle = left ? -lean : lean;
    }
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
      .setPosition(this.x + Math.cos(angle) * distance, this.y + 3 + Math.sin(angle) * distance)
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

  /** A small bar at the hero's feet while the roll comes back, so there is no need to look away. */
  drawRecharge(g: Phaser.GameObjects.Graphics): void {
    if (this.phase === 'roll' || this.rollCharge === 1) return;
    g.fillStyle(0x0e0918, 0.7);
    g.fillRect(this.x - 7, this.y + 13, 14, 3);
    g.fillStyle(0xf0b541, 0.9);
    g.fillRect(this.x - 6, this.y + 14, 12 * this.rollCharge, 1);
  }

  /** Falls in a heap. */
  collapse(): void {
    this.setVelocity(0, 0).setFrame('fallen').setAngle(0);
    this.held.setVisible(false);
  }

  /** Shows where a ghost's coming attack will land. */
  drawWarning(g: Phaser.GameObjects.Graphics): void {
    if (this.phase !== 'windup') return;
    const { weapon, aim, progress } = this;
    const reach = weapon.kind === 'melee' ? weapon.reach + 6 : 150;
    const colour = this.options.texture === 'stranger' ? 0xd3a6ea : 0x9fe0dc;
    const shock = this.grown('shockwave');
    if (shock) {
      g.fillStyle(colour, 0.08 + 0.14 * progress);
      g.fillCircle(this.x, this.y, shock.radius * progress);
    }
    if (this.whirling) {
      g.fillStyle(colour, 0.15 + 0.25 * progress);
      g.fillCircle(this.x, this.y, reach * progress);
    } else if (weapon.kind === 'melee' && weapon.arc > THRUST_ARC) {
      g.fillStyle(colour, 0.15 + 0.25 * progress);
      g.slice(this.x, this.y, reach * progress, aim - weapon.arc / 2, aim + weapon.arc / 2);
      g.fillPath();
    } else {
      g.lineStyle(weapon.kind === 'melee' ? 9 : 4, colour, 0.15 + 0.25 * progress);
      g.lineBetween(this.x, this.y, this.x + Math.cos(aim) * reach * progress, this.y + Math.sin(aim) * reach * progress);
    }
  }

  daze(ms: number): void {
    if (this.phase === 'roll') return;
    this.settle();
    this.enter('recovery', ms);
  }

  onHurt(): void {
    this.safeUntil = this.arena.now + this.options.style.safeAfterHit;
  }

  override destroy(fromScene?: boolean): void {
    this.held?.destroy();
    super.destroy(fromScene);
  }
}
