CREATE TABLE IF NOT EXISTS site_images (
  id UUID PRIMARY KEY,
  slot TEXT NOT NULL CHECK (slot IN ('hero', 'gallery')),
  object_key TEXT NOT NULL,
  content_type TEXT NOT NULL,
  alt_text TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS site_images_active_idx
  ON site_images (slot, created_at)
  WHERE deleted_at IS NULL;
