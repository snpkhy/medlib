-- When the user last reset their progress, ISO 8601 in UTC. The app drops anything older that a
-- device still holds, so that merging cannot bring it back. A reset keeps the row, with `state`
-- set to the JSON `null`.
ALTER TABLE progress ADD COLUMN reset_at TEXT;
