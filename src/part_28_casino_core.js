/* PART 28 — LUCKY ROOM CORE: accounts, wallet, earning hooks, shop upgrades, cosmetics, casino fx/audio */
(() => {
  'use strict';
  const W = window, $c = (id) => document.getElementById(id);
  const ACC_KEY = 'room3d-accounts-v1', CUR_KEY = 'room3d-acc-current', GUEST_KEY = 'room3d-wallet-guest-v1';
  const SESSION_KEY = 'room3d-session-v1', API_BASE_KEY = 'room3d-api-base';

  /* ---------------- server API (Cloudflare Worker + D1, configured at build time or ?api=) ---------------- */
  const API = { base: '', token: '', online: false, role: 'user', lastErr: '', lastAt: 0 };
  (function initApi() {
    let b = '';
    try {
      const u = new URL(location.href);
      const q = u.searchParams.get('api');
      if (q) b = q;
      else b = localStorage.getItem(API_BASE_KEY) || '';
      if (!b && typeof window.__ROOM_API_BASE === 'string') b = window.__ROOM_API_BASE;
      if (q) { try { localStorage.setItem(API_BASE_KEY, q); } catch (e) { } }
      API.token = localStorage.getItem(SESSION_KEY) || '';
    } catch (e) { }
    API.base = String(b || '').trim().replace(/\/+$/, '');
    if (API.base && !/^https?:\/\//i.test(API.base) && API.base[0] !== '/') API.base = 'https://' + API.base;
  })();
  /* -------- shared UNPLUG cache/blackout helpers (template exposes window.__unplug*) -------- */
  function casUnplugCacheWrite(v) {
    try {
      if (typeof window.__unplugCacheSet === 'function') window.__unplugCacheSet(v || '1');
      else localStorage.setItem('room3d-unplug-v1', String(v || '1'));
    } catch (e) { }
  }
  function casUnplugCacheWipe() {
    try {
      if (typeof window.__unplugCacheClear === 'function') window.__unplugCacheClear();
      else localStorage.removeItem('room3d-unplug-v1');
    } catch (e) { }
  }
  function casUnplugBlack(on) {
    try { if (typeof window.__unplugBlackout === 'function') window.__unplugBlackout(!!on); } catch (e) { }
  }
  function casUnplugUserVal() { try { return (CS && CS.user && CS.user.username) || ''; } catch (e) { return ''; } }
  function casUnplugLockedMeta() { try { return !!(M && M.meta && M.meta.ending === 'unplugged'); } catch (e) { return false; } }
  function casOnServerLockedResponse() {
    try {
      if (M && M.meta && M.meta.ending !== 'unplugged') {
        M.meta = Object.assign({}, casNormMeta(M.meta), { ending: 'unplugged' });
        try { if (typeof window.__metaChanged === 'function') window.__metaChanged(); } catch (e) { }
      }
    } catch (e) { }
    try { window.__unplugStatus = Object.assign({}, window.__unplugStatus || {}, { checked: true, locked: true, source: (window.__unplugStatus && window.__unplugStatus.source) || 'ip' }); } catch (e) { }
    casUnplugCacheWrite(casUnplugUserVal() || '1');
    casUnplugBlack(true);
  }
  function casApplyLocalUnlockOverride(rec) {
    try {
      const st = window.__unplugStatus;
      if (API.base && st && st.checked && !st.locked && rec && rec.meta && rec.meta.ending === 'unplugged') {
        return Object.assign({}, rec, { meta: Object.assign({}, casNormMeta(rec.meta), { ending: '' }) });
      }
    } catch (e) { }
    return rec;
  }
  async function apiReq(method, path, body, opts) {
    if (!API.base) return { ok: false, offline: true, err: 'Server not configured' };
    const ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const tm = ctl ? setTimeout(() => { try { ctl.abort(); } catch (e) { } }, (opts && opts.timeoutMs) || 7000) : null;
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (API.token) headers.Authorization = 'Bearer ' + API.token;
      const res = await fetch(API.base + path, { method: method, headers: headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl ? ctl.signal : undefined });
      let data = null; try { data = await res.json(); } catch (e) { data = null; }
      if (tm) clearTimeout(tm);
      API.online = true; API.lastAt = Date.now();
      if (res.status === 423 || (data && data.locked === true && data.err === 'UNPLUGGED')) {
        try { casOnServerLockedResponse(); } catch (e) { }
      }
      if (!res.ok || (data && data.ok === false)) {
        const em = (data && data.err) || ('HTTP ' + res.status);
        API.lastErr = em;
        return { ok: false, status: res.status, err: em, data: data || null };
      }
      API.lastErr = '';
      return { ok: true, status: res.status, data: data || {} };
    } catch (e) {
      if (tm) clearTimeout(tm);
      API.online = false; API.lastAt = Date.now();
      API.lastErr = (e && e.name === 'AbortError') ? 'Request timed out' : 'Server unreachable';
      return { ok: false, offline: true, err: API.lastErr };
    }
  }
  function casApiStatusText() {
    if (!API.base) return 'NOT CONFIGURED';
    if (API.online) return 'CONNECTED' + (API.lastErr ? ' · LAST ERROR: ' + API.lastErr : '');
    return API.lastErr ? 'OFFLINE · ' + API.lastErr : 'NOT CONNECTED YET';
  }
  function casApiStatusHtml() {
    if (!API.base) return 'Server not configured — accounts are saved in this browser only. Set the API URL in server/api_base.txt and rebuild to enable cloud saves.';
    return 'API: ' + esc(API.base) + '<br>STATUS: ' + esc(casApiStatusText()) + (API.lastAt ? ' · checked ' + new Date(API.lastAt).toLocaleTimeString() : '');
  }
  async function casApiPing() {
    if (!API.base) { API.online = false; API.lastErr = 'Server not configured'; return false; }
    const r = await apiReq('GET', '/health', undefined, { timeoutMs: 6000 });
    return !!r.ok;
  }
  let stateSyncT = 0;
  function casSyncStateNow() {
    if (!(API.base && API.token && CS.user)) return;
    const body = { debt: M.debt, loanDue: M.loanDue, defaulted: M.defaulted, penalty: M.penalty, losses: M.losses.slice(-120), meta: casNormMeta(M.meta), drugs: casNormDrugs(M.drugs) };
    try { if (typeof PROG !== 'undefined' && PROG) body.xp = Math.max(0, Math.round(PROG.xp || 0)); } catch (e) { }
    apiReq('POST', '/state', body).catch(() => { });
  }
  function casScheduleStateSync() {
    if (!(API.base && API.token && CS.user) || stateSyncT) return;
    stateSyncT = setTimeout(() => { stateSyncT = 0; casSyncStateNow(); }, 900);
  }
  window.__casinoOnXP = function () { casScheduleStateSync(); };
  function casGuestPayload() {
    const g = casGuestRec() || {};
    let xp = 0; try { if (typeof PROG !== 'undefined' && PROG) xp = Math.round(PROG.xp || 0); } catch (e) { }
    const gd = casNormDrugs(g && g.drugs);
    const gm = casNormMeta(g && g.meta);
    const gmAny = !!(gm.simDone || gm.classicUI || gm.ending || gm.star || gm.jazzyWhiteEyes || gm.trophies.prophet || gm.trophies.d4 || gm.trophies.sim || gm.trophies.jazzy || gm.trophies.red);
    const has = g && ((+g.money || 0) > 0 || Object.keys(g.owned || {}).length || Object.keys(g.up || {}).length || (g.stats && (+g.stats.spins || +g.stats.earned)) || (Array.isArray(g.losses) && g.losses.length) || gd.turbo > 0 || gd.moon > 0 || gd.demon > 0 || gd.redDrink > 0 || gmAny);
    if (!has && !xp) return null;
    return { money: Math.max(0, Math.round(+g.money || 0)), owned: g.owned || {}, up: g.up || {}, stats: g.stats || {}, losses: Array.isArray(g.losses) ? g.losses : [], drugs: casNormDrugs(g.drugs), meta: casNormMeta(g.meta), xp: Math.max(0, xp) };
  }
  function casLoadServerProgress(prog) {
    if (!CS.user) return;
    try {
      let all = {}; try { all = JSON.parse(localStorage.getItem('room3d-levels') || '{}') || {}; } catch (e) { all = {}; }
      const xp = Math.max(0, Math.round(+((prog && prog.xp) || 0)));
      all[String(CS.user).toLowerCase()] = { xp: xp, at: Date.now() };
      localStorage.setItem('room3d-levels', JSON.stringify(all));
      if (typeof loadProg === 'function') loadProg();
    } catch (e) { }
  }
  function casApplyServerWallet(w) {
    if (!w || typeof w !== 'object') return;
    if (w.drugs && typeof w.drugs === 'object') M.drugs = casNormDrugs(w.drugs);
    // account meta (trophies / REALITY.ENGINE unlock / UI choice) is applied authoritatively on session load
    // (casSetWallet) and synced through /state; regular wallet responses are not allowed to clobber a fresh
    // local unlock/toggle before the debounced state sync reaches the server.
    if (typeof w.money === 'number') M.money = Math.max(0, Math.round(w.money));
    if (typeof w.peak === 'number') M.peak = Math.max(M.money, Math.round(w.peak));
    if (Array.isArray(w.losses)) M.losses = w.losses.filter(l => l && typeof l.a === 'number' && typeof l.t === 'number');
    if (w.owned && typeof w.owned === 'object') M.owned = Object.assign({}, w.owned);
    if (w.up && typeof w.up === 'object') M.up = Object.assign({}, w.up);
    if (w.stats && typeof w.stats === 'object') M.stats = Object.assign({ earned: 0, lost: 0, won: 0, spins: 0, best: 0 }, w.stats);
    // debt / loan fields sync separately through /state (avoids races right after taking a loan)
    casWalletBump();
    casHud();
  }
  function casApplySession(data, token) {
    if (token) { API.token = token; try { localStorage.setItem(SESSION_KEY, token); } catch (e) { } }
    const u = data && data.user ? data.user : {};
    CS.user = u.username_lc || String(u.username || '').toLowerCase();
    CS.role = u.role || 'user'; API.role = CS.role;
    casSetWallet(data.wallet || { money: 0, peak: 0 });
    try {
      const lockedNow = !!(data && data.locked === true) || casUnplugLockedMeta();
      if (lockedNow) {
        if (!casUnplugLockedMeta()) {
          M.meta = Object.assign({}, casNormMeta(M.meta), { ending: 'unplugged' });
          try { if (typeof window.__metaChanged === 'function') window.__metaChanged(); } catch (e) { }
        }
        casUnplugCacheWrite(u.username || CS.user || '1');
        casUnplugBlack(true);
        try { window.__unplugStatus = { checked: true, locked: true, source: (data && data.unplugSource) || null, role: CS.role, username: u.username || '' }; } catch (e) { }
      } else if (data && data.ok && data.locked === false) {
        // server explicitly reported an unlocked account/IP: clear stale local cache/blackout
        casUnplugCacheWipe();
        casUnplugBlack(false);
        try { window.__unplugStatus = { checked: true, locked: false, source: null, role: CS.role, username: u.username || '' }; } catch (e) { }
      }
    } catch (e) { }
    try { localStorage.removeItem(GUEST_KEY); } catch (e) { }
    casLoadServerProgress(data.progress || { xp: 0 });
    casApplyCosmetics(); casHud();
    if (typeof window.__adminRefresh === 'function') { try { window.__adminRefresh(); } catch (e) { } }
  }
  function casServerMode() { return !!(API.base && API.token && CS.user); }
  /* the admin menu button lives in the bottom-right corner; hide it entirely for non-admin signed-out players */
  try { document.body.classList.toggle('is-admin', false); } catch (e) { }

  const CS = {
    user: null, role: 'user', inCasino: false, inMine: false, modal: false, wasLocked: false, timer: [],
    offerArmed: false, stage: null, mineStage: null, built: false, mineBuilt: false,
    cols: [], saved: null, env: null, _pendingStake: 0
  };
  const M = { money: 0, peak: 0, losses: [], owned: {}, up: {}, stats: {}, debt: 0, loanDue: 0, defaulted: false, penalty: '', drugs: { turbo: 0, moon: 0, demon: 0, redDrink: 0, order: [] }, walletVersion: 0, meta: { simDone: false, classicUI: false, trophies: { prophet: false, d4: false, sim: false, jazzy: false, red: false }, ending: '', star: false, jazzyWhiteEyes: false, resetAt: 0 } };
  const CAS_CONSUMABLE_IDS = ['turbo', 'moon', 'demon', 'redDrink'];
  function casNormDrugs(o) {
    o = (o && typeof o === 'object') ? o : {};
    const out = {
      turbo: Math.max(0, Math.min(999, Math.round(+o.turbo || 0))),
      moon: Math.max(0, Math.min(999, Math.round(+o.moon || 0))),
      demon: Math.max(0, Math.min(999, Math.round(+o.demon || 0))),
      redDrink: Math.max(0, Math.min(99, Math.round(+o.redDrink || 0))),
      order: []
    };
    // order = owned ids only: provided acquisition order first, then missing owned ids in canonical order (legacy 3-count objects migrate this way)
    const ord = [];
    if (Array.isArray(o.order)) {
      for (const raw of o.order) {
        const id = String(raw);
        if (CAS_CONSUMABLE_IDS.includes(id) && !ord.includes(id) && out[id] > 0) ord.push(id);
      }
    }
    for (const id of CAS_CONSUMABLE_IDS) if (out[id] > 0 && !ord.includes(id)) ord.push(id);
    out.order = ord;
    return out;
  }
  /* Wallet versioning + pending-stake reservations for deferred game commits (part_30):
     M.money is always the last COMMITTED balance. Bets in flight reserve stake in CS._pendingStake;
     affordability is M.money - pending. Game wallets commit at animation reveal via casCommitGameWallet. */
  function casWalletBump() { M.walletVersion = (M.walletVersion | 0) + 1; return M.walletVersion; }
  function casWalletVersion() { return M.walletVersion | 0; }
  function casPendingStake() { return Math.max(0, Math.round(+CS._pendingStake || 0)); }
  function casAvailableMoney() { return (M.money || 0) - casPendingStake(); }
  function casReserveStake(n) { n = Math.max(0, Math.round(+n || 0)); CS._pendingStake = casPendingStake() + n; return CS._pendingStake; }
  function casReleaseStake(n) { n = Math.max(0, Math.round(+n || 0)); CS._pendingStake = Math.max(0, casPendingStake() - n); return CS._pendingStake; }
  function casCommitGameWallet(wallet, delta, versionAtReq, opts) {
    opts = opts || {};
    let committed = false;
    const versionUnchanged = versionAtReq != null && ((M.walletVersion | 0) === (versionAtReq | 0));
    if (wallet && !opts.forceDelta && versionUnchanged) {
      casApplyServerWallet(wallet);
      committed = true;
    } else if (delta && typeof delta === 'object') {
      const dm = Math.round(+delta.money || 0);
      if (dm) M.money = Math.max(0, (M.money || 0) + dm);
      if (wallet && typeof wallet.peak === 'number') M.peak = Math.max(M.peak || 0, Math.round(wallet.peak));
      if (M.money > (M.peak || 0)) M.peak = M.money;
      if (delta.loss && typeof delta.loss.a === 'number') {
        M.losses.push({ t: Math.round(+delta.loss.t || Date.now()), a: Math.round(delta.loss.a) });
        casPrune();
      }
      if (delta.stats && typeof delta.stats === 'object') {
        M.stats.earned = (M.stats.earned || 0) + Math.round(+delta.stats.earned || 0);
        M.stats.lost = (M.stats.lost || 0) + Math.round(+delta.stats.lost || 0);
        M.stats.spins = (M.stats.spins || 0) + Math.round(+delta.stats.spins || 0);
        if (typeof delta.stats.best === 'number') M.stats.best = Math.max(M.stats.best || 0, Math.round(delta.stats.best));
      } else if (+delta.bet > 0 || +delta.pay > 0) {
        M.stats.spins = (M.stats.spins || 0) + 1;
        M.stats.earned = (M.stats.earned || 0) + Math.max(0, dm + Math.round(+delta.bet || 0));
        if (+delta.pay > (M.stats.best || 0)) M.stats.best = Math.round(+delta.pay);
      }
      committed = true;
    } else if (wallet) {
      if (typeof wallet.peak === 'number') M.peak = Math.max(M.peak || 0, Math.round(wallet.peak));
      casApplyServerWallet(wallet);
      committed = true;
    }
    if (delta && +delta.debt > 0) {
      M.debt = Math.max(0, (M.debt || 0) - Math.round(+delta.debt));
      if (!M.debt) {
        M.defaulted = false; M.penalty = '';
        try { if (typeof window.__loanClearPenalty === 'function') window.__loanClearPenalty(); } catch (e) { }
      }
      try { if (typeof window.__loanUpdate === 'function') window.__loanUpdate(); } catch (e) { }
    }
    if (committed) { casWalletBump(); casHud(); casPersist(); }
    return committed;
  }
  async function casRefreshFromServer() {
    if (!API.base || !API.token || !CS.user) return false;
    const r = await apiReq('GET', '/me');
    if (r.ok && r.data && r.data.user) { casApplySession(r.data, null); return true; }
    if (r.ok && r.data && r.data.wallet) { casApplyServerWallet(r.data.wallet); return true; }
    return false;
  }
  function casNormMeta(o) {
    o = (o && typeof o === 'object') ? o : {};
    const t = (o.trophies && typeof o.trophies === 'object') ? o.trophies : {};
    const end = (o.ending === 'unplugged' || o.ending === 'antivirus' || o.ending === 'letbe') ? o.ending : '';
    return {
      simDone: !!o.simDone, classicUI: !!o.classicUI,
      trophies: { prophet: !!t.prophet, d4: !!t.d4, sim: !!t.sim, jazzy: !!t.jazzy, red: !!t.red },
      ending: end, star: !!o.star, jazzyWhiteEyes: !!o.jazzyWhiteEyes, resetAt: Math.max(0, Math.round(+o.resetAt || 0))
    };
  }
  function casMergeMeta(a, b) {
    a = casNormMeta(a); b = casNormMeta(b);
    // antivirus reset carries a newer resetAt epoch: it replaces old progress instead of OR-merging it back in
    if (a.resetAt !== b.resetAt) {
      const base = (a.resetAt > b.resetAt) ? a : b, other = (a.resetAt > b.resetAt) ? b : a;
      const out = casNormMeta(base);
      out.star = !!(base.star || other.star);
      // the newer resetAt epoch always wins for ending/lock state (admin unban / antivirus / new ending)
      return out;
    }
    let end = (a.ending === 'unplugged' || b.ending === 'unplugged') ? 'unplugged' : (a.ending || b.ending);
    if (a.ending === 'antivirus' && b.ending === '' && (b.simDone || b.trophies.prophet || b.trophies.d4 || b.trophies.sim || b.trophies.jazzy || b.trophies.red)) end = '';
    if (b.ending === 'antivirus' && a.ending === '' && (a.simDone || a.trophies.prophet || a.trophies.d4 || a.trophies.sim || a.trophies.jazzy || a.trophies.red)) end = '';
    return {
      simDone: !!(a.simDone || b.simDone), classicUI: !!(a.classicUI || b.classicUI),
      trophies: { prophet: !!(a.trophies.prophet || b.trophies.prophet), d4: !!(a.trophies.d4 || b.trophies.d4), sim: !!(a.trophies.sim || b.trophies.sim), jazzy: !!(a.trophies.jazzy || b.trophies.jazzy), red: !!(a.trophies.red || b.trophies.red) },
      ending: end, star: !!(a.star || b.star), jazzyWhiteEyes: !!(a.jazzyWhiteEyes || b.jazzyWhiteEyes), resetAt: a.resetAt
    };
  }
  W.__casino = { CS, M };

  /* ---------------- CSS ---------------- */
  const css = document.createElement('style'); css.id = 'cas-style';
  css.textContent = `
  #cas-wallet{position:fixed;right:16px;top:188px;z-index:60;pointer-events:none;text-align:right;font-family:inherit;transition:opacity .2s}
  body:not(.playing) #cas-wallet,body.modal-open #cas-wallet,body.cas-mine-on #cas-wallet{opacity:0}
  .cw-money{display:inline-block;padding:6px 12px;border-radius:3px;background:rgba(0,0,0,.9);border:1px solid #fff;color:#fff;font-weight:900;font-size:17px;letter-spacing:.5px;box-shadow:0 6px 18px rgba(0,0,0,.55);text-shadow:none}
  .cw-user{display:block;margin-top:4px;font-size:10px;letter-spacing:1.2px;color:#d0d0d0;opacity:.9;text-shadow:0 1px 2px #000}
  .cas-float{position:fixed;right:26px;top:222px;z-index:90;pointer-events:none;color:#fff;font-weight:900;font-size:16px;text-shadow:0 2px 4px #000,0 0 12px rgba(255,255,255,.45);animation:casFloat 1.2s ease-out forwards}
  @keyframes casFloat{0%{opacity:0;transform:translateY(8px) scale(.8)}20%{opacity:1;transform:translateY(0) scale(1.1)}100%{opacity:0;transform:translateY(-46px) scale(1)}}
  .cas-modal{position:fixed;inset:0;z-index:95;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.82);backdrop-filter:blur(4px);padding:12px}
  .cas-card{position:relative;width:min(94vw,640px);max-height:92vh;overflow:auto;border-radius:4px;padding:18px 18px 16px;background:rgba(0,0,0,.96);border:1px solid rgba(255,255,255,.85);box-shadow:0 0 0 1px rgba(255,255,255,.1) inset,0 24px 70px rgba(0,0,0,.8);color:#fff;font-family:inherit}
  .cas-card.shake{animation:casShake .42s linear}
  @keyframes casShake{0%,100%{transform:translate(0,0) rotate(0)}15%{transform:translate(-9px,4px) rotate(-1.2deg)}30%{transform:translate(8px,-5px) rotate(1deg)}45%{transform:translate(-6px,-3px) rotate(-.7deg)}60%{transform:translate(5px,3px) rotate(.6deg)}80%{transform:translate(-2px,1px)}}
  .cas-card.cas-big{width:min(96vw,760px)}
  .cas-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
  .cas-title{font-size:20px;font-weight:900;letter-spacing:1.5px;color:#fff;text-shadow:none;margin:0;text-transform:uppercase}
  .cas-x{flex:0 0 auto;width:34px;height:34px;border-radius:2px;border:1px solid rgba(255,255,255,.55);background:rgba(0,0,0,.5);color:#fff;font-weight:900;font-size:16px;cursor:pointer}
  .cas-x:hover{background:#fff;color:#000;border-color:#fff}
  .cas-bal{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 12px;border-radius:2px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.24);margin-bottom:10px;font-size:13px}
  .cas-bal b{color:#fff;font-size:18px;text-shadow:none}
  .cas-btn{border:1px solid #fff;border-radius:3px;padding:10px 16px;font-weight:900;font-size:14px;letter-spacing:.6px;cursor:pointer;color:#000;background:#fff;box-shadow:none;text-transform:uppercase}
  .cas-btn:hover{background:#e0e0e0;border-color:#fff;color:#000} .cas-btn:active{transform:translateY(1px);box-shadow:none;background:#d0d0d0;color:#000}
  .cas-btn:disabled{opacity:.4;cursor:not-allowed;filter:none}
  .cas-btn.ghost{background:rgba(0,0,0,.45);color:#fff;border:1px solid rgba(255,255,255,.5);box-shadow:none}
  .cas-btn.ghost:hover{background:#fff;color:#000;border-color:#fff}
  .cas-btn.red{background:#fff;color:#000;border:1px solid #fff;box-shadow:none}
  .cas-btn.red:hover{background:#dedede;color:#000}
  .cas-btn.green{background:#c9c9c9;color:#000;border:1px solid #c9c9c9;box-shadow:none}
  .cas-btn.green:hover{background:#dedede;color:#000;border-color:#fff}
  .cas-btn.sm{padding:7px 10px;font-size:12px;border-radius:2px}
  .cas-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .cas-row.center{justify-content:center}
  .cas-bet{font-size:13px;padding:6px 10px;border-radius:2px;background:rgba(0,0,0,.55);border:1px solid rgba(255,255,255,.32)}
  .cas-bet b{color:#fff}
  .cas-note{font-size:11px;opacity:.75;line-height:1.4;margin-top:8px}
  .cas-msg{min-height:22px;text-align:center;font-weight:900;font-size:15px;letter-spacing:.5px;margin-top:8px;color:#fff;text-shadow:none}
  .cas-msg.lose{color:#a8a8a8;text-shadow:none}
  .cas-msg.win{color:#fff;text-shadow:0 0 12px rgba(255,255,255,.35)}
  .cas-input{width:100%;box-sizing:border-box;padding:10px 12px;border-radius:2px;border:1px solid rgba(255,255,255,.4);background:rgba(0,0,0,.75);color:#fff;font-size:14px;font-family:inherit;margin:6px 0}
  .cas-input:focus{outline:2px solid #fff;border-color:#fff}
  .cas-input::placeholder{color:#8a8a8a}
  .cas-tabs{display:flex;gap:8px;margin-bottom:10px}
  .cas-tabs .cas-btn{flex:1}
  .cas-tabs .cas-btn.on{background:#fff;color:#000;border-color:#fff;outline:2px solid #fff;outline-offset:2px}
  /* slots */
  .cas-reels{display:flex;justify-content:center;gap:10px;margin:14px 0;padding:14px;border-radius:4px;background:rgba(0,0,0,.8);border:1px solid rgba(255,255,255,.6);box-shadow:inset 0 0 26px rgba(0,0,0,.7)}
  .cas-reel{width:82px;height:104px;border-radius:3px;background:#fff;color:#000;display:flex;align-items:center;justify-content:center;font-size:50px;box-shadow:inset 0 0 12px rgba(0,0,0,.25);overflow:hidden}
  .cas-reel.spin{filter:blur(1px);animation:casReelBlur .12s linear infinite}
  @keyframes casReelBlur{0%{transform:translateY(-3px)}50%{transform:translateY(3px)}100%{transform:translateY(-3px)}}
  .cas-reel.win{outline:3px solid #fff;box-shadow:0 0 22px rgba(255,255,255,.45),inset 0 0 12px rgba(0,0,0,.2);animation:casPulse .5s ease-in-out infinite alternate}
  @keyframes casPulse{from{transform:scale(1)}to{transform:scale(1.08)}}
  /* roulette */
  .cas-rou-wrap{display:flex;justify-content:center;margin:6px 0}
  .cas-rou-wrap canvas{width:min(76vw,280px);height:min(76vw,280px);border-radius:50%;box-shadow:0 0 20px rgba(255,255,255,.2),0 8px 22px rgba(0,0,0,.6);background:#000}
  .cas-rou-bets{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:8px 0}
  .cas-rou-bets .cas-btn{padding:11px 6px;font-size:13px}
  /* blackjack */
  .cas-bj{display:flex;flex-direction:column;gap:8px;margin:10px 0}
  .cas-bj-hand{min-height:104px;display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:6px 10px;border-radius:3px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.3)}
  .cas-bj-label{font-size:11px;letter-spacing:1.2px;color:#d0d0d0;margin-bottom:2px}
  .bj-card{width:58px;height:84px;border-radius:3px;background:#fff;color:#111;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:22px;box-shadow:0 3px 8px rgba(0,0,0,.5);animation:bjIn .25s ease-out}
  .bj-card.red{color:#444}.bj-card.back{background:repeating-linear-gradient(45deg,#111,#111 6px,#fff 6px,#fff 8px);color:transparent;border:2px solid #fff}
  @keyframes bjIn{from{opacity:0;transform:translateY(-16px) rotate(-6deg)}to{opacity:1;transform:none}}
  /* plinko */
  .cas-pl-wrap{display:flex;justify-content:center;margin:6px 0}
  .cas-pl-wrap canvas{width:min(88vw,360px);border-radius:3px;background:#000;box-shadow:0 0 20px rgba(255,255,255,.16),inset 0 0 30px rgba(0,0,0,.6)}
  /* shop */
  .cas-shop-list{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  @media(max-width:520px){.cas-shop-list{grid-template-columns:1fr}}
  .cas-item{display:flex;flex-direction:column;gap:4px;padding:10px 12px;border-radius:3px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.24)}
  .cas-item.owned{border-color:#fff;background:rgba(255,255,255,.1)}
  .cas-item h4{margin:0;font-size:14px;color:#fff}
  .cas-item p{margin:0;font-size:11px;opacity:.8;line-height:1.35}
  .cas-item .cas-row{margin-top:6px;justify-content:space-between}
  .cas-price{font-weight:900;color:#fff;font-size:14px}
  #cas-fx{position:fixed;inset:0;pointer-events:none;z-index:120;overflow:hidden}
  .cas-coin{position:absolute;font-size:24px;font-weight:900;color:#fff;text-shadow:0 0 10px rgba(255,255,255,.55),0 2px 2px #000;animation:casCoinFly 1.15s cubic-bezier(.2,.7,.3,1) forwards}
  @keyframes casCoinFly{0%{opacity:0;transform:translate(0,0) scale(.4) rotate(0)}15%{opacity:1;transform:translate(calc(var(--dx)*.12),calc(var(--dy)*.12)) scale(1.25) rotate(20deg)}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(.7) rotate(var(--rot))}}
  #cas-flash{position:fixed;inset:0;pointer-events:none;z-index:110;opacity:0;background:radial-gradient(circle at 50% 45%,#fff 0%,#fff 45%,transparent 78%)}
  #cas-flash.go{animation:casFlash .55s ease-out forwards}
  @keyframes casFlash{0%{opacity:.95}100%{opacity:0}}
  #cas-banner{position:fixed;left:50%;top:22%;transform:translate(-50%,-50%);z-index:125;pointer-events:none;text-align:center;opacity:0}
  #cas-banner.show{animation:casBannerPop 1.5s cubic-bezier(.2,1.4,.4,1) forwards}
  #cas-banner .bn{font-size:clamp(34px,8vw,66px);font-weight:900;letter-spacing:3px;color:#fff;text-shadow:0 0 24px rgba(255,255,255,.55),0 4px 0 #333,0 8px 18px rgba(0,0,0,.7)}
  #cas-banner.jackpot .bn{color:#fff;text-shadow:0 0 30px rgba(255,255,255,.85),0 0 60px rgba(255,255,255,.5),0 4px 0 #333}
  #cas-banner.lose .bn{color:#cfcfcf;text-shadow:0 0 18px rgba(255,255,255,.35),0 4px 0 #111}
  #cas-banner .sb{margin-top:6px;font-size:clamp(18px,4vw,30px);font-weight:900;color:#fff;text-shadow:0 0 14px rgba(255,255,255,.5),0 2px 0 #222}
  @keyframes casBannerPop{0%{opacity:0;transform:translate(-50%,-50%) scale(.3) rotate(-8deg)}14%{opacity:1;transform:translate(-50%,-50%) scale(1.16) rotate(2deg)}24%{transform:translate(-50%,-50%) scale(1) rotate(0)}78%{opacity:1;transform:translate(-50%,-50%) scale(1.02)}100%{opacity:0;transform:translate(-50%,-58%) scale(.9)}}
  .cas-big .cas-reels{transform:scale(1.03)}
  /* mine overlay */
  #cas-mine{position:fixed;inset:0;z-index:85;display:none;pointer-events:none;font-family:inherit}
  body.cas-mine-on #cas-mine{display:block}
  body.cas-mine-on #hud,body.cas-mine-on #prompt,body.cas-mine-on #hint{display:none!important}
  .cm-top{position:absolute;left:50%;top:18px;transform:translateX(-50%);text-align:center;background:rgba(0,0,0,.9);border:1px solid rgba(255,255,255,.7);border-radius:4px;padding:10px 20px;color:#fff;box-shadow:0 0 24px rgba(0,0,0,.6)}
  .cm-time{font-size:30px;font-weight:900;letter-spacing:2px;text-shadow:0 0 12px rgba(255,255,255,.35)}
  .cm-lbl{font-size:11px;letter-spacing:1.5px;opacity:.8}
  .cm-bar{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);width:min(80vw,420px);text-align:center;pointer-events:auto}
  .cm-prog{height:10px;border-radius:2px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.5);overflow:hidden;margin-bottom:10px}
  .cm-prog i{display:block;height:100%;width:0%;background:#fff;box-shadow:0 0 12px rgba(255,255,255,.45)}
  .cm-btn{width:100%;padding:18px;font-size:22px;border-radius:4px;border:1px solid #fff;background:#fff;color:#000;font-weight:900;letter-spacing:2px;cursor:pointer;box-shadow:0 6px 0 #555,0 0 26px rgba(255,255,255,.22);animation:casPulse .5s ease-in-out infinite alternate}
  .cm-btn:active{transform:translateY(4px);box-shadow:0 2px 0 #555}
  .cm-hint{margin-top:6px;font-size:11px;color:#d8d8d8;opacity:.9;text-shadow:0 1px 2px #000}
  /* small radial glows behind results */
  .cas-glow{position:absolute;inset:-40%;background:radial-gradient(circle at 50% 40%,rgba(255,255,255,.2),transparent 60%);pointer-events:none;animation:casGlow 2.4s ease-in-out infinite alternate}
  @keyframes casGlow{from{opacity:.5}to{opacity:1}}
  /* ---- 3D gambling station minimal HUD ---- */
  body.cas-station-on{cursor:default}
  body.cas-station-on canvas{cursor:pointer}
  body.cas-station-on #crosshair,body.cas-station-on #hint,body.cas-station-on #mobile,body.cas-station-on #lock-btn{opacity:0!important;pointer-events:none!important}
  body.cas-station-on #cas-wallet{opacity:.72}
  #cas-station-hud{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:88;display:none;font-family:inherit;color:#fff;pointer-events:none;max-width:calc(100vw - 16px)}
  body.cas-station-on #cas-station-hud{display:block}
  .csh{pointer-events:auto;background:rgba(8,5,16,.86);border:1px solid rgba(255,255,255,.55);border-radius:6px;padding:7px 10px;display:flex;flex-direction:column;gap:5px;min-width:270px;max-width:min(94vw,560px);box-shadow:0 8px 24px rgba(0,0,0,.55);font-size:12px}
  .csh-top{display:flex;align-items:center;gap:10px;justify-content:space-between}
  .csh-name{font-weight:900;letter-spacing:1.4px;font-size:11px;opacity:.85;text-transform:uppercase}
  .csh-bal{font-weight:900;color:#fff;margin-left:auto;font-size:13px}
  .csh-x{width:24px;height:24px;padding:0;line-height:1;border-radius:4px;border:1px solid rgba(255,255,255,.45);background:rgba(0,0,0,.5);color:#fff;cursor:pointer;font-weight:900;font-size:12px}
  .csh-x:hover{background:#fff;color:#000}
  .csh-row{display:flex;align-items:center;gap:5px;flex-wrap:wrap;justify-content:center}
  .csh-btn{border:1px solid rgba(255,255,255,.5);background:rgba(255,255,255,.1);color:#fff;border-radius:4px;padding:5px 9px;font-weight:800;font-size:11px;letter-spacing:.4px;cursor:pointer;line-height:1.1}
  .csh-btn:hover{background:#fff;color:#000}
  .csh-btn:disabled{opacity:.32;cursor:not-allowed}
  .csh-btn.primary{background:#fff;color:#000;border-color:#fff}
  .csh-btn.ghost{background:rgba(0,0,0,.35)}
  .csh-btn.on{outline:2px solid #fff;outline-offset:1px}
  .csh-btn.b-red{border-color:#ff6b78;color:#ffb3ba}
  .csh-btn.b-black{border-color:#9a9aa8;color:#d8d8e0;background:rgba(20,20,26,.65)}
  .csh-btn.b-green{border-color:#6ee7a0;color:#a8ffcc}
  .csh-betv{min-width:62px;text-align:center;font-weight:900;font-size:12px;padding:3px 6px;border:1px solid rgba(255,255,255,.25);border-radius:4px;background:rgba(0,0,0,.4)}
  .csh-res{min-height:16px;text-align:center;font-weight:900;font-size:13px;letter-spacing:.4px;color:#fff}
  .csh-res.lose{color:#bdbdbd}
  .csh-hint{text-align:center;font-size:10px;letter-spacing:.4px;opacity:.68;line-height:1.25}
  body.re-theme .csh{background:#000;border:1px solid #fff}
  body.re-theme .csh-betv{background:#000;border-color:#fff}
  `;
  document.head.appendChild(css);

  /* ---------------- DOM shell ---------------- */
  const fx = document.createElement('div'); fx.id = 'cas-fx'; document.body.appendChild(fx);
  const flashEl = document.createElement('div'); flashEl.id = 'cas-flash'; document.body.appendChild(flashEl);
  const bannerEl = document.createElement('div'); bannerEl.id = 'cas-banner'; bannerEl.innerHTML = '<div class="bn"></div><div class="sb"></div>'; document.body.appendChild(bannerEl);
  const modalEl = document.createElement('div'); modalEl.id = 'cas-modal'; modalEl.className = 'cas-modal'; document.body.appendChild(modalEl);

  /* ---------------- audio ---------------- */
  function casOut() { try { const ctx = audioCtx(); if (!ctx) return null; return { ctx, out: (typeof AUDIO !== 'undefined' && AUDIO.sfxBus) ? AUDIO.sfxBus : ctx.destination }; } catch (e) { return null; } }
  function casTone(freq, dur, type, gain, when, slideTo) {
    const a = casOut(); if (!a) return;
    try {
      const t0 = a.ctx.currentTime + (when || 0);
      const o = a.ctx.createOscillator(), g = a.ctx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(Math.max(0.001, 0.30 * (gain == null ? 1 : gain)), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(a.out); o.start(t0); o.stop(t0 + dur + 0.04);
    } catch (e) { }
  }
  function casSfx(kind, k) {
    k = k == null ? 1 : k;
    if (kind === 'tick') { casTone(900, 0.035, 'square', 0.35 * k, 0, 500); }
    else if (kind === 'reelstop') { casTone(320, 0.07, 'square', 0.6 * k, 0, 140); casTone(640, 0.05, 'triangle', 0.4 * k); }
    else if (kind === 'spin') { casTone(220, 0.35, 'sawtooth', 0.25 * k, 0, 660); }
    else if (kind === 'coin') { casTone(988, 0.07, 'sine', 0.6 * k); casTone(1319, 0.16, 'sine', 0.6 * k, 0.06); }
    else if (kind === 'chip') { casTone(520, 0.05, 'triangle', 0.5 * k, 0, 380); }
    else if (kind === 'card') { casTone(240, 0.06, 'sawtooth', 0.3 * k, 0, 700); }
    else if (kind === 'win') { [523, 659, 784, 1047].forEach((f, i) => casTone(f, 0.16, 'triangle', 0.7 * k, i * 0.07)); }
    else if (kind === 'bigwin') { [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => casTone(f, 0.2, 'square', 0.5 * k, i * 0.055)); casTone(130, 0.5, 'sine', 0.7 * k); }
    else if (kind === 'jackpot') { [523, 659, 784, 1047, 1319, 1568, 2093, 2637, 2093, 2637, 3136].forEach((f, i) => casTone(f, 0.22, 'square', 0.5 * k, i * 0.05)); casTone(98, 0.9, 'sawtooth', 0.5 * k); casTone(196, 0.9, 'triangle', 0.4 * k, 0.02); }
    else if (kind === 'lose') { casTone(240, 0.35, 'sawtooth', 0.35 * k, 0, 110); }
    else if (kind === 'clink') { casTone(1500, 0.07, 'triangle', 0.6 * k, 0, 760); casTone(2100, 0.05, 'square', 0.25 * k, 0.01, 1200); }
    else if (kind === 'dig') { casTone(160, 0.1, 'square', 0.5 * k, 0, 60); }
    else if (kind === 'refund') { [392, 523, 659, 784, 1047].forEach((f, i) => casTone(f, 0.3, 'triangle', 0.65 * k, i * 0.11)); }
    else if (kind === 'err') { casTone(160, 0.14, 'square', 0.4 * k, 0, 110); }
  }

  /* ---------------- casino ambience: elegant lounge music + distant patron chatter + glass/chip foley ----------------
     Replaces the old brown-noise "crowd room tone" that read as wind/storm. Chatter is synthesised as short formant-filtered
     voice phrases (male/female pitch + vowel formants + random stereo pan) layered over a soft lounge loop, with occasional
     glass clinks, chip clicks and far slot jingles. Everything is scheduled ahead on the existing WebAudio clock. */
  const CAS_AMB = {
    on: false, built: false, master: null, musicGain: null, crowdGain: null, foleyGain: null, noiseSrc: null, lfos: [],
    noiseBuf: null, timer: 0, stopT: 0, nextNote: 0, step: 0, nextVoice: 0, nextFoley: 0, rnd: 1234567
  };
  const CAS_BEAT = 60 / 96;
  const CAS_CHORDS = [[50, 53, 57, 60, 64], [43, 47, 50, 53, 57], [48, 52, 55, 59, 62], [45, 49, 52, 55, 59], [50, 53, 57, 60, 64], [41, 45, 48, 52, 55]];
  const CAS_BASS = [38, 43, 36, 33, 38, 41];
  const CAS_MELODY = [72, 0, 0, 74, 0, 76, 0, 74, 72, 0, 69, 0, 72, 74, 0, 76, 79, 0, 0, 76, 74, 0, 72, 0, 69, 0, 67, 69, 72, 0, 74, 0, 72, 0, 0, 0];
  function casMidi(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function casAmbSee() {
    CAS_AMB.rnd = (Math.imul(CAS_AMB.rnd, 1664525) + 1013904223) | 0;
    return ((CAS_AMB.rnd >>> 8) & 0xffffff) / 0x1000000;
  }
  function casAmbNote(ctx, dest, type, midi, t, dur, vol, attack, release) {
    try {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(casMidi(midi), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.max(0.004, attack || 0.02));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + (release || 0.15));
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + (release || 0.15) + 0.04);
    } catch (e) { }
  }
  function casAmbNoise(ctx, dest, t, dur, vol, ftype, f0, q, when) {
    try {
      if (!CAS_AMB.noiseBuf) {
        const len = Math.floor(ctx.sampleRate * 1.6);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0); let seed = 0x13579bdf;
        for (let i = 0; i < len; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
          d[i] = (((seed >>> 8) & 0xffffff) / 0x800000 - 1) * 0.6;
        }
        CAS_AMB.noiseBuf = buf;
      }
      const src = ctx.createBufferSource(); src.buffer = CAS_AMB.noiseBuf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = ftype || 'bandpass'; f.frequency.setValueAtTime(f0, t); f.Q.setValueAtTime(q == null ? 1 : q, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(dest);
      src.start(t, ((when || 0) % 1.2)); src.stop(t + dur + 0.06);
    } catch (e) { }
  }
  function casAmbPan(ctx, dest, pan) {
    try {
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.85, Math.min(0.85, pan || 0)); p.connect(dest); return p; }
    } catch (e) { }
    return dest;
  }
  // one spoken syllable: pitched voice source through two vowel formants
  function casAmbSyllable(ctx, dest, t, f0, fm, dur, vol, pan) {
    try {
      const out = casAmbPan(ctx, dest, pan);
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * (0.86 + casAmbSee() * 0.26), t + dur);
      const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 4.4 + casAmbSee() * 2.6; vg.gain.value = f0 * 0.028; vib.connect(vg); vg.connect(o.frequency);
      const b1 = ctx.createBiquadFilter(); b1.type = 'bandpass'; b1.frequency.setValueAtTime(fm, t); b1.frequency.linearRampToValueAtTime(fm * (0.82 + casAmbSee() * 0.32), t + dur); b1.Q.value = 3.4;
      const b2 = ctx.createBiquadFilter(); b2.type = 'bandpass'; b2.frequency.setValueAtTime(fm * 2.15, t); b2.frequency.linearRampToValueAtTime(fm * 2.3, t + dur); b2.Q.value = 4.4;
      const g2 = ctx.createGain(); g2.gain.value = 0.42;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0004, vol), t + 0.022); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.96);
      o.connect(b1); b1.connect(g); o.connect(b2); b2.connect(g2); g2.connect(g); g.connect(out);
      o.start(t); o.stop(t + dur + 0.05); vib.start(t); vib.stop(t + dur + 0.05);
    } catch (e) { }
  }
  // a distant patron says a short 2-5 syllable phrase
  function casAmbChatter(ctx, t) {
    const female = casAmbSee() < 0.45;
    const basePitch = female ? 178 + casAmbSee() * 52 : 96 + casAmbSee() * 38;
    const baseForm = female ? 640 + casAmbSee() * 170 : 470 + casAmbSee() * 140;
    const pan = -0.78 + casAmbSee() * 1.56;
    const n = 2 + ((casAmbSee() * 4) | 0);
    let tt = t;
    for (let i = 0; i < n; i++) {
      const dur = 0.075 + casAmbSee() * 0.095;
      const vol = 0.015 + casAmbSee() * 0.02;
      casAmbSyllable(ctx, CAS_AMB.crowdGain, tt, basePitch * (0.88 + casAmbSee() * 0.28), baseForm * (0.82 + casAmbSee() * 0.44), dur, vol, pan + (casAmbSee() - 0.5) * 0.12);
      tt += dur + (casAmbSee() < 0.22 ? 0.14 + casAmbSee() * 0.22 : 0.024 + casAmbSee() * 0.03);
    }
  }
  function casAmbClink(ctx, t) {
    try {
      const out = casAmbPan(ctx, CAS_AMB.foleyGain, -0.7 + casAmbSee() * 1.4);
      const f = 1900 + casAmbSee() * 2200;
      for (let k = 0; k < 2; k++) {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f * (k ? 1.48 : 1), t);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(k ? 0.012 : 0.02, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.26);
      }
      casAmbNoise(ctx, CAS_AMB.foleyGain, t, 0.05, 0.02, 'highpass', 5200, 0.8, 0.1);
    } catch (e) { }
  }
  function casAmbChips(ctx, t) {
    try {
      const out = casAmbPan(ctx, CAS_AMB.foleyGain, -0.6 + casAmbSee() * 1.2);
      const n = 3 + ((casAmbSee() * 5) | 0); let tt = t;
      for (let i = 0; i < n; i++) {
        const g = ctx.createGain(), bf = ctx.createBiquadFilter(), src = ctx.createBufferSource();
        src.buffer = CAS_AMB.noiseBuf; src.loop = true; bf.type = 'bandpass'; bf.frequency.value = 2600 + casAmbSee() * 2200; bf.Q.value = 2.0;
        g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.016 + casAmbSee() * 0.012, tt + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.035);
        src.connect(bf); bf.connect(g); g.connect(out); src.start(tt, casAmbSee()); src.stop(tt + 0.05);
        tt += 0.022 + casAmbSee() * 0.045;
      }
    } catch (e) { }
  }
  function casAmbJingle(ctx, t) {
    try {
      const out = casAmbPan(ctx, CAS_AMB.foleyGain, -0.8 + casAmbSee() * 1.6);
      const scale = [76, 79, 81, 84, 88, 91], pick = (casAmbSee() * 3) | 0;
      for (let i = 0; i < 3; i++) {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(casMidi(scale[pick + i] + 12), t + i * 0.075);
        g.gain.setValueAtTime(0.0001, t + i * 0.075); g.gain.exponentialRampToValueAtTime(0.014, t + i * 0.075 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.075 + 0.28);
        o.connect(g); g.connect(out); o.start(t + i * 0.075); o.stop(t + i * 0.075 + 0.32);
      }
    } catch (e) { }
  }
  function casAmbBuild() {
    if (CAS_AMB.built) return true;
    const ctx = audioCtx(); if (!ctx || !AUDIO.ready) return false;
    try {
      const master = ctx.createGain(); master.gain.value = 0.0001; master.connect(AUDIO.master || ctx.destination);
      const music = ctx.createGain(); music.gain.value = 0.46; music.connect(master);
      const crowd = ctx.createGain(); crowd.gain.value = 0.72; crowd.connect(master);
      const foley = ctx.createGain(); foley.gain.value = 0.6; foley.connect(master);
      // tiny airy room bed only (high-passed, very low) ? deliberately no low rumble/storm swell
      const len = Math.floor(ctx.sampleRate * 1.6), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      let seed = 0x2468ace1;
      for (let i = 0; i < len; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; d[i] = ((seed >>> 8) & 0xffffff) / 0x800000 - 1; }
      CAS_AMB.noiseBuf = buf;
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3400;
      const bg = ctx.createGain(); bg.gain.value = 0.004;
      src.connect(hp); hp.connect(lp); lp.connect(bg); bg.connect(crowd); src.start();
      CAS_AMB.master = master; CAS_AMB.musicGain = music; CAS_AMB.crowdGain = crowd; CAS_AMB.foleyGain = foley; CAS_AMB.noiseSrc = src; CAS_AMB.lfos = []; CAS_AMB.built = true;
      return true;
    } catch (e) { return false; }
  }
  function casAmbSchedule() {
    if (!CAS_AMB.on || !CAS_AMB.built) return;
    const ctx = AUDIO.ctx; if (!ctx || ctx.state === 'suspended') return;
    try {
      const now = ctx.currentTime;
      // >=2s lookahead survives background-tab timer throttling; on a late wake, skip elapsed beats silently
      // (advance the step counter to stay beat-aligned) instead of bursting them at wrong times.
      if (CAS_AMB.nextNote <= 0) CAS_AMB.nextNote = now + 0.06;
      else if (CAS_AMB.nextNote < now) {
        const missed = Math.floor((now - CAS_AMB.nextNote) / CAS_BEAT);
        if (missed > 0) { CAS_AMB.step += missed; CAS_AMB.nextNote += missed * CAS_BEAT; }
        if (CAS_AMB.nextNote < now) CAS_AMB.nextNote = now + 0.06;
      }
      let guard = 0;
      while (CAS_AMB.nextNote < now + 2.2 && guard++ < 32) {
        const step = CAS_AMB.step, t = CAS_AMB.nextNote, beat = step % 4, bar = Math.floor(step / 4) % 6;
        if (beat === 0 || (beat === 2 && (step >> 2) % 2 === 0)) {
          const ch = CAS_CHORDS[bar];
          for (let i = 0; i < ch.length; i++) casAmbNote(ctx, CAS_AMB.musicGain, 'triangle', ch[i], t + i * 0.012, CAS_BEAT * 1.45, 0.036, 0.035, 0.22);
        }
        if (beat === 1 || beat === 3) {
          // soft lounge brush on the off-beat
          casAmbNoise(ctx, CAS_AMB.musicGain, t, 0.07, 0.013, 'bandpass', 2400, 0.9, step * 0.11);
          casAmbNoise(ctx, CAS_AMB.musicGain, t + 0.03, 0.03, 0.008, 'highpass', 6800, 0.8, step * 0.13);
        }
        const root = CAS_BASS[bar], bm = (beat === 1 || beat === 3) ? root + 7 : root;
        casAmbNote(ctx, CAS_AMB.musicGain, 'sine', bm, t, CAS_BEAT * 0.9, 0.078, 0.015, 0.12);
        casAmbNote(ctx, CAS_AMB.musicGain, 'triangle', bm + 12, t, CAS_BEAT * 0.42, 0.016, 0.01, 0.08);
        const nm = CAS_MELODY[Math.floor(step / 2) % CAS_MELODY.length];
        if (nm > 0) casAmbNote(ctx, CAS_AMB.musicGain, 'sine', nm, t, CAS_BEAT * 1.8, 0.03, 0.03, 0.26);
        CAS_AMB.nextNote += CAS_BEAT; CAS_AMB.step++;
      }
      if (CAS_AMB.nextVoice < now) CAS_AMB.nextVoice = now + 0.35;
      guard = 0;
      while (CAS_AMB.nextVoice < now + 2.0 && guard++ < 8) {
        casAmbChatter(ctx, CAS_AMB.nextVoice);
        CAS_AMB.nextVoice += 0.42 + casAmbSee() * 0.72;
      }
      if (CAS_AMB.nextFoley < now) CAS_AMB.nextFoley = now + 1.2;
      guard = 0;
      while (CAS_AMB.nextFoley < now + 2.0 && guard++ < 4) {
        const r = casAmbSee();
        if (r < 0.42) casAmbClink(ctx, CAS_AMB.nextFoley);
        else if (r < 0.78) casAmbChips(ctx, CAS_AMB.nextFoley);
        else casAmbJingle(ctx, CAS_AMB.nextFoley);
        CAS_AMB.nextFoley += 1.5 + casAmbSee() * 2.8;
      }
    } catch (e) { }
  }
  function casAmbStart() {
    CAS_AMB.on = true;
    if (CAS_AMB.stopT) { clearTimeout(CAS_AMB.stopT); CAS_AMB.stopT = 0; }
    if (!CAS_AMB.built) casAmbBuild();
    if (!CAS_AMB.built) return;
    try {
      const ctx = AUDIO.ctx, t = ctx.currentTime;
      CAS_AMB.master.gain.cancelScheduledValues(t);
      CAS_AMB.master.gain.setValueAtTime(Math.max(0.0001, CAS_AMB.master.gain.value), t);
      CAS_AMB.master.gain.exponentialRampToValueAtTime(0.46, t + 1.4);
    } catch (e) { }
    if (!CAS_AMB.timer) {
      CAS_AMB.nextNote = 0; CAS_AMB.nextVoice = 0; CAS_AMB.nextFoley = 0; CAS_AMB.step = 0; CAS_AMB.rnd = (Math.floor(Date.now()) & 0x7fffffff) || 1234567;
      CAS_AMB.timer = setInterval(casAmbSchedule, 110);
    }
  }
  function casAmbStop() {
    CAS_AMB.on = false;
    if (!CAS_AMB.built) { if (CAS_AMB.timer) { clearInterval(CAS_AMB.timer); CAS_AMB.timer = 0; } return; }
    try {
      const ctx = AUDIO.ctx, t = ctx.currentTime;
      CAS_AMB.master.gain.cancelScheduledValues(t);
      CAS_AMB.master.gain.setValueAtTime(Math.max(0.0001, CAS_AMB.master.gain.value), t);
      CAS_AMB.master.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    } catch (e) { }
    if (CAS_AMB.stopT) clearTimeout(CAS_AMB.stopT);
    CAS_AMB.stopT = setTimeout(() => {
      CAS_AMB.stopT = 0;
      if (CAS_AMB.on) return;
      if (CAS_AMB.timer) { clearInterval(CAS_AMB.timer); CAS_AMB.timer = 0; }
      try { if (CAS_AMB.noiseSrc) CAS_AMB.noiseSrc.stop(); } catch (e) { }
      try { for (const l of CAS_AMB.lfos) l.stop(); } catch (e) { }
      try { if (CAS_AMB.master) CAS_AMB.master.disconnect(); if (CAS_AMB.musicGain) CAS_AMB.musicGain.disconnect(); if (CAS_AMB.crowdGain) CAS_AMB.crowdGain.disconnect(); if (CAS_AMB.foleyGain) CAS_AMB.foleyGain.disconnect(); } catch (e) { }
      CAS_AMB.built = false; CAS_AMB.master = CAS_AMB.musicGain = CAS_AMB.crowdGain = CAS_AMB.foleyGain = CAS_AMB.noiseSrc = null; CAS_AMB.lfos = []; CAS_AMB.noiseBuf = null;
    }, 1150);
  }
  W.addEventListener('pointerdown', () => { if (CAS_AMB.on && !CAS_AMB.built) casAmbStart(); }, { passive: true });
  W.addEventListener('keydown', () => { if (CAS_AMB.on && !CAS_AMB.built) casAmbStart(); });

  /* ---------------- effects ---------------- */
  function casFlash(color) { flashEl.style.setProperty('--fc', '#ffffff'); flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go'); }
  function casCoinBurst(n, big) {
    const cx = window.innerWidth / 2, cy = window.innerHeight * 0.42;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span'); s.className = 'cas-coin';
      s.textContent = Math.random() < 0.5 ? '🪙' : '$';
      const a = Math.random() * Math.PI * 2, d = 90 + Math.random() * (big ? 380 : 220);
      s.style.left = (cx + (Math.random() - 0.5) * 120) + 'px'; s.style.top = (cy + (Math.random() - 0.5) * 60) + 'px';
      s.style.setProperty('--dx', Math.cos(a) * d + 'px'); s.style.setProperty('--dy', (Math.sin(a) * d - 60) + 'px'); s.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
      s.style.fontSize = (big ? 26 + Math.random() * 20 : 18 + Math.random() * 14) + 'px';
      s.style.animationDelay = (Math.random() * 0.18) + 's';
      fx.appendChild(s); setTimeout(() => s.remove(), 1500);
    }
  }
  function casBanner(text, sub, cls) {
    bannerEl.className = ''; void bannerEl.offsetWidth;
    bannerEl.querySelector('.bn').textContent = text; bannerEl.querySelector('.sb').textContent = sub || '';
    bannerEl.className = 'show ' + (cls || '');
  }
  function casShake(big) { const c = $c('cas-card'); if (!c) return; c.classList.remove('shake'); void c.offsetWidth; c.style.setProperty('--shk', big ? '1' : '.6'); c.classList.add('shake'); setTimeout(() => c.classList.remove('shake'), 480); }
  function casWinFx(mult, pay) {
    const n = Math.round(pay);
    if (mult >= 10) { casBanner('JACKPOT!', '+$' + n.toLocaleString(), 'jackpot'); casFlash('#ffcf4a'); casShake(true); casCoinBurst(70, true); casSfx('jackpot'); try { if (typeof camShake !== 'undefined' && typeof camShake === 'number') camShake = Math.max(camShake, 0.55); } catch (e) { } }
    else if (mult >= 3) { casBanner('BIG WIN!', '+$' + n.toLocaleString(), ''); casFlash('#ffcf4a'); casShake(true); casCoinBurst(38, true); casSfx('bigwin'); try { if (typeof camShake !== 'undefined' && typeof camShake === 'number') camShake = Math.max(camShake, 0.3); } catch (e) { } }
    else if (mult > 1) { casBanner('WIN!', '+$' + n.toLocaleString(), ''); casFlash('#8dffb8'); casCoinBurst(18, false); casSfx('win'); }
    else if (mult === 1) { casFlash('#8dffb8'); casCoinBurst(8, false); casSfx('coin'); }
  }
  function casLoseFx() { casSfx('lose'); casFlash('#ff2040'); }

  /* ---------------- accounts / wallet ---------------- */
  function casLoadAll() { try { return JSON.parse(localStorage.getItem(ACC_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function casStoreAll(a) { try { localStorage.setItem(ACC_KEY, JSON.stringify(a)); } catch (e) { } }
  async function casHash(pw, salt) {
    try {
      const enc = new TextEncoder(); const buf = await crypto.subtle.digest('SHA-256', enc.encode(salt + '|' + pw));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    } catch (e) {
      let h = 2166136261; const s = salt + '|' + pw; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
      return 'f' + (h >>> 0).toString(16);
    }
  }
  function casPrune() { const cut = Date.now() - 600000; if (M.losses.length) M.losses = M.losses.filter(l => l && l.t > cut); }
  function casRecentLoss() { casPrune(); let s = 0; for (const l of M.losses) s += l.a; return s; }
  function casSetWallet(rec) {
    M.money = Math.max(0, Math.round(+(rec && rec.money) || 0));
    M.peak = Math.max(M.money, Math.round(+(rec && rec.peak) || 0));
    M.losses = Array.isArray(rec && rec.losses) ? rec.losses.filter(l => l && typeof l.a === 'number' && typeof l.t === 'number') : [];
    M.owned = Object.assign({}, (rec && rec.owned) || {});
    M.up = Object.assign({}, (rec && rec.up) || {});
    M.stats = Object.assign({ earned: 0, lost: 0, won: 0, spins: 0, best: 0 }, (rec && rec.stats) || {});
    M.drugs = casNormDrugs(rec && rec.drugs);
    M.meta = casNormMeta(rec && rec.meta);
    M.debt = Math.max(0, Math.round(+(rec && rec.debt) || 0));
    M.loanDue = (rec && rec.loanDue) || 0;
    M.defaulted = !!(rec && rec.defaulted);
    M.penalty = (rec && rec.penalty) || '';
    casWalletBump();
    CS._pendingStake = 0;
    casPrune();
    try { if (typeof window.__metaChanged === 'function') window.__metaChanged(); } catch (e) { }
    try {
      if (M.meta && M.meta.ending === 'unplugged') { casUnplugCacheWrite(casUnplugUserVal() || '1'); casUnplugBlack(true); }
    } catch (e) { }
  }
  function casGuestRec() { try { return JSON.parse(localStorage.getItem(GUEST_KEY) || 'null'); } catch (e) { return null; } }
  function casPersist() {
    casWalletBump(); // any persisted wallet mutation invalidates whole-snapshot deferred commits (delta path stays correct)
    if (CS.user) {
      const all = casLoadAll(); const r = all[CS.user];
      if (r) { r.money = M.money; r.peak = M.peak; r.losses = M.losses.slice(-120); r.owned = M.owned; r.up = M.up; r.stats = M.stats; r.debt = M.debt; r.loanDue = M.loanDue; r.defaulted = M.defaulted; r.penalty = M.penalty; r.drugs = casNormDrugs(M.drugs); r.meta = casNormMeta(M.meta); r.last = Date.now(); all[CS.user] = r; casStoreAll(all); }
      casScheduleStateSync();
    } else {
      try { localStorage.setItem(GUEST_KEY, JSON.stringify({ money: M.money, peak: M.peak, losses: M.losses.slice(-120), owned: M.owned, up: M.up, stats: M.stats, debt: M.debt, loanDue: M.loanDue, defaulted: M.defaulted, penalty: M.penalty, drugs: casNormDrugs(M.drugs), meta: casNormMeta(M.meta) })); } catch (e) { }
    }
  }
  function casAddMoney(n, opts) {
    n = Math.round(+n || 0); if (!n) return;
    casWalletBump();
    // Loan Shark skim: repay debt from winnings (skip loan payout itself)
    if (n > 0 && M.debt > 0 && !(opts && opts.loan)) {
      const skim = Math.min(M.debt, Math.round(n * 0.30));
      n -= skim; M.debt -= skim;
      if (M.debt <= 0) { M.debt = 0; M.defaulted = false; M.penalty = ''; try { if (typeof window.__loanClearPenalty === 'function') window.__loanClearPenalty(); } catch (e) { } }
      try { if (typeof window.__loanUpdate === 'function') window.__loanUpdate(); } catch (e) { }
      if (n <= 0) { casPersist(); casHud(); return; }
    }
    M.money = Math.max(0, M.money + n);
    if (M.money > M.peak) M.peak = M.money;
    if (n > 0) M.stats.earned = (M.stats.earned || 0) + n;
    if (M.money > M.peak * 0.25) CS.offerArmed = false;
    casPersist(); casHud();
    if (n > 0 && casServerMode() && !(opts && opts.noCredit)) {
      // activity coins / loans / refunds are credited server-side as well (casino payouts/shop are handled by their own endpoints)
      const reason = (opts && opts.loan) ? 'loan' : ((opts && opts.reason) || 'activity');
      apiReq('POST', '/wallet/credit', { amount: n, reason: reason }).then(r => {
        if (r.ok && r.data && r.data.wallet) {
          const sw = r.data.wallet;
          if (typeof sw.money === 'number') M.money = Math.max(0, Math.round(sw.money));
          if (typeof sw.peak === 'number') M.peak = Math.max(M.money, Math.round(sw.peak));
          if (sw.stats && typeof sw.stats === 'object') M.stats = Object.assign({ earned: 0, lost: 0, wins: 0, spins: 0, best: 0 }, sw.stats);
          casWalletBump();
          casHud();
        }
      }).catch(() => { });
    }
    if (!opts || !opts.silent) casFloatPop((n > 0 ? '+$' : '-$') + Math.abs(n).toLocaleString());
  }
  function casSpend(n) {
    n = Math.round(+n || 0); if (n <= 0) return true;
    if (M.money < n) { casSfx('err'); return false; }
    M.money -= n; casWalletBump(); casPersist(); casHud(); return true;
  }
  function casRecordLoss(amt) {
    amt = Math.round(+amt || 0); if (amt <= 0) return;
    M.losses.push({ t: Date.now(), a: amt }); casPrune(); M.stats.lost = (M.stats.lost || 0) + amt; casPersist();
  }
  function casFloatPop(txt) {
    const s = document.createElement('div'); s.className = 'cas-float'; s.textContent = txt; document.body.appendChild(s);
    setTimeout(() => s.remove(), 1250);
  }
  function casWinMul() { return 1 + 0.08 * (M.up.midas || 0); }
  function casEarnMul() { return 1 + 0.15 * (M.up.easy || 0); }

  function casHud() {
    const w = $c('cas-wallet');
    if (w) w.innerHTML = '<span class="cw-money">💵 $' + M.money.toLocaleString() + '</span><span class="cw-user">' + (CS.user ? ('ACCOUNT · ' + CS.user) : 'GUEST · PRESS U TO SIGN IN') + '</span>';
    const info = $c('cas-mp-info');
    if (info) info.innerHTML = CS.user ? ('Signed in as <b>' + esc(CS.user) + '</b> · Wallet: <b>$' + M.money.toLocaleString() + '</b>') : ('Not signed in · Guest wallet: <b>$' + M.money.toLocaleString() + '</b>');
    const tw = $c('cas-top-wallet');
    if (tw) tw.textContent = '$' + M.money.toLocaleString();
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function casValidateName(n) { n = String(n || '').trim(); if (!/^[A-Za-z0-9_]{2,16}$/.test(n)) return 'Name: 2 to 16 letters, numbers or _'; return ''; }
  async function casRegister(name, pass) {
    name = String(name || '').trim(); const bad = casValidateName(name); if (bad) return { ok: false, err: bad };
    if (!pass || String(pass).length < 3) return { ok: false, err: 'Password: at least 3 characters' };
    if (API.base) {
      const r = await apiReq('POST', '/auth/register', { username: name, password: String(pass), guest: casGuestPayload() });
      if (!r.ok) return { ok: false, err: r.err || 'Could not create account.' };
      casApplySession(r.data, r.data.token);
      return { ok: true, user: CS.user, server: true };
    }
    const all = casLoadAll(); const key = name.toLowerCase();
    if (all[key]) return { ok: false, err: 'That name already exists. Try sign in.' };
    const salt = Math.random().toString(16).slice(2) + Date.now().toString(16);
    const hash = await casHash(String(pass), salt);
    all[key] = { name: name, pass: hash, salt: salt, created: Date.now(), last: Date.now(), money: 0, peak: 0, losses: [], owned: {}, up: {}, stats: { earned: 0, lost: 0, won: 0, spins: 0, best: 0 }, drugs: { turbo: 0, moon: 0, demon: 0, redDrink: 0, order: [] }, meta: { simDone: false, classicUI: false, trophies: { prophet: false, d4: false, sim: false, jazzy: false, red: false } } };
    casStoreAll(all);
    const ok = await casLogin(name, pass);
    return ok;
  }
  async function casLogin(name, pass) {
    name = String(name || '').trim(); const key = name.toLowerCase();
    if (API.base) {
      const r = await apiReq('POST', '/auth/login', { username: name, password: String(pass || ''), guest: casGuestPayload() });
      if (!r.ok) return { ok: false, err: r.err || 'Could not sign in.' };
      casApplySession(r.data, r.data.token);
      return { ok: true, user: CS.user, server: true };
    }
    const all = casLoadAll(); const r = all[key];
    if (!r) return { ok: false, err: 'No account with that name.' };
    const hash = await casHash(String(pass || ''), r.salt);
    if (hash !== r.pass) return { ok: false, err: 'Wrong password.' };
    const guest = casGuestRec(); // merge guest wallet on first sign in
    CS.user = key; CS.role = 'user'; API.role = 'user'; try { localStorage.setItem(CUR_KEY, key); } catch (e) { }
    casSetWallet(r);
    if (guest && guest.money > 0 && !r._merged) { r._merged = true; M.money += Math.round(guest.money); if (M.money > M.peak) M.peak = M.money; try { localStorage.removeItem(GUEST_KEY); } catch (e) { } }
    if (guest && guest.drugs && typeof guest.drugs === 'object') {
      const gd = casNormDrugs(guest.drugs);
      const before = casNormDrugs(M.drugs);
      const newly = gd.order.filter(id => !(before[id] > 0) && gd[id] > 0);
      for (const k of CAS_CONSUMABLE_IDS) {
        const cap = k === 'redDrink' ? 99 : 999;
        M.drugs[k] = Math.min(cap, (before[k] || 0) + (gd[k] || 0));
      }
      M.drugs.redDrink = Math.min(99, M.drugs.redDrink || 0);
      M.drugs.order = before.order.concat(newly.filter(id => !before.order.includes(id)));
      M.drugs = casNormDrugs(M.drugs);
    }
    if (guest && guest.meta && typeof guest.meta === 'object') M.meta = casMergeMeta(M.meta, guest.meta);
    try { if (typeof window.__metaChanged === 'function') window.__metaChanged(); } catch (e) { }
    if (!r.created) r.created = Date.now();
    casPersist(); casApplyCosmetics(); casHud();
    if (typeof window.__adminRefresh === 'function') { try { window.__adminRefresh(); } catch (e) { } }
    return { ok: true, user: key };
  }
  async function casLogout() {
    if (API.base && API.token) { try { await apiReq('POST', '/auth/logout', {}); } catch (e) { } }
    casPersist(); API.token = ''; API.role = 'user'; CS.user = null; CS.role = 'user';
    try { localStorage.removeItem(CUR_KEY); localStorage.removeItem(SESSION_KEY); } catch (e) { }
    const g = casGuestRec(); if (g) casSetWallet(g); else casSetWallet({ money: 0, peak: 0 });
    casApplyCosmetics(); casHud();
    try { if (typeof loadProg === 'function') loadProg(); } catch (e) { }
    if (typeof window.__adminRefresh === 'function') { try { window.__adminRefresh(); } catch (e) { } }
  }
  async function casInitAccount() {
    try { API.token = localStorage.getItem(SESSION_KEY) || API.token; } catch (e) { }
    if (API.base && API.token) {
      const r = await apiReq('GET', '/me');
      if (r.ok && r.data && r.data.user) { casApplySession(r.data, null); return; }
      if (r.status === 401 || r.status === 403) {
        API.token = ''; API.role = 'user';
        try { localStorage.removeItem(SESSION_KEY); } catch (e) { }
      }
    }
    let cur = null; try { cur = localStorage.getItem(CUR_KEY); } catch (e) { }
    const all = casLoadAll();
    if (!API.base && cur && all[cur]) { CS.user = cur; CS.role = 'user'; API.role = 'user'; casSetWallet(all[cur]); }
    else if (!API.base && cur && all[cur]) { /* unreachable */ }
    else {
      if (API.base) CS.user = null;
      else if (cur && all[cur]) CS.user = cur;
      else CS.user = null;
      if (!CS.user) { const g = casGuestRec(); if (g) casSetWallet(casApplyLocalUnlockOverride(g)); else casSetWallet({ money: 0, peak: 0 }); }
    }
    CS.role = 'user'; API.role = 'user';
    casApplyCosmetics(); casHud();
    if (typeof window.__adminRefresh === 'function') { try { window.__adminRefresh(); } catch (e) { } }
  }

  /* ---------------- earning hooks ---------------- */
  try {
    const origAddXP = addXP;
    addXP = function (n, win) {
      const r = origAddXP(n, win);
      try {
        const xp = r && r.xp ? r.xp : Math.max(0, Math.round(+n || 0));
        let c = Math.round(xp * 3 * casEarnMul());
        if (win) c += Math.round(40 * casEarnMul());
        if (c > 0) casAddMoney(c);
      } catch (e) { }
      return r;
    };
  } catch (e) { }
  let casPrevHit = 0;
  try {
    frameHooks.push(function (dt) {
      // coins for landed hits / boss damage
      const hm = (typeof FIGHT !== 'undefined' && FIGHT) ? (+FIGHT.hitMark || 0) : 0;
      if (hm > 0.3 && casPrevHit < 0.1) { try { casAddMoney(Math.round((3 + Math.random() * 3) * casEarnMul())); } catch (e) { } }
      casPrevHit = hm;
    });
  } catch (e) { }

  /* ---------------- upgrades wrappers ---------------- */
  try {
    const oMaxHp = maxHpVal;
    maxHpVal = function () { return oMaxHp() + 25 * (M.up.tank || 0); };
  } catch (e) { }
  try {
    const oSpeed = speedMul;
    speedMul = function () { return oSpeed() * (1 + 0.04 * (M.up.feet || 0)); };
  } catch (e) { }
  try {
    const oSpec = modifyAttackSpec;
    modifyAttackSpec = function (spec) {
      const r = oSpec(spec);
      if (r && M.up.iron) r.dmg = Math.max(1, Math.round(r.dmg * (1 + 0.10 * M.up.iron)));
      return r;
    };
  } catch (e) { }

  /* ---------------- cosmetics ---------------- */
  function casGoldMat(hex) { return new THREE.MeshStandardMaterial({ color: hex || 0xffc93a, metalness: 1, roughness: 0.25, emissive: 0x4a2c00, emissiveIntensity: 0.6 }); }
  function casGlowMat(color, emissive, op) {
    return new THREE.MeshStandardMaterial({ color: color || 0xffffff, metalness: 0.15, roughness: 0.3, emissive: emissive == null ? (color || 0xffffff) : emissive, emissiveIntensity: 1.1, transparent: op != null && op < 1, opacity: op == null ? 1 : op, side: THREE.DoubleSide });
  }
  const CAS_COS_KINDS = ['hat', 'chain', 'shades', 'knuckles', 'crown', 'halo', 'wings', 'cape', 'aura'];
  const CAS_COS_HEAD = { hat: 1, shades: 1, crown: 1, halo: 1 };
  const CAS_COS_TORSO = { chain: 1, wings: 1, cape: 1 };
  function casCosGroup(kind) {
    const g = new THREE.Group();
    if (kind === 'hat') {
      const m = new THREE.MeshStandardMaterial({ color: 0x141018, roughness: 0.5, metalness: 0.2 });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.022, 20), m); g.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.2, 20), m); crown.position.y = 0.11; g.add(crown);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.13, 0.045, 20), casGoldMat(0xd42a3a)); band.position.y = 0.035; g.add(band);
      g.position.set(0, 0.27, 0);
    } else if (kind === 'chain') {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.02, 8, 22), casGoldMat());
      t.rotation.x = Math.PI / 2; g.add(t);
      const med = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 12), casGoldMat(0xfff0a0)); med.position.set(0, -0.03, -0.15); med.rotation.x = Math.PI / 2; g.add(med);
      g.position.set(0, 0.60, 0);
    } else if (kind === 'shades') {
      const m = new THREE.MeshStandardMaterial({ color: 0x09090c, metalness: 0.7, roughness: 0.15, emissive: 0x140a20, emissiveIntensity: 0.4 });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.028, 0.02), m); g.add(bar);
      for (const sx of [-1, 1]) { const lens = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.055, 0.03), m); lens.position.set(sx * 0.052, 0, 0); g.add(lens); }
      g.position.set(0, 0.155, -0.105);
    } else if (kind === 'knuckles') {
      const fm = casGoldMat(0xffe066);
      for (const sx of [-1, 1]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.017, 8, 18), fm);
        ring.position.set(sx * 0.062, 0, -0.02); g.add(ring);
      }
    } else if (kind === 'crown') {
      const gm = casGoldMat(0xffd24a);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.145, 0.075, 18, 1, true), gm); band.position.y = 0.035; g.add(band);
      const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.07, 16), new THREE.MeshStandardMaterial({ color: 0x7a1028, roughness: 0.5 }));
      inner.position.y = 0.04; g.add(inner);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.13, 8), gm);
        spike.position.set(Math.cos(a) * 0.132, 0.135, Math.sin(a) * 0.132); g.add(spike);
        const gem = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), casGlowMat(i % 2 ? 0xff3355 : 0x4ad8ff, i % 2 ? 0xaa0022 : 0x0077cc));
        gem.position.set(Math.cos(a) * 0.148, 0.045, Math.sin(a) * 0.148); g.add(gem);
      }
      const frontGem = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), casGlowMat(0xff3355, 0xaa0022));
      frontGem.position.set(0, 0.06, -0.14); g.add(frontGem);
      g.position.set(0, 0.255, 0);
    } else if (kind === 'halo') {
      const gm = casGlowMat(0xfff2a8, 0xffcf4a);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.018, 10, 32), gm);
      ring.rotation.x = Math.PI / 2; g.add(ring);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.007, 8, 26), gm);
      ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.012; g.add(ring2);
      g.position.set(0, 0.34, 0);
    } else if (kind === 'wings') {
      const fm = casGlowMat(0xf4f8ff, 0x9fd8ff);
      const gm = casGoldMat(0xffd76a);
      const mkSide = (sx) => {
        const w = new THREE.Group();
        for (let i = 0; i < 4; i++) {
          const len = 0.30 + i * 0.075;
          const feather = new THREE.Mesh(new THREE.BoxGeometry(len, 0.055 - i * 0.005, 0.016), i === 0 ? fm : gm);
          feather.position.set(sx * (0.17 + len * 0.45), 0.02 + i * 0.075, -i * 0.012);
          feather.rotation.z = sx * (0.32 - i * 0.16);
          w.add(feather);
        }
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), fm);
        tip.position.set(sx * 0.62, 0.24, 0); w.add(tip);
        return w;
      };
      const wl = mkSide(-1), wr = mkSide(1);
      g.add(wl); g.add(wr); g.userData.wl = wl; g.userData.wr = wr;
      g.position.set(0, 0.38, 0.16);
    } else if (kind === 'cape') {
      const cmDark = new THREE.MeshStandardMaterial({ color: 0x5a0c22, roughness: 0.55, metalness: 0.25, emissive: 0x24000c, emissiveIntensity: 0.45 });
      const cmTrim = casGoldMat(0xffcf5a);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.92, 0.035), cmDark);
      panel.position.set(0, -0.43, 0.02); panel.rotation.x = 0.08; g.add(panel);
      const panel2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.86, 0.03), cmDark);
      panel2.position.set(0, -0.41, 0.05); panel2.rotation.x = 0.12; g.add(panel2);
      for (const sx of [-1, 1]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.94, 0.045), cmTrim);
        trim.position.set(sx * 0.25, -0.43, 0.025); trim.rotation.x = 0.08; g.add(trim);
      }
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.085, 0.16), cmTrim);
      collar.position.set(0, 0.02, 0.01); g.add(collar);
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), casGlowMat(0xff3355, 0xaa0022));
      gem.position.set(0, 0.02, -0.085); g.add(gem);
      g.position.set(0, 0.46, 0.17);
    } else if (kind === 'aura') {
      const am = new THREE.MeshBasicMaterial({ color: 0x5ce8ff, transparent: true, opacity: 0.32, depthWrite: false, toneMapped: false });
      const am2 = new THREE.MeshBasicMaterial({ color: 0xff4fd8, transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false });
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.44, 32), am);
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.03; g.add(disc);
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.022, 8, 36), am);
      r1.rotation.x = Math.PI / 2; r1.position.y = 0.08; g.add(r1);
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.014, 8, 30), am2);
      r2.rotation.x = Math.PI / 2; r2.position.y = 0.15; g.add(r2);
      const orbs = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), i % 2 ? am : am2);
        orb.position.set(Math.cos(a) * 0.4, 0.12 + (i % 3) * 0.08, Math.sin(a) * 0.4); orbs.add(orb);
      }
      g.add(orbs); g.userData.orbs = orbs; g.userData.r1 = r1; g.userData.r2 = r2;
      g.position.set(0, 0, 0);
    }
    return g;
  }
  CS.cos = {}; CS.cosRefs = {};
  function casApplyCosmetics() {
    try {
      const sb = selfBody, P = sb && sb.userData && sb.userData.parts;
      if (P) {
        for (const id of CAS_COS_KINDS) {
          if (id === 'knuckles' || id === 'aura') continue;
          let g = P['_cas_' + id];
          const parent = CAS_COS_TORSO[id] ? P.torso : P.head;
          if (!g) { g = casCosGroup(id); g.userData.casCos = true; g.visible = false; parent.add(g); P['_cas_' + id] = g; }
          g.visible = !!M.owned[id];
          if (id === 'wings') { CS.cosRefs.wingL = g.userData.wl; CS.cosRefs.wingR = g.userData.wr; }
          if (id === 'cape') CS.cosRefs.cape = g;
          if (id === 'halo') CS.cosRefs.halo = g;
        }
        let au = P._cas_aura;
        if (!au) { au = casCosGroup('aura'); au.userData.casCos = true; au.visible = false; sb.add(au); P._cas_aura = au; }
        au.visible = !!M.owned.aura;
        CS.cosRefs.aura = au; CS.cosRefs.auraOrbs = au.userData.orbs; CS.cosRefs.auraR1 = au.userData.r1; CS.cosRefs.auraR2 = au.userData.r2;
      }
      for (const f of [fistR, fistL]) {
        if (!f) continue; let g = f.userData._casKnuck;
        if (!g) { g = new THREE.Group(); const fm = casGoldMat(0xffe066); const tor = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.014, 8, 18), fm); tor.position.set(0, 0.006, -0.055); g.add(tor); g.visible = false; f.add(g); f.userData._casKnuck = g; }
        g.visible = !!M.owned.knuckles;
      }
      const P2 = sb && sb.userData && sb.userData.parts;
      if (P2 && P2.handR) for (const h of [P2.handR, P2.handL]) {
        let g = h.userData._casKnuck; if (!g) { g = new THREE.Group(); const fm = casGoldMat(0xffe066); for (const z of [-0.03, 0, 0.03]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.02), fm); b.position.set(0, -0.07, z); g.add(b); } g.visible = false; h.add(g); h.userData._casKnuck = g; }
        g.visible = !!M.owned.knuckles;
      }
    } catch (e) { }
  }
  let casCosT = 0;
  try {
    frameHooks.push(function (dt) {
      casCosT += dt;
      try { if (typeof selfBody !== 'undefined' && selfBody && CS._cosBodyRef !== selfBody) { CS._cosBodyRef = selfBody; casApplyCosmetics(); } } catch (e) { }
      const R = CS.cosRefs; if (!R) return;
      try {
        if (R.halo && R.halo.visible) { R.halo.rotation.y = casCosT * 1.3; R.halo.position.y = 0.34 + Math.sin(casCosT * 2.2) * 0.014; }
        if (R.cape && R.cape.visible) R.cape.rotation.x = Math.sin(casCosT * 1.7) * 0.055;
        if (R.wingL && R.wingR) {
          R.wingL.rotation.z = Math.sin(casCosT * 2.1) * 0.09 + 0.04;
          R.wingR.rotation.z = -Math.sin(casCosT * 2.1) * 0.09 - 0.04;
        }
        if (R.aura && R.aura.visible) {
          R.aura.rotation.y = casCosT * 0.8;
          const pulse = 1 + Math.sin(casCosT * 3.1) * 0.045; R.aura.scale.setScalar(pulse);
          if (R.auraOrbs) R.auraOrbs.rotation.y = -casCosT * 1.4;
          if (R.auraR1) { R.auraR1.rotation.z = casCosT * 0.9; }
          if (R.auraR2) { R.auraR2.rotation.z = -casCosT * 1.2; }
        }
      } catch (e) { }
    });
  } catch (e) { }

  /* ---------------- modal helpers ---------------- */
  function casTimers() { for (const t of CS.timer) { clearTimeout(t); clearInterval(t); } CS.timer = []; }
  function casReleaseCursor() {
    // Only arm the relock flag when we actually release a live pointer lock. If pointer lock is already
    // gone (e.g. opening the modal right after the coal-mine shift) keep the pending wasLocked state so
    // closing the modal can restore mouse-look instead of leaking __sbxCursor.
    try {
      if (document.pointerLockElement) {
        CS.wasLocked = true; W.__sbxCursor = true; document.exitPointerLock();
      }
    } catch (e) { }
  }
  function casRelockCursor() {
    if (!CS.wasLocked) { try { if (!document.pointerLockElement) W.__sbxCursor = false; } catch (e) { } return; }
    CS.wasLocked = false;
    try { W.__sbxCursor = false; const el = renderer.domElement; if (el && el.requestPointerLock && !IS_MOBILE) { const p = el.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } } catch (e) { }
  }
  function casOpenModal(html, big) {
    casTimers();
    CS.modal = true;
    modalEl.className = 'cas-modal' + (big ? ' cas-big' : '');
    modalEl.innerHTML = '<div class="cas-card" id="cas-card">' + html + '</div>';
    modalEl.style.display = 'flex';
    document.body.classList.add('modal-open', 'cas-modal-open');
    casReleaseCursor();
    const x = $c('cas-x'); if (x) x.onclick = () => casCloseModal();
    return $c('cas-card');
  }
  function casCloseModal() {
    if (!CS.modal) return;
    casTimers();
    if (typeof CS.onClose === 'function') { try { CS.onClose(); } catch (e) { } CS.onClose = null; }
    CS.modal = false; modalEl.style.display = 'none'; modalEl.innerHTML = '';
    document.body.classList.remove('modal-open', 'cas-modal-open');
    if (W.__casGameStop) { try { W.__casGameStop(); } catch (e) { } W.__casGameStop = null; }
    casRelockCursor(); casHud();
  }
  function casBalanceHtml() {
    return '<div class="cas-bal"><span>WALLET</span><span><b id="cas-top-wallet">$' + M.money.toLocaleString() + '</b></span></div>';
  }

  /* ---------------- account modal ---------------- */
  let casAccMode = 'login';
  function casOpenAccount(msg) {
    if (CS.modal) casCloseModal();
    const card = casOpenModal(
      '<div class="cas-head"><h3 class="cas-title">ACCOUNT</h3><button class="cas-x" id="cas-x">✕</button></div>' +
      '<div id="cas-acc-body"></div>'
    );
    casRenderAccount(msg);
  }
  function casRenderAccount(msg) {
    const b = $c('cas-acc-body'); if (!b) return;
    if (CS.user) {
      const all = casLoadAll(); const r = all[CS.user] || {};
      b.innerHTML = '<div class="cas-bal"><span>SIGNED IN AS</span><b>' + esc(CS.user) + '</b></div>' +
        '<div class="cas-bal"><span>WALLET</span><b>$' + M.money.toLocaleString() + '</b></div>' +
        '<div class="cas-bal"><span>BEST BALANCE</span><b>$' + (M.peak || 0).toLocaleString() + '</b></div>' +
        '<div class="cas-row center" style="margin-top:12px"><button class="cas-btn" id="cas-acc-play">' + (CS.inCasino ? 'BACK TO THE LUCKY ROOM' : 'CLOSE') + '</button><button class="cas-btn ghost" id="cas-acc-out">SIGN OUT</button></div>' +
        '<div class="cas-note" id="cas-api-note">' + (API.base ? 'Saved on the game server' + (API.online ? '' : ' (connection issue — changes will retry)') + '.<br>' + casApiStatusHtml() : casApiStatusHtml()) + '</div>' +
        (API.base ? '<div class="cas-row center" style="margin-top:6px"><button class="cas-btn ghost sm" id="cas-api-test">TEST SERVER</button></div>' : '');
      $c('cas-acc-play').onclick = () => casCloseModal();
      $c('cas-acc-out').onclick = async () => { await casLogout(); casRenderAccount('Signed out.'); };
      const pt = $c('cas-api-test');
      if (pt) pt.onclick = async () => { pt.disabled = true; pt.textContent = 'TESTING...'; await casApiPing(); casRenderAccount(); };
      return;
    }
    b.innerHTML = (msg ? '<div class="cas-msg ' + (msg.ok === false ? 'lose' : '') + '">' + esc(msg.text || msg) + '</div>' : '') +
      '<div class="cas-tabs"><button class="cas-btn ghost' + (casAccMode === 'login' ? ' on' : '') + '" id="cas-tab-login">SIGN IN</button><button class="cas-btn ghost' + (casAccMode === 'register' ? ' on' : '') + '" id="cas-tab-reg">CREATE ACCOUNT</button></div>' +
      '<input class="cas-input" id="cas-u" maxlength="16" placeholder="Username (2-16 letters, numbers, _)" autocomplete="username">' +
      '<input class="cas-input" id="cas-p" type="password" maxlength="40" placeholder="Password (at least 3 characters)" autocomplete="current-password">' +
      '<div class="cas-row center" style="margin-top:10px"><button class="cas-btn" id="cas-go">' + (casAccMode === 'login' ? 'SIGN IN' : 'CREATE ACCOUNT') + '</button><button class="cas-btn ghost" id="cas-cancel">CLOSE</button>' + (API.base ? '<button class="cas-btn ghost" id="cas-api-test">TEST SERVER</button>' : '') + '</div>' +
      '<div class="cas-note" id="cas-api-note">' + (API.base ? 'Accounts, money and levels are saved on the game server. Your guest wallet merges into the account when you sign in.<br>' + casApiStatusHtml() : casApiStatusHtml()) + '</div>';
    $c('cas-tab-login').onclick = () => { casAccMode = 'login'; casRenderAccount(); };
    $c('cas-tab-reg').onclick = () => { casAccMode = 'register'; casRenderAccount(); };
    $c('cas-cancel').onclick = () => casCloseModal();
    const pt = $c('cas-api-test');
    if (pt) pt.onclick = async () => { pt.disabled = true; pt.textContent = 'TESTING...'; await casApiPing(); casRenderAccount(); };
    const go = async () => {
      const u = $c('cas-u').value, p = $c('cas-p').value;
      const btn = $c('cas-go'); btn.disabled = true; btn.textContent = 'PLEASE WAIT...';
      const res = casAccMode === 'login' ? await casLogin(u, p) : await casRegister(u, p);
      if (!res || !res.ok) { casAccMode = casAccMode; casRenderAccount({ ok: false, text: (res && res.err) || 'Could not sign in.' }); const uu = $c('cas-u'); if (uu) uu.value = u; const pp = $c('cas-p'); if (pp) pp.value = p; return; }
      try { if (!(res && res.server) && casAccMode === 'register' && M.money < 1000) { const add = 1000 - M.money; casAddMoney(add, { silent: true, noCredit: true }); casPersist(); } } catch (e) { }
      casSfx('win'); casCoinBurst(16, false);
      casRenderAccount();
    };
    $c('cas-go').onclick = go;
    $c('cas-p').onkeydown = (e) => { if (e.key === 'Enter') go(); };
    $c('cas-u').onkeydown = (e) => { if (e.key === 'Enter') { const p = $c('cas-p'); if (p) p.focus(); } };
  }

  /* ---------------- HUD + menu hooks ---------------- */
  W.addEventListener('DOMContentLoaded', casInitAccount);
  function casHudInit() {
    if ($c('cas-wallet')) return;
    const w = document.createElement('div'); w.id = 'cas-wallet'; document.body.appendChild(w);
    if (!casGuestRec() && !CS.user) { casSetWallet({ money: 0, peak: 0 }); }
    casHud();
    const mp = $c('mp');
    if (mp) {
      const sec = document.createElement('div'); sec.className = 'mp-sec cas-mp-acc';
      sec.innerHTML = '<div class="mp-label"><b>$</b> ACCOUNT &amp; WALLET</div><div id="cas-mp-info" style="font-size:12px;line-height:1.5;margin-bottom:8px"></div><button id="cas-mp-open" class="mp-wide" style="display:block;width:100%">OPEN ACCOUNT / WALLET</button>';
      mp.insertBefore(sec, mp.firstChild);
      const btn = $c('cas-mp-open'); if (btn) btn.onclick = () => { try { if (typeof setMenu === 'function') setMenu(false); } catch (e) { } if (typeof cursorOff === 'function') { try { cursorOff(); } catch (e) { } } casOpenAccount(); };
    }
    casHud();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { casInitAccount(); casHudInit(); });
  else { casInitAccount(); casHudInit(); }
  W.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    try { if (typeof W.__uiTyping === 'function' && W.__uiTyping(e)) return; } catch (er) { }
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.target && e.target.isContentEditable) return;
    if (document.body && document.body.classList.contains('admin-open')) return;
    if (e.code === 'KeyU' && !CS.modal && !CS.stationMode) { e.preventDefault(); e.stopPropagation(); casOpenAccount(); }
  }, true);

  Object.assign(CS, { casNormMeta, casMergeMeta, casNormDrugs, casHud, casPersist, casAddMoney, casSpend, casRecordLoss, casRecentLoss, casWinMul, casEarnMul, casApplyCosmetics, casSfx, casOpenModal, casCloseModal, casBalanceHtml, casOpenAccount, casRenderAccount, casFlash, casCoinBurst, casBanner, casShake, casWinFx, casLoseFx, casRegister, casLogin, casLogout, casInitAccount, casHudInit, casReleaseCursor, casRelockCursor, casTimers, casTone, casAmbStart, casAmbStop, casWalletBump, casWalletVersion, casPendingStake, casAvailableMoney, casReserveStake, casReleaseStake, casCommitGameWallet, casRefreshFromServer, casSetWallet });
  CS.api = {
    base: () => API.base, enabled: () => casServerMode(), token: () => API.token,
    req: apiReq, applyWallet: casApplyServerWallet, role: () => CS.role,
    commitWallet: casCommitGameWallet, refresh: casRefreshFromServer, available: casAvailableMoney, pendingStake: casPendingStake,
    syncState: casScheduleStateSync, ping: casApiPing, status: () => ({ base: API.base, online: API.online, lastErr: API.lastErr, lastAt: API.lastAt })
  };
  W.__casino.api = {
    state: () => ({ user: CS.user, role: CS.role, server: !!API.base, online: !!API.online, lastErr: API.lastErr, base: API.base, money: M.money, peak: M.peak, available: casAvailableMoney(), pendingStake: casPendingStake(), walletVersion: casWalletVersion(), drugs: casNormDrugs(M.drugs), losses: casRecentLoss(), up: Object.assign({}, M.up), owned: Object.assign({}, M.owned), inCasino: CS.inCasino, inMine: CS.inMine, modal: CS.modal, stationMode: CS.stationMode || null }),
    register: casRegister, login: casLogin, logout: casLogout, openAccount: casOpenAccount, addLoss: casRecordLoss,
    refresh: () => casInitAccount()
  };
})();
