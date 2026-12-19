/* ================= PART 43 - BOSS "???" -> THE ONE (4-phase final encounter) =================
   Phase 1: survive 35 s vs 12 telegraphed Jazzy attacks (no damage possible) -> A-TECH BLASTER spawns.
   Phase 2: shoot Jazzy with the A-TECH BLASTER while he flies/dodges + uses the attack kit -> he explodes into light,
            sad music, player says "It's time.", fake credits 10 s mutate into "jazzy" and explode.
   Phase 3: space flight vs THE ONE (gigantic scruffy white-jawed Jazzy) - paw swipes, eye beams, breath wave,
            homing missiles, thrown planets; alien mothership stuns him for 4 s every 15-20 s; at 5% HP unlock
            COSMIC CANNON -> obliteration cutscene.
   Phase 4: terminal + cable + pleading tiny Jazzy + three ending choices (handled by part_44). */
(() => {
  'use strict';
  const W = window;
  const AX = 0, AZ = -4800;          // void arena (P1/P2)
  const SX = 0, SZ = -5600;          // space arena (P3)
  const O = {
    active: false, phase: 0, mode: 'idle', t: 0, phaseT: 0, introT: 0,
    hp: 0, maxHp: 0, bossHp: 0, bossMax: 0, surviveT: 0, blaster: false, cannon: false,
    saved: null, arena: null, space: null, boss: null, bossOne: null, bossPos: { x: 0, y: 2.6, z: -7 },
    attacks: null, atk: null, atkDeck: [], atkCd: 0, atkIdx: 0, atkFx: [], atkId: 0,
    orbs: [], beams: [], markers: [], projectiles: [], missiles: [], planets: [], ship: null, shipT: 0, shipBusy: 0, shipMissile: 0, stunT: 0,
    flight: { x: 0, y: 0, z: 8, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0 }, fireHold: false, fireCd: 0, heat: 0,
    cannonCharge: 0, cannonFired: false, cannonObj: null, fist: null, rainbow: 0,
    creditsEl: null, hud: null, capEl: null, bossBar: null, bossBarP: null, phpBar: null, phpTxt: null, objEl: null, phaseEl: null, nameEl: null, reticle: null,
    flashEl: null, blackEl: null, dmgEl: null, toastEl: null, colorTextEl: null, failEl: null, failBtn: null,
    hintEl: null, cannonBtn: null, music: null, musicTimer: 0, beatT: 0, fail: false,
    D: null
  };
  const ATTACK_DEFS = [
    { id: 'shockwave', tele: 0.9, dur: 1.7, name: 'SHOCKWAVE' },
    { id: 'eyeSweep', tele: 0.8, dur: 1.9, name: 'EYE SWEEP' },
    { id: 'tailWhip', tele: 0.75, dur: 1.2, name: 'TAIL WHIP' },
    { id: 'paws', tele: 0.85, dur: 1.9, name: 'VOID PAWS' },
    { id: 'beamBreath', tele: 0.85, dur: 1.5, name: 'BEAM BREATH' },
    { id: 'orbs', tele: 0.55, dur: 2.6, name: 'LIGHT ORBS' },
    { id: 'gravity', tele: 0.5, dur: 1.8, name: 'GRAVITY HOWL' },
    { id: 'pounce', tele: 0.95, dur: 1.3, name: 'POUNCE' },
    { id: 'crossLaser', tele: 1.05, dur: 1.4, name: 'CROSS LASER' },
    { id: 'starRain', tele: 1.0, dur: 1.7, name: 'STAR RAIN' },
    { id: 'mirrors', tele: 0.95, dur: 1.4, name: 'MIRROR RUSH' },
    { id: 'corruptWave', tele: 0.9, dur: 1.7, name: 'CORRUPTION WAVE' }
  ];

  /* ---------- DOM / HUD ---------- */
  function ensureDom() {
    if (O.hud) return;
    try {
      const st = document.createElement('style'); st.id = 'one-style';
      st.textContent =
        'body.theone-active #ui,body.theone-active #prog,body.theone-active #cas-wallet,body.theone-active #interact-btn,body.theone-active #emote-btn,body.theone-active #hint,body.theone-active #prompt{opacity:0!important;pointer-events:none!important}' +
        '#one-hud{position:fixed;inset:0;z-index:82;pointer-events:none;display:none;font-family:"Segoe UI",Arial,sans-serif;color:#fff}' +
        '#one-hud.on{display:block}' +
        '#one-top{position:fixed;left:50%;top:14px;transform:translateX(-50%);width:min(92vw,820px);text-align:center}' +
        '#one-round{display:inline-block;padding:5px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.55);background:rgba(4,4,8,.82);font:900 11px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.28em;text-transform:uppercase;color:#fff;text-shadow:0 0 12px rgba(255,255,255,.4)}' +
        '#one-phase{display:inline-block;margin-left:8px;padding:5px 12px;border-radius:999px;border:1px solid rgba(255,255,255,.32);background:rgba(4,4,8,.78);font:800 10px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.2em;color:#d6e8ff}' +
        '#one-name{margin:9px 0 6px;font:900 clamp(16px,2.2vw,26px)/1.1 Georgia,"Times New Roman",serif;letter-spacing:.24em;text-transform:uppercase;color:#fff;text-shadow:0 2px 8px #000,0 0 24px rgba(190,220,255,.45)}' +
        '#one-name.small{font-size:clamp(11px,1.15vw,14px);letter-spacing:.32em;color:#cfe4ff}' +
        '#one-bossbar{position:relative;height:14px;border-radius:4px;border:1.5px solid rgba(255,255,255,.8);background:linear-gradient(180deg,rgba(18,18,26,.92),rgba(5,5,9,.96));overflow:hidden;box-shadow:0 0 18px rgba(255,255,255,.18),0 6px 18px rgba(0,0,0,.6)}' +
        '#one-bossbar i{position:absolute;left:0;top:0;bottom:0;width:100%;background:linear-gradient(90deg,#5f7cff,#b8d4ff 48%,#ffffff);box-shadow:0 0 16px rgba(190,220,255,.8);transition:width .12s linear}' +
        '#one-bossbar.one i{background:linear-gradient(90deg,#ff3452,#ff8a5c 52%,#ffe9c0);box-shadow:0 0 18px rgba(255,110,140,.8)}' +
        '#one-bossbar::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0,transparent calc(10% - 1px),rgba(0,0,0,.35) calc(10% - 1px),rgba(0,0,0,.35) 10%)}' +
        '#one-obj{margin-top:8px;font:800 11px/1.2 "Segoe UI",Arial,sans-serif;letter-spacing:.24em;color:#e6f0ff;text-transform:uppercase;text-shadow:0 2px 6px #000}' +
        '#one-php{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);width:min(42vw,380px);text-align:center}' +
        '#one-php .row{display:flex;justify-content:space-between;margin-bottom:4px;font:900 10px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.22em;color:#eaf2ff}' +
        '#one-php .bar{height:11px;border-radius:3px;border:1.5px solid rgba(255,255,255,.72);background:rgba(6,6,10,.9);overflow:hidden}' +
        '#one-php .bar i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#42d67a,#a7ffcb);transition:width .12s linear}' +
        '#one-reticle{position:fixed;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;display:none}' +
        '#one-reticle.on{display:block}' +
        '#one-reticle::before,#one-reticle::after{content:"";position:absolute;background:rgba(255,255,255,.8);box-shadow:0 0 8px rgba(180,220,255,.8)}' +
        '#one-reticle::before{left:12px;top:0;width:2px;height:26px}' +
        '#one-reticle::after{left:0;top:12px;width:26px;height:2px}' +
        '#one-cap{position:fixed;left:50%;bottom:11%;transform:translateX(-50%);width:min(90vw,1000px);text-align:center;z-index:86;pointer-events:none;opacity:0;transition:opacity .25s}' +
        '#one-cap.on{opacity:1}' +
        '#one-cap .oc-who{display:block;font:900 12px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.34em;color:#cfe4ff;margin-bottom:7px;text-shadow:0 2px 6px #000}' +
        '#one-cap .oc-txt{display:inline-block;font:italic 700 clamp(16px,2.05vw,28px)/1.36 Georgia,"Times New Roman",serif;color:#fff;text-shadow:0 0 20px #000,0 2px 4px #000}' +
        '#one-flash{position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:90;transition:opacity .45s ease}' +
        '#one-black{position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:92;transition:opacity .7s ease}' +
        '#one-black.on{opacity:1}' +
        '#one-banner{position:fixed;left:50%;top:30%;transform:translate(-50%,-50%);z-index:88;text-align:center;pointer-events:none;opacity:0}' +
        '#one-banner.on{opacity:1}' +
        '#one-banner .ob1{font:900 clamp(24px,5vw,64px)/1.05 Georgia,"Times New Roman",serif;letter-spacing:.14em;color:#fff;text-shadow:0 0 30px rgba(255,255,255,.55),0 4px 16px #000}' +
        '#one-banner .ob2{margin-top:8px;font:800 clamp(10px,1.2vw,14px)/1.3 "Segoe UI",Arial,sans-serif;letter-spacing:.32em;color:#d6e6ff;text-shadow:0 2px 6px #000}' +
        '#one-dmg{position:fixed;left:50%;top:58%;transform:translateX(-50%);z-index:87;pointer-events:none;font:900 26px/1 Consolas,monospace;color:#fff;text-shadow:0 2px 8px #000,0 0 16px rgba(255,255,255,.6);opacity:0;transition:opacity .12s}' +
        '#one-dmg.on{opacity:1}' +
        '#one-hint{position:fixed;left:50%;bottom:13%;transform:translateX(-50%);z-index:86;pointer-events:none;padding:7px 18px;border-radius:999px;border:1px solid rgba(255,255,255,.45);background:rgba(4,4,10,.7);font:800 11px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.24em;color:#e8f2ff;display:none}' +
        '#one-hint.on{display:block}' +
        '#one-color-text{position:fixed;left:50%;top:26%;transform:translate(-50%,-50%);z-index:89;pointer-events:none;width:min(94vw,1080px);text-align:center;display:none}' +
        '#one-color-text.on{display:block}' +
        '#one-color-text .oct{font:900 clamp(24px,4.8vw,62px)/1.06 "Segoe UI",Arial,sans-serif;letter-spacing:.04em;text-transform:uppercase;animation:oneRainbow 1.2s linear infinite;text-shadow:0 0 30px rgba(255,255,255,.5),0 4px 16px #000}' +
        '@keyframes oneRainbow{0%{color:#ff5a6a}20%{color:#ffd35a}40%{color:#7cff8a}60%{color:#5ad8ff}80%{color:#b98aff}100%{color:#ff5a6a}}' +
        '#one-cannon-btn{position:fixed;left:50%;bottom:12%;transform:translateX(-50%);z-index:87;pointer-events:auto;display:none;padding:13px 26px;border-radius:6px;border:2px solid #fff;background:rgba(6,6,10,.85);color:#fff;font:900 13px/1.1 "Segoe UI",Arial,sans-serif;letter-spacing:.24em;cursor:pointer;box-shadow:0 0 32px rgba(255,255,255,.55),0 8px 26px rgba(0,0,0,.7);animation:oneRainbow 1.2s linear infinite}' +
        '#one-cannon-btn.on{display:block}' +
        '#one-fail{position:fixed;inset:0;z-index:95;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.72);pointer-events:auto}' +
        '#one-fail.on{display:flex}' +
        '#one-fail .ofc{text-align:center;padding:26px 38px;border:1px solid rgba(255,255,255,.55);background:rgba(4,4,8,.92);box-shadow:0 20px 60px rgba(0,0,0,.8)}' +
        '#one-fail .oft{font:900 clamp(26px,4vw,48px)/1 Georgia,"Times New Roman",serif;letter-spacing:.14em;color:#fff;margin-bottom:8px}' +
        '#one-fail .ofs{font:700 12px/1.4 "Segoe UI",Arial,sans-serif;letter-spacing:.2em;color:#cfd9e8;margin-bottom:18px;text-transform:uppercase}' +
        '#one-fail button{padding:11px 22px;margin:0 6px;border:1px solid #fff;background:#fff;color:#000;font:900 12px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.18em;cursor:pointer}' +
        '#one-credits{position:fixed;inset:0;z-index:96;display:none;background:#000;overflow:hidden;pointer-events:none;font-family:Consolas,"Courier New",monospace;color:#fff}' +
        '#one-credits.on{display:block}' +
        '#one-credits .cr-inner{position:absolute;left:0;right:0;top:100%;text-align:center;padding:0 8vw}' +
        '#one-credits .cr-l{font-size:clamp(13px,1.6vw,20px);line-height:2.2;letter-spacing:.14em;text-transform:uppercase;color:#e8e8e8}' +
        '#one-credits .cr-h{font-size:clamp(22px,3vw,38px);font-weight:900;letter-spacing:.3em;margin:26px 0 8px;color:#fff}' +
        '#one-credits.glitch .cr-l{color:#fff;text-shadow:0 0 10px #fff,2px 0 0 #f66,-2px 0 0 #6cf;animation:crJit .12s steps(2) infinite}' +
        '#one-credits.crack .cr-inner{filter:drop-shadow(0 0 14px #fff) drop-shadow(0 0 34px rgba(255,255,255,.8));animation:crShake .18s linear infinite}' +
        '@keyframes crJit{0%,100%{transform:translate(0,0)}50%{transform:translate(1px,-1px)}}' +
        '@keyframes crShake{0%,100%{transform:translate(0,0) scale(1)}25%{transform:translate(-3px,2px) scale(1.008)}50%{transform:translate(2px,-2px) scale(.995)}75%{transform:translate(3px,1px) scale(1.012)}}' +
        '#one-credit-explode{position:fixed;inset:0;z-index:97;background:radial-gradient(circle at 50% 50%,#fff 0%,#ffffff 28%,#dff0ff 46%,#000 100%);opacity:0;pointer-events:none;transition:opacity .3s ease}';
      (document.head || document.documentElement).appendChild(st);
      const hud = document.createElement('div'); hud.id = 'one-hud';
      hud.innerHTML =
        '<div id="one-top"><span id="one-round">ROUND 10 / 10 · BOSS</span><span id="one-phase">PHASE 1 / 4</span>' +
        '<div id="one-name">???</div><div id="one-bossbar"><i id="one-bossbar-p"></i></div><div id="one-obj"></div></div>' +
        '<div id="one-reticle"></div>' +
        '<div id="one-php"><div class="row"><span>YOUR VITALITY</span><span id="one-php-txt">300 / 300</span></div><div class="bar"><i id="one-php-bar"></i></div></div>' +
        '<div id="one-banner"><div class="ob1"></div><div class="ob2"></div></div>' +
        '<div id="one-color-text"><div class="oct"></div></div>' +
        '<div id="one-dmg"></div>' +
        '<button id="one-cannon-btn" type="button">HOLD F / RIGHT CLICK — COSMIC CANNON</button>' +
        '<div id="one-hint"></div>';
      document.body.appendChild(hud); O.hud = hud;
      O.bossBar = document.getElementById('one-bossbar'); O.bossBarP = document.getElementById('one-bossbar-p');
      O.phpBar = document.getElementById('one-php-bar'); O.phpTxt = document.getElementById('one-php-txt');
      O.objEl = document.getElementById('one-obj'); O.phaseEl = document.getElementById('one-phase'); O.nameEl = document.getElementById('one-name');
      O.reticle = document.getElementById('one-reticle'); O.bannerEl = document.getElementById('one-banner'); O.colorTextEl = document.getElementById('one-color-text');
      O.dmgEl = document.getElementById('one-dmg'); O.hintEl = document.getElementById('one-hint'); O.cannonBtn = document.getElementById('one-cannon-btn');
      const cap = document.createElement('div'); cap.id = 'one-cap'; cap.innerHTML = '<span class="oc-who"></span><span class="oc-txt"></span>'; document.body.appendChild(cap);
      O.capEl = cap; O.capWho = cap.querySelector('.oc-who'); O.capTxt = cap.querySelector('.oc-txt');
      const fl = document.createElement('div'); fl.id = 'one-flash'; document.body.appendChild(fl); O.flashEl = fl;
      const bl = document.createElement('div'); bl.id = 'one-black'; document.body.appendChild(bl); O.blackEl = bl;
      const cr = document.createElement('div'); cr.id = 'one-credits'; cr.innerHTML = '<div class="cr-inner"></div>'; document.body.appendChild(cr); O.creditsEl = cr;
      const ex = document.createElement('div'); ex.id = 'one-credit-explode'; document.body.appendChild(ex); O.creditExplode = ex;
      const fail = document.createElement('div'); fail.id = 'one-fail';
      fail.innerHTML = '<div class="ofc"><div class="oft">YOU HAVE FALLEN</div><div class="ofs" id="one-fail-s">THE VOID CLAIMS YOU</div><button type="button" id="one-fail-retry">RETRY PHASE</button></div>';
      document.body.appendChild(fail); O.failEl = fail; O.failBtn = fail.querySelector('#one-fail-retry');
      O.failBtn.addEventListener('click', (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (er) { } retryPhase(); });
      O.cannonBtn.addEventListener('pointerdown', (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (er) { } O.cannonPressing = true; });
      O.cannonBtn.addEventListener('pointerup', () => { O.cannonPressing = false; });
      O.cannonBtn.addEventListener('click', (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (er) { } });
    } catch (e) { }
  }
  function setCap(who, txt) { try { if (!O.capEl) return; if (!txt) { O.capEl.classList.remove('on'); return; } O.capWho.textContent = who || ''; O.capTxt.textContent = txt; O.capWho.style.display = who ? 'block' : 'none'; O.capEl.classList.add('on'); } catch (e) { } }
  function banner(a, b, dur) { try { if (!O.bannerEl) return; O.bannerEl.querySelector('.ob1').textContent = a || ''; O.bannerEl.querySelector('.ob2').textContent = b || ''; O.bannerEl.classList.add('on'); clearTimeout(O._bt); O._bt = setTimeout(() => { try { O.bannerEl.classList.remove('on'); } catch (e) { } }, dur || 1500); } catch (e) { } }
  function flash(white, peak, ms) { try { if (!O.flashEl) return; const f = O.flashEl; f.style.background = white || '#fff'; f.style.transition = 'none'; f.style.opacity = String(peak == null ? 1 : peak); requestAnimationFrame(() => { try { f.style.transition = 'opacity ' + (ms || 450) + 'ms ease'; f.style.opacity = '0'; } catch (e) { } }); } catch (e) { } }
  function dmgNum(txt, cls) { try { if (!O.dmgEl) return; O.dmgEl.textContent = txt; O.dmgEl.style.color = cls === 'hurt' ? '#ff6a6a' : cls === 'heal' ? '#8affb0' : '#fff'; O.dmgEl.classList.add('on'); clearTimeout(O._dt); O._dt = setTimeout(() => { try { O.dmgEl.classList.remove('on'); } catch (e) { } }, 480); } catch (e) { } }

  /* ---------- procedural audio (boss music + sfx) ---------- */
  const AU = { ctx: null, out: null, timer: 0, step: 0, kind: '', nextT: 0 };
  function actx() { try { const c = (typeof audioCtx === 'function') ? audioCtx() : null; if (c && typeof AUDIO !== 'undefined' && AUDIO && AUDIO.ready) { AU.ctx = c; AU.out = AUDIO.master || c.destination; return c; } } catch (e) { } return null; }
  function tone(type, f0, f1, dur, peak, delay, out) {
    try {
      const c = AU.ctx || actx(); if (!c) return; const t = c.currentTime + (delay || 0);
      const o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(Math.max(20, f0), t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak), t + Math.min(0.04, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(out || AU.out); o.start(t); o.stop(t + dur + 0.05);
    } catch (e) { }
  }
  function noise(dur, peak, ftype, f0, f1, delay, q) {
    try {
      const c = AU.ctx || actx(); if (!c) return; const t = c.currentTime + (delay || 0);
      if (!AU.nbuf) { const len = Math.floor(c.sampleRate * 1.5), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; AU.nbuf = b; }
      const s = c.createBufferSource(); s.buffer = AU.nbuf; s.loop = true; const f = c.createBiquadFilter(); f.type = ftype || 'bandpass'; f.frequency.setValueAtTime(f0 || 1000, t); if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); f.Q.value = q || 1;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak), t + Math.min(0.03, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(AU.out); s.start(t); s.stop(t + dur + 0.05);
    } catch (e) { }
  }
  function sfx2(kind) {
    if (!actx()) return;
    try {
      if (kind === 'beam') { tone('sawtooth', 1250, 240, 0.16, 0.11); tone('sine', 1900, 520, 0.12, 0.08); noise(0.1, 0.1, 'highpass', 3000, 5000); }
      else if (kind === 'hit') { noise(0.08, 0.3, 'lowpass', 1100, 300); tone('sine', 170, 60, 0.12, 0.25); }
      else if (kind === 'bossHit') { tone('triangle', 900, 1500, 0.09, 0.12); noise(0.08, 0.22, 'bandpass', 2600, 1400, 0, 2); }
      else if (kind === 'hurt') { noise(0.18, 0.4, 'lowpass', 900, 160); tone('sawtooth', 140, 60, 0.22, 0.25); }
      else if (kind === 'boom') { tone('sine', 130, 26, 1.4, 0.85); noise(1.3, 0.7, 'lowpass', 900, 60); tone('sawtooth', 70, 28, 1.0, 0.3); }
      else if (kind === 'hugeBoom') { tone('sine', 110, 18, 2.8, 1.0); noise(2.6, 0.95, 'lowpass', 1200, 40); tone('sawtooth', 60, 20, 1.8, 0.5); noise(0.8, 0.5, 'highpass', 2400, 6000, 0.05); }
      else if (kind === 'charge') { tone('sawtooth', 110, 880, 1.5, 0.22); tone('sine', 220, 1320, 1.5, 0.16); noise(1.5, 0.22, 'bandpass', 500, 4200, 0, 3); }
      else if (kind === 'cannonFire') { noise(0.6, 0.8, 'bandpass', 4200, 280, 0, 1.4); tone('sine', 220, 30, 0.9, 0.9); tone('sawtooth', 1200, 120, 0.45, 0.3); }
      else if (kind === 'stun') { tone('triangle', 1500, 420, 0.5, 0.24); tone('sine', 900, 180, 0.7, 0.2); noise(0.5, 0.25, 'bandpass', 2400, 900, 0, 2); }
      else if (kind === 'alienMissile') { noise(0.7, 0.35, 'bandpass', 600, 3000, 0, 2); tone('triangle', 660, 1320, 0.5, 0.16); }
      else if (kind === 'tele') { tone('sine', 320, 680, 0.18, 0.12); noise(0.16, 0.14, 'bandpass', 1600, 700, 0, 2); }
      else if (kind === 'fail') { tone('sawtooth', 220, 55, 1.1, 0.34); tone('sine', 90, 35, 1.2, 0.4); }
      else if (kind === 'poof') { tone('sine', 180, 40, 0.5, 0.4); noise(0.4, 0.25, 'highpass', 2000, 500); }
      else if (kind === 'rewind') { for (let i = 0; i < 8; i++) tone('triangle', 400 + i * 60, 900 + i * 120, 0.25, 0.1, i * 0.12); }
      else if (kind === 'crtOff') { tone('sine', 800, 40, 0.3, 0.4); noise(0.25, 0.3, 'highpass', 3000, 800); }
    } catch (e) { }
  }
  function musicStart(kind) {
    try {
      const c = actx(); if (!c) return;
      musicStop();
      O.music = { kind: kind, bpm: kind === 'one' ? 152 : kind === 'duel' ? 138 : 124 };
      O.musicTimer = setInterval(() => { try { musicTick(); } catch (e) { } }, 60);
      O.beatT = 0; O.musicStep = 0;
    } catch (e) { }
  }
  function musicStop() { if (O.musicTimer) { clearInterval(O.musicTimer); O.musicTimer = 0; } O.music = null; }
  function musicTick() {
    if (!O.music) return; const c = actx(); if (!c) return;
    const bpm = O.music.bpm, stepDur = 60 / bpm / 4, now = c.currentTime;
    if (!O._mNext || O._mNext < now - 0.2) O._mNext = now + 0.05;
    let guard = 0;
    while (O._mNext < now + 0.2 && guard++ < 8) {
      const t = O._mNext - now, s = (O.musicStep || 0) & 15, bar = ((O.musicStep || 0) >> 4) & 3, kind = O.music.kind;
      // four-on-floor + driving bass + minor/heroic stab
      if (kind === 'gentle') {
        if (s % 8 === 0) { tone('triangle', 220, 220, 1.4, 0.07, t); tone('triangle', 261.6, 261.6, 1.4, 0.05, t); tone('triangle', 329.6, 329.6, 1.4, 0.05, t); }
        if (s % 4 === 2) tone('sine', 880, 660, 0.5, 0.05, t);
        O._mNext += stepDur; O.musicStep = (O.musicStep || 0) + 1; continue;
      }
      if (kind === 'sad') {
        const ch = [[196, 233.1, 293.7], [174.6, 220, 261.6], [146.8, 196, 246.9], [164.8, 207.7, 261.6]][bar];
        if (s === 0) { for (const f of ch) tone('sine', f, f, 2.4, 0.075, t); }
        if (s === 4 || s === 10) tone('triangle', ch[2] * 2, ch[2] * 1.5, 0.8, 0.055, t);
        O._mNext += stepDur; O.musicStep = (O.musicStep || 0) + 1; continue;
      }
      if (kind === 'credits') {
        const mel = [523.3, 659.3, 784, 659.3, 587.3, 698.5, 880, 698.5, 523.3, 587.3, 659.3, 784, 698.5, 659.3, 587.3, 523.3];
        tone('square', mel[(O.musicStep || 0) % mel.length], mel[(O.musicStep || 0) % mel.length], 0.11, 0.035, t);
        if (s % 4 === 0) tone('sine', 110, 110, 0.2, 0.12, t);
        O._mNext += stepDur; O.musicStep = (O.musicStep || 0) + 1; continue;
      }
      if (s % 4 === 0) { tone('sine', kind === 'one' ? 80 : 90, 36, 0.3, 0.32, t); noise(0.1, 0.22, 'lowpass', 340, 120, t); }
      if (s % 4 === 2) noise(0.06, 0.12, 'bandpass', 1900, 1200, t, 1.5);
      const roots = [55, 55, 65.4, 73.4], root = roots[bar];
      if (s % 2 === 0) tone('sawtooth', root * 2, root * 2, 0.16, 0.13, t);
      if (kind === 'one' && (s === 0 || s === 8)) { tone('sawtooth', 220, 220, 0.6, 0.05, t); tone('sawtooth', 261.6, 261.6, 0.6, 0.045, t); tone('sawtooth', 329.6, 329.6, 0.6, 0.045, t); }
      if (kind === 'duel' && (s === 3 || s === 11)) tone('triangle', 880, 660, 0.12, 0.05, t);
      O._mNext += stepDur; O.musicStep = (O.musicStep || 0) + 1;
    }
  }

  /* ---------- 3D build ---------- */
  function setupArena() {
    if (O.arena) return O.arena;
    const G = new THREE.Group(); G.position.set(AX, 0, AZ); G.visible = false; scene.add(G); O.arena = G;
    const platM = new THREE.MeshStandardMaterial({ color: 0x0b0d14, roughness: 0.42, metalness: 0.55, emissive: 0x05060a, emissiveIntensity: 0.5, envMapIntensity: 0.65 });
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 14.2, 0.6, 56), platM); plat.position.y = -0.3; G.add(plat);
    const rimM = new THREE.MeshBasicMaterial({ color: 0xeaf4ff, toneMapped: false });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(13.45, 0.045, 8, 96), rimM); rim.rotation.x = Math.PI / 2; rim.position.y = 0.02; G.add(rim);
    // glowing cracks in the void floor
    const crackG = new THREE.Group(); G.add(crackG);
    const cm = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.82 });
    const crng = (() => { let s = 1234567; return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return ((s >>> 8) & 0xffffff) / 0x1000000; }; })();
    for (let i = 0; i < 26; i++) {
      const a = crng() * Math.PI * 2, r = 2 + crng() * 10;
      const len = 0.8 + crng() * 2.0, cX = Math.cos(a) * r, cZ = Math.sin(a) * r;
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.02, len), cm); seg.position.set(cX, 0.015, cZ); seg.rotation.y = a + (crng() - 0.5) * 1.2; G.add(seg);
    }
    // dedicated big crack at center-north for A-TECH blaster spawn
    const spawnCrack = new THREE.Group(); spawnCrack.position.set(0, 0.02, -2.6); G.add(spawnCrack); O.spawnCrack = spawnCrack;
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const s = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 1.3 + (i % 3) * 0.5), cm); s.position.set(Math.cos(a) * 0.7, 0, Math.sin(a) * 0.7); s.rotation.y = -a; spawnCrack.add(s); }
    spawnCrack.scale.setScalar(0.01);
    // blaster pickup mesh (hidden until phase 2)
    try {
      const bg = new THREE.Group(); bg.position.set(0, 0.55, -2.6); bg.visible = false; G.add(bg); O.blasterPickup = bg;
      const bm = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 2.4, roughness: 0.25, metalness: 0.45 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.62), bm); bg.add(body);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.42, 12), bm); barrel.rotation.x = Math.PI / 2; barrel.position.z = -0.46; bg.add(barrel);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.12), new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.5, metalness: 0.5 })); grip.position.set(0, -0.18, 0.14); grip.rotation.x = 0.25; bg.add(grip);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); bg.add(gl);
      bg.userData.glow = gl;
    } catch (e) { }
    const dir = new THREE.DirectionalLight(0xbcd6ff, 1.05); dir.position.set(4, 9, 6); G.add(dir);
    const fill = new THREE.PointLight(0x7f9cff, 0.65, 24, 2); fill.position.set(-5, 4, 5); G.add(fill);
    const amb = new THREE.HemisphereLight(0xdde8ff, 0x0b0d14, 0.34); G.add(amb);
    try { const sp = new THREE.SpotLight(0xe8f2ff, 40, 42, Math.PI / 5.5, 0.55, 1.1); sp.position.set(0, 8.5, -1.5); sp.target.position.set(0, 1.2, -7); G.add(sp); G.add(sp.target); } catch (e) { }
    return G;
  }
  function buildBossJazzy() {
    if (O.boss) return O.boss;
    const G = setupArena(); const root = new THREE.Group(); root.name = 'bossQuestionJazzy';
    let npc = null;
    try { if (typeof chBuildJazzyNPC === 'function' && typeof chJazzyReady === 'function' && chJazzyReady()) npc = chBuildJazzyNPC({ scale: 2.35, name: 'BossJazzy', cast: false }); } catch (e) { }
    if (npc && npc.root) {
      root.add(npc.root);
      try {
        const head = npc.head || npc.model; const em = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
        for (const sz of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), em); if (npc.head) e.position.set(0.452 - npc.head.position.x, 0.921 - npc.head.position.y, sz * 0.052 - npc.head.position.z); else e.position.set(0.452, 0.921, sz * 0.052); e.scale.set(1, 1.12, 0.9); head.add(e); }
      } catch (e) { }
      O.bossHead = npc.head || null;
    } else {
      const fur = new THREE.MeshStandardMaterial({ color: 0x4b1f0d, roughness: 0.85 });
      const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.6, 1.1, 6, 12), fur); b.position.y = 1.2; root.add(b);
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), fur); h.position.set(0, 2.1, 0); root.add(h);
      const em = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }); for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), em); e.position.set(sx * 0.2, 2.2, 0.42); root.add(e); }
      O.bossHead = h;
    }
    // white aura / energy tendrils
    const aura = new THREE.Mesh(new THREE.SphereGeometry(1.5, 20, 14), new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); aura.position.y = 1.5; root.add(aura); O.bossAura = aura;
    root.position.set(AX, 0, AZ - 7); root.visible = false; G.add(root); O.boss = root;
    return root;
  }

  /* ---------- space stage / THE ONE ---------- */
  function setupSpace() {
    if (O.space) return O.space;
    const G = new THREE.Group(); G.position.set(SX, 0, SZ); G.visible = false; scene.add(G); O.space = G;
    // starfield
    try {
      const N = 2200, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) { const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1), r = 300 + Math.random() * 600; pos[i * 3] = Math.sin(b) * Math.cos(a) * r; pos[i * 3 + 1] = Math.cos(b) * r; pos[i * 3 + 2] = Math.sin(b) * Math.sin(a) * r; const w = 0.6 + Math.random() * 0.4; col[i * 3] = w; col[i * 3 + 1] = w * (0.9 + Math.random() * 0.1); col[i * 3 + 2] = 1; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const stars = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      G.add(stars); O.stars = stars;
    } catch (e) { }
    // nebula glow sprites
    try {
      const gc = document.createElement('canvas'); gc.width = gc.height = 128; const gx = gc.getContext('2d'); const gr = gx.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(160,150,255,.42)'); gr.addColorStop(0.5, 'rgba(70,90,220,.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); gx.fillStyle = gr; gx.fillRect(0, 0, 128, 128);
      const nt = new THREE.CanvasTexture(gc);
      for (let i = 0; i < 5; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: nt, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); sp.position.set(-90 + i * 45, -20 + (i % 3) * 30, -130 - i * 35); sp.scale.set(120 + i * 20, 90 + i * 16, 1); G.add(sp); }
    } catch (e) { }
    // planets
    const pdefs = [
      { x: -26, y: 7, z: -34, r: 6.2, c: 0x4a7bd6, ring: 0xbfd4ff },
      { x: 30, y: -8, z: -28, r: 4.4, c: 0xd27a4a, ring: 0xffd2a6 },
      { x: 12, y: 12, z: -52, r: 9.5, c: 0x8a5fd0, ring: 0 },
      { x: -42, y: -14, z: -64, r: 12, c: 0xc9b07a, ring: 0 + 0 },
      { x: 52, y: 16, z: -70, r: 7.5, c: 0x3a9a8a, ring: 0 }
    ];
    O.planets = [];
    for (const pd of pdefs) {
      const m = new THREE.MeshStandardMaterial({ color: pd.c, roughness: 0.82, metalness: 0.05, emissive: pd.c, emissiveIntensity: 0.06 });
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(pd.r, 28, 20), m); mesh.position.set(pd.x, pd.y, pd.z); G.add(mesh); O.planets.push({ g: mesh, ...pd, alive: true, base: new THREE.Vector3(pd.x, pd.y, pd.z) });
      if (pd.ring) { const rm = new THREE.Mesh(new THREE.TorusGeometry(pd.r * 1.65, pd.r * 0.1, 8, 48), new THREE.MeshBasicMaterial({ color: pd.ring, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })); rm.rotation.x = 1.18; rm.rotation.y = 0.3; mesh.add(rm); }
      // colored rim light? skip (light count)
    }
    // alien mothership (big far) + attack ship
    try {
      const ship = new THREE.Group(); ship.position.set(-40, 24, -95); G.add(ship); O.mothership = ship;
      const sm = new THREE.MeshStandardMaterial({ color: 0x4c556a, roughness: 0.42, metalness: 0.72, emissive: 0x1a2238, emissiveIntensity: 0.6 });
      const hull = new THREE.Mesh(new THREE.SphereGeometry(11, 24, 10), sm); hull.scale.set(1.7, 0.34, 0.9); ship.add(hull);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(4.4, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9fd0ff, emissive: 0x5fa8ff, emissiveIntensity: 1.5, roughness: 0.15, metalness: 0.2 })); dome.position.y = 1.8; ship.add(dome);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(19, 0.5, 8, 48), sm); ring.rotation.x = Math.PI / 2; ship.add(ring);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; const lm = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), new THREE.MeshBasicMaterial({ color: 0x8fe0ff, toneMapped: false })); lm.position.set(Math.cos(a) * 12, 0.7, Math.sin(a) * 6); ship.add(lm); }
    } catch (e) { }
    try {
      const fs = new THREE.Group(); fs.visible = false; G.add(fs); O.fighter = fs;
      const fm = new THREE.MeshStandardMaterial({ color: 0x9fb4d0, roughness: 0.35, metalness: 0.8, emissive: 0x2a4a8a, emissiveIntensity: 0.8 });
      const b = new THREE.Mesh(new THREE.ConeGeometry(1.5, 5.5, 8), fm); b.rotation.x = -Math.PI / 2; fs.add(b);
      const wings = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.22, 1.6), fm); fs.add(wings);
      const eng = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, toneMapped: false })); eng.position.z = 2.3; fs.add(eng);
      O.fighterEngine = eng;
    } catch (e) { }
    // THE ONE (colossal scruffy Jazzy with white jaw/dragon teeth)
    buildTheOne(G);
    // lights
    const sun = new THREE.DirectionalLight(0xfff2df, 1.5); sun.position.set(30, 40, 20); G.add(sun);
    const rim = new THREE.DirectionalLight(0x7fa8ff, 1.1); rim.position.set(-30, -10, -40); G.add(rim);
    const amb = new THREE.AmbientLight(0x2a3350, 0.8); G.add(amb);
    return G;
  }
  function buildTheOne(G) {
    const root = new THREE.Group(); root.name = 'theOne'; root.visible = false; G.add(root); O.bossOne = root;
    const scale = 8.4;
    let npc = null;
    try { if (typeof chBuildJazzyNPC === 'function' && typeof chJazzyReady === 'function' && chJazzyReady()) npc = chBuildJazzyNPC({ scale: scale, name: 'TheOneModel', cast: false }); } catch (e) { }
    if (npc && npc.root) {
      root.add(npc.root);
      const head = npc.head || npc.model;
      const model = npc.model;
      // longer scruffy fur: layered spiky ruff cones around neck/back/cheeks
      try {
        const furM = new THREE.MeshStandardMaterial({ color: 0x4a1b0a, roughness: 0.92, metalness: 0.0, emissive: 0x160703, emissiveIntensity: 0.35 });
        const furL = new THREE.MeshStandardMaterial({ color: 0x7a3414, roughness: 0.9, metalness: 0.0, emissive: 0x220b03, emissiveIntensity: 0.32 });
        const rng = (() => { let s = 9173; return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return ((s >>> 8) & 0xffffff) / 0x1000000; }; })();
        const tuft = new THREE.ConeGeometry(0.085, 0.52, 6);
        for (let i = 0; i < 54; i++) {
          const around = rng() * Math.PI * 2, rad = 0.2 + rng() * 0.17, z = -0.28 + rng() * 0.9;
          const m = new THREE.Mesh(tuft, i % 3 ? furM : furL);
          m.position.set(-0.08 + Math.cos(around) * rad, 0.58 + Math.sin(around) * rad * 0.65, z);
          m.rotation.set(Math.sin(around) * 1.2 + 0.7, 0, Math.cos(around) * 1.1); m.scale.setScalar(0.7 + rng() * 0.9);
          model.add(m);
        }
        for (let i = 0; i < 22; i++) { // head/cheek ruff
          const a = -0.9 + (i / 21) * 1.8, m = new THREE.Mesh(tuft, i % 2 ? furL : furM);
          m.position.set(0.17 + Math.cos(a) * 0.2, 0.1 + Math.sin(a) * 0.22, Math.sin(a * 1.7) * 0.15);
          m.rotation.set(-0.4 + a * 0.5, 0.2 * a, 1.5 - a * 0.5); m.scale.setScalar(0.55 + rng() * 0.45); head.add(m);
        }
      } catch (e) { }
      // white open jaw + sharp dragon teeth
      try {
        const jawM = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.32, metalness: 0.08, emissive: 0xdce8ff, emissiveIntensity: 0.85 });
        const mouthM = new THREE.MeshBasicMaterial({ color: 0x0a0406, toneMapped: false });
        const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.045, 0.32), jawM); jaw.position.set(0.47, 0.77, 0); jaw.rotation.z = -0.38; model.add(jaw);
        const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.07, 0.25), mouthM); mouth.position.set(0.42, 0.82, 0); mouth.rotation.z = -0.22; model.add(mouth);
        const toothG = new THREE.ConeGeometry(0.022, 0.11, 5);
        for (const sz of [-1, 1]) for (let i = 0; i < 5; i++) {
          const tu = new THREE.Mesh(toothG, jawM); tu.position.set(0.35 + i * 0.05, 0.795 + (i > 2 ? 0.012 : 0), sz * (0.045 + (i === 0 || i === 4 ? 0.02 : 0)));
          tu.rotation.z = i < 2 ? 0.35 : (i > 2 ? -0.3 : 0.04); tu.scale.setScalar(i === 0 || i === 4 ? 1.9 : 1.15); model.add(tu);
        }
        const fangG = new THREE.ConeGeometry(0.03, 0.18, 6);
        for (const sz of [-1, 1]) { const fg = new THREE.Mesh(fangG, jawM); fg.position.set(0.52, 0.80, sz * 0.065); fg.rotation.z = -0.55; model.add(fg); }
      } catch (e) { }
      // burning white eyes
      try {
        const em = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
        for (const sz of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 12), em); e.position.set(0.452 - npc.head.position.x, 0.921 - npc.head.position.y, sz * 0.052 - npc.head.position.z); e.scale.set(1.15, 1.2, 0.95); npc.head.add(e); }
        const glowC = document.createElement('canvas'); glowC.width = glowC.height = 64; const gx = glowC.getContext('2d'); const gr = gx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.4, 'rgba(190,225,255,.55)'); gr.addColorStop(1, 'rgba(150,200,255,0)'); gx.fillStyle = gr; gx.fillRect(0, 0, 64, 64);
        const gt = new THREE.CanvasTexture(glowC);
        for (const sz of [-1, 1]) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); sp.position.set(0.455 - npc.head.position.x, 0.923 - npc.head.position.y, sz * 0.052 - npc.head.position.z); sp.scale.set(0.16, 0.16, 1); npc.head.add(sp); }
      } catch (e) { }
      O.oneHead = npc.head || null; O.oneNpc = npc;
    } else {
      const fur = new THREE.MeshStandardMaterial({ color: 0x4a1b0a, roughness: 0.9 });
      const h = new THREE.Mesh(new THREE.SphereGeometry(1.3, 20, 16), fur); h.position.y = 1.5; root.add(h);
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.22, 1.4), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); jaw.position.set(0, 1.15, -1.15); root.add(jaw);
      for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); e.position.set(sx * 0.45, 1.85, -1.05); root.add(e); }
      O.oneNpc = null;
    }
    // cosmic aura
    const auraM = new THREE.MeshBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide, toneMapped: false });
    const aura = new THREE.Mesh(new THREE.SphereGeometry(1.9, 20, 14), auraM); aura.position.y = 0.75; root.add(aura); O.oneAura = aura;
    root.scale.setScalar(1); root.position.set(0, 0, -22); root.visible = false;
  }

  /* ---------- player viewmodel helpers (A-TECH blaster & cosmic fist) ---------- */
  function ensureFist() {
    if (O.fist) return O.fist;
    try {
      const g = new THREE.Group(); g.name = 'cosmicFist';
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.42, 10), mat); arm.rotation.set(1.15, 0.2, -0.4); arm.position.set(0.12, -0.10, -0.11); g.add(arm);
      const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.115, 0), mat); fist.position.set(0.03, 0.02, -0.34); fist.scale.set(1.05, 0.95, 1.15); g.add(fist);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.23, 14, 10), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); glow.position.copy(fist.position); g.add(glow);
      g.userData = { mat, arm, fist, glow }; g.visible = false; (typeof vmScene !== 'undefined' && vmScene ? vmScene : camera).add(g); O.fist = g;
    } catch (e) { O.fist = null; }
    return O.fist;
  }
  function ensureBlasterViewModel() {
    if (O.blasterVm) return O.blasterVm;
    try {
      const g = new THREE.Group(); g.name = 'atechBlasterVm';
      const wm = new THREE.MeshBasicMaterial({ color: 0xf4faff, toneMapped: false });
      const dm = new THREE.MeshStandardMaterial({ color: 0x20242e, roughness: 0.45, metalness: 0.65 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.46), dm); body.position.set(0.02, -0.02, -0.12); g.add(body);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.035, 0.34), wm); top.position.set(0.02, 0.05, -0.14); g.add(top);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.36, 12), wm); barrel.rotation.x = Math.PI / 2; barrel.position.set(0.02, 0.01, -0.48); g.add(barrel);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); glow.position.set(0.02, 0.01, -0.66); g.add(glow);
      g.position.set(0.3, -0.24, -0.56); g.rotation.set(-0.08, 0.06, 0.02); g.visible = false; (typeof vmScene !== 'undefined' && vmScene ? vmScene : camera).add(g); O.blasterVm = g; O.blasterGlow = glow;
    } catch (e) { O.blasterVm = null; }
    return O.blasterVm;
  }

  /* ---------- attack effect pool helpers ---------- */
  function addMark(x, z, r, dur, color, follow) {
    // ground ring telegraph
    const G = O.arena; if (!G) return null;
    const m = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.05, r * 0.88), r, 36), new THREE.MeshBasicMaterial({ color: color || 0xff5a5a, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.035, z); G.add(m);
    const o = { m, t: 0, dur: dur || 0.8, r, x, z, follow: !!follow, dead: false }; O.markers.push(o); return o;
  }
  function addBeamLine(x1, z1, x2, z2, width, dur, color) {
    const G = O.arena; if (!G) return null;
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz) || 0.01;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, len), new THREE.MeshBasicMaterial({ color: color || 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(dx, dz); m.position.set((x1 + x2) / 2, 0.06, (z1 + z2) / 2); G.add(m);
    const o = { m, t: 0, dur: dur || 0.5, dead: false }; O.beams.push(o); return o;
  }
  function spawnOrb(fromX, fromZ, speed, life, dmg, color) {
    const G = O.arena; if (!G) return;
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshBasicMaterial({ color: color || 0xbfe8ff, toneMapped: false }));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: color || 0xbfe8ff, transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); glow.scale.set(1.1, 1.1, 1); m.add(glow);
    m.position.set(fromX, 1.15, fromZ); G.add(m);
    O.orbs.push({ m, x: fromX, z: fromZ, speed: speed || 4.2, ttl: life || 4, dmg: dmg || 10, dead: false });
  }
  let _glowTex = null;
  function glowTex() {
    if (_glowTex) return _glowTex;
    try { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.35, 'rgba(210,235,255,.55)'); gr.addColorStop(1, 'rgba(120,180,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); _glowTex = new THREE.CanvasTexture(c); } catch (e) { _glowTex = null; }
    return _glowTex;
  }
  function clearAtkFx() {
    try { for (const o of O.markers) o.dead = true; for (const o of O.beams) o.dead = true; } catch (e) { }
    for (const o of O.orbs) { o.dead = true; }
  }
  function disposeDeadFx() {
    for (let i = O.markers.length - 1; i >= 0; i--) { const o = O.markers[i]; if (o.dead) { try { O.arena.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); } catch (e) { } O.markers.splice(i, 1); } }
    for (let i = O.beams.length - 1; i >= 0; i--) { const o = O.beams[i]; if (o.dead) { try { O.arena.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); } catch (e) { } O.beams.splice(i, 1); } }
    for (let i = O.orbs.length - 1; i >= 0; i--) { const o = O.orbs[i]; if (o.dead) { try { O.arena.remove(o.m); } catch (e) { } O.orbs.splice(i, 1); } }
    for (let i = O.projectiles.length - 1; i >= 0; i--) { const o = O.projectiles[i]; if (o.dead) { try { (O.space || O.arena).remove(o.m); } catch (e) { } O.projectiles.splice(i, 1); } }
    for (let i = O.missiles.length - 1; i >= 0; i--) { const o = O.missiles[i]; if (o.dead) { try { (O.space || O.arena).remove(o.m); } catch (e) { } O.missiles.splice(i, 1); } }
  }

  /* ---------- combat helpers ---------- */
  function playerLocal() { try { return { x: player.x - AX, z: player.z - AZ, y: player.y || 0 }; } catch (e) { return { x: 0, z: 8, y: 0 }; } }
  function setHud() {
    try {
      if (!O.hud) return;
      O.hud.classList.add('on');
      O.phaseEl.textContent = 'PHASE ' + O.phase + ' / 4';
      O.nameEl.textContent = O.phase === 3 ? 'THE ONE' : (O.phase === 4 ? 'THE CHOICE' : '???');
      O.nameEl.classList.toggle('small', O.phase === 3 ? false : true);
      O.bossBar.classList.toggle('one', O.phase === 3);
      O.bossBar.style.display = (O.phase === 2 || O.phase === 3) ? '' : 'none';
      O.bossBarP.style.width = (O.phase === 2 ? Math.max(0, O.bossHp / O.bossMax) : O.phase === 3 ? Math.max(0, O.bossHp / O.bossMax) : 1) * 100 + '%';
      const hp = Math.max(0, Math.round(O.hp)); O.phpTxt.textContent = hp + ' / ' + O.maxHp; O.phpBar.style.width = (hp / O.maxHp * 100) + '%';
      O.reticle.classList.toggle('on', O.phase === 2 || O.phase === 3);
      if (O.phase === 1) O.objEl.textContent = 'SURVIVE ' + Math.max(0, 35 - O.surviveT).toFixed(1) + 's';
      else if (O.phase === 2) O.objEl.textContent = O.blaster ? 'A-TECH BLASTER · HOLD LMB' : 'GRAB THE A-TECH BLASTER';
      else if (O.phase === 3) {
        if (O.cannon) O.objEl.textContent = O.cannonCharge > 0 ? 'COSMIC CANNON CHARGING...' : (O.stunT > 0 ? 'THE ONE STUNNED ' + O.stunT.toFixed(1) + 's' : 'HOLD F / RIGHT CLICK — COSMIC CANNON');
        else O.objEl.textContent = O.stunT > 0 ? 'THE ONE STUNNED ' + O.stunT.toFixed(1) + 's' : 'DESTROY THE ONE';
      } else O.objEl.textContent = '';
    } catch (e) { }
  }
  function hurt(dmg, silent) {
    if (O.mode !== 'fight' || O.fail) return;
    if (O.phase !== 3 && typeof MOVE !== 'undefined' && MOVE.invuln > 0) return;
    O.hp = Math.max(0, O.hp - dmg);
    try { if (typeof screenFxPulse === 'function') screenFxPulse('hurt', 0.7); } catch (e) { }
    sfx2('hurt'); dmgNum('-' + Math.round(dmg), 'hurt');
    if (O.phase !== 3) { try { if (typeof camShake === 'number') camShake = Math.max(camShake, 0.45); } catch (e) { } }
    if (O.hp <= 0) failPhase();
  }
  function failPhase() {
    if (O.fail) return;
    O.fail = true; O.mode = 'fail'; setCap('', ''); sfx2('fail');
    try { O.failEl.querySelector('#one-fail-s').textContent = O.phase === 3 ? 'THE ONE STANDS UNRIVALED' : 'THE VOID CLAIMS YOU'; O.failEl.classList.add('on'); } catch (e) { }
  }
  function retryPhase() {
    try { O.failEl.classList.remove('on'); } catch (e) { }
    O.fail = false; O.hp = O.maxHp;
    if (O.phase === 1) startPhase1(); else if (O.phase === 2) startPhase2(); else if (O.phase === 3) startPhase3();
  }
  function hitBoss(dmg) {
    if (O.mode !== 'fight') return;
    if (O.phase === 2) { O.bossHp = Math.max(0, O.bossHp - dmg); if (O.bossHp <= 0) endPhase2(); }
    else if (O.phase === 3) {
      if (dmg > 0) O.bossHp = Math.max(0, O.bossHp - dmg);
      if (O.bossHp / O.bossMax <= 0.05 && !O.cannon) unlockCannon();
      if (O.bossHp <= 0 && !O.cannon) O.bossHp = O.bossMax * 0.05;
    }
  }

  /* ---------- 12-attack kit (P1/P2) ---------- */
  function beginAttack(def) {
    const c = actx(); if (c) { AU.ctx = c; AU.out = AUDIO.master || c.destination; }
    O.atk = { def, t: 0, hit: false, data: {} }; O.atkId++;
    sfx2('tele');
    const p = playerLocal(), bx = O.bossPos.x, bz = O.bossPos.z;
    const d = def.id, dd = O.atk.data;
    if (d === 'shockwave') { dd.rings = []; for (let i = 0; i < 3; i++) dd.rings.push({ r: 0, hit: false, delay: i * 0.5 }); }
    else if (d === 'eyeSweep') { dd.a = Math.atan2(p.x - bx, p.z - bz) - 0.9; dd.dir = Math.random() < 0.5 ? 1 : -1; dd.len = 18; }
    else if (d === 'tailWhip') { dd.ang = Math.atan2(p.x - bx, p.z - bz); }
    else if (d === 'paws') { dd.spots = []; for (let i = 0; i < 5; i++) { dd.spots.push({ x: p.x + (Math.random() - 0.5) * 2.5, z: p.z + (Math.random() - 0.5) * 2.5, hit: false, tel: 0.55 + i * 0.16 }); } }
    else if (d === 'beamBreath') { dd.ang = Math.atan2(p.x - bx, p.z - bz); }
    else if (d === 'orbs') { dd.n = 0; }
    else if (d === 'gravity') { dd.done = false; }
    else if (d === 'pounce') { dd.tx = p.x; dd.tz = p.z; dd.slam = false; }
    else if (d === 'crossLaser') { dd.lanesX = []; dd.lanesZ = []; const sx = p.x > 0 ? -1 : 1; dd.safeX = p.x + sx * 3.6; dd.safeZ = p.z; }
    else if (d === 'starRain') { dd.spots = []; for (let i = 0; i < 8; i++) { const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 10; dd.spots.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, hit: false }); } }
    else if (d === 'mirrors') { dd.clones = []; for (let i = 0; i < 3; i++) { const a = Math.atan2(p.x - bx, p.z - bz); const off = (i - 1) * 7; const tx = Math.sin(a) * 15 + Math.cos(a) * off, tz = Math.cos(a) * 15 - Math.sin(a) * off; dd.clones.push({ sx: bx + Math.cos(a) * off, sz: bz - Math.sin(a) * off, tx, tz, done: false }); } }
    else if (d === 'corruptWave') { dd.tiles = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; dd.tiles.push({ x: Math.cos(a) * (3 + (i % 3) * 3), z: Math.sin(a) * (3 + (i % 3) * 3), r: 1.9, hit: false, at: 0.5 + (i % 4) * 0.22 }); } }
  }
  function updateAttack(dt) {
    if (!O.atk) { O.atkCd -= dt; if (O.atkCd <= 0 && (O.mode === 'fight')) { nextAttack(); } return; }
    const A = O.atk, def = A.def, d = def.id, dd = A.data; A.t += dt;
    const p = playerLocal(), bx = O.bossPos.x, bz = O.bossPos.z, pt = A.t;
    if (d === 'shockwave') {
      for (const r of dd.rings) {
        const tt = pt - def.tele - r.delay; if (tt < 0) continue; r.r = tt * 11;
        if (!r.hit) { const dist = Math.hypot(p.x - bx, p.z - bz); if (tt > 0 && Math.abs(dist - r.r) < 0.85) { r.hit = true; if (p.y < 0.35) hurt(16 + O.phase * 3); } }
      }
    } else if (d === 'eyeSweep') {
      dd.a += dd.dir * dt * 1.9;
      if (pt >= def.tele) {
        const ang = Math.atan2(p.x - bx, p.z - bz); let diff = ang - dd.a; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
        const dist = Math.hypot(p.x - bx, p.z - bz);
        if (dist < 16 && Math.abs(diff) < 0.16) { if (!dd.hitT || pt - dd.hitT > 0.45) { dd.hitT = pt; hurt(14 + O.phase * 2); } }
      }
    } else if (d === 'tailWhip') {
      if (pt >= def.tele && !A.hit) {
        A.hit = true; const dist = Math.hypot(p.x - bx, p.z - bz), ang = Math.atan2(p.x - bx, p.z - bz); let diff = ang - dd.ang; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
        if (dist < 7.2 && Math.abs(diff) < 1.05 && p.y < 0.4) hurt(18 + O.phase * 3);
        addBeamLine(bx, bz, bx + Math.sin(dd.ang) * 7, bz + Math.cos(dd.ang) * 7, 2.2, 0.25, 0xffd0a0);
      }
    } else if (d === 'paws') {
      for (const s of dd.spots) {
        if (!s.spawn && pt >= s.tel) { s.spawn = true; addMark(s.x, s.z, 1.0, 0.6, 0xff6a5a); }
        if (!s.hit && pt >= s.tel + 0.6) { s.hit = true; if (Math.hypot(p.x - s.x, p.z - s.z) < 1.3) hurt(17 + O.phase * 2); flash('#fff', 0.12, 90); }
      }
    } else if (d === 'beamBreath') {
      if (pt >= def.tele && !A.hit) {
        A.hit = true; const dist = Math.hypot(p.x - bx, p.z - bz), ang = Math.atan2(p.x - bx, p.z - bz); let diff = ang - dd.ang; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
        if (dist < 17 && Math.abs(diff) < 0.38) hurt(20 + O.phase * 3);
        for (const o of [-0.3, -0.1, 0.1, 0.3]) addBeamLine(bx, bz, bx + Math.sin(dd.ang + o) * 16, bz + Math.cos(dd.ang + o) * 16, 0.9, 0.62, 0xffffff);
      }
    } else if (d === 'orbs') {
      if (pt >= def.tele && dd.n < 8 && (!dd.lastN || pt - dd.lastN > 0.11)) { dd.lastN = pt; dd.n++; const a = Math.random() * Math.PI * 2; spawnOrb(bx + Math.cos(a) * 1.2, bz + Math.sin(a) * 1.2, 4.6 + O.phase * 0.6, 4.2, 9 + O.phase * 2, 0xbfe8ff); }
    } else if (d === 'gravity') {
      if (pt >= def.tele && pt < def.tele + 1.2) {
        const dist = Math.hypot(p.x, p.z) || 0.01; const pull = 4.5 * dt;
        try { player.vx -= (p.x / dist) * pull * 9; player.vz -= (p.z / dist) * pull * 9; } catch (e) { }
        if (!dd.hit && pt > def.tele + 0.9) { dd.hit = true; if (dist < 2.9) hurt(22 + O.phase * 2); }
      }
    } else if (d === 'pounce') {
      if (pt >= def.tele && !dd.slam) {
        dd.slam = true; addMark(dd.tx, dd.tz, 2.2, 0.35, 0xff5a5a);
        const k = Math.min(1, (pt - def.tele) / 0.35); O.bossPos.x += (dd.tx - O.bossPos.x) * k; O.bossPos.z += (dd.tz - O.bossPos.z) * k;
      }
      if (pt >= def.tele + 0.35 && !A.hit) { A.hit = true; if (Math.hypot(p.x - dd.tx, p.z - dd.tz) < 2.7) hurt(22 + O.phase * 3); flash('#fff', 0.2, 120); }
    } else if (d === 'crossLaser') {
      if (pt >= def.tele && !A.hit) {
        A.hit = true;
        for (const o of [-7, -3.5, 0, 3.5, 7]) { addBeamLine(-13.5, dd.safeZ + o + (p.z - dd.safeZ) * 0 + 1.75, 13.5, dd.safeZ + o + 1.75, 1.2, 0.55, 0xffd0e0); }
        const relZ = p.z - dd.safeZ;
        if (Math.abs(((relZ % 3.5) + 3.5) % 3.5 - 1.75) < 0.85) hurt(18 + O.phase * 2);
      }
    } else if (d === 'starRain') {
      for (const s of dd.spots) {
        if (!s.mark && pt >= def.tele - 0.45) { s.mark = true; addMark(s.x, s.z, 1.5, 0.8, 0xffe08a); }
        if (!s.hit && pt >= def.tele + 0.35) { s.hit = true; if (Math.hypot(p.x - s.x, p.z - s.z) < 1.8) hurt(15 + O.phase * 2); }
      }
    } else if (d === 'mirrors') {
      if (pt >= def.tele && !A.hit) {
        A.hit = true;
        for (const c of dd.clones) {
          addBeamLine(c.sx, c.sz, c.tx, c.tz, 2.2, 0.35, 0xcfe4ff);
          const dx = c.tx - c.sx, dz = c.tz - c.sz, L2 = dx * dx + dz * dz || 1, u = ((p.x - c.sx) * dx + (p.z - c.sz) * dz) / L2;
          if (u > 0 && u < 1) { const cx = c.sx + dx * u, cz = c.sz + dz * u; if (Math.hypot(p.x - cx, p.z - cz) < 1.35) hurt(19 + O.phase * 3); }
        }
      }
    } else if (d === 'corruptWave') {
      for (const s of dd.tiles) {
        if (!s.mark && pt >= def.tele + s.at - 0.5) { s.mark = true; addMark(s.x, s.z, s.r, 0.5, 0x8fe0ff); }
        if (!s.hit && pt >= def.tele + s.at) { s.hit = true; if (Math.hypot(p.x - s.x, p.z - s.z) < s.r) hurt(15 + O.phase * 2); }
      }
    }
    if (pt >= def.tele + def.dur + 0.1) { O.atk = null; O.atkCd = O.phase === 2 ? 0.45 : 0.7; clearAtkFx(); }
  }
  function nextAttack() {
    if (!O.atkDeck || !O.atkDeck.length) { O.atkDeck = ATTACK_DEFS.slice(); for (let i = O.atkDeck.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = O.atkDeck[i]; O.atkDeck[i] = O.atkDeck[j]; O.atkDeck[j] = t; } }
    const def = O.atkDeck.pop(); beginAttack(def);
  }
  function tickAttackFx(dt) {
    // markers
    for (const o of O.markers) {
      if (o.dead) continue; o.t += dt;
      if (o.follow) { const p = playerLocal(); o.x = p.x; o.z = p.z; o.m.position.x = o.x; o.m.position.z = o.z; }
      const k = Math.min(1, o.t / o.dur); o.m.material.opacity = 0.35 + 0.45 * k + 0.12 * Math.sin(o.t * 24);
      if (o.t >= o.dur) o.dead = true;
    }
    for (const o of O.beams) { if (o.dead) continue; o.t += dt; o.m.material.opacity = Math.max(0, 0.85 * (1 - o.t / o.dur)); if (o.t >= o.dur) o.dead = true; }
    // orbs chase player
    for (const o of O.orbs) {
      if (o.dead) continue; o.ttl -= dt;
      const p = playerLocal(); const dx = p.x - o.x, dz = p.z - o.z, L = Math.hypot(dx, dz) || 0.01;
      o.x += dx / L * o.speed * dt; o.z += dz / L * o.speed * dt; o.m.position.set(o.x, 1.05 + Math.sin(o.ttl * 6) * 0.12, o.z);
      if (L < 0.85) { o.dead = true; hurt(o.dmg); }
      if (o.ttl <= 0) o.dead = true;
    }
    disposeDeadFx();
  }

  /* ---------- phases ---------- */
  function hideHud() { try { O.hud.classList.remove('on'); } catch (e) { } }
  function showPhp(on) { try { const ph = document.getElementById('one-php'); if (ph) ph.style.display = on ? '' : 'none'; } catch (e) { } }
  function showHud() { try { O.hud.classList.add('on'); } catch (e) { } }
  function resetArenaState() {
    clearAtkFx(); disposeDeadFx();
    O.atk = null; O.atkCd = 0.6; O.atkDeck = []; O.orbs.length = 0; O.beams.length = 0; O.markers.length = 0;
    O.hp = O.maxHp || 300; O.fail = false; O.cannonCharge = 0; O.cannonFired = false; O.stunT = 0; O.shipT = 0; O.shipBusy = 0; O.shipMissile = 0;
    try { O.failEl.classList.remove('on'); } catch (e) { }
    try { O.colorTextEl.classList.remove('on'); } catch (e) { }
    try { O.cannonBtn.classList.remove('on'); } catch (e) { }
  }
  function enterArenaEnv() {
    if (!O.saved) { try { O.saved = { bg: scene.background, fog: scene.fog, far: camera.far, worldVis: worldRoot.visible, cut: (W.__cutscene && W.__cutscene.active), pos: { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch } }; } catch (e) { O.saved = null; } }
    try {
      if (W.__voidCleanup) W.__voidCleanup(false);
      worldRoot.visible = false;
      if (O.space) O.space.visible = false;
      scene.background = new THREE.Color(0x020204); scene.fog = null; camera.far = 600; camera.updateProjectionMatrix();
      document.body.classList.add('theone-active');
      if (W.__cutscene) W.__cutscene.active = true;
      if (O.blackEl) { O.blackEl.style.transition = 'none'; O.blackEl.classList.add('on'); }
    } catch (e) { }
  }
  function beginIntro() {
    ensureDom(); setupArena(); buildBossJazzy();
    O.active = true; O.phase = 1; O.mode = 'intro'; O.phaseT = 0; O.introT = 0; O.maxHp = 300; O.hp = 300; O.bossHp = 0; O.blaster = false; O.cannon = false; O.cannon = false; O.cannonPressing = false;
    enterArenaEnv();
    try {
      O.arena.visible = true; O.boss.visible = true; O.boss.position.set(AX, 0, AZ - 7); O.bossPos = { x: 0, z: -7 }; O.boss.rotation.set(0, 0, 0);
      if (O.blasterPickup) O.blasterPickup.visible = false; if (O.spawnCrack) O.spawnCrack.scale.setScalar(0.01);
      player.x = AX + 0; player.z = AZ + 8; player.y = 0; player.yaw = 0; player.pitch = -0.02; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true; yVis = 0;
      if (typeof viewG !== 'undefined' && viewG) viewG.visible = false;
      if (O.blasterVm) O.blasterVm.visible = false; if (O.fist) O.fist.visible = false;
    } catch (e) { }
    hideHud(); setCap('', ''); musicStart('tense');
    try { if (O.failEl) O.failEl.classList.remove('on'); } catch (e) { }
    try { if (W.__cutscene) W.__cutscene.active = true; } catch (e) { }
    try { document.body.classList.add('theone-active'); } catch (e) { }
    if (O.blackEl) { O.blackEl.style.transition = 'none'; O.blackEl.classList.add('on'); requestAnimationFrame(() => { try { O.blackEl.style.transition = 'opacity 1.4s ease'; O.blackEl.classList.remove('on'); } catch (e) { } }); }
    return true;
  }
  function startPhase1() {
    O.phase = 1; O.mode = 'fight'; O.phaseT = 0; O.surviveT = 0; O.maxHp = 300; O.hp = 300; O.blaster = false; O.cannon = false; O.cannonPressing = false;
    resetArenaState();
    O.arena.visible = true; if (O.space) O.space.visible = false;
    O.boss.visible = true; O.boss.position.set(AX, 0, AZ - 7); O.bossPos = { x: 0, z: -7 };
    try { player.x = AX; player.z = AZ + 8; player.y = 0; player.yaw = 0; player.pitch = -0.02; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true; yVis = 0; if (typeof viewG !== 'undefined' && viewG) viewG.visible = false; } catch (e) { }
    try { if (O.blasterVm) O.blasterVm.visible = false; if (O.fist) O.fist.visible = false; } catch (e) { }
    if (O.blasterPickup) O.blasterPickup.visible = false; if (O.spawnCrack) O.spawnCrack.scale.setScalar(0.01);
    if (O.blackEl) { O.blackEl.style.transition = 'opacity .9s ease'; O.blackEl.classList.remove('on'); }
    showHud(); showPhp(true); musicStart('tense'); setHud();
    banner('???', 'PHASE 1 · SURVIVE', 1600);
    return true;
  }
  function transitionToPhase2() {
    O.mode = 'trans'; O.phaseT = 0; O.blaster = true; clearAtkFx(); setCap('', '');
    try { O.boss.visible = true; } catch (e) { }
    sfx2('boom'); flash('#fff', 0.85, 600);
    // giant white eye beam hits floor, crack opens and A-TECH BLASTER rises
    if (O.spawnCrack) O.spawnCrack.scale.setScalar(1.0);
    addMark(0, -2.6, 2.4, 0.9, 0xffffff);
  }
  function startPhase2() {
    O.phase = 2; O.mode = 'fight'; O.phaseT = 0; O.bossMax = 760; O.bossHp = 760; O.maxHp = 300; O.hp = 300; O.blaster = true; O.cannon = false; O.cannonPressing = false;
    resetArenaState(); O.fail = false; O.hp = 300;
    O.arena.visible = true; if (O.space) O.space.visible = false; O.boss.visible = true;
    O.bossPos = { x: 0, z: -7 }; O.boss.position.set(AX, 0, AZ - 7);
    try { if (O.spawnCrack) O.spawnCrack.scale.setScalar(1); if (O.blasterPickup) O.blasterPickup.visible = false; if (typeof viewG !== 'undefined' && viewG) viewG.visible = false; } catch (e) { }
    try { const bv = ensureBlasterViewModel(); if (bv) bv.visible = true; if (O.fist) O.fist.visible = false; } catch (e) { }
    showHud(); showPhp(true); musicStart('duel'); setHud(); banner('A-TECH BLASTER', 'PHASE 2 · BREAK HIM', 1300);
    return true;
  }
  function endPhase2() {
    if (O.mode !== 'fight') return;
    O.mode = 'p2end'; O.phaseT = 0; clearAtkFx(); setCap('', '');
    try { if (O.blasterVm) O.blasterVm.visible = false; } catch (e) { }
    sfx2('boom'); flash('#fff', 1, 900);
    musicStart('sad');
    try { if (O.bossAura) O.bossAura.material.opacity = 0.35; } catch (e) { }
    try { if (O.boss.children[0]) O.boss.children[0].traverse(o => { if (o.isMesh && o.material && o.material.color) { try { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0xffffff); o.material.emissiveIntensity = 1.8; o.material.color.setHex(0xffffff); } catch (e) { } } }); } catch (e) { }
  }
  function startCredits() {
    O.mode = 'credits'; O.phaseT = 0; hideHud(); setCap('', '');
    try {
      if (O.arena) O.arena.visible = false; if (O.space) O.space.visible = false;
      scene.background = new THREE.Color(0x000000);
      const cr = O.creditsEl; if (!cr) return;
      const lines = [
        ['h', 'THE ROOM'], ['l', 'A COMPLETELY ACCURATE SIMULATION OF REALITY'],
        ['h', 'STARRING'], ['l', 'YOU'], ['l', 'JAZZY'], ['l', 'THE LOAN SHARK'], ['l', 'THE ALIENS'], ['l', 'THE CHAMPION'],
        ['h', 'CREATED BY'], ['l', 'PXT1'], ['h', 'SPECIAL THANKS'], ['l', 'EVERY PLAYER STILL INSIDE THE ROOM'],
        ['h', 'REALITY.ENGINE'], ['l', 'THANK YOU FOR PLAYING'], ['l', 'NOW GO OUTSIDE AND TOUCH GRASS'], ['l', '...']
      ];
      const inner = cr.querySelector('.cr-inner'); inner.innerHTML = '';
      for (const [k, t] of lines) { const d = document.createElement('div'); d.className = k === 'h' ? 'cr-h' : 'cr-l'; d.textContent = t; inner.appendChild(d); }
      cr.classList.remove('glitch', 'crack'); cr.classList.add('on'); O.creditsInner = inner; O.creditsLines = inner.children.length;
      inner.style.transform = 'translateY(0)';
    } catch (e) { }
  }
  function startPhase3() {
    O.phase = 3; O.mode = 'fight'; O.phaseT = 0; O.bossMax = 2400; O.bossHp = 2400; O.maxHp = 200; O.hp = 200; O.blaster = true; O.cannon = false; O.cannonPressing = false; O.cannonCharge = 0; O.cannonFired = false; O.stunT = 0; O.shipT = 8 + Math.random() * 5; O.shipBusy = 0; O.shipMissile = 0;
    resetArenaState(); O.maxHp = 200; O.hp = 200; // resetArenaState sets hp maxHp; set maxHp first ideally
    O.hp = 200; O.maxHp = 200;
    O.arena.visible = false; const G = setupSpace(); G.visible = true;
    try {
      if (O.creditsEl) O.creditsEl.classList.remove('on', 'glitch', 'crack'); if (O.creditExplode) O.creditExplode.style.opacity = '0';
      scene.background = new THREE.Color(0x01020a); scene.fog = null; camera.far = 1600; camera.updateProjectionMatrix();
      if (O.blackEl) { O.blackEl.style.transition = 'opacity 1.2s ease'; O.blackEl.classList.remove('on'); }
      O.flight = { x: 0, y: 0, z: 12, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0 };
      try { player.yaw = 0; player.pitch = 0; } catch (e) { }
      if (O.bossOne) { O.bossOne.visible = true; O.bossOne.position.set(0, 1, -24); O.bossOne.scale.setScalar(1); O.oneDead = false; O.oneVanish = 0; }
      O.bossPos3 = { x: 0, y: 1, z: -24 };
      if (O.failEl) O.failEl.classList.remove('on');
      if (O.blasterVm) O.blasterVm.visible = true; if (O.fist) O.fist.visible = false;
      if (typeof viewG !== 'undefined' && viewG) viewG.visible = false;
    } catch (e) { }
    showHud(); showPhp(true); musicStart('one'); setHud();
    banner('THE ONE', 'PHASE 3 · THE REAL BATTLE BEGINS NOW', 2200);
    setTimeout(() => { try { banner('WARNING', 'REALITY.ENGINE ANNOUNCEMENT: WATCH OUT, THE REAL BATTLE BEGINS NOW!!!', 3000); } catch (e) { } }, 900);
    return true;
  }
  function unlockCannon() {
    if (O.cannon) return;
    O.cannon = true; O.cannonCharge = 0; O.cannonFired = false;
    try { O.colorTextEl.querySelector('.oct').textContent = 'NOW IS THE TIME!! WE REWROTE YOUR CODE, END HIM!!!'; O.colorTextEl.classList.add('on'); } catch (e) { }
    try { O.cannonBtn.classList.add('on'); } catch (e) { }
    try { const f = ensureFist(); if (f) f.visible = true; } catch (e) { }
    flash('#fff', 0.45, 500); banner('COSMIC CANNON', 'UNLOCKED', 1800);
    try { if (typeof W.__meta !== 'undefined') { } } catch (e) { }
  }
  function fireCosmicCannon() {
    if (!O.cannon || O.cannonFired) return;
    O.cannonFired = true; O.cannonCharge = 1.4; O.cannonPressing = false; O.mode = 'cannon';
    try { if (O.cannonBtn) O.cannonBtn.classList.remove('on'); if (O.colorTextEl) O.colorTextEl.classList.remove('on'); } catch (e) { }
    sfx2('cannonFire'); flash('#fff', 1, 900);
    // giant rainbow fist projectile
    try {
      const G = O.space; const g = new THREE.Group();
      const em = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 1), em); g.add(core);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(3.4, 18, 12), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); g.add(glow);
      g.position.set(SX + O.flight.x, O.flight.y, SZ + O.flight.z - 2.5);
      G.add(g); O.cannonObj = g; O.cannonCore = core; O.cannonGlow = glow;
    } catch (e) { }
  }
  function phase3Kill() {
    if (O.mode !== 'cannon') return;
    O.mode = 'p3cut'; O.phaseT = 0;
    sfx2('hugeBoom'); flash('#fff', 1, 1400);
    try {
      // obliterate multiple planets in the path + The One
      for (const p of O.planets) { if (!p.alive) continue; const d = p.g.position.distanceTo(new THREE.Vector3(O.flight.x, O.flight.y, O.flight.z - 6)); if (d < 46 || Math.random() < 0.5) { p.alive = false; explodeAt(p.g.position.x, p.g.position.y, p.g.position.z, p.r * 1.4); try { p.g.visible = false; } catch (e) { } } }
      if (O.bossOne) explodeAt(O.bossOne.position.x, O.bossOne.position.y, O.bossOne.position.z, 7);
      O.oneDead = true; O.oneVanishT = 0;
      if (O.cannonObj) { try { O.space.remove(O.cannonObj); } catch (e) { } O.cannonObj = null; }
      if (O.fist) O.fist.visible = false;
    } catch (e) { }
    musicStart('sad');
    hideHud();
  }
  const EXPLOSIONS = [];
  function explodeAt(x, y, z, size) {
    try {
      const G = O.space || scene; const g = new THREE.Group(); g.position.set(x, y, z);
      const m = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.95 }); const core = new THREE.Mesh(new THREE.SphereGeometry(size * 0.45, 18, 12), m); g.add(core);
      const m2 = new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }); const shell = new THREE.Mesh(new THREE.SphereGeometry(size * 0.95, 18, 12), m2); g.add(shell);
      G.add(g); EXPLOSIONS.push({ g, core, shell, t: 0, dur: 1.2, size });
    } catch (e) { }
  }

  /* ---------- player shooting ---------- */
  function shootBlaster() {
    if (O.phase !== 2 || !O.blaster || O.mode !== 'fight' || O.fireCd > 0) return;
    O.fireCd = 0.17; sfx2('beam');
    // aim ray: center of screen forward
    try {
      const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
      const origin = camera.position.clone();
      // hit test boss (sphere approx around boss chest)
      const bp = new THREE.Vector3(O.bossPos.x + AX, 1.6, O.bossPos.z + AZ);
      const to = bp.clone().sub(origin), distTo = to.length(); to.normalize();
      const dot = dir.dot(to);
      let hit = false;
      if (dot > 0.94 && distTo < 30) { hit = true; }
      else if (dot > 0.90) { // forgiving aim assist cone
        const jitter = (0.94 - dot) * 260;
        if (Math.random() < Math.max(0.12, 0.7 - jitter)) hit = true;
      }
      // tracer
      const end = hit ? bp.clone() : origin.clone().add(dir.clone().multiplyScalar(24));
      addTracer(origin, end, hit ? 0xffffff : 0xbfe8ff);
      if (hit && O.mode === 'fight') {
        hitBoss(30); sfx2('bossHit'); dmgNum(String(30), '');
        try { if (typeof spawnHitFx === 'function') spawnHitFx({ x: bp.x, y: 1.8, z: bp.z }, { x: -to.x, z: -to.z }, { heavy: false, blocked: false, weapon: 'blaster' }); } catch (e) { }
      }
    } catch (e) { }
  }
  function shootSpaceBlaster() {
    if (O.phase !== 3 || O.mode !== 'fight' || O.fireCd > 0) return;
    O.fireCd = 0.14; sfx2('beam');
    try {
      const fwd = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(player.pitch || 0, player.yaw || 0, 0, 'YXZ'));
      const origin = new THREE.Vector3(SX + O.flight.x, O.flight.y, SZ + O.flight.z);
      const bp = new THREE.Vector3(SX + O.bossPos3.x, O.bossPos3.y + 1.2, SZ + O.bossPos3.z);
      const to = bp.clone().sub(origin); const dist = to.length(); to.normalize();
      const dot = fwd.dot(to);
      let hit = false;
      if (O.bossOne && O.bossOne.visible && dot > (dist < 30 ? 0.965 : 0.985)) hit = true;
      const end = hit ? bp.clone() : origin.clone().add(fwd.clone().multiplyScalar(120));
      // tracer in world space (added to O.space)
      try {
        const len = Math.min(120, origin.distanceTo(end)); const tm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, len, 6), new THREE.MeshBasicMaterial({ color: hit ? 0xffffff : 0xaee4ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        tm.position.copy(origin.clone().add(end).multiplyScalar(0.5)); tm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(origin).normalize());
        O.space.add(tm); setTimeout(() => { try { O.space.remove(tm); tm.geometry.dispose(); tm.material.dispose(); } catch (e) { } }, 90);
      } catch (e) { }
      if (hit && O.mode === 'fight') {
        const crit = O.stunT > 0; const dmg = crit ? 58 : 30;
        hitBoss(dmg); sfx2('bossHit'); dmgNum(String(dmg) + (crit ? '!' : ''), '');
      }
    } catch (e) { }
  }
  function addTracer(a, b, color) {
    try {
      const G = (O.phase === 3 && O.space) ? O.space : O.arena; if (!G) return;
      // convert world->group local
      const origin = (O.phase === 3 && O.space) ? O.space.position : O.arena.position;
      const p1 = a.clone().sub(origin), p2 = b.clone().sub(origin);
      const len = p1.distanceTo(p2); if (len < 0.1) return;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len, 6), new THREE.MeshBasicMaterial({ color: color || 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      m.position.copy(p1.clone().add(p2).multiplyScalar(0.5)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize()); G.add(m);
      setTimeout(() => { try { G.remove(m); m.geometry.dispose(); m.material.dispose(); } catch (e) { } }, 80);
    } catch (e) { }
  }

  /* ---------- phase 3 ticks ---------- */
  function tickPhase3(dt) {
    // flight controls (WASD + Space up / C down / Shift boost) + mouse look from player.yaw/pitch
    try {
      const f = O.flight, k = keys || {};
      let yaw = player.yaw || 0, pitch = player.pitch || 0;
      // clamp pitch
      pitch = Math.max(-1.38, Math.min(1.38, pitch)); player.pitch = pitch;
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const fwdX = -Math.sin(yaw) * cp, fwdY = sp, fwdZ = -Math.cos(yaw) * cp;
      const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
      let ax = 0, ay = 0, az = 0;
      if (k.KeyW || k.ArrowUp) { ax += fwdX; ay += fwdY; az += fwdZ; }
      if (k.KeyS || k.ArrowDown) { ax -= fwdX; ay -= fwdY; az -= fwdZ; }
      if (k.KeyD || k.ArrowRight) { ax += rightX; az += rightZ; }
      if (k.KeyA || k.ArrowLeft) { ax -= rightX; az -= rightZ; }
      if (k.Space) ay += 1;
      if (k.KeyC || k.ControlLeft || k.ControlRight) ay -= 1;
      const L = Math.hypot(ax, ay, az) || 1; const spd = (k.ShiftLeft || k.ShiftRight ? 42 : 22);
      if (Math.hypot(ax, ay, az) > 0.01) { ax = ax / L * spd; ay = ay / L * spd; az = az / L * spd; }
      f.vx += (ax - f.vx) * Math.min(1, dt * 5.2); f.vy += (ay - f.vy) * Math.min(1, dt * 5.2); f.vz += (az - f.vz) * Math.min(1, dt * 5.2);
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      // arena bounds: keep within radius 70 around center
      const rr = Math.hypot(f.x, f.y, f.z); if (rr > 75) { f.x *= 75 / rr; f.y *= 75 / rr; f.z *= 75 / rr; }
      f.y = Math.max(-28, Math.min(28, f.y));
      // freeze base player position away from stage so base physics doesn't interfere
      try { player.x = AX; player.z = AZ + 8; player.y = 0; player.vx = 0; player.vz = 0; player.vy = 0; } catch (e) { }
      // camera
      try {
        camera.position.set(SX + f.x, f.y, SZ + f.z);
        camera.rotation.set(pitch, yaw, Math.sin(totalT * 1.3) * 0.015 + (f.vx * 0.004), 'YXZ');
        if (camera.fov !== 82) { camera.fov = 82; camera.updateProjectionMatrix(); }
      } catch (e) { }
      if (O.blasterVm) { try { O.blasterVm.visible = (O.mode === 'fight' || O.mode === 'cannon') && !O.cannon; } catch (e) { } }
    } catch (e) { }
    // The One movement/AI
    if (!O.oneDead && O.bossOne) {
      const t = O.phaseT;
      if (O.stunT > 0) {
        O.stunT = Math.max(0, O.stunT - dt);
        O.bossOne.rotation.z = Math.sin(totalT * 30) * 0.04;
      } else {
        // orbit around player at distance with vertical bob; occasional reposition
        const f = O.flight; const ang = t * 0.36 + 0.5; const rad = 22 + Math.sin(t * 0.5) * 5; const tx = f.x + Math.sin(ang) * rad, ty = 3 + Math.sin(t * 0.8) * 5, tz = f.z - Math.cos(ang) * rad;
        O.bossPos3.x += (tx - O.bossPos3.x) * Math.min(1, dt * 1.4); O.bossPos3.y += (ty - O.bossPos3.y) * Math.min(1, dt * 1.4); O.bossPos3.z += (tz - O.bossPos3.z) * Math.min(1, dt * 1.4);
        O.bossOne.position.set(O.bossPos3.x, O.bossPos3.y, O.bossPos3.z);
        try { O.bossOne.lookAt(SX + f.x, f.y + 0.5, SZ + f.z); O.bossOne.rotateY(Math.PI); } catch (e) { }
        O.bossOne.rotation.z += Math.sin(t * 3) * 0.03;
      }
      if (O.oneAura) O.oneAura.material.opacity = 0.06 + 0.03 * Math.sin(t * 4);
      // attack director (every ~2.2-3.2s)
      if (O.mode === 'fight' && O.stunT <= 0) {
        O.p3AtkCd = (O.p3AtkCd == null ? 1.6 : O.p3AtkCd) - dt;
        if (O.p3AtkCd <= 0) { O.p3AtkCd = Math.max(1.45, 2.9 - O.phaseT * 0.006) + Math.random() * 0.5; p3Attack(); }
      }
      // alien mothership flyby every 15-20s
      if (O.mode === 'fight') {
        if (O.shipBusy > 0) {
          O.shipBusy -= dt; const u = 1 - O.shipBusy / 2.6;
          if (O.fighter) { O.fighter.visible = true; O.fighter.position.set(SX + 0, 0, 0); const f = O.flight; const bx = O.bossPos3.x - f.x, bz = O.bossPos3.z - f.z; const L = Math.hypot(bx, bz) || 1; const nx = bx / L, nz = bz / L; const px = f.x - nz * 34 + (-nz) * 0, pz = f.z + nx * 34; const sx = f.x + nx * (40 - u * 80) + (-nz) * 24, sy = 12 - u * 8, sz = f.z + nz * (40 - u * 80) + nx * 24; O.fighter.position.set(sx, sy, sz); O.fighter.lookAt(f.x, 0, f.z); }
          if (O.shipMissile > 0) {
            O.shipMissile -= dt; const ms = O.shipMissileObj; if (ms) { const bx = O.bossPos3.x - ms.x, by = O.bossPos3.y - ms.y, bz = O.bossPos3.z - ms.z, L = Math.hypot(bx, by, bz) || 1, sp = 46; ms.x += bx / L * sp * dt; ms.y += by / L * sp * dt; ms.z += bz / L * sp * dt; ms.m.position.set(ms.x, ms.y, ms.z); if (L < 4.5) { O.shipMissile = 0; try { O.space.remove(ms.m); } catch (e) { } O.stunT = 4.0; sfx2('stun'); banner('DIRECT HIT', 'THE ONE STUNNED · 4s', 1400); flash('#cfeeff', 0.5, 350); } }
          }
          if (O.shipBusy <= 0) { if (O.fighter) O.fighter.visible = false; }
        } else {
          O.shipT -= dt;
          if (O.shipT <= 0) { O.shipT = 15 + Math.random() * 5; O.shipBusy = 2.6; O.shipMissile = 0.9; sfx2('alienMissile'); const f = O.flight; const bx = O.bossPos3.x - f.x, bz = O.bossPos3.z - f.z, L = Math.hypot(bx, bz) || 1; const nx = bx / L, nz = bz / L; const sx = f.x - nx * 18 - nz * 28, sy = 10, sz = f.z - nz * 18 + nx * 28; const mg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x9fe0ff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); mg.scale.set(3.2, 3.2, 1); const mm = new THREE.Mesh(new THREE.SphereGeometry(0.65, 12, 8), new THREE.MeshBasicMaterial({ color: 0xcfeeff, toneMapped: false })); mm.add(mg); mm.position.set(sx, sy, sz); O.space.add(mm); O.shipMissileObj = { m: mm, x: sx, y: sy, z: sz }; }
        }
      }
    } else if (O.oneDead && O.bossOne) {
      // The One falls into the abyss during cutscene
      O.oneVanishT = (O.oneVanishT || 0) + dt;
      O.bossOne.position.y -= dt * 3.4; O.bossOne.rotation.x += dt * 0.9; O.bossOne.rotation.z += dt * 0.6;
      if (O.oneVanishT > 2.4 && !O.oneBoomDone) { O.oneBoomDone = true; explodeAt(O.bossOne.position.x, O.bossOne.position.y, O.bossOne.position.z, 9); sfx2('hugeBoom'); flash('#fff', 1, 800); O.bossOne.visible = false; }
      if (O.oneVanishT > 4.0 && !O.p4Ready) { O.p4Ready = true; startChoiceStage(); }
    }
    // cosmic cannon charge/fire
    if (O.cannon && O.mode === 'fight') {
      const pressing = O.cannonPressing || !!(keys && keys.KeyF) || !!O.cannonHeld;
      const f = ensureFist(); if (f) { try { f.visible = true; O.rainbow += dt * 9; const hue = (O.rainbow % 6.28) / 6.28; const col = new THREE.Color().setHSL(hue, 1, 0.62); f.userData.mat.color.copy(col); f.userData.glow.material.color.copy(col); f.userData.glow.material.opacity = 0.3 + 0.25 * Math.sin(O.rainbow * 3); const ck = Math.min(1, O.cannonCharge / 1.4); f.position.set(0.0, -0.02 + Math.sin(O.rainbow * 2) * 0.004, -0.12 - ck * 0.18); f.scale.setScalar(0.8 + ck * 0.9); } catch (e) { } }
      if (pressing) {
        if (O.cannonCharge <= 0) sfx2('charge');
        O.cannonCharge += dt;
        if (O.cannonCharge >= 1.4) fireCosmicCannon();
      } else if (O.cannonCharge > 0 && O.cannonCharge < 1.4) { /* keep charge? slowly bleed */ }
    }
    if (O.mode === 'cannon' && O.cannonObj) {
      const f = O.flight; const g = O.cannonObj; const fwd = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(player.pitch || 0, player.yaw || 0, 0, 'YXZ'));
      const sp = 150 + O.phaseT * 120; g.position.addScaledVector(fwd, sp * dt);
      try { O.cannonCore.rotation.x += dt * 9; O.cannonCore.rotation.y += dt * 7; const hue = (totalT * 2.4) % 1; const col = new THREE.Color().setHSL(hue, 1, 0.65); O.cannonCore.material.color.copy(col); O.cannonGlow.material.color.copy(col); } catch (e) { }
      const bp = new THREE.Vector3(O.bossPos3.x, O.bossPos3.y + 1, O.bossPos3.z);
      if (g.position.distanceTo(bp) < 10 || O.phaseT > 0.9) phase3Kill();
    }
    // explosions
    for (let i = EXPLOSIONS.length - 1; i >= 0; i--) {
      const e = EXPLOSIONS[i]; e.t += dt; const k = Math.min(1, e.t / e.dur);
      try { e.core.scale.setScalar(0.4 + k * 2.4); e.shell.scale.setScalar(0.4 + k * 1.6); e.core.material.opacity = Math.max(0, 1 - k); e.shell.material.opacity = Math.max(0, 0.55 * (1 - k)); if (k >= 1) { (O.space || scene).remove(e.g); EXPLOSIONS.splice(i, 1); } } catch (er) { EXPLOSIONS.splice(i, 1); }
    }
    // keep blaster/flight projectiles / markers? clean
    // phase3 p2 end -> choice handled elsewhere
  }
  function p3Attack() {
    if (!O.bossOne || O.oneDead) return;
    sfx2('tele');
    const f = O.flight, b = O.bossPos3;
    const kinds = ['paw', 'eyeBeams', 'breath', 'missiles', 'planet', 'paw'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    // spawn telegraph / projectiles in space coordinates
    try {
      if (kind === 'planet') {
        const pm = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), new THREE.MeshStandardMaterial({ color: 0x8f7a5a, roughness: 0.85, emissive: 0x2a1d10, emissiveIntensity: 0.5 }));
        pm.position.set(b.x, b.y, b.z); O.space.add(pm);
        const dx = f.x - b.x, dy = f.y - b.y, dz = f.z - b.z, L = Math.hypot(dx, dy, dz) || 1;
        O.projectiles.push({ m: pm, x: b.x, y: b.y, z: b.z, vx: dx / L * 26, vy: dy / L * 26, vz: dz / L * 26, dmg: 24, ttl: 4, r: 1.5, kind: 'planet' });
      } else if (kind === 'missiles') {
        for (let i = 0; i < 4; i++) {
          const mm = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffb070, toneMapped: false }));
          mm.position.set(b.x + (Math.random() - 0.5) * 4, b.y + (Math.random() - 0.5) * 3, b.z + (Math.random() - 0.5) * 4); O.space.add(mm);
          O.missiles.push({ m: mm, x: mm.position.x, y: mm.position.y, z: mm.position.z, speed: 12 + Math.random() * 4, dmg: 16, ttl: 6 });
        }
      } else if (kind === 'paw') {
        // giant paw swipe: telegraph line toward player's current position, then damage if close to swipe path
        const dx = f.x - b.x, dy = f.y - b.y, dz = f.z - b.z, L = Math.hypot(dx, dy, dz) || 1;
        O.p3Swipe = { t: 0, dur: 0.85, hit: false, bx: b.x, by: b.y, bz: b.z, ex: b.x + dx / L * 26, ey: b.y + dy / L * 26, ez: b.z + dz / L * 26 };
        // visual warning line (thin white plane) using simple cylinder
        const cg = new THREE.CylinderGeometry(0.25, 0.25, 26, 8); const wm = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ color: 0xff5a6a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        wm.position.set((b.x + f.x) / 2, (b.y + f.y) / 2, (b.z + f.z) / 2); wm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / L, dy / L, dz / L)); O.space.add(wm); O.p3Swipe.m = wm;
      } else if (kind === 'eyeBeams') {
        O.p3Beams = { t: 0, dur: 1.45, hitT: 0, charge: 0.7, bx: b.x, by: b.y, bz: b.z };
        // eye beam tracers: two cylinders from boss toward player current direction; damage while near beam & not strafing? simpler: targeted at player at cast start, damage if player stays near original position
        const dx = f.x - b.x, dy = f.y - b.y, dz = f.z - b.z, L = Math.hypot(dx, dy, dz) || 1;
        O.p3Beams.dx = dx / L; O.p3Beams.dy = dy / L; O.p3Beams.dz = dz / L; O.p3Beams.len = 90;
        const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 90, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        bm.position.set(b.x + dx / L * 45, b.y + dy / L * 45, b.z + dz / L * 45); bm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / L, dy / L, dz / L)); O.space.add(bm); O.p3Beams.m = bm;
      } else if (kind === 'breath') {
        // big cone sweep: fan of 7 beams from mouth toward player direction; damage in cone after charge
        O.p3Breath = { t: 0, dur: 1.6, hit: false, bx: b.x, by: b.y, bz: b.z };
        const dx = f.x - b.x, dy = f.y - b.y, dz = f.z - b.z, L = Math.hypot(dx, dy, dz) || 1; O.p3Breath.dx = dx / L; O.p3Breath.dy = dy / L; O.p3Breath.dz = dz / L;
        const bg = new THREE.Group(); O.space.add(bg); O.p3Breath.g = bg;
        for (let i = 0; i < 7; i++) { const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.5, 85, 6), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); bg.add(bm); }
      }
    } catch (e) { }
  }
  function tickP3Fx(dt) {
    if (O.phase !== 3) return;
    const f = O.flight, b = O.bossPos3;
    // telegraphed paw swipe
    if (O.p3Swipe) {
      const s = O.p3Swipe; s.t += dt; try { if (s.m) s.m.material.opacity = 0.25 + 0.5 * Math.abs(Math.sin(s.t * 14)); } catch (e) { }
      if (s.t >= s.dur && !s.hit) {
        s.hit = true; sfx2('boom');
        // distance from player to segment (boss->end)
        const dx = s.ex - s.bx, dy = s.ey - s.by, dz = s.ez - s.bz, L2 = dx * dx + dy * dy + dz * dz || 1;
        const u = Math.max(0, Math.min(1, ((f.x - s.bx) * dx + (f.y - s.by) * dy + (f.z - s.bz) * dz) / L2));
        const cx = s.bx + dx * u, cy = s.by + dy * u, cz = s.bz + dz * u;
        if (Math.hypot(f.x - cx, f.y - cy, f.z - cz) < 6.2) hurt(26); else dmgNum('DODGED', '');
        if (s.m) { try { O.space.remove(s.m); } catch (e) { } }
      }
      if (s.t >= s.dur + 0.25) O.p3Swipe = null;
    }
    if (O.p3Beams) {
      const bm = O.p3Beams; bm.t += dt; try { if (bm.m) bm.m.material.opacity = 0.25 + 0.55 * Math.abs(Math.sin(bm.t * 30)); } catch (e) { }
      if (bm.t >= bm.charge && bm.t < bm.charge + 0.55) {
        if (!bm.hitT || bm.t - bm.hitT > 0.35) {
          const dx = f.x - bm.bx, dy = f.y - bm.by, dz = f.z - bm.bz, L = Math.hypot(dx, dy, dz) || 1;
          if ((dx * bm.dx + dy * bm.dy + dz * bm.dz) / L > 0.985) { bm.hitT = bm.t; hurt(17); }
        }
      }
      if (bm.t >= bm.dur + 0.3) { if (bm.m) { try { O.space.remove(bm.m); } catch (e) { } } O.p3Beams = null; }
    }
    if (O.p3Breath) {
      const br = O.p3Breath; br.t += dt;
      if (br.g) { try { br.g.position.set(br.bx + br.dx * 42, br.by + br.dy * 42, br.bz + br.dz * 42); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(br.dx, br.dy, br.dz)); br.g.quaternion.copy(q); const n = br.g.children.length; for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.085; const sp = Math.sin(a), cp = Math.cos(a); br.g.children[i].rotation.set(-a, 0, 0); br.g.children[i].material.opacity = br.t > 0.7 ? 0.35 + 0.2 * Math.sin(br.t * 22 + i) : 0.12; } } catch (e) { } }
      if (br.t >= 0.7 && !br.hit) {
        // check player in cone
        const dx = f.x - br.bx, dy = f.y - br.by, dz = f.z - br.bz, L = Math.hypot(dx, dy, dz) || 1;
        if ((dx * br.dx + dy * br.dy + dz * br.dz) / L > 0.955 && L < 95) { br.hit = true; hurt(24); } else if (br.t > 1.0) br.hit = true;
      }
      if (br.t >= br.dur + 0.2) { if (br.g) { try { O.space.remove(br.g); } catch (e) { } } O.p3Breath = null; }
    }
    // player projectiles/missiles home or move
    for (let i = O.projectiles.length - 1; i >= 0; i--) {
      const p = O.projectiles[i]; if (p.dead) continue; p.ttl -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; try { p.m.position.set(p.x, p.y, p.z); p.m.rotation.y += dt * 3; } catch (e) { }
      if (Math.hypot(p.x - f.x, p.y - f.y, p.z - f.z) < p.r + 1.1) { p.dead = true; hurt(p.dmg); try { O.space.remove(p.m); } catch (e) { } }
      if (p.ttl <= 0) { p.dead = true; try { O.space.remove(p.m); } catch (e) { } }
    }
    for (let i = O.missiles.length - 1; i >= 0; i--) {
      const m = O.missiles[i]; if (m.dead) continue; m.ttl -= dt;
      const dx = f.x - m.x, dy = f.y - m.y, dz = f.z - m.z, L = Math.hypot(dx, dy, dz) || 1;
      m.x += dx / L * m.speed * dt; m.y += dy / L * m.speed * dt; m.z += dz / L * m.speed * dt; try { m.m.position.set(m.x, m.y, m.z); } catch (e) { }
      if (L < 1.7) { m.dead = true; hurt(m.dmg); try { O.space.remove(m.m); } catch (e) { } }
      else if (m.ttl <= 0) { m.dead = true; try { O.space.remove(m.m); } catch (e) { } }
    }
  }

  /* ---------- phase 4: terminal/cable + tiny pleading Jazzy + 3 choices ---------- */
  function startChoiceStage() {
    O.mode = 'p4'; O.phase = 4; O.phaseT = 0; O.choiceIdx = -1; O.choiceMade = false; O.bossHp = 0; setHud();
    try {
      if (O.space) { try { for (const p of O.planets) { p.g.visible = false; } } catch (e) { } }
      if (O.fist) O.fist.visible = false; if (O.blasterVm) O.blasterVm.visible = false;
      // bring terminal + cable in front of player & small Jazzy
      O.p4 = { on: true, t: 0, cap: 0, tiny: null, term: null, choices: null };
      // freeze camera at current space view (player cannot move; O.mode p4 stops flight tick? tickPhase3 only called in fight/cannon; we'll still position camera in main tick using flight)
      // terminal mesh reuse? build simple terminal + glowing cable in front
      const G = O.space; const tg = new THREE.Group(); const fx = O.flight.x, fy = O.flight.y, fz = O.flight.z;
      // place 4.5m in front of camera along forward
      const fwd = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(player.pitch || 0, player.yaw || 0, 0, 'YXZ'));
      const px = fx + fwd.x * 4.2, py = fy + fwd.y * 4.2 - 1.2, pz = fz + fwd.z * 4.2;
      const metal = new THREE.MeshStandardMaterial({ color: 0x30343e, roughness: 0.42, metalness: 0.72 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.8, 0.18, 18), metal); base.position.set(px, py - 0.6, pz); tg.add(base);
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.95, 0.45), metal); col.position.set(px, py, pz); tg.add(col);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.6), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, toneMapped: false })); scr.position.set(px - fwd.x * 0.24, py + 0.30, pz - fwd.z * 0.24); scr.rotation.y = Math.atan2(-fwd.x, -fwd.z); tg.add(scr);
      // cable loop
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(px - 0.2, py, pz + 0.25), new THREE.Vector3(px - 0.45, py - 0.5, pz - 0.2), new THREE.Vector3(px - 0.05, py - 0.95, pz - 0.3), new THREE.Vector3(px + 0.5, py - 0.9, pz + 0.2), new THREE.Vector3(px + 0.25, py - 0.96, pz + 0.55)]);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.04, 8, false), new THREE.MeshStandardMaterial({ color: 0xf2fbff, emissive: 0xd0ecff, emissiveIntensity: 2.6, roughness: 0.25 })); tg.add(tube);
      G.add(tg); O.p4.term = tg;
      // tiny normal Jazzy pleading (position beside terminal)
      try { showPhp(false); } catch (e) { }
      let tiny = null; try { if (typeof chBuildJazzyNPC === 'function' && typeof chJazzyReady === 'function' && chJazzyReady()) tiny = chBuildJazzyNPC({ scale: 1.0, name: 'PleadingJazzy', cast: false }); } catch (e) { }
      const jg = new THREE.Group(); if (tiny && tiny.root) jg.add(tiny.root); else { const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 0.6, 6, 10), new THREE.MeshStandardMaterial({ color: 0x4b1f0d, roughness: 0.85 })); jg.add(b); }
      jg.position.set(px + 1.35 - fwd.z * 0.45, py - 0.52, pz - 0.45 + fwd.x * 0.45); jg.lookAt(fx, fy, fz); jg.scale.setScalar(1.15);
      G.add(jg); O.p4.tiny = jg; O.p4.tinyNpc = tiny;
      // choices DOM
      const wrap = document.createElement('div'); wrap.id = 'one-choices';
      wrap.innerHTML = '<div class="oc-title">WHAT WILL YOU DO?</div><button class="choice" data-c="unplug"><b>UNPLUG THE CABLE</b><span>End the simulation for good. There is no coming back.</span></button><button class="choice" data-c="antivirus"><b>INSTALL THE ANTIVIRUS</b><span>Rewind everything. Wake up clean. Keep only a white star.</span></button><button class="choice" data-c="letbe"><b>LET THINGS BE</b><span>Leave the cable in. Live in the artifacted world.</span></button>';
      document.body.appendChild(wrap); O.p4.choices = wrap;
      const cst = document.createElement('style'); cst.id = 'one-choices-style';
      cst.textContent = '#one-choices{position:fixed;left:50%;bottom:6%;transform:translateX(-50%);z-index:93;display:none;width:min(94vw,1040px);text-align:center;font-family:"Segoe UI",Arial,sans-serif}' +
        '#one-choices.on{display:block}' +
        '#one-choices .oc-title{font:900 12px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.38em;color:#eaf2ff;margin-bottom:10px;text-shadow:0 2px 8px #000}' +
        '#one-choices button.choice{display:inline-block;vertical-align:top;width:min(30%,300px);margin:0 1%;padding:12px 14px;border:1.5px solid rgba(255,255,255,.75);border-radius:5px;background:rgba(6,8,14,.86);color:#fff;cursor:pointer;text-align:center;box-shadow:0 0 18px rgba(180,220,255,.16),0 10px 28px rgba(0,0,0,.65);transition:transform .12s,border-color .12s,background .12s}' +
        '#one-choices button.choice:hover{transform:translateY(-3px);border-color:#fff;background:rgba(24,30,44,.94)}' +
        '#one-choices button.choice b{display:block;font:900 13px/1.2 "Segoe UI",Arial,sans-serif;letter-spacing:.16em;margin-bottom:6px}' +
        '#one-choices button.choice span{display:block;font:600 10px/1.4 "Segoe UI",Arial,sans-serif;letter-spacing:.06em;color:#b9c6d8}' +
        '@media(max-width:640px){#one-choices button.choice{width:92%;margin:4px 0}}';
      (document.head || document.documentElement).appendChild(cst);
      wrap.addEventListener('click', (e) => { const b = e.target && e.target.closest ? e.target.closest('button[data-c]') : null; if (!b) return; try { e.preventDefault(); e.stopPropagation(); } catch (er) { } makeChoice(b.dataset.c); });
      wrap.addEventListener('pointerdown', (e) => { if (e.target && e.target.closest && e.target.closest('button[data-c]')) { try { e.stopPropagation(); } catch (er) { } } });
      // aim the camera at the terminal / tiny Jazzy so they are centred in frame
      try { const dxA = px - fx, dyA = (py + 0.10) - fy, dzA = pz - fz, hA = Math.hypot(dxA, dzA) || 1; player.yaw = Math.atan2(-dxA, -dzA); player.pitch = Math.max(-0.9, Math.min(0.9, Math.atan2(dyA, hA))); } catch (e) { }
      // sequence captions
      O.p4.seq = [
        [0.2, 'ALIEN', 'Now install the antivirus disc and everything goes back to normal.'],
        [3.2, '???', 'WAIT!'],
        [4.6, 'JAZZY', 'Please... please don\'t. Don\'t unplug it. And don\'t install that antivirus either.'],
        [8.8, 'JAZZY', 'If you unplug it, I\'m gone. If you run that disc, I go back to being a good boy who doesn\'t even know he\'s alive. I don\'t want to die... and I don\'t want to stop being me.'],
        [14.6, 'JAZZY', 'You were my favorite part of being real. Whatever you choose... I\'m glad it was you.'],
        [19.2, '', ''],
      ];
      showHud(); setHud(); setCap('', '');
    } catch (e) { console.warn('[p4]', e); }
  }
  function tickP4(dt) {
    const p = O.p4; if (!p || !p.on) return;
    p.t += dt;
    try {
      const camPos = new THREE.Vector3(SX + O.flight.x, O.flight.y, SZ + O.flight.z);
      camera.position.copy(camPos); camera.rotation.set(player.pitch || 0, player.yaw || 0, 0, 'YXZ'); if (camera.fov !== 72) { camera.fov = 72; camera.updateProjectionMatrix(); }
      try { player.x = AX; player.z = AZ + 8; player.vx = 0; player.vz = 0; player.y = 0; } catch (e) { }
      for (const k in keys) keys[k] = false;
    } catch (e) { }
    const seq = p.seq || [];
    if (!p.doneSeq) {
      let cur = null;
      for (const s of seq) { if (p.t >= s[0]) cur = s; }
      if (cur) { if (p.curLine !== cur) { p.curLine = cur; if (cur[1]) { setCap(cur[1], cur[2]); if (typeof voiceBlip === 'function') { } } else setCap('', ''); } }
      if (p.t >= (seq[seq.length - 1] || [19.2])[0] + 0.4) { p.doneSeq = true; setCap('', ''); try { if (p.choices) p.choices.classList.add('on'); } catch (e) { } try { if (O.objEl) O.objEl.textContent = 'CHOOSE'; } catch (e) { } }
    }
    try { if (p.tiny) { p.tiny.rotation.z = Math.sin(p.t * 2.2) * 0.015; p.tiny.position.y += Math.sin(p.t * 3.1) * 0.0008; } } catch (e) { }
  }
  function makeChoice(choice) {
    if (O.choiceMade) return;
    O.choiceMade = true; O.choice = choice;
    try { if (O.p4 && O.p4.choices) O.p4.choices.classList.remove('on'); } catch (e) { }
    if (typeof W.__theOneChoice === 'function') { try { W.__theOneChoice(choice); } catch (e) { console.warn('[choice]', e); } }
  }

  /* ---------- input hooks ---------- */
  try {
    const prevAttack = (typeof triggerAttack === 'function') ? triggerAttack : null;
    const bossAttack = function (action) {
      if (!O.active) return prevAttack ? prevAttack.apply(this, arguments) : false;
      if (O.mode === 'fight') {
        if (O.phase === 2) { if (!O.blaster) { sfx2('beam'); return true; } shootBlaster(); return true; }
        if (O.phase === 3) {
          if (O.cannon && (action === 'heavy' || action === 'light')) { O.cannonHeld = true; return true; }
          shootSpaceBlaster(); return true;
        }
        return true;
      }
      if (O.mode === 'p4' || O.mode === 'credits' || O.mode === 'choice') return true;
      return false;
    };
    triggerAttack = bossAttack;
    try { if (W.__room) W.__room.attack = triggerAttack; if (W.__fight) W.__fight.attack = triggerAttack; } catch (e) { }
  } catch (e) { }
  try {
    const prevUse = doUse;
    const bossUse = function () {
      if (O.active) return true;
      return prevUse ? prevUse.apply(this, arguments) : false;
    };
    doUse = bossUse; try { if (W.__room) W.__room.use = doUse; } catch (e) { }
  } catch (e) { }
  // pointer hold for auto fire, F key for cosmic cannon
  try {
    W.addEventListener('mousedown', (e) => {
      if (!O.active || O.mode !== 'fight') return;
      if (O.phase === 2 || (O.phase === 3 && !(O.cannon && (e.button === 2 || O.cannonHeld)))) { if (e.button === 0) O.fireHold = true; if (O.phase === 3 && O.cannon && e.button === 2) O.cannonHeld = true; }
    }, true);
    W.addEventListener('mouseup', (e) => { O.fireHold = false; O.cannonHeld = false; });
    W.addEventListener('keydown', (e) => { if (!O.active) return; if (e.code === 'KeyF' && O.phase === 3 && O.cannon) { O.cannonHeld = true; } });
    W.addEventListener('keyup', (e) => { if (e.code === 'KeyF') O.cannonHeld = false; });
  } catch (e) { }
  try {
    const prevJump = doJump;
    doJump = function () { if (O.active && O.phase === 3) return; if (O.active && O.mode !== 'fight') return; return prevJump.apply(this, arguments); };
    try { if (W.__room) W.__room.jump = doJump; } catch (e) { }
  } catch (e) { }

  /* ---------- main tick ---------- */
  function tick(dt) {
    if (!(dt > 0)) dt = 0.016; if (dt > 0.05) dt = 0.05;
    if (!O.active) { if (O.flashEl && O.flashEl.style.opacity !== '0' && O.mode === 'idle') { } return; }
    O.phaseT += dt;
    if (O.mode === 'intro') {
      // short black intro then phase 1
      O.introT += dt;
      if (O.introT === dt) { try { document.body.classList.add('theone-active'); } catch (e) { } }
      if (O.introT >= 1.7) startPhase1();
      return;
    }
    if (O.mode === 'fight') {
      O.surviveT += dt;
      O.fireCd = Math.max(0, O.fireCd - dt);
      if (O.phase === 2 || O.phase === 3) {
        if (O.phase === 2 && O.boss) {
          // boss hovers / repositions so player must track
          O.bossMoveT = (O.bossMoveT || 0) - dt;
          const tgtX = Math.sin(O.phaseT * 0.7) * 7.2 + Math.sin(O.phaseT * 1.9) * 2.4, tgtZ = -7.5 + Math.cos(O.phaseT * 0.9) * 2.6;
          O.bossPos.x += (tgtX - O.bossPos.x) * Math.min(1, dt * 2.6); O.bossPos.z += (tgtZ - O.bossPos.z) * Math.min(1, dt * 2.6);
          try { O.boss.position.set(AX + O.bossPos.x, 0.1 + Math.sin(O.phaseT * 2.2) * 0.15, AZ + O.bossPos.z); O.boss.rotation.y = Math.sin(O.phaseT * 0.7) * 0.15; } catch (e) { }
        } else if (O.phase === 1) {
          try { O.boss.position.set(AX + Math.sin(O.phaseT * 0.4) * 1.2, 0.1 + Math.sin(O.phaseT * 1.8) * 0.12, AZ - 7 + Math.cos(O.phaseT * 0.35) * 0.8); } catch (e) { }
          O.bossPos.x = Math.sin(O.phaseT * 0.4) * 1.2; O.bossPos.z = -7 + Math.cos(O.phaseT * 0.35) * 0.8;
        }
      }
      if (O.phase === 1) {
        setHud();
        updateAttack(dt); tickAttackFx(dt);
        // lock player within arena radius 12.5
        try { const lx = player.x - AX, lz = player.z - AZ; const r = Math.hypot(lx, lz); if (r > 12.6) { player.x = AX + lx * 12.6 / r; player.z = AZ + lz * 12.6 / r; } } catch (e) { }
        if (O.surviveT >= 35) transitionToPhase2();
      } else if (O.phase === 2) {
        setHud(); updateAttack(dt); tickAttackFx(dt);
        try { const lx = player.x - AX, lz = player.z - AZ; const r = Math.hypot(lx, lz); if (r > 12.6) { player.x = AX + lx * 12.6 / r; player.z = AZ + lz * 12.6 / r; } } catch (e) { }
        if (O.fireHold) shootBlaster();
      } else if (O.phase === 3) {
        tickPhase3(dt); tickP3Fx(dt); setHud();
        if (O.fireHold) shootSpaceBlaster();
      }
      return;
    }
    if (O.mode === 'trans') {
      try { for (const k in keys) keys[k] = false; player.vx = 0; player.vz = 0; } catch (e) { }
      // beam from boss eyes to the spawn crack
      if (O.phaseT > 0.15 && !O._transLine) { O._transLine = true; addBeamLine(O.bossPos.x, O.bossPos.z, 0, -2.6, 1.25, 0.8, 0xffffff); }
      if (O.blasterPickup) { O.blasterPickup.visible = true; O.blasterPickup.position.y = 0.35 + Math.min(0.6, O.phaseT * 0.7); O.blasterPickup.rotation.y += dt * 2.2; try { if (O.blasterPickup.userData.glow) O.blasterPickup.userData.glow.material.opacity = 0.22 + 0.16 * Math.sin(O.phaseT * 8); } catch (e) { } }
      tickAttackFx(dt);
      if (O.phaseT >= 1.5) { O._transLine = false; O.mode = 'transWait'; O.phaseT = 0; flash('#fff', 0.35, 400); }
      return;
    }
    if (O.mode === 'transWait') {
      try { for (const k in keys) keys[k] = false; player.vx = 0; player.vz = 0; } catch (e) { }
      tickAttackFx(dt);
      if (O.phaseT >= 0.55) startPhase2();
      return;
    }
    if (O.mode === 'p2end') {
      try { for (const k in keys) keys[k] = false; player.vx = 0; player.vz = 0; } catch (e) { }
      const T = O.phaseT;
      if (T >= 0.5 && !O._p2cap1) { O._p2cap1 = true; setCap('JAZZY', '"This can\'t be happening...!"'); flash('#fff', 0.8, 400); }
      if (T >= 2.4 && !O._p2boom) { O._p2boom = true; sfx2('boom'); flash('#fff', 1, 800); if (O.boss) { O.boss.visible = false; } explodeAt(O.bossPos.x + AX, 1.8, O.bossPos.z + AZ, 3); /* light scatter */ }
      if (T >= 3.4 && !O._p2cap2) { O._p2cap2 = true; setCap('YOU', '"It\'s time."'); }
      if (T >= 5.1 && !O._p2fade) { O._p2fade = true; if (O.blackEl) { O.blackEl.style.transition = 'opacity .9s ease'; O.blackEl.classList.add('on'); } }
      if (T >= 6.1 && !O._p2cred) { O._p2cred = true; startCredits(); }
      return;
    }
    if (O.mode === 'credits') {
      const T = O.phaseT;
      try {
        // scroll credits; after 10s mutate to jazzy and crack/explode
        if (O.creditsInner) {
          const sc = Math.min(1, T / 9.8);
          O.creditsInner.style.transform = 'translateY(' + (-sc * (O.creditsInner.scrollHeight + window.innerHeight)) + 'px)';
        }
        if (T >= 9.6 && !O._crGlitch) { O._crGlitch = true; try { O.creditsEl.classList.add('glitch'); const ls = O.creditsInner ? O.creditsInner.children : []; for (let i = 0; i < ls.length; i++) { ls[i].textContent = 'jazzy'; ls[i].className = 'cr-l'; } } catch (e) { } musicStart('gentle'); }
        if (T >= 11.4 && !O._crCrack) { O._crCrack = true; try { O.creditsEl.classList.add('crack'); } catch (e) { } flash('#fff', 0.35, 300); sfx2('tele'); }
        if (T >= 12.2 && !O._crBoom) { O._crBoom = true; try { O.creditExplode.style.transition = 'opacity .28s ease'; O.creditExplode.style.opacity = '1'; } catch (e) { } sfx2('hugeBoom'); flash('#fff', 1, 1000); musicStop(); }
        if (T >= 13.0 && !O._crToSpace) { O._crToSpace = true; try { O.creditsEl.classList.remove('on', 'glitch', 'crack'); } catch (e) { } startPhase3(); }
      } catch (e) { }
      return;
    }
    if (O.mode === 'cannon') {
      tickPhase3(dt); tickP3Fx(dt); setHud();
      if (O.mode === 'cannon') { /* tickPhase3 only if fight? it ticks even in cannon since call direct; boss logic guard mode fight for attacks, oneDead false until fire */ }
      return;
    }
    if (O.mode === 'p3cut') {
      try { for (const k in keys) keys[k] = false; } catch (e) { }
      tickPhase3(dt); tickP3Fx(dt);
      try { camera.position.set(SX + O.flight.x, O.flight.y, SZ + O.flight.z); camera.rotation.set(player.pitch || 0, player.yaw || 0, 0, 'YXZ'); } catch (e) { }
      setCap('', '');
      if (O.phaseT >= 0.5 && !O._p3cap) { O._p3cap = true; setCap('THE ONE', '...'); }
      return;
    }
    if (O.mode === 'p4') {
      tickP4(dt);
      return;
    }
    if (O.mode === 'choice' || O.mode === 'fail') {
      if (O.mode === 'fail') { try { for (const k in keys) keys[k] = false; } catch (e) { } }
      return;
    }
  }
  try { frameHooks.push(tick); } catch (e) { }

  /* ---------- cleanup / endings support ---------- */
  function stopAll() {
    O.active = false; O.mode = 'idle'; O.phase = 0; O.fireHold = false; O.cannonHeld = false; O.cannonPressing = false;
    hideHud(); setCap(''); banner('', '', 10); musicStop();
    try { clearAtkFx(); disposeDeadFx(); } catch (e) { }
    try { for (const e of EXPLOSIONS) { try { (O.space || scene).remove(e.g); } catch (er) { } } EXPLOSIONS.length = 0; } catch (e) { }
    try { if (O.arena) O.arena.visible = false; if (O.space) O.space.visible = false; } catch (e) { }
    try { if (O.blasterVm) O.blasterVm.visible = false; if (O.fist) O.fist.visible = false; } catch (e) { }
    try { if (O.p4) { if (O.p4.term) { try { O.space.remove(O.p4.term); } catch (e) { } } if (O.p4.tiny) { try { O.space.remove(O.p4.tiny); } catch (e) { } } if (O.p4.choices) { try { O.p4.choices.remove(); } catch (e) { } } } O.p4 = null; } catch (e) { }
    try { if (O.blackEl) { O.blackEl.style.transition = 'none'; O.blackEl.classList.remove('on'); } } catch (e) { }
    try { document.body.classList.remove('theone-active'); } catch (e) { }
    try { if (O.failEl) O.failEl.classList.remove('on'); } catch (e) { }
    try { if (W.__cutscene) W.__cutscene.active = false; } catch (e) { }
  }
  function restoreWorldAfterBoss() {
    stopAll();
    try {
      if (O.saved) {
        worldRoot.visible = true; scene.background = O.saved.bg; scene.fog = O.saved.fog; camera.far = O.saved.far; camera.fov = 72; camera.updateProjectionMatrix();
      } else { worldRoot.visible = true; }
      if (typeof viewG !== 'undefined' && viewG) viewG.visible = true;
    } catch (e) { }
  }

  W.__theOneBegin = function () { try { return beginIntro(); } catch (e) { console.warn('[theOneBegin]', e); return false; } };
  W.__theOne = {
    begin: beginIntro, stop: stopAll, restoreWorld: restoreWorldAfterBoss, makeChoice, startChoiceStage,
    active: () => O.active,
    state: () => ({ active: O.active, phase: O.phase, mode: O.mode, t: +O.phaseT.toFixed(2), introT: +O.introT.toFixed(2), hp: Math.round(O.hp), maxHp: O.maxHp, bossHp: Math.round(O.bossHp), bossMax: O.bossMax, survive: +O.surviveT.toFixed(2), blaster: O.blaster, cannon: O.cannon, cannonCharge: +O.cannonCharge.toFixed(2), cannonFired: O.cannonFired, stunT: +O.stunT.toFixed(2), flight: { x: +O.flight.x.toFixed(2), y: +O.flight.y.toFixed(2), z: +O.flight.z.toFixed(2) }, choice: O.choice || '', attacks: O.atk ? O.atk.def.id : '' }),
    debug: {
      startPhase1, startPhase2, startPhase3, startChoiceStage, transitionToPhase2, endPhase2, unlockCannon, fireCosmicCannon, phase3Kill,
      skipIntro: () => { O.introT = 1.8; }, setHp: (n) => { O.hp = Math.max(1, Math.min(O.maxHp, +n || 1)); return O.hp; },
      setBossHp: (n) => { O.bossHp = Math.max(0, Math.min(O.bossMax, +n || 0)); if (O.phase === 3 && O.bossHp / O.bossMax <= 0.05 && !O.cannon) unlockCannon(); return O.bossHp; },
      skipSurvive: () => { O.surviveT = 35; return true; }, attack: (id) => { const d = ATTACK_DEFS.find(a => a.id === id) || ATTACK_DEFS[0]; beginAttack(d); return d.id; },
      stun: (s) => { O.stunT = s == null ? 4 : +s; return O.stunT; }, setFlight: (x, y, z) => { O.flight.x = +x || 0; O.flight.y = +y || 0; O.flight.z = +z || 0; return true; },
      finishCredits: () => { O.phaseT = 13.1; return true; }, getCredits: () => (O.mode === 'credits' ? O.phaseT : -1),
      finishP4: () => { if (O.p4) { O.p4.t = 19.8; } return true; }
    }
  };
})();
