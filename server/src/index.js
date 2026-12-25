/* THE ROOM — Cloudflare Worker + D1 backend
   Accounts, sessions, wallet, levels/XP, server-authoritative casino outcomes, shop and admin roles.

   Routes (all JSON, prefix /api):
     POST /auth/register {username,password,guest?}      -> {token,user,wallet,progress}
     POST /auth/login    {username,password,guest?}      -> {token,user,wallet,progress}
     POST /auth/logout
     GET  /me                                           -> {user,wallet,progress}
     POST /state         {debt,loanDue,defaulted,penalty,losses,xp}   (non-money meta + XP sync)
     POST /wallet/credit {amount,reason}                (activity coins: hits, XP, rounds, loans, mine refunds)
     POST /casino/slots    {bet}                        -> {reels,mult,pay,wallet}
     POST /casino/roulette {bet,pick}                   -> {n,color,mult,pay,wallet}
     POST /casino/plinko   {bet,count?,reqId?}        -> {balls:[{dirs,bucket,mult,pay,delta}],totalBet,totalPay,delta,wallet,dirs,bucket,mult,pay (ball 1 compat)}
     POST /casino/blackjack/start  {bet}                -> {roundId,p,d,status,mult,pay,stake,wallet}
     POST /casino/blackjack/action {roundId,action}     -> {p,d,status,mult,pay,stake,wallet}
     POST /shop/buy {itemId}                            -> {ok,price,wallet}
     GET  /admin/users                                  (admin)
     POST /admin/grant {username,role}                  (admin)
     POST /admin/money {amount,username?}               (admin)
     POST /admin/user  {username, action, ...}          (admin: unban/clearlock/unplugoff/lock/unplug/ban/trophies/ending/meta/reset/xp/money/role/clearip)
     POST /unplug/commit { }                             (auth optional: permanently lock account (if signed in) + client IP)
     GET  /unplug/status                                 (auth optional: account / IP lock state + role/username)
     GET  /admin/unplug-ips                              (admin: active IP locks)
     POST /admin/unplug-ip {hash?|all?|username?|userId?} (admin: deactivate IP lock(s))
*/
const SESSION_DAYS = 30;
const USERNAME_RE = /^[A-Za-z0-9_]{2,16}$/;
const SHOP = {
  hat: { kind: 'cos', price: 1500 },
  chain: { kind: 'cos', price: 900 },
  shades: { kind: 'cos', price: 700 },
  knuckles: { kind: 'cos', price: 2500 },
  crown: { kind: 'cos', price: 5000 },
  halo: { kind: 'cos', price: 3500 },
  wings: { kind: 'cos', price: 8000 },
  cape: { kind: 'cos', price: 4500 },
  aura: { kind: 'cos', price: 6000 },
  iron: { kind: 'up', max: 5, base: 600, growth: 1.7 },
  tank: { kind: 'up', max: 5, base: 500, growth: 1.7 },
  feet: { kind: 'up', max: 3, base: 700, growth: 1.8 },
  midas: { kind: 'up', max: 5, base: 800, growth: 1.7 },
  easy: { kind: 'up', max: 5, base: 600, growth: 1.7 }
};
const DRUGS = { turbo: 220, moon: 340, demon: 280 };
const DRUG_IDS = ['turbo', 'moon', 'demon'];
const CONSUMABLE_IDS = ['turbo', 'moon', 'demon', 'redDrink'];
function normDrugs(o) {
  o = (o && typeof o === 'object') ? o : {};
  const out = {};
  for (const k of DRUG_IDS) out[k] = clamp(int(o[k], 0), 0, 999);
  out.redDrink = clamp(int(o.redDrink, 0), 0, 99);
  // order = owned ids only, in provided acquisition order first, then any missing owned ids in canonical order
  const ord = [];
  if (Array.isArray(o.order)) {
    for (const raw of o.order) {
      const id = String(raw);
      if (CONSUMABLE_IDS.includes(id) && !ord.includes(id) && out[id] > 0) ord.push(id);
    }
  }
  for (const id of CONSUMABLE_IDS) if (out[id] > 0 && !ord.includes(id)) ord.push(id);
  out.order = ord;
  return out;
}
function normMeta(o) {
  o = (o && typeof o === 'object') ? o : {};
  const t = (o.trophies && typeof o.trophies === 'object') ? o.trophies : {};
  const end = (o.ending === 'unplugged' || o.ending === 'antivirus' || o.ending === 'letbe') ? o.ending : '';
  return {
    simDone: !!o.simDone,
    classicUI: !!o.classicUI,
    trophies: { prophet: !!t.prophet, d4: !!t.d4, sim: !!t.sim, jazzy: !!t.jazzy, red: !!t.red },
    ending: end,
    star: !!o.star,
    jazzyWhiteEyes: !!o.jazzyWhiteEyes,
    resetAt: Math.max(0, int(o.resetAt, 0))
  };
}
function mergeMetaSticky(wm, bm, classicOverride, forceUnplug) {
  wm = normMeta(wm); bm = normMeta(bm);
  if (wm.ending === 'unplugged' || forceUnplug) return Object.assign({}, wm, { ending: 'unplugged', star: !!(wm.star || bm.star) });
  if (bm.resetAt > wm.resetAt) {
    return Object.assign({}, bm, { star: !!(bm.star || wm.star), classicUI: (classicOverride !== undefined) ? !!classicOverride : bm.classicUI });
  }
  if (bm.resetAt < wm.resetAt) return wm;
  let end = (bm.ending === 'unplugged') ? 'unplugged' : (wm.ending === 'antivirus' && bm.ending === 'antivirus' ? 'antivirus' : (wm.ending || bm.ending));
  if (wm.ending === 'antivirus' && !bm.ending && (bm.simDone || bm.trophies.prophet || bm.trophies.d4 || bm.trophies.sim || bm.trophies.jazzy || bm.trophies.red)) end = '';
  return {
    simDone: !!(wm.simDone || bm.simDone),
    classicUI: (classicOverride !== undefined) ? !!classicOverride : (wm.classicUI || bm.classicUI),
    trophies: {
      prophet: !!(wm.trophies.prophet || bm.trophies.prophet), d4: !!(wm.trophies.d4 || bm.trophies.d4),
      sim: !!(wm.trophies.sim || bm.trophies.sim), jazzy: !!(wm.trophies.jazzy || bm.trophies.jazzy), red: !!(wm.trophies.red || bm.trophies.red)
    },
    ending: end,
    star: !!(wm.star || bm.star),
    jazzyWhiteEyes: !!(wm.jazzyWhiteEyes || bm.jazzyWhiteEyes),
    resetAt: wm.resetAt
  };
}
const SLOT = [
  { e: '🍒', w: 30, three: 6, pair: 2 }, { e: '🔔', w: 24, three: 10, pair: 1.5 }, { e: '⭐', w: 20, three: 12, pair: 1.2 },
  { e: '🍀', w: 8, three: 8, pair: 1.2 }, { e: '💎', w: 12, three: 25, pair: 2 }, { e: '7️⃣', w: 6, three: 50, pair: 2 }
];
const SLOT_W = SLOT.reduce((s, x) => s + x.w, 0);
const ROU_RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const PL_MULT = [13, 3, 1.3, 0.7, 0.4, 0.2, 0.2, 0.2, 0.4, 0.7, 1.3, 3, 13];
const PL_ROWS = 12;
// plinko idempotency (in-memory per isolate; ephemeral across isolate recycling — best-effort de-dupe by reqId)
const PLINKO_IDEM = new Map();

/* ---------------- helpers ---------------- */
const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra }
});
const err = (message, status = 400) => json({ ok: false, err: message }, status);
const nowMs = () => Date.now();
const enc = new TextEncoder();
const toHex = (buf) => Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
const randHex = (bytes = 32) => { const b = new Uint8Array(bytes); crypto.getRandomValues(b); return Array.from(b).map(x => x.toString(16).padStart(2, '0')).join(''); };
const randInt = (n) => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
const randFloat = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; };
async function sha256Hex(text) { const buf = await crypto.subtle.digest('SHA-256', enc.encode(text)); return toHex(buf); }
async function pbkdf2Hex(pass, salt, iters) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: iters }, key, 256);
  return toHex(bits);
}
const num = (v, d = 0) => { const n = Number(v); return isFinite(n) ? n : d; };
const int = (v, d = 0) => Math.round(num(v, d));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const parseJson = (s, d) => { try { const v = JSON.parse(s); return v == null ? d : v; } catch (e) { return d; } };

/* ---------------- unplug lock helpers (account flag + IP backup) ---------------- */
function clientIp(req) {
  try {
    const cf = req.headers.get('CF-Connecting-IP');
    if (cf && cf.trim()) return cf.trim();
    const xff = req.headers.get('X-Forwarded-For') || '';
    const first = xff.split(',')[0].trim();
    if (first) return first;
  } catch (e) { }
  return '';
}
function maskIp(ip) {
  ip = String(ip || '').trim();
  if (!ip) return 'unknown';
  if (ip.indexOf(':') >= 0) {
    const parts = ip.split(':').filter(Boolean);
    return (parts.slice(0, 4).join(':') || 'v6') + ':…';
  }
  const p = ip.split('.');
  if (p.length === 4) return p[0] + '.' + p[1] + '.' + p[2] + '.x';
  return ip.slice(0, 3) + '…';
}
async function ipHashFor(req) { return sha256Hex(clientIp(req)); }
function accountFlagLocked(u) { return !!(u && int(u.unplugged, 0) === 1); }
const lockedJson = () => json({ ok: false, locked: true, err: 'UNPLUGGED' }, 423);
async function ipActive(env, hash) {
  if (!hash) return false;
  try {
    const r = await env.DB.prepare('SELECT 1 AS x FROM unplug_ips WHERE ip_hash = ? AND active = 1').bind(hash).first();
    return !!r;
  } catch (e) { return false; }
}
async function accountLocked(env, user) {
  if (!user) return false;
  if (accountFlagLocked(user)) return true;
  try {
    const row = await env.DB.prepare('SELECT meta_json FROM wallets WHERE user_id = ?').bind(user.id).first();
    if (!row) return false;
    return normMeta(parseJson(row.meta_json, {})).ending === 'unplugged';
  } catch (e) { return false; }
}
async function lockState(env, req, auth) {
  const hash = await ipHashFor(req);
  let acc = false;
  if (auth && auth.user) acc = await accountLocked(env, auth.user);
  let ip = false;
  if (!acc) ip = await ipActive(env, hash);
  return { locked: !!(acc || ip), source: acc ? 'account' : (ip ? 'ip' : null), accountLocked: acc, ipLocked: ip, ipHash: hash };
}
async function markAccountUnplugged(env, user, ipMasked, now) {
  const t = now || nowMs();
  try {
    await env.DB.prepare('UPDATE users SET unplugged = 1, unplugged_at = ?, unplugged_ip = ? WHERE id = ?')
      .bind(t, ipMasked || '', user.id).run();
  } catch (e) { console.warn('unplug user flag', e); }
  const w = await getWallet(env, user.id);
  const wm = normMeta(w.meta);
  wm.ending = 'unplugged';
  wm.resetAt = Math.max(t, wm.resetAt + 1);
  w.meta = wm;
  await putWallet(env, user.id, w);
  return w;
}
async function releaseAccountIpLocks(env, userId, extraHash) {
  try { await env.DB.prepare('UPDATE unplug_ips SET active = 0 WHERE user_id = ? AND active = 1').bind(userId).run(); } catch (e) { }
  if (extraHash) {
    try { await env.DB.prepare('UPDATE unplug_ips SET active = 0 WHERE ip_hash = ? AND active = 1').bind(extraHash).run(); } catch (e) { }
  }
}
async function clearAccountUnplugFlag(env, userId) {
  try { await env.DB.prepare('UPDATE users SET unplugged = 0, unplugged_at = 0, unplugged_ip = ? WHERE id = ?').bind('', userId).run(); } catch (e) { }
}
async function storeIpLock(env, req, userId, now) {
  const ip = clientIp(req);
  const hash = await sha256Hex(ip);
  const masked = maskIp(ip);
  const t = now || nowMs();
  try {
    await env.DB.prepare(
      'INSERT INTO unplug_ips (ip_hash, ip_masked, user_id, created_at, active) VALUES (?,?,?,?,1) ' +
      'ON CONFLICT(ip_hash) DO UPDATE SET ip_masked=excluded.ip_masked, user_id=COALESCE(excluded.user_id, unplug_ips.user_id), created_at=excluded.created_at, active=1'
    ).bind(hash, masked, (userId == null ? null : userId), t).run();
  } catch (e) { console.warn('unplug ip store', e); }
  return { hash, masked, ip };
}

function corsHeaders(req, env) {
  const allow = (env.ALLOWED_ORIGINS || '*').trim();
  const origin = req.headers.get('Origin') || '';
  let ao = '*';
  if (allow !== '*') {
    const list = allow.split(',').map(s => s.trim()).filter(Boolean);
    if (list.includes(origin)) ao = origin; else ao = list[0] || '';
  } else if (origin) ao = '*';
  return {
    'Access-Control-Allow-Origin': ao,
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}

function walletFromRow(row) {
  row = row || {};
  return {
    money: Math.max(0, int(row.money, 0)),
    peak: Math.max(0, int(row.peak, 0)),
    losses: parseJson(row.losses_json, []),
    owned: parseJson(row.owned_json, {}),
    up: parseJson(row.up_json, {}),
    stats: Object.assign({ earned: 0, lost: 0, won: 0, spins: 0, best: 0 }, parseJson(row.stats_json, {})),
    debt: Math.max(0, int(row.debt, 0)),
    loanDue: int(row.loan_due, 0),
    defaulted: !!row.defaulted,
    penalty: row.penalty || '',
    drugs: normDrugs(parseJson(row.drugs_json, {})),
    meta: normMeta(parseJson(row.meta_json, {}))
  };
}
async function getWallet(env, userId) {
  const row = await env.DB.prepare('SELECT * FROM wallets WHERE user_id = ?').bind(userId).first();
  if (!row) {
    await env.DB.prepare('INSERT OR IGNORE INTO wallets (user_id, updated_at) VALUES (?, ?)').bind(userId, nowMs()).run();
    return walletFromRow(null);
  }
  return walletFromRow(row);
}
function pruneLosses(w) {
  const cut = nowMs() - 10 * 60 * 1000;
  if (Array.isArray(w.losses)) w.losses = w.losses.filter(l => l && typeof l.a === 'number' && typeof l.t === 'number' && l.t > cut).slice(-120);
  else w.losses = [];
}
async function putWallet(env, userId, w) {
  pruneLosses(w);
  w.money = Math.max(0, Math.round(w.money));
  if (w.money > w.peak) w.peak = w.money;
  w.drugs = normDrugs(w.drugs);
  w.meta = normMeta(w.meta);
  await env.DB.prepare(
    'INSERT INTO wallets (user_id, money, peak, losses_json, owned_json, up_json, stats_json, debt, loan_due, defaulted, penalty, drugs_json, meta_json, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?) ' +
    'ON CONFLICT(user_id) DO UPDATE SET money=excluded.money, peak=excluded.peak, losses_json=excluded.losses_json, owned_json=excluded.owned_json, up_json=excluded.up_json, stats_json=excluded.stats_json, debt=excluded.debt, loan_due=excluded.loan_due, defaulted=excluded.defaulted, penalty=excluded.penalty, drugs_json=excluded.drugs_json, meta_json=excluded.meta_json, updated_at=excluded.updated_at'
  ).bind(userId, w.money, w.peak, JSON.stringify(w.losses || []), JSON.stringify(w.owned || {}), JSON.stringify(w.up || {}), JSON.stringify(w.stats || {}), w.debt || 0, w.loanDue || 0, w.defaulted ? 1 : 0, w.penalty || '', JSON.stringify(w.drugs || {}), JSON.stringify(w.meta || {}), nowMs()).run();
  return w;
}
async function logTx(env, userId, kind, delta, meta) {
  try { await env.DB.prepare('INSERT INTO tx_log (user_id, kind, delta, meta, created_at) VALUES (?,?,?,?,?)').bind(userId, kind, int(delta, 0), JSON.stringify(meta || {}), nowMs()).run(); } catch (e) { }
}
function winMul(w) { return 1 + 0.08 * num(w.up && w.up.midas, 0); }
function publicUser(u) { return { username: u.username, username_lc: u.username_lc, role: u.role || 'user' }; }
async function getProgress(env, userId) {
  const row = await env.DB.prepare('SELECT xp, updated_at FROM progress WHERE user_id = ?').bind(userId).first();
  return { xp: row ? Math.max(0, int(row.xp, 0)) : 0, updated_at: row ? row.updated_at : 0 };
}
function mergeGuestIntoWallet(w, guest) {
  if (!guest || typeof guest !== 'object') return false;
  let changed = false;
  const gm = clamp(int(guest.money, 0), 0, 50000000);
  if (gm > 0) { w.money += gm; changed = true; }
  if (guest.owned && typeof guest.owned === 'object') for (const k of Object.keys(SHOP)) { if (SHOP[k].kind === 'cos' && guest.owned[k]) { w.owned[k] = true; changed = true; } }
  if (guest.up && typeof guest.up === 'object') for (const k of Object.keys(SHOP)) {
    if (SHOP[k].kind === 'up') {
      const lv = clamp(int(guest.up[k], 0), 0, SHOP[k].max);
      if (lv > (w.up[k] || 0)) { w.up[k] = lv; changed = true; }
    }
  }
  if (guest.stats && typeof guest.stats === 'object') {
    for (const k of ['earned', 'lost', 'won', 'spins']) if (int(guest.stats[k], 0) > (w.stats[k] || 0)) { w.stats[k] = int(guest.stats[k], 0); changed = true; }
    if (int(guest.stats.best, 0) > (w.stats.best || 0)) { w.stats.best = int(guest.stats.best, 0); changed = true; }
  }
  if (Array.isArray(guest.losses) && guest.losses.length) {
    for (const l of guest.losses) if (l && typeof l.a === 'number' && typeof l.t === 'number') w.losses.push({ t: l.t, a: Math.round(l.a) });
    changed = true;
  }
  if (guest.drugs && typeof guest.drugs === 'object') {
    const before = normDrugs(w.drugs);
    const gd = normDrugs(guest.drugs);
    const newly = gd.order.filter(id => !(before[id] > 0) && gd[id] > 0);
    if (gd.order.length) changed = true;
    for (const k of CONSUMABLE_IDS) {
      if (gd[k] > 0) {
        const cap = k === 'redDrink' ? 99 : 999;
        w.drugs[k] = clamp(int(before[k], 0) + gd[k], 0, cap);
      } else w.drugs[k] = int(before[k], 0);
    }
    w.drugs.order = before.order.concat(newly.filter(id => !before.order.includes(id)));
    w.drugs = normDrugs(w.drugs);
  }
  if (guest.meta && typeof guest.meta === 'object') {
    const gm2 = normMeta(guest.meta), wm = normMeta(w.meta);
    const mm = mergeMetaSticky(wm, gm2);
    if (JSON.stringify(mm) !== JSON.stringify(wm)) { w.meta = mm; changed = true; }
  }
  pruneLosses(w);
  return changed;
}
async function authUser(req, env) {
  const h = req.headers.get('Authorization') || '';
  const m = h.match(/^Bearer\s+([a-f0-9]{64})$/i);
  if (!m) return null;
  const tokenHash = await sha256Hex(m[1].toLowerCase());
  const s = await env.DB.prepare('SELECT * FROM sessions WHERE token_hash = ?').bind(tokenHash).first();
  if (!s || s.expires_at < nowMs()) return null;
  const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(s.user_id).first();
  if (!u) return null;
  return { user: u, tokenHash };
}
async function createSession(env, userId) {
  const token = randHex(32);
  const tokenHash = await sha256Hex(token);
  const t = nowMs();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?,?,?,?)').bind(tokenHash, userId, t, t + SESSION_DAYS * 86400000).run();
  return token;
}
async function profileResponse(env, user, token, req) {
  let wallet = await getWallet(env, user.id);
  let accLocked = accountFlagLocked(user) || !!(wallet.meta && wallet.meta.ending === 'unplugged');
  let ipLocked = false;
  if (req) { try { ipLocked = await ipActive(env, await ipHashFor(req)); } catch (e) { } }
  if (accLocked) {
    if (!wallet.meta || wallet.meta.ending !== 'unplugged') {
      const wm = normMeta(wallet.meta);
      wm.ending = 'unplugged';
      wm.resetAt = Math.max(nowMs(), wm.resetAt + 1);
      wallet.meta = wm;
      await putWallet(env, user.id, wallet);
    }
    if (!accountFlagLocked(user)) {
      try { await env.DB.prepare('UPDATE users SET unplugged = 1, unplugged_at = CASE WHEN unplugged_at IS NULL OR unplugged_at = 0 THEN ? ELSE unplugged_at END WHERE id = ?').bind(nowMs(), user.id).run(); } catch (e) { }
    }
  }
  const locked = !!(accLocked || ipLocked);
  const unplugSource = accLocked ? 'account' : (ipLocked ? 'ip' : null);
  if (locked && (!wallet.meta || wallet.meta.ending !== 'unplugged')) {
    const wm2 = normMeta(wallet.meta);
    wm2.ending = 'unplugged';
    wallet = Object.assign({}, wallet, { meta: wm2 });
  }
  const progress = await getProgress(env, user.id);
  const out = { ok: true, user: publicUser(user), wallet, progress, locked, unplugSource };
  if (token) out.token = token;
  return out;
}
async function handleUnplugCommit(req, env, auth) {
  const t = nowMs();
  const uid = (auth && auth.user) ? auth.user.id : null;
  const rec = await storeIpLock(env, req, uid, t);
  if (auth && auth.user) {
    await markAccountUnplugged(env, auth.user, rec.masked, t);
  }
  return json({ ok: true, locked: true, source: (auth && auth.user) ? 'account' : 'ip' });
}
async function handleUnplugStatus(req, env, auth) {
  const st = await lockState(env, req, auth);
  return json({
    ok: true, locked: st.locked, source: st.source,
    role: (auth && auth.user) ? (auth.user.role || 'user') : '',
    username: (auth && auth.user) ? auth.user.username : ''
  });
}

/* ---------------- casino logic ---------------- */
function settleServer(w, bet, mult, game, opts) {
  const wm = Math.abs(mult - 1) < 1e-9 ? 1 : winMul(w);
  const pay = Math.max(0, Math.floor(bet * mult * wm));
  let credited = pay;
  // Loan Shark skim: repay debt from winnings (same 30% rule the client used before server authority)
  if (credited > 0 && w.debt > 0 && !(opts && opts.loan)) {
    const skim = Math.min(w.debt, Math.round(credited * 0.30));
    credited -= skim; w.debt -= skim;
    if (w.debt <= 0) { w.debt = 0; w.defaulted = false; w.penalty = ''; }
  }
  w.money += credited;
  const net = credited - bet;
  if (net < 0) { w.losses.push({ t: nowMs(), a: -net }); w.stats.lost = (w.stats.lost || 0) + (-net); }
  w.stats.spins = (w.stats.spins || 0) + 1;
  if (pay > (w.stats.best || 0)) w.stats.best = pay;
  w.stats.earned = (w.stats.earned || 0) + Math.max(0, credited);
  if (w.money > w.peak) w.peak = w.money;
  pruneLosses(w);
  return pay;
}
// delta contract for deferred client commits: walletBefore snapshot -> makeDelta after settle
function walletSnap(w) {
  const st = (w && w.stats) || {};
  return {
    money: int(w && w.money, 0), debt: Math.max(0, int(w && w.debt, 0)),
    earned: int(st.earned, 0), lost: int(st.lost, 0), spins: int(st.spins, 0), best: int(st.best, 0),
    lossesLen: Array.isArray(w && w.losses) ? w.losses.length : 0
  };
}
function makeDelta(w, before, bet, pay) {
  const st = (w && w.stats) || {};
  let loss = null;
  if (Array.isArray(w.losses) && w.losses.length > before.lossesLen) {
    const l = w.losses[w.losses.length - 1];
    if (l && typeof l.a === 'number') loss = { t: int(l.t, nowMs()), a: int(l.a, 0) };
  }
  return {
    money: int(w.money, 0) - before.money, bet: int(bet, 0), pay: int(pay, 0),
    debt: Math.max(0, before.debt - int(w.debt, 0)), loss,
    stats: { earned: int(st.earned, 0) - before.earned, lost: int(st.lost, 0) - before.lost, spins: int(st.spins, 0) - before.spins, best: int(st.best, 0) }
  };
}
function slotPick() { let r = randFloat() * SLOT_W; for (const s of SLOT) { r -= s.w; if (r <= 0) return s.e; } return SLOT[0].e; }
function slotMult(reels) {
  if (reels[0] === reels[1] && reels[1] === reels[2]) { const s = SLOT.find(x => x.e === reels[0]); return s ? s.three : 0; }
  for (const s of SLOT) { let c = 0; for (const x of reels) if (x === s.e) c++; if (c === 2) return s.pair; }
  return 0;
}
function rouColor(n) { return n === 0 ? 'green' : (ROU_RED.has(n) ? 'red' : 'black'); }
function newDeck() {
  const d = [];
  for (const s of ['♠', '♥', '♦', '♣']) for (const r of ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']) d.push({ r, s });
  for (let i = d.length - 1; i > 0; i--) { const j = randInt(i + 1); const t = d[i]; d[i] = d[j]; d[j] = t; }
  return d;
}
function bjVal(cards) {
  let v = 0, a = 0;
  for (const c of cards) { if (c.r === 'A') { v += 11; a++; } else if (c.r === 'J' || c.r === 'Q' || c.r === 'K') v += 10; else v += +c.r; }
  while (v > 21 && a > 0) { v -= 10; a--; }
  return v;
}
function bjOutcome(p, d) {
  const pv = bjVal(p), dv = bjVal(d);
  if (pv > 21) return { mult: 0, label: 'BUST ' + pv };
  if (dv > 21) return { mult: 2, label: 'DEALER BUST!' };
  if (pv > dv) return { mult: (p.length === 2 && pv === 21) ? 2.5 : 2, label: pv === 21 && p.length === 2 ? 'BLACKJACK!' : 'YOU WIN ' + pv + ' vs ' + dv };
  if (pv === dv) return { mult: 1, label: 'PUSH ' + pv };
  return { mult: 0, label: 'DEALER WINS ' + dv + ' vs ' + pv };
}
function dealerPlay(d, deck) { while (bjVal(d) < 17 && deck.length) d.push(deck.pop()); }

/* ---------------- route handlers ---------------- */
async function handleRegister(req, env, body) {
  try {
    const iph = await ipHashFor(req);
    if (await ipActive(env, iph)) return json({ ok: false, locked: true, err: 'UNPLUGGED: registration is disabled on this connection' }, 423);
  } catch (e) { }
  const name = String(body.username || '').trim();
  const pass = String(body.password || '');
  if (!USERNAME_RE.test(name)) return err('Name: 2 to 16 letters, numbers or _');
  if (pass.length < 3) return err('Password: at least 3 characters');
  const key = name.toLowerCase();
  const exists = await env.DB.prepare('SELECT id FROM users WHERE username_lc = ?').bind(key).first();
  if (exists) return err('That name already exists. Try sign in.');
  const salt = randHex(16), iters = 100000;
  const hash = await pbkdf2Hex(pass, salt, iters);
  const t = nowMs();
  const adminName = String(env.ADMIN_USERNAME || '').trim().toLowerCase();
  const role = adminName && adminName === key ? 'admin' : 'user';
  const res = await env.DB.prepare('INSERT INTO users (username, username_lc, pass_hash, salt, iters, role, created_at, last_login) VALUES (?,?,?,?,?,?,?,?)')
    .bind(name, key, hash, salt, iters, role, t, t).run();
  const userId = res.meta && res.meta.last_row_id ? res.meta.last_row_id : (await env.DB.prepare('SELECT id FROM users WHERE username_lc = ?').bind(key).first()).id;
  let w = walletFromRow(null);
  const guest = body.guest;
  let merged = mergeGuestIntoWallet(w, guest);
  // welcome top-up: new accounts start at $1000 total (guest money counts toward it)
  if (w.money < 1000) { w.money = 1000; merged = true; }
  await putWallet(env, userId, w);
  // guest XP merge: keep the higher of guest XP / 0
  let xp = 0;
  if (guest && typeof guest === 'object') xp = clamp(int(guest.xp, 0), 0, 100000000);
  await env.DB.prepare('INSERT INTO progress (user_id, xp, updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET xp = MAX(progress.xp, excluded.xp), updated_at = excluded.updated_at').bind(userId, xp, t).run();
  const token = await createSession(env, userId);
  const user = { id: userId, username: name, username_lc: key, role };
  await logTx(env, userId, 'register', w.money, { merged: !!merged });
  return json(await profileResponse(env, user, token, req));
}
async function handleLogin(req, env, body) {
  const name = String(body.username || '').trim();
  const pass = String(body.password || '');
  const key = name.toLowerCase();
  const u = await env.DB.prepare('SELECT * FROM users WHERE username_lc = ?').bind(key).first();
  if (!u) return err('No account with that name.');
  const hash = await pbkdf2Hex(pass, String(u.salt), int(u.iters, 100000));
  if (hash !== u.pass_hash) return err('Wrong password.');
  let w = await getWallet(env, u.id);
  const merged = mergeGuestIntoWallet(w, body.guest);
  if (merged) await putWallet(env, u.id, w);
  const guestXp = body.guest && typeof body.guest === 'object' ? clamp(int(body.guest.xp, 0), 0, 100000000) : 0;
  if (guestXp > 0) {
    await env.DB.prepare('INSERT INTO progress (user_id, xp, updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET xp = MAX(progress.xp, excluded.xp), updated_at = excluded.updated_at').bind(u.id, guestXp, nowMs()).run();
  }
  await env.DB.prepare('UPDATE users SET last_login = ? WHERE id = ?').bind(nowMs(), u.id).run();
  const token = await createSession(env, u.id);
  return json(await profileResponse(env, u, token, req));
}
async function handleState(req, env, auth, body) {
  const uid = auth.user.id;
  const w = await getWallet(env, uid);
  const forceUnplug = accountFlagLocked(auth.user) || !!(w.meta && w.meta.ending === 'unplugged');
  if (body.metaReset === 'antivirus') {
    // account lock always wins: an unplugged account can never be cleared by a client reset
    if (forceUnplug) {
      const wm0 = normMeta(w.meta); wm0.ending = 'unplugged'; w.meta = wm0;
      await putWallet(env, uid, w);
      return lockedJson();
    }
    // full progression reset for the ANTIVIRUS ending: keep only the white-star badge; settings/customization are client-side
    w.money = 0; w.peak = 0; w.losses = []; w.owned = {}; w.up = {}; w.stats = { earned: 0, lost: 0, won: 0, spins: 0, best: 0 };
    w.debt = 0; w.loanDue = 0; w.defaulted = false; w.penalty = ''; w.drugs = normDrugs({});
    w.meta = { simDone: false, classicUI: false, trophies: { prophet: false, d4: false, sim: false, jazzy: false, red: false }, ending: 'antivirus', star: true, jazzyWhiteEyes: false, resetAt: nowMs() };
    await putWallet(env, uid, w);
    const ts = nowMs();
    await env.DB.prepare('INSERT INTO progress (user_id, xp, updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET xp = 0, updated_at = excluded.updated_at').bind(uid, 0, ts).run();
    return json({ ok: true, wallet: w, progress: { xp: 0, updated_at: ts }, reset: true });
  }
  if (body.debt !== undefined) w.debt = clamp(int(body.debt, 0), 0, 100000000);
  if (body.loanDue !== undefined) w.loanDue = int(body.loanDue, 0);
  if (body.defaulted !== undefined) w.defaulted = !!body.defaulted;
  if (body.penalty !== undefined) w.penalty = String(body.penalty || '').slice(0, 40);
  if (Array.isArray(body.losses)) w.losses = body.losses.slice(-120);
  if (body.meta && typeof body.meta === 'object') {
    const bm = normMeta(body.meta), wm = normMeta(w.meta);
    // additive unlock flags with resetAt epoch + sticky endings so a stale client can never erase an ending/reset
    w.meta = mergeMetaSticky(wm, bm, (body.meta.classicUI !== undefined) ? !!bm.classicUI : undefined, forceUnplug);
  }
  if (forceUnplug) { const wmF = normMeta(w.meta); wmF.ending = 'unplugged'; w.meta = wmF; }
  if (body.drugs && typeof body.drugs === 'object') {
    // client may sync red-drink count + acquisition order only; drug counts stay buy/use-authoritative (never mint drugs via /state)
    const cd = normDrugs(body.drugs);
    const cur = normDrugs(w.drugs);
    cur.redDrink = cd.redDrink;
    const ord = [];
    if (Array.isArray(body.drugs.order)) {
      for (const raw of body.drugs.order) {
        const id = String(raw);
        if (CONSUMABLE_IDS.includes(id) && !ord.includes(id) && int(cur[id], 0) > 0) ord.push(id);
      }
    }
    for (const id of CONSUMABLE_IDS) if (int(cur[id], 0) > 0 && !ord.includes(id)) ord.push(id);
    cur.order = ord;
    w.drugs = normDrugs(cur);
  }
  await putWallet(env, uid, w);
  if (body.xp !== undefined) {
    const xp = clamp(int(body.xp, 0), 0, 100000000);
    await env.DB.prepare('INSERT INTO progress (user_id, xp, updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET xp = MAX(progress.xp, excluded.xp), updated_at = excluded.updated_at').bind(uid, xp, nowMs()).run();
  }
  return json({ ok: true, wallet: w, progress: await getProgress(env, uid) });
}
async function handleCredit(req, env, auth, body) {
  const amt = int(body.amount, 0);
  if (amt <= 0) return err('amount must be positive');
  if (amt > 5000000) return err('amount too large');
  const w = await getWallet(env, auth.user.id);
  // loan/large admin-style credits shouldn't be skimmed
  if (num(w.debt, 0) > 0 && body.reason !== 'loan') {
    // keep client/server in sync: server doesn't skim activity coins; loan skim is applied on winnings in casino payouts
  }
  w.money += amt; if (w.money > w.peak) w.peak = w.money;
  w.stats.earned = (w.stats.earned || 0) + amt;
  await putWallet(env, auth.user.id, w);
  await logTx(env, auth.user.id, 'credit:' + String(body.reason || 'activity').slice(0, 24), amt, {});
  return json({ ok: true, wallet: w });
}
async function handleDebit(req, env, auth, body) {
  const amt = int(body.amount, 0);
  if (amt <= 0) return err('amount must be positive');
  const w = await getWallet(env, auth.user.id);
  if (w.money < amt) return err('Not enough money');
  w.money -= amt;
  await putWallet(env, auth.user.id, w);
  await logTx(env, auth.user.id, 'debit:' + String(body.reason || 'spend').slice(0, 24), -amt, {});
  return json({ ok: true, wallet: w });
}
async function handleDrugBuy(req, env, auth, body) {
  const kind = String(body.kind || '').trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(DRUGS, kind)) return err('bad drug');
  const price = DRUGS[kind];
  const w = await getWallet(env, auth.user.id);
  if (w.money < price) return err('Not enough money');
  w.money -= price;
  w.drugs[kind] = clamp(int(w.drugs[kind], 0) + 1, 0, 999);
  w.drugs = normDrugs(w.drugs); // appends kind at acquisition-order tail on 0 -> positive
  await putWallet(env, auth.user.id, w);
  await logTx(env, auth.user.id, 'drug:buy:' + kind, -price, { kind });
  return json({ ok: true, kind, wallet: w });
}
async function handleDrugUse(req, env, auth, body) {
  const kind = String(body.kind || '').trim().toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(DRUGS, kind)) return err('bad drug');
  const w = await getWallet(env, auth.user.id);
  if (int(w.drugs[kind], 0) <= 0) return err('none in stash');
  w.drugs[kind] = clamp(int(w.drugs[kind], 0) - 1, 0, 999);
  w.drugs = normDrugs(w.drugs); // drops kind from order when it reaches 0
  await putWallet(env, auth.user.id, w);
  await logTx(env, auth.user.id, 'drug:use:' + kind, 0, { kind });
  return json({ ok: true, kind, wallet: w });
}
async function handleSlots(req, env, auth, body) {
  const bet = int(body.bet, 0);
  if (bet < 1 || bet > 100000000) return err('bad bet');
  const w = await getWallet(env, auth.user.id);
  if (w.money < bet) return err('Not enough money');
  const before = walletSnap(w);
  w.money -= bet;
  const reels = [slotPick(), slotPick(), slotPick()];
  const mult = slotMult(reels);
  const pay = settleServer(w, bet, mult, 'slots', {});
  const delta = makeDelta(w, before, bet, pay);
  await putWallet(env, auth.user.id, w);
  await logTx(env, auth.user.id, 'slots', pay - bet, { bet, pay, mult, reels });
  return json({ ok: true, reels, mult, pay, bet, delta, walletBeforeMoney: before.money, wallet: w });
}
async function handleRoulette(req, env, auth, body) {
  const bet = int(body.bet, 0), pick = String(body.pick || '');
  if (bet < 1 || bet > 100000000) return err('bad bet');
  if (!['red', 'black', 'green', 'odd', 'even'].includes(pick)) return err('bad pick');
  const w = await getWallet(env, auth.user.id);
  if (w.money < bet) return err('Not enough money');
  const before = walletSnap(w);
  w.money -= bet;
  const n = randInt(37), c = rouColor(n);
  let mult = 0;
  if (pick === 'red' && c === 'red') mult = 2; else if (pick === 'black' && c === 'black') mult = 2; else if (pick === 'green' && c === 'green') mult = 14;
  else if (pick === 'odd' && n !== 0 && n % 2 === 1) mult = 2; else if (pick === 'even' && n !== 0 && n % 2 === 0) mult = 2;
  const pay = settleServer(w, bet, mult, 'roulette', {});
  const delta = makeDelta(w, before, bet, pay);
  await putWallet(env, auth.user.id, w);
  await logTx(env, auth.user.id, 'roulette', pay - bet, { bet, pay, mult, pick, n });
  return json({ ok: true, n, color: c, mult, pay, bet, delta, walletBeforeMoney: before.money, wallet: w });
}
async function handlePlinko(req, env, auth, body) {
  const bet = int(body.bet, 0);
  const count = body.count === undefined ? 1 : clamp(int(body.count, 1), 1, 20);
  if (bet < 1 || bet > 100000000) return err('bad bet');
  const reqId = body.reqId != null ? String(body.reqId).slice(0, 64) : '';
  const idemKey = reqId ? (auth.user.id + ':' + reqId) : '';
  if (idemKey) {
    const hit = PLINKO_IDEM.get(idemKey);
    if (hit && nowMs() - hit.at < 120000) return json(hit.data);
    if (hit) PLINKO_IDEM.delete(idemKey);
  }
  const w = await getWallet(env, auth.user.id);
  const totalBet = bet * count;
  if (w.money < totalBet) return err('Not enough money');
  const beforeAll = walletSnap(w);
  w.money -= totalBet;
  const balls = [];
  let totalPay = 0;
  for (let i = 0; i < count; i++) {
    const dirs = []; let k = 0;
    for (let r = 0; r < PL_ROWS; r++) { const d = randInt(2); dirs.push(d); k += d; }
    const mult = PL_MULT[k];
    const bSnap = walletSnap(w);
    const pay = settleServer(w, bet, mult, 'plinko', {});
    const skim = Math.max(0, bSnap.debt - int(w.debt, 0));
    const credited = Math.max(0, pay - skim);
    const bdelta = makeDelta(w, bSnap, bet, pay);
    bdelta.money = credited - bet; // per-ball net vs its own stake (total deduction already taken above)
    balls.push({ dirs, bucket: k, mult, pay, delta: bdelta });
    totalPay += pay;
  }
  const delta = makeDelta(w, beforeAll, totalBet, totalPay);
  const data = {
    ok: true, bet, count, totalBet, totalPay, balls, delta, walletBeforeMoney: beforeAll.money, wallet: w,
    dirs: balls[0].dirs, bucket: balls[0].bucket, mult: balls[0].mult, pay: balls[0].pay
  };
  await putWallet(env, auth.user.id, w);
  if (idemKey) {
    if (PLINKO_IDEM.size > 500) { const first = PLINKO_IDEM.keys().next(); if (!first.done) PLINKO_IDEM.delete(first.value); }
    PLINKO_IDEM.set(idemKey, { at: nowMs(), data: JSON.parse(JSON.stringify(data)) });
  }
  await logTx(env, auth.user.id, 'plinko', totalPay - totalBet, { bet, count, totalBet, totalPay, bucket: balls[0].bucket });
  return json(data);
}
async function handleBjStart(req, env, auth, body) {
  const bet = int(body.bet, 0);
  if (bet < 1 || bet > 100000000) return err('bad bet');
  const w = await getWallet(env, auth.user.id);
  if (w.money < bet) return err('Not enough money');
  const before = walletSnap(w);
  w.money -= bet;
  const deck = newDeck();
  const p = [deck.pop(), deck.pop()], d = [deck.pop(), deck.pop()];
  const roundId = randHex(12);
  const pv = bjVal(p), dv = bjVal(d);
  let status = 'play', mult = 0, pay = 0, label = '';
  if (pv === 21 || dv === 21) {
    status = 'done'; const o = bjOutcome(p, d); mult = o.mult; label = o.label; pay = settleServer(w, bet, mult, 'blackjack', {});
  }
  const delta = status === 'done' ? makeDelta(w, before, bet, pay) : { money: -bet, bet, pay: 0, debt: 0, loss: null, stats: { earned: 0, lost: 0, spins: 0, best: int(w.stats.best, 0) } };
  await env.DB.prepare('INSERT INTO blackjack_rounds (id, user_id, bet, stake, deck_json, p_json, d_json, status, created_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(roundId, auth.user.id, bet, bet, JSON.stringify(deck), JSON.stringify(p), JSON.stringify(d), status, nowMs()).run();
  await putWallet(env, auth.user.id, w);
  await logTx(env, auth.user.id, 'bj_start', status === 'done' ? pay - bet : -bet, { bet, pay, status });
  return json({ ok: true, roundId, p, d, status, mult, pay, stake: bet, label, bet, delta, walletBeforeMoney: before.money, wallet: w });
}
async function handleBjAction(req, env, auth, body) {
  const id = String(body.roundId || ''), action = String(body.action || '');
  if (!id || !['hit', 'stand', 'double'].includes(action)) return err('bad action');
  const row = await env.DB.prepare('SELECT * FROM blackjack_rounds WHERE id = ? AND user_id = ?').bind(id, auth.user.id).first();
  if (!row) return err('round not found');
  if (row.status !== 'play') return err('round finished');
  const deck = parseJson(row.deck_json, []), p = parseJson(row.p_json, []), d = parseJson(row.d_json, []);
  let stake = int(row.stake, row.bet), pay = 0, mult = 0, status = 'play', label = '';
  const w = await getWallet(env, auth.user.id);
  const before = walletSnap(w);
  let deltaBet = 0;
  if (action === 'double') {
    if (w.money < stake) return err('Not enough money');
    deltaBet = stake;
    w.money -= stake; stake *= 2;
    p.push(deck.pop());
    if (bjVal(p) > 21) { status = 'done'; const o = bjOutcome(p, d); mult = o.mult; label = o.label; pay = settleServer(w, stake, mult, 'blackjack', {}); }
    else { dealerPlay(d, deck); status = 'done'; const o = bjOutcome(p, d); mult = o.mult; label = o.label; pay = settleServer(w, stake, mult, 'blackjack', {}); }
  } else if (action === 'hit') {
    p.push(deck.pop());
    const v = bjVal(p);
    if (v > 21) { status = 'done'; const o = bjOutcome(p, d); mult = o.mult; label = o.label; pay = settleServer(w, stake, mult, 'blackjack', {}); }
    else if (v === 21) { dealerPlay(d, deck); status = 'done'; const o = bjOutcome(p, d); mult = o.mult; label = o.label; pay = settleServer(w, stake, mult, 'blackjack', {}); }
  } else { // stand
    dealerPlay(d, deck); status = 'done'; const o = bjOutcome(p, d); mult = o.mult; label = o.label; pay = settleServer(w, stake, mult, 'blackjack', {});
  }
  const delta = makeDelta(w, before, deltaBet, pay);
  await env.DB.prepare('UPDATE blackjack_rounds SET deck_json=?, p_json=?, d_json=?, status=?, stake=? WHERE id=?')
    .bind(JSON.stringify(deck), JSON.stringify(p), JSON.stringify(d), status, stake, id).run();
  await putWallet(env, auth.user.id, w);
  if (status === 'done') await logTx(env, auth.user.id, 'bj_' + action, pay - (action === 'double' ? row.stake * 1 + row.stake : row.stake), { pay, mult, label });
  return json({ ok: true, p, d, status, mult, pay, label, stake, bet: deltaBet, delta, walletBeforeMoney: before.money, wallet: w });
}
async function handleShopBuy(req, env, auth, body) {
  const id = String(body.itemId || '');
  const it = SHOP[id];
  if (!it) return err('No such item');
  const w = await getWallet(env, auth.user.id);
  if (it.kind === 'cos' && w.owned[id]) return err('Already owned');
  if (it.kind === 'up' && (w.up[id] || 0) >= it.max) return err('Max level');
  const price = it.kind === 'cos' ? it.price : Math.round(it.base * Math.pow(it.growth || 1.7, w.up[id] || 0));
  if (w.money < price) return err('Not enough money');
  w.money -= price;
  if (it.kind === 'cos') w.owned[id] = true; else w.up[id] = (w.up[id] || 0) + 1;
  await putWallet(env, auth.user.id, w);
  await logTx(env, auth.user.id, 'shop:' + id, -price, { price, level: w.up[id] || 0 });
  return json({ ok: true, price, wallet: w });
}
async function handleAdminUsers(req, env, auth) {
  if (!auth || auth.user.role !== 'admin') return err('Admin only', 403);
  const rows = await env.DB.prepare('SELECT u.id, u.username, u.role, u.created_at, u.last_login, u.unplugged, u.unplugged_at, u.unplugged_ip, w.money AS money, w.meta_json AS meta_json, p.xp AS xp FROM users u LEFT JOIN wallets w ON w.user_id = u.id LEFT JOIN progress p ON p.user_id = u.id ORDER BY u.id LIMIT 500').all();
  return json({ ok: true, users: (rows.results || []).map(r => {
    const m = normMeta(parseJson(r.meta_json, {}));
    const unplugged = !!(int(r.unplugged, 0) === 1 || m.ending === 'unplugged');
    return { id: r.id, username: r.username, role: r.role, created: r.created_at, last: r.last_login, money: Math.max(0, int(r.money, 0)), xp: Math.max(0, int(r.xp, 0)), trophies: m.trophies, ending: m.ending, unplugged, unpluggedAt: Math.max(0, int(r.unplugged_at, 0)), unpluggedIp: r.unplugged_ip || '', star: m.star, simDone: m.simDone, classicUI: m.classicUI, jazzyWhiteEyes: m.jazzyWhiteEyes, resetAt: m.resetAt };
  }) });
}
// powerful per-user admin action endpoint: unban (clear the permanent UNPLUG lock), lock, trophies, ending, meta toggles, reset, xp, money, role
async function handleAdminUser(req, env, auth, body) {
  if (!auth || auth.user.role !== 'admin') return err('Admin only', 403);
  const name = String(body.username || '').trim().toLowerCase().replace(/^@/, '');
  if (!name) return err('username required');
  const t = await env.DB.prepare('SELECT * FROM users WHERE username_lc = ?').bind(name).first();
  if (!t) return err('No such user');
  const action = String(body.action || '').trim().toLowerCase();
  const w = await getWallet(env, t.id);
  const wm = normMeta(w.meta);
  const stamp = () => Math.max(nowMs(), wm.resetAt + 1);
  const done = (extra) => json(Object.assign({ ok: true, username: t.username, action, role: t.role, wallet: w, meta: w.meta, unplugged: !!(int(t.unplugged, 0) === 1 || wm.ending === 'unplugged') }, extra || {}));
  const targetLockedNow = () => !!(accountFlagLocked(t) || wm.ending === 'unplugged');
  if (action === 'unban' || action === 'clearlock' || action === 'unplugoff') {
    wm.ending = ''; wm.resetAt = stamp(); w.meta = wm; await putWallet(env, t.id, w);
    await clearAccountUnplugFlag(env, t.id);
    let extraHash = null;
    try { if (auth.user && auth.user.id === t.id) extraHash = await ipHashFor(req); } catch (e) { }
    await releaseAccountIpLocks(env, t.id, extraHash);
    await logTx(env, auth.user.id, 'admin:unban', 0, { target: name });
    return done({ unplugged: false });
  }
  if (action === 'lock' || action === 'unplug' || action === 'ban') {
    wm.ending = 'unplugged'; wm.resetAt = stamp(); w.meta = wm; await putWallet(env, t.id, w);
    try {
      await env.DB.prepare('UPDATE users SET unplugged = 1, unplugged_at = ?, unplugged_ip = CASE WHEN unplugged_ip IS NULL THEN ? ELSE unplugged_ip END WHERE id = ?')
        .bind(nowMs(), '', t.id).run();
    } catch (e) { }
    // locking yourself also records your current IP as an IP backup lock
    try { if (auth.user && auth.user.id === t.id) await storeIpLock(env, req, t.id, nowMs()); } catch (e) { }
    await logTx(env, auth.user.id, 'admin:lock', 0, { target: name });
    return done({ unplugged: true });
  }
  if (action === 'clearip' || action === 'releaseip') {
    let cleared = 0;
    let res;
    if (body.all === true || body.clearAll === true || body.clear_all === true) {
      res = await env.DB.prepare('UPDATE unplug_ips SET active = 0 WHERE active = 1').run();
    } else if (body.hash || body.ipHash || body.ip_hash || body.id) {
      const h = String(body.hash || body.ipHash || body.ip_hash || body.id);
      res = await env.DB.prepare('UPDATE unplug_ips SET active = 0 WHERE ip_hash = ? AND active = 1').bind(h).run();
    } else {
      res = await env.DB.prepare('UPDATE unplug_ips SET active = 0 WHERE user_id = ? AND active = 1').bind(t.id).run();
      if (auth.user && auth.user.id === t.id) {
        try { const h2 = await ipHashFor(req); const r2 = await env.DB.prepare('UPDATE unplug_ips SET active = 0 WHERE ip_hash = ? AND active = 1').bind(h2).run(); cleared += (r2.meta && r2.meta.changes) || 0; } catch (e) { }
      }
    }
    cleared += (res && res.meta && res.meta.changes) || 0;
    await logTx(env, auth.user.id, 'admin:clearip', 0, { target: name, cleared });
    return done({ cleared });
  }
  if (action === 'trophies') {
    const tr = (body.trophies && typeof body.trophies === 'object') ? body.trophies : {};
    for (const k of ['prophet', 'd4', 'sim', 'jazzy', 'red']) if (tr[k] !== undefined) wm.trophies[k] = !!tr[k];
    wm.simDone = !!wm.trophies.sim;
    wm.resetAt = stamp(); w.meta = wm; await putWallet(env, t.id, w);
    await logTx(env, auth.user.id, 'admin:trophies', 0, { target: name, trophies: wm.trophies });
    return done();
  }
  if (action === 'ending') {
    const e = String(body.ending || '');
    wm.ending = (e === 'unplugged' || e === 'antivirus' || e === 'letbe') ? e : '';
    if (e === 'antivirus') wm.star = true;
    wm.resetAt = stamp(); w.meta = wm; await putWallet(env, t.id, w);
    if (wm.ending === 'unplugged') {
      try {
        await env.DB.prepare('UPDATE users SET unplugged = 1, unplugged_at = CASE WHEN unplugged_at IS NULL OR unplugged_at = 0 THEN ? ELSE unplugged_at END WHERE id = ?').bind(nowMs(), t.id).run();
      } catch (e2) { }
      try { if (auth.user && auth.user.id === t.id) await storeIpLock(env, req, t.id, nowMs()); } catch (e2) { }
    } else {
      await clearAccountUnplugFlag(env, t.id);
      let extraHash = null;
      try { if (auth.user && auth.user.id === t.id) extraHash = await ipHashFor(req); } catch (e2) { }
      await releaseAccountIpLocks(env, t.id, extraHash);
    }
    await logTx(env, auth.user.id, 'admin:ending', 0, { target: name, ending: wm.ending });
    return done({ unplugged: wm.ending === 'unplugged' });
  }
  if (action === 'meta') {
    if (body.star !== undefined) wm.star = !!body.star;
    if (body.classicUI !== undefined) wm.classicUI = !!body.classicUI;
    if (body.jazzyWhiteEyes !== undefined) wm.jazzyWhiteEyes = !!body.jazzyWhiteEyes;
    if (body.simDone !== undefined) wm.simDone = !!body.simDone;
    const keepLock = targetLockedNow();
    if (keepLock) wm.ending = 'unplugged';
    wm.resetAt = stamp(); w.meta = wm; await putWallet(env, t.id, w);
    await logTx(env, auth.user.id, 'admin:meta', 0, { target: name });
    return done({ unplugged: keepLock });
  }
  if (action === 'reset') {
    const keepStar = body.keepStar !== false;
    const wasLocked = targetLockedNow();
    w.money = 0; w.peak = 0; w.losses = []; w.owned = {}; w.up = {}; w.stats = { earned: 0, lost: 0, won: 0, spins: 0, best: 0 }; w.debt = 0; w.loanDue = 0; w.defaulted = false; w.penalty = ''; w.drugs = normDrugs({});
    w.meta = { simDone: false, classicUI: false, trophies: { prophet: false, d4: false, sim: false, jazzy: false, red: false }, ending: wasLocked ? 'unplugged' : '', star: !!(keepStar && wm.star), jazzyWhiteEyes: false, resetAt: stamp() };
    await putWallet(env, t.id, w);
    if (wasLocked) {
      try { await env.DB.prepare('UPDATE users SET unplugged = 1, unplugged_at = CASE WHEN unplugged_at IS NULL OR unplugged_at = 0 THEN ? ELSE unplugged_at END WHERE id = ?').bind(nowMs(), t.id).run(); } catch (e2) { }
    } else {
      await clearAccountUnplugFlag(env, t.id);
    }
    await env.DB.prepare('INSERT INTO progress (user_id, xp, updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET xp = 0, updated_at = excluded.updated_at').bind(t.id, 0, nowMs()).run();
    await logTx(env, auth.user.id, 'admin:reset', 0, { target: name });
    return done({ progress: { xp: 0 }, unplugged: wasLocked });
  }
  if (action === 'xp') {
    const xp = clamp(int(body.xp, 0), 0, 100000000);
    await env.DB.prepare('INSERT INTO progress (user_id, xp, updated_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET xp = excluded.xp, updated_at = excluded.updated_at').bind(t.id, xp, nowMs()).run();
    await logTx(env, auth.user.id, 'admin:xp', 0, { target: name, xp });
    return done({ progress: { xp } });
  }
  if (action === 'money') {
    const amt = clamp(int(body.amount, 0), -10000000, 10000000);
    w.money = Math.max(0, w.money + amt); if (w.money > w.peak) w.peak = w.money;
    await putWallet(env, t.id, w);
    await logTx(env, auth.user.id, 'admin:money', amt, { target: name });
    return done({ amount: amt });
  }
  if (action === 'role') {
    const role = body.role === 'admin' ? 'admin' : 'user';
    await env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(role, t.id).run();
    await logTx(env, auth.user.id, 'admin:role', 0, { target: name, role });
    return json({ ok: true, username: t.username, action, role, wallet: w, meta: wm });
  }
  return err('unknown action');
}
async function handleAdminIpLocks(req, env, auth) {
  if (!auth || auth.user.role !== 'admin') return err('Admin only', 403);
  const rows = await env.DB.prepare(
    'SELECT i.ip_hash, i.ip_masked, i.user_id, i.created_at, i.active, u.username FROM unplug_ips i ' +
    'LEFT JOIN users u ON u.id = i.user_id WHERE i.active = 1 ORDER BY i.created_at DESC LIMIT 500'
  ).all();
  return json({ ok: true, ips: (rows.results || []).map(r => ({
    hash: r.ip_hash, ipHash: r.ip_hash, ip_hash: r.ip_hash,
    masked: r.ip_masked || '', ipMasked: r.ip_masked || '', ip_masked: r.ip_masked || '',
    userId: r.user_id == null ? null : r.user_id, user_id: r.user_id == null ? null : r.user_id,
    username: r.username || '',
    createdAt: Math.max(0, int(r.created_at, 0)), created_at: Math.max(0, int(r.created_at, 0)),
    active: true
  })) });
}
async function handleAdminClearIp(req, env, auth, body) {
  if (!auth || auth.user.role !== 'admin') return err('Admin only', 403);
  body = body || {};
  let cleared = 0;
  const all = body.all === true || body.clearAll === true || body.clear_all === true;
  const h = body.hash || body.ipHash || body.ip_hash || body.id;
  if (all) {
    const r = await env.DB.prepare('UPDATE unplug_ips SET active = 0 WHERE active = 1').run();
    cleared = (r.meta && r.meta.changes) || 0;
  } else if (h) {
    const r = await env.DB.prepare('UPDATE unplug_ips SET active = 0 WHERE ip_hash = ? AND active = 1').bind(String(h)).run();
    cleared = (r.meta && r.meta.changes) || 0;
  } else if (body.userId != null || body.user_id != null || body.username) {
    let uid = body.userId != null ? body.userId : body.user_id;
    if (uid == null && body.username) {
      const uname = String(body.username).trim().toLowerCase().replace(/^@/, '');
      const u = await env.DB.prepare('SELECT id FROM users WHERE username_lc = ?').bind(uname).first();
      if (u) uid = u.id;
    }
    if (uid != null) {
      const r = await env.DB.prepare('UPDATE unplug_ips SET active = 0 WHERE user_id = ? AND active = 1').bind(uid).run();
      cleared = (r.meta && r.meta.changes) || 0;
    }
  } else {
    return err('hash, userId, username or all required');
  }
  try { await logTx(env, auth.user.id, 'admin:clearip', 0, { cleared, all: !!all, hash: h ? String(h).slice(0, 16) : '' }); } catch (e) { }
  return json({ ok: true, cleared });
}
async function handleAdminGrant(req, env, auth, body) {
  if (!auth || auth.user.role !== 'admin') return err('Admin only', 403);
  const name = String(body.username || '').trim().toLowerCase();
  const role = body.role === 'user' ? 'user' : 'admin';
  if (!name) return err('username required');
  const u = await env.DB.prepare('SELECT id FROM users WHERE username_lc = ?').bind(name).first();
  if (!u) return err('No such user');
  await env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(role, u.id).run();
  await logTx(env, auth.user.id, 'admin:role', 0, { target: name, role });
  return json({ ok: true, username: name, role });
}
async function handleAdminMoney(req, env, auth, body) {
  if (!auth || auth.user.role !== 'admin') return err('Admin only', 403);
  const amt = clamp(int(body.amount, 10000), -10000000, 10000000);
  let target = auth.user;
  if (body.username) {
    const t = await env.DB.prepare('SELECT * FROM users WHERE username_lc = ?').bind(String(body.username).trim().toLowerCase()).first();
    if (!t) return err('No such user');
    target = t;
  }
  const w = await getWallet(env, target.id);
  w.money = Math.max(0, w.money + amt); if (w.money > w.peak) w.peak = w.money;
  await putWallet(env, target.id, w);
  await logTx(env, auth.user.id, 'admin:money', amt, { target: target.username_lc });
  return json({ ok: true, wallet: w, target: target.username_lc });
}

/* ---------------- dispatcher ---------------- */
export default {
  async fetch(req, env) {
    // tolerate both the canonical DB binding and the older "room-game-db" binding name in wrangler.toml
    if (!env.DB && env['room-game-db']) env = Object.assign({}, env, { DB: env['room-game-db'] });
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const url = new URL(req.url);
    let path = url.pathname.replace(/\/+$/, '');
    if (path.startsWith('/api')) path = path.slice(4);
    if (!path) path = '/';
    const respond = (r) => { for (const [k, v] of Object.entries(cors)) { try { r.headers.set(k, v); } catch (e) { } } return r; };
    try {
      let body = {};
      if (req.method === 'POST') {
        try { body = await req.json(); } catch (e) { body = {}; }
        if (!body || typeof body !== 'object') body = {};
      }
      const runMutation = async (handler) => {
        const auth = await authUser(req, env);
        if (!auth) return respond(err('Not signed in', 401));
        const st = await lockState(env, req, auth);
        if (st.locked) return respond(lockedJson());
        try { return respond(await handler(req, env, auth, body)); }
        catch (e) { return respond(err('Server error: ' + String(e && e.message || e).slice(0, 160), 500)); }
      };
      if (path === '/health') return respond(json({ ok: true, service: 'room-game-api', time: nowMs() }));
      if (path === '/unplug/status' && req.method === 'GET') {
        const auth = await authUser(req, env);
        return respond(await handleUnplugStatus(req, env, auth));
      }
      if (path === '/unplug/commit' && req.method === 'POST') {
        const auth = await authUser(req, env);
        return respond(await handleUnplugCommit(req, env, auth, body));
      }
      if (path === '/auth/register' && req.method === 'POST') return respond(await handleRegister(req, env, body));
      if (path === '/auth/login' && req.method === 'POST') return respond(await handleLogin(req, env, body));
      if (path === '/auth/logout' && req.method === 'POST') {
        const auth = await authUser(req, env);
        if (auth) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(auth.tokenHash).run();
        return respond(json({ ok: true }));
      }
      if (path === '/me' && req.method === 'GET') {
        const auth = await authUser(req, env);
        if (!auth) return respond(err('Not signed in', 401));
        return respond(json(await profileResponse(env, auth.user, null, req)));
      }
      if (path === '/state' && req.method === 'POST') return await runMutation(handleState);
      if (path === '/wallet/credit' && req.method === 'POST') return await runMutation(handleCredit);
      if (path === '/wallet/debit' && req.method === 'POST') return await runMutation(handleDebit);
      if (path === '/casino/slots' && req.method === 'POST') return await runMutation(handleSlots);
      if (path === '/casino/roulette' && req.method === 'POST') return await runMutation(handleRoulette);
      if (path === '/casino/plinko' && req.method === 'POST') return await runMutation(handlePlinko);
      if (path === '/casino/blackjack/start' && req.method === 'POST') return await runMutation(handleBjStart);
      if (path === '/casino/blackjack/action' && req.method === 'POST') return await runMutation(handleBjAction);
      if (path === '/drugs/buy' && req.method === 'POST') return await runMutation(handleDrugBuy);
      if (path === '/drugs/use' && req.method === 'POST') return await runMutation(handleDrugUse);
      if (path === '/shop/buy' && req.method === 'POST') return await runMutation(handleShopBuy);
      if (path === '/admin/users' && req.method === 'GET') {
        const auth = await authUser(req, env); if (!auth) return respond(err('Not signed in', 401));
        return respond(await handleAdminUsers(req, env, auth));
      }
      if (path === '/admin/unplug-ips' && req.method === 'GET') {
        const auth = await authUser(req, env); if (!auth) return respond(err('Not signed in', 401));
        return respond(await handleAdminIpLocks(req, env, auth));
      }
      if (path === '/admin/unplug-ip' && req.method === 'POST') {
        const auth = await authUser(req, env); if (!auth) return respond(err('Not signed in', 401));
        return respond(await handleAdminClearIp(req, env, auth, body));
      }
      if (path === '/admin/grant' && req.method === 'POST') {
        const auth = await authUser(req, env); if (!auth) return respond(err('Not signed in', 401));
        return respond(await handleAdminGrant(req, env, auth, body));
      }
      if (path === '/admin/money' && req.method === 'POST') {
        const auth = await authUser(req, env); if (!auth) return respond(err('Not signed in', 401));
        return respond(await handleAdminMoney(req, env, auth, body));
      }
      if (path === '/admin/user' && req.method === 'POST') {
        const auth = await authUser(req, env); if (!auth) return respond(err('Not signed in', 401));
        return respond(await handleAdminUser(req, env, auth, body));
      }
      return respond(err('Not found', 404));
    } catch (e) {
      return respond(err('Server error: ' + String(e && e.message || e).slice(0, 160), 500));
    }
  }
};
