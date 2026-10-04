CREATE TABLE IF NOT EXISTS order_inquiries (
  id UUID PRIMARY KEY,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  order_type TEXT NOT NULL,
  garment TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 100000),
  color TEXT NOT NULL DEFAULT '',
  size_details TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  rush_order BOOLEAN NOT NULL DEFAULT FALSE,
  design_object_key TEXT NOT NULL UNIQUE,
  design_file_name TEXT NOT NULL,
  design_file_size BIGINT NOT NULL CHECK (design_file_size BETWEEN 1 AND 10485760),
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS order_inquiries_received_idx
  ON order_inquiries (received_at DESC);
