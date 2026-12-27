import { describe, expect, it } from 'vitest';
import { Graveyard, type GhostRecord } from '../src/logic/graveyard';
import { HabitRecorder } from '../src/logic/habits';
import { Journal } from '../src/logic/journal';
import { describeStory, isUntouched, newStory, readCode, type StoryData, writeCode } from '../src/logic/save-code';

const ghost: GhostRecord = {
  arms: { id: 'bow', level: 1 }, habits: new HabitRecorder().summary(), upgrades: ['twin', 'heart'],
  kills: 21, killer: 'ram', diedAt: 1_766_600_000_000, xp: 9,
};
const story: StoryData = {
  progress: { growth: { level: 5, xp: 3, picks: 1 }, upgrades: ['whirl', 'heart', 'heart'], armory: { sword: 2, bow: 0 } },
  notes: ['crypt-1', 'garden-2'],
  ghosts: { 2: ghost, 11: { ...ghost, killer: 'Zoë ☠' } },
};

describe('save codes', () => {
  it('bring a whole story back', () => {
    const back = readCode(writeCode(story));
    expect(back?.progress).toEqual(story.progress);
    expect(back?.notes).toEqual(story.notes);
    expect(Object.keys(back?.ghosts ?? {})).toEqual(['2', '11']);
    expect(back?.ghosts[11].killer).toBe('Zoë ☠');
    expect(back?.ghosts[2]).toMatchObject({ arms: ghost.arms, upgrades: ghost.upgrades, xp: 9, diedAt: ghost.diedAt });
    expect(back?.ghosts[2].habits.pace).toBeCloseTo(ghost.habits.pace, 2);
    expect(writeCode(back as StoryData)).toBe(writeCode(story));
  });

  it('survive line breaks and text around them', () => {
    const code = writeCode(story);
    const wrapped = `my save:\r\n "${code.replace(/(.{40})/g, '$1\n ')}" thanks`;
    expect(readCode(wrapped)).toEqual(readCode(code));
  });

  it('are refused when any part is missing or wrong', () => {
    const code = writeCode(story);
    for (let end = 0; end < code.length; end++) expect(readCode(code.slice(0, end)), String(end)).toBeNull();
    for (let i = 0; i < code.length; i++) {
      const wrong = code[i] === 'A' ? 'B' : 'A';
      expect(readCode(code.slice(0, i) + wrong + code.slice(i + 1)), String(i)).toBeNull();
    }
    expect(readCode('hello')).toBeNull();
  });

  it('know a story that has not begun', () => {
    expect(isUntouched(readCode(writeCode(newStory())) as StoryData)).toBe(true);
    expect(isUntouched(story)).toBe(false);
    expect(describeStory(story)).toBe('Level 5, 3 upgrades, 2 weapons, 2 of 9 notes, 2 ghosts waiting.');
    const kept = { ...story, progress: { ...story.progress, upgrades: ['whirl', 'pencil'] as const } };
    expect(describeStory({ ...kept, progress: { ...kept.progress, upgrades: [...kept.progress.upgrades] } })).toContain('1 upgrade, 1 keepsake, 2 weapons');
  });

  it('replace what was saved before', () => {
    let saved: string | null = null;
    const storage = { getItem: () => saved, setItem: (_: string, value: string) => { saved = value; } };
    const graves = new Graveyard(storage, 'ghosts');
    graves.bury(1, ghost);
    graves.replaceAll(story.ghosts);
    expect(graves.ghostOn(1)).toBeNull();
    expect(new Graveyard(storage, 'ghosts').all()).toEqual(story.ghosts);

    saved = '["crypt-1","crypt-2"]';
    const journal = new Journal(storage);
    journal.replaceAll([]);
    expect(journal.count).toBe(0);
    expect(new Journal(storage).all()).toEqual([]);
  });
});
