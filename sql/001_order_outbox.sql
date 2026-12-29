-- Run on an isolated Postgres database first. No production migration is applied by this PR.
CREATE TABLE IF NOT EXISTS checkout_quotes (
  request_id uuid PRIMARY KEY,
  stripe_session_id text UNIQUE,
  stripe_payment_intent_id text UNIQUE,
  currency text NOT NULL CHECK (currency='chf'),
  customer_amount_cents integer NOT NULL CHECK (customer_amount_cents>0),
  items_amount_cents integer NOT NULL CHECK (items_amount_cents>0),
  customer_email_sha256 char(64) NOT NULL,
  supplier_usd_cents integer NOT NULL CHECK (supplier_usd_cents>=0),
  usd_to_chf numeric(16,8) NOT NULL CHECK (usd_to_chf>0),
  fx_rate_date date NOT NULL,
  cart_snapshot jsonb NOT NULL,
  sku_snapshot jsonb NOT NULL,
  destination_country char(2) NOT NULL,
  postal_code text NOT NULL,
  logistic_name text NOT NULL,
  quoted_at timestamptz NOT NULL,
  capture_before timestamptz,
  cj_shipment_order_id text,
  cj_pay_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS store_orders (
  stripe_session_id text PRIMARY KEY,
  checkout_request_id uuid UNIQUE REFERENCES checkout_quotes(request_id),
  cj_order_number text NOT NULL UNIQUE,
  cj_order_id text UNIQUE,
  cj_shipment_order_id text,
  state text NOT NULL DEFAULT 'authorized' CHECK (state IN
    ('authorized','creating','reconcile_required','created','paying','supplier_paid','captured','failed')),
  tracking_number text,
  tracking_url text,
  cj_order_status text,
  delivery_issue text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS cj_events (
  cj_message_id text PRIMARY KEY,
  stripe_session_id text NOT NULL REFERENCES store_orders(stripe_session_id),
  received_at timestamptz NOT NULL DEFAULT now()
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
