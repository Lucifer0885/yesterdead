import type * as Phaser from 'phaser';
import { FOE_SPRITES, HUSK_COLOURS, KEEPSAKE_SPRITES } from './foe-art';
import { GHOST_COLOURS, HERO_COLOURS, HERO_FRAMES, HERO_HEIGHT, HERO_WIDTH, STRANGER_COLOURS, WREN, WREN_COLOURS } from './hero-art';

export const PALETTE: Record<string, string> = {
  h: '#a8402f', // red cloth, and hearts
  C: '#6d2430',
  b: '#efe3c8', // bone
  k: '#1b1420',
  g: '#7f9a62',
  G: '#506844',
  r: '#5b4a56',
  R: '#3f3341',
  y: '#f0b541', // hostile glow, also brass
  v: '#8a5a9c', // spitter
  V: '#583a72',
  w: '#efe3c8',
  o: '#a06a45', // ram
  O: '#6b4032',
  s: '#c9d1d6', // steel
  S: '#87929c',
  n: '#7a5236', // wood
  p: '#c4cdb8', // dead skin
  d: '#2a2430', // funeral black
  D: '#17131d',
  q: '#6f93a0', // face behind a veil
  t: '#8fd0cf', // chapel water
  T: '#3f7f80',
  e: '#9a7650', // earth and fur
  E: '#5f4531',
  l: '#9cc45a', // growing things
  L: '#3f5a34',
  f: '#f08a3c', // hot metal
  F: '#c2431f',
  c: '#4a3a3c', // crust
  m: '#c25a86', // party clothes
  M: '#7a3357',
  i: '#dbe9f5', // ice
  I: '#5f7fae',
  j: '#1b3350', // lake water
  J: '#081120',
  a: '#e4fffb', // XP
  B: '#5fd6cf',
  u: '#4f7fb5', // Wren's coat
  U: '#35557f',
};

const HUSK = [
  '...gggggg...',
  '..gggggggg..',
  '..gyyggyyg..',
  '..gykggykg..',
  '..gggggggg..',
  '...gGkkGg...',
  '..rrrrrrrr..',
  '.grrrrrrrrg.',
  '.grrrRRrrrg.',
  '.g.rrRRrr.g.',
  '...rrrrrr...',
  '...GG..GG...',
  '...GG..GG...',
];

const SPRITES: Record<string, string[]> = {
  spitter: [
    '....vvvv....',
    '..vvvvvvvv..',
    '.vvvwwwwvvv.',
    '.vvwwkkwwvv.',
    'vvvwwkkwwvvv',
    'vvvvwwwwvvvv',
    'vVvvvvvvvvVv',
    '.VVvvvvvvVV.',
    '..VVVVVVVV..',
    '.V..V..V..V.',
    'V...V..V...V',
  ],
  ram: [
    'bb............bb',
    '.bb..oooooo..bb.',
    '.bbboooooooobbb.',
    '..boooooooooob..',
    '..ooyyooooyyoo..',
    '..ooykooookyoo..',
    '..oooooooooooo..',
    '..ooOokkkkoOoo..',
    '.oooooooooooooo.',
    '.oOooooooooooOo.',
    '.oOOooooooooOOo.',
    '..OOOooooooOOO..',
    '...OOO....OOO...',
    '...kkk....kkk...',
  ],
  sword: ['..y...........', 'nnysssssssssss', '..y...........'],
  spear: ['.....................s..', 'nnnnnnnnnnnnnnnnnnnnssss', '.....................s..'],
  hammer: [
    '............sssss.',
    '............sSSSs.',
    '............sSSSs.',
    'nnnnnnnnnnnnsSSSs.',
    '............sSSSs.',
    '............sSSSs.',
    '............sssss.',
  ],
  bow: ['nn...', 's.n..', 's..n.', 's..n.', 's...n', 's...n', 's...n', 's..n.', 's..n.', 's.n..', 'nn...'],
  arrow: ['......s..', 'nnnnnnnss', '......s..'],
  wind: ['bb....', '..bb..', '...bb.', '...bbb', '...bbb', '...bb.', '..bb..', 'bb....'],
  spit: ['.yyy.', 'ywwwy', 'ywwwy', 'ywwwy', '.yyy.'],
  note: ['wwwwww..', 'wwwwwww.', 'wSSSSwww', 'wwwwwwww', 'wSSSSSSw', 'wwwwwwww', 'wSSSSSww', 'wwwwwwww', 'wwwwwwww'],
  shard: ['..k..', '.kak.', 'kaaBk', 'kaBBk', '.kBk.', '..k..'],
  'shard-big': ['...k...', '..kak..', '.kaaak.', 'kaaaBBk', 'kaaBBBk', '.kaBBk.', '..kBk..', '...k...'],
  heart: ['.hh.hh.', 'hbhhhhh', 'hhhhhhh', '.hhhhh.', '..hhh..', '...h...'],
};

function context(scene: Phaser.Scene, key: string, width: number, height: number) {
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) throw new Error(`Could not create texture ${key}`);
  return { texture, ctx: texture.getContext() };
}

type Art = [rows: string[], palette: Record<string, string>];

const ART: Record<string, Art> = {
  ...Object.fromEntries(Object.entries({ ...SPRITES, ...FOE_SPRITES }).map(([key, rows]): [string, Art] => [key, [rows, PALETTE]])),
  ...Object.fromEntries(Object.entries(HUSK_COLOURS).map(([place, [g, G, r, R]]): [string, Art] => [`husk-${place}`, [HUSK, { ...PALETTE, g, G, r, R }]])),
  ...Object.fromEntries(Object.entries(KEEPSAKE_SPRITES).map(([id, rows]): [string, Art] => [`keepsake-${id}`, [rows, PALETTE]])),
  wren: [WREN, WREN_COLOURS],
};

/** Each has every frame of the hero, side by side. */
const FIGURES: Record<string, Record<string, string>> = { player: HERO_COLOURS, ghost: GHOST_COLOURS, stranger: STRANGER_COLOURS };

type Rect = [x: number, y: number, w: number, h: number];

/** What covers the stairs of each place until its boss is beaten. Big enough to hide them. */
const LOCKS: Record<string, [colour: string, ...rects: Rect[]][]> = {
  crypt: [
    ['#4b4054', [2, 0, 24, 24], [0, 3, 28, 18]],
    ['#8a7a84', [3, 1, 22, 20], [1, 4, 26, 15]],
    ['#b8a9b4', [3, 1, 22, 1], [1, 4, 1, 14]],
    ['#4b4054', [13, 4, 2, 9], [10, 6, 8, 2], [6, 15, 16, 1], [8, 17, 12, 1]],
  ],
  chapel: [
    ['#1f6c7c', [2, 0, 24, 24], [0, 3, 28, 18]],
    ['#17505e', [5, 3, 18, 18], [3, 6, 22, 12]],
    ['#8fd0cf', [6, 5, 7, 1], [15, 9, 8, 1], [5, 14, 6, 1], [14, 18, 7, 1], [2, 1, 10, 1]],
  ],
  garden: [
    ['rgba(20, 16, 10, 0.75)', [2, 2, 24, 20]],
    ['#5f4531', [0, 3, 28, 3], [0, 10, 28, 3], [0, 18, 28, 3], [4, 0, 3, 24], [13, 0, 3, 24], [21, 0, 3, 24]],
    ['#9a7650', [0, 3, 13, 1], [13, 10, 15, 1], [0, 18, 9, 1], [4, 0, 1, 10], [13, 12, 1, 12], [21, 0, 1, 14]],
    ['#7d9a4c', [8, 1, 3, 2], [17, 7, 3, 2], [25, 14, 3, 2], [1, 14, 3, 2], [9, 21, 3, 2]],
  ],
  foundry: [
    ['#2d2930', [0, 0, 28, 24]],
    ['#59535f', [1, 1, 26, 22]],
    ['#45404a', [3, 3, 22, 18]],
    ['#2d2930', [13, 1, 2, 22], [3, 11, 22, 1]],
    ['#94604a', [2, 2, 2, 2], [24, 2, 2, 2], [2, 20, 2, 2], [24, 20, 2, 2], [10, 10, 8, 4]],
  ],
  winter: [
    ['rgba(143, 184, 232, 0.72)', [2, 0, 24, 24], [0, 2, 2, 20], [26, 2, 2, 20]],
    ['#dbe9f5', [2, 0, 24, 1], [0, 2, 1, 14], [5, 5, 6, 1], [10, 6, 1, 5], [11, 10, 7, 1], [17, 11, 1, 6], [20, 4, 3, 1]],
  ],
};

function paint(ctx: CanvasRenderingContext2D, key: string, rows: string[], palette: Record<string, string>, left: number): void {
  const width = rows[0].length;
  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`Sprite ${key}, row ${y}: ${row.length} wide, expected ${width}`);
    [...row].forEach((char, x) => {
      if (char === '.') return;
      if (!palette[char]) throw new Error(`Sprite ${key} uses an unknown colour, ${char}`);
      ctx.fillStyle = palette[char];
      ctx.fillRect(left + x, y, 1, 1);
    });
  });
}

export function createTextures(scene: Phaser.Scene): void {
  for (const [key, [rows, palette]] of Object.entries(ART)) {
    const width = rows[0].length;
    const { texture, ctx } = context(scene, key, width, rows.length);
    paint(ctx, key, rows, palette, 0);
    texture.refresh();
  }

  const frames = Object.entries(HERO_FRAMES);
  for (const [key, palette] of Object.entries(FIGURES)) {
    const { texture, ctx } = context(scene, key, HERO_WIDTH * frames.length, HERO_HEIGHT);
    frames.forEach(([name, rows], index) => {
      paint(ctx, `${key} ${name}`, rows, palette, index * HERO_WIDTH);
      texture.add(name, 0, index * HERO_WIDTH, 0, HERO_WIDTH, HERO_HEIGHT);
    });
    texture.refresh();
  }

  const shadow = context(scene, 'shadow', 14, 6);
  shadow.ctx.fillStyle = 'rgba(8, 5, 14, 0.5)';
  shadow.ctx.fillRect(2, 0, 10, 6);
  shadow.ctx.fillRect(0, 2, 14, 2);
  shadow.ctx.fillRect(1, 1, 12, 4);
  shadow.texture.refresh();

  for (const [place, parts] of Object.entries(LOCKS)) {
    const lock = context(scene, `lock-${place}`, 28, 24);
    for (const [colour, ...rects] of parts) {
      lock.ctx.fillStyle = colour;
      for (const [x, y, w, h] of rects) lock.ctx.fillRect(x, y, w, h);
    }
    lock.texture.refresh();
  }

  const speck = context(scene, 'speck', 2, 2);
  speck.ctx.fillStyle = '#ffffff';
  speck.ctx.fillRect(0, 0, 2, 2);
  speck.texture.refresh();

  // Lantern light: clear around the player, dark further out. White, to be tinted per place.
  const size = 1400;
  const dark = context(scene, 'dark', size, size);
  const gradient = dark.ctx.createRadialGradient(size / 2, size / 2, 60, size / 2, size / 2, 240);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 0)');
  gradient.addColorStop(0.55, 'rgba(255, 255, 255, 0.45)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0.93)');
  dark.ctx.fillStyle = gradient;
  dark.ctx.fillRect(0, 0, size, size);
  dark.texture.refresh();
}
