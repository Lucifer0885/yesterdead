-- Every finished run. Runs with habits also serve as ghosts for other players.
CREATE TABLE runs (
  id TEXT PRIMARY KEY,
  player TEXT NOT NULL,
  name TEXT NOT NULL,
  floor INTEGER NOT NULL,
  kills INTEGER NOT NULL,
  killer TEXT NOT NULL,
  weapon TEXT NOT NULL,
  level INTEGER NOT NULL,
  habits TEXT,
  victims INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX ghosts_by_floor ON runs (floor, created_at DESC) WHERE habits IS NOT NULL;

-- Each player's best run, so the leaderboard never has to read every run.
CREATE TABLE best (
  player TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  floor INTEGER NOT NULL,
  kills INTEGER NOT NULL,
  weapon TEXT NOT NULL,
  level INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX best_order ON best (floor DESC, kills DESC, created_at);
