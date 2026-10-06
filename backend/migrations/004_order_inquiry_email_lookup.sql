CREATE INDEX IF NOT EXISTS order_inquiries_customer_email_received_idx
  ON order_inquiries (lower(customer_email), received_at DESC);
