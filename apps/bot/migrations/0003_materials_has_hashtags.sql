-- Migration number: 0003 	 which post of an album carries the hashtags

-- 1 when the post's own text has hashtags; the rest of its album copies their metadata.
ALTER TABLE materials ADD COLUMN has_hashtags INTEGER NOT NULL DEFAULT 0;
