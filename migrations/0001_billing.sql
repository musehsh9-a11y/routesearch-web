-- 高速料金API販売基盤（Stripe連携・APIキー・利用量）
-- 適用: wrangler d1 migrations apply routesearch-billing --remote

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  stripe_customer_id TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  key_hash TEXT NOT NULL UNIQUE, -- SHA-256 hex。平文は保存しない
  key_prefix TEXT NOT NULL,      -- 表示用（例: kr_test_AbCd）
  plan TEXT NOT NULL DEFAULT 'free', -- free | standard | pro
  status TEXT NOT NULL DEFAULT 'active', -- active | suspended | revoked
  overage_enabled INTEGER NOT NULL DEFAULT 0, -- Proのみ有効化可能
  created_at INTEGER NOT NULL,
  last_used_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys(user_id);

CREATE TABLE IF NOT EXISTS usage_monthly (
  key_id TEXT NOT NULL REFERENCES api_keys(id),
  yyyymm TEXT NOT NULL, -- JST基準（例: 202612）
  count INTEGER NOT NULL DEFAULT 0,
  overage_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key_id, yyyymm)
);

CREATE TABLE IF NOT EXISTS api_rate_limits (
  key_id TEXT NOT NULL,
  minute_bucket INTEGER NOT NULL, -- epoch分
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key_id, minute_bucket)
);

CREATE TABLE IF NOT EXISTS subscriptions (
  stripe_subscription_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  plan TEXT NOT NULL,
  status TEXT NOT NULL, -- Stripeのstatusをそのまま保持
  current_period_end INTEGER,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions(user_id);

CREATE TABLE IF NOT EXISTS magic_links (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE, -- SHA-256 hex
  email TEXT NOT NULL,
  ip TEXT,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_magic_links_email ON magic_links(email, created_at);
CREATE INDEX IF NOT EXISTS idx_magic_links_ip ON magic_links(ip, created_at);

CREATE TABLE IF NOT EXISTS webhook_events (
  event_id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  processed_at INTEGER NOT NULL
);
