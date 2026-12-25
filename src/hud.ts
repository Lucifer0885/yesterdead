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
  kills: number;
  rollReady: boolean;
  prompt: string;
  /** Health left on a ghost that is awake, 0 to 1. */
  ghost: number | null;
}

export interface Panel {
  title: string;
  lines: string[];
  controls?: boolean;
  button: string;
  onPress: () => void;
}

let shown = '';
let press: (() => void) | null = null;

export const hud = {
  update(state: HudState): void {
    const key = JSON.stringify(state);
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
    element('roll').classList.toggle('waiting', !state.rollReady);
    element('floor').textContent = `Floor ${state.floor}`;
    element('kills').textContent = state.kills === 1 ? '1 kill' : `${state.kills} kills`;
    element('prompt').textContent = state.prompt;
    element('ghost').hidden = state.ghost === null;
    element('ghost-health').style.width = `${(state.ghost ?? 0) * 100}%`;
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
    element('controls').hidden = !panel.controls;
    element('panel-button').textContent = panel.button;
    element('panel').hidden = false;
    press = panel.onPress;
    element('panel-button').focus();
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
