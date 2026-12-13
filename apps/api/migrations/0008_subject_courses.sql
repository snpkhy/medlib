-- The courses (years of study, 1–6) a subject is taught on; a subject can be on several.
-- Existing subjects start on no course: an editor puts them on courses in the admin.
CREATE TABLE subject_courses (
  subject_id TEXT NOT NULL REFERENCES subjects (id) ON DELETE CASCADE,
  course INTEGER NOT NULL CHECK (course BETWEEN 1 AND 6),
  PRIMARY KEY (subject_id, course)
);
