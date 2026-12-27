import { describe, expect, it } from 'vitest';
import { FOE_SPRITES, HUSK_COLOURS } from '../src/foe-art';
import { fillRoom, FOE_KINDS, type FoeKind, ROSTERS, statsOf } from '../src/logic/foes';
import { Met } from '../src/logic/met';
import { Rng } from '../src/logic/rng';
import { THEMES } from '../src/themes';

const COMMON: FoeKind[] = ['husk', 'spitter', 'ram'];

describe('foes', () => {
  it('gives every place two enemies found nowhere else, with a word about each', () => {
    const own = THEMES.map(({ id }) => Object.keys(ROSTERS[id]).filter((kind) => !COMMON.includes(kind as FoeKind)) as FoeKind[]);
    for (const kinds of own) expect(kinds).toHaveLength(2);
    expect(new Set(own.flat()).size).toBe(own.flat().length);
    for (const kind of own.flat()) {
      expect(statsOf(kind).story && statsOf(kind).hint, kind).toBeTruthy();
      expect(FOE_SPRITES[kind], kind).toBeDefined();
    }
    for (const { id } of THEMES) expect(HUSK_COLOURS[id], id).toBeDefined();
  });

  it('has names the server accepts and the death screen can use', () => {
    for (const kind of FOE_KINDS) expect(statsOf(kind).name.toLowerCase(), kind).toMatch(/^[^aeiou][a-z ]{0,19}$/);
  });

  it('draws every sprite as a full rectangle', () => {
    for (const [name, rows] of Object.entries(FOE_SPRITES)) expect(new Set(rows.map((row) => row.length)).size, name).toBe(1);
  });

  it('fills rooms from the place and never puts two singers together', () => {
    const rng = new Rng(4);
    for (const { id } of THEMES) {
      const seen = new Set<FoeKind>();
      for (let i = 0; i < 200; i++) {
        const room = fillRoom(id, 7, rng);
        expect(room).toHaveLength(7);
        expect(room.filter((kind) => kind === 'chorister').length).toBeLessThanOrEqual(1);
        room.forEach((kind) => seen.add(kind));
      }
      expect([...seen].sort()).toEqual(Object.keys(ROSTERS[id]).sort());
    }
  });

  it('introduces each kind once, even after a restart', () => {
    let saved: string | null = '["hound","nobody"]';
    const storage = { getItem: () => saved, setItem: (_: string, value: string) => { saved = value; } };
    const met = new Met(storage);
    expect([met.has('hound'), met.has('slag')]).toEqual([true, false]);
    met.add('slag');
    expect(new Met(storage).has('slag')).toBe(true);
    saved = 'oops';
    expect(new Met(storage).has('hound')).toBe(false);
  });
});
