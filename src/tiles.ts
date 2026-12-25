import type * as Phaser from 'phaser';
import { Rng } from './logic/rng';
import type { Theme } from './themes';

export const TILE = 16;

/** Tile numbers in every place's sheet. */
export const Tiles = { wallTop: 0, wallFace: [1, 2], floor: [3, 4, 5], detail: [6, 7] } as const;
const COUNT = 8;

type Rect = (x: number, y: number, w: number, h: number, colour: string) => void;

/** Draws a place's tiles and stairs once; later visits reuse them. */
export function createPlace(scene: Phaser.Scene, theme: Theme): { tiles: string; stairs: string } {
  const keys = { tiles: `tiles-${theme.id}`, stairs: `stairs-${theme.id}` };
  if (scene.textures.exists(keys.tiles)) return keys;
  const sheet = scene.textures.createCanvas(keys.tiles, TILE * COUNT, TILE);
  const stairs = scene.textures.createCanvas(keys.stairs, 24, 20);
  if (!sheet || !stairs) throw new Error(`Could not draw ${theme.name}`);

  const on = (tile: number): Rect => (x, y, w, h, colour) => {
    sheet.context.fillStyle = colour;
    sheet.context.fillRect(tile * TILE + x, y, w, h);
  };
  on(Tiles.wallTop)(0, 0, 16, 16, theme.wallTop);
  Tiles.wallFace.forEach((tile, variant) => drawWall(on(tile), theme, variant));
  Tiles.floor.forEach((tile, variant) => drawFloor(on(tile), theme, variant));
  Tiles.detail.forEach((tile, variant) => {
    drawFloor(on(tile), theme, 0);
    drawDetail(on(tile), theme, variant);
  });
  sheet.refresh();

  stairs.context.fillStyle = theme.wallLight;
  stairs.context.fillRect(0, 0, 24, 20);
  stairs.context.fillStyle = theme.wall;
  stairs.context.fillRect(2, 2, 20, 16);
  for (let step = 1; step < 5; step++) {
    stairs.context.fillStyle = `rgba(6, 4, 12, ${0.3 + step * 0.03})`;
    stairs.context.fillRect(2 + step * 4, 2, 20 - step * 4, 16);
  }
  stairs.refresh();
  return keys;
}

function drawWall(rect: Rect, theme: Theme, variant: number): void {
  const { wall, wallLight, wallDark } = theme;
  rect(0, 0, 16, 16, wall);
  switch (theme.wallStyle) {
    case 'brick':
      for (const y of [6, 11]) rect(0, y, 16, 1, wallDark);
      rect(7, 2, 1, 4, wallDark);
      for (const x of [3, 12]) rect(x, 7, 1, 4, wallDark);
      rect(8, 12, 1, 4, wallDark);
      if (variant === 1) rect(8, 7, 4, 4, wallDark);
      break;
    case 'arches':
      // Blind arches, with weed hanging into every other one.
      rect(4, 5, 8, 11, wallDark);
      rect(5, 4, 6, 1, wallDark);
      rect(3, 6, 1, 10, wallLight);
      if (variant === 1) {
        rect(6, 4, 1, 7, theme.detail[1]);
        rect(9, 4, 1, 5, theme.detail[0]);
      }
      break;
    case 'roots':
      for (const [x, length] of [[1, 9], [5, 13], [9, 7], [13, 11]]) {
        rect(x, 2, 2, length, wallDark);
        rect(x + 1, length, 1, 3, wallDark);
      }
      if (variant === 1) {
        rect(3, 2, 2, 5, wallLight);
        rect(11, 2, 1, 8, wallLight);
      }
      break;
    case 'plates':
      rect(0, 8, 16, 1, wallDark);
      rect(variant ? 4 : 11, 2, 1, 12, wallDark);
      for (const [x, y] of [[1, 4], [14, 4], [1, 11], [14, 11]]) rect(x, y, 1, 1, wallLight);
      if (variant === 1) rect(7, 11, 5, 2, theme.detail[0]);
      break;
    case 'ice':
      rect(0, 9, 16, 1, wallDark);
      rect(6, 2, 1, 7, wallDark);
      // Icicles under the lip.
      for (const [x, length] of variant ? [[1, 4], [5, 7], [10, 3], [13, 5]] : [[3, 3], [8, 5], [12, 2]]) {
        rect(x, 2, 2, length - 1, wallLight);
        rect(x, 2, 1, length, wallLight);
      }
      break;
  }
  rect(0, 0, 16, 2, wallLight);
  rect(0, 14, 16, 2, wallDark);
}

function drawFloor(rect: Rect, theme: Theme, variant: number): void {
  const { floor, floorLine, floorLight, floorDark } = theme;
  rect(0, 0, 16, 16, floor);
  switch (theme.floorStyle) {
    case 'slabs':
      rect(0, 15, 16, 1, floorLine);
      rect(15, 0, 1, 16, floorLine);
      break;
    case 'checks':
      rect(0, 0, 8, 8, floorLine);
      rect(8, 8, 8, 8, floorLine);
      break;
    case 'earth': {
      const rng = new Rng(variant + 1);
      for (let i = 0; i < 9; i++) rect(rng.int(0, 14), rng.int(0, 15), rng.int(1, 2), 1, rng.chance(0.6) ? floorLine : floorLight);
      return;
    }
    case 'plates':
      rect(0, 0, 16, 1, floorLine);
      rect(0, 0, 1, 16, floorLine);
      for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) rect(x, y, 1, 1, floorLight);
      break;
  }
  if (variant === 1) {
    rect(3, 4, 2, 1, floorLight);
    rect(10, 10, 3, 1, floorDark);
  } else if (variant === 2) {
    rect(4, 3, 1, 4, floorDark);
    rect(5, 6, 3, 1, floorDark);
    rect(7, 7, 1, 4, floorDark);
  }
}

function drawDetail(rect: Rect, theme: Theme, variant: number): void {
  const [main, second] = theme.detail;
  const flip = variant === 1;
  const mark: Rect = (x, y, w, h, colour) => rect(flip ? 16 - x - w : x, y, w, h, colour);
  switch (theme.detailStyle) {
    case 'bones':
      mark(4, 7, 6, 1, main);
      for (const [x, y] of [[3, 6], [3, 8], [10, 6], [10, 8]]) mark(x, y, 1, 1, main);
      mark(8, 11, 3, 1, second);
      break;
    case 'puddle':
      mark(3, 5, 10, 6, main);
      mark(5, 4, 6, 8, main);
      mark(5, 6, 4, 1, second);
      break;
    case 'grass':
      for (const [x, y, h] of [[3, 8, 4], [5, 6, 6], [7, 9, 3], [11, 4, 4], [13, 6, 2]]) mark(x, y, 1, h, main);
      mark(5, 5, 1, 1, second);
      mark(11, 3, 1, 1, second);
      break;
    case 'embers':
      mark(3, 4, 4, 1, main);
      mark(6, 5, 1, 4, main);
      mark(7, 8, 5, 1, main);
      mark(6, 6, 1, 2, second);
      mark(8, 8, 2, 1, second);
      break;
    case 'snow':
      mark(2, 9, 11, 4, second);
      mark(3, 8, 8, 4, main);
      mark(5, 7, 4, 1, main);
      break;
  }
}
