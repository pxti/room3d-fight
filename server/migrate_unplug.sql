-- Migration for existing room-game-db D1 databases: UNPLUG persistence (account flag + IP backup lock).
-- Apply once before deploying the Worker that uses these columns/tables:
--   cd server
--   wrangler d1 execute room-game-db --remote --file=./migrate_unplug.sql
-- Local dev:
--   wrangler d1 execute room-game-db --local --file=./migrate_unplug.sql
ALTER TABLE users ADD COLUMN unplugged INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN unplugged_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN unplugged_ip TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS unplug_ips (
  ip_hash TEXT PRIMARY KEY,
  ip_masked TEXT NOT NULL DEFAULT '',
  user_id INTEGER,
  created_at INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_unplug_ips_user ON unplug_ips(user_id);
CREATE INDEX IF NOT EXISTS idx_unplug_ips_active ON unplug_ips(active);

-- Backfill legacy accounts locked via wallet meta ending='unplugged' into the authoritative users flag.
UPDATE users SET unplugged = 1
WHERE EXISTS (
  SELECT 1 FROM wallets w
  WHERE w.user_id = users.id AND w.meta_json LIKE '%"ending":"unplugged"%'
);
