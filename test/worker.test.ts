// @ts-nocheck -- runs the Worker in Node, where browser, Node and Workers types overlap.
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { AT_REST, cleanName, WALKED_AWAY } from '../src/logic/shared';
import worker from '../worker/index';

// A real local D1 database, kept in memory.
let proxy;
let env;
let limited = false;

beforeAll(async () => {
  proxy = await getPlatformProxy({ persist: false });
  env = { DB: proxy.env.DB, WRITES: { limit: async () => ({ success: !limited }) } };
  const sql = readdirSync('migrations').sort().map((file) => readFileSync(`migrations/${file}`, 'utf8')).join('\n').replace(/^--.*$/gm, '');
  await env.DB.batch(sql.split(';').filter((part) => part.trim()).map((part) => env.DB.prepare(part)));
}, 30_000);
afterAll(() => proxy?.dispose());
beforeEach(async () => {
  limited = false;
  await env.DB.batch([env.DB.prepare('DELETE FROM runs'), env.DB.prepare('DELETE FROM best')]);
});

const habits = { range: 50, pace: 1, dodge: 0.5, rolls: { toward: 0.2, side: 0.6, away: 0.2 }, strafe: 0.5 };
const run = (changes = {}) => ({
  id: randomUUID(), mode: 'grave', player: randomUUID(), name: 'Ada', floor: 2, kills: 20, killer: 'ram', killerGhost: null,
  arms: { id: 'spear', level: 1 }, upgrades: ['second', 'heart', 'heart'], habits, seconds: 120, ...changes,
});
const post = (body, headers = { 'content-type': 'application/json' }) =>
  worker.fetch(new Request('http://game/api/runs', { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }), env);
const get = async (path, player = '') =>
  (await worker.fetch(new Request(`http://game${path}`, { headers: { 'x-player': player } }), env)).json();

describe('runs', () => {
  it('ranks players by floor, then kills, and keeps only their best', async () => {
    const ada = randomUUID();
    expect(await (await post(run({ player: ada }))).json()).toEqual({ rank: 1, players: 1 });
    expect(await (await post(run({ name: 'Bo', kills: 30 }))).json()).toEqual({ rank: 1, players: 2 });
    expect(await (await post(run({ player: ada, floor: 1, kills: 40 }))).json()).toEqual({ rank: 2, players: 2 });
    await post(run({ player: ada, name: 'Ada L', floor: 3, kills: 3 }));
    const { top } = await get('/api/leaderboard', ada);
    expect(top.map((s) => [s.rank, s.name, s.floor, s.kills, s.you])).toEqual([[1, 'Ada L', 3, 3, true], [2, 'Bo', 2, 30, false]]);
  });

  it('shows your own place when you are outside the top list', async () => {
    for (let i = 0; i < 11; i++) await post(run({ kills: 50 + i }));
    const me = randomUUID();
    await post(run({ player: me, floor: 1, kills: 6 }));
    const board = await get('/api/leaderboard', me);
    expect(board.top).toHaveLength(10);
    expect(board.you).toMatchObject({ rank: 12, kills: 6, you: true });
  });

  it('counts a repeated send once', async () => {
    const ghost = run();
    await post(ghost);
    const loss = run({ killerGhost: ghost.id, killer: 'ghost' });
    await post(loss);
    await post(loss);
    expect((await get('/api/ghosts?mode=grave&floor=2', loss.player))[0].victims).toBe(1);
  });

  it('allows a keepsake for each floor on top of the upgrades', async () => {
    expect((await post(run({ floor: 2, kills: 2, upgrades: ['second', 'pin', 'pencil', 'hymn'] }))).status).toBeLessThan(300);
  });

  it('counts a run the player walked away from, ghost included', async () => {
    expect((await post(run({ killer: WALKED_AWAY }))).status).toBe(201);
    expect(await get('/api/ghosts?mode=grave&floor=2')).toHaveLength(1);
    expect((await get('/api/leaderboard')).top).toHaveLength(1);
  });

  it('refuses runs that could not have happened', async () => {
    const bad = [
      run({ kills: 900 }), run({ floor: 50, seconds: 5 }), run({ kills: 60, seconds: 1 }), run({ floor: 1.5 }), run({ floor: -1 }),
      run({ arms: { id: 'spear', level: 9 } }), run({ arms: { id: 'gun', level: 0 } }), run({ habits: { ...habits, dodge: 7 } }),
      run({ mode: 'easy' }), run({ upgrades: undefined }), run({ upgrades: ['laser'] }), run({ upgrades: Array(4).fill('second') }), run({ kills: 1, upgrades: ['second', 'pin'] }),
      run({ floor: 1, upgrades: ['pencil', 'hymn'] }),
      run({ id: "x'; DROP TABLE runs" }), run({ player: '' }), run({ killer: '<b>' }), null, [], 'nope',
    ];
    for (const body of bad) expect((await post(body)).status, JSON.stringify(body)).toBe(400);
    expect((await post('x'.repeat(5000))).status).toBe(413);
    expect((await post(run(), { 'content-type': 'text/plain' })).status).toBe(415);
    limited = true;
    expect((await post(run())).status).toBe(429);
    expect((await get('/api/leaderboard')).top).toEqual([]);
  });
});

describe('ghosts', () => {
  it('gives other players on that floor only, one ghost each, without their ID', async () => {
    const me = randomUUID();
    const other = run({ name: 'Bo' });
    await post(run({ player: me }));
    await post(other);
    await post(run({ player: other.player, name: 'Bo' }));
    await post(run({ floor: 3 }));
    await post(run({ kills: 4 }));
    const ghosts = await get('/api/ghosts?mode=grave&floor=2', me);
    expect(ghosts).toHaveLength(1);
    expect(ghosts[0]).toMatchObject({ name: 'Bo', arms: { id: 'spear', level: 1 }, upgrades: ['second', 'heart', 'heart'], habits });
    expect(JSON.stringify(ghosts)).not.toContain(other.player);
    expect(JSON.stringify(await get('/api/leaderboard', me))).not.toContain(other.player);
  });

  it('leaves none after a run that ended with the story', async () => {
    expect((await post(run({ killer: AT_REST }))).status).toBe(201);
    expect(await get('/api/ghosts?mode=grave&floor=2')).toEqual([]);
    expect((await get('/api/leaderboard')).top).toHaveLength(1);
  });

  it('keeps the modes apart, and matches Story ghosts to what the player knows', async () => {
    const maxed = ['second', 'pin', 'running', 'heart', 'heart', 'riposte'];
    const response = await post(run({ mode: 'story', name: 'Old hand', kills: 5, upgrades: maxed }));
    expect([response.status, await response.json()]).toEqual([201, null]);
    await post(run({ mode: 'story', name: 'Beginner', upgrades: ['pin'] }));
    await post(run({ name: 'Digger' }));
    const names = async (query) => (await get(`/api/ghosts?floor=2&${query}`)).map((ghost) => ghost.name).sort();
    expect(await names('mode=story&known=0')).toEqual(['Beginner']);
    expect(await names('mode=story&known=4')).toEqual(['Beginner', 'Old hand']);
    expect(await names('mode=grave')).toEqual(['Digger']);
    expect((await get('/api/leaderboard')).top.map((entry) => entry.name)).toEqual(['Digger']);
  });

  it('sends at most two', async () => {
    for (let i = 0; i < 5; i++) await post(run());
    expect(await get('/api/ghosts?mode=grave&floor=2')).toHaveLength(2);
  });

  it('refuses an odd floor or mode', async () => {
    expect((await worker.fetch(new Request('http://game/api/ghosts?floor=2'), env)).status).toBe(400);
    expect((await worker.fetch(new Request('http://game/api/ghosts?floor=abc'), env)).status).toBe(400);
  });
});

describe('names', () => {
  it('cleans up without refusing other languages', () => {
    expect(cleanName('  Zoë   O\'Neil ')).toBe("Zoë O'Neil");
    expect(cleanName('Γιώργος')).toBe('Γιώργος');
    expect(cleanName('<script>alert(1)</script>')).toBe('scriptalert1scri');
    expect(cleanName('💀')).toBe('Nameless');
    expect(cleanName(undefined)).toBe('Nameless');
  });
});
