# THE ROOM backend (Cloudflare Worker + D1)

Server-side accounts, sessions, wallet, XP/levels, server-authoritative casino outcomes, shop and admin roles.

## One-time setup

1. Install Wrangler and sign in:
   ```bash
   npm install -g wrangler
   wrangler login
   ```
2. Create the D1 database:
   ```bash
   cd server
   wrangler d1 create room-game-db
   ```
   Copy the returned `database_id` into `server/wrangler.toml`.
3. Create the tables:
   ```bash
   wrangler d1 execute room-game-db --remote --file=./schema.sql
   ```
   **Existing database?** Apply the UNPLUG persistence migration once (adds `users.unplugged`, `users.unplugged_at`,
   `users.unplugged_ip` and the `unplug_ips` table, and backfills legacy meta-locked accounts):
   ```bash
   wrangler d1 execute room-game-db --remote --file=./migrate_unplug.sql
   ```
   Then deploy the updated Worker: `wrangler deploy`.
4. Choose your admin: set `ADMIN_USERNAME = "yourname"` in `server/wrangler.toml` (the first account registered with that name gets the `admin` role), or promote later:
   ```bash
   wrangler d1 execute room-game-db --remote --command "UPDATE users SET role='admin' WHERE username_lc='yourname';"
   ```
5. Deploy the Worker:
   ```bash
   wrangler deploy
   ```
6. Put the deployed URL (e.g. `https://room-game-api.yourname.workers.dev`) into `server/api_base.txt`
   and rebuild the game:
   ```bash
   cd .. && python build.py
   ```

For local testing: `wrangler dev` (defaults to `http://127.0.0.1:8787`). Append `?api=http://127.0.0.1:8787`
to the game URL or temporarily put that URL in `server/api_base.txt`. CORS defaults to `*`; restrict with
`ALLOWED_ORIGINS` in `wrangler.toml` (comma-separated) for production.

## Security model

- Passwords are stored as PBKDF2-SHA256 (120k iterations, per-user salt). Sessions use random 256-bit bearer
  tokens stored hashed (SHA-256) in D1 with a 30-day expiry.
- Slots, roulette, plinko and blackjack outcomes, payouts, losses and stats are computed and persisted by the
  Worker using server RNG; the client only renders the returned result and wallet.
- Shop purchases are validated and priced server-side.
- Admin actions check `users.role = 'admin'` on the server. The client no longer bootstraps local admins,
  ignores peer admin-list packets, and has no self-grant shortcut.
- Without a configured API URL the game still runs offline with browser-local guest wallets and no admin menu.
  Activity coins (hits/XP/round bonuses) are credited via `/wallet/credit`; XP and loan/meta fields sync via `/state`.

## UNPLUG lock routes

UNPLUG is permanent server-side: a signed-in account gets `users.unplugged = 1`, `unplugged_at`, `unplugged_ip` (masked)
and wallet meta `ending='unplugged'`; the client IP is also recorded hashed (SHA-256) in `unplug_ips` as an IP backup lock.

- `POST /unplug/commit` `{}` (auth optional) -> `{ok:true, locked:true, source:'account'|'ip'}`. Locks the client IP
  (`CF-Connecting-IP`, fallback first `X-Forwarded-For` entry); if signed in also locks the account + forces wallet meta.
- `GET /unplug/status` (auth optional) -> `{ok:true, locked, source:'account'|'ip'|null, role, username}` for the
  signed-in account or the client IP.
- `/auth/register` from a locked IP returns HTTP `423` `{ok:false, locked:true, err:'UNPLUGGED: ...'}` (no new-account
  bypass). `/auth/login` still succeeds for locked accounts/IPs (admins can sign in and recover); locked profiles include
  `locked:true, unplugSource` and wallet meta `ending='unplugged'`.
- `/state`, `/wallet/*`, `/casino/*`, `/drugs/*` and `/shop/*` reject locked accounts/IPs with HTTP `423`
  `{ok:false, locked:true, err:'UNPLUGGED'}`. `/me`, `/auth/logout`, `/unplug/status` and all `/admin/*` routes stay open.
- `/state` can never clear an account lock: `metaReset:'antivirus'` is rejected while locked and `mergeMetaSticky` keeps
  `ending='unplugged'` sticky against any client `resetAt`.
- Admin: `GET /admin/users` includes `unplugged`, `unpluggedAt`, `unpluggedIp`; `POST /admin/user` supports existing
  actions plus `unban`/`clearlock`/`unplugoff` (clears flag + meta + releases that user's IP locks), `lock`/`unplug`/`ban`,
  `clearip`/`releaseip`, and `reset` preserves an existing UNPLUG lock. `GET /admin/unplug-ips` lists active IP locks
  (masked IP, created time, user); `POST /admin/unplug-ip` `{hash}|{all:true}|{username}|{userId}` deactivates them.
- Deploy after editing the Worker: `cd server && wrangler deploy`.
