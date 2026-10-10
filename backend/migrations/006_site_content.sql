CREATE TABLE IF NOT EXISTS site_content_overrides (
  content_key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS site_content_history (
  id BIGSERIAL PRIMARY KEY,
  batch_id UUID NOT NULL,
  content_key TEXT NOT NULL,
  previous_value TEXT,
  new_value TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  undone_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS site_content_history_batch_idx
  ON site_content_history (batch_id);
