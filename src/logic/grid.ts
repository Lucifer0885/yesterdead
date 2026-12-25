export interface Point {
  x: number;
  y: number;
}

/** Walkable map. Anything outside the bounds counts as wall. */
export class Grid {
  readonly width: number;
  readonly height: number;
  private readonly open: Uint8Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.open = new Uint8Array(width * height);
  }

  isOpen(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height && this.open[y * this.width + x] === 1;
  }

  carve(x: number, y: number): void {
    // The outer ring always stays wall.
    if (x < 1 || y < 1 || x >= this.width - 1 || y >= this.height - 1) return;
    this.open[y * this.width + x] = 1;
  }

  fill(x: number, y: number): void {
    this.open[y * this.width + x] = 0;
  }
}

const NEIGHBOURS = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
] as const;

/** A diagonal step is only allowed when both tiles beside it are open. */
function canStep(grid: Grid, x: number, y: number, dx: number, dy: number): boolean {
  return grid.isOpen(x + dx, y + dy) && grid.isOpen(x + dx, y) && grid.isOpen(x, y + dy);
}

/** Steps from every reachable tile to the target; -1 where there is no path. */
export function distanceField(grid: Grid, target: Point): Int16Array {
  const field = new Int16Array(grid.width * grid.height).fill(-1);
  if (!grid.isOpen(target.x, target.y)) return field;
  const queue: Point[] = [target];
  field[target.y * grid.width + target.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const { x, y } = queue[head];
    const distance = field[y * grid.width + x];
    for (const [dx, dy] of NEIGHBOURS) {
      if (!canStep(grid, x, y, dx, dy)) continue;
      const index = (y + dy) * grid.width + x + dx;
      if (field[index] !== -1) continue;
      field[index] = distance + 1;
      queue.push({ x: x + dx, y: y + dy });
    }
  }
  return field;
}

/** The neighbouring tile that is closer to the field's target, if any. */
export function nextStep(grid: Grid, field: Int16Array, from: Point): Point | null {
  let best: Point | null = null;
  let bestDistance = field[from.y * grid.width + from.x] ?? -1;
  if (bestDistance <= 0) return null;
  for (const [dx, dy] of NEIGHBOURS) {
    if (!canStep(grid, from.x, from.y, dx, dy)) continue;
    const distance = field[(from.y + dy) * grid.width + from.x + dx];
    if (distance >= 0 && distance < bestDistance) {
      bestDistance = distance;
      best = { x: from.x + dx, y: from.y + dy };
    }
  }
  return best;
}

/** True when no wall lies on the line between two world positions. */
export function lineOfSight(grid: Grid, tile: number, ax: number, ay: number, bx: number, by: number): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (tile / 4)));
  for (let i = 0; i <= steps; i++) {
    const x = ax + ((bx - ax) * i) / steps;
    const y = ay + ((by - ay) * i) / steps;
    if (!grid.isOpen(Math.floor(x / tile), Math.floor(y / tile))) return false;
  }
  return true;
}
