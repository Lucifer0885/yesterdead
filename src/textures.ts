import type * as Phaser from 'phaser';

export const TILE = 16;

/** Tile numbers in the 'tiles' sheet. */
export const Tiles = { wallTop: 0, wallFace: 1, floor: [2, 3, 4] } as const;

const PALETTE: Record<string, string> = {
  h: '#a8402f', // player's cloak
  C: '#6d2430',
  b: '#efe3c8', // bone
  k: '#1b1420',
  g: '#7f9a62', // husk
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
};

const SPRITES: Record<string, string[]> = {
  player: [
    '....hhhh....',
    '...hhhhhh...',
    '..hhhhhhhh..',
    '..hhbbbbhh..',
    '..hbkbbkbh..',
    '..hbbbbbbh..',
    '...hbbbbh...',
    '..hhhhhhhh..',
    '.hhhhhhhhhh.',
    '.hChhhhhhCh.',
    '.hChhhhhhCh.',
    '..hhhhhhhh..',
    '..CCCCCCCC..',
    '...kk..kk...',
  ],
  husk: [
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
  ],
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
  spit: ['.yyy.', 'ywwwy', 'ywwwy', 'ywwwy', '.yyy.'],
  heart: ['.hh.hh.', 'hbhhhhh', 'hhhhhhh', '.hhhhh.', '..hhh..', '...h...'],
};

function context(scene: Phaser.Scene, key: string, width: number, height: number) {
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) throw new Error(`Could not create texture ${key}`);
  return { texture, ctx: texture.getContext() };
}

/** The player's own shape, drained of colour. */
const GHOST_PALETTE: Record<string, string> = { ...PALETTE, h: '#9fe0dc', C: '#5fa9b0', b: '#f2fffb', k: '#23505c' };

/** Other players' ghosts. */
const STRANGER_PALETTE: Record<string, string> = { ...PALETTE, h: '#d3a6ea', C: '#8f62b0', b: '#fdf3ff', k: '#3e2356' };

export function createTextures(scene: Phaser.Scene): void {
  for (const [key, rows] of Object.entries({ ...SPRITES, ghost: SPRITES.player, stranger: SPRITES.player })) {
    const palette = key === 'ghost' ? GHOST_PALETTE : key === 'stranger' ? STRANGER_PALETTE : PALETTE;
    const width = rows[0].length;
    const { texture, ctx } = context(scene, key, width, rows.length);
    rows.forEach((row, y) => {
      if (row.length !== width) throw new Error(`Sprite ${key}, row ${y}: ${row.length} wide, expected ${width}`);
      [...row].forEach((char, x) => {
        if (char === '.') return;
        ctx.fillStyle = palette[char];
        ctx.fillRect(x, y, 1, 1);
      });
    });
    texture.refresh();
  }

  createTiles(scene);
  createStairs(scene);

  const shadow = context(scene, 'shadow', 14, 6);
  shadow.ctx.fillStyle = 'rgba(8, 5, 14, 0.5)';
  shadow.ctx.fillRect(2, 0, 10, 6);
  shadow.ctx.fillRect(0, 2, 14, 2);
  shadow.ctx.fillRect(1, 1, 12, 4);
  shadow.texture.refresh();

  const speck = context(scene, 'speck', 2, 2);
  speck.ctx.fillStyle = '#ffffff';
  speck.ctx.fillRect(0, 0, 2, 2);
  speck.texture.refresh();

  // Lantern light: clear around the player, dark further out.
  const size = 1400;
  const dark = context(scene, 'dark', size, size);
  const gradient = dark.ctx.createRadialGradient(size / 2, size / 2, 60, size / 2, size / 2, 240);
  gradient.addColorStop(0, 'rgba(14, 9, 24, 0)');
  gradient.addColorStop(0.55, 'rgba(14, 9, 24, 0.45)');
  gradient.addColorStop(1, 'rgba(14, 9, 24, 0.93)');
  dark.ctx.fillStyle = gradient;
  dark.ctx.fillRect(0, 0, size, size);
  dark.texture.refresh();
}

function createTiles(scene: Phaser.Scene): void {
  const { texture, ctx } = context(scene, 'tiles', TILE * 5, TILE);
  const rect = (tile: number, x: number, y: number, w: number, h: number, colour: string) => {
    ctx.fillStyle = colour;
    ctx.fillRect(tile * TILE + x, y, w, h);
  };
  rect(Tiles.wallTop, 0, 0, 16, 16, '#1c1528');

  rect(Tiles.wallFace, 0, 0, 16, 16, '#4a3d5c');
  rect(Tiles.wallFace, 0, 0, 16, 2, '#7a6a88');
  for (const y of [6, 11]) rect(Tiles.wallFace, 0, y, 16, 1, '#2f2640');
  rect(Tiles.wallFace, 7, 2, 1, 4, '#2f2640');
  rect(Tiles.wallFace, 3, 7, 1, 4, '#2f2640');
  rect(Tiles.wallFace, 12, 7, 1, 4, '#2f2640');
  rect(Tiles.wallFace, 8, 12, 1, 4, '#2f2640');
  rect(Tiles.wallFace, 0, 14, 16, 2, '#2f2640');

  for (const tile of Tiles.floor) {
    rect(tile, 0, 0, 16, 16, '#564a5e');
    rect(tile, 0, 15, 16, 1, '#4b4054');
    rect(tile, 15, 0, 1, 16, '#4b4054');
  }
  rect(Tiles.floor[1], 3, 4, 2, 1, '#6a5d70');
  rect(Tiles.floor[1], 10, 10, 3, 1, '#4b4054');
  rect(Tiles.floor[2], 4, 3, 1, 4, '#443a4d');
  rect(Tiles.floor[2], 5, 6, 3, 1, '#443a4d');
  rect(Tiles.floor[2], 7, 7, 1, 4, '#443a4d');
  texture.refresh();
}

function createStairs(scene: Phaser.Scene): void {
  const { texture, ctx } = context(scene, 'stairs', 24, 20);
  ctx.fillStyle = '#7a6a88';
  ctx.fillRect(0, 0, 24, 20);
  ['#5f5170', '#483c58', '#322942', '#1f182c', '#0f0a18'].forEach((colour, step) => {
    ctx.fillStyle = colour;
    ctx.fillRect(2 + step * 4, 2, 24 - 4 - step * 4, 16);
  });
  texture.refresh();
}
