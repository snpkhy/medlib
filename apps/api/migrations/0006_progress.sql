-- Study progress of the app's users inside Telegram, so that it follows them between devices.
-- The key is the Telegram user id proven by the Mini App's signed init data. `state` is the app's
-- saved State as JSON (answers, days, exams, read lessons, theme and language); the app owns its
-- shape and merges it, the API only checks the outline.
CREATE TABLE progress (
  user_id INTEGER PRIMARY KEY CHECK (user_id > 0),
  state TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
