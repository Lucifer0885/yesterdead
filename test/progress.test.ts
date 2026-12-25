import { describe, expect, it } from 'vitest';
import { freshStart, type Progress, StorySave } from '../src/logic/progress';

function fakeStorage(initial: string | null = null) {
  let saved = initial;
  return { getItem: () => saved, setItem: (_: string, value: string) => { saved = value; } };
}

const progress: Progress = {
  growth: { level: 5, xp: 3, picks: 1 }, upgrades: ['whirl', 'heart', 'heart'], armory: { sword: 2, bow: 0 },
};

describe('story progress', () => {
  it('comes back after closing the game, without anything extra', () => {
    const storage = fakeStorage();
    new StorySave(storage).save({ ...progress, floor: 7 } as Progress);
    expect(new StorySave(storage).load()).toEqual(progress);
  });

  it('starts fresh when there is nothing, or nothing readable', () => {
    for (const save of [null, 'not json', '[]', '7', '{}']) expect(new StorySave(fakeStorage(save)).load(), String(save)).toEqual(freshStart());
  });

  it('keeps the sound parts of a damaged save', () => {
    const damaged = JSON.stringify({ ...progress, growth: { level: 5, xp: 9999, picks: 1 }, armory: { sword: 99, spear: 1, gun: 2 } });
    expect(new StorySave(fakeStorage(damaged)).load()).toEqual({
      growth: freshStart().growth, upgrades: progress.upgrades, armory: { sword: 0, spear: 1 },
    });
  });

  it('lasts while the page is open when the browser saves nothing', () => {
    const blocked = () => { throw new Error('blocked'); };
    const save = new StorySave({ getItem: blocked, setItem: blocked });
    save.save(progress);
    expect(save.load()).toEqual(progress);
  });
});
