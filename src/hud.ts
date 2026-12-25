import { closeBoard } from './board';
import { nickname } from './online';

/** Text and hearts sit in HTML above the canvas, so they stay sharp at any zoom. */
function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as T;
}

export interface HudState {
  hp: number;
  maxHp: number;
  weapon: string;
  floor: number;
  place: string;
  kills: number;
  /** 0 just used, 1 ready. */
  rollCharge: number;
  prompt: string;
  /** The nearest ghost that is awake, with its health from 0 to 1. */
  ghost: { name: string; health: number; own: boolean } | null;
}

export interface Panel {
  title: string;
  lines: string[];
  controls?: boolean;
  /** Offers the nickname field. */
  name?: boolean;
  button: string;
  onPress: () => void;
}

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
    element('floor').textContent = `Floor ${state.floor}`;
    element('place').textContent = state.place;
    element('kills').textContent = state.kills === 1 ? '1 kill' : `${state.kills} kills`;
    element('prompt').textContent = state.prompt;
    element('ghost').hidden = state.ghost === null;
    if (state.ghost) {
      element('ghost').classList.toggle('stranger', !state.ghost.own);
      element('ghost-name').textContent = state.ghost.name;
      element('ghost-health').style.width = `${state.ghost.health * 100}%`;
    }
  },

  /** The name of a place, on arrival. */
  arrive(place: string): void {
    const title = element('arrival');
    title.textContent = place;
    title.getAnimations().forEach((animation) => animation.cancel());
    title.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], 3200);
  },

  /** A line that fades by itself. */
  announce(text: string): void {
    const line = element('announce');
    line.textContent = text;
    line.getAnimations().forEach((animation) => animation.cancel());
    line.animate([{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], 5000);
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
    closeBoard();
    element('controls').hidden = !panel.controls;
    element('name-field').hidden = !panel.name;
    element('panel-button').textContent = panel.button;
    element('panel').hidden = false;
    press = panel.onPress;
    element('panel-button').focus();
  },

  addLine(text: string): void {
    const p = document.createElement('p');
    p.textContent = text;
    element('panel-lines').append(p);
  },

  get panelOpen(): boolean {
    return press !== null;
  },

  pressPanel(): void {
    const action = press;
    press = null;
    element('panel').hidden = true;
    element('panel-button').blur();
    action?.();
  },
};

element('panel-button').addEventListener('click', () => hud.pressPanel());

const nameInput = element<HTMLInputElement>('name');
nameInput.value = nickname.get();
nameInput.addEventListener('input', () => nickname.set(nameInput.value));
nameInput.addEventListener('keydown', (event) => {
  // Letters typed here must not also steer the game.
  event.stopPropagation();
  if (event.key === 'Enter') hud.pressPanel();
  if (event.key === 'Escape') nameInput.blur();
});
