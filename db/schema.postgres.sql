-- Cosign — Production PostgreSQL Schema
-- Mirrors the embedded SQLite schema in src/lib/db.ts for 1-minute self-hosted Postgres deployment.

CREATE TABLE IF NOT EXISTS proposals (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  agency_name TEXT NOT NULL,
  agency_email TEXT NOT NULL DEFAULT '',
  agency_website TEXT NOT NULL DEFAULT '',
  client_name TEXT NOT NULL,
  client_company TEXT NOT NULL,
  client_email TEXT NOT NULL DEFAULT '',
  cover_accent TEXT NOT NULL DEFAULT 'veridian',
  currency TEXT NOT NULL DEFAULT 'USD',
  tax_bps INTEGER NOT NULL DEFAULT 0 CHECK (tax_bps >= 0 AND tax_bps <= 10000),
  deposit_percent INTEGER NOT NULL DEFAULT 50 CHECK (deposit_percent >= 0 AND deposit_percent <= 100),
  valid_until DATE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','viewed','signed','paid')),
  blocks_json JSONB NOT NULL,
  pricing_items_json JSONB NOT NULL,
  estimated_total_cents BIGINT NOT NULL DEFAULT -1,
  view_count INTEGER NOT NULL DEFAULT 0,
  last_viewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS acceptance_receipts (
  id TEXT PRIMARY KEY,
  proposal_id TEXT NOT NULL UNIQUE REFERENCES proposals(id) ON DELETE RESTRICT,
  proposal_slug TEXT NOT NULL,
  proposal_title TEXT NOT NULL,
  currency TEXT NOT NULL,
  signer_name TEXT NOT NULL,
  signer_email TEXT NOT NULL,
  signer_title TEXT NOT NULL DEFAULT '',
  signer_company TEXT NOT NULL DEFAULT '',
  signature_type TEXT NOT NULL CHECK (signature_type IN ('drawn','typed')),
  signature_data TEXT NOT NULL,
  signature_sha256 TEXT NOT NULL,
  selected_items_json JSONB NOT NULL,
  one_time_subtotal_cents BIGINT NOT NULL CHECK (one_time_subtotal_cents >= 0),
  monthly_subtotal_cents BIGINT NOT NULL CHECK (monthly_subtotal_cents >= 0),
  subtotal_cents BIGINT NOT NULL CHECK (subtotal_cents >= 0),
  tax_bps INTEGER NOT NULL CHECK (tax_bps >= 0 AND tax_bps <= 10000),
  tax_cents BIGINT NOT NULL CHECK (tax_cents >= 0),
  total_cents BIGINT NOT NULL CHECK (total_cents = subtotal_cents + tax_cents),
  deposit_percent INTEGER NOT NULL CHECK (deposit_percent >= 0 AND deposit_percent <= 100),
  deposit_cents BIGINT NOT NULL CHECK (deposit_cents >= 0 AND deposit_cents <= total_cents),
  balance_due_later_cents BIGINT NOT NULL CHECK (balance_due_later_cents = total_cents - deposit_cents),
  accepted_at TIMESTAMPTZ NOT NULL,
  ip_address TEXT NOT NULL,
  user_agent TEXT NOT NULL,
  canonical_payload TEXT NOT NULL,
  receipt_hash TEXT NOT NULL,
  paid_at TIMESTAMPTZ,
  payment_provider TEXT,
  payment_reference TEXT,
  paid_amount_cents BIGINT
);

CREATE TABLE IF NOT EXISTS proposal_views (
  id TEXT PRIMARY KEY,
  proposal_id TEXT NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  viewer_agent TEXT NOT NULL,
  viewer_ip_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS checkout_sessions (
  id TEXT PRIMARY KEY,
  proposal_id TEXT NOT NULL REFERENCES proposals(id) ON DELETE CASCADE,
  receipt_id TEXT NOT NULL REFERENCES acceptance_receipts(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('stripe','simulator')),
  external_session_id TEXT NOT NULL UNIQUE,
  amount_cents BIGINT NOT NULL CHECK (amount_cents > 0),
  currency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','completed','expired')),
  checkout_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS processed_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'stripe',
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload_hash TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_proposals_slug ON proposals(slug);
CREATE INDEX IF NOT EXISTS idx_proposals_status ON proposals(status);
CREATE INDEX IF NOT EXISTS idx_proposals_updated_at ON proposals(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_views_proposal_id ON proposal_views(proposal_id, viewed_at DESC);
CREATE INDEX IF NOT EXISTS idx_views_viewed_at ON proposal_views(viewed_at DESC);
CREATE INDEX IF NOT EXISTS idx_checkout_proposal_id ON checkout_sessions(proposal_id);
CREATE INDEX IF NOT EXISTS idx_checkout_proposal_provider ON checkout_sessions(proposal_id, provider);
