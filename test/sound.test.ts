import { describe, expect, it } from 'vitest';
import { GHOST_COLOURS, HERO_COLOURS, HERO_FRAMES, HERO_HEIGHT, HERO_WIDTH, STRANGER_COLOURS, WREN, WREN_COLOURS } from '../src/hero-art';
import { BAR, LOOP, type Mood, notesAt, scaleOf, stepSeconds, TUNES } from '../src/logic/score';
import { THEMES } from '../src/themes';

const DRUMS = ['drum', 'brush', 'tick'];

describe('music', () => {
  it('has a tune for every place', () => {
    for (const { id } of THEMES) expect(TUNES).toContain(id);
  });

  it.each(TUNES)('%s stays in key, in range, and never falls silent', (tune) => {
    const scale = scaleOf(tune);
    for (const mood of [0, 1, 2] as Mood[]) {
      for (let bar = 0; bar < LOOP / BAR; bar++) {
        const notes = Array.from({ length: BAR }, (_, beat) => notesAt(tune, bar * BAR + beat, mood)).flat();
        expect(notes.length).toBeGreaterThanOrEqual(3);
        for (const { voice, pitch, length, force } of notes) {
          expect(force).toBeGreaterThan(0);
          expect(length).toBeGreaterThan(0);
          if (DRUMS.includes(voice)) continue;
          expect(scale.has(pitch % 12), `${voice} ${pitch}`).toBe(true);
          expect(pitch).toBeGreaterThanOrEqual(30);
          expect(pitch).toBeLessThanOrEqual(100);
        }
      }
    }
  });

  it('gets busier and faster with danger', () => {
    for (const tune of TUNES) {
      const count = (mood: Mood) => Array.from({ length: LOOP }, (_, step) => notesAt(tune, step, mood).length).reduce((a, b) => a + b);
      expect(count(1)).toBeGreaterThan(count(0));
      expect(count(2)).toBeGreaterThan(count(1));
      expect(stepSeconds(tune, 2)).toBeLessThan(stepSeconds(tune, 0));
    }
  });
});

describe('the hero', () => {
  it('has every frame at the same size, in known colours', () => {
    for (const [name, rows] of Object.entries(HERO_FRAMES)) {
      expect(rows.length, name).toBe(HERO_HEIGHT);
      for (const row of rows) expect(row.length, name).toBe(HERO_WIDTH);
      for (const colours of [HERO_COLOURS, GHOST_COLOURS, STRANGER_COLOURS]) {
        for (const char of rows.join('').replaceAll('.', '')) expect(colours[char], `${name} ${char}`).toBeDefined();
      }
    }
    for (const char of WREN.join('').replaceAll('.', '')) expect(WREN_COLOURS[char]).toBeDefined();
  });
});
