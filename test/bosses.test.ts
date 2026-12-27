import { describe, expect, it } from 'vitest';
import { centre, doorways, generateDungeon } from '../src/logic/dungeon';
import { BOSSES, crowd, FOE_KINDS, HEAVY_LAP, lapOf, ROSTERS, statsOf, statsOn } from '../src/logic/foes';
import { distanceField } from '../src/logic/grid';
import { crackAngles, type LakeMove, nextMove, onCrack, stageOf } from '../src/logic/lake';
import { Rng } from '../src/logic/rng';
import { FOE_SPRITES, KEEPSAKE_SPRITES } from '../src/foe-art';
import { isKeepsake, UPGRADE_IDS } from '../src/logic/upgrades';
import { bossWordsFor } from '../src/story';
import { THEMES } from '../src/themes';

describe('bosses', () => {
  it('has one of its own at the end of every place, and never among the others', () => {
    const kinds = THEMES.map(({ id }) => BOSSES[id].kind);
    expect(new Set(kinds).size).toBe(THEMES.length);
    for (const { id } of THEMES) {
      const { kind } = BOSSES[id];
      for (const roster of Object.values(ROSTERS)) expect(Object.keys(roster)).not.toContain(kind);
      expect(statsOf(kind).boss && statsOf(kind).story && statsOf(kind).hint, kind).toBeTruthy();
      expect(FOE_SPRITES[kind], kind).toBeDefined();
      expect(bossWordsFor(id).shut, id).not.toBe('');
    }
  });

  it('gets harder all the way down, and more so each time the days start over', () => {
    expect([1, 5, 6, 10, 11].map(lapOf)).toEqual([0, 0, 1, 1, HEAVY_LAP]);
    const boss = (floor: number) => statsOn(BOSSES[THEMES[(floor - 1) % THEMES.length].id].kind, floor).hp;
    for (let floor = 2; floor <= 25; floor++) expect(boss(floor), `floor ${floor}`).toBeGreaterThan(boss(floor - 1));
    for (const kind of FOE_KINDS.filter((other) => !statsOf(other).boss)) {
      expect(statsOn(kind, 1)).toEqual(statsOf(kind));
      const [first, second] = [statsOn(kind, 5), statsOn(kind, 6)];
      expect(second.hp, kind).toBeGreaterThan(first.hp);
      expect(second.speed, kind).toBeGreaterThan(first.speed);
      // Still long enough to react to.
      expect(statsOn(kind, 99).windup, kind).toBeGreaterThanOrEqual(250);
    }
    const low = { int: (from: number) => from };
    expect(crowd(6, 100, low)).toBeGreaterThan(crowd(5, 100, low) + 1);
    expect(crowd(99, 100, low)).toBe(12);
    expect(crowd(99, 30, low)).toBe(4);
  });

  it('each leave a keepsake of their own, with a picture and a line about it', () => {
    const left = THEMES.map(({ id }) => BOSSES[id].leaves);
    expect([...left].sort()).toEqual(UPGRADE_IDS.filter(isKeepsake).sort());
    for (const id of left) {
      const rows = KEEPSAKE_SPRITES[id];
      expect(new Set(rows.map((row) => row.length)).size, id).toBe(1);
    }
    for (const { id } of THEMES) expect(bossWordsFor(id).keepsake, id).not.toBe('');
  });

  it.each(THEMES)('gets a big empty room in $name whose doorways can be shut, over many seeds', ({ id, layout }) => {
    const arena = BOSSES[id].room;
    for (let seed = 0; seed < 150; seed++) {
      const { grid, rooms, startRoom, exitRoom } = generateDungeon(new Rng(seed), layout, arena);
      const room = rooms[exitRoom];
      expect(room.w >= arena.w && room.h >= arena.h, `seed ${seed}`).toBe(true);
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

});

describe('the lake', () => {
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
