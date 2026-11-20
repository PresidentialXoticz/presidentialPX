CREATE TABLE email_classifications (
  inbound_email_id BIGINT PRIMARY KEY REFERENCES inbound_emails(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('customer_inquiry', 'owner_attention', 'financial', 'promotional', 'suspected_spam', 'uncertain', 'unclassified')),
  reason TEXT NOT NULL,
  classified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  corrected_category TEXT CHECK (corrected_category IN ('customer_inquiry', 'owner_attention', 'financial', 'promotional', 'suspected_spam', 'uncertain')),
  corrected_at TIMESTAMPTZ
);

INSERT INTO email_classifications (inbound_email_id, category, reason)
SELECT id, 'unclassified', 'Received before classification was enabled.'
FROM inbound_emails;

CREATE INDEX email_classifications_category_idx ON email_classifications (category);
