/** Talks to the server. The game must stay playable when any of this fails. */
import { cleanName, isArms, isHabits, isId, type Leaderboard, type RunReport, type RunResult, type SharedGhost } from './logic/shared';
import type { Mode } from './logic/modes';
import { isUpgrades } from './logic/upgrades';

const PLAYER_KEY = 'yesterdead.player';
const NAME_KEY = 'yesterdead.name';
const TIMEOUT_MS = 5000;

function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage is switched off, so it only lasts until the page closes.
  }
}

function loadPlayer(): string {
  const saved = recall(PLAYER_KEY);
  if (isId(saved)) return saved;
  const fresh = newId();
  remember(PLAYER_KEY, fresh);
  return fresh;
}

/** crypto.randomUUID is missing on plain http pages, such as a phone on the local network. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

const player = loadPlayer();
let name = recall(NAME_KEY) ?? '';

export const nickname = {
  get: () => name,
  set(value: string): void {
    name = value;
    remember(NAME_KEY, value);
  },
};

async function call<T>(path: string, body?: unknown): Promise<T | null> {
  try {
    const response = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: { 'x-player': player, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      // A run is still sent when the page is closing.
      keepalive: body !== undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Fetched one floor ahead, so going down never waits for the network. */
const waiting = new Map<string, SharedGhost[]>();

export async function fetchGhosts(mode: Mode, floor: number, known: number): Promise<void> {
  const ghosts = await call<SharedGhost[]>(`/api/ghosts?mode=${mode}&floor=${floor}&known=${known}`);
  if (Array.isArray(ghosts)) waiting.set(`${mode} ${floor}`, ghosts.filter((ghost) => isId(ghost.id) && isArms(ghost.arms) && isUpgrades(ghost.upgrades) && isHabits(ghost.habits)));
}

export function takeGhosts(mode: Mode, floor: number): SharedGhost[] {
  const key = `${mode} ${floor}`;
  const ghosts = waiting.get(key) ?? [];
  waiting.delete(key);
  return ghosts;
}

export function sendRun(run: Omit<RunReport, 'player' | 'name'>): Promise<RunResult | null> {
  return call<RunResult>('/api/runs', { ...run, player, name: cleanName(name) } satisfies RunReport);
}

export const fetchLeaderboard = (): Promise<Leaderboard | null> => call<Leaderboard>('/api/leaderboard');
