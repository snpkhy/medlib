-- Migration number: 0003 	 what album indexing needs: tagged posts and forwarded groups

-- 1 when the post's own text has hashtags; the rest of its album copies their metadata.
ALTER TABLE materials ADD COLUMN has_hashtags INTEGER NOT NULL DEFAULT 0;

-- media_group_id of the forward that imported the post; it links the items of one forwarded album.
ALTER TABLE materials ADD COLUMN import_group_id TEXT;
CREATE INDEX idx_materials_import_group ON materials (import_group_id);
