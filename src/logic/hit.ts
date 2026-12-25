/** Smallest signed turn from one angle to another, in radians. */
export function angleBetween(from: number, to: number): number {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

/** Whether a round target is touched by a swing of the given reach and arc. */
export function inSwing(
  dx: number,
  dy: number,
  targetRadius: number,
  aim: number,
  reach: number,
  arc: number,
): boolean {
  const distance = Math.hypot(dx, dy);
  if (distance > reach + targetRadius) return false;
  if (distance <= targetRadius) return true;
  // The target's width counts too, so grazing its edge is a hit.
  const slack = Math.asin(Math.min(1, targetRadius / distance));
  return Math.abs(angleBetween(aim, Math.atan2(dy, dx))) <= arc / 2 + slack;
}
