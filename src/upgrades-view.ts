/** The page that lists everything the hero has learned, and what it does. */
import { WEAPONS, type WeaponId } from './entities/weapons';
import { kindOf, isKeepsake, timesTaken, UPGRADES, type UpgradeId } from './logic/upgrades';
import { showView } from './views';

const open = document.getElementById('upgrades-open') as HTMLButtonElement;
const back = document.getElementById('upgrades-back') as HTMLButtonElement;
const title = document.getElementById('upgrades-title') as HTMLElement;
const list = document.getElementById('upgrades-list') as HTMLElement;

let known: readonly UpgradeId[] = [];
/** Null on the title screen, where the page shows what Story has saved. */
let held: WeaponId | null = null;
/** Set when the page was opened straight from the game, and goes straight back to it. */
let leave: (() => void) | null = null;

export function setKnown(upgrades: readonly UpgradeId[], weapon: WeaponId | null): void {
  known = upgrades;
  held = weapon;
  open.textContent = `${weapon ? 'Upgrades' : 'Story upgrades'} ${upgrades.length}`;
}

export const anyKnown = (): boolean => known.length > 0;

function add(parent: HTMLElement, tag: string, text: string): void {
  const child = document.createElement(tag);
  child.textContent = text;
  parent.append(child);
}

function sections(): HTMLElement[] {
  const kinds = new Map<string, UpgradeId[]>();
  for (const id of new Set(known)) {
    const kind = isKeepsake(id) ? 'Keepsakes from bosses' : kindOf(id);
    kinds.set(kind, [...(kinds.get(kind) ?? []), id]);
  }
  const weapon = held && WEAPONS[held].name;
  const others = Object.values(WEAPONS).map(({ name }) => name as string).filter((name) => name !== weapon);
  // The weapon in hand first, weapons left behind last.
  const rank = (kind: string) => (kind === weapon ? 0 : others.includes(kind) ? 2 : 1);
  return [...kinds].sort(([a], [b]) => rank(a) - rank(b)).map(([kind, ids]) => {
    const section = document.createElement('section');
    add(section, 'h3', weapon && others.includes(kind) ? `${kind}, not in your hands now` : kind);
    for (const id of ids) {
      const times = timesTaken(known, id);
      add(section, 'h4', times > 1 ? `${UPGRADES[id].name} x${times}` : UPGRADES[id].name);
      add(section, 'p', UPGRADES[id].text);
    }
    return section;
  });
}

/** `onLeave` is for opening it without going through a menu. */
export function showUpgrades(onLeave: (() => void) | null = null): void {
  leave = onLeave;
  title.textContent = held ? 'Your upgrades' : 'Your Story upgrades';
  back.textContent = onLeave ? 'Continue' : 'Back';
  list.replaceChildren(...sections());
  if (known.length === 0) add(list, 'p', 'None yet. You choose one each time you level up.');
  showView('upgrades');
  back.focus({ preventScroll: true });
  (document.getElementById('panel') as HTMLElement).scrollTop = 0;
}

open.addEventListener('click', () => showUpgrades());
back.addEventListener('click', () => {
  if (leave) {
    leave();
    return;
  }
  showView('panel-main');
  open.focus();
});
