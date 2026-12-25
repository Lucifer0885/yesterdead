import { journal } from './saves';
import { chapterFor, NOTES } from './story';
import { THEMES } from './themes';
import { showView } from './views';

const open = document.getElementById('journal-open') as HTMLButtonElement;
const back = document.getElementById('journal-back') as HTMLButtonElement;
const list = document.getElementById('journal-list') as HTMLElement;

function add(parent: HTMLElement, tag: string, text: string): void {
  const child = document.createElement(tag);
  child.textContent = text;
  parent.append(child);
}

export function refreshJournalButton(): void {
  open.textContent = `Notes ${journal.count}/${NOTES.length}`;
}

open.addEventListener('click', () => {
  list.replaceChildren(
    ...THEMES.map((theme) => {
      const section = document.createElement('section');
      add(section, 'h3', `${theme.name}, ${chapterFor(theme.id).day.toLowerCase()}`);
      const notes = NOTES.filter((note) => note.place === theme.id);
      for (const note of notes.filter((entry) => journal.has(entry))) {
        add(section, 'h4', note.title);
        add(section, 'p', note.text);
      }
      const missing = notes.filter((note) => !journal.has(note)).length;
      if (missing > 0) add(section, 'small', missing === 1 ? '1 note not found' : `${missing} notes not found`);
      return section;
    }),
  );
  showView('journal');
  // The button is below all the notes, and reading starts at the top.
  back.focus({ preventScroll: true });
  (document.getElementById('panel') as HTMLElement).scrollTop = 0;
});
back.addEventListener('click', () => {
  showView('panel-main');
  open.focus();
});
