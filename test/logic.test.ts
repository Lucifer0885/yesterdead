import { describe, expect, it } from 'vitest';
import { centre, generateDungeon } from '../src/logic/dungeon';
import { distanceField, Grid, lineOfSight, nextStep } from '../src/logic/grid';
import { angleBetween, inSwing } from '../src/logic/hit';
import { Rng } from '../src/logic/rng';
import { THEMES } from '../src/themes';

describe('dungeon', () => {
  it.each(THEMES)('connects everything in $name, over many seeds', ({ layout }) => {
    for (let seed = 0; seed < 300; seed++) {
      const { grid, rooms, startRoom, exitRoom } = generateDungeon(new Rng(seed), layout);
      expect(rooms.length, `seed ${seed}`).toBeGreaterThanOrEqual(6);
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
