-- Study content: subjects → topics → questions, plus mock exams.
-- `position` orders rows inside their parent; `updated_by` is the editor's email from Access.

CREATE TABLE subjects (
  id TEXT PRIMARY KEY,
  name_uk TEXT NOT NULL,
  name_en TEXT,
  position INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT
);

CREATE TABLE topics (
  subject_id TEXT NOT NULL REFERENCES subjects (id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  num TEXT,
  title_uk TEXT NOT NULL,
  title_en TEXT,
  position INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT,
  PRIMARY KEY (subject_id, id)
);

CREATE TABLE questions (
  subject_id TEXT NOT NULL,
  topic_id TEXT NOT NULL,
  n TEXT NOT NULL,
  position INTEGER NOT NULL,
  q TEXT NOT NULL,
  -- JSON arrays of strings, one entry per option.
  options TEXT NOT NULL,
  explanations TEXT NOT NULL,
  -- Index of the correct option.
  answer INTEGER NOT NULL,
  -- JSON {"q","o","e"} with the English version, or NULL.
  en TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT,
  PRIMARY KEY (subject_id, topic_id, n),
  FOREIGN KEY (subject_id, topic_id) REFERENCES topics (subject_id, id) ON DELETE CASCADE
);

CREATE TABLE exams (
  id TEXT PRIMARY KEY,
  name_uk TEXT NOT NULL,
  name_en TEXT,
  -- JSON array of subject ids.
  subjects TEXT NOT NULL,
  position INTEGER NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT
);
