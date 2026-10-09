CREATE TABLE IF NOT EXISTS gmail_mail_sync (
  mailbox_address TEXT PRIMARY KEY,
  last_received_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE email_reply_drafts
  ADD COLUMN IF NOT EXISTS owner_attention_category TEXT,
  ADD COLUMN IF NOT EXISTS owner_attention_reason TEXT;

CREATE TABLE IF NOT EXISTS owner_email_alerts (
  id UUID PRIMARY KEY,
  inquiry_id UUID UNIQUE REFERENCES order_inquiries(id) ON DELETE CASCADE,
  inbound_email_id BIGINT UNIQUE REFERENCES inbound_emails(id) ON DELETE CASCADE,
  CHECK (num_nonnulls(inquiry_id, inbound_email_id) = 1),
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  locked_until TIMESTAMPTZ,
  last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS owner_email_alerts_delivery_idx
  ON owner_email_alerts (next_attempt_at, created_at)
  WHERE status IN ('pending', 'sending');
