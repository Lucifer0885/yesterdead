import { type Channel, volumeOf } from './audio/volumes';
import './board';
import { refreshJournalButton } from './journal-view';
import { nickname } from './online';
import './save-view';
import { play, setVolume } from './sound';
import type { UpgradeId } from './logic/upgrades';
import { upgradeIcon } from './upgrade-art';
import { anyKnown } from './upgrades-view';
import { showView } from './views';

/** Text and hearts sit in HTML above the canvas, so they stay sharp at any zoom. */
function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as T;
}

export interface HudState {
  hp: number;
  maxHp: number;
  level: number;
  /** Progress to the next level, 0 to 1. */
  xp: number;
  /** Upgrades put off until later. */
  picks: number;
  /** Upgrades learned so far. */
  known: number;
  weapon: string;
  floor: number;
  place: string;
  kills: number;
  /** 0 just used, 1 ready. */
  rollCharge: number;
  prompt: string;
  /** The boss you are fighting, or else the nearest ghost that is awake, with its health from 0 to 1. */
  rival: { name: string; health: number; kind: 'own' | 'stranger' | 'boss' } | null;
}

interface Choice {
  title: string;
  kind: string;
  text: string;
  /** Shows the picture of this upgrade. */
  icon?: UpgradeId;
  onPick: () => void;
}

export interface Panel {
  title: string;
  lines: string[];
  controls?: boolean;
  /** Set for reading: smaller title, bigger text, no menu buttons. */
  story?: boolean;
  /** Offers the nickname field. */
  name?: boolean;
  /** Things to pick from, by mouse or number key. */
  choices?: Choice[];
  /** Opens by itself in the middle of a fight, so it takes longer to react and nothing is one key press from being picked. */
  sudden?: boolean;
  /** The title screen: a wider layout, with the menu buttons even next to choices. */
  start?: boolean;
  button?: string;
  onPress?: () => void;
  /** A second choice. Escape picks this one when it is there, unless it is marked to be pressed on purpose. */
  other?: { button: string; onPress: () => void; deliberate?: boolean };
}

/** A panel can open mid-fight, so clicks and keys meant for the fight must not close it. */
const SETTLE_MS = 350;
const SUDDEN_MS = 700;

let shown = '';
let charge = 1;

/** The shade over the roll icon drains clockwise, and the icon jumps when it is ready. */
function showRoll(next: number): void {
  if (next === charge) return;
  const roll = element('roll');
  roll.style.setProperty('--left', String(1 - next));
  roll.classList.toggle('waiting', next < 1);
  if (next === 1) roll.animate([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], 160);
  charge = next;
}

let press: (() => void) | null = null;
let pressOther: (() => void) | null = null;
let pressEscape: (() => void) | null = null;
let choices: Choice[] = [];
let settledAt = 0;

export const hud = {
  update(state: HudState): void {
    showRoll(state.rollCharge);
    const key = JSON.stringify({ ...state, rollCharge: 0 });
    if (key === shown) return;
    shown = key;
    element('hearts').replaceChildren(
      ...Array.from({ length: state.maxHp }, (_, i) => {
        const heart = document.createElement('i');
        heart.className = i < state.hp ? 'heart' : 'heart lost';
        return heart;
      }),
    );
    element('hearts').setAttribute('aria-label', `${state.hp} of ${state.maxHp} health`);
    element('weapon').textContent = state.weapon;
    element('level').textContent = `Level ${state.level}`;
    element('xp').style.width = `${state.xp * 100}%`;
    element('known').hidden = state.known === 0;
    element('known').textContent = `Tab: ${state.known} ${state.known === 1 ? 'upgrade' : 'upgrades'}`;
    element('picks').hidden = state.picks === 0;
    element('picks').textContent = state.picks > 1 ? `Q: choose ${state.picks} upgrades` : 'Q: choose an upgrade';
    element('floor').textContent = `Floor ${state.floor}`;
    element('place').textContent = state.place;
    element('kills').textContent = state.kills === 1 ? '1 kill' : `${state.kills} kills`;
    element('prompt').textContent = state.prompt;
    element('rival').hidden = state.rival === null;
    if (state.rival) {
      element('rival').className = state.rival.kind;
      element('rival-name').textContent = state.rival.name;
      element('rival-health').style.width = `${state.rival.health * 100}%`;
    }
  },

  /** The day, the place and a line of the story, on arrival. */
  arrive(day: string, place: string, line: string, ms = 5500): void {
    const title = element('arrival');
    element('arrival-day').textContent = day;
    element('arrival-place').textContent = place;
    element('arrival-line').textContent = line;
    title.getAnimations().forEach((animation) => animation.cancel());
    title.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], ms);
  },

  /** A line that fades by itself. */
  announce(text: string): void {
    const line = element('announce');
    line.textContent = text;
    line.getAnimations().forEach((animation) => animation.cancel());
    line.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], 5000);
  },

  /** XP was picked up. */
  gainXp(): void {
    const bar = element('xp');
    bar.getAnimations().filter((animation) => animation.id === 'gain').forEach((animation) => animation.cancel());
    bar.animate([{ backgroundColor: '#ffffff' }, { backgroundColor: 'var(--soul)' }], { duration: 260, id: 'gain' });
  },

  /** Space was pressed too early. */
  denyRoll(): void {
    element('roll').animate([0, -4, 4, -3, 0].map((x) => ({ transform: `translateX(${x}px)` })), 180);
  },

  hurt(): void {
    element('hurt').animate([{ opacity: 0.55 }, { opacity: 0 }], 350);
  },

  showPanel(panel: Panel): void {
    element('panel-title').textContent = panel.title;
    element('panel-lines').replaceChildren(
      ...panel.lines.map((line) => {
        const p = document.createElement('p');
        p.textContent = line;
        return p;
      }),
    );
    showView('panel-main');
    element('panel').classList.toggle('story', panel.story === true);
    element('journal-open').hidden = element('board-open').hidden = panel.story === true || (panel.choices !== undefined && !panel.start);
    element('upgrades-open').hidden = element('journal-open').hidden || !anyKnown();
    element('save-open').hidden = !panel.start;
    element('panel').classList.toggle('start', panel.start === true);
    element('panel').classList.toggle('choosing', panel.choices !== undefined && !panel.start);
    choices = panel.choices ?? [];
    element('panel-choices').replaceChildren(
      ...choices.map((choice, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        for (const [name, text] of [['key', String(index + 1)], ['title', choice.title], ['kind', choice.kind], ['text', choice.text]]) {
          const part = document.createElement('span');
          part.className = name;
          part.textContent = text;
          button.append(part);
        }
        if (choice.icon) {
          button.classList.add('pictured');
          button.append(upgradeIcon(choice.icon));
        }
        button.addEventListener('click', () => pick(index));
        return button;
      }),
    );
    refreshJournalButton();
    element('panel-other').hidden = !panel.other;
    element('panel-other').textContent = panel.other?.button ?? '';
    pressOther = panel.other?.onPress ?? null;
    pressEscape = (panel.other?.deliberate ? null : pressOther) ?? panel.onPress ?? null;
    settledAt = performance.now() + (panel.sudden ? SUDDEN_MS : SETTLE_MS);
    element('panel').classList.toggle('sudden', panel.sudden === true);
    element('controls').hidden = element('volumes').hidden = !panel.controls;
    element('panel').classList.toggle('wide', panel.controls === true);
    element('name-field').hidden = !panel.name;
    element('panel-button').hidden = panel.button === undefined;
    element('panel-button').textContent = panel.button ?? '';
    element('panel').hidden = false;
    press = panel.onPress ?? null;
    // Space is the roll, and would press a focused button.
    if (panel.sudden) element('panel').focus();
    else (element('panel-choices').querySelector('button') ?? element('panel-button')).focus();
  },

  addLine(text: string): void {
    const p = document.createElement('p');
    p.textContent = text;
    element('panel-lines').append(p);
  },

  get panelOpen(): boolean {
    return !element('panel').hidden;
  },

  pressPanel(choice: 'main' | 'other' | 'escape' = 'main'): void {
    const action = { main: press, other: pressOther, escape: pressEscape }[choice];
    if (action) close(action);
  },
};

function close(action: () => void): void {
  if (performance.now() < settledAt) return;
  press = pressOther = pressEscape = null;
  choices = [];
  element('panel').hidden = true;
  (document.activeElement as HTMLElement | null)?.blur();
  action();
}

function pick(index: number): void {
  const choice = choices[index];
  if (choice) close(choice.onPick);
}

document.addEventListener('keydown', (event) => {
  if (/^[1-9]$/.test(event.key) && !element('panel-main').hidden) pick(Number(event.key) - 1);
});

element('panel-button').addEventListener('click', () => hud.pressPanel());
element('panel-other').addEventListener('click', () => hud.pressPanel('other'));

for (const channel of ['music', 'effects'] satisfies Channel[]) {
  const slider = element<HTMLInputElement>(`volume-${channel}`);
  slider.value = String(volumeOf(channel) * 100);
  slider.addEventListener('input', () => setVolume(channel, slider.valueAsNumber / 100));
  slider.addEventListener('change', () => {
    if (channel === 'effects') play('hit');
  });
  // Arrow keys move the slider, not the hero.
  slider.addEventListener('keydown', (event) => {
    if (event.key.startsWith('Arrow')) event.stopPropagation();
  });
}

const nameInput = element<HTMLInputElement>('name');
nameInput.value = nickname.get();
nameInput.addEventListener('input', () => nickname.set(nameInput.value));
nameInput.addEventListener('keydown', (event) => {
  // Letters typed here must not also steer the game.
  event.stopPropagation();
  if (event.key === 'Enter') nameInput.blur();
  if (event.key === 'Escape') nameInput.blur();
});
