-- Migration number: 0004 	 the course each user last chose in the catalog

-- Until the content API shares the course with the study app (see services/user-course.ts).
CREATE TABLE user_course (
  user_id    INTEGER PRIMARY KEY,
  course     INTEGER NOT NULL CHECK (course BETWEEN 1 AND 6),
  updated_at INTEGER NOT NULL               -- unix seconds
);
