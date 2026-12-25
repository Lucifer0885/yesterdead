/** What a fighter wants to do this frame, from the keyboard or from an AI. */
export interface Intent {
  moveX: number;
  moveY: number;
  aim: number;
  attack: boolean;
  roll: boolean;
}
