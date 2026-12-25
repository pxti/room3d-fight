/* ================= PART 43 - BOSS "???" -> THE ONE (4-phase final encounter) =================
   Phase 1: survive 20 s vs 12 telegraphed Jazzy attacks (no damage possible) -> A-TECH BLASTER spawns.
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
    orbs: [], beams: [], markers: [], rings: [], pillars: [], projectiles: [], missiles: [], planets: [], ship: null, shipT: 0, shipBusy: 0, shipMissile: 0, stunT: 0,
    flight: { x: 0, y: 0, z: 8, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0 }, fireHold: false, fireCd: 0, heat: 0,
    cannonCharge: 0, cannonFired: false, cannonObj: null, fist: null, rainbow: 0,
    creditsEl: null, hud: null, capEl: null, bossBar: null, bossBarP: null, phpBar: null, phpTxt: null, objEl: null, phaseEl: null, nameEl: null, reticle: null,
    flashEl: null, blackEl: null, dmgEl: null, toastEl: null, colorTextEl: null, failEl: null, failBtn: null,
    hintEl: null, cannonBtn: null, music: null, musicTimer: 0, beatT: 0, fail: false,
    bossYaw: Math.PI, letBeSpace: false, letBeSaved: null, letBeCraft: null,
    _bossWhiteSwaps: null, _bossWhiteClones: null,
    D: null
  };
  const BOSS_R = 10.4, PLAYER_R = 12.2;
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
        'body.theone-active:not(.mobile) #ui,body.theone-active #prog,body.theone-active #cas-wallet,body.theone-active #interact-btn,body.theone-active #emote-btn,body.theone-active #hint,body.theone-active #prompt{opacity:0!important;pointer-events:none!important}' +
        // mobile: keep touch controls visible/interactive for the whole fight; only hide the desktop HUD children inside #ui
        'body.theone-active.mobile #ui{opacity:1!important;pointer-events:none!important}' +
        'body.theone-active.mobile #ui > :not(#mobile){opacity:0!important;pointer-events:none!important}' +
        'body.theone-active.mobile #mobile{display:block!important;opacity:1!important;visibility:visible!important;pointer-events:none!important}' +
        'body.theone-active.mobile #mobile .m-ctl,body.theone-active.mobile #m-look{opacity:1!important;pointer-events:auto!important}' +
        'body.theone-active.mobile #mobile button{pointer-events:auto!important}' +
        'body.theone-active.mobile #m-lobby-btn{display:none!important}' +
        // mobile-safe boss HUD layout (safe-area insets, clear of joystick / look / action cluster)
        'body.mobile #one-top{top:calc(8px + env(safe-area-inset-top,0px));width:94vw}' +
        'body.mobile #one-round{font-size:9px;padding:4px 10px;letter-spacing:.18em}' +
        'body.mobile #one-phase{font-size:9px;padding:4px 8px;letter-spacing:.14em}' +
        'body.mobile #one-name{font-size:clamp(13px,4vw,20px);margin:5px 0 4px;letter-spacing:.18em}' +
        'body.mobile #one-name.small{font-size:11px}' +
        'body.mobile #one-bossbar{height:10px}' +
        'body.mobile #one-obj{font-size:9px;margin-top:4px;letter-spacing:.14em}' +
        'body.mobile #one-php{top:calc(84px + env(safe-area-inset-top,0px));bottom:auto;width:min(56vw,230px)}' +
        'body.mobile #one-php .row{font-size:8px;letter-spacing:.12em;margin-bottom:2px}' +
        'body.mobile #one-php .bar{height:7px}' +
        'body.mobile #one-hint{top:32%;bottom:auto;transform:translate(-50%,-50%);font-size:9px;padding:5px 12px;letter-spacing:.16em;max-width:92vw;white-space:nowrap}' +
        'body.mobile #one-cap{top:24%;bottom:auto;transform:translate(-50%,-50%);width:92vw}' +
        'body.mobile #one-cap .oc-who{font-size:10px;margin-bottom:4px}' +
        'body.mobile #one-cap .oc-txt{font-size:clamp(14px,3.6vw,20px);line-height:1.3}' +
        'body.mobile #one-dmg{top:44%;font-size:20px}' +
        'body.mobile #one-cannon-btn{bottom:calc(176px + env(safe-area-inset-bottom,0px));padding:11px 16px;font-size:10px;letter-spacing:.14em;width:min(76vw,300px);white-space:normal;line-height:1.3}' +
        'body.mobile #one-choices{bottom:auto;top:50%;transform:translate(-50%,-50%);width:94vw}' +
        'body.mobile #one-choices button.choice{display:block;width:100%;margin:6px 0;padding:10px 12px}' +
        'body.mobile #one-banner{top:19%}' +
        'body.mobile #one-banner .ob1{font-size:clamp(16px,5.4vw,28px)}' +
        'body.mobile #one-banner .ob2{font-size:9px;letter-spacing:.18em}' +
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
        '#one-reticle.hot::before,#one-reticle.hot::after{background:#ff5a6a;box-shadow:0 0 12px rgba(255,90,110,.95)}' +
        '#one-reticle.hot{transform:scale(.82)}' +
        '#one-credit-cracks{position:fixed;inset:0;z-index:98;pointer-events:none;display:none}' +
        '#one-credit-cracks.on{display:block}' +
        '#one-credit-cracks svg{position:absolute;inset:0;width:100%;height:100%}' +
        '#one-credit-cracks polyline{fill:none;stroke:#fff;stroke-width:5;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 8px #fff) drop-shadow(0 0 22px rgba(160,215,255,.9));stroke-dasharray:1400;stroke-dashoffset:1400}' +
        '#one-credit-cracks.on polyline{animation:crCrackDraw .7s cubic-bezier(.2,.8,.3,1) forwards}' +
        '#one-credit-cracks.on polyline:nth-child(2n){animation-duration:.5s;animation-delay:.15s}' +
        '#one-credit-cracks.on polyline:nth-child(3n){animation-duration:.85s;animation-delay:.3s}' +
        '@keyframes crCrackDraw{to{stroke-dashoffset:0}}' +
        '#one-cap{position:fixed;left:50%;bottom:11%;transform:translateX(-50%);width:min(90vw,1000px);text-align:center;z-index:86;pointer-events:none;opacity:0;transition:opacity .25s}' +
        '#one-cap.on{opacity:1}' +
        '#one-cap .oc-who{display:block;font:900 12px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.34em;color:#cfe4ff;margin-bottom:7px;text-shadow:0 2px 6px #000}' +
        '#one-cap .oc-txt{display:inline-block;font:italic 700 clamp(16px,2.05vw,28px)/1.36 Georgia,"Times New Roman",serif;color:#fff;text-shadow:0 0 20px #000,0 2px 4px #000}' +
        '#one-flash{position:fixed;inset:0;background:#fff;opacity:0;pointer-events:none;z-index:120;transition:opacity .45s ease}' +
        '#one-black{position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:92;transition:opacity .7s ease}' +
        '#one-black.on{opacity:1}' +
        '#one-banner{position:fixed;left:50%;top:27%;transform:translate(-50%,-50%);width:92vw;z-index:88;text-align:center;pointer-events:none;opacity:0;white-space:nowrap;transition:opacity .25s ease}' +
        '#one-banner.on{opacity:1}' +
        '#one-banner .ob1{font:900 clamp(20px,3.5vw,46px)/1.08 Georgia,"Times New Roman",serif;letter-spacing:.12em;color:#fff;text-shadow:0 0 30px rgba(255,255,255,.55),0 4px 16px #000}' +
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
        '#one-fail{position:fixed;inset:0;z-index:95;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.78);pointer-events:none}' +
        '#one-fail .ofr{margin-top:12px;font:800 11px/1.3 "Segoe UI",Arial,sans-serif;letter-spacing:.34em;color:#ff6a6a;text-transform:uppercase;animation:ofrPulse 0.8s ease-in-out infinite}' +
        '@keyframes ofrPulse{0%,100%{opacity:.45}50%{opacity:1}}' +
        '#one-refocus{position:fixed;inset:0;z-index:99;display:none;align-items:center;justify-content:center;flex-direction:column;background:rgba(0,0,0,.62);color:#fff;font:900 clamp(18px,2.4vw,30px)/1.2 Georgia,"Times New Roman",serif;letter-spacing:.24em;cursor:pointer;text-align:center}' +
        '#one-refocus.on{display:flex}' +
        '#one-refocus span{margin-top:12px;font:800 11px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.36em;color:#cfe0ff}' +
        'body.theone-active #sbx-menu,body.theone-active #mp,body.theone-active #overlay,body.theone-active #m-lobby-btn,body.theone-active #mp-handle{display:none!important}' +
        '#one-fail.on{display:flex}' +
        '#one-fail .ofc{text-align:center;padding:26px 38px;border:1px solid rgba(255,255,255,.55);background:rgba(4,4,8,.92);box-shadow:0 20px 60px rgba(0,0,0,.8)}' +
        '#one-fail .oft{font:900 clamp(26px,4vw,48px)/1 Georgia,"Times New Roman",serif;letter-spacing:.14em;color:#fff;margin-bottom:8px}' +
        '#one-fail .ofs{font:700 12px/1.4 "Segoe UI",Arial,sans-serif;letter-spacing:.2em;color:#cfd9e8;margin-bottom:18px;text-transform:uppercase}' +
        '#one-fail button{display:none!important}' +
        '#one-credits{position:fixed;inset:0;z-index:96;display:none;background:#000;overflow:hidden;pointer-events:none;font-family:Consolas,"Courier New",monospace;color:#fff}' +
        '#one-credits.on{display:block}' +
        '#one-credits .cr-inner{position:absolute;left:0;right:0;top:0;bottom:0}' +
        '#one-credits .cr-move{position:absolute;left:0;right:0;top:100%;text-align:center;padding:0 8vw}' +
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
      const cc = document.createElement('div'); cc.id = 'one-credit-cracks';
      cc.innerHTML = '<svg viewBox="0 0 1280 720" preserveAspectRatio="none">' +
        '<polyline points="640,360 560,300 500,310 430,230 360,215 300,140 210,120 120,40"/>' +
        '<polyline points="640,360 720,300 790,318 870,250 930,255 1010,180 1100,170 1190,70"/>' +
        '<polyline points="640,360 600,450 520,480 470,560 380,590 320,670 250,700"/>' +
        '<polyline points="640,360 690,450 770,486 820,560 910,598 960,680 1040,710"/>' +
        '<polyline points="640,360 640,250 690,190 680,110 730,30"/>' +
        '<polyline points="640,360 560,420 480,400 400,450 310,430 220,490 140,480"/>' +
        '<polyline points="640,360 730,420 810,400 890,455 980,440 1070,500 1160,490"/>' +
        '<polyline points="640,360 590,310 600,220 540,160 560,70 500,10"/>' +
        '<polyline points="640,360 690,310 690,220 760,160 750,80 820,20"/>' +
        '<polyline points="430,230 400,300 330,320 300,390 230,410"/>' +
        '<polyline points="870,250 900,320 970,335 1010,400 1085,420"/>' +
        '<polyline points="600,450 640,520 620,600 670,700"/>' +
        '</svg>';
      document.body.appendChild(cc); O.creditCracks = cc;
      const fail = document.createElement('div'); fail.id = 'one-fail';
      fail.innerHTML = '<div class="ofc"><div class="oft">YOU HAVE FALLEN</div><div class="ofs" id="one-fail-s">THE VOID CLAIMS YOU</div><div class="ofr">RETURNING TO PHASE 1 — THERE IS NO WAY OUT</div></div>';
      document.body.appendChild(fail); O.failEl = fail; O.failBtn = null;
      const rf = document.createElement('div'); rf.id = 'one-refocus'; rf.innerHTML = 'CLICK TO REFOCUS<span>THERE IS NO WAY OUT</span>';
      rf.addEventListener('mousedown', (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (er) { } try { if (typeof requestPlay === 'function') requestPlay(); } catch (er) { } });
      document.body.appendChild(rf); O.refocusEl = rf;
      O.cannonBtn.addEventListener('pointerdown', (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (er) { } O.cannonPressing = true; try { O.cannonBtn.setPointerCapture(e.pointerId); } catch (er) { } });
      const cannonUp = () => { O.cannonPressing = false; };
      O.cannonBtn.addEventListener('pointerup', cannonUp); O.cannonBtn.addEventListener('pointercancel', cannonUp); O.cannonBtn.addEventListener('lostpointercapture', cannonUp);
      O.cannonBtn.addEventListener('click', (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (er) { } });
      // mobile touch fire: hold LIGHT/HEAVY to auto-fire blaster (phase 2/3), tap still fires once via part_03 triggerAttack
      const bindTouchHold = (sel) => {
        const b = document.querySelector(sel); if (!b) return;
        b.addEventListener('pointerdown', () => { if (!O.active || O.mode !== 'fight') return; O.fireHold = true; if (O.phase === 3 && O.cannon) O.cannonPressing = true; }, true);
        const up = () => { O.fireHold = false; O.cannonPressing = false; };
        b.addEventListener('pointerup', up, true); b.addEventListener('pointercancel', up, true); b.addEventListener('lostpointercapture', up, true);
      };
      bindTouchHold('#m-actions button[data-act="light"]'); bindTouchHold('#m-actions button[data-act="heavy"]');
    } catch (e) { }
  }
  function setCap(who, txt) { try { if (!O.capEl) return; if (!txt) { O.capEl.classList.remove('on'); return; } O.capWho.textContent = who || ''; O.capTxt.textContent = txt; O.capWho.style.display = who ? 'block' : 'none'; O.capEl.classList.add('on'); } catch (e) { } }
  function banner(a, b, dur) { try { if (!O.bannerEl) return; const show = !!(a || b); clearTimeout(O._bt); O.bannerEl.querySelector('.ob1').textContent = a || ''; O.bannerEl.querySelector('.ob2').textContent = b || ''; O.bannerEl.classList.toggle('on', show); if (O.hud) O.hud.classList.toggle('one-banner-on', show); if (!show) return; O._bt = setTimeout(() => { try { O.bannerEl.classList.remove('on'); if (O.hud) O.hud.classList.remove('one-banner-on'); } catch (e) { } }, dur || 1500); } catch (e) { } }
  function flash(white, peak, ms) { try { if (!O.flashEl) return; const f = O.flashEl; f.style.background = white || '#fff'; f.style.transition = 'none'; f.style.opacity = String(peak == null ? 1 : peak); requestAnimationFrame(() => { try { f.style.transition = 'opacity ' + (ms || 450) + 'ms ease'; f.style.opacity = '0'; } catch (e) { } }); } catch (e) { } }
  function dmgNum(txt, cls) { try { if (!O.dmgEl) return; O.dmgEl.textContent = txt; O.dmgEl.style.color = cls === 'hurt' ? '#ff6a6a' : cls === 'heal' ? '#8affb0' : '#fff'; O.dmgEl.classList.add('on'); clearTimeout(O._dt); O._dt = setTimeout(() => { try { O.dmgEl.classList.remove('on'); } catch (e) { } }, 480); } catch (e) { } }

  /* ---------- procedural audio: layered boss scores, ambience and a full SFX kit ---------- */
  const AU = { ctx: null, out: null, bus: null, timer: 0, step: 0, kind: '', nextT: 0, amb: null };
  function bossOut() { return AU.bus || AU.out; }
  function actx() {
    try {
      const c = (typeof audioCtx === 'function') ? audioCtx() : null;
      if (c && typeof AUDIO !== 'undefined' && AUDIO && AUDIO.ready) {
        if (AU.ctx !== c) { AU.ctx = c; AU.out = AUDIO.master || c.destination; AU.bus = null; }
        if (!AU.bus) { try { AU.bus = c.createGain(); AU.bus.gain.value = 1; AU.bus.connect(AU.out || c.destination); } catch (e) { AU.bus = null; } }
        return c;
      }
    } catch (e) { }
    return null;
  }
  function tone(type, f0, f1, dur, peak, delay, out, filterHz, q) {
    try {
      const c = AU.ctx || actx(); if (!c) return; const t = c.currentTime + (delay || 0);
      const o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(Math.max(20, f0), t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak), t + Math.min(0.04, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      if (filterHz) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(filterHz, t); f.Q.value = q || 0.8; o.connect(f); f.connect(g); } else o.connect(g);
      g.connect(out || bossOut() || AU.out || c.destination); o.start(t); o.stop(t + dur + 0.06);
    } catch (e) { }
  }
  function noise(dur, peak, ftype, f0, f1, delay, q, out) {
    try {
      const c = AU.ctx || actx(); if (!c) return; const t = c.currentTime + (delay || 0);
      if (!AU.nbuf) { const len = Math.floor(c.sampleRate * 1.5), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; AU.nbuf = b; }
      const s = c.createBufferSource(); s.buffer = AU.nbuf; s.loop = true; const f = c.createBiquadFilter(); f.type = ftype || 'bandpass'; f.frequency.setValueAtTime(f0 || 1000, t); if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); f.Q.value = q || 1;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak), t + Math.min(0.03, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(out || bossOut() || AU.out || c.destination); s.start(t); s.stop(t + dur + 0.06);
    } catch (e) { }
  }
  // formant growl: detuned saws through band-pass sweeps with LFO wobble (roars / howls / boss vocalisations)
  function growl(f0, f1, dur, peak, delay, formant, vol2) {
    try {
      const c = AU.ctx || actx(); if (!c) return; const t = c.currentTime + (delay || 0);
      for (let i = 0; i < 3; i++) {
        const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain();
        o.type = i === 2 ? 'square' : 'sawtooth'; o.frequency.setValueAtTime(f0 * (1 - i * 0.13), t); o.frequency.exponentialRampToValueAtTime(Math.max(24, f1 * (1 - i * 0.09)), t + dur);
        lfo.frequency.value = 16 + i * 6; lg.gain.value = f0 * 0.07; lfo.connect(lg); lg.connect(o.frequency);
        f.type = 'bandpass'; f.frequency.setValueAtTime((formant || 420) + i * 170, t); f.frequency.linearRampToValueAtTime((formant || 420) * 0.62 + i * 110, t + dur); f.Q.value = 1.2;
        const p = Math.max(0.001, (vol2 == null ? peak : vol2) * (i === 2 ? 0.55 : 1));
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(p, t + 0.05); g.gain.setValueAtTime(p * 0.9, t + Math.max(0.06, dur * 0.7)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(f); f.connect(g); g.connect(bossOut() || AU.out || c.destination); o.start(t); o.stop(t + dur + 0.06); lfo.start(t); lfo.stop(t + dur + 0.06);
      }
    } catch (e) { }
  }
  /* dramatic UNPLUG power-down: electrical surge whine, transformer/relay thunk, sub-bass drop, crackle + heavy final thump.
     Ends with a hard instant gate to silence at 1.0 s (no calm fade-out) synced to the CRT collapse -> black cut. */
  function shutdownSfx(v) {
    try {
      const c = AU.ctx || actx(); if (!c) return;
      const t = c.currentTime + 0.01, out = bossOut() || AU.out || c.destination, CUT = 1.0;
      const bus = c.createGain(); bus.gain.value = 1; bus.connect(out);
      const nodes = [];
      const osc = (type, f0, f1, t0, dur, peak, cutoff) => {
        const o = c.createOscillator(), g = c.createGain(); o.type = type;
        const a = t + t0, e = a + dur;
        o.frequency.setValueAtTime(Math.max(8, f0), a); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(8, f1), e);
        g.gain.setValueAtTime(0.0001, a); g.gain.exponentialRampToValueAtTime(Math.max(0.0005, peak * v), a + 0.02);
        g.gain.setValueAtTime(Math.max(0.0005, peak * v), Math.max(a + 0.03, e - 0.04)); g.gain.exponentialRampToValueAtTime(0.0005, Math.min(t + CUT, e));
        if (cutoff) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff[0], a); f.frequency.exponentialRampToValueAtTime(Math.max(40, cutoff[1]), e); f.Q.value = cutoff[2] || 1; o.connect(f); f.connect(g); } else o.connect(g);
        g.connect(bus); o.start(a); o.stop(t + CUT + 0.04); nodes.push(o, g);
      };
      const nz = (t0, dur, peak, type, f0, f1, q) => {
        if (!AU.nbuf) { const len = Math.floor(c.sampleRate * 1.5), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; AU.nbuf = b; }
        const s = c.createBufferSource(); s.buffer = AU.nbuf; s.loop = true; const f = c.createBiquadFilter(); f.type = type || 'bandpass';
        const a = t + t0, e = a + dur;
        f.frequency.setValueAtTime(Math.max(20, f0 || 1000), a); if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), e); f.Q.value = q || 1;
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, a); g.gain.exponentialRampToValueAtTime(Math.max(0.0005, peak * v), a + 0.008); g.gain.exponentialRampToValueAtTime(0.0005, Math.min(t + CUT, e));
        s.connect(f); f.connect(g); g.connect(bus); s.start(a); s.stop(t + CUT + 0.04); nodes.push(s, g);
      };
      // 1) electrical surge whine: high saw/square falling as capacitors discharge, then held to the cut
      osc('sawtooth', 1850, 240, 0.0, 0.92, 0.11, [3200, 500, 1.2]);
      osc('square', 2600, 360, 0.02, 0.88, 0.05, [4200, 800, 1.0]);
      osc('sine', 3200, 520, 0.0, 0.70, 0.045);
      // 2) transformer / relay thunks
      osc('sine', 132, 40, 0.07, 0.16, 0.42);
      nz(0.07, 0.16, 0.34, 'lowpass', 900, 140, 0.9);
      osc('sine', 150, 46, 0.34, 0.12, 0.2);
      nz(0.34, 0.09, 0.14, 'bandpass', 1500, 600, 1.6);
      // 3) sub-bass power-down drop
      osc('sine', 108, 20, 0.10, 0.90, 0.52);
      osc('sawtooth', 74, 24, 0.12, 0.86, 0.18, [220, 60, 1.1]);
      // 4) electrical crackle bursts
      for (let i = 0; i < 14; i++) nz(0.03 + Math.random() * 0.55, 0.04 + Math.random() * 0.05, 0.10 + Math.random() * 0.16, 'bandpass', 2600 + Math.random() * 5200, 900 + Math.random() * 2600, 2.6 + Math.random() * 2);
      // 5) heavy final thump right before the black cut
      osc('sine', 86, 22, 0.82, 0.17, 0.92);
      osc('triangle', 170, 48, 0.82, 0.13, 0.32);
      nz(0.82, 0.14, 0.58, 'lowpass', 700, 70, 0.9);
      // hard gate: full level until CUT, then instant silence (no fade)
      try { bus.gain.setValueAtTime(1, t + CUT); bus.gain.setValueAtTime(0, t + CUT + 0.0005); } catch (e) { }
      setTimeout(() => { try { for (const n of nodes) { if (n.stop) n.stop(0); } bus.disconnect(); } catch (e) { } }, Math.ceil((CUT + 0.18) * 1000));
    } catch (e) { }
  }
  function sfx2(kind, vol) {
    if (!actx()) return; const v = vol == null ? 1 : vol;
    try {
      if (kind === 'beam') { tone('sawtooth', 1650, 340, 0.14, 0.13 * v, 0, null, 3400, 1.2); tone('square', 920, 260, 0.1, 0.07 * v, 0, null, 2200, 1); noise(0.12, 0.13 * v, 'highpass', 2800, 5600, 0, 1); tone('sine', 220, 66, 0.11, 0.12 * v); }
      else if (kind === 'blaster') { noise(0.07, 0.28 * v, 'highpass', 3000, 7000, 0, 1.1); tone('sawtooth', 1750, 250, 0.12, 0.19 * v, 0, null, 3800, 1.3); tone('square', 820, 210, 0.08, 0.09 * v, 0, null, 2200, 1.1); tone('sine', 155, 44, 0.16, 0.36 * v); noise(0.22, 0.16 * v, 'bandpass', 1900, 480, 0.012, 1.4); }
      else if (kind === 'spaceBlaster') { tone('sine', 2450, 420, 0.1, 0.16 * v); tone('sawtooth', 1250, 180, 0.14, 0.17 * v, 0, null, 4400, 1.4); noise(0.12, 0.18 * v, 'bandpass', 4400, 1100, 0, 1.6); tone('sine', 190, 50, 0.14, 0.25 * v); }
      else if (kind === 'beamHeavy') { tone('sawtooth', 960, 160, 0.36, 0.24 * v, 0, null, 3000, 1.2); tone('square', 1550, 280, 0.3, 0.13 * v, 0, null, 2400, 1); noise(0.34, 0.28 * v, 'bandpass', 2500, 650, 0, 2); tone('sine', 180, 48, 0.3, 0.22 * v); noise(0.16, 0.16 * v, 'highpass', 3600, 7000, 0.02); }
      else if (kind === 'hit') { noise(0.09, 0.34 * v, 'lowpass', 1200, 280, 0, 0.9); tone('sine', 175, 54, 0.13, 0.28 * v); noise(0.05, 0.14 * v, 'bandpass', 2200, 900, 0, 1.5); }
      else if (kind === 'bossHit') { tone('triangle', 2400, 880, 0.055, 0.14 * v); noise(0.06, 0.22 * v, 'highpass', 3600, 5400, 0, 1); tone('sine', 175, 60, 0.13, 0.27 * v); noise(0.09, 0.12 * v, 'bandpass', 950, 420, 0, 1.2); }
      else if (kind === 'crit') { tone('triangle', 2600, 3600, 0.1, 0.2 * v); tone('sine', 3400, 2700, 0.16, 0.12 * v); noise(0.08, 0.26 * v, 'bandpass', 4200, 1700, 0, 2); tone('sine', 130, 42, 0.22, 0.4 * v); noise(0.16, 0.18 * v, 'lowpass', 1600, 240, 0, 0.8); }
      else if (kind === 'hurt') { noise(0.22, 0.48 * v, 'lowpass', 980, 140); tone('sawtooth', 155, 52, 0.28, 0.3 * v, 0, null, 640, 1); noise(0.13, 0.22 * v, 'bandpass', 1800, 560, 0.02, 2); }
      else if (kind === 'boom') { tone('sine', 132, 24, 1.5, 0.9 * v); noise(1.35, 0.72 * v, 'lowpass', 950, 55); tone('sawtooth', 72, 26, 1.05, 0.32 * v, 0, null, 420, 1); noise(0.5, 0.28 * v, 'bandpass', 1800, 300, 0.06, 1.2); }
      else if (kind === 'hugeBoom') { tone('sine', 112, 16, 3.0, 1.0 * v); noise(2.8, 0.95 * v, 'lowpass', 1250, 36); tone('sawtooth', 62, 18, 1.9, 0.5 * v, 0, null, 320, 1); noise(0.9, 0.5 * v, 'highpass', 2400, 6200, 0.05); noise(0.7, 0.4 * v, 'bandpass', 700, 140, 0.12, 1); }
      else if (kind === 'slam') { tone('sine', 94, 20, 1.0, 1.0 * v); noise(0.85, 0.75 * v, 'lowpass', 640, 52); tone('sawtooth', 180, 32, 0.5, 0.3 * v, 0, null, 420, 1); tone('triangle', 310, 68, 0.22, 0.3 * v); noise(0.2, 0.25 * v, 'highpass', 1400, 4200, 0.02); for (let i = 0; i < 7; i++) noise(0.08, 0.18 * v, 'bandpass', 800 + Math.random() * 1600, 380, 0.04 + i * 0.045, 1.4); }
      else if (kind === 'stomp') { tone('sine', 86, 26, 0.5, 0.9 * v); noise(0.3, 0.55 * v, 'lowpass', 420, 72); tone('triangle', 225, 52, 0.18, 0.24 * v); noise(0.12, 0.16 * v, 'bandpass', 900, 320, 0.03, 1.3); }
      else if (kind === 'whoosh') { noise(0.22, 0.48 * v, 'bandpass', 1300, 280, 0, 1.1); noise(0.16, 0.22 * v, 'lowpass', 520, 150, 0, 0.8); }
      else if (kind === 'slash') { noise(0.25, 0.78 * v, 'bandpass', 6000, 320, 0, 0.95); tone('sine', 280, 52, 0.36, 0.5 * v); tone('sawtooth', 1700, 200, 0.22, 0.15 * v, 0, null, 3000, 1.1); noise(0.12, 0.3 * v, 'highpass', 3500, 7200, 0.02); }
      else if (kind === 'roar') { growl(150, 56, 1.35, 0.42 * v, 0, 380); growl(88, 42, 1.1, 0.26 * v, 0.05, 240); noise(1.15, 0.4 * v, 'bandpass', 600, 240, 0, 1); tone('sine', 72, 32, 1.25, 0.62 * v); tone('sawtooth', 120, 44, 0.8, 0.2 * v, 0, null, 520, 1.2); }
      else if (kind === 'growl') { growl(96, 62, 0.55, 0.26 * v, 0, 300); tone('sine', 64, 34, 0.5, 0.28 * v); }
      else if (kind === 'howl') { growl(230, 420, 0.55, 0.26 * v, 0, 800); growl(420, 240, 1.25, 0.26 * v, 0.48, 720); tone('sine', 62, 30, 1.8, 0.68 * v, 0.5); noise(1.5, 0.44 * v, 'lowpass', 230, 55, 0.4); tone('sawtooth', 150, 70, 1.1, 0.18 * v, 0.1, null, 640, 1); }
      else if (kind === 'charge') { tone('sawtooth', 105, 960, 1.5, 0.24 * v, 0, null, 2600, 1.3); tone('sine', 220, 1480, 1.5, 0.18 * v); noise(1.5, 0.24 * v, 'bandpass', 480, 4600, 0, 3); for (let i = 0; i < 5; i++) tone('triangle', 220 + i * 90, 440 + i * 180, 0.5, 0.05 * v, i * 0.26); }
      else if (kind === 'chargeLaser') { tone('sawtooth', 170, 1550, 0.72, 0.22 * v, 0, null, 3200, 1.3); tone('square', 360, 2400, 0.72, 0.09 * v, 0, null, 2600, 1); noise(0.7, 0.22 * v, 'bandpass', 760, 5600, 0, 3); }
      else if (kind === 'cannonFire') { noise(0.65, 0.85 * v, 'bandpass', 4600, 260, 0, 1.4); tone('sine', 230, 26, 0.95, 0.95 * v); tone('sawtooth', 1250, 110, 0.48, 0.32 * v, 0, null, 2800, 1.2); noise(0.95, 0.45 * v, 'highpass', 2500, 6400, 0.08); tone('square', 180, 42, 0.4, 0.14 * v, 0.04, null, 900, 1); }
      else if (kind === 'stun') { tone('triangle', 1600, 400, 0.55, 0.26 * v); tone('sine', 950, 170, 0.75, 0.22 * v); noise(0.55, 0.28 * v, 'bandpass', 2600, 850, 0, 2); tone('square', 240, 90, 0.3, 0.08 * v, 0.1, null, 1200, 1); }
      else if (kind === 'alienMissile') { noise(0.75, 0.38 * v, 'bandpass', 560, 3200, 0, 2); tone('triangle', 620, 1400, 0.52, 0.18 * v); tone('sine', 110, 44, 0.5, 0.22 * v, 0.05); }
      else if (kind === 'orb') { tone('triangle', 420, 1280, 0.18, 0.15 * v); tone('sine', 720, 200, 0.2, 0.13 * v, 0.02); noise(0.18, 0.16 * v, 'bandpass', 900, 2700, 0, 1.6); }
      else if (kind === 'orbHit') { noise(0.32, 0.5 * v, 'bandpass', 2400, 260, 0, 1.1); tone('sine', 250, 46, 0.34, 0.55 * v); tone('sawtooth', 720, 88, 0.2, 0.17 * v, 0, null, 1800, 1); noise(0.2, 0.2 * v, 'highpass', 3000, 6200, 0.03); }
      else if (kind === 'tele') { tone('sine', 280, 760, 0.2, 0.15 * v); noise(0.18, 0.16 * v, 'bandpass', 1700, 650, 0, 2); tone('triangle', 660, 1080, 0.22, 0.07 * v, 0.08); tone('sawtooth', 140, 220, 0.24, 0.06 * v, 0.02, null, 900, 1); }
      else if (kind === 'gong') { tone('sine', 70, 54, 2.6, 0.68 * v); tone('triangle', 140, 130, 2.3, 0.24 * v); noise(2.1, 0.26 * v, 'bandpass', 1100, 380, 0, 3); tone('sine', 293, 276, 1.9, 0.09 * v); tone('sine', 46, 42, 3.0, 0.35 * v); }
      else if (kind === 'bell') { tone('sine', 880, 870, 1.2, 0.22 * v); tone('sine', 1320, 1310, 0.9, 0.12 * v); tone('triangle', 1760, 1750, 0.7, 0.06 * v); }
      else if (kind === 'glitch') { for (let i = 0; i < 5; i++) { noise(0.04, 0.2 * v, 'bandpass', 1200 + Math.random() * 3600, 600 + Math.random() * 1800, i * 0.035 + Math.random() * 0.02, 3); tone('square', 200 + Math.random() * 1400, 120 + Math.random() * 400, 0.05, 0.07 * v, i * 0.04); } }
      else if (kind === 'crack') { noise(0.3, 0.8 * v, 'highpass', 3000, 7000, 0, 1.2); tone('sawtooth', 1400, 180, 0.3, 0.28 * v, 0, null, 2800, 1); tone('sine', 150, 40, 0.4, 0.7 * v); }
      else if (kind === 'pickup') { tone('triangle', 660, 990, 0.14, 0.24 * v); tone('sine', 1320, 1760, 0.2, 0.18 * v, 0.07); tone('sine', 1980, 1980, 0.3, 0.1 * v, 0.14); noise(0.25, 0.14 * v, 'bandpass', 3200, 5200, 0, 2); }
      else if (kind === 'heart') { tone('sine', 64, 40, 0.16, 0.6 * v); tone('sine', 58, 34, 0.2, 0.42 * v, 0.17); }
      else if (kind === 'stagger') { tone('sawtooth', 320, 62, 0.55, 0.34 * v, 0, null, 900, 1); tone('sine', 124, 32, 0.65, 0.85 * v); noise(0.55, 0.44 * v, 'lowpass', 950, 110, 0, 1); growl(124, 64, 0.75, 0.22 * v, 0.05, 360); noise(0.2, 0.22 * v, 'bandpass', 2400, 700, 0.02, 1.4); }
      else if (kind === 'shield') { tone('triangle', 520, 780, 0.2, 0.2 * v); noise(0.22, 0.16 * v, 'bandpass', 2400, 1400, 0, 2); }
      else if (kind === 'fail') { tone('sawtooth', 220, 50, 1.2, 0.36 * v, 0, null, 900, 1); tone('sine', 90, 30, 1.3, 0.42 * v); noise(0.8, 0.22 * v, 'lowpass', 600, 90, 0, 1); }
      else if (kind === 'poof') { tone('sine', 180, 40, 0.5, 0.4 * v); noise(0.4, 0.25 * v, 'highpass', 2000, 500); }
      else if (kind === 'rewind') { for (let i = 0; i < 8; i++) tone('triangle', 400 + i * 60, 900 + i * 120, 0.25, 0.1 * v, i * 0.12); }
      else if (kind === 'crtOff') { tone('sine', 800, 40, 0.3, 0.4 * v); noise(0.25, 0.3 * v, 'highpass', 3000, 800); }
      else if (kind === 'shutdown') { shutdownSfx(v); }
    } catch (e) { }
  }
  try { W.sfx2 = sfx2; } catch (e) { }
  // low void drone ambience under the whole boss (two detuned sub sines + filtered rumble)
  function ambStart(level) {
    try {
      const c = actx(); if (!c || AU.amb) return;
      const g = c.createGain(); g.gain.value = 0.0001; g.connect(bossOut() || AU.out || c.destination);
      const o1 = c.createOscillator(), g1 = c.createGain(); o1.type = 'sine'; o1.frequency.value = 46; g1.gain.value = 0.5; o1.connect(g1); g1.connect(g);
      const o2 = c.createOscillator(), g2 = c.createGain(); o2.type = 'sawtooth'; o2.frequency.value = 46.9; g2.gain.value = 0.14; const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 150; o2.connect(f2); f2.connect(g2); g2.connect(g);
      const s = c.createBufferSource(); if (!AU.nbuf) { const len = Math.floor(c.sampleRate * 1.5), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; AU.nbuf = b; } s.buffer = AU.nbuf; s.loop = true; const nf = c.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 130; nf.Q.value = 1.2; const ng = c.createGain(); ng.gain.value = 0.55; s.connect(nf); nf.connect(ng); ng.connect(g);
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.type = 'sine'; lfo.frequency.value = 0.13; lg.gain.value = 0.028; lfo.connect(lg); lg.connect(g.gain);
      o1.start(); o2.start(); s.start(); lfo.start();
      g.gain.exponentialRampToValueAtTime(level == null ? 0.085 : level, c.currentTime + 1.2);
      AU.amb = { g, nodes: [o1, o2, s, lfo] };
    } catch (e) { }
  }
  function ambSet(level) { try { if (AU.amb && AU.ctx) AU.amb.g.gain.setTargetAtTime(level, AU.ctx.currentTime, 0.4); } catch (e) { } }
  function ambStop(immediate) {
    try {
      if (!AU.amb) return; const A = AU.amb; AU.amb = null; const c = AU.ctx;
      if (immediate) {
        if (c) { try { A.g.gain.cancelScheduledValues(c.currentTime); A.g.gain.setValueAtTime(0, c.currentTime); } catch (e) { } }
        try { for (const n of A.nodes) n.stop(0); } catch (e) { } try { A.g.disconnect(); } catch (e) { }
        return;
      }
      if (c) A.g.gain.setTargetAtTime(0.0001, c.currentTime, 0.25);
      setTimeout(() => { try { for (const n of A.nodes) n.stop(); } catch (e) { } try { A.g.disconnect(); } catch (e) { } }, 900);
    } catch (e) { }
  }
  // hard silence: cuts boss music, ambience and every scheduled boss SFX instantly (no fade) - used by UNPLUG ending
  function killAudioHard() {
    try { musicStop(); } catch (e) { }
    try { ambStop(true); } catch (e) { }
    try {
      if (AU.bus) {
        const old = AU.bus; AU.bus = null; const c = AU.ctx;
        if (c) { try { old.gain.cancelScheduledValues(c.currentTime); old.gain.setValueAtTime(0, c.currentTime); } catch (e) { } }
        setTimeout(() => { try { old.disconnect(); } catch (e) { } }, 40);
      }
    } catch (e) { }
  }
  const MUS_BPM = { omen: 126, duel: 146, one: 168, sad: 80, gentle: 92, credits: 122, choice: 82 };
  function musicStart(kind) {
    try {
      const c = actx(); if (!c) return;
      musicStop();
      O.music = { kind: kind, bpm: MUS_BPM[kind] || 124 };
      O.musicTimer = setInterval(() => { try { musicTick(); } catch (e) { } }, 55);
      O.beatT = 0; O.musicStep = 0; O._mNext = 0;
    } catch (e) { }
  }
  function musicStop() { if (O.musicTimer) { clearInterval(O.musicTimer); O.musicTimer = 0; } O.music = null; }
  function musicTick() {
    if (!O.music) return; const c = actx(); if (!c) return;
    const stepDur = 60 / O.music.bpm / 4, now = c.currentTime;
    // >=2s lookahead (timer stays 55ms): hidden-tab timer throttling cannot starve/drop beats, and
    // there is no hidden-stop — the schedule simply stays ahead. Late wake: accumulate missed step
    // durations (musicStep + _mNext advance together, phase kept, no burst replay); >2s behind
    // resyncs to now+0.06 once via the same accumulation. tone()/noise() take relative delays (t below).
    if (!O._mNext || O._mNext < now + 0.06) {
      if (O._mNext) {
        const missed = Math.ceil((now + 0.06 - O._mNext) / stepDur);
        if (missed > 0 && isFinite(missed)) { O.musicStep = (O.musicStep || 0) + missed; O._mNext += missed * stepDur; }
      }
      if (!O._mNext || O._mNext < now + 0.06) O._mNext = now + 0.06;
    }
    let guard = 0;
    while (O._mNext < now + 2.0 && guard++ < 64) {
      const t = Math.max(0, O._mNext - now), st = (O.musicStep || 0), s = st & 15, bar = (st >> 4) & 7, kind = O.music.kind, inten = O.musicIntensity == null ? 0.5 : O.musicIntensity;
      if (kind === 'gentle' || kind === 'choice') {
        const ch = [[220, 261.6, 329.6], [196, 246.9, 293.7], [174.6, 220, 261.6], [164.8, 207.7, 246.9]][bar & 3];
        if (s === 0) { for (const f of ch) tone('triangle', f, f, 3.0, 0.06, t); tone('sine', ch[0] * 0.5, ch[0] * 0.5, 3.2, 0.06, t); }
        if ((s === 4 || s === 10 || (kind === 'gentle' && s === 13)) && O.musicStep % 2 === 0) tone('sine', ch[2] * 2, ch[2] * 1.5, 0.7, 0.045, t);
        O._mNext += stepDur; O.musicStep = st + 1; continue;
      }
      if (kind === 'sad') {
        const ch = [[196, 233.1, 293.7], [174.6, 220, 261.6], [146.8, 196, 246.9], [164.8, 207.7, 261.6]][bar & 3];
        if (s === 0) { for (const f of ch) tone('sine', f, f, 2.6, 0.075, t); tone('triangle', ch[0] * 0.5, ch[0] * 0.5, 2.8, 0.06, t); }
        const ml = [293.7, 329.6, 392, 440, 392, 329.6, 293.7, 261.6];
        if (s % 2 === 0) tone('triangle', ml[(st >> 1) % 8] * 1.0, ml[(st >> 1) % 8], 0.42, 0.04, t);
        O._mNext += stepDur; O.musicStep = st + 1; continue;
      }
      if (kind === 'credits') {
        const mel = [523.3, 659.3, 784, 659.3, 587.3, 698.5, 880, 698.5, 523.3, 587.3, 659.3, 784, 698.5, 659.3, 587.3, 523.3];
        tone('square', mel[st % mel.length], mel[st % mel.length], 0.11, 0.035, t);
        if (s % 4 === 0) tone('sine', 110, 110, 0.2, 0.12, t);
        if (s % 4 === 2) noise(0.04, 0.05, 'highpass', 6000, 7000, t);
        O._mNext += stepDur; O.musicStep = st + 1; continue;
      }
      // ---- shared drum/bass engine for omen / duel / one ----
      const roots = kind === 'one' ? [55, 55, 49, 58.3] : kind === 'duel' ? [55, 55, 65.4, 73.4] : [41.2, 41.2, 36.7, 43.7];
      const root = roots[bar & 3], r2 = root * 2;
      // KICK
      if (kind === 'one') { if (s % 4 === 0 || (inten > 0.55 && (s === 7 || s === 14)) || s === 10) { tone('sine', 96, 34, 0.22, 0.42, t); noise(0.06, 0.14, 'lowpass', 320, 110, t); } }
      else if (kind === 'duel') { if (s % 4 === 0) { tone('sine', 98, 36, 0.24, 0.4, t); noise(0.07, 0.16, 'lowpass', 340, 120, t); } if (s === 10 && (bar & 1)) tone('sine', 90, 36, 0.18, 0.28, t); }
      else { if (s === 0 || s === 8 || s === 11) { tone('sine', 78, 28, 0.34, 0.46, t); noise(0.12, 0.2, 'lowpass', 260, 90, t); } }
      // SNARE / CLAP
      if (kind === 'one' && (s === 4 || s === 12 || (inten > 0.7 && s === 15))) noise(0.12, 0.24, 'bandpass', 1900, 900, t, 1.6);
      else if (kind === 'duel' && (s === 4 || s === 12)) noise(0.1, 0.2, 'bandpass', 2100, 1100, t, 1.5);
      else if (kind === 'omen' && (s === 6 || s === 14)) noise(0.14, 0.2, 'bandpass', 900, 420, t, 1.2);
      // HATS
      if (s % 2 === 1) noise(0.035, kind === 'one' ? 0.09 : 0.06, 'highpass', 6200, 8200, t);
      if (kind === 'one' && inten > 0.45 && s % 4 === 2) noise(0.03, 0.06, 'highpass', 7000, 9000, t);
      // BASS
      if (kind === 'one') { if (s % 2 === 0) tone('sawtooth', r2 * (s % 8 === 6 ? 1.5 : 1), r2, 0.12, 0.16, t, 520, 1.6); }
      else if (kind === 'duel') { if (s % 2 === 0) tone('sawtooth', r2 * (s === 8 ? 1.335 : 1), r2, 0.16, 0.15, t, 460, 1.4); }
      else { if (s === 0 || s === 8) { tone('sawtooth', root, root, 0.9, 0.2, t, 260, 1.2); tone('sine', root, root, 0.9, 0.22, t); } }
      // ARP / LEAD
      if (kind === 'one') {
        const scale = [0, 3, 5, 7, 10, 12, 15, 12, 10, 7, 5, 3];
        if (s % 2 === 0) { const n = scale[(st >> 1) % 12]; tone('sawtooth', 440 * Math.pow(2, n / 12) * 0.5, 440 * Math.pow(2, n / 12) * 0.5, 0.13, inten > 0.35 ? 0.07 : 0.0, t, 2600, 2); }
        if (inten > 0.75 && s % 4 === 3) tone('square', 880 * Math.pow(2, scale[st % 12] / 12), 880 * Math.pow(2, scale[st % 12] / 12), 0.1, 0.035, t, 3200, 2);
        if (s === 0) { tone('sawtooth', 110, 110, 1.0, 0.08, t, 700, 1.2); tone('sawtooth', 164.8, 164.8, 1.0, 0.055, t, 700, 1.2); tone('sine', 329.6, 329.6, 1.0, 0.04, t); }
        if ((st & 63) === 62 || (st & 63) === 63) noise(0.07, 0.24, 'bandpass', 1500, 800, t, 1.5);
      } else if (kind === 'duel') {
        const arp = [0, 7, 12, 15, 12, 7, 3, 7];
        if (s % 2 === 0) tone('triangle', 330 * Math.pow(2, arp[(st >> 1) % 8] / 12) * 0.5, 330 * Math.pow(2, arp[(st >> 1) % 8] / 12) * 0.5, 0.15, 0.07, t);
        if (s === 0) { tone('sawtooth', 146.8, 146.8, 0.8, 0.06, t, 900, 1.2); tone('sawtooth', 220, 220, 0.8, 0.05, t, 900, 1.2); }
        if (s === 3 || s === 11) tone('triangle', 1320, 990, 0.12, 0.06, t);
      } else {
        // omen: dissonant choir pad + distant tolls + glitch ticks
        if (s === 0) { const ch = [[73.4, 110, 146.8, 155.6], [69.3, 103.8, 138.6, 146.8], [61.7, 92.5, 123.5, 130.8], [65.4, 98, 130.8, 138.6]][bar & 3]; for (let i = 0; i < ch.length; i++) tone(i < 2 ? 'sawtooth' : 'triangle', ch[i], ch[i], 2.4, i < 2 ? 0.075 : 0.055, t, i < 2 ? 500 : 0, 1.1); }
        if (s === 10 && (bar & 1) === 0) tone('sine', 880, 660, 0.8, 0.035, t);
        if (s === 5 || s === 13) noise(0.05, 0.10, 'bandpass', 1500 + Math.random() * 2400, 700, t, 3);
        if (s === 8 && inten > 0.6) tone('sine', 146.8, 146.8, 0.5, 0.05, t);
      }
      O._mNext += stepDur; O.musicStep = st + 1;
    }
  }

  /* ---------- boss rig: real part-based animation on the GLB dog (legs / head / tail / body / procedural maw) ---------- */
  function attachMaw(head, hx, hy, hz, toothCount, boneCol, fangBig) {
    try {
      const bone = new THREE.MeshStandardMaterial({ color: boneCol || 0xd9e2ef, roughness: 0.36, metalness: 0.06, emissive: 0x6a7fa8, emissiveIntensity: 0.36 });
      const dark = new THREE.MeshStandardMaterial({ color: 0x9eacc4, roughness: 0.44, metalness: 0.05, emissive: 0x3a4b68, emissiveIntensity: 0.3 });
      const mawM = new THREE.MeshBasicMaterial({ color: 0x070203, toneMapped: false });
      const P = (mx, my, mz) => new THREE.Vector3(mx - hx, my - hy, mz - hz);
      const aim = (mesh, dx, dy, dz) => { mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize()); };
      const gum = (mat, sx, sy, sz, px, py, pz, rz) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), mat); m.scale.set(sx, sy, sz); m.position.copy(P(px, py, pz)); m.rotation.z = rz || 0; head.add(m); return m; };
      const upGum = gum(bone, 0.108, 0.016, 0.050, 0.506, 0.853, 0, -0.11);
      const mawIn = gum(mawM, 0.088, 0.034, 0.044, 0.492, 0.828, 0, -0.14);
      const hinge = P(0.378, 0.820, 0); const jawG = new THREE.Group(); jawG.position.copy(hinge); head.add(jawG);
      const lo = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), bone); lo.scale.set(0.098, 0.019, 0.050); lo.position.set(0.108, -0.022, 0); lo.rotation.z = -0.10; jawG.add(lo);
      const toothG = new THREE.ConeGeometry(1, 1, 5);
      const n = toothCount || 4;
      for (const sz of [-1, 1]) {
        for (let i = 0; i < n; i++) {
          const t = i / (n - 1), x = 0.405 + t * 0.185, y = 0.851 - 0.018 * t, z = sz * (0.063 - 0.018 * t);
          const h = (0.042 + 0.052 * t * t) * (fangBig || 1) * (i === n - 1 ? 1.45 : 1), r = 0.011 + 0.006 * t * t;
          const tu = new THREE.Mesh(toothG, i === n - 1 ? bone : dark); tu.scale.set(r, h, r * 0.8);
          const dir = new THREE.Vector3(0.10 + 0.12 * t, -1, sz * 0.10); aim(tu, dir.x, dir.y, dir.z);
          tu.position.copy(P(x, y, z)).addScaledVector(dir.normalize(), h * 0.42); head.add(tu);
        }
        for (let i = 0; i < n; i++) {
          const t = i / (n - 1), x = 0.432 + t * 0.172, y = 0.797 - 0.010 * t, z = sz * (0.048 - 0.012 * t);
          const h = (0.036 + 0.046 * t * t) * (fangBig || 1) * (i === n - 1 ? 1.4 : 1), r = 0.010 + 0.005 * t * t;
          const tu = new THREE.Mesh(toothG, i === n - 1 ? bone : dark); tu.scale.set(r, h, r * 0.8);
          const dir = new THREE.Vector3(0.08 + 0.10 * t, 1, sz * 0.10); aim(tu, dir.x, dir.y, dir.z);
          tu.position.set(x - 0.378, y - 0.820, z).addScaledVector(dir.normalize(), h * 0.42); jawG.add(tu);
        }
      }
      jawG.rotation.z = -0.08; // closed-ish by default
      return { jawG, mats: [bone, dark] };
    } catch (e) { return null; }
  }
  function makeBossRig(npc, opt) {
    opt = opt || {};
    const R = { npc: npc, ok: false, legs: [], head: null, tail: null, body: null, clone: npc && npc.clone, jaw: null, teeth: [], walkPh: 0 };
    try {
      if (!npc || !npc.clone) return R;
      const g = (n) => npc.clone.getObjectByName(n);
      R.legs = [g('Jazzy_LegFL'), g('Jazzy_LegFR'), g('Jazzy_LegBL'), g('Jazzy_LegBR')].filter(Boolean);
      R.legBase = R.legs.map(l => ({ x: l.rotation.x, y: l.rotation.y, z: l.rotation.z, py: l.position.y }));
      R.head = npc.head || null; R.tail = npc.tail || null; R.body = npc.body || null;
      R.headBase = R.head ? { x: R.head.rotation.x, y: R.head.rotation.y, z: R.head.rotation.z } : null;
      R.tailBase = R.tail ? { x: R.tail.rotation.x, y: R.tail.rotation.y, z: R.tail.rotation.z } : null;
      R.bodyBase = R.body ? { y: R.body.position.y } : null;
      if (R.head && opt.maw !== false) {
        const hx = R.head.position.x, hy = R.head.position.y, hz = R.head.position.z;
        const m = attachMaw(R.head, hx, hy, hz, opt.teeth || 4, opt.boneCol, opt.fang);
        if (m) { R.jaw = m.jawG; R.teeth = m.mats; }
      }
      R.ok = true;
    } catch (e) { }
    return R;
  }
  // Poses the rig: speed = movement speed (0..1), act = {kind,t,tele,total,open,...}, look = extra head pitch
  function poseBossRig(R, dt, speed, act, look, feetOnGround) {
    if (!R || !R.ok) return;
    try {
      const t = totalT, sp = Math.max(0, Math.min(1.4, speed || 0));
      R.walkPh += dt * (2.2 + sp * 10.5);
      const gait = Math.min(1, sp * 1.5);
      const legAmp = 0.12 + 0.72 * gait;
      let lf = Math.sin(R.walkPh) * legAmp * gait, lfr = Math.sin(R.walkPh + 0.35) * legAmp * gait, lb = Math.sin(R.walkPh + Math.PI) * legAmp * gait, lbr = Math.sin(R.walkPh + Math.PI + 0.35) * legAmp * gait;
      let lx = 0, bodyBob = Math.sin(R.walkPh * 2) * 0.014 * gait, headPitch = Math.sin(t * 1.3) * 0.045, headYaw = Math.sin(t * 0.7) * 0.10 * (1 - gait * 0.6), headRoll = Math.sin(t * 1.1) * 0.03;
      let rootPitch = 0, rootRoll = 0, rootY = 0, bodyPitch = 0, bodyScaleY = 1, bodyScaleXZ = 1, tailUp = Math.sin(t * 2.6) * 0.22 + 0.12, jawOpen = 0.02 + 0.03 * Math.sin(t * 1.7), bodyZ = 0;
      // idle breathing: chest swells
      const breathe = 0.5 + 0.5 * Math.sin(t * 2.0);
      bodyScaleY = 1 + 0.018 * breathe;
      if (act) {
        const a = act; const u = Math.max(0, Math.min(1.4, a.t / Math.max(0.05, a.total || 1)));
        const wind = Math.max(0, Math.min(1, a.t / Math.max(0.05, a.tele || 0.7)));        // 0..1 charge-up
        const strike = a.t <= (a.tele || 0.7) ? 0 : Math.max(0, 1 - (a.t - (a.tele || 0.7)) / Math.max(0.18, (a.total || 1) - (a.tele || 0.7))); // 1 at hit -> 0
        const pop = a.t <= (a.tele || 0.7) ? 0 : Math.sin(Math.min(1, (a.t - (a.tele || 0.7)) / Math.max(0.16, (a.total || 1) - (a.tele || 0.7)) * 1.6) * Math.PI);
        const k = a.kind;
        if (k === 'stomp') {
          // rear up high on hind legs, front paws tucked, then crash down with a heavy stomp
          const up = a.t < (a.tele || 0.8) ? wind : Math.max(0, 1 - (a.t - (a.tele || 0.8)) / 0.22);
          rootPitch = -0.62 * up; rootY = 0.82 * up; lf += -1.3 * up; lfr += -1.3 * up; lb += 0.5 * up; lbr += 0.5 * up; headPitch += 0.42 * up - 0.5 * strike; lx = 0.2 * up; tailUp = 0.8 * up;
          rootRoll = Math.sin(a.t * 9) * 0.05 * up;
          if (a.t >= (a.tele || 0.8)) { lf += 0.78 * strike; lfr += 0.78 * strike; rootPitch += 0.25 * strike; }
        } else if (k === 'sweep') {
          rootY = 0.24 * wind; rootRoll = Math.sin(a.t * 7.2) * 0.15 * (0.4 + 0.6 * wind); rootPitch = -0.14 * wind; headYaw += Math.sin(a.t * 5.2) * 0.85 * (0.35 + 0.65 * wind); headPitch -= 0.28 * wind; jawOpen = 0.26 + 0.2 * wind; tailUp = 0.72;
          lf += Math.sin(a.t * 7.2) * 0.45 * wind; lfr += -Math.sin(a.t * 7.2) * 0.45 * wind;
        } else if (k === 'spin') {
          const u2 = Math.max(0, Math.min(1, (a.t - ((a.tele || 0.8) - 0.32)) / 0.46)); if (a.t > (a.tele || 0.8) - 0.32) lx += u2 * Math.PI * 2;
          rootY = 0.32 * Math.sin(u2 * Math.PI); rootRoll = Math.sin(u2 * Math.PI * 2) * 0.22; rootPitch = -0.12 * Math.sin(u2 * Math.PI); tailUp = 0.85; lf += 0.5 * Math.sin(u2 * Math.PI); lfr += 0.5 * Math.sin(u2 * Math.PI);
        } else if (k === 'paw') {
          rootY = 0.45 * Math.abs(Math.sin(a.t * 6.2)) * Math.max(0.18, strike + wind * 0.5); rootPitch = -0.22 * wind;
          lf += -1.35 * Math.sin(a.t * 9.0) * Math.max(0.22, wind); lfr += -1.35 * Math.sin(a.t * 9.0 + 2.6) * Math.max(0.22, wind);
          headPitch -= 0.3 * wind; jawOpen = 0.32 + 0.2 * wind; tailUp = 0.82; rootRoll = Math.sin(a.t * 9) * 0.06 * wind;
        } else if (k === 'rear') {
          const up = Math.max(wind, strike * 0.75); rootPitch = -0.64 * up; rootY = 0.66 * up; lf += -1.05 * up; lfr += -1.05 * up; lb += 0.45 * up; lbr += 0.45 * up;
          headPitch += 0.8 * wind - 0.95 * strike; jawOpen = 0.24 + 0.55 * wind + 0.3 * strike; headRoll = Math.sin(a.t * 9) * 0.12 * wind; tailUp = 0.86;
          bodyScaleY *= 1 + 0.10 * wind;
        } else if (k === 'charge') {
          const p = 1 - 0.18 * wind + 0.14 * strike; bodyScaleY *= p; bodyScaleXZ = 1 + 0.08 * wind; rootY = Math.sin(a.t * 28) * 0.04; rootPitch = 0.12 * wind; headPitch -= 0.34 * wind; lx += Math.sin(a.t * 34) * 0.045 * wind; jawOpen = 0.2 + 0.16 * wind; tailUp = 0.66 + 0.32 * wind;
        } else if (k === 'suck') {
          rootPitch = 0.25 * wind; rootY = -0.27 * wind; headPitch += 0.56 * wind; jawOpen = 0.2 + 0.42 * wind; lx += Math.sin(a.t * 24) * 0.09 * wind; tailUp = 0.75 + 0.3 * Math.sin(a.t * 12); bodyScaleY *= 1 + 0.06 * wind;
        } else if (k === 'leap') {
          const jump = Math.max(0, Math.min(1, (a.t - ((a.tele || 0.8) - 0.26)) / 0.64)); const arc = Math.sin(jump * Math.PI);
          rootPitch = -0.68 * jump * (1 - jump) * 2.0; rootY = 1.38 * arc; lf += 1.25 * arc; lfr += 1.25 * arc; lb += -1.35 * arc; lbr += -1.35 * arc; headPitch -= 0.36 * arc; jawOpen = 0.4 * arc + 0.08; tailUp = 0.95 * arc;
        } else if (k === 'roar') {
          const up = Math.max(wind, strike * 0.8); rootPitch = -0.46 * up; rootY = 0.34 * up; rootRoll = Math.sin(a.t * 11) * 0.055 * up; headPitch += 0.96 * wind - 0.42 * strike; jawOpen = 0.2 + 0.62 * wind + 0.2 * strike; lx += Math.sin(a.t * 36) * 0.035 * wind; lf += -0.46 * up; lfr += -0.46 * up; lb += 0.2 * up; lbr += 0.2 * up; tailUp = 0.9; bodyScaleY *= 1 + 0.12 * wind;
        } else if (k === 'dash') {
          const u2 = Math.max(0, Math.min(1, a.t / Math.max(0.2, a.total || 1))); rootPitch = 0.32 * Math.sin(u2 * Math.PI); lx += Math.sin(a.t * 20) * 0.24 * Math.sin(u2 * Math.PI); rootY = 0.38 * Math.abs(Math.sin(a.t * 16)) * Math.sin(u2 * Math.PI);
          lf += Math.sin(a.t * 26) * 1.15; lfr += Math.sin(a.t * 26 + 0.4) * 1.15; lb += Math.sin(a.t * 26 + Math.PI) * 1.15; lbr += Math.sin(a.t * 26 + Math.PI + 0.4) * 1.15; headPitch -= 0.24; jawOpen = 0.3; tailUp = 0.95;
        }
      }
      rootY += Math.abs(Math.sin(R.walkPh)) * 0.024 * gait;
      R.rootPitch = rootPitch; R.rootRoll = rootRoll; R.rootY = rootY; R.lx = lx || 0;
      // apply legs
      const ls = [lf, lfr, lb, lbr];
      for (let i = 0; i < R.legs.length; i++) {
        const l = R.legs[i], b = R.legBase[i];
        l.rotation.x = b.x + (i < 2 ? -headRoll * 0.2 : 0);
        l.rotation.z = b.z + (ls[i] || 0);
        l.position.y = b.py + (i < 2 ? -0.01 * bodyScaleY * breathe : 0);
      }
      if (R.head) { R.head.rotation.x = R.headBase.x + headRoll; R.head.rotation.y = R.headBase.y + headYaw; R.head.rotation.z = R.headBase.z + headPitch + (look || 0); }
      if (R.tail) { R.tail.rotation.y = R.tailBase.y + Math.sin(t * (2.2 + sp * 5)) * (0.30 + 0.26 * gait); R.tail.rotation.z = R.tailBase.z + tailUp; }
      if (R.body) {
        R.body.position.y = R.bodyBase.y + bodyBob; R.body.rotation.z = bodyPitch + rootPitch * 0.25;
        if (R.bodyBase.sy == null) R.bodyBase.sy = R.body.scale.y / bodyScaleY;
        R.body.scale.y = R.bodyBase.sy * bodyScaleY;
        R.body.scale.x = (R.bodyBase.sx == null ? (R.bodyBase.sx = R.body.scale.x) : R.bodyBase.sx) * bodyScaleXZ;
        R.body.scale.z = (R.bodyBase.sz == null ? (R.bodyBase.sz = R.body.scale.z) : R.bodyBase.sz) * bodyScaleXZ;
      }
      if (R.jaw) R.jaw.rotation.z = 0.02 - jawOpen;
      if (R.teeth && R.teeth.length) { const glow = 0.4 + 0.25 * Math.sin(t * 3.1) + (act ? 0.65 * Math.min(1, act.t / Math.max(0.2, act.tele)) : 0); R.teeth[0].emissiveIntensity = glow; }
      if (R.bodyBase) R._bodyScaleY = bodyScaleY;
    } catch (e) { }
  }

  /* ---------- 3D particle FX (sparks, dust, bolts, shock rings) ---------- */
  function fxGroup() { return (O.phase === 3 && O.space && O.mode !== 'cannon' && O.mode !== 'p3cut' && O.mode !== 'p4') ? O.space : O.arena; }
  function fxOrigin() { const G = fxGroup(); return (G && G.position) ? G.position.clone() : new THREE.Vector3(); }
  function spawnSparks3D(x, y, z, n, color, speed, life, grav) {
    try {
      const G = fxGroup(); if (!G) return; const off = fxOrigin();
      const mat = new THREE.MeshBasicMaterial({ color: color || 0xffffff, toneMapped: false, transparent: true, opacity: 1 });
      const geo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
      for (let i = 0; i < (n || 8); i++) {
        const m = new THREE.Mesh(geo, mat.clone());
        const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2, sp = (speed || 5) * (0.4 + Math.random() * 0.8);
        m.position.set(x + (Math.random() - 0.5) * 0.3, y + (Math.random() - 0.5) * 0.3, z + (Math.random() - 0.5) * 0.3);
        if (off) m.position.sub(off);
        G.add(m);
        (O.sparks = O.sparks || []).push({ m, vx: Math.cos(a) * Math.cos(b) * sp, vy: Math.sin(b) * sp + 2.2, vz: Math.sin(a) * Math.cos(b) * sp, ttl: (life || 0.6) * (0.5 + Math.random() * 0.8), max: life || 0.6, g: grav == null ? 9 : grav });
      }
    } catch (e) { }
  }
  function spawnDustRing(x, z, r, n, color) {
    try {
      const G = fxGroup(); if (!G) return; const off = fxOrigin();
      const geo = new THREE.RingGeometry(0.8, 1.0, 28);
      for (let i = 0; i < (n || 5); i++) {
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: color || 0xb8c8e8, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
        const a = Math.random() * Math.PI * 2, rr = r * (0.5 + Math.random() * 0.5);
        m.rotation.x = -Math.PI / 2; m.scale.setScalar(0.25);
        m.position.set(x + Math.cos(a) * rr, 0.06 + i * 0.004, z + Math.sin(a) * rr);
        if (off) m.position.sub(off); G.add(m);
        (O.dustPuffs = O.dustPuffs || []).push({ m, t: 0, dur: 0.45 + Math.random() * 0.3, r0: 0.3, r1: 1.1 + Math.random() * 1.2 });
      }
    } catch (e) { }
  }
  function spawnBolt(x1, y1, z1, x2, y2, z2, color, width, segs) {
    try {
      const G = fxGroup(); if (!G) return; const off = fxOrigin();
      const n = segs || 7, col = color || 0xdff0ff;
      const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
      let prev = new THREE.Vector3(x1, y1, z1);
      for (let i = 1; i <= n; i++) {
        const k = i / n; const p = new THREE.Vector3(x1 + (x2 - x1) * k, y1 + (y2 - y1) * k, z1 + (z2 - z1) * k);
        if (i < n) { p.x += (Math.random() - 0.5) * 1.3; p.y += (Math.random() - 0.5) * 1.0; p.z += (Math.random() - 0.5) * 1.3; }
        const dir = p.clone().sub(prev), len = dir.length() || 0.01;
        const m = new THREE.Mesh(new THREE.BoxGeometry(width || 0.10, width || 0.10, len), mat.clone());
        m.position.copy(prev).add(p).multiplyScalar(0.5); m.lookAt(p); if (off) m.position.sub(off);
        G.add(m); (O.bolts = O.bolts || []).push({ m, ttl: 0.22, max: 0.22 });
        prev = p;
      }
    } catch (e) { }
  }
  function tickSparks(dt) {
    try {
      if (O.sparks && O.sparks.length) {
        for (let i = O.sparks.length - 1; i >= 0; i--) {
          const p = O.sparks[i]; p.ttl -= dt;
          if (p.ttl <= 0) { try { (p.m.parent || O.arena).remove(p.m); p.m.material.dispose(); } catch (e) { } O.sparks.splice(i, 1); continue; }
          p.vy -= p.g * dt; p.m.position.x += p.vx * dt; p.m.position.y = Math.max(0.03, p.m.position.y + p.vy * dt); p.m.position.z += p.vz * dt;
          const k = Math.max(0, p.ttl / p.max); p.m.material.opacity = k; p.m.scale.setScalar(0.5 + k);
        }
      }
      if (O.dustPuffs && O.dustPuffs.length) {
        for (let i = O.dustPuffs.length - 1; i >= 0; i--) {
          const d = O.dustPuffs[i]; d.t += dt; const k = Math.min(1, d.t / d.dur);
          try { d.m.scale.setScalar(d.r0 + (d.r1 - d.r0) * k); d.m.material.opacity = 0.42 * (1 - k); } catch (e) { }
          if (k >= 1) { try { (d.m.parent || O.arena).remove(d.m); d.m.geometry.dispose(); d.m.material.dispose(); } catch (e) { } O.dustPuffs.splice(i, 1); }
        }
      }
      if (O.bolts && O.bolts.length) {
        for (let i = O.bolts.length - 1; i >= 0; i--) {
          const b = O.bolts[i]; b.ttl -= dt;
          try { b.m.material.opacity = Math.max(0, 0.9 * (b.ttl / b.max)); } catch (e) { }
          if (b.ttl <= 0) { try { (b.m.parent || O.arena).remove(b.m); b.m.geometry.dispose(); b.m.material.dispose(); } catch (e) { } O.bolts.splice(i, 1); }
        }
      }
    } catch (e) { }
  }
  function clearSparks() { try { for (const p of O.sparks || []) { (p.m.parent || O.arena).remove(p.m); } O.sparks = []; } catch (e) { } try { for (const d of O.dustPuffs || []) { (d.m.parent || O.arena).remove(d.m); } O.dustPuffs = []; } catch (e) { } try { for (const b of O.bolts || []) { (b.m.parent || O.arena).remove(b.m); } O.bolts = []; } catch (e) { } }

  /* ---------- 3D build ---------- */
  function setupArena() {
    if (O.arena) return O.arena;
    const G = new THREE.Group(); G.position.set(AX, 0, AZ); G.visible = false; scene.add(G); O.arena = G;
    const platM = new THREE.MeshStandardMaterial({ color: 0x0c0f18, roughness: 0.74, metalness: 0.28, emissive: 0x05070c, emissiveIntensity: 0.45, envMapIntensity: 0.4 });
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 14.2, 0.6, 56), platM); plat.position.y = -0.3; G.add(plat);
    const rimM = new THREE.MeshBasicMaterial({ color: 0xeaf4ff, toneMapped: false });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(13.45, 0.045, 8, 96), rimM); rim.rotation.x = Math.PI / 2; rim.position.y = 0.02; G.add(rim);
    // glowing cracks in the void floor
    const crackG = new THREE.Group(); G.add(crackG);
    const cm = new THREE.MeshBasicMaterial({ color: 0xbfd8ff, toneMapped: false, transparent: true, opacity: 0.42 });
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
    // --- stage dressing: glowing floor sigils, obsidian monoliths, drifting embers, eclipse halo behind the boss ---
    try {
      const runes = new THREE.Group(); G.add(runes); O.floorRunes = runes;
      const ringMat = (op) => new THREE.MeshBasicMaterial({ color: 0xcfe2ff, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      for (const [rad, tube, op] of [[4.6, 0.022, 0.22], [8.8, 0.02, 0.16], [12.6, 0.032, 0.32]]) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(rad, tube, 6, 96), new THREE.MeshBasicMaterial({ color: 0x9ec2ff, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); t.rotation.x = Math.PI / 2; t.position.y = 0.03; runes.add(t);
      }
      for (let i = 0; i < 24; i++) {
        const a = i / 24 * Math.PI * 2, long = i % 3 === 0;
        const tick = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, long ? 1.1 : 0.5), ringMat(long ? 0.26 : 0.15));
        tick.position.set(Math.cos(a) * (long ? 9.9 : 12.0), 0.03, Math.sin(a) * (long ? 9.9 : 12.0)); tick.rotation.y = -a; runes.add(tick);
      }
      for (let i = 0; i < 6; i++) { // inner hexagram spokes
        const a = i / 6 * Math.PI * 2 + 0.26;
        const sLine = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 8.64), ringMat(0.07));
        sLine.position.set(Math.cos(a) * 4.4, 0.03, Math.sin(a) * 4.4); sLine.rotation.y = -a + Math.PI / 2; runes.add(sLine);
      }
      // monoliths around the arena rim
      const stone = new THREE.MeshStandardMaterial({ color: 0x070a11, roughness: 0.7, metalness: 0.28, emissive: 0x04060b, emissiveIntensity: 0.5 });
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2 + 0.13, rad = 16.6 + (i % 3) * 1.4, h = 5.2 + ((i * 7) % 5) * 1.25;
        const p = new THREE.Group(); p.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad); p.rotation.y = -a; p.rotation.z = ((i % 2) ? 1 : -1) * 0.05;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(1.25, h, 0.55), stone); slab.position.y = h / 2 - 0.3; p.add(slab);
        const peak = new THREE.Mesh(new THREE.ConeGeometry(0.88, 1.5, 4), stone); peak.position.y = h - 0.1 + 0.45; peak.rotation.y = Math.PI / 4; p.add(peak);
        for (const sx of [-0.56, 0.56]) { const edge = new THREE.Mesh(new THREE.BoxGeometry(0.03, h * 0.86, 0.03), ringMat(0.20)); edge.position.set(sx, h * 0.47 - 0.1, -0.29); p.add(edge); }
        const sig = new THREE.Mesh(new THREE.BoxGeometry(0.07, h * 0.45, 0.04), ringMat(0.16)); sig.position.set(0, h * 0.5, -0.3); p.add(sig);
        G.add(p);
      }
      // drifting embers / void motes
      try {
        const EN = 170, ep = new Float32Array(EN * 3);
        for (let i = 0; i < EN; i++) { const a = Math.random() * Math.PI * 2, rr = 2 + Math.random() * 15; ep[i * 3] = Math.cos(a) * rr; ep[i * 3 + 1] = 0.2 + Math.random() * 8.5; ep[i * 3 + 2] = Math.sin(a) * rr; }
        const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
        O.embers = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xa9c6ff, size: 0.042, transparent: true, opacity: 0.42, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); G.add(O.embers);
      } catch (e) { }
      // eclipse halo behind the boss
      if (glowTex()) {
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x6f8fd8, transparent: true, opacity: 0.10, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        halo.position.set(0, 3.2, -11.5); halo.scale.set(9.5, 8.2, 1); G.add(halo); O.eclipseHalo = halo;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.035, 8, 96), ringMat(0.42)); ring.position.set(0, 3.2, -11.3); G.add(ring); O.eclipseRing = ring;
        const ring2 = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.018, 8, 96), ringMat(0.22)); ring2.position.set(0, 3.2, -11.2); G.add(ring2); O.eclipseRing2 = ring2;
      }
    } catch (e) { }
    // --- sky dome, overhead reality-engine grid, textured obsidian floor ---
    try {
      const skyCv = document.createElement('canvas'); skyCv.width = 1024; skyCv.height = 512; const sx = skyCv.getContext('2d');
      const grd = sx.createLinearGradient(0, 0, 0, 512); grd.addColorStop(0, '#02030a'); grd.addColorStop(0.55, '#050818'); grd.addColorStop(0.8, '#0a1430'); grd.addColorStop(1, '#02030a'); sx.fillStyle = grd; sx.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 26; i++) { const x = Math.random() * 1024, y = 80 + Math.random() * 300, r = 60 + Math.random() * 180; const g = sx.createRadialGradient(x, y, 0, x, y, r); const col = i % 3 === 0 ? '90,60,200' : (i % 3 === 1 ? '40,90,180' : '140,60,120'); g.addColorStop(0, 'rgba(' + col + ',' + (0.10 + Math.random() * 0.12) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)'); sx.fillStyle = g; sx.fillRect(x - r, y - r, r * 2, r * 2); }
      for (let i = 0; i < 900; i++) { const x = Math.random() * 1024, y = Math.random() * 512, r = Math.random() < 0.08 ? 1.6 : 0.8; sx.fillStyle = 'rgba(220,235,255,' + (0.35 + Math.random() * 0.65) + ')'; sx.beginPath(); sx.arc(x, y, r, 0, 6.3); sx.fill(); }
      sx.font = '700 11px Consolas,monospace'; for (let i = 0; i < 40; i++) { sx.fillStyle = 'rgba(110,170,255,' + (0.10 + Math.random() * 0.16) + ')'; for (let j = 0; j < 9; j++) { sx.fillText(Math.random() < 0.5 ? '0' : '1', i * 26 + Math.random() * 4, 320 + j * 18 + Math.random() * 6); } }
      const skyTex = new THREE.CanvasTexture(skyCv); skyTex.colorSpace = THREE.SRGBColorSpace;
      const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 32, 20), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, toneMapped: false })); sky.rotation.y = 0.9; sky.position.y = 10; G.add(sky); O.arenaSky = sky;
      const grid = new THREE.Group(); G.add(grid); O.skyGrid = grid;
      const gridMat = new THREE.MeshBasicMaterial({ color: 0x5f8fd8, wireframe: true, transparent: true, opacity: 0.14, depthWrite: false, toneMapped: false });
      const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(19, 2), gridMat); dome.position.y = 16.5; dome.scale.set(1.4, 0.42, 1.4); grid.add(dome);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(16.5, 0.06, 6, 96), new THREE.MeshBasicMaterial({ color: 0x9fc8ff, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); ring.rotation.x = Math.PI / 2; ring.position.y = 11.5; grid.add(ring);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(11.5, 0.04, 6, 80), new THREE.MeshBasicMaterial({ color: 0x7fb0ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); ring2.rotation.x = Math.PI / 2; ring2.position.y = 14.5; grid.add(ring2);
      // textured floor overlay (obsidian tiles + glowing seams)
      const fcv = document.createElement('canvas'); fcv.width = fcv.height = 512; const fx2 = fcv.getContext('2d');
      fx2.fillStyle = '#0a0d16'; fx2.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 3200; i++) { const x = Math.random() * 512, y = Math.random() * 512, q = Math.random(); fx2.fillStyle = q < 0.5 ? 'rgba(4,5,10,0.5)' : 'rgba(56,70,104,' + (0.05 + Math.random() * 0.12) + ')'; fx2.fillRect(x, y, 1 + Math.random() * 2, 1 + Math.random() * 2); }
      fx2.strokeStyle = 'rgba(120,165,255,0.26)'; fx2.lineWidth = 2; for (let i = 0; i <= 8; i++) { fx2.beginPath(); fx2.moveTo(i * 64, 0); fx2.lineTo(i * 64, 512); fx2.stroke(); fx2.beginPath(); fx2.moveTo(0, i * 64); fx2.lineTo(512, i * 64); fx2.stroke(); }
      fx2.strokeStyle = 'rgba(180,210,255,0.14)'; fx2.lineWidth = 1; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { if ((i + j) % 2 === 0) fx2.strokeRect(i * 64 + 9, j * 64 + 9, 46, 46); }
      try {
        const ft = new THREE.CanvasTexture(fcv); ft.colorSpace = THREE.SRGBColorSpace; ft.wrapS = ft.wrapT = THREE.RepeatWrapping; ft.repeat.set(3, 3); ft.anisotropy = 4;
        const topMat = platM.clone(); topMat.map = ft; topMat.color = new THREE.Color(0xa8b8d8); topMat.roughness = 0.6; topMat.metalness = 0.34; topMat.needsUpdate = true;
        const discTop = new THREE.Mesh(new THREE.CircleGeometry(13.42, 56), topMat); discTop.rotation.x = -Math.PI / 2; discTop.position.y = 0.012; G.add(discTop);
      } catch (e) { }
    } catch (e) { }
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
    try { const sp = new THREE.SpotLight(0xe8f2ff, 1.9, 42, Math.PI / 5.5, 0.6, 1.1); sp.position.set(0.8, 8.5, 0.5); sp.target.position.set(0, 1.2, -7); G.add(sp); G.add(sp.target); } catch (e) { }
    return G;
  }
  function buildBossJazzy() {
    if (O.boss) return O.boss;
    const G = setupArena(); const root = new THREE.Group(); root.name = 'bossQuestionJazzy';
    let npc = null;
    try { if (typeof chBuildJazzyNPC === 'function' && typeof chJazzyReady === 'function' && chJazzyReady()) npc = chBuildJazzyNPC({ scale: 4.0, name: 'BossJazzy', cast: false }); } catch (e) { }
    if (npc && npc.root) {
      root.add(npc.root);
      try {
        const head = npc.head || npc.model; const em = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
        for (const sz of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), em); if (npc.head) e.position.set(0.452 - npc.head.position.x, 0.921 - npc.head.position.y, sz * 0.052 - npc.head.position.z); else e.position.set(0.452, 0.921, sz * 0.052); e.scale.set(1, 1.12, 0.9); head.add(e); }
      } catch (e) { }
      O.bossHead = npc.head || null; O.bossNpc = npc;
      O.bossRig = makeBossRig(npc, { teeth: 4, fang: 1.12 });
      // dedicated cold key light that follows the boss so he always reads as a lit threat while hovering (P2)
      try { const bl = new THREE.PointLight(0xd8e4ff, 9, 8.5, 1.25); bl.position.set(0.5, 3.4, 2.8); root.add(bl); const bl2 = new THREE.PointLight(0xff5a2a, 4, 9, 1.3); bl2.position.set(-1.2, 2.0, -2.2); root.add(bl2); } catch (e) { }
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
    const scale = 16.0;
    let npc = null;
    try { if (typeof chBuildJazzyNPC === 'function' && typeof chJazzyReady === 'function' && chJazzyReady()) npc = chBuildJazzyNPC({ scale: scale, name: 'TheOneModel', cast: false }); } catch (e) { }
    if (npc && npc.root) {
      root.add(npc.root);
      const head = npc.head || npc.model;
      const model = npc.model;
      const hx = head ? head.position.x : 0, hy = head ? head.position.y : 0, hz = head ? head.position.z : 0;
      // head-relative placement: model coords -> head local (same convention as the dog's real eyes)
      const hPos = (mx, my, mz) => new THREE.Vector3(mx - hx, my - hy, mz - hz);
      const headAttach = (mesh, mx, my, mz) => { mesh.position.copy(hPos(mx, my, mz)); head.add(mesh); return mesh; };
      const aim = (mesh, dx, dy, dz) => { mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize()); return mesh; };

      // --- neat cosmic mane + spine ridge (no random cone soup) ---
      try {
        const furD = new THREE.MeshStandardMaterial({ color: 0x3c170b, roughness: 0.92, metalness: 0.0, emissive: 0x1c0a04, emissiveIntensity: 0.45 });
        const furL = new THREE.MeshStandardMaterial({ color: 0x7a3416, roughness: 0.88, metalness: 0.0, emissive: 0x2a0e04, emissiveIntensity: 0.42 });
        const furW = new THREE.MeshStandardMaterial({ color: 0xc9b6a0, roughness: 0.8, metalness: 0.0, emissive: 0x3a3026, emissiveIntensity: 0.5 });
        const mkTuft = (mat, len, rad, x, y, z, dx, dy, dz, seg) => {
          const m = new THREE.Mesh(new THREE.ConeGeometry(rad, len, seg || 6), mat);
          m.position.set(x, y, z); aim(m, dx, dy, dz); model.add(m); return m;
        };
        // mane: fan of long feathers around the neck, swept back behind the head
        const MN = 22;
        for (let i = 0; i < MN; i++) {
          const a = (i / MN) * Math.PI * 2, len = 0.21 + 0.07 * Math.abs(Math.sin(i * 2.3)), rad = 0.034 + 0.01 * Math.abs(Math.cos(i * 1.7));
          const y = 0.83 + Math.cos(a) * 0.205, z = Math.sin(a) * 0.205;
          const mat = i % 4 === 0 ? furL : (i % 4 === 2 ? furW : furD);
          mkTuft(mat, len, rad, -0.05 + 0.02 * Math.sin(i * 1.3), y, z, -0.82, Math.cos(a) * 0.60 + 0.10, Math.sin(a) * 0.60);
        }
        // second shorter layer for a fuller ruff
        for (let i = 0; i < 16; i++) {
          const a = ((i + 0.5) / 16) * Math.PI * 2, len = 0.15 + 0.04 * Math.abs(Math.sin(i * 1.9));
          const y = 0.84 + Math.cos(a) * 0.16, z = Math.sin(a) * 0.16;
          mkTuft(i % 3 === 0 ? furL : furD, len, 0.03, 0.02, y, z, -0.55, Math.cos(a) * 0.72 + 0.05, Math.sin(a) * 0.72);
        }
        // dorsal ridge along the back
        for (let i = 0; i < 9; i++) {
          const t = i / 8, x = 0.10 - t * 0.66, y = 0.90 - 0.11 * t * t - 0.04 * t, len = 0.13 - 0.05 * t;
          mkTuft(i % 2 ? furD : furL, len, 0.032, x, y, (i % 2 ? 0.035 : -0.035), -0.55, 0.85, (i % 2 ? 0.18 : -0.18));
        }
        // cheek tufts
        for (const sz of [-1, 1]) for (let i = 0; i < 4; i++) {
          const x = 0.24 - i * 0.075, y = 0.86 - i * 0.045;
          mkTuft(i % 2 ? furL : furD, 0.17 - i * 0.015, 0.03, x, y, sz * (0.17 + i * 0.012), -0.55, -0.10 - i * 0.06, sz * 0.82);
        }
      } catch (e) { }

      // --- bone-white draconic maw with a hinged lower jaw + rows of jagged fangs ---
      try {
        const boneM = new THREE.MeshStandardMaterial({ color: 0xeef3fa, roughness: 0.34, metalness: 0.06, emissive: 0x9db4d8, emissiveIntensity: 0.55 });
        const boneDim = new THREE.MeshStandardMaterial({ color: 0xb9c4d6, roughness: 0.42, metalness: 0.05, emissive: 0x4c5f80, emissiveIntensity: 0.45 });
        const mawM = new THREE.MeshBasicMaterial({ color: 0x070203, toneMapped: false });
        const gum = (mat, sx, sy, sz, px, py, pz, rz) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), mat); m.scale.set(sx, sy, sz); m.position.copy(hPos(px, py, pz)); m.rotation.z = rz || 0; head.add(m); return m; };
        gum(boneM, 0.118, 0.024, 0.060, 0.502, 0.854, 0, -0.11);          // upper lip / gum line
        gum(mawM, 0.092, 0.040, 0.050, 0.492, 0.826, 0, -0.14);           // dark maw interior
        // hinged lower jaw group pivots at the jaw hinge
        const hinge = hPos(0.378, 0.820, 0); const jawG = new THREE.Group(); jawG.position.copy(hinge); head.add(jawG);
        const lo = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), boneM); lo.scale.set(0.112, 0.027, 0.062); lo.position.set(0.108, -0.022, 0); lo.rotation.z = -0.10; jawG.add(lo);
        const loDark = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), boneDim); loDark.scale.set(0.10, 0.018, 0.048); loDark.position.set(0.104, -0.040, 0); loDark.rotation.z = -0.10; jawG.add(loDark);
        const toothG = new THREE.ConeGeometry(1, 1, 6);
        // upper fangs (attached to head): 5 per side, biggest at the snout tip
        for (const sz of [-1, 1]) {
          const xs = [0.398, 0.446, 0.494, 0.542, 0.588], hs = [0.050, 0.064, 0.078, 0.070, 0.108], rs = [0.014, 0.015, 0.016, 0.015, 0.020];
          for (let i = 0; i < xs.length; i++) {
            const t = i / (xs.length - 1), x = xs[i], y = 0.852 - 0.018 * t, z = sz * (0.064 - 0.018 * t);
            const tu = new THREE.Mesh(toothG, i === 4 ? boneM : boneDim); tu.scale.set(rs[i], hs[i], rs[i] * 0.82);
            const dir = new THREE.Vector3(0.10 + 0.10 * t, -1, sz * 0.10); aim(tu, dir.x, dir.y, dir.z);
            tu.position.copy(hPos(x, y, z)).addScaledVector(dir.normalize(), hs[i] * 0.42); head.add(tu);
          }
        }
        // lower fangs (attached to the hinged jaw)
        for (const sz of [-1, 1]) {
          const xs = [0.428, 0.474, 0.520, 0.564, 0.604], hs = [0.042, 0.055, 0.068, 0.074, 0.094], rs = [0.013, 0.014, 0.015, 0.015, 0.019];
          for (let i = 0; i < xs.length; i++) {
            const t = i / (xs.length - 1), x = xs[i], y = 0.796 - 0.010 * t, z = sz * (0.050 - 0.013 * t);
            const tu = new THREE.Mesh(toothG, i === 4 ? boneM : boneDim); tu.scale.set(rs[i], hs[i], rs[i] * 0.82);
            const dir = new THREE.Vector3(0.08 + 0.10 * t, 1, sz * 0.10); aim(tu, dir.x, dir.y, dir.z);
            tu.position.set(x - 0.378, y - 0.820, z).addScaledVector(dir.normalize(), hs[i] * 0.42); jawG.add(tu);
          }
        }
        jawG.rotation.z = -0.14; O.oneJaw = jawG;
      } catch (e) { }

      // --- burning white eyes + bloom ---
      try {
        const em = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
        for (const sz of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 12), em); e.position.copy(hPos(0.452, 0.921, sz * 0.052)); e.scale.set(1.15, 1.2, 0.95); head.add(e); }
        const gt = glowTex();
        for (const sz of [-1, 1]) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); sp.position.copy(hPos(0.455, 0.923, sz * 0.052)); sp.scale.set(0.26, 0.26, 1); head.add(sp); }
      } catch (e) { }
      O.oneHead = head; O.oneNpc = npc; O.oneBody = npc.body || model; O.oneScale = scale;
      O.oneRig = makeBossRig(npc, { maw: false });
    } else {
      const fur = new THREE.MeshStandardMaterial({ color: 0x4a1b0a, roughness: 0.9 });
      const h = new THREE.Mesh(new THREE.SphereGeometry(1.3, 20, 16), fur); h.position.y = 1.5; root.add(h);
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.22, 1.4), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); jaw.position.set(0, 1.15, -1.15); root.add(jaw);
      for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); e.position.set(sx * 0.45, 1.85, -1.05); root.add(e); }
      O.oneNpc = null; O.oneScale = 8.4;
    }
    // cosmic halo behind the head + soft aura shell
    try {
      const halo = new THREE.Mesh(new THREE.TorusGeometry(1.25 * scale * 0.62, 0.018 * scale, 8, 72), new THREE.MeshBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      halo.position.set(0, 0.86 * scale, -0.55 * scale); halo.rotation.x = 0.06; root.add(halo); O.oneHalo = halo;
      const halo2 = new THREE.Mesh(new THREE.TorusGeometry(1.25 * scale * 0.78, 0.008 * scale, 6, 72), new THREE.MeshBasicMaterial({ color: 0xff8a6a, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      halo2.position.set(0, 0.86 * scale, -0.58 * scale); halo2.rotation.x = -0.05; root.add(halo2); O.oneHalo2 = halo2;
    } catch (e) { }
    const auraM = new THREE.MeshBasicMaterial({ color: 0xcfe4ff, transparent: true, opacity: 0.03, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide, toneMapped: false });
    const aura = new THREE.Mesh(new THREE.SphereGeometry(1.05 * scale, 20, 14), auraM); aura.position.y = 0.72 * scale; root.add(aura); O.oneAura = aura;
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
      const wmDim = new THREE.MeshBasicMaterial({ color: 0x8fa2bd, toneMapped: false });
      const dm = new THREE.MeshStandardMaterial({ color: 0x20242e, roughness: 0.45, metalness: 0.65 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.46), dm); body.position.set(0.02, -0.02, -0.12); g.add(body);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.035, 0.34), wm); top.position.set(0.02, 0.05, -0.14); g.add(top);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.018, 0.40), wmDim); rail.position.set(0.02, 0.074, -0.16); g.add(rail);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.36, 12), wm); barrel.rotation.x = Math.PI / 2; barrel.position.set(0.02, 0.01, -0.48); g.add(barrel);
      const barrel2 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.10, 12), dm); barrel2.rotation.x = Math.PI / 2; barrel2.position.set(0.02, 0.01, -0.62); g.add(barrel2);
      for (let i = 0; i < 3; i++) { const v = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.014, 0.03), wmDim); v.position.set(0.02, 0.035 + i * 0.022, -0.30 - i * 0.03); g.add(v); }
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.22, 0.11), dm); grip.position.set(0.02, -0.17, 0.04); grip.rotation.x = 0.26; g.add(grip);
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.04, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); glow.position.set(0.02, 0.01, -0.68); g.add(glow);
      // muzzle flash star (only visible for a split second when firing)
      let flash = null;
      try { flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xdff0ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); flash.position.set(0.02, 0.01, -0.74); flash.scale.set(0.4, 0.4, 1); g.add(flash); } catch (e) { }
      g.position.set(0.3, -0.24, -0.56); g.rotation.set(-0.08, 0.06, 0.02); g.visible = false; (typeof vmScene !== 'undefined' && vmScene ? vmScene : camera).add(g);
      O.blasterVm = g; O.blasterGlow = glow; O.blasterFlash = flash; O.bvBase = { x: 0.3, y: -0.24, z: -0.56, rx: -0.08, ry: 0.06, rz: 0.02 };
    } catch (e) { O.blasterVm = null; }
    return O.blasterVm;
  }
  function tickBlasterVm(dt) {
    try {
      const g = O.blasterVm; if (!g || !g.visible) return;
      O.vmKick = Math.max(0, (O.vmKick || 0) - dt * 8.5);
      O.muzzleT = Math.max(0, (O.muzzleT || 0) - dt * 15);
      const k = O.vmKick, b = O.bvBase || { x: 0.3, y: -0.24, z: -0.56, rx: -0.08, ry: 0.06, rz: 0.02 };
      g.position.set(b.x + Math.sin(totalT * 1.6) * 0.006 - (O.flight && O.phase === 3 ? O.flight.vx * 0.0004 : 0), b.y + Math.sin(totalT * 2.4) * 0.005 - k * 0.012, b.z + k * 0.085);
      g.rotation.set(b.rx + k * 0.22, b.ry + Math.sin(totalT * 1.3) * 0.012, b.rz - k * 0.05);
      if (O.blasterGlow) { O.blasterGlow.material.opacity = 0.03 + O.muzzleT * 0.55; O.blasterGlow.scale.setScalar(0.7 + O.muzzleT * 0.9); }
      if (O.blasterFlash) { O.blasterFlash.material.opacity = O.muzzleT; O.blasterFlash.scale.setScalar(0.35 + O.muzzleT * 1.25); O.blasterFlash.material.rotation += dt * 18; }
    } catch (e) { }
  }

  /* ---------- attack effect pool helpers ---------- */
  const _orbUp = new THREE.Vector3(0, 1, 0), _orbV = new THREE.Vector3();
  function addMark(x, z, r, dur, color, follow) {
    // ground ring telegraph (double ring for a bolder, readable danger zone)
    const G = O.arena; if (!G) return null;
    const grp = new THREE.Group(); grp.position.set(x, 0.035, z);
    const m1 = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.05, r * 0.86), r, 40), new THREE.MeshBasicMaterial({ color: color || 0xff5a5a, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    m1.rotation.x = -Math.PI / 2; grp.add(m1);
    const m2 = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.03, r * 0.42), Math.max(0.05, r * 0.52), 32), new THREE.MeshBasicMaterial({ color: color || 0xff5a5a, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    m2.rotation.x = -Math.PI / 2; m2.position.y = -0.004; grp.add(m2);
    G.add(grp);
    const o = { m: grp, t: 0, dur: dur || 0.8, r, x, z, follow: !!follow, dead: false }; O.markers.push(o); return o;
  }
  function addBeamLine(x1, z1, x2, z2, width, dur, color) {
    const G = O.arena; if (!G) return null;
    const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz) || 0.01;
    const m = new THREE.Mesh(new THREE.BoxGeometry(width, 0.03, len), new THREE.MeshBasicMaterial({ color: color || 0xffffff, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    m.rotation.y = Math.atan2(dx, dz); m.position.set((x1 + x2) / 2, 0.08, (z1 + z2) / 2); G.add(m);
    const o = { m, t: 0, dur: dur || 0.5, dead: false }; O.beams.push(o); return o;
  }
  function addRingFx(x, z, r0, rMax, dur, color) {
    try {
      const G = O.arena; if (!G) return null;
      const m = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.0, 56), new THREE.MeshBasicMaterial({ color: color || 0xffd9a0, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, 0.075, z); m.scale.setScalar(r0 || 0.2); G.add(m);
      O.rings.push({ m, x, z, r0: r0 || 0.2, rMax: rMax || 3, t: 0, dur: dur || 0.5, dead: false }); return m;
    } catch (e) { return null; }
  }
  function addPillarFx(x, z, color, dur, rad) {
    try {
      const G = O.arena; if (!G) return null;
      const r0 = rad || 0.55;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r0 * 1.7, 10.5, 16, 1, true), new THREE.MeshBasicMaterial({ color: color || 0xfff2d8, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      m.position.set(x, 5.25, z); G.add(m); O.pillars.push({ m, t: 0, dur: dur || 0.38, dead: false }); return m;
    } catch (e) { return null; }
  }
  function addSlashFx(x, z, ang, r0, r1, dur, color) {
    try {
      const G = O.arena; if (!G) return null;
      const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 32, 1, -0.95, 1.9), new THREE.MeshBasicMaterial({ color: color || 0xffe0c0, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      m.rotation.x = -Math.PI / 2; m.rotation.z = -ang; m.position.set(x, 0.08, z); G.add(m);
      O.rings.push({ m, x, z, r0: 1, rMax: 1.06, t: 0, dur: dur || 0.42, dead: false, fadeOnly: true }); return m;
    } catch (e) { return null; }
  }
  function spawnOrb(fromX, fromZ, speed, life, dmg, color) {
    const G = O.arena; if (!G) return;
    const col = color || 0xbfe8ff;
    const grp = new THREE.Group();
    // bigger core + white-hot centre + translucent energy shell + multi-layer glow + comet tail
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.52, 16, 12), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    grp.add(core);
    const hot = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 9), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    grp.add(hot);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.8, 16, 12), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    grp.add(shell);
    const g1 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: col, transparent: true, opacity: 0.78, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); g1.scale.set(1.9, 1.9, 1); grp.add(g1);
    const g2 = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffffff, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); g2.scale.set(3.6, 3.6, 1); grp.add(g2);
    let tail = null;
    try {
      const tg = new THREE.ConeGeometry(0.46, 2.6, 9, 1, true); tg.translate(0, -1.15, 0);
      tail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      grp.add(tail);
    } catch (e) { tail = null; }
    grp.position.set(fromX, 1.25, fromZ); G.add(grp);
    // ground warning ring / shadow that follows the orb
    let ring = null;
    try {
      ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.84, 28), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(fromX, 0.065, fromZ); G.add(ring);
    } catch (e) { ring = null; }
    O.orbs.push({ m: grp, ring, core, hot, shell, tail, x: fromX, z: fromZ, speed: (speed || 4.2) * 1.12, ttl: life || 4, dmg: dmg || 10, dead: false });
  }
  let _glowTex = null;
  function glowTex() {
    if (_glowTex) return _glowTex;
    try { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.35, 'rgba(210,235,255,.55)'); gr.addColorStop(1, 'rgba(120,180,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); _glowTex = new THREE.CanvasTexture(c); } catch (e) { _glowTex = null; }
    return _glowTex;
  }
  function removeOrbObj(o) {
    try {
      if (o.ring && o.ring.parent) o.ring.parent.remove(o.ring);
      if (o.ring) { o.ring.geometry.dispose(); o.ring.material.dispose(); }
      if (o.m && o.m.parent) o.m.parent.remove(o.m);
      if (o.m) o.m.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
    } catch (e) { }
  }
  function clearAtkFx() {
    try { for (const o of O.markers) o.dead = true; for (const o of O.beams) o.dead = true; for (const o of O.rings) o.dead = true; for (const o of O.pillars) o.dead = true; } catch (e) { }
    for (const o of O.orbs) { o.dead = true; }
    O.atk = null; O.bossAnim = null; if (O.boss) O.boss._atkBeam = null;
  }
  function disposeDeadFx() {
    for (let i = O.markers.length - 1; i >= 0; i--) { const o = O.markers[i]; if (o.dead) { try { O.arena.remove(o.m); o.m.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); }); } catch (e) { } O.markers.splice(i, 1); } }
    for (let i = O.beams.length - 1; i >= 0; i--) { const o = O.beams[i]; if (o.dead) { try { O.arena.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); } catch (e) { } O.beams.splice(i, 1); } }
    for (let i = O.rings.length - 1; i >= 0; i--) { const o = O.rings[i]; if (o.dead) { try { O.arena.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); } catch (e) { } O.rings.splice(i, 1); } }
    for (let i = O.pillars.length - 1; i >= 0; i--) { const o = O.pillars[i]; if (o.dead) { try { O.arena.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); } catch (e) { } O.pillars.splice(i, 1); } }
    for (let i = O.orbs.length - 1; i >= 0; i--) { const o = O.orbs[i]; if (o.dead) { removeOrbObj(o); O.orbs.splice(i, 1); } }
    for (let i = O.projectiles.length - 1; i >= 0; i--) { const o = O.projectiles[i]; if (o.dead) { try { (O.space || O.arena).remove(o.m); } catch (e) { } O.projectiles.splice(i, 1); } }
    for (let i = O.missiles.length - 1; i >= 0; i--) { const o = O.missiles[i]; if (o.dead) { try { (O.space || O.arena).remove(o.m); } catch (e) { } O.missiles.splice(i, 1); } }
  }

  /* ---------- combat helpers ---------- */
  function setOneDither(v) { try { W.__oneDither = Math.max(0, Math.min(1, +v || 0)); } catch (e) { } }
  function clearPlayerLocks() {
    // never carry seated/PC-focus state into the fight: seated zeroes movement input every frame in part_03
    try { if (typeof seated !== 'undefined' && seated && typeof standUp === 'function') standUp(); } catch (e) { }
    try { if (typeof PC16 !== 'undefined' && PC16 && PC16.focus && typeof pc16ExitFocus === 'function') pc16ExitFocus(true); } catch (e) { }
    try { if (typeof MOVE !== 'undefined' && MOVE) { MOVE.stunT = 0; MOVE.rollT = 0; MOVE.blocking = false; MOVE.invuln = 0; MOVE.guardBreak = 0; } } catch (e) { }
    try {
      if (typeof FIGHT !== 'undefined' && FIGHT) {
        if (FIGHT.dead || FIGHT.downed) { try { if (typeof resetSelf === 'function') resetSelf(); } catch (e) { } }
        FIGHT.dead = false; FIGHT.downed = false; FIGHT.deathK = 0; FIGHT.buffer = null; if (FIGHT.atk) FIGHT.atk.on = false;
      }
    } catch (e) { }
    try { if (typeof keys !== 'undefined' && keys) keys.KeyQ = false; } catch (e) { }
  }
  // cheap per-frame guard while the boss fight is live: stray room PvP/prop hits can never leave us stunned/dead
  function guardFightLocks() {
    try { if (typeof seated !== 'undefined' && seated && typeof standUp === 'function') standUp(); } catch (e) { }
    try { if (typeof MOVE !== 'undefined' && MOVE && MOVE.stunT > 0) MOVE.stunT = 0; } catch (e) { }
    try {
      if (typeof FIGHT !== 'undefined' && FIGHT && (FIGHT.dead || FIGHT.downed)) {
        if (typeof resetSelf === 'function') { try { resetSelf(); } catch (e) { } }
        FIGHT.dead = false; FIGHT.downed = false; FIGHT.deathK = 0; FIGHT.buffer = null; if (FIGHT.atk) FIGHT.atk.on = false;
      }
    } catch (e) { }
  }
  /* preserve the original boss materials while the phase-2 whiteout clones are active, then restore cleanly */
  function whiteoutBossMaterials(on) {
    try {
      if (!O.boss) return;
      if (on) {
        if (O._bossWhiteSwaps) return;
        O._bossWhiteSwaps = []; O._bossWhiteClones = [];
        O.boss.traverse(o => {
          if (!o.isMesh || !o.material) return;
          const wasArr = Array.isArray(o.material);
          const src = wasArr ? o.material : [o.material];
          const cloned = src.map(m => {
            try {
              const c = m.clone();
              if (c.emissive) { c.emissive = new THREE.Color(0xffffff); c.emissiveIntensity = 1.8; }
              if (c.color) c.color.setHex(0xffffff);
              c.needsUpdate = true; O._bossWhiteClones.push(c); return c;
            } catch (e) { return m; }
          });
          O._bossWhiteSwaps.push({ mesh: o, orig: o.material, wasArr: wasArr, clone: wasArr ? cloned : cloned[0] });
        });
        for (const e of O._bossWhiteSwaps) { try { e.mesh.material = e.clone; } catch (er) { } }
      } else {
        const swaps = O._bossWhiteSwaps || [];
        for (const e of swaps) { try { if (e && e.mesh && e.orig !== undefined) e.mesh.material = e.orig; } catch (er) { } }
        const clones = O._bossWhiteClones || [];
        for (const c of clones) { try { if (c && c.dispose) c.dispose(); } catch (er) { } }
        O._bossWhiteSwaps = null; O._bossWhiteClones = null;
      }
    } catch (e) { O._bossWhiteSwaps = null; O._bossWhiteClones = null; }
  }
  function restoreBossVisuals() {
    whiteoutBossMaterials(false);
    try { if (O.bossAura && O.bossAura.material) { O.bossAura.material.opacity = 0.055; O.bossAura.scale.setScalar(1); O.bossAura.visible = true; } } catch (e) { }
    try { if (O.boss) { O.boss.scale.set(1, 1, 1); O.boss.rotation.set(0, (O.bossYaw == null ? Math.PI : O.bossYaw), 0); } } catch (e) { }
    try { if (O.bossRig && O.bossRig.teeth && O.bossRig.teeth[0]) { const t0 = O.bossRig.teeth[0]; if (t0.color) t0.color.setHex(0xd9e2ef); if (t0.emissive) t0.emissive.setHex(0x6a7fa8); t0.emissiveIntensity = 0.35; } } catch (e) { }
    try { if (O.bossRig) { O.bossRig.walkPh = 0; O.bossRig.lx = 0; O.bossRig.rootY = 0; O.bossRig.rootPitch = 0; O.bossRig.rootRoll = 0; } } catch (e) { }
    try { if (O.bossHead) O.bossHead.rotation.set(0, 0, 0); } catch (e) { }
  }
  function resetCreditsDom() {
    try {
      if (O.creditsEl) { O.creditsEl.classList.remove('on', 'glitch', 'crack'); O.creditsEl.style.marginLeft = '0px'; O.creditsEl.style.marginTop = '0px'; O.creditsEl.style.animation = ''; O.creditsEl.style.opacity = ''; O.creditsEl.style.transition = ''; }
      if (O.creditCracks) { O.creditCracks.classList.remove('on'); O.creditCracks.style.transition = ''; O.creditCracks.style.opacity = ''; O.creditCracks.style.transform = ''; }
      if (O.creditExplode) { O.creditExplode.style.transition = 'none'; O.creditExplode.style.opacity = '0'; }
    } catch (e) { }
  }
  function resetBossFlags() {
    O._p2cap1 = false; O._p2cap2 = false; O._p2fade = false; O._p2boom = false; O._p2cred = false; O._p2implodeSfx = null;
    O._transLine = false; O._howlSfx = false; O._howlBoom = false; O._hbT = null;
    O._p3cap = false; O._p3cap2 = false;
    O._crGlitch = false; O._crCrack = false; O._crBoom = false; O._crToSpace = false; O._crSk = 0; O._crShakeT = null;
    O._meteorSpots = null; O._meteorT = 0; O._meteorN = 0; O._comboNext = null; O._chainFrom = -9; O._lastAtk = '';
    O._bossWhiteSwaps = null; O._bossWhiteClones = null;
  }
  function playerLocal() { try { return { x: player.x - AX, z: player.z - AZ, y: player.y || 0 }; } catch (e) { return { x: 0, z: 8, y: 0 }; } }
  function clampBossPos(radius) {
    const R = radius == null ? BOSS_R : radius;
    const x = O.bossPos.x, z = O.bossPos.z, r = Math.hypot(x, z);
    if (r > R) { O.bossPos.x = x * R / r; O.bossPos.z = z * R / r; return true; }
    return false;
  }
  function bossFaceTarget(dt, tx, tz, instant) {
    const dx = tx - O.bossPos.x, dz = tz - O.bossPos.z;
    if (Math.hypot(dx, dz) < 0.0005) return O.bossYaw;
    const want = Math.atan2(-dx, -dz);
    if (instant || O.bossYaw == null) { O.bossYaw = want; return want; }
    let d = want - O.bossYaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    O.bossYaw += d * (1 - Math.exp(-Math.max(0.001, dt) * 7.5));
    return O.bossYaw;
  }
  function setHud() {
    try {
      if (!O.hud) return;
      O.hud.classList.add('on');
      O.phaseEl.textContent = 'PHASE ' + O.phase + ' / 4';
      O.nameEl.textContent = O.phase === 3 ? 'THE ONE' : (O.phase === 4 ? 'THE CHOICE' : '???');
      O.nameEl.classList.toggle('small', O.phase === 3 ? false : true);
      O.bossBar.classList.toggle('one', O.phase === 3);
      O.bossBar.style.display = (O.phase === 2 || O.phase === 3) ? '' : 'none';
      O.bossBarP.style.width = (O.phase === 2 ? Math.max(0, O.bossHp / Math.max(1, O.bossMax)) : O.phase === 3 ? Math.max(0, O.bossHp / Math.max(1, O.bossMax)) : 1) * 100 + '%';
      const hp = Math.max(0, Math.round(O.hp)); O.phpTxt.textContent = hp + ' / ' + O.maxHp; O.phpBar.style.width = (hp / Math.max(1, O.maxHp) * 100) + '%';
      O.reticle.classList.toggle('on', O.phase === 2 || O.phase === 3);
      if (O.phase === 1 && O.mode === 'pickup') { const p = playerLocal(); const d = Math.hypot(p.x, p.z + 2.6); O.objEl.textContent = 'GRAB THE A-TECH BLASTER ? ' + Math.round(d) + 'm'; }
      else if (O.phase === 1) O.objEl.textContent = 'SURVIVE ' + Math.max(0, 20 - O.surviveT).toFixed(1) + 's';
      else if (O.phase === 2) O.objEl.textContent = O.blaster ? 'A-TECH BLASTER ? HOLD LMB' : 'GRAB THE A-TECH BLASTER';
      else if (O.phase === 3) {
        if (O.cannon) O.objEl.textContent = O.cannonCharge > 0 ? 'COSMIC CANNON CHARGING...' : (O.stunT > 0 ? 'THE ONE STUNNED ' + O.stunT.toFixed(1) + 's' : 'HOLD F / RIGHT CLICK ? COSMIC CANNON');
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
    O.fail = true; O.mode = 'fail'; O.failT = 0; O.failFrom = O.phase; setCap('', '');
    try { if (O.atk) clearAtkMeshes(O.atk.data); } catch (e) { }
    try { clearAtkFx(); O.atk = null; O.bossAnim = null; O.bossHowlT = 0; O.bossStaggerT = 0; } catch (e) { }
    try { if (O.blasterVm) O.blasterVm.visible = false; if (O.fist) O.fist.visible = false; if (O.reticle) O.reticle.classList.remove('on', 'hot'); if (O.cannonBtn) O.cannonBtn.classList.remove('on'); if (O.colorTextEl) O.colorTextEl.classList.remove('on'); if (O.bannerEl) O.bannerEl.classList.remove('on'); if (O.hud) O.hud.classList.remove('one-banner-on'); } catch (e) { }
    try { musicStop(); ambSet(0.04); } catch (e) { }
    try { clearPlayerLocks(); if (typeof player !== 'undefined' && player) { player.vx = 0; player.vz = 0; } } catch (e) { }
    setOneDither(0);
    sfx2('fail'); flash('#3a0000', 0.55, 600);
    try { O.failEl.querySelector('#one-fail-s').textContent = O.failFrom === 3 ? 'THE ONE STANDS UNRIVALED' : (O.failFrom === 2 ? 'BROKEN BY THE BLASTER' : 'THE VOID CLAIMS YOU'); O.failEl.classList.add('on'); } catch (e) { }
    try { spawnDustRing(playerLocal().x, playerLocal().z, 2.0, 8, 0xff8a8a); spawnSparks3D(playerLocal().x, 1.2, playerLocal().z, 20, 0xff6a6a, 7, 0.8, 9); } catch (e) { }
    try { screenFxPulse('glitch', 0.9); } catch (e) { }
  }
  // failure = automatic return to the very beginning of the encounter (Phase 1), no prompt, no exit
  function restartFromFail() {
    try { O.failEl.classList.remove('on'); } catch (e) { }
    O.fail = false; O.failT = 0;
    resetCreditsDom();
    try { if (O.p4) { if (O.p4.term) O.space.remove(O.p4.term); if (O.p4.tiny) O.space.remove(O.p4.tiny); if (O.p4.tinyLight) O.space.remove(O.p4.tinyLight); if (O.p4.tinyHalo) O.space.remove(O.p4.tinyHalo); if (O.p4.choices && O.p4.choices.parentNode) O.p4.choices.parentNode.removeChild(O.p4.choices); } O.p4 = null; } catch (e) { }
    try { p3ClearExtras(); O.p3Swipe = null; O.p3Beams = null; O.p3Breath = null; O.p3Nova = null; O.oneAtkAnim = null; O._meteorSpots = null; O._meteorT = 0; } catch (e) { }
    try { if (O.p3CutFx) { if (O.p3CutFx.pillar) O.space.remove(O.p3CutFx.pillar); for (const r of O.p3CutFx.rings) O.space.remove(r); O.p3CutFx = null; } } catch (e) { }
    try { if (O.cannonObj) { O.space.remove(O.cannonObj); O.cannonObj = null; } for (const r of O._cannonRings || []) { O.space.remove(r.m); } O._cannonRings = []; } catch (e) { }
    try { if (O.shipMissileObj) { O.space.remove(O.shipMissileObj.m); O.shipMissileObj = null; } if (O.fighter) O.fighter.visible = false; } catch (e) { }
    try { for (const e of EXPLOSIONS) { try { (O.space || scene).remove(e.g); } catch (er) { } } EXPLOSIONS.length = 0; } catch (e) { }
    try { for (const p of O.planets) { if (p.base) p.g.position.copy(p.base); p.alive = true; p.g.visible = true; } if (O.mothership) O.mothership.visible = true; } catch (e) { }
    try { if (O.bossOne) { O.bossOne.visible = false; O.bossOne.scale.setScalar(1); O.bossOne.rotation.set(0, 0, 0); } } catch (e) { }
    try { if (O.space) O.space.visible = false; if (O.arena) O.arena.visible = true; } catch (e) { }
    try { if (O.fist) O.fist.visible = false; if (O.blasterVm) O.blasterVm.visible = false; if (O.pickupBeacon) O.pickupBeacon.visible = false; if (O.blasterPickup) O.blasterPickup.visible = false; if (O.spawnCrack) O.spawnCrack.scale.setScalar(0.01); } catch (e) { }
    try { clearSparks(); } catch (e) { }
    try { enterArenaEnv(); } catch (e) { }
    try { camera.fov = 72; camera.updateProjectionMatrix(); } catch (e) { }
    // full reset back to Phase 1: fresh visuals + flags, boss at full prowl, all timers cleared
    restoreBossVisuals();
    resetBossFlags();
    clearPlayerLocks();
    O.phase = 1; O.p1Howled = false; O.p1Rage = false; O.bossHowlT = 0; O.bossStaggerT = 0; O._stTh = {}; O._comboNext = null; O.oneEnraged = false; O.oneDead = false; O.p4Ready = false; O.choiceMade = false; O.choice = '';
    O.blaster = false; O.cannon = false; O.cannonCharge = 0; O.cannonFired = false; O.cannonPressing = false; O.cannonHeld = false; O.fireHold = false; O.oneBoomDone = false; O.oneBoom1 = false; O.oneBoom2 = false;
    O.pickupUse = false; O._p3cap = false; O._p3cap2 = false;
    try { startPhase1(); } catch (e) { }
    try { clearPlayerLocks(); } catch (e) { }
    flash('#000000', 0.85, 700);
    try { banner('???', 'PHASE 1 ? BACK TO THE START', 1700); } catch (e) { }
  }
  function retryPhase() { restartFromFail(); }
  function hitBoss(dmg) {
    if (O.mode !== 'fight') return;
    if (O.phase === 2) {
      O.bossHp = Math.max(0, O.bossHp - dmg);
      if (O.bossHp > 0) { for (const th of [0.66, 0.33]) { if (!O._stTh[th] && O.bossHp / O.bossMax <= th) { O._stTh[th] = true; if (O.bossStaggerT <= 0 && O.bossHowlT <= 0) { bossStagger(2.2); } } } }
      if (O.bossHp <= 0) endPhase2();
    }
    else if (O.phase === 3) {
      if (dmg > 0) O.bossHp = Math.max(0, O.bossHp - dmg);
      if (!O.oneEnraged && O.bossHp > 0 && O.bossHp / O.bossMax <= 0.5) { O.oneEnraged = true; O.p3AtkCd = 0.25; banner('THE ONE', 'ENRAGED', 1500); sfx2('roar'); flash('#fff', 0.3, 300); try { const bx = O.bossOne ? O.bossOne.position.x : 0, by = (O.bossOne ? O.bossOne.position.y : 0) + 8, bz = O.bossOne ? O.bossOne.position.z : 0; explodeAt(bx, by, bz, 5); } catch (e) { } }
      if (O.bossHp / O.bossMax <= 0.05 && !O.cannon) unlockCannon();
      if (O.bossHp <= 0 && !O.cannon) O.bossHp = O.bossMax * 0.05;
    }
  }

  /* ---------- 12-attack kit (P1/P2): faster, meaner, fully visualised, and every attack drives a boss animation ---------- */
  const ATK_ANIM = { shockwave: 'stomp', eyeSweep: 'sweep', tailWhip: 'spin', paws: 'paw', beamBreath: 'rear', orbs: 'charge', gravity: 'suck', pounce: 'leap', crossLaser: 'charge', starRain: 'roar', mirrors: 'dash', corruptWave: 'stomp' };
  function atkMesh(dd, m) { try { O.arena.add(m); (dd.meshes = dd.meshes || []).push(m); } catch (e) { } return m; }
  function clearAtkMeshes(dd) {
    try {
      for (const m of (dd && dd.meshes) || []) {
        O.arena.remove(m);
        m.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material) c.material.dispose(); });
      }
    } catch (e) { }
    if (dd) dd.meshes = null;
  }
  function beginAttack(def) {
    actx();
    if (O.atk) clearAtkMeshes(O.atk.data);
    O.atk = { def, t: 0, hit: false, data: {}, endAt: def.tele + def.dur + 0.1 }; O.atkId++;
    sfx2('tele'); atkHint('\u26A1 ' + def.name);
    O.bossAnim = { kind: ATK_ANIM[def.id] || 'charge', t: 0, tele: def.tele, total: def.tele + def.dur };
    const p = playerLocal(), bx = O.bossPos.x, bz = O.bossPos.z;
    const d = def.id, dd = O.atk.data;
    if (d === 'shockwave') {
      dd.rings = []; dd.delays = [0, 0.36, 0.72, 1.08, 1.44];
      for (let i = 0; i < dd.delays.length; i++) {
        const grp = new THREE.Group();
        const outer = new THREE.Mesh(new THREE.TorusGeometry(1, 0.105, 8, 80), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffb060 : 0xd8e8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        outer.rotation.x = Math.PI / 2; grp.add(outer);
        const inner = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.04, 6, 72), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        inner.rotation.x = Math.PI / 2; inner.position.y = 0.03; grp.add(inner);
        grp.position.set(bx, 0.16, bz); grp.visible = false; atkMesh(dd, grp);
        dd.rings.push({ r: 0, hit: false, delay: dd.delays[i], m: grp });
      }
      O.atk.endAt = def.tele + dd.delays[dd.delays.length - 1] + 1.75;
    } else if (d === 'eyeSweep') {
      const a0 = Math.atan2(p.x - bx, p.z - bz);
      dd.a0 = a0; dd.dir = (p.x - bx) >= 0 ? 1 : -1; dd.a = a0 - dd.dir * 1.2; dd.sweep = 2.7;
      const g = new THREE.Group(); g.position.set(bx, 2.25, bz); atkMesh(dd, g);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 26, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      beam.rotation.x = Math.PI / 2; beam.position.z = 13; g.add(beam);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 26, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      core.rotation.x = Math.PI / 2; core.position.z = 13; g.add(core);
      const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 26, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xff8a5a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      halo.rotation.x = Math.PI / 2; halo.position.z = 13; g.add(halo);
      dd.g = g; dd.beam = beam; dd.core = core; dd.halo = halo;
      O.atk.endAt = def.tele + 2.6;
    } else if (d === 'tailWhip') {
      dd.ang = Math.atan2(p.x - bx, p.z - bz); dd.range = 9.6;
      const x1 = bx, z1 = bz, x2 = bx + Math.sin(dd.ang) * dd.range, z2 = bz + Math.cos(dd.ang) * dd.range;
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.02, dd.range + 0.4), new THREE.MeshBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      m.rotation.y = dd.ang; m.position.set((x1 + x2) / 2, 0.07, (z1 + z2) / 2); atkMesh(dd, m); dd.tel = m;
    } else if (d === 'paws') {
      dd.spots = [];
      for (let i = 0; i < 8; i++) { const lead = i < 3 ? 0.42 : 0.12; dd.spots.push({ x: p.x + (Math.random() - 0.5) * 3.0 + (player.vx || 0) * lead, z: p.z + (Math.random() - 0.5) * 3.0 + (player.vz || 0) * lead, hit: false, tel: 0.45 + i * 0.14 }); }
      O.atk.endAt = def.tele + 0.45 + 7 * 0.14 + 0.72;
    } else if (d === 'beamBreath') {
      dd.ang = Math.atan2(p.x - bx, p.z - bz);
      dd.telLines = []; dd.offs = [-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42];
      for (const o of dd.offs) {
        const len = 19, m = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.02, len), new THREE.MeshBasicMaterial({ color: 0x8fd0ff, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        const a = dd.ang + o; m.rotation.y = a; m.position.set(bx + Math.sin(a) * len / 2, 0.07, bz + Math.cos(a) * len / 2); atkMesh(dd, m); dd.telLines.push(m);
      }
    } else if (d === 'orbs') {
      dd.n = 0; dd.total = 14; dd.a0 = Math.random() * 6.28;
      O.atk.endAt = def.tele + 0.10 * 14 + 0.35;
    } else if (d === 'gravity') {
      dd.done = false; dd.ringT = 0;
    } else if (d === 'pounce') {
      dd.tx = p.x; dd.tz = p.z; dd.slam = false; dd.sx = bx; dd.sz = bz;
      const tr = Math.hypot(dd.tx, dd.tz); if (tr > BOSS_R) { dd.tx *= BOSS_R / tr; dd.tz *= BOSS_R / tr; }
    } else if (d === 'crossLaser') {
      dd.safeZ = p.z; dd.lanes = [];
      for (const o of [-8.0, -4.8, -1.6, 1.6, 4.8, 8.0]) {
        const z = dd.safeZ + o;
        if (Math.abs(z) > 13.4) continue;
        const m = new THREE.Mesh(new THREE.BoxGeometry(28, 0.02, 1.72), new THREE.MeshBasicMaterial({ color: 0xff4a6a, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        m.position.set(0, 0.07, z); atkMesh(dd, m); dd.lanes.push({ z, m });
      }
    } else if (d === 'starRain') {
      dd.spots = [];
      for (let i = 0; i < 16; i++) { const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 10.6; dd.spots.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, hit: false }); }
      if (dd.spots[0]) { dd.spots[0].x = p.x; dd.spots[0].z = p.z; }
      if (dd.spots[1]) { dd.spots[1].x = p.x + (Math.random() - 0.5) * 2.2; dd.spots[1].z = p.z + (Math.random() - 0.5) * 2.2; }
      O.atk.endAt = def.tele + 0.35 + 0.3;
    } else if (d === 'mirrors') {
      dd.clones = []; const a = Math.atan2(p.x - bx, p.z - bz);
      for (let i = 0; i < 6; i++) {
        const off = (i - 2.5) * 5.2, sx = bx + Math.cos(a) * off, sz = bz - Math.sin(a) * off, tx = Math.sin(a) * 17 + Math.cos(a) * off, tz = Math.cos(a) * 17 - Math.sin(a) * off;
        const dx = tx - sx, dz = tz - sz, len = Math.hypot(dx, dz) || 1, ang = Math.atan2(dx, dz);
        const m = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.02, len), new THREE.MeshBasicMaterial({ color: 0x6f9fe0, transparent: true, opacity: 0.24, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        m.rotation.y = ang; m.position.set((sx + tx) / 2, 0.07, (sz + tz) / 2); atkMesh(dd, m);
        dd.clones.push({ sx, sz, tx, tz, m });
      }
    } else if (d === 'corruptWave') {
      dd.tiles = []; dd.telRings = [];
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, rr = 3.2 + (i % 4) * 2.65; const x = Math.cos(a) * rr, z = Math.sin(a) * rr; dd.tiles.push({ x, z, r: 2.15, hit: false, at: 0.35 + (i % 4) * 0.18 }); }
      O.atk.endAt = def.tele + 0.35 + 3 * 0.18 + 0.45;
    }
  }
  function updateAttack(dt) {
    if (!O.atk) { O.atkCd -= dt; if (O.atkCd <= 0 && (O.mode === 'fight')) { nextAttack(); } return; }
    const A = O.atk, def = A.def, d = def.id, dd = A.data; A.t += dt;
    const p = playerLocal(), bx = O.bossPos.x, bz = O.bossPos.z, pt = A.t;
    if (d === 'shockwave') {
      for (const r of dd.rings) {
        const tt = pt - def.tele - r.delay;
        if (tt >= 0 && !r.sfx) { r.sfx = true; sfx2('slam', 0.95); spawnDustRing(bx, bz, r.delay < 0.01 ? 1.4 : 4.0, 7, 0xdfe8ff); try { camShake = Math.max(camShake || 0, 0.55); } catch (e) { } flash('#fff', 0.07, 80); }
        if (tt < 0) { if (r.m) r.m.visible = false; continue; }
        r.r = tt * 11.8; if (r.r > 23.5) { if (r.m) r.m.visible = false; continue; }
        if (r.m) {
          r.m.visible = true; r.m.position.set(bx, 0.16, bz); r.m.scale.setScalar(Math.max(0.05, r.r));
          const k = Math.max(0, 1 - r.r / 23.5);
          if (r.m.children[0]) r.m.children[0].material.opacity = 0.98 * k;
          if (r.m.children[1]) r.m.children[1].material.opacity = 0.72 * k;
        }
        if (!r.hit) { const dist = Math.hypot(p.x - bx, p.z - bz); if (Math.abs(dist - r.r) < 0.95) { r.hit = true; if (p.y < 0.65) { hurt(Math.round(21 + O.phase * 3)); addPillarFx(p.x, p.z, 0xffd0a0, 0.34, 0.48); } } }
      }
    } else if (d === 'eyeSweep') {
      let targetA;
      if (pt < def.tele) { targetA = dd.a0 - dd.dir * 1.28; }
      else { const u = Math.min(1, (pt - def.tele) / 2.35); targetA = dd.a0 - dd.dir * 1.28 + dd.dir * 2.62 * u; }
      dd.a = targetA;
      try {
        dd.g.rotation.y = dd.a;
        const on = pt >= def.tele;
        dd.beam.material.opacity = on ? 0.68 + 0.14 * Math.sin(totalT * 40) : 0.09;
        dd.core.material.opacity = on ? 0.95 : 0.12;
        if (dd.halo) dd.halo.material.opacity = on ? 0.22 + 0.08 * Math.sin(totalT * 26) : 0.04;
        dd.beam.scale.x = dd.beam.scale.z = on ? 1 : 0.4; dd.core.scale.x = dd.core.scale.z = on ? 1 : 0.34; if (dd.halo) dd.halo.scale.x = dd.halo.scale.z = on ? 1 : 0.3;
      } catch (e) { }
      if (pt >= def.tele) {
        if (!dd.sfx) { dd.sfx = true; sfx2('beamHeavy', 0.95); }
        const ang = Math.atan2(p.x - bx, p.z - bz); let diff = ang - dd.a; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
        const dist = Math.hypot(p.x - bx, p.z - bz);
        if (dist < 19.5 && Math.abs(diff) < 0.19) { if (!dd.hitT || pt - dd.hitT > 0.38) { dd.hitT = pt; hurt(Math.round(18 + O.phase * 2)); addPillarFx(p.x, p.z, 0xffd9a0, 0.22, 0.3); } }
      }
    } else if (d === 'tailWhip') {
      if (dd.tel) dd.tel.material.opacity = pt < def.tele ? 0.12 + 0.26 * Math.abs(Math.sin(pt * 17)) : 0;
      if (pt >= def.tele && !A.hit) {
        A.hit = true; const dist = Math.hypot(p.x - bx, p.z - bz), ang = Math.atan2(p.x - bx, p.z - bz); let diff = ang - dd.ang; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
        addSlashFx(bx, bz, dd.ang, 2.0, dd.range, 0.5, 0xffe2c0); addRingFx(bx, bz, 1.4, dd.range + 0.8, 0.55, 0xffc890); addSlashFx(bx, bz, dd.ang + 0.12, 2.4, dd.range - 0.4, 0.42, 0xffffff);
        sfx2('slash'); sfx2('boom', 0.7); spawnSparks3D(bx, 2.0, bz, 22, 0xffe2c0, 10, 0.65, 8); spawnDustRing(bx, bz, 2.4, 5, 0xffe2c0);
        try { camShake = Math.max(camShake || 0, 0.65); } catch (e) { }
        if (dist < dd.range && Math.abs(diff) < 1.2 && p.y < 0.55) hurt(Math.round(25 + O.phase * 2));
      }
    } else if (d === 'paws') {
      for (const s of dd.spots) {
        if (!s.spawn && pt >= s.tel) { s.spawn = true; addMark(s.x, s.z, 1.6, 0.65, 0xff6a5a); }
        if (!s.hit && pt >= s.tel + 0.65) { s.hit = true; sfx2('stomp', 0.9); spawnDustRing(s.x, s.z, 1.2, 6, 0xffc8a8); spawnSparks3D(s.x, 0.6, s.z, 11, 0xffb090, 7, 0.5, 9); addPillarFx(s.x, s.z, 0xffb090, 0.34, 0.78); addRingFx(s.x, s.z, 0.4, 2.7, 0.38, 0xff9a7a); try { camShake = Math.max(camShake || 0, 0.22); } catch (e) { } if (Math.hypot(p.x - s.x, p.z - s.z) < 1.9) { hurt(Math.round(22 + O.phase * 2)); flash('#fff', 0.09, 80); } }
      }
    } else if (d === 'beamBreath') {
      try { for (const m of dd.telLines) m.material.opacity = pt < def.tele ? 0.10 + 0.24 * (pt / def.tele) : 0; } catch (e) { }
      if (pt >= def.tele && !A.hit) {
        A.hit = true; const dist = Math.hypot(p.x - bx, p.z - bz), ang = Math.atan2(p.x - bx, p.z - bz); let diff = ang - dd.ang; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
        for (const o of dd.offs) addBeamLine(bx, bz, bx + Math.sin(dd.ang + o) * 19, bz + Math.cos(dd.ang + o) * 19, o === 0 ? 0.95 : 0.8, 0.74, o === 0 ? 0xffffff : 0xbfe8ff);
        addPillarFx(p.x, p.z, 0xcfe8ff, 0.46, 0.95); sfx2('beamHeavy', 0.95); spawnDustRing(bx, bz, 2.6, 6, 0xcfe8ff); try { camShake = Math.max(camShake || 0, 0.62); } catch (e) { }
        if (dist < 19.5 && Math.abs(diff) < 0.46) hurt(Math.round(26 + O.phase * 3));
      }
    } else if (d === 'orbs') {
      if (pt >= def.tele && dd.n < dd.total && (!dd.lastN || pt - dd.lastN > 0.10)) {
        dd.lastN = pt; dd.n++; sfx2('orb', 0.55); const a = dd.a0 + dd.n * 1.9; spawnOrb(bx + Math.cos(a) * 1.7, bz + Math.sin(a) * 1.7, 6.1 + O.phase * 0.6, 4.8, Math.round(12 + O.phase * 2), 0xbfe8ff);
      }
    } else if (d === 'gravity') {
      if (pt >= def.tele && pt < def.tele + 1.3) {
        dd.ringT -= dt; if (dd.ringT <= 0) { dd.ringT = 0.2; addRingFx(0, 0, 3.8, 0.2, 0.36, 0x9fd8ff); sfx2('whoosh', 0.5); }
        const dist = Math.hypot(p.x, p.z) || 0.01; const pull = 6.0 * dt;
        try { player.vx -= (p.x / dist) * pull * 9; player.vz -= (p.z / dist) * pull * 9; } catch (e) { }
        if (!dd.hit && pt > def.tele + 1.0) { dd.hit = true; addRingFx(0, 0, 0.3, 4.2, 0.5, 0xbfe8ff); addPillarFx(0, 0, 0xbfe8ff, 0.5, 1.1); sfx2('poof', 0.85); spawnDustRing(0, 0, 2.4, 6, 0xbfe8ff); try { camShake = Math.max(camShake || 0, 0.4); } catch (e) { } if (dist < 3.35) hurt(Math.round(27 + O.phase * 2)); }
      }
    } else if (d === 'pounce') {
      if (pt >= def.tele && !dd.slam) {
        dd.slam = true; const k = Math.min(1, (pt - def.tele) / 0.32); O.bossPos.x = dd.sx + (dd.tx - dd.sx) * k; O.bossPos.z = dd.sz + (dd.tz - dd.sz) * k;
      }
      if (pt >= def.tele + 0.34 && !A.hit) {
        A.hit = true; addMark(dd.tx, dd.tz, 3.2, 0.4, 0xff5a5a); addRingFx(dd.tx, dd.tz, 0.5, 5.0, 0.55, 0xffb090); addPillarFx(dd.tx, dd.tz, 0xffd0b0, 0.55, 1.05); sfx2('slam'); spawnDustRing(dd.tx, dd.tz, 2.0, 9, 0xffd0b0); spawnSparks3D(dd.tx, 0.7, dd.tz, 20, 0xffd0b0, 9, 0.65, 9); flash('#fff', 0.28, 130);
        try { camShake = Math.max(camShake || 0, 0.72); } catch (e) { }
        if (Math.hypot(p.x - dd.tx, p.z - dd.tz) < 3.3) hurt(Math.round(28 + O.phase * 3));
      }
    } else if (d === 'crossLaser') {
      try { for (const L of dd.lanes) { if (pt < def.tele) L.m.material.opacity = 0.18 + 0.22 * Math.abs(Math.sin(pt * 15)); else L.m.material.opacity = Math.max(0, 0.75 * (1 - (pt - def.tele) / 0.6)); } } catch (e) { }
      if (pt >= def.tele && !A.hit) {
        A.hit = true; sfx2('beamHeavy', 0.95);
        for (const L of dd.lanes) addBeamLine(-14.5, L.z, 14.5, L.z, 1.45, 0.65, 0xffc8dc);
        let near = false, md = 9; for (const L of dd.lanes) { const dzz = Math.abs(p.z - L.z); if (dzz < md) md = dzz; if (dzz < 0.95) near = true; }
        spawnDustRing(0, 0, 2.8, 5, 0xffc8dc); try { camShake = Math.max(camShake || 0, 0.4); } catch (e) { }
        if (near) hurt(Math.round(22 + O.phase * 2));
      }
    } else if (d === 'starRain') {
      for (const s of dd.spots) {
        if (!s.mark && pt >= def.tele - 0.45) { s.mark = true; addMark(s.x, s.z, 1.85, 0.85, 0xffe08a); }
        if (!s.hit && pt >= def.tele + 0.35) { s.hit = true; sfx2('orbHit', 0.65); spawnDustRing(s.x, s.z, 1.1, 5, 0xffe8b0); addPillarFx(s.x, s.z, 0xffe08a, 0.36, 0.68); addRingFx(s.x, s.z, 0.3, 2.9, 0.36, 0xffe08a); spawnSparks3D(s.x, 0.5, s.z, 8, 0xffe8b0, 7, 0.42, 8); if (Math.hypot(p.x - s.x, p.z - s.z) < 2.05) hurt(Math.round(21 + O.phase * 2)); }
      }
    } else if (d === 'mirrors') {
      try { for (const c of dd.clones) if (c.m) c.m.material.opacity = pt < def.tele ? 0.12 + 0.18 * (pt / def.tele) : 0; } catch (e) { }
      if (pt >= def.tele && !A.hit) {
        A.hit = true; sfx2('beamHeavy', 0.85); sfx2('slash', 0.65);
        for (const c of dd.clones) {
          addBeamLine(c.sx, c.sz, c.tx, c.tz, 1.0, 0.46, 0xcfe4ff); addPillarFx(c.tx, c.tz, 0xcfe4ff, 0.32, 0.6);
          const dx = c.tx - c.sx, dz = c.tz - c.sz, L2 = dx * dx + dz * dz || 1, u = ((p.x - c.sx) * dx + (p.z - c.sz) * dz) / L2;
          if (u > 0 && u < 1) { const cx = c.sx + dx * u, cz = c.sz + dz * u; if (Math.hypot(p.x - cx, p.z - cz) < 1.35) hurt(Math.round(24 + O.phase * 3)); }
        }
      }
    } else if (d === 'corruptWave') {
      for (const s of dd.tiles) {
        if (!s.mark && pt >= def.tele + s.at - 0.52) { s.mark = true; addMark(s.x, s.z, s.r, 0.52, 0x8fe0ff); }
        if (!s.hit && pt >= def.tele + s.at) { s.hit = true; sfx2('orbHit', 0.5); addRingFx(s.x, s.z, 0.3, s.r + 0.4, 0.34, 0x8fe0ff); addPillarFx(s.x, s.z, 0x8fe0ff, 0.32, 0.72); spawnSparks3D(s.x, 0.5, s.z, 8, 0x8fe0ff, 7, 0.4, 8); if (Math.hypot(p.x - s.x, p.z - s.z) < s.r) hurt(Math.round(21 + O.phase * 2)); }
      }
    }
    if (pt >= A.endAt) { clearAtkMeshes(dd); O.atk = null; O.bossAnim = null; clearAtkFx(); O.atk = null; const fast = O.phase === 2 || O.p1Rage; O.atkCd = fast ? 0.08 + Math.random() * 0.13 : 0.14 + Math.random() * 0.15; const chain = O.phase === 1 ? ({ pounce: 'shockwave', paws: 'corruptWave', eyeSweep: 'starRain', beamBreath: 'paws', mirrors: 'crossLaser', gravity: 'orbs', starRain: 'paws' })[d] : ({ pounce: 'shockwave', eyeSweep: 'orbs', beamBreath: 'starRain', windup: null })[d]; if (chain && O.atkId - (O._chainFrom || -9) > 1) { O._comboNext = chain; O.atkCd = 0.02; O._chainFrom = O.atkId; } }
  }
  function nextAttack() {
    if (O._comboNext) { const def2 = ATTACK_DEFS.find(x => x.id === O._comboNext); O._comboNext = null; if (def2) { O._lastAtk = def2.id; beginAttack(def2); return; } }
    if (!O.atkDeck || !O.atkDeck.length) {
      O.atkDeck = ATTACK_DEFS.slice();
      for (let i = O.atkDeck.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = O.atkDeck[i]; O.atkDeck[i] = O.atkDeck[j]; O.atkDeck[j] = t; }
    }
    // avoid repeating the exact same attack twice in a row
    if (O.atkDeck.length > 1 && O._lastAtk && O.atkDeck[O.atkDeck.length - 1].id === O._lastAtk) { const t = O.atkDeck[O.atkDeck.length - 1]; O.atkDeck[O.atkDeck.length - 1] = O.atkDeck[0]; O.atkDeck[0] = t; }
    const def = O.atkDeck.pop(); O._lastAtk = def.id;
    beginAttack(def);
  }
  function tickAttackFx(dt) {
    // markers
    for (const o of O.markers) {
      if (o.dead) continue; o.t += dt;
      const p = o.follow ? playerLocal() : null; if (o.follow) { o.x = p.x; o.z = p.z; o.m.position.x = o.x; o.m.position.z = o.z; }
      const k = Math.min(1, o.t / o.dur);
      try {
        const op = 0.38 + 0.46 * k + 0.12 * Math.sin(o.t * 26);
        if (o.m.children && o.m.children.length) { o.m.children[0].material.opacity = op; if (o.m.children[1]) o.m.children[1].material.opacity = op * 0.45; } else if (o.m.material) o.m.material.opacity = op;
        o.m.scale.setScalar(0.94 + 0.08 * k + 0.03 * Math.sin(o.t * 22));
      } catch (e) { }
      if (o.t >= o.dur) o.dead = true;
    }
    for (const o of O.beams) { if (o.dead) continue; o.t += dt; o.m.material.opacity = Math.max(0, 0.7 * (1 - o.t / o.dur)); if (o.t >= o.dur) o.dead = true; }
    for (const o of O.rings) {
      if (o.dead) continue; o.t += dt; const k = Math.min(1, o.t / o.dur);
      const r = o.r0 + (o.rMax - o.r0) * k; o.m.scale.setScalar(Math.max(0.03, r)); o.m.material.opacity = Math.max(0, 0.92 * (1 - k) * (1 - k * 0.4));
      if (o.t >= o.dur) o.dead = true;
    }
    for (const o of O.pillars) {
      if (o.dead) continue; o.t += dt; const k = Math.min(1, o.t / o.dur);
      o.m.material.opacity = Math.max(0, 0.6 * (1 - k)); o.m.scale.set(1 - k * 0.4, 1, 1 - k * 0.4);
      if (o.t >= o.dur) o.dead = true;
    }
    // orbs chase player (bigger core, comet tail, floor warning ring, impact burst)
    for (const o of O.orbs) {
      if (o.dead) continue; o.ttl -= dt;
      const p = playerLocal(); const dx = p.x - o.x, dz = p.z - o.z, L = Math.hypot(dx, dz) || 0.01;
      o.x += dx / L * o.speed * dt; o.z += dz / L * o.speed * dt;
      try {
        o.m.position.set(o.x, 1.25 + Math.sin(o.ttl * 7) * 0.16, o.z);
        if (o.core) { o.core.rotation.y += dt * 5; o.core.scale.setScalar(1 + 0.1 * Math.sin(totalT * 18)); }
        if (o.shell) { o.shell.rotation.x += dt * 2.4; o.shell.rotation.y -= dt * 1.7; o.shell.scale.setScalar(1 + 0.14 * Math.sin(totalT * 12)); }
        if (o.tail) { _orbV.set(-dx / L, 0, -dz / L); o.tail.quaternion.setFromUnitVectors(_orbUp, _orbV); }
        if (o.ring) { o.ring.position.set(o.x, 0.065, o.z); const rs = 1.45 + 0.16 * Math.sin(totalT * 10); o.ring.scale.setScalar(rs); o.ring.material.opacity = 0.42 + 0.24 * Math.sin(totalT * 14); }
      } catch (e) { }
      if (L < 1.08) {
        o.dead = true; sfx2('orbHit', 0.8); flash('#fff', 0.08, 90);
        addRingFx(o.x, o.z, 0.4, 3.0, 0.4, 0xbfe8ff); addPillarFx(o.x, o.z, 0xe8f4ff, 0.32, 0.7);
        spawnSparks3D(o.x, 1.2, o.z, 14, 0xcfeeff, 9, 0.5, 8); spawnDustRing(o.x, o.z, 1.0, 4, 0xbfe8ff);
        try { camShake = Math.max(camShake || 0, 0.25); } catch (e) { }
        hurt(o.dmg);
      } else if (o.ttl <= 0) o.dead = true;
    }
    disposeDeadFx();
  }

  function tickBossAnim(dt, movingSpd) {
    if (!O.boss) return;
    const ba = O.bossAnim;
    const R = O.bossRig;
    const sp = movingSpd == null ? (O.bossMoveSpd || 0) : movingSpd;
    // always face the player with a smooth shortest-arc yaw (model forward is local -Z -> yaw = atan2(-dx, -dz))
    const pl = playerLocal();
    const yaw = bossFaceTarget(dt, pl.x, pl.z);
    let dy = 0, rx = 0, rz = 0, extraYaw = 0, sy = 1, sxz = 1;
    if (R && R.ok) {
      poseBossRig(R, dt, sp, ba, 0);
      dy += R.rootY || 0; rx += R.rootPitch || 0; rz += R.rootRoll || 0; extraYaw += R.lx || 0;
    }
    const idleY = 0.02 + Math.sin(O.phaseT * 1.8) * 0.03;
    // lunge offset along the boss's forward facing vector
    let lunge = 0;
    if (ba) {
      const tele = ba.tele || 0.8;
      if (ba.kind === 'leap') { const u = Math.max(0, Math.min(1, (ba.t - (tele - 0.26)) / 0.64)); lunge = u * 1.15; }
      else if (ba.kind === 'paw') lunge = 0.35 * Math.max(0, Math.min(1, ba.t / tele));
      else if (ba.kind === 'rear') lunge = 0.2 * Math.max(0, Math.min(1, ba.t / tele));
      else if (ba.kind === 'dash') lunge = 0.45 * Math.sin(Math.min(1, ba.t / Math.max(0.2, ba.total || 1)) * Math.PI);
    }
    const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
    let px = O.bossPos.x + fwdX * lunge, pz = O.bossPos.z + fwdZ * lunge;
    const lr = Math.hypot(px, pz); if (lr > BOSS_R) { px *= BOSS_R / lr; pz *= BOSS_R / lr; }
    O.boss.position.set(px, idleY + dy, pz);
    O.boss.rotation.set(rx, yaw + extraYaw, rz);
    O.boss.scale.set(sxz, sy, sxz);
    try {
      if (O.eclipseHalo) O.eclipseHalo.material.opacity = 0.085 + 0.03 * Math.sin(totalT * 1.4);
      if (O.eclipseRing) O.eclipseRing.rotation.z = totalT * 0.25;
      if (O.eclipseRing2) O.eclipseRing2.rotation.z = -totalT * 0.18;
      if (O.embers) O.embers.rotation.y = totalT * 0.03;
      if (O.floorRunes) O.floorRunes.children.forEach((m, i) => { if (m.material && m.material.opacity != null) m.material.opacity = (m.material.userData ? m.material.userData.o : (m.material.userData.o = m.material.opacity)) * ((O.p1Rage || O.phase >= 2 ? 1.05 : 0.82) + 0.18 * Math.sin(totalT * (O.p1Rage ? 4.4 : 2.2) + i * 0.7)); });
      if (O.skyGrid) { O.skyGrid.rotation.z = totalT * 0.014; O.skyGrid.position.y = 15 + Math.sin(totalT * 0.5) * 0.3; }
    } catch (e) { }
  }
  // P1 / P2 boss movement AI: prowls around the player like a predator (orbiting at melee-ish range, facing them), never static
  function bossProwlAI(dt, mode) {
    const p = playerLocal();
    const a = O.atk, d = a ? a.def.id : '';
    let pinned = false;
    if (a && ((d === 'pounce' && a.t >= a.def.tele - 0.34) || d === 'shockwave' && a.t >= a.def.tele - 0.2)) pinned = true;
    if (O.bossStaggerT > 0 || O.bossHowlT > 0) pinned = true;
    if (pinned) { O.bossMoveSpd = Math.max(0, (O.bossMoveSpd || 0) - dt * 6); bossFaceTarget(dt, p.x, p.z); return; }
    const t = O.phaseT;
    const dir = mode === 1 ? 1 : -1;
    const ang = t * (mode === 1 ? 0.48 : 0.62) * dir + (mode === 1 ? 0.9 : 2.2);
    const rad = mode === 1 ? (O.p1Rage ? 6.0 : 6.8) + Math.sin(t * 0.63) * 1.7 : 8.2 + Math.sin(t * 0.7) * 2.2;
    // orbit offset around the player, clamped to the platform circle, then re-clamped after the min-distance push
    let tx = p.x + Math.sin(ang) * rad, tz = p.z + Math.cos(ang) * rad;
    let tr = Math.hypot(tx, tz); if (tr > BOSS_R) { tx *= BOSS_R / tr; tz *= BOSS_R / tr; }
    let ddx = tx - p.x, ddz = tz - p.z, dd = Math.hypot(ddx, ddz) || 1;
    if (dd < 4.4) { tx = p.x + ddx / dd * 4.4; tz = p.z + ddz / dd * 4.4; tr = Math.hypot(tx, tz); if (tr > BOSS_R) { tx *= BOSS_R / tr; tz *= BOSS_R / tr; } }
    const spd = mode === 1 ? (O.p1Rage ? 4.2 : 3.6) : 4.6;
    const ox = O.bossPos.x, oz = O.bossPos.z, ddx2 = tx - ox, ddz2 = tz - oz, L = Math.hypot(ddx2, ddz2) || 0.001;
    const mul = a ? 0.55 : 1;
    const step = Math.min(L, spd * dt * mul);
    O.bossPos.x += ddx2 / L * step; O.bossPos.z += ddz2 / L * step;
    clampBossPos(BOSS_R);
    bossFaceTarget(dt, p.x, p.z);
    const want = (step / Math.max(0.0001, dt)) / spd;
    O.bossMoveSpd = (O.bossMoveSpd || 0) + (Math.min(1, want) - (O.bossMoveSpd || 0)) * Math.min(1, dt * 10);
  }
  function atkHint(txt) {
    try { if (!O.hintEl) return; O.hintEl.textContent = txt; O.hintEl.classList.add('on'); clearTimeout(O._ht); O._ht = setTimeout(() => { try { O.hintEl.classList.remove('on'); } catch (e) { } }, 1000); } catch (e) { }
  }
  function bossHowl(dur) {
    O.bossHowlT = dur || 1.9; O.bossHowlDur = dur || 1.9; O._howlSfx = false;
    if (O.atk) { clearAtkMeshes(O.atk.data); O.atk = null; }
    clearAtkFx(); O.bossAnim = null; O.p1Rage = true;
  }
  function bossStagger(dur) {
    O.bossStaggerT = dur || 2.4; O.bossStaggerDur = dur || 2.4; O.bossStaggerHit = false;
    sfx2('stagger'); flash('#fff', 0.45, 380); banner('STAGGERED', 'LIGHT HIM UP', 1300);
    try { camShake = Math.max(camShake || 0, 0.75); } catch (e) { }
    spawnDustRing(O.bossPos.x, O.bossPos.z, 2.2, 6, 0xcfe4ff); spawnSparks3D(O.bossPos.x, 2.2, O.bossPos.z, 26, 0xdff0ff, 8, 0.8, 8);
    addRingFx(O.bossPos.x, O.bossPos.z, 0.5, 5.5, 0.55, 0xcfe4ff);
  }

  /* ---------- phases ---------- */
  function hideHud() { try { O.hud.classList.remove('on'); } catch (e) { } }
  function showPhp(on) { try { const ph = document.getElementById('one-php'); if (ph) ph.style.display = on ? '' : 'none'; } catch (e) { } }
  function showHud() { try { O.hud.classList.add('on'); } catch (e) { } }
  function resetArenaState() {
    clearAtkFx(); disposeDeadFx();
    restoreBossVisuals();
    resetBossFlags();
    clearPlayerLocks();
    O.atk = null; O.atkCd = 0.6; O.atkDeck = []; O.orbs.length = 0; O.beams.length = 0; O.markers.length = 0;
    O.hp = O.maxHp || 300; O.fail = false; O.cannonCharge = 0; O.cannonFired = false; O.stunT = 0; O.shipT = 0; O.shipBusy = 0; O.shipMissile = 0; O.p1OrbT = 2.4; O.bossAnim = null; O.vmKick = 0; O.muzzleT = 0; O.oneDead = false; O.oneBoomDone = false; O.oneBoom1 = false; O.oneBoom2 = false; O.oneEnraged = false; O.p4Ready = false; O.p3AtkCd = 1.2; O.p3Swipe = null; O.p3Beams = null; O.p3Breath = null; O.p3Nova = null; O.oneAtkAnim = null; O.projectiles.length = 0; O.missiles.length = 0; O.canP4 = false; O.p1Rage = false; O.p1Howled = false; O.bossHowlT = 0; O.bossStaggerT = 0; O._stTh = {}; O._comboNext = null; O.bossMoveSpd = 0; O.p2OrbT = 3.0; O.cannonPressing = false; O.cannonHeld = false; O.fireHold = false; O.pickupUse = false; O._p3cap = false; O._p3cap2 = false; O._meteorSpots = null; O._meteorT = 0;
    try { p3ClearExtras(); if (O.p3CutFx) { try { if (O.p3CutFx.pillar && O.space) O.space.remove(O.p3CutFx.pillar); for (const r of O.p3CutFx.rings) if (O.space) O.space.remove(r); } catch (e) { } O.p3CutFx = null; } } catch (e) { }
    try { if (O.cannonObj) { if (O.space) O.space.remove(O.cannonObj); O.cannonObj = null; } for (const r of O._cannonRings || []) { try { if (O.space && r && r.m) O.space.remove(r.m); } catch (e) { } } O._cannonRings = []; } catch (e) { }
    try { if (O.shipMissileObj) { if (O.space) O.space.remove(O.shipMissileObj.m); O.shipMissileObj = null; } if (O.fighter) O.fighter.visible = false; } catch (e) { }
    try { if (O.p4) { if (O.p4.term && O.space) O.space.remove(O.p4.term); if (O.p4.tiny && O.space) O.space.remove(O.p4.tiny); if (O.p4.tinyLight && O.space) O.space.remove(O.p4.tinyLight); if (O.p4.tinyHalo && O.space) O.space.remove(O.p4.tinyHalo); if (O.p4.choices && O.p4.choices.parentNode) O.p4.choices.parentNode.removeChild(O.p4.choices); } O.p4 = null; } catch (e) { }
    try { clearSparks(); if (O.hintEl) O.hintEl.classList.remove('on'); if (O.reticle) O.reticle.classList.remove('on', 'hot'); } catch (e) { }
    try { O.failEl.classList.remove('on'); } catch (e) { }
    try { if (O.bannerEl) O.bannerEl.classList.remove('on'); if (O.hud) O.hud.classList.remove('one-banner-on'); O.colorTextEl.classList.remove('on'); } catch (e) { }
    try { O.cannonBtn.classList.remove('on'); } catch (e) { }
    try { if (O.pickupBeacon) O.pickupBeacon.visible = false; if (O.blasterPickup) O.blasterPickup.visible = false; } catch (e) { }
    try { if (O.blackEl) { O.blackEl.style.transition = 'none'; O.blackEl.classList.remove('on'); } } catch (e) { }
  }
  function enterArenaEnv() {
    if (!O.saved) { try { O.saved = { bg: scene.background, fog: scene.fog, far: camera.far, worldVis: worldRoot.visible, cut: (W.__cutscene && W.__cutscene.active), pos: { x: player.x, z: player.z, y: player.y || 0, yaw: player.yaw, pitch: player.pitch } }; } catch (e) { O.saved = null; } }
    try {
      if (W.__voidCleanup) W.__voidCleanup(false);
      worldRoot.visible = false;
      if (O.space) O.space.visible = false;
      scene.background = new THREE.Color(0x020204); scene.fog = null; camera.far = 600; camera.updateProjectionMatrix();
      document.body.classList.add('theone-active');
      document.body.classList.remove('one-letbe-space');
      hideLetBeHud();
      if (O.letBeCraft) O.letBeCraft.visible = false;
      O.letBeSpace = false;
      if (W.__cutscene) W.__cutscene.active = true;
      if (O.blackEl) { O.blackEl.style.transition = 'none'; O.blackEl.classList.add('on'); }
    } catch (e) { }
  }
  function beginIntro() {
    if (W.__antivirusMode && W.__antivirusMode()) return false;   // ordinary house sim: no boss encounters
    ensureDom(); setupArena(); buildBossJazzy();
    try { if (window.__sbxApi) { window.__sbxApi.setMenu(false); window.__sbxApi.cursorOff(); } } catch (e) { }
    restoreBossVisuals(); resetBossFlags(); clearPlayerLocks();
    O.active = true; O.phase = 1; O.mode = 'intro'; O.phaseT = 0; O.introT = 0; O.maxHp = 300; O.hp = 300; O.bossHp = 0; O.blaster = false; O.cannon = false; O.cannonPressing = false; O.cannonHeld = false; O.fireHold = false; O.choiceMade = false; O.choice = '';
    O.bossYaw = Math.PI; setOneDither(0.35);
    enterArenaEnv();
    try {
      O.arena.visible = true; O.boss.visible = true; O.boss.position.set(0, 0, -7); O.bossPos = { x: 0, z: -7 }; O.boss.rotation.set(0, O.bossYaw, 0); O.boss.scale.set(1, 1, 1);
      if (O.blasterPickup) O.blasterPickup.visible = false; if (O.spawnCrack) O.spawnCrack.scale.setScalar(0.01);
      player.x = AX + 0; player.z = AZ + 8; player.y = 0; player.yaw = 0; player.pitch = -0.02; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true; yVis = 0;
      if (typeof viewG !== 'undefined' && viewG) viewG.visible = false;
      if (O.blasterVm) O.blasterVm.visible = false; if (O.fist) O.fist.visible = false;
    } catch (e) { }
    hideHud(); setCap('', ''); musicStart('omen'); try { ambStart(0.085); } catch (e) { } try { sfx2('gong'); } catch (e) { }
    try { banner('???', 'ROUND 10 / 10  ?  FINAL PROTOCOL', 1900); } catch (e) { }
    try { if (O.failEl) O.failEl.classList.remove('on'); } catch (e) { }
    try { if (W.__cutscene) W.__cutscene.active = true; } catch (e) { }
    try { document.body.classList.add('theone-active'); } catch (e) { }
    if (O.blackEl) { O.blackEl.style.transition = 'none'; O.blackEl.classList.add('on'); requestAnimationFrame(() => { try { O.blackEl.style.transition = 'opacity 1.4s ease'; O.blackEl.classList.remove('on'); } catch (e) { } }); }
    return true;
  }
  function startPhase1() {
    try { if (W.__cutscene) W.__cutscene.active = false; } catch (e) { }
    resetArenaState();
    O.phase = 1; O.mode = 'fight'; O.phaseT = 0; O.surviveT = 0; O.maxHp = 300; O.hp = 300; O.blaster = false; O.cannon = false; O.cannonPressing = false; O.cannonHeld = false; O.fireHold = false;
    O.bossYaw = Math.PI;
    O.arena.visible = true; if (O.space) O.space.visible = false;
    O.boss.visible = true; O.boss.position.set(0, 0, -5); O.bossPos = { x: 0, z: -5 }; O.boss.scale.set(1, 1, 1); O.boss.rotation.set(0, O.bossYaw, 0);
    try { if (O.bossOne) O.bossOne.visible = false; } catch (e) { }
    try { player.x = AX; player.z = AZ + 8; player.y = 0; player.yaw = 0; player.pitch = -0.02; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true; yVis = 0; if (typeof viewG !== 'undefined' && viewG) viewG.visible = false; } catch (e) { }
    try { if (O.blasterVm) O.blasterVm.visible = false; if (O.fist) O.fist.visible = false; } catch (e) { }
    clearPlayerLocks();
    if (O.blasterPickup) O.blasterPickup.visible = false; if (O.spawnCrack) O.spawnCrack.scale.setScalar(0.01);
    if (O.blackEl) { O.blackEl.style.transition = 'opacity .9s ease'; O.blackEl.classList.remove('on'); }
    showHud(); showPhp(true); musicStart('omen'); setHud(); O.musicIntensity = 0.4; try { ambSet(0.085); } catch (e) { }
    banner('???', 'PHASE 1 ? SURVIVE', 1600);
    return true;
  }
  function transitionToPhase2() {
    if (O.atk) { clearAtkMeshes(O.atk.data); }
    O.mode = 'trans'; O.phaseT = 0; O.blaster = false; O._transLine = false; clearAtkFx(); O.atk = null; O.bossAnim = null; O.pickupUse = false; setCap('', '');
    clearPlayerLocks();
    try { O.boss.visible = true; O.boss.scale.set(1, 1, 1); O.boss.rotation.set(0, O.bossYaw, 0); O.boss.position.set(O.bossPos.x, 0.1, O.bossPos.z); } catch (e) { }
    sfx2('boom'); flash('#fff', 0.85, 600);
    // giant white eye beam hits floor, crack opens and A-TECH BLASTER rises
    if (O.spawnCrack) O.spawnCrack.scale.setScalar(1.0);
    if (O.blasterPickup) O.blasterPickup.visible = false;
    addMark(0, -2.6, 2.8, 0.9, 0xffffff);
    showHud(); showPhp(true); setHud();
  }
  function startPhase2() {
    try { if (W.__cutscene) W.__cutscene.active = false; } catch (e) { }
    O.bossMax = 2800; O.bossHp = 2800;
    resetArenaState();
    O.phase = 2; O.mode = 'fight'; O.phaseT = 0; O.bossMax = 2800; O.bossHp = 2800; O.maxHp = 300; O.hp = 300; O.blaster = true; O.cannon = false; O.cannonPressing = false; O.cannonHeld = false; O.fireHold = false;
    O.fail = false; clearPlayerLocks();
    O.arena.visible = true; if (O.space) O.space.visible = false; O.boss.visible = true;
    O.bossYaw = Math.PI; O.bossPos = { x: 0, z: -7 }; O.boss.position.set(0, 0, -7); O.boss.rotation.set(0, O.bossYaw, 0); O.boss.scale.set(1, 1, 1);
    try { if (O.spawnCrack) O.spawnCrack.scale.setScalar(1); if (O.blasterPickup) O.blasterPickup.visible = false; if (typeof viewG !== 'undefined' && viewG) viewG.visible = false; } catch (e) { }
    try { const bv = ensureBlasterViewModel(); if (bv) bv.visible = true; if (O.fist) O.fist.visible = false; } catch (e) { }
    showHud(); showPhp(true); musicStart('duel'); setHud(); O.musicIntensity = 0.6; try { ambSet(0.075); } catch (e) { } banner('A-TECH BLASTER', 'PHASE 2 ? BREAK HIM', 1300);
    return true;
  }
  function endPhase2() {
    if (O.mode !== 'fight') return;
    O.mode = 'p2end'; O.phaseT = 0; clearAtkFx(); setCap('', '');
    O._p2cap1 = false; O._p2cap2 = false; O._p2fade = false; O._p2boom = false; O._p2cred = false; O._p2implodeSfx = null;
    try { if (O.blasterVm) O.blasterVm.visible = false; } catch (e) { }
    sfx2('boom'); flash('#fff', 1, 900);
    musicStart('sad');
    try { if (O.bossAura) O.bossAura.material.opacity = 0.35; } catch (e) { }
    whiteoutBossMaterials(true);
  }
  function startCredits() {
    O.mode = 'credits'; O.phaseT = 0; O._crdErr = ''; O._crShakeT = null; hideHud(); setCap('', '');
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
      const inner = cr.querySelector('.cr-inner'); inner.innerHTML = '<div class="cr-move"></div>'; const mv = inner.firstChild;
      for (const [k, t] of lines) { const d = document.createElement('div'); d.className = k === 'h' ? 'cr-h' : 'cr-l'; d.textContent = t; mv.appendChild(d); }
      resetCreditsDom();
      cr.classList.remove('glitch', 'crack'); cr.classList.add('on'); O.creditsInner = mv; O.creditsMove = mv; O.creditsLines = mv.children.length;
      mv.style.transform = 'translateY(0)';
      O._crGlitch = false; O._crCrack = false; O._crBoom = false; O._crToSpace = false; O._crSk = 0;
    } catch (e) { }
  }
  function startPhase3() {
    try { if (W.__cutscene) W.__cutscene.active = false; } catch (e) { }
    resetArenaState();
    O.phase = 3; O.mode = 'fight'; O.phaseT = 0; O.bossMax = 6000; O.bossHp = 6000; O.maxHp = 280; O.hp = 280; O.blaster = true; O.cannon = false; O.cannonPressing = false; O.cannonHeld = false; O.fireHold = false; O.cannonCharge = 0; O.cannonFired = false; O.stunT = 0;
    O.shipT = 8 + Math.random() * 5; O.shipBusy = 0; O.shipMissile = 0; O.p3AtkCd = 1.5; O.oneDead = false; O.oneBoomDone = false; O.oneBoom1 = false; O.oneBoom2 = false; O.p4Ready = false; O.oneEnraged = false;
    O.p3Swipe = null; O.p3Beams = null; O.p3Breath = null; O.p3Nova = null; O.oneAtkAnim = null; O.oneFallDelay = 0.5; O._meteorSpots = null; O._meteorT = 0;
    try { if (O.fighter) O.fighter.visible = false; if (O.shipMissileObj) { try { O.space.remove(O.shipMissileObj.m); } catch (e) { } O.shipMissileObj = null; } } catch (e) { }
    try { if (O.p3CutFx) { try { O.space.remove(O.p3CutFx.pillar); for (const r of O.p3CutFx.rings) O.space.remove(r); } catch (e) { } O.p3CutFx = null; } } catch (e) { }
    try { if (O.cannonObj) { O.space.remove(O.cannonObj); O.cannonObj = null; } p3ClearExtras(); } catch (e) { }
    O.arena.visible = false; const G = setupSpace(); G.visible = true;
    try {
      // explosion/white layer is fully covering the screen: stagger the credits/cracks out underneath, then dissolve into space
      if (O.blackEl) { O.blackEl.style.transition = 'none'; O.blackEl.classList.remove('on'); O.blackEl.style.transition = ''; }
      if (O.creditExplode) { O.creditExplode.style.transition = 'none'; O.creditExplode.style.opacity = '1'; }
      if (O.creditCracks) {
        O.creditCracks.style.transition = 'opacity .38s ease'; O.creditCracks.style.opacity = '0'; O.creditCracks.style.transform = 'scale(1.08)';
        setTimeout(() => { try { O.creditCracks.classList.remove('on'); O.creditCracks.style.transition = ''; O.creditCracks.style.opacity = ''; O.creditCracks.style.transform = ''; } catch (e) { } }, 420);
      }
      if (O.creditsEl) {
        O.creditsEl.style.transition = 'opacity .55s ease, transform .55s ease'; O.creditsEl.style.opacity = '0'; O.creditsEl.style.transform = 'scale(1.12)';
        setTimeout(() => { try { O.creditsEl.classList.remove('on', 'glitch', 'crack'); O.creditsEl.style.transition = ''; O.creditsEl.style.opacity = ''; O.creditsEl.style.transform = ''; O.creditsEl.style.animation = ''; O.creditsEl.style.marginLeft = '0px'; O.creditsEl.style.marginTop = '0px'; } catch (e) { } }, 600);
      }
      if (O.creditExplode) { requestAnimationFrame(() => { try { O.creditExplode.style.transition = 'opacity 1.4s ease'; O.creditExplode.style.opacity = '0'; } catch (e) { } }); }
      scene.background = new THREE.Color(0x01020a); scene.fog = null; camera.far = 1600; camera.updateProjectionMatrix();
      O.flight = { x: 0, y: 0, z: 12, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0 };
      try { player.yaw = 0; player.pitch = 0; } catch (e) { }
      if (O.bossOne) { O.bossOne.visible = true; O.bossOne.position.set(0, -8.5, -36); O.bossOne.scale.setScalar(1); O.bossOne.rotation.set(0, 0, 0); if (O.oneJaw) O.oneJaw.rotation.z = -0.14; }
      O.bossPos3 = { x: 0, y: -8.5, z: -36 };
      for (let i = 0; i < O.planets.length; i++) { const p = O.planets[i]; if (p.base) p.g.position.copy(p.base); if (!p.alive) { p.alive = true; p.g.visible = true; } }
      if (O.failEl) O.failEl.classList.remove('on');
      if (O.mothership) O.mothership.visible = true; if (O.bossOne) { if (O.oneHalo) O.oneHalo.visible = true; if (O.oneHalo2) O.oneHalo2.visible = true; if (O.oneAura) O.oneAura.visible = true; }
      if (O.blasterVm) O.blasterVm.visible = true; if (O.fist) O.fist.visible = false;
      if (typeof viewG !== 'undefined' && viewG) viewG.visible = false;
      O.p3Extra = [];
    } catch (e) { }
    clearPlayerLocks();
    showHud(); showPhp(true); musicStart('one'); setHud(); O.musicIntensity = 0.45; try { ambSet(0.06); } catch (e) { }
    banner('THE ONE', 'PHASE 3 ? THE REAL BATTLE BEGINS NOW', 2200);
    setTimeout(() => { try { if (O.mode === 'fight' && O.phase === 3) banner('WARNING', 'REALITY.ENGINE ANNOUNCEMENT: WATCH OUT, THE REAL BATTLE BEGINS NOW!!!', 3000); } catch (e) { } }, 1400);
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
    O.cannonFired = true; O.cannonCharge = 1.4; O.cannonPressing = false; O.mode = 'cannon'; O.phaseT = 0;
    try { if (O.cannonBtn) O.cannonBtn.classList.remove('on'); if (O.colorTextEl) O.colorTextEl.classList.remove('on'); if (O.blasterVm) O.blasterVm.visible = false; if (O.reticle) O.reticle.classList.remove('on', 'hot'); if (O.fist) O.fist.visible = false; } catch (e) { }
    sfx2('cannonFire'); flash('#fff', 0.85, 700); try { camShake = Math.max(camShake || 0, 0.7); } catch (e) { }
    banner('COSMIC CANNON', 'FIRE', 900);
    try {
      const G = O.space; const g = new THREE.Group(); g.name = 'cosmicCannonShot';
      const core = new THREE.Mesh(new THREE.DodecahedronGeometry(1.0, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); g.add(core);
      const shell = new THREE.Mesh(new THREE.SphereGeometry(1.55, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); g.add(shell);
      const rings = [];
      for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(1.9 + i * 0.55, 0.12 - i * 0.02, 8, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(i * 0.3, 1, 0.62), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); r.rotation.set(i * 0.7, i * 1.1, i * 0.4); g.add(r); rings.push(r); }
      let glow = null; try { glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); glow.scale.set(11, 11, 1); g.add(glow); } catch (e) { }
      const f = O.flight; const fwd = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(player.pitch || 0, player.yaw || 0, 0, 'YXZ'));
      O._cannonStart = new THREE.Vector3(f.x + fwd.x * 3.2, f.y + fwd.y * 3.2 - 0.3, f.z + fwd.z * 3.2);
      g.position.copy(O._cannonStart); g.scale.setScalar(0.7); G.add(g);
      O.cannonObj = g; O.cannonCore = core; O.cannonGlow = glow; O.cannonShell = shell; O.cannonRings = rings; O._cannonTrailT = 0; g.userData = { core, shell, glow, rings };
      explodeAt(O._cannonStart.x, O._cannonStart.y, O._cannonStart.z, 4);
    } catch (e) { }
  }
  function phase3Kill() {
    if (O.mode !== 'cannon') return;
    O.mode = 'p3cut'; O.phaseT = 0; O.oneDead = true; O.oneVanishT = 0; O.oneFallDelay = 0.95; O.oneBoomDone = false; O.oneBoom1 = false; O.oneBoom2 = false; O.p4Ready = false;
    sfx2('hugeBoom'); flash('#fff', 1, 1500); try { camShake = Math.max(camShake || 0, 1.2); } catch (e) { }
    banner('', '', 10); hideHud();
    try {
      const bx = O.bossOne ? O.bossOne.position.x : O.bossPos3.x, by = (O.bossOne ? O.bossOne.position.y : O.bossPos3.y) + 8, bz = O.bossOne ? O.bossOne.position.z : O.bossPos3.z;
      // impact obliterates every planet in frame
      for (const p of O.planets) { if (!p.alive) continue; p.alive = false; try { p.g.visible = false; } catch (e) { } explodeAt(p.g.position.x, p.g.position.y, p.g.position.z, p.r * 1.5); }
      explodeAt(bx, by, bz, 10); explodeAt(bx + 6, by - 5, bz + 4, 6); explodeAt(bx - 7, by + 3, bz - 4, 6);
      // rainbow pillar through THE ONE + expanding prism rings
      let pillar = null; const rings = [];
      try {
        pillar = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 8.5, 190, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); pillar.position.set(bx, by, bz); O.space.add(pillar);
        for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(7 + i * 2.4, 0.34, 8, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(i * 0.25, 1, 0.62), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); r.position.set(bx, by, bz); r.rotation.set(0.6 + i * 0.5, i * 0.7, i * 0.3); O.space.add(r); rings.push(r); }
      } catch (e) { }
      O.p3CutFx = { t: 0, pillar, rings };
      if (O.cannonObj) { try { O.space.remove(O.cannonObj); } catch (e) { } O.cannonObj = null; }
      if (O.fist) O.fist.visible = false;
      O.p3Swipe = null; O.p3Beams = null; O.p3Breath = null; O.p3Nova = null; O.oneAtkAnim = null;
    } catch (e) { }
    for (let i = 0; i < 3; i++) setTimeout(() => { try { if (O.mode === 'p3cut') { const bx = O.bossOne ? O.bossOne.position.x : 0, by = (O.bossOne ? O.bossOne.position.y : 0) + 8, bz = O.bossOne ? O.bossOne.position.z : 0; explodeAt(bx + (Math.random() - 0.5) * 16, by + (Math.random() - 0.5) * 12, bz + (Math.random() - 0.5) * 16, 7 + Math.random() * 4); sfx2('boom'); flash('#fff', 0.35, 200); } } catch (e) { } }, 260 + i * 230);
    musicStart('sad');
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

  /* ---------- player shooting: honest ray tests (no aimbot), headshots crit, visible muzzle flash/recoil ---------- */
  function raySphere(origin, dir, cx, cy, cz, r) {
    const ox = origin.x - cx, oy = origin.y - cy, oz = origin.z - cz;
    const b = ox * dir.x + oy * dir.y + oz * dir.z;
    const c = ox * ox + oy * oy + oz * oz - r * r;
    const disc = b * b - c; if (disc < 0) return -1;
    const t = -b - Math.sqrt(disc); return t > 0 ? t : -1;
  }
  function blasterAimInfo() {
    try {
      const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
      const origin = camera.position.clone();
      if (O.phase === 2 && O.boss && O.boss.visible) {
        const bx = O.bossPos.x + AX, bz = O.bossPos.z + AZ, sc = (O.boss.scale && O.boss.scale.y) || 1;
        const th = raySphere(origin, dir, bx, 3.55, bz, 1.55);
        const tb = raySphere(origin, dir, bx, 1.9, bz, 2.45);
        if (th > 0) return { hit: true, crit: true, t: th, point: origin.clone().addScaledVector(dir, th), dir, origin };
        if (tb > 0) return { hit: true, crit: false, t: tb, point: origin.clone().addScaledVector(dir, tb), dir, origin };
        return { hit: false, t: 26, point: origin.clone().addScaledVector(dir, 26), dir, origin };
      }
      if (O.phase === 3 && O.bossOne && O.bossOne.visible) {
        O.bossOne.updateWorldMatrix(true, true);
        const hp = new THREE.Vector3(), bp = new THREE.Vector3();
        if (O.oneHead) O.oneHead.getWorldPosition(hp); else hp.copy(O.bossOne.position);
        if (O.oneBody) O.oneBody.getWorldPosition(bp); else bp.copy(O.bossOne.position);
        const th = raySphere(origin, dir, hp.x, hp.y, hp.z, 3.4);
        const tb = raySphere(origin, dir, bp.x, bp.y, bp.z, 6.2);
        if (th > 0) return { hit: true, crit: true, t: th, point: origin.clone().addScaledVector(dir, th), dir, origin };
        if (tb > 0) return { hit: true, crit: false, t: tb, point: origin.clone().addScaledVector(dir, tb), dir, origin };
        return { hit: false, t: 120, point: origin.clone().addScaledVector(dir, 120), dir, origin };
      }
      return { hit: false, t: 20, point: origin.clone().addScaledVector(dir, 20), dir, origin };
    } catch (e) { return { hit: false, t: 20, point: new THREE.Vector3(), dir: new THREE.Vector3(), origin: new THREE.Vector3() }; }
  }
  function addHitBurst(pos, crit) {
    try {
      const inSpace = O.phase === 3 && O.space;
      const G = inSpace ? O.space : O.arena; if (!G) return;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: crit ? 0xffe2a6 : 0xbfe8ff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      sp.position.copy(pos); try { sp.position.sub(G.position); } catch (e) { }
      const s = crit ? 2.3 : 1.35; sp.scale.set(s, s, 1); G.add(sp);
      (O.bursts = O.bursts || []).push({ m: sp, t: 0, dur: 0.22, s });
    } catch (e) { }
  }
  function tickBursts(dt) {
    if (!O.bursts || !O.bursts.length) return;
    for (let i = O.bursts.length - 1; i >= 0; i--) {
      const b = O.bursts[i]; b.t += dt; const k = Math.min(1, b.t / b.dur);
      try { b.m.material.opacity = 0.95 * (1 - k * k); b.m.scale.setScalar(b.s * (0.7 + k * 0.9)); } catch (e) { }
      if (k >= 1) { try { (O.space || O.arena || scene).remove(b.m); } catch (e) { } O.bursts.splice(i, 1); }
    }
  }
  function shootBlaster() {
    if (O.phase !== 2 || !O.blaster || O.mode !== 'fight' || O.fireCd > 0) return;
    O.fireCd = 0.165; O.vmKick = 1; O.muzzleT = 1; sfx2('blaster');
    try {
      const A = blasterAimInfo();
      addTracer(A.origin, A.point, A.hit ? (A.crit ? 0xffe6a0 : 0xffffff) : 0xbfe8ff);
      if (A.hit && O.mode === 'fight') {
        const stag = O.bossStaggerT > 0; let dmg = A.crit ? 56 : 30; if (stag) dmg = Math.round(dmg * 1.5);
        hitBoss(dmg); sfx2(A.crit ? 'crit' : 'bossHit'); dmgNum(String(dmg) + (A.crit || stag ? '!' : ''), '');
        addHitBurst(A.point, A.crit || stag); spawnSparks3D(A.point.x, A.point.y, A.point.z, A.crit ? 10 : 6, A.crit ? 0xffe2a6 : 0xbfe8ff, 6, 0.45, 7);
        try { camShake = Math.max(camShake || 0, 0.10); } catch (e) { }
      }
    } catch (e) { }
  }
  function shootSpaceBlaster() {
    if (O.phase !== 3 || O.mode !== 'fight' || O.fireCd > 0) return;
    O.fireCd = 0.145; O.vmKick = 1; O.muzzleT = 1; sfx2('spaceBlaster');
    try {
      const A = blasterAimInfo();
      addTracer(A.origin, A.point, A.hit ? (A.crit ? 0xffe6a0 : 0xaee4ff) : 0xaee4ff);
      if (A.hit && O.mode === 'fight') {
        const crit = O.stunT > 0; let dmg = A.crit ? 48 : 24; if (crit) dmg *= 2;
        hitBoss(dmg); sfx2((A.crit || crit) ? 'crit' : 'bossHit'); dmgNum(String(dmg) + (A.crit || crit ? '!' : ''), '');
        addHitBurst(A.point, A.crit || crit); try { spawnSparks3D(A.point.x, A.point.y, A.point.z, (A.crit || crit) ? 12 : 7, (A.crit || crit) ? 0xffe2a6 : 0xbfe8ff, 8, 0.5, 5); } catch (e) { }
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

  /* ---------- phase 3 ticks: space dogfight vs THE ONE ---------- */
  function p3AddExtra(m) { try { O.space.add(m); (O.p3Extra = O.p3Extra || []).push(m); } catch (e) { } return m; }
  function p3ClearExtras() { try { for (const m of (O.p3Extra || [])) { O.space.remove(m); if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); } } catch (e) { } O.p3Extra = []; }
  function rayDistToPoint(ox, oy, oz, dx, dy, dz, px, py, pz) {
    const vx = px - ox, vy = py - oy, vz = pz - oz; const t = vx * dx + vy * dy + vz * dz; if (t <= 0) return 999;
    const cx = ox + dx * t, cy = oy + dy * t, cz = oz + dz * t; return Math.hypot(px - cx, py - cy, pz - cz);
  }
  function tickPhase3(dt) {
    // flight controls (WASD + Space up / C down / Shift boost) + mouse look from player.yaw/pitch
    try {
      const f = O.flight, k = keys || {};
      let yaw = player.yaw || 0, pitch = player.pitch || 0;
      pitch = Math.max(-1.38, Math.min(1.38, pitch)); player.pitch = pitch;
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const fwdX = -Math.sin(yaw) * cp, fwdY = sp, fwdZ = -Math.cos(yaw) * cp;
      const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
      let ax = 0, ay = 0, az = 0, touchBoost = false;
      const ctrl = (O.mode === 'fight');
      if (ctrl) {
        if (k.KeyW || k.ArrowUp) { ax += fwdX; ay += fwdY; az += fwdZ; }
        if (k.KeyS || k.ArrowDown) { ax -= fwdX; ay -= fwdY; az -= fwdZ; }
        if (k.KeyD || k.ArrowRight) { ax += rightX; az += rightZ; }
        if (k.KeyA || k.ArrowLeft) { ax -= rightX; az -= rightZ; }
        if (k.Space) ay += 1;
        if (k.KeyC || k.ControlLeft || k.ControlRight) ay -= 1;
        // mobile touch flight: joystick steers/strafe along look direction (look pad sets pitch for climb/dive), RUN boosts
        try {
          if (typeof TOUCH !== 'undefined' && TOUCH && TOUCH.joyActive) {
            const jx = TOUCH.joyX, jy = TOUCH.joyY;
            if (Math.abs(jy) > 0.12 || Math.abs(jx) > 0.12) { ax += fwdX * jy + rightX * jx; ay += fwdY * jy; az += fwdZ * jy + rightZ * jx; }
          }
          if (TOUCH && TOUCH.run) touchBoost = true;
        } catch (e) { }
      }
      const L = Math.hypot(ax, ay, az) || 1; const spd = (k.ShiftLeft || k.ShiftRight || touchBoost ? 44 : 23);
      if (Math.hypot(ax, ay, az) > 0.01) { ax = ax / L * spd; ay = ay / L * spd; az = az / L * spd; }
      f.vx += (ax - f.vx) * Math.min(1, dt * 5.2); f.vy += (ay - f.vy) * Math.min(1, dt * 5.2); f.vz += (az - f.vz) * Math.min(1, dt * 5.2);
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      const rr = Math.hypot(f.x, f.y, f.z); if (rr > 78) { f.x *= 78 / rr; f.y *= 78 / rr; f.z *= 78 / rr; }
      f.y = Math.max(-30, Math.min(30, f.y));
      try { player.x = AX; player.z = AZ + 8; player.y = 0; player.vx = 0; player.vz = 0; player.vy = 0; } catch (e) { }
      try {
        camera.position.set(SX + f.x, f.y, SZ + f.z);
        camera.rotation.set(pitch, yaw, Math.sin(totalT * 1.3) * 0.015 + (f.vx * 0.004), 'YXZ');
        if (O.mode === 'cannon' || O.mode === 'p3cut') {
          // cinematic: keep THE ONE framed, with a little shake
          const bx = O.bossOne ? O.bossOne.position.x : O.bossPos3.x, by = (O.bossOne ? O.bossOne.position.y : O.bossPos3.y) + 8, bz = O.bossOne ? O.bossOne.position.z : O.bossPos3.z;
          camera.lookAt(SX + bx, by, SZ + bz); camera.rotation.z += Math.sin(totalT * 22) * 0.012;
        }
        let wantFov = 82;
        if (O.mode === 'fight' && O.cannon) wantFov = 82 - 11 * Math.min(1, O.cannonCharge / 1.4);
        else if (O.mode === 'cannon') wantFov = 73;
        else if (O.mode === 'p3cut') wantFov = 77;
        if (Math.abs(camera.fov - wantFov) > 0.15) { camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 4.5); camera.updateProjectionMatrix(); }
      } catch (e) { }
      if (O.blasterVm) { try { O.blasterVm.visible = (O.mode === 'fight' && !O.cannon); } catch (e) { } }
    } catch (e) { }
    // ---- THE ONE movement / AI / animation ----
    if (!O.oneDead && O.bossOne) {
      const t = O.phaseT, f = O.flight;
      if (O.stunT > 0) {
        O.stunT = Math.max(0, O.stunT - dt);
        O.bossOne.position.set(O.bossPos3.x + Math.sin(totalT * 42) * 0.18, O.bossPos3.y - 1.6 + Math.sin(totalT * 9) * 0.4, O.bossPos3.z);
        O.bossOne.rotation.z = Math.sin(totalT * 30) * 0.05; O.bossOne.rotation.x = 0.16;
        if (O.oneJaw) O.oneJaw.rotation.z = -0.62 + Math.sin(totalT * 24) * 0.06;
        if (O.oneRig) poseBossRig(O.oneRig, dt, 0.0, { kind: 'suck', t: 0.5, tele: 0.5, total: 1.2 }, 0);
      } else {
        const ang = Math.sin(t * 0.55) * 0.62 + 0.10, rad = 32 + Math.sin(t * 0.4) * 5, tx = f.x + Math.sin(ang) * rad, ty = -8.5 + Math.sin(t * 0.8) * 3.0, tz = f.z - Math.cos(ang) * rad;
        O.bossPos3.x += (tx - O.bossPos3.x) * Math.min(1, dt * 1.5); O.bossPos3.y += (ty - O.bossPos3.y) * Math.min(1, dt * 1.5); O.bossPos3.z += (tz - O.bossPos3.z) * Math.min(1, dt * 1.5);
        // attack lunge: a short surge toward the player along the attack kind
        let lx = 0, ly = 0, lz = 0, ex = 0, ez = 0, ey = 0, sw = 0;
        const aa = O.oneAtkAnim;
        if (aa) {
          aa.t += dt; const u = Math.min(1, aa.t / (aa.dur || 1.1)); sw = Math.sin(u * Math.PI); const back = sw;
          const dxp = (f.x - O.bossPos3.x), dyp = (f.y - O.bossPos3.y), dzp = (f.z - O.bossPos3.z), lp = Math.hypot(dxp, dyp, dzp) || 1;
          const surge = aa.kind === 'breath' ? 8 : aa.kind === 'paw' ? 7 : aa.kind === 'roar' ? 2 : 4;
          lx = dxp / lp * surge * back; ly = dyp / lp * surge * back; lz = dzp / lp * surge * back;
          if (aa.kind === 'breath' || aa.kind === 'roar') { ex = -0.28 * back * Math.sin(Math.min(1, u * 2)); ey = 6 * back; }
          if (aa.kind === 'paw') { ez = Math.sin(u * Math.PI * 3) * 0.28 * back; }
          if (u >= 1) O.oneAtkAnim = null;
        }
        // orbit dash: every ~8s THE ONE surges to the mirrored side of the player (keeps space flight honest)
        let dashK = 1.5;
        try {
          if (O._p3DashT == null) O._p3DashT = 6 + Math.random() * 3;
          O._p3DashT -= dt;
          if (O._p3DashT <= 0 && O.mode === 'fight') {
            O._p3DashT = 7 + Math.random() * 4; O._p3Dash = 0.55;
            try { sfx2('whoosh', 0.7); } catch (e) { }
          }
          if (O._p3Dash > 0) { O._p3Dash -= dt; dashK = 5.2; }
        } catch (e) { }
        let dtx = tx, dty = ty, dtz = tz;
        if (O._p3Dash > 0) {
          dtx = f.x * 2 - O.bossPos3.x; dty = f.y + (Math.random() - 0.5) * 10; dtz = f.z * 2 - O.bossPos3.z;
          const tr2 = Math.hypot(dtx - f.x, dty - f.y, dtz - f.z) || 1, tmax = 46;
          if (tr2 > tmax) { dtx = f.x + (dtx - f.x) * tmax / tr2; dty = f.y + (dty - f.y) * tmax / tr2; dtz = f.z + (dtz - f.z) * tmax / tr2; }
        }
        O.bossPos3.x += (dtx - O.bossPos3.x) * Math.min(1, dt * dashK); O.bossPos3.y += (dty - O.bossPos3.y) * Math.min(1, dt * dashK); O.bossPos3.z += (dtz - O.bossPos3.z) * Math.min(1, dt * dashK);
        if (O.oneRig) poseBossRig(O.oneRig, dt, 0.48 + (O.oneEnraged ? 0.3 : 0) + (O._p3Dash > 0 ? 0.45 : 0), aa ? { kind: aa.kind === 'paw' ? 'paw' : (aa.kind === 'breath' ? 'rear' : 'roar'), t: aa.t, tele: (aa.dur || 1.1) * 0.45, total: aa.dur || 1.1 } : null, 0);
        // apply the rig's root motion (lean/bank/bob) that was previously discarded for THE ONE
        let rPitch = 0, rRoll = 0, rY = 0;
        try { if (O.oneRig) { rPitch = O.oneRig.rootPitch || 0; rRoll = O.oneRig.rootRoll || 0; rY = Math.max(-1.6, Math.min(2.2, (O.oneRig.rootY || 0) * 4)); } } catch (e) { }
        O.bossOne.position.set(O.bossPos3.x + lx, O.bossPos3.y + ly + Math.sin(t * 2.4) * 0.6 + rY, O.bossPos3.z + lz);
        try { O.bossOne.lookAt(SX + f.x, f.y + 1.0, SZ + f.z); O.bossOne.rotateY(Math.PI); O.bossOne.rotateZ(ez + Math.sin(t * 3) * 0.025 + rRoll * 0.7); O.bossOne.rotateX(ex + rPitch * 0.55); } catch (e) { }
        if (O.oneJaw) O.oneJaw.rotation.z = -0.14 - 0.12 * (0.5 + 0.5 * Math.sin(t * 2.3)) - ((aa && (aa.kind === 'breath' || aa.kind === 'roar' || aa.kind === 'paw')) ? 0.34 * sw : 0);
      }
      try {
        if (O.oneHalo) { O.oneHalo.rotation.z = totalT * 0.4; O.oneHalo.material.opacity = 0.42 + 0.16 * Math.sin(t * 3.1); }
        if (O.oneHalo2) { O.oneHalo2.rotation.z = -totalT * 0.65; O.oneHalo2.material.opacity = 0.26 + 0.12 * Math.cos(t * 2.7); }
        if (O.oneAura) O.oneAura.material.opacity = 0.02 + 0.02 * Math.sin(t * 4) + (O.stunT > 0 ? 0.06 : 0);
      } catch (e) { }
      // aggressive attack director
      if (O.mode === 'fight' && O.stunT <= 0) {
        O.p3AtkCd = (O.p3AtkCd == null ? 1.2 : O.p3AtkCd) - dt;
        if (O.p3AtkCd <= 0) { O.p3AtkCd = (O.oneEnraged ? Math.max(0.52, 0.95 - O.phaseT * 0.003) : Math.max(0.78, 1.32 - O.phaseT * 0.004)) + Math.random() * 0.32; p3Attack(); }
      }
      // alien mothership flyby every 15-20s -> homing stun missile
      if (O.mode === 'fight') {
        if (O.shipBusy > 0) {
          O.shipBusy -= dt; const u = 1 - O.shipBusy / 3.0;
          if (O.fighter) {
            O.fighter.visible = true;
            const bx = O.bossPos3.x - f.x, bz = O.bossPos3.z - f.z, L = Math.hypot(bx, bz) || 1, nx = bx / L, nz = bz / L;
            // sweeps from behind-left of the player, across the view, toward The One
            const px = f.x - nx * 22 - nz * (26 - u * 52), py = 9 + Math.sin(u * Math.PI) * 4, pz = f.z - nz * 22 + nx * (26 - u * 52);
            O.fighter.position.set(px, py, pz);
            try { O.fighter.lookAt(f.x + nx * 12, 4, f.z + nz * 12); } catch (e) { }
          }
          if (O.shipMissile > 0) {
            O.shipMissile -= dt; const ms = O.shipMissileObj;
            if (ms) {
              const bx = O.bossPos3.x - ms.x, by = O.bossPos3.y - ms.y, bz = O.bossPos3.z - ms.z, L = Math.hypot(bx, by, bz) || 1, sp = 48;
              ms.x += bx / L * sp * dt; ms.y += by / L * sp * dt; ms.z += bz / L * sp * dt; ms.m.position.set(ms.x, ms.y, ms.z);
              if (L < 5.5) { O.shipMissile = 0; try { O.space.remove(ms.m); } catch (e) { } O.stunT = 4.0; sfx2('stun'); banner('DIRECT HIT', 'THE ONE STUNNED ? 4s', 1400); flash('#cfeeff', 0.5, 350); explodeAt(ms.x, ms.y, ms.z, 3); try { camShake = Math.max(camShake || 0, 0.7); } catch (e) { } }
            }
          }
          if (O.shipBusy <= 0) { if (O.fighter) O.fighter.visible = false; }
        } else {
          O.shipT -= dt;
          if (O.shipT <= 0) {
            O.shipT = 15 + Math.random() * 5; O.shipBusy = 3.0; O.shipMissile = 1.15; sfx2('alienMissile');
            const sx = f.x + (Math.random() - 0.5) * 20, sy = 12, sz = f.z - 30 + (Math.random() - 0.5) * 14;
            const mg = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x9fe0ff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); mg.scale.set(3.4, 3.4, 1);
            const mm = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 8), new THREE.MeshBasicMaterial({ color: 0xcfeeff, toneMapped: false })); mm.add(mg); mm.position.set(sx, sy, sz); O.space.add(mm); O.shipMissileObj = { m: mm, x: sx, y: sy, z: sz };
          }
        }
      }
    } else if (O.oneDead && O.bossOne) {
      // THE ONE falls through the void during the cannon cutscene
      O.oneVanishT = (O.oneVanishT || 0) + dt;
      const tt = O.oneVanishT - (O.oneFallDelay == null ? 0.5 : O.oneFallDelay);
      if (tt >= 0) {
        O.bossOne.position.y -= dt * (2.4 + tt * 5.5); O.bossOne.rotation.x += dt * 0.75; O.bossOne.rotation.z += dt * 0.95;
        try { O.bossOne.scale.setScalar(Math.max(0.25, 1 - tt * 0.10)); } catch (e) { }
      }
      if (tt > 0.35 && !O.oneBoom1) { O.oneBoom1 = true; explodeAt(O.bossOne.position.x + 6, O.bossOne.position.y + 6, O.bossOne.position.z, 8); sfx2('boom'); }
      if (tt > 1.15 && !O.oneBoom2) { O.oneBoom2 = true; explodeAt(O.bossOne.position.x - 5, O.bossOne.position.y + 4, O.bossOne.position.z, 10); sfx2('boom'); flash('#fff', 0.5, 300); }
      if (tt > 2.05 && !O.oneBoomDone) { O.oneBoomDone = true; explodeAt(O.bossOne.position.x, O.bossOne.position.y, O.bossOne.position.z, 17); sfx2('hugeBoom'); flash('#fff', 1, 900); O.bossOne.visible = false; }
      if (tt > 3.0 && !O.p4Ready) { O.p4Ready = true; startChoiceStage(); }
    }
    // enraged meteor storm: spawns falling meteors on a stagger
    if (O._meteorSpots && O._meteorSpots.length && O.mode === 'fight') {
      O._meteorT = (O._meteorT || 0) + dt;
      for (let i = 0; i < O._meteorSpots.length; i++) {
        const s = O._meteorSpots[i]; if (s.done || O._meteorT < s.at) continue; s.done = true;
        try {
          const mm = new THREE.Mesh(new THREE.SphereGeometry(1.2, 14, 10), new THREE.MeshStandardMaterial({ color: 0x3a1a10, roughness: 0.7, emissive: 0xff6a2a, emissiveIntensity: 0.95 }));
          const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff8a3a, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); gl.scale.set(9.5, 9.5, 1); mm.add(gl);
          const sz2 = 34; mm.position.set(s.x + (Math.random() - 0.5) * 6, s.y + sz2, s.z - 16); O.space.add(mm);
          const dx = s.x - mm.position.x, dy = s.y - mm.position.y, dz = s.z - mm.position.z, L = Math.hypot(dx, dy, dz) || 1, sp = 34;
          O.missiles.push({ m: mm, x: mm.position.x, y: mm.position.y, z: mm.position.z, vx: dx / L * sp, vy: dy / L * sp, vz: dz / L * sp, speed: sp, turn: 0.0, dmg: 22, ttl: 5, age: 0, meteor: true, radius: 3.1 });
        } catch (e) { }
      }
      if (O._meteorT > 2.2) { O._meteorSpots = null; O._meteorT = 0; }
    }
    // cosmic cannon charge (fight mode, boss at/below 5% -> unlocked)
    if (O.cannon && O.mode === 'fight') {
      const pressing = O.cannonPressing || !!(keys && keys.KeyF) || !!O.cannonHeld;
      const f = ensureFist(); if (f) { try { f.visible = true; O.rainbow += dt * 9; const hue = (O.rainbow % 6.28) / 6.28; const col = new THREE.Color().setHSL(hue, 1, 0.56); f.userData.mat.color.copy(col); f.userData.glow.material.color.copy(col); f.userData.glow.material.opacity = 0.25 + 0.2 * Math.sin(O.rainbow * 3); const ck = Math.min(1, O.cannonCharge / 1.4); f.position.set(0.0 + Math.sin(O.rainbow * 1.7) * 0.01 * ck, -0.04 + Math.sin(O.rainbow * 2) * 0.004, -0.14 - ck * 0.10); f.scale.setScalar(0.75 + ck * 0.42); } catch (e) { } }
      if (pressing) {
        if (O.cannonCharge <= 0) { sfx2('charge'); try { if (O.colorTextEl) { O.colorTextEl.querySelector('.oct').textContent = 'COSMIC CANNON CHARGING...'; O.colorTextEl.classList.add('on'); } } catch (e) { } }
        O.cannonCharge += dt;
        // charge particles: rainbow rings converging on the camera
        O._cannonRingT = (O._cannonRingT || 0) - dt;
        if (O._cannonRingT <= 0) { O._cannonRingT = 0.16; try { const hue = (totalT * 1.8) % 1; const rr = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.07, 6, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(hue, 1, 0.62), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); rr.position.set(SX + O.flight.x, O.flight.y, SZ + O.flight.z); rr.rotation.copy(camera.rotation); O.space.add(rr); (O._cannonRings = O._cannonRings || []).push({ m: rr, t: 0 }); } catch (e) { } }
        if (O.cannonCharge >= 1.4) { try { if (O.colorTextEl) O.colorTextEl.classList.remove('on'); } catch (e) { } fireCosmicCannon(); }
      }
      try { for (let i = (O._cannonRings || []).length - 1; i >= 0; i--) { const r = O._cannonRings[i]; r.t += dt; const k = Math.min(1, r.t / 0.42); r.m.scale.setScalar(1.35 - k * 1.15); r.m.material.opacity = 0.8 * (1 - k * 0.7); r.m.rotation.z += dt * 2; if (k >= 1) { O.space.remove(r.m); r.m.geometry.dispose(); r.m.material.dispose(); O._cannonRings.splice(i, 1); } } } catch (e) { }
    }
    // cosmic cannon cutscene flight: the rainbow fist rockets at THE ONE
    if (O.mode === 'cannon') {
      const C = O.cannonObj; const T = O.phaseT;
      const tgt = new THREE.Vector3(O.bossOne ? O.bossOne.position.x : O.bossPos3.x, (O.bossOne ? O.bossOne.position.y : O.bossPos3.y) + 8, O.bossOne ? O.bossOne.position.z : O.bossPos3.z);
      if (C && O._cannonStart) {
        const u = Math.max(0, Math.min(1, (T - 0.15) / 0.95)); const e = u * u * (3 - 2 * u);
        C.position.lerpVectors(O._cannonStart, tgt, e); C.position.y += Math.sin(e * Math.PI) * 4.0;
        C.scale.setScalar(0.7 + e * 2.6);
        try {
          for (let i = 0; i < C.userData.rings.length; i++) { const r = C.userData.rings[i]; r.rotation.x += dt * (4 + i * 1.5); r.rotation.y += dt * (3.2 + i); r.material.color.setHSL((totalT * 2.6 + i * 0.18) % 1, 1, 0.62); }
          const a = (totalT * 3.1) % 1; C.userData.core.material.color.setHSL(a, 1, 0.66); C.userData.shell.material.color.setHSL((a + 0.35) % 1, 1, 0.6); C.userData.glow.material.color.setHSL((a + 0.15) % 1, 1, 0.62);
          // rainbow wake orbs left behind
          O._cannonTrailT = (O._cannonTrailT || 0) - dt;
          if (O._cannonTrailT <= 0 && u < 0.98) {
            O._cannonTrailT = 0.035;
            const col = new THREE.Color().setHSL((totalT * 2.8) % 1, 1, 0.62);
            const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: col, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
            sp.position.copy(C.position).add(new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5)); sp.scale.setScalar(7 + Math.random() * 8);
            O.space.add(sp); EXPLOSIONS.push({ g: sp, core: sp, shell: sp, t: 0.55, dur: 0.5, size: 1, soft: true });
          }
        } catch (e) { }
        try { camShake = Math.max(camShake || 0, 0.25 + e * 0.5); } catch (e) { }
        if (u >= 1 || T > 1.35) phase3Kill();
      }
      // pre-impact blaster fire freeze: no regular attacks while charging
      O.p3AtkCd = Math.max(O.p3AtkCd == null ? 1 : O.p3AtkCd, 1.2);
    }
    // explosion pool
    for (let i = EXPLOSIONS.length - 1; i >= 0; i--) {
      const e = EXPLOSIONS[i]; e.t += dt; const k = Math.min(1, e.t / e.dur);
      try {
        if (e.soft) { e.g.material.opacity = Math.max(0, 0.9 * (1 - k)); e.g.scale.setScalar(e.g.scale.x * (1 + dt * 0.6)); if (k >= 1) { (O.space || scene).remove(e.g); EXPLOSIONS.splice(i, 1); } continue; }
        const es = 0.4 + k * 2.4; e.core.scale.setScalar(es * (e.size / 3 || 1)); e.shell.scale.setScalar(0.4 + k * 1.6); e.core.material.opacity = Math.max(0, 1 - k); e.shell.material.opacity = Math.max(0, 0.55 * (1 - k));
        if (k >= 1) { (O.space || scene).remove(e.g); EXPLOSIONS.splice(i, 1); }
      } catch (er) { EXPLOSIONS.splice(i, 1); }
    }
    // p3 cutscene fx (pillar of light / shock rings)
    if (O.p3CutFx) {
      const cf = O.p3CutFx; cf.t += dt;
      try {
        const k = Math.min(1, cf.t / 1.6);
        if (cf.pillar) { cf.pillar.material.opacity = Math.max(0, 0.75 * (1 - k)); cf.pillar.scale.set(1 + k * 0.8, 1, 1 + k * 0.8); }
        for (let i = 0; i < cf.rings.length; i++) { const r = cf.rings[i]; r.rotation.z += dt * (1.5 + i); const u = Math.min(1, cf.t / (1.0 + i * 0.25)); r.scale.setScalar(1 + u * (9 + i * 4)); r.material.opacity = Math.max(0, 0.8 * (1 - u)); r.material.color.setHSL((totalT * 2 + i * 0.25) % 1, 1, 0.62); }
        if (cf.t > 1.7) { try { O.space.remove(cf.pillar); cf.pillar.geometry.dispose(); cf.pillar.material.dispose(); for (const r of cf.rings) { O.space.remove(r); r.geometry.dispose(); r.material.dispose(); } } catch (e) { } O.p3CutFx = null; }
      } catch (e) { }
    }
  }
  function p3Attack() {
    if (!O.bossOne || O.oneDead) return;
    sfx2('tele');
    const f = O.flight, b = O.bossPos3;
    const kinds = O.oneEnraged ? ['paw', 'eyeBeams', 'breath', 'missiles', 'planet', 'paw', 'nova', 'meteor', 'sweep', 'breath', 'eyeBeams', 'meteor', 'comet', 'comet'] : ['paw', 'eyeBeams', 'breath', 'missiles', 'planet', 'paw', 'nova', 'eyeBeams', 'breath', 'comet'];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    try { atkHint('\u26A1 ' + ({ paw: 'VOID PAW', eyeBeams: 'EYE BEAMS', breath: 'STAR BREATH', missiles: 'SEEKERS', planet: 'PLANETS', nova: 'NOVA', meteor: 'METEOR STORM', sweep: 'EYE SWEEP', comet: 'COMET BARRAGE' }[kind] || kind.toUpperCase())); } catch (e) { }
    O.oneAtkAnim = { kind: kind === 'paw' ? 'paw' : (kind === 'breath' || kind === 'nova') ? 'breath' : kind === 'eyeBeams' ? 'roar' : (kind === 'meteor' || kind === 'sweep') ? 'roar' : 'paw', t: 0, dur: 1.2 };
    try {
      if (kind === 'meteor') {
        // enraged: a storm of burning meteors rains around the player
        O._meteorN = 0; O._meteorSpots = [];
        const f2 = O.flight;
        for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2 + Math.random() * 0.4, rr = 3 + Math.random() * 13; O._meteorSpots.push({ x: f2.x + f2.vx * 0.7 + Math.cos(a) * rr, y: f2.y + f2.vy * 0.7 + (Math.random() - 0.5) * 6, z: f2.z + f2.vz * 0.7 + Math.sin(a) * rr, at: 0.35 + i * 0.14 }); }
        sfx2('chargeLaser', 0.7);
      } else if (kind === 'sweep') {
        const ex = b.x, ey = b.y + 8, ez = b.z; const dx = f.x - ex, dy = f.y - ey, dz = f.z - ez, L = Math.hypot(dx, dy, dz) || 1;
        const beams = [], cores = [];
        for (let i = 0; i < 2; i++) {
          const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.0, 110, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd0c8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); O.space.add(bm); beams.push(bm);
          const cm = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 110, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); O.space.add(cm); cores.push(cm);
        }
        O.p3Beams = { t: 0, charge: 0.62, dur: 1.35, ox: ex, oy: ey, oz: ez, dx: dx / L, dy: dy / L, dz: dz / L, hitT: -1, beams, cores, sweep: (Math.random() < 0.5 ? 1 : -1) * 0.75 };
      } else if (kind === 'comet') {
        // comet barrage: fast burning heads fanned across the player's predicted path (dodge between streaks)
        for (let i = 0; i < 5; i++) {
          const rad = 1.15;
          const cm = new THREE.Mesh(new THREE.SphereGeometry(rad, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffc98a, toneMapped: false }));
          const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffa04a, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); gl.scale.set(rad * 7, rad * 7, 1); cm.add(gl);
          const ox2 = b.x + (Math.random() - 0.5) * 7, oy2 = b.y + 3 + (Math.random() - 0.5) * 5, oz2 = b.z + (Math.random() - 0.5) * 7;
          cm.position.set(ox2, oy2, oz2); O.space.add(cm);
          const spread = (i - 2) * 0.16, lead = 0.42 + i * 0.07;
          const tx2 = f.x + f.vx * lead + Math.cos(spread) * 0 - (-Math.sin(player.yaw)) * (i - 2) * 3.2;
          const ty2 = f.y + f.vy * lead + (i - 2) * 1.6;
          const tz2 = f.z + f.vz * lead - (-Math.cos(player.yaw)) * (i - 2) * 3.2;
          const dx = tx2 - ox2, dy = ty2 - oy2, dz = tz2 - oz2, L = Math.hypot(dx, dy, dz) || 1, sp = 40 + i * 2;
          O.projectiles.push({ m: cm, x: ox2, y: oy2, z: oz2, vx: dx / L * sp, vy: dy / L * sp, vz: dz / L * sp, dmg: 26, ttl: 4.5, r: rad + 0.9, kind: 'comet', spin: 0.8 });
          try { sfx2('alienMissile', 0.35); } catch (e) { }
        }
      } else if (kind === 'planet') {
        const n = 3;
        for (let i = 0; i < n; i++) {
          const big = i === 0, rad = big ? 3.0 : 1.5, pcol = big ? 0x8f7a5a : (i === 1 ? 0x6a86c9 : 0xb06a4a);
          const pm = new THREE.Mesh(new THREE.SphereGeometry(rad, 20, 14), new THREE.MeshStandardMaterial({ color: pcol, roughness: 0.85, emissive: pcol, emissiveIntensity: 0.22 }));
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffd9a0, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); glow.scale.set(rad * 4, rad * 4, 1); pm.add(glow);
          pm.position.set(b.x + (i - 1) * 4.5, b.y + 2 + i * 1.5, b.z); O.space.add(pm);
          const lead = 0.55 + i * 0.12; const tx = f.x + f.vx * lead, ty = f.y + f.vy * lead, tz = f.z + f.vz * lead;
          const dx = tx - (b.x + (i - 1) * 4.5), dy = ty - (b.y + 2 + i * 1.5), dz = tz - b.z, L = Math.hypot(dx, dy, dz) || 1, sp = big ? 27 : 34;
          O.projectiles.push({ m: pm, x: pm.position.x, y: pm.position.y, z: pm.position.z, vx: dx / L * sp, vy: dy / L * sp, vz: dz / L * sp, dmg: big ? 38 : 25, ttl: 5.5, r: rad + 0.75, kind: 'planet', spin: 1 + i * 0.7 });
        }
      } else if (kind === 'missiles') {
        for (let i = 0; i < 6; i++) {
          const mm = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffb070, toneMapped: false }));
          const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff9a4a, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); gl.scale.set(6.4, 6.4, 1); mm.add(gl);
          mm.position.set(b.x + (Math.random() - 0.5) * 6, b.y + 2 + (Math.random() - 0.5) * 5, b.z + (Math.random() - 0.5) * 6); O.space.add(mm);
          const a = Math.random() * Math.PI * 2;
          O.missiles.push({ m: mm, x: mm.position.x, y: mm.position.y, z: mm.position.z, vx: Math.cos(a) * 9, vy: 6, vz: Math.sin(a) * 9, speed: 15, turn: 1.45, dmg: 19, ttl: 7.5, age: 0 });
        }
      } else if (kind === 'paw') {
        const dx = f.x + f.vx * 0.4 - b.x, dy = f.y + f.vy * 0.4 - b.y, dz = f.z + f.vz * 0.4 - b.z, L = Math.hypot(dx, dy, dz) || 1;
        const ex = b.x + dx / L * 34, ey = b.y + dy / L * 34, ez = b.z + dz / L * 34;
        const wm = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 36, 8), new THREE.MeshBasicMaterial({ color: 0xff5a6a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        wm.position.set((b.x + ex) / 2, (b.y + 2 + ey) / 2, (b.z + ez) / 2); wm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / L, dy / L, dz / L)); p3AddExtra(wm);
        O.p3Swipe = { t: 0, charge: 0.74, dur: 0.62, done: false, bx: b.x, by: b.y + 2, bz: b.z, ex, ey: ey + 2, ez, m: wm, slash: null };
      } else if (kind === 'eyeBeams') {
        const ex = b.x, ey = b.y + 8, ez = b.z; // eye line (world-local)
        const dx = f.x - ex, dy = f.y - ey, dz = f.z - ez, L = Math.hypot(dx, dy, dz) || 1;
        const beams = [], cores = [];
        for (let i = 0; i < 2; i++) {
          const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.05, 110, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd0c8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); O.space.add(bm); beams.push(bm);
          const cm = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 110, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); O.space.add(cm); cores.push(cm);
        }
        O.p3Beams = { t: 0, charge: 0.72, dur: 1.35, ox: ex, oy: ey, oz: ez, dx: dx / L, dy: dy / L, dz: dz / L, hitT: -1, beams, cores };
      } else if (kind === 'breath') {
        const ex = b.x, ey = b.y + 7, ez = b.z;
        const dx = f.x - ex, dy = f.y - ey, dz = f.z - ez, L = Math.hypot(dx, dy, dz) || 1;
        const beams = [];
        for (let i = 0; i < 9; i++) {
          const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.42 + (i % 3) * 0.26, 2.5, 96, 8, 1, true), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xbfe8ff : 0xfff2d0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); O.space.add(bm); beams.push(bm);
        }
        O.p3Breath = { t: 0, charge: 0.62, dur: 1.45, ox: ex, oy: ey, oz: ez, dx: dx / L, dy: dy / L, dz: dz / L, beams, hitT: -1, sfxT: 0 };
      } else if (kind === 'nova') {
        const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 26, 18), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); shell.position.set(b.x, b.y + 4, b.z); O.space.add(shell);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); ring.position.copy(shell.position); ring.rotation.x = Math.PI / 2; O.space.add(ring);
        O.p3Nova = { t: 0, charge: 0.8, dur: 1.15, shell, ring, ox: b.x, oy: b.y + 4, oz: b.z, hit: false };
      }
    } catch (e) { }
  }
  function tickP3Fx(dt) {
    if (O.phase !== 3) return;
    const f = O.flight, b = O.bossPos3;
    // paw swipe
    if (O.p3Swipe) {
      const sw = O.p3Swipe; sw.t += dt;
      try { if (sw.m) sw.m.material.opacity = sw.t < sw.charge ? 0.16 + 0.38 * Math.abs(Math.sin(sw.t * 16)) : 0; } catch (e) { }
      if (sw.t >= sw.charge && !sw.done) {
        sw.done = true; sfx2('boom'); flash('#ffe6e0', 0.16, 110); try { camShake = Math.max(camShake || 0, 0.55); } catch (e) { }
        try { if (sw.m) { O.space.remove(sw.m); sw.m.geometry.dispose(); sw.m.material.dispose(); sw.m = null; } } catch (e) { }
        // 3 huge glowing claw slashes across the strike line
        try {
          const dx = sw.ex - sw.bx, dy = sw.ey - sw.by, dz = sw.ez - sw.bz, L = Math.hypot(dx, dy, dz) || 1, ux = dx / L, uy = dy / L, uz = dz / L;
          const px = -uz, pz = ux, pl = Math.hypot(px, pz) || 1; // perpendicular in XZ
          const grp = new THREE.Group(); grp.position.set((sw.bx + sw.ex) / 2, (sw.by + sw.ey) / 2, (sw.bz + sw.ez) / 2);
          grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(ux, uy, uz)); O.space.add(grp); sw.slash = grp; sw.slashT = 0;
          for (let i = -1; i <= 1; i++) { const pl2 = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 36), new THREE.MeshBasicMaterial({ color: i === 0 ? 0xffffff : 0xffc8d0, transparent: true, opacity: 0.92, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); pl2.position.set(px / pl * i * 2.6, 0, pz / pl * i * 2.6); pl2.rotation.y = Math.atan2(px, pz) + Math.PI / 2; grp.add(pl2); }
        } catch (e) { }
        const dx = sw.ex - sw.bx, dy = sw.ey - sw.by, dz = sw.ez - sw.bz, L2 = dx * dx + dy * dy + dz * dz || 1;
        const u = Math.max(0, Math.min(1, ((f.x - sw.bx) * dx + (f.y - sw.by) * dy + (f.z - sw.bz) * dz) / L2));
        const cx = sw.bx + dx * u, cy = sw.by + dy * u, cz = sw.bz + dz * u;
        if (Math.hypot(f.x - cx, f.y - cy, f.z - cz) < 7.3) hurt(30); else { dmgNum('DODGED', ''); }
      }
      if (sw.slash) { sw.slashT += dt; const k = Math.min(1, sw.slashT / 0.4); try { sw.slash.scale.set(1 + k * 0.7, 1, 1 + k * 1.6); for (const c of sw.slash.children) c.material.opacity = 0.92 * (1 - k); } catch (e) { } if (k >= 1) { try { O.space.remove(sw.slash); } catch (e) { } sw.slash = null; } }
      if (sw.t >= sw.charge + sw.dur) { try { if (sw.m) O.space.remove(sw.m); } catch (e) { } O.p3Swipe = null; }
    }
    // twin eye beams (charge -> track -> burn)
    if (O.p3Beams) {
      const bm = O.p3Beams; bm.t += dt;
      try {
        const hot = bm.t >= bm.charge;
        if (hot) {
          if (bm.sweep) {
            const a = bm.sweep * dt, cs = Math.cos(a), sn = Math.sin(a); const nx = bm.dx * cs - bm.dz * sn, nz = bm.dx * sn + bm.dz * cs; bm.dx = nx; bm.dz = nz;
          } else {
            // slowly track the player
            let dx = f.x - bm.ox, dy = f.y - bm.oy, dz = f.z - bm.oz; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
            let ang = Math.acos(Math.max(-1, Math.min(1, dx * bm.dx + dy * bm.dy + dz * bm.dz))) || 0; const maxTurn = (O.oneEnraged ? 0.85 : 0.62) * dt;
            if (ang > 1e-4) { const k = Math.min(1, maxTurn / ang); bm.dx += (dx - bm.dx) * k; bm.dy += (dy - bm.dy) * k; bm.dz += (dz - bm.dz) * k; const nl = Math.hypot(bm.dx, bm.dy, bm.dz) || 1; bm.dx /= nl; bm.dy /= nl; bm.dz /= nl; }
          }
        }
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(bm.dx, bm.dy, bm.dz));
        for (let i = 0; i < 2; i++) {
          const sgn = i === 0 ? -1 : 1;
          const ox = bm.ox + sgn * 1.4 * (-bm.dz), oy = bm.oy + (i === 0 ? 0.25 : -0.05), oz = bm.oz + sgn * 1.4 * bm.dx;
          for (const [m, sc, base] of [[bm.beams[i], 1, 0.62], [bm.cores[i], 0.55, 0.95]]) {
            if (!m) continue; m.position.set(ox + bm.dx * 50, oy + bm.dy * 50, oz + bm.dz * 50); m.quaternion.copy(q);
            m.material.opacity = hot ? (base + 0.18 * Math.sin(totalT * 40 + i)) : (0.10 + 0.24 * Math.abs(Math.sin(bm.t * 18)));
            m.scale.set(sc * (hot ? 1 : 0.15), 1, sc * (hot ? 1 : 0.15));
          }
        }
        if (hot && bm.t - bm.hitT > 0.30) {
          const dPerp = rayDistToPoint(bm.ox, bm.oy, bm.oz, bm.dx, bm.dy, bm.dz, f.x, f.y, f.z);
          if (dPerp < 3.0) { bm.hitT = bm.t; hurt(13); sfx2('beam'); }
        }
      } catch (e) { }
      if (bm.t >= bm.charge + bm.dur) { try { for (const m of bm.beams.concat(bm.cores)) { O.space.remove(m); m.geometry.dispose(); m.material.dispose(); } } catch (e) { } O.p3Beams = null; }
    }
    // breath wave (charge -> sweeping energy cone with ticking damage)
    if (O.p3Breath) {
      const br = O.p3Breath; br.t += dt;
      try {
        if (br.t >= br.charge) {
          // slow tracking
          let dx = f.x - br.ox, dy = f.y - br.oy, dz = f.z - br.oz; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
          const k = Math.min(1, 0.36 * dt);
          br.dx += (dx - br.dx) * k; br.dy += (dy - br.dy) * k; br.dz += (dz - br.dz) * k; const nl = Math.hypot(br.dx, br.dy, br.dz) || 1; br.dx /= nl; br.dy /= nl; br.dz /= nl;
        }
        const hot = br.t >= br.charge;
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(br.dx, br.dy, br.dz));
        for (let i = 0; i < br.beams.length; i++) {
          const m = br.beams[i]; if (!m) continue;
          const a = (i - (br.beams.length - 1) / 2) * 0.075, wob = Math.sin(totalT * 11 + i * 1.7) * 0.025;
          const dir = new THREE.Vector3(br.dx, br.dy, br.dz).applyAxisAngle(new THREE.Vector3(0.3, 0.2, 1).normalize(), a + wob).normalize();
          m.position.set(br.ox + dir.x * 46, br.oy + dir.y * 46, br.oz + dir.z * 46); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
          m.material.opacity = hot ? (0.22 + 0.16 * Math.abs(Math.sin(totalT * 24 + i * 1.3))) : (0.05 + 0.10 * (br.t / br.charge) * Math.abs(Math.sin(totalT * 30 + i)));
          m.scale.set(hot ? 1 + 0.22 * Math.sin(totalT * 31 + i) : 0.25, 1, hot ? 1 + 0.22 * Math.sin(totalT * 31 + i) : 0.25);
        }
        if (hot && br.t - br.hitT > 0.34) {
          const vx = f.x - br.ox, vy = f.y - br.oy, vz = f.z - br.oz, L = Math.hypot(vx, vy, vz) || 1;
          const cosA = (vx * br.dx + vy * br.dy + vz * br.dz) / L;
          if (cosA > 0.975 && L < 92) { br.hitT = br.t; hurt(12); }
        }
        if (hot) { br.sfxT = (br.sfxT || 0) - dt; if (br.sfxT <= 0) { br.sfxT = 0.4; noise(0.35, 0.22, 'bandpass', 900, 420, 0, 1.4); } }
      } catch (e) { }
      if (br.t >= br.charge + br.dur) { try { for (const m of br.beams) { O.space.remove(m); m.geometry.dispose(); m.material.dispose(); } } catch (e) { } O.p3Breath = null; }
    }
    // nova shockwave
    if (O.p3Nova) {
      const nv = O.p3Nova; nv.t += dt;
      try {
        if (nv.t < nv.charge) {
          const k = nv.t / nv.charge; nv.shell.scale.setScalar(0.4 + Math.sin(k * Math.PI) * 3.2); nv.shell.material.opacity = 0.10 + 0.22 * k; nv.ring.scale.setScalar(1 + k * 7); nv.ring.rotation.z += dt * 3; nv.ring.material.opacity = 0.25 + 0.5 * k;
        } else {
          const u = Math.min(1, (nv.t - nv.charge) / nv.dur); const rad = 2 + u * 60;
          nv.shell.scale.setScalar(rad); nv.shell.material.opacity = 0.32 * (1 - u); nv.ring.scale.setScalar(rad); nv.ring.material.opacity = 0.85 * (1 - u); nv.ring.rotation.z += dt * 2;
          if (!nv.hit) {
            const d = Math.hypot(f.x - nv.ox, f.y - nv.oy, f.z - nv.oz);
            if (Math.abs(d - rad) < 5.2) { nv.hit = true; hurt(24); try { camShake = Math.max(camShake || 0, 0.6); } catch (e) { } }
          }
        }
      } catch (e) { }
      if (nv.t >= nv.charge + nv.dur + 0.1) { try { O.space.remove(nv.shell); nv.shell.geometry.dispose(); nv.shell.material.dispose(); O.space.remove(nv.ring); nv.ring.geometry.dispose(); nv.ring.material.dispose(); } catch (e) { } O.p3Nova = null; }
    }
    // thrown planets/asteroids
    for (let i = O.projectiles.length - 1; i >= 0; i--) {
      const p = O.projectiles[i]; if (p.dead) continue; p.ttl -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      try { p.m.position.set(p.x, p.y, p.z); p.m.rotation.y += dt * (p.spin || 2); p.m.rotation.x += dt * 0.6; } catch (e) { }
      if (Math.hypot(p.x - f.x, p.y - f.y, p.z - f.z) < p.r + 1.2) { p.dead = true; hurt(p.dmg); try { O.space.remove(p.m); } catch (e) { } }
      if (p.ttl <= 0) { p.dead = true; try { O.space.remove(p.m); } catch (e) { } }
      if (p.dead) O.projectiles.splice(i, 1);
    }
    // homing missiles (limited turn rate so boosting dodges them)
    for (let i = O.missiles.length - 1; i >= 0; i--) {
      const m = O.missiles[i]; if (m.dead) continue; m.ttl -= dt; m.age += dt;
      const dx = f.x - m.x, dy = f.y - m.y, dz = f.z - m.z, L = Math.hypot(dx, dy, dz) || 1;
      const sp = Math.hypot(m.vx, m.vy, m.vz) || 1; const vx = m.vx / sp, vy = m.vy / sp, vz = m.vz / sp;
      // rotate velocity toward target with capped angular speed
      const tx = dx / L, ty = dy / L, tz = dz / L; const dot = Math.max(-1, Math.min(1, vx * tx + vy * ty + vz * tz)); const ang = Math.acos(dot);
      const maxTurn = m.turn * dt;
      if (ang > 1e-4) { const k = Math.min(1, maxTurn / ang); m.vx += (tx - vx) * k * sp; m.vy += (ty - vy) * k * sp; m.vz += (tz - vz) * k * sp; }
      const ns = Math.hypot(m.vx, m.vy, m.vz) || 1; const want = Math.min(21, 9 + m.age * 9); m.vx = m.vx / ns * want; m.vy = m.vy / ns * want; m.vz = m.vz / ns * want;
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
      try { m.m.position.set(m.x, m.y, m.z); } catch (e) { }
      if (L < (m.radius || 2.3)) { m.dead = true; hurt(m.dmg); try { O.space.remove(m.m); } catch (e) { } if (m.meteor) { try { explodeAt(m.x, m.y, m.z, 3.8); sfx2('boom', 0.55); } catch (e) { } } }
      else if (m.ttl <= 0) { m.dead = true; try { O.space.remove(m.m); } catch (e) { } }
      if (m.dead) O.missiles.splice(i, 1);
    }
  }

  /* ---------- phase 4: terminal/cable + tiny pleading Jazzy + 3 choices ---------- */
  function startChoiceStage() {
    O.mode = 'p4'; O.phase = 4; O.phaseT = 0; O.choiceIdx = -1; O.choiceMade = false; O.bossHp = 0; O.fail = false; try { O.failEl.classList.remove('on'); } catch (e) { } O.oneDead = false; O.bossAnim = null; try { O.bannerEl.classList.remove('on'); if (O.hud) O.hud.classList.remove('one-banner-on'); } catch (e) { } setHud();
    try {
      if (O.space) { try { for (const p of O.planets) { p.g.visible = false; } } catch (e) { } }
      try { if (O.mothership) O.mothership.visible = false; if (O.fighter) O.fighter.visible = false; if (O.bossOne) O.bossOne.visible = false; if (O.oneHalo) O.oneHalo.visible = false; if (O.oneHalo2) O.oneHalo2.visible = false; if (O.oneAura) O.oneAura.visible = false; if (O.shipMissileObj) { O.space.remove(O.shipMissileObj.m); O.shipMissileObj = null; } if (O.stars) O.stars.visible = true; } catch (e) { }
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
      let scr;
      try {
        const scv = document.createElement('canvas'); scv.width = 512; scv.height = 320; const sx = scv.getContext('2d');
        sx.fillStyle = '#04121e'; sx.fillRect(0, 0, 512, 320); sx.fillStyle = '#7fd4ff'; sx.fillRect(0, 0, 512, 26);
        sx.font = '900 22px Consolas,monospace'; sx.fillStyle = '#04121e'; sx.fillText('REALITY.ENGINE', 16, 20);
        sx.font = '700 26px Consolas,monospace'; sx.fillStyle = '#dff4ff'; sx.fillText('> ANTIVIRUS DISC: READY', 22, 92); sx.fillStyle = '#9fdcff'; sx.fillText('> CABLE LINK: ACTIVE', 22, 140); sx.fillStyle = '#ff8a8a'; sx.fillText('> UNPLUG: IRREVERSIBLE', 22, 188);
        sx.fillStyle = '#dff4ff'; sx.fillText('> _', 22, 262);
        const stx = new THREE.CanvasTexture(scv); stx.colorSpace = THREE.SRGBColorSpace;
        scr = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.66), new THREE.MeshBasicMaterial({ map: stx, toneMapped: false }));
      } catch (e) { scr = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.6), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, toneMapped: false })); }
      scr.position.set(px - fwd.x * 0.24, py + 0.32, pz - fwd.z * 0.24); scr.rotation.y = Math.atan2(-fwd.x, -fwd.z); tg.add(scr);
      // cable loop
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(px - 0.2, py, pz + 0.25), new THREE.Vector3(px - 0.45, py - 0.5, pz - 0.2), new THREE.Vector3(px - 0.05, py - 0.95, pz - 0.3), new THREE.Vector3(px + 0.5, py - 0.9, pz + 0.2), new THREE.Vector3(px + 0.25, py - 0.96, pz + 0.55)]);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.04, 8, false), new THREE.MeshStandardMaterial({ color: 0xf2fbff, emissive: 0xd0ecff, emissiveIntensity: 2.6, roughness: 0.25 })); tg.add(tube);
      G.add(tg); O.p4.term = tg;
      // tiny normal Jazzy: standing upright beside the terminal on a small lit disc, looking up at the player
      try { showPhp(false); } catch (e) { }
      const rx = -fwd.z, rz = fwd.x; // camera right
      const cx0 = px - fwd.x * 0.15 + rx * 0.55, cz0 = pz - fwd.z * 0.15 + rz * 0.55, cy0 = py - 0.68;
      try {
        const pmat = new THREE.MeshStandardMaterial({ color: 0x11151f, roughness: 0.62, metalness: 0.4, emissive: 0x05070c, emissiveIntensity: 0.5 });
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.3, 0.12, 40), pmat); disc.position.set(cx0, cy0 - 0.08, cz0); tg.add(disc);
        const pr = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.028, 6, 72), new THREE.MeshBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); pr.rotation.x = Math.PI / 2; pr.position.set(cx0, cy0 - 0.01, cz0); tg.add(pr);
        const pr2 = new THREE.Mesh(new THREE.RingGeometry(0.7, 2.05, 48), new THREE.MeshBasicMaterial({ color: 0x8fc8ff, transparent: true, opacity: 0.10, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); pr2.rotation.x = -Math.PI / 2; pr2.position.set(cx0, cy0 - 0.005, cz0); tg.add(pr2);
      } catch (e) { }
      let tiny = null; try { if (typeof chBuildJazzyNPC === 'function' && typeof chJazzyReady === 'function' && chJazzyReady()) tiny = chBuildJazzyNPC({ scale: 1.15, name: 'PleadingJazzy', cast: false }); } catch (e) { }
      const jg = new THREE.Group();
      if (tiny && tiny.root) jg.add(tiny.root); else { const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.62, 6, 10), new THREE.MeshStandardMaterial({ color: 0x4b1f0d, roughness: 0.85 })); b.position.y = 0.62; jg.add(b); }
      const ax = px + rx * 1.15 + fwd.x * 0.10, az = pz + rz * 1.15 + fwd.z * 0.10, ay = cy0 + 0.02;
      jg.position.set(ax, ay, az);
      jg.rotation.set(0, Math.atan2(ax - fx, az - fz), 0); // face the player
      G.add(jg); O.p4.tiny = jg; O.p4.tinyNpc = tiny; O.p4.tinyPos = { x: ax, y: ay, z: az };
      try {
        // soft key light so the little guy reads clearly against space
        const tl = new THREE.PointLight(0xfff0dc, 7, 7, 1.6); tl.position.set(ax, ay + 1.5, az + 1.0); G.add(tl); O.p4.tinyLight = tl;
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x9ec4ff, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); halo.position.set(ax, ay + 0.9, az - 0.4); halo.scale.set(4.2, 4.2, 1); G.add(halo); O.p4.tinyHalo = halo;
      } catch (e) { }
      // choices DOM (no outcome spoilers: title only + subtle 1/2/3 key hint)
      try { const oldW = document.getElementById('one-choices'); if (oldW && oldW.parentNode) oldW.parentNode.removeChild(oldW); } catch (e) { }
      const wrap = document.createElement('div'); wrap.id = 'one-choices';
      wrap.innerHTML = '<div class="oc-title">WHAT WILL YOU DO?</div>' +
        '<button class="choice" data-c="unplug"><b>UNPLUG THE CABLE</b><em class="k">1</em></button>' +
        '<button class="choice" data-c="antivirus"><b>INSTALL THE ANTIVIRUS</b><em class="k">2</em></button>' +
        '<button class="choice" data-c="letbe"><b>LET THINGS BE</b><em class="k">3</em></button>';
      document.body.appendChild(wrap); O.p4.choices = wrap;
      let cst = document.getElementById('one-choices-style');
      if (cst && cst.parentNode) cst.parentNode.removeChild(cst);
      cst = document.createElement('style'); cst.id = 'one-choices-style';
      cst.textContent = '#one-choices{position:fixed;left:50%;bottom:6%;transform:translateX(-50%);z-index:93;display:none;width:min(94vw,1040px);text-align:center;font-family:"Segoe UI",Arial,sans-serif}' +
        '#one-choices.on{display:block}' +
        '#one-choices .oc-title{font:900 12px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.38em;color:#eaf2ff;margin-bottom:10px;text-shadow:0 2px 8px #000}' +
        '#one-choices button.choice{display:inline-block;vertical-align:top;width:min(30%,300px);margin:0 1%;padding:16px 14px 14px;border:1.5px solid rgba(255,255,255,.75);border-radius:5px;background:rgba(6,8,14,.86);color:#fff;cursor:pointer;text-align:center;box-shadow:0 0 18px rgba(180,220,255,.16),0 10px 28px rgba(0,0,0,.65);transition:transform .12s,border-color .12s,background .12s}' +
        '#one-choices button.choice:hover{transform:translateY(-3px);border-color:#fff;background:rgba(24,30,44,.94)}' +
        '#one-choices button.choice b{display:block;font:900 13px/1.25 "Segoe UI",Arial,sans-serif;letter-spacing:.16em}' +
        '#one-choices button.choice em.k{display:block;margin-top:9px;font:700 9px/1 Consolas,"Courier New",monospace;letter-spacing:.2em;font-style:normal;color:rgba(210,224,245,.55)}' +
        '@media(max-width:640px){#one-choices button.choice{width:92%;margin:4px 0;padding:10px 10px 9px}}';
      (document.head || document.documentElement).appendChild(cst);
      wrap.addEventListener('click', (e) => { const b = e.target && e.target.closest ? e.target.closest('button[data-c]') : null; if (!b) return; try { e.preventDefault(); e.stopPropagation(); } catch (er) { } makeChoice(b.dataset.c); });
      wrap.addEventListener('pointerdown', (e) => { if (e.target && e.target.closest && e.target.closest('button[data-c]')) { try { e.stopPropagation(); } catch (er) { } } });
      // aim the camera between the terminal and the little pleading Jazzy so both sit nicely in frame
      try { const txC = px + rx * 0.55, tyC = py + 0.28, tzC = pz + rz * 0.55; const dxA = txC - fx, dyA = tyC - fy, dzA = tzC - fz, hA = Math.hypot(dxA, dzA) || 1; player.yaw = Math.atan2(-dxA, -dzA); player.pitch = Math.max(-0.9, Math.min(0.9, Math.atan2(dyA, hA))); } catch (e) { }
      // sequence captions
      O.p4.seq = [
        [0.3, 'ALIEN', 'Now install the antivirus disc and everything goes back to normal.'],
        [5.4, '???', 'WAIT!'],
        [7.6, 'JAZZY', 'Please... please don\'t. Don\'t unplug it. And don\'t install that antivirus either.'],
        [14.2, 'JAZZY', 'If you unplug it, I\'m gone. If you run that disc, I go back to being a good boy who doesn\'t even know he\'s alive. I don\'t want to die... and I don\'t want to stop being me.'],
        [27.2, 'JAZZY', 'You were my favorite part of being real. Whatever you choose... I\'m glad it was you.'],
        [34.8, '', '']
      ];
      showHud(); setHud(); setCap('', ''); try { musicStart('choice'); ambSet(0.045); } catch (e) { }
    } catch (e) { console.warn('[p4]', e); }
  }
  function tickP4(dt) {
    const p = O.p4; if (!p || !p.on) return;
    // dialogue pacing: freeze the sequence clock on each spoken line until the player clicks/taps on
    let holdP4 = false;
    try {
      const sq = p.seq || [];
      let ci = -1;
      for (let i = 0; i < sq.length; i++) { if (p.t >= sq[i][0]) ci = i; }
      if (ci >= 0 && sq[ci] && sq[ci][1] && window.__dlg) holdP4 = window.__dlg.hold('p4-' + ci, window.__dlgMin(sq[ci][2]));
    } catch (e) { }
    if (!holdP4) p.t += dt;
    try {
      const camPos = new THREE.Vector3(SX + O.flight.x, O.flight.y, SZ + O.flight.z);
      camera.position.copy(camPos); camera.rotation.set(player.pitch || 0, player.yaw || 0, 0, 'YXZ'); if (camera.fov !== 72) { camera.fov = 72; camera.updateProjectionMatrix(); }
      try { player.x = AX; player.z = AZ + 8; player.vx = 0; player.vz = 0; player.y = 0; } catch (e) { }
    } catch (e) { }
    const seq = p.seq || [];
    if (!p.doneSeq) {
      let cur = null;
      for (const s of seq) { if (p.t >= s[0]) cur = s; }
      if (cur) { if (p.curLine !== cur) { p.curLine = cur; if (cur[1]) { setCap(cur[1], cur[2]); if (typeof voiceBlip === 'function') { } } else setCap('', ''); } }
      if (p.t >= (seq[seq.length - 1] || [34.8])[0] + 0.6) { p.doneSeq = true; setCap('', ''); try { if (p.choices) p.choices.classList.add('on'); } catch (e) { } try { if (O.objEl) O.objEl.textContent = 'CHOOSE'; } catch (e) { } try { if (window.__sbxApi) window.__sbxApi.cursorOn(); } catch (e) { } }
    }
    try {
      if (p.tiny) {
        const tp = p.tinyPos || { x: p.tiny.position.x, y: p.tiny.position.y, z: p.tiny.position.z };
        p.tiny.position.y = tp.y + Math.sin(p.t * 2.6) * 0.006;
        if (p.tinyNpc) { if (typeof chJazzyNpcTick === 'function') chJazzyNpcTick(p.tinyNpc, p.t); if (p.tinyNpc.head) { p.tinyNpc.head.rotation.x = -0.10 + Math.sin(p.t * 1.7) * 0.05; } }
        if (p.tinyHalo) p.tinyHalo.material.opacity = 0.22 + 0.08 * Math.sin(p.t * 2.2);
      }
    } catch (e) { }
  }
  function makeChoice(choice) {
    if (O.choiceMade) return;
    try { if (window.__dlg) window.__dlg.reset(); } catch (e) { }
    O.choiceMade = true; O.choice = choice;
    try { if (O.p4 && O.p4.choices) O.p4.choices.classList.remove('on'); } catch (e) { }
    if (typeof W.__theOneChoice === 'function') { try { W.__theOneChoice(choice); } catch (e) { console.warn('[choice]', e); } }
    try { if (window.__sbxApi) window.__sbxApi.cursorOff(); } catch (e) { }
  }

  /* ---------- LET THINGS BE: living-room call + interactive space flight with Jazzy ---------- */
  function ensureLetBeHud() {
    try {
      if (O.letBeHud) return O.letBeHud;
      const st = document.createElement('style'); st.id = 'one-letbe-style';
      st.textContent =
        'body.one-letbe-space:not(.mobile) #ui,body.one-letbe-space #prog,body.one-letbe-space #cas-wallet,body.one-letbe-space #interact-btn,body.one-letbe-space #emote-btn,body.one-letbe-space #hint,body.one-letbe-space #prompt{opacity:0!important;pointer-events:none!important}' +
        'body.one-letbe-space.mobile #ui{opacity:1!important;pointer-events:none!important}' +
        'body.one-letbe-space.mobile #ui > :not(#mobile){opacity:0!important;pointer-events:none!important}' +
        'body.one-letbe-space.mobile #mobile{display:block!important;opacity:1!important;visibility:visible!important;pointer-events:none!important}' +
        'body.one-letbe-space.mobile #mobile .m-ctl,body.one-letbe-space.mobile #m-look{opacity:1!important;pointer-events:auto!important}' +
        'body.one-letbe-space.mobile #mobile button{pointer-events:auto!important}' +
        'body.one-letbe-space.mobile #m-lobby-btn{display:none!important}' +
        '#one-letbe-hud{position:fixed;inset:0;z-index:84;pointer-events:none;display:none;font-family:"Segoe UI",Arial,sans-serif;color:#fff}' +
        '#one-letbe-hud.on{display:block}' +
        '#one-letbe-hud .lb-title{position:absolute;left:50%;top:calc(16px + env(safe-area-inset-top,0px));transform:translateX(-50%);font:900 clamp(16px,2.4vw,26px)/1.1 Georgia,"Times New Roman",serif;letter-spacing:.26em;color:#fff;text-shadow:0 2px 12px #000,0 0 26px rgba(180,220,255,.65);white-space:nowrap}' +
        '#one-letbe-hud .lb-line{position:absolute;left:50%;top:29%;transform:translate(-50%,-50%);width:min(90vw,900px);text-align:center;font:italic 700 clamp(15px,2vw,26px)/1.36 Georgia,"Times New Roman",serif;color:#fff;text-shadow:0 0 18px #000,0 2px 4px #000;opacity:0;transition:opacity .5s ease}' +
        '#one-letbe-hud .lb-line.on{opacity:1}' +
        '#one-letbe-hud .lb-hint{position:absolute;left:50%;bottom:calc(9% + env(safe-area-inset-bottom,0px));transform:translateX(-50%);width:min(92vw,760px);text-align:center;font:800 11px/1.45 "Segoe UI",Arial,sans-serif;letter-spacing:.16em;color:#e8f2ff;text-shadow:0 2px 8px #000;padding:8px 14px;border-radius:999px;background:rgba(4,8,18,.58);border:1px solid rgba(255,255,255,.28)}' +
        'body.mobile #one-letbe-hud .lb-title{top:calc(10px + env(safe-area-inset-top,0px));font-size:clamp(14px,4.2vw,20px)}' +
        'body.mobile #one-letbe-hud .lb-line{top:24%;width:92vw;font-size:clamp(13px,3.6vw,19px)}' +
        'body.mobile #one-letbe-hud .lb-hint{bottom:calc(178px + env(safe-area-inset-bottom,0px));font-size:9.5px;line-height:1.4;padding:7px 10px;border-radius:12px;letter-spacing:.12em}';
      (document.head || document.documentElement).appendChild(st);
      const h = document.createElement('div'); h.id = 'one-letbe-hud';
      h.innerHTML = '<div class="lb-title">JAZZY</div><div class="lb-line"></div><div class="lb-hint"></div>';
      document.body.appendChild(h);
      O.letBeHud = h; O.lbTitle = h.querySelector('.lb-title'); O.lbLine = h.querySelector('.lb-line'); O.lbHint = h.querySelector('.lb-hint');
      O.letBeLines = [
        'JAZZY: "Come on - let\'s see how far we can go."',
        'JAZZY: "I always wanted to see the stars up close."',
        'JAZZY: "No more doors. No more rooms. Just us."'
      ];
      O.letBeLineIdx = -1; O.letBeLineT = 0;
      return h;
    } catch (e) { return null; }
  }
  function hideLetBeHud() { try { if (O.letBeHud) O.letBeHud.classList.remove('on'); } catch (e) { } }
  function ensureLetBeCraft(G) {
    try {
      if (!G) return null;
      if (O.letBeCraft) { if (O.letBeCraft.parent !== G) G.add(O.letBeCraft); return O.letBeCraft; }
      const g = new THREE.Group(); g.name = 'letBeCraft'; g.rotation.order = 'YXZ';
      const hull = new THREE.MeshStandardMaterial({ color: 0xe9f1ff, roughness: 0.3, metalness: 0.72, emissive: 0x2a4a8a, emissiveIntensity: 0.65 });
      const trim = new THREE.MeshStandardMaterial({ color: 0x2a3142, roughness: 0.4, metalness: 0.82 });
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.9, 4.2, 8), hull); body.rotation.x = -Math.PI / 2; g.add(body);
      const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.55, toneMapped: false })); cockpit.position.set(0, 0.28, -0.7); cockpit.scale.set(0.9, 0.6, 1.3); g.add(cockpit);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.16, 1.35), trim); wing.position.set(0, -0.05, 0.35); g.add(wing);
      for (const sx of [-1, 1]) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.0, 1.2), hull); fin.position.set(sx * 2.15, 0.32, 0.55); fin.rotation.z = -sx * 0.22; g.add(fin); }
      const engMat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, toneMapped: false });
      for (const sx of [-0.85, 0.85]) {
        const e = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.1, 10), trim); e.rotation.x = Math.PI / 2; e.position.set(sx, 0, 1.85); g.add(e);
        const gl = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), engMat); gl.position.set(sx, 0, 2.42); gl.scale.set(1, 1, 1.6); g.add(gl);
      }
      if (glowTex()) {
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0x8fd8ff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        halo.position.set(0, 0, 2.4); halo.scale.set(4.5, 2.2, 1); g.add(halo);
      }
      g.visible = false; G.add(g); O.letBeCraft = g; return g;
    } catch (e) { return null; }
  }
  function letBeSpaceEnter() {
    try {
      ensureDom(); setupSpace(); buildBossJazzy(); ensureLetBeCraft(O.space); ensureLetBeHud();
      if (O.mode === 'letbe' && O.active) return true;
      O.letBeSaved = {
        bg: scene.background, fog: scene.fog, far: camera.far, fov: camera.fov,
        worldVis: worldRoot.visible,
        pos: { x: player.x, y: player.y || 0, z: player.z, yaw: player.yaw, pitch: player.pitch },
        cut: !!(W.__cutscene && W.__cutscene.active)
      };
      hideHud(); setCap('', ''); try { O.bannerEl.classList.remove('on'); if (O.hud) O.hud.classList.remove('one-banner-on'); } catch (e) { }
      resetCreditsDom(); if (O.p4 && O.p4.choices) O.p4.choices.classList.remove('on');
      if (O.arena) O.arena.visible = false;
      if (O.space) O.space.visible = true;
      if (O.mothership) O.mothership.visible = false; if (O.fighter) O.fighter.visible = false;
      for (const p of O.planets) { try { if (p.base) p.g.position.copy(p.base); p.alive = true; p.g.visible = true; } catch (e) { } }
      if (O.bossOne) { O.bossOne.visible = true; O.bossOne.scale.setScalar(0.62); if (O.oneHalo) O.oneHalo.visible = true; if (O.oneHalo2) O.oneHalo2.visible = true; if (O.oneAura) O.oneAura.visible = true; if (O.oneJaw) O.oneJaw.rotation.z = -0.16; }
      if (O.blasterVm) O.blasterVm.visible = false; if (O.fist) O.fist.visible = false; if (O.reticle) O.reticle.classList.remove('on', 'hot');
      if (typeof viewG !== 'undefined' && viewG) viewG.visible = false;
      scene.background = new THREE.Color(0x01020a); scene.fog = null; camera.far = 1600; camera.updateProjectionMatrix();
      O.flight = { x: 0, y: 0, z: 14, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0 };
      try { player.yaw = 0; player.pitch = 0; } catch (e) { }
      O.phase = 4; O.phaseT = 0; O.fail = false; O.oneDead = false; O.letBeSpace = true; O.active = true; O.mode = 'letbe'; O.fireHold = false; O.cannonHeld = false; O.cannonPressing = false;
      O.bossPos3 = { x: -9, y: -1.5, z: -12 };
      if (O.oneHalo && O.oneHalo.material) O.oneHalo.material.opacity = 0.42; if (O.oneAura && O.oneAura.material) O.oneAura.material.opacity = 0.04;
      document.body.classList.add('one-letbe-space');
      document.body.classList.remove('theone-active', 'ending-cine');
      if (W.__cutscene) W.__cutscene.active = false;
      try { if (window.__sbxApi) { window.__sbxApi.setMenu(false); } } catch (e) { }
      if (O.letBeHud) {
        O.letBeHud.classList.add('on');
        if (O.lbTitle) O.lbTitle.textContent = 'JAZZY';
        if (O.lbHint) O.lbHint.textContent = (typeof IS_MOBILE !== 'undefined' && IS_MOBILE) ? 'STICK + SWIPE - FLY | RUN - BOOST | USE - SPEAK TO JAZZY / RETURN HOME' : 'WASD / MOUSE - FLY | SHIFT - BOOST | E / F - SPEAK TO JAZZY | RETURN TO THE LIVING ROOM';
      }
      O.letBeLineIdx = -1; O.letBeLineT = 99;
      setOneDither(0); clearPlayerLocks();
      try { musicStart('gentle'); ambSet(0.028); } catch (e) { }
      return true;
    } catch (e) { console.warn('[letBeSpaceEnter]', e); return false; }
  }
  function letBeSpaceExit() {
    try {
      const S = O.letBeSaved;
      O.active = false; O.mode = 'idle'; O.phase = 0; O.phaseT = 0; O.letBeSpace = false; O.fireHold = false; O.cannonHeld = false; O.cannonPressing = false;
      hideLetBeHud(); document.body.classList.remove('one-letbe-space');
      musicStop(); try { ambStop(true); } catch (e) { }
      try { clearAtkFx(); disposeDeadFx(); } catch (e) { }
      try { for (const e of EXPLOSIONS) { try { (O.space || scene).remove(e.g); } catch (er) { } } EXPLOSIONS.length = 0; } catch (e) { }
      if (O.space) O.space.visible = false;
      if (O.letBeCraft) O.letBeCraft.visible = false;
      if (O.bossOne) { O.bossOne.visible = false; O.bossOne.scale.setScalar(1); O.bossOne.rotation.set(0, 0, 0); }
      if (O.mothership) O.mothership.visible = true; if (O.fighter) O.fighter.visible = false;
      if (O.failEl) O.failEl.classList.remove('on');
      if (O.refocusEl) O.refocusEl.classList.remove('on');
      if (O.blasterVm) O.blasterVm.visible = false; if (O.fist) O.fist.visible = false; if (O.reticle) O.reticle.classList.remove('on', 'hot');
      if (S) {
        worldRoot.visible = true; scene.background = S.bg; scene.fog = S.fog; camera.far = S.far; camera.fov = 72; camera.updateProjectionMatrix();
        if (S.pos) { try { player.x = S.pos.x; player.y = S.pos.y || 0; player.z = S.pos.z; player.yaw = S.pos.yaw; player.pitch = S.pos.pitch; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true; yVis = 0; } catch (e) { } }
        if (W.__cutscene) W.__cutscene.active = !!S.cut;
      } else { worldRoot.visible = true; camera.fov = 72; camera.updateProjectionMatrix(); }
      if (typeof viewG !== 'undefined' && viewG) viewG.visible = true;
      clearPlayerLocks(); setOneDither(0);
      O.letBeSaved = null;
      try { if (W.__mainSong && typeof W.__mainSong.refresh === 'function') W.__mainSong.refresh(); } catch (e) { }
      return true;
    } catch (e) { return false; }
  }
  function requestLetBeExit() {
    if (!(O.active && O.mode === 'letbe')) return false;
    if (O._letBeExitBusy) return true;
    O._letBeExitBusy = true;
    try {
      if (W.__letBe && typeof W.__letBe.exitSpace === 'function') W.__letBe.exitSpace();
      else { letBeSpaceExit(); if (typeof W.__letBeReturnRoom === 'function') W.__letBeReturnRoom(); }
    } catch (e) { try { letBeSpaceExit(); } catch (er) { } }
    setTimeout(() => { O._letBeExitBusy = false; }, 900);
    return true;
  }
  function tickLetBeSpace(dt) {
    try {
      const f = O.flight, k = keys || {};
      let yaw = player.yaw || 0, pitch = Math.max(-1.1, Math.min(1.1, player.pitch || 0)); player.pitch = pitch;
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const fwdX = -Math.sin(yaw) * cp, fwdY = sp, fwdZ = -Math.cos(yaw) * cp;
      const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
      let ax = 0, ay = 0, az = 0, boost = false;
      if (k.KeyW || k.ArrowUp) { ax += fwdX; ay += fwdY; az += fwdZ; }
      if (k.KeyS || k.ArrowDown) { ax -= fwdX; ay -= fwdY; az -= fwdZ; }
      if (k.KeyD || k.ArrowRight) { ax += rightX; az += rightZ; }
      if (k.KeyA || k.ArrowLeft) { ax -= rightX; az -= rightZ; }
      if (k.Space) ay += 1; if (k.KeyC || k.ControlLeft || k.ControlRight) ay -= 1;
      if (typeof TOUCH !== 'undefined' && TOUCH && TOUCH.joyActive) {
        const jx = TOUCH.joyX, jy = TOUCH.joyY;
        if (Math.abs(jy) > 0.12 || Math.abs(jx) > 0.12) { ax += fwdX * jy + rightX * jx; ay += fwdY * jy; az += fwdZ * jy + rightZ * jx; }
      }
      if (k.ShiftLeft || k.ShiftRight || (typeof TOUCH !== 'undefined' && TOUCH && TOUCH.run)) boost = true;
      const L = Math.hypot(ax, ay, az) || 1, spd = boost ? 48 : 27;
      if (Math.hypot(ax, ay, az) > 0.01) { ax = ax / L * spd; ay = ay / L * spd; az = az / L * spd; } else { ax = 0; ay = 0; az = 0; }
      f.vx += (ax - f.vx) * Math.min(1, dt * 4.5); f.vy += (ay - f.vy) * Math.min(1, dt * 4.5); f.vz += (az - f.vz) * Math.min(1, dt * 4.5);
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      const rr = Math.hypot(f.x, f.y, f.z); if (rr > 90) { f.x *= 90 / rr; f.y *= 90 / rr; f.z *= 90 / rr; }
      f.y = Math.max(-32, Math.min(32, f.y));
      try { player.x = AX; player.z = AZ + 8; player.y = 0; player.vx = 0; player.vz = 0; player.vy = 0; } catch (e) { }
      const cx = SX + f.x, cy = f.y, cz = SZ + f.z;
      if (O.letBeCraft) { O.letBeCraft.visible = true; O.letBeCraft.position.set(f.x, f.y, f.z); O.letBeCraft.rotation.set(pitch, yaw, -f.vx * 0.004 + Math.sin(totalT * 1.4) * 0.03); }
      // giant Jazzy flying alongside: ahead + left + slightly above
      const sideX = rightX * -9.5 + (-Math.sin(yaw)) * 15.0, sideZ = rightZ * -9.5 + (-Math.cos(yaw)) * 15.0;
      const tX = f.x + sideX, tY = f.y + 3.2 + Math.sin(totalT * 0.8) * 1.2, tZ = f.z + sideZ;
      const bp = O.bossPos3 || (O.bossPos3 = { x: tX, y: tY, z: tZ });
      const kf = Math.min(1, dt * 2.2);
      bp.x += (tX - bp.x) * kf; bp.y += (tY - bp.y) * kf; bp.z += (tZ - bp.z) * kf;
      if (O.bossOne) {
        O.bossOne.visible = true; O.bossOne.position.set(bp.x + Math.sin(totalT * 1.1) * 0.5, bp.y + Math.sin(totalT * 1.8) * 0.4, bp.z);
        try { O.bossOne.lookAt(cx, cy + 0.8, cz); O.bossOne.rotateY(Math.PI); O.bossOne.rotateZ(Math.sin(totalT * 1.3) * 0.05); O.bossOne.rotateX(Math.sin(totalT * 0.9) * 0.03); } catch (e) { }
        if (O.oneJaw) O.oneJaw.rotation.z = -0.18 - 0.08 * (0.5 + 0.5 * Math.sin(totalT * 2.1));
        if (O.oneRig) poseBossRig(O.oneRig, dt, 0.30, null, 0);
        if (O.oneHalo) { O.oneHalo.rotation.z = totalT * 0.45; O.oneHalo.material.opacity = 0.42 + 0.14 * Math.sin(totalT * 2.6); }
        if (O.oneHalo2) O.oneHalo2.rotation.z = -totalT * 0.6;
        if (O.oneAura) O.oneAura.material.opacity = 0.035 + 0.02 * Math.sin(totalT * 2);
      }
      // chase camera behind/above the craft, looking down its flight vector
      const back = 12.5;
      camera.position.set(cx + Math.sin(yaw) * back * 0.95, cy + 4.2 - Math.sin(pitch) * 5.5, cz + Math.cos(yaw) * back * 0.95);
      camera.lookAt(cx - Math.sin(yaw) * 22 * cp, cy + Math.sin(pitch) * 18 + 1.2, cz - Math.cos(yaw) * 22 * cp);
      camera.rotateZ(-f.vx * 0.0014 + Math.sin(totalT * 1.3) * 0.008);
      const wantFov = boost ? 84 : 78;
      if (Math.abs(camera.fov - wantFov) > 0.15) { camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix(); }
      if (O.letBeHud && O.letBeHud.classList.contains('on')) {
        const lines = O.letBeLines || [];
        O.letBeLineT += dt;
        if (O.letBeLineIdx == null || O.letBeLineIdx < 0 || O.letBeLineT >= 7.5) {
          O.letBeLineT = 0;
          O.letBeLineIdx = lines.length ? (O.letBeLineIdx + 1) % lines.length : 0;
          if (O.lbLine && lines.length) { O.lbLine.classList.remove('on'); O.lbLine.textContent = lines[O.letBeLineIdx]; void O.lbLine.offsetWidth; O.lbLine.classList.add('on'); }
        }
      }
      if (O.stars) O.stars.rotation.y = totalT * 0.004;
    } catch (e) { }
  }
  /* ---------- input hooks ---------- */
  try {
    const prevAttack = (typeof triggerAttack === 'function') ? triggerAttack : null;
    const bossAttack = function (action) {
      if (!O.active) return prevAttack ? prevAttack.apply(this, arguments) : false;
      if (O.mode === 'fight') {
        if (O.phase === 2) { if (!O.blaster) { sfx2('beam'); return true; } shootBlaster(); return true; }
        if (O.phase === 3) {
          if (O.cannon && (action === 'heavy' || action === 'light')) {
            // desktop: hold LMB/RMB/F; mobile: hold the cannon / LIGHT / HEAVY button (cannonPressing) instead of a sticky latch
            if (!(typeof IS_MOBILE !== 'undefined' && IS_MOBILE)) O.cannonHeld = true;
            return true;
          }
          shootSpaceBlaster(); return true;
        }
        return true;
      }
      if (O.mode === 'letbe' || O.mode === 'p4' || O.mode === 'credits' || O.mode === 'choice') return true;
      return true;
    };
    triggerAttack = bossAttack;
    try { if (W.__room) W.__room.attack = triggerAttack; if (W.__fight) W.__fight.attack = triggerAttack; } catch (e) { }
  } catch (e) { }
  try {
    const prevUse = doUse;
    const bossUse = function () {
      if (O.active) {
        if (O.mode === 'letbe') { requestLetBeExit(); return true; }
        if (O.mode === 'pickup') { O.pickupUse = true; return true; }
        return true;
      }
      return prevUse ? prevUse.apply(this, arguments) : false;
    };
    doUse = bossUse; try { if (W.__room) W.__room.use = doUse; } catch (e) { }
  } catch (e) { }
  // suppress all room PvP / prop / bot / remote hits while the final boss encounter is active (incl. fail / endings)
  try {
    const prevApplyHit = (typeof applyHit === 'function') ? applyHit : null;
    const bossApplyHit = function (d) { if (O.active) return; return prevApplyHit ? prevApplyHit.apply(this, arguments) : undefined; };
    applyHit = bossApplyHit;
    try { if (W.__fight) W.__fight.applyHit = applyHit; } catch (e) { }
  } catch (e) { }
  // arena bounds for player movement while the boss fight is active (the room's inWorld() would otherwise treat the void arena as solid wall)
  try {
    const prevInWorldBoss = inWorld;
    inWorld = function (x, z, m) {
      if (O.active) {
        if (O.mode === 'p4' || O.mode === 'letbe' || O.phase === 3 || O.phase === 4) return true;
        const dx = x - AX, dz = z - AZ, rr = Math.max(0.5, 12.4 - (m || 0));
        return dx * dx + dz * dz <= rr * rr;
      }
      return prevInWorldBoss(x, z, m);
    };
  } catch (e) { }
  // pointer hold for auto fire, F key for cosmic cannon, 1/2/3 for ending choice, E/F for leaving the let-be space flight
  try {
    W.addEventListener('keydown', (e) => {
      if (!O.active) return;
      if (window.__uiTyping && window.__uiTyping(e)) return;
      if (O.mode === 'letbe') {
        if (e.code === 'KeyE' || e.code === 'KeyF') {
          try { e.preventDefault(); e.stopImmediatePropagation(); } catch (er) { }
          if (!e.repeat) requestLetBeExit();
        }
        return;
      }
      if (O.mode !== 'p4' || !O.p4 || !O.p4.doneSeq || O.choiceMade) return;
      const c = e.code === 'Digit1' || e.code === 'Numpad1' ? 'unplug' : (e.code === 'Digit2' || e.code === 'Numpad2' ? 'antivirus' : (e.code === 'Digit3' || e.code === 'Numpad3' ? 'letbe' : ''));
      if (c) { try { e.preventDefault(); e.stopImmediatePropagation(); } catch (er) { } makeChoice(c); }
    }, true);
    W.addEventListener('mousedown', (e) => {
      if (window.__adminOpen && window.__adminOpen()) return;
      if (e.target && e.target.closest && e.target.closest('#admin-menu,#admin-toggle')) return;
      if (!O.active || O.mode !== 'fight') return;
      if (O.phase === 2 || (O.phase === 3 && !(O.cannon && (e.button === 2 || O.cannonHeld)))) { if (e.button === 0) O.fireHold = true; if (O.phase === 3 && O.cannon && e.button === 2) O.cannonHeld = true; }
    }, true);
    W.addEventListener('mouseup', (e) => { O.fireHold = false; O.cannonHeld = false; });
    W.addEventListener('keydown', (e) => { if (!O.active) return; if (window.__uiTyping && window.__uiTyping(e)) return; if (O.mode !== 'letbe' && e.code === 'KeyF' && O.phase === 3 && O.cannon) { O.cannonHeld = true; } });
    W.addEventListener('keyup', (e) => { if (e.code === 'KeyF') O.cannonHeld = false; });
  } catch (e) { }
  try {
    const prevJump = doJump;
    doJump = function () { if (O.active && O.mode !== 'fight') return; if (O.active && O.phase === 3) return; return prevJump.apply(this, arguments); };
    try { if (W.__room) W.__room.jump = doJump; } catch (e) { }
  } catch (e) { }

  /* ---------- main tick ---------- */
  function tick(dt) {
    if (!(dt > 0)) dt = 0.016; if (dt > 0.05) dt = 0.05;
    if (!O.active) { try { if (W.__oneDither) setOneDither(0); } catch (e) { } return; }
    O.phaseT += dt;
    // non-persisted fight dither boost (read by part_04 final pass; 0 outside the fight / on fail / stop)
    try {
      let _od = 0;
      if (O.mode === 'intro') _od = 0.35;
      else if (O.mode === 'fight') {
        if (O.phase === 1) _od = 0.22 + (O.p1Rage ? 0.18 : 0) + (O.bossHowlT > 0 ? 0.14 : 0) + (O.surviveT >= 10 ? 0.08 : 0);
        else if (O.phase === 2) { const _k = 1 - Math.max(0, Math.min(1, O.bossHp / Math.max(1, O.bossMax))); _od = 0.45 + 0.22 * _k + (O.bossStaggerT > 0 ? 0.16 : 0) + (O.bossHowlT > 0 ? 0.16 : 0); }
        else if (O.phase === 3) _od = 0.58 + (O.oneEnraged ? 0.22 : 0) + (O.stunT > 0 ? 0.08 : 0) + (O.cannon ? 0.12 : 0);
      }
      else if (O.mode === 'trans') _od = 0.65;
      else if (O.mode === 'pickup') _od = 0.5;
      else if (O.mode === 'p2end') _od = 0.78;
      else if (O.mode === 'credits') _od = 0.6 + 0.2 * Math.min(1, O.phaseT / 16);
      else if (O.mode === 'cannon') _od = 0.85;
      else if (O.mode === 'p3cut') _od = 0.9;
      else if (O.mode === 'p4') _od = 0.35;
      else if (O.mode === 'fail') _od = 0;
      setOneDither(_od);
    } catch (e) { }
    // ---- lock-in: no menus, no cursor release, no leaving until he is beaten ----
    try {
      const adminOpen = !!(window.__adminOpen && window.__adminOpen());
      const cursorOk = (O.mode === 'p4' || O.mode === 'choice' || adminOpen);
      if (adminOpen && typeof playing !== 'undefined' && !playing) { try { setPlaying(true); } catch (e) { } }
      if (!cursorOk) {
        if (window.__sbx && (window.__sbx.open || window.__sbx.cursor)) { try { window.__sbxApi.setMenu(false); window.__sbxApi.cursorOff(); } catch (e) { } }
        if (typeof playing !== 'undefined' && !playing) { try { setPlaying(true); } catch (e) { } }
      }
      const nolock = (typeof QS !== 'undefined' && QS.get && QS.get('nolock') === '1');
      const mob = (typeof IS_MOBILE !== 'undefined' && IS_MOBILE);
      const wantRefocus = !nolock && !mob && !cursorOk && O.mode !== 'idle' && !document.pointerLockElement;
      if (O.refocusEl && O.refocusEl.classList.contains('on') !== wantRefocus) O.refocusEl.classList.toggle('on', wantRefocus);
    } catch (e) { }
    if (O.mode === 'letbe') { tickLetBeSpace(dt); return; }
    if (O.mode === 'intro') {
      // short black intro then phase 1
      O.introT += dt;
      if (O.introT === dt) { try { document.body.classList.add('theone-active'); } catch (e) { } }
      if (O.introT >= 1.7) startPhase1();
      return;
    }
    tickBlasterVm(dt); tickBursts(dt); tickSparks(dt);
    if (O.mode === 'fight') {
      guardFightLocks();
      O.surviveT += dt;
      O.fireCd = Math.max(0, O.fireCd - dt);
      if (O.hp / O.maxHp < 0.3 && O.mode === 'fight') { O._hbT = (O._hbT == null ? 0.4 : O._hbT) - dt; if (O._hbT <= 0) { O._hbT = 0.82; sfx2('heart', 0.55); } }
      if (O.phase === 1 || O.phase === 2) {
        if (O.bossHowlT > 0) {
          O.bossHowlT -= dt; const el = (O.bossHowlDur || 1.9) - O.bossHowlT;
          O.bossAnim = { kind: 'roar', t: el, tele: 0.55, total: O.bossHowlDur || 1.9 };
          O.bossMoveSpd = 0;
          if (el > 0.5 && !O._howlSfx) { O._howlSfx = true; sfx2('howl'); try { screenFxPulse('glitch', 0.8); } catch (e) { } spawnDustRing(O.bossPos.x, O.bossPos.z, 3.2, 8, 0xcfe4ff); try { camShake = Math.max(camShake || 0, 0.7); } catch (e) { } }
          if (el > 0.55 && el < 1.0 && !O._howlBoom) { O._howlBoom = true; addRingFx(O.bossPos.x, O.bossPos.z, 0.6, 11, 0.9, 0xbfe0ff); spawnSparks3D(O.bossPos.x, 3.0, O.bossPos.z, 30, 0xdfeeff, 9, 1.0, 6); for (let i = 0; i < 3; i++) spawnBolt(O.bossPos.x, 2.6, O.bossPos.z, O.bossPos.x + (Math.random() - 0.5) * 9, 6.5, O.bossPos.z + (Math.random() - 0.5) * 5, 0xdfeeff, 0.14, 8); }
          if (O.bossHowlT <= 0) { O._howlBoom = false; O.bossHowlT = 0; O.bossAnim = null; O.atkCd = 0.22; }
          tickAttackFx(dt); tickBossAnim(dt, 0);
        } else if (O.bossStaggerT > 0) {
          O.bossStaggerT -= dt; O.bossMoveSpd = 0;
          O.bossAnim = { kind: 'suck', t: 0.42, tele: 0.42, total: 1.2 };
          tickAttackFx(dt); tickBossAnim(dt, 0);
          if (O.phase === 2 && O.blaster) { if (O.fireHold) shootBlaster(); try { O.reticle.classList.toggle('hot', blasterAimInfo().hit); } catch (e) { } }
          if (O.bossStaggerT <= 0) { O.bossStaggerT = 0; O.bossAnim = null; O.atkCd = 0.3; }
        } else {
          if (O.phase === 1 && O.surviveT >= 10 && !O.p1Howled) { O.p1Howled = true; bossHowl(2.0); banner('THE VOID HOWLS', 'IT GETS WORSE', 1400); tickAttackFx(dt); tickBossAnim(dt, 0); }
          else {
            bossProwlAI(dt, O.phase);
            setHud(); updateAttack(dt); tickAttackFx(dt);
            tickBossAnim(dt, O.bossMoveSpd || 0);
          }
        }
        if (O.phase === 1) {
          if (!O.bossHowlT && !O.bossStaggerT) {
            O.p1OrbT = (O.p1OrbT == null ? 2.4 : O.p1OrbT) - dt;
            if (O.p1OrbT <= 0) { O.p1OrbT = (O.p1Rage ? 1.75 : 2.4) + Math.random() * 0.8; const n = O.p1Rage ? 4 : 3; for (let i = 0; i < n; i++) spawnOrb(O.bossPos.x + (Math.random() - 0.5) * 2.8, O.bossPos.z + 1.2 + i * 0.7, 6.3, 4.8, 10, 0xbfe8ff); sfx2('orb', 0.6); }
          }
          try { const lx = player.x - AX, lz = player.z - AZ; const r = Math.hypot(lx, lz); if (r > PLAYER_R) { player.x = AX + lx * PLAYER_R / r; player.z = AZ + lz * PLAYER_R / r; } } catch (e) { }
          if (O.surviveT >= 20) transitionToPhase2();
        } else {
          O.musicIntensity = 0.45 + 0.55 * Math.max(0, 1 - O.bossHp / Math.max(1, O.bossMax));
          if (!O.bossHowlT && !O.bossStaggerT) {
            if (O.blaster) { if (O.fireHold) shootBlaster(); try { O.reticle.classList.toggle('hot', blasterAimInfo().hit); } catch (e) { } }
            O.p2OrbT = (O.p2OrbT == null ? 3.0 : O.p2OrbT) - dt;
            if (O.p2OrbT <= 0) { O.p2OrbT = 2.2 + Math.random() * 0.8; for (let i = 0; i < 3; i++) spawnOrb(O.bossPos.x + (Math.random() - 0.5) * 2.6, O.bossPos.z + 1.2, 6.3, 4.6, 10, 0xbfe8ff); sfx2('orb', 0.55); }
          }
          try { const lx = player.x - AX, lz = player.z - AZ; const r = Math.hypot(lx, lz); if (r > PLAYER_R) { player.x = AX + lx * PLAYER_R / r; player.z = AZ + lz * PLAYER_R / r; } } catch (e) { }
        }
      } else if (O.phase === 3) {
        O.musicIntensity = 0.4 + 0.6 * Math.max(0, 1 - O.bossHp / Math.max(1, O.bossMax));
        tickPhase3(dt); tickP3Fx(dt); setHud();
        if (O.fireHold && !O.cannon) shootSpaceBlaster();
        try { O.reticle.classList.toggle('hot', blasterAimInfo().hit); } catch (e) { }
      }
      return;
    }
    if (O.mode === 'trans') {
      try { player.vx = 0; player.vz = 0; } catch (e) { }
      // beam from boss eyes to the spawn crack
      if (O.phaseT > 0.15 && !O._transLine) { O._transLine = true; addBeamLine(O.bossPos.x, O.bossPos.z, 0, -2.6, 1.25, 0.8, 0xffffff); }
      if (O.blasterPickup) { O.blasterPickup.visible = true; O.blasterPickup.position.y = 0.35 + Math.min(0.6, O.phaseT * 0.7); O.blasterPickup.rotation.y += dt * 2.2; try { if (O.blasterPickup.userData.glow) O.blasterPickup.userData.glow.material.opacity = 0.22 + 0.16 * Math.sin(O.phaseT * 8); } catch (e) { } }
      tickAttackFx(dt);
      // boss hovers, watching the blaster rise
      try { const bt = O.phaseT; O.bossPos.x += (Math.sin(bt * 1.1) * 2.4 - O.bossPos.x) * Math.min(1, dt * 2); O.bossPos.z += (-8.4 - O.bossPos.z) * Math.min(1, dt * 1.6); clampBossPos(BOSS_R); const _p = playerLocal(); bossFaceTarget(dt, _p.x, _p.z); O.boss.position.set(O.bossPos.x, 0.15 + Math.sin(bt * 2) * 0.08, O.bossPos.z); O.boss.rotation.set(0, O.bossYaw + Math.sin(bt * 1.4) * 0.12, 0); O.boss.scale.set(1, 1, 1); } catch (e) { }
      if (O.phaseT >= 2.2) {
        O._transLine = false; O.mode = 'pickup'; O.phaseT = 0; O.blaster = false;
        if (O.blasterPickup) { O.blasterPickup.visible = true; O.blasterPickup.position.set(0, 1.05, -2.6); }
        try { if (O.colorTextEl) { O.colorTextEl.querySelector('.oct').textContent = 'A-TECH BLASTER DEPLOYED'; O.colorTextEl.classList.add('on'); setTimeout(() => { try { O.colorTextEl.classList.remove('on'); } catch (e) { } }, 1500); } } catch (e) { }
        flash('#fff', 0.35, 400); setHud();
      }
      return;
    }
    if (O.mode === 'pickup') {
      // the blaster sits in the cracked floor: walk over to it (E also picks it up)
      O.phaseT += dt; O.fireCd = Math.max(0, O.fireCd - dt);
      tickAttackFx(dt);
      try {
        if (O.blasterPickup) { O.blasterPickup.visible = true; O.blasterPickup.position.set(0, 1.02 + Math.sin(O.phaseT * 2.6) * 0.10, -2.6); O.blasterPickup.rotation.y += dt * 1.8; if (O.blasterPickup.userData.glow) O.blasterPickup.userData.glow.material.opacity = 0.28 + 0.18 * Math.sin(O.phaseT * 7); }
        const bt = O.phaseT + 2.2; O.bossPos.x += (Math.sin(bt * 0.9) * 4.5 - O.bossPos.x) * Math.min(1, dt * 1.5); O.bossPos.z += (-8.6 + Math.cos(bt * 0.7) * 1.2 - O.bossPos.z) * Math.min(1, dt * 1.5); clampBossPos(BOSS_R);
        try { const _p = playerLocal(); bossFaceTarget(dt, _p.x, _p.z); } catch (e) { }
        O.boss.position.set(O.bossPos.x, 0.15 + Math.sin(bt * 2) * 0.08, O.bossPos.z); O.boss.rotation.set(0, O.bossYaw + Math.sin(bt * 1.2) * 0.16, 0); O.boss.scale.set(1, 1, 1);
        // beacon pillar above the blaster so it is easy to spot
        if (!O.pickupBeacon) { O.pickupBeacon = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 7, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); O.arena.add(O.pickupBeacon); }
        O.pickupBeacon.visible = true; O.pickupBeacon.position.set(0, 3.5, -2.6); O.pickupBeacon.material.opacity = 0.16 + 0.10 * Math.sin(O.phaseT * 5);
      } catch (e) { }
      setHud();
      const p = playerLocal(); const distB = Math.hypot(p.x, p.z + 2.6);
      if (distB < 2.0 || O.pickupUse) {
        O.pickupUse = false; O.blaster = true; sfx2('bossHit'); sfx2('boom'); flash('#fff', 0.35, 350);
        try { if (O.blasterPickup) O.blasterPickup.visible = false; if (O.pickupBeacon) O.pickupBeacon.visible = false; } catch (e) { }
        addRingFx(0, -2.6, 0.4, 3.2, 0.45, 0xcfe8ff);
        startPhase2();
      }
      return;
    }
    if (O.mode === 'p2end') {
      try { player.vx = 0; player.vz = 0; } catch (e) { }
      // dialogue pacing: hold on each caption beat until click/tap (undo this frame's clock advance)
      try {
        const gid = O._p2cap1 && !O._p2cap2 ? 'p2end1' : (O._p2cap2 && !O._p2fade ? 'p2end2' : null);
        if (gid && window.__dlg && window.__dlg.hold(gid, window.__dlgMin(gid === 'p2end1' ? "This can't be happening...!" : "It's time."))) O.phaseT -= dt;
      } catch (e) { }
      const T = O.phaseT; tickAttackFx(dt);
      if (T >= 0.4 && !O._p2cap1) { O._p2cap1 = true; setCap('JAZZY', '"This can\'t be happening...!"'); flash('#fff', 0.8, 400); }
      // implosion: boss shrinks into a blinding point of light, then bursts
      try {
        if (O.boss && O.boss.visible) {
          const u = Math.max(0, Math.min(1, (T - 0.9) / 1.7)); const sc = Math.max(0.05, 1 - u * 0.94);
          O.boss.scale.set(sc, sc, sc); O.boss.rotation.y = Math.PI + u * 9; O.boss.position.y = 0.1 + u * 1.2;
          if (O.bossAura) { O.bossAura.material.opacity = 0.12 + u * 0.5; O.bossAura.scale.setScalar(1 + u * 0.6); }
          if (O._p2implodeSfx == null && T > 0.9) { O._p2implodeSfx = true; sfx2('charge'); }
        }
      } catch (e) { }
      if (T >= 2.7 && !O._p2boom) { O._p2boom = true; sfx2('boom'); sfx2('hugeBoom'); flash('#fff', 1, 1100); if (O.boss) { O.boss.visible = false; } addPillarFx(O.bossPos.x, O.bossPos.z, 0xffffff, 1.1, 1.9); addRingFx(O.bossPos.x, O.bossPos.z, 0.4, 10, 0.9, 0xe8f2ff); addRingFx(O.bossPos.x, O.bossPos.z, 0.2, 6, 0.6, 0xfff0c0); try { camShake = Math.max(camShake || 0, 0.85); } catch (e) { } }
      if (T >= 3.9 && !O._p2cap2) { O._p2cap2 = true; setCap('YOU', '"It\'s time."'); }
      if (T >= 5.2 && !O._p2fade) { O._p2fade = true; if (O.blackEl) { O.blackEl.style.transition = 'opacity 1.3s ease'; O.blackEl.classList.add('on'); } }
      if (T >= 6.7 && !O._p2cred) { O._p2cred = true; try { if (window.__dlg) window.__dlg.reset(); } catch (e) { } startCredits(); }
      return;
    }
    if (O.mode === 'credits') {
      const T = O.phaseT;
      try {
        // 0 - 11 s: slow credits roll
        const _mv = O.creditsMove || O.creditsInner;
        const _croll = _mv ? (window.innerHeight + _mv.scrollHeight) * 0.5 : 0;
        const _sc = Math.min(1, T / 10.2);
        if (_mv) { _mv.style.transform = 'translateY(' + (-_sc * _croll) + 'px)'; }
        // 11 - 13.6 s: the credits rot - every line mutates into "jazzy", jittering, colour-fringed
        if (T >= 11.0) {
          const ls = _mv ? _mv.children : [];
          if (!O._crGlitch) { O._crGlitch = true; try { O.creditsEl.classList.add('glitch'); } catch (e) { } musicStart('gentle'); sfx2('tele'); }
          const reveal = Math.floor((T - 11.0) / 0.11);
          for (let i = 0; i < ls.length; i++) {
            if (i <= reveal || T > 13.4) {
              const v = (T > 13.2 && i % 3 === (Math.floor(totalT * 9) % 3)) ? 'jAzZy' : 'jazzy';
              if (ls[i].textContent !== v) { ls[i].textContent = v; ls[i].className = 'cr-l'; }
            }
          }
          if (_mv) { const j = Math.sin(totalT * 61) * 3; _mv.style.transform = 'translate(' + j + 'px,' + (-_croll) + 'px)'; }
          if (!O._crSk && T > 12.2 + Math.floor((T - 12.2) / 0.55) * 0.55) { O._crSk = T; noise(0.12, 0.22, 'bandpass', 2600, 700, 0, 3); flash('#f6fbff', 0.10, 60); }
        }
        // 13.6 - 15.9 s: screen cracks - jagged white fracture lines race across the credits, violent shaking
        if (T >= 13.6 && !O._crCrack) {
          O._crCrack = true; try { O.creditsEl.classList.add('crack'); O.creditsEl.style.animation = 'crShake .16s linear infinite'; if (O.creditCracks) O.creditCracks.classList.add('on'); } catch (e) { }
          flash('#fff', 0.4, 260); sfx2('boom'); try { camShake = Math.max(camShake || 0, 0.6); } catch (e) { }
        }
        if (T > 13.6 && T < 16.2 && !O._crShakeT) { O._crShakeT = { next: 13.6 }; }
        if (O._crShakeT && T >= O._crShakeT.next && T < 16.2) {
          O._crShakeT.next = T + 0.28 + Math.random() * 0.22;
          noise(0.16, 0.34, 'lowpass', 700, 90, 0, 1); tone('sawtooth', 220 - Math.random() * 60, 70, 0.22, 0.16);
          flash('#fff', 0.15, 90); try { camShake = Math.max(camShake || 0, 0.45); } catch (e) { }
          if (O.creditsEl) { const j = (Math.random() - 0.5) * 26; O.creditsEl.style.marginLeft = j + 'px'; O.creditsEl.style.marginTop = ((Math.random() - 0.5) * 14) + 'px'; }
        }
        // 16.2 s: total explosion (full-screen white flash above everything + radial blast; cracks stay visible through the beat)
        if (T >= 16.2 && !O._crBoom) {
          O._crBoom = true;
          try { O.creditExplode.style.transition = 'opacity .12s ease'; O.creditExplode.style.opacity = '1'; } catch (e) { }
          sfx2('hugeBoom'); flash('#fff', 1, 1000); try { camShake = Math.max(camShake || 0, 1); } catch (e) { }
          try { if (O.creditCracks) { O.creditCracks.style.transform = 'scale(1.06)'; } } catch (e) { }
          if (O.creditsEl) { O.creditsEl.style.marginLeft = '0px'; O.creditsEl.style.marginTop = '0px'; }
          musicStop();
        }
        // 18.2 s: held white/explosion beat dissolves cleanly into the space arena
        if (T >= 18.2 && !O._crToSpace) { startPhase3(); O._crToSpace = (O.mode !== 'credits'); }
      } catch (e) { O._crdErr = String((e && e.stack) || e); }
      return;
    }
    if (O.mode === 'cannon') {
      tickPhase3(dt); tickP3Fx(dt); setHud();
      return;
    }
    if (O.mode === 'p3cut') {
      tickPhase3(dt); tickP3Fx(dt);
      // captions in the cutscene (generous, readable durations)
      if (O.phaseT >= 0.45 && !O._p3cap) { O._p3cap = true; setCap('THE ONE', '"IMPOSSIBLE...!"'); }
      if (O.phaseT >= 2.75 && !O._p3cap2) { O._p3cap2 = true; setCap('', ''); }
      return;
    }
    if (O.mode === 'p4') {
      tickP4(dt);
      return;
    }
    if (O.mode === 'fail') {
      O.failT = (O.failT || 0) + dt;
      if (O.failT >= 2.6) { try { restartFromFail(); } catch (e) { console.warn('[respawn]', e); } }
      return;
    }
    if (O.mode === 'choice') return;
  }
  try { frameHooks.push(tick); } catch (e) { }

  /* ---------- cleanup / endings support ---------- */
  function letBeScene() { return letBeSpaceEnter(); }
  function stopAll() {
    O.active = false; O.mode = 'idle'; O.phase = 0; O.letBeSpace = false; O.fireHold = false; O.cannonHeld = false; O.cannonPressing = false;
    hideHud(); hideLetBeHud(); setCap(''); banner('', '', 10); musicStop(); try { ambStop(); } catch (e) { }
    try { clearAtkFx(); disposeDeadFx(); clearSparks(); } catch (e) { }
    try { for (const e of EXPLOSIONS) { try { (O.space || scene).remove(e.g); } catch (er) { } } EXPLOSIONS.length = 0; } catch (e) { }
    try { p3ClearExtras(); if (O.p3CutFx) { try { if (O.p3CutFx.pillar) O.space.remove(O.p3CutFx.pillar); for (const r of O.p3CutFx.rings) O.space.remove(r); } catch (e) { } O.p3CutFx = null; } } catch (e) { }
    try { if (O.cannonObj) { O.space.remove(O.cannonObj); O.cannonObj = null; } for (const r of O._cannonRings || []) { try { O.space.remove(r.m); } catch (e) { } } O._cannonRings = []; } catch (e) { }
    try { if (O.shipMissileObj) { O.space.remove(O.shipMissileObj.m); O.shipMissileObj = null; } if (O.fighter) O.fighter.visible = false; } catch (e) { }
    try { if (O.arena) O.arena.visible = false; if (O.space) O.space.visible = false; } catch (e) { }
    try { if (O.letBeCraft) O.letBeCraft.visible = false; if (O.bossOne) O.bossOne.visible = false; } catch (e) { }
    try { if (O.blasterVm) O.blasterVm.visible = false; if (O.fist) O.fist.visible = false; if (O.reticle) O.reticle.classList.remove('on', 'hot'); } catch (e) { }
    try { if (O.p4) { if (O.p4.term) { try { O.space.remove(O.p4.term); } catch (e) { } } if (O.p4.tiny) { try { O.space.remove(O.p4.tiny); } catch (e) { } } if (O.p4.tinyLight) { try { O.space.remove(O.p4.tinyLight); } catch (e) { } } if (O.p4.tinyHalo) { try { O.space.remove(O.p4.tinyHalo); } catch (e) { } } if (O.p4.choices) { try { O.p4.choices.remove(); } catch (e) { } } } O.p4 = null; } catch (e) { }
    try { if (O.blackEl) { O.blackEl.style.transition = 'none'; O.blackEl.classList.remove('on'); } } catch (e) { }
    try { document.body.classList.remove('theone-active', 'one-letbe-space'); } catch (e) { }
    try { if (O.failEl) O.failEl.classList.remove('on'); } catch (e) { }
    try { if (O.refocusEl) O.refocusEl.classList.remove('on'); } catch (e) { }
    try { if (O.bannerEl) O.bannerEl.classList.remove('on'); if (O.hud) O.hud.classList.remove('one-banner-on'); if (O.colorTextEl) O.colorTextEl.classList.remove('on'); } catch (e) { }
    try { resetCreditsDom(); } catch (e) { }
    try { restoreBossVisuals(); } catch (e) { }
    try { resetBossFlags(); } catch (e) { }
    try { setOneDither(0); clearPlayerLocks(); } catch (e) { }
    try { if (W.__cutscene) W.__cutscene.active = false; } catch (e) { }
  }
  function restoreWorldAfterBoss() {
    try { if (O.active && O.mode === 'letbe') letBeSpaceExit(); } catch (e) { }
    stopAll();
    try {
      if (O.saved) {
        worldRoot.visible = true; scene.background = O.saved.bg; scene.fog = O.saved.fog; camera.far = O.saved.far; camera.fov = 72; camera.updateProjectionMatrix();
        if (O.saved.pos) { try { player.x = O.saved.pos.x; player.z = O.saved.pos.z; player.y = O.saved.pos.y || 0; player.yaw = O.saved.pos.yaw; player.pitch = O.saved.pos.pitch; player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true; yVis = 0; } catch (e) { } }
        if (W.__cutscene) W.__cutscene.active = !!O.saved.cut;
        O.saved = null;
      } else { worldRoot.visible = true; camera.fov = 72; camera.updateProjectionMatrix(); }
      if (typeof viewG !== 'undefined' && viewG) viewG.visible = true;
      if (O.arena) O.arena.visible = false; if (O.space) O.space.visible = false;
      if (O.boss) O.boss.visible = false;
      if (O.bossOne) O.bossOne.visible = false;
      clearPlayerLocks(); setOneDither(0);
    } catch (e) { }
  }

  try { W.__oneDither = 0; } catch (e) { }
  W.__theOneBegin = function () { try { return beginIntro(); } catch (e) { console.warn('[theOneBegin]', e); return false; } };
  W.__theOne = {
    locked: () => !!(O.active && O.mode !== 'idle'),
    begin: beginIntro, stop: stopAll, letBeScene, letBeSpaceEnter, letBeSpaceExit, letBeSpaceActive: () => !!(O.active && O.mode === 'letbe' && O.letBeSpace),
    restoreWorld: restoreWorldAfterBoss, makeChoice, startChoiceStage, killAudio: killAudioHard,
    active: () => O.active,
    state: () => ({ err: O._crdErr || '', active: O.active, phase: O.phase, mode: O.mode, t: +O.phaseT.toFixed(2), introT: +O.introT.toFixed(2), hp: Math.round(O.hp), maxHp: O.maxHp, bossHp: Math.round(O.bossHp), bossMax: O.bossMax, survive: +O.surviveT.toFixed(2), blaster: O.blaster, cannon: O.cannon, cannonCharge: +O.cannonCharge.toFixed(2), cannonFired: O.cannonFired, stunT: +O.stunT.toFixed(2), flight: { x: +O.flight.x.toFixed(2), y: +O.flight.y.toFixed(2), z: +O.flight.z.toFixed(2) }, choice: O.choice || '', attacks: O.atk ? O.atk.def.id : '', letBeSpace: !!(O.active && O.mode === 'letbe' && O.letBeSpace), dither: +(+W.__oneDither || 0).toFixed(2), bossYaw: +(O.bossYaw || 0).toFixed(2), bossPos: [+O.bossPos.x.toFixed(2), +O.bossPos.z.toFixed(2)] }),
    debug: {
      startPhase1, startPhase2, startPhase3, startChoiceStage, transitionToPhase2, endPhase2, unlockCannon, fireCosmicCannon, phase3Kill,
      skipIntro: () => { O.introT = 1.8; }, setHp: (n) => { O.hp = Math.max(1, Math.min(O.maxHp, +n || 1)); return O.hp; },
      setBossHp: (n) => { O.bossHp = Math.max(0, Math.min(O.bossMax, +n || 0)); if (O.phase === 3 && O.bossMax > 0 && O.bossHp / O.bossMax <= 0.05 && !O.cannon) unlockCannon(); return O.bossHp; },
      skipSurvive: () => { O.surviveT = 20; return true; }, attack: (id) => { const d = ATTACK_DEFS.find(a => a.id === id) || ATTACK_DEFS[0]; beginAttack(d); return d.id; },
      stun: (s) => { O.stunT = s == null ? 4 : +s; return O.stunT; }, setFlight: (x, y, z) => { O.flight.x = +x || 0; O.flight.y = +y || 0; O.flight.z = +z || 0; return true; },
      finishCredits: () => { O.phaseT = 16.0; return true; }, getCredits: () => (O.mode === 'credits' ? O.phaseT : -1),
      finishP4: () => { if (O.p4) { O.p4.t = 35.8; } return true; },
      aimBoss: () => { try { let bp; if (O.phase === 2) bp = new THREE.Vector3(O.bossPos.x + AX, 2.6, O.bossPos.z + AZ); else if (O.phase === 3 && O.oneHead) { O.bossOne.updateWorldMatrix(true, true); bp = new THREE.Vector3(); O.oneHead.getWorldPosition(bp); } else if (O.phase === 3) bp = new THREE.Vector3(O.bossPos3.x + SX, O.bossPos3.y + 8 + SZ, O.bossPos3.z); if (!bp) return false; const dx = bp.x - camera.position.x, dy = bp.y - camera.position.y, dz = bp.z - camera.position.z, h = Math.hypot(dx, dz) || 1; player.yaw = Math.atan2(-dx, -dz); player.pitch = Math.atan2(dy, h); return true; } catch (e) { return false; } },
      setFire: (on) => { O.fireHold = !!on; return O.fireHold; },
      hitAim: () => { try { const A = blasterAimInfo(); return { hit: A.hit, crit: A.crit, t: +A.t.toFixed(2) }; } catch (e) { return null; } },
      pickup: () => { O.pickupUse = true; return true; },
      skipTo: (t) => { O.surviveT = Math.max(O.surviveT, +t || 0); return O.surviveT; },
      kill: () => { try { O.mode = 'fight'; O.fail = false; hurt(9999, true); return O.mode; } catch (e) { return 'err'; } },
      respawn: restartFromFail,
      letBeSpaceEnter, letBeSpaceExit, killAudio: killAudioHard,
      info: () => ({ bossPos: [O.bossPos.x, O.bossPos.z], rig: !!(O.bossRig && O.bossRig.ok), howl: O.bossHowlT || 0, stagger: O.bossStaggerT || 0, rage: !!O.p1Rage, oneRig: !!(O.oneRig && O.oneRig.ok), enraged: !!O.oneEnraged, music: O.music ? O.music.kind : '', yaw: +(O.bossYaw || 0).toFixed(2) }),
    }
  };
})();
