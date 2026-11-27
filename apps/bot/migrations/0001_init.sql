-- Migration number: 0001 	 initial schema

CREATE TABLE subjects (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  slug       TEXT NOT NULL UNIQUE,          -- 'anatomy'
  name       TEXT NOT NULL,                 -- 'Анатомія' (display name, Ukrainian)
  aliases    TEXT NOT NULL DEFAULT '[]',    -- JSON array of hashtags without '#', lowercase
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE materials (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id       INTEGER NOT NULL UNIQUE,   -- post ID in the channel
  media_group_id   TEXT,                      -- for albums
  file_id          TEXT,
  file_unique_id   TEXT,
  file_name        TEXT,
  mime_type        TEXT,
  file_size        INTEGER,
  title            TEXT,                      -- file_name or first line of text
  caption          TEXT,                      -- caption/text with hashtags stripped
  subject_id       INTEGER REFERENCES subjects(id),
  course           INTEGER,                   -- 1..6
  type             TEXT,                      -- English key, see lib/hashtags.ts
  tags             TEXT NOT NULL DEFAULT '[]', -- JSON array of unrecognized hashtags
  is_hidden        INTEGER NOT NULL DEFAULT 0, -- hidden by an admin
  is_deleted       INTEGER NOT NULL DEFAULT 0, -- post is gone from the channel
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_materials_browse ON materials (course, subject_id, type) WHERE is_hidden = 0 AND is_deleted = 0;
CREATE INDEX idx_materials_media_group ON materials (media_group_id);

CREATE TABLE membership_cache (
  user_id    INTEGER PRIMARY KEY,
  is_member  INTEGER NOT NULL,
  checked_at INTEGER NOT NULL               -- unix seconds
);

-- Full-text search. Contentless; rowid = materials.id.
-- Kept in sync by the materials service (services/materials.ts), not triggers.
-- contentless_delete=1 allows DELETE / INSERT OR REPLACE by rowid.
CREATE VIRTUAL TABLE materials_fts USING fts5(
  title, caption, tags, subject_name,
  content='',
  contentless_delete=1,
  tokenize = 'unicode61 remove_diacritics 2'
);
