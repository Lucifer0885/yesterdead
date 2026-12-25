import { armsName } from './entities/weapons';
import type { Score } from './logic/shared';
import { fetchLeaderboard } from './online';

const main = document.getElementById('panel-main') as HTMLElement;
const board = document.getElementById('board') as HTMLElement;
const rows = document.getElementById('board-rows') as HTMLElement;
const table = document.getElementById('board-table') as HTMLElement;
const note = document.getElementById('board-note') as HTMLElement;
const open = document.getElementById('board-open') as HTMLButtonElement;
const back = document.getElementById('board-back') as HTMLButtonElement;

function row(score: Score): HTMLTableRowElement {
  const tr = document.createElement('tr');
  if (score.you) tr.className = 'you';
  for (const text of [score.rank, score.name, score.floor, score.kills, armsName(score.arms)]) {
    const td = document.createElement('td');
    td.textContent = String(text);
    tr.append(td);
  }
  return tr;
}

async function show(): Promise<void> {
  main.hidden = true;
  board.hidden = false;
  table.hidden = true;
  note.textContent = 'Loading…';
  back.focus();
  const scores = await fetchLeaderboard();
  if (!scores) {
    note.textContent = 'The leaderboard can’t be reached right now. You can still play.';
    return;
  }
  note.textContent = scores.top.length === 0 ? 'Nobody has died yet. Be the first.' : '';
  table.hidden = scores.top.length === 0;
  rows.replaceChildren(...scores.top.map(row), ...(scores.you ? [row(scores.you)] : []));
}

export function closeBoard(): void {
  board.hidden = true;
  main.hidden = false;
}

open.addEventListener('click', () => void show());
back.addEventListener('click', () => {
  closeBoard();
  open.focus();
});
