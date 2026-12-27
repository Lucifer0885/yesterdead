import type * as Phaser from 'phaser';

/** A gravestone over an open grave. `up` goes from 0, below ground, to 1. */
export function drawStone(g: Phaser.GameObjects.Graphics, x: number, y: number, up: number): void {
  g.fillStyle(0x17131d, 0.8 * up);
  g.fillEllipse(x, y + 4, 22, 11);
  g.fillStyle(0x8a7a84, up);
  g.fillRect(x - 5, y + 4 - 13 * up, 10, 13 * up);
  g.fillStyle(0xc9b9c4, up);
  g.fillRect(x - 4, y + 2 - 13 * up, 8, 2);
}
