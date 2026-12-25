import '@fontsource/pixelify-sans/400.css';
import '@fontsource/pixelify-sans/600.css';
import './style.css';
import * as Phaser from 'phaser';
import { DungeonScene } from './scenes/dungeon-scene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#0e0918',
  pixelArt: true,
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  physics: { default: 'arcade' },
  audio: { noAudio: true },
  scene: DungeonScene,
});

// Lets browser checks reach the running game. Not in production builds.
if (import.meta.env.DEV) Object.assign(window, { game });
