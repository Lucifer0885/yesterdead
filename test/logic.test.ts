import { describe, expect, it } from 'vitest';
import { centre, generateDungeon } from '../src/logic/dungeon';
import { Explored } from '../src/logic/explored';
import { distanceField, Grid, lineOfSight, nextStep } from '../src/logic/grid';
import { angleBetween, inSwing } from '../src/logic/hit';
import { Rng } from '../src/logic/rng';
import { THEMES } from '../src/themes';

describe('dungeon', () => {
  it.each(THEMES)('connects everything in $name, over many seeds', ({ layout }) => {
    for (let seed = 0; seed < 300; seed++) {
      const { grid, rooms, startRoom, exitRoom } = generateDungeon(new Rng(seed), layout);
      expect(rooms.length, `seed ${seed}`).toBeGreaterThanOrEqual(11);
      expect(exitRoom, `seed ${seed}`).not.toBe(startRoom);
      expect(rooms.every((room) => grid.isOpen(centre(room).x, centre(room).y)), `seed ${seed}`).toBe(true);
      const field = distanceField(grid, centre(rooms[startRoom]));
      let cutOff = 0;
      field.forEach((distance, index) => {
        if (distance < 0 && grid.isOpen(index % grid.width, Math.floor(index / grid.width))) cutOff++;
      });
      expect(cutOff, `seed ${seed}`).toBe(0);
    }
  });

  it('is the same for the same seed', () => {
    const { layout } = THEMES[2];
    expect(generateDungeon(new Rng(7), layout)).toEqual(generateDungeon(new Rng(7), layout));
    expect(generateDungeon(new Rng(7), layout)).not.toEqual(generateDungeon(new Rng(8), layout));
  });
});

describe('the map', () => {
  // Two rooms side by side, and a corridor from the first to the second.
  const rooms = [{ x: 1, y: 1, w: 8, h: 6 }, { x: 20, y: 1, w: 8, h: 6 }];
  const grid = new Grid(30, 9);
  for (const { x, y, w, h } of rooms) for (let oy = 0; oy < h; oy++) for (let ox = 0; ox < w; ox++) grid.carve(x + ox, y + oy);
  for (let x = 9; x < 20; x++) grid.carve(x, 3);

  it('shows the room you are in, but not the next one', () => {
    const explored = new Explored(grid, rooms);
    expect(explored.look({ x: 2, y: 5 }).length).toBeGreaterThanOrEqual(48);
    expect(explored.has(8, 1)).toBe(true);
    expect(explored.has(24, 3)).toBe(false);
    expect(explored.has(0, 0)).toBe(false);
  });

  it('remembers, and reports each tile once', () => {
    const explored = new Explored(grid, rooms);
    explored.look({ x: 2, y: 5 });
    expect(explored.look({ x: 2, y: 5 })).toEqual([]);
    explored.look({ x: 24, y: 3 });
    expect(explored.has(1, 1)).toBe(true);
    expect(explored.has(27, 6)).toBe(true);
  });
});

describe('grid', () => {
  // A wall with one gap at the bottom.
  const grid = new Grid(9, 9);
  for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) if (x !== 4 || y === 7) grid.carve(x, y);

  it('walks around a wall to the target', () => {
    const field = distanceField(grid, { x: 6, y: 2 });
    let at = { x: 2, y: 2 };
    let steps = 0;
    for (let next = nextStep(grid, field, at); next; next = nextStep(grid, field, at)) {
      at = next;
      steps++;
    }
    expect(at).toEqual({ x: 6, y: 2 });
    expect(steps).toBe(field[2 * 9 + 2]);
  });

  it('blocks sight through walls only', () => {
    expect(lineOfSight(grid, 16, 40, 40, 104, 40)).toBe(false);
    expect(lineOfSight(grid, 16, 40, 120, 104, 120)).toBe(true);
  });
});

describe('swing', () => {
  it('takes the short way around', () => {
    expect(angleBetween(3, -3)).toBeCloseTo(Math.PI * 2 - 6);
  });

  it('hits in front, not behind or out of reach', () => {
    const arc = Math.PI / 2;
    expect(inSwing(20, 0, 5, 0, 24, arc)).toBe(true);
    expect(inSwing(-20, 0, 5, 0, 24, arc)).toBe(false);
    expect(inSwing(40, 0, 5, 0, 24, arc)).toBe(false);
    expect(inSwing(-20, 1, 5, Math.PI, 24, arc)).toBe(true);
  });
});
