/* PART 30 — LUCKY ROOM GAMES (slots, roulette, blackjack, plinko) + JAZZY'S SHOP */
(() => {
  'use strict';
  const W = window, $c = (id) => document.getElementById(id);
  const CS = W.__casino.CS, M = W.__casino.M;
  const fmt = (n) => '$' + Math.round(n).toLocaleString();

  function updBal() {
    const el = $c('cas-top-wallet'); if (el) el.textContent = fmt(M.money);
    const g = $c('cas-ball'); if (g) g.textContent = fmt(M.money);
  }
  function head(title, big) {
    return '<div class="cas-head"><h3 class="cas-title">' + title + '</h3><button class="cas-x" id="cas-x">✕</button></div>' +
      '<div class="cas-bal"><span>WALLET</span><b id="cas-top-wallet">' + fmt(M.money) + '</b></div>';
  }
  function betHtml() {
    return '<div class="cas-row center" style="margin:8px 0"><button class="cas-btn ghost sm" data-bet="-1">−</button><span class="cas-bet">BET <b id="cas-bet-v">$50</b></span><button class="cas-btn ghost sm" data-bet="1">+</button><button class="cas-btn ghost sm" data-bet="max">MAX</button></div>';
  }
  const STEPS = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];
  function mkBet(card, start) {
    const o = { v: Math.min(start || 50, Math.max(10, M.money || 10)) };
    const show = () => { const el = $c('cas-bet-v'); if (el) el.textContent = fmt(o.v); };
    if (o.v < 10) o.v = 10; show();
    card.querySelectorAll('[data-bet]').forEach(b => {
      b.onclick = () => {
        const d = b.getAttribute('data-bet');
        if (d === 'max') { o.v = Math.max(10, M.money); }
        else if (d === '1') { let i = STEPS.findIndex(s => s > o.v); o.v = i < 0 ? STEPS[STEPS.length - 1] : STEPS[i]; if (M.money >= 10 && o.v > M.money) o.v = Math.max(10, M.money); }
        else { let i = -1; for (let j = STEPS.length - 1; j >= 0; j--) if (STEPS[j] < o.v) { i = j; break; } o.v = i < 0 ? STEPS[0] : STEPS[i]; }
        CS.casSfx('chip', 0.7); show();
      };
    });
    return { get v() { return o.v; }, set v(n) { o.v = Math.max(10, Math.round(n)); show(); }, show: show };
  }
  function settle(bet, mult, msgEl, prefix, serverPay) {
    let pay;
    if (serverPay !== undefined && serverPay !== null) {
      // server-authoritative result: wallet, losses and stats were already updated by the API response
      pay = Math.max(0, Math.floor(+serverPay || 0));
    } else {
      // local fallback (no API configured / guest offline): Push (1x) returns exactly the stake — Midas must not multiply pushes.
      const wm = (Math.abs(mult - 1) < 1e-9) ? 1 : CS.casWinMul();
      pay = Math.max(0, Math.floor(bet * mult * wm));
      if (pay > 0) CS.casAddMoney(pay);
      const net = pay - bet;
      if (net < 0) CS.casRecordLoss(-net);
      M.stats.spins = (M.stats.spins || 0) + 1; if (pay > (M.stats.best || 0)) M.stats.best = pay;
    }
    const ratio = pay / bet;
    try {
      if (pay > 0 && ratio > 1.0001) CS.casWinFx(ratio, pay);
      else if (pay > 0) { CS.casFlash('#8dffb8'); CS.casCoinBurst(6, false); CS.casSfx('coin'); }
      else CS.casLoseFx();
    } catch (e) { }
    updBal();
    if (msgEl) {
      msgEl.className = 'cas-msg ' + (pay > bet ? 'win' : (pay <= 0 ? 'lose' : ''));
      msgEl.textContent = (prefix ? prefix + ' · ' : '') + (pay > bet ? ('YOU WIN ' + fmt(pay) + '!') : (pay === bet ? ('PUSH · BET BACK ' + fmt(pay)) : (pay > 0 ? ('SMALL RETURN ' + fmt(pay)) : 'NO WIN')));
    }
    try { if (typeof CS.casCheckBailout === 'function') CS.casCheckBailout(); } catch (e) { }
    return pay;
  }
  function apiOn() { try { return !!(CS.api && CS.api.enabled && CS.api.enabled()); } catch (e) { return false; } }

  /* ================= SLOTS ================= */
  const SLOT = [
    { e: '🍒', w: 30, three: 6, pair: 2 }, { e: '🔔', w: 24, three: 10, pair: 1.5 }, { e: '⭐', w: 20, three: 12, pair: 1.2 },
    { e: '🍀', w: 8, three: 8, pair: 1.2 }, { e: '💎', w: 12, three: 25, pair: 2 }, { e: '7️⃣', w: 6, three: 50, pair: 2 }
  ];
  const SLOT_W = SLOT.reduce((s, x) => s + x.w, 0);
  function slotPick() { let r = Math.random() * SLOT_W; for (const s of SLOT) { r -= s.w; if (r <= 0) return s.e; } return SLOT[0].e; }
  CS.slotSpinResult = null; // test override: array of 3 symbols
  function casOpenSlots() {
    const card = CS.casOpenModal(head('🎰 SLOT MACHINES', true) +
      '<div class="cas-reels"><div class="cas-reel" id="cas-r0">🍒</div><div class="cas-reel" id="cas-r1">🔔</div><div class="cas-reel" id="cas-r2">⭐</div></div>' +
      betHtml() +
      '<div class="cas-row center"><button class="cas-btn" id="cas-go" style="font-size:18px;padding:12px 34px">SPIN 🎰</button></div>' +
      '<div class="cas-msg" id="cas-msg">Pick a bet and spin!</div>' +
      '<div class="cas-note">3 of a kind: 🍒 x6 · 🔔 x10 · ⭐ x12 · 🍀 x8 · 💎 x25 · 7️⃣ x50. Two of a kind: x1.2 to x2.</div>', true);
    const bet = mkBet(card, 50); let busy = false;
    const els = [0, 1, 2].map(i => $c('cas-r' + i));
    const msg = $c('cas-msg'), go = $c('cas-go');
    const setReels = (a) => { for (let i = 0; i < 3; i++) els[i].textContent = a[i]; };
    let alive = true;
    W.__casGameStop = () => { busy = false; alive = false; };
    go.onclick = async () => {
      if (busy) return;
      if (M.money < bet.v) { msg.className = 'cas-msg lose'; msg.textContent = 'NOT ENOUGH MONEY!'; CS.casSfx('err'); return; }
      const useSrv = apiOn();
      if (!useSrv && !CS.casSpend(bet.v)) return;
      alive = true; updBal(); busy = true; go.disabled = true;
      msg.className = 'cas-msg'; msg.textContent = 'SPINNING...'; CS.casSfx('spin');
      els.forEach(e => { e.classList.remove('win'); e.classList.add('spin'); });
      const roll = setInterval(() => { for (let i = 0; i < 3; i++) if (els[i].classList.contains('spin')) { els[i].textContent = SLOT[(Math.random() * SLOT.length) | 0].e; CS.casSfx('tick', 0.25); } }, 70);
      CS.timer.push(roll);
      let res, srvPay = null;
      if (useSrv) {
        const rr = await CS.api.req('POST', '/casino/slots', { bet: bet.v });
        if (!alive) { clearInterval(roll); return; }
        if (!rr.ok) {
          clearInterval(roll); busy = false; go.disabled = false; els.forEach(e => e.classList.remove('spin'));
          msg.className = 'cas-msg lose'; msg.textContent = (rr.err || 'SERVER ERROR').toUpperCase(); CS.casSfx('err'); return;
        }
        CS.api.applyWallet(rr.data.wallet); res = rr.data.reels; srvPay = rr.data.pay; updBal();
      } else {
        res = (CS.slotSpinResult && CS.slotSpinResult.length === 3) ? CS.slotSpinResult.slice() : [slotPick(), slotPick(), slotPick()];
      }
      for (let i = 0; i < 3; i++) {
        const t = setTimeout(() => {
          if (!alive) return;
          els[i].textContent = res[i]; els[i].classList.remove('spin'); CS.casSfx('reelstop', 0.8 + i * 0.12);
          if (i === 2) {
            clearInterval(roll);
            let mult = 0, label = '';
            if (res[0] === res[1] && res[1] === res[2]) { mult = SLOT.find(s => s.e === res[0]).three; label = 'THREE ' + res[0] + '!'; els.forEach(e => e.classList.add('win')); }
            else { for (const s of SLOT) { const c = res.filter(x => x === s.e).length; if (c === 2) { mult = s.pair; label = 'PAIR ' + s.e; els.forEach(e => { if (e.textContent === s.e) e.classList.add('win'); }); break; } } }
            try { settle(bet.v, mult, msg, label || 'NO MATCH', srvPay); } catch (e) { }
            busy = false; go.disabled = false; updBal();
          }
        }, 650 + i * 320);
        CS.timer.push(t);
      }
    };
  }

  /* ================= ROULETTE ================= */
  const ROU_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  const ROU_RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
  function rouColor(n) { return n === 0 ? 'green' : (ROU_RED.has(n) ? 'red' : 'black'); }
  function drawRoulette(cv, rot, ballA, ballR) {
    const x = cv.getContext('2d'), w = cv.width, h = cv.height, cx = w / 2, cy = h / 2, R = w / 2 - 8, arc = Math.PI * 2 / 37;
    x.clearRect(0, 0, w, h);
    x.save(); x.translate(cx, cy);
    x.beginPath(); x.arc(0, 0, R, 0, 7); x.fillStyle = '#4a260c'; x.fill();
    for (let i = 0; i < 37; i++) {
      const n = ROU_ORDER[i], c = rouColor(n);
      x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, R - 26, rot + i * arc, rot + (i + 1) * arc); x.closePath();
      x.fillStyle = c === 'green' ? '#0a8a3e' : (c === 'red' ? '#c8102e' : '#161616'); x.fill();
      x.strokeStyle = 'rgba(255,215,0,.5)'; x.lineWidth = 1.5; x.stroke();
    }
    for (let i = 0; i < 37; i++) {
      const n = ROU_ORDER[i], a = rot + (i + 0.5) * arc;
      x.save(); x.rotate(a + Math.PI / 2); x.fillStyle = '#fff'; x.font = 'bold ' + Math.round(w * 0.036) + 'px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(n), 0, -(R - 46)); x.restore();
    }
    x.beginPath(); x.arc(0, 0, R - 26, 0, 7); x.strokeStyle = '#d4a017'; x.lineWidth = 7; x.stroke();
    x.beginPath(); x.arc(0, 0, 46, 0, 7); x.fillStyle = '#d4a017'; x.fill();
    x.beginPath(); x.arc(0, 0, 18, 0, 7); x.fillStyle = '#5a3212'; x.fill();
    if (ballA != null) {
      const bx = Math.cos(ballA) * ballR, by = Math.sin(ballA) * ballR;
      x.beginPath(); x.arc(bx, by, w * 0.024, 0, 7); x.fillStyle = '#fff'; x.fill(); x.strokeStyle = '#888'; x.lineWidth = 2; x.stroke();
    }
    x.restore();
  }
  CS.rouNext = null; // test override number
  function casOpenRoulette() {
    const card = CS.casOpenModal(head('🎡 ROULETTE', true) +
      '<div class="cas-rou-wrap"><canvas id="cas-rou" width="520" height="520"></canvas></div>' +
      betHtml() +
      '<div class="cas-rou-bets"><button class="cas-btn red" data-b="red">RED x2</button><button class="cas-btn" style="background:#1a1a1a;color:#fff;box-shadow:0 3px 0 #000" data-b="black">BLACK x2</button><button class="cas-btn green" data-b="green">GREEN x14</button><button class="cas-btn ghost" data-b="odd">ODD x2</button><button class="cas-btn ghost" data-b="even">EVEN x2</button><button class="cas-btn ghost" id="cas-rou-last" disabled>LAST —</button></div>' +
      '<div class="cas-msg" id="cas-msg">Place a bet on the table!</div>' +
      '<div class="cas-note">Land on the color or parity you pick to double your bet. Green pays 14x.</div>', true);
    const bet = mkBet(card, 50); const cv = $c('cas-rou'), msg = $c('cas-msg');
    let rot = 0.3, busy = false; drawRoulette(cv, rot, null, 0);
    const btns = card.querySelectorAll('[data-b]');
    /* returns null if the player is already busy; otherwise { ok, offline } — shared guards for server + local paths */
    function spinOn(type) {
      return spinOnAsync(type);
    }
    async function spinOnAsync(type) {
      if (busy) return;
      if (M.money < bet.v) { msg.className = 'cas-msg lose'; msg.textContent = 'NOT ENOUGH MONEY!'; CS.casSfx('err'); return; }
      const useSrv = apiOn();
      if (!useSrv && !CS.casSpend(bet.v)) return;
      updBal(); busy = true; btns.forEach(b => b.disabled = true);
      msg.className = 'cas-msg'; msg.textContent = 'NO MORE BETS...'; CS.casSfx('spin');
      try { CS.wheelSpeed = 17; } catch (e) { }
      let n, srvPay = null, srvMult = null, alive = true;
      if (useSrv) {
        const rr = await CS.api.req('POST', '/casino/roulette', { bet: bet.v, pick: type });
        if (!rr.ok) {
          busy = false; btns.forEach(b => b.disabled = false);
          msg.className = 'cas-msg lose'; msg.textContent = (rr.err || 'SERVER ERROR').toUpperCase(); CS.casSfx('err'); return;
        }
        CS.api.applyWallet(rr.data.wallet); n = rr.data.n; srvPay = rr.data.pay; srvMult = rr.data.mult; updBal();
      } else {
        n = (typeof CS.rouNext === 'number') ? CS.rouNext : ((Math.random() * 37) | 0);
      }
      const idx = ROU_ORDER.indexOf(n), arc = Math.PI * 2 / 37;
      const start = performance.now(), dur = useSrv ? 1900 : 2400, rot0 = rot % (Math.PI * 2);
      const rotEnd = Math.PI * 6 - (idx + 0.5) * arc;
      const iv = setInterval(() => {
        if (!alive) return;
        const t = Math.min(1, (performance.now() - start) / dur), e = 1 - Math.pow(1 - t, 3);
        rot = rot0 + (rotEnd - rot0) * e;
        const ballA = -Math.PI / 2 + (1 - e) * Math.PI * 9 * (1 - t);
        drawRoulette(cv, rot, e > 0.55 ? -Math.PI / 2 : ballA, e > 0.55 ? (cv.width / 2 - 8) * (0.98 - 0.2 * ((e - 0.55) / 0.45)) : (cv.width / 2 - 8) * 0.9);
        if (Math.random() < 0.25 && t < 0.9) CS.casSfx('tick', 0.18);
        if (t >= 1) {
          clearInterval(iv); drawRoulette(cv, rotEnd, -Math.PI / 2, (cv.width / 2 - 8) * 0.78);
          const c = rouColor(n);
          let mult = srvMult;
          if (mult == null) {
            mult = 0;
            if (type === 'red' && c === 'red') mult = 2; else if (type === 'black' && c === 'black') mult = 2; else if (type === 'green' && c === 'green') mult = 14;
            else if (type === 'odd' && n !== 0 && n % 2 === 1) mult = 2; else if (type === 'even' && n !== 0 && n % 2 === 0) mult = 2;
          }
          const lb = $c('cas-rou-last'); if (lb) { lb.textContent = 'LAST ' + n + ' ' + c.toUpperCase(); }
          try { settle(bet.v, mult, msg, 'BALL ON ' + n + ' ' + c.toUpperCase(), srvPay); } catch (e) { }
          busy = false; btns.forEach(b => b.disabled = false); updBal();
        }
      }, 33);
      CS.timer.push(iv);
      W.__casGameStop = () => { alive = false; clearInterval(iv); busy = false; };
    }
    btns.forEach(b => { b.onclick = () => spinOn(b.getAttribute('data-b')); });
  }

  /* ================= BLACKJACK ================= */
  function bjDeck() { const d = []; for (const s of ['♠', '♥', '♦', '♣']) for (const r of ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']) d.push({ r: r, s: s }); for (let i = d.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = d[i]; d[i] = d[j]; d[j] = t; } return d; }
  function bjVal(cards) { let v = 0, a = 0; for (const c of cards) { if (c.r === 'A') { v += 11; a++; } else if (c.r === 'J' || c.r === 'Q' || c.r === 'K') v += 10; else v += +c.r; } while (v > 21 && a > 0) { v -= 10; a--; } return v; }
  function bjCardHtml(c, hide) {
    if (hide) return '<div class="bj-card back">?</div>';
    const red = (c.s === '♥' || c.s === '♦');
    return '<div class="bj-card' + (red ? ' red' : '') + '">' + c.r + c.s + '</div>';
  }
  function casOpenBlackjack() {
    const card = CS.casOpenModal(head('♠ BLACKJACK ♥', true) +
      '<div class="cas-bj"><div class="cas-bj-label">DEALER <span id="cas-bj-dv"></span></div><div class="cas-bj-hand" id="cas-bj-d"></div>' +
      '<div class="cas-bj-label">YOU <span id="cas-bj-pv"></span></div><div class="cas-bj-hand" id="cas-bj-p"></div></div>' +
      betHtml() +
      '<div class="cas-row center" id="cas-bj-btns"><button class="cas-btn" id="cas-bj-deal">DEAL</button><button class="cas-btn green" id="cas-bj-hit" disabled>HIT</button><button class="cas-btn red" id="cas-bj-stand" disabled>STAND</button><button class="cas-btn ghost" id="cas-bj-dbl" disabled>DOUBLE</button></div>' +
      '<div class="cas-msg" id="cas-msg">Place your bet and deal!</div>' +
      '<div class="cas-note">Get closer to 21 than the dealer. Blackjack pays 2.5x. Win pays 2x. Push returns your bet. Dealer stands on 17.</div>', true);
    const bet = mkBet(card, 50); const msg = $c('cas-msg');
    let deck = [], p = [], d = [], stake = 0, phase = 'bet', serverRound = null;
    const els = { pd: $c('cas-bj-d'), pp: $c('cas-bj-p'), dv: $c('cas-bj-dv'), pv: $c('cas-bj-pv'), deal: $c('cas-bj-deal'), hit: $c('cas-bj-hit'), stand: $c('cas-bj-stand'), dbl: $c('cas-bj-dbl') };
    function render(hole) {
      els.pp.innerHTML = p.map(c => bjCardHtml(c)).join('');
      els.pd.innerHTML = d.map((c, i) => bjCardHtml(c, hole && i === 1)).join('');
      els.pv.textContent = p.length ? '(' + bjVal(p) + ')' : '';
      els.dv.textContent = (hole && d.length) ? '(' + bjVal([d[0]]) + ' + ?)' : (d.length ? '(' + bjVal(d) + ')' : '');
    }
    function setPhase(ph) {
      phase = ph;
      els.deal.disabled = !(ph === 'bet' || ph === 'done'); els.deal.textContent = ph === 'done' ? 'PLAY AGAIN' : 'DEAL';
      els.hit.disabled = ph !== 'play'; els.stand.disabled = ph !== 'play'; els.dbl.disabled = !(ph === 'play' && p.length === 2 && M.money >= stake);
    }
    function draw() { return deck.pop(); }
    function finish(mult, label) {
      render(false);
      settle(stake, mult, msg, label);
      setPhase('done'); updBal();
    }
    function dealerPlay() {
      setPhase('dealer'); render(false); CS.casSfx('card');
      const tick = () => {
        if (bjVal(d) < 17) { d.push(draw()); render(false); CS.casSfx('card'); const t = setTimeout(tick, 380); CS.timer.push(t); return; }
        const pv = bjVal(p), dv = bjVal(d);
        if (pv > 21) finish(0, 'BUST ' + pv);
        else if (dv > 21) finish(2, 'DEALER BUST!');
        else if (pv > dv) finish(2, 'YOU WIN ' + pv + ' vs ' + dv);
        else if (pv === dv) finish(1, 'PUSH ' + pv);
        else finish(0, 'DEALER WINS ' + dv + ' vs ' + pv);
        setPhase('done');
      };
      const t = setTimeout(tick, 420); CS.timer.push(t);
    }
    async function srvAction(action) {
      if (!serverRound) return;
      const rr = await CS.api.req('POST', '/casino/blackjack/action', { roundId: serverRound, action: action });
      if (!rr.ok) {
        msg.className = 'cas-msg lose'; msg.textContent = (rr.err || 'SERVER ERROR').toUpperCase(); CS.casSfx('err');
        setPhase('play'); return;
      }
      CS.api.applyWallet(rr.data.wallet); updBal();
      p = rr.data.p || p; d = rr.data.d || d; stake = rr.data.stake || stake;
      if (rr.data.status === 'done') {
        serverRound = null; render(false);
        try { settle(stake, rr.data.mult, msg, rr.data.label || '', rr.data.pay); } catch (e) { }
        setPhase('done'); updBal();
      } else {
        render(true); msg.className = 'cas-msg'; msg.textContent = 'YOUR MOVE'; setPhase('play');
      }
    }
    els.deal.onclick = async () => {
      if (phase === 'play' || phase === 'dealer') return;
      if (M.money < bet.v) { msg.className = 'cas-msg lose'; msg.textContent = 'NOT ENOUGH MONEY!'; CS.casSfx('err'); return; }
      if (apiOn()) {
        setPhase('dealer'); msg.className = 'cas-msg'; msg.textContent = 'DEALING...'; CS.casSfx('card');
        const rr = await CS.api.req('POST', '/casino/blackjack/start', { bet: bet.v });
        if (!rr.ok) {
          msg.className = 'cas-msg lose'; msg.textContent = (rr.err || 'SERVER ERROR').toUpperCase(); CS.casSfx('err');
          setPhase('bet'); return;
        }
        CS.api.applyWallet(rr.data.wallet); updBal();
        serverRound = rr.data.roundId; stake = rr.data.stake || bet.v; p = rr.data.p || []; d = rr.data.d || [];
        if (rr.data.status === 'done') {
          serverRound = null; render(false);
          try { settle(stake, rr.data.mult, msg, rr.data.label || '', rr.data.pay); } catch (e) { }
          setPhase('done'); updBal();
        } else {
          render(true); msg.className = 'cas-msg'; msg.textContent = 'YOUR MOVE'; setPhase('play');
        }
        return;
      }
      if (!CS.casSpend(bet.v)) return;
      stake = bet.v; deck = bjDeck(); p = [draw(), draw()]; d = [draw(), draw()];
      updBal(); msg.className = 'cas-msg'; msg.textContent = 'YOUR MOVE'; CS.casSfx('card');
      render(true); setPhase('play');
      if (bjVal(p) === 21) {
        const t = setTimeout(() => {
          if (bjVal(d) === 21) { msg.textContent = 'BOTH BLACKJACK'; render(false); finish(1, 'PUSH'); }
          else finish(2.5, 'BLACKJACK!');
        }, 500); CS.timer.push(t);
        setPhase('dealer');
      }
    };
    els.hit.onclick = () => {
      if (phase !== 'play') return;
      if (serverRound) { srvAction('hit'); return; }
      p.push(draw()); CS.casSfx('card'); render(true);
      const v = bjVal(p);
      if (v > 21) { render(false); finish(0, 'BUST ' + v); }
      else if (v === 21) dealerPlay();
      else setPhase('play');
    };
    els.stand.onclick = () => { if (phase !== 'play') return; if (serverRound) { srvAction('stand'); return; } dealerPlay(); };
    els.dbl.onclick = () => {
      if (phase !== 'play') return;
      if (serverRound) { srvAction('double'); return; }
      if (!CS.casSpend(stake)) return;
      stake *= 2; bet.v = stake; updBal(); CS.casSfx('chip');
      p.push(draw()); CS.casSfx('card'); render(false);
      if (bjVal(p) > 21) { finish(0, 'BUST ' + bjVal(p)); } else dealerPlay();
    };
    render(true); setPhase('bet');
  }

  /* ================= PLINKO ================= */
  const PL_MULT = [13, 3, 1.3, 0.7, 0.4, 0.2, 0.2, 0.2, 0.4, 0.7, 1.3, 3, 13];
  const PL_COL = ['#ff2fd0', '#ff6b6b', '#ffc93a', '#ffc93a', '#8a5cff', '#2fe6ff', '#7dffb0', '#2fe6ff', '#8a5cff', '#ffc93a', '#ffc93a', '#ff6b6b', '#ff2fd0'];
  const PL_ROWS = 12;
  CS.plForcedBucket = null;
  function casOpenPlinko() {
    const card = CS.casOpenModal(head('🟣 PLINKO', true) +
      '<div class="cas-pl-wrap"><canvas id="cas-pl" width="380" height="430"></canvas></div>' +
      betHtml() +
      '<div class="cas-row center"><button class="cas-btn" id="cas-pl-go" style="font-size:18px;padding:12px 34px">DROP BALL 🔮</button></div>' +
      '<div class="cas-msg" id="cas-msg">Pick a bet and drop the ball!</div>' +
      '<div class="cas-note">The ball bounces down the pegs. Edge buckets pay 13x, the middle pays 0.2x.</div>', true);
    const bet = mkBet(card, 50); const cv = $c('cas-pl'), x = cv.getContext('2d'), msg = $c('cas-msg'), go = $c('cas-pl-go');
    const Wd = cv.width, H = cv.height, sp = (Wd - 64) / 12, topY = 84, rowH = 26;
    let busy = false, ball = null, landed = -1, landT = 0;
    function draw() {
      x.clearRect(0, 0, Wd, H);
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#25104a'); g.addColorStop(1, '#0c0520'); x.fillStyle = g; x.fillRect(0, 0, Wd, H);
      // pegs
      for (let r = 0; r < PL_ROWS; r++) for (let j = 0; j <= r; j++) {
        const px = Wd / 2 + (j - r / 2) * sp, py = topY + r * rowH;
        x.beginPath(); x.arc(px, py, 3.2, 0, 7); x.fillStyle = '#9df3ff'; x.shadowColor = '#2fe6ff'; x.shadowBlur = 8; x.fill(); x.shadowBlur = 0;
      }
      // buckets
      for (let k = 0; k < 13; k++) {
        const bx = Wd / 2 + (k - 6) * sp, by = topY + PL_ROWS * rowH + 6, bw = sp - 4, bh = 34;
        const on = (landed === k && performance.now() - landT < 1400);
        x.fillStyle = on ? '#fff6c8' : PL_COL[k]; x.globalAlpha = on ? 1 : 0.82;
        x.beginPath(); x.roundRect ? x.roundRect(bx - bw / 2, by, bw, bh, 6) : x.rect(bx - bw / 2, by, bw, bh); x.fill(); x.globalAlpha = 1;
        if (on) { x.shadowColor = '#ffe27a'; x.shadowBlur = 18; x.fill(); x.shadowBlur = 0; }
        x.fillStyle = '#12061f'; x.font = 'bold ' + (k === 0 || k === 12 ? 11 : 12) + 'px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(PL_MULT[k] + 'x', bx, by + bh / 2 + 1);
      }
      // ball
      if (ball) {
        x.beginPath(); x.arc(ball.x, ball.y, 9, 0, 7); x.fillStyle = '#ffe27a'; x.shadowColor = '#ffae00'; x.shadowBlur = 18; x.fill(); x.shadowBlur = 0;
        x.beginPath(); x.arc(ball.x - 3, ball.y - 3, 3, 0, 7); x.fillStyle = '#fff'; x.fill();
      }
    }
    const iv = setInterval(() => { draw(); if (landed >= 0 && performance.now() - landT > 1500) landed = -1; }, 33); CS.timer.push(iv);
    draw();
    W.__casGameStop = () => { clearInterval(iv); busy = false; };
    go.onclick = async () => {
      if (busy) return;
      if (M.money < bet.v) { msg.className = 'cas-msg lose'; msg.textContent = 'NOT ENOUGH MONEY!'; CS.casSfx('err'); return; }
      const useSrv = apiOn();
      if (!useSrv && !CS.casSpend(bet.v)) return;
      updBal(); busy = true; go.disabled = true; landed = -1; CS.casSfx('spin');
      msg.className = 'cas-msg'; msg.textContent = 'DROPPING...';
      let dirs, k, srvPay = null;
      if (useSrv) {
        const rr = await CS.api.req('POST', '/casino/plinko', { bet: bet.v });
        if (!rr.ok) {
          busy = false; go.disabled = false; msg.className = 'cas-msg lose'; msg.textContent = (rr.err || 'SERVER ERROR').toUpperCase(); CS.casSfx('err'); return;
        }
        CS.api.applyWallet(rr.data.wallet); updBal();
        dirs = rr.data.dirs; k = rr.data.bucket | 0; srvPay = rr.data.pay;
      } else {
        dirs = []; k = 0;
        if (typeof CS.plForcedBucket === 'number') { k = Math.max(0, Math.min(12, CS.plForcedBucket | 0)); for (let i = 0; i < PL_ROWS; i++) dirs.push(i < k ? 1 : 0); for (let i = dirs.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = dirs[i]; dirs[i] = dirs[j]; dirs[j] = t; } }
        else { for (let i = 0; i < PL_ROWS; i++) { const dd = Math.random() < 0.5 ? 0 : 1; dirs.push(dd); k += dd; } }
      }
      const pts = [{ x: Wd / 2, y: 44 }]; let cx = 0;
      for (let r = 1; r <= PL_ROWS; r++) { cx += dirs[r - 1]; pts.push({ x: Wd / 2 + (cx - r / 2) * sp, y: topY + (r - 1) * rowH + 4 }); }
      const endY = topY + PL_ROWS * rowH + 22; pts.push({ x: Wd / 2 + (k - 6) * sp, y: endY });
      const t0 = performance.now(), stepT = 68, total = (pts.length - 1) * stepT;
      let lastRow = -1;
      const iv2 = setInterval(() => {
        const el = performance.now() - t0, prog = Math.min(1, el / total), fi = prog * (pts.length - 1), i0 = Math.min(pts.length - 2, Math.floor(fi)), f = fi - i0;
        const a = pts[i0], b = pts[i0 + 1];
        ball = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
        if (i0 !== lastRow) { lastRow = i0; CS.casSfx('tick', 0.5); }
        if (prog >= 1) {
          clearInterval(iv2); busy = false; go.disabled = false; landed = k; landT = performance.now(); ball = null;
          let pay = 0; try { pay = settle(bet.v, PL_MULT[k], msg, PL_MULT[k] + 'x BUCKET!', srvPay); } catch (e) { }
          updBal();
        }
      }, 30);
      CS.timer.push(iv2); CS.timer.push(setTimeout(() => { clearInterval(iv2); if (busy) { busy = false; go.disabled = false; } }, 5000));
    };
  }

  /* ================= JAZZY'S SHOP ================= */
  const SHOP = [
    { id: 'hat', kind: 'cos', name: '🎩 Top Hat', desc: 'A dapper black top hat with a red band.', price: 1500 },
    { id: 'chain', kind: 'cos', name: '📿 Gold Chain', desc: 'A shining 24k chain and medallion.', price: 900 },
    { id: 'shades', kind: 'cos', name: '🕶 Cool Shades', desc: 'Dark sunglasses. Zero glare.', price: 700 },
    { id: 'knuckles', kind: 'cos', name: '🥊 Gold Knuckles', desc: 'Solid gold bands on both fists.', price: 2500 },
    { id: 'iron', kind: 'up', name: '💪 Iron Fists', desc: '+10% melee damage per level.', max: 5, base: 600, growth: 1.7 },
    { id: 'tank', kind: 'up', name: '🛡 Thick Skin', desc: '+25 max HP per level.', max: 5, base: 500, growth: 1.7 },
    { id: 'feet', kind: 'up', name: '👟 Quick Feet', desc: '+4% move speed per level.', max: 3, base: 700, growth: 1.8 },
    { id: 'midas', kind: 'up', name: '🍀 Midas Luck', desc: '+8% casino winnings per level.', max: 5, base: 800, growth: 1.7 },
    { id: 'easy', kind: 'up', name: '💰 Easy Money', desc: '+15% coins from activities per level.', max: 5, base: 600, growth: 1.7 }
  ];
  function shopPrice(it) { if (it.kind === 'cos') return it.price; const lv = M.up[it.id] || 0; return Math.round(it.base * Math.pow(it.growth || 1.7, lv)); }
  async function shopBuy(id) {
    const it = SHOP.find(s => s.id === id); if (!it) return { ok: false, err: 'No such item' };
    if (it.kind === 'cos' && M.owned[id]) return { ok: false, err: 'Already owned' };
    if (it.kind === 'up' && (M.up[id] || 0) >= it.max) return { ok: false, err: 'Max level' };
    const price = shopPrice(it);
    if (apiOn()) {
      const rr = await CS.api.req('POST', '/shop/buy', { itemId: id });
      if (!rr.ok) return { ok: false, err: rr.err || 'Purchase failed' };
      CS.api.applyWallet(rr.data.wallet);
      CS.casApplyCosmetics();
      try { CS.casSfx('win'); CS.casCoinBurst(14, false); CS.casFlash('#ffcf4a'); } catch (e) { }
      return { ok: true, price: rr.data.price || price, server: true };
    }
    if (!CS.casSpend(price)) return { ok: false, err: 'Not enough money' };
    if (it.kind === 'cos') M.owned[id] = true; else M.up[id] = (M.up[id] || 0) + 1;
    CS.casApplyCosmetics();
    try { if (typeof CS.casPersist === 'function') CS.casPersist(); } catch (e) { }
    try { CS.casSfx('win'); CS.casCoinBurst(14, false); CS.casFlash('#ffcf4a'); } catch (e) { }
    return { ok: true, price: price };
  }
  const QUOTES = ['A fine choice, pal.', 'No refunds. Mostly.', 'You look richer already.', 'Cash only. I do not take bones.', 'The moustache stays on.', 'One of a kind. Trust me.', 'You drive a hard bargain.'];
  function casOpenShop() {
    const card = CS.casOpenModal(head("🧔 JAZZY'S SHOP", true) +
      '<div style="display:flex;align-items:center;gap:12px;margin-bottom:8px"><div style="font-size:38px">🐕</div><div><div style="font-weight:900;color:#fff">JAZZY</div><div style="font-size:12px;opacity:.85" id="cas-shop-q">"' + QUOTES[(Math.random() * QUOTES.length) | 0] + '"</div></div></div>' +
      '<div class="cas-shop-list" id="cas-shop-list"></div>' +
      '<div class="cas-msg" id="cas-msg"></div>' +
      '<div class="cas-note">Cosmetics show on your character and fists. Upgrades work everywhere in the game and stay on your account.</div>', true);
    const msg = $c('cas-msg');
    function render() {
      const list = $c('cas-shop-list'); if (!list) return;
      list.innerHTML = SHOP.map(it => {
        const owned = it.kind === 'cos' ? !!M.owned[it.id] : false;
        const lv = it.kind === 'up' ? (M.up[it.id] || 0) : 0;
        const maxed = it.kind === 'up' && lv >= it.max;
        const price = shopPrice(it);
        const tag = it.kind === 'cos' ? (owned ? 'OWNED' : fmt(price)) : (maxed ? 'MAX LEVEL' : ('LV ' + lv + '/' + it.max + ' · ' + fmt(price)));
        return '<div class="cas-item' + (owned || maxed ? ' owned' : '') + '"><h4>' + it.name + '</h4><p>' + it.desc + '</p><div class="cas-row"><span class="cas-price">' + tag + '</span>' +
          '<button class="cas-btn sm" data-buy="' + it.id + '"' + (owned || maxed ? ' disabled' : '') + '>' + (owned || maxed ? '✓' : 'BUY') + '</button></div></div>';
      }).join('');
      list.querySelectorAll('[data-buy]').forEach(b => {
        b.onclick = async () => {
          const id = b.getAttribute('data-buy');
          b.disabled = true;
          let res; try { res = await shopBuy(id); } catch (e) { res = { ok: false, err: 'Purchase failed' }; }
          if (!res || !res.ok) { b.disabled = false; msg.className = 'cas-msg lose'; msg.textContent = ((res && res.err) || 'PURCHASE FAILED').toUpperCase(); CS.casSfx('err'); return; }
          msg.className = 'cas-msg win'; msg.textContent = 'BOUGHT! ' + (id.toUpperCase());
          const q = $c('cas-shop-q'); if (q) q.textContent = '"' + QUOTES[(Math.random() * QUOTES.length) | 0] + '"';
          updBal(); render();
        };
      });
    }
    render();
  }

  Object.assign(CS, { casOpenSlots, casOpenRoulette, casOpenBlackjack, casOpenPlinko, casOpenShop });
  W.__casino.games = { slots: casOpenSlots, roulette: casOpenRoulette, blackjack: casOpenBlackjack, plinko: casOpenPlinko, shop: casOpenShop };
  W.__casino.shop = { items: SHOP, price: shopPrice, buy: shopBuy };
})();
