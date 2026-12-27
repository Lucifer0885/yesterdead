import { isKeepsake, UPGRADES, type UpgradeId } from './logic/upgrades';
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

let carried: UpgradeId[] = [];

/** Whose keepsakes the page shows: this run's, or the story's on the title screen. */
export function carrying(upgrades: readonly UpgradeId[]): void {
  carried = upgrades.filter(isKeepsake);
}

function keepsakes(): HTMLElement[] {
  if (carried.length === 0) return [];
  const section = document.createElement('section');
  add(section, 'h3', 'Keepsakes you carry');
  for (const id of carried) {
    add(section, 'h4', UPGRADES[id].name);
    add(section, 'p', UPGRADES[id].text);
  }
  return [section];
}

open.addEventListener('click', () => {
  list.replaceChildren(
    ...keepsakes(),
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
