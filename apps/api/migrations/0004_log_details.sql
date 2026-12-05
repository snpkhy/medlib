-- More detail for each log entry, so that an entry explains itself to an editor and to a developer:
-- the request it came from, how long it took, whether something was created, changed or deleted,
-- which fields changed, and technical details of a failure.
ALTER TABLE logs ADD COLUMN request_id TEXT;
ALTER TABLE logs ADD COLUMN duration_ms INTEGER;
ALTER TABLE logs ADD COLUMN action TEXT CHECK (action IN ('created', 'updated', 'deleted'));
-- JSON array of {field, from?, to?}; `from` and `to` only for short values.
ALTER TABLE logs ADD COLUMN changes TEXT;
-- For a server failure: the error and where it was thrown. Never shown to the caller.
ALTER TABLE logs ADD COLUMN details TEXT;
