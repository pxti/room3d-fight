-- THE ROOM accounts / wallet / progression / casino database (Cloudflare D1 / SQLite)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL,
  username_lc TEXT NOT NULL UNIQUE,
  pass_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  iters INTEGER NOT NULL DEFAULT 100000,
  role TEXT NOT NULL DEFAULT 'user',
  created_at INTEGER NOT NULL,
  last_login INTEGER NOT NULL DEFAULT 0,
  unplugged INTEGER NOT NULL DEFAULT 0,
  unplugged_at INTEGER NOT NULL DEFAULT 0,
  unplugged_ip TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS wallets (
  user_id INTEGER PRIMARY KEY,
  money INTEGER NOT NULL DEFAULT 0,
  peak INTEGER NOT NULL DEFAULT 0,
  losses_json TEXT NOT NULL DEFAULT '[]',
  owned_json TEXT NOT NULL DEFAULT '{}',
  up_json TEXT NOT NULL DEFAULT '{}',
  stats_json TEXT NOT NULL DEFAULT '{}',
  debt INTEGER NOT NULL DEFAULT 0,
  loan_due INTEGER NOT NULL DEFAULT 0,
  defaulted INTEGER NOT NULL DEFAULT 0,
  penalty TEXT NOT NULL DEFAULT '',
  drugs_json TEXT NOT NULL DEFAULT '{}',
  meta_json TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS progress (
  user_id INTEGER PRIMARY KEY,
  xp INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS blackjack_rounds (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  bet INTEGER NOT NULL,
  stake INTEGER NOT NULL,
  deck_json TEXT NOT NULL,
  p_json TEXT NOT NULL,
  d_json TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tx_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  kind TEXT NOT NULL,
  delta INTEGER NOT NULL DEFAULT 0,
  meta TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

-- UNPLUG persistence: IP backup locks. ip_hash = sha256(client IP) hex, ip_masked is display-only (never raw IP).
CREATE TABLE IF NOT EXISTS unplug_ips (
  ip_hash TEXT PRIMARY KEY,
  ip_masked TEXT NOT NULL DEFAULT '',
  user_id INTEGER,
  created_at INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_tx_user ON tx_log(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_unplug_ips_user ON unplug_ips(user_id);
CREATE INDEX IF NOT EXISTS idx_unplug_ips_active ON unplug_ips(active);
