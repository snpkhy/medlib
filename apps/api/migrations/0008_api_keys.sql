-- Personal API keys, so that a tool such as Claude can act for an editor without a browser.
-- Only the SHA-256 hash of a key is stored; the key itself is shown once, when it is made.
CREATE TABLE api_keys (
  id TEXT PRIMARY KEY,
  owner_email TEXT NOT NULL CHECK (owner_email = lower(owner_email)),
  name TEXT NOT NULL,
  -- Hex SHA-256 of the whole key, "mlk_..." included.
  hash TEXT NOT NULL UNIQUE,
  -- The 8 characters after "mlk_", to tell keys apart in a list.
  prefix TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_used_at TEXT,
  revoked_at TEXT
);

CREATE INDEX api_keys_owner ON api_keys (owner_email);

-- The id of the API key a request came with; null for a Cloudflare Access sign-in.
ALTER TABLE logs ADD COLUMN via_key TEXT;
