/**
 * The hooded figure you play, and every ghost of one. Each frame is put
 * together from a head, a body and legs, and gets its dark outline in code.
 */
export type Facing = 'front' | 'side' | 'back';

export const HERO_WIDTH = 16;
export const HERO_HEIGHT = 20;
/** Inside the outline. */
const INNER = HERO_WIDTH - 2;
const HEAD_AT = 1;
const BODY_AT = 11;
const LEGS_AT = 17;

const HEADS: Record<Facing, string[]> = {
  front: [
    '.....HHhh.....',
    '...HHhhhhhh...',
    '..HHhhhhhhhC..',
    '..HhXXXXXXhC..',
    '.HhXbbbbbbXhC.',
    '.HhXkkbbkkXhC.',
    '.HhXkkbbkkXhC.',
    '.hhXbbkkbbXhC.',
    '.hhCXBbBbXChC.',
    '..hCCXXXXCCC..',
  ],
  side: [
    '....HHhhh.....',
    '..HHhhhhhhh...',
    '.HHhhhhhhhhC..',
    '.HhhhhXXXXXC..',
    '.HhhhXbbbbbb..',
    '.hhhhXbkkbkk..',
    '.hhhhXbkkbkk..',
    '.hhhCXbbbbkb..',
    '.hhCCXXbBbBb..',
    '..CCCCXXXXX...',
  ],
  back: [
    '.....HHhh.....',
    '...HHhhhhhh...',
    '..HHhhhhhhhC..',
    '..HhhhhhhhhC..',
    '.HhhhhhChhhhC.',
    '.HhhhhhChhhhC.',
    '.HhhhhhChhhhC.',
    '.hhhhhhChhhCC.',
    '.hhhhhCChhhCC.',
    '..hCCCCCCCCC..',
  ],
};

/** Standing, then mid-stride. A small lantern hangs from the belt. */
const BODIES: Record<Facing, [string[], string[]]> = {
  front: [
    ['...hhhyyhhC...', '.HhhChhhhChhC.', '.HhCChhhhCChC.', '.bhCnnYnnnChb.', '..hChhhhhhC.Yy', '..CCXhCCXhCXyn'],
    ['...hhhyyhhC...', '.HhhChhhhChhC.', '.HhCChhhhCChC.', '.bhCnnYnnnChb.', '.hhChhhhhhCYy.', '.CCXhhCXhhCyn.'],
  ],
  side: [
    ['...Chhhhyh....', '..HhhhChhhh...', '..HhhCChhhh...', '..hhCnnbnYn...', '..hhChhhhhC...', '..CCXhhCXhX...'],
    ['...Chhhhyh....', '..HhhhChhhh...', '..HhhCChhhh...', '..hhCnnbnYn...', '.HhhChhhhhC...', 'hCCXhhCXhX....'],
  ],
  back: [
    ['...hhhhhhhC...', '.HhhhhhhhhhhC.', '.HhhhChhhChhC.', '.bhhhChhhChhb.', '..hhChhhhChC..', '..CCXhCXhXCX..'],
    ['...hhhhhhhC...', '.HhhhhhhhhhhC.', '.HhhhChhhChhC.', '.bhhhChhhChhb.', '.hhChhhhChhC..', '.CCXhCXhhXCX..'],
  ],
};

/** One foot forward, passing, the other foot forward. */
const LEGS: Record<Facing, [string[], string[], string[]]> = {
  front: [
    ['....NN..nn....', '....nn........'],
    ['....NN..NN....', '....nn..nn....'],
    ['....nn..NN....', '........nn....'],
  ],
  side: [
    ['...NN...NN....', '..nn....nnn...'],
    ['.....NNN......', '....nn.nn.....'],
    ['....NN.NN.....', '...nnn..nnn...'],
  ],
  back: [
    ['....NN..nn....', '....nn........'],
    ['....NN..NN....', '....nn..nn....'],
    ['....nn..NN....', '........nn....'],
  ],
};

const BALL = [
  '.....HHhh.....',
  '...HHhhhhhh...',
  '..HHhhhhhhhC..',
  '..HhhXXXhhhC..',
  '.HhhXbbbXhhhC.',
  '.HhhXkkbXhhhC.',
  '.hhhXkkbbXhCC.',
  '.hhhhXbBBXhCC.',
  '..hhhCXXXhCC..',
  '..hChhhhhCCX..',
  '...CCnnnnCX...',
  '.....CCXX.....',
];

/** What is left when the hero falls: a skull on a heap of cloak. */
const HEAP = [
  '......bbbb....',
  '.....bkkbkk...',
  '.....bkkbkk...',
  '.....bbbbkb...',
  '..HhhhbBbBhC..',
  '.HhhChhhhhChC.',
  'HhhCChhChhhCCX',
  'hhChhhCCXhhCXX',
];

type Part = [rows: string[], top: number];

/** Later parts cover earlier ones. The outline goes round the lot. */
function compose(...parts: Part[]): string[] {
  const cells = Array.from({ length: HERO_HEIGHT }, () => Array<string>(HERO_WIDTH).fill('.'));
  for (const [rows, top] of parts) {
    rows.forEach((row, y) => {
      if (row.length !== INNER) throw new Error(`Hero part "${row}" is ${row.length} wide, expected ${INNER}`);
      [...row].forEach((char, x) => {
        if (char !== '.') cells[top + y][x + 1] = char;
      });
    });
  }
  const filled = (x: number, y: number) => (cells[y]?.[x] ?? '.') !== '.';
  return cells.map((row, y) => row.map((char, x) =>
    char === '.' && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) ? 'k' : char).join(''));
}

const FACINGS: Facing[] = ['front', 'side', 'back'];

function framesFacing(facing: Facing): [string, string[]][] {
  const head = HEADS[facing];
  const [still, stride] = BODIES[facing];
  const [left, pass, right] = LEGS[facing];
  const stand: Part = [facing === 'side' ? ['.....NNN......', '.....nnnn.....'] : pass, LEGS_AT];
  // The body sinks a little whenever a foot lands.
  const step = (legs: string[]): string[] => compose([legs, LEGS_AT], [stride, BODY_AT + 1], [head, HEAD_AT + 1]);
  return [
    [`${facing}-idle0`, compose(stand, [still, BODY_AT], [head, HEAD_AT])],
    [`${facing}-idle1`, compose(stand, [still, BODY_AT], [head, HEAD_AT + 1])],
    [`${facing}-walk0`, step(left)],
    [`${facing}-walk1`, compose([pass, LEGS_AT], [still, BODY_AT], [head, HEAD_AT])],
    [`${facing}-walk2`, step(right)],
    [`${facing}-walk3`, compose([pass, LEGS_AT], [still, BODY_AT], [head, HEAD_AT])],
  ];
}

export const HERO_FRAMES: Record<string, string[]> = Object.fromEntries([
  ...FACINGS.flatMap(framesFacing),
  ['roll', compose([BALL, 4])],
  ['fallen', compose([HEAP, 11])],
]);

/** Wren is the younger one: shorter, and carries no lantern. */
export const WREN = compose(
  [LEGS.front[1], LEGS_AT],
  [BODIES.front[0].map((row) => `${row.slice(0, 12)}..`).map((row, y) => (y === 3 ? '.bhCnnnnnnChb.' : row)), BODY_AT],
  [HEADS.front, HEAD_AT + 2],
).slice(2);

export const HERO_COLOURS: Record<string, string> = {
  H: '#d4614a', h: '#a8402f', C: '#74283a', X: '#3d1628',
  b: '#efe3c8', B: '#b9a78c', k: '#170f1c',
  y: '#f0b541', Y: '#ffe9a0', n: '#8a5f3f', N: '#553726',
};

/** The same figure, drained of colour. */
export const GHOST_COLOURS: Record<string, string> = {
  H: '#d3f8f3', h: '#9fe0dc', C: '#5fa9b0', X: '#2b6470',
  b: '#f2fffb', B: '#b9dedb', k: '#1d4551',
  y: '#d8fbf4', Y: '#ffffff', n: '#74b8bd', N: '#437f89',
};

export const STRANGER_COLOURS: Record<string, string> = {
  H: '#f0d6fb', h: '#d3a6ea', C: '#8f62b0', X: '#4f2d6d',
  b: '#fdf3ff', B: '#d6bfe2', k: '#331b48',
  y: '#f6e4ff', Y: '#ffffff', n: '#a87cc6', N: '#6d4690',
};

export const WREN_COLOURS: Record<string, string> = {
  ...HERO_COLOURS, H: '#86b4e0', h: '#4f7fb5', C: '#35557f', X: '#1b2b4d',
};
