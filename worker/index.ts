import type { WeaponId } from '../src/entities/weapons';
import { AT_REST, isHabits, isId, GHOST_LEAD, KILLS_FOR_GHOST, type Leaderboard, readRun, type RunResult, type Score, type SharedGhost } from '../src/logic/shared';
import { isMode } from '../src/logic/modes';
import { isUpgrades } from '../src/logic/upgrades';

export interface Env {
  DB: D1Database;
  WRITES: RateLimit;
}

const MAX_BODY = 4096;
const TOP = 10;
/** Ghosts are drawn from this many recent ones, so old styles fade out. */
const GHOST_POOL = 40;

interface BestRow {
  player: string;
  name: string;
  floor: number;
  kills: number;
  weapon: WeaponId;
  level: number;
  created_at: number;
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}

const refuse = (status: number, error: string) => json({ error }, status);

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    try {
      switch (`${request.method} ${url.pathname}`) {
        case 'GET /api/ghosts':
          return await ghosts(request, url, env);
        case 'GET /api/leaderboard':
          return await leaderboard(request, env);
        case 'POST /api/runs':
          return await addRun(request, env);
        default:
          return refuse(404, 'Not found');
      }
    } catch (error) {
      console.error(error);
      return refuse(500, 'Something went wrong');
    }
  },
} satisfies ExportedHandler<Env>;

/** The player's ID travels in a header, which keeps it out of URLs and logs of them. */
function playerOf(request: Request): string {
  const player = request.headers.get('x-player');
  return isId(player) ? player : '';
}

async function ghosts(request: Request, url: URL, env: Env): Promise<Response> {
  const floor = Number(url.searchParams.get('floor'));
  if (!Number.isInteger(floor) || floor < 1 || floor > 999) return refuse(400, 'Unknown floor');
  const mode = url.searchParams.get('mode');
  if (!isMode(mode)) return refuse(400, 'Unknown mode');
  // In Fresh Grave everybody started equal, so any ghost will do.
  const known = Number(url.searchParams.get('known'));
  const most = mode === 'story' ? (Number.isInteger(known) && known > 0 ? known : 0) + GHOST_LEAD : 99;
  const { results } = await env.DB.prepare(
    `SELECT id, player, name, weapon, level, upgrades, habits, victims FROM runs
     WHERE habits IS NOT NULL AND mode = ?4 AND floor = ?1 AND player != ?2 AND json_array_length(upgrades) <= ?5
     ORDER BY created_at DESC LIMIT ?3`,
  )
    .bind(floor, playerOf(request), GHOST_POOL, mode, most)
    .all<{ id: string; player: string; name: string; weapon: WeaponId; level: number; upgrades: string; habits: string; victims: number }>();

  const chosen: SharedGhost[] = [];
  const players = new Set<string>();
  const pool = [...results];
  while (pool.length > 0 && chosen.length < 2) {
    const [row] = pool.splice(Math.floor(Math.random() * pool.length), 1);
    const habits: unknown = JSON.parse(row.habits);
    const upgrades: unknown = JSON.parse(row.upgrades);
    if (players.has(row.player) || !isHabits(habits) || !isUpgrades(upgrades)) continue;
    players.add(row.player);
    chosen.push({ id: row.id, name: row.name, arms: { id: row.weapon, level: row.level }, upgrades, habits, victims: row.victims });
  }
  return json(chosen);
}

const BEATS = '(floor > ?1 OR (floor = ?1 AND (kills > ?2 OR (kills = ?2 AND created_at < ?3))))';

async function rankOf(env: Env, row: BestRow): Promise<RunResult> {
  const counts = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM best WHERE ${BEATS}) AS ahead, (SELECT COUNT(*) FROM best) AS players`,
  )
    .bind(row.floor, row.kills, row.created_at)
    .first<{ ahead: number; players: number }>();
  return { rank: (counts?.ahead ?? 0) + 1, players: counts?.players ?? 1 };
}

const bestOf = (env: Env, player: string) =>
  env.DB.prepare('SELECT * FROM best WHERE player = ?').bind(player).first<BestRow>();

async function leaderboard(request: Request, env: Env): Promise<Response> {
  const player = playerOf(request);
  const { results } = await env.DB.prepare(
    'SELECT * FROM best ORDER BY floor DESC, kills DESC, created_at LIMIT ?',
  )
    .bind(TOP)
    .all<BestRow>();
  const score = (row: BestRow, rank: number): Score => ({
    rank, name: row.name, floor: row.floor, kills: row.kills, arms: { id: row.weapon, level: row.level }, you: row.player === player,
  });
  const board: Leaderboard = { top: results.map((row, index) => score(row, index + 1)), you: null };
  if (player && !board.top.some((entry) => entry.you)) {
    const best = await bestOf(env, player);
    if (best) board.you = score(best, (await rankOf(env, best)).rank);
  }
  return json(board);
}

async function addRun(request: Request, env: Env): Promise<Response> {
  // Asking for JSON also stops other sites from posting here through a visitor's browser.
  if (!request.headers.get('content-type')?.startsWith('application/json')) return refuse(415, 'Send JSON');
  const { success } = await env.WRITES.limit({ key: request.headers.get('cf-connecting-ip') ?? 'local' });
  if (!success) return refuse(429, 'Too many runs, wait a minute');
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return refuse(413, 'Too large');
  const body = await request.text();
  if (body.length > MAX_BODY) return refuse(413, 'Too large');
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return refuse(400, 'Not valid JSON');
  }
  const run = readRun(data);
  if (!run) return refuse(400, 'That run does not add up');

  const now = Date.now();
  const { id: weapon, level } = run.arms;
  const habits = run.kills >= KILLS_FOR_GHOST && run.killer !== AT_REST ? JSON.stringify(run.habits) : null;
  const added = await env.DB.prepare(
    `INSERT INTO runs (id, player, name, floor, kills, killer, weapon, level, habits, created_at, upgrades, mode)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12) ON CONFLICT (id) DO NOTHING`,
  )
    .bind(run.id, run.player, run.name, run.floor, run.kills, run.killer, weapon, level, habits, now, JSON.stringify(run.upgrades), run.mode)
    .run();

  if (added.meta.changes > 0) {
    const updates = [];
    // Only Fresh Grave is ranked. A place in Story would mostly count hours played.
    if (run.mode === 'grave') updates.push(
      env.DB.prepare(
        `INSERT INTO best (player, name, floor, kills, weapon, level, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT (player) DO UPDATE SET
           floor = excluded.floor, kills = excluded.kills, weapon = excluded.weapon,
           level = excluded.level, created_at = excluded.created_at
         WHERE excluded.floor > best.floor OR (excluded.floor = best.floor AND excluded.kills > best.kills)`,
      ).bind(run.player, run.name, run.floor, run.kills, weapon, level, now),
      // A new nickname applies even when the score is not a new best.
      env.DB.prepare('UPDATE best SET name = ?1 WHERE player = ?2 AND name != ?1').bind(run.name, run.player),
    );
    if (run.killerGhost) {
      updates.push(
        env.DB.prepare('UPDATE runs SET victims = victims + 1 WHERE id = ?1 AND player != ?2 AND floor = ?3 AND habits IS NOT NULL')
          .bind(run.killerGhost, run.player, run.floor),
      );
    }
    if (updates.length > 0) await env.DB.batch(updates);
  }
  if (run.mode !== 'grave') return json(null, 201);
  const best = await bestOf(env, run.player);
  return json(best ? await rankOf(env, best) : { rank: 1, players: 1 }, 201);
}
