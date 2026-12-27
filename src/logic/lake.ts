/** How the boss of the Winter Hall decides and what its cracks touch. Pure rules: the fight is in entities/foes/lake.ts. */
import type { Rng } from './rng';

/** slap: up close. break: the floor gives way under you. crack: ice shoots out in lines. pull: draws you in, then bursts. */
export type LakeMove = 'slap' | 'break' | 'crack' | 'pull';

const SLAP_RANGE = 40;

/** 0, 1 or 2: it changes when a third and two thirds of its health are gone. */
export const stageOf = (hp: number, maxHp: number): number => Math.min(2, Math.max(0, 3 - Math.ceil((hp / maxHp) * 3)));

/** Never the same move twice in a row, so standing in one spot never works for long. */
export function nextMove(last: LakeMove | null, distance: number, stage: number, rng: Pick<Rng, 'chance' | 'pick'>): LakeMove {
  if (distance < SLAP_RANGE && last !== 'slap' && rng.chance(0.6)) return 'slap';
  const far: LakeMove[] = stage > 0 ? ['break', 'crack', 'pull'] : ['break', 'crack'];
  return rng.pick(far.filter((move) => move !== last));
}

/** Evenly spread directions, one of them straight along the aim. */
export const crackAngles = (aim: number, count: number): number[] =>
  Array.from({ length: count }, (_, i) => aim + (i * Math.PI * 2) / count);

/** Whether something at this offset touches a crack running out from the middle. */
export function onCrack(dx: number, dy: number, angle: number, length: number, width: number): boolean {
  const along = dx * Math.cos(angle) + dy * Math.sin(angle);
  const across = Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle));
  return along > 0 && along < length && across < width;
}
