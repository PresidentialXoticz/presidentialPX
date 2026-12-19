CREATE TABLE website_analytics_events (
  event_id UUID PRIMARY KEY,
  session_id UUID NOT NULL,
  event_type TEXT NOT NULL CHECK (
    event_type IN ('page_view', 'navigation', 'cta_click', 'form_start', 'inquiry_submit')
  ),
  page TEXT NOT NULL CHECK (page IN ('home', 'services', 'about', 'creed', 'order', 'feedback')),
  action TEXT CHECK (
    action IS NULL OR action IN (
      'top', 'benefits', 'collection', 'closing', 'services', 'about', 'creed', 'order',
      'hero_order', 'services_order', 'form', 'feedback'
    )
  ),
  referrer_host TEXT CHECK (referrer_host IS NULL OR length(referrer_host) <= 253),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX website_analytics_events_occurred_idx
  ON website_analytics_events (occurred_at DESC);

CREATE INDEX website_analytics_events_session_idx
  ON website_analytics_events (session_id, occurred_at DESC);
