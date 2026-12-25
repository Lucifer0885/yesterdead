import { angleBetween } from './hit';

export type RollStyle = 'toward' | 'side' | 'away';

/** How someone fights, boiled down to what a ghost can copy. */
export interface Habits {
  /** Usual distance to the nearest enemy, in world pixels. */
  range: number;
  /** Attacks per second while fighting. */
  pace: number;
  /** Share of incoming attacks answered with a roll, 0 to 1. */
  dodge: number;
  /** Where rolls go, relative to the enemy. The three shares add up to 1. */
  rolls: Record<RollStyle, number>;
  /** 0 moves straight in and out, 1 only circles. */
  strafe: number;
}

/**
 * Watches the player fight. The totals start with a few moments of average
 * play, so a short run still gives a sensible ghost.
 */
export class HabitRecorder {
  private rangeSum = 45 * 4000;
  private rangeMs = 4000;
  private attacks = 4;
  private fightMs = 4000;
  private dodged = 1.2;
  private threats = 4;
  private rolls: Record<RollStyle, number> = { toward: 1, side: 1, away: 1 };
  private sideways = 1500;
  private moved = 3000;

  /** One frame near an enemy. The angles are in radians; `heading` is null when standing still. */
  fight(deltaMs: number, distance: number, toEnemy: number, heading: number | null): void {
    this.fightMs += deltaMs;
    this.rangeSum += distance * deltaMs;
    this.rangeMs += deltaMs;
    if (heading === null) return;
    this.moved += deltaMs;
    this.sideways += Math.abs(Math.sin(heading - toEnemy)) * deltaMs;
  }

  attack(): void {
    this.attacks++;
  }

  roll(heading: number, toEnemy: number): void {
    const turn = Math.abs(angleBetween(toEnemy, heading));
    this.rolls[turn < Math.PI / 4 ? 'toward' : turn > (Math.PI * 3) / 4 ? 'away' : 'side']++;
  }

  threat(dodged: boolean): void {
    this.threats++;
    if (dodged) this.dodged++;
  }

  /** The right distance depends on the weapon, so it is learned again. */
  changedWeapon(): void {
    this.rangeSum = 45 * 4000;
    this.rangeMs = 4000;
  }

  summary(): Habits {
    const total = this.rolls.toward + this.rolls.side + this.rolls.away;
    return {
      range: this.rangeSum / this.rangeMs,
      pace: (this.attacks * 1000) / this.fightMs,
      dodge: this.dodged / this.threats,
      rolls: {
        toward: this.rolls.toward / total,
        side: this.rolls.side / total,
        away: this.rolls.away / total,
      },
      strafe: this.sideways / this.moved,
    };
  }
}
