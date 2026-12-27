import type { Layout } from './logic/dungeon';

/** Drifting specks that give a place its air. Speeds are pixels per second. */
export interface Drift {
  colour: number;
  alpha: number;
  speedX: [number, number];
  speedY: [number, number];
  everyMs: number;
}

export interface Theme {
  id: string;
  name: string;
  layout: Layout;
  /** Colour of the dark beyond the lantern. */
  night: number;
  wallTop: string;
  wall: string;
  wallLight: string;
  wallDark: string;
  wallStyle: 'brick' | 'arches' | 'roots' | 'plates' | 'ice';
  floor: string;
  floorLine: string;
  floorLight: string;
  floorDark: string;
  floorStyle: 'slabs' | 'checks' | 'earth' | 'plates';
  /** Colours of the occasional floor detail, main one first. */
  detail: [string, string];
  detailStyle: 'bones' | 'puddle' | 'grass' | 'embers' | 'snow';
  drift: Drift;
  /** The boss's floor: a wash over the tiles, and the cracks in it. */
  lair: { wash: number; line: number };
}

/**
 * One place per floor, starting again after the last. Floors stay dark and
 * muted: the player, enemies, ghosts and yellow warnings must stand out.
 */
export const THEMES: Theme[] = [
  {
    id: 'crypt', name: 'The Crypt',
    layout: { roomWidth: [8, 13], roomHeight: [7, 11], pillars: 0, ragged: 0 },
    night: 0x0e0918, wallTop: '#1c1528', wall: '#4a3d5c', wallLight: '#7a6a88', wallDark: '#2f2640', wallStyle: 'brick',
    floor: '#564a5e', floorLine: '#4b4054', floorLight: '#6a5d70', floorDark: '#443a4d', floorStyle: 'slabs',
    detail: ['#b8ab98', '#84786f'], detailStyle: 'bones',
    drift: { colour: 0xb8a9c4, alpha: 0.35, speedX: [-6, 6], speedY: [-5, 5], everyMs: 160 },
    lair: { wash: 0x2b211c, line: 0x8a7a84 },
  },
  {
    id: 'chapel', name: 'The Drowned Chapel',
    layout: { roomWidth: [10, 14], roomHeight: [9, 12], pillars: 0.75, ragged: 0 },
    night: 0x04121a, wallTop: '#0c2029', wall: '#2f5a5e', wallLight: '#6d9a90', wallDark: '#1b3c44', wallStyle: 'arches',
    floor: '#37535a', floorLine: '#2e474f', floorLight: '#456369', floorDark: '#2a4149', floorStyle: 'checks',
    detail: ['#1f6c7c', '#5fb0b4'], detailStyle: 'puddle',
    drift: { colour: 0x8fd0cf, alpha: 0.45, speedX: [-3, 3], speedY: [-20, -9], everyMs: 170 },
    lair: { wash: 0x0a3440, line: 0x5fb0b4 },
  },
  {
    id: 'garden', name: 'The Root Garden',
    layout: { roomWidth: [8, 12], roomHeight: [7, 10], pillars: 0.15, ragged: 0.6 },
    night: 0x0a1009, wallTop: '#131b12', wall: '#4b4030', wallLight: '#58753c', wallDark: '#2c271e', wallStyle: 'roots',
    floor: '#4a4436', floorLine: '#433d30', floorLight: '#5a5341', floorDark: '#3a3529', floorStyle: 'earth',
    detail: ['#58753c', '#7d9a4c'], detailStyle: 'grass',
    drift: { colour: 0xd9e88a, alpha: 0.7, speedX: [-12, 12], speedY: [-9, 9], everyMs: 260 },
    lair: { wash: 0x1a2412, line: 0x7d5a3a },
  },
  {
    id: 'foundry', name: 'The Foundry',
    layout: { roomWidth: [11, 15], roomHeight: [7, 9], pillars: 0.4, ragged: 0 },
    night: 0x140806, wallTop: '#1f1210', wall: '#543a34', wallLight: '#94604a', wallDark: '#31201d', wallStyle: 'plates',
    floor: '#45404a', floorLine: '#36323a', floorLight: '#59535f', floorDark: '#2d2930', floorStyle: 'plates',
    detail: ['#c2431f', '#f08a3c'], detailStyle: 'embers',
    drift: { colour: 0xff8a45, alpha: 0.8, speedX: [-8, 14], speedY: [-42, -18], everyMs: 110 },
    lair: { wash: 0x180d0c, line: 0xf08a3c },
  },
  {
    id: 'winter', name: 'The Winter Hall',
    layout: { roomWidth: [9, 14], roomHeight: [8, 12], pillars: 0.3, ragged: 0.25 },
    night: 0x0a1020, wallTop: '#18213a', wall: '#52668c', wallLight: '#c3d4e6', wallDark: '#34436a', wallStyle: 'ice',
    floor: '#4c597a', floorLine: '#424e6d', floorLight: '#5f6e90', floorDark: '#3b4664', floorStyle: 'slabs',
    detail: ['#b4c5da', '#8b9fbd'], detailStyle: 'snow',
    drift: { colour: 0xe6eff8, alpha: 0.75, speedX: [-16, -4], speedY: [14, 32], everyMs: 60 },
    lair: { wash: 0x14264a, line: 0x8fb8e8 },
  },
];

export const themeFor = (floor: number): Theme => THEMES[(floor - 1) % THEMES.length];
