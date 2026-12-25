import type { Habits, RollStyle } from './habits';
import type { Intent } from './intent';

/** What a ghost can tell about the fight this frame. */
export interface GhostView {
  now: number;
  distance: number;
  /** Direction to the hero, and the way to walk when a wall is between. */
  toHero: number;
  path: number;
  sees: boolean;
  /** The hero has started an attack that could reach the ghost. */
  threatened: boolean;
  /** Time until that attack lands. */
  threatMs: number;
  canRoll: boolean;
  canAttack: boolean;
  blocked: boolean;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Turns recorded habits back into moves. */
export class GhostBrain {
  private wasThreatened = false;
  private rollAt: number | null = null;
  private nextAttackAt: number | null = null;
  private side: number;
  private nextTurnAt = 0;

  constructor(
    private readonly habits: Habits,
    private readonly reach: number,
    private readonly random: () => number = Math.random,
  ) {
    this.side = random() < 0.5 ? 1 : -1;
  }

  decide(view: GhostView): Intent {
    const intent: Intent = { moveX: 0, moveY: 0, aim: view.toHero, attack: false, roll: false };
    const go = (angle: number, amount = 1) => {
      intent.moveX += Math.cos(angle) * amount;
      intent.moveY += Math.sin(angle) * amount;
    };
    this.nextAttackAt ??= view.now + 700;

    // One decision per attack, made as often as the player used to dodge.
    if (view.threatened && !this.wasThreatened && this.random() < clamp(this.habits.dodge, 0.1, 0.75)) {
      this.rollAt = view.now + Math.min(140, view.threatMs * 0.6);
    }
    this.wasThreatened = view.threatened;
    if (this.rollAt !== null && view.now >= this.rollAt) {
      this.rollAt = null;
      if (view.canRoll) {
        go(view.toHero + this.rollTurn());
        intent.roll = true;
        return intent;
      }
    }

    if (!view.sees) {
      go(view.path);
      return intent;
    }

    if (view.now >= this.nextAttackAt) {
      if (view.distance > this.reach) {
        go(view.toHero);
      } else if (view.canAttack) {
        intent.attack = true;
        this.nextAttackAt = view.now + clamp(1000 / Math.max(0.1, this.habits.pace), 600, 1700) * (0.75 + this.random() * 0.5);
      }
      return intent;
    }

    // Between attacks: keep the player's usual distance and circle as they did.
    if (view.blocked || view.now >= this.nextTurnAt) {
      if (view.blocked || this.random() < 0.5) this.side *= -1;
      this.nextTurnAt = view.now + 700 + this.random() * 1400;
    }
    const range = clamp(this.habits.range, 30, 115);
    go(view.toHero, clamp((view.distance - range) / 18, -1, 1));
    go(view.toHero + (Math.PI / 2) * this.side, 0.2 + clamp(this.habits.strafe, 0, 1) * 0.8);
    return intent;
  }

  private rollTurn(): number {
    const { toward, side } = this.habits.rolls;
    const roll = this.random();
    const style: RollStyle = roll < toward ? 'toward' : roll < toward + side ? 'side' : 'away';
    if (style === 'toward') return 0;
    return style === 'away' ? Math.PI : (Math.PI / 2) * this.side;
  }
}
