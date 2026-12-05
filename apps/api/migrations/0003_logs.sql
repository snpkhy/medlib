-- What happened in the admin and on the server, for the "Logs" page: content and user changes,
-- refused changes with the reason, and server failures. Entries older than 30 days are removed.
CREATE TABLE logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  level TEXT NOT NULL CHECK (level IN ('info', 'warn', 'error')),
  -- Email of the signed-in person, when there is one.
  actor TEXT,
  method TEXT NOT NULL,
  -- Path below /v1/, e.g. "admin/questions/anatomy/topic1/1.1".
  target TEXT NOT NULL,
  status INTEGER NOT NULL,
  message TEXT
);

CREATE INDEX logs_at ON logs (at);
CREATE INDEX logs_level ON logs (level, id);
