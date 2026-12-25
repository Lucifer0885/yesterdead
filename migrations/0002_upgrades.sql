-- What the player had learned, as a JSON list, so a ghost can use it.
ALTER TABLE runs ADD COLUMN upgrades TEXT NOT NULL DEFAULT '[]';
