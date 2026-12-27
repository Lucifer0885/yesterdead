import { describe, expect, it } from 'vitest';
import { WEAPON_IDS } from '../src/entities/weapons';
import { Rng } from '../src/logic/rng';
import { PALETTE } from '../src/textures';
import { UPGRADE_ICONS } from '../src/upgrade-art';
import { describe as textAt, fits, gain, ghostKnows, GROWTH, isKeepsake, isUpgrades, listUpgrades, mostOf, offer, splitXp, UPGRADE_IDS, UPGRADES, type UpgradeId, xpFor } from '../src/logic/upgrades';

describe('experience', () => {
  it('drops in whole pieces that add up', () => {
    for (let xp = 0; xp <= 200; xp++) {
      const pieces = splitXp(xp);
      expect(pieces.reduce((a, b) => a + b, 0)).toBe(xp);
      expect(pieces.length).toBeLessThanOrEqual(14);
      expect(pieces.every((piece) => piece >= 1)).toBe(true);
    }
  });

  it('gives a pick per level and keeps what is left over', () => {
    const start = { level: 1, xp: 0, picks: 0 };
    expect(gain(start, xpFor(1) - 1)).toEqual({ level: 1, xp: xpFor(1) - 1, picks: 0 });
    expect(gain(start, xpFor(1) + xpFor(2) + 3)).toEqual({ level: 3, xp: 3, picks: 2 });
  });
});

describe('offers', () => {
  it('are always different, useful with the weapon in hand, and run out cleanly', () => {
    const rng = new Rng(7);
    for (const weapon of WEAPON_IDS) {
      for (let run = 0; run < 30; run++) {
        const known: UpgradeId[] = [];
        for (;;) {
          const mode = run % 2 ? 'story' : 'grave';
          const options = offer(known, weapon, mode, rng);
          if (options.length === 0) break;
          expect(new Set(options).size).toBe(options.length);
          expect(options.every((id) => fits(id, weapon) && !isKeepsake(id))).toBe(true);
          if (known.length < 2) expect(options.filter((id) => 'weapon' in UPGRADES[id]).length).toBeGreaterThan(0);
          known.push(options[rng.int(0, options.length - 1)]);
          expect(isUpgrades(known)).toBe(true);
        }
        expect(known.length).toBe((weapon === 'bow' ? 29 : 32) - (run % 2 ? 4 : 0));
      }
    }
  });
});

describe('levels', () => {
  it('are there for everything on offer, and never for keepsakes', () => {
    for (const id of UPGRADE_IDS) {
      if (isKeepsake(id)) expect(mostOf(id, 'grave'), id).toBe(1);
      else expect(mostOf(id, 'grave'), id).toBeGreaterThanOrEqual(3);
    }
    for (const [id, levels] of Object.entries(GROWTH)) {
      expect(levels.length, id).toBe(mostOf(id as UpgradeId, 'story'));
      expect(new Set(levels.map((level) => JSON.stringify(level))).size, id).toBe(levels.length);
    }
  });

  it('say something different each time', () => {
    for (const id of UPGRADE_IDS) {
      const most = mostOf(id, 'grave');
      expect(mostOf(id, 'story')).toBeLessThanOrEqual(most);
      const texts = Array.from({ length: most }, (_, i) => textAt(id, i + 1));
      expect(new Set(texts).size, id).toBe(most);
    }
    expect(textAt('edge', 3)).toContain('45%');
  });
});

describe('icons', () => {
  it('are different for every upgrade, fit, and use known colours', () => {
    expect(new Set(UPGRADE_IDS.map((id) => UPGRADE_ICONS[id].join())).size).toBe(UPGRADE_IDS.length);
    for (const id of UPGRADE_IDS) {
      const rows = UPGRADE_ICONS[id];
      expect(rows.length, id).toBeLessThanOrEqual(14);
      expect(rows[0].length, id).toBeLessThanOrEqual(14);
      for (const row of rows) expect(row.length, `${id} ${row}`).toBe(rows[0].length);
      for (const char of rows.join('').replaceAll('.', '')) expect(PALETTE[char], `${id} ${char}`).toBeDefined();
    }
  });
});

describe('ghosts and saves', () => {
  it('ghosts keep only what they can use', () => {
    expect(ghostKnows(['pencil', 'coat'], 'sword')).toEqual([]);
    expect(ghostKnows(['whirl', 'twin', 'riposte', 'heart', 'heart'], 'sword')).toEqual(['whirl', 'heart', 'heart']);
  });

  it('refuses unknown, repeated or endless lists', () => {
    expect(isUpgrades(['heart', 'heart', 'whirl'])).toBe(true);
    for (const bad of [null, {}, ['laser'], Array(4).fill('whirl'), ['coat', 'coat'], Array(6).fill('edge'), [['whirl']]]) expect(isUpgrades(bad)).toBe(false);
  });

  it('shows levels in the list', () => {
    expect(listUpgrades(['heart', 'whirl', 'heart'])).toBe('Extra heart level 2, Whirl');
  });
});
