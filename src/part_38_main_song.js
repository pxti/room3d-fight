/* ================= PART 38 · MAIN-ROOM SONG + POST-SIM LOW HUM =================
   Normal-world ambience manager:
     · pre-SIM accounts: plays the inlined main-room track (cust_audio/ost_main_1.mp3 -> window.__MAIN_SONG_B64) as a
       quiet seamless loop (WebAudio buffer loop through its own gain chain -> AUDIO.master so volume/mute settings apply,
       without touching the boss / D4 / casino / music buses);
     · accounts that completed the SIM event (window.__casino.M.meta.simDone === true, account-tied + persisted): the
       song NEVER plays again; the normal world instead gets a quiet low-Hz filtered sine/triangle hum (the SIM-room
       style room tone). Switching to a non-simDone account / guest restores the song; switching to simDone stops it.
     · plays only while playing/free-roaming the house rooms and fades out in any encounter / cutscene / casino / arena:
       Prophet (__bossStage.active), D4 (__d4Stage.active or its cutscene), Jazzy (__jazzyBoss.state().active), PETA
       (__peta.state().active), SIM (__sim.S.phase !== 'off'), active cutscene (__cutscene.active), colosseum arena,
       casino / coal mine (__casino.CS.inCasino || inMine), paused/menu (playing === false), hidden tab.
     · fades in/out smoothly on context changes, resumes the AudioContext on user gestures, stops when hidden/paused,
       and stays silent (no throws) when WebAudio / the asset is unavailable. */
(function () {
  'use strict';
  const W = (typeof window !== 'undefined') ? window : null;
  if (!W) return;

  const CFG = {
    songVol: 0.055,          // deliberately very quiet vs the boss/D4 tracks (own gain into AUDIO.master)
    humVol: 0.028,           // post-SIM low hum level (SIM room hum is ~0.04-0.05)
    fadeInTc: 0.85,          // setTargetAtTime time constants (s)
    fadeOutTc: 0.28,
    stopDelayMs: 700
  };

  const S = {
    mode: 'off',             // 'song' | 'hum' | 'off'
    desired: '',
    simDone: null,
    hidden: false,
    url: '', preloadStarted: false, bytes: null, bytesLoading: false,
    ctx: null, bus: null, songGain: null, humGain: null, humLP: null, humOsc: null,
    buffer: null, bufferLoading: false,
    songSrc: null, songStopTimer: 0,
    err: ''
  };

  /* ---------- helpers ---------- */
  function safe(fn) { try { return fn(); } catch (e) { return undefined; } }

  function isGamePlaying() {
    try { return (typeof playing !== 'undefined') ? !!playing : true; } catch (e) { return false; }
  }
  function isSimDone() {
    try { const c = W.__casino; const m = c && c.M && c.M.meta; return !!(m && m.simDone === true); } catch (e) { return false; }
  }
  function inNormalWorld() {
    try {
      if (document && document.hidden) return false;
      if (!isGamePlaying()) return false;
      const bs = W.__bossStage; if (bs && bs.active) return false;
      const d4 = W.__d4Stage;
      if (d4) {
        if (d4.active) return false;
        if (typeof d4.cutActive === 'function' && d4.cutActive()) return false;
      }
      const jb = W.__jazzyBoss;
      if (jb) {
        if (typeof jb.cutActive === 'function' && jb.cutActive()) return false;
        if (typeof jb.state === 'function') { const js = jb.state(); if (js && js.active) return false; }
      }
      const pt = W.__peta;
      if (pt && typeof pt.state === 'function') { const ps = pt.state(); if (ps && ps.active) return false; }
      const sm = W.__sim;
      if (sm && sm.S && sm.S.phase && sm.S.phase !== 'off') return false;
      if (W.__cutscene && W.__cutscene.active) return false;
      const ca = W.__casino;
      if (ca && ca.CS && (ca.CS.inCasino || ca.CS.inMine)) return false;
      // colosseum arena: its stage lives at (0, -2000); entering teleports the player there (exit restores position)
      if (W.__colosseum && typeof player !== 'undefined' && player && Math.hypot((player.x || 0), (player.z || 0) + 2000) < 70) return false;
      return true;
    } catch (e) { return false; }
  }
  function computeMode() {
    if (document && document.hidden) return 'off';
    if (!inNormalWorld()) return 'off';
    return isSimDone() ? 'hum' : 'song';
  }

  /* ---------- audio graph (own quiet chain -> AUDIO.master; never touches music/sfx boss/D4/casino buses) ---------- */
  function ramp(param, target, tc) {
    if (!param || !S.ctx) return;
    try {
      const t = S.ctx.currentTime, cur = param.value;
      param.cancelScheduledValues(t);
      param.setValueAtTime(cur, t);
      param.setTargetAtTime(Math.max(0, target), t, Math.max(0.05, tc));
    } catch (e) { try { param.value = Math.max(0, target); } catch (e2) { } }
  }
  function cancelSongStop() {
    if (S.songStopTimer) { clearTimeout(S.songStopTimer); S.songStopTimer = 0; }
  }
  function startSongSource() {
    if (!S.ctx || !S.buffer || S.songSrc) return;
    try {
      const src = S.ctx.createBufferSource();
      src.buffer = S.buffer; src.loop = true;
      src.connect(S.songGain);
      src.start(0);
      S.songSrc = src;
    } catch (e) { S.songSrc = null; S.err = 'play'; }
  }
  function stopSongSource(immediate) {
    const src = S.songSrc; S.songSrc = null;
    if (!src) return;
    try {
      if (immediate) src.stop(0);
      else setTimeout(function () { try { src.stop(0); } catch (e) { } }, 650);
    } catch (e) { }
  }
  function scheduleSongStop() {
    cancelSongStop();
    S.songStopTimer = setTimeout(function () {
      S.songStopTimer = 0;
      if (S.mode === 'song' && !S.hidden && document && !document.hidden) return;
      stopSongSource(true);
    }, CFG.stopDelayMs);
  }
  function applyGains(mode) {
    if (!S.ctx || !S.songGain || !S.humGain) return;
    if (mode === 'song') {
      cancelSongStop();
      startSongSource();
      ramp(S.songGain.gain, CFG.songVol, CFG.fadeInTc);
      ramp(S.humGain.gain, 0, CFG.fadeOutTc);
    } else if (mode === 'hum') {
      ramp(S.songGain.gain, 0, CFG.fadeOutTc);
      ramp(S.humGain.gain, CFG.humVol, CFG.fadeInTc);
      scheduleSongStop();
    } else {
      ramp(S.songGain.gain, 0, CFG.fadeOutTc);
      ramp(S.humGain.gain, 0, Math.max(0.18, CFG.fadeOutTc));
      scheduleSongStop();
    }
  }
  function silenceNow() {
    cancelSongStop();
    if (S.ctx) {
      if (S.songGain) {
        try { const t = S.ctx.currentTime; S.songGain.gain.cancelScheduledValues(t); S.songGain.gain.setTargetAtTime(0, t, 0.02); } catch (e) { }
      }
      if (S.humGain) {
        try { const t = S.ctx.currentTime, g = S.humGain.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + 0.22); } catch (e) { }
      }
    }
    stopSongSource(true);
  }
  function ensureAudio() {
    if (S.ctx) {
      if (S.ctx.state === 'suspended') {
        try { const p = S.ctx.resume(); if (p && p.catch) p.catch(function () { }); } catch (e) { }
      }
      return true;
    }
    let ctx = null;
    try {
      if (typeof audioCtx === 'function') ctx = audioCtx();
      else {
        const AC = W.AudioContext || W.webkitAudioContext;
        if (AC) ctx = new AC();
      }
    } catch (e) { ctx = null; }
    if (!ctx) { S.err = 'noctx'; return false; }
    S.ctx = ctx;
    try {
      const bus = ctx.createGain(); bus.gain.value = 1;
      const master = (typeof AUDIO !== 'undefined' && AUDIO && AUDIO.master) ? AUDIO.master : ctx.destination;
      bus.connect(master);
      S.bus = bus;
      const songGain = ctx.createGain(); songGain.gain.value = 0; songGain.connect(bus); S.songGain = songGain;
      const humGain = ctx.createGain(); humGain.gain.value = 0; humGain.connect(bus); S.humGain = humGain;
      // gentle low-Hz room hum rendered into a seamless integer-cycle loop buffer (zero-crossing loop, no live
      // oscillators or fast gain jumps -> no clicks/pops when fading in/out or switching accounts/tabs)
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 190; lp.Q.value = 0.5; lp.connect(humGain);
      S.humLP = lp; S.humOsc = [];
      try {
        const secs = 6, sr = ctx.sampleRate, len = Math.max(1, Math.floor(secs * sr));
        const buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
        const TAU = Math.PI * 2;
        for (let i = 0; i < len; i++) {
          const ph = i / len;
          // all frequencies complete an integer number of cycles over the 6 s loop => seamless
          const sw = 0.5 + 0.5 * Math.sin(TAU * ph * 2 - Math.PI / 2);
          d[i] = (Math.sin(TAU * 54 * secs * ph) * 0.55 + Math.sin(TAU * 108 * secs * ph) * 0.20 +
                  Math.sin(TAU * 57 * secs * ph) * 0.10 + Math.sin(TAU * 162 * secs * ph) * 0.035) * (0.86 + 0.14 * sw);
        }
        // every partial starts and ends at phase 0, so the loop point is seamless with no dip
        const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(lp); src.start();
        S.humSrc = src;
      } catch (e) { }
    } catch (e) { S.err = 'graph'; S.ctx = null; return false; }
    decodeAsync();
    applyGains(S.mode);
    return true;
  }

  /* ---------- asset preload (non-blocking data URL -> ArrayBuffer at boot) + async decode ---------- */
  function normalizeUrl(raw) {
    if (!raw || typeof raw !== 'string') return '';
    const s = raw.trim();
    if (!s) return '';
    if (s.indexOf('data:') === 0 || s.indexOf('/') >= 0 || s.indexOf('.') >= 0 || s.indexOf(':') >= 0) return s;
    // raw base64 payload (no data: prefix): wrap it
    return 'data:audio/mpeg;base64,' + s;
  }
  function fallbackDecodeDataUrl(url) {
    if (!url || url.indexOf('data:') !== 0) return;
    try {
      const i = url.indexOf(','); if (i < 0) return;
      const b = url.slice(i + 1);
      const bin = atob(b), n = bin.length, arr = new Uint8Array(n);
      for (let k = 0; k < n; k++) arr[k] = bin.charCodeAt(k);
      S.bytes = arr.buffer; S.bytesLoading = false;
      decodeAsync();
    } catch (e) { S.bytesLoading = false; S.err = 'b64'; }
  }
  function preload() {
    if (S.preloadStarted) return;
    S.preloadStarted = true;
    let url = '';
    try { url = normalizeUrl(W.__MAIN_SONG_B64); } catch (e) { url = ''; }
    if (!url) url = 'cust_audio/ost_main_1.mp3';
    S.url = url;
    S.bytesLoading = true;
    try {
      if (typeof fetch === 'function') {
        fetch(url).then(function (r) {
          if (!r || (r.ok === false)) throw new Error('http');
          return r.arrayBuffer();
        }).then(function (ab) {
          S.bytes = ab; S.bytesLoading = false;
          decodeAsync();
        }).catch(function () {
          S.bytesLoading = false;
          if (url.indexOf('data:') === 0) setTimeout(function () { fallbackDecodeDataUrl(url); }, 0);
          else S.err = 'fetch';
        });
      } else {
        fallbackDecodeDataUrl(url);
      }
    } catch (e) { S.bytesLoading = false; S.err = 'fetch'; }
  }
  function decodeAsync() {
    if (!S.ctx || !S.bytes || S.buffer || S.bufferLoading) return;
    S.bufferLoading = true;
    try {
      const ab = S.bytes.slice(0);
      const done = function (buf) {
        if (!buf || S.buffer) { S.bufferLoading = false; return; }
        S.buffer = buf; S.bufferLoading = false; S.err = ''; S.bytes = null;
        if (S.mode === 'song') applyGains('song'); else startSongSourceIfNeeded();
      };
      const fail = function () { S.bufferLoading = false; if (!S.err) S.err = 'decode'; };
      const p = S.ctx.decodeAudioData(ab, done, fail);
      if (p && typeof p.then === 'function') p.then(done, fail);
    } catch (e) { S.bufferLoading = false; S.err = 'decode'; }
  }
  function startSongSourceIfNeeded() {
    if (S.mode === 'song' && S.ctx && S.buffer && !S.songSrc) {
      startSongSource();
      ramp(S.songGain.gain, CFG.songVol, CFG.fadeInTc);
    }
  }

  /* ---------- state machine ---------- */
  function setMode(mode) {
    if (mode === S.mode) return;
    S.mode = mode;
    applyGains(mode);
  }
  function updateMode() {
    const sd = isSimDone();
    S.simDone = sd;
    const hidden = !!(document && document.hidden);
    if (hidden !== S.hidden) S.hidden = hidden;
    if (hidden) { if (S.mode !== 'off' || S.songSrc) { S.mode = 'off'; S.desired = 'off'; silenceNow(); } return; }
    const want = computeMode();
    S.desired = want;
    if (S.ctx) {
      if (S.ctx.state === 'suspended' && want !== 'off' && isGamePlaying()) {
        try { const p = S.ctx.resume(); if (p && p.catch) p.catch(function () { }); } catch (e) { }
      }
      if (S.ctx.state === 'running') decodeAsync();
    } else if (typeof AUDIO !== 'undefined' && AUDIO && AUDIO.ctx) {
      // audio context already exists (created by part_09 on a previous gesture): attach our chain
      if (ensureAudio()) applyGains(S.mode);
    }
    if (want !== S.mode) setMode(want);
    else if (want === 'song') { cancelSongStop(); startSongSourceIfNeeded(); }
    else if (want === 'hum') { if (S.songSrc && !S.songStopTimer) scheduleSongStop(); }
  }

  /* ---------- user gesture unlock + tab lifecycle + meta reactions ---------- */
  function onGesture() {
    try { ensureAudio(); updateMode(); } catch (e) { }
  }
  try {
    W.addEventListener('pointerdown', onGesture, { passive: true, capture: true });
    W.addEventListener('touchstart', onGesture, { passive: true, capture: true });
    W.addEventListener('keydown', onGesture, true);
  } catch (e) { }
  try {
    document.addEventListener('visibilitychange', function () {
      const hidden = !!document.hidden;
      S.hidden = hidden;
      if (hidden) { S.mode = 'off'; S.desired = 'off'; silenceNow(); }
      else updateMode();
    });
    W.addEventListener('pagehide', function () { silenceNow(); });
    W.addEventListener('beforeunload', function () { silenceNow(); });
  } catch (e) { }
  // chain any existing account-meta hook (part_37 defines window.__metaChanged; part_28 calls it on login/switch)
  try {
    const prevMeta = W.__metaChanged;
    W.__metaChanged = function () {
      try { updateMode(); } catch (e) { }
      if (typeof prevMeta === 'function') { try { return prevMeta.apply(this, arguments); } catch (e2) { } }
    };
  } catch (e) { }

  /* ---------- tickers: throttled frame-hook check + low-frequency poll (account switches / external state edits) ---------- */
  let acc = 0;
  try {
    if (typeof frameHooks !== 'undefined' && frameHooks && typeof frameHooks.push === 'function') {
      frameHooks.push(function (dt) {
        acc += (dt > 0 ? dt : 0.016);
        if (acc < 0.12) return;
        acc = 0;
        try { updateMode(); } catch (e) { }
      });
    }
  } catch (e) { }
  try { setInterval(function () { try { updateMode(); } catch (e) { } }, 300); } catch (e) { }
  // start the async data-URL preload at boot (never blocks the loader)
  try { setTimeout(preload, 0); } catch (e) { preload(); }

  W.__mainSong = {
    cfg: CFG,
    refresh: function () { try { updateMode(); } catch (e) { } },
    setVolume: function (v) { try { if (typeof v === 'number' && isFinite(v)) CFG.songVol = Math.max(0, Math.min(0.3, v)); } catch (e) { } },
    state: function () {
      return {
        mode: S.mode, desired: S.desired, simDone: !!S.simDone,
        ctx: !!S.ctx, ctxState: S.ctx ? S.ctx.state : '', buffer: !!S.buffer, bufferLoading: !!S.bufferLoading,
        preloadStarted: !!S.preloadStarted, bytes: S.bytes ? S.bytes.byteLength : 0, urlLen: S.url ? S.url.length : 0,
        source: !!S.songSrc, playing: isGamePlaying(), hidden: !!(document && document.hidden),
        songGain: (S.songGain && S.songGain.gain) ? +S.songGain.gain.value.toFixed(4) : 0,
        humGain: (S.humGain && S.humGain.gain) ? +S.humGain.gain.value.toFixed(4) : 0,
        songVol: CFG.songVol, humVol: CFG.humVol, err: S.err || ''
      };
    }
  };
})();
