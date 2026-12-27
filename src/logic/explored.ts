import type { Room } from './dungeon';
import { type Grid, lineOfSight, type Point } from './grid';

/** How far you see, in tiles. About as far as the lantern reaches. */
const SIGHT = 9;

/** The part of a floor the player has seen. */
export class Explored {
  private readonly seen: Uint8Array;

  constructor(private readonly grid: Grid, private readonly rooms: Room[]) {
    this.seen = new Uint8Array(grid.width * grid.height);
  }

  has(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.grid.width && y < this.grid.height && this.seen[y * this.grid.width + x] === 1;
  }

  /** Takes in what is visible from a tile, and all of the room it is in. Returns the open tiles that are new. */
  look(from: Point): Point[] {
    const { grid } = this;
    const found: Point[] = [];
    const see = (x: number, y: number) => {
      if (!grid.isOpen(x, y) || this.has(x, y)) return;
      this.seen[y * grid.width + x] = 1;
      found.push({ x, y });
    };
    for (const { x, y, w, h } of this.rooms) {
      if (from.x < x || from.y < y || from.x >= x + w || from.y >= y + h) continue;
      for (let oy = 0; oy < h; oy++) for (let ox = 0; ox < w; ox++) see(x + ox, y + oy);
    }
    for (let y = from.y - SIGHT; y <= from.y + SIGHT; y++) {
      for (let x = from.x - SIGHT; x <= from.x + SIGHT; x++) {
        if (this.has(x, y) || Math.hypot(x - from.x, y - from.y) > SIGHT) continue;
        if (lineOfSight(grid, 1, from.x + 0.5, from.y + 0.5, x + 0.5, y + 0.5)) see(x, y);
      }
    }
    return found;
  }
}
