-- Users of the admin and their roles. Cloudflare Access (Google sign-in) proves who someone is;
-- this table decides what they may do. The owner from OWNER_EMAIL is an admin without a row.
CREATE TABLE users (
  email TEXT PRIMARY KEY CHECK (email = lower(email)),
  role TEXT NOT NULL CHECK (role IN ('admin', 'editor', 'viewer')),
  added_by TEXT NOT NULL,
  added_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
