CREATE TABLE IF NOT EXISTS customer_quotes (
  id UUID PRIMARY KEY,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  description TEXT NOT NULL,
  total_amount_cents BIGINT NOT NULL CHECK (total_amount_cents > 0),
  paid_amount_cents BIGINT NOT NULL DEFAULT 0 CHECK (
    paid_amount_cents >= 0 AND paid_amount_cents <= total_amount_cents
  ),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency = 'USD'),
  status TEXT NOT NULL DEFAULT 'awaiting_payment'
    CHECK (status IN (
      'awaiting_payment',
      'partially_paid',
      'paid',
      'payment_review_required'
    )),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS customer_quotes_review_idx
  ON customer_quotes (created_at DESC);

CREATE TABLE IF NOT EXISTS quote_payment_links (
  id UUID PRIMARY KEY,
  quote_id UUID NOT NULL REFERENCES customer_quotes(id),
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  payment_kind TEXT NOT NULL CHECK (payment_kind IN ('full', 'deposit', 'installment')),
  status TEXT NOT NULL DEFAULT 'payment_link_pending'
    CHECK (status IN (
      'payment_link_pending',
      'awaiting_payment',
      'paid',
      'payment_link_failed',
      'payment_review_required'
    )),
  square_order_id TEXT UNIQUE,
  square_payment_link_id TEXT UNIQUE,
  payment_url TEXT,
  square_payment_id TEXT UNIQUE,
  customer_email_status TEXT NOT NULL DEFAULT 'not_sent'
    CHECK (customer_email_status IN ('not_sent', 'sending', 'sent', 'send_uncertain')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS quote_payment_links_quote_idx
  ON quote_payment_links (quote_id, created_at DESC);

CREATE TABLE IF NOT EXISTS square_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
