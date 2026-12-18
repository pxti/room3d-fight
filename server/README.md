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
