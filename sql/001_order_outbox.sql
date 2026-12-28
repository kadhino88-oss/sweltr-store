-- Run on an isolated Postgres database first. No production migration is applied by this PR.
CREATE TABLE IF NOT EXISTS store_orders (
  stripe_session_id text PRIMARY KEY,
  cj_order_number text NOT NULL UNIQUE,
  cj_order_id text UNIQUE,
  cj_shipment_order_id text,
  state text NOT NULL DEFAULT 'authorized' CHECK (state IN
    ('authorized','creating','reconcile_required','created','paying','supplier_paid','captured','failed')),
  tracking_number text,
  tracking_url text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS stripe_events (
  stripe_event_id text PRIMARY KEY,
  stripe_session_id text NOT NULL REFERENCES store_orders(stripe_session_id),
  received_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS order_outbox (
  id bigserial PRIMARY KEY,
  stripe_session_id text NOT NULL REFERENCES store_orders(stripe_session_id),
  action text NOT NULL CHECK (action IN ('reconcile_cj','create_cj','pay_cj','capture_stripe','sync_tracking')),
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','leased','done','blocked')),
  lease_token uuid,
  leased_until timestamptz,
  available_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (stripe_session_id, action)
);
CREATE INDEX IF NOT EXISTS order_outbox_claim_idx ON order_outbox(state, available_at, leased_until, id);
