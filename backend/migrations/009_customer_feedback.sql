CREATE TABLE IF NOT EXISTS customer_feedback (
  id UUID PRIMARY KEY,
  order_number TEXT NOT NULL,
  products TEXT[] NOT NULL CHECK (cardinality(products) BETWEEN 1 AND 6),
  other_product TEXT NOT NULL DEFAULT '',
  overall_rating SMALLINT NOT NULL CHECK (overall_rating BETWEEN 1 AND 5),
  quality_rating SMALLINT NOT NULL CHECK (quality_rating BETWEEN 1 AND 5),
  fit TEXT NOT NULL CHECK (fit IN ('Runs small', 'True to size', 'Runs large')),
  love_most TEXT NOT NULL,
  improve TEXT NOT NULL DEFAULT '',
  shop_again TEXT NOT NULL CHECK (shop_again IN ('Yes', 'Maybe', 'No')),
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  early_access BOOLEAN NOT NULL DEFAULT FALSE,
  share_permission BOOLEAN NOT NULL DEFAULT FALSE,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS customer_feedback_received_idx
  ON customer_feedback (received_at DESC);

ALTER TABLE owner_email_alerts
  ADD COLUMN IF NOT EXISTS feedback_id UUID UNIQUE REFERENCES customer_feedback(id) ON DELETE CASCADE;

-- Owner alerts now belong to exactly one of: an order inquiry, an inbound email, or customer feedback.
DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  FOR constraint_name IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'owner_email_alerts'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%num_nonnulls%'
  LOOP
    EXECUTE format('ALTER TABLE owner_email_alerts DROP CONSTRAINT %I', constraint_name);
  END LOOP;
END $$;

ALTER TABLE owner_email_alerts
  ADD CONSTRAINT owner_email_alerts_one_source
  CHECK (num_nonnulls(inquiry_id, inbound_email_id, feedback_id) = 1);
