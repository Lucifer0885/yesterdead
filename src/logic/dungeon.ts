import { distanceField, Grid, type Point } from './grid';
import { Rng } from './rng';

export interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Dungeon {
  grid: Grid;
  rooms: Room[];
  /** Index of the room the player starts in, and of the one with the stairs. */
  startRoom: number;
  exitRoom: number;
}

const SIZE = 52;

export function centre(room: Room): Point {
  return { x: room.x + Math.floor(room.w / 2), y: room.y + Math.floor(room.h / 2) };
}

function overlaps(a: Room, b: Room): boolean {
  const gap = 3;
  return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
}

function carveCorridor(grid: Grid, from: Point, to: Point, horizontalFirst: boolean): void {
  const corner = horizontalFirst ? { x: to.x, y: from.y } : { x: from.x, y: to.y };
  for (const [a, b] of [[from, corner], [corner, to]]) {
    for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) {
      for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) {
        // Three wide, so there is room to dodge.
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) grid.carve(x + ox, y + oy);
      }
    }
  }
}

export function generateDungeon(rng: Rng): Dungeon {
  const grid = new Grid(SIZE, SIZE);
  const rooms: Room[] = [];
  const wanted = rng.int(7, 9);
  for (let attempt = 0; attempt < 400 && rooms.length < wanted; attempt++) {
    const w = rng.int(8, 13);
    const h = rng.int(7, 11);
    const room = { x: rng.int(2, SIZE - w - 3), y: rng.int(2, SIZE - h - 3), w, h };
    if (!rooms.some((other) => overlaps(room, other))) rooms.push(room);
  }

  for (const room of rooms) {
    for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) grid.carve(x, y);
  }

  // Join each room to the nearest one already joined, so everything is reachable.
  const joined = [0];
  const waiting = new Set(rooms.keys());
  waiting.delete(0);
  while (waiting.size > 0) {
    let best = { from: 0, to: -1, distance: Infinity };
    for (const from of joined) {
      for (const to of waiting) {
        const a = centre(rooms[from]);
        const b = centre(rooms[to]);
        const distance = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
        if (distance < best.distance) best = { from, to, distance };
      }
    }
    carveCorridor(grid, centre(rooms[best.from]), centre(rooms[best.to]), rng.chance(0.5));
    joined.push(best.to);
    waiting.delete(best.to);
  }
  // One extra link makes a loop, which gives an escape route.
  carveCorridor(grid, centre(rooms[0]), centre(rooms[rooms.length - 1]), rng.chance(0.5));

  const startRoom = 0;
  const start = centre(rooms[startRoom]);
  const field = distanceField(grid, start);
  let exitRoom = startRoom;
  let furthest = -1;
  rooms.forEach((room, index) => {
    const at = centre(room);
    const distance = field[at.y * SIZE + at.x];
    if (distance > furthest) {
      furthest = distance;
      exitRoom = index;
    }
  });
  return { grid, rooms, startRoom, exitRoom };
}
