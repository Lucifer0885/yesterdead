import type { Grid, Point } from './logic/grid';
import type { Theme } from './themes';

export interface Mark extends Point {
  kind: 'hero' | 'stairs' | 'locked' | 'item' | 'heart' | 'xp' | 'own' | 'stranger';
}

/** Canvas pixels per tile. */
const SCALE = 3;

const COLOURS: Record<Mark['kind'], string> = {
  hero: '#ffffff', stairs: '#f0b541', locked: '#f0b541', item: '#a6e06c', heart: '#ff6a52', xp: '#5fd6cf', own: '#9fe0dc', stranger: '#d3a6ea',
};

const canvas = document.getElementById('map') as HTMLCanvasElement;
const context = canvas.getContext('2d') as CanvasRenderingContext2D;
/** The floor seen so far, without the marks. */
const ground = document.createElement('canvas');
const groundContext = ground.getContext('2d') as CanvasRenderingContext2D;

let grid: Grid;
let theme: Theme;

/** Marks are bigger than a tile, or nobody would find them. */
function drawMark({ x, y, kind }: Mark): void {
  const left = x * SCALE - SCALE;
  const top = y * SCALE - SCALE;
  const size = SCALE * 3;
  const block = (inset: number, colour: string) => {
    context.fillStyle = colour;
    context.fillRect(left + inset, top + inset, size - inset * 2, size - inset * 2);
  };
  // A single tile, because there can be a pile of it.
  if (kind === 'xp') {
    block(2, '#0e0918');
    block(3, COLOURS.xp);
    return;
  }
  // A dark rim keeps them apart from pale floors and from each other.
  block(kind === 'item' || kind === 'heart' ? 1 : 0, '#0e0918');
  block(kind === 'item' || kind === 'heart' ? 2 : 1, COLOURS[kind]);
  // Hollow for as long as the stairs are shut.
  if (kind === 'locked') block(3, '#0e0918');
}

/** The map in the corner. It fills in as the player explores. */
export const minimap = {
  start(nextGrid: Grid, nextTheme: Theme, visible: boolean): void {
    grid = nextGrid;
    theme = nextTheme;
    canvas.hidden = !visible;
    // Setting the size also clears them.
    for (const surface of [canvas, ground]) {
      surface.width = grid.width * SCALE;
      surface.height = grid.height * SCALE;
    }
  },

  reveal(tiles: Point[]): void {
    for (const { x, y } of tiles) {
      groundContext.fillStyle = theme.floor;
      groundContext.fillRect(x * SCALE, y * SCALE, SCALE, SCALE);
      groundContext.fillStyle = theme.wallLight;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (grid.isOpen(x + dx, y + dy)) continue;
        // One thin line on the side of the wall.
        groundContext.fillRect(
          x * SCALE + (dx === 1 ? SCALE : dx), y * SCALE + (dy === 1 ? SCALE : dy), dx === 0 ? SCALE : 1, dy === 0 ? SCALE : 1,
        );
      }
    }
  },

  draw(marks: Mark[]): void {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(ground, 0, 0);
    marks.forEach(drawMark);
  },
};
