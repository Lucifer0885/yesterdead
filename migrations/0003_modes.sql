-- Every run so far started from nothing, which is what 'grave' means.
ALTER TABLE runs ADD COLUMN mode TEXT NOT NULL DEFAULT 'grave';
DROP INDEX ghosts_by_floor;
CREATE INDEX ghosts_by_floor ON runs (mode, floor, created_at DESC) WHERE habits IS NOT NULL;
