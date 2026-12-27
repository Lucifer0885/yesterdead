import { describe, expect, it } from 'vitest';
import { ARENA, centre, doorways, generateDungeon } from '../src/logic/dungeon';
import { bossHp, BOSSES, ROSTERS } from '../src/logic/foes';
import { distanceField } from '../src/logic/grid';
import { crackAngles, type LakeMove, nextMove, onCrack, stageOf } from '../src/logic/lake';
import { Rng } from '../src/logic/rng';
import { ENDING_PLACE } from '../src/story';
import { THEMES } from '../src/themes';

describe('the lake', () => {
  it('waits at the end of the last place and never walks around in it', () => {
    expect(Object.keys(BOSSES)).toEqual([ENDING_PLACE]);
    for (const roster of Object.values(ROSTERS)) expect(Object.keys(roster)).not.toContain('lake');
    expect(bossHp('lake', 1)).toBeGreaterThan(bossHp('lake', 0));
  });

  it('gets a big empty room whose doorways can be shut, over many seeds', () => {
    const { layout } = THEMES.find(({ id }) => id === ENDING_PLACE)!;
    for (let seed = 0; seed < 300; seed++) {
      const { grid, rooms, startRoom, exitRoom } = generateDungeon(new Rng(seed), layout, true);
      const room = rooms[exitRoom];
      expect(room.w >= ARENA.w && room.h >= ARENA.h, `seed ${seed}`).toBe(true);
      for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) expect(grid.isOpen(x, y)).toBe(true);
      const reach = () => distanceField(grid, centre(rooms[startRoom]))[centre(room).y * grid.width + centre(room).x];
      const before = reach();
      expect(before, `seed ${seed}`).toBeGreaterThan(0);
      const doors = doorways(grid, room);
      doors.forEach(({ x, y }) => grid.fill(x, y));
      expect(reach(), `seed ${seed}`).toBe(-1);
      doors.forEach(({ x, y }) => grid.carve(x, y));
      expect(reach(), `seed ${seed}`).toBe(before);
    }
  });

  it('changes at a third and two thirds of its health', () => {
    expect([90, 61, 60, 31, 30, 1, 0].map((hp) => stageOf(hp, 90))).toEqual([0, 0, 1, 1, 2, 2, 2]);
  });

  it('never repeats a move, and only pulls once it is hurt', () => {
    const rng = new Rng(3);
    for (const stage of [0, 1, 2]) {
      const seen = new Set<LakeMove>();
      let last: LakeMove | null = null;
      for (let i = 0; i < 400; i++) {
        const move = nextMove(last, i % 2 ? 20 : 120, stage, rng);
        expect(move).not.toBe(last);
        seen.add(move);
        last = move;
      }
      expect([...seen].sort()).toEqual(stage === 0 ? ['break', 'crack', 'slap'] : ['break', 'crack', 'pull', 'slap']);
    }
  });

  it('cracks towards you, with room to stand between the lines', () => {
    const angles = crackAngles(0.4, 8);
    const at = (angle: number, distance: number) =>
      angles.some((crack) => onCrack(Math.cos(angle) * distance, Math.sin(angle) * distance, crack, 240, 9));
    expect(at(0.4, 100)).toBe(true);
    expect(at(0.4 + Math.PI / 8, 50)).toBe(false);
    expect(at(0.4, 260)).toBe(false);
  });
});
