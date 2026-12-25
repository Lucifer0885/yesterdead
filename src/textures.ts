import type * as Phaser from 'phaser';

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
  wind: ['bb....', '..bb..', '...bb.', '...bbb', '...bbb', '...bb.', '..bb..', 'bb....'],
  spit: ['.yyy.', 'ywwwy', 'ywwwy', 'ywwwy', '.yyy.'],
  note: ['wwwwww..', 'wwwwwww.', 'wSSSSwww', 'wwwwwwww', 'wSSSSSSw', 'wwwwwwww', 'wSSSSSww', 'wwwwwwww', 'wwwwwwww'],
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

const WREN_PALETTE: Record<string, string> = { ...PALETTE, h: '#4f7fb5', C: '#35557f' };
/** Wren is the younger one, so two rows shorter. */
const WREN = SPRITES.player.filter((_, row) => row !== 8 && row !== 11);

export function createTextures(scene: Phaser.Scene): void {
  for (const [key, rows] of Object.entries({ ...SPRITES, ghost: SPRITES.player, stranger: SPRITES.player, wren: WREN })) {
    const palette = key === 'ghost' ? GHOST_PALETTE : key === 'stranger' ? STRANGER_PALETTE : key === 'wren' ? WREN_PALETTE : PALETTE;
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
