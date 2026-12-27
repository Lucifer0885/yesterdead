import { distanceField, Grid, type Point } from './grid';
import { Rng } from './rng';

export interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What makes one place's rooms different from another's. */
export interface Layout {
  /** Smallest and largest size, in tiles. */
  roomWidth: [number, number];
  roomHeight: [number, number];
  /** Chance of a pillar at each spot of a regular pattern. */
  pillars: number;
  /** How uneven the room edges are, 0 to 1. */
  ragged: number;
}

export interface Dungeon {
  grid: Grid;
  rooms: Room[];
  /** Index of the room the player starts in, and of the one with the stairs. */
  startRoom: number;
  exitRoom: number;
}

const SIZE = 52;
const MIN_ROOMS = 6;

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

function placeRooms(rng: Rng, layout: Layout): Room[] {
  const rooms: Room[] = [];
  const wanted = rng.int(7, 9);
  for (let attempt = 0; attempt < 400 && rooms.length < wanted; attempt++) {
    const w = rng.int(...layout.roomWidth);
    const h = rng.int(...layout.roomHeight);
    const room = { x: rng.int(2, SIZE - w - 3), y: rng.int(2, SIZE - h - 3), w, h };
    if (!rooms.some((other) => overlaps(room, other))) rooms.push(room);
  }
  return rooms;
}

/** Eats into the walls around a room. This only ever adds space, so nothing gets cut off. */
function roughenEdges(grid: Grid, room: Room, ragged: number, rng: Rng): void {
  const nibble = (x: number, y: number, dx: number, dy: number) => {
    for (let depth = 1; depth <= 2 && rng.chance(ragged); depth++) grid.carve(x + dx * depth, y + dy * depth);
  };
  for (let x = room.x; x < room.x + room.w; x++) {
    nibble(x, room.y, 0, -1);
    nibble(x, room.y + room.h - 1, 0, 1);
  }
  for (let y = room.y; y < room.y + room.h; y++) {
    nibble(room.x, y, -1, 0);
    nibble(room.x + room.w - 1, y, 1, 0);
  }
}

function addPillars(grid: Grid, room: Room, chance: number, rng: Rng): void {
  const middle = centre(room);
  for (let y = room.y + 2; y < room.y + room.h - 2; y += 3) {
    for (let x = room.x + 2; x < room.x + room.w - 2; x += 3) {
      // The centre is kept clear for stairs, loot and ghosts.
      if (Math.abs(x - middle.x) < 2 && Math.abs(y - middle.y) < 2) continue;
      // Open all around, so a pillar can never block a way through.
      let free = true;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) free &&= grid.isOpen(x + ox, y + oy);
      if (free && rng.chance(chance)) grid.fill(x, y);
    }
  }
}

/** A boss needs at least this much floor, in tiles. */
export const ARENA = { w: 12, h: 10 };

/** With `arena` set, the room with the stairs is big, square and empty. */
export function generateDungeon(rng: Rng, layout: Layout, arena = false): Dungeon {
  for (;;) {
    const dungeon = tryDungeon(rng, layout, arena);
    const exit = dungeon.rooms[dungeon.exitRoom];
    if (!arena || (exit.w >= ARENA.w && exit.h >= ARENA.h)) return dungeon;
  }
}

/** The open tiles right outside a room: its doorways. */
export function doorways(grid: Grid, room: Room): Point[] {
  const tiles: Point[] = [];
  for (let y = room.y - 1; y <= room.y + room.h; y++) {
    for (let x = room.x - 1; x <= room.x + room.w; x++) {
      const outside = x < room.x || y < room.y || x === room.x + room.w || y === room.y + room.h;
      if (outside && grid.isOpen(x, y)) tiles.push({ x, y });
    }
  }
  return tiles;
}

function tryDungeon(rng: Rng, layout: Layout, arena: boolean): Dungeon {
  const grid = new Grid(SIZE, SIZE);
  // Big rooms sometimes land so that few others fit. Then the floor starts over.
  let rooms = placeRooms(rng, layout);
  while (rooms.length < MIN_ROOMS) rooms = placeRooms(rng, layout);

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
  rooms.forEach((room, index) => {
    if (arena && index === exitRoom) return;
    roughenEdges(grid, room, layout.ragged, rng);
    addPillars(grid, room, layout.pillars, rng);
  });
  return { grid, rooms, startRoom, exitRoom };
}
