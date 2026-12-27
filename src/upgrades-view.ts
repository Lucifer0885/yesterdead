/** The page that shows everything the hero has learned, as icons that explain themselves. */
import { WEAPONS, type WeaponId } from './entities/weapons';
import type { Mode } from './logic/modes';
import { describe, isKeepsake, kindOf, mostOf, timesTaken, UPGRADES, type UpgradeId } from './logic/upgrades';
import { upgradeIcon } from './upgrade-art';
import { showView } from './views';

const byId = (id: string) => document.getElementById(id) as HTMLElement;
const open = byId('upgrades-open');
const back = byId('upgrades-back');
const title = byId('upgrades-title');
const list = byId('upgrades-list');
const hint = byId('upgrades-hint');
const tip = byId('upgrade-tip');

/** Between the tooltip and its icon, and the least it keeps from the edge of the window. */
const GAP = 10;

let known: readonly UpgradeId[] = [];
/** Null on the title screen, where the page shows what Story has saved. */
let held: WeaponId | null = null;
let mode: Mode = 'story';
/** Set when the page was opened straight from the game, and goes straight back to it. */
let leave: (() => void) | null = null;

export function setKnown(upgrades: readonly UpgradeId[], weapon: WeaponId | null, playing: Mode): void {
  known = upgrades;
  held = weapon;
  mode = playing;
  open.textContent = `${weapon ? 'Upgrades' : 'Story upgrades'} ${new Set(upgrades).size}`;
}

export const anyKnown = (): boolean => known.length > 0;

function add(parent: HTMLElement, tag: string, text: string, className = ''): void {
  const child = document.createElement(tag);
  child.textContent = text;
  child.className = className;
  parent.append(child);
}

function showTip(id: UpgradeId, icon: HTMLElement): void {
  const level = timesTaken(known, id);
  const most = mostOf(id, mode);
  tip.replaceChildren();
  add(tip, 'strong', UPGRADES[id].name);
  if (most > 1) add(tip, 'span', `Level ${level} of ${Math.max(level, most)}`, 'level');
  add(tip, 'p', describe(id, level));
  tip.hidden = false;
  const at = icon.getBoundingClientRect();
  const { width, height } = tip.getBoundingClientRect();
  const left = at.left + at.width / 2 - width / 2;
  tip.style.left = `${Math.max(GAP, Math.min(document.documentElement.clientWidth - width - GAP, left))}px`;
  tip.style.top = `${at.top - height - GAP >= GAP ? at.top - height - GAP : at.bottom + GAP}px`;
}

function hideTip(): void {
  tip.hidden = true;
}

function iconFor(id: UpgradeId): HTMLButtonElement {
  const level = timesTaken(known, id);
  const levels = mostOf(id, mode) > 1;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = isKeepsake(id) ? 'upgrade keepsake' : 'upgrade';
  button.setAttribute('aria-label', `${UPGRADES[id].name}${levels ? `, level ${level}` : ''}`);
  button.setAttribute('aria-describedby', tip.id);
  button.append(upgradeIcon(id));
  if (levels) add(button, 'span', `Lv ${level}`, 'badge');
  // A click shows it too, for touch screens.
  for (const event of ['pointerenter', 'focus', 'click']) button.addEventListener(event, () => showTip(id, button));
  for (const event of ['pointerleave', 'blur']) button.addEventListener(event, hideTip);
  return button;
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
    const away = weapon !== null && others.includes(kind);
    section.classList.toggle('away', away);
    add(section, 'h3', away ? `${kind}, not in your hands now` : kind);
    const row = document.createElement('div');
    row.className = 'icons';
    row.append(...ids.map(iconFor));
    section.append(row);
    return section;
  });
}

/** `onLeave` is for opening it without going through a menu. */
export function showUpgrades(onLeave: (() => void) | null = null): void {
  leave = onLeave;
  title.textContent = held ? 'Your upgrades' : 'Your Story upgrades';
  back.textContent = onLeave ? 'Continue' : 'Back';
  hint.textContent = known.length > 0 ? 'Point at one to see what it does.' : 'None yet. You choose one each time you level up.';
  hideTip();
  list.replaceChildren(...sections());
  showView('upgrades');
  back.focus({ preventScroll: true });
  byId('panel').scrollTop = 0;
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
// The Tab key closes the page when it was opened from the game, so arrows walk through the icons.
byId('upgrades').addEventListener('keydown', (event) => {
  const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
  const stops = [...list.querySelectorAll<HTMLElement>('.upgrade'), back];
  if (!step) return;
  event.preventDefault();
  const from = stops.indexOf(document.activeElement as HTMLElement);
  stops[(from + step + stops.length) % stops.length].focus();
});
byId('panel').addEventListener('scroll', hideTip);
