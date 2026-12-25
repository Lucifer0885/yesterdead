import { describe, expect, it } from 'vitest';
import { Journal } from '../src/logic/journal';
import { chapterFor, ENDING_PLACE, NOTES } from '../src/story';
import { THEMES } from '../src/themes';

function storage(saved: string | null = null) {
  return { getItem: () => saved, setItem: (_: string, value: string) => { saved = value; } };
}

describe('story', () => {
  it('has a chapter and at least one note for every place', () => {
    for (const { id } of THEMES) {
      expect(chapterFor(id).intro).not.toBe('');
      expect(NOTES.some((note) => note.place === id), id).toBe(true);
    }
    expect(new Set(NOTES.map((note) => note.id)).size).toBe(NOTES.length);
    expect(THEMES.at(-1)?.id).toBe(ENDING_PLACE);
  });

  it('hands out notes in order and remembers them', () => {
    const store = storage();
    const journal = new Journal(store);
    const first = journal.nextIn('crypt');
    expect(first?.id).toBe('crypt-1');
    journal.add(NOTES[0]);
    expect(journal.nextIn('crypt')?.id).toBe('crypt-2');
    const later = new Journal(store);
    expect(later.count).toBe(1);
    NOTES.forEach((note) => later.add(note));
    expect(later.complete).toBe(true);
    expect(later.nextIn('crypt')).toBeNull();
  });

  it('ignores a damaged save', () => {
    for (const save of ['oops', '{}', 'null', '["nope", 4]']) expect(new Journal(storage(save)).count, save).toBe(0);
    expect(new Journal(storage('["crypt-1","crypt-1","nope"]')).count).toBe(1);
  });
});
