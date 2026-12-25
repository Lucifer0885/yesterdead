/** Shows the Story save code, loads one, and starts Story over. Only offered on the title screen, where no run is going on. */
import { describeStory, isUntouched, newStory, readCode, type StoryData, writeCode } from './logic/save-code';
import { currentStory, replaceStory } from './saves';
import { showView } from './views';

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const open = find<HTMLButtonElement>('save-open');
const back = find<HTMLButtonElement>('save-back');
const summary = find('save-summary');
const code = find<HTMLTextAreaElement>('save-code');
const input = find<HTMLTextAreaElement>('load-code');
const note = find('save-note');
const reset = find<HTMLButtonElement>('save-reset');
const confirmNo = find<HTMLButtonElement>('confirm-no');
const confirmYes = find<HTMLButtonElement>('confirm-yes');

let changed = (): void => {};
/** The title screen shows the level, so it has to hear about a new save. */
export function whenStoryChanges(listener: () => void): void {
  changed = listener;
}

function show(message = ''): void {
  const story = currentStory();
  const untouched = isUntouched(story);
  summary.textContent = untouched ? 'You have not started Story in this browser yet.' : describeStory(story);
  code.value = writeCode(story);
  reset.hidden = untouched;
  note.textContent = message;
  showView('save');
  find('panel').scrollTop = 0;
  back.focus({ preventScroll: true });
}

function replace(story: StoryData, message: string): void {
  replaceStory(story);
  input.value = '';
  changed();
  show(message);
}

let confirmed = (): void => {};
function ask(title: string, lines: string[], yes: string, onYes: () => void): void {
  find('confirm-title').textContent = title;
  find('confirm-lines').replaceChildren(...lines.map((line) => {
    const p = document.createElement('p');
    p.textContent = line;
    return p;
  }));
  confirmYes.textContent = yes;
  confirmed = onYes;
  showView('save-confirm');
  confirmNo.focus();
}

async function copy(): Promise<void> {
  try {
    await navigator.clipboard.writeText(code.value);
    copyButton.textContent = 'Copied';
    setTimeout(() => { copyButton.textContent = 'Copy code'; }, 2000);
  } catch {
    // Not allowed, or the page is on plain http.
    code.focus();
    code.select();
    copyButton.textContent = 'Press Ctrl+C';
    setTimeout(() => { copyButton.textContent = 'Copy code'; }, 4000);
  }
}

function load(): void {
  const story = readCode(input.value);
  if (!story) {
    note.textContent = input.value.trim() === '' ? 'Paste a code first.' : 'That code is incomplete or has a mistake in it. Copy all of it, starting with YD1.';
    input.focus();
    return;
  }
  const message = 'Loaded. Your story is up to date with that code.';
  const current = currentStory();
  if (isUntouched(current)) {
    replace(story, message);
    return;
  }
  ask('Replace your story?', [
    `The code: ${describeStory(story)}`,
    `This browser: ${describeStory(current)}`,
    'Loading the code erases the story in this browser. If you may want it back, keep it and copy its code first.',
  ], 'Replace it', () => replace(story, message));
}

const copyButton = find<HTMLButtonElement>('save-copy');
copyButton.addEventListener('click', () => void copy());
open.addEventListener('click', () => {
  input.value = '';
  show();
});
back.addEventListener('click', () => {
  showView('panel-main');
  open.focus();
});
find('save-load').addEventListener('click', load);
reset.addEventListener('click', () => {
  ask('Start Story over?', [
    `You lose all of this: ${describeStory(currentStory())}`,
    'If you may want it back, keep it and copy its code first. Fresh Grave and the leaderboard stay as they are.',
  ], 'Erase and start over', () => replace(newStory(), 'Story starts from the beginning again.'));
});
confirmNo.addEventListener('click', () => {
  showView('save');
  back.focus();
});
confirmYes.addEventListener('click', () => confirmed());

for (const field of [code, input]) {
  // Letters typed here must not also steer the game.
  field.addEventListener('keydown', (event) => event.stopPropagation());
}
code.addEventListener('focus', () => code.select());
