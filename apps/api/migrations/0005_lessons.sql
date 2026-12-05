-- Lessons: study text an editor writes for a topic, read on the website before the topic's test.
-- The text uses the small Markdown syntax described in packages/shared/src/lesson.ts; images in it
-- are files in the MEDIA R2 bucket, named by their hash.
CREATE TABLE lessons (
  subject_id TEXT NOT NULL,
  topic_id TEXT NOT NULL,
  body_uk TEXT NOT NULL,
  body_en TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by TEXT NOT NULL,
  PRIMARY KEY (subject_id, topic_id)
);
