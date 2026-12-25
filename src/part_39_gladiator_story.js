/* PART 39 — GLADIATOR STORY: Loan Shark ambush -> 9-round colosseum gauntlet -> 3-phase Champion boss -> RED trophy
   ================================================================================================================
   Trigger: refusing to pay the Loan Shark (part_34) and walking out of the casino. A 20 s normal-world timer fires
   window.__gladiatorStory.beginAmbush() -> first-person bat knockout cutscene -> wake up in a fully procedural Roman
   colosseum (tiered seating + animated instanced crowd, gates, banners, torches, sky, VIP box with the Loan Shark dog).

   FLOW
     ambush (first-person knockout, ~5.2 s)
       intro (colosseum establishing + Loan Shark speech, skippable)
         rounds 1..ROUNDS.length-1: 1v1 vs distinct AI personas at opposite ends of the arena (player south z=+12.5, foe north z=-12.5);
                       round ROUNDS.length (9) is the two-phase THE KOTELTANCOS miniboss (lightsaber, shell shield, big turtles, tightrope).
                      Round card + 3-2-1-FIGHT countdown; melee-only weapon pickups drop at t=4.0 s on 180°-symmetric
                      spots; opponent uses the same pickups with two-hand weapon poses. Win -> next round, lose ->
                      retry overlay (retry round / restart gauntlet).
           bossIntro (champion walks out, title card, skippable)
             PHASE 1: champion (2 m sculpted shirtless gladiator, golden skull helmet + red crest) opens with a huge
                      leap slam (telegraph ring, quake, dust) then hand-to-hand combos (every punch shakes the screen,
                      crits blur the player's vision for 0.5 s, crits hit harder). Three times per phase-1 he runs to a
                      weapon cache, picks up a throwing axe and hurls it: hit = 20 % max HP + bleed (10 % max HP over 5 s,
                      HUD pill). Phase 1 ends at 0 HP.
             PHASE 2: armored bull charges in and the champion mounts it (saddle pose). Bull telegraphs a line on the
                      sand, locks on and charges; hit = -90 % max HP; a miss leaves it stunned 5 s (bonus damage window).
                      Bull has its own HP bar; at 0 HP -> death animation -> phase 3.
             PHASE 3: champion dismounts, pulls a giant battleaxe from its rack and chases with heavy axe melee. If the
                      player gets far away he charges up an anime-style swing that launches an air-pressure crescent
                      projectile along the swing direction: 50 % max HP on hit, cuts breakables in its path, dodge with
                      strafe / roll i-frames. 0 HP -> death cutscene.
       victory: champion falls (helmet rolls off), crowd erupts, Loan Shark says "shi i dont care i made my money" and
                walks off the VIP box; RED gladiator trophy awarded through window.__meta.unlock('red'), loan story
                finished (window.__jackpotLoan.finishStory), title card, return to the room.

   DEBUG: window.__gladiatorStory (state / start / startRound / skipRound / skipToBoss / startBoss / setPhase / skipIntro
          / damageBoss / damageBull / killBoss / win / throwAxe / bullCharge / castAirCut / hurtPlayer / killPlayer ...).
          window.__colosseum.story is the same object; window.__colosseum keeps the radial menu + legacy PvP arena.

   All geometry / textures / audio are generated procedurally: no network, no external assets. Everything is pooled and
   preallocated; listeners are guarded (no AudioContext, DOM or WebGL availability are all optional). */
(() => {
  'use strict';
  const W = window, $c = (id) => document.getElementById(id);
  const CS = (W.__casino && W.__casino.CS) || { inCasino: false, inMine: false };
  const M = (W.__casino && W.__casino.M) || null;
  const CX = 0, CZ = -2000;                 // arena world origin (part_36 keeps the same location)
  const PI = Math.PI, TAU = PI * 2, D2R = PI / 180;
  const AXR = 21.4;                          // walkable arena radius (inWorld override)
  const SPAWN_PZ = 12.5;                     // player spawn: (CX, CZ + 12.5); opponents: (CX, CZ - 12.5)
  const WEAPON_DROP_T = 4.0;                 // round clock: melee pickups drop (fair symmetric pairs)
  const BLEED_DUR = 5.0, BLEED_FRAC = 0.10;  // boss axe hit: 10 % max HP over 5 s
  const AXE_HIT_FRAC = 0.20, BULL_HIT_FRAC = 0.63, AIRCUT_HIT_FRAC = 0.50; // bull charge 90% -> 63% (-30%)
  const BOSS_P1_HP = 900, BULL_HP = 620, BOSS_P3_HP = 1150;
  const BOSS_SPD1 = 2.28, BOSS_SPD3 = 2.44, BULL_SPD = 16.5;
  const DMG_MUL_OPP = 1.45, DMG_MUL_BOSS = 2.0, DMG_MUL_BULL = 1.9;
const OP_DMG_MUL = 1.30;                    // round 1..N-1 bots hit 30% harder (boss untouched)
const BULL_STUN_DUR = 6.0;                  // bull self-stun after a missed charge / parry
const BULL_AIM_DUR = 1.68;                  // 0.5 s more reaction time after the bull locks on (lock at 0.78)
  /* round 9 miniboss (THE KOTELTANCOS) tuning */
  const MINI_P1_HP = 650, MINI_P2_HP = 480, MINI_DMG_MUL = 1.45, TURTLE_HP = 115, TURTLE_DMG_MUL = 1.55;
  const MINI_TAUNT_CD = 11.0, MINI_ROPE_CD = 4.6, MINI_ROPE_CD2 = 12.5;
  const VIC_FREED_START = 7.2, VIC_CARD_T = 13.1, VIC_DONE_T = 13.5, VIC_END_T = 21.8;
  const LS_KT_FREED = 'room3d_koteltancosFreed_v1';
  const CACHE_SPOTS = [[9.6, 4.2], [-8.6, -6.2], [0.8, -10.6]];     // throwing-axe racks (champion visits all three)
  const BREAK_SPOTS = [[11.2, 10.6, 'post'], [-11.2, 10.6, 'urn'], [11.2, -10.6, 'urn'], [-11.2, -10.6, 'post'], [15.6, 0.6, 'post'], [-15.6, -0.6, 'urn']];
  const VIP = { x: CX - 21.1, y: 5.25, z: CZ };  // VIP box (pulvinar) floor centre: balcony overhanging the west side (group rotated to face +X)
  const BLADE_REST = [5.2, 5.6];                 // where the champion's battleaxe waits during phase 2

  /* ================================================================================================================
     0a. GAUNTLET ROSTER — 8 arena fighters + the round 9 miniboss THE KOTELTANCOS (your dad); round 10 is the Champion
     ================================================================================================================ */
  const ROUNDS = [
    { name: 'MARCUS', title: 'THE ROOKIE', style: 'BRAWLER', tag: 'FISTS · EAGER TO PLEASE', hp: 114, dmg: 6, spd: 1.92, hold: 1.5, cdMin: 1.05, cdMax: 1.75, combo: 1, heavy: 0.06, kick: 0, block: 0.04, dodge: 0.04, counter: 0.0, react: 0.42, guard: 1, poise: 0.1, wantW: 0.2, wPrefs: ['bat', 'crowbar'], weapons: ['bat', 'crowbar'], special: '', enrage: 0,
      look: { skin: 0xd49a6a, shirt: 0xc9a24a, pants: 0x4a3a2a, shoes: 0x2a2018, hair: 0x3a2416, eye: 0x3a5a7a, body: 'average', height: 1.0, hairStyle: 'buzz', top: 'tee', bottom: 'shorts', shoeStyle: 'canvas', belt: false }, acc: 'band', desc: 'Green as the sand, but he swings like he means it.' },
    { name: 'SILAS', title: 'THE DODGER', style: 'COUNTER · EVASION', tag: 'SLIPS YOUR SWINGS', hp: 146, dmg: 8, spd: 2.1, hold: 2.0, cdMin: 0.9, cdMax: 1.5, combo: 2, heavy: 0.04, kick: 0.08, block: 0.04, dodge: 0.62, counter: 0.72, react: 0.2, guard: 1, poise: 0.05, wantW: 0.4, wPrefs: ['knife', 'katana'], weapons: ['knife', 'bat'], special: '', enrage: 0,
      look: { skin: 0xe8c09a, shirt: 0x2f7f86, pants: 0x23252e, shoes: 0x1a1c22, hair: 0x1a1410, eye: 0x3a7a52, body: 'slim', height: 0.99, hairStyle: 'short', top: 'tee', bottom: 'jeans', shoeStyle: 'sneakers', belt: false }, acc: 'scarf', desc: 'Fast hands, faster feet. Punishes every whiff.' },
    { name: 'KIRA', title: 'THE KICKBOXER', style: 'KICKER · RANGE', tag: 'LONG-REACH KICKS', hp: 168, dmg: 10, spd: 2.2, hold: 2.55, cdMin: 0.85, cdMax: 1.45, combo: 2, heavy: 0.08, kick: 0.74, block: 0.08, dodge: 0.22, counter: 0.35, react: 0.24, guard: 2, poise: 0.15, wantW: 0.3, wPrefs: ['golf', 'bat'], weapons: ['golf', 'crowbar'], special: '', enrage: 0,
      look: { skin: 0xdba078, shirt: 0xb8282e, pants: 0x1c1d24, shoes: 0xd8d4cc, hair: 0x2a1610, eye: 0x4a3221, body: 'athletic', height: 1.0, hairStyle: 'long', top: 'tee', bottom: 'shorts', shoeStyle: 'sneakers', belt: false }, acc: 'shin', desc: 'Stays at kicking range and punishes you for walking in.' },
    { name: 'BRUTUS', title: 'THE BRUISER', style: 'WEAPON BRUISER', tag: 'GOES STRAIGHT FOR THE BAT', hp: 202, dmg: 11, spd: 2.05, hold: 2.2, cdMin: 1.0, cdMax: 1.65, combo: 2, heavy: 0.34, kick: 0.05, block: 0.16, dodge: 0.06, counter: 0.2, react: 0.28, guard: 2, poise: 0.35, wantW: 1.0, wPrefs: ['sledge', 'bat', 'crowbar', 'wrench'], weapons: ['bat', 'crowbar'], special: '', enrage: 0, wSkill: 1.3,
      look: { skin: 0xb97a4f, shirt: 0x5a4636, pants: 0x2a2620, shoes: 0x141210, hair: 0x1a1410, eye: 0x2c2c2c, body: 'heavy', height: 1.07, hairStyle: 'buzz', top: 'jacket', bottom: 'jeans', shoeStyle: 'sneakers', belt: true }, acc: 'pauldron', desc: 'A walking battering ram — armed given half a chance.' },
    { name: 'OTHO', title: 'THE WALL', style: 'HEAVY TANK', tag: 'BLOCKS ALMOST EVERYTHING', hp: 258, dmg: 13, spd: 1.72, hold: 1.9, cdMin: 1.2, cdMax: 1.9, combo: 1, heavy: 0.42, kick: 0.06, block: 0.82, dodge: 0.0, counter: 0.45, react: 0.26, guard: 5, poise: 0.85, wantW: 0.25, wPrefs: ['dumbbell', 'sledge'], weapons: ['crowbar', 'bat'], special: 'turtle', enrage: 0,
      look: { skin: 0x8a5a3a, shirt: 0x3a4a3a, pants: 0x2f2c28, shoes: 0x17140f, hair: 0x12100c, eye: 0x2a2018, body: 'heavy', height: 1.04, hairStyle: 'buzz', top: 'tee', bottom: 'jeans', shoeStyle: 'sneakers', belt: true }, acc: 'belt', desc: 'A slab of meat with a guard like a portcullis. Break it.' },
    { name: 'FENRIS', title: 'THE BERSERKER', style: 'RELENTLESS COMBO', tag: 'LEAPS · ENRAGES', hp: 230, dmg: 12, spd: 2.35, hold: 1.35, cdMin: 0.55, cdMax: 1.0, combo: 4, heavy: 0.24, kick: 0.1, block: 0.0, dodge: 0.04, counter: 0.0, react: 0.3, guard: 1, poise: 0.4, wantW: 0.3, wPrefs: ['knife', 'dumbbell'], weapons: ['bat', 'golf'], special: 'leap', enrage: 0.36,
      look: { skin: 0xd09a70, shirt: 0x3a2a20, pants: 0x241c16, shoes: 0x14100c, hair: 0x6a2a14, eye: 0x4a6a2a, body: 'athletic', height: 1.05, hairStyle: 'long', top: 'jacket', bottom: 'jeans', shoeStyle: 'canvas', belt: true }, acc: 'warpaint', desc: 'Never blocks. Never stops. Gets scarier when hurt.' },
    { name: 'VEX', title: 'THE PHANTOM', style: 'TACTICAL BLOCKER', tag: 'WAITS · PUNISHES', hp: 205, dmg: 13, spd: 2.25, hold: 2.2, cdMin: 0.85, cdMax: 1.4, combo: 2, heavy: 0.14, kick: 0.12, block: 0.58, dodge: 0.42, counter: 0.85, react: 0.14, guard: 3, poise: 0.25, wantW: 0.55, wPrefs: ['katana', 'knife'], weapons: ['knife', 'golf'], special: 'feint', enrage: 0,
      look: { skin: 0xc9a07a, shirt: 0x2a2c3c, pants: 0x1a1c26, shoes: 0x0f1016, hair: 0x101014, eye: 0x5a4a8a, body: 'slim', height: 1.0, hairStyle: 'bun', top: 'jacket', bottom: 'jeans', shoeStyle: 'sneakers', belt: true }, acc: 'mask', desc: 'Patient, precise and always one move ahead.' },
    { name: 'CRASSUS', title: 'THE VETERAN', style: 'ALL-ROUND CHAMPION', tag: 'EVERYTHING YOU KNOW', hp: 275, dmg: 16, spd: 2.42, hold: 2.0, cdMin: 0.7, cdMax: 1.25, combo: 3, heavy: 0.28, kick: 0.2, block: 0.42, dodge: 0.36, counter: 0.55, react: 0.15, guard: 3, poise: 0.5, wantW: 0.65, wPrefs: ['sledge', 'katana', 'wrench'], weapons: ['crowbar', 'golf'], special: 'lunge', enrage: 0.5, wSkill: 1.3,
      look: { skin: 0xbf8a5e, shirt: 0x7a5a2a, pants: 0x2a1c14, shoes: 0x1a120c, hair: 0x9a9a92, eye: 0x3a2a1a, body: 'athletic', height: 1.06, hairStyle: 'short', top: 'jacket', bottom: 'shorts', shoeStyle: 'canvas', belt: true, beard: true }, acc: 'laurel', desc: 'Nine hundred fights. He has seen your opening before.' },
    { name: 'THE KOTELTANCOS', title: 'YOUR DAD · ROPE DANCER', style: 'TURTLE-SHELL DAD', tag: 'GREEN LIGHTSABER · BIG TURTLES · TIGHTROPE', hp: MINI_P1_HP, dmg: 11, spd: 2.5, hold: 2.5, cdMin: 0.78, cdMax: 1.3, combo: 2, heavy: 0.28, kick: 0, block: 0.45, dodge: 0.35, counter: 0.3, react: 0.16, guard: 4, poise: 0.45, wantW: 0, wPrefs: [], weapons: ['bat', 'katana'], special: 'mini', enrage: 0,
      look: { skin: 0xf0b88a, shirt: 0xb22a24, pants: 0x2f4f8a, shoes: 0x3a2a20, hair: 0x5a3a22, eye: 0x3a2a1a, body: 'heavy', build: 1.12, height: 0.98, hairStyle: 'quiff', top: 'tee', bottom: 'jeans', shoeStyle: 'sneakers', belt: true, faceShape: 'square', browStyle: 'thick', expression: 'smile', facialHair: 'goatee', glasses: true, glassesStyle: 'square' }, acc: 'dad', desc: 'Your dad. He lost everything at the casino and they made him fight here. Awkward.' }
  ];

  /* ================================================================================================================
     0. SMALL UTILS (no per-frame allocations)
     ================================================================================================================ */
  const lerp = (a, b, t) => a + (b - a) * t;
  const sm = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
  const eOut = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return 1 - (1 - t) * (1 - t) * (1 - t); };
  const eIn = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * t; };
  const eBack = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const rmix = (a, b, k) => a + (b - a) * k;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pickOne = (arr) => arr[(Math.random() * arr.length) | 0];
  const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > PI) d -= TAU; else if (d < -PI) d += TAU; return d; };
  const dist2 = (ax, az, bx, bz) => { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; };
  const maxHp = () => { try { return (typeof maxHpVal === 'function') ? Math.max(100, +maxHpVal() || 300) : 300; } catch (e) { return 300; } };
  function setText(el, s) { if (el && el._t !== s) { el._t = s; el.textContent = s; } }
  function setHTML(el, s) { if (el && el._h !== s) { el._h = s; el.innerHTML = s; } }
  function setStyle(el, prop, val) { const k = '_s_' + prop; if (el && el[k] !== val) { el[k] = val; el.style[prop] = val; } }
  function retrigger(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  // keep every procedural/fighter mesh immune to bounding-sphere culling (fixes random opponent / boss disappear-reappear flicker)
  function gladNoCull(root) {
    if (!root) return root;
    try { root.traverse(function (o) { if (o.isMesh || o.isSprite || o.isPoints || o.isInstancedMesh) { o.frustumCulled = false; if (o.isMesh) o.castShadow = false; } }); } catch (e) { }
    return root;
  }
  function antivirusActive() {
    try { if (typeof W.__antivirusMode === 'function' && W.__antivirusMode()) return true; } catch (e) { }
    try { if (typeof W.__endingMode === 'function' && W.__endingMode() === 'antivirus') return true; } catch (e) { }
    return false;
  }
  const V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const _v1 = V3(), _v2 = V3(), _v3 = V3(), _v4 = V3(), _v5 = V3();
  const _q1 = new THREE.Quaternion(), _eu1 = new THREE.Euler(), _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
  const _col1 = new THREE.Color();
  const _AX = new THREE.Vector3(1, 0, 0), _AY = new THREE.Vector3(0, 1, 0), _AZ = new THREE.Vector3(0, 0, 1);

  /* ================================================================================================================
     1. DOM + CSS (everything prefixed glad-/gs-/ls- to avoid collisions; re-theme overrides included)
     ================================================================================================================ */
  try {
    const st = document.createElement('style'); st.id = 'glad-style';
    st.textContent = `
#glad-root{position:fixed;inset:0;pointer-events:none;z-index:70;font-family:"Segoe UI",Arial,sans-serif;color:#fff;display:none}
#glad-root.on{display:block}
#glad-root button{font-family:inherit;cursor:pointer}
#glad-fade{position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:86;will-change:opacity}
#glad-flash{position:fixed;inset:0;opacity:0;pointer-events:none;z-index:85;will-change:opacity;background:radial-gradient(ellipse at 50% 50%,#fff 0%,#fff7e6 45%,#ffd9a0 100%)}
#glad-vig{position:fixed;inset:0;pointer-events:none;z-index:72;opacity:0;background:radial-gradient(ellipse at 50% 50%,rgba(120,0,0,0) 46%,rgba(160,10,6,.62) 100%);will-change:opacity}
#glad-haki{position:fixed;inset:0;pointer-events:none;z-index:71;opacity:0;background:radial-gradient(ellipse at 50% 46%,rgba(46,18,90,0) 24%,rgba(40,10,82,.42) 58%,rgba(10,2,24,.94) 100%),repeating-linear-gradient(115deg,rgba(255,255,255,.05) 0 2px,rgba(0,0,0,0) 2px 7px);will-change:opacity}
#glad-letter{position:fixed;inset:0;pointer-events:none;z-index:74;opacity:0;visibility:hidden;transition:opacity .45s ease,visibility .45s ease}
#glad-letter .gl-bar{position:absolute;left:0;right:0;height:10vh;background:#000;transition:transform .6s cubic-bezier(.2,.8,.2,1);box-shadow:0 0 24px rgba(0,0,0,.6)}
#glad-letter .gl-bar.t{top:0;transform:translateY(-102%)}#glad-letter .gl-bar.b{bottom:0;transform:translateY(102%)}
#glad-letter.on{opacity:1;visibility:visible}#glad-letter.on .gl-bar.t,#glad-letter.on .gl-bar.b{transform:translateY(0)}
#glad-cap{position:absolute;left:50%;bottom:calc(11.5vh + 16px);transform:translate(-50%,8px);width:min(92vw,1080px);text-align:center;opacity:0;transition:opacity .28s ease,transform .28s ease;pointer-events:none}
#glad-cap.on{opacity:1;transform:translate(-50%,0)}
#glad-cap .gc-who{display:block;font:900 clamp(10px,1.15vw,14px)/1 "Segoe UI",Arial,sans-serif;letter-spacing:.34em;color:#ffd76a;margin-bottom:7px;text-shadow:0 2px 6px #000}
#glad-cap .gc-txt{display:inline-block;font:italic 700 clamp(15px,2.05vw,27px)/1.32 Georgia,"Times New Roman",serif;letter-spacing:.035em;color:#fff7e6;text-shadow:0 0 18px rgba(0,0,0,.95),0 2px 4px #000,0 0 30px rgba(255,170,60,.35);padding:4px 16px;background:linear-gradient(90deg,transparent,rgba(8,4,2,.55) 14%,rgba(8,4,2,.55) 86%,transparent)}
#glad-skip{position:absolute;right:18px;top:calc(10vh + 12px);pointer-events:auto;display:none;padding:8px 16px;border-radius:999px;border:1.5px solid rgba(255,215,106,.7);background:rgba(12,7,2,.72);color:#ffe6a8;font:800 11px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.2em;text-transform:uppercase;box-shadow:0 4px 14px rgba(0,0,0,.5);transition:transform .12s,background .12s}
#glad-skip:hover{background:rgba(60,36,8,.9);transform:translateY(-1px)}
#glad-skip.on{display:block}
/* ---------- combat HUD ---------- */
#glad-hud{position:fixed;left:50%;top:14px;transform:translateX(-50%);width:min(92vw,760px);pointer-events:none;opacity:0;transition:opacity .35s ease;z-index:76}
#glad-hud.on{opacity:1}
#glad-hud .gh-top{display:flex;align-items:center;justify-content:center;gap:10px;margin-bottom:7px}
#glad-hud .gh-round{padding:5px 14px;border-radius:999px;background:linear-gradient(180deg,rgba(30,16,6,.86),rgba(10,5,2,.9));border:1px solid rgba(255,205,110,.55);font:900 11px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.24em;color:#ffe2a0;text-transform:uppercase;box-shadow:0 4px 14px rgba(0,0,0,.5)}
#glad-hud .gh-arrow{font:900 12px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.2em;color:#ffd76a;opacity:.85}
#glad-hud .gh-name{margin-bottom:6px;text-align:center;font:900 12px/1.2 Georgia,"Times New Roman",serif;letter-spacing:.26em;color:#fff3dc;text-transform:uppercase;text-shadow:0 2px 8px #000,0 0 18px rgba(255,150,60,.45)}
#glad-hud .gh-name small{font:800 10px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.22em;color:#ffcf7a;margin-left:8px}
#glad-hud .gh-boss{position:relative;height:15px;border-radius:4px;background:linear-gradient(180deg,rgba(20,10,4,.92),rgba(8,4,2,.95));border:1.5px solid rgba(255,210,120,.72);box-shadow:0 0 0 1px rgba(0,0,0,.7),0 6px 18px rgba(0,0,0,.55),inset 0 2px 6px rgba(0,0,0,.8);overflow:hidden}
#glad-hud .gh-boss i{position:absolute;left:0;top:0;bottom:0;width:100%;background:linear-gradient(90deg,#b3161c 0%,#e83a26 45%,#ff8c3a 100%);box-shadow:0 0 14px rgba(255,110,50,.7);transition:width .12s linear}
#glad-hud .gh-boss::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0,transparent calc(10% - 1px),rgba(0,0,0,.34) calc(10% - 1px),rgba(0,0,0,.34) 10%);pointer-events:none}
#glad-hud.bull .gh-boss i{background:linear-gradient(90deg,#6a4a1c 0%,#c98a2a 45%,#ffd05a 100%);box-shadow:0 0 14px rgba(255,200,90,.65)}
#glad-hud .gh-sub{display:flex;justify-content:center;gap:8px;margin-top:6px;min-height:20px;flex-wrap:wrap}
#glad-hud .gh-pip{padding:3px 9px;border-radius:999px;font:800 9.5px/1.2 "Segoe UI",Arial,sans-serif;letter-spacing:.16em;text-transform:uppercase;background:rgba(10,6,3,.78);border:1px solid rgba(255,190,90,.4);color:#ffe1a6}
#glad-hud .gh-pip.hot{background:linear-gradient(180deg,#ffd76a,#e0842a);color:#2a1000;border-color:#fff3c0;box-shadow:0 0 14px rgba(255,180,60,.6)}
#glad-hud .gh-pip.foe{display:none}
#glad-hud.foe .gh-pip.foe{display:inline-block}
#glad-hud .gh-pip .fill{display:inline-block;height:5px;width:56px;vertical-align:middle;margin-left:6px;border-radius:3px;background:rgba(255,255,255,.16);overflow:hidden;position:relative}
#glad-hud .gh-pip .fill b{position:absolute;left:0;top:0;bottom:0;background:#ffd05a;width:100%}
#glad-bleed{display:none;position:fixed;left:50%;top:calc(14px + 92px);transform:translateX(-50%);z-index:78;pointer-events:none;align-items:center;gap:9px;padding:6px 14px 6px 10px;border-radius:999px;background:linear-gradient(180deg,rgba(60,4,8,.92),rgba(24,2,4,.94));border:1.5px solid #ff5a6a;box-shadow:0 0 22px rgba(255,40,60,.55),0 6px 16px rgba(0,0,0,.6);animation:glPulse .7s ease-in-out infinite alternate}
#glad-bleed.on{display:flex}
@keyframes glPulse{0%{box-shadow:0 0 12px rgba(255,40,60,.4),0 6px 16px rgba(0,0,0,.6)}100%{box-shadow:0 0 28px rgba(255,50,70,.9),0 6px 16px rgba(0,0,0,.6)}}
#glad-bleed .gb-drop{width:11px;height:14px;border-radius:50% 50% 50% 50% / 62% 62% 38% 38%;background:radial-gradient(circle at 36% 30%,#ffb0b6,#e0182e 55%,#7a0612);box-shadow:0 0 8px #ff2a40}
#glad-bleed b{font:900 11px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.2em;color:#ffd7da;text-transform:uppercase}
#glad-bleed span{font:800 10px/1 Consolas,"Segoe UI",monospace;letter-spacing:.08em;color:#ff9aa6;min-width:38px;text-align:right}
#glad-php{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);width:min(42vw,360px);z-index:76;pointer-events:none;opacity:0;transition:opacity .35s ease}
#glad-php.on{opacity:1}
#glad-php .gp-row{display:flex;align-items:center;justify-content:space-between;margin-bottom:4px;font:900 10px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.24em;text-transform:uppercase;color:#ffe2b0;text-shadow:0 2px 6px #000}
#glad-php .gp-row b{font:900 13px/1 Consolas,monospace;letter-spacing:.02em;color:#fff}
#glad-php .gp-bar{position:relative;height:12px;border-radius:3px;background:rgba(8,4,2,.86);border:1.5px solid rgba(255,220,160,.7);box-shadow:0 0 0 1px rgba(0,0,0,.7),0 6px 16px rgba(0,0,0,.55);overflow:hidden}
#glad-php .gp-bar i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#2f8a52,#6fe08a);transition:width .12s linear}
#glad-php.low .gp-bar i{background:linear-gradient(90deg,#a81a1a,#ff5a3a)}
#glad-php .gp-bar::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0,transparent calc(25% - 1px),rgba(0,0,0,.42) calc(25% - 1px),rgba(0,0,0,.42) 25%)}
/* ---------- round card / banners / countdown ---------- */
#glad-center{position:fixed;left:0;right:0;top:20vh;display:flex;flex-direction:column;align-items:center;pointer-events:none;z-index:77}
#glad-card{position:relative;text-align:center;padding:16px 38px 14px;opacity:0;transform:scale(.92);transition:opacity .3s ease,transform .35s cubic-bezier(.2,1.3,.3,1);background:linear-gradient(90deg,transparent,rgba(8,4,2,.78) 12%,rgba(8,4,2,.78) 88%,transparent)}
#glad-card.on{opacity:1;transform:scale(1)}
#glad-card .gk{font:900 clamp(11px,1.3vw,15px)/1 "Segoe UI",Arial,sans-serif;letter-spacing:.42em;color:#ffd76a;text-transform:uppercase;margin-bottom:8px;text-shadow:0 2px 8px #000}
#glad-card .gn{font:900 clamp(34px,6vw,74px)/0.95 Georgia,"Times New Roman",serif;letter-spacing:.06em;color:#fff4dc;text-shadow:0 0 34px rgba(255,150,50,.55),0 4px 0 rgba(30,10,0,.9),0 8px 24px #000}
#glad-card .gt{margin-top:8px;font:italic 700 clamp(14px,1.8vw,23px)/1.2 Georgia,"Times New Roman",serif;letter-spacing:.1em;color:#ffcf7a;text-shadow:0 2px 8px #000}
#glad-card .gs{margin-top:8px;font:800 clamp(9.5px,1vw,12px)/1.3 "Segoe UI",Arial,sans-serif;letter-spacing:.28em;text-transform:uppercase;color:#d9c4a0;opacity:.9}
#glad-card::before,#glad-card::after{content:"";position:absolute;left:18%;right:18%;height:1px;background:linear-gradient(90deg,transparent,#ffd76a,transparent);opacity:.8}
#glad-card::before{top:0}#glad-card::after{bottom:0}
#glad-count{margin-top:16px;font:900 clamp(64px,12vw,150px)/0.9 Georgia,"Times New Roman",serif;letter-spacing:.04em;color:#fff6e0;text-shadow:0 0 40px rgba(255,150,50,.7),0 6px 0 rgba(40,14,0,.92),0 14px 40px rgba(0,0,0,.8);opacity:0;transform:scale(1.6)}
#glad-count.pop{animation:glNum .62s cubic-bezier(.16,1.3,.3,1) both}
#glad-count.go{color:#ffd05a;text-shadow:0 0 60px rgba(255,170,40,.95),0 6px 0 rgba(90,20,0,.95),0 14px 44px rgba(0,0,0,.85)}
@keyframes glNum{0%{opacity:0;transform:scale(2.1)}18%{opacity:1;transform:scale(1)}72%{opacity:1;transform:scale(1)}100%{opacity:0;transform:scale(.82)}}
#glad-banner{position:fixed;left:50%;top:34vh;transform:translate(-50%,-50%);text-align:center;pointer-events:none;z-index:79;opacity:0}
#glad-banner.on{opacity:1}
#glad-banner .gb-main{font:900 clamp(30px,5.4vw,66px)/1 Georgia,"Times New Roman",serif;letter-spacing:.08em;color:#fff3d6;text-shadow:0 0 36px rgba(255,150,50,.6),0 4px 0 rgba(40,14,0,.9),0 10px 30px #000}
#glad-banner .gb-sub{margin-top:10px;font:800 clamp(10px,1.2vw,14px)/1.3 "Segoe UI",Arial,sans-serif;letter-spacing:.3em;text-transform:uppercase;color:#ffd76a;text-shadow:0 2px 8px #000}
#glad-banner.pop{animation:glBanner 1.9s cubic-bezier(.2,.9,.25,1) both}
@keyframes glBanner{0%{opacity:0;transform:translate(-50%,-50%) scale(.66)}12%{opacity:1;transform:translate(-50%,-50%) scale(1.06)}22%{transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(1.03)}}
/* ---------- knockout props (BONK + stars) ---------- */
#glad-bonk{position:fixed;left:50%;top:44%;transform:translate(-50%,-50%) rotate(-9deg) scale(.2);font:900 clamp(72px,15vw,190px)/1 Georgia,"Times New Roman",serif;letter-spacing:.02em;color:#ffe14a;-webkit-text-stroke:clamp(4px,.8vw,10px) #2a0d00;text-shadow:0 8px 0 #7a1f00,0 16px 34px rgba(0,0,0,.7),0 0 60px rgba(255,190,60,.75);opacity:0;z-index:84;pointer-events:none}
#glad-bonk.pop{animation:glBonk 1.05s cubic-bezier(.2,1.5,.3,1) both}
@keyframes glBonk{0%{opacity:0;transform:translate(-50%,-50%) rotate(-18deg) scale(.3)}14%{opacity:1;transform:translate(-50%,-50%) rotate(-7deg) scale(1.22)}26%{transform:translate(-50%,-50%) rotate(-9deg) scale(1)}74%{opacity:1;transform:translate(-50%,-50%) rotate(-9deg) scale(1.02)}100%{opacity:0;transform:translate(-50%,-50%) rotate(-4deg) scale(1.12)}}
#glad-stars{position:fixed;inset:0;pointer-events:none;z-index:83;opacity:0;transition:opacity .3s ease}
#glad-stars.on{opacity:1}
#glad-stars .gst{position:absolute;left:50%;top:46%;width:34px;height:34px;margin:-17px 0 0 -17px;background:#ffe14a;clip-path:polygon(50% 0%,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%);filter:drop-shadow(0 0 8px rgba(255,225,74,.9));will-change:transform}
#glad-later{position:fixed;left:50%;top:47%;transform:translate(-50%,-50%);text-align:center;z-index:84;opacity:0;pointer-events:none}
#glad-later .glt1{font:900 clamp(18px,2.6vw,34px)/1.2 Georgia,"Times New Roman",serif;letter-spacing:.34em;color:#ffe2a8;text-shadow:0 0 26px rgba(255,170,60,.45)}
#glad-later .glt2{margin-top:12px;font:italic 700 clamp(12px,1.4vw,17px)/1.3 Georgia,serif;letter-spacing:.14em;color:#c9b48c;opacity:.85}
/* ---------- defeat overlay ---------- */
#glad-defeat{position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:82;background:radial-gradient(ellipse at 50% 45%,rgba(40,4,4,.62) 0%,rgba(6,2,2,.9) 78%);pointer-events:auto;padding:16px}
#glad-defeat.on{display:flex;animation:glFadeIn .45s ease both}
@keyframes glFadeIn{0%{opacity:0}100%{opacity:1}}
#glad-defeat .gd-card{width:min(94vw,560px);text-align:center;padding:28px 26px 24px;border-radius:8px;background:linear-gradient(180deg,rgba(38,10,8,.96),rgba(14,4,4,.97));border:1.5px solid rgba(255,170,110,.55);box-shadow:0 0 0 1px rgba(0,0,0,.7),0 24px 70px rgba(0,0,0,.8),inset 0 1px 0 rgba(255,220,180,.12);animation:glCardIn .5s cubic-bezier(.2,1.2,.3,1) both}
@keyframes glCardIn{0%{opacity:0;transform:translateY(18px) scale(.94)}100%{opacity:1;transform:none}}
#glad-defeat .gd-k{font:900 11px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.42em;color:#ff9a7a;text-transform:uppercase;margin-bottom:10px}
#glad-defeat .gd-t{font:900 clamp(36px,6.4vw,62px)/0.98 Georgia,"Times New Roman",serif;letter-spacing:.06em;color:#ffe9d2;text-shadow:0 0 30px rgba(255,90,40,.55),0 4px 0 rgba(40,8,0,.9)}
#glad-defeat .gd-s{margin-top:10px;font:italic 700 clamp(13px,1.6vw,17px)/1.4 Georgia,serif;color:#e8c7a8;opacity:.95}
#glad-defeat .gd-btns{margin-top:20px;display:flex;flex-direction:column;gap:9px}
#glad-defeat button{appearance:none;padding:12px 18px;border-radius:6px;font:900 12px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.2em;text-transform:uppercase;border:1.5px solid rgba(255,210,130,.6);transition:transform .1s,filter .12s,background .12s}
#glad-defeat button:hover{transform:translateY(-1px);filter:brightness(1.08)}
#glad-defeat button.primary{background:linear-gradient(180deg,#ffe08a,#e08a2a);color:#2a1000;border-color:#fff3c0;box-shadow:0 4px 0 #6a3608,0 10px 24px rgba(0,0,0,.5)}
#glad-defeat button.alt{background:rgba(255,220,170,.08);color:#ffe7c2}
#glad-defeat button.ghost{background:transparent;color:#d8b898;border-color:rgba(255,200,150,.32);font-size:10.5px}
/* ---------- victory / reward ---------- */
#glad-victory{position:fixed;inset:0;display:none;align-items:center;justify-content:center;z-index:80;pointer-events:none}
#glad-victory.on{display:flex}
#glad-victory .gv-card{text-align:center;padding:26px 34px 24px;opacity:0;transform:translateY(20px) scale(.94);transition:opacity .5s ease,transform .6s cubic-bezier(.2,1.2,.3,1);background:radial-gradient(ellipse at 50% 40%,rgba(20,10,4,.72) 0%,rgba(8,4,2,.4) 62%,transparent 78%);border-radius:14px}
#glad-victory.on .gv-card{opacity:1;transform:none}
#glad-victory .gv-trophy{width:92px;height:92px;margin:0 auto 12px;position:relative;filter:drop-shadow(0 8px 18px rgba(0,0,0,.6)) drop-shadow(0 0 22px rgba(255,60,60,.55))}
#glad-victory .gv-trophy .cup{position:absolute;left:50%;top:6px;width:56px;height:46px;margin-left:-28px;background:linear-gradient(100deg,#ff5a5a 0%,#e2242e 42%,#8f0c16 100%);border-radius:4px 4px 22px 22px / 4px 4px 30px 30px;border:2px solid #ffd76a;box-sizing:border-box}
#glad-victory .gv-trophy .cup::before,#glad-victory .gv-trophy .cup::after{content:"";position:absolute;top:6px;width:18px;height:22px;border:4px solid #ffd76a;border-radius:50%;box-sizing:border-box}
#glad-victory .gv-trophy .cup::before{left:-16px;border-right-color:transparent}
#glad-victory .gv-trophy .cup::after{right:-16px;border-left-color:transparent}
#glad-victory .gv-trophy .stem{position:absolute;left:50%;top:50px;width:10px;height:18px;margin-left:-5px;background:linear-gradient(90deg,#ffe08a,#d99a2a)}
#glad-victory .gv-trophy .base{position:absolute;left:50%;top:67px;width:46px;height:14px;margin-left:-23px;border-radius:3px;background:linear-gradient(180deg,#ffe08a,#b97a1c);box-shadow:0 3px 0 #5a3408}
#glad-victory .gv-k{font:900 11px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.42em;color:#ffd76a;text-transform:uppercase;margin-bottom:8px}
#glad-victory .gv-t{font:900 clamp(34px,6.2vw,68px)/0.96 Georgia,"Times New Roman",serif;letter-spacing:.06em;color:#fff3dc;text-shadow:0 0 36px rgba(255,150,50,.6),0 4px 0 rgba(40,14,0,.9),0 10px 30px #000}
#glad-victory .gv-s{margin-top:10px;font:italic 700 clamp(13px,1.6vw,19px)/1.4 Georgia,serif;color:#ffd9a8;text-shadow:0 2px 8px #000}
#glad-victory .gv-hint{margin-top:18px;font:800 10px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.3em;text-transform:uppercase;color:#e8d2b0;opacity:0;transition:opacity .4s ease}
#glad-victory .gv-hint.on{opacity:.9;animation:glBlink 1.4s ease-in-out infinite alternate}
@keyframes glBlink{0%{opacity:.45}100%{opacity:1}}
/* ---------- floating damage numbers ---------- */
#glad-dmg{position:fixed;inset:0;pointer-events:none;z-index:78;overflow:hidden}
#glad-dmg .gdn{position:absolute;left:0;top:0;font:900 22px/1 Georgia,"Times New Roman",serif;color:#fff;text-shadow:0 2px 0 rgba(0,0,0,.85),0 0 12px rgba(0,0,0,.7);opacity:0;will-change:transform,opacity;white-space:nowrap}
#glad-dmg .gdn.crit{color:#ffe14a;font-size:30px}
#glad-dmg .gdn.hurt{color:#ff5a4a;font-size:24px}
#glad-dmg .gdn.info{font:900 15px/1 "Segoe UI",Arial,sans-serif;letter-spacing:.14em;color:#ffe2a0}
/* ---------- hide the house HUD during story cinematics ---------- */
body.glad-cine-on #hint,body.glad-cine-on #crosshair,body.glad-cine-on #fight,body.glad-cine-on #prompt,body.glad-cine-on #interact-btn,body.glad-cine-on #minimap,body.glad-cine-on #toast,body.glad-cine-on #radial-menu,body.glad-cine-on #mobile,body.glad-cine-on #emote-btn,body.glad-cine-on #hpbars,body.glad-cine-on #banner,body.glad-cine-on #finishbar,body.glad-cine-on #selfcard,body.glad-cine-on #cas-wallet,body.glad-cine-on #jz-hud,body.glad-cine-on #boss-hud,body.glad-cine-on #d4-hud,body.glad-cine-on #peta-hud,body.glad-cine-on #sbx-menu,body.glad-cine-on #prog,body.glad-cine-on #buffrow,body.glad-cine-on #drug-hud,body.glad-cine-on #jz-scared{opacity:0 !important;pointer-events:none !important}
body.glad-active #minimap,body.glad-active #hint,body.glad-active #interact-btn,body.glad-active #cas-wallet,body.glad-active #jz-scared,body.glad-active #sbx-menu,body.glad-active #prog,body.glad-active #emote-btn,body.glad-active #buffrow,body.glad-active #drug-hud,body.glad-active #skill-tree-btn{opacity:0 !important;pointer-events:none !important}
body.glad-active #hint{display:none}
body.mobile #glad-hud{top:calc(10px + env(safe-area-inset-top,0px))}
body.mobile #glad-php{bottom:calc(96px + env(safe-area-inset-bottom,0px));width:min(74vw,420px)}
body.mobile #glad-bleed{top:calc(138px + env(safe-area-inset-top,0px))}
/* ---------- REALITY.ENGINE (re-theme) overrides: keep the arena UI monochrome + readable ---------- */
body.re-theme #glad-card,body.re-theme #glad-defeat .gd-card,body.re-theme #glad-victory .gv-card,body.re-theme #glad-hud .gh-boss,body.re-theme #glad-hud .gh-round,body.re-theme #glad-hud .gh-pip,body.re-theme #glad-bleed,body.re-theme #glad-php .gp-bar,body.re-theme #glad-skip{background:#000 !important;border:1px solid #fff !important;border-radius:0 !important;box-shadow:none !important;text-shadow:none !important}
body.re-theme #glad-card::before,body.re-theme #glad-card::after,body.re-theme #glad-victory .gv-trophy .cup,body.re-theme #glad-victory .gv-trophy .cup::before,body.re-theme #glad-victory .gv-trophy .cup::after,body.re-theme #glad-victory .gv-trophy .stem,body.re-theme #glad-victory .gv-trophy .base,body.re-theme #glad-bleed .gb-drop{background:#000 !important;border-color:#fff !important;box-shadow:none !important;filter:none !important}
body.re-theme #glad-hud .gh-boss i,body.re-theme #glad-php .gp-bar i,body.re-theme #glad-hud .gh-pip .fill b{background:#fff !important;box-shadow:none !important}
body.re-theme #glad-hud .gh-pip.hot,body.re-theme #glad-defeat button.primary{background:#fff !important;color:#000 !important;border-color:#fff !important;box-shadow:none !important}
body.re-theme #glad-hud .gh-name,body.re-theme #glad-hud .gh-round,body.re-theme #glad-hud .gh-arrow,body.re-theme #glad-hud .gh-pip,body.re-theme #glad-hud .gh-name small,body.re-theme #glad-card .gk,body.re-theme #glad-card .gn,body.re-theme #glad-card .gt,body.re-theme #glad-card .gs,body.re-theme #glad-count,body.re-theme #glad-banner .gb-main,body.re-theme #glad-banner .gb-sub,body.re-theme #glad-cap .gc-who,body.re-theme #glad-cap .gc-txt,body.re-theme #glad-victory .gv-k,body.re-theme #glad-victory .gv-t,body.re-theme #glad-victory .gv-s,body.re-theme #glad-victory .gv-hint,body.re-theme #glad-defeat .gd-k,body.re-theme #glad-defeat .gd-t,body.re-theme #glad-defeat .gd-s,body.re-theme #glad-php .gp-row,body.re-theme #glad-php .gp-row b,body.re-theme #glad-bleed b,body.re-theme #glad-bleed span,body.re-theme #glad-later .glt1,body.re-theme #glad-later .glt2,body.re-theme #glad-skip{color:#fff !important;text-shadow:none !important;-webkit-text-stroke:0 !important;font-family:Consolas,"Courier New",monospace !important}
body.re-theme #glad-cap .gc-txt{background:#000 !important}
body.re-theme #glad-count.go,body.re-theme #glad-banner .gb-main{color:#fff !important}
body.re-theme #glad-defeat{background:rgba(0,0,0,.86) !important}
body.re-theme #glad-defeat button.alt,body.re-theme #glad-defeat button.ghost{background:#000 !important;color:#fff !important;border:1px solid #fff !important}
body.re-theme #glad-dmg .gdn,body.re-theme #glad-dmg .gdn.crit,body.re-theme #glad-dmg .gdn.info{color:#fff !important;text-shadow:none !important;font-family:Consolas,monospace !important}
body.re-theme #glad-dmg .gdn.hurt{color:#fff !important}
`;
    (document.head || document.documentElement).appendChild(st);
  } catch (e) { }

  const ROOT = document.createElement('div'); ROOT.id = 'glad-root';
  ROOT.innerHTML =
    '<div id="glad-vig"></div><div id="glad-haki"></div>' +
    '<div id="glad-letter"><div class="gl-bar t"></div><div class="gl-bar b"></div>' +
    '<div id="glad-cap"><span class="gc-who"></span><span class="gc-txt"></span></div>' +
    '<button id="glad-skip" type="button">SKIP ▸</button></div>' +
    '<div id="glad-hud">' +
    '<div class="gh-top"><span class="gh-round" id="glad-round">ROUND 1 / ' + ROUNDS.length + '</span><span class="gh-arrow" id="glad-arrow"></span></div>' +
    '<div class="gh-name"><span id="glad-name">OPPONENT</span><small id="glad-sub">THE ROOKIE</small></div>' +
    '<div class="gh-boss"><i id="glad-bossbar"></i></div>' +
    '<div class="gh-sub"><span class="gh-pip" id="glad-phase" style="display:none">PHASE 1 / 3</span><span class="gh-pip" id="glad-pip-axe" style="display:none">AXES 3</span><span class="gh-pip foe" id="glad-foe-pip" style="display:none">ENRAGED</span></div>' +
    '</div>' +
    '<div id="glad-bleed"><span class="gb-drop"></span><b>BLEEDING</b><span id="glad-bleed-t">5.0s</span></div>' +
    '<div id="glad-php"><div class="gp-row"><span>YOUR VITALITY</span><b id="glad-php-num">300 / 300</b></div><div class="gp-bar"><i id="glad-php-bar"></i></div></div>' +
    '<div id="glad-center"><div id="glad-card"><div class="gk" id="glad-card-k">ROUND 1 / ' + ROUNDS.length + '</div><div class="gn" id="glad-card-n">NAME</div><div class="gt" id="glad-card-t">TITLE</div><div class="gs" id="glad-card-s">STYLE</div></div><div id="glad-count"></div></div>' +
    '<div id="glad-banner"><div class="gb-main" id="glad-banner-m"></div><div class="gb-sub" id="glad-banner-s"></div></div>' +
    '<div id="glad-bonk">BONK!</div>' +
    '<div id="glad-stars"><i class="gst"></i><i class="gst"></i><i class="gst"></i><i class="gst"></i><i class="gst"></i><i class="gst"></i></div>' +
    '<div id="glad-later"><div class="glt1" id="glad-later-1">SOMEWHERE BENEATH THE CITY...</div><div class="glt2" id="glad-later-2">the sand smells of old blood and fresh money</div></div>' +
    '<div id="glad-victory"><div class="gv-card"><div class="gv-trophy"><i class="cup"></i><i class="stem"></i><i class="base"></i></div><div class="gv-k">GLADIATOR TRIAL COMPLETE</div><div class="gv-t">CHAMPION OF THE LUDUS</div><div class="gv-s">RED GLADIATOR TROPHY PLACED ON YOUR ROOM DESK</div><div class="gv-hint" id="glad-vic-hint">CLICK / SPACE — RETURN TO THE ROOM</div></div></div>' +
    '<div id="glad-defeat"><div class="gd-card"><div class="gd-k" id="glad-defeat-k">THE CROWD DEMANDS MORE</div><div class="gd-t" id="glad-defeat-t">YOU HAVE FALLEN</div><div class="gd-s" id="glad-defeat-s"></div><div class="gd-btns" id="glad-defeat-btns"></div></div></div>' +
    '<div id="glad-dmg"></div>' +
    '<div id="glad-flash"></div><div id="glad-fade"></div>';
  document.body.appendChild(ROOT);

  const NORMAL_ENV = (typeof scene !== 'undefined' && scene) ? { bg: scene.background, fog: scene.fog, far: camera.far } : null;
  const UI = {
    root: ROOT, hud: $c('glad-hud'), round: $c('glad-round'), arrow: $c('glad-arrow'), name: $c('glad-name'), sub: $c('glad-sub'),
    bossbar: $c('glad-bossbar'), phase: $c('glad-phase'), pipAxe: $c('glad-pip-axe'), pipFoe: $c('glad-foe-pip'),
    bleed: $c('glad-bleed'), bleedT: $c('glad-bleed-t'), php: $c('glad-php'), phpNum: $c('glad-php-num'), phpBar: $c('glad-php-bar'),
    card: $c('glad-card'), cardK: $c('glad-card-k'), cardN: $c('glad-card-n'), cardT: $c('glad-card-t'), cardS: $c('glad-card-s'),
    count: $c('glad-count'), banner: $c('glad-banner'), bannerM: $c('glad-banner-m'), bannerS: $c('glad-banner-s'),
    bonk: $c('glad-bonk'), stars: $c('glad-stars'), starEls: Array.from(document.querySelectorAll('#glad-stars .gst')),
    later: $c('glad-later'), later1: $c('glad-later-1'), later2: $c('glad-later-2'),
    victory: $c('glad-victory'), vicHint: $c('glad-vic-hint'),
    defeat: $c('glad-defeat'), defeatK: $c('glad-defeat-k'), defeatT: $c('glad-defeat-t'), defeatS: $c('glad-defeat-s'), defeatBtns: $c('glad-defeat-btns'),
    dmg: $c('glad-dmg'), flash: $c('glad-flash'), fade: $c('glad-fade'), vig: $c('glad-vig'), haki: $c('glad-haki'),
    letter: $c('glad-letter'), cap: $c('glad-cap'), capWho: document.querySelector('#glad-cap .gc-who'), capTxt: document.querySelector('#glad-cap .gc-txt'), skip: $c('glad-skip')
  };

  /* ================================================================================================================
     2. STATE
     ================================================================================================================ */
  const GS = {
    active: false, mode: 'idle', modeT: 0, t: 0, round: 0, phase: 0, retryPhase: 1,
    saved: null, wasThird: false, envSaved: null, arenaBuilt: false, arenaReady: false, envOn: false, legacyEnv: false,
    target: null, pickups: [], pickupsSpawned: false, pickupId: 0,
    bleed: { t: 0, dps: 0, acc: 0 },
    shake: 0, blurT: 0, hurtVig: 0,
    excite: 0, crowdLv: 0, crowdDelay: 0,
    cf: 0, cutT: 0, cutKind: '', skipArmed: false,
    lockMove: false, dmgMul: DMG_MUL_OPP, fearT: 0, fearMax: 4.6,
    killCount: 0, roundFightT: 0, roundEndT: 0, roundEndReason: '', defeatT: 0, defeatShown: false,
    bossIntroT: 0, victoryT: 0, victoryDone: false, victoryReturnT: 0, victoryShownCard: false, victoryAwarded: false,
    ambush: null, ambushDone: false, lastAmbushFail: '',
    music: '', crowd: false, debugInfinite: false, debugNoCut: false,
    sx: 0, sy: 0, cineOn: false, fpsT: 0
  };
  function setMode(m) { GS.mode = m; GS.modeT = 0; GS.cf = 0; GS.t = 0; }

  /* ================================================================================================================
     3. PROCEDURAL AUDIO (WebAudio; every call is guarded, missing AudioContext = silent no-op)
     ================================================================================================================ */
  const GA = {
    ctx: null, ready: false, master: null, sfx: null, mus: null, amb: null, noise: null,
    crowd: { src: null, src2: null, gain: null, on: false },
    mu: { on: false, kind: '', timer: 0, nextT: 0, step: 0, bpm: 112, stopTimer: 0 }
  };
  function gaSetup() {
    if (GA.ctx) return GA.ctx;
    let ctx = null;
    try { ctx = (typeof audioCtx === 'function') ? audioCtx() : null; } catch (e) { ctx = null; }
    if (!ctx) return null;
    GA.ctx = ctx;
    try {
      const out = (typeof AUDIO !== 'undefined' && AUDIO.master) ? AUDIO.master : ctx.destination;
      GA.master = ctx.createGain(); GA.master.gain.value = 0.92; GA.master.connect(out);
      GA.sfx = ctx.createGain(); GA.sfx.gain.value = 0.95; GA.sfx.connect(GA.master);
      GA.mus = ctx.createGain(); GA.mus.gain.value = 0.0; GA.mus.connect(GA.master);
      GA.amb = ctx.createGain(); GA.amb.gain.value = 0.85; GA.amb.connect(GA.master);
      GA.ready = true;
    } catch (e) { GA.ready = false; }
    return ctx;
  }
  function gaCtx() {
    let c = null; try { c = gaSetup(); } catch (e) { c = null; }
    if (!c || !GA.ready) return null;
    try { if (c.state === 'suspended') c.resume(); } catch (e) { }
    return c;
  }
  function gaNoiseBuf() {
    const c = GA.ctx; if (!c) return null;
    if (GA.noise) return GA.noise;
    try {
      const len = Math.floor(c.sampleRate * 2.0), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      GA.noise = b;
    } catch (e) { GA.noise = null; }
    return GA.noise;
  }
  // pitched oscillator blip
  function gaBlip(dest, t, type, f0, f1, dur, peak, cut, q) {
    try {
      const c = GA.ctx, o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(15, f0), t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(15, f1), t + dur);
      const a = Math.min(0.03, dur * 0.25);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak), t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      if (cut) {
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cut, t); f.Q.value = q || 0.8;
        o.connect(f); f.connect(g);
      } else o.connect(g);
      g.connect(dest); o.start(t); o.stop(t + dur + 0.06);
    } catch (e) { }
  }
  // filtered noise burst
  function gaNoise(dest, t, dur, peak, ftype, f0, f1, q, attack) {
    try {
      const c = GA.ctx, buf = gaNoiseBuf(); if (!buf) return;
      const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      src.buffer = buf; src.loop = true;
      f.type = ftype || 'bandpass';
      f.frequency.setValueAtTime(Math.max(20, f0), t);
      if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      f.Q.value = q == null ? 1 : q;
      const a = Math.max(0.004, attack == null ? 0.006 : attack);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak), t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(dest);
      src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.08);
    } catch (e) { }
  }
  /* one-shot SFX table */
  function gaPlay(name, vol) {
    const c = gaCtx(); if (!c) return false;
    const t = c.currentTime + 0.012, d = GA.sfx, v = (vol == null ? 1 : +vol) || 1;
    if (!d) return false;
    try {
      switch (name) {
        case 'bonk': // cartoon bat bonk: woody crack + bright ping + falling sine + sub thump
          gaNoise(d, t, 0.07, 0.9 * v, 'bandpass', 1500, 420, 1.3);
          gaBlip(d, t, 'triangle', 1700, 880, 0.22, 0.5 * v);
          gaBlip(d, t, 'sine', 520, 92, 0.42, 1.0 * v);
          gaBlip(d, t + 0.005, 'sine', 78, 36, 0.5, 1.0 * v);
          gaNoise(d, t + 0.02, 0.3, 0.35 * v, 'lowpass', 260, 90, 0.7);
          break;
        case 'thud':
          gaBlip(d, t, 'sine', 96, 34, 0.5, 1.0 * v);
          gaNoise(d, t, 0.22, 0.55 * v, 'lowpass', 240, 70, 0.7);
          break;
        case 'sting': { // low brass cluster + timpani
          const fs = [55, 58.27, 82.41, 110];
          for (let i = 0; i < fs.length; i++) gaBlip(d, t + i * 0.012, 'sawtooth', fs[i], fs[i] * 0.97, 1.7, 0.2 * v, 420, 1.2);
          gaBlip(d, t, 'sine', 70, 40, 0.8, 0.8 * v);
          gaNoise(d, t, 0.5, 0.3 * v, 'lowpass', 500, 120, 0.6);
          break;
        }
        case 'stingShort':
          gaBlip(d, t, 'sawtooth', 82, 66, 0.7, 0.24 * v, 520, 1.1); gaBlip(d, t, 'sawtooth', 110, 98, 0.6, 0.16 * v, 520, 1.1); gaBlip(d, t, 'sine', 70, 44, 0.4, 0.5 * v);
          break;
        case 'whoosh': gaNoise(d, t, 0.2, 0.5 * v, 'bandpass', 520, 2100, 1.4, 0.05); break;
        case 'batWhoosh': gaNoise(d, t, 0.3, 0.75 * v, 'bandpass', 240, 950, 1.1, 0.09); break;
        case 'swing': gaNoise(d, t, 0.16, 0.45 * v, 'bandpass', 700, 2400, 1.2, 0.035); break;
        case 'swingBig': gaNoise(d, t, 0.32, 0.75 * v, 'bandpass', 260, 1300, 1.0, 0.1); gaBlip(d, t, 'sine', 110, 60, 0.3, 0.3 * v); break;
        case 'hit':
          gaNoise(d, t, 0.085, 0.75 * v, 'lowpass', 1100, 320, 0.9);
          gaBlip(d, t, 'sine', 170, 64, 0.14, 0.8 * v);
          gaNoise(d, t + 0.012, 0.05, 0.35 * v, 'bandpass', 2200, 1200, 1.6);
          break;
        case 'hitHeavy':
          gaNoise(d, t, 0.16, 0.95 * v, 'lowpass', 800, 180, 0.8);
          gaBlip(d, t, 'sine', 130, 38, 0.3, 1.0 * v);
          gaBlip(d, t, 'square', 220, 70, 0.09, 0.3 * v, 500);
          break;
        case 'crit':
          gaBlip(d, t, 'triangle', 1900, 2500, 0.12, 0.45 * v); gaBlip(d, t + 0.03, 'sine', 2600, 3300, 0.18, 0.3 * v); gaNoise(d, t, 0.1, 0.5 * v, 'bandpass', 3200, 1600, 2.0);
          break;
        case 'block':
          gaBlip(d, t, 'square', 520, 240, 0.08, 0.34 * v, 900); gaNoise(d, t, 0.07, 0.45 * v, 'bandpass', 1800, 900, 1.6);
          break;
        case 'guardBreak':
          gaNoise(d, t, 0.16, 0.75 * v, 'bandpass', 2400, 500, 1.1); gaBlip(d, t, 'sawtooth', 420, 90, 0.34, 0.5 * v, 1200); gaBlip(d, t + 0.02, 'sine', 90, 44, 0.3, 0.7 * v);
          break;
        case 'bossSwing': gaNoise(d, t, 0.26, 0.85 * v, 'bandpass', 180, 900, 0.9, 0.08); gaBlip(d, t, 'sine', 96, 50, 0.26, 0.45 * v); break;
        case 'bossPunch': // heavy fist impact: meat + sub + debris
          gaNoise(d, t, 0.14, 1.0 * v, 'lowpass', 1400, 260, 0.8);
          gaBlip(d, t, 'sine', 150, 36, 0.38, 1.0 * v);
          gaBlip(d, t, 'triangle', 420, 90, 0.16, 0.4 * v);
          gaNoise(d, t + 0.03, 0.24, 0.4 * v, 'lowpass', 300, 90, 0.7);
          break;
        case 'bossPunchMiss': gaNoise(d, t, 0.22, 0.6 * v, 'bandpass', 200, 1100, 1.0, 0.07); gaBlip(d, t + 0.05, 'sine', 110, 50, 0.24, 0.5 * v); break;
        case 'quake': {
          gaBlip(d, t, 'sine', 62, 24, 1.5, 1.0 * v);
          gaNoise(d, t, 1.5, 0.85 * v, 'lowpass', 130, 42, 0.8, 0.03);
          gaNoise(d, t + 0.04, 0.9, 0.4 * v, 'lowpass', 420, 110, 0.7, 0.02);
          for (let i = 0; i < 6; i++) gaNoise(d, t + 0.08 + i * 0.09 + Math.random() * 0.05, 0.07, 0.22 * v, 'bandpass', 900 + Math.random() * 1400, 500, 1.4);
          break;
        }
        case 'land': gaBlip(d, t, 'sine', 100, 36, 0.4, 0.95 * v); gaNoise(d, t, 0.3, 0.6 * v, 'lowpass', 320, 80, 0.7); break;
        case 'leap': gaNoise(d, t, 0.55, 0.55 * v, 'bandpass', 220, 1500, 1.0, 0.2); gaBlip(d, t, 'sawtooth', 90, 190, 0.5, 0.25 * v, 700); break;
        case 'roar': {
          const c2 = c;
          for (let i = 0; i < 3; i++) {
            try {
              const o = c2.createOscillator(), g = c2.createGain(), f = c2.createBiquadFilter(), lfo = c2.createOscillator(), lg = c2.createGain();
              o.type = 'sawtooth'; o.frequency.setValueAtTime(96 - i * 14, t); o.frequency.exponentialRampToValueAtTime(64 - i * 8, t + 1.0);
              lfo.frequency.value = 22 + i * 3; lg.gain.value = 7; lfo.connect(lg); lg.connect(o.frequency);
              f.type = 'bandpass'; f.frequency.setValueAtTime(430 + i * 190, t); f.frequency.linearRampToValueAtTime(300 + i * 150, t + 1.1); f.Q.value = 1.3;
              g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3 * v, t + 0.06); g.gain.setValueAtTime(0.3 * v, t + 0.72); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
              o.connect(f); f.connect(g); g.connect(d); o.start(t); o.stop(t + 1.25); lfo.start(t); lfo.stop(t + 1.25);
            } catch (e) { }
          }
          gaNoise(d, t, 1.0, 0.3 * v, 'bandpass', 600, 320, 1.0, 0.12);
          break;
        }
        case 'haki': {
          // conqueror's haki blast: sub drop + reverse swell + air crack + faint shimmering dread
          gaBlip(d, t, 'sine', 96, 22, 1.35, 1.0 * v);
          gaNoise(d, t, 1.25, 0.75 * v, 'lowpass', 220, 46, 0.8, 0.05);
          gaNoise(d, t + 0.02, 0.5, 0.5 * v, 'bandpass', 900, 5200, 1.4, 0.08);
          gaBlip(d, t + 0.06, 'sawtooth', 62, 38, 1.0, 0.28 * v, 260);
          for (let i = 0; i < 4; i++) gaBlip(d, t + 0.12 + i * 0.07, 'triangle', 1320 + i * 170, 980 + i * 90, 0.42, 0.05 * v);
          break;
        }
        case 'axeThrow': gaNoise(d, t, 0.26, 0.6 * v, 'bandpass', 1900, 520, 2.2, 0.02); gaBlip(d, t, 'sawtooth', 660, 330, 0.2, 0.16 * v, 1700); break;
        case 'axeSpin': gaNoise(d, t, 0.2, 0.28 * v, 'bandpass', 900, 1500, 3.5, 0.06); break;
        case 'axeStick': gaNoise(d, t, 0.12, 0.7 * v, 'bandpass', 760, 240, 1.4); gaBlip(d, t, 'triangle', 260, 150, 0.14, 0.4 * v); gaBlip(d, t + 0.03, 'square', 1300, 1220, 0.22, 0.12 * v); break;
        case 'axeHit': gaNoise(d, t, 0.16, 0.95 * v, 'lowpass', 1600, 260, 0.9); gaBlip(d, t, 'sine', 170, 46, 0.34, 1.0 * v); gaNoise(d, t + 0.02, 0.18, 0.5 * v, 'bandpass', 2500, 1100, 1.8); break;
        case 'bleed': gaBlip(d, t, 'sine', 74, 48, 0.16, 0.7 * v); gaBlip(d, t + 0.2, 'sine', 68, 44, 0.2, 0.55 * v); break;
        case 'snort': gaNoise(d, t, 0.34, 0.55 * v, 'bandpass', 170, 90, 1.2, 0.05); gaBlip(d, t, 'sawtooth', 68, 52, 0.34, 0.34 * v, 240); break;
        case 'bellow': {
          for (let i = 0; i < 3; i++) {
            try {
              const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain();
              o.type = 'sawtooth'; o.frequency.setValueAtTime(78 - i * 11, t); o.frequency.exponentialRampToValueAtTime(48 - i * 6, t + 1.25);
              lfo.frequency.value = 16 + i * 2; lg.gain.value = 5; lfo.connect(lg); lg.connect(o.frequency);
              f.type = 'lowpass'; f.frequency.setValueAtTime(520, t); f.frequency.exponentialRampToValueAtTime(240, t + 1.2); f.Q.value = 1.4;
              g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.34 * v, t + 0.07); g.gain.setValueAtTime(0.3 * v, t + 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
              o.connect(f); f.connect(g); g.connect(d); o.start(t); o.stop(t + 1.4); lfo.start(t); lfo.stop(t + 1.4);
            } catch (e) { }
          }
          break;
        }
        case 'hoof': gaBlip(d, t, 'sine', 92, 42, 0.12, 0.7 * v); gaNoise(d, t, 0.06, 0.4 * v, 'lowpass', 320, 120, 0.8); break;
        case 'bullCharge':
          gaNoise(d, t, 1.5, 0.55 * v, 'lowpass', 150, 70, 0.8, 0.1);
          for (let i = 0; i < 9; i++) { const tt = t + i * 0.145; gaBlip(d, tt, 'sine', 96, 40, 0.11, 0.6 * v); gaNoise(d, tt, 0.06, 0.35 * v, 'lowpass', 330, 110, 0.8); }
          break;
        case 'bullHit': gaNoise(d, t, 0.34, 1.0 * v, 'lowpass', 1300, 140, 0.8); gaBlip(d, t, 'sine', 128, 28, 0.6, 1.0 * v); gaBlip(d, t, 'square', 180, 48, 0.2, 0.3 * v, 500); gaNoise(d, t + 0.05, 0.5, 0.5 * v, 'lowpass', 300, 70, 0.7); break;
        case 'bullStun': gaNoise(d, t, 0.5, 0.6 * v, 'bandpass', 500, 180, 0.9, 0.06); gaBlip(d, t + 0.1, 'triangle', 620, 180, 0.55, 0.3 * v); gaBlip(d, t + 0.5, 'sine', 92, 40, 0.45, 0.8 * v); break;
        case 'bullDie': gaBlip(d, t, 'sawtooth', 86, 40, 1.5, 0.34 * v, 360); gaBlip(d, t, 'sine', 110, 34, 0.9, 0.9 * v); gaNoise(d, t + 0.5, 0.9, 0.55 * v, 'lowpass', 420, 80, 0.7, 0.03); break;
        case 'mount': gaNoise(d, t, 0.28, 0.5 * v, 'bandpass', 260, 160, 1.1, 0.08); gaBlip(d, t + 0.14, 'sine', 105, 46, 0.3, 0.75 * v); gaNoise(d, t + 0.16, 0.16, 0.3 * v, 'bandpass', 1200, 600, 2.0); break;
        case 'dismount': gaNoise(d, t, 0.26, 0.5 * v, 'bandpass', 500, 1500, 1.2, 0.06); gaBlip(d, t + 0.28, 'sine', 100, 38, 0.34, 0.8 * v); break;
        case 'axePull': gaNoise(d, t, 0.38, 0.6 * v, 'bandpass', 1500, 2600, 3.0, 0.02); gaBlip(d, t + 0.1, 'sawtooth', 520, 880, 0.28, 0.22 * v, 2200); gaNoise(d, t + 0.3, 0.2, 0.55 * v, 'bandpass', 800, 300, 1.2, 0.03); break;
        case 'powerCharge': {
          for (let i = 0; i < 4; i++) gaBlip(d, t, 'sine', 180 + i * 60, 760 + i * 190, 0.78, 0.16 * v);
          gaNoise(d, t, 0.8, 0.42 * v, 'bandpass', 500, 3800, 2.0, 0.4);
          break;
        }
        case 'airCut': {
          gaNoise(d, t, 0.28, 1.0 * v, 'bandpass', 5200, 320, 1.1, 0.012);
          gaBlip(d, t, 'sine', 260, 52, 0.5, 0.9 * v);
          gaBlip(d, t, 'sawtooth', 1400, 240, 0.28, 0.28 * v, 2800);
          gaNoise(d, t + 0.1, 0.5, 0.45 * v, 'lowpass', 900, 140, 0.8);
          break;
        }
        case 'airCutTravel': gaNoise(d, t, 0.75, 0.42 * v, 'bandpass', 2100, 480, 3.2, 0.05); break;
        case 'airCutHit': gaNoise(d, t, 0.26, 1.0 * v, 'bandpass', 3600, 420, 0.9, 0.012); gaBlip(d, t, 'sine', 150, 34, 0.5, 1.0 * v); gaNoise(d, t + 0.04, 0.4, 0.5 * v, 'lowpass', 400, 90, 0.7); break;
        case 'urn': gaNoise(d, t, 0.24, 0.7 * v, 'bandpass', 1900, 700, 1.5, 0.01); gaNoise(d, t + 0.05, 0.3, 0.4 * v, 'bandpass', 1100, 500, 1.2); gaBlip(d, t, 'triangle', 420, 180, 0.16, 0.3 * v); break;
        case 'woodCrack': gaNoise(d, t, 0.16, 0.8 * v, 'bandpass', 1300, 380, 1.3, 0.008); gaBlip(d, t, 'triangle', 300, 150, 0.18, 0.4 * v); break;
        case 'drum': gaBlip(d, t, 'sine', 104, 44, 0.42, 0.95 * v); gaNoise(d, t, 0.16, 0.5 * v, 'lowpass', 420, 110, 0.8); break;
        case 'cymbal': gaNoise(d, t, 0.9, 0.34 * v, 'highpass', 4200, 6200, 0.8, 0.01); break;
        case 'horn': {
          const notes = [[146.8, 0, 0.42], [220, 0.38, 0.42], [293.7, 0.76, 0.95]];
          for (let i = 0; i < notes.length; i++) {
            const n = notes[i];
            gaBlip(d, t + n[1], 'sawtooth', n[0], n[0] * 0.995, n[2], 0.22 * v, 900, 1.2); gaBlip(d, t + n[1], 'sawtooth', n[0] * 1.005, n[0], n[2], 0.16 * v, 900, 1.2);
          }
          break;
        }
        case 'fanfare': {
          const seq = [[293.7, 0, 0.26], [370, 0.24, 0.24], [440, 0.48, 0.24], [587.3, 0.72, 0.9], [440, 1.0, 0.24], [587.3, 1.24, 1.1]];
          for (let i = 0; i < seq.length; i++) { const n = seq[i]; gaBlip(d, t + n[1], 'sawtooth', n[0], n[0], n[2], 0.2 * v, 1300, 1.0); gaBlip(d, t + n[1], 'triangle', n[0] * 0.5, n[0] * 0.5, n[2], 0.18 * v); }
          gaBlip(d, t + 1.24, 'sine', 146.8, 146.8, 1.2, 0.3 * v);
          break;
        }
        case 'count': gaBlip(d, t, 'sine', 132, 92, 0.24, 0.8 * v); gaNoise(d, t, 0.12, 0.3 * v, 'lowpass', 500, 150, 0.8); break;
        case 'go': gaBlip(d, t, 'sawtooth', 220, 330, 0.5, 0.34 * v, 1500, 1.0); gaBlip(d, t, 'sine', 110, 80, 0.4, 0.8 * v); gaNoise(d, t, 0.5, 0.4 * v, 'bandpass', 1200, 2600, 1.0, 0.02); break;
        case 'pickupSpawn': gaBlip(d, t, 'sine', 660, 660, 0.16, 0.3 * v); gaBlip(d, t + 0.06, 'sine', 990, 990, 0.18, 0.3 * v); gaBlip(d, t + 0.12, 'triangle', 1320, 1320, 0.26, 0.3 * v); gaNoise(d, t, 0.3, 0.22 * v, 'bandpass', 3000, 5200, 1.6, 0.08); break;
        case 'pickupGet': gaBlip(d, t, 'triangle', 880, 1320, 0.12, 0.4 * v); gaBlip(d, t + 0.05, 'sine', 1760, 1760, 0.16, 0.25 * v); break;
        case 'win': [391.99, 493.88, 587.33, 783.99].forEach((f, i) => gaBlip(d, t + i * 0.09, 'sawtooth', f, f, 0.4, 0.22 * v, 1400, 1.0)); gaBlip(d, t + 0.36, 'sine', 195.99, 195.99, 0.7, 0.4 * v); break;
        case 'lose': gaBlip(d, t, 'sawtooth', 196, 98, 1.1, 0.28 * v, 520, 1.1); gaBlip(d, t + 0.1, 'sawtooth', 155.6, 82, 1.1, 0.22 * v, 480, 1.1); gaNoise(d, t, 0.7, 0.3 * v, 'lowpass', 300, 80, 0.7, 0.1); break;
        /* ---------- THE KOTELTANCOS miniboss SFX ---------- */
        case 'saberIgnite': // crackling ignition snap + rising hum swell + airy blade buzz
          gaNoise(d, t, 0.16, 0.72 * v, 'bandpass', 1200, 5200, 1.8, 0.008);
          gaBlip(d, t, 'sawtooth', 66, 196, 0.42, 0.42 * v, 900, 1.2);
          gaBlip(d, t, 'square', 132, 274, 0.3, 0.17 * v, 1500, 1.1);
          gaBlip(d, t + 0.05, 'sine', 920, 1840, 0.46, 0.2 * v);
          gaNoise(d, t + 0.12, 0.72, 0.2 * v, 'bandpass', 2600, 1700, 3.2, 0.06);
          break;
        case 'saberRetract': // descending power-down wail + tiny snap
          gaBlip(d, t, 'sawtooth', 210, 56, 0.34, 0.32 * v, 760, 1.2);
          gaBlip(d, t, 'sine', 980, 240, 0.32, 0.18 * v);
          gaNoise(d, t, 0.26, 0.24 * v, 'bandpass', 3000, 800, 2.4, 0.03);
          gaNoise(d, t + 0.3, 0.06, 0.4 * v, 'bandpass', 2200, 900, 2.0, 0.006);
          break;
        case 'saberHum': // one-shot hum pulse (continuous bed is handled by gaSaberHumStart)
          gaBlip(d, t, 'sawtooth', 68, 64, 0.48, 0.24 * v, 520, 1.4);
          gaBlip(d, t, 'square', 136, 128, 0.48, 0.09 * v, 900, 1.2);
          gaNoise(d, t, 0.42, 0.06 * v, 'bandpass', 2500, 2100, 4.0, 0.04);
          break;
        case 'saberSwing': // bright plasma whoosh + singing tonal sweep
          gaNoise(d, t, 0.25, 0.85 * v, 'bandpass', 420, 3600, 1.05, 0.035);
          gaBlip(d, t, 'sawtooth', 560, 220, 0.22, 0.23 * v, 1700, 1.25);
          gaBlip(d, t + 0.02, 'sine', 1520, 780, 0.2, 0.18 * v);
          gaBlip(d, t + 0.04, 'triangle', 2480, 1320, 0.16, 0.09 * v);
          break;
        case 'saberClash': // plasma blade impact: crackle + steel ring + sub thump
          gaNoise(d, t, 0.09, 0.95 * v, 'bandpass', 3800, 900, 1.6, 0.005);
          gaBlip(d, t, 'triangle', 1680, 1120, 0.26, 0.3 * v);
          gaBlip(d, t + 0.01, 'square', 760, 480, 0.14, 0.16 * v, 2400, 1.4);
          gaBlip(d, t, 'sine', 132, 46, 0.3, 0.85 * v);
          gaNoise(d, t + 0.05, 0.28, 0.4 * v, 'bandpass', 2900, 5200, 3.0, 0.04);
          break;
        case 'shellClang': // hollow turtle-shell shield clang
          gaNoise(d, t, 0.06, 0.85 * v, 'bandpass', 2600, 1200, 2.2, 0.004);
          gaBlip(d, t, 'triangle', 640, 470, 0.24, 0.34 * v);
          gaBlip(d, t + 0.01, 'sine', 310, 205, 0.3, 0.42 * v);
          gaBlip(d, t + 0.02, 'square', 1180, 980, 0.18, 0.11 * v, 2200, 1.6);
          gaNoise(d, t + 0.02, 0.22, 0.3 * v, 'bandpass', 900, 360, 1.4, 0.02);
          break;
        case 'shellBreak': // shell guard shatters: sharp crack + descending clatter + thump
          gaNoise(d, t, 0.14, 1.0 * v, 'bandpass', 3200, 500, 1.2, 0.004);
          gaBlip(d, t, 'square', 880, 170, 0.34, 0.34 * v, 1600, 1.3);
          gaBlip(d, t, 'triangle', 460, 150, 0.42, 0.4 * v);
          gaBlip(d, t + 0.03, 'sine', 110, 42, 0.4, 0.85 * v);
          gaNoise(d, t + 0.11, 0.32, 0.42 * v, 'bandpass', 1500, 520, 1.3, 0.02);
          break;
        case 'ropeTwang': // taut rope plucked over the arena: woody low twang + wobble
          gaBlip(d, t, 'triangle', 168, 92, 0.42, 0.46 * v);
          gaBlip(d, t + 0.012, 'sawtooth', 332, 176, 0.34, 0.19 * v, 1100, 1.4);
          gaBlip(d, t + 0.05, 'sine', 126, 76, 0.55, 0.35 * v);
          gaNoise(d, t, 0.09, 0.34 * v, 'bandpass', 1900, 700, 1.8, 0.01);
          for (let i = 0; i < 3; i++) gaBlip(d, t + 0.18 + i * 0.09, 'sine', 120 - i * 8, 84 - i * 5, 0.16, 0.09 * v);
          break;
        case 'ropeZip': // fast cable slide zip with rushing air
          gaNoise(d, t, 0.42, 0.62 * v, 'bandpass', 700, 4600, 1.5, 0.04);
          gaBlip(d, t + 0.02, 'sawtooth', 980, 280, 0.38, 0.16 * v, 2400, 1.5);
          gaNoise(d, t + 0.18, 0.3, 0.3 * v, 'bandpass', 3200, 5200, 3.0, 0.04);
          break;
        case 'turtleSummon': // deep rumble, sand shift, throaty hiss, heavy shell thud
          gaBlip(d, t, 'sine', 58, 30, 0.75, 0.95 * v);
          gaNoise(d, t, 0.7, 0.55 * v, 'lowpass', 190, 62, 0.9, 0.1);
          gaNoise(d, t + 0.12, 0.42, 0.32 * v, 'bandpass', 1500, 760, 1.1, 0.08);
          gaBlip(d, t + 0.18, 'sawtooth', 134, 78, 0.34, 0.24 * v, 460, 1.4);
          gaBlip(d, t + 0.38, 'sine', 104, 44, 0.3, 0.72 * v);
          gaNoise(d, t + 0.38, 0.24, 0.48 * v, 'lowpass', 320, 96, 0.8, 0.02);
          break;
        case 'turtleStomp': // heavy clawed foot / armoured shell slam
          gaBlip(d, t, 'sine', 92, 34, 0.32, 0.95 * v);
          gaNoise(d, t, 0.25, 0.62 * v, 'lowpass', 360, 90, 0.8, 0.01);
          gaBlip(d, t + 0.01, 'triangle', 260, 120, 0.12, 0.2 * v);
          gaNoise(d, t + 0.04, 0.16, 0.22 * v, 'bandpass', 1200, 520, 1.4, 0.02);
          break;
        case 'turtleBite': // big snapping beak chomp + low growl
          gaBlip(d, t, 'sawtooth', 176, 96, 0.22, 0.26 * v, 620, 1.3);
          gaNoise(d, t + 0.1, 0.07, 0.78 * v, 'bandpass', 2800, 1000, 1.8, 0.005);
          gaBlip(d, t + 0.1, 'triangle', 720, 260, 0.11, 0.34 * v);
          gaBlip(d, t + 0.11, 'sine', 150, 68, 0.18, 0.46 * v);
          break;
        case 'turtleSnap': // quick dry beak clack
          gaNoise(d, t, 0.045, 0.72 * v, 'bandpass', 3400, 1400, 2.4, 0.003);
          gaBlip(d, t, 'triangle', 1080, 520, 0.08, 0.28 * v);
          gaBlip(d, t + 0.008, 'sine', 280, 150, 0.1, 0.3 * v);
          break;
        case 'forceBurst': // lightsaber shockwave: sub drop + air blast + shimmering green ring
          gaBlip(d, t, 'sine', 116, 28, 1.05, 1.0 * v);
          gaNoise(d, t, 0.95, 0.78 * v, 'lowpass', 420, 58, 0.8, 0.025);
          gaNoise(d, t + 0.02, 0.46, 0.52 * v, 'bandpass', 2400, 5200, 1.1, 0.05);
          gaBlip(d, t + 0.03, 'sawtooth', 640, 110, 0.55, 0.24 * v, 1400, 1.2);
          for (let i = 0; i < 3; i++) gaBlip(d, t + 0.1 + i * 0.09, 'triangle', 1180 + i * 260, 820 + i * 140, 0.5, 0.09 * v);
          break;
        case 'slamHeavy': // massive ground slam: layered quake + debris crackle
          gaBlip(d, t, 'sine', 84, 24, 0.95, 1.0 * v);
          gaNoise(d, t, 0.75, 0.8 * v, 'lowpass', 260, 54, 0.8, 0.02);
          gaNoise(d, t + 0.02, 0.42, 0.46 * v, 'bandpass', 1000, 380, 1.0, 0.02);
          gaBlip(d, t + 0.03, 'square', 142, 48, 0.22, 0.2 * v, 480, 1.1);
          for (let i = 0; i < 5; i++) gaNoise(d, t + 0.1 + i * 0.08 + Math.random() * 0.04, 0.06, 0.18 * v, 'bandpass', 820 + Math.random() * 1500, 480, 1.5);
          break;
        case 'phase2Stinger': // dramatic phase-two brass/minor swell + timpani roll
          { const fs = [65.4, 73.4, 98, 130.8, 155.6];
            for (let i = 0; i < fs.length; i++) gaBlip(d, t + i * 0.02, 'sawtooth', fs[i], fs[i] * 0.985, 1.7, 0.19 * v, 720, 1.2);
            gaBlip(d, t, 'sine', 92, 34, 0.8, 0.9 * v);
            gaNoise(d, t, 0.65, 0.36 * v, 'lowpass', 520, 110, 0.7, 0.03);
            gaBlip(d, t + 0.28, 'sawtooth', 392, 784, 0.55, 0.16 * v, 2200, 1.1);
            gaBlip(d, t + 0.62, 'sine', 196, 196, 1.1, 0.34 * v);
            gaNoise(d, t + 0.55, 1.2, 0.24 * v, 'highpass', 4200, 6000, 0.8, 0.06); }
          break;
        case 'cheer': gaCheer(v, 1.9); break;
        default: return false;
      }
      return true;
    } catch (e) { return false; }
  }
  const gsfx = (name, vol) => { try { return gaPlay(name, vol); } catch (e) { return false; } };

  /* crowd cheer surge: layered noise swells + a few whistles */
  function gaCheer(power, dur) {
    const c = gaCtx(); if (!c) return;
    const t = c.currentTime + 0.02, d = GA.sfx; if (!d) return;
    try {
      const p = Math.max(0.05, Math.min(1.6, power == null ? 1 : power)), D = dur || 1.8;
      gaNoise(d, t, D, 0.42 * p, 'bandpass', 760, 1180, 0.7, 0.16);
      gaNoise(d, t + 0.05, D * 0.9, 0.3 * p, 'bandpass', 1700, 2300, 1.1, 0.2);
      gaNoise(d, t, D * 0.8, 0.22 * p, 'lowpass', 340, 420, 0.6, 0.22);
      for (let i = 0; i < 3; i++) {
        const tt = t + 0.15 + Math.random() * D * 0.5, f = 1500 + Math.random() * 900;
        gaBlip(d, tt, 'sine', f, f * 1.25, 0.16 + Math.random() * 0.12, 0.07 * p);
      }
    } catch (e) { }
  }
  /* continuous crowd murmur bed (looping noise through two band-passes + slow LFO) */
  function gaCrowdStart() {
    const c = gaCtx(); if (!c || !GA.amb) return;
    try {
      if (!GA.crowd.src) {
        const buf = gaNoiseBuf(); if (!buf) return;
        const g = c.createGain(); g.gain.value = 0.0; g.connect(GA.amb);
        const mk = (f0, q, lvl) => {
          const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
          const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = f0; f.Q.value = q;
          const gg = c.createGain(); gg.gain.value = lvl;
          const lfo = c.createOscillator(); lfo.frequency.value = 0.17 + Math.random() * 0.2;
          const lg = c.createGain(); lg.gain.value = lvl * 0.42; lfo.connect(lg); lg.connect(gg.gain);
          src.connect(f); f.connect(gg); gg.connect(g); lfo.start(); return src;
        };
        GA.crowd.src = mk(460, 0.55, 0.55);
        GA.crowd.src2 = mk(1350, 1.0, 0.38);
        GA.crowd.gain = g;
        GA.crowd.src.start(0, Math.random()); GA.crowd.src2.start(0, Math.random() * 1.5);
        GA.crowd.on = true;
      }
      GA.crowd.on = true;
    } catch (e) { }
  }
  function gaCrowdSet(level) {
    if (!GA.crowd.gain || !GA.ctx) return;
    try { GA.crowd.gain.gain.setTargetAtTime(0.045 + 0.22 * Math.max(0, Math.min(1.3, level)), GA.ctx.currentTime, 0.3); } catch (e) { }
  }
  function gaCrowdStop(fade) {
    if (!GA.crowd.gain || !GA.ctx) return;
    try { GA.crowd.gain.gain.setTargetAtTime(0.0, GA.ctx.currentTime, Math.max(0.05, fade || 0.5) * 0.4); } catch (e) { }
    if (GA.crowd.src) { const s1 = GA.crowd.src, s2 = GA.crowd.src2; GA.crowd.src = null; GA.crowd.src2 = null; GA.crowd.gain = null; GA.crowd.on = false; setTimeout(() => { try { s1.stop(); } catch (e) { } try { if (s2) s2.stop(); } catch (e) { } }, Math.max(400, (fade || 0.5) * 1400)); }
  }

  /* ---------- procedural music loop (16th-note step scheduler) ---------- */
  function gaMidi(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  const MUS_PAT = {
    intro: { bpm: 86, kick: { 0: 1.0, 10: 0.55 }, rim: {}, bass: { 0: 38, 8: 33 }, bassType: 'sawtooth', brass: { 0: [50, 53, 57] } },
    fight: { bpm: 112, kick: { 0: 1.0, 3: 0.5, 6: 0.85, 8: 0.95, 11: 0.5, 14: 0.9 }, rim: { 4: 0.6, 12: 0.7, 10: 0.3 }, bass: { 0: 38, 2: 38, 4: 41, 6: 38, 8: 36, 10: 36, 12: 40, 14: 36 }, bassType: 'sawtooth', brass: { 0: [50, 53, 57], 8: [48, 52, 55] } },
    boss: { bpm: 128, kick: { 0: 1.0, 2: 0.55, 4: 0.9, 6: 0.6, 8: 1.0, 10: 0.55, 12: 0.9, 14: 0.65, 15: 0.45 }, rim: { 4: 0.7, 12: 0.75, 2: 0.35, 10: 0.35 }, bass: { 0: 38, 1: 38, 2: 41, 3: 38, 4: 43, 5: 41, 6: 38, 7: 36, 8: 38, 9: 38, 10: 41, 11: 45, 12: 43, 13: 41, 14: 40, 15: 36 }, bassType: 'sawtooth', brass: { 0: [50, 53, 58], 8: [48, 52, 55] } }
  };
  function gaMusSchedule() {
    const c = GA.ctx, M_ = GA.mu; if (!c || !M_.on || !M_.kind || !GA.mus) return;
    const pat = MUS_PAT[M_.kind] || MUS_PAT.fight, d = GA.mus;
    try {
      const stepDur = 60 / M_.bpm / 4;
      const now = c.currentTime;
      // late wake (hidden tab / throttled timer): carry nextT forward by whole steps (phase preserved), never schedule in the past
      if (M_.nextT < now) {
        const skip = Math.ceil((now + 0.06 - M_.nextT) / stepDur);
        if (skip > 0) { M_.nextT += skip * stepDur; M_.step += skip; }
      }
      let guard = 0;
      while (M_.nextT < now + 2.0 && guard++ < 64) {
        const t = M_.nextT, s = M_.step & 15, bar = (M_.step >> 4) & 3;
        const kick = pat.kick[s];
        if (kick) {
          gaBlip(d, t, 'sine', pat === MUS_PAT.boss ? 112 : 104, pat === MUS_PAT.boss ? 42 : 46, 0.36, 0.52 * kick, 0, 0);
          gaNoise(d, t, 0.1, 0.3 * kick, 'lowpass', 420, 120, 0.8);
        }
        const rim = pat.rim[s];
        if (rim) gaNoise(d, t, 0.06, 0.24 * rim, 'bandpass', 1900, 1200, 1.6, 0.004);
        const bs = pat.bass[s];
        if (bs) {
          const noteDur = pat === MUS_PAT.boss ? 0.13 : 0.22;
          gaBlip(d, t, 'sawtooth', gaMidi(bs), gaMidi(bs), noteDur, 0.2, pat === MUS_PAT.boss ? 520 : 430, 1.3);
          gaBlip(d, t, 'square', gaMidi(bs - 12), gaMidi(bs - 12), noteDur * 0.9, 0.1, 220, 0.9);
        }
        const br = pat.brass[s];
        if (br) {
          const dur = pat === MUS_PAT.intro ? 2.4 : 0.72;
          for (let i = 0; i < br.length; i++) gaBlip(d, t, 'sawtooth', gaMidi(br[i]), gaMidi(br[i]) * 0.995, dur, 0.13, 1100, 1.1);
        }
        if (s === 0 && (bar === 1 || bar === 3)) {
          const pad = pat === MUS_PAT.intro ? [50, 57, 62] : [62, 65, 69];
          const pdur = 16 * stepDur * 0.94;
          for (let i = 0; i < pad.length; i++) gaBlip(d, t, 'triangle', gaMidi(pad[i]), gaMidi(pad[i]), pdur, 0.06, 0, 0);
        }
        if (M_.kind !== 'intro' && bar === 3 && s % 4 === 2) {
          // high string/brass answer phrase, different per bar
          const hi = pat === MUS_PAT.boss ? [74, 77, 76, 72] : [69, 72, 70, 67];
          gaBlip(d, t, 'sawtooth', gaMidi(hi[(s >> 2) & 3]), gaMidi(hi[(s >> 2) & 3]), 0.2, 0.085, 1700, 1.0);
        }
        M_.nextT += stepDur; M_.step++;
      }
    } catch (e) { }
  }
  function gaMusicStart(kind) {
    const c = gaCtx(); if (!c) { GS.music = kind || ''; return; }
    const M_ = GA.mu, pat = MUS_PAT[kind] || MUS_PAT.fight;
    M_.kind = kind; M_.bpm = pat.bpm; M_.on = true;
    if (M_.stopTimer) { clearTimeout(M_.stopTimer); M_.stopTimer = 0; }
    try { GA.mus.gain.setTargetAtTime(0.6, c.currentTime, 0.25); } catch (e) { }
    if (!M_.timer) {
      M_.nextT = c.currentTime + 0.08; M_.step = 0;
      M_.timer = setInterval(gaMusSchedule, 55);
    }
    GS.music = kind;
  }
  function gaMusicStop(fade) {
    const c = GA.ctx, M_ = GA.mu; GS.music = '';
    if (!c || !M_.on) { if (M_.timer) { clearInterval(M_.timer); M_.timer = 0; } M_.on = false; M_.kind = ''; return; }
    M_.on = false; M_.kind = '';
    try { if (GA.mus) GA.mus.gain.setTargetAtTime(0.0, c.currentTime, Math.max(0.04, (fade || 0.5) * 0.35)); } catch (e) { }
    if (M_.stopTimer) clearTimeout(M_.stopTimer);
    M_.stopTimer = setTimeout(() => { M_.stopTimer = 0; if (!M_.on && M_.timer) { clearInterval(M_.timer); M_.timer = 0; } }, Math.max(300, (fade || 0.5) * 1500));
  }
  /* ---------- gladiator boss entrance OST (cust_audio/glad_boss_ost.mp3 -> window.__GLAD_BOSS_OST) ---------- */
  const GA_OST = { el: null, playing: false };
  function gaBossOstPreload() {
    if (GA_OST.el) return GA_OST.el;
    const u = (typeof W !== 'undefined' && W.__GLAD_BOSS_OST) || '';
    if (!u) return null;
    try { const a = new Audio(u); a.loop = true; a.preload = 'auto'; a.volume = 0; GA_OST.el = a; return a; } catch (e) { return null; }
  }
  function gaBossOstStart() {
    const a = gaBossOstPreload(); if (!a) return false;
    try { a.pause(); a.currentTime = 0; a.volume = 0.0001; GA_OST.playing = true; const p = a.play(); if (p && p.catch) p.catch(() => { }); } catch (e) { return false; }
    GS.music = 'boss_ost';
    return true;
  }
  function gaBossOstStop() {
    GA_OST.playing = false;
    if (!GA_OST.el) return;
    try { GA_OST.el.pause(); } catch (e) { }
    try { GA_OST.el.currentTime = 0; } catch (e) { }
  }
  function gaBossOstTick(dt) {
    if (!GA_OST.playing || !GA_OST.el) return;
    try { GA_OST.el.volume = Math.min(0.72, (GA_OST.el.volume || 0) + dt * 0.85); } catch (e) { }
  }

  /* short voice-mumble helper (reuses the same formant trick as the Loan Shark modal) */
  function gaVoice(seq, vol) {
    const c = gaCtx(); if (!c) return;
    const t0 = c.currentTime + 0.03, d = GA.sfx; if (!d) return;
    try {
      const v = vol == null ? 1 : vol;
      for (let i = 0; i < seq.length; i++) {
        const s = seq[i], st = s[0], dur = s[1], f0 = s[2], f1 = s[3], fm = s[4];
        const o = c.createOscillator(), g = c.createGain(), bp = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t0 + st); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + st + dur * 0.9);
        lfo.frequency.value = 27 + (i % 3) * 4; lg.gain.value = 3; lfo.connect(lg); lg.connect(o.frequency);
        bp.type = 'bandpass'; bp.frequency.setValueAtTime(fm, t0 + st); bp.frequency.linearRampToValueAtTime(fm * 0.84, t0 + st + dur); bp.Q.value = 1.7;
        g.gain.setValueAtTime(0.0001, t0 + st); g.gain.exponentialRampToValueAtTime(0.16 * v, t0 + st + 0.025); g.gain.exponentialRampToValueAtTime(0.0001, t0 + st + dur);
        o.connect(bp); bp.connect(g); g.connect(d); o.start(t0 + st); o.stop(t0 + st + dur + 0.05); lfo.start(t0 + st); lfo.stop(t0 + st + dur + 0.05);
      }
    } catch (e) { }
  }
  // syllable tables (start, dur, f0, f1, formant)
  const VOICE = {
    sharkRefuse: [[0.00, 0.15, 112, 86, 560], [0.19, 0.11, 102, 94, 470], [0.33, 0.16, 124, 92, 610], [0.53, 0.11, 104, 96, 520], [0.67, 0.11, 108, 94, 500], [0.84, 0.12, 98, 112, 540], [0.99, 0.30, 116, 72, 430]],
    sharkBack: [[0.00, 0.11, 120, 104, 560], [0.13, 0.10, 112, 110, 500], [0.26, 0.12, 122, 100, 580], [0.41, 0.10, 104, 102, 520], [0.54, 0.10, 108, 98, 480], [0.67, 0.13, 122, 102, 600], [0.83, 0.11, 104, 100, 520], [0.96, 0.13, 110, 96, 500], [1.11, 0.12, 108, 104, 540], [1.25, 0.22, 118, 84, 520]],
    sharkIntro: [[0.00, 0.12, 112, 98, 540], [0.15, 0.12, 118, 102, 580], [0.30, 0.2, 104, 118, 500]],
    bossRoar: [[0.00, 0.3, 80, 62, 360], [0.34, 0.26, 76, 58, 320], [0.62, 0.4, 84, 54, 340]],
    bossLine: [[0.00, 0.1, 92, 80, 420], [0.12, 0.09, 86, 82, 380], [0.23, 0.12, 96, 78, 440], [0.38, 0.1, 88, 80, 400], [0.5, 0.14, 100, 80, 450], [0.68, 0.12, 90, 82, 400], [0.82, 0.2, 96, 70, 380]],
    /* dad / THE KOTELTANCOS: warmer, slightly higher and friendlier formants than the Loan Shark */
    dadIntro1: [[0.00, 0.09, 148, 132, 690], [0.11, 0.08, 140, 136, 620], [0.21, 0.11, 154, 128, 740], [0.35, 0.08, 142, 138, 650], [0.46, 0.08, 136, 130, 610], [0.57, 0.09, 150, 128, 700], [0.69, 0.1, 146, 122, 640], [0.82, 0.16, 138, 104, 590]],
    dadCasino: [[0.00, 0.13, 150, 124, 700], [0.16, 0.09, 136, 132, 630], [0.27, 0.09, 142, 138, 640], [0.39, 0.1, 152, 130, 720], [0.52, 0.08, 140, 134, 650], [0.63, 0.09, 146, 128, 670], [0.75, 0.08, 134, 130, 610], [0.86, 0.08, 142, 122, 640], [0.97, 0.08, 138, 128, 620], [1.08, 0.1, 148, 118, 690], [1.2, 0.18, 132, 98, 600]],
    dadForced: [[0.00, 0.09, 146, 132, 680], [0.11, 0.08, 152, 132, 700], [0.22, 0.1, 140, 126, 630], [0.35, 0.09, 148, 134, 690], [0.47, 0.08, 136, 132, 620], [0.58, 0.09, 152, 128, 700], [0.7, 0.09, 142, 130, 650], [0.82, 0.08, 138, 126, 630], [0.93, 0.1, 146, 118, 680], [1.06, 0.17, 136, 102, 610]],
    dadAwkward: [[0.00, 0.09, 148, 134, 690], [0.11, 0.09, 140, 132, 640], [0.22, 0.09, 152, 132, 710], [0.34, 0.09, 142, 128, 650], [0.46, 0.1, 150, 126, 680], [0.59, 0.08, 138, 132, 630], [0.7, 0.09, 146, 130, 670], [0.82, 0.1, 150, 124, 690], [0.94, 0.16, 136, 104, 610]],
    dadTaunt1: [[0.00, 0.09, 150, 134, 700], [0.11, 0.08, 142, 136, 640], [0.22, 0.1, 154, 128, 720], [0.35, 0.08, 144, 134, 660], [0.46, 0.09, 148, 130, 680], [0.58, 0.08, 138, 134, 630], [0.7, 0.09, 152, 132, 710], [0.82, 0.1, 146, 122, 670], [0.95, 0.16, 136, 100, 610]],
    dadTaunt2: [[0.00, 0.09, 148, 132, 690], [0.11, 0.08, 142, 136, 640], [0.22, 0.1, 154, 128, 720], [0.35, 0.09, 146, 132, 670], [0.47, 0.1, 150, 126, 690], [0.6, 0.08, 138, 132, 630], [0.71, 0.09, 148, 130, 680], [0.83, 0.1, 144, 120, 660], [0.95, 0.16, 134, 102, 610]],
    dadSummon: [[0.00, 0.1, 152, 132, 710], [0.12, 0.09, 142, 134, 650], [0.24, 0.11, 154, 128, 720], [0.38, 0.09, 144, 132, 660], [0.5, 0.1, 150, 124, 690], [0.63, 0.18, 138, 100, 610]],
    dadPhase2: [[0.00, 0.14, 146, 118, 680], [0.17, 0.09, 136, 132, 630], [0.28, 0.1, 150, 130, 700], [0.4, 0.08, 142, 134, 650], [0.51, 0.09, 146, 128, 670], [0.62, 0.09, 136, 132, 620], [0.73, 0.1, 152, 126, 710], [0.85, 0.08, 142, 130, 650], [0.96, 0.09, 146, 128, 670], [1.08, 0.09, 138, 132, 630], [1.2, 0.1, 150, 122, 690], [1.32, 0.16, 134, 100, 610]],
    dadFinisher: [[0.00, 0.1, 154, 132, 720], [0.12, 0.09, 144, 132, 660], [0.24, 0.11, 152, 126, 700], [0.38, 0.09, 140, 122, 650], [0.5, 0.1, 148, 116, 680], [0.62, 0.18, 134, 96, 600]],
    dadDefeated: [[0.00, 0.1, 144, 128, 670], [0.12, 0.09, 138, 130, 630], [0.23, 0.1, 148, 126, 690], [0.36, 0.09, 140, 128, 650], [0.48, 0.09, 136, 130, 620], [0.59, 0.09, 150, 128, 690], [0.7, 0.1, 144, 124, 660], [0.82, 0.09, 138, 126, 640], [0.93, 0.09, 148, 126, 680], [1.04, 0.09, 142, 122, 650], [1.15, 0.1, 136, 124, 630], [1.26, 0.09, 146, 120, 670], [1.37, 0.18, 132, 98, 600]],
    dadThanks: [[0.00, 0.1, 150, 132, 700], [0.12, 0.09, 142, 134, 650], [0.23, 0.11, 152, 130, 710], [0.36, 0.09, 144, 132, 660], [0.47, 0.09, 150, 126, 690], [0.58, 0.08, 140, 132, 640], [0.69, 0.09, 148, 130, 680], [0.81, 0.08, 142, 134, 650], [0.92, 0.09, 152, 132, 710], [1.04, 0.09, 142, 132, 660], [1.15, 0.1, 148, 126, 680], [1.27, 0.1, 140, 124, 630], [1.39, 0.18, 134, 100, 610]],
    dadThanks2: [[0.00, 0.09, 148, 132, 690], [0.11, 0.09, 140, 134, 640], [0.22, 0.1, 152, 128, 710], [0.34, 0.09, 142, 134, 650], [0.46, 0.09, 148, 130, 680], [0.57, 0.09, 140, 132, 640], [0.68, 0.09, 150, 130, 700], [0.8, 0.08, 142, 134, 650], [0.91, 0.1, 152, 128, 710], [1.03, 0.1, 144, 132, 660], [1.15, 0.18, 136, 102, 610]]
  };
  /* continuous lightsaber hum bed (oscillator stack through a resonant lowpass + tremolo; stopped on cleanup) */
  const GA_HUM = { on: false, gain: null, filter: null, oscs: [] };
  function gaSaberHumStart(rate) {
    const c = gaCtx(); if (!c || !GA.sfx) return false;
    rate = Math.max(0.6, Math.min(1.8, +rate || 1));
    if (GA_HUM.on) { gaSaberHumSet(1, rate); return true; }
    try {
      const g = c.createGain(); g.gain.value = 0.0001; g.connect(GA.sfx);
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 430 + rate * 170; f.Q.value = 2.1; f.connect(g);
      const mk = (type, mul, vol) => { const o = c.createOscillator(); o.type = type; o.frequency.value = 64 * rate * mul; const og = c.createGain(); og.gain.value = vol; o.connect(og); og.connect(f); o.start(); return o; };
      const oscs = [mk('sawtooth', 1, 0.5), mk('square', 2.01, 0.16), mk('sawtooth', 3.02, 0.07)];
      const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 29 + rate * 4; const lg = c.createGain(); lg.gain.value = 0.045; lfo.connect(lg); lg.connect(g.gain); lfo.start(); oscs.push(lfo);
      const wob = c.createOscillator(); wob.frequency.value = 7.4; const wg = c.createGain(); wg.gain.value = 5.5; wob.connect(wg); wg.connect(oscs[0].frequency); wob.start(); oscs.push(wob);
      GA_HUM.on = true; GA_HUM.gain = g; GA_HUM.filter = f; GA_HUM.oscs = oscs; GA_HUM.rate = rate; GA_HUM.base = 64 * rate;
      g.gain.setTargetAtTime(0.075, c.currentTime, 0.05);
      return true;
    } catch (e) { return false; }
  }
  function gaSaberHumSet(level, rate) {
    if (!GA_HUM.on || !GA_CTX_OK()) return;
    try {
      const c = GA.ctx, lv = Math.max(0, Math.min(1.5, level == null ? 1 : level));
      if (GA_HUM.gain) GA_HUM.gain.gain.setTargetAtTime(0.075 * lv, c.currentTime, 0.05);
      if (rate && GA_HUM.base && GA_HUM.oscs && GA_HUM.oscs[0]) { const rr = Math.max(0.6, Math.min(1.8, +rate)); GA_HUM.base = 64 * rr; if (GA_HUM.filter) GA_HUM.filter.frequency.setTargetAtTime(430 + rr * 170, c.currentTime, 0.08); GA_HUM.oscs[0].frequency.setTargetAtTime(64 * rr, c.currentTime, 0.08); GA_HUM.oscs[1] && GA_HUM.oscs[1].frequency.setTargetAtTime(64 * rr * 2.01, c.currentTime, 0.08); GA_HUM.oscs[2] && GA_HUM.oscs[2].frequency.setTargetAtTime(64 * rr * 3.02, c.currentTime, 0.08); }
    } catch (e) { }
  }
  function GA_CTX_OK() { try { return !!(GA_HUM.on && GA.ctx); } catch (e) { return false; } }
  function gaSaberHumStop() {
    if (!GA_HUM.on) return;
    const c = GA.ctx, g = GA_HUM.gain, oscs = GA_HUM.oscs || [];
    GA_HUM.on = false; GA_HUM.gain = null; GA_HUM.filter = null; GA_HUM.oscs = [];
    try { if (g && c) g.gain.setTargetAtTime(0.0, c.currentTime, 0.05); } catch (e) { }
    setTimeout(() => { try { for (let i = 0; i < oscs.length; i++) oscs[i].stop(); } catch (e) { } try { if (g) g.disconnect(); } catch (e) { } }, 240);
  }

  /* ================================================================================================================
     4. PROCEDURAL TEXTURES (built once with the arena)
     ================================================================================================================ */
  const TEX = {};
  function gMakeTex(size, draw, repeat) {
    try { return canvasTex(size, size, draw, repeat ? { repeat: repeat } : {}); } catch (e) { return null; }
  }
  function buildArenaTextures() {
    if (TEX.done) return; TEX.done = true;
    // warm arena sand with tonal blotches, rake arcs and grain
    TEX.sand = gMakeTex(512, (g, w, h) => {
      g.fillStyle = '#b68d57'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = 28 + Math.random() * 90;
        const gr = g.createRadialGradient(x, y, 2, x, y, r);
        const dark = Math.random() < 0.55;
        gr.addColorStop(0, dark ? 'rgba(96,64,32,.16)' : 'rgba(244,214,160,.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // raked arcs (the arena sand is combed in concentric sweeps)
      for (let i = 0; i < 34; i++) {
        const cx = Math.random() * w, cy = Math.random() * h, r = 40 + Math.random() * 190, a0 = Math.random() * 6.28, a1 = a0 + 0.5 + Math.random() * 1.2;
        g.strokeStyle = (i & 1) ? 'rgba(250,224,176,.13)' : 'rgba(92,62,30,.13)'; g.lineWidth = 1 + Math.random() * 3.2;
        g.beginPath(); g.arc(cx, cy, r, a0, a1); g.stroke();
      }
      for (let i = 0; i < 5200; i++) {
        const x = Math.random() * w, y = Math.random() * h, s = 0.6 + Math.random() * 1.6;
        g.fillStyle = Math.random() < 0.5 ? 'rgba(255,236,196,.16)' : 'rgba(84,56,26,.2)'; g.fillRect(x, y, s, s);
      }
      for (let i = 0; i < 22; i++) { // pebbles
        const x = Math.random() * w, y = Math.random() * h, r = 1.2 + Math.random() * 2.2;
        g.fillStyle = 'rgba(70,52,36,.34)'; g.beginPath(); g.ellipse(x, y, r, r * 0.7, 0, 0, 6.28); g.fill();
        g.fillStyle = 'rgba(250,232,200,.22)'; g.beginPath(); g.ellipse(x - 0.4, y - 0.5, r * 0.5, r * 0.35, 0, 0, 6.28); g.fill();
      }
    }, [4, 4]);
    // travertine marble for the podium wall
    TEX.marble = gMakeTex(512, (g, w, h) => {
      g.fillStyle = '#cdbd9f'; g.fillRect(0, 0, w, h);
      const rows = 8, bh = h / rows;
      for (let r = 0; r < rows; r++) {
        const off = (r & 1) ? 48 : 0;
        for (let x = -off; x < w; x += 96) {
          const tone = 190 + Math.floor(Math.random() * 26) - 10;
          g.fillStyle = 'rgb(' + (tone + 8) + ',' + (tone - 6) + ',' + (tone - 34) + ')';
          g.fillRect(x + 1.5, r * bh + 1.5, 93, bh - 3);
        }
        g.fillStyle = 'rgba(92,74,52,.42)'; g.fillRect(0, r * bh, w, 2.2);
      }
      for (let i = 0; i < 70; i++) { // vertical weathering streaks
        const x = Math.random() * w, y = Math.random() * h, l = 20 + Math.random() * 90;
        g.strokeStyle = Math.random() < 0.5 ? 'rgba(96,78,56,.10)' : 'rgba(255,244,220,.10)'; g.lineWidth = 1 + Math.random() * 3;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 6, y + l); g.stroke();
      }
      for (let i = 0; i < 1500; i++) { g.fillStyle = 'rgba(80,62,40,.08)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      // grime band toward the bottom of the texture
      const gr = g.createLinearGradient(0, h * 0.62, 0, h); gr.addColorStop(0, 'rgba(70,46,22,0)'); gr.addColorStop(1, 'rgba(70,46,22,.34)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }, [10, 1]);
    // concrete / stone for tiers, gallery, arcade
    TEX.stone = gMakeTex(512, (g, w, h) => {
      g.fillStyle = '#a4957e'; g.fillRect(0, 0, w, h);
      const rows = 10, bh = h / rows;
      for (let r = 0; r < rows; r++) {
        const off = (r & 1) ? 32 : 0;
        for (let x = -off; x < w; x += 64) {
          const t = 150 + Math.floor(Math.random() * 34);
          g.fillStyle = 'rgb(' + (t + 14) + ',' + (t + 2) + ',' + (t - 20) + ')'; g.fillRect(x + 1.2, r * bh + 1.2, 61.6, bh - 2.4);
        }
        g.fillStyle = 'rgba(60,48,34,.4)'; g.fillRect(0, r * bh, w, 2);
        g.fillStyle = 'rgba(255,244,220,.09)'; g.fillRect(0, r * bh + 2, w, 1);
      }
      for (let i = 0; i < 60; i++) {
        const x = Math.random() * w, y = Math.random() * h, r = 10 + Math.random() * 46;
        const gr = g.createRadialGradient(x, y, 1, x, y, r); gr.addColorStop(0, 'rgba(60,50,38,.13)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      for (let i = 0; i < 1400; i++) { g.fillStyle = 'rgba(50,40,28,.1)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    }, [8, 3]);
    // banners (crimson LUDUS + purple SHARK'S LUDUS) with laurel wreath, border and lettering
    const banner = (text, c0, c1, gold) => gMakeTex(512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, c0); gr.addColorStop(0.55, c1); gr.addColorStop(1, c0);
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { g.strokeStyle = 'rgba(0,0,0,.10)'; g.lineWidth = 1 + Math.random() * 2; const x = Math.random() * w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (Math.random() - 0.5) * 30, h); g.stroke(); }
      g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, h - 64, w, 64);
      g.strokeStyle = gold; g.lineWidth = 10; g.strokeRect(18, 18, w - 36, h - 36);
      g.lineWidth = 3; g.strokeRect(36, 36, w - 72, h - 72);
      // laurel wreath: two arcs of leaves around the central emblem
      const cx = w / 2, cy = h * 0.40;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          const a = (Math.PI / 2) + side * (0.25 + i * 0.27), rr = 98 + i * 2;
          const lx = cx + Math.cos(a) * rr, ly = cy + Math.sin(a) * rr * 0.95;
          g.save(); g.translate(lx, ly); g.rotate(a + side * 0.9); g.fillStyle = gold; g.beginPath(); g.ellipse(0, 0, 24, 9, 0, 0, 6.28); g.fill(); g.restore();
        }
      }
      // crossed gladius swords in the wreath
      g.strokeStyle = gold; g.lineCap = 'round';
      for (const s of [-1, 1]) {
        g.lineWidth = 11; g.beginPath(); g.moveTo(cx - s * 40, cy + 46); g.lineTo(cx + s * 40, cy - 46); g.stroke();
        g.lineWidth = 7; g.beginPath(); g.moveTo(cx - s * 46 + s * 8, cy + 30); g.lineTo(cx - s * 10 + s * 8, cy + 50); g.stroke();
      }
      g.fillStyle = gold; g.beginPath(); g.arc(cx, cy, 12, 0, 6.28); g.fill();
      g.fillStyle = gold; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 74px Georgia, "Times New Roman", serif';
      const lines = String(text).split('|');
      for (let i = 0; i < lines.length; i++) g.fillText(lines[i], cx, h * 0.70 + i * 62 - (lines.length - 1) * 30);
      // swallow-tail cut hint at the bottom
      g.fillStyle = 'rgba(0,0,0,.38)';
      g.beginPath(); g.moveTo(0, h); g.lineTo(w * 0.5, h - 52); g.lineTo(w, h); g.closePath(); g.fill();
    });
    TEX.banRed = banner('LUDUS|MAXIMUS', '#8f1a1c', '#5e0d10', '#f0c766');
    TEX.banPurple = banner('LUDUS|CARCHARIAS', '#5a2278', '#34114a', '#f0c766');
    TEX.banGold = banner('FORTUNA|AUDACES', '#b0741c', '#6e4210', '#ffe7a6');
    // canopy cloth stripes (purple / gold)
    TEX.stripes = gMakeTex(256, (g, w, h) => {
      for (let i = 0; i < 8; i++) { g.fillStyle = (i & 1) ? '#e2b95e' : '#4d1c68'; g.fillRect(i * w / 8, 0, w / 8, h); }
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,.25)'); gr.addColorStop(0.4, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.3)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    // soft glow + flame + dust + spark + star
    TEX.glow = gMakeTex(128, (g, w, h) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.62)'); gr.addColorStop(0.6, 'rgba(255,255,255,.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    TEX.dust = gMakeTex(128, (g, w, h) => {
      const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
      gr.addColorStop(0, 'rgba(232,210,172,.78)'); gr.addColorStop(0.5, 'rgba(212,184,140,.4)'); gr.addColorStop(1, 'rgba(200,170,130,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    TEX.flame = gMakeTex(128, (g, w, h) => {
      // teardrop flame: hot core low, tapering tip high
      const gr = g.createRadialGradient(64, 86, 4, 64, 76, 62);
      gr.addColorStop(0, 'rgba(255,255,236,1)'); gr.addColorStop(0.25, 'rgba(255,226,120,.95)'); gr.addColorStop(0.55, 'rgba(255,140,40,.62)'); gr.addColorStop(0.82, 'rgba(220,60,20,.22)'); gr.addColorStop(1, 'rgba(160,30,10,0)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(64, 6); g.bezierCurveTo(92, 52, 118, 84, 100, 110); g.bezierCurveTo(88, 126, 40, 126, 28, 110); g.bezierCurveTo(10, 84, 36, 52, 64, 6); g.fill();
    });
    TEX.spark = gMakeTex(64, (g, w, h) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,240,190,.9)'); gr.addColorStop(1, 'rgba(255,200,90,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    TEX.star = gMakeTex(128, (g, w, h) => {
      g.translate(64, 64); g.fillStyle = '#ffe14a'; g.beginPath();
      for (let i = 0; i < 10; i++) { const r = (i & 1) ? 26 : 60, a = -Math.PI / 2 + i * Math.PI / 5; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.fill(); g.lineWidth = 6; g.strokeStyle = '#8a4a00'; g.stroke();
    });
    // sky dome (golden hour over Rome)
    TEX.sky = gMakeTex(1024, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0.0, '#1f3d76'); gr.addColorStop(0.30, '#4a6aa6'); gr.addColorStop(0.52, '#c08a8e'); gr.addColorStop(0.66, '#ffb16a'); gr.addColorStop(0.78, '#ff8a4a'); gr.addColorStop(1.0, '#c9602e');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      // warm sun bloom near the horizon (west-north)
      const sg = g.createRadialGradient(w * 0.62, h * 0.66, 10, w * 0.62, h * 0.66, 340);
      sg.addColorStop(0, 'rgba(255,240,200,.95)'); sg.addColorStop(0.18, 'rgba(255,206,130,.65)'); sg.addColorStop(0.55, 'rgba(255,150,80,.24)'); sg.addColorStop(1, 'rgba(255,120,60,0)');
      g.fillStyle = sg; g.fillRect(0, 0, w, h);
      // soft cloud bands near the horizon
      for (let i = 0; i < 26; i++) {
        const x = Math.random() * w, y = h * (0.44 + Math.random() * 0.24), rx = 50 + Math.random() * 150, ry = 6 + Math.random() * 14;
        const cg = g.createRadialGradient(x, y, 1, x, y, rx);
        cg.addColorStop(0, 'rgba(255,224,196,.28)'); cg.addColorStop(1, 'rgba(255,200,160,0)');
        g.save(); g.translate(x, y); g.scale(1, ry / rx); g.translate(-x, -y); g.fillStyle = cg; g.beginPath(); g.arc(x, y, rx, 0, 6.28); g.fill(); g.restore();
      }
    });
    TEX.sky.wrapS = THREE.RepeatWrapping;
    // sand emblem decal (rings + laurel ticks + crossed swords, very faint)
    TEX.decal = gMakeTex(512, (g, w, h) => {
      g.clearRect(0, 0, w, h); const cx = 256, cy = 256;
      g.strokeStyle = 'rgba(84,52,22,.34)'; g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, 238, 0, 6.28); g.stroke();
      g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 222, 0, 6.28); g.stroke();
      for (let i = 0; i < 64; i++) { const a = i / 64 * 6.28; g.lineWidth = 4; g.beginPath(); g.moveTo(cx + Math.cos(a) * 200, cy + Math.sin(a) * 200); g.lineTo(cx + Math.cos(a) * 214, cy + Math.sin(a) * 214); g.stroke(); }
      g.lineWidth = 12; g.lineCap = 'round';
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx - s * 100, cy + 118); g.lineTo(cx + s * 100, cy - 118); g.stroke(); }
      g.beginPath(); g.arc(cx, cy, 90, 0, 6.28); g.stroke();
    });
  }

  /* ================================================================================================================
     5. MERGED GEOMETRY HELPERS
     ================================================================================================================ */
  function GBag() { this.items = []; }
  GBag.prototype.add = function (geo, x, y, z, rx, ry, rz, sx, sy, sz) {
    const q = _q1.setFromEuler(_eu1.set(rx || 0, ry || 0, rz || 0, 'YXZ'));
    _m1.compose(_v1.set(x || 0, y || 0, z || 0), q, _v2.set(sx == null ? 1 : sx, sy == null ? (sx == null ? 1 : sx) : sy, sz == null ? (sx == null ? 1 : sx) : sz));
    this.items.push({ g: geo, m: _m1.clone() });
    return this;
  };
  GBag.prototype.mesh = function (material, name, opts) {
    const items = this.items; if (!items.length) return null;
    let total = 0; const parts = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const src = it.g.index ? it.g.toNonIndexed() : it.g;
      const g = src.clone(); g.applyMatrix4(it.m); parts.push(g); total += g.attributes.position.count;
    }
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
    let o3 = 0, o2 = 0;
    for (let i = 0; i < parts.length; i++) {
      const g = parts[i], a = g.attributes.position, b = g.attributes.normal, c = g.attributes.uv;
      pos.set(a.array.subarray(0, a.count * 3), o3); if (b) nor.set(b.array.subarray(0, b.count * 3), o3);
      if (c) uv.set(c.array.subarray(0, c.count * 2), o2); else { /* leave zero uv */ }
      o3 += a.count * 3; o2 += a.count * 2;
      if (g !== items[i].g) g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.computeBoundingSphere();
    const m = new THREE.Mesh(out, material); m.name = name || 'gladPart';
    m.castShadow = !!(opts && opts.cast); m.receiveShadow = !!(opts && opts.recv);
    m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  };
  function gMat(o) { return new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.86, metalness: 0.0, envMapIntensity: 0.42 }, o || {})); }
  // surface of revolution from an open profile of [r, y] points (smooth around, crisp between profile edges)
  function revolveGeo(profile, seg, uRep, vRep) {
    const pos = [], uv = [], n = profile.length;
    const du = (uRep == null ? 1 : uRep) / seg, dv = vRep == null ? 1 : vRep;
    for (let j = 0; j < n - 1; j++) {
      const r0 = profile[j][0], y0 = profile[j][1], r1 = profile[j + 1][0], y1 = profile[j + 1][1];
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        const A = [r0 * c0, y0, r0 * s0], B = [r0 * c1, y0, r0 * s1], C = [r1 * c1, y1, r1 * s1], D = [r1 * c0, y1, r1 * s0];
        pos.push(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2], A[0], A[1], A[2], C[0], C[1], C[2], D[0], D[1], D[2]);
        const u0 = i * du, u1 = (i + 1) * du, v0 = j * dv, v1 = (j + 1) * dv;
        uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  }
  // flat annulus facing up/down
  function ringGeo(rIn, rOut, seg) {
    const pos = [], uv = [];
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU;
      const A = [rIn * Math.cos(a0), 0, rIn * Math.sin(a0)], B = [rOut * Math.cos(a0), 0, rOut * Math.sin(a0)], C = [rOut * Math.cos(a1), 0, rOut * Math.sin(a1)], D = [rIn * Math.cos(a1), 0, rIn * Math.sin(a1)];
      pos.push(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2], A[0], A[1], A[2], C[0], C[1], C[2], D[0], D[1], D[2]);
      uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
  }

  /* ================================================================================================================
     6. ARENA BUILD (Roman colosseum at 0,-2000; local == world minus (CX,0,CZ))
     ================================================================================================================ */
  const AR = { group: null, struct: null, sky: null, crowd: null, vip: null, gates: null, torches: [], lights: [], caches: [], breaks: [], sandGroup: null, decal: null, crowdMats: null, flameSprites: [], vipFlames: [], ropes: null };

  function buildArena() {
    if (GS.arenaBuilt) return AR.group;
    GS.arenaBuilt = true;
    buildArenaTextures();
    const G = new THREE.Group(); G.position.set(CX, 0, CZ); G.visible = false; G.name = 'gladiatorArena'; scene.add(G); AR.group = G;

    const M_marble = gMat({ map: TEX.marble, color: 0xffffff, roughness: 0.82, metalness: 0.02, side: THREE.BackSide });
    const M_marbleF = gMat({ map: TEX.marble, color: 0xf2e6cf, roughness: 0.8, metalness: 0.02 });
    const M_stone = gMat({ map: TEX.stone, color: 0xd9cdb8, roughness: 0.95, metalness: 0.0, side: THREE.DoubleSide });
    const M_stoneF = gMat({ map: TEX.stone, color: 0xcabca4, roughness: 0.95, metalness: 0.0 });
    const M_brickB = gMat({ map: TEX.stone, color: 0xa8997f, roughness: 0.96, metalness: 0.0, side: THREE.BackSide });
    const M_wood = gMat({ color: 0x5b3c22, roughness: 0.82 });
    const M_iron = gMat({ color: 0x24201e, roughness: 0.55, metalness: 0.75, envMapIntensity: 0.7 });
    const M_gold = gMat({ color: 0xe2b04a, roughness: 0.3, metalness: 0.9, emissive: 0x3a2200, emissiveIntensity: 0.35, envMapIntensity: 1.0 });
    const M_bronze = gMat({ color: 0x7a5228, roughness: 0.42, metalness: 0.82, envMapIntensity: 0.8 });
    const M_purple = gMat({ color: 0x4a1a66, roughness: 0.84 });
    const M_red = gMat({ color: 0x7a1418, roughness: 0.86 });
    const M_dark = new THREE.MeshBasicMaterial({ color: 0x050303, fog: false });
    const M_ivory = gMat({ color: 0xe9dfc8, roughness: 0.7 });

    /* ---------- sand floor ---------- */
    const sandGeo = new THREE.CircleGeometry(23.75, 72);
    const sandMat = gMat({ map: TEX.sand, color: 0xffffff, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.25 });
    const sand = new THREE.Mesh(sandGeo, sandMat); sand.rotation.x = -PI / 2; sand.position.y = 0.0; sand.name = 'sand'; G.add(sand); AR.sand = sand;
    // faint emblem decal in the middle of the sand
    try {
      const decalMat = new THREE.MeshBasicMaterial({ map: TEX.decal, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, color: 0xffffff, fog: true });
      const decal = new THREE.Mesh(new THREE.CircleGeometry(11.6, 56), decalMat); decal.rotation.x = -PI / 2; decal.position.y = 0.012; decal.renderOrder = 1; G.add(decal);
      const decalMat2 = decalMat.clone(); decalMat2.opacity = 0.5;
      const decal2 = new THREE.Mesh(new THREE.CircleGeometry(5.4, 40), decalMat2); decal2.rotation.x = -PI / 2; decal2.position.set(0, 0.013, 0); decal2.scale.set(1, 1, 1); decal2.renderOrder = 1; G.add(decal2);
    } catch (e) { }

    /* ---------- sky dome + sun ---------- */
    const skyG = new THREE.Group(); G.add(skyG); AR.sky = skyG;
    try {
      const skyMat = new THREE.MeshBasicMaterial({ map: TEX.sky, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(186, 32, 20), skyMat); dome.rotation.y = 0.6; dome.renderOrder = -10; skyG.add(dome);
      // horizon haze ring
      const hazeMat = new THREE.MeshBasicMaterial({ color: 0xffb878, transparent: true, opacity: 0.11, side: THREE.BackSide, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
      const haze = new THREE.Mesh(new THREE.CylinderGeometry(150, 150, 26, 36, 1, true), hazeMat); haze.position.y = 18; skyG.add(haze);
      // sun disc + bloom
      const sunDir = V3(-0.62, 0.34, -0.70).normalize();
      const sunPos = sunDir.clone().multiplyScalar(160);
      const sunMat = new THREE.SpriteMaterial({ map: TEX.glow, color: 0xfff0c8, transparent: true, opacity: 0.58, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      const sun = new THREE.Sprite(sunMat); sun.position.copy(sunPos); sun.scale.set(34, 34, 1); skyG.add(sun);
      const sunCore = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffffff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
      sunCore.position.copy(sunPos); sunCore.scale.set(12, 12, 1); skyG.add(sunCore);
      // a few distant cloud sprites
      for (let i = 0; i < 7; i++) {
        const a = -2.6 + i * 0.42, r = 150;
        const cm = new THREE.SpriteMaterial({ map: TEX.dust, color: i % 2 ? 0xffd8b8 : 0xffc4a0, transparent: true, opacity: 0.17, depthWrite: false, fog: false });
        const sp = new THREE.Sprite(cm); sp.position.set(Math.cos(a) * r, 36 + (i % 3) * 9, Math.sin(a) * r); sp.scale.set(70 + (i % 3) * 26, 20 + (i % 2) * 10, 1); skyG.add(sp);
      }
      // floating golden dust motes over the arena (Points, additive; 150)
      const N = 150, dp = new Float32Array(N * 3), dph = new Float32Array(N);
      for (let i = 0; i < N; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 22; dp[i * 3] = Math.cos(a) * r; dp[i * 3 + 1] = 0.4 + Math.random() * 13; dp[i * 3 + 2] = Math.sin(a) * r; dph[i] = Math.random() * 6.28; }
      const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
      const dmat = new THREE.PointsMaterial({ map: TEX.glow, color: 0xffdca8, size: 0.17, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false, toneMapped: false });
      const motes = new THREE.Points(dgeo, dmat); skyG.add(motes); AR.motes = { pts: motes, base: dp.slice(), ph: dph, n: N, mat: dmat };
    } catch (e) { }

    /* ---------- lights (hidden with the group when arena is not shown) ---------- */
    try {
      const hemi = new THREE.HemisphereLight(0xffd9b0, 0x4a3222, 0.46); G.add(hemi);
      const sunL = new THREE.DirectionalLight(0xffcc8e, 0.90); sunL.position.set(-38, 42, -44); G.add(sunL);
      const fillL = new THREE.DirectionalLight(0x9fb6ff, 0.28); fillL.position.set(30, 24, 40); G.add(fillL);
      const tL1 = new THREE.PointLight(0xff9a44, 0.95, 46, 2); tL1.position.set(-9, 6.4, 6); G.add(tL1);
      const tL2 = new THREE.PointLight(0xff8a3a, 0.95, 46, 2); tL2.position.set(10, 6.4, -5); G.add(tL2);
      // green miniboss light (lightsaber / tightrope ignition); idle off, driven by the miniboss visuals
      const mL = new THREE.PointLight(0x59ff6b, 0, 26, 2); mL.position.set(0, 5.2, -10); G.add(mL);
      AR.lights = { hemi: hemi, sun: sunL, fill: fillL, t1: tL1, t2: tL2, mini: mL };
    } catch (e) { }

    /* ---------- merged stone/wood/iron structure ---------- */
    const bStone = new GBag(), bMarble = new GBag(), bIron = new GBag(), bWood = new GBag(), bGold = new GBag(), bPurple = new GBag(), bRed = new GBag(), bIvory = new GBag(), bDark = new GBag(), bBronze = new GBag();
    const boxG = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const cylG = (rt, rb, h, s) => new THREE.CylinderGeometry(rt, rb, h, s || 12);
    const sphG = (r, ws, hs) => new THREE.SphereGeometry(r, ws || 12, hs || 8);
    const torG = (R, r, rs, ts, arc) => new THREE.TorusGeometry(R, r, rs || 8, ts || 20, arc === undefined ? TAU : arc);

    /* podium wall (BackSide cylinder, marble) */
    const podiumMat = M_marble.clone(); podiumMat.map = TEX.marble.clone(); podiumMat.map.wrapS = podiumMat.map.wrapT = THREE.RepeatWrapping; podiumMat.map.repeat.set(16, 1); podiumMat.map.needsUpdate = true; podiumMat.side = THREE.BackSide;
    const podium = new THREE.Mesh(new THREE.CylinderGeometry(23.6, 23.6, 3.15, 72, 1, true), podiumMat); podium.position.y = 1.575; podium.name = 'podium'; G.add(podium);
    // base plinth + top cornice rings
    bStone.add(revolveGeo([[23.35, 0], [23.35, 0.5], [23.62, 0.62], [23.62, 0.0]], 72, 24, 0.4), 0, 0, 0);
    bStone.add(revolveGeo([[23.75, 3.05], [23.75, 3.2], [24.25, 3.2], [24.25, 3.05]], 72, 24, 0.3), 0, 0, 0);
    // balustrade: bottom rail, top rail, turned posts
    bStone.add(torG(23.86, 0.12, 6, 72), 0, 3.26, 0, PI / 2);
    bStone.add(torG(23.86, 0.14, 6, 72), 0, 3.96, 0, PI / 2);
    for (let i = 0; i < 72; i++) { const a = i / 72 * TAU; bStone.add(cylG(0.075, 0.1, 0.64, 6), Math.cos(a) * 23.86, 3.6, Math.sin(a) * 23.86); }

    /* columns on the podium + entablature */
    const COL_N = 16;
    for (let k = 0; k < COL_N; k++) {
      const a = k * (TAU / COL_N) + (TAU / COL_N) * 0.5;
      const x = Math.cos(a) * 24.25, z = Math.sin(a) * 24.25;
      bMarble.add(boxG(0.7, 0.2, 0.7), x, 4.06, z, 0, -a, 0);
      bMarble.add(cylG(0.2, 0.25, 2.62, 12), x, 5.47, z);
      bMarble.add(boxG(0.66, 0.18, 0.66), x, 6.86, z, 0, -a, 0);
      bMarble.add(boxG(0.8, 0.16, 0.8), x, 6.98, z, 0, -a, 0);
    }
    // entablature ring beam above the columns (annular profile, marble)
    const beamG = revolveGeo([[23.92, 6.98], [23.92, 7.56], [24.6, 7.56], [24.6, 7.36], [24.5, 7.1], [24.36, 6.98]], 64, 20, 0.5);
    bMarble.add(beamG, 0, 0, 0);
    bMarble.add(revolveGeo([[24.1, 4.02], [24.1, 4.14], [24.62, 4.14], [24.62, 4.02]], 64, 20, 0.2), 0, 0, 0); // string course at column bases

    /* tiered seating: 5 tiers (riser + tread) */
    const TIER_N = 5, TIER_R0 = 24.85, TIER_RUN = 3.25, TIER_RISE = 2.35, TIER_Y0 = 4.12;
    for (let i = 0; i < TIER_N; i++) {
      const rIn = TIER_R0 + i * TIER_RUN, rOut = rIn + TIER_RUN, yT = TIER_Y0 + i * TIER_RISE, yB = yT - TIER_RISE;
      bStone.add(revolveGeo([[rIn, yB], [rIn, yT], [rOut, yT]], 72, 18, 2), 0, 0, 0);
    }
    // top gallery wall + cornice, then the tall outer arcade wall (BackSide brick) and upper colonnade
    const topY = TIER_Y0 + TIER_N * TIER_RISE;         // 15.87
    const rTopIn = TIER_R0 + TIER_N * TIER_RUN;        // 41.1
    bStone.add(revolveGeo([[rTopIn + 0.9, topY], [rTopIn + 0.9, topY + 2.0], [rTopIn + 0.4, topY + 2.35], [rTopIn, topY + 2.0], [rTopIn, topY]], 72, 20, 1.2), 0, 0, 0);
    bStone.add(ringGeo(rTopIn - 0.2, rTopIn + 1.2, 72), 0, topY + 0.07, 0);
    const outerH = 5.6, outerY0 = topY + 2.25, outerY1 = outerY0 + outerH, rOuter = 42.6;
    const brickMat = M_brickB.clone(); brickMat.map = TEX.stone.clone(); brickMat.map.wrapS = brickMat.map.wrapT = THREE.RepeatWrapping; brickMat.map.repeat.set(18, 1.6); brickMat.map.needsUpdate = true; brickMat.side = THREE.BackSide;
    const outerWall = new THREE.Mesh(new THREE.CylinderGeometry(rOuter, rOuter, outerH, 72, 1, true), brickMat); outerWall.position.y = outerY0 + outerH / 2; outerWall.name = 'outerwall'; G.add(outerWall);
    // engaged pilasters + cornice at the top of the outer wall
    for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; bStone.add(boxG(1.0, outerH - 0.2, 1.05), Math.cos(a) * (rOuter - 0.52), outerY0 + outerH / 2, Math.sin(a) * (rOuter - 0.52), 0, -a, 0); }
    const cornY = outerY1 + 0.15;
    bStone.add(revolveGeo([[rOuter - 1.0, outerY1 - 0.15], [rOuter - 1.0, outerY1 + 0.1], [rOuter - 0.55, outerY1 + 0.34], [rOuter + 0.5, outerY1 + 0.34], [rOuter + 0.5, outerY1 - 0.15]], 72, 24, 0.4), 0, 0, 0);
    // upper colonnade (40 columns + entablature + cornice)
    const colY0 = outerY1 + 0.34, colH = 4.9;
    for (let k = 0; k < 40; k++) {
      const a = k / 40 * TAU, x = Math.cos(a) * (rOuter - 0.5), z = Math.sin(a) * (rOuter - 0.5);
      bStone.add(cylG(0.34, 0.42, colH, 8), x, colY0 + colH / 2, z);
      bStone.add(boxG(1.05, 0.24, 1.05), x, colY0 + colH + 0.12, z, 0, -a, 0);
      bStone.add(boxG(1.1, 0.26, 1.1), x, colY0 + 0.13, z, 0, -a, 0);
    }
    const entY = colY0 + colH + 0.26;
    bStone.add(revolveGeo([[rOuter - 1.15, entY], [rOuter - 1.15, entY + 0.75], [rOuter + 0.15, entY + 0.75], [rOuter + 0.15, entY + 0.5], [rOuter - 0.1, entY + 0.2]], 64, 24, 0.5), 0, 0, 0);
    bStone.add(revolveGeo([[rOuter - 1.5, entY + 0.75], [rOuter - 1.5, entY + 1.05], [rOuter + 0.8, entY + 1.05], [rOuter + 0.8, entY + 0.75]], 64, 24, 0.3), 0, 0, 0);
    const rimY = entY + 1.05;
    // masts + red pennants on the rim (colosseum velarium masts)
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * TAU + 0.13, x = Math.cos(a) * (rOuter - 0.9), z = Math.sin(a) * (rOuter - 0.9);
      bWood.add(cylG(0.09, 0.13, 3.2, 6), x, rimY + 1.6, z);
      bGold.add(sphG(0.16, 8, 6), x, rimY + 3.25, z);
      bRed.add(boxG(1.5, 0.7, 0.05), x - Math.sin(a) * 0.75 * 0 + Math.cos(a + PI / 2) * 0.78, rimY + 2.6, z + Math.sin(a + PI / 2) * 0.78, 0, -a + PI / 2, 0.06);
    }

    /* gates (N / E / S / W) */
    AR.gates = [];
    const gateDefs = [{ id: 'N', a: -PI / 2 }, { id: 'E', a: 0 }, { id: 'S', a: PI / 2 }, { id: 'W', a: PI }];
    for (let gi = 0; gi < gateDefs.length; gi++) {
      const gd = gateDefs[gi], a = gd.a;
      const gx = Math.cos(a) * 23.42, gz = Math.sin(a) * 23.42;
      const gg = new THREE.Group(); gg.position.set(gx, 0, gz); gg.lookAt(CX, 0, CZ); // local +Z faces the arena
      G.add(gg);
      // gate-local -> arena coords helper: local +Z points to the arena centre, local +X is the tangent
      const gBase = Math.atan2(-Math.cos(a), -Math.sin(a));
      const gAdd = (bag, geo, lx, ly, lz, rx, ry, rz) => {
        const c = Math.cos(a), s = Math.sin(a);
        bag.add(geo, gx - lx * s - lz * c, ly, gz + lx * c - lz * s, rx || 0, gBase + (ry || 0), rz || 0);
      };
      // frame: pilasters, entablature, pediment keystone, cornice.
      gAdd(bMarble, boxG(0.78, 4.0, 0.85), -2.28, 2.0, 0.1); gAdd(bMarble, boxG(0.78, 4.0, 0.85), 2.28, 2.0, 0.1);
      gAdd(bMarble, boxG(0.98, 0.3, 1.0), -2.28, 4.12, 0.12); gAdd(bMarble, boxG(0.98, 0.3, 1.0), 2.28, 4.12, 0.12);
      gAdd(bMarble, boxG(5.5, 0.55, 0.95), 0, 4.28, 0.12);
      gAdd(bGold, boxG(5.7, 0.14, 1.05), 0, 4.62, 0.14);
      gAdd(bMarble, boxG(0.62, 0.74, 1.0), 0, 4.42, 0.2);
      for (const sx of [-3.22, 3.22]) { gAdd(bMarble, boxG(0.72, 4.4, 0.8), sx, 2.2, 0.05); gAdd(bMarble, boxG(0.92, 0.3, 0.95), sx, 4.42, 0.08); }
      gAdd(bMarble, boxG(7.3, 0.36, 1.05), 0, 4.7, 0.08);
      gAdd(bGold, sphG(0.2, 10, 8), -3.22, 4.72, 0.6); gAdd(bGold, sphG(0.2, 10, 8), 3.22, 4.72, 0.6);
      // dark opening (plane just in front of the wall) behind the portcullis
      const dk = new THREE.Mesh(new THREE.PlaneGeometry(3.76, 3.7), M_dark); dk.position.set(0, 1.86, -0.44); gg.add(dk);
      const glowM = new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 3.4), glowM); glow.position.set(0, 1.8, -0.38); gg.add(glow);
      // portcullis (iron grid that lifts when the gate opens)
      const po = new THREE.Group(); po.position.set(0, -0.15, -0.30); gg.add(po);
      const pg = new GBag();
      for (let i = 0; i < 7; i++) { const x = -1.62 + i * 0.54; pg.add(boxG(0.12, 3.7, 0.12), x, 1.85, 0); pg.add(new THREE.ConeGeometry(0.09, 0.26, 4), x, 0.0, 0, PI, 0, 0); }
      for (let j = 0; j < 3; j++) pg.add(boxG(3.5, 0.13, 0.14), 0, 0.75 + j * 1.15, 0.02);
      const pm = pg.mesh(M_iron, 'portcullis'); po.add(pm);
      AR.gates.push({ id: gd.id, a: a, group: gg, port: po, glow: glowM, open: 0, target: 0, wx: gx, wz: gz });
    }
    const addMerged = (bag, mat, name) => { const m = bag.mesh(mat, name); if (m) G.add(m); return m; };
    addMerged(bStone, M_stone, 'stonework');
    addMerged(bMarble, M_marbleF, 'marblework');
    addMerged(bIron, M_iron, 'ironwork');
    addMerged(bWood, M_wood, 'woodwork');
    addMerged(bGold, M_gold, 'goldwork');
    addMerged(bPurple, M_purple, 'purplecloth');
    addMerged(bRed, M_red, 'redcloth');
    addMerged(bIvory, M_ivory, 'ivory');
    addMerged(bBronze, M_bronze, 'bronzework');
    addMerged(bDark, M_dark, 'darkopenings');

    /* banners on the podium wall (8 cloth planes, DoubleSide) */
    const banMats = [TEX.banRed, TEX.banPurple, TEX.banRed, TEX.banGold, TEX.banPurple, TEX.banRed, TEX.banGold, TEX.banPurple];
    for (let i = 0; i < 8; i++) {
      const a = PI / 8 + i * (PI / 4);            // midway between the columns (columns sit at 11.25° + k*22.5°, gates at k*90°)
      const x = Math.cos(a) * 23.46, z = Math.sin(a) * 23.46;
      const bm = new THREE.MeshStandardMaterial({ map: banMats[i], roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide, color: 0xf2e8d8, envMapIntensity: 0.3 });
      const b = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 4.5, 1, 5), bm);
      // gentle cloth wave in the geometry + hanging rod
      const pa = b.geometry.attributes.position;
      for (let vi = 0; vi < pa.count; vi++) { const yy = pa.getY(vi); pa.setZ(vi, Math.sin(yy * 1.3 + i) * 0.07 * (0.5 - yy / 9)); }
      pa.needsUpdate = true; b.geometry.computeVertexNormals();
      b.position.set(x, 5.05, z); b.lookAt(CX, 5.05, CZ); G.add(b);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.7, 8), M_gold);
      rod.position.set(Math.cos(a) * 23.48, 7.31, Math.sin(a) * 23.48); rod.rotation.order = 'YXZ'; rod.rotation.set(0, -(a + PI / 2), PI / 2); G.add(rod);
    }

    /* ground braziers around the arena + gate torches (flame sprites pooled in AR.torches) */
    AR.torches.length = 0;
    const brazierAngles = [];
    for (let k = 0; k < 8; k++) brazierAngles.push(k * PI / 4 + 0.16);
    for (let k = 0; k < brazierAngles.length; k++) {
      const a = brazierAngles[k], r = 22.95, x = Math.cos(a) * r, z = Math.sin(a) * r;
      // pedestal + bronze bowl added as real meshes (kept out of merged bags now that those meshes are built)
      const grp = new THREE.Group(); grp.position.set(x, 0, z); G.add(grp);
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.0, 0.86), M_stoneF); ped.position.y = 0.5; grp.add(ped);
      const pedCap = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.14, 1.02), M_marbleF); pedCap.position.y = 1.05; grp.add(pedCap);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.42, 10), M_bronze); stem.position.y = 1.33; grp.add(stem);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.24, 0.34, 14), M_bronze); bowl.position.y = 1.68; grp.add(bowl);
      const coalM = new THREE.MeshBasicMaterial({ color: 0xff7a1e, toneMapped: false, fog: false });
      const coal = new THREE.Mesh(new THREE.SphereGeometry(0.44, 12, 8), coalM); coal.scale.set(1, 0.32, 1); coal.position.y = 1.86; grp.add(coal);
      AR.torches.push({ x: x, y: 1.82, z: z, ph: k * 1.37, s: 1.0, kind: 'brazier' });
    }
    // gate sconce torches (two per gate on the flanking pilasters)
    for (let gi = 0; gi < 4; gi++) {
      const a = gateDefs[gi].a;
      for (const side of [-1, 1]) {
        const tx = Math.cos(a) * 23.42 + Math.cos(a + PI / 2) * side * 3.22 * 1.0, tz = Math.sin(a) * 23.42 + Math.sin(a + PI / 2) * side * 3.22;
        // sconce bowl on the pilaster face
        const sconce = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.1, 0.26, 10), M_bronze);
        sconce.position.set(Math.cos(a) * (23.42 - 0.62) + Math.cos(a + PI / 2) * side * 3.22, 3.92, Math.sin(a) * (23.42 - 0.62) + Math.sin(a + PI / 2) * side * 3.22);
        G.add(sconce);
        AR.torches.push({ x: sconce.position.x, y: 4.06, z: sconce.position.z, ph: gi * 2.1 + side, s: 0.72, kind: 'sconce' });
      }
    }
    // flame sprites for every torch (additive, animated in arenaTick)
    for (let i = 0; i < AR.torches.length; i++) {
      const t = AR.torches[i];
      const mkS = (col, op, sx, sy, dy) => {
        const m = new THREE.SpriteMaterial({ map: TEX.flame, color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
        const sp = new THREE.Sprite(m); sp.position.set(t.x, t.y + dy, t.z); sp.scale.set(sx * t.s, sy * t.s, 1); G.add(sp);
        return { sp: sp, m: m, sx: sx * t.s, sy: sy * t.s, dy: dy * t.s, op: op };
      };
      t.flames = [mkS(0xffb040, 0.95, 0.95, 1.7, 0.55), mkS(0xfff0c0, 0.9, 0.5, 1.05, 0.34)];
      const gm = new THREE.SpriteMaterial({ map: TEX.glow, color: 0xff8a3a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      const gl = new THREE.Sprite(gm); gl.position.set(t.x, t.y + 0.5 * t.s, t.z); gl.scale.set(3.6 * t.s, 3.6 * t.s, 1); G.add(gl); t.glow = gl; t.gm = gm;
    }

    /* crowd (instanced) */
    buildCrowd(G);

    /* VIP box (pulvinar) above the west gate */
    buildVipBox(G, { M_marbleF, M_stoneF, M_gold, M_bronze, M_wood, M_iron, M_purple, M_red, M_ivory, M_dark });

    /* weapon caches (throwing axe racks) + breakables (phase 3 air-cut targets) */
    buildCaches(G, { M_stoneF, M_wood, M_iron, M_bronze, M_gold });
    buildBreakables(G, { M_wood, M_stoneF, M_bronze, M_iron });
    buildRopes(G, { M_iron, M_gold, M_bronze, M_wood });

    // FX container (local to arena group so all FX can use local coords)
    const fxG = new THREE.Group(); fxG.name = 'gladFx'; G.add(fxG); AR.fxG = fxG;

    GS.arenaReady = true;
    return G;
  }

  /* ---------- instanced animated crowd ---------- */
  const CROWD = { n: 0, P: null, bodies: null, heads: null, arms: null, chunk: 0, time: 0 };
  function buildCrowd(G) {
    try {
      const skin = ['#e8b48a', '#d69a6a', '#b97a4f', '#8a5a3a', '#6b452c', '#f2c9a5', '#5e3d28', '#c48a5e'];
      const cloth = ['#e9e2d0', '#d9cfb8', '#c7bca6', '#f2ede2', '#b03a2e', '#8f2a2a', '#2f5d8a', '#3a7a5a', '#c98a2a', '#7a4a8a', '#5a4636', '#d9b23a', '#a84a2e', '#ece6d8', '#7fa0c0', '#9a3a52', '#3f6a64'];
      const vipC = ['#5a2a7a', '#e9e2d0', '#c9a24a', '#7a1420', '#f2ede2'];
      const list = [];
      const TIER_N = 5, TIER_R0 = 24.85, TIER_RUN = 3.25, TIER_RISE = 2.35, TIER_Y0 = 4.12;
      for (let tier = 0; tier < TIER_N; tier++) {
        for (let row = 0; row < 2; row++) {
          const r = TIER_R0 + tier * TIER_RUN + 1.15 + row * 1.42;
          const y = TIER_Y0 + tier * TIER_RISE + 0.02;
          const cnt = Math.floor(TAU * r / 1.58);
          for (let i = 0; i < cnt; i++) {
            const a = (i + (row ? 0.5 : 0)) / cnt * TAU + (Math.random() - 0.5) * 0.014;
            // leave stair aisles at the four gate axes
            const ga = ((a % (PI / 2)) + PI / 2) % (PI / 2); if (Math.min(ga, PI / 2 - ga) < 0.11) continue;
            const vip = (tier === 0 && row === 0 && Math.abs(a - PI) < 0.62);
            const rj = r + (Math.random() - 0.5) * 0.22;
            list.push({ x: Math.cos(a) * rj, y: y, z: Math.sin(a) * rj, ry: Math.atan2(Math.cos(a), Math.sin(a)), ph: Math.random() * TAU,
              bodyCol: new THREE.Color(vip ? pickOne(vipC) : pickOne(cloth)), headCol: new THREE.Color(pickOne(skin)), tier: tier, raiser: Math.random() < 0.58, jitter: Math.random(), sd: 0.8 + Math.random() * 0.6, lean: (Math.random() - 0.5) * 0.1 });
          }
        }
      }
      const n = list.length; CROWD.n = n; CROWD.P = list;
      // body geometry: seated torso (tapered lower + chest) merged manually from two primitives
      const bBag = new GBag();
      bBag.add(new THREE.BoxGeometry(0.52, 0.34, 0.46), 0, 0.17, 0.02);
      bBag.add(new THREE.CylinderGeometry(0.27, 0.25, 0.62, 7), 0, 0.6, 0.0);
      bBag.add(new THREE.SphereGeometry(0.22, 8, 6), 0, 0.9, 0.0, 0, 0, 0, 1.15, 0.42, 0.78);
      const bodyGeo = bBag.items.reduce((acc, it) => {
        const g = (it.g.index ? it.g.toNonIndexed() : it.g).clone(); g.applyMatrix4(it.m);
        if (!acc) return g;
        const a = acc, b = g; const pa = a.attributes.position.array, pb = b.attributes.position.array, na = a.attributes.normal.array, nb = b.attributes.normal.array;
        const pos = new Float32Array(pa.length + pb.length), nor = new Float32Array(na.length + nb.length);
        pos.set(pa, 0); pos.set(pb, pa.length); nor.set(na, 0); nor.set(nb, na.length);
        const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return out;
      }, null);
      bodyGeo.computeBoundingSphere();
      const crowdMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
      const bodies = new THREE.InstancedMesh(bodyGeo, crowdMat, n); bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bodies.frustumCulled = false;
      const headGeo = new THREE.SphereGeometry(0.155, 8, 6); headGeo.translate(0, 1.12, 0);
      const heads = new THREE.InstancedMesh(headGeo, crowdMat.clone(), n); heads.instanceMatrix.setUsage(THREE.DynamicDrawUsage); heads.frustumCulled = false;
      const armGeo = new THREE.BoxGeometry(0.115, 0.46, 0.115); armGeo.translate(0, -0.23, 0);
      const arms = new THREE.InstancedMesh(armGeo, crowdMat.clone(), n * 2); arms.instanceMatrix.setUsage(THREE.DynamicDrawUsage); arms.frustumCulled = false;
      for (let i = 0; i < n; i++) {
        const p = list[i];
        bodies.setColorAt(i, p.bodyCol); heads.setColorAt(i, p.headCol);
        // arms get a cloth colour slightly darker than the body (sleeves) or skin tone for togas
        _col1.copy(p.bodyCol).multiplyScalar(0.88); arms.setColorAt(i * 2, _col1); arms.setColorAt(i * 2 + 1, _col1);
      }
      try { bodies.instanceColor.needsUpdate = true; heads.instanceColor.needsUpdate = true; arms.instanceColor.needsUpdate = true; } catch (e) { }
      G.add(bodies); G.add(heads); G.add(arms);
      CROWD.bodies = bodies; CROWD.heads = heads; CROWD.arms = arms;
      // initial pose (so the first frame isn't all at origin)
      crowdWrite(0, 0, 0, n, 0);
      CROWD.bodies.instanceMatrix.needsUpdate = true; CROWD.heads.instanceMatrix.needsUpdate = true; CROWD.arms.instanceMatrix.needsUpdate = true;
    } catch (e) { console.warn('[glad] crowd', e); }
  }
  // write matrices for people [start, end): chunked updates, zero allocations
  const _cq = new THREE.Quaternion(), _ce = new THREE.Euler(), _cs = new THREE.Vector3(1, 1, 1), _cp = new THREE.Vector3(), _cm = new THREE.Matrix4(), _cm2 = new THREE.Matrix4();
  function crowdWrite(start, end, t, E) {
    const P = CROWD.P, bodies = CROWD.bodies, heads = CROWD.heads, arms = CROWD.arms;
    if (!P || !bodies) return;
    for (let i = start; i < end; i++) {
      const p = P[i];
      const ph = p.ph, sd = p.sd;
      const jump = Math.max(0, Math.sin(t * 6.2 + ph * 2.3)) * 0.26 * E * (p.raiser ? 1 : 0.35) * p.jitter;
      const bob = Math.sin(t * 2.0 * sd + ph) * (0.018 + 0.035 * E) + Math.sin(t * 1.1 + ph * 0.7) * 0.012;
      _ce.set(Math.sin(t * 1.7 * sd + ph) * 0.05 * E, p.ry, p.lean + Math.sin(t * 2.3 + ph * 1.3) * 0.05 * (0.4 + E));
      _cq.setFromEuler(_ce);
      _cp.set(p.x, p.y + bob + jump, p.z);
      bodies.setMatrixAt(i, _cm.compose(_cp, _cq, _cs));
      _ce.set(Math.sin(t * 1.9 + ph) * 0.12 * E - 0.06 * E, p.ry + Math.sin(t * 1.3 + ph * 2.1) * 0.18 * E, Math.sin(t * 2.1 + ph * 0.6) * 0.06);
      _cq.setFromEuler(_ce);
      _cp.set(p.x, p.y + bob + jump, p.z);
      heads.setMatrixAt(i, _cm.compose(_cp, _cq, _cs));
      // arms: raise overhead when excited; alternate fists pumping
      const pump = 0.5 + 0.5 * Math.sin(t * 5.4 + ph * 3.1);
      const raise = p.raiser ? Math.max(0, Math.min(1, E * 1.5 - 0.18 + 0.42 * Math.sin(t * 2.7 + ph * 1.9))) : 0;
      const rx = 0.56 + raise * 1.95 + 0.12 * pump * raise;
      const rz = 0.1 + raise * 0.3 + (p.raiser ? 0 : 0.05);
      const cy = Math.cos(p.ry), sy = Math.sin(p.ry);
      // right arm (+X shoulder)
      _ce.set(rx + (p.raiser ? 0.18 * Math.sin(t * 5.4 + ph * 3.1) * raise : 0), p.ry, rz * (1 + 0.3 * pump * raise), 'YXZ'); _cq.setFromEuler(_ce);
      _cp.set(p.x + 0.31 * cy, p.y + 0.79 + bob * 0.6 + jump, p.z - 0.31 * sy);
      arms.setMatrixAt(i * 2, _cm.compose(_cp, _cq, _cs));
      // left arm (-X shoulder)
      _ce.set(rx - (p.raiser ? 0.16 * Math.sin(t * 5.4 + ph * 3.1) * raise : 0), p.ry, -rz * (1 + 0.3 * pump * raise), 'YXZ'); _cq.setFromEuler(_ce);
      _cp.set(p.x - 0.31 * cy, p.y + 0.79 + bob * 0.6 + jump, p.z + 0.31 * sy);
      arms.setMatrixAt(i * 2 + 1, _cm.compose(_cp, _cq, _cs));
    }
  }
  function crowdTick(dt) {
    if (!CROWD.bodies || !CROWD.n) return;
    CROWD.time += dt;
    const n = CROWD.n, CH = 4, per = Math.ceil(n / CH);
    const s = CROWD.chunk % CH, a = s * per, b = Math.min(n, a + per);
    crowdWrite(a, b, CROWD.time, GS.excite);
    CROWD.bodies.instanceMatrix.needsUpdate = true; CROWD.heads.instanceMatrix.needsUpdate = true; CROWD.arms.instanceMatrix.needsUpdate = true;
    CROWD.chunk++;
  }

  /* ---------- VIP box (pulvinar) + Loan Shark dog + guards ---------- */
  const DOG = { root: null, npc: null, fallback: null, x: 0, y: 0, z: 0.72, state: 'sit', t: 0, ex: 0, eyaw: 0 };
  function buildVipBox(G, m) {
    const vipG = new THREE.Group(); vipG.position.set(VIP.x, VIP.y, 0); vipG.rotation.y = -PI / 2; G.add(vipG); AR.vip = vipG;   // arena-local coords (G already sits at CX,0,CZ)
    const add = (geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) => { const ms = new THREE.Mesh(geo, mat); ms.position.set(x, y, z); if (rx) ms.rotation.x = rx; if (ry) ms.rotation.y = ry; if (rz) ms.rotation.z = rz; if (sx != null) ms.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); vipG.add(ms); return ms; };
    const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), C = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s || 12), S = (r, w, h) => new THREE.SphereGeometry(r, w || 12, h || 8);
    // platform, fascia, parapet, gold trim (+ carved podium base anchoring the balcony to the wall & gate lintel)
    add(B(6.4, 0.38, 4.7), m.M_marbleF, 0, -0.19, -0.15);
    add(B(6.5, 0.14, 4.8), m.M_gold, 0, -0.42, -0.15);
    add(B(6.2, 1.95, 2.5), m.M_marbleF, 0, -1.36, 1.25);
    add(B(6.32, 0.14, 2.62), m.M_gold, 0, -0.42 + 0.0, 1.25, 0, 0, 0);
    add(B(6.3, 0.2, 2.6), m.M_gold, 0, -2.28, 1.25);
    for (const sx of [-2.9, 2.9]) { add(B(0.5, 1.0, 0.95), m.M_marbleF, sx, -0.86, -1.95); add(B(0.62, 0.16, 1.05), m.M_gold, sx, -0.42, -1.95); add(B(0.56, 0.18, 1.0), m.M_gold, sx, -1.34, -1.95); }
    add(B(6.4, 0.86, 0.24), m.M_marbleF, 0, 0.43, -2.38);
    add(B(6.46, 0.1, 0.3), m.M_gold, 0, 0.9, -2.38);
    add(B(6.46, 0.08, 0.3), m.M_gold, 0, 0.04, -2.38);
    // purple drape with gold fringe over the parapet front
    add(new THREE.PlaneGeometry(5.6, 0.78), new THREE.MeshStandardMaterial({ map: TEX.stripes, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide, envMapIntensity: 0.3 }), 0, 0.47, -2.515);
    for (let i = 0; i < 9; i++) add(new THREE.ConeGeometry(0.15, 0.3, 4), m.M_gold, -2.4 + i * 0.6, 0.06, -2.52, PI, 0, 0);
    // canopy columns + roof + striped awning
    for (const cx of [-2.92, 2.92]) for (const cz of [-2.3, 1.85]) {
      add(C(0.13, 0.16, 3.4, 10), m.M_ivory, cx, 1.7, cz);
      add(B(0.42, 0.18, 0.42), m.M_gold, cx, 3.44, cz); add(B(0.44, 0.16, 0.44), m.M_gold, cx, 0.08, cz);
    }
    add(B(6.9, 0.2, 4.95), m.M_marbleF, 0, 3.62, -0.2);
    add(B(7.02, 0.1, 5.05), m.M_gold, 0, 3.76, -0.2);
    add(new THREE.PlaneGeometry(5.84, 4.2), new THREE.MeshStandardMaterial({ map: TEX.stripes, roughness: 0.9, metalness: 0.02, side: THREE.DoubleSide, envMapIntensity: 0.3 }), 0, 3.5, -0.2, PI / 2, 0, 0);
    // roof crest + purple finials
    add(S(0.26, 10, 8), m.M_gold, 0, 3.95, -0.2);
    for (const cx of [-3.0, 3.0]) for (const cz of [-2.4, 1.95]) add(S(0.17, 10, 8), m.M_gold, cx, 3.9, cz);
    // back wall drapes + banners
    add(B(6.4, 3.5, 0.16), m.M_purple, 0, 1.75, 1.96);
    const banM = new THREE.MeshStandardMaterial({ map: TEX.banPurple, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.3 });
    add(new THREE.PlaneGeometry(1.5, 2.9), banM, -2.15, 1.82, 1.86, 0, PI, 0);
    add(new THREE.PlaneGeometry(1.5, 2.9), banM, 2.15, 1.82, 1.86, 0, PI, 0);
    const banR = new THREE.MeshStandardMaterial({ map: TEX.banGold, roughness: 0.9, side: THREE.DoubleSide, envMapIntensity: 0.3 });
    add(new THREE.PlaneGeometry(1.25, 2.35), banR, 0, 2.42, 1.85, 0, PI, 0);
    // side curtains (the dog exits behind the right one)
    const M_purpleDS = new THREE.MeshStandardMaterial({ color: 0x4a1a66, roughness: 0.86, side: THREE.DoubleSide });
    for (const sx of [-3.02, 3.02]) {
      const cur = add(new THREE.PlaneGeometry(1.25, 3.3, 4, 1), M_purpleDS, sx, 1.75, -0.55, 0, PI / 2, 0);
      const pa = cur.geometry.attributes.position; for (let i = 0; i < pa.count; i++) pa.setZ(i, Math.sin(pa.getX(i) * 7.5) * 0.06); pa.needsUpdate = true; cur.geometry.computeVertexNormals();
    }
    // throne (step, seat, cushion, armrests, tall back, gold frame, finials)
    add(B(2.15, 0.2, 1.55), m.M_marbleF, 0, 0.1, 0.78); add(B(2.2, 0.08, 1.6), m.M_gold, 0, 0.02, 0.78);
    add(B(1.62, 0.56, 1.08), m.M_marbleF, 0, 0.48, 0.82);
    add(B(1.48, 0.14, 0.98), m.M_purple, 0, 0.8, 0.8);
    for (const sx of [-0.83, 0.83]) {
      add(B(0.2, 0.62, 1.12), m.M_gold, sx, 0.78, 0.82); add(S(0.13, 10, 8), m.M_gold, sx, 1.12, 0.32); add(S(0.11, 10, 8), m.M_purple, sx, 1.2, 0.32);
    }
    add(B(1.86, 2.05, 0.2), m.M_marbleF, 0, 1.85, 1.32);
    add(B(1.6, 1.72, 0.1), m.M_purple, 0, 1.82, 1.2);
    add(B(1.98, 0.16, 0.28), m.M_gold, 0, 2.9, 1.32);
    for (const sx of [-0.93, 0.93]) add(B(0.14, 2.0, 0.26), m.M_gold, sx, 1.86, 1.26);
    add(S(0.18, 10, 8), m.M_gold, -0.93, 3.02, 1.32); add(S(0.18, 10, 8), m.M_gold, 0.93, 3.02, 1.32);
    // side table with coin sacks + goblets (at the left of the throne)
    add(B(0.95, 0.07, 0.7), m.M_wood, -2.05, 0.62, 0.92); add(C(0.07, 0.09, 0.6, 8), m.M_wood, -2.05, 0.32, 0.92);
    for (let i = 0; i < 3; i++) {
      const bx = -2.32 + i * 0.28, bz = 0.82 + (i % 2) * 0.22;
      add(S(0.15, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc9b184, roughness: 0.85 }), bx, 0.78, bz, 0, 0, 0, 1, 0.9, 1);
      add(C(0.06, 0.09, 0.07, 8), m.M_gold, bx, 0.9, bz);
      add(C(0.075, 0.06, 0.13, 10), m.M_gold, bx + 0.16, 0.66 + 0.03, bz + 0.12);
    }
    // a money sack on the throne corner (left behind when the Shark walks off)
    const sack = new THREE.Group(); sack.position.set(0.98, 0.9, 0.42); vipG.add(sack);
    const sk = new THREE.Mesh(S(0.21, 12, 8), new THREE.MeshStandardMaterial({ color: 0xcdb488, roughness: 0.88 })); sk.position.y = 0.17; sk.scale.set(1, 1.05, 1); sack.add(sk);
    const skN = new THREE.Mesh(C(0.05, 0.09, 0.1, 8), new THREE.MeshStandardMaterial({ color: 0xb99c6c, roughness: 0.88 })); skN.position.y = 0.38; sack.add(skN);
    const skT = new THREE.Mesh(C(0.09, 0.07, 0.03, 10), m.M_gold); skT.position.y = 0.435; sack.add(skT);
    const moneyM = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), new THREE.MeshStandardMaterial({ color: 0xffd76a, metalness: 0.9, roughness: 0.3, emissive: 0x3a2400, emissiveIntensity: 0.4 })); moneyM.position.set(0, 0.22, -0.185); moneyM.rotation.y = PI; sack.add(moneyM);
    AR.vipSack = sack;

    // Loan Shark dog (GLB costumed clone with procedural fallback + later upgrade)
    const dogRoot = new THREE.Group(); dogRoot.position.set(DOG.x, 0.9, DOG.z); vipG.add(dogRoot); DOG.root = dogRoot; AR.vipG = vipG;
    tryAttachSharkDog();

    // two praetorian guards flanking the box (procedural rigs with spear + crested helmets)
    AR.guards = [];
    try {
      for (let i = 0; i < 2; i++) {
        const sx = i ? 2.18 : -2.18;
        const gc = (typeof makeCharacter === 'function') ? makeCharacter({ procedural: true, skin: 0xc08a5e, shirt: 0x6a1a1c, pants: 0x2a2420, shoes: 0x17120e, hair: 0x15100c, eye: 0x221810, body: 'athletic', height: 1.05, hairStyle: 'buzz', top: 'jacket', bottom: 'shorts', shoeStyle: 'sneakers', belt: true }) : null;
        if (gc) {
          gc.position.set(sx, 0, -1.05); gc.rotation.y = 0; vipG.add(gc);
          const P = gc.userData.parts;
          // bronze cuirass plates + cape + crested helmet (transverse red crest)
          const br = new THREE.MeshStandardMaterial({ color: 0x8a5a2a, metalness: 0.75, roughness: 0.42, emissive: 0x1e1000, emissiveIntensity: 0.25 });
          const cuir = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 9), br); cuir.scale.set(1.18, 1.25, 0.86); cuir.position.set(0, 0.36, 0); P.torso.add(cuir);
          const cape = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.15), new THREE.MeshStandardMaterial({ color: 0x5a1220, roughness: 0.9, side: THREE.DoubleSide })); cape.position.set(0, 0.1, 0.2); P.torso.add(cape);
          const helm = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 9, 0, TAU, 0, PI * 0.62), br); helm.position.set(0, 0.09, -0.005); P.head.add(helm);
          const crest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.34), new THREE.MeshStandardMaterial({ color: 0xb01a22, roughness: 0.85 })); crest.position.set(0, 0.24, 0); P.head.add(crest);
          // spear planted upright beside the guard; right arm posed to hold the shaft
          const spear = new THREE.Group(); spear.position.set(-0.36, 0, 0.05); gc.add(spear);
          const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 2.35, 6), new THREE.MeshStandardMaterial({ color: 0x4a3018, roughness: 0.8 })); shaft.position.y = 1.18; spear.add(shaft);
          const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 6), m.M_gold); tip.position.y = 2.52; spear.add(tip);
          P.armR.rotation.set(0.62, 0, -0.22); P.forearmR.rotation.set(1.05, 0, 0); P.handR.rotation.set(0.2, 0, 0);
          P.armL.rotation.set(0.06, 0, 0.12); P.forearmL.rotation.set(0.24, 0, 0);
          gladNoCull(gc);
          AR.guards.push({ char: gc, sx: sx, ph: i * 2.1 });
        }
      }
    } catch (e) { }

    // VIP box flame sconces (sprites local to the box)
    AR.vipFlames = [];
    for (const fx of [-2.7, 2.7]) {
      const px = fx, py = 1.35, pz = -2.2;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.09, 0.2, 10), m.M_bronze); bowl.position.set(px, 1.08, pz); vipG.add(bowl);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.9, 8), m.M_bronze); pole.position.set(px, 0.55, pz); vipG.add(pole);
      for (let k = 0; k < 2; k++) {
        const fm = new THREE.SpriteMaterial({ map: TEX.flame, color: k ? 0xfff0c0 : 0xffa040, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
        const sp = new THREE.Sprite(fm); sp.position.set(px, 1.3 + k * 0.14, pz); sp.scale.set(k ? 0.34 : 0.62, k ? 0.72 : 1.12, 1); vipG.add(sp);
        AR.vipFlames.push({ sp: sp, m: fm, ph: fx + k * 1.7, bx: px, by: 1.3 + k * 0.14, bz: pz, s: k ? 0.34 : 0.62 });
      }
      const gm = new THREE.SpriteMaterial({ map: TEX.glow, color: 0xff9a44, transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      const gl = new THREE.Sprite(gm); gl.position.set(px, 1.45, pz); gl.scale.set(2.4, 2.4, 1); vipG.add(gl); AR.vipFlames.push({ sp: gl, m: gm, ph: fx, glow: true, bx: px, by: 1.45, bz: pz, s: 2.4 });
    }
  }
  function tryAttachSharkDog() {
    if (!DOG.root || DOG.npc) return false;
    try {
      if (typeof chBuildJazzyNPC !== 'function') return false;
      const npc = chBuildJazzyNPC({ scale: 1.62, costume: 'loan', name: 'ColosseumSharkJazzy' });
      if (!npc) return false;
      while (DOG.root.children.length) DOG.root.remove(DOG.root.children[0]);
      DOG.root.add(npc.root); DOG.npc = npc; DOG.fallback = null; DOG.root.visible = true; gladNoCull(npc.root);
      return true;
    } catch (e) { return false; }
  }
  function buildSharkFallback() {
    // boxy pinstripe-suit dog used only while the GLB has not loaded yet
    if (!DOG.root || DOG.root.children.length) return;
    const g = new THREE.Group(); DOG.root.add(g); DOG.fallback = g;
    const fur = new THREE.MeshStandardMaterial({ color: 0x7a4a28, roughness: 0.85 }), suit = new THREE.MeshStandardMaterial({ color: 0x15151f, roughness: 0.78 }), gold = new THREE.MeshStandardMaterial({ color: 0xe2b04a, metalness: 0.9, roughness: 0.3 }), blk = new THREE.MeshStandardMaterial({ color: 0x07070a, roughness: 0.2, metalness: 0.5 });
    const add = (geo, mat, x, y, z, sx, sy, sz) => { const ms = new THREE.Mesh(geo, mat); ms.position.set(x, y, z); if (sx != null) ms.scale.set(sx, sy, sz); g.add(ms); return ms; };
    add(new THREE.BoxGeometry(0.62, 0.48, 0.34), suit, 0, 0.62, 0);
    add(new THREE.SphereGeometry(0.24, 12, 10), fur, -0.36, 0.86, 0, 1, 1, 0.95);
    add(new THREE.BoxGeometry(0.2, 0.13, 0.22), fur, -0.56, 0.8, 0);
    add(new THREE.BoxGeometry(0.025, 0.07, 0.17), blk, -0.455, 0.9, 0);
    for (const sx of [-0.2, 0.2]) for (const sz of [-0.11, 0.11]) add(new THREE.CylinderGeometry(0.055, 0.06, 0.4, 8), fur, sx, 0.2, sz);
    add(new THREE.TorusGeometry(0.17, 0.026, 8, 20), gold, -0.38, 0.68, 0, 1, 1, 1).rotation.y = PI / 2;
    gladNoCull(g);
  }

  /* ---------- throwing-axe caches ---------- */
  function buildAxeMesh(scale) {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4524, roughness: 0.72 }), steel = new THREE.MeshStandardMaterial({ color: 0xb8c0c8, roughness: 0.3, metalness: 0.88, envMapIntensity: 1.0, emissive: 0x202830, emissiveIntensity: 0.2 }), wrap = new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.9 }), gold = new THREE.MeshStandardMaterial({ color: 0xe2b04a, roughness: 0.32, metalness: 0.9, emissive: 0x3a2200, emissiveIntensity: 0.35 });
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.05, 8), wood); haft.position.y = 0.5; g.add(haft);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.052, 0.3, 8), wrap); grip.position.y = 0.08; g.add(grip);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), gold); knob.position.y = -0.04; g.add(knob);
    // bearded axe head (extruded profile) facing +X
    const sh = new THREE.Shape(); sh.moveTo(0, 0.06); sh.lineTo(0.034, 0.08); sh.quadraticCurveTo(0.17, 0.17, 0.3, 0.23); sh.quadraticCurveTo(0.25, 0.06, 0.26, -0.15); sh.quadraticCurveTo(0.12, -0.06, 0.034, 0.0); sh.closePath();
    const hg = new THREE.ExtrudeGeometry(sh, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, steps: 1 }); hg.translate(0, 0, -0.0225);
    const head = new THREE.Mesh(hg, steel); head.position.y = 0.88; g.add(head);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.34, 0.05), new THREE.MeshBasicMaterial({ color: 0xfff2d0, toneMapped: false, fog: false })); edge.position.set(0.275, 0.92, 0); edge.rotation.z = 0.12; g.add(edge);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.05, 8), gold); band.position.y = 0.88; g.add(band);
    if (scale) g.scale.setScalar(scale);
    gladNoCull(g);
    return g;
  }
  function buildCaches(G, m) {
    AR.caches.length = 0;
    for (let i = 0; i < CACHE_SPOTS.length; i++) {
      const x = CACHE_SPOTS[i][0], z = CACHE_SPOTS[i][1];
      const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = i * 1.1; G.add(grp);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 0.7), m.M_stoneF); base.position.y = 0.17; grp.add(base);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.08, 0.8), m.M_gold); cap.position.y = 0.38; grp.add(cap);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.6), m.M_wood); rack.position.set(-0.32, 0.7, 0); grp.add(rack);
      const axe = buildAxeMesh(0.82); axe.position.set(0.08, 0.42, 0.06); axe.rotation.z = -0.42; grp.add(axe);
      const gm = new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffc860, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      const gl = new THREE.Sprite(gm); gl.position.set(0.1, 0.95, 0); gl.scale.set(1.7, 1.7, 1); grp.add(gl);
      AR.caches.push({ x: x, z: z, grp: grp, axe: axe, glow: gl, taken: false });
    }
  }
  /* ---------- breakables: wooden training posts + clay urns (sliced by the air-pressure cut) ---------- */
  function buildBreakables(G, m) {
    AR.breakG = new THREE.Group(); G.add(AR.breakG); AR.breaks.length = 0;
    for (let i = 0; i < BREAK_SPOTS.length; i++) {
      const s = BREAK_SPOTS[i], x = s[0], z = s[1], type = s[2];
      const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = i * 0.7; AR.breakG.add(grp);
      if (type === 'post') {
        const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.85 });
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.18, 10), m.M_stoneF); base.position.y = 0.09; grp.add(base);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.65, 8), wood); pole.position.y = 0.95; grp.add(pole);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.13, 0.13), wood); bar.position.y = 1.32; grp.add(bar);
        const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.11, 0.11), wood); bar2.position.y = 0.82; grp.add(bar2);
        const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.2, 8), m.M_iron); wrap.position.y = 1.32; grp.add(wrap);
      } else {
        const ter = new THREE.MeshStandardMaterial({ color: 0xb5622e, roughness: 0.72, metalness: 0.02 });
        const terD = new THREE.MeshStandardMaterial({ color: 0x8a451e, roughness: 0.8 });
        const pts = [[0.02, 0], [0.3, 0.0], [0.34, 0.06], [0.3, 0.16], [0.44, 0.48], [0.48, 0.78], [0.36, 1.08], [0.2, 1.22], [0.25, 1.34], [0.3, 1.4]].map(p => new THREE.Vector2(p[0], p[1]));
        const pot = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), ter); pot.position.y = 0.0; grp.add(pot);
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.035, 6, 18), terD); band.rotation.x = PI / 2; band.position.y = 0.78; grp.add(band);
        for (const sx of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 6, 12, PI), terD); h.position.set(sx * 0.42, 0.98, 0); h.rotation.z = sx * -0.5; grp.add(h); }
        // a couple of scrolls poking out of the urn
        for (let k = 0; k < 3; k++) { const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.7, 6), new THREE.MeshStandardMaterial({ color: 0xe2d2a8, roughness: 0.9 })); sc.position.set((k - 1) * 0.09, 1.42, (k % 2) * 0.08 - 0.04); sc.rotation.z = (k - 1) * 0.22; grp.add(sc); }
      }
      AR.breaks.push({ x: x, z: z, type: type, grp: grp, broken: false });
    }
  }
  function resetBreakables() { for (let i = 0; i < AR.breaks.length; i++) { AR.breaks[i].broken = false; AR.breaks[i].grp.visible = true; } }

  /* ---------- tightropes + anchors (arena-local): Rope A = dad's entrance above the north sand; Rope B = centre rope-dancer lane ---------- */
  function gladColTop(k) {
    const a = k * (TAU / 16) + (TAU / 16) * 0.5, R = 24.25;
    return { x: Math.cos(a) * R, y: 6.98, z: Math.sin(a) * R };
  }
  function ropeLocalAt(rope, u) {
    return { x: lerp(rope.p0.x, rope.p1.x, u), y: lerp(rope.p0.y, rope.p1.y, u) - rope.sag * 4 * u * (1 - u), z: lerp(rope.p0.z, rope.p1.z, u) };
  }
  function buildRopes(G, m) {
    const defs = {
      A: { p0: gladColTop(14), p1: gladColTop(9), sag: 2.0, r: 0.055 },
      B: { p0: gladColTop(15), p1: gladColTop(7), sag: 2.4, r: 0.06 }
    };
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0x8b6a3e, roughness: 0.94, metalness: 0.02, emissive: 0x000000 });
    const out = {};
    for (const key in defs) {
      const d = defs[key];
      try {
        const pts = [];
        for (let i = 0; i <= 44; i++) { const q = ropeLocalAt(d, i / 44); pts.push(new THREE.Vector3(q.x, q.y, q.z)); }
        const curve = new THREE.CatmullRomCurve3(pts);
        const geo = new THREE.TubeGeometry(curve, 64, d.r, 6, false);
        const posAttr = geo.attributes.position, arr = posAttr.array;
        const dx = d.p1.x - d.p0.x, dz = d.p1.z - d.p0.z, len2 = dx * dx + dz * dz || 1;
        const n = arr.length / 3, us = new Float32Array(n);
        for (let i = 0; i < n; i++) { const x = arr[i * 3] - d.p0.x, z = arr[i * 3 + 2] - d.p0.z; us[i] = Math.max(0, Math.min(1, (x * dx + z * dz) / len2)); }
        const basePos = arr.slice();
        const mesh = new THREE.Mesh(geo, ropeMat.clone()); mesh.name = 'tightrope' + key; G.add(mesh);
        const glowMat = new THREE.MeshBasicMaterial({ color: 0x66ff7a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
        const glow = new THREE.Mesh(geo, glowMat); glow.name = 'tightropeGlow' + key; glow.renderOrder = 4; G.add(glow);
        gladNoCull(mesh); gladNoCull(glow);
        // anchor brackets + ring pins at both column tops
        for (const p of [d.p0, d.p1]) {
          const grp = new THREE.Group(); grp.position.set(p.x, p.y + 0.02, p.z); G.add(grp);
          const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.14, 10), m.M_gold); cap.position.y = 0.07; grp.add(cap);
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.42, 8), m.M_iron); post.position.y = 0.3; grp.add(post);
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 14), m.M_gold); ring.position.y = 0.24; ring.rotation.x = PI / 2; grp.add(ring);
          const pin = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), m.M_bronze); pin.position.y = 0.55; grp.add(pin);
          gladNoCull(grp);
        }
        out[key] = { key: key, p0: d.p0, p1: d.p1, sag: d.sag, geo: geo, basePos: basePos, us: us, mesh: mesh, glow: glow, glowMat: glowMat, refs: 0 };
      } catch (e) { console.warn('[glad] rope', key, e); }
    }
    AR.ropes = out;
  }
  function ropeDeform(key, u0, depth, width) {
    const rope = AR.ropes && AR.ropes[key]; if (!rope || !rope.geo) return;
    const arr = rope.geo.attributes.position.array, base = rope.basePos, us = rope.us, w = Math.max(0.03, width || 0.16);
    for (let i = 0; i < us.length; i++) {
      const a = i * 3; let y = base[a + 1];
      if (depth) { const d = (us[i] - u0) / w; if (d > -2.8 && d < 2.8) y -= depth * Math.exp(-d * d); }
      arr[a + 1] = y;
    }
    rope.geo.attributes.position.needsUpdate = true;
  }
  function ropeGlowSet(key, op) {
    const rope = AR.ropes && AR.ropes[key]; if (!rope) return;
    rope.glowMat.opacity = Math.max(0, Math.min(1, op || 0));
    if (op > 0.002) rope.glowMat.color.setHex(0x66ff7a);
  }
  function ropesResetFx() {
    if (!AR.ropes) return;
    for (const k in AR.ropes) { ropeDeform(k, 0, 0, 0.16); AR.ropes[k].glowMat.opacity = 0; }
  }

  /* ================================================================================================================
     7. UI HELPERS (cinematic letterbox, captions, flash/fade, banners, cards, floating numbers, HUD sync)
     ================================================================================================================ */
  let flashAnim = null;
  function rootOn(on) { if (UI.root) UI.root.classList.toggle('on', !!on); }
  function flashFx(color, dur, peak) {
    try {
      UI.flash.style.background = color || '#ffffff';
      if (flashAnim && flashAnim.cancel) flashAnim.cancel();
      const pk = peak == null ? 1 : peak;
      if (UI.flash.animate) flashAnim = UI.flash.animate([{ opacity: 0, offset: 0 }, { opacity: pk, offset: 0.07 }, { opacity: pk * 0.5, offset: 0.34 }, { opacity: 0, offset: 1 }], { duration: dur || 450, easing: 'ease-out' });
      else { UI.flash.style.opacity = String(pk); GS._flashFB = Math.max(GS._flashFB || 0, (dur || 450) / 1000); }
    } catch (e) { try { UI.flash.style.opacity = '0'; } catch (e2) { } }
  }
  function fadeTo(op, dur, col) {
    try {
      UI.fade.style.background = col || '#000';
      UI.fade.style.transition = dur ? ('opacity ' + dur + 'ms ease') : 'none';
      UI.fade.style.opacity = String(op);
    } catch (e) { }
  }
  function letterbox(on) { try { UI.letter.classList.toggle('on', !!on); } catch (e) { } }
  function showSkip(on) { try { UI.skip.classList.toggle('on', !!on); } catch (e) { } }
  function cap(who, text) {
    try {
      if (!text) { UI.cap.classList.remove('on'); return; }
      setText(UI.capWho, who || '');
      setText(UI.capTxt, text);
      UI.capWho.style.display = who ? 'block' : 'none';
      UI.cap.classList.add('on');
    } catch (e) { }
  }
  function capWho(who, text) { cap(who, text); }
  let bannerTO = 0;
  function banner(main, sub, dur) {
    try {
      setText(UI.bannerM, main || ''); setText(UI.bannerS, sub || '');
      UI.banner.classList.remove('pop'); void UI.banner.offsetWidth; UI.banner.classList.add('pop', 'on');
      if (bannerTO) clearTimeout(bannerTO);
      bannerTO = setTimeout(() => { try { UI.banner.classList.remove('on', 'pop'); } catch (e) { } }, dur || 1900);
    } catch (e) { }
  }
  function showCard(k, n, t, s, on) {
    try {
      if (on) { setText(UI.cardK, k); setText(UI.cardN, n); setText(UI.cardT, t); setText(UI.cardS, s); UI.card.classList.add('on'); }
      else UI.card.classList.remove('on');
      try { document.body.classList.toggle('glad-card-on', !!on); } catch (e2) { }
    } catch (e) { }
  }
  function countShow(txt, go) {
    try {
      setText(UI.count, txt); UI.count.classList.toggle('go', !!go);
      UI.count.classList.remove('pop'); if (!txt) return; void UI.count.offsetWidth; UI.count.classList.add('pop');
    } catch (e) { }
  }
  function setCine(on) {
    GS.cineOn = !!on;
    try { document.body.classList.toggle('glad-cine-on', !!on); document.body.classList.toggle('glad-active', !!GS.active); } catch (e) { }
    try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = !on; } catch (e) { }
    try { if (window.__cutscene) window.__cutscene.active = !!on; } catch (e) { }
    if (on) { try { UI.bleed.classList.remove('on'); } catch (e) { } }
  }
  /* floating numbers (pooled DOM spans, JS-driven) */
  const FLOATS = [];
  for (let i = 0; i < 12; i++) {
    const el = document.createElement('span'); el.className = 'gdn'; UI.dmg.appendChild(el);
    FLOATS.push({ el: el, on: false, t: 0, dur: 0.9, x: 50, y: 50, vx: 0, vy: -70, sc: 1, cls: '' });
  }
  let floatIdx = 0;
  function floatNum(text, cls, nx, ny, sc) {
    const f = FLOATS[floatIdx = (floatIdx + 1) % FLOATS.length];
    let bx = nx == null ? 50 + (Math.random() - 0.5) * 10 : nx;
    let by = ny == null ? 42 + (Math.random() - 0.5) * 8 : ny;
    // de-overlap: stagger fresh floaters that would spawn on top of each other
    let lane = 0;
    for (let i = 0; i < FLOATS.length; i++) {
      const o = FLOATS[i]; if (!o.on || o.t > 0.42) continue;
      if (Math.abs(o.x - bx) < 14 && Math.abs(o.y - by) < 7) lane++;
    }
    if (lane > 0) { by -= Math.min(lane, 4) * 3.6; bx += (lane % 2 ? 1 : -1) * Math.min(lane, 3) * 1.8; }
    f.on = true; f.t = 0; f.dur = cls === 'info' ? 1.05 : 0.95; f.x = bx; f.y = Math.max(14, by);
    f.vx = (Math.random() - 0.5) * 22; f.vy = cls === 'info' ? -46 : -86; f.sc = sc || 1;
    f.el.className = 'gdn' + (cls ? (' ' + cls) : ''); f.el.textContent = text; f.el.style.opacity = '0';
  }
  function clearFloats() { for (let i = 0; i < FLOATS.length; i++) { const f = FLOATS[i]; f.on = false; try { f.el.style.opacity = '0'; } catch (e) { } } }
  function floatsTick(dt) {
    for (let i = 0; i < FLOATS.length; i++) {
      const f = FLOATS[i]; if (!f.on) continue;
      f.t += dt; if (f.t >= f.dur) { f.on = false; f.el.style.opacity = '0'; continue; }
      const k = f.t / f.dur, pop = f.t < 0.12 ? (0.6 + 0.55 * (f.t / 0.12)) : 1;
      f.el.style.left = f.x.toFixed(2) + 'vw'; f.el.style.top = f.y.toFixed(2) + 'vh';
      f.el.style.transform = 'translate(-50%,-50%) translate(' + (f.vx * k * 0.55).toFixed(1) + 'px,' + (f.vy * k + (1 - k) * 14).toFixed(1) + 'px) scale(' + (f.sc * pop).toFixed(3) + ')';
      f.el.style.opacity = String(k > 0.7 ? (1 - (k - 0.7) / 0.3) : Math.min(1, f.t / 0.05));
    }
  }
  /* HUD sync (writes only when the value changed) */
  const HUDC = { bar: -1, bull: false, round: null, arrow: null, name: null, sub: null, phase: null, axe: null, foe: null, php: -1, phpNum: '', bleedOn: false, bleedT: '', phpLow: false, hudOn: false, phpOn: false };
  function hudShow(on) { if (HUDC.hudOn !== !!on) { HUDC.hudOn = !!on; UI.hud.classList.toggle('on', !!on); } }
  function phpShow(on) { if (HUDC.phpOn !== !!on) { HUDC.phpOn = !!on; UI.php.classList.toggle('on', !!on); } }
  function hudSetBoss(name, sub, pct, opts) {
    opts = opts || {};
    setText(UI.name, name || ''); setText(UI.sub, sub || '');
    const p = Math.max(0, Math.min(1, pct));
    if (Math.abs(HUDC.bar - p) > 0.0015) { HUDC.bar = p; UI.bossbar.style.width = (p * 100).toFixed(2) + '%'; }
    if (HUDC.bull !== !!opts.bull) { HUDC.bull = !!opts.bull; UI.hud.classList.toggle('bull', !!opts.bull); }
    setText(UI.arrow, opts.arrow || ''), setText(UI.round, opts.round || '');
    const ph = opts.phase || ''; if (HUDC.phase !== ph) { HUDC.phase = ph; UI.phase.style.display = ph ? '' : 'none'; UI.phase.textContent = ph; UI.phase.classList.toggle('hot', !!opts.phaseHot); }
    const ax = opts.axe || ''; if (HUDC.axe !== ax) { HUDC.axe = ax; UI.pipAxe.style.display = ax ? '' : 'none'; UI.pipAxe.textContent = ax; UI.pipAxe.classList.toggle('hot', !!opts.axeHot); }
    const fo = opts.foe || ''; if (HUDC.foe !== fo) { HUDC.foe = fo; UI.pipFoe.textContent = fo; UI.pipFoe.classList.toggle('hot', !!opts.foeHot); UI.pipFoe.style.display = fo ? 'inline-block' : 'none'; }
  }
  function hudSetPlayer() {
    const m = maxHp(), hp = Math.max(0, Math.round((FIGHT && FIGHT.hp) || 0));
    const p = Math.max(0, Math.min(1, hp / m));
    if (Math.abs(HUDC.php - p) > 0.0015) { HUDC.php = p; UI.phpBar.style.width = (p * 100).toFixed(2) + '%'; }
    const s = hp + ' / ' + Math.round(m); if (HUDC.phpNum !== s) { HUDC.phpNum = s; UI.phpNum.textContent = s; }
    const low = p <= 0.3; if (HUDC.phpLow !== low) { HUDC.phpLow = low; UI.php.classList.toggle('low', low); }
    const b = GS.bleed, bon = b.t > 0 && (GS.mode === 'fight' || GS.mode === 'bossFight' || GS.mode === 'miniFight');
    if (HUDC.bleedOn !== bon) { HUDC.bleedOn = bon; UI.bleed.classList.toggle('on', bon); }
    if (bon) { const ts = b.t.toFixed(1) + 's'; if (HUDC.bleedT !== ts) { HUDC.bleedT = ts; UI.bleedT.textContent = ts; } }
  }
  function hudHideAll() { hudShow(false); phpShow(false); }

  /* ================================================================================================================
     8. FX POOLS (dust, sparks, ground rings, debris) — all local to the arena group
     ================================================================================================================ */
  const FX = { dust: [], sparks: [], rings: [], debris: [], built: false, dustI: 0, sparkI: 0, ringI: 0, debrisI: 2147483647 };
  function buildFxPools() {
    if (FX.built || !AR.fxG) return; FX.built = true; FX.debrisI = 0;
    const G = AR.fxG;
    // dust puffs (soft beige sprites)
    for (let i = 0; i < 60; i++) {
      const m = new THREE.SpriteMaterial({ map: TEX.dust, color: 0xe6cfaa, transparent: true, opacity: 0, depthWrite: false, fog: false });
      const sp = new THREE.Sprite(m); sp.visible = false; sp.renderOrder = 3; G.add(sp);
      FX.dust.push({ sp: sp, m: m, on: false, t: 0, dur: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0.6, s1: 2.2, op: 0.6 });
    }
    // sparks (additive)
    for (let i = 0; i < 56; i++) {
      const m = new THREE.SpriteMaterial({ map: TEX.spark, color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      const sp = new THREE.Sprite(m); sp.visible = false; sp.renderOrder = 6; G.add(sp);
      FX.sparks.push({ sp: sp, m: m, on: false, t: 0, dur: 0.5, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0.18, s1: 0.05, g: 6 });
    }
    // ground rings
    const ringGeo = new THREE.RingGeometry(0.86, 1.0, 56);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
      const ms = new THREE.Mesh(ringGeo, m); ms.rotation.x = -PI / 2; ms.position.y = 0.05; ms.visible = false; ms.renderOrder = 5; G.add(ms);
      FX.rings.push({ m: ms, mat: m, on: false, t: 0, dur: 0.6, x: 0, z: 0, r0: 1, r1: 8, op: 0.9, y: 0.05 });
    }
    // debris chunks (rock / wood splinters)
    const debGeos = [new THREE.DodecahedronGeometry(0.11, 0), new THREE.BoxGeometry(0.2, 0.07, 0.09), new THREE.TetrahedronGeometry(0.12, 0)];
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshStandardMaterial({ color: 0x8f7c62, roughness: 0.95, metalness: 0.02 });
      const ms = new THREE.Mesh(debGeos[i % 3], mat); ms.visible = false; ms.castShadow = false; G.add(ms);
      FX.debris.push({ m: ms, mat: mat, on: false, t: 0, dur: 1.6, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, sc: 1, bounced: false });
    }
  }
  function spawnDust(x, z, n, spread, size, y, up) {
    for (let k = 0; k < (n || 6); k++) {
      const p = FX.dust[FX.dustI = (FX.dustI + 1) % FX.dust.length]; if (!p) continue;
      const a = Math.random() * TAU, r = Math.random() * (spread || 0.6);
      p.on = true; p.t = 0; p.dur = 0.75 + Math.random() * 0.6;
      p.x = x + Math.cos(a) * r; p.y = (y == null ? 0.25 : y) + Math.random() * 0.25; p.z = z + Math.sin(a) * r;
      p.vx = Math.cos(a) * (0.6 + Math.random() * 1.6) * (spread || 0.6); p.vz = Math.sin(a) * (0.6 + Math.random() * 1.6) * (spread || 0.6); p.vy = (up == null ? 0.7 : up) * (0.4 + Math.random() * 0.8);
      p.s0 = (size || 1) * (0.55 + Math.random() * 0.4); p.s1 = (size || 1) * (1.7 + Math.random() * 1.1); p.op = 0.5 + Math.random() * 0.22;
      p.sp.position.set(p.x, p.y, p.z); p.sp.scale.set(p.s0, p.s0, 1); p.sp.visible = true; p.m.opacity = p.op; p.m.rotation = Math.random() * 6.28;
    }
  }
  function spawnSparks(x, y, z, n, color, speed, life, grav) {
    for (let k = 0; k < (n || 8); k++) {
      const p = FX.sparks[FX.sparkI = (FX.sparkI + 1) % FX.sparks.length]; if (!p) continue;
      const a = Math.random() * TAU, el = Math.random() * PI - 0.4, sp = (speed || 4) * (0.4 + Math.random() * 0.8);
      p.on = true; p.t = 0; p.dur = (life || 0.45) * (0.6 + Math.random() * 0.7);
      p.x = x; p.y = y; p.z = z;
      p.vx = Math.cos(a) * Math.cos(el) * sp; p.vy = Math.abs(Math.sin(el)) * sp + 1.0; p.vz = Math.sin(a) * Math.cos(el) * sp; p.g = grav == null ? 7 : grav;
      p.s0 = 0.16 + Math.random() * 0.16; p.s1 = 0.03; p.m.color.setHex(color == null ? 0xffd27a : color); p.m.opacity = 1;
      p.sp.position.set(x, y, z); p.sp.scale.set(p.s0, p.s0, 1); p.sp.visible = true;
    }
  }
  function spawnRing(x, z, r0, r1, dur, color, op, y) {
    const r = FX.rings[FX.ringI = (FX.ringI + 1) % FX.rings.length]; if (!r) return null;
    r.on = true; r.t = 0; r.dur = dur || 0.6; r.x = x; r.z = z; r.r0 = r0 || 0.6; r.r1 = r1 || 7; r.op = op == null ? 0.9 : op; r.y = y == null ? 0.05 : y;
    r.mat.color.setHex(color == null ? 0xffd9a0 : color); r.m.position.set(x, r.y, z); r.m.scale.set(r.r0, r.r0, 1); r.m.visible = true; r.mat.opacity = r.op;
    return r;
  }
  function spawnDebris(x, y, z, n, color, power, size) {
    for (let k = 0; k < (n || 8); k++) {
      const d = FX.debris[FX.debrisI = (FX.debrisI + 1) % FX.debris.length]; if (!d) continue;
      const a = Math.random() * TAU, sp = (power || 4) * (0.35 + Math.random() * 0.8);
      d.on = true; d.t = 0; d.dur = 1.2 + Math.random() * 0.9; d.bounced = false;
      d.x = x + (Math.random() - 0.5) * 0.4; d.y = y == null ? 0.25 : y; d.z = z + (Math.random() - 0.5) * 0.4;
      d.vx = Math.cos(a) * sp; d.vz = Math.sin(a) * sp; d.vy = 2.4 + Math.random() * (power || 4) * 0.7;
      d.wx = rnd(-9, 9); d.wy = rnd(-9, 9); d.wz = rnd(-9, 9); d.rx = Math.random() * 6; d.ry = Math.random() * 6; d.rz = 0;
      d.sc = (size || 1) * (0.6 + Math.random() * 0.8); d.mat.color.setHex(color == null ? 0x8f7c62 : color);
      d.m.position.set(d.x, d.y, d.z); d.m.rotation.set(d.rx, d.ry, d.rz); d.m.scale.setScalar(d.sc); d.m.visible = true;
    }
  }
  function fxTick(dt) {
    // dust
    for (let i = 0, n = FX.dust.length; i < n; i++) {
      const p = FX.dust[i]; if (!p.on) continue;
      p.t += dt; if (p.t >= p.dur) { p.on = false; p.sp.visible = false; continue; }
      const k = p.t / p.dur, damp = 1 - Math.exp(-dt * 3.4);
      p.vx -= p.vx * damp; p.vz -= p.vz * damp; p.vy += (0.25 - p.vy) * damp * 0.5;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const s = lerp(p.s0, p.s1, eOut(k)); p.sp.position.set(p.x, p.y, p.z); p.sp.scale.set(s, s, 1);
      p.m.opacity = p.op * (1 - k) * Math.min(1, k * 8 + 0.25);
    }
    // sparks
    for (let i = 0, n = FX.sparks.length; i < n; i++) {
      const p = FX.sparks[i]; if (!p.on) continue;
      p.t += dt; if (p.t >= p.dur) { p.on = false; p.sp.visible = false; continue; }
      p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.03) { p.y = 0.03; p.vy = Math.abs(p.vy) * 0.3; p.vx *= 0.6; p.vz *= 0.6; }
      const k = p.t / p.dur, s = lerp(p.s0, p.s1, k); p.sp.position.set(p.x, p.y, p.z); p.sp.scale.set(s, s, 1); p.m.opacity = 1 - k * k;
    }
    // rings
    for (let i = 0, n = FX.rings.length; i < n; i++) {
      const r = FX.rings[i]; if (!r.on) continue;
      r.t += dt; if (r.t >= r.dur) { r.on = false; r.m.visible = false; continue; }
      const k = eOut(r.t / r.dur), s = lerp(r.r0, r.r1, k); r.m.scale.set(s, s, 1); r.mat.opacity = r.op * (1 - k) * (1 - k * 0.3);
    }
    // debris
    for (let i = 0, n = FX.debris.length; i < n; i++) {
      const d = FX.debris[i]; if (!d.on) continue;
      d.t += dt; if (d.t >= d.dur) { d.on = false; d.m.visible = false; continue; }
      if (!d.bounced) {
        d.vy -= 15.5 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rx += d.wx * dt; d.ry += d.wy * dt; d.rz += d.wz * dt;
        if (d.y <= 0.09) { d.y = 0.09; if (Math.abs(d.vy) > 1.2) { d.vy = -d.vy * 0.34; d.vx *= 0.55; d.vz *= 0.55; d.wx *= 0.5; d.wy *= 0.5; } else { d.bounced = true; d.vx = d.vz = 0; } }
        d.m.position.set(d.x, d.y, d.z); d.m.rotation.set(d.rx, d.ry, d.rz);
      }
      if (d.t > d.dur - 0.45) d.m.scale.setScalar(d.sc * Math.max(0.001, (d.dur - d.t) / 0.45));
    }
  }

  /* ================================================================================================================
     9. MELEE WEAPON PICKUPS (fair 180°-symmetric pairs, melee only — the revolver never drops in the colosseum)
     ================================================================================================================ */
  const PICKUP_SPOTS = [[4.3, 1.6], [-4.3, -1.6], [-4.3, 1.6], [4.3, -1.6]];   // pair0 mirrored through the centre, pair1 mirrored
  function clearPickups() {
    for (let i = 0; i < GS.pickups.length; i++) {
      const p = GS.pickups[i]; try { if (p.grp && p.grp.parent) p.grp.parent.remove(p.grp); } catch (e) { }
    }
    GS.pickups.length = 0; GS.pickupsSpawned = false;
    try { if (typeof setWeapons === 'function') setWeapons([]); } catch (e) { }
  }
  // The base FIGHT.weapons map is keyed by weapon id (one world model per id), so it cannot hold two bats and
  // two crowbars at once. The arena keeps its own four pickup models + logical slots (two mirrored pairs) instead,
  // and equips the player by setting FIGHT.wpn directly, exactly like the base walk-over pickup does.
  function buildPickupVisual(k, lx, lz) {
    if (!AR.group) return null;
    const def = (typeof WEAPONS !== 'undefined' && WEAPONS[k]) ? WEAPONS[k] : { color: 0xffffff, rare: false };
    const grp = new THREE.Group(); grp.position.set(lx, 0, lz); AR.group.add(grp);
    const holder = new THREE.Group(); holder.position.y = 0.075; grp.add(holder);
    try {
      if (typeof makeWeapon === 'function') { const m = makeWeapon(k); m.rotation.set(0, 0, Math.PI / 2); m.scale.setScalar(def.rare ? 1.16 : 1.05); holder.add(m); }
    } catch (e) { }
    let ring = null, glow = null;
    try {
      const rm = new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.85, toneMapped: false, fog: false });
      ring = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.013, 8, 30), rm); ring.rotation.x = Math.PI / 2; ring.position.y = 0.014; grp.add(ring);
      const gm = new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      glow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), gm); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.006; grp.add(glow);
    } catch (e) { }
    gladNoCull(grp);
    return { grp: grp, holder: holder, ring: ring, glow: glow };
  }
  function spawnPickups(types) {
    GS.pickups.length = 0; GS.pickupId = 0;
    let n = 0;
    for (let t = 0; t < 2; t++) {
      const k = types[t] || (t ? 'crowbar' : 'bat');
      if (k === 'gun' || k === 'holy' || (typeof WEAPONS !== 'undefined' && !WEAPONS[k])) continue;
      for (let m = 0; m < 2; m++) {
        const lx = PICKUP_SPOTS[t * 2 + m][0], lz = PICKUP_SPOTS[t * 2 + m][1];
        let vis = null; try { vis = buildPickupVisual(k, lx, lz); } catch (e) { vis = null; }
        GS.pickups.push({ id: ++GS.pickupId, k: k, lx: lx, lz: lz, wx: CX + lx, wz: CZ + lz, takenBy: '', readyT: 0.35, ph: Math.random() * 6, grp: vis && vis.grp, holder: vis && vis.holder, ring: vis && vis.ring, glow: vis && vis.glow });
        n++;
      }
    }
    GS.pickupsSpawned = n > 0;
    for (let i = 0; i < GS.pickups.length; i++) {
      const p = GS.pickups[i];
      spawnRing(p.lx, p.lz, 0.3, 2.6, 0.55, 0xffd27a, 0.85);
      spawnSparks(p.lx, 0.5, p.lz, 6, 0xffe2a0, 3.2, 0.5, 9);
    }
    gsfx('pickupSpawn', 0.9); gsfx('whoosh', 0.4);
    return n;
  }
  // the opponent grabs a pickup: remove the world pickup and put the model in his right hand
  function equipOppWeapon(op, k) {
    if (!op || !op.P) return;
    const wm = (typeof makeWeapon === 'function') ? makeWeapon(k) : null;
    op.weapon = k;
    if (wm) {
      const G = (typeof wpnGrip === 'function') ? wpnGrip(k) : [-3.15, -0.20, 0.10, 0.0, -0.05, -0.02, 0.90];
      wm.position.set(G[3], G[4], G[5]); wm.rotation.set(G[0], G[1], G[2]); wm.scale.setScalar((G[6] || 0.9) * 1.04);
      gladNoCull(wm);
      op.P.handR.add(wm); op.weaponMesh = wm;
    }
  }
  function unequipOppWeapon(op, drop) {
    if (op.weaponMesh && op.P && op.P.handR) { try { op.P.handR.remove(op.weaponMesh); } catch (e) { } }
    op.weaponMesh = null; op.weapon = '';
  }
  function playerTakePickup(p) {
    if (!p || p.takenBy) return false;
    p.takenBy = 'player'; if (p.grp) p.grp.visible = false;
    try {
      if (typeof FIGHT !== 'undefined' && FIGHT) {
        const def = (typeof WEAPONS !== 'undefined' && WEAPONS[p.k]) ? WEAPONS[p.k] : null;
        FIGHT.wpn = p.k; FIGHT.ammo = (def && typeof def.ammo === 'number') ? def.ammo : 0; FIGHT.reloadT = 0;
        if (typeof refreshViewWeapon === 'function') refreshViewWeapon();
        FIGHT.hitMark = Math.max(FIGHT.hitMark || 0, 0.3);
        try { if (typeof sendFight === 'function') sendFight({ t: 'take', k: p.k, by: (typeof MP !== 'undefined' && MP && MP.myId) || 'local' }); } catch (e) { }
      }
      try { if (typeof sfx === 'function') sfx('pickup'); } catch (e) { }
    } catch (e) { }
    floatNum('ARMED · ' + ((typeof WEAPONS !== 'undefined' && WEAPONS[p.k] && WEAPONS[p.k].name) || p.k), 'info', 50, 56);
    gsfx('pickupGet', 0.8);
    return true;
  }
  function pickupsTick(dt) {
    if (!GS.pickups.length) return;
    const t = dt || 0;
    for (let i = 0; i < GS.pickups.length; i++) {
      const p = GS.pickups[i];
      if (p.grp && p.grp.visible) {
        if (p.readyT > 0) p.readyT = Math.max(0, p.readyT - t);
        p.ph = (p.ph || 0) + t;
        if (p.holder) p.holder.rotation.y += t * 1.1;
        if (p.ring) { const s = 1 + Math.sin(p.ph * 3.1) * 0.06; p.ring.scale.set(s, s, 1); }
        if (p.glow) { const gs = 1 + Math.sin(p.ph * 2.5) * 0.05; p.glow.scale.set(gs, gs, 1); }
      }
      if (p.takenBy || p.readyT > 0) continue;
      if (typeof FIGHT === 'undefined' || !FIGHT || FIGHT.wpn || FIGHT.dead || FIGHT.downed) continue;
      if (player.y >= 0.4 || (FIGHT.finisher && FIGHT.finisher.cut)) continue;
      if (Math.hypot(player.x - p.wx, player.z - p.wz) < 0.68) playerTakePickup(p);
    }
  }

  /* ================================================================================================================
     10. GAUNTLET OPPONENTS — 8 arena personas + the round 9 miniboss (ROUNDS lives at the top of the file)
     ================================================================================================================ */
  function addOppAccessories(char, acc) {
    try {
      const P = char.userData.parts; if (!P) return;
      const add = (parent, geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; if (sx != null) m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); parent.add(m); return m; };
      const clothM = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, side: THREE.DoubleSide });
      const metalM = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.8, envMapIntensity: 0.8 });
      const band = (c) => add(P.head, new THREE.BoxGeometry(0.215, 0.045, 0.225), clothM(c), 0, 0.085, 0);
      const wraps = (c) => { for (const f of [P.forearmL, P.forearmR]) add(f, new THREE.CylinderGeometry(0.052, 0.046, 0.12, 8), clothM(c), 0, -0.2, 0); };
      if (acc === 'band') { band(0xb8282e); wraps(0xe8e0d0); add(P.head, new THREE.BoxGeometry(0.05, 0.16, 0.02), clothM(0xb8282e), 0.06, 0.06, 0.105, 0, 0, 0.3); }
      else if (acc === 'scarf') { add(P.head, new THREE.BoxGeometry(0.22, 0.085, 0.23), clothM(0x2f8f96), 0, 0.0, 0.004); wraps(0xe8e0d0); add(P.torso, new THREE.BoxGeometry(0.44, 0.08, 0.3), clothM(0x2f8f96), 0, 0.03, 0); }
      else if (acc === 'shin') { band(0xb8282e); for (const k of [P.kneeL, P.kneeR]) add(k, new THREE.BoxGeometry(0.13, 0.3, 0.07), metalM(0xc9c2b4), 0, -0.12, -0.075); wraps(0xe8e0d0); }
      else if (acc === 'pauldron') { add(P.armL, new THREE.SphereGeometry(0.13, 10, 8), metalM(0x4a4640), 0, 0.03, 0, 0, 0, 0, 1.25, 0.95, 1.25); for (let i = 0; i < 3; i++) add(P.armL, new THREE.ConeGeometry(0.04, 0.15, 5), metalM(0x6a625a), 0.06 + i * 0.03, 0.12, -0.06 + i * 0.06, 0, 0, -0.5); add(P.torso, new THREE.BoxGeometry(0.62, 0.06, 0.4), clothM(0x3a2a1a), 0, 0.16, 0, 0, 0, 0.2, 1, 1, 1); }
      else if (acc === 'belt') { add(P.pelvis, new THREE.CylinderGeometry(0.205, 0.21, 0.09, 14), clothM(0x1a1410), 0, 0.02, 0, 0, 0, 0, 1.25, 1, 1.05); add(P.pelvis, new THREE.BoxGeometry(0.26, 0.17, 0.05), metalM(0xd9a840), 0, 0.02, 0.2); add(P.armL, new THREE.SphereGeometry(0.12, 10, 8), metalM(0x8a6a2a), 0, 0.03, 0, 0, 0, 0, 1.2, 0.9, 1.2); add(P.armR, new THREE.SphereGeometry(0.12, 10, 8), metalM(0x8a6a2a), 0, 0.03, 0, 0, 0, 0, 1.2, 0.9, 1.2); }
      else if (acc === 'warpaint') { for (const sx of [-0.05, 0.05]) add(P.head, new THREE.BoxGeometry(0.03, 0.11, 0.02), clothM(0x9a1a1a), sx, 0.02, -0.1); add(P.armL, new THREE.SphereGeometry(0.15, 10, 8), clothM(0x4a3424), 0, 0.04, 0, 0, 0, 0, 1.25, 1.0, 1.3); add(P.torso, new THREE.BoxGeometry(0.52, 0.2, 0.38), clothM(0x3a2a1c), 0, 0.32, 0.01); wraps(0x2a1c14); }
      else if (acc === 'mask') { add(P.head, new THREE.BoxGeometry(0.222, 0.1, 0.232), clothM(0x101016), 0, 0.005, 0.004); add(P.torso, new THREE.BoxGeometry(0.56, 0.07, 0.36), clothM(0x5a3a8a), 0, 0.3, 0, 0, 0, -0.55); add(P.forearmL, new THREE.CylinderGeometry(0.056, 0.05, 0.14, 8), metalM(0x3a3a48), 0, -0.2, 0); }
      else if (acc === 'mantle') { add(P.torso, new THREE.BoxGeometry(0.56, 0.86, 0.03), clothM(0x6a1424), -0.08, -0.02, 0.185, 0.08, 0, 0.05); add(P.torso, new THREE.BoxGeometry(0.6, 0.07, 0.06), metalM(0xd9a840), -0.03, 0.4, 0.17); add(P.armR, new THREE.SphereGeometry(0.125, 10, 8), metalM(0xb08a3a), 0, 0.03, 0, 0, 0, 0, 1.2, 0.9, 1.25); wraps(0xe8e0d0); }
      else if (acc === 'laurel') { add(P.head, new THREE.TorusGeometry(0.108, 0.016, 6, 18), metalM(0xe2b04a), 0, 0.1, 0.0, PI / 2); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; add(P.head, new THREE.ConeGeometry(0.02, 0.07, 4), metalM(0xe2b04a), Math.cos(a) * 0.12, 0.115, Math.sin(a) * 0.12, 0.7, a, 0); } add(P.torso, new THREE.BoxGeometry(0.6, 0.08, 0.38), clothM(0x7a1420), 0, 0.27, 0, 0, 0, 0.5); add(P.armL, new THREE.SphereGeometry(0.13, 10, 8), metalM(0x8a6a2a), 0, 0.035, 0, 0, 0, 0, 1.25, 0.95, 1.25); }
    } catch (e) { }
  }

  function spawnOpponent(round) {
    despawnOpponent();
    const def = ROUNDS[Math.max(0, Math.min(ROUNDS.length - 1, round - 1))];
    let char = null;
    try {
      if (typeof makeCharacter === 'function') char = makeCharacter(Object.assign({ procedural: true }, def.look));
    } catch (e) { char = null; console.warn('[glad] opponent char', e); }
    if (!char) { // minimal fallback capsule so the round is still playable
      char = new THREE.Group(); const bm = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.1, 4, 8), new THREE.MeshStandardMaterial({ color: def.look.shirt, roughness: 0.8 })); bm.position.y = 0.95; char.add(bm);
      const hm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshStandardMaterial({ color: def.look.skin, roughness: 0.8 })); hm.position.y = 1.75; char.add(hm);
      char.userData.parts = { legL: new THREE.Group(), legR: new THREE.Group(), kneeL: new THREE.Group(), kneeR: new THREE.Group(), armL: new THREE.Group(), armR: new THREE.Group(), forearmL: new THREE.Group(), forearmR: new THREE.Group(), handL: new THREE.Group(), handR: new THREE.Group(), pelvis: new THREE.Group(), torso: new THREE.Group(), head: new THREE.Group(), neck: new THREE.Group() };
    }
    addOppAccessories(char, def.acc);
    char.position.set(0, 0, CZ - SPAWN_PZ); char.rotation.y = PI; AR.group.add(char);
    gladNoCull(char);
    // soft blob shadow on the sand
    let sh = AR.opShadow;
    if (!sh) {
      const tex = (typeof shadowBlobTex !== 'undefined') ? shadowBlobTex : null;
      const m = new THREE.MeshBasicMaterial({ map: tex, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
      sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); sh.rotation.x = -PI / 2; sh.renderOrder = 2; sh.frustumCulled = false; AR.group.add(sh); AR.opShadow = sh;
    }
    sh.visible = true; sh.scale.set(1.45, 1.45, 1); sh.position.set(0, 0.03, -SPAWN_PZ);
    const op = {
      def: def, round: round, char: char, P: char.userData.parts, x: CX, z: CZ - SPAWN_PZ, y: 0, yaw: PI, hp: def.hp, maxHp: def.hp, alive: true,
      animT: 0, phase: Math.random() * 6, speed: 0, cd: 1.6, attack: null, attackN: 0, comboLeft: 0, comboGap: 0, hitReact: 0, staggerT: 0,
      blocking: false, blockT: 0, willCounter: false, guardHp: 0, guardMax: def.guard || 2, dodgeT: 0, dodgeDur: 0.3, dodgeDX: 0, dodgeDZ: 0, dodgeCd: 0,
      reactAc: -1, reactT: -1, reactRoll: 0, pickPhase: 0, pickTarget: null, wantPickup: false, enraged: false, leap: null, deadT: 0, fall: 0, _counterNow: 0, _counterType: '', attackAfterDash: '', landT: 0,
      strafeDir: Math.random() < 0.5 ? 1 : -1, strafeT: rnd(0.9, 2.0), strafeAmt: 0, seed: Math.random() * 10, flashT: 0, weapon: '', weaponMesh: null, lastThinkMove: 0, footT: 0,
      pose: { v: 0, phase: 0, strafe: 0, sprint: 0, block: false, roll: 0, rollDir: 0, hit: 0, crouch: 0, sitK: 0, loungeK: 0, carryK: 0, grounded: true, vy: 0, land: 0, combat: true, ready: false, aimGun: false, holdW: 0, action: null, localAct: null, gesture: null, time: 0, seed: 0 },
      act: { type: '', weapon: '', k: 0, style: 0, hand: 0, ac: 0 }
    };
    op.guardMax = def.guard || 2; op.guardHp = op.guardMax;
    GS.op = op; GS.target = op;
    return op;
  }
  function despawnOpponent() {
    const op = GS.op; if (!op) return;
    try { if (op.char && op.char.parent) op.char.parent.remove(op.char); } catch (e) { }
    if (AR.opShadow) AR.opShadow.visible = false;
    GS.op = null;
  }

  /* ---------- opponent combat helpers ---------- */
  function opAttackSpec(op, type) {
    const ai = op.def, w = op.weapon, wdef = (w && typeof WEAPONS !== 'undefined') ? WEAPONS[w] : null;
    let dur, hitT, range, arc, dmgMul, kb;
    if (type === 'kick') { dur = 0.64; hitT = 0.25; range = 2.2; arc = 0.55; dmgMul = 1.15; kb = 4.6; }
    else if (type === 'heavy') { dur = 0.88; hitT = 0.47; range = wdef ? 1.05 + wdef.range : 1.8; arc = 0.62; dmgMul = wdef ? 1.75 : 1.62; kb = 4.3; }
    else { dur = 0.5; hitT = 0.24; range = wdef ? 0.6 + wdef.range : 1.62; arc = 0.55; dmgMul = 1.0; kb = 2.4; }
    let dmg = ai.dmg * dmgMul * OP_DMG_MUL; if (wdef) dmg *= (ai.wSkill || 1.25); if (op.enraged) dmg *= 1.14;
    const spK = Math.max(0.84, Math.min(1.1, 2.15 / Math.max(1.5, ai.spd)));
    dur *= spK; hitT *= spK;
    return { type: type, dur: dur, hitT: hitT, range: range, arc: arc, dmg: Math.round(dmg), kb: kb, lunge: type === 'heavy' ? 1.35 : (type === 'kick' ? 0.55 : 0.4), w: w, fx: 0, fz: 0, hit: false, t: 0, moved: 0, n: 0 };
  }
  function oppPickAttack(op) {
    const ai = op.def, r = Math.random(), k = ai.kick || 0, h = ai.heavy || 0;
    if (r < k) return 'kick';
    if (r < k + h) return 'heavy';
    return 'light';
  }
  function opStartAttack(op, type) {
    const at = opAttackSpec(op, type);
    const dx = player.x - op.x, dz = player.z - op.z, d = Math.hypot(dx, dz) || 1;
    at.fx = dx / d; at.fz = dz / d; at.n = ++op.attackN;
    op.attack = at; op.blocking = false; op.leap = null;
    op.pose.lastKind = type;
    gsfx(type === 'heavy' ? 'swingBig' : 'swing', 0.55);
  }
  function oppHitCheck(op, at) {
    at.hit = true;
    const dx = player.x - op.x, dz = player.z - op.z, d = Math.hypot(dx, dz) || 1e-3;
    const dot = (dx * at.fx + dz * at.fz) / d;
    if (d > at.range + 0.55 || dot < (d < 1.05 ? -0.15 : at.arc)) { gsfx('whoosh', 0.22); return; }
    if (player.y > 1.3) { floatNum('DODGED', 'info', 50, 62); return; }
    const res = playerHurt(at.dmg, { kx: at.fx, kz: at.fz, kb: at.kb, heavy: at.type === 'heavy', blockMul: at.type === 'heavy' ? 0.3 : 0.22, shake: 0.5 });
    if (res === 'blocked' || res === 'hit') {
      try { if (typeof spawnHitFx === 'function') spawnHitFx({ x: player.x - at.fx * 0.35, y: (player.y || 0) + 1.25, z: player.z - at.fz * 0.35 }, { x: at.fx, z: at.fz }, { heavy: at.type === 'heavy', blocked: res === 'blocked', weapon: at.w || 'fist' }); } catch (e) { }
    }
  }
  function opStartBlock(op) {
    if (op.attack || op.dodgeT > 0) return;
    op.blocking = true; op.blockT = 0.7 + Math.random() * 0.55; op.guardHp = op.guardMax; op.willCounter = Math.random() < (op.def.counter || 0);
    gsfx('block', 0.22);
  }
  function opStartDodge(op, side) {
    const dx = player.x - op.x, dz = player.z - op.z, d = Math.hypot(dx, dz) || 1;
    const px = -dz / d * side, pz = dx / d * side;
    let dirX = px * 0.9 - dx / d * 0.45, dirZ = pz * 0.9 - dz / d * 0.45; const L = Math.hypot(dirX, dirZ) || 1; dirX /= L; dirZ /= L;
    // stay inside the arena: if the dash would leave it, flip the sideways component
    if (Math.hypot(op.x + dirX * 2.4, op.z + dirZ * 2.4) > 20.4) { dirX = -px * 0.9 - dx / d * 0.45; dirZ = -pz * 0.9 - dz / d * 0.45; const L2 = Math.hypot(dirX, dirZ) || 1; dirX /= L2; dirZ /= L2; }
    op.dodgeT = 0.3; op.dodgeDur = 0.3; op.dodgeDX = dirX; op.dodgeDZ = dirZ; op.blocking = false; op.willCounter = Math.random() < (op.def.counter || 0);
    op.dodgeCd = 0.8 + Math.random() * 0.8; gsfx('whoosh', 0.32);
  }
  function choosePickupFor(op, wantWeapon) {
    const prefs = op.def.wPrefs || []; let best = null, bestScore = -1e9;
    for (let i = 0; i < GS.pickups.length; i++) {
      const p = GS.pickups[i]; if (p.takenBy || p.readyT > 0) continue;
      if (wantWeapon && op.weapon === p.k) continue;
      const d = Math.hypot(p.wx - op.x, p.wz - op.z);
      const pi = prefs.indexOf(p.k);
      const score = (pi >= 0 ? 14 - pi * 4 : 0) - d * 0.6 + Math.random() * 1.5;
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return best;
  }
  function oppTakePickup(op, p) {
    if (p.takenBy) return false;
    p.takenBy = 'opp'; if (p.grp) p.grp.visible = false;
    equipOppWeapon(op, p.k); op.pickPhase = 2; op.pickTarget = null;
    floatNum((op.def.name || 'FOE') + ' GRABS ' + ((WEAPONS[p.k] && WEAPONS[p.k].name) || p.k), 'info', 50, 30);
    gsfx('pickupGet', 0.6);
    return true;
  }
  function oppEnrage(op) {
    if (op.enraged) return;
    op.enraged = true; op.def._rage = true;
    spawnRing(op.x - CX, op.z - CZ, 0.6, 4.2, 0.7, 0xff4030, 0.9);
    spawnSparks(op.x - CX, 1.2, op.z - CZ, 16, 0xff5a3a, 5, 0.6, 5);
    floatNum('ENRAGED!', 'info', 50, 36); gsfx('roar', 0.45); crowdCheer(0.6, 1.2);
  }
  function oppStartLeap(op, dx, dz, d) {
    const dist = Math.min(6.4, Math.max(2.4, d + 0.4));
    op.leap = { t: 0, dur: 0.74, sx: op.x, sz: op.z, tx: Math.max(-20, Math.min(20, player.x)), tz: Math.max(-20, Math.min(20, player.z)), h: 1.75, hit: false, dmg: Math.round(op.def.dmg * 1.35 * OP_DMG_MUL * (op.enraged ? 1.14 : 1)) };
    op.blocking = false; gsfx('leap', 0.5);
  }

  /* ---------- opponent tick: movement, decisions, attack timeline, hit reactions ---------- */
  function oppTick(dt) {
    const op = GS.op; if (!op) return;
    op.animT += dt; op.flashT = Math.max(0, op.flashT - dt);
    if (!op.alive) { oppDeadTick(op, dt); return; }
    const ai = op.def, F = FIGHT;
    op.hitReact = Math.max(0, op.hitReact - dt); op.cd = Math.max(0, op.cd - dt); op.dodgeCd = Math.max(0, op.dodgeCd - dt);
    op.strafeT -= dt; if (op.strafeT <= 0) { op.strafeT = rnd(0.9, 2.2); op.strafeDir = Math.random() < 0.5 ? 1 : -1; }
    if (ai.enrage && !op.enraged && op.hp / op.maxHp <= ai.enrage) oppEnrage(op);
    const dx = player.x - op.x, dz = player.z - op.z, d = Math.hypot(dx, dz) || 1e-3, dirx = dx / d, dirz = dz / d;
    const px = -dirz, pz = dirx;
    // player attack reaction (block / sidestep) — scheduled after the persona's reaction delay
    if (F && F.atk && F.atk.on && F.atk.ac !== op.reactAc) {
      op.reactAc = F.atk.ac; op.reactT = ai.react + rnd(0, 0.05); op.reactRoll = Math.random();
      op.reactKind = 'def'; op.reactAc2 = F.atk.ac;
    }
    if (op.reactT > -1) {
      op.reactT -= dt;
      if (op.reactT <= 0) {
        op.reactT = -1;
        const stillAttacking = F && F.atk && F.atk.on && F.atk.ac === op.reactAc2;
        if (stillAttacking && !op.attack && op.staggerT <= 0 && op.leap === null && d < 4.2) {
          if (!op.blocking && op.guardHp > 0 && !op.weapon && op.reactRoll < ai.block) opStartBlock(op);
          else if (op.dodgeT <= 0 && op.dodgeCd <= 0 && op.reactRoll < ai.block + ai.dodge && d < 3.6) opStartDodge(op, Math.random() < 0.5 ? 1 : -1);
        }
      }
    }
    let moveX = 0, moveZ = 0, wantSpeed = 0, faceX = dirx, faceZ = dirz, mode = 'idle';
    if (op.leap) {
      // pounce: arc toward the player's position at take-off
      const L = op.leap; L.t += dt; const u = Math.min(1, L.t / L.dur);
      op.x = lerp(L.sx, L.tx, u); op.z = lerp(L.sz, L.tz, u); op.y = 4 * L.h * u * (1 - u);
      faceX = (L.tx - L.sx); faceZ = (L.tz - L.sz); if (Math.abs(faceX) + Math.abs(faceZ) > 0.01) { const fl = Math.hypot(faceX, faceZ); faceX /= fl; faceZ /= fl; } else { faceX = dirx; faceZ = dirz; }
      if (u >= 1) {
        op.y = 0; const ld = Math.hypot(player.x - op.x, player.z - op.z);
        spawnDust(op.x - CX, op.z - CZ, 10, 1.0, 1.15, 0.3, 0.6); spawnRing(op.x - CX, op.z - CZ, 0.5, 3.0, 0.45, 0xffc880, 0.7);
        gsfx('land', 0.55); GS.shake = Math.max(GS.shake, 0.45);
        if (ld < 2.25 && !L.hit) playerHurt(L.dmg, { kx: dirx, kz: dirz, kb: 4.4, heavy: true, blockMul: 0.35, shake: 0.5 });
        op.leap = null; op.landT = 0.28; op.cd = rnd(ai.cdMin, ai.cdMax) * (op.enraged ? 0.72 : 1) + 0.25;
      }
    } else if (op.staggerT > 0) {
      op.staggerT -= dt; mode = 'stagger'; op.blocking = false;
      if (op.staggerT <= 0) op.cd = Math.max(op.cd, 0.25);
    } else if (op.attack) {
      const at = op.attack; at.t += dt;
      const u = Math.min(1, at.t / at.hitT); const want = at.lunge * eOut(u); const delta = want - at.moved; at.moved = want;
      op.x += at.fx * delta; op.z += at.fz * delta;
      faceX = at.fx; faceZ = at.fz;
      if (!at.hit && at.t >= at.hitT) oppHitCheck(op, at);
      if (at.t >= at.dur) {
        op.attack = null;
        if (op.comboLeft > 0 && op.alive) { op.comboLeft--; op.comboGap = 0.13; }
        else op.cd = rnd(ai.cdMin, ai.cdMax) * (op.enraged ? 0.72 : 1) * (op.weapon ? 1.08 : 1);
      }
    } else if (op.dodgeT > 0) {
      op.dodgeT -= dt; const k = Math.max(0, op.dodgeT / op.dodgeDur);
      moveX = op.dodgeDX; moveZ = op.dodgeDZ; wantSpeed = 8.6 * k + 1.6; mode = 'dodge';
      if (op.dodgeT <= 0) {
        if (op.attackAfterDash) { op._counterType = op.attackAfterDash; op._counterNow = 0.04; op.attackAfterDash = ''; op.willCounter = false; }
        else if (op.willCounter) { op.willCounter = false; if (op.cd <= 0.25) { op._counterType = ''; op._counterNow = 0.06; } }
      }
    } else {
      // combo chaining
      if (op.comboGap > 0) { op.comboGap -= dt; if (op.comboGap <= 0 && d < 2.5 + (op.weapon ? 0.5 : 0)) opStartAttack(op, oppPickAttack(op)); }
      if (!op.attack && op.comboGap <= 0) {
        // weapon pickup run: wait until the freshly dropped pickups are ready before rolling the decision once
        if (!op.weapon && op.pickPhase === 0 && GS.pickupsSpawned && (ai.wantW || 0) > 0) {
          const tgt = choosePickupFor(op, false);
          if (tgt) {
            op.pickPhase = -1;
            if (Math.random() < ai.wantW) { op.pickTarget = tgt; op.pickPhase = 1; }
          }
        }
        if (op.pickPhase === 1) {
          let pk = op.pickTarget;
          if (pk && pk.takenBy) { pk = op.pickTarget = choosePickupFor(op, false); if (!pk) op.pickPhase = -1; }
          if (op.pickPhase === 1 && pk) {
            const pdx = pk.wx - op.x, pdz = pk.wz - op.z, pd = Math.hypot(pdx, pdz) || 1;
            if (pd < 1.0) { oppTakePickup(op, pk); if (op.cd > 0.5) op.cd = 0.5; }
            else if (pd > 0.6) { moveX = pdx / pd; moveZ = pdz / pd; wantSpeed = ai.spd * 1.2; faceX = moveX; faceZ = moveZ; mode = 'pickup'; }
          }
        }
        // blocking: hold guard, counter when the player's swing ends
        if (!op.attack && op.blocking && !op.leap) {
          op.blockT -= dt; mode = 'block';
          moveX = -dirx * 0.45; moveZ = -dirz * 0.45; wantSpeed = ai.spd * 0.4;
          const pAtk = F && F.atk && F.atk.on;
          if (op.blockT <= 0 || (!pAtk && op.willCounter && op.blockT < 0.6)) {
            op.blocking = false; op.blockT = 0;
            if (!pAtk && op.willCounter && op.cd <= 0 && op.alive && d < 2.3 + (op.weapon ? 0.5 : 0)) { op.cd = 0.12; op._counterNow = 0.05; }
            op.willCounter = false;
          }
        }
        // counter / immediate attack after dodge or lunge
        if (op._counterNow > 0 && !op.attack) {
          op._counterNow -= dt;
          if (op._counterNow <= 0) {
            op._counterNow = 0;
            if (op.cd <= 0.14 && d < 2.9 + (op.weapon ? 0.5 : 0)) { op.cd = 0; opStartAttack(op, op._counterType || oppPickAttack(op)); }
            op._counterType = '';
          }
        }
        // free movement + attack decisions (when not mid-pickup/block)
        if (!op.attack && !op.blocking && op.pickPhase !== 1 && !((op._counterNow || 0) > 0)) {
          const reach = 1.72 + (op.weapon ? 0.42 : 0);
          const canKick = (ai.kick || 0) > 0, reachK = canKick ? 2.35 : reach;
          // berserker leap
          if (ai.special === 'leap' && op.cd <= 0 && d > 2.7 && d < 6.4 && Math.random() < dt * (op.enraged ? 1.35 : 0.7)) { oppStartLeap(op, dirx, dirz, d); }
          else if (op.cd <= 0 && d < (canKick && Math.random() < (ai.kick || 0) * 1.6 ? reachK + 0.25 : reach + 0.3)) {
            const type = oppPickAttack(op);
            // dualist lunge: close the gap with a quick step before a weapon swing
            if (op.weapon && (ai.special === 'lunge' || ai.special === 'feint') && d > 2.0 && d < 4.2 && op.cd <= 0 && Math.random() < 0.55) {
              op.dodgeT = 0.22; op.dodgeDur = 0.22; op.dodgeDX = dirx; op.dodgeDZ = dirz; op.willCounter = false; op.attackAfterDash = type;
            } else {
              opStartAttack(op, type);
              op.comboLeft = Math.max(0, Math.floor(Math.random() * Math.max(1, ai.combo || 1)));
            }
          } else {
            // positioning: hold the persona's preferred range, strafing around the player
            const hold = ai.hold;
            if (d > hold + 0.55) { moveX = dirx; moveZ = dirz; wantSpeed = ai.spd * (d > 5 ? 1.1 : 1); mode = 'chase'; }
            else if (d < hold - 0.65) { moveX = -dirx + px * op.strafeDir * 0.35; moveZ = -dirz + pz * op.strafeDir * 0.35; wantSpeed = ai.spd * 0.72; mode = 'back'; }
            else { moveX = px * op.strafeDir + dirx * (d - hold) * 0.4; moveZ = pz * op.strafeDir + dirz * (d - hold) * 0.4; wantSpeed = ai.spd * 0.6; mode = 'strafe'; }
            const ml = Math.hypot(moveX, moveZ) || 1; moveX /= ml; moveZ /= ml;
            // visually track the player while moving
            faceX = lerp(dirx, moveX, 0.25); faceZ = lerp(dirz, moveZ, 0.25); const fl = Math.hypot(faceX, faceZ) || 1; faceX /= fl; faceZ /= fl;
          }
        }
      }
    }
    // integrate movement + arena clamp + body separation from the player
    if (moveX || moveZ) {
      if (op.leap) { /* position driven by arc */ } else {
        const nx = op.x + moveX * wantSpeed * dt, nz = op.z + moveZ * wantSpeed * dt, rr = Math.hypot(nx - CX, nz - CZ), lim = 20.8;
        if (rr > lim) { op.x = CX + (nx - CX) * lim / rr; op.z = CZ + (nz - CZ) * lim / rr; } else { op.x = nx; op.z = nz; }
        const sdx = op.x - player.x, sdz = op.z - player.z, sd = Math.hypot(sdx, sdz);
        if (sd < 0.88 && sd > 1e-4) { const push = (0.88 - sd) * 0.7; op.x += sdx / sd * push; op.z += sdz / sd * push; }
      }
    }
    if (op.landT > 0) { op.landT -= dt; op.y = 0; }
    op.yaw += angDiff(Math.atan2(-faceX, -faceZ), op.yaw) * Math.min(1, dt * (op.attack ? 7 : 10));
    // pose
    const spdNow = op.leap ? 5 : (op.dodgeT > 0 ? 5 : wantSpeed);
    op.phase += dt * (3.6 + spdNow * 3.2);
    const P = op.pose, A = op.act;
    P.v = spdNow; P.phase = op.phase; P.time = GS.t; P.seed = op.seed;
    const rxv = Math.cos(op.yaw), rzv = -Math.sin(op.yaw), vx = moveX * wantSpeed, vz = moveZ * wantSpeed, vlen = Math.hypot(vx, vz) || 1;
    P.strafe = wantSpeed > 0.1 && (mode === 'strafe' || mode === 'back') ? Math.max(-1, Math.min(1, (vx * rxv + vz * rzv) / vlen)) * (mode === 'back' ? -0.4 : 0.8) : 0;
    P.sprint = spdNow > 2.6 ? 0.6 : 0;
    P.block = !!op.blocking; P.holdW = op.weapon ? 1 : 0;
    P.grounded = !op.leap; P.vy = op.leap ? (1 - 2 * Math.min(1, op.leap.t / op.leap.dur)) * 5.4 : 0; P.land = op.landT > 0 ? op.landT / 0.28 : 0;
    P.hit = Math.max(0, op.hitReact / 0.28);
    if (op.attack) {
      const at = op.attack; A.type = at.type === 'kick' ? 'kick' : at.type; A.weapon = op.weapon || ''; A.k = Math.min(1, at.t / at.dur); A.hand = (at.n & 1); A.ac = at.n; A.style = 0; P.action = A;
    } else P.action = null;
    try { if (typeof poseCharacter === 'function') poseCharacter(op.char, P); } catch (e) { }
    op.char.position.set(op.x - CX, op.y, op.z - CZ); op.char.rotation.y = op.yaw;
    if (AR.opShadow) { AR.opShadow.position.set(op.x - CX, 0.03, op.z - CZ); const ss = 1.45 * Math.max(0.45, 1 - op.y * 0.22); AR.opShadow.scale.set(ss, ss, 1); }
  }
  function oppDeadTick(op, dt) {
    op.deadT += dt;
    const fall = eOut(Math.min(1, op.deadT / 0.7));
    // topple backwards onto the sand with the sprawled 'downed' clip
    const P = op.pose;
    if (!op._downClip) op._downClip = { type: 'downed', k: 1, weapon: '', style: 0, hand: 0, ac: 0 };
    P.v = 0; P.time = GS.t; P.seed = op.seed; P.block = false; P.hit = 0; P.holdW = 0; P.action = op._downClip; P.grounded = true; P.land = 0; P.vy = 0;
    try { if (typeof poseCharacter === 'function') poseCharacter(op.char, P); } catch (e) { }
    op.char.position.set(op.x - CX, 0.16 * fall, op.z - CZ);
    op.char.rotation.x = fall * (PI / 2) * 0.96; op.char.rotation.y = op.yaw;
    if (AR.opShadow) { AR.opShadow.position.set(op.x - CX, 0.03, op.z - CZ); const ss = 1.5 + fall * 0.5; AR.opShadow.scale.set(ss, ss, 1); }
  }

  /* ================================================================================================================
     11. THE GLADIATOR CHAMPION — procedural 2 m sculpted-muscle rig, golden skull helmet, gladiator skirt & armour
     ================================================================================================================ */
  const GR = { root: null, joints: null };
  const GJ = {
    y: 0, bz: 0, bx: 0, bodyRx: 0, bodyRz: 0, bodyRy: 0,
    torsoX: 0, torsoY: 0, torsoZ: 0, headX: 0, headY: 0, headZ: 0,
    armLx: 0, armLy: 0, armLz: 0, foreLx: 0, foreLz: 0, handLx: 0, handLz: 0,
    armRx: 0, armRy: 0, armRz: 0, foreRx: 0, foreRz: 0, handRx: 0, handRz: 0,
    legLx: 0, legLy: 0, legLz: 0, kneeL: 0, footL: 0,
    legRx: 0, legRy: 0, legRz: 0, kneeR: 0, footR: 0,
    footLAbs: 0, footRAbs: 0
  };
  function gjReset(J) {
    J.y = 0; J.bz = 0; J.bx = 0; J.bodyRx = 0; J.bodyRz = 0; J.bodyRy = 0;
    J.torsoX = -0.06; J.torsoY = 0; J.torsoZ = 0; J.headX = 0.02; J.headY = 0; J.headZ = 0;
    J.armLx = 0.3; J.armLy = 0; J.armLz = -0.32; J.foreLx = 1.05; J.foreLz = 0; J.handLx = 0.15; J.handLz = 0;
    J.armRx = 0.35; J.armRy = 0; J.armRz = 0.34; J.foreRx = 1.15; J.foreRz = 0; J.handRx = 0.2; J.handRz = 0;
    J.legLx = 0.12; J.legLy = 0; J.legLz = -0.12; J.kneeL = -0.3; J.footL = 0;
    J.legRx = -0.1; J.legRy = 0; J.legRz = 0.12; J.kneeR = -0.28; J.footR = 0;
    J.footLAbs = -1; J.footRAbs = -1;
  }
  function buildChampionRig() {
    if (GR.root) return GR.root;
    const G = new THREE.Group(); G.name = 'champion'; G.visible = false; G.rotation.order = 'YXZ'; AR.group.add(G); GR.root = G;
    const M = {
      skin: gMat({ color: 0xb06a3c, roughness: 0.5, metalness: 0.02, envMapIntensity: 0.5 }),
      skinDk: gMat({ color: 0x8a4e28, roughness: 0.56, metalness: 0.02, envMapIntensity: 0.4 }),
      skinHi: gMat({ color: 0xc47c48, roughness: 0.46, metalness: 0.02, envMapIntensity: 0.5 }),
      gold: gMat({ color: 0xe6b23e, roughness: 0.28, metalness: 0.92, emissive: 0x3a2000, emissiveIntensity: 0.4, envMapIntensity: 1.1 }),
      goldHi: gMat({ color: 0xf6d98a, roughness: 0.24, metalness: 0.9, emissive: 0x4a3000, emissiveIntensity: 0.42 }),
      goldDk: gMat({ color: 0x9a6c22, roughness: 0.36, metalness: 0.9 }),
      bronze: gMat({ color: 0x8a5a28, roughness: 0.4, metalness: 0.85, envMapIntensity: 0.9 }),
      leather: gMat({ color: 0x4a2c18, roughness: 0.86 }),
      leatherDk: gMat({ color: 0x281710, roughness: 0.9 }),
      red: gMat({ color: 0x8f161c, roughness: 0.86 }),
      redDk: gMat({ color: 0x5a0d12, roughness: 0.9 }),
      iron: gMat({ color: 0x34343a, roughness: 0.45, metalness: 0.85 }),
      dark: new THREE.MeshBasicMaterial({ color: 0x0a0504 }),
      eye: new THREE.MeshBasicMaterial({ color: 0xff4a22, toneMapped: false })
    };
    GR.mats = M;
    const SP = (r, ws, hs) => new THREE.SphereGeometry(r, ws || 12, hs || 8);
    const CY = (rt, rb, h, s, open) => new THREE.CylinderGeometry(rt, rb, h, s || 10, 1, !!open);
    const BX = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    const TR = (R, r, rs, ts, arc) => new THREE.TorusGeometry(R, r, rs || 6, ts || 14, arc === undefined ? TAU : arc);
    const CN = (r, h, s) => new THREE.ConeGeometry(r, h, s || 6);
    const add = (parent, geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0);
      m.rotation.order = 'YXZ'; if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
      if (sx != null) m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz);
      parent.add(m); return m;
    };
    const body = new THREE.Group(); G.add(body); GR.body = body;
    /* ---------------- hips / pelvis / skirt ---------------- */
    const hips = new THREE.Group(); hips.position.set(0, 1.0, 0); body.add(hips); GR.hips = hips;
    add(hips, SP(0.205, 14, 10), M.skin, 0, 0.02, 0, 0, 0, 0, 1.08, 0.86, 0.92);                     // pelvis core
    add(hips, SP(0.1, 10, 8), M.skinDk, 0, 0.08, -0.08, 0, 0, 0, 1.25, 0.9, 0.7);                    // lower abdomen V
    for (const sx of [-1, 1]) {
      add(hips, SP(0.125, 10, 8), M.skinDk, sx * 0.092, -0.025, 0.112, 0, 0, 0, 1.0, 0.95, 0.78);   // glutes
      add(hips, SP(0.095, 10, 8), M.skin, sx * 0.2, 0.08, 0.0, 0, 0, 0, 0.85, 1.1, 0.9);             // hip flexor / oblique insert
      add(hips, CN(0.032, 0.11, 5), M.skin, sx * 0.2, 0.04, -0.1, 0.2, 0, sx * 0.3);                 // V-taper line
    }
    // leather belt + gold buckle + studs
    add(hips, CY(0.213, 0.222, 0.085, 18), M.leather, 0, 0.15, 0, 0, 0, 0, 1.08, 1, 0.93);
    add(hips, BX(0.15, 0.125, 0.05), M.gold, 0, 0.15, -0.205);
    add(hips, BX(0.07, 0.055, 0.06), M.goldHi, 0, 0.15, -0.212);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.4; add(hips, SP(0.017, 6, 5), M.goldHi, Math.sin(a) * 0.228, 0.15, -Math.cos(a) * 0.196); }
    // gladiator skirt (pteruges): leather studded strips + front/back crimson cloth
    const skirt = new THREE.Group(); skirt.position.set(0, 0.1, 0); hips.add(skirt); GR.skirt = skirt; GR.skirtStrips = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU, fx = Math.abs(angDiff(a, 0)) / PI;               // 0 = front, 1 = back
      const len = lerp(0.44, 0.34, fx) + ((i & 1) ? 0.02 : 0);
      const sg = new THREE.Group(); sg.position.set(Math.sin(a) * 0.232, 0.04, -Math.cos(a) * 0.2); sg.rotation.order = 'YXZ'; sg.rotation.y = -a; sg.rotation.x = 0.15; skirt.add(sg);
      add(sg, BX(0.088, len, 0.028), (i & 1) ? M.leather : M.leatherDk, 0, -len / 2, 0);
      add(sg, BX(0.094, 0.04, 0.034), M.leatherDk, 0, -0.04, 0);
      add(sg, SP(0.02, 6, 5), M.goldHi, 0, -len + 0.035, -0.006);
      add(sg, BX(0.06, 0.012, 0.032), M.goldDk, 0, -len * 0.55, 0);
      GR.skirtStrips.push({ g: sg, bx: 0.15, a: a });
    }
    // front loincloth (crimson with gold trim) + back cloth — separate pivots so they sway
    GR.loinF = new THREE.Group(); GR.loinF.position.set(0, 0.06, -0.228); hips.add(GR.loinF);
    add(GR.loinF, BX(0.215, 0.62, 0.022), M.red, 0, -0.31, -0.012); add(GR.loinF, BX(0.235, 0.05, 0.03), M.gold, 0, -0.6, -0.012); add(GR.loinF, BX(0.04, 0.56, 0.03), M.goldDk, 0, -0.31, -0.014);
    GR.loinF.rotation.x = -0.12;
    GR.loinB = new THREE.Group(); GR.loinB.position.set(0, 0.06, 0.215); hips.add(GR.loinB);
    add(GR.loinB, BX(0.26, 0.52, 0.022), M.redDk, 0, -0.26, 0.012); add(GR.loinB, BX(0.28, 0.045, 0.03), M.gold, 0, -0.5, 0.012);
    GR.loinB.rotation.x = 0.14;

    /* ---------------- torso (sculpted abs, pecs, lats, traps) ---------------- */
    const torso = new THREE.Group(); torso.position.set(0, 0.08, 0); hips.add(torso); GR.torso = torso;
    add(torso, SP(0.2, 14, 10), M.skinDk, 0, 0.1, 0, 0, 0, 0, 0.95, 1.12, 0.74);                       // abdomen core
    for (let r = 0; r < 3; r++) for (const sx of [-1, 1]) {
      add(torso, SP(0.05, 10, 8), M.skinHi, sx * 0.052, 0.02 + r * 0.078, -0.138 + r * 0.002, 0, 0, 0, 1.08, 0.95, 0.62);   // rectus abdominis
      add(torso, SP(0.04, 8, 6), M.skin, sx * 0.062, 0.02 + r * 0.078, -0.06, 0, 0, 0, 0.9, 1.05, 0.7);
    }
    for (const sx of [-1, 1]) {
      add(torso, SP(0.058, 8, 6), M.skin, sx * 0.15, 0.08, -0.065, 0, 0, 0, 0.95, 1.25, 0.72);        // obliques
      add(torso, SP(0.05, 8, 6), M.skin, sx * 0.165, 0.18, -0.05, 0, 0, 0, 0.9, 1.15, 0.7);           // serratus
      add(torso, SP(0.05, 8, 6), M.skin, sx * 0.172, 0.26, -0.035, 0, 0, 0, 0.9, 1.1, 0.7);
    }
    add(torso, SP(0.26, 16, 12), M.skin, 0, 0.37, 0.01, 0, 0, 0, 1.04, 1.0, 0.78);                     // ribcage / chest core
    for (const sx of [-1, 1]) {
      add(torso, SP(0.135, 14, 10), M.skinHi, sx * 0.118, 0.425, -0.118, 0.12, sx * 0.1, 0, 1.06, 0.86, 0.62);   // pectoral
      add(torso, SP(0.11, 12, 8), M.skin, sx * 0.115, 0.35, -0.13, -0.2, 0, 0, 1.06, 0.56, 0.52);    // lower pec
      add(torso, SP(0.115, 12, 10), M.skin, sx * 0.2, 0.3, 0.045, 0, 0, sx * -0.25, 0.72, 1.35, 0.84);        // latissimus
      add(torso, SP(0.06, 10, 8), M.skin, sx * 0.11, 0.575, 0.035, 0, 0, sx * 1.12, 1.0, 1.9, 1.15);  // trapezius
    }
    add(torso, SP(0.14, 12, 9), M.skinHi, 0, 0.4, -0.155, 0, 0, 0, 1.55, 0.42, 0.32);                  // pec shelf highlight
    add(torso, SP(0.2, 12, 10), M.skinDk, 0, 0.36, 0.115, 0, 0, 0, 0.96, 1.22, 0.52);                  // upper-back mass
    add(torso, SP(0.09, 10, 8), M.skin, 0, 0.24, 0.135, 0, 0, 0, 0.8, 1.5, 0.55);                      // erector spinae ridge
    add(torso, SP(0.05, 10, 8), M.skinDk, 0, 0.12, -0.142, 0, 0, 0, 0.5, 1.5, 0.4);                    // linea alba groove shadow
    add(torso, CY(0.088, 0.105, 0.16, 12), M.skin, 0, 0.65, 0.01);                                       // neck
    // leather baldric across the chest + back + gold medallion
    const strap = add(torso, BX(0.085, 0.92, 0.03), M.leather, 0.0, 0.35, -0.168, 0, 0, 0.66); strap.rotation.order = 'ZYX'; strap.scale.set(1, 1, 0.7);
    add(torso, BX(0.085, 0.9, 0.03), M.leather, 0, 0.35, 0.168, 0, 0, -0.66);
    for (let i = 0; i < 5; i++) add(torso, SP(0.016, 6, 5), M.goldHi, 0.2 - i * 0.1, 0.2 + i * 0.085, -0.185, 0, 0, 0, 1, 1, 0.5);
    add(torso, CY(0.06, 0.06, 0.022, 14), M.gold, -0.02, 0.24, -0.2, PI / 2, 0, 0);                     // chest medallion
    add(torso, SP(0.024, 6, 5), M.redDk, -0.02, 0.24, -0.215, PI / 2, 0, 0);

    /* ---------------- head + golden skull helmet ---------------- */
    const head = new THREE.Group(); head.position.set(0, 0.69, 0); torso.add(head); GR.head = head;
    add(head, SP(0.105, 12, 10), M.skin, 0, 0.09, 0, 0, 0, 0, 0.94, 1.08, 1.0);
    add(head, SP(0.08, 10, 8), M.skinDk, 0, 0.03, -0.035, 0, 0, 0, 0.95, 0.85, 0.9);
    const helm = new THREE.Group(); head.add(helm); GR.helm = helm;
    // dark inner lining so nothing reads as gaps behind the face grille
    add(helm, SP(0.132, 14, 10), M.dark, 0, 0.1, 0.0, 0, 0, 0, 0.98, 1.02, 1.08);
    // cranium dome (gold) — sphere cap with a polished brow edge
    add(helm, new THREE.SphereGeometry(0.148, 20, 14, 0, TAU, 0, PI * 0.6), M.gold, 0, 0.115, 0.004, 0.06, 0, 0, 1.0, 1.03, 1.06);
    add(helm, TR(0.146, 0.018, 6, 22), M.goldDk, 0, 0.14, 0.0, PI / 2 + 0.12, 0, 0, 1.0, 1.06, 1.0); // brow rim band
    add(helm, BX(0.236, 0.046, 0.06), M.gold, 0, 0.148, -0.118);                                       // brow ridge
    for (const sx of [-1, 1]) {
      add(helm, BX(0.11, 0.036, 0.055), M.gold, sx * 0.082, 0.168, -0.114, 0, 0, sx * 0.3);          // angry brow arch
      // eye sockets (deep black) + glowing red pupils + bloom sprite
      add(helm, SP(0.048, 12, 9), M.dark, sx * 0.058, 0.098, -0.122, 0, 0, 0, 0.92, 0.86, 0.5);
      add(helm, SP(0.05, 12, 9), M.goldDk, sx * 0.06, 0.1, -0.106, 0, 0, 0, 1.05, 0.98, 0.42);
      add(helm, SP(0.02, 8, 6), M.eye, sx * 0.058, 0.096, -0.143, 0, 0, 0, 1.1, 0.85, 0.6);
      const em = new THREE.SpriteMaterial({ map: TEX.glow, color: 0xff5a2a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      const es = new THREE.Sprite(em); es.position.set(sx * 0.058, 0.096, -0.155); es.scale.set(0.16, 0.12, 0.1); helm.add(es); GR.eyeSprites = GR.eyeSprites || []; GR.eyeSprites.push(em);
      // cheekbone plates + side cheek guards
      add(helm, BX(0.06, 0.038, 0.075), M.goldHi, sx * 0.092, 0.058, -0.102, 0, sx * 0.55, sx * 0.25);
      add(helm, BX(0.034, 0.17, 0.2), M.gold, sx * 0.132, 0.035, 0.012, 0, sx * 0.1, sx * -0.05);
      add(helm, BX(0.04, 0.03, 0.2), M.goldDk, sx * 0.134, 0.11, 0.012);
      add(helm, SP(0.017, 6, 5), M.goldHi, sx * 0.152, 0.035, -0.06);
    }
    // nasal cavity (dark inverted triangle) + upper jaw / teeth grille
    add(helm, CN(0.04, 0.075, 3), M.dark, 0, 0.052, -0.146, PI, 0, 0, 1.0, 1.0, 0.5);
    add(helm, BX(0.21, 0.035, 0.06), M.gold, 0, 0.018, -0.118);                                        // upper gum bar
    for (let i = 0; i < 7; i++) {
      const tx = -0.075 + i * 0.025, tz = -0.132 + Math.abs(tx) * 0.22;
      add(helm, BX(0.021, 0.052, 0.028), M.goldHi, tx, -0.016, tz, 0.08, 0, 0);                       // upper teeth
    }
    // lower jaw guard (U-shaped gold bar) + lower teeth
    add(helm, BX(0.2, 0.05, 0.06), M.gold, 0, -0.085, -0.108);
    for (const sx of [-1, 1]) add(helm, BX(0.05, 0.055, 0.22), M.gold, sx * 0.095, -0.075, -0.02, 0, sx * 0.35, 0);
    for (let i = 0; i < 7; i++) {
      const tx = -0.068 + i * 0.0227, tz = -0.128 + Math.abs(tx) * 0.22;
      add(helm, BX(0.018, 0.042, 0.026), M.goldHi, tx, -0.052, tz, -0.08, 0, 0);                      // lower teeth
    }
    add(helm, BX(0.05, 0.05, 0.05), M.dark, 0, -0.05, -0.11, 0.2, 0, 0, 0.82, 0.6, 0.45);              // mouth gap shadow
    // helmet crest: gold ridge + swept crimson horsehair plume (front -> back)
    add(helm, BX(0.05, 0.045, 0.33), M.gold, 0, 0.272, 0.02, 0.05, 0, 0);
    const plume = new THREE.Group(); helm.add(plume); GR.plume = plume;
    for (let i = 0; i < 9; i++) {
      const u = i / 8, pz = lerp(-0.115, 0.195, u), py = 0.285 + Math.sin(u * PI) * 0.075, ang = lerp(0.72, -0.62, u) + Math.sin(u * PI) * 0.2;
      add(plume, BX(0.05, 0.15 + Math.sin(u * PI) * 0.09, 0.062), (i & 1) ? M.red : M.redDk, 0, py, pz, ang, 0, 0);
    }
    add(plume, SP(0.035, 8, 6), M.goldHi, 0, 0.292, -0.128, 0, 0, 0, 1, 0.7, 1.1);

    /* ---------------- arms ---------------- */
    const mkArm = (sx, side) => {
      const arm = new THREE.Group(); arm.position.set(sx * 0.272, 0.5, 0); torso.add(arm);
      // deltoids (3 heads)
      add(arm, SP(0.112, 14, 10), M.skin, 0, 0.005, 0, 0, 0, 0, 1.14, 1.06, 1.12);
      add(arm, SP(0.078, 10, 8), M.skinHi, sx * 0.015, 0.025, -0.06, 0, 0, 0, 1.05, 1.0, 0.95);
      add(arm, SP(0.078, 10, 8), M.skinDk, -sx * 0.01, -0.02, 0.062, 0, 0, 0, 1.0, 1.05, 0.95);
      // upper arm: core + biceps + triceps
      add(arm, CY(0.084, 0.078, 0.3, 12), M.skinDk, 0, -0.2, 0);
      add(arm, SP(0.09, 12, 9), M.skinHi, 0, -0.185, -0.034, 0, 0, 0, 0.92, 1.38, 0.92);
      add(arm, SP(0.085, 12, 9), M.skin, 0, -0.2, 0.042, 0, 0, 0, 0.92, 1.42, 0.88);
      add(arm, SP(0.068, 10, 8), M.skin, 0, -0.1, -0.012, 0, 0, 0, 1.0, 0.75, 1.0);
      const fore = new THREE.Group(); fore.position.set(0, -0.36, 0); arm.add(fore);
      add(fore, SP(0.07, 10, 8), M.skinDk, 0, 0, 0);                                           // elbow
      add(fore, CY(0.062, 0.048, 0.3, 12), M.skinDk, 0, -0.17, 0);
      add(fore, SP(0.075, 10, 8), M.skinHi, 0, -0.09, -0.014, 0, 0, 0, 0.95, 1.32, 0.95);      // brachioradialis
      add(fore, SP(0.062, 10, 8), M.skin, 0, -0.125, 0.026, 0, 0, 0, 0.9, 1.2, 0.88);          // extensors
      // bracer (bronze cuff, gold rings + studs; right arm gets the champion's ornate one)
      add(fore, CY(0.072, 0.064, 0.165, 14), side === 'R' ? M.bronze : M.leather, 0, -0.24, 0);
      add(fore, TR(0.071, 0.012, 6, 14), M.gold, 0, -0.165, 0, PI / 2);
      add(fore, TR(0.065, 0.011, 6, 14), M.gold, 0, -0.315, 0, PI / 2);
      if (side === 'R') { add(fore, BX(0.03, 0.13, 0.02), M.goldHi, 0, -0.24, -0.072); for (let i = 0; i < 3; i++) add(fore, SP(0.014, 6, 5), M.goldHi, sx * 0.066, -0.19 - i * 0.05, 0.01); }
      const hand = new THREE.Group(); hand.position.set(0, -0.34, 0); fore.add(hand);
      add(hand, CY(0.052, 0.056, 0.06, 10), M.leather, 0, 0.035, 0);
      add(hand, SP(0.068, 10, 8), M.skinHi, 0, -0.055, -0.004, 0, 0, 0, 1.0, 1.05, 1.08);
      for (let i = 0; i < 4; i++) add(hand, SP(0.024, 6, 5), M.skin, -0.045 + i * 0.03, -0.045, -0.068);
      add(hand, SP(0.03, 6, 5), M.skin, sx * -0.06, -0.075, -0.03, 0, 0, 0, 0.9, 1.2, 1.0);
      return { arm: arm, fore: fore, hand: hand };
    };
    const AL = mkArm(-1, 'L'), ARr = mkArm(1, 'R');
    GR.armL = AL.arm; GR.foreL = AL.fore; GR.handL = AL.hand; GR.armR = ARr.arm; GR.foreR = ARr.fore; GR.handR = ARr.hand;
    // shoulder pauldron (left) + harness strap knot
    add(GR.armL, SP(0.132, 14, 10), M.bronze, -0.012, 0.05, 0, 0, 0, -0.25, 1.2, 0.9, 1.22);
    add(GR.armL, TR(0.128, 0.016, 6, 16), M.gold, -0.012, 0.03, 0, PI / 2, 0, -0.25, 1.18, 1.18, 1.0);
    add(GR.armL, SP(0.04, 8, 6), M.goldHi, -0.02, 0.165, 0);
    for (let i = 0; i < 3; i++) add(GR.armL, CN(0.03, 0.13, 5), M.gold, -0.095 - i * 0.01, 0.05 - i * 0.055, -0.075 + i * 0.075, 0.2, 0, 0.85);
    // right shoulder strap (leather)
    add(GR.armR, TR(0.11, 0.022, 6, 14), M.leather, 0.0, 0.02, 0, PI / 2, 0, 0.2, 1.1, 1.1, 1.0);
    // weapon anchor: +Y of the weapon model points along the hand's -Y axis (beyond the fist)
    const wpnG = new THREE.Group(); wpnG.position.set(0, -0.07, -0.01); wpnG.rotation.x = PI; GR.handR.add(wpnG); GR.wpnG = wpnG;
    const wpnL = new THREE.Group(); wpnL.position.set(0, -0.07, -0.01); wpnL.rotation.x = PI; GR.handL.add(wpnL); GR.wpnL = wpnL;

    /* ---------------- legs ---------------- */
    const mkLeg = (sx, side) => {
      const leg = new THREE.Group(); leg.position.set(sx * 0.135, -0.03, 0); hips.add(leg);
      add(leg, CY(0.122, 0.098, 0.42, 12), M.skinDk, 0, -0.23, 0);
      add(leg, SP(0.125, 14, 10), M.skinHi, 0, -0.2, -0.042, 0, 0, 0, 0.95, 1.5, 0.95);          // quadriceps
      add(leg, SP(0.085, 10, 8), M.skin, sx * 0.058, -0.17, -0.012, 0, 0, 0, 0.86, 1.36, 0.92);   // vastus lateralis
      add(leg, SP(0.065, 10, 8), M.skinHi, sx * -0.045, -0.29, -0.045, 0, 0, 0, 0.85, 1.25, 0.8); // vastus medialis teardrop
      add(leg, SP(0.105, 12, 9), M.skin, 0, -0.21, 0.055, 0, 0, 0, 0.95, 1.42, 0.9);               // hamstring
      add(leg, CY(0.128, 0.134, 0.07, 14), M.leather, 0, -0.36, 0);                               // gladiator thigh strap
      add(leg, SP(0.02, 6, 5), M.goldHi, sx * 0.128, -0.36, -0.02);
      const shin = new THREE.Group(); shin.position.set(0, -0.46, 0); leg.add(shin);
      add(shin, SP(0.088, 12, 9), M.skinDk, 0, 0, 0, 0, 0, 0, 1.0, 0.95, 1.05);                   // knee
      add(shin, SP(0.062, 10, 8), M.skinHi, 0, 0.0, -0.058, 0, 0, 0, 1.05, 1.1, 0.7);             // kneecap
      add(shin, CY(0.078, 0.056, 0.36, 12), M.skinDk, 0, -0.21, 0);
      add(shin, SP(0.083, 12, 9), M.skinHi, 0, -0.115, 0.036, 0, 0, 0, 0.95, 1.42, 0.95);          // calf (gastrocnemius)
      add(shin, SP(0.062, 10, 8), M.skin, sx * 0.028, -0.16, 0.03, 0, 0, 0, 0.9, 1.25, 0.9);      // soleus
      // bronze greave plate + gold trim on the shin front
      add(shin, BX(0.115, 0.27, 0.05), M.bronze, 0, -0.21, -0.062);
      add(shin, BX(0.125, 0.035, 0.058), M.gold, 0, -0.085, -0.062);
      add(shin, BX(0.105, 0.03, 0.056), M.gold, 0, -0.335, -0.06);
      add(shin, SP(0.026, 6, 5), M.goldHi, 0, -0.055, -0.075, 0, 0, 0, 1, 1.1, 0.6);
      const foot = new THREE.Group(); foot.position.set(0, -0.43, 0); shin.add(foot);
      add(foot, BX(0.13, 0.036, 0.28), M.leatherDk, 0, -0.07, -0.055);                             // sandal sole
      add(foot, SP(0.07, 10, 8), M.skin, 0, -0.02, -0.05, 0, 0, 0, 0.95, 0.72, 1.75);              // foot body
      add(foot, BX(0.132, 0.05, 0.045), M.leather, 0, -0.03, -0.09);                               // straps
      add(foot, BX(0.126, 0.05, 0.045), M.leather, 0, -0.025, -0.16);
      add(foot, CY(0.062, 0.066, 0.055, 12), M.gold, 0, 0.03, 0);                                  // ankle band
      for (let i = 0; i < 4; i++) add(foot, SP(0.022, 6, 5), M.skinHi, -0.042 + i * 0.028, -0.052, -0.19);
      return { leg: leg, shin: shin, foot: foot };
    };
    const LL = mkLeg(-1, 'L'), LR = mkLeg(1, 'R');
    GR.legL = LL.leg; GR.shinL = LL.shin; GR.footL = LL.foot; GR.legR = LR.leg; GR.shinR = LR.shin; GR.footR = LR.foot;

    // blob shadow for the champion
    try {
      const tex = (typeof shadowBlobTex !== 'undefined') ? shadowBlobTex : null;
      const sm = new THREE.MeshBasicMaterial({ map: tex, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, fog: false });
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sm); sh.rotation.x = -PI / 2; sh.renderOrder = 2; sh.frustumCulled = false; AR.group.add(sh); AR.champShadow = sh; sh.visible = false;
    } catch (e) { }
    // weapon slots
    GR.axeBig = buildBattleaxe(); GR.wpnG.add(GR.axeBig); GR.axeBig.visible = false;
    GR.axeThrow = buildAxeMesh(1.15); GR.wpnG.add(GR.axeThrow); GR.axeThrow.visible = false;
    gladNoCull(G);
    GR.root.visible = false;
    return GR.root;
  }
  function gjApply(J) {
    e: {
      const B = GR.body, H = GR.hips;
      B.position.set(J.bx, 1.0 + J.y, J.bz); B.rotation.set(J.bodyRx, J.bodyRy, J.bodyRz, 'YXZ');
      H.position.set(0, 0, 0);
      GR.torso.rotation.set(J.torsoX, J.torsoY, J.torsoZ, 'YXZ');
      GR.head.rotation.set(J.headX, J.headY, J.headZ, 'YXZ');
      GR.armL.rotation.set(J.armLx, J.armLy, J.armLz, 'YXZ'); GR.foreL.rotation.set(J.foreLx, 0, J.foreLz); GR.handL.rotation.set(J.handLx, 0, J.handLz);
      GR.armR.rotation.set(J.armRx, J.armRy, J.armRz, 'YXZ'); GR.foreR.rotation.set(J.foreRx, 0, J.foreRz); GR.handR.rotation.set(J.handRx, 0, J.handRz);
      GR.legL.rotation.set(J.legLx, J.legLy, J.legLz, 'YXZ'); GR.shinL.rotation.x = J.kneeL; GR.footL.rotation.x = J.footLAbs >= 0 ? J.footLAbs : -(J.legLx + J.kneeL) * 0.86;
      GR.legR.rotation.set(J.legRx, J.legRy, J.legRz, 'YXZ'); GR.shinR.rotation.x = J.kneeR; GR.footR.rotation.x = J.footRAbs >= 0 ? J.footRAbs : -(J.legRx + J.kneeR) * 0.86;
    }
  }

  /* ---------- champion weapons ---------- */
  function buildBattleaxe() {
    const g = new THREE.Group(); g.name = 'battleaxe';
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 0.72 }), wrap = new THREE.MeshStandardMaterial({ color: 0x241812, roughness: 0.9 }),
      steel = new THREE.MeshStandardMaterial({ color: 0xa8b0ba, roughness: 0.28, metalness: 0.92, envMapIntensity: 1.0 }),
      steelDk = new THREE.MeshStandardMaterial({ color: 0x5a6068, roughness: 0.4, metalness: 0.9 }),
      gold = new THREE.MeshStandardMaterial({ color: 0xe6b23e, roughness: 0.3, metalness: 0.92, emissive: 0x3a2200, emissiveIntensity: 0.4 }),
      rune = new THREE.MeshBasicMaterial({ color: 0xffd27a, toneMapped: false, fog: false });
    const add = (geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; g.add(m); return m; };
    add(new THREE.CylinderGeometry(0.042, 0.052, 1.95, 10), wood, 0, 0.72, 0);
    add(new THREE.CylinderGeometry(0.056, 0.062, 0.46, 10), wrap, 0, 0.02, 0);
    for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.058, 0.012, 6, 12), gold, 0, -0.16 + i * 0.09, 0, PI / 2);
    add(new THREE.SphereGeometry(0.075, 10, 8), gold, 0, -0.27, 0);
    add(new THREE.ConeGeometry(0.05, 0.2, 6), gold, 0, -0.4, 0, PI);
    // massive double-headed crescent blade: two mirrored extruded heads + hub
    const shape = new THREE.Shape();
    shape.moveTo(0.0, 0.16); shape.quadraticCurveTo(0.26, 0.3, 0.42, 0.5); shape.quadraticCurveTo(0.66, 0.2, 0.62, -0.08);
    shape.quadraticCurveTo(0.58, -0.3, 0.36, -0.44); shape.quadraticCurveTo(0.2, -0.22, 0.0, -0.16); shape.closePath();
    const bgeo = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 2, curveSegments: 8, steps: 1 });
    bgeo.translate(0, 0, -0.025);
    for (const sx of [1, -1]) {
      const b = add(bgeo, steel, 0, 1.42, 0); b.scale.x = sx;
      // glowing rune edge strip + dark inlay groove
      const edge = add(new THREE.BoxGeometry(0.02, 0.06, 0.07), rune, sx * 0.575, 1.44, 0, 0, 0, sx * 0.08); edge.scale.set(1, 7.4, 1);
      const inlay = add(new THREE.BoxGeometry(0.03, 0.03, 0.075), gold, sx * 0.3, 1.47, 0, 0, 0, sx * 0.42); inlay.scale.set(1, 8.5, 1);
      const inlay2 = add(new THREE.BoxGeometry(0.03, 0.03, 0.075), gold, sx * 0.36, 1.3, 0, 0, 0, sx * -0.5); inlay2.scale.set(1, 5.6, 1);
    }
    add(new THREE.CylinderGeometry(0.085, 0.085, 0.15, 12), steelDk, 0, 1.42, 0);
    add(new THREE.TorusGeometry(0.095, 0.022, 6, 16), gold, 0, 1.42, 0, PI / 2);
    add(new THREE.ConeGeometry(0.06, 0.42, 6), steel, 0, 1.86, 0);
    add(new THREE.SphereGeometry(0.055, 8, 6), gold, 0, 1.62, 0);
    // additive energy glow at the head (shown while charging)
    const gm = new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffd28a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const gl = new THREE.Sprite(gm); gl.position.set(0, 1.42, 0); gl.scale.set(2.2, 2.2, 1); g.add(gl); g.userData.glow = gm; g.userData.glowSprite = gl;
    gladNoCull(g);
    return g;
  }

  /* ================================================================================================================
     12. THE ARMORED BULL (phase 2) — procedural rig, saddle + caparison, horn segments, leg/head/tail animation
     ================================================================================================================ */
  const BR = { root: null, body: null, head: null, legs: [], tail: null, stars: [] };
  function buildBullRig() {
    if (BR.root) return BR.root;
    const G = new THREE.Group(); G.name = 'armoredBull'; G.visible = false; AR.group.add(G); BR.root = G;
    const M = {
      fur: gMat({ color: 0x2c2019, roughness: 0.92, envMapIntensity: 0.3 }), furDk: gMat({ color: 0x181210, roughness: 0.95 }),
      furLt: gMat({ color: 0x4a3628, roughness: 0.9 }), snout: gMat({ color: 0x5e4a3a, roughness: 0.82 }),
      ivory: gMat({ color: 0xe8dcc0, roughness: 0.5 }),
      gold: gMat({ color: 0xe6b23e, roughness: 0.28, metalness: 0.92, emissive: 0x3a2000, emissiveIntensity: 0.4, envMapIntensity: 1.1 }),
      goldHi: gMat({ color: 0xf6d98a, roughness: 0.24, metalness: 0.9, emissive: 0x4a3000, emissiveIntensity: 0.42 }),
      bronze: gMat({ color: 0x8a5a28, roughness: 0.4, metalness: 0.85, envMapIntensity: 0.9 }),
      leather: gMat({ color: 0x3a2414, roughness: 0.86 }),
      red: new THREE.MeshStandardMaterial({ map: TEX.banRed, color: 0xf2e6d8, roughness: 0.88, metalness: 0.02, side: THREE.DoubleSide, envMapIntensity: 0.3 }),
      purple: gMat({ color: 0x4a1a66, roughness: 0.84 }),
      iron: gMat({ color: 0x2e2e34, roughness: 0.46, metalness: 0.85 }),
      dark: new THREE.MeshBasicMaterial({ color: 0x0a0504 }), eye: new THREE.MeshBasicMaterial({ color: 0xff3a1a, toneMapped: false })
    };
    BR.mats = M;
    const SP = (r, ws, hs) => new THREE.SphereGeometry(r, ws || 12, hs || 9), CY = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s || 10), BX = (w, h, d) => new THREE.BoxGeometry(w, h, d), TR = (R, r, rs, ts, arc) => new THREE.TorusGeometry(R, r, rs || 6, ts || 16, arc === undefined ? TAU : arc), CN = (r, h, s) => new THREE.ConeGeometry(r, h, s || 6);
    const add = (parent, geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.order = 'YXZ'; if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; if (sx != null) m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); parent.add(m); return m; };
    const body = new THREE.Group(); body.position.set(0, 1.18, 0); G.add(body); BR.body = body;
    // barrel, belly, hump, chest, hindquarters, neck fold
    add(body, SP(0.75, 16, 12), M.fur, 0, 0, 0.05, 0, 0, 0, 0.76, 0.94, 1.28);
    add(body, SP(0.6, 14, 10), M.furLt, 0, -0.24, 0.08, 0, 0, 0, 0.78, 0.7, 1.14);
    add(body, SP(0.55, 14, 10), M.fur, 0, 0.34, -0.5, 0, 0, 0, 0.86, 1.0, 0.95);
    add(body, SP(0.3, 10, 8), M.furDk, 0, 0.66, -0.5, 0, 0, 0, 0.8, 0.66, 1.2);
    add(body, SP(0.5, 14, 10), M.fur, 0, -0.02, -0.82, 0, 0, 0, 0.85, 1.0, 0.82);
    for (const sx of [-1, 1]) add(body, SP(0.5, 12, 9), M.fur, sx * 0.2, 0.0, 0.76, 0, 0, 0, 0.8, 1.06, 0.98);
    add(body, SP(0.42, 12, 9), M.furDk, 0, 0.16, -0.98, 0, 0, 0, 0.86, 0.95, 0.9);
    // girth strap
    add(body, TR(0.76, 0.055, 6, 22), M.leather, 0, -0.02, 0.06, 0, 0, 0, 0.82, 1.02, 1.0);
    // saddle pad, horn, cantle, caparison drapes + gold fringe
    add(body, BX(0.68, 0.16, 0.88), M.purple, 0, 0.72, 0.06);
    add(body, BX(0.74, 0.05, 0.94), M.gold, 0, 0.64, 0.06);
    add(body, CY(0.05, 0.065, 0.24, 8), M.gold, 0, 0.9, -0.36, 1.05, 0, 0);
    add(body, SP(0.06, 8, 6), M.goldHi, 0, 0.99, -0.44);
    add(body, BX(0.5, 0.22, 0.08), M.gold, 0, 0.86, 0.48, -0.45, 0, 0);
    for (const sx of [-1, 1]) {
      add(body, new THREE.PlaneGeometry(1.3, 0.9), M.red, sx * 0.64, 0.2, 0.06, 0, sx * (PI / 2), sx * -0.1, 1, 1, 1);
      add(body, BX(0.03, 0.06, 1.3), M.gold, sx * 0.68, 0.65, 0.06, 0, 0, sx * -0.12);
      add(body, BX(0.035, 0.06, 1.32), M.gold, sx * 0.7, -0.23, 0.06, 0, 0, sx * -0.1);
      for (let i = 0; i < 6; i++) add(body, CN(0.045, 0.16, 4), M.gold, sx * 0.705, -0.31, -0.44 + i * 0.2, PI, 0, 0);
      add(body, BX(0.04, 0.34, 0.09), M.leather, sx * 0.735, 0.16, -0.02); add(body, TR(0.085, 0.022, 6, 12), M.gold, sx * 0.75, -0.05, -0.02, 0, PI / 2);
      add(body, SP(0.16, 10, 8), M.bronze, sx * 0.58, 0.3, -0.86, 0, 0, 0, 0.5, 0.9, 0.9);     // chest plate side
    }
    add(body, BX(0.56, 0.2, 0.06), M.gold, 0, 0.62, -0.95, 0.25, 0, 0); add(body, SP(0.085, 8, 6), M.goldHi, 0, 0.66, -1.0, 0, 0, 0, 1.2, 0.8, 0.5);
    // tail
    const tail = new THREE.Group(); tail.position.set(0, 0.42, 1.0); body.add(tail);
    add(tail, CY(0.055, 0.045, 0.46, 6), M.furDk, 0, -0.2, 0.14, 0.55, 0, 0); add(tail, CY(0.045, 0.035, 0.42, 6), M.furDk, 0, -0.58, 0.3, 0.2, 0, 0); add(tail, SP(0.085, 8, 6), M.furDk, 0, -0.8, 0.32, 0, 0, 0, 0.8, 1.3, 0.8);
    BR.tail = tail;
    // head group
    const head = new THREE.Group(); head.position.set(0, 0.02, -1.24); body.add(head); BR.head = head;
    add(head, SP(0.36, 16, 12), M.fur, 0, 0.06, -0.22, 0, 0, 0, 0.82, 0.95, 1.06);
    add(head, SP(0.2, 12, 8), M.furDk, 0, 0.19, -0.34, 0, 0, 0, 1.6, 0.55, 0.8);
    add(head, SP(0.26, 14, 10), M.snout, 0, -0.1, -0.58, 0, 0, 0, 0.84, 0.82, 1.1);
    add(head, SP(0.11, 10, 8), M.furDk, 0, -0.05, -0.86, 0, 0, 0, 1.18, 0.8, 0.6);
    for (const sx of [-1, 1]) {
      add(head, SP(0.032, 6, 5), M.dark, sx * 0.062, -0.03, -0.905);
      add(head, SP(0.065, 8, 6), M.dark, sx * 0.21, 0.13, -0.395, 0, 0, 0, 1.05, 0.72, 0.6);
      add(head, SP(0.036, 8, 6), M.eye, sx * 0.21, 0.12, -0.43, 0, 0, 0, 1.05, 0.85, 0.6);
      const em = new THREE.SpriteMaterial({ map: TEX.glow, color: 0xff4a22, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
      const es = new THREE.Sprite(em); es.position.set(sx * 0.21, 0.12, -0.47); es.scale.set(0.2, 0.16, 0.1); head.add(es);
      // curved horns: tapered cylinder chain from the skull outward, up and forward; gold base ring + tip
      const pts = [[sx * 0.24, 0.26, -0.18], [sx * 0.45, 0.29, -0.22], [sx * 0.65, 0.45, -0.21], [sx * 0.72, 0.7, -0.29], [sx * 0.63, 0.93, -0.43]];
      const rad = [0.095, 0.085, 0.07, 0.052, 0.032, 0.0];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = new THREE.Vector3(pts[i][0], pts[i][1], pts[i][2]), b = new THREE.Vector3(pts[i + 1][0], pts[i + 1][1], pts[i + 1][2]);
        const d = b.clone().sub(a), L = d.length(); _q1.setFromUnitVectors(_AY, d.normalize());
        const m = new THREE.Mesh(CY(rad[i + 1] + 0.004, rad[i], L + 0.03, 8), i === 3 ? M.gold : M.ivory); m.position.copy(a).addScaledVector(d, L / 2); m.quaternion.copy(_q1); head.add(m);
      }
      add(head, TR(0.1, 0.026, 6, 12), M.gold, sx * 0.27, 0.268, -0.185, 0.3, 0, sx * 0.9);
      add(head, BX(0.05, 0.2, 0.3), M.bronze, sx * 0.3, 0.0, -0.3);
      // glowing eye sprite handled above
    }
    add(head, BX(0.25, 0.022, 0.22), M.dark, 0, -0.255, -0.62);
    add(head, SP(0.37, 14, 8, 0, TAU, 0, PI * 0.44), M.bronze, 0, 0.125, -0.22, -0.32, 0, 0, 0.86, 0.74, 0.86);
    add(head, BX(0.055, 0.075, 0.56), M.gold, 0, 0.42, -0.33, 0.22, 0, 0);
    add(head, CN(0.07, 0.36, 6), M.gold, 0, 0.56, -0.5, -0.62, 0, 0);
    for (let i = 0; i < 4; i++) add(head, SP(0.022, 6, 5), M.goldHi, 0, 0.33 - i * 0.045, -0.14 - i * 0.11);
    // legs: [front L, front R, back L, back R], attached to the body blobs
    const mkLeg = (sx, zf, front) => {
      const leg = new THREE.Group(); leg.position.set(sx * 0.42, -0.18, zf); body.add(leg);
      add(leg, SP(0.21, 10, 8), M.fur, 0, -0.06, front ? 0.03 : -0.03, 0, 0, 0, 0.88, 1.15, 1.0);
      add(leg, CY(0.165, 0.118, 0.5, 10), M.fur, 0, -0.27, 0);
      add(leg, SP(0.115, 8, 6), M.furDk, 0, -0.49, -0.01);
      const lower = new THREE.Group(); lower.position.set(0, -0.5, 0); leg.add(lower);
      add(lower, CY(0.088, 0.072, 0.42, 9), M.furDk, 0, -0.21, 0);
      add(lower, SP(0.098, 8, 6), M.fur, 0, -0.35, 0.005);
      add(lower, CY(0.098, 0.102, 0.04, 10), M.gold, 0, -0.39, 0);
      add(lower, BX(0.175, 0.12, 0.21), M.iron, 0, -0.465, -0.025);
      add(lower, BX(0.06, 0.06, 0.03), M.goldHi, 0, -0.4, -0.1, 0.2, 0, 0);
      return { leg: leg, lower: lower, front: front, sx: sx, off: (front ? 0 : PI) + (sx > 0 ? PI : 0) };
    };
    BR.legs = [mkLeg(-1, -0.78, true), mkLeg(1, -0.78, true), mkLeg(-1, 0.82, false), mkLeg(1, 0.82, false)];
    // stun stars (pooled sprites orbiting the bull's head)
    for (let i = 0; i < 5; i++) {
      const m = new THREE.MeshBasicMaterial({ map: TEX.star, transparent: true, opacity: 0.95, depthWrite: false, fog: false, toneMapped: false });
      const sp = new THREE.Sprite(m); sp.visible = false; sp.scale.set(0.4, 0.4, 1); sp.frustumCulled = false; AR.group.add(sp); BR.stars.push(sp);
    }
    try {
      const tex = (typeof shadowBlobTex !== 'undefined') ? shadowBlobTex : null;
      const sm = new THREE.MeshBasicMaterial({ map: tex, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sm); sh.rotation.x = -PI / 2; sh.renderOrder = 2; sh.frustumCulled = false; AR.group.add(sh); AR.bullShadow = sh; sh.visible = false;
    } catch (e) { }
    gladNoCull(G);
    G.visible = false;
    return G;
  }
  // pose the bull from its state (b = BS.bull)
  function bullApplyPose(b, dt) {
    if (!BR.root) return;
    BR.root.position.set(b.x - CX, b.y == null ? 0 : b.y, b.z - CZ); BR.root.rotation.y = b.yaw;
    const body = BR.body, head = BR.head;
    const charging = b.state === 'charge', stunned = b.state === 'stunned', aiming = b.state === 'aim', dead = b.state === 'dead', recover = b.state === 'recover';
    const spd = charging ? 16 : (aiming ? 2.6 : (b.state === 'trot' ? 4 : 0));
    b.legPh = (b.legPh || 0) + dt * (charging ? 21 : (aiming ? 9 : (b.state === 'trot' ? 11 : 1.2)));
    const ph = b.legPh;
    if (dead) {
      // collapse onto the left side: body rolls, legs stick out stiff, twitches settle
      const k = eOut(Math.min(1, b.deadT / 0.95));
      body.position.set(0, 1.18 - 0.62 * k - 0.02, 0); body.rotation.set(0.05 * k, 0, 1.32 * k);
      head.rotation.set(-0.35 * k, 0, -0.2 * k);
      for (let i = 0; i < BR.legs.length; i++) {
        const L = BR.legs[i], tw = Math.sin(b.deadT * 9 + i * 1.7) * 0.22 * Math.max(0, 1 - b.deadT * 0.7) * (i < 2 ? 1 : 0.6);
        L.leg.rotation.set((L.front ? 0.35 : -0.3) + tw, 0, L.sx * 0.12); L.lower.rotation.x = (L.front ? -0.25 : -0.45) + tw * 0.5;
      }
      BR.tail.rotation.set(0.2, 0, -0.4);
      return;
    }
    // alive: trot / charge / paw / stunned equations
    let bodyY = 1.18 + Math.abs(Math.sin(ph)) * (charging ? 0.075 : 0.035) * (spd > 0.5 ? 1 : 0.2);
    let bodyPitch = 0, bodyRoll = 0, headX = -0.06 + Math.sin(b.legPh * 0.5 + 1) * 0.04, headY = Math.sin(GS.t * 1.1) * 0.06, tailX = 0.15, tailZ = Math.sin(GS.t * (charging ? 9 : 2.2)) * (charging ? 0.35 : 0.5);
    let amp = spd > 0.5 ? (charging ? 0.72 : 0.38) : 0.0;
    if (aiming) {
      // paw the sand with the right front hoof, head lowered, shoulders swaying on the locked line
      const tA = GS.t;
      amp = 0.06; headX = -0.3 + Math.sin(tA * 2.4) * 0.06; bodyY = 1.15 + Math.abs(Math.sin(tA * 3)) * 0.02; bodyPitch = 0.03;
      const paw = Math.max(0, Math.sin(tA * 11));
      const L0 = BR.legs[1]; L0.leg.rotation.x = 0.3 + paw * 0.55; L0.lower.rotation.x = -0.25 - paw * 0.85;
      const L1 = BR.legs[0]; L1.leg.rotation.x = -0.12; L1.lower.rotation.x = -0.08;
      const L2 = BR.legs[2]; L2.leg.rotation.x = 0.16; L2.lower.rotation.x = -0.22; const L3 = BR.legs[3]; L3.leg.rotation.x = -0.14; L3.lower.rotation.x = -0.18;
    } else if (stunned) {
      // dazed: buckled knees, head near the sand, swaying in a circle
      const tS = GS.t, k = sm(Math.min(1, b.t / 0.5));
      bodyY = 1.02 + Math.sin(tS * 5.2) * 0.025; bodyRoll = Math.sin(tS * 4.4) * 0.13; bodyPitch = 0.08 + Math.sin(tS * 3.1) * 0.04;
      headX = -0.62 + Math.sin(tS * 6) * 0.08; headY = Math.sin(tS * 4.4 + 0.6) * 0.3;
      for (let i = 0; i < 4; i++) { const L = BR.legs[i]; L.leg.rotation.set((L.front ? 0.42 : -0.36) + Math.sin(tS * 4.4 + i) * 0.05, 0, L.sx * 0.14 + Math.sin(tS * 4.4 + i * 1.2) * 0.05); L.lower.rotation.x = L.front ? -0.7 : -0.62; }
    } else {
      for (let i = 0; i < 4; i++) {
        const L = BR.legs[i], s = Math.sin(ph + L.off);
        if (recover) { const k = sm(Math.min(1, b.t / 0.8)); L.leg.rotation.set((L.front ? 0.3 : -0.25) * (1 - k) + s * amp * k, 0, L.sx * 0.06); L.lower.rotation.x = -0.25 * (1 - k) - Math.max(0, -s) * 0.85 * amp; }
        else { L.leg.rotation.set(s * amp + (charging ? (L.front ? 0.12 : -0.1) : 0), 0, L.sx * 0.05); L.lower.rotation.x = -0.12 - Math.max(0, -s) * (charging ? 1.05 : 0.85) * amp - (charging ? 0.15 : 0); }
      }
    }
    if (charging) { bodyPitch = -0.06 + Math.sin(ph) * 0.03; headX = -0.34 + Math.sin(ph * 2) * 0.04; tailX = 0.9; }
    body.position.set(0, bodyY, 0); body.rotation.set(bodyPitch, 0, bodyRoll, 'YXZ');
    head.rotation.set(headX, headY, 0, 'YXZ');
    BR.tail.rotation.set(tailX, 0, tailZ, 'YXZ');
    // orbited stars when stunned
    const showStars = stunned;
    for (let i = 0; i < BR.stars.length; i++) {
      const sp = BR.stars[i]; sp.visible = showStars; if (!showStars) continue;
      const a = GS.t * 3.2 + i * (TAU / BR.stars.length), rr = 0.75;
      sp.position.set(b.x - CX + Math.cos(a) * rr, 2.25 + Math.sin(GS.t * 5 + i) * 0.1, b.z - CZ + Math.sin(a) * rr);
      const s = 0.42 + Math.sin(GS.t * 8 + i) * 0.06; sp.scale.set(s, s, 1); sp.material.rotation = GS.t * 2 + i;
    }
  }

  /* ================================================================================================================
     13. TELEGRAPH DECALS + AIR-PRESSURE CRESCENT PROJECTILES + THROWN AXES (pooled)
     ================================================================================================================ */
  const TELE = { arrow: null, ring: null, ring2: null, arrowM: null, ringM: null, ringM2: null };
  function crescentGeo() {
    const outer = [], inner = [], Ro = 1.9, Ri = 1.28, span = 1.02;
    for (let i = 0; i <= 20; i++) { const a = -span + (i / 20) * span * 2; outer.push([Math.sin(a) * Ro, Math.cos(a) * Ro]); }
    for (let i = 20; i >= 0; i--) { const a = -span + (i / 20) * span * 2; inner.push([Math.sin(a) * Ri, Math.cos(a) * Ri]); }
    const sh = new THREE.Shape(); sh.moveTo(outer[0][0], outer[0][1]); for (let i = 1; i < outer.length; i++) sh.lineTo(outer[i][0], outer[i][1]);
    for (let i = 0; i < inner.length; i++) sh.lineTo(inner[i][0], inner[i][1]); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1, steps: 1, curveSegments: 4 });
    g.translate(0, -1.22, -0.035);
    return g;
  }
  function buildStoryPools() {
    if (GS.poolsBuilt) return; GS.poolsBuilt = true;
    // telegraph arrow texture (stacked chevrons pointing up = forward along the ground)
    try {
      const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, 'rgba(255,90,40,0.08)'); gr.addColorStop(0.75, 'rgba(255,70,30,0.5)'); gr.addColorStop(1, 'rgba(255,220,150,0.9)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 512);
      g.strokeStyle = 'rgba(255,230,190,.85)'; g.lineWidth = 9; g.lineJoin = 'miter';
      for (let k = 0; k < 5; k++) { const y = 40 + k * 96; g.beginPath(); g.moveTo(10, y + 60); g.lineTo(64, y); g.lineTo(118, y + 60); g.stroke(); }
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; TELE.arrowTex = t;
    } catch (e) { TELE.arrowTex = null; }
    try {
      TELE.arrowM = new THREE.MeshBasicMaterial({ map: TELE.arrowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
      TELE.arrow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1), TELE.arrowM); TELE.arrow.rotation.x = -PI / 2; TELE.arrow.visible = false; TELE.arrow.renderOrder = 4; AR.group.add(TELE.arrow);
      const rg = new THREE.RingGeometry(0.86, 1.0, 48);
      TELE.ringM = new THREE.MeshBasicMaterial({ color: 0xff5a2a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
      TELE.ring = new THREE.Mesh(rg, TELE.ringM); TELE.ring.rotation.x = -PI / 2; TELE.ring.visible = false; TELE.ring.renderOrder = 4; AR.group.add(TELE.ring);
      TELE.ringM2 = new THREE.MeshBasicMaterial({ color: 0xffc060, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
      TELE.ring2 = new THREE.Mesh(new THREE.CircleGeometry(1, 40), TELE.ringM2); TELE.ring2.rotation.x = -PI / 2; TELE.ring2.visible = false; TELE.ring2.renderOrder = 3; AR.group.add(TELE.ring2);
    } catch (e) { }
    // air-pressure crescent projectiles
    try {
      const cg = crescentGeo();
      for (let i = 0; i < 3; i++) {
        const grp = new THREE.Group(); grp.visible = false; AR.group.add(grp);
        const core = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ color: 0xfff6e0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
        const glow = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false })); glow.scale.set(1.22, 1.16, 2.4); glow.position.z = 0.05;
        const glow2 = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ color: 0xff5a20, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false })); glow2.scale.set(1.42, 1.3, 3.6); glow2.position.z = 0.12;
        grp.add(glow2); grp.add(glow); grp.add(core);
        const trail = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 4.6), new THREE.MeshBasicMaterial({ map: TEX.glow, color: 0xffc070, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
        trail.rotation.x = -PI / 2; trail.position.set(0, -1.0, 2.6); grp.add(trail);
        GS.airBolts = GS.airBolts || []; GS.airBolts.push({ on: false, grp: grp, x: 0, y: 1.26, z: 0, dx: 0, dz: -1, speed: 19.5, t: 0, life: 2.4, hit: false, hitT: 0, emitT: 0 });
      }
    } catch (e) { }
    // thrown axes (champion phase 1)
    try {
      GS.thrown = GS.thrown || [];
      for (let i = 0; i < 3; i++) {
        const m = buildAxeMesh(1.2); m.visible = false; AR.group.add(m);
        GS.thrown.push({ on: false, m: m, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, hit: false, stuck: false, stuckT: 0, emitT: 0, spin: 0 });
      }
    } catch (e) { }
  }
  function cancelAirBolts() { if (!GS.airBolts) return; for (let i = 0; i < GS.airBolts.length; i++) { const b = GS.airBolts[i]; b.on = false; b.grp.visible = false; } }
  function spawnAirBolt(x, z, dx, dz) {
    if (!GS.airBolts) return null;
    let b = null; for (let i = 0; i < GS.airBolts.length; i++) if (!GS.airBolts[i].on) { b = GS.airBolts[i]; break; }
    if (!b) b = GS.airBolts[0];
    b.on = true; b.x = x; b.z = z; b.y = 1.26; b.dx = dx; b.dz = dz; b.t = 0; b.life = 2.4; b.hit = false; b.hitT = 0; b.emitT = 0;
    b.grp.visible = true; b.grp.position.set(x - CX, b.y, z - CZ); b.grp.rotation.set(0, Math.atan2(-dx, -dz), 0);
    return b;
  }
  function cancelThrownAxes() { if (!GS.thrown) return; for (let i = 0; i < GS.thrown.length; i++) { const a = GS.thrown[i]; a.on = false; a.m.visible = false; } }
  function spawnThrownAxe(x, z, dx, dz, speed) {
    if (!GS.thrown) return null;
    let a = null; for (let i = 0; i < GS.thrown.length; i++) if (!GS.thrown[i].on) { a = GS.thrown[i]; break; }
    if (!a) a = GS.thrown[0];
    a.on = true; a.x = x; a.z = z; a.y = 1.72; a.vx = dx * (speed || 25); a.vz = dz * (speed || 25); a.vy = 0.6; a.t = 0; a.hit = false; a.stuck = false; a.stuckT = 0; a.emitT = 0; a.spin = 0;
    a.m.visible = true; a.m.position.set(x - CX, a.y, z - CZ); a.m.rotation.set(0, Math.atan2(-dx, -dz), 0);
    return a;
  }

  /* ================================================================================================================
     14. BOSS STATE + CHAMPION ANIMATION (phase-based pose targets written onto the rig every frame)
     ================================================================================================================ */
  const BS = {
    phase: 0, hp: 0, maxHp: 0, x: CX, z: CZ - 4, y: 0, yaw: 0, speed: 0, walkPh: 0,
    act: 'idle', actT: 0, dur: 0, hitT: 0, variant: 0, hitDone: false, comboLeft: 0, cd: 1.2,
    axesLeft: 3, cacheIdx: 0, cacheTarget: null, nextAxeT: 0, axeCycleT: 0,
    leap: { on: false, ph: 0, t: 0, dur: 0.95, sx: 0, sz: 0, tx: 0, tz: 0, h: 8.2, locked: false, hit: false, dmg: 0 },
    flinchT: 0, flashT: 0, invuln: 0, airCd: 0, airLocked: false, airDX: 0, airDZ: 0,
    mounted: false, handWeapon: 'none', rideX: 0, rideZ: 0, rideYaw: 0, rideBob: 0, kneel: 0,
    hold: false, atkDX: 0, atkDZ: -1, tele: null, chargeGlow: 0, deadT: 0, deathK: 0
  };
  function bsSetAct(act, dur, hitT, variant) { BS.act = act; BS.actT = 0; BS.dur = dur || 0; BS.hitT = hitT || 0; BS.variant = variant || 0; BS.hitDone = false; }
  function setChampWeapon(kind) {
    BS.handWeapon = kind;
    if (!GR.root) return;
    GR.axeBig.visible = kind === 'big'; GR.axeThrow.visible = kind === 'throw';
  }
  function placeChamp(x, z, yaw, y) {
    BS.x = x; BS.z = z; BS.y = y || 0; BS.yaw = yaw == null ? BS.yaw : yaw;
    if (GR.root) { GR.root.position.set(BS.x - CX, BS.y, BS.z - CZ); GR.root.rotation.set(0, BS.yaw, 0); }
    if (AR.champShadow) { AR.champShadow.position.set(BS.x - CX, 0.04, BS.z - CZ); }
  }
  function champVis(on) { BS.vis = !!on; if (GR.root) GR.root.visible = !!on; if (AR.champShadow && !on) AR.champShadow.visible = false; }

  // rebuild the champion rig pose from BS.act / timers (call every frame while the arena is visible)
  function champAnim(dt) {
    if (!GR.root || !GR.root.visible) return;
    const J = GJ; gjReset(J);
    const t = GS.t, act = BS.act, at = BS.actT;
    const big = BS.handWeapon === 'big';
    if (BS.mounted) {
      // ---- riding pose: straddling the saddle, leaning into the charge ----
      const B = BS.bullLean || 0, bob = Math.sin(GS.t * 2.2) * 0.015;
      J.legLx = 0.82; J.legRx = 0.82; J.legLz = -0.62; J.legRz = 0.62; J.kneeL = -1.18; J.kneeR = -1.18; J.legLy = 0.2; J.legRy = -0.2;
      J.torsoX = -0.14 - B * 0.34; J.torsoY = 0; J.headX = 0.08 + B * 0.2; J.y = -0.06 + bob;
      if (big) { J.armRx = 0.72 + B * 0.25; J.armRz = 0.42; J.foreRx = 1.05; J.handRx = 0.2; }
      else { J.armRx = 0.78 + B * 0.2; J.armRz = 0.26; J.foreRx = 0.78; J.armLx = 0.74 + B * 0.2; J.armLz = -0.28; J.foreLx = 0.82; J.handRx = 0.25; J.handLx = 0.25; }
      if (BS.kneel > 0) { const k = BS.kneel; J.torsoX += 0.3 * k; J.headX -= 0.3 * k; J.armRx += 0.1 * k; J.armLx -= 0.1 * k; }
      gjApply(J);
      GR.root.position.set(BS.rideX - CX, 0.95 + BS.rideBob * 0.55, BS.rideZ - CZ); GR.root.rotation.set(0, BS.rideYaw, 0);
      if (AR.champShadow) { AR.champShadow.visible = false; }
      return;
    }
    GR.root.position.set(BS.x - CX, BS.y, BS.z - CZ); GR.root.rotation.set(0, BS.yaw, 0);
    if (AR.champShadow) {
      AR.champShadow.visible = true; AR.champShadow.position.set(BS.x - CX, 0.04, BS.z - CZ);
      const s = 1.6 * Math.max(0.35, 1 - BS.y * 0.09); AR.champShadow.scale.set(s, s, 1); AR.champShadow.material.opacity = 0.55 * Math.max(0.25, 1 - BS.y * 0.1);
    }
    const cwS = (hitT) => sm(Math.min(1, at / Math.max(0.05, hitT - 0.08))) * (1 - eOut(Math.min(1, Math.max(0, (at - (hitT - 0.08)) / 0.08))));
    const swS = (hitT, dur) => { const snap = eOut(Math.min(1, Math.max(0, (at - (hitT - 0.08)) / 0.08))); const rec = sm(Math.min(1, Math.max(0, (at - (hitT + 0.07)) / Math.max(0.08, dur - hitT - 0.07)))); return snap * (1 - rec); };

    if (act === 'idle' || act === 'chase' || act === 'emerge' || act === 'run' || act === 'toCache') {
      const k = Math.min(1, BS.speed / 2.2), ph = BS.walkPh, s = Math.sin(ph), c = Math.cos(ph), runK = k;
      if (big) {
        J.armRx = 0.52 + s * 0.1 * runK; J.armRz = 0.4; J.foreRx = 0.98; J.handRx = 0.16 + 0.08 * Math.sin(ph * 2);
        J.armLx = 0.2 + s * 0.58 * runK; J.foreLx = 0.85 + Math.max(0, -s) * 0.4 * runK; J.armLz = -0.34;
      } else {
        J.armRx = 0.42 - s * 0.42 * runK; J.foreRx = 1.36 + 0.1 * runK; J.armRz = 0.4;
        J.armLx = 0.3 + s * 0.42 * runK; J.foreLx = 1.18 + 0.1 * runK; J.armLz = -0.42;
      }
      J.legLx = 0.16 + s * 0.74 * runK; J.legRx = -0.12 - s * 0.74 * runK; J.legLz = -0.13; J.legRz = 0.13;
      J.kneeL = -0.32 - Math.max(0, -s) * 0.85 * runK - 0.22 * runK; J.kneeR = -0.3 - Math.max(0, s) * 0.85 * runK - 0.22 * runK;
      J.y = -0.07 - 0.03 * runK + Math.abs(c) * 0.055 * runK;
      J.torsoX = -0.1 - 0.17 * runK; J.torsoY = -s * 0.13 * runK; J.torsoZ = s * 0.04 * runK; J.headX = 0.07 + 0.1 * runK; J.headY = s * 0.05 * runK;
      const br = Math.sin(t * 1.9) * 0.022;
      if (k < 0.08) {
        if (big) { J.armRx = 0.64; J.foreRx = 1.12; J.armRz = 0.38; J.handRx = 0.22; J.armLx = 0.4 + br; J.foreLx = 1.12; J.armLz = -0.4; }
        else { J.armRx = 0.62 + br; J.foreRx = 1.62; J.armRz = 0.44; J.armLx = 0.48 + br; J.foreLx = 1.5; J.armLz = -0.5; }
        J.torsoX = -0.09 + br; J.headX = 0.05; J.y = -0.1 + br * 0.4;
      }
    } else if (act === 'roar') {
      const w = sm(Math.min(1, at / 0.32)) * (1 - sm(Math.max(0, (at - 0.95) / 0.4)));
      const sh = Math.sin(t * 44) * 0.012 * w;
      J.torsoX = -0.09 + 0.3 * w; J.torsoZ = sh; J.headX = 0.05 + 0.42 * w;
      J.armLx = 0.48 - 0.75 * w; J.armRx = 0.62 - 0.9 * w; J.armLz = -0.5 - 0.85 * w; J.armRz = 0.44 + 0.8 * w; J.foreLx = 1.5 - 0.9 * w; J.foreRx = 1.62 - 1.1 * w;
      J.legLz = -0.13 - 0.12 * w; J.legRz = 0.13 + 0.12 * w; J.kneeL -= 0.2 * w; J.kneeR -= 0.2 * w; J.y -= 0.08 * w;
    } else if (act === 'crouch') {
      const cw = sm(Math.min(1, at / Math.max(0.05, BS.dur || 0.55)));
      J.y = -0.1 - 0.42 * cw; J.torsoX = -0.09 - 0.42 * cw; J.headX = 0.05 + 0.3 * cw;
      J.legLx = 0.16 + 0.58 * cw; J.legRx = -0.12 + 0.48 * cw; J.kneeL = -0.32 - 0.98 * cw; J.kneeR = -0.3 - 0.88 * cw; J.legLz = -0.13 - 0.12 * cw; J.legRz = 0.13 + 0.12 * cw;
      J.armLx = 0.48 - 1.05 * cw; J.armRx = 0.62 - 1.1 * cw; J.foreLx = 1.5 - 0.7 * cw; J.foreRx = 1.62 - 0.8 * cw; J.armLz = -0.5 - 0.3 * cw; J.armRz = 0.44 + 0.3 * cw;
    } else if (act === 'leapAir') {
      const L = BS.leap, u = Math.min(1, L.t / L.dur), up = 1 - sm(Math.min(1, Math.max(0, (u - 0.3) / 0.55)));
      J.legLx = 0.5 + 0.45 * up; J.legRx = 0.35 + 0.4 * up; J.kneeL = -0.9 - 0.55 * up; J.kneeR = -0.8 - 0.5 * up; J.legLz = -0.2; J.legRz = 0.2;
      J.torsoX = -0.3 + 0.15 * up; J.headX = 0.18;
      J.armLx = 0.98 + 1.7 * up; J.armRx = 0.98 + 1.72 * up; J.foreLx = 0.55; J.foreRx = 0.55; J.armLz = -0.3; J.armRz = 0.28;
    } else if (act === 'slamRecover') {
      const w = 1 - sm(Math.min(1, at / Math.max(0.05, BS.dur || 0.8)));
      J.y = -0.1 - 0.46 * w; J.torsoX = -0.09 - 0.56 * w; J.headX = 0.05 + 0.25 * w;
      J.legLx = 0.16 + 0.72 * w; J.legRx = -0.12 + 0.56 * w; J.kneeL = -0.32 - 1.02 * w; J.kneeR = -0.3 - 0.96 * w; J.legLz = -0.13 - 0.2 * w; J.legRz = 0.13 + 0.2 * w;
      J.armRx = 0.62 + 0.22 * w; J.foreRx = 1.62 - 1.32 * w; J.armRz = 0.44 - 0.2 * w; J.armLx = 0.48 - 0.78 * w; J.armLz = -0.5 - 0.48 * w; J.foreLx = 1.5 - 0.62 * w;
    } else if (act === 'kneel') {
      const w = sm(Math.min(1, at / 0.5));
      J.y = -0.1 - 0.46 * w; J.torsoX = -0.09 - 0.42 * w; J.headX = 0.05 - 0.25 * w;
      J.legLx = 0.16 + 0.95 * w; J.legRx = -0.12 - 0.35 * w; J.kneeL = -0.32 - 1.35 * w; J.kneeR = -0.3 - 0.2 * w; J.legLz = -0.13 - 0.15 * w; J.legRz = 0.13 + 0.1 * w;
      J.armRx = 0.62 - 0.15 * w; J.foreRx = 1.62 - 0.6 * w; J.armRz = 0.44 + 0.1 * w; J.armLx = 0.48 - 0.3 * w; J.foreLx = 1.5 - 0.5 * w; J.armLz = -0.5 - 0.3 * w;
    } else if (act === 'punch') {
      const cw = cwS(BS.hitT), sw = swS(BS.hitT, BS.dur), v = BS.variant % 3;
      if (v === 0) { // right hook
        J.torsoY = -0.62 * cw + 0.78 * sw; J.torsoX = -0.09 + 0.1 * cw - 0.24 * sw; J.torsoZ = 0.12 * cw - 0.12 * sw;
        J.armRx = 0.62 - 0.95 * cw + 0.9 * sw; J.armRz = 0.44 + 0.55 * cw - 0.6 * sw; J.foreRx = 1.62 - 0.35 * cw - 1.35 * sw; J.armRy = 0.2 * cw - 0.35 * sw; J.handRx = 0.2 + 0.3 * sw;
        J.armLx = 0.48 + 0.5 * cw - 0.1 * sw; J.foreLx = 1.5 + 0.1 * sw; J.armLz = -0.5 - 0.1 * cw; J.headY = 0.2 * cw - 0.25 * sw;
        J.bz = -0.28 * sw + 0.08 * cw; J.y = -0.1 - 0.08 * sw + 0.04 * cw; J.legLx = 0.16 + 0.16 * sw; J.legRx = -0.12 - 0.12 * sw;
      } else if (v === 1) { // left uppercut
        J.torsoY = 0.5 * cw - 0.72 * sw; J.torsoX = -0.09 + 0.28 * cw - 0.38 * sw; J.torsoZ = -0.1 * cw + 0.12 * sw;
        J.armLx = 0.48 - 0.85 * cw + 1.25 * sw; J.armLz = -0.5 - 0.2 * cw - 0.1 * sw; J.foreLx = 1.5 - 0.6 * cw - 1.2 * sw; J.armLy = -0.2 * cw + 0.3 * sw;
        J.armRx = 0.62 + 0.4 * cw - 0.15 * sw; J.foreRx = 1.62 + 0.05 * cw; J.headY = -0.16 * cw + 0.2 * sw; J.headX = 0.05 - 0.15 * cw + 0.25 * sw;
        J.y = -0.1 - 0.26 * cw + 0.2 * sw; J.legLx = 0.16 + 0.15 * sw; J.legRx = -0.12 - 0.1 * sw; J.kneeL = -0.32 - 0.4 * cw + 0.1 * sw; J.kneeR = -0.3 - 0.35 * cw; J.bz = -0.3 * sw;
      } else { // two-fisted overhead slam
        J.torsoX = -0.09 + 0.32 * cw - 0.62 * sw; J.headX = 0.05 + 0.15 * cw - 0.22 * sw;
        J.armRx = 0.62 + 2.0 * cw + 0.18 * sw; J.armLx = 0.48 + 2.1 * cw + 0.32 * sw; J.foreRx = 1.62 - 1.0 * cw - 1.35 * sw; J.foreLx = 1.5 - 1.0 * cw - 1.28 * sw;
        J.armLz = -0.5 + 0.28 * cw + 0.1 * sw; J.armRz = 0.44 - 0.28 * cw - 0.1 * sw;
        J.y = -0.1 + 0.12 * cw - 0.3 * sw; J.bz = 0.06 * cw - 0.32 * sw; J.legLx = 0.16 + 0.28 * sw; J.legRx = -0.12 - 0.2 * sw; J.kneeL = -0.32 - 0.35 * sw; J.kneeR = -0.3 - 0.32 * sw;
      }
    } else if (act === 'axeOverhead') {
      const cw = cwS(BS.hitT), sw = swS(BS.hitT, BS.dur);
      J.armRx = 0.64 + 2.15 * cw + 0.36 * sw; J.armLx = 0.4 + 2.25 * cw + 0.44 * sw; J.foreRx = 1.12 - 0.75 * cw - 1.22 * sw; J.foreLx = 1.12 - 0.72 * cw - 1.02 * sw;
      J.handRx = 0.22 + 0.35 * cw - 0.1 * sw; J.armLz = -0.4 + 0.22 * cw + 0.18 * sw; J.armRz = 0.38 - 0.18 * cw - 0.04 * sw;
      J.torsoX = -0.09 + 0.34 * cw - 0.62 * sw; J.headX = 0.05 + 0.16 * cw - 0.24 * sw; J.y = -0.1 + 0.1 * cw - 0.26 * sw; J.bz = -0.42 * sw - 0.04 * cw;
      J.legLx = 0.16 + 0.32 * sw - 0.08 * cw; J.legRx = -0.12 - 0.16 * sw + 0.08 * cw; J.kneeL = -0.32 - 0.38 * sw; J.kneeR = -0.3 - 0.32 * sw;
    } else if (act === 'axeSweep') {
      const cw = cwS(BS.hitT), sw = swS(BS.hitT, BS.dur);
      J.torsoY = -0.95 * cw + 1.05 * sw; J.torsoX = -0.09 + 0.08 * cw - 0.3 * sw; J.torsoZ = 0.1 * cw - 0.1 * sw; J.headY = -0.3 * cw + 0.32 * sw;
      J.armRx = 0.64 - 0.35 * cw + 0.75 * sw; J.armRz = 0.38 + 0.85 * cw - 0.95 * sw; J.foreRx = 1.12 - 0.55 * cw - 1.02 * sw; J.handRx = 0.22 + 0.2 * cw;
      J.armLx = 0.4 + 0.38 * cw - 0.05 * sw; J.armLz = -0.4 + 0.35 * cw + 0.2 * sw; J.foreLx = 1.12 - 0.2 * cw - 0.3 * sw;
      J.y = -0.1 - 0.1 * cw - 0.16 * sw; J.bz = -0.22 * sw; J.legLz = -0.13 - 0.1 * cw; J.legRz = 0.13 + 0.1 * cw; J.kneeL -= 0.22 * cw + 0.1 * sw; J.kneeR -= 0.2 * cw + 0.08 * sw;
    } else if (act === 'axeLunge') {
      const cw = cwS(BS.hitT), sw = swS(BS.hitT, BS.dur);
      J.torsoY = -0.6 * cw + 0.75 * sw; J.torsoX = -0.09 + 0.12 * cw - 0.5 * sw; J.headX = 0.05 + 0.12 * cw - 0.2 * sw;
      J.armRx = 0.64 - 0.5 * cw + 0.92 * sw; J.armRz = 0.38 + 0.4 * cw - 0.5 * sw; J.foreRx = 1.12 - 0.4 * cw - 1.32 * sw; J.handRx = 0.22 + 0.25 * cw;
      J.armLx = 0.4 + 0.3 * cw + 0.45 * sw; J.foreLx = 1.12 - 0.2 * cw - 0.85 * sw;
      J.y = -0.1 - 0.18 * cw - 0.12 * sw; J.bz = -0.5 * sw; J.legLx = 0.16 + 0.52 * sw; J.kneeL = -0.32 - 0.42 * sw - 0.3 * cw; J.legRx = -0.12 - 0.45 * sw; J.kneeR = -0.3 - 0.16 * sw - 0.28 * cw;
    } else if (act === 'whirlwind') {
      if (at < 0.5) {
        // windup coil: crouch, twist back, axe pulled in — then the spin erupts
        const cw = sm(Math.min(1, at / 0.42));
        J.torsoY = -1.05 * cw; J.torsoX = -0.09 - 0.22 * cw; J.headY = 0.4 * cw;
        J.armRx = 0.64 - 0.3 * cw; J.armRz = 0.38 + 0.35 * cw; J.foreRx = 1.12 + 0.35 * cw;
        J.armLx = 0.4 - 0.25 * cw; J.armLz = -0.4 - 0.3 * cw; J.foreLx = 1.12 + 0.3 * cw;
        J.y = -0.1 - 0.3 * cw; J.kneeL = -0.32 - 0.55 * cw; J.kneeR = -0.3 - 0.5 * cw; J.legLz = -0.13 - 0.18 * cw; J.legRz = 0.13 + 0.18 * cw;
      } else {
        // tornado spin: axe horizontal, arms wide, torso whipping, legs driving
        const w = Math.min(1, (at - 0.5) / 0.18) * (1 - sm(Math.max(0, (at - (BS.dur || 2.3) + 0.3)) / 0.3));
        J.torsoY = Math.sin(t * 16) * 0.55 * w; J.torsoX = -0.09 - 0.3 * w; J.torsoZ = Math.sin(t * 16 + 1.2) * 0.14 * w;
        J.headY = Math.sin(t * 16 + 0.6) * 0.3 * w; J.headX = 0.05 + 0.18 * w;
        J.armRx = 0.64 + 0.35 * w; J.armRz = 0.38 + 1.15 * w; J.foreRx = 1.12 - 0.55 * w; J.handRx = 0.22;
        J.armLx = 0.4 + 0.3 * w; J.armLz = -0.4 - 1.15 * w; J.foreLx = 1.12 - 0.55 * w; J.handLx = 0.22;
        J.legLx = 0.16 + Math.sin(t * 13) * 0.4 * w; J.legRx = -0.12 - Math.sin(t * 13) * 0.4 * w;
        J.legLz = -0.13 - 0.22 * w; J.legRz = 0.13 + 0.22 * w;
        J.kneeL = -0.32 - 0.35 * w; J.kneeR = -0.3 - 0.35 * w;
        J.y = -0.1 - 0.12 * w + Math.abs(Math.sin(t * 13)) * 0.05 * w;
      }
    } else if (act === 'airCharge' || act === 'airRecover') {
      const hold = (act === 'airCharge');
      const coil = hold ? sm(Math.min(1, at / 0.34)) : 1;
      const sw = hold ? eOut(Math.max(0, Math.min(1, (at - 0.6) / 0.22))) : 1 - sm(Math.min(1, at / Math.max(0.05, BS.dur || 0.62)));
      const cw = coil * (1 - sw);
      J.torsoY = -1.0 * cw + 1.15 * sw; J.torsoX = -0.09 - 0.18 * cw - 0.35 * sw; J.torsoZ = 0.15 * cw - 0.1 * sw;
      J.armRx = 0.64 - 0.95 * cw + 0.72 * sw; J.armRz = 0.38 + 0.8 * cw - 1.0 * sw; J.foreRx = 1.12 - 0.3 * cw - 1.0 * sw; J.handRx = 0.22 + 0.2 * cw;
      J.armLx = 0.4 + 0.45 * cw - 0.05 * sw; J.armLz = -0.4 + 0.2 * cw + 0.15 * sw; J.foreLx = 1.12 - 0.25 * cw - 0.2 * sw;
      J.y = -0.1 - 0.3 * cw - 0.08 * sw; J.kneeL = -0.32 - 0.5 * cw; J.kneeR = -0.3 - 0.45 * cw; J.legLz = -0.13 - 0.16 * cw; J.legRz = 0.13 + 0.16 * cw;
      J.headY = -0.35 * cw + 0.3 * sw; J.bz = -0.32 * sw;
      if (hold) { J.torsoX += Math.sin(t * 70) * 0.012 * cw; J.torsoY += Math.sin(t * 55) * 0.01 * cw; }
    } else if (act === 'stagger') {
      const w = Math.sin(Math.min(1, at / Math.max(0.05, BS.dur || 0.35)) * PI);
      J.torsoX = -0.09 + 0.26 * w; J.headX = 0.05 + 0.2 * w; J.y = -0.1 - 0.08 * w; J.bz = 0.12 * w;
      J.armRx = 0.62 - 0.3 * w; J.armLx = 0.48 - 0.25 * w; J.armRz = 0.44 + 0.2 * w; J.armLz = -0.5 - 0.2 * w;
      J.legLx = 0.16 - 0.15 * w; J.legRx = -0.12 + 0.2 * w; J.kneeL = -0.32 - 0.25 * w; J.kneeR = -0.3 - 0.2 * w;
    } else if (act === 'pickup') {
      const w = Math.sin(Math.min(1, at / Math.max(0.05, BS.dur || 0.62)) * PI);
      J.y = -0.1 - 0.36 * w; J.torsoX = -0.09 - 0.5 * w; J.headX = 0.05 - 0.25 * w;
      J.legLx = 0.16 + 0.45 * w; J.legRx = -0.12 + 0.35 * w; J.kneeL = -0.32 - 0.7 * w; J.kneeR = -0.3 - 0.65 * w;
      J.armRx = 0.62 + 0.3 * w; J.foreRx = 1.62 - 1.45 * w; J.handRx = 0.2 + 0.3 * w; J.armLx = 0.48 - 0.2 * w; J.foreLx = 1.5 - 0.3 * w;
    } else if (act === 'aimThrow' || act === 'throwRecover') {
      const hold = act === 'aimThrow';
      const cw = hold ? cwS(BS.hitT) : 0, sw = hold ? swS(BS.hitT, BS.dur) : 1 - sm(Math.min(1, at / Math.max(0.05, BS.dur || 0.38)));
      J.armRx = 0.62 + 1.75 * cw + 0.65 * sw; J.foreRx = 1.62 - 1.15 * cw - 1.45 * sw; J.armRz = 0.44 + 0.25 * cw; J.handRx = 0.2 + 0.3 * cw;
      J.torsoY = -0.55 * cw + 0.65 * sw; J.torsoX = -0.09 + 0.14 * cw - 0.3 * sw; J.headY = 0.25 * cw - 0.2 * sw;
      J.armLx = 0.48 + 0.55 * cw - 0.3 * sw; J.foreLx = 1.5 - 0.75 * cw; J.armLz = -0.5 - 0.1 * cw; J.bz = -0.25 * sw; J.legLx = 0.16 + 0.12 * cw;
    }
    // subtle micro-flinch while idle / chasing
    if (BS.flinchT > 0 && (act === 'idle' || act === 'chase')) { const f = Math.sin(Math.min(1, BS.flinchT / 0.14) * PI) * 0.5; if (f > 0) { J.torsoX += 0.14 * f; J.headX += 0.1 * f; J.bz += 0.06 * f; } }
    if (BS.kneel > 0 && act !== 'kneel') { const k = BS.kneel; J.y -= 0.32 * k; J.kneeL -= 0.8 * k; J.kneeR -= 0.7 * k; J.torsoX -= 0.3 * k; }
    gjApply(J);
    // cloth sway (skirt strips, loincloth, plume jiggle) — cheap trig only
    const mv = Math.min(1, BS.speed / 2.2), sw2 = Math.sin(t * 6.5) * 0.035 + Math.sin(BS.walkPh) * 0.07 * mv;
    if (GR.skirtStrips) for (let i = 0; i < GR.skirtStrips.length; i++) { const sd = GR.skirtStrips[i]; sd.g.rotation.x = sd.bx + sw2 * (0.6 + 0.4 * Math.sin(sd.a * 2 + t * 5)); }
    GR.loinF.rotation.x = -0.12 - 0.14 * mv + sw2 * 0.7; GR.loinB.rotation.x = 0.14 + 0.12 * mv - sw2 * 0.6;
    const glowK = BS.chargeGlow || 0; if (GR.axeBig && GR.axeBig.userData.glow) { GR.axeBig.userData.glow.opacity = 0.25 + 0.6 * glowK + 0.08 * Math.sin(t * 30); const gs = 1.4 + glowK * 1.6; GR.axeBig.userData.glowSprite.scale.set(gs, gs, 1); }
  }

  /* ================================================================================================================
     15. BOSS FIGHT LOGIC — phase 1 (leap + punches + 3 throwing axes), phase 2 (bull), phase 3 (battleaxe + air cut)
     ================================================================================================================ */
  const BULL = { x: CX, y: 0, z: CZ - 9, yaw: PI, state: 'hidden', t: 0, hp: BULL_HP, maxHp: BULL_HP, alive: false, legPh: 0, hitDone: false, dirX: 0, dirZ: 1, locked: false, deadT: 0, stunDur: 5.0, recoverDur: 0.9, emitT: 0, endT: 0, pawK: 0, deadVx: 0, deadVz: 0 };
  function bullReset(x, z, yaw) {
    BULL.x = x == null ? CX : x; BULL.z = z == null ? CZ - 9 : z; BULL.yaw = yaw == null ? PI : yaw; BULL.state = 'hidden'; BULL.t = 0; BULL.hp = BULL.maxHp = BULL_HP; BULL.alive = false; BULL.legPh = 0; BULL.hitDone = false; BULL.locked = false; BULL.deadT = 0; BULL.deadVx = 0; BULL.deadVz = 0;
    if (BR.root) BR.root.visible = false; if (AR.bullShadow) AR.bullShadow.visible = false; for (let i = 0; i < BR.stars.length; i++) BR.stars[i].visible = false;
  }
  function bullSet(st) { BULL.state = st; BULL.t = 0; }

  /* ---------- telegraph decals ---------- */
  function teleArrowSet(on, x, z, dx, dz, length, op) {
    if (!TELE.arrow) return;
    if (!on || !(op > 0.015)) { if (TELE.arrow.visible) TELE.arrow.visible = false; return; }
    TELE.arrow.visible = true; TELE.arrow.rotation.order = 'YXZ';
    TELE.arrow.position.set(x - CX + dx * (2.15 + length * 0.5), 0.07, z - CZ + dz * (2.15 + length * 0.5));
    TELE.arrow.rotation.set(-PI / 2, Math.atan2(-dx, -dz), 0);
    TELE.arrow.scale.set(1.75, length, 1); TELE.arrowM.opacity = op;
  }
  function teleRingSet(on, x, z, radius, op) {
    if (!TELE.ring) return;
    if (!on) { if (TELE.ring.visible) { TELE.ring.visible = false; TELE.ring2.visible = false; } return; }
    const s = radius * (1 + 0.035 * Math.sin(GS.t * 13));
    TELE.ring.visible = true; TELE.ring.position.set(x - CX, 0.07, z - CZ); TELE.ring.scale.set(s, s, 1); TELE.ringM.opacity = op;
    TELE.ring2.visible = true; TELE.ring2.position.set(x - CX, 0.055, z - CZ); TELE.ring2.scale.set(s * 0.97, s * 0.97, 1); TELE.ringM2.opacity = op * 0.17;
  }
  /* ---------- screen blur (critical punches / bull gore / air cut) ---------- */
  function clearBlur() { GS.blurT = 0; try { renderer.domElement.style.transition = ''; renderer.domElement.style.filter = ''; } catch (e) { } }
  function blurScreen(sec, px) {
    GS.blurT = Math.max(GS.blurT, sec || 0.5);
    try {
      const el = renderer.domElement; if (!el) return;
      el.style.transition = 'filter 50ms linear';
      el.style.filter = 'blur(' + (px || 6) + 'px) saturate(1.15)';
    } catch (e) { }
  }
  function blurTick(dt) {
    if (GS.blurT > 0) {
      GS.blurT -= dt;
      if (GS.blurT <= 0) { GS.blurT = 0; try { const el = renderer.domElement; if (el) { el.style.transition = 'filter 260ms ease'; el.style.filter = ''; } } catch (e) { } }
    }
  }
  /* ---------- bleed (boss axe hit: 10 % max HP over 5 s) ---------- */
  function clearBleed() { GS.bleed.t = 0; GS.bleed.acc = 2; }
  function applyBleed() {
    const m = maxHp(); GS.bleed.t = BLEED_DUR; GS.bleed.dps = (BLEED_FRAC * m) / BLEED_DUR; GS.bleed.acc = 0;
    try { UI.bleed.classList.add('on'); } catch (e) { }
  }
  function tickBleed(dt) {
    const b = GS.bleed; if (b.t <= 0) return;
    if (GS.mode !== 'fight' && GS.mode !== 'bossFight' && GS.mode !== 'miniFight') return;   // paused during cutscenes / defeat overlay
    b.t = Math.max(0, b.t - dt);
    if (GS.debugInfinite) { if (b.t <= 0) b.t = 0; return; }
    b.acc += b.dps * dt;
    if (b.acc >= 1) {
      const d = Math.floor(b.acc); b.acc -= d;
      if (FIGHT) { FIGHT.hp = Math.max(0, FIGHT.hp - d); FIGHT.hitFlash = Math.max(FIGHT.hitFlash || 0, 0.35); }
      if (GS.hurtVig < 0.18) GS.hurtVig = 0.18;
      if (FIGHT && FIGHT.hp <= 0) { onPlayerDefeated(); return; }
    }
    if (b.t <= 0) { b.acc = 0; }
  }

  /* ---------- champion melee / throw helpers ---------- */
  function startBossPunch(variant, dur, hitT) {
    const dx = player.x - BS.x, dz = player.z - BS.z, d = Math.hypot(dx, dz) || 1e-3;
    BS.atkDX = dx / d; BS.atkDZ = dz / d; BS.lungeDone = 0; BS.lungeDist = Math.min(0.85, Math.max(0, d - 1.75));
    BS.yaw = Math.atan2(-BS.atkDX, -BS.atkDZ);
    bsSetAct('punch', dur || 0.66, hitT || 0.4, variant || 0);
    gsfx('bossSwing', 0.55);
  }
  function startWhirlwind() {
    setChampWeapon('big');
    bsSetAct('whirlwind', 2.3, 0.5);
    BS.whirlCd = 6.5; BS.whirlHitCd = 0; BS.whirlEmit = 0;
    floatNum('WHIRLWIND!', 'info', 50, 28);
    gsfx('powerCharge', 0.9); gsfx('whoosh', 0.5); crowdCheer(0.5, 1.0);
  }
  function startBossAxeAtk(act) {
    const dx = player.x - BS.x, dz = player.z - BS.z, d = Math.hypot(dx, dz) || 1e-3;
    BS.atkDX = dx / d; BS.atkDZ = dz / d; BS.lungeDone = 0; BS.lungeDist = act === 'axeLunge' ? 2.3 : Math.min(0.6, Math.max(0, d - 2.5));
    BS.yaw = Math.atan2(-BS.atkDX, -BS.atkDZ);
    const dur = act === 'axeSweep' ? 1.04 : (act === 'axeOverhead' ? 0.98 : 0.92), hitT = act === 'axeSweep' ? 0.5 : (act === 'axeOverhead' ? 0.54 : 0.5);
    setChampWeapon('big'); bsSetAct(act, dur, hitT, 0);
    gsfx('swingBig', 0.75); gsfx('whoosh', 0.4);
  }
  function bossPunchHit() {
    BS.hitDone = true;
    const v = BS.variant % 3, m = maxHp(), atkX = BS.atkDX, atkZ = BS.atkDZ;
    // every punch shakes the screen, even on a whiff
    GS.shake = Math.max(GS.shake, 0.55 + (v === 2 ? 0.35 : 0.12));
    const dx = player.x - BS.x, dz = player.z - BS.z, d = Math.hypot(dx, dz) || 1e-3, dot = (dx * atkX + dz * atkZ) / d;
    const range = v === 2 ? 3.3 : 3.05;
    const ix = BS.x + atkX * Math.min(d, 2.3), iz = BS.z + atkZ * Math.min(d, 2.3);
    spawnDust(ix - CX, iz - CZ, v === 2 ? 9 : 4, v === 2 ? 1.3 : 0.7, 0.8, 0.35, 0.45);
    spawnRing(ix - CX, iz - CZ, 0.25, v === 2 ? 3.4 : 1.8, 0.32, 0xffcf90, 0.55);
    if (d <= range && dot >= 0.15) {
      const crit = Math.random() < (v === 2 ? 0.36 : 0.28);
      let dmg = m * (v === 2 ? 0.075 : 0.055); if (crit) dmg *= 1.45;
      const res = playerHurt(dmg, { kx: atkX, kz: atkZ, kb: v === 2 ? 5.4 : (crit ? 4.4 : 3.4), heavy: true, blockMul: 0.34, shake: crit ? 1.35 : 0.95 });
      if (res === 'hit' || res === 'blocked') {
        gsfx('bossPunch', 0.95);
        spawnSparks(ix - CX, 1.35, iz - CZ, crit ? 14 : 8, crit ? 0xffe14a : 0xffb070, 5.5, 0.45, 7);
        crowdCheer(0.42, 0.9);
        if (crit && res === 'hit') { blurScreen(0.5, 6); floatNum('CRITICAL HIT — VISION BLURRED', 'crit', 50, 34); }
      } else if (res === 'dodged') { gsfx('bossPunchMiss', 0.6); floatNum('DODGED', 'info', 50, 58); }
    } else { gsfx('bossPunchMiss', 0.7); }
  }
  function bossAxeHit() {
    BS.hitDone = true;
    const act = BS.act, atkX = BS.atkDX, atkZ = BS.atkDZ, m = maxHp();
    const dx = player.x - BS.x, dz = player.z - BS.z, d = Math.hypot(dx, dz) || 1e-3, dot = (dx * atkX + dz * atkZ) / d;
    const range = act === 'axeSweep' ? 4.0 : (act === 'axeLunge' ? 3.6 : 3.8), arc = act === 'axeSweep' ? -0.3 : (act === 'axeLunge' ? 0.42 : 0.36);
    const dmgF = act === 'axeSweep' ? 0.07 : (act === 'axeLunge' ? 0.09 : 0.085), kb = act === 'axeSweep' ? 5.2 : 4.6;
    GS.shake = Math.max(GS.shake, 0.85);
    const gx = BS.x + atkX * 2.3, gz = BS.z + atkZ * 2.3;
    spawnDust(gx - CX, gz - CZ, 9, 1.3, 1.2, 0.3, 0.55); spawnRing(gx - CX, gz - CZ, 0.3, 2.8, 0.4, 0xffcf90, 0.6);
    gsfx('thud', 0.75); gsfx('swingBig', 0.5);
    if (d <= range && dot >= arc) {
      const crit = Math.random() < 0.25; let dmg = m * dmgF; if (crit) dmg *= 1.4;
      const res = playerHurt(dmg, { kx: atkX, kz: atkZ, kb: kb, heavy: true, blockMul: 0.3, shake: 1.15 });
      if (res === 'hit' || res === 'blocked') {
        gsfx('axeHit', 0.9); spawnSparks(BS.x - CX + atkX * 2.0, 1.3, BS.z - CZ + atkZ * 2.0, crit ? 16 : 9, crit ? 0xffe14a : 0xffc080, 6, 0.45, 7);
        crowdCheer(0.5, 1.0);
        if (crit && res === 'hit') { blurScreen(0.5, 6); floatNum('CRITICAL HIT — VISION BLURRED', 'crit', 50, 34); }
      } else if (res === 'dodged') floatNum('DODGED', 'info', 50, 58);
    }
  }
  /* boss phase-1 leap-slam opening */
  function champLeapStart() {
    const L = BS.leap; L.on = true; L.ph = 'crouch'; L.t = 0; L.locked = false; L.hit = false; L.tx = player.x; L.tz = player.z; L.sx = BS.x; L.sz = BS.z; L.h = 8.2; L.airDur = 0.95;
    BS.act = 'crouch'; BS.actT = 0; BS.dur = 0.56; BS.hitT = 0; BS.hitDone = false; BS.invuln = 1.4; BS.y = 0;
    gsfx('roar', 0.6); crowdCheer(0.35, 0.9); floatNum('LEAP SLAM!', 'info', 50, 34);
  }
  function champLeapTick(dt, dirx, dirz, d) {
    const L = BS.leap, m = maxHp();
    if (BS.act === 'crouch') {
      L.t += dt; BS.actT = L.t;
      if (!L.locked) { L.tx = Math.max(CX - 19.2, Math.min(CX + 19.2, player.x)); L.tz = Math.max(CZ - 19.2, Math.min(CZ + 19.2, player.z)); teleRingSet(true, L.tx, L.tz, 3.3, 0.35 + 0.35 * Math.min(1, L.t / 0.36)); }
      if (L.t >= 0.37 && !L.locked) { L.locked = true; L.tx = Math.max(CX - 19.2, Math.min(CX + 19.2, player.x)); L.tz = Math.max(CZ - 19.2, Math.min(CZ + 19.2, player.z)); gsfx('stingShort', 0.5); }
      if (L.locked) teleRingSet(true, L.tx, L.tz, 3.3, 0.7 + 0.3 * Math.sin(GS.t * 26));
      const ty = Math.atan2(-(L.tx - BS.x), -(L.tz - BS.z)); BS.yaw += angDiff(ty, BS.yaw) * Math.min(1, dt * 6);
      if (L.t >= BS.dur) {
        BS.act = 'leapAir'; BS.actT = 0; L.t = 0; L.sx = BS.x; L.sz = BS.z; gsfx('leap', 0.95); GS.shake = Math.max(GS.shake, 0.3);
        spawnDust(BS.x - CX, BS.z - CZ, 10, 1.4, 1.3, 0.25, 0.6); spawnRing(BS.x - CX, BS.z - CZ, 0.6, 3.4, 0.4, 0xffd9a0, 0.7);
      }
      return;
    }
    if (BS.act === 'leapAir') {
      L.t += dt; BS.actT = L.t;
      const u = Math.min(1, L.t / L.airDur), e = u; // symmetric arc
      BS.x = lerp(L.sx, L.tx, eOut(u)); BS.z = lerp(L.sz, L.tz, eOut(u)); BS.y = 4 * L.h * u * (1 - u);
      if (u >= 1) {
        BS.y = 0; BS.x = L.tx; BS.z = L.tz; L.on = false; BS.act = 'slamRecover'; BS.actT = 0; BS.dur = 0.82; BS.hitDone = true; BS.invuln = 0.35;
        const lx = BS.x - CX, lz = BS.z - CZ;
        GS.shake = Math.max(GS.shake, 2.3); crowdCheer(0.95, 1.5);
        gsfx('quake', 1.0); gsfx('land', 1.0); gsfx('bossPunch', 0.85);
        flashFx('radial-gradient(ellipse at 50% 55%,rgba(255,242,214,.95) 0%,rgba(255,180,100,.4) 40%,rgba(0,0,0,0) 75%)', 380, 0.85);
        spawnDust(lx, lz, 24, 2.6, 1.8, 0.35, 1.0); spawnRing(lx, lz, 0.8, 10, 0.8, 0xffd9a0, 0.95); spawnRing(lx, lz, 0.4, 5.6, 0.55, 0xffffff, 0.7);
        spawnDebris(lx, 0.3, lz, 18, 0x9a8468, 6.8, 1.25); spawnSparks(lx, 0.6, lz, 16, 0xffd27a, 7.5, 0.6, 7);
        if (Math.hypot(player.x - BS.x, player.z - BS.z) < 3.35) {
          const kx = (player.x - BS.x) / 3.35, kz = (player.z - BS.z) / 3.35;
          playerHurt(m * 0.055, { kx: kx, kz: kz, kb: 5.5, heavy: true, blockMul: 0.4, shake: 1.2 });
        }
        BS.cd = 0.75; BS.nextAxeT = GS.t + 2.4;
      }
      return;
    }
    if (BS.act === 'slamRecover') {
      if (BS.actT >= BS.dur) { bsSetAct('idle', 0); BS.cd = 0.55; }
      return;
    }
  }

  /* main boss tick (phase 1 & 3 on foot). Phase 16 rider pose is driven from bullTick. */
  function champBossTick(dt) {
    if (!GR.root || !GR.root.visible) return;
    BS.actT += dt; BS.flashT = Math.max(0, BS.flashT - dt); BS.flinchT = Math.max(0, BS.flinchT - dt); BS.invuln = Math.max(0, BS.invuln - dt); BS.whirlCd = Math.max(0, (BS.whirlCd || 0) - dt);
    if (GS.bossHold || GS.mode !== 'bossFight' || GS.phase === 2) return;
    BS.cd = Math.max(0, BS.cd - dt); BS.airCd = Math.max(0, BS.airCd - dt);
    const dx = player.x - BS.x, dz = player.z - BS.z, d = Math.hypot(dx, dz) || 1e-3, dirx = dx / d, dirz = dz / d;
    let faceYaw = Math.atan2(-dirx, -dirz), moveX = 0, moveZ = 0, spd = 0;
    const p1 = GS.phase === 1;
    const lungeStep = (amt) => {
      const u = Math.min(1, BS.actT / Math.max(0.05, BS.hitT)); const want = amt * eOut(u); const delta = want - (BS.lungeDone || 0); BS.lungeDone = want;
      if (delta > 0 && Math.hypot(player.x - BS.x, player.z - BS.z) > 1.45) {
        const nx = BS.x + BS.atkDX * delta, nz = BS.z + BS.atkDZ * delta, rr = Math.hypot(nx - CX, nz - CZ);
        if (rr < 20.7) { BS.x = nx; BS.z = nz; }
      }
      faceYaw = Math.atan2(-BS.atkDX, -BS.atkDZ);
    };
    if (BS.act === 'crouch' || BS.act === 'leapAir' || BS.act === 'slamRecover') {
      champLeapTick(dt, dirx, dirz, d);
      const fy = BS.leap.locked ? Math.atan2(-(BS.leap.tx - BS.x), -(BS.leap.tz - BS.z)) : faceYaw; BS.yaw += angDiff(fy, BS.yaw) * Math.min(1, dt * 7);
      BS.speed = 0; champAnim(dt); return;
    }
    if (BS.act === 'stagger') {
      BS.speed = 0; if (BS.actT >= BS.dur) { bsSetAct('idle', 0); BS.cd = Math.max(BS.cd, 0.4); }
      champAnim(dt); return;
    }
    if (BS.act === 'punch') {
      lungeStep(BS.lungeDist || 0);
      if (!BS.hitDone && BS.actT >= BS.hitT) { BS.hitDone = true; bossPunchHit(); }
      if (BS.actT >= BS.dur) {
        if (BS.comboLeft > 0) { BS.comboLeft--; startBossPunch((BS.variant + 1 + ((Math.random() * 2) | 0)) % 3, 0.56, 0.34); }
        else { bsSetAct('idle', 0); BS.cd = p1 ? rnd(0.95, 1.55) : rnd(0.7, 1.15); }
      }
      BS.speed = 0; BS.yaw += angDiff(faceYaw, BS.yaw) * Math.min(1, dt * 9); champAnim(dt); return;
    }
    if (BS.act === 'axeOverhead' || BS.act === 'axeSweep' || BS.act === 'axeLunge') {
      lungeStep(BS.lungeDist || 0);
      if (!BS.hitDone && BS.actT >= BS.hitT) { BS.hitDone = true; bossAxeHit(); }
      if (BS.actT >= BS.dur) { bsSetAct('idle', 0); BS.cd = rnd(0.72, 1.18); }
      BS.speed = 0; BS.yaw += angDiff(faceYaw, BS.yaw) * Math.min(1, dt * 9); champAnim(dt); return;
    }
    if (BS.act === 'whirlwind') {
      BS.whirlHitCd = Math.max(0, (BS.whirlHitCd || 0) - dt);
      if (BS.actT < 0.5) {
        // windup: coil toward the player, axe pulled back
        faceYaw = Math.atan2(-dirx, -dirz);
        GS.shake = Math.max(GS.shake, 0.12);
      } else {
        // spin fast like a tornado, advancing on the player with the axe held horizontal
        faceYaw = BS.yaw + dt * 15;
        moveX = dirx; moveZ = dirz; spd = 3.1;
        BS.whirlEmit = (BS.whirlEmit || 0) + dt;
        if (BS.whirlEmit > 0.07) {
          BS.whirlEmit = 0;
          const a = Math.random() * Math.PI * 2;
          spawnDust(BS.x - CX + Math.cos(a) * 1.6, BS.z - CZ + Math.sin(a) * 1.6, 3, 1.1, 1.0, 0.3, 0.5);
          if (Math.random() < 0.4) gsfx('whoosh', 0.22);
        }
        if (BS.whirlHitCd <= 0 && d < 3.05 && player.y < 0.95) {
          BS.whirlHitCd = 0.9;
          const m = maxHp();
          const res = playerHurt(m * 0.09, { kx: dirx, kz: dirz, kb: 5.6, heavy: true, blockMul: 0.35, shake: 1.1 });
          if (res === 'hit' || res === 'blocked') {
            gsfx('axeHit', 0.9); spawnSparks(BS.x - CX + dirx * 1.8, 1.3, BS.z - CZ + dirz * 1.8, 12, 0xffc080, 6, 0.45, 7);
            crowdCheer(0.45, 0.9); GS.shake = Math.max(GS.shake, 0.7);
          } else if (res === 'dodged') floatNum('DODGED', 'info', 50, 58);
        }
      }
      if (BS.actT >= BS.dur) { bsSetAct('idle', 0); BS.cd = Math.max(BS.cd, 0.55); }
    } else if (BS.act === 'toCache') {
      const c = AR.caches[BS.cacheIdx % AR.caches.length];
      if (!c) { bsSetAct('idle', 0); BS.cd = 0.8; }
      else {
        const cdx = c.x - (BS.x - CX), cdz = c.z - (BS.z - CZ), cd = Math.hypot(cdx, cdz) || 1e-3;
        faceYaw = Math.atan2(-cdx, -cdz);
        if (cd < 1.1) { bsSetAct('pickup', 0.62); gsfx('whoosh', 0.35); }
        else { moveX = cdx / cd; moveZ = cdz / cd; spd = BOSS_SPD1 * 1.24; }
      }
    } else if (BS.act === 'pickup') {
      if (!BS.hitDone && BS.actT >= 0.3) { BS.hitDone = true; const c = AR.caches[BS.cacheIdx % AR.caches.length]; if (c) { c.taken = true; c.axe.visible = false; c.glow.visible = false; } setChampWeapon('throw'); gsfx('pickupGet', 0.6); }
      if (BS.actT >= BS.dur) { bsSetAct('aimThrow', 0.98, 0.62); BS.hitDone = false; }
    } else if (BS.act === 'aimThrow') {
      faceYaw = Math.atan2(-BS.atkDX, -BS.atkDZ);
      if (!BS.hitDone && BS.actT >= BS.hitT) {
        BS.hitDone = true;
        const tx = player.x + (player.vx || 0) * 0.035, tz = player.z + (player.vz || 0) * 0.035;
        let tdx = tx - BS.x, tdz = tz - BS.z; const tl = Math.hypot(tdx, tdz) || 1; tdx /= tl; tdz /= tl;
        BS.atkDX = tdx; BS.atkDZ = tdz; faceYaw = Math.atan2(-tdx, -tdz);
        spawnThrownAxe(BS.x + tdx * 1.15, BS.z + tdz * 1.15, tdx, tdz, 26); gsfx('axeThrow', 0.95); setChampWeapon('none'); BS.axesLeft = Math.max(0, BS.axesLeft - 1);
        GS.shake = Math.max(GS.shake, 0.25);
      }
      if (BS.actT >= BS.dur) bsSetAct('throwRecover', 0.4);
    } else if (BS.act === 'throwRecover') {
      if (BS.actT >= BS.dur) { bsSetAct('idle', 0); BS.cd = Math.max(BS.cd, 0.35); BS.nextAxeT = GS.t + rnd(3.0, 4.2); }
    } else if (BS.act === 'airCharge') {
      faceYaw = BS.airLocked ? Math.atan2(-BS.airDX, -BS.airDZ) : Math.atan2(-dirx, -dirz);
      if (!BS.airLocked && BS.actT >= 0.4) {
        BS.airLocked = true; let ax = player.x - BS.x, az = player.z - BS.z; const al = Math.hypot(ax, az) || 1; BS.airDX = ax / al; BS.airDZ = az / al;
        floatNum('LOCKED ON', 'info', 50, 42);
      }
      BS.chargeGlow = Math.min(1, BS.actT / 0.5);
      BS.chgEmit = (BS.chgEmit || 0) + dt;
      if (BS.chgEmit > 0.045) { BS.chgEmit = 0; const hx = BS.x - CX + Math.sin(BS.yaw) * 0.4, hz = BS.z - CZ + Math.cos(BS.yaw) * 0.4; spawnSparks(hx + rnd(-0.7, 0.7), 1.4 + rnd(-0.5, 0.6), hz + rnd(-0.7, 0.7), 1, 0xffd27a, 2.0, 0.32, -2.2); }
      // ground telegraph along the locked swing direction
      if (BS.airLocked) { const lx = BS.airDX, lz = BS.airDZ; teleArrowSet(true, BS.x + lx * 1.2, BS.z + lz * 1.2, lx, lz, 22, 0.4 + 0.35 * Math.min(1, (BS.actT - 0.4) / 0.3)); } else { const lx = dirx, lz = dirz; teleArrowSet(true, BS.x, BS.z, lx, lz, 20, 0.22); }
      if (!BS.hitDone && BS.actT >= 0.82) {
        BS.hitDone = true; BS.chargeGlow = 0;
        const sx = BS.x + BS.airDX * 1.35, sz = BS.z + BS.airDZ * 1.35;
        spawnAirBolt(sx, sz, BS.airDX, BS.airDZ); gsfx('airCut', 1.0); gsfx('swingBig', 0.8); GS.shake = Math.max(GS.shake, 0.8);
        spawnDust(sx - CX, sz - CZ, 9, 1.3, 1.2, 0.3, 0.6); spawnSparks(sx - CX, 1.3, sz - CZ, 16, 0xffd27a, 6.5, 0.45, 4);
        BS.airCd = 3.1; bsSetAct('airRecover', 0.66);
      }
    } else if (BS.act === 'airRecover') {
      BS.chargeGlow = 0; faceYaw = Math.atan2(-BS.airDX, -BS.airDZ);
      if (BS.actT >= BS.dur) { bsSetAct('idle', 0); BS.cd = Math.max(BS.cd, 0.32); }
    } else {
      // idle / chase: pick the next action
      BS.chargeGlow = 0;
      if (p1) {
        if (BS.axesLeft > 0 && GS.t >= BS.nextAxeT && BS.cd <= 0.4) {
          BS.cacheIdx = (BS.cacheIdx + 1) % AR.caches.length; bsSetAct('toCache', 0);
          floatNum(BS.axesLeft === 3 ? 'CHAMPION GOES FOR A THROWING AXE' : 'HE GOES FOR ANOTHER AXE — ' + BS.axesLeft + ' LEFT', 'info', 50, 28); gsfx('whoosh', 0.35);
        } else if (d < 3.05 && BS.cd <= 0) {
          const v = Math.random() < 0.22 ? 2 : ((Math.random() * 3) | 0);
          startBossPunch(v, 0.66, 0.4);
          BS.comboLeft = Math.random() < 0.45 ? 1 : (Math.random() < 0.25 ? 2 : 0);
        } else if (d < 3.05) {
          const side = Math.sin(GS.t * 0.7) > 0 ? 1 : -1; moveX = -dirz * side * 0.55 + dirx * 0.15; moveZ = dirx * side * 0.55 + dirz * 0.15; spd = BOSS_SPD1 * 0.55;
        } else { moveX = dirx; moveZ = dirz; spd = BOSS_SPD1 * (d > 9 ? 1.08 : 1); }
      } else {
        if (d > 8.2 && BS.airCd <= 0) {
          bsSetAct('airCharge', 0.82, 0.82); BS.airLocked = false; BS.chargeGlow = 0; BS.hitDone = false;
          gsfx('powerCharge', 0.85); floatNum('CHARGING', 'info', 50, 28); crowdCheer(0.4, 0.9);
        } else if (d < 6.5 && BS.cd <= 0 && (BS.whirlCd || 0) <= 0 && Math.random() < 0.34) {
          startWhirlwind();
        } else if (d < 3.75 && BS.cd <= 0) {
          const r = Math.random(); const a = r < 0.36 ? 'axeSweep' : (r < 0.68 ? 'axeOverhead' : (d > 2.3 ? 'axeLunge' : 'axeOverhead'));
          startBossAxeAtk(a);
        } else if (d < 3.7) {
          const side = Math.sin(GS.t * 0.8) > 0 ? 1 : -1; moveX = -dirz * side * 0.5 + dirx * 0.1; moveZ = dirx * side * 0.5 + dirz * 0.1; spd = BOSS_SPD3 * 0.5;
        } else { moveX = dirx; moveZ = dirz; spd = BOSS_SPD3 * (d > 9 ? 1.12 : 1); }
      }
    }
    if (spd > 0 && (moveX || moveZ)) {
      const ml = Math.hypot(moveX, moveZ) || 1; moveX /= ml; moveZ /= ml;
      const nx = BS.x + moveX * spd * dt, nz = BS.z + moveZ * spd * dt, rr = Math.hypot(nx - CX, nz - CZ), lim = 20.6;
      if (rr > lim) { BS.x = CX + (nx - CX) * lim / rr; BS.z = CZ + (nz - CZ) * lim / rr; } else { BS.x = nx; BS.z = nz; }
      const sx = BS.x - player.x, sz = BS.z - player.z, sd = Math.hypot(sx, sz);
      if (sd < 1.35 && sd > 1e-3) { BS.x += sx / sd * (1.35 - sd) * 0.8; BS.z += sz / sd * (1.35 - sd) * 0.8; }
    }
    // never stand inside the player (e.g. after landing the opening leap on top of them, or when the player walks into him)
    { const sx = BS.x - player.x, sz = BS.z - player.z, sd = Math.hypot(sx, sz); if (sd < 1.55) { if (sd > 1e-3) { BS.x = player.x + sx / sd * 1.55; BS.z = player.z + sz / sd * 1.55; } else { BS.x = player.x - Math.sin(BS.yaw) * 1.55; BS.z = player.z - Math.cos(BS.yaw) * 1.55; } } }
    BS.yaw += angDiff(faceYaw, BS.yaw) * Math.min(1, dt * 8.5);
    BS.speed = spd; BS.walkPh += dt * (2.2 + spd * 3.3);
    champAnim(dt);
  }

  /* ---------- armoured bull AI + rider sync (phase 0 = bull alive during phase 2) ---------- */
  function bullCharge() { if (BULL.alive && BULL.state === 'aim' && !BULL.locked) { BULL.t = Math.max(BULL.t, 0.78); } }
  function bullStun(sec) { if (BULL.alive && (BULL.state === 'charge' || BULL.state === 'aim' || BULL.state === 'recover')) { bullSet('stunned'); BULL.t = 0; BULL.stunDur = Math.max(0.5, sec == null ? BULL_STUN_DUR : sec); BULL.locked = false; gsfx('bullStun', 0.9); } }
  function bullTick(dt) {
    if (!BR.root) return;
    if (!BULL.alive && BULL.state !== 'dead') { if (BR.root.visible) BR.root.visible = false; if (AR.bullShadow) AR.bullShadow.visible = false; for (let i = 0; i < BR.stars.length; i++) BR.stars[i].visible = false; return; }
    BR.root.visible = true; if (AR.bullShadow) { AR.bullShadow.visible = true; AR.bullShadow.position.set(BULL.x - CX, 0.035, BULL.z - CZ); AR.bullShadow.scale.set(4.2, 5.0, 1); }
    if (BULL.state === 'dead') { BULL.deadT += dt; BULL.t += dt; bullApplyPose(BULL, dt); return; }
    BULL.t += dt;
    if (GS.bossHold || GS.mode !== 'bossFight' || GS.phase !== 2) { bullApplyPose(BULL, dt); return; }
    const dx = player.x - BULL.x, dz = player.z - BULL.z, d = Math.hypot(dx, dz) || 1e-3, dirx = dx / d, dirz = dz / d;
    if (BULL.state === 'aim') {
      const aimDur = BULL_AIM_DUR;
      if (!BULL.locked) {
        BULL.yaw += angDiff(Math.atan2(-dirx, -dirz), BULL.yaw) * Math.min(1, dt * 3.6);
        if (d > 8.0) { BULL.x += dirx * 4.0 * dt; BULL.z += dirz * 4.0 * dt; }
        const fx = -Math.sin(BULL.yaw), fz = -Math.cos(BULL.yaw);
        teleArrowSet(true, BULL.x, BULL.z, fx, fz, Math.min(24, 11 + d), 0.32 + 0.2 * Math.sin(GS.t * 15));
        // faint target ring under the player during the tracking part
        if (BULL.t >= 0.78) {
          BULL.locked = true; BULL.dirX = dirx; BULL.dirZ = dirz; BULL.yaw = Math.atan2(-dirx, -dirz);
          gsfx('snort', 0.85); floatNum('LOCKED ON', 'info', 50, 40);
        }
      } else {
        teleArrowSet(true, BULL.x, BULL.z, BULL.dirX, BULL.dirZ, 26, 0.72 + 0.28 * Math.sin(GS.t * 28));
        if (BULL.t >= aimDur) {
          bullSet('charge'); BULL.t = 0; BULL.hitDone = false; BULL.locked = false; BULL.chargeT = 0;
          gsfx('bullCharge', 1.0); GS.shake = Math.max(GS.shake, 0.4); spawnDust(BULL.x - CX, BULL.z - CZ, 10, 1.4, 1.2, 0.3, 0.5);
        }
      }
    } else if (BULL.state === 'charge') {
      const dur = 1.85, sp = Math.min(19.5, 9 + BULL.t * 36);
      BULL.x += BULL.dirX * sp * dt; BULL.z += BULL.dirZ * sp * dt; BULL.yaw = Math.atan2(-BULL.dirX, -BULL.dirZ);
      BULL.emitT += dt;
      if (BULL.emitT > 0.05) { BULL.emitT = 0; spawnDust(BULL.x - CX - BULL.dirX * 1.2 + rnd(-0.5, 0.5), BULL.z - CZ - BULL.dirZ * 1.2 + rnd(-0.5, 0.5), 1, 0.5, 1.05, 0.25, 0.4); }
      if (!BULL.hitDone) {
        const pd = Math.hypot(player.x - BULL.x, player.z - BULL.z);
        if (pd < 2.25) {
          const res = playerHurt(maxHp() * BULL_HIT_FRAC, { blockable: false, kx: BULL.dirX, kz: BULL.dirZ, kb: 7.5, heavy: true, shake: 2.4 });
          if (res !== 'dodged') {
            BULL.hitDone = true; BULL.endT = 0.42; gsfx('bullHit', 1.0);
            flashFx('radial-gradient(ellipse at 50% 50%,rgba(255,224,204,.95) 0%,rgba(220,44,30,.55) 45%,rgba(0,0,0,0) 80%)', 520, 0.9); blurScreen(0.85, 8);
            GS.shake = Math.max(GS.shake, 2.4); spawnSparks(player.x - CX, 1.2, player.z - CZ, 22, 0xff6a4a, 8, 0.6, 8); crowdCheer(1.0, 1.6);
            floatNum('GORED!', 'crit', 50, 40);
          } else if (!BULL.dodgeSaid || GS.t - BULL.dodgeSaid > 1.5) { BULL.dodgeSaid = GS.t; floatNum('DODGED', 'info', 50, 56); }
        }
      }
      const rr = Math.hypot(BULL.x - CX, BULL.z - CZ);
      if (rr > 20.6) { BULL.x = CX + (BULL.x - CX) * 20.6 / rr; BULL.z = CZ + (BULL.z - CZ) * 20.6 / rr; if (!BULL.hitDone) { bullMissed(); } }
      if (BULL.hitDone) { BULL.endT -= dt; if (BULL.endT <= 0) { bullSet('recover'); BULL.recoverDur = 0.95; } }
      else if (BULL.t >= dur) { if (BULL.state === 'charge') bullMissed(); }
    } else if (BULL.state === 'stunned') {
      if (BULL.t >= BULL.stunDur) { bullSet('recover'); BULL.recoverDur = 0.55; gsfx('snort', 0.55); }
    } else if (BULL.state === 'recover') {
      if (BULL.t >= BULL.recoverDur) { bullSet('aim'); BULL.locked = false; BULL.hitDone = false; }
    }
    bullApplyPose(BULL, dt);
    // sync mounted rider (phase 2)
    if (BS.mounted) {
      const charging = BULL.state === 'charge';
      BS.bullLean = charging ? 1 : (BULL.state === 'aim' ? 0.35 : (BULL.state === 'stunned' ? -0.2 : 0));
      BS.kneel = BULL.state === 'recover' ? 0.3 : 0;
      BS.rideX = BULL.x - BULL.dirX * 0.02; BS.rideZ = BULL.z - 0.05; BS.rideYaw = BULL.yaw; BS.rideBob = Math.abs(Math.sin(BULL.legPh)) * (charging ? 0.07 : 0.035);
      champAnim(dt);
    }
  }
  function bullMissed() {
    if (BULL.state !== 'charge') return;
    bullSet('stunned'); BULL.stunDur = BULL_STUN_DUR; BULL.locked = false; BULL.hitDone = false;
    gsfx('bullStun', 0.95); GS.shake = Math.max(GS.shake, 0.55);
    spawnDust(BULL.x - CX, BULL.z - CZ, 14, 1.8, 1.5, 0.3, 0.5); spawnRing(BULL.x - CX, BULL.z - CZ, 0.8, 4.4, 0.5, 0xffc060, 0.85);
    floatNum('STUNNED!', 'info', 50, 34); crowdCheer(0.6, 1.2);
  }

  /* ---------- damage application to boss / bull ---------- */
  function champDamage(amount, crit) {
    if (GS.mode !== 'bossFight' || GS.bossHold) return 0;
    if (GS.phase !== 1 && GS.phase !== 3) return 0;
    if (BS.invuln > 0 || BS.act === 'leapAir' || BS.act === 'crouch' || BS.act === 'slamRecover') { floatNum('IMMUNE', 'info', 50, 42); return 0; }
    const dmg = Math.max(1, Math.round(amount));
    BS.hp = Math.max(0, BS.hp - dmg); BS.flashT = 0.12;
    floatNum(String(dmg), crit ? 'crit' : '', 50, 40);
    spawnSparks(BS.x - CX + rnd(-0.35, 0.35), 1.35, BS.z - CZ + rnd(-0.35, 0.35), crit ? 12 : 6, crit ? 0xffe14a : 0xffb070, 5.5, 0.4, 7);
    if (BS.flinchT <= 0 && (BS.act === 'idle' || BS.act === 'chase' || BS.act === 'throwRecover' || BS.act === 'airRecover')) BS.flinchT = crit ? 0.24 : 0.11;
    if (BS.hp <= 0) {
      if (GS.phase === 1) startBossCut('toPhase2');
      else startVictory();
    }
    return dmg;
  }
  function bullDamage(amount, crit) {
    if (GS.mode !== 'bossFight' || GS.phase !== 2 || GS.bossHold || !BULL.alive) return 0;
    const mult = BULL.state === 'stunned' ? 1.3 : 1.15;
    const dmg = Math.max(1, Math.round(amount * mult));
    BULL.hp = Math.max(0, BULL.hp - dmg);
    floatNum(String(dmg), crit ? 'crit' : '', 50, 38);
    spawnSparks(BULL.x - CX + rnd(-0.7, 0.7), 1.5, BULL.z - CZ + rnd(-0.7, 0.7), crit ? 14 : 7, crit ? 0xffe14a : 0xffc080, 5.5, 0.45, 6);
    if (BULL.hp <= 0) {
      BULL.alive = false; bullSet('dead'); BULL.deadT = 0; BULL.hp = 0; hideChampRider();
      startBossCut('toPhase3');
    }
    return dmg;
  }
  function hideChampRider() { if (GR.root) GR.root.visible = false; if (AR.champShadow) AR.champShadow.visible = false; }

  /* ---------- thrown axes + air-pressure cuts update ---------- */
  function thrownTick(dt) {
    if (!GS.thrown) return;
    for (let i = 0; i < GS.thrown.length; i++) {
      const a = GS.thrown[i]; if (!a.on) continue;
      a.t += dt;
      if (a.stuck) {
        a.stuckT += dt;
        if (a.stuckT > 1.35) { a.on = false; a.m.visible = false; }
        else if (a.stuckT > 0.85) a.m.scale.setScalar(1.2 * Math.max(0.02, 1 - (a.stuckT - 0.85) / 0.5));
        continue;
      }
      a.x += a.vx * dt; a.z += a.vz * dt; a.y = 1.72 - 0.12 * a.t; a.spin += dt * 34;
      a.m.position.set(a.x - CX, a.y, a.z); a.m.rotation.set(0, Math.atan2(-a.vx, -a.vz), a.spin, 'YXZ');
      a.emitT += dt; if (a.emitT > 0.05) { a.emitT = 0; spawnSparks(a.x - CX, a.y, a.z - CZ, 1, 0xffd27a, 0.7, 0.2, 0.4); }
      if (!a.hit && GS.mode === 'bossFight' && GS.phase === 1) {
        const pd = Math.hypot(player.x - a.x, player.z - a.z);
        if (pd < 0.95 && Math.abs((player.y + 1.15) - a.y) < 1.55) {
          const sp = Math.hypot(a.vx, a.vz) || 1, kx = a.vx / sp, kz = a.vz / sp;
          const res = playerHurt(maxHp() * AXE_HIT_FRAC, { blockable: true, blockMul: 0.5, kx: kx, kz: kz, kb: 3.4, heavy: true, shake: 1.05 });
          if (res !== 'dodged') {
            a.hit = true; const guarded = (res === 'blocked');
            if (!guarded) applyBleed();
            gsfx('axeHit', 0.95); if (!guarded) gsfx('bleed', 0.9);
            if (guarded) floatNum('GUARDED', 'info', 50, 48);
            else floatNum('BLEEDING ? ' + Math.round(BLEED_FRAC * 100) + '% OVER ' + BLEED_DUR + 's', 'hurt', 50, 48);
            spawnSparks(a.x - CX, 1.3, a.z - CZ, 12, 0xff5a4a, 6, 0.5, 7);
            a.stuck = true; a.stuckT = 0; a.y = 0.42; a.m.position.set(a.x - CX, a.y, a.z); a.m.rotation.set(0.9, Math.atan2(-kx, -kz), 0.5, 'YXZ');
            continue;
          }
        }
      }
      const rr = Math.hypot(a.x - CX, a.z - CZ);
      if (a.t > 2.3 || rr > 23.4) {
        if (rr <= 21.6 && rr > 2) { a.stuck = true; a.stuckT = 0; a.y = 0.42; a.m.position.set(a.x - CX, a.y, a.z); spawnDust(a.x - CX, a.z - CZ, 3, 0.4, 0.6, 0.2, 0.3); gsfx('axeStick', 0.6); }
        else { a.on = false; a.m.visible = false; }
      }
    }
  }
  function breakStuff(brk) {
    if (!brk || brk.broken) return;
    brk.broken = true; brk.grp.visible = false;
    const lx = brk.x, lz = brk.z;
    spawnDebris(lx, 0.9, lz, 11, brk.type === 'post' ? 0x6b4a2a : 0xa85a2a, 5.4, 1.15);
    spawnDust(lx, lz, 9, 1.3, 1.25, 0.5, 0.6); spawnSparks(lx, 1.0, lz, 8, 0xffd0a0, 5, 0.4, 7);
    gsfx(brk.type === 'post' ? 'woodCrack' : 'urn', 0.9); GS.shake = Math.max(GS.shake, 0.25); crowdCheer(0.32, 0.7);
    floatNum(brk.type === 'post' ? 'POST SPLIT!' : 'URN SHATTERED!', 'info', 50, 36);
  }
  function airBoltsTick(dt) {
    if (!GS.airBolts) return;
    for (let i = 0; i < GS.airBolts.length; i++) {
      const b = GS.airBolts[i]; if (!b.on) continue;
      b.t += dt; b.x += b.dx * b.speed * dt; b.z += b.dz * b.speed * dt;
      b.grp.position.set(b.x - CX, b.y + Math.sin(b.t * 20) * 0.04, b.z - CZ);
      b.grp.rotation.set(0, Math.atan2(-b.dx, -b.dz), Math.sin(b.t * 26) * 0.045, 'YXZ');
      const sc = 1 + 0.05 * Math.sin(b.t * 32); b.grp.scale.set(sc, sc, 1);
      b.emitT += dt;
      if (b.emitT > 0.04) {
        b.emitT = 0; const px = b.x - b.dx * 1.1, pz = b.z - b.dz * 1.1;
        spawnDust(px - CX + rnd(-0.6, 0.6), pz - CZ + rnd(-0.6, 0.6), 1, 0.5, 0.95, 0.3, 0.35);
        spawnSparks(px - CX + rnd(-0.8, 0.8), 0.5 + Math.random() * 1.3, pz - CZ + rnd(-0.8, 0.8), 1, 0xffd27a, 1.6, 0.3, -1.6);
      }
      for (let k = 0; k < AR.breaks.length; k++) {
        const brk = AR.breaks[k]; if (brk.broken) continue;
        if (Math.hypot(b.x - (CX + brk.x), b.z - (CZ + brk.z)) < 1.75) breakStuff(brk);
      }
      if (!b.hit && GS.mode === 'bossFight') {
        const rx = player.x - b.x, rz = player.z - b.z, along = rx * b.dx + rz * b.dz, perp = Math.abs(rx * -b.dz + rz * b.dx);
        if (Math.abs(along) < 1.2 && perp < 1.0 && player.y < 2.2) {
          const res = playerHurt(maxHp() * AIRCUT_HIT_FRAC, { blockable: false, kx: b.dx, kz: b.dz, kb: 6.0, heavy: true, shake: 1.9 });
          if (res !== 'dodged') {
            b.hit = true; gsfx('airCutHit', 1.0);
            flashFx('radial-gradient(ellipse at 50% 50%,rgba(255,255,255,.95) 0%,rgba(255,150,80,.45) 45%,rgba(0,0,0,0) 80%)', 380, 0.85); blurScreen(0.6, 7);
            floatNum('SLICED!', 'crit', 50, 40); spawnSparks(player.x - CX, 1.25, player.z - CZ, 18, 0xfff0c0, 8, 0.5, 7); crowdCheer(0.8, 1.3);
          } else { floatNum('DODGED', 'info', 50, 56); }
        }
      }
      const rr = Math.hypot(b.x - CX, b.z - CZ);
      if (rr > 22.5 || b.t > 2.4) {
        b.on = false; b.grp.visible = false;
        const cx = Math.max(CX - 21.2, Math.min(CX + 21.2, b.x)), cz = Math.max(CZ - 21.2, Math.min(CZ + 21.2, b.z));
        spawnDust(cx - CX, cz - CZ, 9, 1.3, 1.25, 0.5, 0.6); spawnRing(cx - CX, cz - CZ, 0.4, 3.0, 0.4, 0xffd9a0, 0.6); gsfx('thud', 0.45);
      }
    }
  }

  /* ================================================================================================================
     15b. ROUND 9 MINIBOSS — THE KOTELTANCOS (your dad): green lightsaber, turtle-shell shield, big turtles, tightrope
     ================================================================================================================ */
  const MINI = {
    built: false, char: null, root: null, P: null, saber: null, saberGrip: null, shield: null, shadow: null, trails: null,
    phase: 0, state: 'hidden', hp: 0, maxHp: 0, x: CX, z: CZ - 8.8, y: 0, yaw: 0, speed: 0, walkPh: 0,
    act: 'idle', actT: 0, dur: 0, hitT: 0, hitDone: false, hit2Done: false, variant: 0, comboLeft: 0,
    cd: 1.0, staggerT: 0, flashT: 0, flinchT: 0, invuln: 0, graceT: 0,
    guard: 4, guardMax: 4, guardUp: false, guardT: 0, guardCd: 0, guardRegenDelay: 0, guardBroken: false, guardRate: 0.55,
    dodgeT: 0, dodgeDur: 0.28, dodgeDX: 0, dodgeDZ: 0, dodgeCd: 0, reactAc: -1, reactT: -1, counterT: 0, counterType: '',
    atkX: 0, atkZ: -1, lungeDone: 0, lungeDist: 0, tx: 0, tz: 0, sx: 0, sz: 0, jumpDur: 0.5,
    bleedT: 0, bleedAcc: 0, bleedDps: 8,
    saberIgn: 0, saberTarget: 0, saberFlare: 0,
    deadT: 0, deathDone: false,
    shiftT: 0, shiftStage: 0, phase2Just: false,
    ropeStage: '', ropeT: 0, ropeStartU: 0.14, ropeEndU: 0.86, ropeDir: 1, ropeLen: 1, laneDX: 1, laneDZ: 0,
    ropeTX: 0, ropeTZ: 0, ropeGX: 0, ropeGZ: 0, ropeLandHit: false, ropeCd: 0, finCd: 0, tauntCd: 5, tauntIdx: 0, sayT: 0, _sayOn: false,
    freeOn: false, freeT: 0, freeStage: 0, freeDone: false,
    humOn: false, _emitT: 0, landT: 0
  };
  const MJ = {
    dy: 0, rotX: 0, rotY: 0, rotZ: 0, pelvisX: 0, pelvisY: 0, pelvisZ: 0,
    torsoX: 0, torsoY: 0, torsoZ: 0, headX: 0, headY: 0, headZ: 0,
    legLx: 0, legRx: 0, legLz: 0, legRz: 0, kneeL: 0, kneeR: 0,
    armLx: 0, armLy: 0, armLz: 0, foreLx: 0, foreLz: 0, handLx: 0, handLz: 0,
    armRx: 0, armRy: 0, armRz: 0, foreRx: 0, foreRz: 0, handRx: 0, handRz: 0
  };
  const TURTLES = [];
  const MTEL = { arrows: [], rings: [] };

  /* ---------- dad voice/caption helper while fighting (auto-clears) ---------- */
  function miniSay(who, text, voiceKey, dur) {
    try { cap(who, text); } catch (e) { }
    try { if (voiceKey && VOICE[voiceKey]) gaVoice(VOICE[voiceKey], 0.92); } catch (e) { }
    MINI.sayT = dur == null ? 2.7 : dur; MINI._sayOn = true;
  }

  /* ---------- pooled telegraph arrows/rings + swing trail arcs ---------- */
  function buildMiniPools() {
    if (GS.miniPoolsBuilt || !AR.group) return; GS.miniPoolsBuilt = true;
    try {
      for (let i = 0; i < 4; i++) {
        const am = new THREE.MeshBasicMaterial({ map: TELE.arrowTex || null, color: 0x9dff9a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
        const a = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1), am); a.rotation.x = -PI / 2; a.visible = false; a.renderOrder = 4; AR.group.add(a); gladNoCull(a); MTEL.arrows.push({ mesh: a, mat: am });
        const rm = new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
        const r = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 48), rm); r.rotation.x = -PI / 2; r.visible = false; r.renderOrder = 4; AR.group.add(r); gladNoCull(r); MTEL.rings.push({ mesh: r, mat: rm });
      }
      if (!MINI.trails) MINI.trails = [];
      for (let i = 0; i < 6; i++) {
        const tm = new THREE.MeshBasicMaterial({ color: 0x7dff86, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
        const mesh = new THREE.Mesh(new THREE.RingGeometry(0.65, 2.5, 24, 1, 0, 2.05), tm); mesh.rotation.order = 'YXZ'; mesh.visible = false; mesh.renderOrder = 5; AR.group.add(mesh); gladNoCull(mesh);
        MINI.trails.push({ on: false, t: 0, life: 0.35, mesh: mesh, mat: tm, kind: 'h', yawOff: 0, dir: 1, sc: 1 });
      }
      const tex = (typeof shadowBlobTex !== 'undefined') ? shadowBlobTex : null;
      const sm = new THREE.MeshBasicMaterial({ map: tex, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sm); sh.rotation.x = -PI / 2; sh.renderOrder = 2; sh.visible = false; sh.frustumCulled = false; AR.group.add(sh); MINI.shadow = sh;
    } catch (e) { console.warn('[glad] mini pools', e); }
  }
  function mtelArrowSet(i, on, x, z, dx, dz, len, op) {
    const a = MTEL.arrows[i]; if (!a) return;
    if (!on || !(op > 0.015)) { if (a.mesh.visible) a.mesh.visible = false; return; }
    a.mesh.visible = true; a.mesh.rotation.order = 'YXZ';
    a.mesh.position.set(x - CX + dx * (2.15 + len * 0.5), 0.072, z - CZ + dz * (2.15 + len * 0.5));
    a.mesh.rotation.set(-PI / 2, Math.atan2(-dx, -dz), 0);
    a.mesh.scale.set(1.75, len, 1); a.mat.opacity = op;
  }
  function mtelRingSet(i, on, x, z, radius, op, color) {
    const r = MTEL.rings[i]; if (!r) return;
    if (!on || !(op > 0.015)) { if (r.mesh.visible) r.mesh.visible = false; return; }
    r.mesh.visible = true; const s = radius * (1 + 0.03 * Math.sin(GS.t * 13)); r.mesh.position.set(x - CX, 0.072, z - CZ); r.mesh.scale.set(s, s, 1); r.mat.opacity = op; if (color != null) r.mat.color.setHex(color);
  }
  function mtelClearAll() {
    for (let i = 0; i < MTEL.arrows.length; i++) mtelArrowSet(i, false);
    for (let i = 0; i < MTEL.rings.length; i++) mtelRingSet(i, false);
  }
  function spawnMiniTrail(kind, yawOff, life, scale) {
    const arr = MINI.trails; if (!arr || !arr.length) return;
    let tr = null; for (let i = 0; i < arr.length; i++) if (!arr[i].on) { tr = arr[i]; break; } if (!tr) tr = arr[0];
    tr.on = true; tr.t = 0; tr.life = Math.max(0.08, life || 0.34); tr.kind = kind || 'h'; tr.sc = scale || 1; tr.yawOff = yawOff || 0;
    tr.mesh.visible = true; tr.mat.opacity = 0.85; tr.mat.color.setHex(0x7dff86);
    tr.mesh.position.set(MINI.x - CX, (MINI.y || 0) + 1.25, MINI.z - CZ);
    if (tr.kind === 'h') { tr.mesh.rotation.set(-PI / 2, MINI.yaw + tr.yawOff, 0); tr.dir = 1; }
    else if (tr.kind === 'v') { tr.mesh.rotation.set(0.12, MINI.yaw + PI / 2 + tr.yawOff, -0.4); tr.dir = -1; }
    else if (tr.kind === 'spin') { tr.mesh.rotation.set(-PI / 2, MINI.yaw + tr.yawOff, 0); tr.dir = 12; }
    else if (tr.kind === 'rope') { tr.mesh.rotation.set(-PI / 2, 0, 0); tr.mesh.position.set(MINI.x - CX, 0.16, MINI.z - CZ); tr.dir = 4; }
    tr.mesh.scale.setScalar(tr.sc);
  }
  function miniTrailsTick(dt) {
    const arr = MINI.trails; if (!arr) return;
    for (let i = 0; i < arr.length; i++) {
      const tr = arr[i]; if (!tr.on) continue;
      tr.t += dt; if (tr.t >= tr.life) { tr.on = false; tr.mesh.visible = false; tr.mat.opacity = 0; continue; }
      const k = tr.t / tr.life, e = eOut(k);
      tr.mat.opacity = 0.82 * (1 - k) * (1 - k * 0.3);
      const s = tr.sc * (0.85 + 0.4 * e); tr.mesh.scale.set(s, s, s);
      if (tr.kind === 'spin' || tr.kind === 'rope') tr.mesh.rotation.y += tr.dir * dt;
      else if (tr.kind === 'h') tr.mesh.rotation.y += 2.6 * dt;
      else if (tr.kind === 'v') tr.mesh.rotation.z += tr.dir * 2.4 * dt;
    }
  }
  function hideMiniTrails() { if (!MINI.trails) return; for (let i = 0; i < MINI.trails.length; i++) { const tr = MINI.trails[i]; tr.on = false; tr.mesh.visible = false; tr.mat.opacity = 0; } }

  /* ---------- GREEN LIGHTSABER (metallic hilt + emissive green blade + additive outer glow, dynamic ignition) ---------- */
  function buildLightsaber() {
    const root = new THREE.Group(); root.name = 'koteltancosLightsaber';
    const metal = new THREE.MeshStandardMaterial({ color: 0xcfd4dc, roughness: 0.26, metalness: 0.92, envMapIntensity: 1.1 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x17181d, roughness: 0.55, metalness: 0.55 });
    const grip = new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.78, metalness: 0.2 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9b24e, roughness: 0.32, metalness: 0.88, emissive: 0x2a1a00, emissiveIntensity: 0.3 });
    const btn = new THREE.MeshBasicMaterial({ color: 0x76ff7c, toneMapped: false, fog: false });
    const add = (parent, geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; parent.add(m); return m; };
    // hilt (built along +Y; grip around y=0, blade emits from y≈0.20)
    add(root, new THREE.CylinderGeometry(0.038, 0.040, 0.27, 12), grip, 0, 0.0, 0);
    for (let i = 0; i < 5; i++) add(root, new THREE.TorusGeometry(0.041, 0.008, 6, 14), dark, 0, -0.10 + i * 0.05, 0, PI / 2);
    add(root, new THREE.CylinderGeometry(0.048, 0.044, 0.055, 12), metal, 0, 0.155, 0);
    add(root, new THREE.TorusGeometry(0.049, 0.010, 6, 14), gold, 0, 0.132, 0, PI / 2);
    add(root, new THREE.CylinderGeometry(0.035, 0.048, 0.075, 12), dark, 0, 0.215, 0);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; add(root, new THREE.BoxGeometry(0.018, 0.055, 0.022), metal, Math.cos(a) * 0.036, 0.275, Math.sin(a) * 0.036, 0, -a, 0); }
    add(root, new THREE.CylinderGeometry(0.044, 0.036, 0.03, 12), gold, 0, 0.04, 0);
    add(root, new THREE.BoxGeometry(0.026, 0.07, 0.022), metal, 0.05, 0.01, 0, 0, 0, 0.2);
    add(root, new THREE.SphereGeometry(0.013, 8, 6), btn, 0.058, 0.068, 0.006);
    add(root, new THREE.CylinderGeometry(0.031, 0.036, 0.035, 12), dark, 0, -0.155, 0);
    add(root, new THREE.SphereGeometry(0.026, 8, 6), metal, 0, -0.18, 0);
    // blade
    const blade = new THREE.Group(); blade.position.y = 0.24; root.add(blade);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xe2ffe0, toneMapped: false, fog: false });
    const midMat = new THREE.MeshBasicMaterial({ color: 0x63ff6a, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const outerMat = new THREE.MeshBasicMaterial({ color: 0x2dff48, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const coreGeo = new THREE.CylinderGeometry(0.026, 0.03, 1.5, 10); coreGeo.translate(0, 0.75, 0);
    const midGeo = new THREE.CylinderGeometry(0.052, 0.062, 1.5, 12); midGeo.translate(0, 0.75, 0);
    const outerGeo = new THREE.CylinderGeometry(0.1, 0.115, 1.55, 12); outerGeo.translate(0, 0.775, 0);
    add(blade, outerGeo, outerMat, 0, 0, 0);
    add(blade, midGeo, midMat, 0, 0, 0);
    add(blade, coreGeo, coreMat, 0, 0, 0);
    add(blade, new THREE.SphereGeometry(0.055, 10, 8), coreMat, 0, 1.5, 0, 0, 0, 0, 1, 1.35, 1);
    const tipMat = new THREE.SpriteMaterial({ map: TEX.glow, color: 0x86ff86, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const tip = new THREE.Sprite(tipMat); tip.position.set(0, 1.52, 0); tip.scale.set(1.55, 1.55, 1); blade.add(tip);
    const hiltGlowMat = new THREE.SpriteMaterial({ map: TEX.glow, color: 0x63ff6a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
    const hg = new THREE.Sprite(hiltGlowMat); hg.position.set(0, 0.32, 0); hg.scale.set(0.75, 0.75, 1); root.add(hg);
    blade.scale.y = 0.001; blade.visible = false;
    gladNoCull(root);
    return { root: root, blade: blade, coreMat: coreMat, midMat: midMat, outerMat: outerMat, tipMat: tipMat, tip: tip, hiltGlowMat: hiltGlowMat, mats: { metal: metal, dark: dark } };
  }

  /* ---------- TURTLE-SHELL SHIELD (domed scuted shell strapped to the off-hand forearm) ---------- */
  function buildTurtleShellShield() {
    const root = new THREE.Group(); root.name = 'koteltancosShellShield';
    const shellM = new THREE.MeshStandardMaterial({ color: 0x55662f, roughness: 0.74, metalness: 0.04, emissive: 0x0a1004, emissiveIntensity: 0.22, envMapIntensity: 0.5 });
    const scuteM = new THREE.MeshStandardMaterial({ color: 0x7f8f46, roughness: 0.68, metalness: 0.04, emissive: 0x101806, emissiveIntensity: 0.24, envMapIntensity: 0.5 });
    const rimM = new THREE.MeshStandardMaterial({ color: 0xcdbb7c, roughness: 0.52, metalness: 0.12, envMapIntensity: 0.5 });
    const creamM = new THREE.MeshStandardMaterial({ color: 0xdcc98e, roughness: 0.66, metalness: 0.04 });
    const leatherM = new THREE.MeshStandardMaterial({ color: 0x442818, roughness: 0.88 });
    const brassM = new THREE.MeshStandardMaterial({ color: 0xc99830, roughness: 0.34, metalness: 0.86, emissive: 0x261700, emissiveIntensity: 0.3 });
    const add = (parent, geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.order = 'YXZ'; if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; if (sx != null) m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); parent.add(m); return m; };
    // domed shell cap (rim at y=0, crown at +Y), flattened
    const domeGeo = new THREE.SphereGeometry(0.37, 22, 12, 0, TAU, 0, PI * 0.53); domeGeo.scale(1, 0.54, 1);
    add(root, domeGeo, shellM, 0, 0, 0);
    // plastron back plate (cream) + rim lip (bone/brass)
    add(root, new THREE.SphereGeometry(0.355, 18, 8, 0, TAU, 0, PI * 0.5), creamM, 0, -0.018, 0, PI, 0, 0, 1, 0.16, 1);
    const rim = add(root, new THREE.TorusGeometry(0.365, 0.04, 8, 28), rimM, 0, 0.0, 0, PI / 2);
    add(root, new THREE.TorusGeometry(0.372, 0.014, 6, 28), brassM, 0, -0.022, 0, PI / 2);
    // hexagonal scute plates: centre + ring of 6 + outer ring of 6 small
    add(root, new THREE.CylinderGeometry(0.095, 0.108, 0.036, 6), scuteM, 0, 0.205, 0);
    add(root, new THREE.SphereGeometry(0.036, 8, 6), brassM, 0, 0.228, 0, 0, 0, 0, 1, 0.55, 1);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU, r = 0.222, y = 0.198 * Math.sqrt(Math.max(0.05, 1 - (r / 0.37) * (r / 0.37)));
      add(root, new THREE.CylinderGeometry(0.068, 0.078, 0.032, 6), (i & 1) ? scuteM : shellM, Math.cos(a) * r, y, Math.sin(a) * r, Math.sin(a) * 0.62, a, -Math.cos(a) * 0.62);
    }
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU + PI / 6, r = 0.318, y = 0.198 * Math.sqrt(Math.max(0.03, 1 - (r / 0.37) * (r / 0.37)));
      add(root, new THREE.CylinderGeometry(0.042, 0.05, 0.024, 6), (i & 1) ? shellM : scuteM, Math.cos(a) * r, y, Math.sin(a) * r, Math.sin(a) * 0.95, a, -Math.cos(a) * 0.95);
    }
    // leather straps + brass buckles on the back
    add(root, new THREE.BoxGeometry(0.5, 0.07, 0.035), leatherM, 0, -0.07, 0.02, 0, 0, 0.5);
    add(root, new THREE.BoxGeometry(0.5, 0.07, 0.035), leatherM, 0, -0.07, 0.02, 0, 0, -0.5);
    add(root, new THREE.BoxGeometry(0.075, 0.075, 0.045), brassM, 0, -0.07, 0.045);
    add(root, new THREE.TorusGeometry(0.105, 0.022, 6, 16), leatherM, 0, -0.12, -0.055, PI / 2);
    gladNoCull(root);
    return { root: root };
  }

  /* ---------- Blender-authored Koteltancos GLB (rigid named parts attached to the makeCharacter pivots) ---------- */
  const KT_BLENDER_PARTS = {
    K_pelvis: 'pelvis', K_torso: 'torso', K_neck: 'neck', K_head: 'head',
    K_armL: 'armL', K_armR: 'armR', K_forearmL: 'forearmL', K_forearmR: 'forearmR',
    K_handL: 'handL', K_handR: 'handR', K_thighL: 'legL', K_thighR: 'legR',
    K_kneeL: 'kneeL', K_kneeR: 'kneeR'
  };
  function ktKeepAncestor(o) {
    for (let p = o; p; p = p.parent) {
      if (p.userData && p.userData.koteltancosKeep) return true;
      if (p === MINI.root) break;
    }
    return false;
  }
  function hideKtProcedural() {
    if (!MINI.root) return;
    MINI.root.traverse(o => { if (o.isMesh && !ktKeepAncestor(o)) o.visible = false; });
  }
  function attachKoteltancosBlender(char, P) {
    if (!char || !P) return false;
    if (MINI.blenderModel) return true;
    let src = null;
    try {
      if (typeof MODELS22 !== 'undefined' && MODELS22 && MODELS22.isReady && MODELS22.isReady('koteltancos')) src = MODELS22.clone('koteltancos');
      else if (typeof MODELS22 !== 'undefined' && MODELS22 && MODELS22.onReady) {
        MODELS22.onReady('koteltancos', () => { try { attachKoteltancosBlender(char, P); } catch (e) { console.warn('[glad] koteltancos attach', e); } });
        if (MODELS22.loadAll) MODELS22.loadAll();
      }
    } catch (e) { }
    if (!src) return false;
    const found = {};
    src.traverse(o => { if (o.name && KT_BLENDER_PARTS[o.name] && !found[o.name]) found[o.name] = o; });
    if (!Object.keys(found).length) { console.warn('[glad] koteltancos GLB has no expected K_* parts'); return false; }
    hideKtProcedural();
    // neutralize makeCharacter body-shape group scales: the Blender parts carry their own stocky dad proportions
    try {
      P.torso.scale.set(1, 1, 1); P.armL.scale.set(1, 1, 1); P.armR.scale.set(1, 1, 1);
      P.legL.scale.set(1, 1, 1); P.legR.scale.set(1, 1, 1); P.head.scale.set(1, 1, 1);
      const B = char.userData.lookKit && char.userData.lookKit.body;
      if (B && B.pelvis) B.pelvis.scale.set(1, 1, 1);
    } catch (e) { }
    const maxAniso = (typeof renderer !== 'undefined' && renderer.capabilities) ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 1;
    for (const k in found) {
      const node = found[k], target = P[KT_BLENDER_PARTS[k]];
      if (!target) continue;
      node.position.set(0, 0, 0); node.rotation.set(0, 0, 0); node.scale.set(1, 1, 1);
      node.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
        const m = o.material;
        if (m) {
          if (/GlassesLens/i.test(m.name || '')) {
            o.material = m.clone();
            const lm = o.material;
            lm.transparent = true; lm.opacity = 0.4; lm.depthWrite = false; lm.side = THREE.DoubleSide;
            lm.roughness = 0.08; lm.metalness = 0; lm.envMapIntensity = 0.8;
            o.castShadow = false;
          } else { m.envMapIntensity = 0.62; if (m.map) m.map.anisotropy = maxAniso; }
        }
      });
      target.add(node);
    }
    MINI.blenderModel = true;
    try { gladNoCull(char); } catch (e) { }
    return true;
  }
  function buildMiniRig() {
    if (MINI.root) return MINI.root;
    let char = null;
    try {
      if (typeof makeCharacter === 'function') char = makeCharacter({
        procedural: true, skin: 0xf0b88a, shirt: 0xb22a24, pants: 0x2f4f8a, shoes: 0x3a2a20, hair: 0x5a3a22, eye: 0x3a2a1a,
        body: 'heavy', build: 1.12, height: 0.98, hairStyle: 'quiff', top: 'tee', bottom: 'jeans', shoeStyle: 'sneakers', belt: true,
        faceShape: 'square', eyeShape: 'almond', browStyle: 'thick', expression: 'smile', facialHair: 'goatee', glasses: true, glassesStyle: 'square'
      });
    } catch (e) { char = null; console.warn('[glad] dad rig', e); }
    if (!char) {
      char = new THREE.Group(); const bm = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 1.05, 5, 10), new THREE.MeshStandardMaterial({ color: 0xb22a24, roughness: 0.82 })); bm.position.y = 0.95; char.add(bm);
      const hm = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), new THREE.MeshStandardMaterial({ color: 0xf0b88a, roughness: 0.8 })); hm.position.y = 1.75; char.add(hm);
      const mk = () => new THREE.Group(); char.userData.parts = { legL: mk(), legR: mk(), kneeL: mk(), kneeR: mk(), armL: mk(), armR: mk(), forearmL: mk(), forearmR: mk(), handL: mk(), handR: mk(), pelvis: mk(), torso: mk(), head: mk(), neck: mk() };
    }
    char.name = 'koteltancos'; char.visible = false; char.rotation.order = 'YXZ'; AR.group.add(char);
    const P = char.userData.parts;
    MINI.char = char; MINI.root = char; MINI.P = P; MINI.blenderModel = false;
    try { attachKoteltancosBlender(char, P); } catch (e) { console.warn('[glad] koteltancos blender model', e); }
    // ----- procedural fallback dad details (hidden automatically when the Blender model is attached) -----
    if (!MINI.blenderModel) try {
      const redM = new THREE.MeshStandardMaterial({ color: 0xb22a24, roughness: 0.86 });
      const redDk = new THREE.MeshStandardMaterial({ color: 0x8f1f1c, roughness: 0.88 });
      const blackM = new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.34, metalness: 0.22, envMapIntensity: 0.8 });
      const hairM = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.82 });
      const hairDk = new THREE.MeshStandardMaterial({ color: 0x3f2816, roughness: 0.86 });
      const lensM = new THREE.MeshStandardMaterial({ color: 0x25303a, roughness: 0.18, metalness: 0.35, transparent: true, opacity: 0.35 });
      const add = (parent, geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; if (sx != null) m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); parent.add(m); return m; };
      for (const arm of [P.armL, P.armR]) add(arm, new THREE.CylinderGeometry(0.088, 0.076, 0.28, 10), redM, 0, -0.165, 0);
      for (const fo of [P.forearmL, P.forearmR]) { add(fo, new THREE.CylinderGeometry(0.072, 0.062, 0.25, 10), redM, 0, -0.155, 0); add(fo, new THREE.TorusGeometry(0.062, 0.014, 6, 12), redDk, 0, -0.275, 0, PI / 2); }
      // collar + shirt hem accents
      add(P.neck, new THREE.TorusGeometry(0.082, 0.024, 6, 14), redDk, 0, 0.015, 0, PI / 2);
      add(P.torso, new THREE.BoxGeometry(0.44, 0.05, 0.32), redDk, 0, -0.36, 0);
      // thick black rectangular/square glasses (bigger than the look-system pair, worn over it)
      const ey = 0.019, ex = 0.0395, fz = -0.104;
      for (const sx of [-1, 1]) {
        const x = sx * ex;
        add(P.head, new THREE.BoxGeometry(0.07, 0.011, 0.016), blackM, x, ey + 0.026, fz);
        add(P.head, new THREE.BoxGeometry(0.07, 0.011, 0.016), blackM, x, ey - 0.026, fz);
        add(P.head, new THREE.BoxGeometry(0.011, 0.063, 0.016), blackM, x - 0.030, ey, fz);
        add(P.head, new THREE.BoxGeometry(0.011, 0.063, 0.016), blackM, x + 0.030, ey, fz);
        add(P.head, new THREE.BoxGeometry(0.011, 0.011, 0.014), blackM, x + sx * 0.036, ey + 0.027, fz + 0.012);
        add(P.head, new THREE.PlaneGeometry(0.052, 0.044), lensM, x, ey, fz - 0.004, 0, PI, 0);
        add(P.head, new THREE.BoxGeometry(0.01, 0.063, 0.014), blackM, x + sx * 0.064, ey + 0.002, fz + 0.03);
        add(P.head, new THREE.BoxGeometry(0.012, 0.012, 0.11), blackM, sx * 0.086, ey + 0.002, fz + 0.088);
      }
      add(P.head, new THREE.BoxGeometry(0.032, 0.013, 0.016), blackM, 0, ey + 0.011, fz - 0.002);
      // brown moustache (two swept lobes) + goatee tuft
      add(P.head, new THREE.SphereGeometry(1, 10, 7), hairM, -0.021, -0.039, -0.098, 0, 0, 0.2, 0.028, 0.013, 0.015);
      add(P.head, new THREE.SphereGeometry(1, 10, 7), hairM, 0.021, -0.039, -0.098, 0, 0, -0.2, 0.028, 0.013, 0.015);
      add(P.head, new THREE.SphereGeometry(1, 8, 6), hairM, 0, -0.040, -0.102, 0, 0, 0, 0.014, 0.012, 0.012);
      add(P.head, new THREE.SphereGeometry(1, 10, 7), hairDk, 0, -0.074, -0.086, 0, 0, 0, 0.021, 0.022, 0.016);
      add(P.head, new THREE.SphereGeometry(1, 8, 6), hairM, 0, -0.066, -0.098, 0, 0, 0, 0.012, 0.015, 0.009);
      // brow creases / friendly crow's feet hint (tiny dark skin dabs)
      const wr = new THREE.MeshStandardMaterial({ color: 0xc98e66, roughness: 0.86 });
      for (const sx of [-1, 1]) { add(P.head, new THREE.BoxGeometry(0.02, 0.005, 0.006), wr, sx * 0.07, 0.042, -0.094, 0, 0, sx * 0.18); add(P.head, new THREE.BoxGeometry(0.02, 0.005, 0.006), wr, sx * 0.072, 0.034, -0.096, 0, 0, sx * -0.12); }
    } catch (e) { }
    // lightsaber in right hand (weapon +Y points out beyond the fist)
    try {
      const gripR = new THREE.Group(); gripR.position.set(0, -0.06, -0.012); gripR.rotation.x = PI; P.handR.add(gripR); MINI.saberGrip = gripR;
      const sab = buildLightsaber(); gripR.add(sab.root); MINI.saber = sab;
      try { sab.root.userData.koteltancosKeep = true; gripR.userData.koteltancosKeep = true; } catch (e) { }
    } catch (e) { MINI.saber = null; }
    // turtle-shell shield strapped to left forearm
    try {
      const sh = buildTurtleShellShield(); P.forearmL.add(sh.root);
      sh.root.position.set(0.015, -0.15, -0.075); sh.root.rotation.set(-PI / 2, 0, 0);
      try { sh.root.userData.koteltancosKeep = true; } catch (e) { }
      MINI.shield = sh.root;
    } catch (e) { MINI.shield = null; }
    gladNoCull(char);
    if (MINI.saber) gladNoCull(MINI.saber.root);
    if (MINI.shield) gladNoCull(MINI.shield.root);
    // temporary pose reset (so the hidden rig isn't a T-pose if previewed)
    miniResetPose(MJ); miniApplyPose(MJ);
    char.visible = false;
    return char;
  }

  /* ---------- BIG TURTLES (~1.9–2.2 m): detailed scuted shells, snapping heads, clawed limbs ---------- */
  function buildTurtleRig(idx) {
    const root = new THREE.Group(); root.name = 'bigTurtle' + idx; root.rotation.order = 'YXZ'; root.visible = false; AR.group.add(root);
    const body = new THREE.Group(); body.position.y = 0.62; root.add(body);
    const shellM = new THREE.MeshStandardMaterial({ color: 0x4d5a2b, roughness: 0.76, metalness: 0.04, envMapIntensity: 0.45 });
    const scuteM = new THREE.MeshStandardMaterial({ color: 0x778540, roughness: 0.7, metalness: 0.04, envMapIntensity: 0.45 });
    const scuteDk = new THREE.MeshStandardMaterial({ color: 0x3f4a24, roughness: 0.8 });
    const rimM = new THREE.MeshStandardMaterial({ color: 0xc8b473, roughness: 0.56, metalness: 0.1, envMapIntensity: 0.5 });
    const bellyM = new THREE.MeshStandardMaterial({ color: 0xd9c389, roughness: 0.72 });
    const skinM = new THREE.MeshStandardMaterial({ color: 0x687a42, roughness: 0.84 });
    const skinDk = new THREE.MeshStandardMaterial({ color: 0x4a5a30, roughness: 0.88 });
    const clawM = new THREE.MeshStandardMaterial({ color: 0xefe4c4, roughness: 0.45, metalness: 0.05 });
    const darkM = new THREE.MeshBasicMaterial({ color: 0x100b07 });
    const eyeM = new THREE.MeshBasicMaterial({ color: 0xffcf4a, toneMapped: false, fog: false });
    const add = (parent, geo, mat, x, y, z, rx, ry, rz, sx, sy, sz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.order = 'YXZ'; if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz; if (sx != null) m.scale.set(sx, sy == null ? sx : sy, sz == null ? sx : sz); parent.add(m); return m; };
    const SP = (r, w, h) => new THREE.SphereGeometry(r, w || 14, h || 10), CY = (a, b, h, s) => new THREE.CylinderGeometry(a, b, h, s || 10), BX = (w, h, d) => new THREE.BoxGeometry(w, h, d), CN = (r, h, s) => new THREE.ConeGeometry(r, h, s || 6);
    // shell dome + plastron + rim
    const domeGeo = new THREE.SphereGeometry(1, 24, 14, 0, TAU, 0, PI * 0.56); domeGeo.scale(0.88, 0.64, 1.06);
    add(body, domeGeo, shellM, 0, 0.02, 0);
    add(body, SP(1, 20, 10), bellyM, 0, -0.17, 0, 0, 0, 0, 0.79, 0.26, 0.97);
    for (const sx of [-1, 1]) add(body, SP(1, 12, 8), skinDk, sx * 0.66, -0.16, 0, 0, 0, 0, 0.14, 0.26, 0.62);
    const rim = add(body, new THREE.TorusGeometry(0.89, 0.085, 8, 28), rimM, 0, 0.0, 0, PI / 2); rim.scale.set(1, 1.19, 1);
    add(body, new THREE.TorusGeometry(0.925, 0.045, 6, 28), scuteDk, 0, -0.055, 0, PI / 2).scale.set(1, 1.18, 1);
    // hexagonal scute plates on the dome
    add(body, CY(0.215, 0.25, 0.09, 6), scuteM, 0, 0.66, 0);
    add(body, SP(0.075, 10, 7), scuteDk, 0, 0.715, 0, 0, 0, 0, 1, 0.45, 1);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * TAU, rx0 = 0.44, rz0 = 0.53, yy = 0.64 * Math.sqrt(Math.max(0.06, 1 - (rx0 / 0.88) * (rx0 / 0.88)));
      add(body, CY(0.15, 0.175, 0.07, 6), (i & 1) ? scuteM : shellM, Math.cos(a) * rx0 * 0.92, Math.max(0.36, yy) + 0.01, Math.sin(a) * rz0, Math.sin(a) * 0.62, a, -Math.cos(a) * 0.62);
    }
    for (let i = 0; i < 8; i++) {
      const a = (i + 0.5) / 8 * TAU, r = 0.7;
      add(body, CY(0.085, 0.105, 0.055, 6), (i & 1) ? shellM : scuteDk, Math.cos(a) * r * 0.72, 0.36, Math.sin(a) * r * 1.04, Math.sin(a) * 0.92, a, -Math.cos(a) * 0.92);
    }
    // tail
    add(body, CN(0.11, 0.42, 7), skinDk, 0, -0.02, 1.02, PI / 2 + 0.18, 0, 0);
    // neck + snapping head (child groups for retract / jaw animation)
    const neck = add(body, CY(0.2, 0.24, 0.4, 10), skinDk, 0, 0.06, -0.86, PI / 2 - 0.1, 0, 0);
    const head = new THREE.Group(); head.position.set(0, 0.1, -0.9); body.add(head);
    add(head, SP(1, 16, 11), skinM, 0, 0.05, -0.2, 0, 0, 0, 0.28, 0.24, 0.33);
    add(head, SP(1, 14, 9), skinDk, 0, -0.01, -0.45, 0, 0, 0, 0.21, 0.13, 0.26);
    add(head, SP(1, 10, 6), skinM, 0, 0.09, -0.33, 0, 0, 0, 0.18, 0.07, 0.2);
    for (const sx of [-1, 1]) {
      add(head, SP(0.045, 8, 6), darkM, sx * 0.185, 0.115, -0.29);
      add(head, SP(0.03, 8, 6), eyeM, sx * 0.198, 0.118, -0.312);
      add(head, SP(0.018, 6, 5), darkM, sx * 0.065, 0.036, -0.665);
    }
    const jaw = new THREE.Group(); jaw.position.set(0, -0.075, -0.20); head.add(jaw);
    add(jaw, SP(1, 14, 8), skinDk, 0, -0.055, -0.235, 0, 0, 0, 0.195, 0.08, 0.275);
    add(jaw, SP(1, 10, 6), bellyM, 0, -0.02, -0.20, 0, 0, 0, 0.15, 0.045, 0.22);
    add(jaw, SP(1, 8, 5), new THREE.MeshStandardMaterial({ color: 0x7a2530, roughness: 0.9 }), 0, -0.005, -0.15, 0, 0, 0, 0.12, 0.03, 0.17);
    for (const sx of [-1, 1]) add(jaw, CN(0.022, 0.07, 5), clawM, sx * 0.11, 0.0, -0.44, PI / 2, 0, 0);
    // four clawed limbs
    const legs = [];
    const zs = [-0.6, 0.62];
    for (let li = 0; li < 4; li++) {
      const sx = li % 2 ? 1 : -1, zf = zs[(li >> 1) & 1], front = li < 2;
      const leg = new THREE.Group(); leg.position.set(sx * 0.68, -0.3, zf); body.add(leg);
      add(leg, SP(0.2, 10, 8), skinM, sx * 0.08, 0.02, 0, 0, 0, 0, 1.05, 0.9, 1.0);
      add(leg, CY(0.17, 0.13, 0.34, 9), skinM, sx * 0.16, -0.18, 0, 0, 0, sx * -0.28);
      const lower = new THREE.Group(); lower.position.set(sx * 0.21, -0.33, 0); leg.add(lower);
      add(lower, SP(1, 10, 7), skinDk, 0, -0.05, 0, 0, 0, 0, 0.2, 0.13, 0.23);
      for (let c = -1; c <= 1; c++) {
        const cl = add(lower, CN(0.045, 0.19, 5), clawM, c * 0.095, -0.075, front ? -0.2 : 0.16, front ? -PI / 2 - 0.25 : PI / 2 + 0.25, 0, 0);
        cl.position.z = front ? -0.18 : 0.16;
      }
      legs.push({ leg: leg, lower: lower, sx: sx, zf: zf, front: front, off: (front ? 0 : PI) + (sx > 0 ? PI : 0) });
    }
    // soft blob shadow (separate mesh so it stays on the sand during hops)
    let shadow = null;
    try {
      const tex = (typeof shadowBlobTex !== 'undefined') ? shadowBlobTex : null;
      const sm = new THREE.MeshBasicMaterial({ map: tex, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
      shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sm); shadow.rotation.x = -PI / 2; shadow.renderOrder = 2; shadow.visible = false; shadow.frustumCulled = false; AR.group.add(shadow);
    } catch (e) { }
    gladNoCull(root); gladNoCull(shadow);
    return { root: root, body: body, head: head, jaw: jaw, legs: legs, shadow: shadow, mats: { shell: shellM, scute: scuteM, skin: skinM } };
  }
  function buildTurtles() {
    if (TURTLES.length) return;
    for (let i = 0; i < 3; i++) {
      const rig = buildTurtleRig(i);
      TURTLES.push({ i: i, rig: rig, x: CX, z: CZ - 12, y: 0, yaw: 0, hp: 0, maxHp: TURTLE_HP, alive: false, active: false, state: 'hidden', t: 0, dur: 0, cd: 0, dirX: 0, dirZ: 1, hitDone: false, tx: CX, tz: CZ, sx: CX, sz: CZ, legPh: 0, deadT: 0, deathT: 0, respawnT: 0, bleedT: 0, bleedAcc: 0, spinAng: 0, reactAc: -1, atkKind: '' });
    }
  }

  /* ---------- dad rig pose (reused for intro, fight, phase-shift, death, victory freeing) ---------- */
  function miniResetPose(J) {
    J.dy = 0; J.rotX = 0; J.rotY = 0; J.rotZ = 0; J.pelvisX = 0; J.pelvisY = 0; J.pelvisZ = 0;
    J.torsoX = -0.07; J.torsoY = 0.08; J.torsoZ = 0; J.headX = 0.04; J.headY = -0.04; J.headZ = 0;
    J.legLx = 0.14; J.legRx = -0.10; J.legLz = -0.06; J.legRz = 0.06; J.kneeL = -0.24; J.kneeR = -0.20;
    J.armLx = 0.92; J.armLy = 0.16; J.armLz = 0.42; J.foreLx = 1.12; J.foreLz = 0; J.handLx = 0.15; J.handLz = 0;
    J.armRx = 0.58; J.armRy = -0.10; J.armRz = -0.28; J.foreRx = 1.02; J.foreRz = 0; J.handRx = 0.22; J.handRz = 0;
  }
  function miniApplyPose(J) {
    const P = MINI.P; if (!P || !MINI.root) return;
    P.legL.rotation.set(J.legLx, 0, J.legLz); P.legR.rotation.set(J.legRx, 0, J.legRz);
    P.kneeL.rotation.set(J.kneeL, 0, 0); P.kneeR.rotation.set(J.kneeR, 0, 0);
    P.armL.rotation.set(J.armLx, J.armLy, J.armLz); P.armR.rotation.set(J.armRx, J.armRy, J.armRz);
    P.forearmL.rotation.set(J.foreLx, 0, J.foreLz); P.forearmR.rotation.set(J.foreRx, 0, J.foreRz);
    P.handL.rotation.set(J.handLx, 0, J.handLz); P.handR.rotation.set(J.handRx, 0, J.handRz);
    P.torso.rotation.set(J.torsoX, J.torsoY, J.torsoZ);
    P.head.rotation.set(J.headX, J.headY, J.headZ);
    P.pelvis.rotation.set(J.pelvisX || 0, J.pelvisY || 0, J.pelvisZ || 0);
    MINI.root.position.set(MINI.x - CX, (MINI.y || 0) + J.dy, MINI.z - CZ);
    MINI.root.rotation.set(J.rotX || 0, MINI.yaw + (J.rotY || 0), J.rotZ || 0, 'YXZ');
    if (MINI.shadow) {
      const vis = !!(MINI.root.visible && (MINI.y || 0) < 3.2 && MINI.state !== 'hidden');
      MINI.shadow.visible = vis;
      if (vis) { MINI.shadow.position.set(MINI.x - CX, 0.036, MINI.z - CZ); const sc = 1.85 * Math.max(0.42, 1 - (MINI.y || 0) * 0.11); MINI.shadow.scale.set(sc, sc, 1); }
    }
  }

  /* ---------- big turtle summons: spawn / AI / attacks / HP / damage / respawn / cleanup ---------- */
  function turtleSetState(t, st, dur) { t.state = st; t.t = 0; t.dur = dur || 0; t.hitDone = false; t.lungeDone = 0; }
  function turtleHide(t, keepActive) {
    if (!t) return;
    t.alive = false; t.active = !!keepActive; t.hp = 0; t.state = 'hidden'; t.y = 0; t.t = 0; t.deadT = 0; t.deathT = 0; t.respawnT = 0; t.bleedT = 0; t.bleedAcc = 0; t.spinAng = 0;
    if (t.rig) { t.rig.root.visible = false; if (t.rig.shadow) t.rig.shadow.visible = false; }
    mtelArrowSet(t.i, false); mtelRingSet(t.i, false);
  }
  function turtlesCleanup() { for (let i = 0; i < TURTLES.length; i++) { turtleHide(TURTLES[i], false); } }
  function turtleRespawnPos(t) {
    const px = player.x - CX, pz = player.z - CZ;
    let best = null, bestScore = -1e9;
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * TAU, r = 8.5 + Math.random() * 6.5;
      const lx = Math.cos(a) * r, lz = Math.sin(a) * r, wx = CX + lx, wz = CZ + lz;
      let score = Math.hypot(lx - px, lz - pz) * 0.45;
      for (let j = 0; j < TURTLES.length; j++) { const o = TURTLES[j]; if (o === t || !o.alive) continue; score += Math.min(6, Math.hypot(wx - o.x, wz - o.z) * 0.6); }
      score += Math.hypot(wx - MINI.x, wz - MINI.z) * 0.2;
      if (score > bestScore) { bestScore = score; best = { x: wx, z: wz }; }
    }
    return best || { x: CX, z: CZ - 11 };
  }
  function turtleSpawn(t, x, z) {
    if (!t || !t.rig) return;
    t.active = true; t.alive = true; t.hp = t.maxHp = TURTLE_HP; t.x = x; t.z = z; t.y = 0;
    t.yaw = Math.atan2(-(player.x - x), -(player.z - z)); t.state = 'spawn'; t.t = 0; t.dur = 0.7; t.cd = 0.8 + Math.random() * 1.2;
    t.dirX = 0; t.dirZ = 1; t.hitDone = false; t.lungeDone = 0; t.tx = x; t.tz = z; t.sx = x; t.sz = z; t.legPh = 0;
    t.deadT = 0; t.deathT = 0; t.respawnT = 0; t.bleedT = 0; t.bleedAcc = 0; t.spinAng = 0; t.reactAc = -1; t.hitFlash = 0;
    t.rig.root.visible = true; t.rig.body.position.set(0, 0.62, 0); t.rig.body.rotation.set(0, 0, 0, 'YXZ');
    if (t.rig.shadow) { t.rig.shadow.visible = true; t.rig.shadow.position.set(x - CX, 0.032, z - CZ); t.rig.shadow.scale.set(3.1, 3.45, 1); }
    spawnDust(x - CX, z - CZ, 10, 1.5, 1.35, 0.24, 0.55); spawnRing(x - CX, z - CZ, 0.4, 3.4, 0.55, 0x8fff92, 0.75);
    gsfx('turtleSummon', 0.62);
  }
  function miniSummonTurtles(phase) {
    const n = phase >= 2 ? 3 : 2, spots = [[-7.0, -5.6], [7.0, -5.6], [0.0, -12.2]];
    for (let i = 0; i < TURTLES.length; i++) {
      const t = TURTLES[i];
      if (i < n) {
        const ax = CX + spots[i][0], az = CZ + spots[i][1];
        if (!t.active || !t.alive) turtleSpawn(t, ax, az);
        else t.active = true;
      } else turtleHide(t, false);
    }
  }
  function turtleHitPlayer(t, dmg, kb, heavy, blockMul, kx, kz) {
    if (GS.mode !== 'miniFight' || GS.miniHold) return;
    const res = playerHurt(dmg, { kx: kx || 0, kz: kz || 1, kb: kb, heavy: !!heavy, blockMul: blockMul == null ? 0.4 : blockMul, shake: heavy ? 0.85 : 0.45 });
    if (res === 'hit' || res === 'blocked') {
      spawnSparks(player.x - CX, 1.2, player.z - CZ, heavy ? 12 : 6, 0xffd27a, 4.8, 0.4, 7);
      gsfx(heavy ? 'hitHeavy' : 'hit', heavy ? 0.5 : 0.42); crowdCheer(0.18, 0.7);
    } else if (res === 'dodged') floatNum('DODGED', 'info', 50, 58);
  }
  function killTurtle(t) {
    if (!t || !t.alive) return;
    t.alive = false; t.state = 'dead'; t.t = 0; t.deathT = 0; t.deadT = 0; t.hp = 0; t.bleedT = 0; t.bleedAcc = 0; t.y = 0;
    t.respawnT = MINI.phase >= 2 ? rnd(5.5, 7.5) : rnd(8.0, 10.5);
    mtelArrowSet(t.i, false); mtelRingSet(t.i, false);
    gsfx('shellClang', 0.6); gsfx('thud', 0.5); GS.shake = Math.max(GS.shake, 0.32);
    spawnDust(t.x - CX, t.z - CZ, 10, 1.4, 1.25, 0.3, 0.5); spawnRing(t.x - CX, t.z - CZ, 0.5, 3.6, 0.55, 0xffe2a0, 0.75);
    floatNum('TURTLE DEFEATED', 'info', 50, 38); crowdCheer(0.25, 0.8);
  }
  function turtleHurt(t, amount, crit, def) {
    if (!t || !t.alive || t.state === 'spawn' || t.state === 'dead' || t.state === 'hidden') return 0;
    const sharp = !!(def && (def.key === 'knife' || def.key === 'katana' || def.key === 'holy'));
    let mult = 1; if (t.state === 'retract') mult = 0.35; else if (t.state === 'spinDizzy') mult = 1.25;
    const dmg = Math.max(1, Math.round(amount * mult));
    t.hp = Math.max(0, t.hp - dmg);
    floatNum(String(dmg), crit ? 'crit' : '', 50, 42);
    spawnSparks(t.x - CX + rnd(-0.6, 0.6), 1.35, t.z - CZ + rnd(-0.6, 0.6), crit ? 14 : 7, crit ? 0xffe14a : 0xffc080, 5.4, 0.42, 7);
    if (sharp) { if (t.bleedT <= 0) { gsfx('bleed', 0.5); floatNum('BLEEDING', 'hurt', 50, 50); } t.bleedT = 4.0; t.bleedDps = 5; }
    if (t.hp <= 0) killTurtle(t);
    return dmg;
  }
  function turtlePose(t, dt) {
    const R = t.rig; if (!R) return;
    if (t.state === 'hidden' && !t.alive) { R.root.visible = false; if (R.shadow) R.shadow.visible = false; return; }
    const st = t.state, T = t.t, alive = t.alive;
    R.root.visible = true;
    let yOff = 0, bodyY = 0.62, pitch = 0, roll = 0, spin = (st === 'spin' || st === 'spinWind') ? t.spinAng : 0;
    let headZ = -0.9, headY = 0.1, headPitch = 0, headYaw = 0, jawOpen = 0.08, legAmp = 0, tuck = 0;
    if (st === 'spawn') {
      const e = eOut(Math.min(1, T / 0.7)); yOff = lerp(-1.35, 0, e);
      headZ = lerp(-0.55, -0.9, e); jawOpen = 0.2; legAmp = Math.sin(T * 20) * 0.3; tuck = 1 - e;
    } else if (st === 'chase') {
      legAmp = 0.5; headZ = -0.9 + 0.05 * Math.sin(t.legPh); jawOpen = 0.12 + 0.08 * Math.sin(t.t * 3.1); headPitch = 0.04;
    } else if (st === 'biteWind') {
      const k = sm(Math.min(1, T / 0.36)); headZ = lerp(-0.9, -0.72, k); headPitch = -0.35 * k; headY = 0.1 + 0.12 * k; jawOpen = 0.2 + 0.75 * k; pitch = 0.12 * k;
    } else if (st === 'biteLunge') {
      const k = Math.min(1, T / 0.24), snap = T > 0.12 ? 1 - sm(Math.min(1, (T - 0.12) / 0.08)) : 1;
      headZ = lerp(-0.9, -1.24, eOut(k)); headPitch = 0.18; jawOpen = 0.85 * snap; pitch = -0.08;
    } else if (st === 'slamWind') {
      const k = sm(Math.min(1, T / 0.55)); pitch = 0.55 * k; bodyY = 0.62 + 0.16 * k; tuck = 0.45 * k; jawOpen = 0.3;
    } else if (st === 'slamAir') {
      pitch = -0.2; tuck = 0.6; jawOpen = 0.4; bodyY = 0.66;
    } else if (st === 'slamRecover') {
      const k = 1 - sm(Math.min(1, T / Math.max(0.1, t.dur || 0.65))); bodyY = 0.62 - 0.12 * k; pitch = -0.12 * k; tuck = 0.25 * k;
    } else if (st === 'spinWind') {
      const k = sm(Math.min(1, T / 0.55)); tuck = 0.85 * k; headZ = lerp(-0.9, -0.48, k); headY = 0.02; jawOpen = 0.15; pitch = 0.08 * Math.sin(T * 30) * k; spin = Math.sin(T * 14) * 0.12 * k;
    } else if (st === 'spin') {
      tuck = 1; headZ = -0.46; headY = 0; jawOpen = 0.05; spin = t.spinAng; yOff = Math.abs(Math.sin(T * 20)) * 0.05; pitch = -0.12;
    } else if (st === 'spinDizzy') {
      const k = Math.max(0, 1 - T / 0.95); tuck = 0.75 * k + 0.15; headZ = lerp(-0.9, -0.5, k); headY = 0.02; headYaw = Math.sin(T * 9) * 0.5; roll = Math.sin(T * 6) * 0.12; jawOpen = 0.25 + 0.15 * Math.sin(T * 12);
    } else if (st === 'retract') {
      const k = sm(Math.min(1, T / 0.18)); tuck = k; headZ = lerp(-0.9, -0.45, k); headY = lerp(0.1, 0, k); jawOpen = 0.02; bodyY = 0.62 - 0.03 * k;
    } else if (st === 'recover') {
      const k = 1 - sm(Math.min(1, T / Math.max(0.08, t.dur || 0.5))); pitch = 0.08 * k; jawOpen = 0.15;
    } else if (st === 'dead') {
      const e = eOut(Math.min(1, t.deathT / 0.9)); yOff = -0.58 * e; roll = -0.7 * e; bodyY = 0.62 - 0.1 * e; tuck = 0.9; headZ = -0.5; jawOpen = 0.35;
    }
    for (let i = 0; i < R.legs.length; i++) {
      const L = R.legs[i], s = Math.sin(t.legPh + L.off), walk = legAmp * s * 0.5, tk = tuck * 1.1;
      L.leg.rotation.set(walk * (1 - tuck), 0, L.sx * (0.12 + 0.45 * tuck) + Math.sin(t.legPh + L.off) * 0.04 * (1 - tuck));
      L.lower.rotation.x = -0.08 - Math.max(0, -s) * 0.35 * legAmp + tk * (L.front ? 0.5 : 0.4);
      L.leg.position.x = L.sx * (0.68 - 0.18 * tuck);
    }
    R.body.position.set(0, bodyY, 0); R.body.rotation.set(pitch, spin, roll, 'YXZ');
    R.head.position.set(0, headY, headZ); R.head.rotation.set(headPitch, headYaw, 0, 'YXZ');
    R.jaw.rotation.x = -Math.max(0, jawOpen) * 0.62;
    R.root.position.set(t.x - CX, (t.y || 0) + yOff, t.z - CZ); R.root.rotation.y = t.yaw;
    if (R.shadow) {
      const vis = alive || (st === 'dead' && t.deathT < 0.8);
      R.shadow.visible = vis;
      if (vis) { R.shadow.position.set(t.x - CX, 0.032, t.z - CZ); const sc = 3.1 * Math.max(0.55, 1 - (t.y || 0) * 0.08); R.shadow.scale.set(sc, sc * 1.12, 1); }
    }
  }
  function turtleTick(dt) {
    for (let ti = 0; ti < TURTLES.length; ti++) {
      if (GS.mode !== 'miniFight' || GS.miniHold) break;
      const t = TURTLES[ti]; if (!t || !t.rig || !t.active) continue;
      if (!t.alive) {
        if (t.state === 'dead') {
          t.deathT += dt; t.respawnT -= dt; turtlePose(t, dt);
          if (t.deathT > 0.94) { t.rig.root.visible = false; if (t.rig.shadow) t.rig.shadow.visible = false; }
          if (t.respawnT <= 0 && t.active && MINI.state === 'fight' && !GS.miniHold && MINI.phase >= 1) { const p = turtleRespawnPos(t); turtleSpawn(t, p.x, p.z); }
        }
        continue;
      }
      // bleed DoT
      if (t.bleedT > 0) {
        t.bleedT = Math.max(0, t.bleedT - dt); t.bleedAcc += (t.bleedDps || 5) * dt;
        if (t.bleedAcc >= 1) {
          const d = Math.floor(t.bleedAcc); t.bleedAcc -= d; t.hp = Math.max(0, t.hp - d);
          if (t.hp <= 0) { killTurtle(t); continue; }
        }
      }
      t.hitFlash = Math.max(0, t.hitFlash - dt); t.cd = Math.max(0, t.cd - dt); t.t += dt;
      const dx = player.x - t.x, dz = player.z - t.z, d = Math.hypot(dx, dz) || 1e-3, dirx = dx / d, dirz = dz / d;
      const st = t.state, T = t.t;
      let moving = 0, mx = 0, mz = 0, sp = 0;
      if (st === 'spawn') {
        if (T >= 0.7) { turtleSetState(t, 'chase', 0); t.cd = Math.max(t.cd, 0.35); }
      } else if (st === 'retract') {
        if (T >= 1.15) { turtleSetState(t, 'chase', 0); t.cd = Math.max(t.cd, 0.35); }
      } else if (st === 'recover') {
        if (T >= Math.max(0.1, t.dur || 0.5)) turtleSetState(t, 'chase', 0);
      } else if (st === 'spinDizzy') {
        if (T >= 0.95) { turtleSetState(t, 'chase', 0); t.cd = Math.max(t.cd, 0.6); }
      } else if (st === 'chase') {
        // reaction: occasionally tuck into shell against incoming swings
        const F = (typeof FIGHT !== 'undefined') ? FIGHT : null;
        if (F && F.atk && F.atk.on && t.reactAc !== F.atk.ac) {
          t.reactAc = F.atk.ac;
          if (d < 3.7 && Math.random() < (MINI.phase >= 2 ? 0.2 : 0.26)) { turtleSetState(t, 'retract', 1.15); t.cd = Math.max(t.cd, 0.55); }
        }
        t.yaw += angDiff(Math.atan2(-dirx, -dirz), t.yaw) * Math.min(1, dt * 5.5);
        if (t.cd <= 0 && d < 4.4 && !MINI.ropeStage) {
          const r = Math.random();
          if (r < 0.4 && d < 3.1) { turtleSetState(t, 'biteWind', 0.36); gsfx('snort', 0.32); }
          else if (r < 0.7 && d < 4.8) {
            turtleSetState(t, 'slamWind', 0.55); t.cd = Math.max(t.cd, 0.6);
            t.tx = Math.max(CX - 19.5, Math.min(CX + 19.5, t.x + dirx * Math.min(2.9, d)));
            t.tz = Math.max(CZ - 19.5, Math.min(CZ + 19.5, t.z + dirz * Math.min(2.9, d)));
            gsfx('snort', 0.38);
          } else { turtleSetState(t, 'spinWind', 0.55); gsfx('snort', 0.42); }
        } else if (MINI.ropeStage) {
          if (d > 3.4) { mx = dirx; mz = dirz; sp = 1.25; moving = 1; }
        } else if (d > 2.15) { mx = dirx; mz = dirz; sp = (MINI.phase >= 2 ? 2.35 : 1.95); moving = 1; }
      } else if (st === 'biteWind') {
        t.yaw += angDiff(Math.atan2(-dirx, -dirz), t.yaw) * Math.min(1, dt * 7);
        if (T >= 0.36) {
          t.dirX = dirx; t.dirZ = dirz; t.yaw = Math.atan2(-dirx, -dirz); t.sx = t.x; t.sz = t.z; t._snapped = false;
          turtleSetState(t, 'biteLunge', 0.3); t.cd = rnd(1.2, 2.2) - 0.3; gsfx('turtleBite', 0.72);
        }
      } else if (st === 'biteLunge') {
        const u = Math.min(1, T / 0.22), step = (u - (t.lungeDone || 0)) * 1.75; t.lungeDone = u;
        t.x += t.dirX * step; t.z += t.dirZ * step;
        if (!t.hitDone && T >= 0.1) {
          const hx = t.x + t.dirX * 0.85, hz = t.z + t.dirZ * 0.85;
          if (Math.hypot(player.x - hx, player.z - hz) < 1.55 && (player.y || 0) < 1.8) {
            t.hitDone = true; gsfx('turtleSnap', 0.9);
            turtleHitPlayer(t, maxHp() * 0.038, 3.2, false, 0.35, t.dirX, t.dirZ);
          } else if (!t._snapped) { t._snapped = true; gsfx('turtleSnap', 0.5); }
        }
        if (T >= 0.3) { turtleSetState(t, 'recover', 0.48); t.cd = Math.min(t.cd, 0) + rnd(0.9, 1.6); }
      } else if (st === 'slamWind') {
        mtelRingSet(t.i, true, t.tx, t.tz, 2.35, 0.42 + 0.3 * Math.sin(GS.t * 15), 0xffc060);
        t.yaw += angDiff(Math.atan2(-(t.tx - t.x), -(t.tz - t.z)), t.yaw) * Math.min(1, dt * 6);
        if (T >= 0.55) { mtelRingSet(t.i, false); t.sx = t.x; t.sz = t.z; turtleSetState(t, 'slamAir', 0.34); }
      } else if (st === 'slamAir') {
        const u = Math.min(1, T / 0.34), e = sm(u);
        t.x = lerp(t.sx, t.tx, e); t.z = lerp(t.sz, t.tz, e); t.y = 4 * 1.65 * u * (1 - u);
        if (u >= 1) {
          t.x = t.tx; t.z = t.tz; t.y = 0; mtelRingSet(t.i, false);
          spawnDust(t.x - CX, t.z - CZ, 12, 1.6, 1.35, 0.28, 0.55); spawnRing(t.x - CX, t.z - CZ, 0.5, 3.2, 0.45, 0xffc060, 0.8);
          gsfx('turtleStomp', 0.88); GS.shake = Math.max(GS.shake, 0.42);
          if (Math.hypot(player.x - t.x, player.z - t.z) < 2.5) {
            const kx = (player.x - t.x) / (Math.hypot(player.x - t.x, player.z - t.z) || 1), kz = (player.z - t.z) / (Math.hypot(player.x - t.x, player.z - t.z) || 1);
            turtleHitPlayer(t, maxHp() * 0.046, 4.8, true, 0.4, kx, kz);
          }
          turtleSetState(t, 'slamRecover', rnd(0.55, 0.7)); t.cd = rnd(1.6, 2.6);
          t.yaw = Math.atan2(-dirx, -dirz);
        }
      } else if (st === 'slamRecover') {
        if (T >= Math.max(0.1, t.dur || 0.6)) turtleSetState(t, 'chase', 0);
      } else if (st === 'spinWind') {
        t.yaw += angDiff(Math.atan2(-dirx, -dirz), t.yaw) * Math.min(1, dt * 5.5);
        const fx = -Math.sin(t.yaw), fz = -Math.cos(t.yaw);
        mtelArrowSet(t.i, true, t.x, t.z, fx, fz, 11, 0.34 + 0.22 * Math.sin(GS.t * 16));
        if (T >= 0.55) {
          mtelArrowSet(t.i, false); t.dirX = dirx; t.dirZ = dirz; t.yaw = Math.atan2(-dirx, -dirz); t.spinAng = 0;
          turtleSetState(t, 'spin', 1.15); t.hitDone = false; t.cd = rnd(1.8, 2.9);
          gsfx('bullCharge', 0.35); gsfx('ropeZip', 0.45);
        }
      } else if (st === 'spin') {
        const spn = 11.5; t.x += t.dirX * spn * dt; t.z += t.dirZ * spn * dt; t.spinAng += dt * 17;
        if (!t.hitDone && Math.hypot(player.x - t.x, player.z - t.z) < 2.0) {
          t.hitDone = true; turtleHitPlayer(t, maxHp() * 0.052, 5.4, true, 0.4, t.dirX, t.dirZ);
          spawnSparks(player.x - CX, 1.2, player.z - CZ, 12, 0xffe2a0, 5.2, 0.45, 7);
        }
        const rr = Math.hypot(t.x - CX, t.z - CZ);
        if (!t._emitT2 || T - t._emitT2 > 0.07) { t._emitT2 = T; spawnDust(t.x - CX - t.dirX * 0.9, t.z - CZ - t.dirZ * 0.9, 1, 0.55, 0.95, 0.24, 0.35); }
        if (rr > 20.3) { t.x = CX + (t.x - CX) * 20.3 / rr; t.z = CZ + (t.z - CZ) * 20.3 / rr; turtleSetState(t, 'spinDizzy', 0.95); t.cd = Math.max(t.cd, 0.8); gsfx('thud', 0.55); spawnDust(t.x - CX, t.z - CZ, 8, 1.2, 1.1, 0.3, 0.5); }
        else if (T >= 1.15) { turtleSetState(t, 'spinDizzy', 0.95); t.cd = Math.max(t.cd, 0.8); }
      } else if (st === 'spinDizzy') {
        // handled at top (state transition) — keep ticking legPh for wobble
        t.spinAng += dt * 2.5;
      } else if (st === 'dead') {
        // handled in dead branch above
      }
      // integrate chase/dodge movement + separation
      if (moving && (mx || mz)) {
        const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
        const nx = t.x + mx * sp * dt, nz = t.z + mz * sp * dt, rr = Math.hypot(nx - CX, nz - CZ), lim = 20.4;
        if (rr > lim) { t.x = CX + (nx - CX) * lim / rr; t.z = CZ + (nz - CZ) * lim / rr; } else { t.x = nx; t.z = nz; }
        if (t.state === 'chase') {
          const sd = Math.hypot(t.x - player.x, t.z - player.z);
          if (sd < 1.75 && sd > 1e-3) { t.x += (t.x - player.x) / sd * (1.75 - sd) * 0.7; t.z += (t.z - player.z) / sd * (1.75 - sd) * 0.7; }
        }
        t.legPh += dt * 9.5;
      } else if (st === 'spin') { /* legPh not used */ }
      // separate from other living turtles
      for (let j = 0; j < TURTLES.length; j++) {
        const o = TURTLES[j]; if (!o || o === t || !o.alive) continue;
        const sx = t.x - o.x, sz = t.z - o.z, sd = Math.hypot(sx, sz);
        if (sd < 2.15 && sd > 1e-3 && t.state !== 'spin' && o.state !== 'spin') { const push = (2.15 - sd) * 0.35; t.x += sx / sd * push; t.z += sz / sd * push; }
      }
      turtlePose(t, dt);
    }
  }

  /* ---------- miniboss saber visuals / audio hum ---------- */
  function miniSaberTick(dt) {
    const M = MINI, S = M.saber; if (!S) return;
    const tgt = M.saberTarget, rate = tgt > M.saberIgn ? 4.2 : 5.5;
    M.saberIgn += (tgt - M.saberIgn) * Math.min(1, dt * rate);
    const ign = M.saberIgn, fl = M.saberFlare;
    S.blade.visible = ign > 0.02;
    if (S.blade.visible) {
      const k = eOut(Math.max(0.001, Math.min(1, ign)));
      S.blade.scale.set(1 + 0.04 * fl, k * (1 + 0.12 * fl), 1 + 0.04 * fl);
      const flick = 0.9 + 0.1 * Math.sin(GS.t * 57) + 0.05 * Math.sin(GS.t * 23);
      S.midMat.opacity = Math.min(1, (0.5 + 0.2 * fl) * ign) * flick;
      S.outerMat.opacity = Math.min(0.62, (0.2 + 0.18 * fl) * ign) * flick;
      S.hiltGlowMat.opacity = Math.min(0.9, 0.55 * ign);
    } else S.hiltGlowMat.opacity = 0;
    const light = AR.lights && AR.lights.mini;
    if (light) {
      const on = ign * (0.8 + 0.8 * fl), vis = !!(M.root && M.root.visible && M.state !== 'hidden');
      light.intensity = vis ? on * (1.6 + 0.4 * Math.sin(GS.t * 31)) : 0;
      if (vis) {
        const fx = -Math.sin(M.yaw), fz = -Math.cos(M.yaw);
        light.position.set((M.x - CX) + fx * 0.35 + Math.cos(M.yaw) * 0.22, (M.y || 0) + 1.35, (M.z - CZ) + fz * 0.35 - Math.sin(M.yaw) * 0.22);
      }
    }
    const wantHum = !!(M.root && M.root.visible && ign > 0.12 && GS.active && M.state !== 'hidden');
    if (wantHum) {
      if (!M.humOn) M.humOn = gaSaberHumStart(fl > 0.35 ? 1.26 : 1.0);
      gaSaberHumSet(0.55 + 0.55 * ign + 0.45 * fl, fl > 0.35 ? 1.24 : 1.0);
    } else if (M.humOn) { M.humOn = false; gaSaberHumStop(); }
  }

  /* ---------- miniboss damage / guard / bleed / phase transition / death ---------- */
  function isMiniAttackAct(a) {
    return a === 'slashH' || a === 'slashV' || a === 'spin' || a === 'dblSpin' || a === 'dashSlash' || a === 'thrustWind' || a === 'thrust' || a === 'shellBashWind' || a === 'shellBashCharge' || a === 'shellBashRecover' || a === 'leapWind' || a === 'leapAir' || a === 'leapLand' || a === 'finisherWind' || a === 'finisherAir' || a === 'finisherRec' || a === 'taunt';
  }
  function miniApplyBleed(M) {
    if (M.bleedT <= 0) { floatNum('BLEEDING', 'hurt', 50, 47); gsfx('bleed', 0.55); }
    M.bleedT = 4.0; M.bleedDps = 8;
  }
  function miniHpZero() {
    if (MINI.state !== 'fight') return;
    if (MINI.phase === 1) startMiniPhaseShift(); else startMiniDeath();
  }
  function miniDamage(amount, crit, def) {
    const M = MINI;
    if (GS.mode !== 'miniFight' || M.state !== 'fight' || GS.miniHold) return 0;
    if (M.invuln > 0) { floatNum('IMMUNE', 'info', 50, 42); return 0; }
    if ((M.y || 0) > 2.6 || M.ropeStage) { floatNum('TOO HIGH!', 'info', 50, 42); return 0; }
    const sharp = !!(def && (def.key === 'knife' || def.key === 'katana' || def.key === 'holy'));
    const raw = Math.max(1, Math.round(amount));
    if (M.guardUp && M.staggerT <= 0) {
      const dx = player.x - M.x, dz = player.z - M.z, d = Math.hypot(dx, dz) || 1e-3;
      const fx = -Math.sin(M.yaw), fz = -Math.cos(M.yaw);
      const front = ((dx / d) * fx + (dz / d) * fz) > 0.02 || d < 1.4;
      if (front) {
        const heavy = !!(def && (def.heavy || def.action === 'kick'));
        const cost = crit ? 2 : (heavy ? 2 : 1);
        M.guard = Math.max(0, M.guard - cost); M.flashT = 0.1; M.guardT = Math.max(M.guardT, 0.22);
        gsfx('shellClang', 0.92); GS.shake = Math.max(GS.shake, 0.28);
        const hx = M.x + fx * 0.72, hz = M.z + fz * 0.72;
        spawnSparks(hx - CX, 1.35, hz - CZ, crit ? 14 : 8, crit ? 0xffe14a : 0xffe0a0, 5.2, 0.4, 7);
        try { if (typeof spawnHitFx === 'function') spawnHitFx({ x: hx, y: 1.35, z: hz }, { x: fx, z: fz }, { heavy: heavy, blocked: true, weapon: def ? def.key : 'fist' }); } catch (e) { }
        floatNum('CLANG · GUARD ' + Math.ceil(M.guard) + '/' + Math.round(M.guardMax), 'info', 50, 42);
        if (M.guard <= 0) {
          M.guardUp = false; M.guardBroken = true; M.guardRegenDelay = 2.6;
          M.staggerT = M.phase >= 2 ? 1.15 : 1.7; M.act = 'stagger'; M.actT = 0; M.dur = M.staggerT; M.hitDone = true; M.hit2Done = true; M.comboLeft = 0; M.dodgeT = 0; M.ropeStage = '';
          M.cd = Math.max(M.cd, M.staggerT + 0.35);
          gsfx('shellBreak', 1.0); gsfx('guardBreak', 0.85); GS.shake = Math.max(GS.shake, 0.8); crowdCheer(0.55, 1.1);
          floatNum('SHELL GUARD BROKEN!', 'crit', 50, 36);
          spawnSparks(hx - CX, 1.35, hz - CZ, 26, 0xffe6a0, 7.5, 0.55, 8); spawnRing(M.x - CX, M.z - CZ, 0.4, 3.4, 0.45, 0xffd27a, 0.8);
          const chip = Math.max(1, Math.round(raw * 0.35));
          M.hp = Math.max(0, M.hp - chip); M.flashT = 0.14; floatNum(String(chip), 'crit', 50, 40);
          if (sharp) miniApplyBleed(M);
          if (M.hp <= 0) miniHpZero();
        } else spawnRing(hx - CX, hz - CZ, 0.25, 1.5, 0.3, 0xffe2a0, 0.55);
        return 0;
      }
    }
    const dmg = Math.max(1, Math.round(raw));
    M.hp = Math.max(0, M.hp - dmg); M.flashT = 0.12;
    floatNum(String(dmg), crit ? 'crit' : '', 50, 40);
    spawnSparks(M.x - CX + rnd(-0.35, 0.35), 1.35, M.z - CZ + rnd(-0.35, 0.35), crit ? 12 : 6, crit ? 0xffe14a : 0x9dff8a, 5.5, 0.4, 7);
    if (M.staggerT <= 0 && !isMiniAttackAct(M.act) && M.act !== 'dodge' && M.act !== 'guard') M.flinchT = crit ? 0.24 : 0.11;
    if (sharp) miniApplyBleed(M);
    if (M.hp <= 0) miniHpZero();
    return dmg;
  }
  function miniTickBleed(dt) {
    const M = MINI; if (M.bleedT <= 0 || M.state !== 'fight' || GS.miniHold) return;
    M.bleedT = Math.max(0, M.bleedT - dt); M.bleedAcc += (M.bleedDps || 8) * dt;
    if (M.bleedAcc >= 1) {
      const d = Math.floor(M.bleedAcc); M.bleedAcc -= d;
      M.hp = Math.max(0, M.hp - d);
      if (M.hp <= 0) { M.bleedT = 0; miniHpZero(); }
    }
  }
  function startMiniPhaseShift() {
    const M = MINI;
    M.hp = 0; M.state = 'phaseShift'; M.shiftT = 0; M.shiftStage = 0; M.phase = 1; M.staggerT = 0; M.guardUp = false; M.dodgeT = 0; M.ropeStage = ''; M.y = 0; M.speed = 0;
    M.act = 'phaseShift'; M.actT = 0; M.dur = 0; M.hitDone = true; M.hit2Done = true; M.comboLeft = 0; M.bleedT = 0; M.bleedAcc = 0; M.saberFlare = 0.35; M.invuln = 99; M.cd = 99; M._dust = false;
    GS.miniHold = true; GS.lockMove = true; GS.defeatPending = false;
    try { if (FIGHT) { FIGHT.atk.on = false; FIGHT.buffer = null; } } catch (e) { }
    clearBleed(); clearBlur(); countShow(''); showCard('', '', '', '', false); clearFloats();
    teleArrowSet(false); teleRingSet(false); mtelClearAll(); hideMiniTrails(); M.ropeStage = ''; ropeGlowSet('B', 0); ropeDeform('B', 0, 0, 0.16); ropeDeform('A', 0, 0, 0.16);
    if (M.sayT > 0) { M.sayT = 0; M._sayOn = false; } try { cap(''); } catch (e) { }
    for (let i = 0; i < TURTLES.length; i++) {
      const t = TURTLES[i]; if (t.alive) { spawnDust(t.x - CX, t.z - CZ, 6, 1.0, 1.0, 0.3, 0.5); spawnRing(t.x - CX, t.z - CZ, 0.4, 2.6, 0.45, 0x8fff92, 0.6); }
      turtleHide(t, false);
    }
    setCine(true); letterbox(true); showSkip(false); gsfx('saberRetract', 0.45); rootOn(true); hudHideAll();
    try { UI.bleed.classList.remove('on'); } catch (e) { }
  }
  function miniShiftTick(dt) {
    const M = MINI; M.shiftT += dt; M.actT += dt; const T = M.shiftT; lockKeys();
    const ty = Math.atan2(-(player.x - M.x), -(player.z - M.z)); M.yaw += angDiff(ty, M.yaw) * Math.min(1, dt * 5);
    M.y = 0; M.speed = 0;
    if (T < 1.0) M.saberTarget = Math.max(0.1, 0.4 - T * 0.25); else { M.saberTarget = 1; M.saberFlare = 1.0; }
    if (M.shiftStage < 1 && T >= 0.08) {
      M.shiftStage = 1;
      try { cap('THE KOTELTANCOS', '"Heh... not bad, kid. But your old man isn\'t done yet."'); gaVoice(VOICE.dadPhase2, 0.95); } catch (e) { }
    }
    if (M.shiftStage < 2 && T >= 1.02) {
      M.shiftStage = 2; try { cap('', ''); } catch (e) { }
      banner('PHASE 2 / 2', 'DAD\'S LAST HAND', 1600);
      gsfx('saberIgnite', 1.0); gsfx('phase2Stinger', 0.9); GS.shake = Math.max(GS.shake, 1.1); crowdCheer(0.85, 1.6);
      spawnRing(M.x - CX, M.z - CZ, 0.5, 6.0, 0.65, 0x7dff86, 0.9); spawnRing(M.x - CX, M.z - CZ, 0.3, 3.0, 0.45, 0xffffff, 0.75);
      try { flashFx('radial-gradient(ellipse at 50% 50%,rgba(220,255,220,.85) 0%,rgba(90,255,120,.35) 38%,rgba(0,0,0,0) 75%)', 420, 0.7); } catch (e) { }
    }
    if (M.shiftStage < 3 && T >= 1.95) {
      M.shiftStage = 3; try { cap('', ''); } catch (e) { }
      miniSummonTurtles(2); gsfx('turtleSummon', 0.85); GS.shake = Math.max(GS.shake, 0.65);
      try { floatNum('3 BIG TURTLES ANSWER THE CALL', 'info', 50, 32); } catch (e) { }
    }
    if (M.shiftStage < 4 && T >= 3.05) { M.shiftStage = 4; try { cap(''); } catch (e) { } letterbox(false); }
    if (T >= 3.35) { finalizeMiniPhase2(false); return; }
    // advance newly summoned turtles through their spawn emergence while the cutscene plays
    for (let i = 0; i < TURTLES.length; i++) { const t = TURTLES[i]; if (t && t.active && t.rig && t.rig.root.visible) { if (t.state === 'spawn') { t.t += dt; if (t.t >= 0.7) t.state = 'chase'; } turtlePose(t, dt); } }
    const u = sm(Math.min(1, T / 3.35)), a = lerp(-0.85, 0.55, u), r = lerp(5.0, 4.2, u);
    setCineCam(M.x - CX + Math.sin(a) * r, lerp(1.9, 1.55, u), M.z - CZ + Math.cos(a) * r, M.x - CX, lerp(1.15, 1.35, u), M.z - CZ, 0.012, 50);
    miniPosePhaseShift(T); miniSaberTick(dt); miniTrailsTick(dt);
    hudHideAll();
  }
  function finalizeMiniPhase2(instant) {
    const M = MINI, earlySkip = !instant && M.shiftStage < 2;
    M.phase = 2; M.state = 'fight'; M.act = 'idle'; M.actT = 0; M.dur = 0; M.hitT = 0; M.hitDone = false; M.hit2Done = false; M.comboLeft = 0; M.staggerT = 0; M.dodgeT = 0; M.ropeStage = '';
    M.bleedT = 0; M.bleedAcc = 0; M.hp = M.maxHp = MINI_P2_HP; M.guardMax = 5; M.guard = 5; M.guardUp = false; M.guardBroken = false; M.guardRegenDelay = 0; M.guardCd = 1.1; M.guardRate = 0.82; M.guardT = 0;
    M.invuln = 0.35; M.saberTarget = 1; M.saberFlare = 0.9; M.saberIgn = Math.max(M.saberIgn, 0.7); M.ropeCd = MINI_ROPE_CD; M.finCd = 4.5; M.tauntCd = 8; M.cd = 0.85; M.dodgeCd = 0.8;
    M.y = 0; M.speed = 0; M.deadT = 0; M.deathDone = false; M.shiftT = 0; M.shiftStage = 0; M.phase2Just = true; M.reactAc = -1; M.counterT = 0; M.sayT = 0; M._sayOn = false;
    GS.miniHold = false; GS.lockMove = false; GS.phase = 0; GS.round = ROUNDS.length;
    try { showCard('', '', '', '', false); countShow(''); cap(''); } catch (e) { }
    letterbox(false); showSkip(false); setCine(false); fadeTo(0, 0);
    try { document.body.classList.remove('glad-cine-on'); } catch (e) { }
    try { UI.defeat.classList.remove('on'); UI.victory.classList.remove('on'); UI.vicHint.classList.remove('on'); UI.bleed.classList.remove('on'); } catch (e) { }
    try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = true; } catch (e) { }
    rootOn(true); hudShow(true); phpShow(true); clearBleed(); clearBlur();
    let aliveN = 0; for (let i = 0; i < TURTLES.length; i++) if (TURTLES[i].active && TURTLES[i].alive) aliveN++;
    if (aliveN < 3) miniSummonTurtles(2);
    try { if (FIGHT) { FIGHT.hp = Math.min(maxHp(), FIGHT.hp + maxHp() * 0.2); } } catch (e) { }
    gaMusicStart('boss'); try { if (GA.mu) GA.mu.bpm = 134; } catch (e) { }
    crowdCheer(0.85, 1.6); gsfx('go', 0.75); gsfx('drum', 0.7);
    if (instant || earlySkip) {
      banner('PHASE 2 / 2', 'DAD\'S LAST HAND', 1500); gsfx(instant ? 'phase2Stinger' : 'saberIgnite', 0.75);
      try { flashFx('radial-gradient(ellipse at 50% 50%,rgba(220,255,220,.8) 0%,rgba(90,255,120,.3) 38%,rgba(0,0,0,0) 75%)', 360, 0.55); } catch (e) { }
      spawnRing(M.x - CX, M.z - CZ, 0.5, 6.0, 0.6, 0x7dff86, 0.85);
    }
    M.phase2Just = false;
  }
  function startMiniDeath() {
    const M = MINI;
    M.hp = 0; M.state = 'dead'; M.deadT = 0; M.deathDone = false; M.act = 'dead'; M.actT = 0; M.staggerT = 0; M.guardUp = false; M.dodgeT = 0; M.ropeStage = ''; M.bleedT = 0; M.hitDone = true; M.comboLeft = 0; M.invuln = 99; M.saberTarget = 0; M.saberFlare = 0; M.y = 0; M.speed = 0;
    GS.miniHold = true; GS.lockMove = true;
    try { if (FIGHT) { FIGHT.atk.on = false; FIGHT.buffer = null; } } catch (e) { }
    clearBleed(); clearBlur(); countShow(''); showCard('', '', '', '', false); clearFloats();
    teleArrowSet(false); teleRingSet(false); mtelClearAll(); hideMiniTrails(); ropesResetFx();
    for (let i = 0; i < TURTLES.length; i++) {
      const t = TURTLES[i];
      if (t.alive) { spawnDust(t.x - CX, t.z - CZ, 8, 1.2, 1.2, 0.3, 0.5); spawnRing(t.x - CX, t.z - CZ, 0.4, 3.0, 0.5, 0xffe2a0, 0.7); gsfx('shellClang', 0.35); }
      turtleHide(t, false);
    }
    gsfx('saberRetract', 0.85); gsfx('thud', 0.7); gsfx('horn', 0.55);
    setCine(true); letterbox(true); showSkip(true); hudHideAll();
    try { cap('THE KOTELTANCOS', '"Good fight, kid... now go show that champion what a hero looks like."'); gaVoice(VOICE.dadDefeated, 0.95); } catch (e) { }
    GS.excite = 0.95; crowdCheer(0.9, 2.0); spawnRing(M.x - CX, M.z - CZ, 0.4, 4.0, 0.6, 0xffe2a0, 0.8);
    M.sayT = 0; M._sayOn = false; M._dust = false;
  }
  function miniDeathTick(dt) {
    const M = MINI; M.deadT += dt; M.actT += dt; const T = M.deadT; lockKeys();
    const u = sm(Math.min(1, T / 2.3)), a = lerp(-0.75, 0.35, u), r = lerp(4.5, 3.8, u);
    setCineCam(M.x - CX + Math.sin(a) * r, lerp(1.75, 1.15, u), M.z - CZ + Math.cos(a) * r, M.x - CX, lerp(1.1, 0.75, Math.min(1, T / 1.1)), M.z - CZ, 0.01, 48);
    if (T >= 0.55 && !M._dust) { M._dust = true; spawnDust(M.x - CX, M.z - CZ, 12, 1.5, 1.3, 0.3, 0.45); GS.shake = Math.max(GS.shake, 0.55); gsfx('thud', 0.8); }
    miniPoseDeath(T); miniSaberTick(dt); miniTrailsTick(dt);
    if (T >= 2.3) finishMiniDefeat();
  }
  function finishMiniDefeat() {
    if (GS.mode !== 'miniFight') return;
    const M = MINI; M.deathDone = true; GS.miniHold = false; GS.lockMove = false;
    try { cap(''); } catch (e) { }
    letterbox(false); showSkip(false); setCine(false); countShow(''); showCard('', '', '', '', false);
    try { hudShow(true); phpShow(true); } catch (e) { }
    try { camera.position.set(player.x, (player.y || 0) + 1.62, player.z); camera.rotation.set(player.pitch || 0, player.yaw || 0, 0, 'YXZ'); } catch (e) { }
    M.state = 'dead'; M.act = 'dead';
    winRound();
  }

  /* ---------- dad pose banks: intro / phase-shift / death / fight / victory freeing ---------- */
  const MINI_INTRO = { SLIDE0: 1.35, SLIDE1: 3.95, HOP0: 4.62, HOP1: 5.72, REVEAL0: 6.35, DRAW0: 12.45, CARD0: 13.35, CARD1: 15.65, END0: 16.85 };
  function winPulse(T, a, b) { return (T > a && T < b) ? Math.sin(Math.max(0, Math.min(1, (T - a) / (b - a))) * PI) : 0; }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function miniPosePhaseShift(T) {
    const J = MJ; miniResetPose(J);
    const kneel = sm(clamp01(T / 0.28)) * (1 - sm(clamp01((T - 0.78) / 0.22)));
    const flare = sm(clamp01((T - 0.95) / 0.25));
    const summon = sm(clamp01((T - 1.9) / 0.25));
    J.dy = -0.44 * kneel - 0.05 * flare;
    J.torsoX = -0.07 - 0.48 * kneel + 0.24 * flare + 0.07 * Math.sin(Math.max(0, T - 1.0) * 10) * flare;
    J.headX = 0.04 - 0.28 * kneel + 0.2 * flare;
    J.kneeL = -0.24 - 1.2 * kneel; J.kneeR = -0.2 - 1.1 * kneel;
    J.legLx = 0.14 + 0.7 * kneel; J.legRx = -0.1 + 0.55 * kneel;
    if (T >= 0.8 && T < 1.45) { const r = Math.sin((T - 0.8) * 14) * 0.18 * (1 - kneel); J.torsoZ = r; J.armLz += r; J.armRz -= r; }
    J.armRx = 0.58 + 0.25 * kneel + 0.15 * flare - 0.05 * summon; J.foreRx = 1.02 + 0.1 * kneel - 0.25 * flare; J.armRz = -0.28 - 0.95 * flare;
    J.armLx = 0.92 + 0.1 * kneel + 0.15 * flare + 0.45 * summon; J.foreLx = 1.12 + 0.05 * kneel + 0.1 * flare - 0.35 * summon; J.armLz = 0.42 + 0.2 * flare + 0.25 * summon;
    J.torsoX += Math.sin(T * 42) * 0.015 * flare;
    J.rotX = 0; J.rotY = 0; J.rotZ = 0;
    miniApplyPose(J);
  }
  function miniPoseDeath(T) {
    const J = MJ; miniResetPose(J);
    const k1 = sm(clamp01(T / 0.45)), k2 = eOut(clamp01((T - 0.45) / 0.55));
    J.dy = -0.02 - 0.12 * k1 - 0.08 * k2;
    J.torsoX = -0.07 + 0.3 * k1 - 0.1 * k2; J.headX = 0.04 + 0.3 * k1 - 0.2 * k2;
    J.kneeL = -0.24 - 0.7 * k1 + 0.2 * k2; J.kneeR = -0.2 - 0.6 * k1 + 0.2 * k2;
    J.legLx = 0.14 + 0.5 * k1; J.legRx = -0.1 + 0.4 * k1;
    J.armRx = 0.58 - 0.4 * k2; J.foreRx = 1.02 - 0.7 * k2; J.armRz = -0.28 - 0.5 * k2;
    J.armLx = 0.92 - 0.65 * k2; J.foreLx = 1.12 - 0.7 * k2; J.armLz = 0.42 + 0.6 * k2;
    if (T >= 0.9) {
      const fr = eOut(clamp01((T - 0.9) / 0.45));
      J.rotX = fr * 0.95; J.dy += fr * 0.12;
      J.armRx = lerp(J.armRx, 0.2, fr); J.armLx = lerp(J.armLx, 0.2, fr); J.foreRx = lerp(J.foreRx, 0.5, fr); J.foreLx = lerp(J.foreLx, 0.5, fr);
      J.kneeL = lerp(J.kneeL, -0.25, fr); J.kneeR = lerp(J.kneeR, -0.3, fr);
    }
    miniApplyPose(J);
  }
  function miniIntroPose(T) {
    const J = MJ, I = MINI_INTRO; miniResetPose(J);
    if (T < I.SLIDE1) {
      // standing on the rope, arms out balancing, knees soft, swaying with the slide
      J.legLx = 0.1; J.legRx = -0.05; J.kneeL = -0.3; J.kneeR = -0.24; J.legLz = -0.1; J.legRz = 0.1;
      J.torsoX = -0.05 + 0.04 * Math.sin(T * 6.2); J.torsoZ = Math.sin(T * 3.8) * 0.05;
      J.headX = 0.06; J.headY = 0.1 * Math.sin(T * 5.5);
      J.armLx = 0.1; J.foreLx = 0.22; J.armLz = 1.26 + 0.12 * Math.sin(T * 8.5);
      J.armRx = 0.1; J.foreRx = 0.22; J.armRz = -1.26 - 0.12 * Math.sin(T * 8.5 + 0.9);
      J.rotX = 0; J.rotY = 0; J.rotZ = 0;
    } else if (T < I.HOP0) {
      // balancing at the centre of the rope, peeking down
      J.kneeL = -0.38; J.kneeR = -0.32; J.torsoX = 0.16; J.headX = -0.26; J.dy = -0.05;
      J.armLx = 0.14; J.foreLx = 0.25; J.armLz = 1.18 + 0.1 * Math.sin(T * 9);
      J.armRx = 0.14; J.foreRx = 0.25; J.armRz = -1.18 - 0.1 * Math.sin(T * 9 + 0.8);
      J.rotX = 0; J.rotY = 0; J.rotZ = 0;
    } else if (T < I.HOP1) {
      // hop + front flip down to the sand
      const u = clamp01((T - I.HOP0) / (I.HOP1 - I.HOP0));
      J.legLx = 0.78; J.legRx = 0.68; J.kneeL = -1.55; J.kneeR = -1.45;
      J.armLx = 0.4; J.foreLx = 1.0; J.armLz = 0.72; J.armRx = 0.5; J.foreRx = 1.0; J.armRz = -0.72;
      J.torsoX = -0.18; J.headX = 0.1;
      J.rotX = -u * TAU; J.rotY = 0; J.rotZ = 0;
    } else if (T < 6.55) {
      // landing crouch recover
      const k = 1 - sm(clamp01((T - I.HOP1) / 0.55));
      J.dy = -0.16 * k; J.torsoX = -0.04 - 0.28 * k; J.headX = 0.08; J.kneeL = -0.22 - 0.55 * k; J.kneeR = -0.18 - 0.5 * k;
      J.legLx = 0.12; J.legRx = -0.08; J.legLz = -0.06; J.legRz = 0.06;
      J.armLx = lerp(0.15, 0.55, k); J.armLz = lerp(0.14, 0.72, k); J.foreLx = lerp(0.32, 0.8, k);
      J.armRx = lerp(0.15, 0.55, k); J.armRz = lerp(-0.14, -0.72, k); J.foreRx = lerp(0.32, 0.8, k);
      J.rotX = 0; J.rotY = 0; J.rotZ = 0;
    } else if (T < I.DRAW0) {
      // awkward dad banter: relaxed stance + wave / head scratch / shrug windows
      J.armLx = 0.14; J.armLz = 0.14; J.foreLx = 0.32; J.armRx = 0.14; J.armRz = -0.14; J.foreRx = 0.32;
      J.legLx = 0.05; J.legRx = -0.04; J.kneeL = -0.1; J.kneeR = -0.09; J.legLz = -0.05; J.legRz = 0.05;
      J.torsoX = -0.03 + 0.02 * Math.sin(T * 1.9); J.torsoY = 0.02 * Math.sin(T * 1.4); J.headX = 0.04; J.headY = 0.06 * Math.sin(T * 1.1);
      const wWave = Math.max(winPulse(T, 6.6, 7.95), winPulse(T, 11.05, 12.25));
      const wScratch = winPulse(T, 8.0, 9.15);
      const wShrug = winPulse(T, 9.45, 10.85);
      if (wWave > 0) {
        const os = Math.sin(T * 14);
        J.armRx = lerp(J.armRx, 1.28, wWave); J.armRz = lerp(J.armRz, -1.9, wWave); J.foreRx = lerp(J.foreRx, 0.42 + 0.34 * os, wWave);
        J.torsoY += -0.08 * wWave; J.headY += 0.12 * wWave; J.headZ += 0.07 * os * wWave;
      }
      if (wScratch > 0) {
        J.armRx = lerp(J.armRx, 1.65, wScratch); J.armRz = lerp(J.armRz, -0.55, wScratch); J.foreRx = lerp(J.foreRx, 1.95 + 0.15 * Math.sin(T * 18), wScratch);
        J.armLx = lerp(J.armLx, 0.35, wScratch); J.armLz = lerp(J.armLz, 0.32, wScratch); J.foreLx = lerp(J.foreLx, 1.15, wScratch);
        J.torsoX += 0.12 * wScratch; J.headX += 0.12 * wScratch; J.headY += 0.22 * wScratch; J.headZ += 0.08 * wScratch;
      }
      if (wShrug > 0) {
        J.armLx = lerp(J.armLx, 0.48, wShrug); J.armLz = lerp(J.armLz, 0.95, wShrug); J.foreLx = lerp(J.foreLx, 1.0, wShrug); J.foreLz = -0.25 * wShrug;
        J.armRx = lerp(J.armRx, 0.44, wShrug); J.armRz = lerp(J.armRz, -0.95, wShrug); J.foreRx = lerp(J.foreRx, 0.95, wShrug);
        J.torsoX += -0.03 * wShrug; J.headX += 0.08 * wShrug; J.headZ += 0.1 * wShrug; J.dy += 0.02 * Math.sin(T * 9) * wShrug;
      }
      J.rotX = 0; J.rotY = 0; J.rotZ = 0;
    } else {
      // draw the green lightsaber + raise the turtle-shell shield
      const k = sm(clamp01((T - I.DRAW0) / 0.5)), bounce = Math.sin(clamp01((T - I.DRAW0) / 0.25) * PI);
      J.armLx = lerp(0.14, 1.1, k); J.armLz = lerp(0.14, 0.56, k); J.foreLx = lerp(0.32, 1.28, k); J.armLy = 0.16 * k;
      J.armRx = lerp(0.14, 0.8, k); J.armRz = lerp(-0.14, -0.44, k); J.foreRx = lerp(0.32, 0.85, k); J.armRy = -0.1 * k;
      J.torsoX = lerp(-0.03, -0.08, k); J.torsoY = 0.08 * k; J.headX = 0.04; J.headY = -0.04 * k;
      J.legLx = lerp(0.05, 0.17, k); J.legRx = lerp(-0.04, -0.1, k); J.kneeL = -0.1 - 0.16 * k; J.kneeR = -0.09 - 0.12 * k; J.legLz = -0.07 * k; J.legRz = 0.07 * k;
      J.dy = -0.02 * k - 0.035 * bounce;
      J.rotX = 0; J.rotY = 0; J.rotZ = 0;
    }
    miniApplyPose(J);
  }
  function miniFreePose(dt, walking, waveK) {
    const J = MJ; miniResetPose(J);
    J.armLx = 0.12; J.armLz = 0.14; J.foreLx = 0.32; J.armRx = 0.12; J.armRz = -0.14; J.foreRx = 0.32;
    J.legLx = 0.04; J.legRx = -0.03; J.kneeL = -0.08; J.kneeR = -0.08; J.torsoX = -0.02; J.torsoY = 0; J.headX = 0.04; J.dy = 0;
    J.rotX = 0; J.rotY = 0; J.rotZ = 0;
    if (walking) {
      const s = Math.sin(MINI.walkPh || 0);
      J.legLx = 0.04 + s * 0.55; J.legRx = -0.03 - s * 0.55;
      J.kneeL = -0.12 - Math.max(0, -s) * 0.5; J.kneeR = -0.12 - Math.max(0, s) * 0.5;
      J.armLx = 0.12 - s * 0.28; J.armRx = 0.12 + s * 0.28; J.armLz = 0.16; J.armRz = -0.16;
      J.dy = Math.abs(Math.cos(MINI.walkPh || 0)) * 0.03; J.torsoY = s * 0.05;
    }
    if (waveK > 0) {
      const os = Math.sin((GS.t || 0) * 13);
      J.armRx = lerp(J.armRx, 1.28, waveK); J.armRz = lerp(J.armRz, -1.88, waveK); J.foreRx = lerp(J.foreRx, 0.42 + os * 0.36, waveK);
      J.torsoY += -0.08 * waveK; J.headY += 0.12 * waveK; J.headZ += os * 0.06 * waveK;
    }
    miniApplyPose(J);
  }
  function miniFightPose(dt) {
    const M = MINI; if (!M.root) return;
    if (M.state === 'phaseShift') { miniPosePhaseShift(M.shiftT); return; }
    if (M.state === 'dead') { miniPoseDeath(M.deadT); return; }
    const J = MJ, at = M.actT, act = M.act, t = GS.t; miniResetPose(J);
    const spdK = Math.min(1, (M.speed || 0) / 2.4), s = Math.sin(M.walkPh || 0), c = Math.cos(M.walkPh || 0);
    J.legLx = 0.14 + s * 0.62 * spdK; J.legRx = -0.1 - s * 0.62 * spdK;
    J.kneeL = -0.24 - Math.max(0, -s) * 0.7 * spdK; J.kneeR = -0.2 - Math.max(0, s) * 0.7 * spdK;
    J.dy = -0.03 * spdK + Math.abs(c) * 0.04 * spdK; J.torsoX = -0.07 - 0.14 * spdK; J.torsoY = 0.08 - s * 0.12 * spdK; J.headX = 0.04 + 0.07 * spdK;
    const cwS = (h) => sm(Math.min(1, at / Math.max(0.05, h - 0.07))) * (1 - eOut(Math.min(1, Math.max(0, (at - (h - 0.07)) / 0.08))));
    const swS = (h, d) => { const snap = eOut(Math.min(1, Math.max(0, (at - (h - 0.07)) / 0.08))); const rec = sm(Math.min(1, Math.max(0, (at - (h + 0.07)) / Math.max(0.08, d - h - 0.07)))); return snap * (1 - rec); };
    const wK = (h) => sm(Math.min(1, at / Math.max(0.06, h)));
    if (M.ropeStage) {
      const rs = M.ropeStage, T = M.ropeT;
      miniResetPose(J);
      if (rs === 'prep') {
        const u = clamp01(T / 0.55);
        J.armLx = 0.1; J.foreLx = 0.22; J.armLz = 1.26; J.armRx = 0.1; J.foreRx = 0.22; J.armRz = -1.26;
        J.legLx = 0.2; J.legRx = 0.1; J.kneeL = -0.62; J.kneeR = -0.52; J.torsoX = -0.1;
        J.rotX = -(1 - sm(u)) * PI * 0.85; J.rotY = 0; J.rotZ = 0; J.dy = 0;
      } else if (rs === 'slide') {
        J.legLx = 0.08; J.legRx = -0.04; J.kneeL = -0.32; J.kneeR = -0.26; J.legLz = -0.1; J.legRz = 0.1;
        J.torsoX = -0.05 + 0.04 * Math.sin(t * 6.2); J.torsoZ = Math.sin(t * 4.2) * 0.06; J.headX = 0.06; J.headY = 0.1 * Math.sin(t * 5.5);
        J.armLx = 0.1; J.foreLx = 0.22; J.armLz = 1.32 + 0.14 * Math.sin(t * 12);
        J.armRx = 0.1; J.foreRx = 0.22; J.armRz = -1.32 - 0.14 * Math.sin(t * 12 + 0.8);
        J.rotX = 0; J.rotY = 0; J.rotZ = 0; J.dy = -0.02;
      } else if (rs === 'leap') {
        const u = clamp01(T / 0.5);
        J.legLx = 0.78; J.legRx = 0.68; J.kneeL = -1.55; J.kneeR = -1.45;
        J.armLx = 0.4; J.foreLx = 1.0; J.armLz = 0.72; J.armRx = 0.5; J.foreRx = 1.0; J.armRz = -0.72;
        J.torsoX = -0.18; J.headX = 0.1; J.rotX = -u * TAU * 1.15; J.rotY = 0; J.rotZ = 0; J.dy = 0;
      } else {
        const k = 1 - sm(clamp01(T / 0.55));
        J.dy = -0.02 - 0.22 * k; J.torsoX = -0.07 - 0.36 * k; J.headX = 0.08;
        J.kneeL = -0.24 - 0.6 * k; J.kneeR = -0.2 - 0.55 * k; J.legLx = 0.14 + 0.25 * k; J.legRx = -0.1 - 0.2 * k;
        J.armLx = 0.92 + 0.15 * k; J.armLz = 0.42 + 0.45 * k; J.foreLx = 1.12 - 0.1 * k;
        J.armRx = 0.58 + 0.1 * k; J.armRz = -0.28 - 0.55 * k; J.foreRx = 1.02 - 0.15 * k;
        J.rotX = 0; J.rotY = 0; J.rotZ = 0;
      }
      miniApplyPose(J);
      return;
    }
    if (act === 'guard') {
      const br = Math.sin(t * 6.5) * 0.02;
      J.armLx = 1.25 + br; J.foreLx = 1.32; J.armLz = 0.62; J.armLy = 0.28; J.handLx = 0.2;
      J.armRx = 0.7; J.foreRx = 1.15; J.armRz = -0.42; J.armRy = -0.12;
      J.torsoX = -0.06; J.torsoY = 0.14; J.headX = 0.08; J.legLx = 0.22; J.kneeL = -0.38; J.legRx = -0.14; J.kneeR = -0.3; J.dy = -0.05;
      if (M.guardBroken) { J.torsoX += 0.2; J.dy -= 0.08; }
    } else if (act === 'stagger') {
      const dur = Math.max(0.25, M.dur || 0.4), w = Math.sin(Math.min(1, at / dur) * PI);
      J.torsoX = 0.16 + 0.22 * w; J.headX = 0.2 * w; J.dy = -0.14 * w; J.torsoZ = Math.sin(t * 24) * 0.08 * w;
      J.armLx = 0.55; J.foreLx = 1.1; J.armLz = 0.36; J.armRx = 0.35; J.foreRx = 0.8; J.armRz = -0.5;
      J.kneeL = -0.24 - 0.34 * w; J.kneeR = -0.2 - 0.3 * w; J.legLx = 0.14 + 0.22 * w; J.legRx = -0.1 - 0.18 * w;
    } else if (act === 'dodge') {
      const k = clamp01(1 - M.dodgeT / Math.max(0.05, M.dodgeDur)), w = Math.sin(k * PI);
      J.dy = -0.12 * w; J.kneeL = -0.24 - 0.55 * w; J.kneeR = -0.2 - 0.5 * w; J.torsoZ = 0.34 * w; J.torsoX = -0.07 - 0.2 * w;
      J.armLx = 0.7; J.foreLx = 1.0; J.armLz = 0.35; J.armRx = 0.5; J.foreRx = 0.85; J.armRz = -0.35;
    } else if (act === 'slashH' || act === 'dashSlash') {
      const h = act === 'dashSlash' ? 0.18 : M.hitT, d = M.dur || 0.6; const cw = cwS(h), sw = swS(h, d);
      J.torsoY = 0.08 - 0.82 * cw + 0.95 * sw; J.torsoX = -0.07 + 0.08 * cw - 0.28 * sw; J.torsoZ = 0.1 * cw - 0.1 * sw; J.headY = -0.2 * cw + 0.24 * sw;
      J.armRx = 0.58 + 0.55 * cw + 0.62 * sw; J.armRz = -0.28 - 0.9 * cw + 1.0 * sw; J.foreRx = 1.02 - 0.25 * cw - 0.55 * sw; J.handRx = 0.22 + 0.25 * sw; J.armRy = -0.1 + 0.25 * sw;
      J.armLx = 0.92 + 0.16 * cw - 0.22 * sw; J.foreLx = 1.12 + 0.1 * sw; J.armLz = 0.42 + 0.16 * cw;
      J.legLx = 0.14 + 0.24 * sw; J.legRx = -0.1 - 0.16 * sw; J.kneeL = -0.24 - 0.24 * sw; J.kneeR = -0.2 - 0.18 * sw; J.dy = -0.03 - 0.05 * sw;
    } else if (act === 'slashV') {
      const cw = cwS(M.hitT), sw = swS(M.hitT, M.dur || 0.88);
      J.armRx = 0.58 + 2.05 * cw - 0.35 * sw; J.foreRx = 1.02 - 0.78 * cw - 0.52 * sw; J.armRz = -0.28 + 0.25 * cw - 0.15 * sw;
      J.armLx = 0.92 - 0.15 * cw + 0.12 * sw; J.foreLx = 1.12 + 0.25 * sw; J.armLz = 0.42 + 0.1 * cw;
      J.torsoX = -0.07 + 0.3 * cw - 0.58 * sw; J.headX = 0.04 + 0.12 * cw - 0.18 * sw; J.dy = -0.03 + 0.08 * cw - 0.26 * sw;
      J.legLx = 0.14 + 0.3 * sw; J.legRx = -0.1 - 0.18 * sw; J.kneeL = -0.24 - 0.4 * sw; J.kneeR = -0.2 - 0.34 * sw;
    } else if (act === 'spin' || act === 'dblSpin') {
      const k = clamp01(at / Math.max(0.1, M.dur || 1)), turns = act === 'dblSpin' ? 2 : 1;
      J.rotY = k * TAU * turns; J.rotX = 0; J.rotZ = 0; J.dy = -0.05 + 0.03 * Math.abs(Math.sin(k * PI * 4));
      J.armRx = 0.55 + 0.2 * Math.sin(at * 30); J.foreRx = 0.55; J.armRz = -1.35; J.handRz = 0.2;
      J.armLx = 0.55; J.foreLx = 0.55; J.armLz = 1.15; J.torsoX = -0.1; J.torsoY = 0.08; J.headX = 0.04;
      J.legLx = 0.25; J.legRx = -0.18; J.kneeL = -0.45; J.kneeR = -0.4; J.legLz = -0.12; J.legRz = 0.12;
    } else if (act === 'thrustWind') {
      const w = wK(M.hitT || 0.56);
      J.torsoY = 0.08 - 0.55 * w; J.torsoX = -0.07 - 0.12 * w; J.headY = 0.06 * w;
      J.armRx = 0.4 + 0.05 * w; J.foreRx = 1.5 + 0.2 * w; J.armRz = -0.5; J.armRy = -0.1;
      J.armLx = 1.0; J.foreLx = 1.15; J.armLz = 0.45;
      J.legRx = -0.1 - 0.26 * w; J.legLx = 0.14 + 0.16 * w; J.kneeR = -0.2 - 0.3 * w; J.kneeL = -0.24 - 0.25 * w; J.dy = -0.03 - 0.08 * w;
    } else if (act === 'thrust') {
      const cw = cwS(M.hitT || 0.11), sw = swS(M.hitT || 0.11, M.dur || 0.42);
      J.torsoY = 0.08 + 0.32 * sw - 0.4 * cw; J.torsoX = -0.07 - 0.4 * sw; J.headX = 0.04 + 0.14 * sw;
      J.armRx = 0.9 + 0.55 * sw; J.foreRx = 1.45 - 1.28 * sw; J.armRz = -0.28 + 0.12 * sw; J.armRy = 0.05 * sw;
      J.armLx = 0.92 - 0.2 * sw; J.foreLx = 1.12 + 0.3 * sw; J.armLz = 0.42 + 0.1 * sw;
      J.dy = -0.03 - 0.14 * sw; J.legLx = 0.14 + 0.36 * sw; J.legRx = -0.1 - 0.38 * sw; J.kneeL = -0.24 - 0.25 * sw; J.kneeR = -0.2 - 0.2 * sw;
    } else if (act === 'shellBashWind') {
      const w = wK(M.hitT || 0.58);
      J.armLx = 1.28; J.foreLx = 1.32; J.armLz = 0.58; J.armLy = 0.25; J.armRx = 0.45; J.foreRx = 0.9; J.armRz = -0.6;
      J.torsoX = -0.07 - 0.28 * w; J.dy = -0.04 - 0.12 * w; J.kneeL = -0.24 - 0.35 * w; J.kneeR = -0.2 - 0.3 * w; J.legLx = 0.14 + 0.18 * w; J.legRx = -0.1 - 0.12 * w;
    } else if (act === 'shellBashCharge') {
      const w = sm(clamp01(at / 0.12));
      J.torsoX = -0.07 - 0.3 * w; J.armLx = 1.3; J.foreLx = 1.25; J.armLz = 0.5; J.armLy = 0.25; J.armRx = 0.35; J.foreRx = 0.7; J.armRz = -0.85;
      J.legLx = 0.2 + 0.36 * Math.sin(at * 26); J.legRx = -0.2 - 0.36 * Math.sin(at * 26); J.kneeL = -0.4; J.kneeR = -0.35; J.dy = -0.12 + Math.abs(Math.sin(at * 26)) * 0.05;
    } else if (act === 'shellBashRecover') {
      const w = 1 - sm(clamp01(at / Math.max(0.1, M.dur || 0.55)));
      J.torsoX = -0.07 - 0.2 * w; J.dy = -0.03 - 0.12 * w; J.kneeL = -0.24 - 0.35 * w; J.kneeR = -0.2 - 0.3 * w; J.armLx = 0.92 + 0.15 * w; J.armRx = 0.58 - 0.1 * w;
    } else if (act === 'leapWind') {
      const w = wK(M.hitT || 0.58);
      J.dy = -0.04 - 0.28 * w; J.kneeL = -0.24 - 0.7 * w; J.kneeR = -0.2 - 0.65 * w; J.legLx = 0.14 + 0.5 * w; J.legRx = -0.1 + 0.35 * w;
      J.torsoX = -0.07 - 0.36 * w; J.headX = 0.04 + 0.18 * w; J.armRx = 0.58 + 0.3 * w; J.foreRx = 1.02 + 0.25 * w; J.armRz = -0.5 * w - 0.28; J.armLx = 0.92 - 0.15 * w; J.foreLx = 1.12 + 0.1 * w; J.armLz = 0.42 + 0.25 * w;
    } else if (act === 'leapAir') {
      const k = clamp01(at / Math.max(0.1, M.dur || 0.55));
      J.rotY = k * TAU; J.rotX = 0; J.rotZ = 0; J.dy = 0;
      J.legLx = 0.62; J.legRx = 0.48; J.kneeL = -1.05; J.kneeR = -0.98; J.legLz = -0.18; J.legRz = 0.18;
      J.armRx = 0.35; J.foreRx = 0.6; J.armRz = -0.95; J.armLx = 0.7; J.foreLx = 0.85; J.armLz = 0.85; J.torsoX = -0.18; J.headX = 0.12;
    } else if (act === 'leapLand') {
      const k = 1 - sm(clamp01(at / Math.max(0.1, M.dur || 0.72)));
      J.dy = -0.03 - 0.26 * k; J.kneeL = -0.24 - 0.62 * k; J.kneeR = -0.2 - 0.56 * k; J.torsoX = -0.07 - 0.42 * k; J.headX = 0.08;
      J.legLx = 0.14 + 0.28 * k; J.legRx = -0.1 - 0.22 * k; J.armLx = 0.92 - 0.25 * k; J.armLz = 0.42 + 0.2 * k; J.armRx = 0.58 - 0.1 * k; J.armRz = -0.28 - 0.35 * k;
    } else if (act === 'finisherWind') {
      const w = wK(M.hitT || 1.05);
      J.armRx = 0.58 + 2.15 * w; J.foreRx = 1.02 - 0.6 * w; J.armRz = -0.28 + 0.1 * w; J.armLx = 0.92 + 0.55 * w; J.foreLx = 1.12 - 0.35 * w; J.armLz = 0.42 - 0.15 * w;
      J.torsoX = -0.07 + 0.32 * w + Math.sin(t * 60) * 0.018 * w; J.headX = 0.04 + 0.15 * w; J.dy = -0.03 + 0.08 * w; J.kneeL = -0.24 - 0.15 * w; J.kneeR = -0.2 - 0.12 * w;
    } else if (act === 'finisherAir') {
      const k = clamp01(at / Math.max(0.1, M.dur || 0.34));
      J.armRx = 2.7; J.foreRx = 0.45; J.armLx = 1.45; J.foreLx = 0.8; J.torsoX = 0.22; J.headX = 0.16;
      J.legLx = 0.55; J.legRx = 0.42; J.kneeL = -0.95; J.kneeR = -0.85; J.rotX = -k * PI * 0.35;
    } else if (act === 'finisherRec') {
      const k = 1 - sm(clamp01(at / Math.max(0.1, M.dur || 0.95)));
      J.dy = -0.03 - 0.24 * k; J.torsoX = -0.07 - 0.42 * k; J.kneeL = -0.24 - 0.7 * k; J.kneeR = -0.2 - 0.64 * k; J.legLx = 0.14 + 0.28 * k; J.legRx = -0.1 - 0.22 * k;
      J.armRx = 0.65 - 0.3 * k; J.foreRx = 1.0 - 0.3 * k; J.armRz = -0.6 - 0.2 * k; J.armLx = 0.96 - 0.35 * k; J.foreLx = 1.1 - 0.3 * k; J.armLz = 0.45 + 0.25 * k; J.headX = 0.08;
    } else if (act === 'taunt') {
      const k = Math.sin(Math.min(1, at / Math.max(0.1, M.dur || 1.25)) * PI), os = Math.sin(at * 14);
      J.armRx = 0.58 * (1 - k) + 1.25 * k; J.armRz = -0.28 * (1 - k) + (-1.95 * k); J.foreRx = 1.02 * (1 - k) + (0.45 + 0.35 * os) * k;
      J.torsoY = 0.08 - 0.12 * k; J.headY = -0.04 + 0.12 * k; J.headZ = 0.08 * os * k;
      J.armLx = 0.92 * (1 - k) + 0.35 * k; J.armLz = 0.42 * (1 - k) + 0.1 * k; J.foreLx = 1.12 * (1 - k) + 0.85 * k;
      J.dy = -0.03 + 0.015 * Math.abs(os) * k;
    }
    if (M.flinchT > 0 && M.staggerT <= 0) { const f = Math.sin(Math.min(1, M.flinchT / 0.16) * PI); J.torsoX += 0.12 * f; J.headX += 0.08 * f; J.torsoZ += Math.sin(t * 40) * 0.03 * f; }
    if (M.guardUp && act !== 'guard' && !M.ropeStage) { J.armLx = lerp(J.armLx, 1.25, 0.62); J.foreLx = lerp(J.foreLx, 1.3, 0.62); J.armLz = lerp(J.armLz, 0.55, 0.62); J.armLy = lerp(J.armLy, 0.25, 0.62); }
    miniApplyPose(J);
  }

  /* ---------- miniboss attack timelines / rope-dancer move / main fight tick ---------- */
  function miniLockAttackDir() {
    const M = MINI, dx = player.x - M.x, dz = player.z - M.z, d = Math.hypot(dx, dz) || 1e-3;
    M.atkX = dx / d; M.atkZ = dz / d; M.yaw = Math.atan2(-M.atkX, -M.atkZ);
  }
  function miniSetAct(act, dur, hitT, variant) {
    const M = MINI; M.act = act; M.actT = 0; M.dur = dur || 0; M.hitT = hitT || 0; M.variant = variant || 0; M.hitDone = false; M.hit2Done = false; M.lungeDone = 0; M.lungeDist = 0; M.speed = 0;
  }
  function miniLungeStep(amount) {
    const M = MINI, u = Math.min(1, M.actT / Math.max(0.05, M.hitT)), want = amount * eOut(u), delta = want - (M.lungeDone || 0);
    M.lungeDone = want;
    if (delta > 0) {
      const d = Math.hypot(player.x - M.x, player.z - M.z);
      if (d > 1.42) { const nx = M.x + M.atkX * delta, nz = M.z + M.atkZ * delta, rr = Math.hypot(nx - CX, nz - CZ); if (rr < 20.6) { M.x = nx; M.z = nz; } }
    }
  }
  function miniStartSlash() { const M = MINI, p2 = M.phase >= 2; miniLockAttackDir(); miniSetAct('slashH', p2 ? 0.55 : 0.64, p2 ? 0.25 : 0.29); M.lungeDist = 0.55; gsfx('saberSwing', 0.55); }
  function miniStartOverhead() { const M = MINI, p2 = M.phase >= 2; miniLockAttackDir(); miniSetAct('slashV', p2 ? 0.82 : 0.92, p2 ? 0.42 : 0.48); M.lungeDist = 0.55; gsfx('saberSwing', 0.55); }
  function miniStartSpin(double) {
    const M = MINI; miniLockAttackDir();
    if (double) { miniSetAct('dblSpin', 1.08, 0.38); M.hit2T = 0.72; M.hit2Done = false; }
    else miniSetAct('spin', 0.95, 0.44);
    gsfx('saberSwing', 0.65);
  }
  function miniStartDashSlash() { const M = MINI; miniLockAttackDir(); miniSetAct('dashSlash', M.phase >= 2 ? 0.5 : 0.58, M.phase >= 2 ? 0.17 : 0.2); M.lungeDist = 3.4; gsfx('whoosh', 0.45); gsfx('saberSwing', 0.52); }
  function miniStartThrustWind() { const M = MINI; miniLockAttackDir(); miniSetAct('thrustWind', 0.56, 0.56); gsfx('powerCharge', 0.32); }
  function miniStartShellBash() { const M = MINI; miniLockAttackDir(); miniSetAct('shellBashWind', 0.58, 0.58); M.guardUp = false; gsfx('shellClang', 0.55); gsfx('saberSwing', 0.42); }
  function miniStartLeapCleave() {
    const M = MINI; miniLockAttackDir(); miniSetAct('leapWind', 0.58, 0.58);
    M.tx = Math.max(CX - 18, Math.min(CX + 18, player.x)); M.tz = Math.max(CZ - 18, Math.min(CZ + 18, player.z));
    gsfx('leap', 0.55); floatNum('LEAPING CLEAVE!', 'info', 50, 34);
  }
  function miniStartFinisher() {
    const M = MINI; miniLockAttackDir(); miniSetAct('finisherWind', 1.05, 1.05);
    M.tx = Math.max(CX - 17.5, Math.min(CX + 17.5, player.x)); M.tz = Math.max(CZ - 17.5, Math.min(CZ + 17.5, player.z));
    M.saberFlare = Math.max(M.saberFlare, 0.9); gsfx('powerCharge', 0.9); gsfx('horn', 0.42); floatNum('FINAL HAND!', 'info', 50, 32);
  }
  function miniStartDodge(side) {
    const M = MINI, dx = player.x - M.x, dz = player.z - M.z, d = Math.hypot(dx, dz) || 1;
    const px = -dz / d * side, pz = dx / d * side; let mx = px * 0.95 - dx / d * 0.35, mz = pz * 0.95 - dz / d * 0.35; const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
    if (Math.hypot(M.x + mx * 2.4 - CX, M.z + mz * 2.4 - CZ) > 19.6) { mx = -mx; mz = -mz; }
    M.guardUp = false; M.dodgeT = M.dodgeDur; M.dodgeDX = mx; M.dodgeDZ = mz; M.dodgeCd = rnd(1.5, 2.6); M.comboLeft = 0;
    M.act = 'dodge'; M.actT = 0; M.dur = M.dodgeDur; M.hitDone = true; M.speed = 0; M.counterT = 0;
    gsfx('whoosh', 0.34);
  }
  function miniStartTaunt() {
    const M = MINI; const ty = Math.atan2(-(player.x - M.x), -(player.z - M.z)); M.yaw = ty;
    miniSetAct('taunt', 1.25, 0.6); M.tauntCd = rnd(9.5, 14.5);
    M.tauntIdx = (M.tauntIdx + 1) % 2;
    const txt = M.tauntIdx === 0 ? '"Your old man still has a few moves, huh?"' : "\"Don't make me call your mother!\"";
    miniSay('THE KOTELTANCOS', txt, M.tauntIdx === 0 ? 'dadTaunt1' : 'dadTaunt2', 2.3);
    gsfx('saberHum', 0.2);
  }
  function miniStrikeSlash(kind, dirX, dirZ) {
    const M = MINI; if (GS.mode !== 'miniFight' || M.state !== 'fight' || GS.miniHold) return;
    let fx = -Math.sin(M.yaw), fz = -Math.cos(M.yaw), range = 3.15, arc = 0.34, dmgF = 0.055, kb = 3.8, heavy = false, blockMul = 0.34, full = false;
    if (kind === 'slashV') { range = 3.4; arc = 0.22; dmgF = 0.085; kb = 4.8; heavy = true; blockMul = 0.32; }
    else if (kind === 'spin') { range = 3.0; full = true; dmgF = 0.058; kb = 4.5; }
    else if (kind === 'dblSpin1' || kind === 'dblSpin2') { range = 3.0; full = true; dmgF = 0.042; kb = 3.3; }
    else if (kind === 'thrust') { fx = dirX; fz = dirZ; range = 3.7; arc = 0.38; dmgF = 0.08; kb = 5.2; heavy = true; blockMul = 0.32; }
    const dx = player.x - M.x, dz = player.z - M.z, dl = Math.hypot(dx, dz) || 1e-3, dot = (dx * fx + dz * fz) / dl;
    if (kind === 'slashV' || kind === 'thrust') {
      const ix = M.x + fx * 2.0, iz = M.z + fz * 2.0;
      spawnDust(ix - CX, iz - CZ, kind === 'slashV' ? 9 : 5, 1.1, 1.05, 0.28, 0.45);
      spawnRing(ix - CX, iz - CZ, 0.25, kind === 'slashV' ? 2.8 : 2.0, 0.34, kind === 'slashV' ? 0x9dff9a : 0xffd9a0, 0.62);
      if (kind === 'slashV') { GS.shake = Math.max(GS.shake, 0.45); gsfx('thud', 0.6); }
    }
    if (dl <= range && (full || dot >= (dl < 1.45 ? -0.35 : arc)) && (player.y || 0) < 2.2) {
      const res = playerHurt(maxHp() * dmgF, { kx: dx / dl, kz: dz / dl, kb: kb, heavy: heavy, blockMul: blockMul, shake: heavy ? 0.95 : 0.55 });
      if (res === 'hit' || res === 'blocked') {
        gsfx(heavy ? 'saberClash' : 'hit', heavy ? 0.8 : 0.65);
        spawnSparks(player.x - CX - fx * 0.3, 1.25, player.z - CZ - fz * 0.3, heavy ? 12 : 7, 0x9dff8a, 5.2, 0.42, 7);
        crowdCheer(0.24, 0.8);
      } else if (res === 'dodged') floatNum('DODGED', 'info', 50, 58);
    }
  }
  function miniAttackTick(dt, d, dirx, dirz) {
    const M = MINI, A = M.act, at = M.actT, p2 = M.phase >= 2;
    const facePlayer = () => { const ty = Math.atan2(-(player.x - M.x), -(player.z - M.z)); M.yaw += angDiff(ty, M.yaw) * Math.min(1, dt * 8); };
    if (A === 'slashH') {
      facePlayer(); miniLungeStep(M.lungeDist || 0.55);
      if (!M.hitDone && at >= M.hitT) { M.hitDone = true; miniStrikeSlash('slashH'); spawnMiniTrail('h', 0, 0.32, 1.0); spawnMiniTrail('h', -0.65, 0.38, 0.86); gsfx('saberSwing', 0.55); }
      if (at >= M.dur) {
        if (M.comboLeft > 0) { M.comboLeft--; if (Math.random() < 0.42) miniStartOverhead(); else miniStartSlash(); }
        else { miniSetAct('idle', 0, 0); M.cd = rnd(p2 ? 0.55 : 0.78, p2 ? 0.95 : 1.24); }
      }
      return;
    }
    if (A === 'dashSlash') {
      M.yaw = Math.atan2(-M.atkX, -M.atkZ); miniLungeStep(M.lungeDist || 3.4);
      if (!M.hitDone && at >= M.hitT) { M.hitDone = true; miniStrikeSlash('slashH'); spawnMiniTrail('h', 0, 0.32, 1.05); spawnMiniTrail('h', -0.6, 0.36, 0.85); gsfx('saberSwing', 0.7); }
      if (at >= M.dur) { miniSetAct('idle', 0, 0); M.cd = rnd(p2 ? 0.6 : 0.85, p2 ? 0.95 : 1.25); }
      return;
    }
    if (A === 'slashV') {
      facePlayer(); miniLungeStep(M.lungeDist || 0.55);
      if (!M.hitDone && at >= M.hitT) { M.hitDone = true; miniStrikeSlash('slashV'); spawnMiniTrail('v', 0, 0.36, 1.05); spawnMiniTrail('v', 0.5, 0.4, 0.85); gsfx('saberSwing', 0.6); }
      if (at >= M.dur) {
        if (M.comboLeft > 0) { M.comboLeft--; miniStartSlash(); }
        else { miniSetAct('idle', 0, 0); M.cd = rnd(p2 ? 0.62 : 0.88, p2 ? 1.02 : 1.32); }
      }
      return;
    }
    if (A === 'spin' || A === 'dblSpin') {
      const double = A === 'dblSpin'; M.yaw = Math.atan2(-M.atkX, -M.atkZ);
      if (!M.hitDone && at >= M.hitT) { M.hitDone = true; miniStrikeSlash(double ? 'dblSpin1' : 'spin'); spawnMiniTrail('spin', 0, 0.42, 1.1); spawnMiniTrail('spin', 1.5, 0.45, 0.95); gsfx('saberSwing', 0.65); }
      if (double && !M.hit2Done && at >= (M.hit2T || 0.72)) { M.hit2Done = true; miniStrikeSlash('dblSpin2'); spawnMiniTrail('spin', 0, 0.42, 1.15); spawnMiniTrail('spin', 1.6, 0.46, 0.98); gsfx('saberSwing', 0.65); }
      if (at >= M.dur) { miniSetAct('idle', 0, 0); M.cd = rnd(p2 ? 0.58 : 0.82, p2 ? 0.95 : 1.22); }
      return;
    }
    if (A === 'thrustWind') {
      if (at < 0.24) { miniLockAttackDir(); }
      teleArrowSet(true, M.x, M.z, M.atkX, M.atkZ, 12, 0.3 + 0.2 * Math.sin(GS.t * 16));
      if (at >= M.dur) {
        teleArrowSet(false); miniSetAct('thrust', 0.42, 0.11); M.lungeDist = 4.4; M.lungeDone = 0; gsfx('saberSwing', 0.8); spawnMiniTrail('v', 0, 0.3, 0.9);
      }
      return;
    }
    if (A === 'thrust') {
      M.yaw = Math.atan2(-M.atkX, -M.atkZ); miniLungeStep(M.lungeDist || 4.4);
      if (!M.hitDone && at >= M.hitT) { M.hitDone = true; miniStrikeSlash('thrust', M.atkX, M.atkZ); spawnMiniTrail('v', 0.4, 0.34, 0.95); gsfx('saberSwing', 0.6); }
      if (at >= M.dur) { miniSetAct('idle', 0, 0); M.cd = rnd(p2 ? 0.68 : 0.88, p2 ? 1.0 : 1.3); }
      return;
    }
    if (A === 'shellBashWind') {
      M.yaw = Math.atan2(-M.atkX, -M.atkZ);
      teleArrowSet(true, M.x, M.z, M.atkX, M.atkZ, 13, 0.35 + 0.2 * Math.sin(GS.t * 16));
      if (at >= M.dur) {
        M.act = 'shellBashCharge'; M.actT = 0; M.hitT = 0.04; M.dur = 0.8; M.hitDone = false; M.lungeDone = 0;
        gsfx('whoosh', 0.5); gsfx('saberSwing', 0.4);
      }
      return;
    }
    if (A === 'shellBashCharge') {
      M.yaw = Math.atan2(-M.atkX, -M.atkZ);
      teleArrowSet(true, M.x, M.z, M.atkX, M.atkZ, 13, 0.42);
      const spn = 14.2; M.x += M.atkX * spn * dt; M.z += M.atkZ * spn * dt;
      const rr = Math.hypot(M.x - CX, M.z - CZ), lim = 20.5;
      let stop = false;
      if (rr > lim) { M.x = CX + (M.x - CX) * lim / rr; M.z = CZ + (M.z - CZ) * lim / rr; stop = true; }
      if (!M.hitDone && Math.hypot(player.x - M.x, player.z - M.z) < 2.15 && (player.y || 0) < 2.2) {
        M.hitDone = true;
        const res = playerHurt(maxHp() * 0.07, { kx: M.atkX, kz: M.atkZ, kb: 7.5, heavy: true, blockMul: 0.3, shake: 1.0 });
        if (res === 'hit' || res === 'blocked') { gsfx('shellClang', 0.85); gsfx('hitHeavy', 0.7); spawnSparks(player.x - CX, 1.3, player.z - CZ, 14, 0xffe2a0, 6, 0.45, 7); crowdCheer(0.35, 0.9); }
        else if (res === 'dodged') floatNum('DODGED', 'info', 50, 58);
      }
      if (stop || at >= M.dur || (M.hitDone && at >= 0.2)) { teleArrowSet(false); M.act = 'shellBashRecover'; M.actT = 0; M.dur = 0.55; M.hitT = 0; M.speed = 0; }
      return;
    }
    if (A === 'shellBashRecover') {
      if (at >= M.dur) { miniSetAct('idle', 0, 0); M.cd = rnd(p2 ? 0.7 : 0.85, p2 ? 1.0 : 1.2); }
      return;
    }
    if (A === 'leapWind') {
      const ty = Math.atan2(-(M.tx - M.x), -(M.tz - M.z)); M.yaw += angDiff(ty, M.yaw) * Math.min(1, dt * 8);
      teleRingSet(true, M.tx, M.tz, 3.2, 0.42 + 0.3 * Math.sin(GS.t * 15));
      if (at >= M.dur) {
        teleRingSet(false); M.sx = M.x; M.sz = M.z; M.act = 'leapAir'; M.actT = 0; M.hitDone = false; M.dur = 0.55; M.hitT = 0.55;
        gsfx('leap', 0.85); spawnDust(M.x - CX, M.z - CZ, 8, 1.2, 1.1, 0.25, 0.5);
      }
      return;
    }
    if (A === 'leapAir') {
      const u = Math.min(1, at / Math.max(0.05, M.dur || 0.55)), e = sm(u);
      M.x = lerp(M.sx, M.tx, e); M.z = lerp(M.sz, M.tz, e); M.y = 4 * 2.4 * u * (1 - u);
      if (u >= 1) {
        M.x = M.tx; M.z = M.tz; M.y = 0; M.act = 'leapLand'; M.actT = 0; M.dur = 0.72; M.hitT = 0.08; M.hitDone = false;
        GS.shake = Math.max(GS.shake, 1.25); gsfx('slamHeavy', 0.8); gsfx('saberSwing', 0.7);
        spawnDust(M.x - CX, M.z - CZ, 16, 2.0, 1.55, 0.3, 0.7); spawnDebris(M.x - CX, 0.3, M.z - CZ, 8, 0x9a8468, 4.8, 1.05);
        spawnRing(M.x - CX, M.z - CZ, 0.5, 4.0, 0.55, 0x9dff9a, 0.9); spawnRing(M.x - CX, M.z - CZ, 0.3, 2.2, 0.42, 0xffffff, 0.72);
        spawnMiniTrail('spin', 0, 0.35, 1.6);
        if (Math.hypot(player.x - M.x, player.z - M.z) < 3.3 && (player.y || 0) < 2.2) {
          const kx = (player.x - M.x) / (Math.hypot(player.x - M.x, player.z - M.z) || 1), kz = (player.z - M.z) / (Math.hypot(player.x - M.x, player.z - M.z) || 1);
          const res = playerHurt(maxHp() * 0.072, { kx: kx, kz: kz, kb: 5.8, heavy: true, blockMul: 0.32, shake: 1.05 });
          if (res === 'hit' || res === 'blocked') floatNum('LEAP CLEAVE!', 'crit', 50, 38); else if (res === 'dodged') floatNum('DODGED', 'info', 50, 58);
        }
        M.cd = rnd(p2 ? 0.75 : 0.92, p2 ? 1.08 : 1.35);
      }
      return;
    }
    if (A === 'leapLand') { if (at >= M.dur) { miniSetAct('idle', 0, 0); M.cd = Math.max(M.cd, 0.35); } return; }
    if (A === 'finisherWind') {
      const ty = Math.atan2(-(M.tx - M.x), -(M.tz - M.z)); M.yaw += angDiff(ty, M.yaw) * Math.min(1, dt * 8);
      teleRingSet(true, M.tx, M.tz, 4.15, 0.46 + 0.3 * Math.sin(GS.t * 15));
      if (at >= M.dur) { M.sx = M.x; M.sz = M.z; M.act = 'finisherAir'; M.actT = 0; M.dur = 0.34; M.hitT = 0.34; M.hitDone = false; gsfx('leap', 0.75); gsfx('saberSwing', 0.8); }
      return;
    }
    if (A === 'finisherAir') {
      const u = Math.min(1, at / Math.max(0.05, M.dur || 0.34)), e = sm(u);
      M.x = lerp(M.sx, M.tx, e); M.z = lerp(M.sz, M.tz, e); M.y = 4 * 2.7 * u * (1 - u);
      teleRingSet(true, M.tx, M.tz, 4.15, 0.75 + 0.25 * Math.sin(GS.t * 24));
      if (u >= 1) {
        M.x = M.tx; M.z = M.tz; M.y = 0; teleRingSet(false); M.act = 'finisherRec'; M.actT = 0; M.dur = 0.95; M.hitT = 0.06; M.hitDone = false;
        GS.shake = Math.max(GS.shake, 2.0); gsfx('slamHeavy', 1.0); gsfx('forceBurst', 0.75);
        spawnRing(M.x - CX, M.z - CZ, 0.5, 4.2, 0.6, 0x9dff9a, 0.95); spawnRing(M.x - CX, M.z - CZ, 0.4, 7.2, 0.9, 0xffe2a0, 0.8);
        spawnDust(M.x - CX, M.z - CZ, 20, 2.4, 1.75, 0.32, 0.9); spawnDebris(M.x - CX, 0.3, M.z - CZ, 14, 0x9a8468, 6.2, 1.2); spawnSparks(M.x - CX, 0.8, M.z - CZ, 22, 0x9dff8a, 7.8, 0.55, 7);
        try { flashFx('radial-gradient(ellipse at 50% 52%,rgba(230,255,230,.9) 0%,rgba(120,255,140,.35) 40%,rgba(0,0,0,0) 78%)', 380, 0.65); } catch (e) { }
        if (Math.hypot(player.x - M.x, player.z - M.z) < 4.05 && (player.y || 0) < 2.2) {
          const kx = (player.x - M.x) / (Math.hypot(player.x - M.x, player.z - M.z) || 1), kz = (player.z - M.z) / (Math.hypot(player.x - M.x, player.z - M.z) || 1);
          const res = playerHurt(maxHp() * 0.105, { kx: kx, kz: kz, kb: 6.6, heavy: true, blockMul: 0.3, shake: 1.4 });
          if (res === 'hit' || res === 'blocked') floatNum('FINAL HAND!', 'crit', 50, 38); else if (res === 'dodged') floatNum('DODGED', 'info', 50, 58);
        }
        M.finCd = rnd(11.5, 15.5); M.cd = rnd(1.0, 1.3);
      }
      return;
    }
    if (A === 'finisherRec') { if (at >= M.dur) { miniSetAct('idle', 0, 0); M.cd = Math.max(M.cd, 0.4); } return; }
    if (A === 'taunt') { facePlayer(); if (at >= M.dur) { miniSetAct('idle', 0, 0); M.cd = Math.max(M.cd, 0.35); } return; }
  }

  function startMiniRopeMove() {
    const M = MINI, rope = AR.ropes && AR.ropes.B; if (!rope || M.state !== 'fight' || M.phase < 2) return false;
    M.guardUp = false; M.comboLeft = 0; M.hitDone = true; M.speed = 0; M.cd = 0.7; M.staggerT = 0; M.dodgeT = 0; M.ropeLandHit = false; M.ropeStage = 'prep'; M.ropeT = 0; M.act = 'ropePrep'; M.actT = 0; M.ropeGX = M.x; M.ropeGZ = M.z;
    const pA = ropeLocalAt(rope, 0.14), pB = ropeLocalAt(rope, 0.86);
    const dA = Math.hypot(player.x - (CX + pA.x), player.z - (CZ + pA.z)), dB = Math.hypot(player.x - (CX + pB.x), player.z - (CZ + pB.z));
    if (dA >= dB) { M.ropeStartU = 0.14; M.ropeEndU = 0.86; M.ropeDir = 1; } else { M.ropeStartU = 0.86; M.ropeEndU = 0.14; M.ropeDir = -1; }
    const q0 = ropeLocalAt(rope, M.ropeStartU), q1 = ropeLocalAt(rope, M.ropeEndU);
    const dx = q1.x - q0.x, dz = q1.z - q0.z, l = Math.hypot(dx, dz) || 1; M.laneDX = dx / l; M.laneDZ = dz / l; M.ropeLen = l;
    M.ropeTX = Math.max(CX - 15.5, Math.min(CX + 15.5, player.x)); M.ropeTZ = Math.max(CZ - 15.5, Math.min(CZ + 15.5, player.z));
    ropeGlowSet('B', 0.95); gsfx('ropeTwang', 0.9); gsfx('saberSwing', 0.45); GS.shake = Math.max(GS.shake, 0.25);
    floatNum('ROPE DANCER!', 'info', 50, 30); try { banner('ROPE DANCER', 'LEAVE THE GLOWING RING', 1300); } catch (e) { }
    return true;
  }
  function impactMiniRopeLand() {
    const M = MINI, tx = M.ropeTX, tz = M.ropeTZ, lx = tx - CX, lz = tz - CZ;
    GS.shake = Math.max(GS.shake, 2.1); GS.excite = Math.min(1.25, GS.excite + 0.35); crowdCheer(0.85, 1.6);
    gsfx('forceBurst', 1.0); gsfx('slamHeavy', 0.95); gsfx('saberClash', 0.7);
    try { flashFx('radial-gradient(ellipse at 50% 52%,rgba(226,255,226,.95) 0%,rgba(110,255,130,.42) 38%,rgba(0,0,0,0) 76%)', 420, 0.8); } catch (e) { }
    spawnRing(lx, lz, 0.6, 4.5, 0.55, 0x7dff86, 0.95); spawnRing(lx, lz, 0.4, 8.5, 0.8, 0x9dff9a, 0.85); spawnRing(lx, lz, 0.3, 6.0, 0.65, 0xffffff, 0.7);
    spawnDust(lx, lz, 22, 2.5, 1.8, 0.35, 0.9); spawnDebris(lx, 0.3, lz, 12, 0x9a8468, 5.8, 1.15); spawnSparks(lx, 0.7, lz, 22, 0x9dff8a, 8.0, 0.6, 7);
    spawnMiniTrail('rope', 0, 0.55, 2.3);
    if (!M.ropeLandHit) {
      M.ropeLandHit = true;
      const dx = player.x - tx, dz = player.z - tz, d = Math.hypot(dx, dz) || 1e-3;
      if (d < 4.65 && (player.y || 0) < 2.2) {
        const res = playerHurt(maxHp() * 0.095, { kx: dx / d, kz: dz / d, kb: 6.8, heavy: true, blockMul: 0.35, shake: 1.35 });
        if (res === 'hit' || res === 'blocked') floatNum('ROPE SHOCKWAVE!', 'crit', 50, 40);
        else if (res === 'dodged') floatNum('DODGED', 'info', 50, 58);
      } else floatNum('DODGED', 'info', 50, 58);
    }
  }
  function miniRopeTick(dt) {
    const M = MINI, rope = AR.ropes && AR.ropes.B; if (!rope || !M.ropeStage) return;
    M.ropeT += dt; M.actT += dt; const st = M.ropeStage, T = M.ropeT;
    const start = ropeLocalAt(rope, M.ropeStartU), end = ropeLocalAt(rope, M.ropeEndU);
    const swX = CX + start.x, swZ = CZ + start.z, ldx = end.x - start.x, ldz = end.z - start.z, ll = Math.hypot(ldx, ldz) || 1;
    const laneLen = Math.min(18, M.ropeLen * 0.62);
    if (st === 'prep') {
      M.saberTarget = 1; M.saberFlare = Math.max(M.saberFlare, 0.45);
      const u = Math.min(1, T / 0.55), e = sm(u), rx = swX, rz = swZ, ry = start.y + 0.06;
      M.x = lerp(M.ropeGX, rx, e); M.z = lerp(M.ropeGZ, rz, e); M.y = lerp(0, ry, e) + 4 * 1.2 * u * (1 - u);
      M.yaw = Math.atan2(-ldx / ll, -ldz / ll); M.act = 'ropePrep';
      teleArrowSet(true, swX, swZ, M.laneDX, M.laneDZ, laneLen, 0.34 + 0.16 * Math.sin(GS.t * 14));
      teleRingSet(true, M.ropeTX, M.ropeTZ, 4.45, 0.42 + 0.3 * Math.sin(GS.t * 13));
      ropeGlowSet('B', 0.75 + 0.25 * Math.sin(GS.t * 17));
      if (T >= 0.85) { M.ropeStage = 'slide'; M.ropeT = 0; M.act = 'ropeSlide'; M.actT = 0; gsfx('ropeZip', 0.85); M._emitT = 0; }
    } else if (st === 'slide') {
      M.saberTarget = 1; M.saberFlare = Math.max(M.saberFlare, 0.5);
      const u = lerp(M.ropeStartU, M.ropeEndU, sm(Math.min(1, T / 0.95))), q = ropeLocalAt(rope, u);
      M.x = CX + q.x; M.z = CZ + q.z; M.y = q.y + 0.06; M.yaw = Math.atan2(-M.laneDX, -M.laneDZ);
      ropeDeform('B', u, 0.3 + 0.09 * Math.sin(GS.t * 22), 0.14); ropeGlowSet('B', 0.72 + 0.28 * Math.sin(GS.t * 18));
      teleArrowSet(true, swX, swZ, M.laneDX, M.laneDZ, laneLen, 0.42 + 0.18 * Math.sin(GS.t * 15));
      teleRingSet(true, M.ropeTX, M.ropeTZ, 4.45, 0.5 + 0.3 * Math.sin(GS.t * 14));
      M._emitT += dt;
      if (M._emitT > 0.07) { M._emitT = 0; spawnSparks(q.x + rnd(-0.2, 0.2), q.y + rnd(0, 0.3), q.z + rnd(-0.2, 0.2), 1, 0x9dff9a, 1.2, 0.25, -0.4); }
      if (T >= 0.95) { M.ropeStage = 'leap'; M.ropeT = 0; M.act = 'ropeLeap'; M.actT = 0; M.ropeGX = M.x; M.ropeGZ = M.z; M._ropeExitY = end.y + 0.06; gsfx('leap', 0.8); gsfx('saberSwing', 0.7); spawnMiniTrail('spin', 0, 0.4, 1.5); }
    } else if (st === 'leap') {
      const u = Math.min(1, T / 0.5), e = sm(u), sx = M.ropeGX, sz = M.ropeGZ, sy = M._ropeExitY == null ? end.y + 0.06 : M._ropeExitY;
      M.x = lerp(sx, M.ropeTX, e); M.z = lerp(sz, M.ropeTZ, e); M.y = (1 - u) * sy + 4 * 1.25 * u * (1 - u);
      M.yaw = u > 0.35 ? Math.atan2(-(player.x - M.x), -(player.z - M.z)) : Math.atan2(-M.laneDX, -M.laneDZ);
      M.act = 'ropeLeap';
      teleArrowSet(true, swX, swZ, M.laneDX, M.laneDZ, laneLen, 0.24);
      teleRingSet(true, M.ropeTX, M.ropeTZ, 4.45, 0.75 + 0.25 * Math.sin(GS.t * 24));
      ropeDeform('B', 0, 0, 0.16); ropeGlowSet('B', 0.45 + 0.2 * Math.sin(GS.t * 20));
      if (u >= 1) { M.x = M.ropeTX; M.z = M.ropeTZ; M.y = 0; M.ropeStage = 'land'; M.ropeT = 0; M.act = 'ropeLand'; M.actT = 0; impactMiniRopeLand(); }
    } else {
      M.act = 'ropeLand'; teleArrowSet(false); teleRingSet(false);
      ropeDeform('B', 0, 0, 0.16); ropeGlowSet('B', Math.max(0, 0.5 - T * 1.6)); M.y = 0;
      if (T >= 0.9) {
        M.ropeStage = ''; M.ropeT = 0; M.act = 'idle'; M.actT = 0; M.dur = 0; M.hitDone = false; M.cd = 0.6;
        M.ropeCd = rnd(MINI_ROPE_CD2 * 0.85, MINI_ROPE_CD2 * 1.15); M.guard = Math.min(M.guardMax, M.guard + 1); ropeGlowSet('B', 0);
      }
    }
  }
  function hudMiniBoss() {
    const M = MINI; let aliveN = 0; for (let i = 0; i < TURTLES.length; i++) if (TURTLES[i].active && TURTLES[i].alive) aliveN++;
    const p2 = M.phase >= 2;
    hudSetBoss('THE KOTELTANCOS', 'YOUR DAD · ROPE DANCER', Math.max(0, M.hp / Math.max(1, M.maxHp)), {
      round: 'ROUND ' + ROUNDS.length + ' / ' + ROUNDS.length, arrow: 'MINIBOSS', phase: 'PHASE ' + Math.min(2, Math.max(1, M.phase)) + ' / 2', phaseHot: p2, bull: false,
      axe: 'TURTLES ×' + aliveN + ' · SHELL ' + Math.max(0, Math.ceil(M.guard)) + '/' + Math.round(M.guardMax),
      axeHot: !!(M.guardUp || M.guardBroken),
      foe: M.staggerT > 0 ? 'STAGGERED' : (M.guardUp ? 'SHELL GUARD' : (M.ropeStage ? 'ROPE DANCER!' : (M.act === 'finisherWind' || M.act === 'finisherAir' ? 'FINAL HAND!' : ''))),
      foeHot: !!(M.guardUp || M.staggerT > 0 || M.ropeStage)
    });
  }
  function miniFightTick(dt) {
    const M = MINI; if (GS.mode !== 'miniFight') return;
    if (M.state === 'phaseShift') { miniShiftTick(dt); return; }
    if (M.state === 'dead') { miniDeathTick(dt); return; }
    GS.roundFightT += dt; const t = GS.roundFightT;
    M.actT += dt; M.flashT = Math.max(0, M.flashT - dt); M.flinchT = Math.max(0, M.flinchT - dt); M.invuln = Math.max(0, M.invuln - dt);
    if (M.saberFlare > 0) { const fb = M.phase >= 2 ? 0.28 : 0; M.saberFlare = Math.max(fb, M.saberFlare - dt * 0.45); }
    if (M.sayT > 0) { M.sayT -= dt; if (M.sayT <= 0 && M._sayOn && !M.ropeStage) { M._sayOn = false; try { cap(''); } catch (e) { } } }
    if (!M.root || !M.root.visible) { if (M.root) M.root.visible = true; }
    if (GS.miniHold) { miniFightPose(dt); miniSaberTick(dt); miniTrailsTick(dt); return; }
    if (t > 0.72 && !M._countDone) { M._countDone = true; countShow(''); }
    if (!GS.pickupsSpawned && t >= (GS.miniDropAt || 2.2)) { GS.pickupsSpawned = true; spawnPickups(GS.miniDropTypes || ['bat', 'katana']); banner('WEAPONS DROPPED', 'SHARP BLADES CAUSE BLEEDING · BREAK HIS SHELL GUARD', 1400); floatNum('WEAPONS DROPPED!', 'info', 50, 30); }
    if (!GS.warnedDrop && t >= (GS.miniDropAt || 2.2) - 0.8 && t < (GS.miniDropAt || 2.2)) { GS.warnedDrop = true; floatNum('WEAPONS IN 0.8s...', 'info', 50, 32); }
    pickupsTick(dt); tickBleed(dt); if (GS.mode !== 'miniFight') return;
    miniTickBleed(dt); if (GS.mode !== 'miniFight' || M.state !== 'fight') { miniFightPose(dt); miniSaberTick(dt); miniTrailsTick(dt); return; }
    M.cd = Math.max(0, M.cd - dt); M.dodgeCd = Math.max(0, M.dodgeCd - dt); M.guardCd = Math.max(0, M.guardCd - dt); M.ropeCd = Math.max(0, M.ropeCd - dt); M.finCd = Math.max(0, M.finCd - dt); M.tauntCd = Math.max(0, M.tauntCd - dt);
    if (M.guardUp && !M.ropeStage) { M.guardT -= dt; if (M.guardT <= 0) { M.guardUp = false; if (M.act === 'guard') { M.act = 'idle'; M.actT = 0; } } }
    if (M.guardRegenDelay > 0) M.guardRegenDelay -= dt; else if (M.guard < M.guardMax) { M.guard = Math.min(M.guardMax, M.guard + (M.guardRate || 0.5) * dt); if (M.guard >= M.guardMax * 0.75) M.guardBroken = false; }
    const F = (typeof FIGHT !== 'undefined') ? FIGHT : null;
    if (F && F.atk && F.atk.on && F.atk.ac !== M.reactAc) {
      M.reactAc = F.atk.ac;
      const pdx = player.x - M.x, pdz = player.z - M.z, pd = Math.hypot(pdx, pdz) || 1e-3;
      if (pd < 4.3 && M.staggerT <= 0 && !M.ropeStage && M.act !== 'dodge' && !isMiniAttackAct(M.act)) {
        if (!M.guardUp && M.guardCd <= 0 && M.guard > 0.6 && !M.guardBroken && Math.random() < (M.phase >= 2 ? 0.5 : 0.44)) {
          M.guardUp = true; M.guardT = rnd(0.85, 1.35); M.guardCd = rnd(2.2, 3.4); M.act = 'guard'; M.actT = 0; M.dur = M.guardT; gsfx('whoosh', 0.22);
        } else if (M.dodgeCd <= 0 && Math.random() < (M.phase >= 2 ? 0.3 : 0.25)) miniStartDodge(Math.random() < 0.5 ? 1 : -1);
      }
    }
    if (M.ropeStage) {
      miniRopeTick(dt); turtleTick(dt); if (GS.mode !== 'miniFight') return;
      M.speed = 0; miniFightPose(dt); miniSaberTick(dt); miniTrailsTick(dt);
      hudSetPlayer(); hudMiniBoss(); return;
    }
    const dx = player.x - M.x, dz = player.z - M.z, dl = Math.hypot(dx, dz) || 1e-3, dirx = dx / dl, dirz = dz / dl;
    let moveX = 0, moveZ = 0, spd = 0;
    if (M.staggerT > 0) {
      M.staggerT -= dt; if (M.act !== 'stagger') { M.act = 'stagger'; M.actT = 0; M.dur = M.staggerT; }
      M.speed = 0;
      if (M.staggerT <= 0) { M.act = 'idle'; M.actT = 0; M.dur = 0; M.cd = Math.max(M.cd, 0.42); }
    } else if (M.dodgeT > 0) {
      M.dodgeT -= dt; const k = Math.max(0, M.dodgeT / Math.max(0.05, M.dodgeDur)); moveX = M.dodgeDX; moveZ = M.dodgeDZ; spd = 9.2 * k + 2.0;
      M.yaw += angDiff(Math.atan2(-dirx, -dirz), M.yaw) * Math.min(1, dt * 6);
      if (M.dodgeT <= 0) { const counter = Math.random() < (M.phase >= 2 ? 0.42 : 0.3); if (counter && dl < 3.5) { miniStartSlash(); M.comboLeft = M.phase >= 2 ? 1 : 0; } else { M.act = 'idle'; M.actT = 0; M.cd = Math.max(M.cd, 0.2); } }
    } else if (M.guardUp && M.act === 'guard') {
      M.yaw += angDiff(Math.atan2(-dirx, -dirz), M.yaw) * Math.min(1, dt * 7);
      if (dl < 2.6) { moveX = -dirx; moveZ = -dirz; spd = 1.15; }
      M.speed = spd;
    } else if (isMiniAttackAct(M.act)) {
      miniAttackTick(dt, dl, dirx, dirz);
    } else {
      M.act = 'idle'; M.actT = 0; M.speed = 0;
      const p2 = M.phase >= 2;
      if (M.counterT > 0) { M.counterT -= dt; if (M.counterT <= 0 && dl < 3.4) miniStartSlash(); }
      if (p2 && M.ropeCd <= 0 && M.cd <= 0.5) { startMiniRopeMove(); }
      else if (p2 && M.finCd <= 0 && M.cd <= 0.5 && dl < 11) { miniStartFinisher(); }
      else if (M.tauntCd <= 0 && dl > 4.6 && M.cd <= 0.4) { miniStartTaunt(); }
      else if (dl < 3.15 && M.cd <= 0) {
        const r = Math.random();
        if (p2) {
          if (r < 0.28) miniStartSpin(true);
          else if (r < 0.5) { miniStartOverhead(); M.comboLeft = Math.random() < 0.35 ? 1 : 0; }
          else if (r < 0.76) { miniStartSlash(); M.comboLeft = Math.random() < 0.5 ? 1 : (Math.random() < 0.25 ? 2 : 0); }
          else if (r < 0.88) miniStartLeapCleave();
          else miniStartThrustWind();
        } else {
          if (r < 0.38) { miniStartSlash(); M.comboLeft = Math.random() < 0.42 ? 1 : 0; }
          else if (r < 0.62) miniStartOverhead();
          else if (r < 0.85) miniStartSpin(false);
          else miniStartThrustWind();
        }
      } else if (M.cd <= 0 && dl >= 2.6 && dl < 8.0 && Math.random() < dt * (p2 ? 2.4 : 1.5)) {
        const r = Math.random();
        if (p2) { if (r < 0.32) miniStartShellBash(); else if (r < 0.58) miniStartLeapCleave(); else if (r < 0.78) miniStartThrustWind(); else miniStartDashSlash(); }
        else { if (r < 0.55) miniStartThrustWind(); else miniStartShellBash(); }
      } else {
        const hold = 2.35, strafeS = Math.sin(GS.t * 0.8) > 0 ? 1 : -1;
        if (dl > hold + 0.65) { moveX = dirx; moveZ = dirz; spd = p2 ? 2.95 : 2.55; }
        else if (dl < hold - 0.7) { moveX = -dirx - dirz * strafeS * 0.55; moveZ = -dirz + dirx * strafeS * 0.55; spd = (p2 ? 2.4 : 2.0) * 0.8; }
        else { moveX = -dirz * strafeS + dirx * (dl - hold) * 0.3; moveZ = dirx * strafeS + dirz * (dl - hold) * 0.3; spd = (p2 ? 2.4 : 2.0) * 0.62; }
        const ml = Math.hypot(moveX, moveZ) || 1; moveX /= ml; moveZ /= ml;
        M.yaw += angDiff(Math.atan2(-dirx, -dirz), M.yaw) * Math.min(1, dt * 7);
      }
    }
    if (spd > 0 && (moveX || moveZ)) {
      const nx = M.x + moveX * spd * dt, nz = M.z + moveZ * spd * dt, rr = Math.hypot(nx - CX, nz - CZ), lim = 20.5;
      if (rr > lim) { M.x = CX + (nx - CX) * lim / rr; M.z = CZ + (nz - CZ) * lim / rr; } else { M.x = nx; M.z = nz; }
      const sx = M.x - player.x, sz = M.z - player.z, sd = Math.hypot(sx, sz);
      if (sd < 1.35 && sd > 1e-3) { M.x += sx / sd * (1.35 - sd) * 0.85; M.z += sz / sd * (1.35 - sd) * 0.85; }
    }
    { const sx = M.x - player.x, sz = M.z - player.z, sd = Math.hypot(sx, sz); if (sd < 1.3 && sd > 1e-3) { M.x += sx / sd * (1.3 - sd); M.z += sz / sd * (1.3 - sd); } }
    M.speed = spd; M.walkPh += dt * (2.0 + spd * 3.1);
    turtleTick(dt); if (GS.mode !== 'miniFight') return;
    miniFightPose(dt); miniSaberTick(dt); miniTrailsTick(dt);
    hudSetPlayer(); hudMiniBoss();
  }

  /* ---------- round 9 entry: cleanup helper, entrance cutscene, combat start, debug phase-2 / cleanup ---------- */
  function miniClearCommon() {
    const M = MINI;
    clearPickups(); cancelThrownAxes(); cancelAirBolts(); clearBleed(); clearBlur(); countShow(''); showCard('', '', '', '', false); clearFloats();
    despawnOpponent(); bullReset(); resetCaches(); resetBreakables(); resetSharkDog(); resetChampionState();
    if (GR.root) GR.root.visible = false; if (AR.champShadow) AR.champShadow.visible = false; if (BR.root) BR.root.visible = false;
    miniCleanupAll(true);
    GS._hpKey = ''; GS._hpAnchor = null; GS.defeatPending = false; GS.defeatShown = false; GS.bossHold = false; GS.bossCutKind = ''; GS.phase = 0; GS.round = ROUNDS.length; GS.lockMove = false; GS.miniHold = false;
    try { if (typeof resetSelf === 'function') resetSelf(); } catch (e) { if (FIGHT) { FIGHT.hp = maxHp(); FIGHT.wpn = ''; FIGHT.dead = false; FIGHT.downed = false; } }
    player.x = CX; player.z = CZ + SPAWN_PZ; player.y = 0; player.vx = 0; player.vz = 0; player.vy = 0; player.yaw = 0; player.pitch = -0.025; player.onGround = true; yVis = 0;
    try { if (typeof MOVE !== 'undefined' && MOVE) { MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.invuln = 0; MOVE.blocking = false; MOVE.stunT = 0; MOVE.guardBreak = 0; } } catch (e) { }
    try { UI.defeat.classList.remove('on'); UI.victory.classList.remove('on'); UI.vicHint.classList.remove('on'); UI.bleed.classList.remove('on'); } catch (e) { }
    try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = true; } catch (e) { }
    if (AR.lights && AR.lights.mini) AR.lights.mini.intensity = 0;
    rootOn(true); fadeTo(0, 0); clearBlur();
    if (M.root) M.root.visible = false;
  }
  function startMiniIntro() {
    if (antivirusActive()) return false;
    try { ensureArena(); } catch (e) { }
    miniClearCommon();
    const M = MINI;
    M.phase = 0; M.state = 'intro'; M.hp = M.maxHp = MINI_P1_HP; M.act = 'intro'; M.actT = 0; M.dur = 0; M.hitT = 0; M.hitDone = false; M.bleedT = 0; M.bleedAcc = 0;
    M.guardMax = 4; M.guard = 4; M.guardUp = false; M.guardBroken = false; M.guardRegenDelay = 0; M.guardCd = 1.1; M.guardRate = 0.55; M.staggerT = 0; M.dodgeT = 0; M.ropeStage = ''; M.ropeCd = 0; M.finCd = 0; M.tauntCd = 6;
    M.sayT = 0; M._sayOn = false; M._countDone = false; M.saberTarget = 0; M.saberIgn = 0; M.saberFlare = 0; M.invuln = 99; M.y = 0; M.speed = 0; M.walkPh = 0; M.deadT = 0; M.deathDone = false; M.phase2Just = false;
    GS.mode = 'miniIntro'; GS.modeT = 0; GS.t = 0; GS.cutT = 0; GS.cf = 0; GS.lockMove = true; GS.round = ROUNDS.length; GS.phase = 0; GS.miniHold = false; GS.bossHold = false;
    rootOn(true); setCine(true); letterbox(true); showSkip(true); cap(''); hudHideAll(); clearFloats(); showCard('', '', '', '', false); countShow(''); fadeTo(1, 0);
    try { UI.bleed.classList.remove('on'); if (typeof viewG !== 'undefined' && viewG) viewG.visible = false; } catch (e) { }
    setGate('N', 0); setGate('S', 0); setGate('E', 0); setGate('W', 0);
    gaMusicStart('intro'); gaCrowdStart(); gaCrowdSet(0.22); crowdCheer(0.35, 1.4);
    if (M.saber) { M.saber.root.visible = false; M.saber.blade.visible = false; }
    if (M.shield) M.shield.visible = true;
    if (AR.ropes) { ropeDeform('A', 0, 0, 0.16); ropeGlowSet('A', 0); ropeDeform('B', 0, 0, 0.16); ropeGlowSet('B', 0); }
    const rp = (AR.ropes && AR.ropes.A) ? ropeLocalAt(AR.ropes.A, 0.02) : { x: 19.9, y: 6.75, z: -13.48 };
    M.x = CX + rp.x; M.z = CZ + rp.z; M.y = rp.y + 0.06; M.yaw = Math.PI / 2;
    if (M.root) { M.root.visible = true; M.root.position.set(M.x - CX, M.y, M.z - CZ); M.root.rotation.set(0, M.yaw, 0, 'YXZ'); }
    if (M.shadow) M.shadow.visible = false;
    miniIntroPose(0);
    return true;
  }
  function finishMiniIntro() {
    if (GS.mode !== 'miniIntro') return;
    try { showCard('', '', '', '', false); } catch (e) { }
    try { cap(''); countShow(''); letterbox(false); showSkip(false); fadeTo(0, 0); } catch (e) { }
    if (MINI.sayT > 0) { MINI.sayT = 0; MINI._sayOn = false; }
    startMiniCombat(1, { fromIntro: true });
  }
  function miniIntroTick(dt) {
    GS.t += dt; lockKeys(); const T = GS.t, M = MINI, I = MINI_INTRO, rope = AR.ropes && AR.ropes.A, landingX = CX, landingZ = CZ - 8.8;
    try { UI.fade.style.transition = 'none'; UI.fade.style.background = '#000'; UI.fade.style.opacity = String(1 - sm(clamp01(T / 0.85))); } catch (e) { }
    if (!M.root) return;
    M.root.visible = true; M.invuln = 99;
    if (T < I.SLIDE0) {
      const q = rope ? ropeLocalAt(rope, 0.02) : { x: 19.9, y: 6.75, z: -13.48 };
      M.x = CX + q.x; M.z = CZ + q.z; M.y = q.y + 0.06; M.yaw = Math.PI / 2;
      if (rope) { ropeDeform('A', 0.04, 0.08 + 0.05 * Math.sin(T * 3.2), 0.2); ropeGlowSet('A', 0.18 + 0.1 * Math.sin(T * 4)); }
      setCineCam(8.6, 3.35, -4.4, 5.0, 5.5, -13.48, 0.01, 44);
      if (GS.cf < 1 && T >= 0.35) { GS.cf = 1; gsfx('ropeTwang', 0.55); }
      if (GS.cf < 2 && T >= 0.95) { GS.cf = 2; cap('', 'HIGH ABOVE THE SANDS, THE TIGHTROPE TREMBLES...'); }
    } else if (T < I.SLIDE1) {
      const e = sm((T - I.SLIDE0) / (I.SLIDE1 - I.SLIDE0)), u = lerp(0.02, 0.5, e), q = rope ? ropeLocalAt(rope, u) : { x: 20.16 - 20.16 * u, y: 6.98 - 2.0 * 4 * u * (1 - u), z: -13.48 };
      M.x = CX + q.x; M.z = CZ + q.z; M.y = q.y + 0.06; M.yaw = Math.PI / 2; M.walkPh += dt * 8;
      if (rope) { ropeDeform('A', u, 0.28 + 0.1 * Math.sin(T * 20), 0.13); ropeGlowSet('A', 0.5 + 0.25 * Math.sin(T * 14)); }
      setCineCam(lerp(15.5, 6.2, e), 3.25, -4.0, q.x * 0.9, q.y + 1.1, q.z, -0.02, 50);
      if (GS.cf < 3 && T >= I.SLIDE0 + 0.05) { GS.cf = 3; try { cap('', ''); } catch (e) { } gsfx('ropeZip', 0.78); gsfx('ropeTwang', 0.72); }
      if (GS.cf < 4 && T >= 1.75) { GS.cf = 4; cap('LUDUS ANNOUNCER', '"WAIT... WHO IS THAT ON THE ROPE?!"'); crowdCheer(0.45, 1.3); }
      if (GS.cf < 5 && T >= 2.75) { GS.cf = 5; cap('THE KOTELTANCOS', '"Hi, kiddo! Fancy meeting you here."'); try { gaVoice(VOICE.dadIntro1, 0.95); } catch (e) { } }
    } else if (T < I.HOP0) {
      const q = rope ? ropeLocalAt(rope, 0.5) : { x: 0, y: 4.98, z: -13.48 };
      M.x = CX + q.x; M.z = CZ + q.z; M.y = q.y + 0.06 + 0.03 * Math.sin(T * 5); M.yaw = Math.PI / 2;
      if (rope) { ropeDeform('A', 0.5, 0.22 + 0.06 * Math.sin(T * 16), 0.16); ropeGlowSet('A', 0.55 + 0.2 * Math.sin(T * 12)); }
      const u = sm(clamp01((T - I.SLIDE1) / Math.max(0.05, I.HOP0 - I.SLIDE1)));
      setCineCam(lerp(6.2, 4.6, u), lerp(3.25, 2.3, u), lerp(-4.0, -3.0, u), 0, lerp(5.95, 5.1, u), -13.48, -0.02, lerp(50, 52, u));
    } else if (T < I.HOP1) {
      const u = clamp01((T - I.HOP0) / (I.HOP1 - I.HOP0)), e = sm(u), q = rope ? ropeLocalAt(rope, 0.5) : { x: 0, y: 4.98, z: -13.48 };
      M.x = lerp(CX + q.x, landingX, e); M.z = lerp(CZ + q.z, landingZ, e); M.y = lerp(q.y + 0.06, 0, e) + 4 * 1.15 * u * (1 - u);
      M.yaw = Math.atan2(-(player.x - M.x), -(player.z - M.z));
      if (rope) { ropeDeform('A', 0.5, 0.3 * (1 - u), 0.16); ropeGlowSet('A', 0.5 * (1 - u)); }
      if (GS.cf < 6 && T >= I.HOP0 + 0.06) { GS.cf = 6; try { cap('', ''); } catch (e) { } gsfx('leap', 0.65); gsfx('whoosh', 0.45); }
      const v = sm(clamp01((T - I.HOP0) / (I.HOP1 - I.HOP0)));
      setCineCam(lerp(4.6, 3.4, v), lerp(2.3, 1.65, v), lerp(-3.0, -1.9, v), 0, lerp(1.4, 1.25, v), lerp(-11.5, -8.9, v), 0, 52);
    } else {
      M.x = landingX; M.z = landingZ; M.y = 0;
      const ty = Math.atan2(-(player.x - M.x), -(player.z - M.z)); M.yaw += angDiff(ty, M.yaw) * Math.min(1, dt * (T < I.HOP1 + 0.5 ? 8 : 30));
      if (GS.cf < 7 && T >= I.HOP1) {
        GS.cf = 7; try { cap('', ''); } catch (e) { }
        GS.shake = Math.max(GS.shake, 0.95); crowdCheer(0.8, 1.7); gsfx('slamHeavy', 0.42); gsfx('land', 0.8);
        spawnDust(landingX - CX, landingZ - CZ, 16, 1.9, 1.55, 0.3, 0.65); spawnRing(landingX - CX, landingZ - CZ, 0.5, 4.2, 0.55, 0xffe2a0, 0.85);
        if (rope) { ropeDeform('A', 0, 0, 0.16); ropeGlowSet('A', 0); }
      }
      const u = sm(clamp01((T - I.REVEAL0) / 5.2)), ang = lerp(0.35, -0.42, u), rad = lerp(4.5, 3.15, u), ch = lerp(2.0, 1.62, u);
      setCineCam(landingX - CX + Math.sin(ang) * rad, ch, landingZ - CZ + Math.cos(ang) * rad, landingX - CX, 1.42, landingZ - CZ, 0.008, 43);
      if (GS.cf < 8 && T >= I.REVEAL0 + 0.15) { GS.cf = 8; cap('LUDUS ANNOUNCER', '"IT\'S... THE KOTELTANCOS!"'); crowdCheer(0.55, 1.4); }
      if (GS.cf < 9 && T >= 7.25) { GS.cf = 9; cap('THE KOTELTANCOS', '"Yeah... I kinda lost everything at the casino."'); try { gaVoice(VOICE.dadCasino, 0.95); } catch (e) { } }
      if (GS.cf < 10 && T >= 9.35) { GS.cf = 10; cap('THE KOTELTANCOS', '"They said I could pay up... or fight here. So here I am."'); try { gaVoice(VOICE.dadForced, 0.95); } catch (e) { } }
      if (GS.cf < 11 && T >= 11.35) { GS.cf = 11; cap('THE KOTELTANCOS', '"No hard feelings, son. Kinda awkward, huh? Meet my big friends!"'); try { gaVoice(VOICE.dadAwkward, 0.92); } catch (e) { } }
      if (GS.cf < 12 && T >= I.DRAW0) {
        GS.cf = 12; try { cap('', ''); } catch (e) { }
        if (M.saber) M.saber.root.visible = true; M.saberTarget = 1; M.saberIgn = 0.05; M.saberFlare = 0.85;
        gsfx('saberIgnite', 1.0); GS.shake = Math.max(GS.shake, 0.45); crowdCheer(0.65, 1.5);
        spawnSparks(landingX - CX + 0.4, 1.2, landingZ - CZ, 12, 0x9dff8a, 4.5, 0.45, 6); spawnRing(landingX - CX, landingZ - CZ, 0.4, 3.2, 0.5, 0x7dff86, 0.8);
      }
      if (GS.cf < 13 && T >= I.DRAW0 + 0.65) { GS.cf = 13; miniSummonTurtles(1); gsfx('turtleSummon', 0.7); GS.shake = Math.max(GS.shake, 0.35); }
      if (GS.cf < 14 && T >= I.CARD0) { GS.cf = 14; showCard('ROUND ' + ROUNDS.length + ' / ' + ROUNDS.length, 'THE KOTELTANCOS', 'YOUR DAD · ROPE DANCER', '2 PHASES · GREEN LIGHTSABER · BIG TURTLES · SHELL GUARD', true); gsfx('drum', 0.65); }
      if (GS.cf < 15 && T >= I.CARD1) { GS.cf = 15; try { showCard('', '', '', '', false); } catch (e) { } }
      if (GS.cf < 16 && T >= I.CARD1 + 0.1) { GS.cf = 16; letterbox(false); showSkip(false); }
      for (let i = 0; i < TURTLES.length; i++) { const tt = TURTLES[i]; if (tt && tt.active && tt.rig && tt.rig.root.visible) { if (tt.state === 'spawn') { tt.t += dt; if (tt.t >= 0.7) tt.state = 'chase'; } turtlePose(tt, dt); } }
    }
    miniIntroPose(T); miniSaberTick(dt); miniTrailsTick(dt);
    if (T >= I.END0) finishMiniIntro();
  }
  function startMiniCombat(phase, opts) {
    opts = opts || {};
    if (antivirusActive()) return false;
    try { ensureArena(); } catch (e) { }
    if (!opts.fromIntro) miniClearCommon();
    else {
      clearPickups(); cancelThrownAxes(); cancelAirBolts(); clearBleed(); clearBlur(); countShow(''); showCard('', '', '', '', false);
      despawnOpponent(); bullReset(); resetChampionState(); if (GR.root) GR.root.visible = false; if (AR.champShadow) AR.champShadow.visible = false; if (BR.root) BR.root.visible = false;
      GS._hpKey = ''; GS._hpAnchor = null; GS.defeatPending = false; GS.defeatShown = false; GS.bossHold = false; GS.bossCutKind = '';
      try { UI.defeat.classList.remove('on'); UI.victory.classList.remove('on'); UI.vicHint.classList.remove('on'); UI.bleed.classList.remove('on'); } catch (e) { }
      rootOn(true); fadeTo(0, 0);
    }
    const M = MINI;
    GS.mode = 'miniFight'; GS.modeT = 0; GS.roundFightT = 0; GS.cf = 0; GS.t = 0; GS.cutT = 0; GS.round = ROUNDS.length; GS.phase = 0; GS.lockMove = false; GS.miniHold = false; GS.bossHold = false; GS.bossCutKind = ''; GS.defeatT = 0;
    GS.pickupsSpawned = false; GS.warnedDrop = false; GS.gateCloseT = 0; GS.miniDropAt = 2.2; GS.miniDropTypes = ['bat', 'katana'];
    clearPickups(); cancelThrownAxes(); cancelAirBolts(); clearBleed(); clearBlur(); countShow(''); showCard('', '', '', '', false);
    rootOn(true); setCine(false); letterbox(false); cap(''); showSkip(false); fadeTo(0, 0);
    try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = true; } catch (e) { }
    try { UI.defeat.classList.remove('on'); UI.victory.classList.remove('on'); UI.vicHint.classList.remove('on'); UI.bleed.classList.remove('on'); } catch (e) { }
    hudShow(true); phpShow(true);
    if (!opts.fromIntro) {
      try { if (typeof resetSelf === 'function') resetSelf(); } catch (e) { if (FIGHT) { FIGHT.hp = maxHp(); FIGHT.wpn = ''; FIGHT.dead = false; FIGHT.downed = false; } }
      player.x = CX; player.z = CZ + SPAWN_PZ; player.y = 0; player.vx = 0; player.vz = 0; player.vy = 0; player.yaw = 0; player.pitch = -0.025; player.onGround = true; yVis = 0;
      try { if (typeof MOVE !== 'undefined' && MOVE) { MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.invuln = 0; MOVE.blocking = false; MOVE.stunT = 0; MOVE.guardBreak = 0; } } catch (e) { }
    }
    M.phase = 1; M.state = 'fight'; M.hp = M.maxHp = MINI_P1_HP; M.guardMax = 4; M.guard = 4; M.guardUp = false; M.guardBroken = false; M.guardRegenDelay = 0; M.guardCd = 1.1; M.guardRate = 0.55; M.guardT = 0;
    M.act = 'idle'; M.actT = 0; M.dur = 0; M.hitT = 0; M.hitDone = false; M.hit2Done = false; M.variant = 0; M.comboLeft = 0; M.staggerT = 0; M.dodgeT = 0; M.dodgeCd = 0; M.counterT = 0; M.reactAc = -1; M.bleedT = 0; M.bleedAcc = 0; M.invuln = 0.9; M.sayT = 0; M._sayOn = false; M._countDone = false;
    M.cd = 1.3; M.ropeCd = MINI_ROPE_CD; M.finCd = 4.5; M.tauntCd = 6.5; M.ropeStage = ''; M.ropeLandHit = false; M.y = 0; M.speed = 0; M.walkPh = 0; M.deadT = 0; M.deathDone = false; M.shiftT = 0; M.shiftStage = 0; M.phase2Just = false; M._dust = false; M._emitT = 0;
    M.saberTarget = 1; M.saberIgn = Math.max(M.saberIgn, 0.75); M.saberFlare = 0.35;
    if (M.saber) M.saber.root.visible = true; if (M.shield) M.shield.visible = true;
    if (M.root) M.root.visible = true;
    const skippedInAir = Math.abs(M.x - CX) > 0.25 || Math.abs(M.z - (CZ - 8.8)) > 0.25 || (M.y || 0) > 0.05;
    if (!opts.fromIntro || skippedInAir) {
      M.x = CX; M.z = CZ - 8.8; M.y = 0;
      if (skippedInAir && opts.fromIntro) { try { spawnDust(M.x - CX, M.z - CZ, 12, 1.6, 1.4, 0.3, 0.55); spawnRing(M.x - CX, M.z - CZ, 0.5, 3.8, 0.5, 0xffe2a0, 0.8); ropeDeform('A', 0, 0, 0.16); ropeGlowSet('A', 0); } catch (e) { } }
    }
    M.yaw = Math.atan2(-(player.x - M.x), -(player.z - M.z));
    let aliveN = 0; for (let i = 0; i < TURTLES.length; i++) if (TURTLES[i].active && TURTLES[i].alive) aliveN++;
    if (aliveN < 2) miniSummonTurtles(1);
    setGate('N', 0); setGate('E', 0); setGate('S', 0); setGate('W', 0);
    gaMusicStart('fight');
    if (!opts.fromIntro) { crowdCheer(0.55, 1.3); gsfx('drum', 0.65); banner('ROUND ' + ROUNDS.length + ' / ' + ROUNDS.length, 'THE KOTELTANCOS · YOUR DAD · ROPE DANCER', 1400); }
    else crowdCheer(0.45, 1.2);
    gsfx('go', 0.55);
    try { if (opts.heal && FIGHT) FIGHT.hp = Math.min(maxHp(), FIGHT.hp + maxHp() * opts.heal); } catch (e) { }
    miniFightPose(0.016); miniSaberTick(0.016);
    return true;
  }
  function miniBeginPhase2Instant() {
    if (antivirusActive()) return false;
    const M = MINI;
    if (GS.mode !== 'miniFight') { if (!startMiniDirect()) return false; }
    M.phase = 1; M.state = 'fight'; M.ropeStage = ''; M.act = 'idle'; M.actT = 0; M.staggerT = 0; M.dodgeT = 0; M.guardUp = false; M.bleedT = 0; M.guardBroken = false; M.invuln = 0.3;
    GS.miniHold = false; GS.lockMove = false;
    teleArrowSet(false); teleRingSet(false); mtelClearAll(); hideMiniTrails(); ropesResetFx();
    if (!M.root) { try { buildMiniRig(); } catch (e) { } }
    if (M.root) M.root.visible = true;
    finalizeMiniPhase2(true);
    return true;
  }
  function miniCleanupAll(keepFreed) {
    const M = MINI;
    M.state = 'hidden'; M.phase = 0; M.hp = 0; M.act = 'idle'; M.actT = 0; M.dur = 0; M.hitT = 0; M.hitDone = false; M.hit2Done = false; M.comboLeft = 0; M.staggerT = 0; M.dodgeT = 0; M.counterT = 0; M.guardUp = false; M.guard = 4; M.guardMax = 4; M.guardBroken = false; M.guardRegenDelay = 0; M.ropeStage = ''; M.ropeT = 0; M.ropeCd = 0; M.finCd = 0; M.tauntCd = 0; M.sayT = 0; M._sayOn = false;
    M.bleedT = 0; M.bleedAcc = 0; M.invuln = 0; M.y = 0; M.speed = 0; M.walkPh = 0; M.deadT = 0; M.deathDone = false; M.shiftT = 0; M.shiftStage = 0; M.phase2Just = false; M.saberTarget = 0; M.saberIgn = 0; M.saberFlare = 0; M.freeOn = false; M.freeDone = false; M.freeT = 0; M.freeStage = 0; M._free1 = M._free2 = M._free3 = M._freeDone = false; M._freePos = null; M.landT = 0; M._emitT = 0; M._dust = false; M._ropeExitY = null;
    if (M.root) { M.root.visible = false; M.root.position.set(0, 0, 0); M.root.rotation.set(0, 0, 0, 'YXZ'); }
    if (M.shadow) M.shadow.visible = false;
    if (M.saber) { M.saber.root.visible = true; M.saber.blade.visible = false; }
    if (M.shield) M.shield.visible = true;
    if (M.humOn || GA_HUM.on) { M.humOn = false; try { gaSaberHumStop(); } catch (e) { } }
    hideMiniTrails(); mtelClearAll();
    try { teleArrowSet(false); teleRingSet(false); } catch (e) { }
    turtlesCleanup(); ropesResetFx();
    if (AR.lights && AR.lights.mini) AR.lights.mini.intensity = 0;
    GS.miniHold = false; GS.roundFightT = 0; GS.miniDropAt = 0;
  }
  function startMiniDirect() {
    if (antivirusActive()) return false;
    if (!GS.active) { if (!startStory({ skipIntro: true, round: ROUNDS.length })) return false; return true; }
    if (GS.mode === 'miniFight') return true;
    if (GS.mode === 'miniIntro') { finishMiniIntro(); return true; }
    startMiniCombat(1, { fromIntro: false });
    return true;
  }

  /* ---------- victory freeing beat + per-account persistence / koteltancos-freed event ---------- */
  let KT_FREED_ALL = {};
  try { KT_FREED_ALL = JSON.parse(localStorage.getItem(LS_KT_FREED) || '{}') || {}; } catch (e) { KT_FREED_ALL = {}; }
  function ktAcctKey() { try { return (CS && CS.user) ? ('u:' + CS.user) : 'guest'; } catch (e) { return 'guest'; } }
  function ktFreedGet() { try { return !!KT_FREED_ALL[ktAcctKey()]; } catch (e) { return false; } }
  function completeKoteltancosFreeing() {
    if (GS.ktFreedDone) return;
    GS.ktFreedDone = true;
    try { const k = ktAcctKey(); KT_FREED_ALL[k] = true; localStorage.setItem(LS_KT_FREED, JSON.stringify(KT_FREED_ALL)); } catch (e) { }
    try { W.dispatchEvent(new CustomEvent('koteltancos-freed', { detail: { round: 10, account: ktAcctKey(), at: Date.now() } })); } catch (e) { }
  }
  function miniPrepFreed() {
    const M = MINI;
    if (!M.root) { try { ensureArena(); } catch (e) { } }
    GS.ktFreedDone = false; GS.ktFreeStarted = false; GS.miniHold = false;
    M.freeOn = true; M.freeT = 0; M.freeStage = 0; M.freeDone = false; M._free1 = M._free2 = M._free3 = M._freeDone = false; M.phase = 0; M.state = 'free';
    M.saberTarget = 0; M.saberIgn = 0; M.saberFlare = 0; M.humOn = false; try { gaSaberHumStop(); } catch (e) { }
    if (M.saber) { M.saber.root.visible = false; M.saber.blade.visible = false; }
    if (M.shield) M.shield.visible = false;
    if (M.root) { M.root.visible = false; M.root.position.set(0, 0, 0); M.root.rotation.set(0, 0, 0, 'YXZ'); }
    if (M.shadow) M.shadow.visible = false;
    hideMiniTrails(); mtelClearAll(); for (let i = 0; i < TURTLES.length; i++) turtleHide(TURTLES[i], false); ropesResetFx();
    if (AR.lights && AR.lights.mini) AR.lights.mini.intensity = 0;
  }
  function miniFreeTick(dt, T) {
    const M = MINI; if (!M.freeOn || !M.root) return;
    const gateX = 23.05;
    if (T < VIC_FREED_START) { if (M.root.visible) M.root.visible = false; if (M.shadow) M.shadow.visible = false; return; }
    const u = T - VIC_FREED_START;
    if (!GS.ktFreeStarted) {
      GS.ktFreeStarted = true; completeKoteltancosFreeing(); setGate('E', 1);
      M.root.visible = true; if (M.shield) M.shield.visible = false; if (M.saber) M.saber.root.visible = false; M.walkPh = 0;
    }
    if (u < 1.25) {
      const e = sm(clamp01(u / 1.25));
      M.x = CX + lerp(gateX, 17.2, e); M.z = CZ + lerp(0.25, 0.15, e); M.y = 0; M.yaw = Math.PI / 2;
      M.walkPh += dt * 8.5; miniFreePose(dt, true, 0);
    } else if (u < 4.0) {
      M.x = CX + 17.2; M.z = CZ + 0.15; M.y = 0;
      const ty = Math.atan2(-(player.x - M.x), -(player.z - M.z)); M.yaw += angDiff(ty, M.yaw) * Math.min(1, dt * 5.5);
      const waveK = Math.max(winPulse(u, 1.32, 2.18), winPulse(u, 2.7, 3.86));
      miniFreePose(dt, false, waveK);
      if (!M._free1 && u >= 1.36) { M._free1 = true; cap('THE KOTELTANCOS', '"Thanks, kid. Guess I\'ll go drive back home now."'); try { gaVoice(VOICE.dadThanks, 0.95); } catch (e) { } crowdCheer(0.75, 1.6); }
      if (!M._free2 && u >= 2.55) { M._free2 = true; cap('THE KOTELTANCOS', '"Tell your mom... actually, don\'t tell your mom."'); try { gaVoice(VOICE.dadThanks2, 0.9); } catch (e) { } }
    } else if (u < 5.4) {
      if (!M._free3) { M._free3 = true; try { cap('', ''); } catch (e) { } }
      const w = clamp01((u - 4.0) / 1.4);
      M.x = CX + lerp(17.2, gateX, sm(w)); M.z = CZ + 0.15; M.y = 0; M.yaw = -Math.PI / 2;
      M.walkPh += dt * 8.5;
      if (w < 0.995) M.root.visible = true; else M.root.visible = false;
      miniFreePose(dt, true, 0);
      if (w >= 0.995) { M.root.visible = false; if (M.shadow) M.shadow.visible = false; }
    } else {
      if (!M._freeDone) { M._freeDone = true; M.freeDone = true; M.root.visible = false; if (M.shadow) M.shadow.visible = false; setGate('E', 0); }
    }
    if (M.root.visible && M.shadow) { M.shadow.visible = true; M.shadow.position.set(M.x - CX, 0.036, M.z - CZ); M.shadow.scale.set(1.8, 1.8, 1); }
  }
  function miniFreeAbort() {
    const M = MINI; if (!M.freeOn) return;
    if (M.root) M.root.visible = false; if (M.shadow) M.shadow.visible = false;
    if (!GS.ktFreedDone) completeKoteltancosFreeing();
    M.freeOn = false; try { setGate('E', 0); } catch (e) { }
  }

  /* ================================================================================================================
     16. PLAYER COMBAT ROUTING — taking damage (block / roll i-frames), dealing damage to opponents & boss, wrappers
     ================================================================================================================ */
  function lockKeys() {
    try {
      for (const k in keys) keys[k] = false;
      player.vx = 0; player.vz = 0;
      if (typeof MOVE !== 'undefined' && MOVE) { MOVE.blocking = false; MOVE.rollT = 0; }
      if (typeof FIGHT !== 'undefined' && FIGHT) { if (FIGHT.atk) FIGHT.atk.on = false; FIGHT.buffer = null; }
    } catch (e) { }
  }
  function playerHurt(amount, o) {
    o = o || {};
    if ((GS.mode !== 'fight' && GS.mode !== 'bossFight' && GS.mode !== 'miniFight') || GS.defeatPending || !FIGHT) return 'none';
    if (GS.debugInfinite) { floatNum('IMMUNE', 'info', 50, 60); return 'dodged'; }
    if (!o.pierceRoll && MOVE.invuln > 0) { floatNum('DODGED', 'info', 50, 60); return 'dodged'; }
    let dmg = amount, blocked = false;
    if (MOVE.blocking && MOVE.guardBreak <= 0 && o.blockable !== false) {
      let front = true;
      // kx/kz point from the attacker to the player (knockback): an attacker IN FRONT means knockback opposes the facing dir
      if (typeof o.kx === 'number' && (o.kx || o.kz)) { const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw); front = (o.kx * fx + o.kz * fz) < 0.2; }
      if (front) { blocked = true; dmg *= (o.blockMul == null ? 0.25 : o.blockMul); MOVE.guardBreak = Math.max(MOVE.guardBreak, o.heavy ? 0.36 : 0.14); }
    }
    dmg = Math.max(1, Math.round(dmg));
    FIGHT.hp = Math.max(0, FIGHT.hp - dmg); FIGHT.hitFlash = 1; FIGHT.hitCount = (FIGHT.hitCount || 0) + 1;
    if (o.kb) { player.vx += (o.kx || 0) * o.kb; player.vz += (o.kz || 0) * o.kb; }
    try { if (typeof screenFxPulse === 'function') screenFxPulse('hurt', blocked ? 0.35 : (o.heavy ? 1.2 : 0.8)); } catch (e) { }
    try { if (typeof vmPlay === 'function') vmPlay(blocked ? 'guardhit' : 'flinch', 0.3, 1); } catch (e) { }
    try { if (typeof sfx === 'function') sfx(blocked ? 'block' : 'hurt', 0.75); } catch (e) { }
    GS.shake = Math.max(GS.shake, o.shake != null ? o.shake : (blocked ? 0.25 : 0.6));
    GS.hurtVig = Math.max(GS.hurtVig, blocked ? 0.28 : 0.8);
    floatNum((blocked ? 'BLOCKED ' : '') + '-' + dmg, blocked ? 'info' : 'hurt', 50 + rnd(-4, 4), 60);
    if (FIGHT.hp <= 0) { if (o.noKill) FIGHT.hp = 1; else onPlayerDefeated(); }
    return blocked ? 'blocked' : 'hit';
  }
  function hitFeedback(def, crit, tx, ty, tz) {
    const dx = tx - player.x, dz = tz - player.z, d = Math.hypot(dx, dz) || 1, fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const hx = player.x + fx * Math.min(Math.max(d - 0.45, 0.4), def.range * 0.85 + 0.5), hz = player.z + fz * Math.min(Math.max(d - 0.45, 0.4), def.range * 0.85 + 0.5);
    spawnSparks(hx - CX, ty || 1.35, hz - CZ, crit ? 14 : 7, crit ? 0xffe14a : 0xffc080, 5.5, 0.45, 7);
    gsfx(def.heavy ? 'hitHeavy' : 'hit', 0.85); if (crit) gsfx('crit', 0.75);
    GS.shake = Math.max(GS.shake, crit ? 0.6 : 0.3);
    if (crit || def.heavy) { try { if (typeof maybeImpactFrame === 'function') maybeImpactFrame(crit ? 1 : 0.9); } catch (e) { } }
    try { if (typeof spawnHitFx === 'function') spawnHitFx({ x: hx, y: ty || 1.35, z: hz }, { x: dx / d, z: dz / d }, { heavy: !!def.heavy || def.action === 'kick', blocked: false, weapon: def.key }); } catch (e) { }
    try { if (FIGHT) { FIGHT.hitMark = crit ? 0.34 : 0.24; FIGHT.atk.stopT = Math.max(FIGHT.atk.stopT || 0, crit || def.heavy ? 0.03 : 0.018); } } catch (e) { }
    crowdCheer(crit ? 0.45 : 0.22, 0.8);
  }
  function killOpponent(op) {
    if (!op || !op.alive) return;
    op.alive = false; op.deadT = 0; op.attack = null; op.blocking = false; op.hp = 0; op.fall = 0; op.leap = null; op.dodgeT = 0; op.staggerT = 0;
    if (op.weaponMesh && op.P && op.P.handR) { try { op.P.handR.remove(op.weaponMesh); } catch (e) { } }
    op.weaponMesh = null; op.weapon = '';
    gsfx('crit', 0.7); try { if (typeof sfx === 'function') sfx('ko', 0.7); } catch (e) { } GS.shake = Math.max(GS.shake, 0.7); crowdCheer(1.0, 1.9);
    spawnSparks(op.x - CX, 1.3, op.z - CZ, 20, 0xffe14a, 7, 0.6, 7); spawnDust(op.x - CX, op.z - CZ, 8, 1.1, 1.2, 0.3, 0.4);
    spawnRing(op.x - CX, op.z - CZ, 0.5, 4.0, 0.55, 0xffe2a0, 0.8);
    winRound();
  }
  function hitOpponent(op, def, baseDmg, crit) {
    if (!op || !op.alive) return false;
    const dx = op.x - player.x, dz = op.z - player.z, d = Math.hypot(dx, dz) || 1e-3;
    const ofx = -Math.sin(op.yaw), ofz = -Math.cos(op.yaw);
    const facingPlayer = ((-dx) * ofx + (-dz) * ofz) / d > 0.12;
    if (op.blocking && facingPlayer && !crit) {
      const heavy = !!def.heavy || def.action === 'kick';
      const chip = Math.max(1, Math.round(baseDmg * DMG_MUL_OPP * (heavy ? 0.28 : 0.1)));
      op.hp = Math.max(0, op.hp - chip);
      if (heavy) op.guardHp = (op.guardHp || 1) - 1;
      op.hitReact = 0.2; op.flashT = 0.1; GS.shake = Math.max(GS.shake, 0.24);
      if (op.hp <= 0) { killOpponent(op); return true; }
      if (op.guardHp <= 0) {
        op.blocking = false; op.blockHp = 0; op.guardHp = op.guardMax || 2; op.staggerT = 1.1; op.attack = null; op.comboGap = 0; op.comboLeft = 0; op.cd = Math.max(op.cd, 1.0);
        gsfx('guardBreak', 0.9); floatNum('GUARD BREAK!', 'crit', 50, 38); spawnSparks(op.x - CX, 1.3, op.z - CZ, 14, 0xffe14a, 6, 0.5, 7); GS.shake = Math.max(GS.shake, 0.55);
        crowdCheer(0.5, 1.0);
      } else {
        gsfx('block', 0.6); floatNum('BLOCKED -' + chip, 'info', 50, 44); spawnSparks(op.x - CX - (dx / d) * 0.4, 1.35, op.z - CZ - (dz / d) * 0.4, 6, 0xffd9a0, 4, 0.3, 6);
      }
      try { if (typeof spawnHitFx === 'function') spawnHitFx({ x: op.x - (dx / d) * 0.3, y: 1.35, z: op.z - (dz / d) * 0.3 }, { x: dx / d, z: dz / d }, { heavy: heavy, blocked: true, weapon: def.key }); } catch (e) { }
      return true;
    }
    const dmg = Math.max(1, Math.round(baseDmg * DMG_MUL_OPP));
    op.hp = Math.max(0, op.hp - dmg); op.hitReact = 0.28; op.flashT = 0.12;
    const interrupt = (crit || def.heavy || def.action === 'kick' || Math.random() < (1 - (op.def.poise || 0)) * 0.35);
    if (interrupt && !op.leap) { if (op.attack) { op.attack = null; op.comboLeft = 0; op.comboGap = 0; op.cd = Math.max(op.cd, 0.35); } op.blocking = false; }
    floatNum(String(dmg) + (crit ? '!' : ''), crit ? 'crit' : '', 50, 40);
    spawnSparks(op.x - CX - (dx / d) * 0.3, 1.3, op.z - CZ - (dz / d) * 0.3, crit ? 12 : 6, crit ? 0xffe14a : 0xffb070, 5.2, 0.42, 7);
    gsfx(def.heavy ? 'hitHeavy' : 'hit', 0.8); if (crit) gsfx('crit', 0.7);
    GS.shake = Math.max(GS.shake, crit ? 0.55 : 0.25); crowdCheer(crit ? 0.5 : 0.25, 0.8);
    if (crit || def.heavy || def.action === 'kick') { try { if (typeof maybeImpactFrame === 'function') maybeImpactFrame(crit ? 1 : 0.9); } catch (e) { } }
    try { if (typeof spawnHitFx === 'function') spawnHitFx({ x: op.x - (dx / d) * 0.3, y: 1.3, z: op.z - (dz / d) * 0.3 }, { x: dx / d, z: dz / d }, { heavy: !!def.heavy, blocked: false, weapon: def.key }); } catch (e) { }
    if (op.hp <= 0) killOpponent(op);
    return true;
  }
  function tryPlayerHit(def) {
    if (!def || def.key === 'gun') return false;
    if (!FIGHT) return false;
    let critC = def.heavy ? 0.3 : (def.action === 'kick' ? 0.22 : 0.18); critC += Math.max(0, ((FIGHT.atk.step || 1) - 1)) * 0.05;
    const crit = Math.random() < critC;
    const baseDmg = def.dmg * (crit ? 1.75 : 1);
    const px = player.x, pz = player.z, fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw);
    const big = GS.mode === 'bossFight';
    if (big) {
      if (def.key === 'holy') return false;
      if (GS.phase === 2) {
        if (!BULL.alive) return false;
        const dx = BULL.x - px, dz = BULL.z - pz, d = Math.hypot(dx, dz) || 1e-3;
        if (d > def.range + 2.5) return false;
        const dot = (dx * fx + dz * fz) / d; if (dot < (d < 2.5 ? -0.35 : -0.05)) return false;
        const dmg = bullDamage(baseDmg * DMG_MUL_BULL, crit);
        if (dmg > 0) hitFeedback(def, crit, BULL.x, 1.4, BULL.z);
        return dmg > 0;
      }
      if (!GR.root || !GR.root.visible) return false;
      const dx = BS.x - px, dz = BS.z - pz, d = Math.hypot(dx, dz) || 1e-3;
      if (d > def.range + 1.1) return false;
      const dot = (dx * fx + dz * fz) / d; if (dot < (d < 1.3 ? -0.05 : 0.28)) return false;
      if (BS.y > 2.7) return false;
      const dmg = champDamage(baseDmg * DMG_MUL_BOSS, crit);
      if (dmg > 0) hitFeedback(def, crit, BS.x, 1.35, BS.z);
      return dmg > 0;
    }
    if (GS.mode === 'miniFight') {
      if (!MINI.root || MINI.state !== 'fight') return false;
      let best = null, bestScore = 1e9;
      if ((MINI.y || 0) <= 2.2 && !MINI.ropeStage) {
        const dx = MINI.x - px, dz = MINI.z - pz, d = Math.hypot(dx, dz) || 1e-3;
        if (d <= def.range + 1.25) {
          const dot = (dx * fx + dz * fz) / d;
          if (dot >= (d < 1.4 ? -0.1 : 0.24)) { const sc = d - 0.25; if (sc < bestScore) { bestScore = sc; best = { kind: 'mini', ti: -1, tx: MINI.x, tz: MINI.z }; } }
        }
      }
      for (let i = 0; i < TURTLES.length; i++) {
        const t = TURTLES[i]; if (!t.alive || t.state === 'spawn' || t.state === 'hidden' || t.state === 'dead') continue;
        const dx = t.x - px, dz = t.z - pz, d = Math.hypot(dx, dz) || 1e-3;
        if (d > def.range + 1.6) continue;
        const dot = (dx * fx + dz * fz) / d; if (dot < (d < 1.75 ? -0.3 : -0.02)) continue;
        const sc = d - 0.85; if (sc < bestScore) { bestScore = sc; best = { kind: 'turtle', ti: i, tx: t.x, tz: t.z }; }
      }
      if (!best) return false;
      if (best.kind === 'mini') {
        const dmg = miniDamage(baseDmg * MINI_DMG_MUL, crit, def);
        if (dmg > 0) hitFeedback(def, crit, best.tx, 1.35, best.tz);
        return dmg > 0;
      }
      const t = TURTLES[best.ti];
      const dmg = turtleHurt(t, baseDmg * TURTLE_DMG_MUL, crit, def);
      if (dmg > 0) hitFeedback(def, crit, best.tx, 1.35, best.tz);
      return dmg > 0;
    }
    if (def.key === 'holy') return false;
    const op = GS.op; if (!op || !op.alive) return false;
    const dx = op.x - px, dz = op.z - pz, d = Math.hypot(dx, dz) || 1e-3;
    if (d > def.range + 0.8) return false;
    const dot = (dx * fx + dz * fz) / d; if (dot < (d < 1.0 ? -0.05 : 0.3)) return false;
    return hitOpponent(op, def, baseDmg, crit);
  }

  /* ---------- shared-binding wrappers (honoured only while the story is active) ---------- */
  try {
    const oDoHit = (typeof doHit === 'function') ? doHit : null;
    if (oDoHit) {
      doHit = function (def) {
        if (GS.active) {
          if (GS.mode === 'fight' || GS.mode === 'bossFight' || GS.mode === 'miniFight') { try { return tryPlayerHit(def); } catch (e) { console.warn('[glad] hit', e); return false; } }
          return false;
        }
        return oDoHit.apply(this, arguments);
      };
    }
  } catch (e) { }
  try {
    const oTA = (typeof triggerAttack === 'function') ? triggerAttack : null;
    if (oTA) {
      triggerAttack = function (action) {
        if (GS.active) { if (GS.mode !== 'fight' && GS.mode !== 'bossFight' && GS.mode !== 'miniFight') return; if (GS.lockMove || GS.mode === 'defeat') return; if (FIGHT && FIGHT.wpn === 'gun') return; }
        return oTA.apply(this, arguments);
      };
      try { if (W.__room) W.__room.attack = triggerAttack; if (W.__fight) W.__fight.attack = triggerAttack; } catch (e) { }
    }
  } catch (e) { }
  try {
    const oRoll = (typeof startRoll === 'function') ? startRoll : null;
    if (oRoll) {
      startRoll = function () { if (GS.active && ((GS.mode !== 'fight' && GS.mode !== 'bossFight' && GS.mode !== 'miniFight') || GS.lockMove)) return; return oRoll.apply(this, arguments); };
      try { if (W.__room) W.__room.roll = startRoll; if (W.__fight) W.__fight.roll = startRoll; } catch (e) { }
    }
  } catch (e) { }
  try {
    const oJump = (typeof doJump === 'function') ? doJump : null;
    if (oJump) {
      doJump = function () { if (GS.active && ((GS.mode !== 'fight' && GS.mode !== 'bossFight' && GS.mode !== 'miniFight') || GS.lockMove)) return; return oJump.apply(this, arguments); };
      try { if (W.__room) W.__room.jump = doJump; } catch (e) { }
    }
  } catch (e) { }
  try {
    const oUse = (typeof doUse === 'function') ? doUse : null;
    if (oUse) {
      doUse = function () { if (GS.active) return true; return oUse.apply(this, arguments); };
      try { if (W.__room) W.__room.use = doUse; } catch (e) { }
    }
  } catch (e) { }
  try {
    const oInWorld = (typeof inWorld === 'function') ? inWorld : null;
    if (oInWorld) {
      inWorld = function (x, z, m) {
        const col = W.__colosseum;
        if (GS.arenaOn || (col && typeof col.active === 'function' && col.active())) {
          const dx = x - CX, dz = z - CZ;
          return (dx * dx + dz * dz) <= Math.pow(AXR - (m || 0), 2);
        }
        return oInWorld(x, z, m);
      };
    }
  } catch (e) { }

  /* ================================================================================================================
     17. ARENA LIFECYCLE: lazy build, environment swap, ambient tick (crowd, torches, gates, dog, motes, lights)
     ================================================================================================================ */
  function ensureArena() {
    if (!AR.group) {
      try {
        buildArena(); buildStoryPools(); buildChampionRig(); buildBullRig();
        buildMiniPools(); buildMiniRig(); buildTurtles();
        if (!FX.built) buildFxPools();
      } catch (e) { console.warn('[glad] arena build', e); }
    } else if (!MINI.root) {
      try { buildStoryPools(); buildMiniPools(); buildMiniRig(); buildTurtles(); if (!FX.built) buildFxPools(); } catch (e) { }
    }
    if (DOG.root && !DOG.npc) { if (!tryAttachSharkDog()) buildSharkFallback(); }
    try { ensureRestAxe(); } catch (e) { }
    return AR.group;
  }
  function setArenaEnv(on) {
    if (on) {
      if (GS.envOn) return;
      ensureArena();
      GS.envOn = true;
      if (!GS.envSaved) { try { GS.envSaved = { bg: scene.background, fog: scene.fog, far: camera.far }; } catch (e) { GS.envSaved = null; } }
      try {
        scene.background = new THREE.Color(0x1a1218);
        scene.fog = new THREE.FogExp2(0xc9865f, 380 / 100000);
        camera.far = Math.max(330, camera.far); camera.updateProjectionMatrix();
      } catch (e) { }
      if (typeof worldRoot !== 'undefined' && worldRoot) worldRoot.visible = false;
      if (AR.group) AR.group.visible = true;
      GS.arenaOn = true;
    } else {
      if (!GS.envOn) { GS.arenaOn = false; return; }
      GS.envOn = false; GS.arenaOn = false;
      const e = GS.envSaved || NORMAL_ENV; GS.envSaved = null;
      try {
        if (e) { scene.background = e.bg; scene.fog = e.fog; camera.far = e.far; camera.updateProjectionMatrix(); }
        else { scene.background = null; scene.fog = null; }
        if (typeof worldRoot !== 'undefined' && worldRoot) worldRoot.visible = true;
      } catch (er) { }
      if (AR.group) AR.group.visible = false;
    }
  }
  function crowdCheer(power, dur) {
    GS.excite = Math.min(1.25, Math.max(GS.excite, 0.36 + 0.5 * (power == null ? 0.5 : power)));
    try { gaCheer(power == null ? 0.7 : power, dur || 1.6); } catch (e) { }
  }
  function dogTick(dt) {
    if (!DOG.root) return;
    if (DOG.state === 'idle') {
      DOG.root.visible = true; DOG.root.position.set(DOG.x, 0.9 + Math.sin(GS.t * 1.7) * 0.012, DOG.z); DOG.root.rotation.set(0, 0, 0);
    } else if (DOG.state === 'walkOut') {
      DOG.t += dt; const t = DOG.t, R = DOG.root;
      if (t < 0.5) {
        const u = t / 0.5, e = sm(u);
        R.position.set(lerp(0, 0.78, e), lerp(0.9, 0.0, u * u) + Math.sin(u * PI) * 0.42, lerp(0.72, 0.3, e)); R.rotation.set(-0.15 * Math.sin(u * PI), lerp(0, -0.5, e), 0);
      } else if (t < 2.8) {
        const u = (t - 0.5) / 2.3;
        R.position.set(lerp(0.78, 3.4, u), Math.abs(Math.sin((t - 0.5) * 13)) * 0.065, lerp(0.3, -0.62, u));
        R.rotation.set(0, lerp(-0.5, -1.42, sm(Math.min(1, u * 2.5))), 0); R.visible = u < 0.985;
      } else { R.visible = false; DOG.state = 'gone'; }
    } else if (DOG.state === 'gone') { DOG.root.visible = false; }
  }
  function resetSharkDog() { DOG.state = 'idle'; DOG.t = 0; if (DOG.root) { DOG.root.visible = true; DOG.root.position.set(DOG.x, 0.9, DOG.z); DOG.root.rotation.set(0, 0, 0); } }
  function dogWalkOut() { DOG.state = 'walkOut'; DOG.t = 0; }

  function arenaTick(dt) {
    if (!AR.group || !AR.group.visible) return;
    const t = GS.t;
    GS.excite = Math.max(0.06, GS.excite - dt * 0.2);
    GS.crowdDelay -= dt;
    if (GS.crowdDelay <= 0) {
      GS.crowdDelay = 0.12;
      const lv = Math.min(1.2, GS.excite);
      if (Math.abs(lv - GS.crowdLv) > 0.008) { GS.crowdLv = lv; gaCrowdSet(lv); }
    }
    crowdTick(dt);
    for (let i = 0; i < AR.torches.length; i++) {
      const T = AR.torches[i], fl = T.flames; if (!fl) continue;
      for (let k = 0; k < fl.length; k++) {
        const f = fl[k], n = Math.sin(t * (7 + k * 3.1) + T.ph + k) * 0.13 + Math.sin(t * 17.3 + T.ph * 2 + k) * 0.07;
        f.sp.scale.set(f.sx * (1 - n * 0.5), f.sy * (1 + n), 1); f.m.opacity = Math.min(1, f.op * (0.9 + n * 0.8));
        f.sp.position.y = T.y + f.dy + Math.sin(t * 9 + T.ph + k) * 0.03;
      }
      if (T.glow) { const k = 1 + Math.sin(t * 11 + T.ph) * 0.06 + Math.sin(t * 23 + T.ph) * 0.03; T.glow.scale.set(3.6 * T.s * k, 3.6 * T.s * k, 1); T.gm.opacity = 0.42 + 0.1 * Math.sin(t * 13 + T.ph); }
    }
    for (let i = 0; i < AR.vipFlames.length; i++) {
      const f = AR.vipFlames[i], n = Math.sin(t * (8 + i) + f.ph) * 0.14 + Math.sin(t * 19 + i) * 0.06;
      if (f.glow) { f.sp.scale.set(f.s * (1 + n * 0.3), f.s * (1 + n * 0.3), 1); f.m.opacity = 0.48 + n * 0.5; }
      else { f.sp.scale.set(f.s * (1 - n * 0.4), f.s * 1.8 * (1 + n), 1); f.m.opacity = Math.min(1, 0.9 + n * 0.6); }
      f.sp.position.y = f.by + Math.sin(t * 10 + f.ph) * 0.025;
    }
    if (AR.lights) { const L = AR.lights; L.t1.intensity = 1.2 + Math.sin(t * 9.3) * 0.16 + Math.sin(t * 23.7) * 0.08; L.t2.intensity = 1.2 + Math.sin(t * 8.1 + 1.3) * 0.16 + Math.sin(t * 19.9) * 0.08; L.hemi.intensity = 0.62 + GS.excite * 0.08; L.sun.intensity = 1.25 + Math.sin(t * 0.4) * 0.04; }
    for (let i = 0; i < AR.gates.length; i++) {
      const g = AR.gates[i]; g.open += (g.target - g.open) * Math.min(1, dt * 5);
      if (Math.abs(g.target - g.open) < 0.002) g.open = g.target;
      g.port.position.y = -0.15 + g.open * 3.55; if (g.glow) g.glow.opacity = g.open * (0.55 + 0.2 * Math.sin(t * 5 + i));
    }
    if (AR.motes) {
      const mo = AR.motes, arr = mo.pts.geometry.attributes.position, b = mo.base;
      for (let i = 0; i < mo.n; i++) { const j = i * 3, ph = mo.ph[i]; arr.array[j] = b[j] + Math.sin(t * 0.23 + ph) * 1.6; arr.array[j + 1] = b[j + 1] + Math.sin(t * 0.31 + ph * 1.7) * 0.9; arr.array[j + 2] = b[j + 2] + Math.cos(t * 0.19 + ph * 0.6) * 1.6; }
      arr.needsUpdate = true; mo.mat.opacity = 0.20 + 0.08 * Math.sin(t * 0.7);
    }
    if (DOG.root && !DOG.npc) { if (!tryAttachSharkDog()) buildSharkFallback(); }
    if (DOG.npc) { try { if (typeof chJazzyNpcTick === 'function') chJazzyNpcTick(DOG.npc, t); } catch (e) { } }
    dogTick(dt);
    if (AR.guards) for (let i = 0; i < AR.guards.length; i++) { const g = AR.guards[i]; g.char.position.y = Math.abs(Math.sin(t * 1.3 + g.ph)) * 0.012; g.char.rotation.z = Math.sin(t * 0.8 + g.ph) * 0.012; }
  }
  function setGate(id, on) { if (!AR.gates) return; for (let i = 0; i < AR.gates.length; i++) if (AR.gates[i].id === id) AR.gates[i].target = on ? 1 : 0; }

  /* prewarm during the staged loader: build the arena + compile materials in a hidden warm render */
  try {
    if (!W.__prewarm) W.__prewarm = [];
    const PW = { snapped: false, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 72, bg: null, fog: null, far: 60, worldVis: true, gv: false, bv: false };
    W.__prewarm.push({
      lazy: true, lazyPrio: 4,
      run: async () => {
        try { await new Promise((res) => { let n = 0; const t0 = Date.now(); const iv = setInterval(() => { if ((typeof chJazzyReady === 'function' && chJazzyReady()) || Date.now() - t0 > 2200) { clearInterval(iv); res(); } else if (++n > 40) { clearInterval(iv); res(); } }, 90); }); } catch (e) { }
        try { ensureArena(); } catch (e) { }
        try { gaBossOstPreload(); } catch (e) { }
      },
      show: () => {
        try {
          if (PW.snapped || !AR.group) return; PW.snapped = true;
          PW.pos.copy(camera.position); PW.quat.copy(camera.quaternion); PW.fov = camera.fov; PW.bg = scene.background; PW.fog = scene.fog; PW.far = camera.far;
          PW.worldVis = (typeof worldRoot !== 'undefined' && worldRoot) ? worldRoot.visible : true;
          if (typeof worldRoot !== 'undefined' && worldRoot) worldRoot.visible = false;
          AR.group.visible = true; scene.background = new THREE.Color(0x1a1218); scene.fog = new THREE.FogExp2(0xc9865f, 0.0038); camera.far = 330; camera.updateProjectionMatrix();
          camera.position.set(CX + 0.5, 12, CZ + 27); camera.lookAt(CX, 4.5, CZ); camera.updateMatrixWorld(true);
          if (GR.root) { PW.gv = GR.root.visible; GR.root.visible = true; placeChamp(CX, CZ - 3, 0, 0); champAnim(0.016); }
          if (BR.root) { PW.bv = BR.root.visible; BR.root.visible = true; BULL.x = CX + 3; BULL.z = CZ + 3; bullApplyPose(BULL, 0.016); }
        } catch (e) { }
      },
      hide: () => {
        try {
          if (!PW.snapped) return; PW.snapped = false;
          AR.group.visible = false;
          if (typeof worldRoot !== 'undefined' && worldRoot) worldRoot.visible = PW.worldVis;
          scene.background = PW.bg; scene.fog = PW.fog; camera.far = PW.far; camera.updateProjectionMatrix();
          camera.position.copy(PW.pos); camera.quaternion.copy(PW.quat); camera.fov = PW.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
          if (GR.root) GR.root.visible = false; if (BR.root) BR.root.visible = false; if (AR.champShadow) AR.champShadow.visible = false; if (AR.bullShadow) AR.bullShadow.visible = false;
        } catch (e) { }
      }
    });
  } catch (e) { }

  /* ================================================================================================================
     18. STORY FLOW — knockout ambush, colosseum intro, round loop, defeat overlay, camera helpers
     ================================================================================================================ */
  const _look = new THREE.Vector3();
  function setCineCam(lx, ly, lz, tx, ty, tz, roll, fov) {
    camera.position.set(CX + lx, ly, CZ + lz); _look.set(CX + tx, ty, CZ + tz); camera.lookAt(_look);
    if (roll) camera.rotateZ(roll);
    const f = fov || 60; if (Math.abs(camera.fov - f) > 0.05) { camera.fov = f; camera.updateProjectionMatrix(); }
  }
  function blendCam(k, lx, ly, lz) { // blend a cinematic shot position toward the first-person eye
    if (k <= 0.0005) return; const ex = player.x, ey = player.y + 1.62, ez = player.z;
    camera.position.set(lerp(camera.position.x, ex, k), lerp(camera.position.y, ey, k), lerp(camera.position.z, ez, k));
  }

  /* ================================================================================================================
     18a. KNOCKOUT AMBUSH (first-person bat cutscene)
     ================================================================================================================ */
  const AMB = { on: false, t: 0, goon: null, char: null, P: null, pose: null, act: null, hitDone: false, sx: 0, sz: 0, mx: 0, mz: 0, yaw0: 0, gyaw: 0, toYaw: 0, cf1: false, cf2: false, cf3: false, cf4: false, spinYaw: 0 };
  function hideAmbushGoon() {
    if (AMB.goon && AMB.goon.parent) AMB.goon.parent.remove(AMB.goon);
    AMB.goon = null; AMB.char = null; AMB.P = null; AMB.pose = null; AMB.act = null; AMB.on = false;
  }
  function beginAmbush(src) {
    if (antivirusActive()) { GS.lastAmbushFail = 'antivirus'; return false; }   // ANTIVIRUS ending: the house stays ordinary, no ambush / colosseum story
    if (GS.active || AMB.on) { GS.lastAmbushFail = 'busy:' + (GS.active ? 'gsActive' : 'ambOn'); return false; }
    if (!GS.arenaReady || !AR.group) { try { ensureArena(); } catch (e) { } }
    if (!AR.group) { GS.lastAmbushFail = 'noArena'; return false; }
    if (typeof playing === 'undefined' || !playing) { GS.lastAmbushFail = 'notPlaying'; return false; }
    if (typeof document !== 'undefined' && document.hidden) { GS.lastAmbushFail = 'hidden'; return false; }
    GS.lastAmbushFail = '';
    // close a legacy PvP arena session first (restores its saved position/environment cleanly)
    try { const col = W.__colosseum; if (col && typeof col.active === 'function' && col.active()) col.exit(); } catch (e) { }
    if (GS.envOn) { try { setArenaEnv(false); } catch (e) { } }
    if (!GS.saved) GS.saved = { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch };
    // No attacker is ever spawned or shown: the viewpoint simply keeps walking forward, then the hit lands "out of nowhere".
    AMB.on = true; AMB.t = 0; AMB.goon = null; AMB.char = null; AMB.P = null; AMB.pose = null; AMB.act = null;
    AMB.hitDone = false; AMB.sx = player.x; AMB.sz = player.z; AMB.yaw0 = player.yaw; AMB.pitch0 = player.pitch || -0.04;
    AMB.cf1 = false; AMB.cf2 = false; AMB.cf3 = false; AMB.cf4 = false; AMB.spinYaw = 0;
    // cinematic state
    GS._hpKey = ''; GS._hpAnchor = null;
    GS.active = true; GS.mode = 'ambush'; GS.modeT = 0; GS.t = 0; GS.cf = 0; GS.lockMove = true; GS.excite = 0.05; GS.fearT = 0;
    GS.victoryAwarded = false; GS.wasThird = false; GS.phase = 0; GS.round = 1; GS.bossCutKind = ''; GS.defeatPending = false; GS.defeatShown = false; GS.victoryHintOn = false; GS.skipRoundTarget = 0;
    rootOn(true); setCine(true); letterbox(true); showSkip(false); cap('', ''); flashFx('rgba(0,0,0,0)', 10, 0);
    try { UI.stars.classList.remove('on'); UI.bonk.classList.remove('pop'); UI.later.style.opacity = '0'; UI.later.style.visibility = 'hidden'; } catch (e) { }
    lockKeys(); fadeTo(0, 0);
    try { gsfx('stingShort', 0.55); } catch (e) { }
    gaMusicStart('intro'); gaCrowdStart(); gaCrowdSet(0.04);
    return true;
  }
  function ambushTick(dt) {
    const A = AMB; A.t += dt; const t = A.t; lockKeys();
    const HIT_T = 1.08;
    const sway = Math.sin(t * 7.1), bob = Math.abs(Math.sin(t * 7.1));
    if (t < HIT_T) {
      // ordinary walking POV: facing the player's own forward direction, gentle step bob; nothing behind or beside is shown
      const bx = Math.cos(A.yaw0) * sway * 0.018;
      camera.position.set(player.x + bx, player.y + 1.62 + bob * 0.032, player.z - Math.sin(A.yaw0) * sway * 0.018);
      camera.rotation.set(A.pitch0 + Math.sin(t * 3.55) * 0.006, A.yaw0 + sway * 0.009, sway * 0.015, 'YXZ');
      if (!A.cf1 && t >= 0.42) { A.cf1 = true; try { gsfx('batWhoosh', 0.5); } catch (e) { } }
    } else {
      if (!A.hitDone) {
        A.hitDone = true;
        flashFx('#ffffff', 460, 0.95); gsfx('bonk', 1.0); retrigger(UI.bonk, 'pop'); UI.stars.classList.add('on');
        GS.shake = Math.max(GS.shake, 1.55); GS.hurtVig = 0.9;
        try { if (typeof screenFxPulse === 'function') { screenFxPulse('glitch', 0.85); screenFxPulse('flash', 1.05); } } catch (e) { }
        try { if (typeof vmPlay === 'function') vmPlay('flinch', 0.32, 1); } catch (e) { }
      }
      const ft = t - HIT_T;
      const fall = sm(Math.min(1, ft / 0.55)), out = eOut(Math.min(1, ft / 0.46));
      const eyeY = lerp(1.62, 0.3, out) + Math.sin(Math.min(1, ft / 0.7) * PI) * 0.06;
      camera.position.set(player.x, player.y + eyeY, player.z);
      camera.rotation.set(lerp(A.pitch0, 0.58, fall) + (ft < 0.14 ? (0.14 - ft) * 2.0 : 0), A.yaw0 + lerp(0, 0.26, fall), lerp(0, 1.0, fall), 'YXZ');
      if (ft >= 0.11 && !A.cf2) { A.cf2 = true; try { gsfx('thud', 0.85); } catch (e) { } }
      if (ft >= 0.3 && !A.cf3) { A.cf3 = true; try { gsfx('sting', 0.75); } catch (e) { } }
      // stars orbit around the screen centre
      if (t < 2.6) {
        const st = ft, rr = 120 + 34 * Math.min(1, st / 0.4) + Math.sin(t * 4) * 14;
        for (let i = 0; i < UI.starEls.length; i++) {
          const a = st * 4.4 + i * (TAU / UI.starEls.length), x = Math.cos(a) * rr, y = Math.sin(a) * rr * 0.5;
          UI.starEls[i].style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) rotate(' + (st * 240 * (i % 2 ? 1 : -1) + i * 40).toFixed(0) + 'deg) scale(' + (0.7 + 0.3 * Math.sin(a + 1)).toFixed(2) + ')';
          UI.starEls[i].style.opacity = String(Math.min(1, st * 4));
        }
      }
      // quick fade to black, then the 'later' title card
      if (t < 2.25) { try { UI.fade.style.transition = 'none'; UI.fade.style.background = '#000'; UI.fade.style.opacity = String(sm(Math.max(0, Math.min(1, (t - 1.35) / 0.72)))); } catch (e) { } }
      if (t >= 2.15 && !A.cf4) { A.cf4 = true; letterbox(false); cap('', ''); try { UI.stars.classList.remove('on'); UI.bonk.classList.remove('pop'); UI.later.style.visibility = 'visible'; } catch (e) { } try { gsfx('drum', 0.5); } catch (e) { } }
      if (t >= 2.25) { try { UI.later.style.opacity = String(sm(Math.max(0, Math.min(1, (t - 2.3) / 0.5))) * (1 - sm(Math.max(0, Math.min(1, (t - 3.9) / 0.4))))); } catch (e) { } }
      if (t >= 4.3) {
        try { UI.later.style.opacity = '0'; UI.fade.style.transition = 'none'; UI.fade.style.opacity = '1'; } catch (e) { }
        hideAmbushGoon();
        try { enterArenaStage(); } catch (e) { }
        beginIntro(true);
      }
    }
  }

  /* ================================================================================================================
     18b. COLOSSEUM STAGE ENTRY + INTRO CUTSCENE
     ================================================================================================================ */
  function resetCaches() { if (!AR.caches) return; for (let i = 0; i < AR.caches.length; i++) { const c = AR.caches[i]; c.taken = false; c.axe.visible = true; c.glow.visible = true; } }
  function resetChampionState() {
    BS.act = 'idle'; BS.actT = 0; BS.dur = 0; BS.hitT = 0; BS.variant = 0; BS.hitDone = false; BS.comboLeft = 0; BS.cd = 1; BS.axesLeft = 3; BS.cacheIdx = 0; BS.cacheTarget = null; BS.nextAxeT = 0;
    BS.flinchT = 0; BS.flashT = 0; BS.invuln = 0; BS.airCd = 0; BS.airLocked = false; BS.mounted = false; BS.hold = false; BS.kneel = 0; BS.chargeGlow = 0; BS.deadT = 0; BS.deathK = 0; BS.y = 0; BS.speed = 0; BS.walkPh = 0; BS.leap.on = false; BS.leap.t = 0; BS.leap.locked = false; BS.leap.hit = false; BS.bullLean = 0;
    setChampWeapon('none');
    try { if (GR.helm && GR.helm.parent !== GR.head) GR.head.add(GR.helm); GR.helm.position.set(0, 0, 0); GR.helm.rotation.set(0, 0, 0); GR.helm.visible = true; if (GR.plume) { GR.plume.position.set(0, 0, 0); GR.plume.rotation.set(0, 0, 0); GR.plume.visible = true; } } catch (e) { }
    try { VIC.helmOn = false; VIC.helmDone = false; VIC.rests = 0; VIC.dropped = false; } catch (e) { }
    try { if (AR.restAxe) AR.restAxe.visible = false; } catch (e) { }
  }
  function enterArenaStage() {
    ensureArena();
    // remember the third-person preference and force first person (the arena camera is tuned for FP + cinematics)
    try { if (typeof thirdPerson !== 'undefined' && thirdPerson) { GS.wasThird = true; setThirdPerson(false); } } catch (e) { }
    setArenaEnv(true);
    clearPickups(); cancelThrownAxes(); cancelAirBolts(); cancelThrownAxes(); clearBleed(); clearBlur();
    try { if (typeof THROWN !== 'undefined' && typeof clearThrownWeapons === 'function') clearThrownWeapons(); } catch (e) { }
    try { resetSelf(); } catch (e) { if (FIGHT) { FIGHT.hp = maxHp(); FIGHT.wpn = ''; FIGHT.dead = false; FIGHT.downed = false; } }
    player.x = CX; player.z = CZ + SPAWN_PZ; player.y = 0; player.vx = 0; player.vz = 0; player.vy = 0; player.yaw = 0; player.pitch = -0.025; player.onGround = true; yVis = 0;
    try { if (typeof MOVE !== 'undefined' && MOVE) { MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.invuln = 0; MOVE.blocking = false; MOVE.stunT = 0; MOVE.guardBreak = 0; } } catch (e) { }
    try { if (typeof seated !== 'undefined' && seated) { seated = false; sitBlend = 0; } } catch (e) { }
    GS.excite = 0.2; GS.shake = 0; GS.hurtVig = 0; GS.bleed.t = 0; GS.bleed.acc = 2; GS.defeatPending = false; GS.defeatShown = false; GS.round = 1; GS.phase = 0;
    resetChampionState(); resetCaches(); resetBreakables(); bullReset(); resetSharkDog();
    try { miniCleanupAll(true); } catch (e) { }
    if (GR.root) GR.root.visible = false; if (AR.champShadow) AR.champShadow.visible = false; BS.mounted = false;
    despawnOpponent(); setGate('N', 0); setGate('E', 0); setGate('S', 0); setGate('W', 0);
    try { document.body.classList.add('glad-active'); } catch (e) { }
  }
  function cleanupReturnAfterStory() {
    // called when victory ends (or on abort): clear HUD/DOM states + overlays + audio + canvas filters
    try { UI.defeat.classList.remove('on'); UI.victory.classList.remove('on'); UI.vicHint.classList.remove('on'); UI.bleed.classList.remove('on'); UI.victory.querySelector('.gv-card').style.opacity = ''; } catch (e) { }
    try { showCard('', '', '', '', false); countShow(''); } catch (e) { }
    hudHideAll(); letterbox(false); showSkip(false); cap('', ''); rootOn(false);
    try { if (flashAnim && flashAnim.cancel) flashAnim.cancel(); UI.flash.style.opacity = '0'; } catch (e) { }
    try { UI.vig.style.opacity = '0'; UI.haki.style.opacity = '0'; } catch (e) { }
    try { UI.stars.classList.remove('on'); UI.bonk.classList.remove('pop'); UI.later.style.opacity = '0'; UI.later.style.visibility = 'hidden'; } catch (e) { }
    try { UI.fade.style.transition = 'opacity 350ms ease'; UI.fade.style.opacity = '0'; UI.fade.style.background = '#000'; } catch (e) { }
    try { document.body.classList.remove('glad-active', 'glad-cine-on', 'cas-mine-on'); } catch (e) { }
    try { if (W.__cutscene) W.__cutscene.active = false; } catch (e) { }
    try { setCine(false); } catch (e) { }
    try { if (typeof viewG !== 'undefined' && viewG) viewG.visible = true; } catch (e) { }
    try { if (typeof screenFxReset === 'function') screenFxReset(); } catch (e) { }
    try { if (W.__canvasFx) { W.__canvasFx.impact = ''; W.__canvasFx.drug = ''; W.__canvasFx.apply(); } } catch (e) { }
    try { renderer.domElement.style.filter = ''; renderer.domElement.style.transition = ''; renderer.domElement.style.transform = ''; } catch (e) { }
    try { if (CS && CS.stage) CS.stage.visible = false; } catch (e) { }
    GS._fearWasOn = false; GS._vigWasOn = false;
    GS.cineOn = false; GS.lockMove = false; GS.bleed.t = 0; GS.shake = 0; GS.hurtVig = 0; GS.excite = 0; GS.fearT = 0; GS.blurT = 0; clearBlur(); GS.photo = null;
  }

  // start the colosseum intro cutscene (fromBlack: fades in from an existing black screen, e.g. after the knockout)
  function beginIntro(fromBlack) {
    if (antivirusActive()) return;
    rootOn(true); setCine(true); letterbox(true); showSkip(true); cap('', ''); clearFloats(); GS.photo = null;
    GS.mode = 'intro'; GS.modeT = 0; GS.t = 0; GS.cutT = 0; GS.cf = 0; GS.skipArmed = false; GS.lockMove = true;
    fadeTo(1, 0); // start black, the tick fades in
    GS.introFromBlack = !!fromBlack;
    gaMusicStart('intro'); gaCrowdStart(); gaCrowdSet(0.25); crowdCheer(0.7, 2.2);
    setGate('N', 0); setGate('E', 0); setGate('S', 0); setGate('W', 0);
    // round-1 opponent waits behind the north gate
    GS.round = 1;
    try { resetSelf(); } catch (e) { }
    player.x = CX; player.z = CZ + SPAWN_PZ; player.y = 0; player.vx = 0; player.vz = 0; player.yaw = 0; player.pitch = -0.02;
    spawnOpponent(1);
    despawnOpponent();
    if (GR.root) GR.root.visible = false; if (AR.champShadow) AR.champShadow.visible = false; bullReset();
    setCineCam(9, 25, 34, 0, 4, 0, 0, 56);
  }
  function introTick(dt) {
    GS.t += dt; lockKeys();
    const T = GS.t;
    // fade in from black over the first 1.3 s
    try { UI.fade.style.transition = 'none'; UI.fade.style.background = '#000'; UI.fade.style.opacity = String(1 - sm(Math.max(0, Math.min(1, T / 1.35)))); } catch (e) { }
    if (T < 3.6) {
      // shot A: crane over the tiers toward the arena floor
      const u = sm(T / 3.6);
      setCineCam(lerp(11, 1.5, u), lerp(27, 16, u), lerp(36, 31, u), lerp(0, -6, u), lerp(3, 5.5, u), 0, -0.03 * Math.sin(u * PI), 56);
    } else if (T < 9.4) {
      // shot B: the VIP box ? the Loan Shark holds court
      const u = sm((T - 3.6) / 5.8);
      setCineCam(lerp(-14.9, -17.35, u), lerp(7.45, 6.95, u), lerp(2.7, -1.9, u), -21.95, 6.72, 0.45, 0.015, 39);
    } else if (T < 14.8) {
      // shot C: behind the challenger, looking across the sand at the north gate
      const u = sm((T - 9.4) / 5.4);
      setCineCam(lerp(3.8, 1.6, u), lerp(3.5, 2.7, u), lerp(19.6, 16.4, u), lerp(0, 0, u), lerp(2.4, 2.0, u), lerp(-6, -11.5, u), 0, 62);
    } else {
      // shot D: whip back into first person behind the player
      const u = sm(Math.min(1, (T - 14.8) / 1.5));
      setCineCam(lerp(1.6, 0, u), lerp(2.7, 1.62, u), lerp(16.4, SPAWN_PZ, u), 0, lerp(2.0, 1.62, u), lerp(-11.5, -16, u), 0, lerp(62, 72, u));
    }
    // captions / staging cues (slow ~3 s per line so they are easy to read)
    if (T >= 0.9 && GS.cf < 1) { GS.cf = 1; }
    if (T >= 4.0 && GS.cf < 2) { GS.cf = 2; cap('LOAN SHARK', '"Rise and shine, buddy. Welcome to my colosseum ? you\'ve been kidnapped!"'); try { gaVoice(VOICE.sharkIntro, 0.9); } catch (e) { } gsfx('drum', 0.45); }
    if (T >= 7.0 && GS.cf < 3) { GS.cf = 3; cap('LOAN SHARK', '"You said you weren\'t paying me back. So I\'m taking bets on your life instead."'); try { gaVoice(VOICE.sharkBack, 0.95); } catch (e) { } }
    if (T >= 9.9 && GS.cf < 4) { GS.cf = 4; cap('LOAN SHARK', '"' + ROUNDS.length + ' sorry fools want you dead. Beat them all..."'); setGate('N', 1); gsfx('drum', 0.6); crowdCheer(0.55, 1.4); }
    if (T >= 12.9 && GS.cf < 5) { GS.cf = 5; cap('LOAN SHARK', '"...then you get to meet my champion."'); try { gaVoice(VOICE.sharkIntro, 0.85); } catch (e) { } }
    if (T >= 15.9 && GS.cf < 6) { GS.cf = 6; cap('', 'SURVIVE ' + ROUNDS.length + ' ROUNDS ? THEN FACE THE CHAMPION'); }
    if (T >= 18.5 && GS.cf < 7) { GS.cf = 7; cap('', ''); letterbox(false); showSkip(false); }
    if (T >= 18.9) finishIntro();
  }
  /* ================================================================================================================
     18c. ROUND LOOP - intro card + countdown, live fight, win transition, defeat overlay + retry
     ================================================================================================================ */
  function startRound(n, skipCount) {
    n = Math.max(1, Math.min(ROUNDS.length, n | 0)); if (!GS.arenaReady) ensureArena();
    if (n >= ROUNDS.length) { // ROUND 9: THE KOTELTANCOS miniboss (entrance cutscene unless skipped / debug / retry)
      GS.round = ROUNDS.length; GS.phase = 0;
      if (skipCount) startMiniCombat(1, { fromIntro: false });
      else startMiniIntro();
      return;
    }
    GS._hpKey = ''; GS._hpAnchor = null;
    GS.round = n; GS.phase = 0; GS.defeatPending = false; GS.defeatShown = false; GS.roundFightT = 0; GS.roundEndT = 0; GS.warnedDrop = false;
    GS.mode = 'roundIntro'; GS.modeT = 0; GS.cf = 0; GS.t = 0; GS.cutT = 0; GS.cdShown = -1; GS.lockMove = true; GS.shake = 0; GS.hurtVig = 0; GS.excite = 0.3;
    clearPickups(); cancelThrownAxes(); cancelAirBolts(); cancelThrownAxes(); clearBleed(); clearBlur(); clearPickups();
    try { miniCleanupAll(true); } catch (e) { }
    bullReset(); resetCaches(); resetBreakables(); resetSharkDog(); resetChampionState(); if (GR.root) GR.root.visible = false; if (AR.champShadow) AR.champShadow.visible = false;
    if (BR.root) BR.root.visible = false;
    try { resetSelf(); } catch (e) { if (FIGHT) { FIGHT.hp = maxHp(); FIGHT.wpn = ''; FIGHT.dead = false; FIGHT.downed = false; } }
    player.x = CX; player.z = CZ + SPAWN_PZ; player.y = 0; player.vx = 0; player.vz = 0; player.vy = 0; player.yaw = 0; player.pitch = -0.025; player.onGround = true; yVis = 0;
    try { if (typeof MOVE !== 'undefined' && MOVE) { MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.invuln = 0; MOVE.blocking = false; MOVE.stunT = 0; MOVE.guardBreak = 0; } } catch (e) { }
    try { if (typeof vmPlay === 'function') vmPlay('ready', 0.34, 0.5); } catch (e) { }
    const op = spawnOpponent(n);
    GS.dmgMul = DMG_MUL_OPP;
    rootOn(true); setCine(false); letterbox(false); cap(''); showSkip(false); fadeTo(0, 0);
    try { UI.defeat.classList.remove('on'); UI.victory.classList.remove('on'); UI.vicHint.classList.remove('on'); } catch (e) { }
    if (AR.group) AR.group.visible = true;
    hudShow(true); phpShow(true);
    showCard('ROUND ' + n + ' / ' + ROUNDS.length, op.def.name, op.def.title, op.def.style + ' · ' + op.def.tag, true);
    gaMusicStart('fight'); crowdCheer(0.35, 1.2); gsfx('drum', 0.7);
    setGate('N', 1); GS.gateCloseT = 1.1;
    hudSetBoss(op.def.name, op.def.title, 1, { round: 'ROUND ' + n + ' / ' + ROUNDS.length, arrow: '', phase: '', axe: '', foe: '', foeHot: false });
    hudSetPlayer();
    if (skipCount) beginFightQuick();
  }
  function roundIntroTick(dt) {
    GS.cutT += dt; lockKeys(); const t = GS.cutT;
    if (GS.gateCloseT > 0) { GS.gateCloseT -= dt; if (GS.gateCloseT <= 0) setGate('N', 0); }
    if (t >= 0.72 && GS.cf < 1) { GS.cf = 1; showCard('', '', '', '', false); }
    const times = [0.35, 0.9, 1.45, 2.0], labels = ['3', '2', '1', 'FIGHT!'];
    for (let i = 0; i < 4; i++) if (t >= times[i] && GS.cdShown < i) { GS.cdShown = i; countShow(labels[i], i === 3); gsfx(i === 3 ? 'go' : 'count', i === 3 ? 0.9 : 0.8); if (i === 3) { GS.shake = Math.max(GS.shake, 0.3); crowdCheer(0.8, 1.3); } }
    if (t >= 2.02) { GS.mode = 'fight'; GS.modeT = 0; GS.roundFightT = 0; GS.cf = 0; GS.lockMove = false; GS.cutT = 0; }
  }
  function beginFightState() {
    GS.mode = 'fight'; GS.modeT = 0; GS.roundFightT = 0; GS.cf = 0; GS.lockMove = false; GS.cutT = 0;
    setCine(false); rootOn(true); hudShow(true); phpShow(true);
  }
  function fightTick(dt) {
    GS.roundFightT += dt; const t = GS.roundFightT, op = GS.op;
    if (t > 0.72 && GS.cf < 77) { GS.cf = 77; countShow(''); }
    if (GS.gateCloseT > 0) { GS.gateCloseT -= dt; if (GS.gateCloseT <= 0) setGate('N', 0); }
    if (!GS.pickupsSpawned && t >= WEAPON_DROP_T) { GS.pickupsSpawned = true; spawnPickups(op.def.weapons); banner('WEAPONS DROPPED', 'MELEE ONLY · FAIR AND SQUARE', 1300); floatNum('WEAPONS DROPPED!', 'info', 50, 30); }
    if (!GS.warnedDrop && t >= WEAPON_DROP_T - 0.8) { GS.warnedDrop = true; floatNum('WEAPONS IN 0.8s...', 'info', 50, 32); }
    pickupsTick(dt);
    tickBleed(dt);
    if (GS.mode !== 'fight') return;                 // player may have died from bleed
    oppTick(dt);
    if (GS.mode !== 'fight') { hudSetPlayer(); return; }
    hudSetPlayer();
    hudSetBoss(op.def.name, op.def.title, op.hp / op.maxHp, { round: 'ROUND ' + GS.round + ' / ' + ROUNDS.length, arrow: '', phase: '', axe: '', foe: op.enraged ? 'ENRAGED' : (op.blocking ? 'GUARDING' : (op.weapon ? 'ARMED' : '')), foeHot: op.enraged });
  }
  function winRound() {
    if (GS.mode !== 'fight' && GS.mode !== 'miniFight') return;
    const wasMini = GS.mode === 'miniFight';
    GS.mode = 'roundWin'; GS.modeT = 0; GS.cutT = 0; GS.cf = 0; GS.lockMove = true; GS.roundEndReason = 'win';
    clearPickups(); countShow(''); showCard('', '', '', '', false);
    if (wasMini) { try { cap(''); letterbox(false); showSkip(false); setCine(false); } catch (e) { } try { teleArrowSet(false); teleRingSet(false); mtelClearAll(); } catch (e) { } try { ropeGlowSet('B', 0); ropeDeform('B', 0, 0, 0.16); } catch (e) { } }
    const last = GS.round >= ROUNDS.length;
    banner('ROUND ' + GS.round + ' CLEAR', last ? 'THE CHAMPION AWAITS' : 'NEXT · ' + ROUNDS[GS.round].name + ' — ' + ROUNDS[GS.round].title, 1700);
    gsfx('horn', 0.85); crowdCheer(wasMini ? 1.0 : 0.9, 1.8);
    if (wasMini && MINI.root) spawnRing(MINI.x - CX, MINI.z - CZ, 0.6, 5.0, 0.6, 0xffe2a0, 0.85);
    else if (GS.op) spawnRing(GS.op.x - CX, GS.op.z - CZ, 0.6, 5.0, 0.6, 0xffe2a0, 0.85);
    try { if (typeof FIGHT !== 'undefined' && FIGHT) { FIGHT.hp = Math.min(maxHp(), FIGHT.hp + maxHp() * 0.15); } } catch (e) { }
  }
  function roundWinTick(dt) {
    GS.cutT += dt; lockKeys(); if (GS.op) oppTick(dt);
    else if (GS.round >= ROUNDS.length && MINI.state === 'dead' && MINI.root) { MINI.deadT += dt; miniPoseDeath(Math.min(3.2, MINI.deadT)); miniSaberTick(dt); miniTrailsTick(dt); }
    if (GS.cutT >= 2.7) { if (GS.round >= ROUNDS.length) startBossIntro(); else startRound(GS.round + 1); }
  }
  function onPlayerDefeated() {
    if (GS.defeatPending) return;
    GS.defeatPending = true; GS.lockMove = true;
    if (FIGHT) { FIGHT.hp = 0; FIGHT.atk.on = false; FIGHT.buffer = null; }
    try { if (typeof vmPlay === 'function') vmPlay('flinch', 999, 1); } catch (e) { }
    const wasMini = GS.mode === 'miniFight';
    clearPickups(); countShow(''); showCard('', '', '', '', false); clearBleed(); clearAirBoltsSoft();
    GS.mode = 'defeat'; GS.modeT = 0; GS.defeatT = 0; GS.defeatShown = false; GS.cf = 0; GS.lockMove = true;
    GS.retryPhase = Math.max(1, GS.phase || 1);
    if (wasMini) { try { miniCleanupAll(true); } catch (e) { } }
    gaMusicStop(0.7); try { gsfx('lose', 0.95); } catch (e) { }
    setCine(true); letterbox(false); showSkip(false); cap('', ''); hudHideAll(); clearFloats();
    try { UI.bleed.classList.remove('on'); } catch (e) { }
  }
  function clearAirBoltsSoft() { cancelAirBolts(); cancelThrownAxes(); }
  function showDefeatOverlay() {
    GS.defeatShown = true;
    const isBoss = GS.phase >= 1, p = GS.retryPhase || 1;
    let k, s, prim, alt;
    if (!isBoss) {
      const op = GS.op, def = op ? op.def : ROUNDS[GS.round - 1];
      k = 'ROUND ' + GS.round + ' OF ' + ROUNDS.length;
      s = '"' + def.name + ' - ' + def.title + '" stands over you.';
      prim = 'RETRY ROUND ' + GS.round; alt = 'RESTART GAUNTLET';
    } else {
      k = 'THE CHAMPION · PHASE ' + p + ' OF 3';
      s = 'THE CHAMPION STANDS OVER YOU.';
      prim = 'RETRY PHASE ' + p; alt = 'RESTART BOSS · PHASE 1';
    }
    setText(UI.defeatK, k); setText(UI.defeatT, 'YOU HAVE FALLEN'); setText(UI.defeatS, s);
    UI.defeatBtns.innerHTML = '';
    const mk = (label, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = label; b.onclick = (e) => { e.stopPropagation(); fn(); }; UI.defeatBtns.appendChild(b); return b; };
    mk(prim, 'primary', () => retryDefeat('current')); mk(alt, 'alt', () => retryDefeat('full'));
    try { UI.defeat.classList.add('on'); } catch (e) { }
    GS.retryPrimary = prim;
  }
  function hideDefeatOverlay() { try { UI.defeat.classList.remove('on'); } catch (e) { } GS.defeatPending = false; GS.defeatShown = false; GS.defeatT = 0; }
  function retryDefeat(kind) {
    if (GS.mode !== 'defeat') return false;
    GS._hpKey = ''; GS._hpAnchor = null;
    hideDefeatOverlay();
    try { if (typeof resetSelf === 'function') resetSelf(); } catch (e) { if (FIGHT) { FIGHT.hp = maxHp(); FIGHT.dead = false; FIGHT.downed = false; } }
    try { if (typeof vmPlay === 'function') vmPlay('ready', 0.34, 1); } catch (e) { }
    if (GS.phase >= 1) { startBossPhase(kind === 'full' ? 1 : GS.retryPhase, true); }
    else {
      const full = kind === 'full', n = full ? 1 : GS.round;
      if (n >= ROUNDS.length) startRound(n, true);   // retry round 9 -> clean phase-1 miniboss without replaying the intro
      else startRound(n);
    }
    return true;
  }
  function defeatTick(dt) {
    GS.defeatT += dt; lockKeys(); const t = GS.defeatT;
    if (GS.mode !== 'defeat') return;
    if (GS.phase === 2 && BR.root && BR.root.visible) { bullApplyPose(BULL, dt); }
    const fall = sm(Math.min(1, t / 0.7)), eye = lerp(1.62, 0.34, eOut(Math.min(1, t / 0.65))) + Math.sin(Math.min(1, t / 0.85) * PI) * 0.06;
    camera.position.set(player.x, player.y + eye, player.z);
    camera.rotation.set(lerp(player.pitch, 0.34, fall), player.yaw, lerp(0, 1.02, fall), 'YXZ');
    if (t >= 1.1 && !GS.defeatShown) showDefeatOverlay();
  }

  /* ================================================================================================================
     19. CHAMPION BOSS FLOW — entrance cutscene, phase combat start, phase cutscenes, victory cutscene, return to room
     ================================================================================================================ */
  const VIC = { helmOn: false, helmDone: false, dropped: false, hx: 0, hy: 0, hz: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, rests: 0 };
  const LAND_SPOT = [BLADE_REST[0] - 0.7, BLADE_REST[1] - 0.9];   // where the champion lands beside the battleaxe
  function ensureRestAxe() {
    if (AR.restAxe || !AR.group) return;
    try {
      const a = buildBattleaxe(); a.position.set(BLADE_REST[0], 0.1, BLADE_REST[1]); a.rotation.set(0.25, 0.4, 0.42); a.visible = false; a.scale.setScalar(0.92); AR.group.add(a); AR.restAxe = a; gladNoCull(a);
    } catch (e) { }
  }

  /* ---------- Round 10 intro: the champion marches out of the north gate ---------- */
  function hakiBlast() {
    GS.fearT = 4.8; GS.fearMax = 4.8;
    GS.shake = Math.max(GS.shake, 1.35);
    try { flashFx('radial-gradient(ellipse at 50% 50%,rgba(255,255,255,.95) 0%,rgba(182,132,255,.55) 34%,rgba(62,22,124,.28) 58%,rgba(0,0,0,0) 82%)', 720, 0.92); } catch (e) { }
    try { gsfx('haki', 1.0); } catch (e) { }
    try { spawnRing(BS.x - CX, BS.z - CZ, 0.7, 17.0, 0.85, 0x9a6bff, 0.95); spawnDust(BS.x - CX, BS.z - CZ, 22, 2.6, 1.9, 0.4, 0.6); } catch (e) { }
    try { crowdCheer(0.35, 1.0); } catch (e) { }
    try { if (typeof screenFxPulse === 'function') { screenFxPulse('glitch', 0.5); screenFxPulse('flash', 0.55); } } catch (e) { }
  }
  function startBossIntro() {
    if (antivirusActive()) return;
    ensureArena(); ensureRestAxe();
    try { miniCleanupAll(true); } catch (e) { }
    try { miniFreeAbort(); } catch (e) { }
    if (AR.group) AR.group.visible = true;
    GS.mode = 'bossIntro'; GS.t = 0; GS.cutT = 0; GS.cf = 0; GS.phase = 0; GS.round = 10; GS.lockMove = true; GS.bossHold = true; BS.hold = true;
    GS.fearT = 0; GS.fearMax = 4.8;
    clearPickups(); cancelThrownAxes(); cancelAirBolts(); cancelThrownAxes(); clearBleed(); clearBlur(); despawnOpponent(); bullReset(); resetSharkDog(); resetCaches(); resetBreakables();
    try { resetSelf(); } catch (e) { }
    player.x = CX; player.z = CZ + SPAWN_PZ; player.y = 0; player.vx = 0; player.vz = 0; player.yaw = 0; player.pitch = -0.02; player.onGround = true; yVis = 0;
    resetChampionState();
    BS.x = CX; BS.z = CZ - 12.6; BS.y = 0; BS.yaw = 0; BS.speed = 0; BS.walkPh = 0; BS.act = 'emerge'; BS.actT = 0; BS.invuln = 99; setChampWeapon('none'); champVis(true); placeChamp(BS.x, BS.z, 0, 0);
    rootOn(true); setCine(true); letterbox(true); showSkip(true); cap('', ''); showCard('', '', '', '', false); countShow(''); fadeTo(0, 0); clearFloats(); GS.photo = null;
    hudHideAll(); try { UI.bleed.classList.remove('on'); } catch (e) { }
    setGate('N', 0); setGate('S', 0); setGate('E', 0); setGate('W', 0);
    gaMusicStop(0.2); if (!gaBossOstStart()) gaMusicStart('boss');
    gaCrowdStart(); crowdCheer(0.45, 1.4);
  }
  function bossIntroTick(dt) {
    GS.t += dt; lockKeys(); const T = GS.t;
    // champion slow walk-out (0.15..6.6 s), then plants his feet, roars and releases a Conqueror's Haki blast
    if (T < 6.6) {
      const u = Math.max(0, Math.min(1, (T - 0.15) / 6.45));
      BS.x = CX; BS.z = CZ - 3.4 - (1 - sm(u)) * 9.2; BS.yaw = 0; BS.y = 0; BS.speed = u < 1 ? 1.15 : 0; BS.walkPh += dt * (2.2 + 1.15 * 3.3) * (u > 0 && u < 1 ? 1 : 0); BS.act = 'emerge';
      placeChamp(BS.x, BS.z, 0, 0);
    } else {
      BS.speed = 0;
      if (BS.act !== 'roar') {
        bsSetAct('roar', 1.6); gsfx('roar', 1.0); GS.shake = Math.max(GS.shake, 0.9); crowdCheer(1.0, 2.0);
        spawnDust(BS.x - CX, BS.z - CZ, 12, 1.8, 1.5, 0.3, 0.5); spawnRing(BS.x - CX, BS.z - CZ, 0.6, 6.0, 0.7, 0xffcf90, 0.8);
        hakiBlast();
      }
      BS.actT += dt;
    }
    champAnim(dt);
    // camera: low tracking shot retreating ahead of him, then snap to first person while the Haki fear shivers the view
    if (T < 6.85) {
      const u = sm(T / 6.85);
      setCineCam(lerp(2.7, 1.15, u), lerp(1.95, 1.72, u), BS.z - CZ + lerp(6.6, 4.7, u), BS.x - CX, lerp(1.3, 1.55, u), BS.z - CZ, 0, lerp(50, 43, u));
    } else {
      setCineCam(0, 1.62, SPAWN_PZ, 0, 1.56, SPAWN_PZ - 12, 0, 66);
    }
    if (T >= 0.2 && GS.cf < 1) { GS.cf = 1; setGate('N', 1); }
    if (T >= 0.5 && GS.cf < 2) { GS.cf = 2; crowdCheer(0.9, 2.0); gsfx('drum', 0.8); }
    if (T >= 1.0 && GS.cf < 3) { GS.cf = 3; cap('LUDUS ANNOUNCER', '"AND NOW... YOUR UNDEFEATED CHAMPION!"'); }
    if (T >= 4.0 && GS.cf < 5) { GS.cf = 5; cap('LOAN SHARK', '"That\'s my champion. He\'s never lost. Good luck, buddy."'); try { gaVoice(VOICE.sharkIntro, 0.9); } catch (e) { } }
    if (T >= 6.85 && GS.cf < 6) { GS.cf = 6; cap('', ''); setGate('N', 0); }
    // title card slams in over the roar + first-person fear shot, then lifts just before the leap
    if (T >= 7.1 && GS.cf < 7) { GS.cf = 7; showCard('ROUND 10 / 10', 'THE CHAMPION', 'THE GOLDEN SKULL', '3 PHASES ? UNDEFEATED', true); }
    if (T >= 9.55 && GS.cf < 8) { GS.cf = 8; showCard('', '', '', '', false); }
    if (T >= 9.45 && GS.cf < 9) { GS.cf = 9; letterbox(false); showSkip(false); }
    if (T >= 10.55) finishBossIntro();
  }
  function finishBossIntro() {
    try { showCard('', '', '', '', false); } catch (e) { }
    cap(''); letterbox(false); showSkip(false); setGate('N', 0); fadeTo(0, 0); countShow('');
    beginBossCombat(1, { leap: true, fromIntro: true });
  }

  /* ---------- start live boss combat for a phase (phase 1: leap slam opening; 2: bull; 3: battleaxe) ---------- */
  function beginBossCombat(phase, opts) {
    opts = opts || {};
    try { miniCleanupAll(true); } catch (e) { }
    try { miniFreeAbort(); } catch (e) { }
    GS._hpKey = ''; GS._hpAnchor = null;
    hideDefeatOverlay(); GS.defeatPending = false; GS.defeatShown = false;
    GS.phase = phase; GS.round = 10; GS.mode = 'bossFight'; GS.modeT = 0; GS.cutT = 0; GS.roundFightT = 0; GS.cf = 0; GS.bossHold = false; BS.hold = false; GS.lockMove = false;
    GS.bossCutKind = ''; GS.defeatT = 0;
    clearPickups(); cancelThrownAxes(); cancelAirBolts(); cancelThrownAxes(); clearBleed(); clearBlur(); countShow(''); showCard('', '', '', '', false);
    rootOn(true); setCine(false); letterbox(false); cap(''); showSkip(false); fadeTo(0, 0); GS.lockMove = false;
    try { UI.defeat.classList.remove('on'); UI.victory.classList.remove('on'); UI.vicHint.classList.remove('on'); UI.bleed.classList.remove('on'); } catch (e) { }
    hudShow(true); phpShow(true);
    GS.pickupsSpawned = false; GS.warnedDrop = false; GS.gateCloseT = 0;
    if (phase === 1) {
      if (!opts.fromIntro) {
        try { resetSelf(); } catch (e) { if (FIGHT) { FIGHT.hp = maxHp(); FIGHT.wpn = ''; FIGHT.dead = false; FIGHT.downed = false; } }
        player.x = CX; player.z = CZ + SPAWN_PZ; player.y = 0; player.vx = 0; player.vz = 0; player.vy = 0; player.yaw = 0; player.pitch = -0.02; player.onGround = true; yVis = 0;
        resetChampionState();
      }
      try { if (MOVE) { MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.invuln = 0; MOVE.blocking = false; MOVE.stunT = 0; MOVE.guardBreak = 0; } } catch (e) { }
      bullReset(); if (BR.root) BR.root.visible = false; BS.mounted = false; BS.hold = false;
      BS.x = CX; BS.z = CZ - 3.4; BS.y = 0; BS.yaw = 0; BS.speed = 0; BS.cd = 0.6; BS.invuln = 0; BS.hp = BOSS_P1_HP; BS.maxHp = BOSS_P1_HP; BS.axesLeft = 3; BS.cacheIdx = 0; BS.airCd = 0;
      bsSetAct('idle', 0); setChampWeapon('none'); if (AR.restAxe) AR.restAxe.visible = false;
      champVis(true); if (GR.root) GR.root.rotation.x = 0; placeChamp(BS.x, BS.z, 0, 0);
      GS.bossDropAt = 4.0; GS.bossDropTypes = ['bat', 'wrench'];
      GS.excite = Math.max(GS.excite, 0.4);
      if (opts.leap !== false) champLeapStart();
    } else if (phase === 2) {
      BULL.alive = true; BULL.hp = BULL.maxHp = BULL_HP; BULL.deadT = 0;
      if (!opts.fromCut) {
        try { resetSelf(); } catch (e) { if (FIGHT) { FIGHT.hp = maxHp(); FIGHT.wpn = ''; FIGHT.dead = false; FIGHT.downed = false; } }
        player.x = CX; player.z = CZ + SPAWN_PZ; player.y = 0; player.vx = 0; player.vz = 0; player.vy = 0; player.yaw = 0; player.pitch = -0.02; player.onGround = true; yVis = 0;
        resetChampionState(); resetBreakables();
        BULL.x = CX; BULL.z = CZ - 8.2; BULL.yaw = PI; BULL.dirX = 0; BULL.dirZ = 1;
        if (AR.restAxe) AR.restAxe.visible = true;
      }
      try { if (MOVE) { MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.invuln = 0; MOVE.blocking = false; MOVE.stunT = 0; MOVE.guardBreak = 0; } } catch (e) { }
      bullSet('aim'); BULL.locked = false; BULL.hitDone = false; BULL.t = 0; if (BR.root) BR.root.visible = true;
      BS.mounted = true; BS.hold = false; BS.y = 0; BS.speed = 0; BS.hp = BULL.hp; BS.maxHp = BULL_HP; BS.act = 'idle'; BS.invuln = 0; BS.kneel = 0; setChampWeapon('none');
      champVis(true); if (AR.restAxe) AR.restAxe.visible = true;
      GS.bossDropAt = 2.2; GS.bossDropTypes = ['katana', 'sledge'];
      GS.excite = Math.max(GS.excite, 0.45);
    } else {
      BS.mounted = false; BS.hold = false; BS.invuln = 0; BS.airCd = 1.0; BS.kneel = 0; BS.chargeGlow = 0;
      if (!opts.fromCut) {
        try { resetSelf(); } catch (e) { if (FIGHT) { FIGHT.hp = maxHp(); FIGHT.wpn = ''; FIGHT.dead = false; FIGHT.downed = false; } }
        player.x = CX; player.z = CZ + SPAWN_PZ; player.y = 0; player.vx = 0; player.vz = 0; player.vy = 0; player.yaw = 0; player.pitch = -0.02; player.onGround = true; yVis = 0;
        resetChampionState(); resetBreakables(); bullReset(); if (BR.root) BR.root.visible = false;
        BS.x = CX + LAND_SPOT[0]; BS.z = CZ + LAND_SPOT[1];
        BS.yaw = Math.atan2(-(player.x - BS.x), -(player.z - BS.z));
      }
      try { if (MOVE) { MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.invuln = 0; MOVE.blocking = false; MOVE.stunT = 0; MOVE.guardBreak = 0; } } catch (e) { }
      BS.y = 0; BS.speed = 0; BS.hp = BOSS_P3_HP; BS.maxHp = BOSS_P3_HP; BS.cd = 0.85; bsSetAct('idle', 0);
      if (GR.root) { GR.root.visible = true; GR.root.rotation.x = 0; }
      champVis(true); if (AR.restAxe) AR.restAxe.visible = false; setChampWeapon('big'); placeChamp(BS.x, BS.z, BS.yaw, 0);
      GS.bossDropAt = 2.2; GS.bossDropTypes = ['sledge', 'katana'];
      GS.excite = Math.max(GS.excite, 0.45);
    }
    if (!GA_OST.playing) { if (!gaBossOstStart()) gaMusicStart('boss'); }
    try { if (GA.mu) GA.mu.bpm = phase === 3 ? 136 : (phase === 2 ? 122 : 128); } catch (e) { }
    crowdCheer(0.85, 1.6); gsfx('go', 0.8); gsfx('drum', 0.8);
    if (opts.heal) { try { if (FIGHT) FIGHT.hp = Math.min(maxHp(), FIGHT.hp + maxHp() * opts.heal); } catch (e) { } }
  }
  function bossFightTick(dt) {
    GS.roundFightT += dt; const t = GS.roundFightT;
    if (t > 0.72 && GS.cf < 77) { GS.cf = 77; countShow(''); }
    if (!GS.pickupsSpawned && t >= (GS.bossDropAt || 4.0)) { GS.pickupsSpawned = true; spawnPickups(GS.bossDropTypes || ['bat', 'crowbar']); banner('WEAPONS DROPPED', 'MELEE ONLY · FAIR AND SQUARE', 1300); floatNum('WEAPONS DROPPED!', 'info', 50, 30); }
    if (!GS.warnedDrop && t >= (GS.bossDropAt || 4.0) - 0.8 && t < (GS.bossDropAt || 4.0)) { GS.warnedDrop = true; floatNum('WEAPONS IN 0.8s...', 'info', 50, 32); }
    pickupsTick(dt);
    tickBleed(dt); if (GS.mode !== 'bossFight') return;
    if (GS.phase === 2) bullTick(dt);
    else { champBossTick(dt); if (BULL.state === 'dead' && BR.root && BR.root.visible) { BULL.deadT += dt; bullApplyPose(BULL, dt); } }
    if (GS.mode !== 'bossFight') { hudSetPlayer(); return; }
    thrownTick(dt); airBoltsTick(dt);
    hudSetPlayer();
    if (GS.phase === 1) hudSetBoss('THE CHAMPION', 'THE GOLDEN SKULL', BS.hp / BS.maxHp, { round: 'ROUND 10 / 10', arrow: 'BOSS', phase: 'PHASE 1 / 3', bull: false, axe: BS.axesLeft > 0 ? ('THROWING AXES ×' + BS.axesLeft) : 'AXES DEPLETED', axeHot: BS.axesLeft > 0 && BS.act === 'aimThrow', foe: '' });
    else if (GS.phase === 2) hudSetBoss('ARMORED BULL', 'STEED OF THE CHAMPION', BULL.hp / BULL.maxHp, { round: 'ROUND 10 / 10', arrow: 'BOSS', phase: 'PHASE 2 / 3', bull: true, axe: BULL.state === 'stunned' ? ('STUNNED ' + Math.max(0, BULL.stunDur - BULL.t).toFixed(1) + 's') : (BULL.state === 'charge' ? 'CHARGING!' : (BULL.state === 'aim' ? (BULL.locked ? 'LOCKED ON' : 'LOCKING ON...') : '')), axeHot: BULL.state === 'stunned' || BULL.state === 'charge', foe: '' });
    else hudSetBoss('THE CHAMPION', 'THE GOLDEN SKULL', BS.hp / BS.maxHp, { round: 'ROUND 10 / 10', arrow: 'BOSS', phase: 'PHASE 3 / 3', bull: false, axe: BS.act === 'airCharge' ? 'CHARGING' : (BS.airCd > 0 ? ('AXE · AIR CUT ' + BS.airCd.toFixed(1) + 's') : 'AXE · AIR CUT READY'), axeHot: BS.act === 'airCharge', foe: '' });
  }

  /* ---------- phase transition cutscenes ---------- */
  function startBossCut(kind) {
    if (!GS.active) return;
    ensureRestAxe();
    GS.mode = 'bossCut'; GS.bossCutKind = kind; GS.t = 0; GS.cutT = 0; GS.cf = 0; GS.lockMove = true; GS.bossHold = true; BS.hold = true;
    clearPickups(); cancelAirBolts(); cancelThrownAxes(); clearBleed(); clearBlur(); countShow(''); showCard('', '', '', '', false);
    try { if (FIGHT) { FIGHT.atk.on = false; FIGHT.buffer = null; } } catch (e) { }
    letterbox(true); setCine(true); hudHideAll(); showSkip(true); cap('', ''); fadeTo(0, 0); clearFloats();
    try { UI.bleed.classList.remove('on'); } catch (e) { }
    GS.cutSpawned = false; GS.cutLanded = false; GS.cutFlashed = false; GS.cutFlashed2 = false; BS._cutJumped = false;
    if (kind === 'toPhase2') {
      BS.act = 'kneel'; BS.actT = 0; BS.y = 0; BS.speed = 0; BS.invuln = 99; BS.mounted = false; BS.kneel = 0; setChampWeapon('none'); BS.startX = BS.x; BS.startZ = BS.z;
      const dx = player.x - BS.x, dz = player.z - BS.z; BS.yaw = Math.atan2(-dx, -dz);
      BULL.alive = true; BULL.state = 'hidden'; BULL.t = 0; BULL.deadT = 0; BULL.x = CX + 22.6; BULL.z = CZ; BULL.yaw = -PI / 2; BULL.hp = BULL.maxHp = BULL_HP; BULL.locked = false; BULL.hitDone = false; BULL.dirX = 0; BULL.dirZ = 1;
      if (BR.root) BR.root.visible = false;
      gsfx('roar', 0.9); GS.shake = Math.max(GS.shake, 0.7); crowdCheer(0.5, 1.2);
    } else if (kind === 'toPhase3') {
      BS.mounted = false; BS.hold = true; BS.act = 'idle'; BS.actT = 0; BS.y = 0; BS.speed = 0; setChampWeapon('none');
      if (GR.root) GR.root.visible = false; if (AR.champShadow) AR.champShadow.visible = false;
      BULL.deadVx = BULL.dirX || 0; BULL.deadVz = BULL.dirZ || 1; BULL.deadT = 0; BULL.state = 'dead'; BULL.alive = false;
      if (AR.restAxe) { AR.restAxe.visible = true; AR.restAxe.position.set(BLADE_REST[0], 0.1, BLADE_REST[1]); AR.restAxe.rotation.set(0.25, 0.4, 0.42); AR.restAxe.scale.setScalar(0.92); }
      VIC.dropped = false;
      gsfx('bullDie', 1.0); GS.shake = Math.max(GS.shake, 1.3); crowdCheer(0.9, 1.6);
    }
  }
  function bossCutTick(dt) {
    lockKeys(); const kind = GS.bossCutKind; if (kind === 'toPhase2') { cutToPhase2Tick(dt); return; }
    if (kind === 'toPhase3') { cutToPhase3Tick(dt); return; }
    finishBossCut();
  }
  function cutToPhase2Tick(dt) {
    GS.t += dt; const T = GS.t;
    if (T < 2.3) { // shot A: the champion drops to one knee
      if (!BS.mounted) BS.actT += dt;
      champAnim(dt);
      const u = sm(T / 2.3), a = lerp(-0.55, 0.35, u);
      setCineCam(BS.x - CX + Math.sin(a) * 4.9, lerp(2.05, 1.3, u), BS.z - CZ + Math.cos(a) * 4.9, BS.x - CX, 1.1, BS.z - CZ, 0.02, 50);
      if (GS.cf < 1) { GS.cf = 1; cap('CHAMPION', '"ENOUGH!"'); try { gaVoice(VOICE.bossLine, 0.95); } catch (e) { } }
      if (T >= 1.45 && GS.cf < 2) { GS.cf = 2; cap('', 'AN ARMORED BULL THUNDERS INTO THE ARENA'); setGate('E', 1); gsfx('bellow', 0.95); gsfx('bullCharge', 0.55); crowdCheer(0.8, 1.6); }
    } else if (T < 4.8) { // shot B: the bull bursts in through the east gate
      const u = Math.min(1, (T - 2.3) / 2.5), ue = eOut(u);
      BULL.alive = true; BULL.state = 'trot';
      const tx = CX + 2.6, tz = CZ - 3.6;
      BULL.x = lerp(CX + 22.6, tx, ue); BULL.z = lerp(CZ + 0.2, tz, ue); BULL.yaw = Math.atan2(-(tx - (CX + 22.6)), -(tz - (CZ + 0.2)));
      if (BR.root) BR.root.visible = true;
      bullApplyPose(BULL, dt);
      BULL.emitT = (BULL.emitT || 0) + dt; if (BULL.emitT > 0.06) { BULL.emitT = 0; spawnDust(BULL.x - CX + rnd(-0.5, 0.5), BULL.z - CZ + rnd(-0.5, 0.5), 2, 0.8, 1.1, 0.3, 0.5); }
      const cx = lerp(CX + 14.5, CX + 8.4, u), cz = lerp(CZ + 5.0, CZ - 1.6, u);
      setCineCam(cx, 2.35, cz, BULL.x - CX, 1.35, BULL.z - CZ, 0, 54);
    } else {
      const tt = T - 4.8;
      if (GS.cf < 4) { GS.cf = 4; setGate('E', 0); cap('CHAMPION', '"THEN LET\'S MAKE IT A REAL SHOW."'); try { gaVoice(VOICE.bossLine, 0.9); } catch (e) { } BULL.state = 'recover'; BULL.t = 0; BULL.recoverDur = 99; BULL.yaw = Math.atan2(-(player.x - BULL.x), -(player.z - BULL.z)); }
      const jumpDur = 0.6;
      if (tt < jumpDur) {
        const u = Math.min(1, tt / jumpDur), e = sm(u);
        if (tt < 0.06 && !BS._cutJumped) { BS._cutJumped = true; gsfx('leap', 0.55); BS.kneel = 0; }
        BS.x = lerp(BS.startX, BULL.x, e); BS.z = lerp(BS.startZ, BULL.z - 0.05, e); BS.y = 4 * 1.3 * u * (1 - u);
        BS.act = 'leapAir'; BS.leap.on = true; BS.leap.dur = jumpDur; BS.leap.t = tt;
        champAnim(dt);
      } else {
        BS._cutJumped = false; BS.leap.on = false; BS.y = 0;
        if (!BS.mounted) {
          BS.mounted = true; BS.kneel = 0; BS.bullLean = 0.25; gsfx('mount', 0.9); GS.shake = Math.max(GS.shake, 0.45);
          spawnDust(BULL.x - CX, BULL.z - CZ, 10, 1.6, 1.3, 0.5, 0.4); crowdCheer(0.9, 1.6);
        }
        bullApplyPose(BULL, dt);
        BS.rideX = BULL.x; BS.rideZ = BULL.z - 0.05; BS.rideYaw = BULL.yaw; BS.rideBob = Math.abs(Math.sin(GS.t * 3)) * 0.03; BS.bullLean = 0.3; BS.kneel = 0;
        champAnim(dt);
      }
      // camera orbits the mounted pair, then cuts back to first person
      const u2 = sm(Math.min(1, tt / 2.4)), a = lerp(0.55, -0.35, u2);
      if (tt < 2.0) setCineCam(BULL.x - CX + Math.sin(a) * 6.3, 2.95, BULL.z - CZ + Math.cos(a) * 6.3, BULL.x - CX, 1.95, BULL.z - CZ, 0.015, 55);
      else if (!GS.cutFlashed) { GS.cutFlashed = true; flashFx('rgba(255,240,220,.7)', 150, 0.3); }
    }
    if (T >= 7.9 && GS.cf < 6) { GS.cf = 6; cap('', ''); letterbox(false); showSkip(false); }
    if (T >= 8.8) finishBossCut();
  }
  function cutToPhase3Tick(dt) {
    GS.t += dt; const T = GS.t;
    // 0..2.2 s: the bull collapses on the sand
    if (T < 2.2) {
      BULL.deadT += dt;
      if (BULL.deadT < 0.85) { const k = 1 - BULL.deadT / 0.85; BULL.x += BULL.deadVx * 1.9 * k * dt; BULL.z += BULL.deadVz * 1.9 * k * dt; }
      const prev = BULL.deadT - dt;
      if (prev <= 0.42 && BULL.deadT > 0.42) { spawnDust(BULL.x - CX, BULL.z - CZ, 18, 2.4, 1.8, 0.4, 0.6); GS.shake = Math.max(GS.shake, 0.75); gsfx('quake', 0.5); }
      bullApplyPose(BULL, dt);
      const u = sm(T / 2.2);
      setCineCam(BULL.x - CX + Math.cos(lerp(0.55, 0.95, u)) * lerp(4.9, 5.9, u), lerp(1.45, 2.15, u), BULL.z - CZ + Math.sin(lerp(0.55, 0.95, u)) * lerp(4.9, 5.9, u), BULL.x - CX, 0.95, BULL.z - CZ, 0.02, 52);
      if (GS.cf < 1) { GS.cf = 1; cap('', 'THE ARMORED BULL FALLS'); }
    } else {
      const tt = T - 2.2;
      if (!GS.cutSpawned) {
        GS.cutSpawned = true; BS.startX = BULL.x; BS.startZ = BULL.z; BS.x = BULL.x; BS.z = BULL.z; BS.y = 0; BS.mounted = false; BS.kneel = 0;
        champVis(true); if (GR.root) { GR.root.visible = true; GR.root.rotation.x = 0; }
        BS.yaw = Math.atan2(-(CX + LAND_SPOT[0] - BS.x), -(CZ + LAND_SPOT[1] - BS.z));
        gsfx('dismount', 0.85); gsfx('leap', 0.5); BS.leap.dur = 0.5; BS.leap.on = true; BS.act = 'leapAir'; BS.actT = 0;
        if (AR.restAxe) { AR.restAxe.visible = true; AR.restAxe.position.set(BLADE_REST[0], 0.1, BLADE_REST[1]); AR.restAxe.rotation.set(0.25, 0.4, 0.42); AR.restAxe.scale.setScalar(0.92); }
        cap('', '');
      }
      if (tt < 0.5) {
        // leap from the saddle down beside the battleaxe
        const u = Math.min(1, tt / 0.5), e = sm(u);
        BS.x = lerp(BS.startX, CX + LAND_SPOT[0], e); BS.z = lerp(BS.startZ, CZ + LAND_SPOT[1], e); BS.y = 4 * 1.65 * u * (1 - u);
        BS.leap.t = tt; champAnim(dt);
        if (BULL.deadT < 2.6) { BULL.deadT += dt; bullApplyPose(BULL, dt); }
      } else {
        BS.leap.on = false; BS.y = 0; BS.x = CX + LAND_SPOT[0]; BS.z = CZ + LAND_SPOT[1];
        if (!GS.cutLanded) {
          GS.cutLanded = true; BS.act = 'pickup'; BS.actT = 0; GS.shake = Math.max(GS.shake, 0.55); gsfx('land', 0.85);
          spawnDust(BS.x - CX, BS.z - CZ, 12, 1.7, 1.4, 0.3, 0.5); spawnRing(BS.x - CX, BS.z - CZ, 0.5, 3.6, 0.45, 0xffd9a0, 0.75);
          BS.yaw = Math.atan2(-(BLADE_REST[0] - LAND_SPOT[0]), -(BLADE_REST[1] - LAND_SPOT[1]));
        }
        if (tt >= 0.78 && !VIC.dropped) {
          VIC.dropped = true; if (AR.restAxe) AR.restAxe.visible = false; setChampWeapon('big');
          gsfx('axePull', 1.0); spawnSparks(BLADE_REST[0] - 0.2, 1.0, BLADE_REST[1] - 0.2, 16, 0xffd27a, 5.5, 0.5, 6);
          flashFx('radial-gradient(ellipse at 50% 50%,rgba(255,236,190,.85) 0%,rgba(255,160,70,.3) 45%,rgba(0,0,0,0) 78%)', 340, 0.7); GS.shake = Math.max(GS.shake, 0.45);
        }
        if (tt >= 1.02 && BS.act !== 'roar') {
          bsSetAct('roar', 1.5); const dx = player.x - BS.x, dz = player.z - BS.z; BS.yaw = Math.atan2(-dx, -dz);
          gsfx('roar', 1.0); GS.shake = Math.max(GS.shake, 0.8); crowdCheer(1.0, 1.8); spawnRing(BS.x - CX, BS.z - CZ, 0.6, 5.5, 0.7, 0xffcf90, 0.8);
        }
        BS.actT += dt; champAnim(dt);
      }
      if (T < 6.3) {
        const uu = sm(Math.min(1, (T - 2.2) / 4.1)), a = lerp(0.85, 0.25, uu), r = lerp(5.9, 4.8, uu);
        setCineCam(BS.x - CX + Math.cos(a) * r, lerp(2.25, 1.55, uu), BS.z - CZ + Math.sin(a) * r, BS.x - CX, lerp(1.2, 1.5, uu), BS.z - CZ, 0.015, 52);
      } else if (!GS.cutFlashed2) { GS.cutFlashed2 = true; flashFx('rgba(255,240,220,.7)', 150, 0.3); }
      if (tt >= 1.25 && GS.cf < 3) { GS.cf = 3; cap('CHAMPION', '"NOW YOU FACE THE CHAMPION\'S AXE."'); try { gaVoice(VOICE.bossLine, 0.95); } catch (e) { } }
    }
    if (T >= 7.0 && GS.cf < 6) { GS.cf = 6; cap('', ''); letterbox(false); showSkip(false); }
    if (T >= 7.9) finishBossCut();
  }
  function finishBossCut() {
    const kind = GS.bossCutKind; GS.bossCutKind = ''; GS.cutFlashed = false; GS.cutFlashed2 = false; GS.cutSpawned = false; GS.cutLanded = false;
    cap(''); letterbox(false); showSkip(false); showCard('', '', '', '', false); countShow('');
    if (BS) { BS._cutJumped = false; BS.leap.on = false; BS.startX = null; BS.startZ = null; }
    try { if (FIGHT) FIGHT.hp = Math.min(maxHp(), FIGHT.hp + maxHp() * 0.25); } catch (e) { }
    if (kind === 'toPhase2') {
      if (!BS.mounted) { BS.mounted = true; BS.kneel = 0; BULL.alive = true; BULL.state = 'recover'; BULL.t = 0; BULL.recoverDur = 99; BULL.x = CX + 2.6; BULL.z = CZ - 3.6; BULL.deadT = 0; BULL.locked = false; BULL.hitDone = false; BULL.yaw = Math.atan2(-(player.x - BULL.x), -(player.z - BULL.z)); if (BR.root) BR.root.visible = true; }
      BS.y = 0; BS.leap.on = false;
      beginBossCombat(2, { fromCut: true });
    } else if (kind === 'toPhase3') {
      if (BULL.deadT < 2.2) BULL.deadT = 2.6;
      BS.x = CX + LAND_SPOT[0]; BS.z = CZ + LAND_SPOT[1]; BS.y = 0; BS.leap.on = false; BS.mounted = false; BS.kneel = 0;
      const dx = player.x - BS.x, dz = player.z - BS.z; BS.yaw = Math.atan2(-dx, -dz);
      if (GR.root) { GR.root.visible = true; GR.root.rotation.x = 0; }
      if (AR.restAxe) AR.restAxe.visible = false; setChampWeapon('big'); champVis(true); bsSetAct('idle', 0);
      beginBossCombat(3, { fromCut: true });
    }
  }

  /* ---------- victory: champion falls (helmet rolls off), the Shark cashes out and walks away, RED trophy ---------- */
  function awardRedTrophy() {
    if (GS.victoryAwarded) return; GS.victoryAwarded = true;
    try { if (W.__meta && typeof W.__meta.unlock === 'function') W.__meta.unlock('red'); } catch (e) { }
    try { W.dispatchEvent(new CustomEvent('gladiator-won', { detail: { round: 10 } })); } catch (e) { }
    try { if (W.__jackpotLoan && typeof W.__jackpotLoan.finishStory === 'function') W.__jackpotLoan.finishStory(); } catch (e) { }
  }
  function startVictory() {
    if (!GS.active || GS.mode === 'victory') return;
    ensureRestAxe();
    GS.mode = 'victory'; GS.t = 0; GS.cutT = 0; GS.cf = 0; GS.lockMove = true; GS.bossHold = true; BS.hold = true;
    clearPickups(); cancelThrownAxes(); cancelAirBolts(); cancelThrownAxes(); clearBleed(); clearBlur(); countShow(''); showCard('', '', '', '', false);
    try { if (FIGHT) { FIGHT.atk.on = false; FIGHT.buffer = null; } } catch (e) { }
    letterbox(true); setCine(true); hudHideAll(); showSkip(false); cap('', ''); fadeTo(0, 0); clearFloats();
    try { UI.victory.classList.remove('on'); UI.vicHint.classList.remove('on'); UI.bleed.classList.remove('on'); } catch (e) { }
    VIC.helmOn = false; VIC.helmDone = false; VIC.dropped = false; VIC.rests = 0;
    if (AR.restAxe) AR.restAxe.visible = false;
    if (GR.root && GR.helm && GR.helm.parent !== GR.head) { try { GR.head.add(GR.helm); GR.helm.position.set(0, 0, 0); GR.helm.rotation.set(0, 0, 0); } catch (e) { } }
    BS.y = 0; BS.speed = 0; BS.chargeGlow = 0; BS.kneel = 0; BS.mounted = false; BS.hitDone = true; setChampWeapon('big');
    BS.atkDX = 0; BS.atkDZ = 1; bsSetAct('stagger', 0.62);
    const dx = player.x - BS.x, dz = player.z - BS.z; BS.yaw = Math.atan2(-dx, -dz);
    if (BS.y > 2) BS.y = 0;
    try { miniPrepFreed(); } catch (e) { }
    try { if (AR.group) AR.group.visible = true; } catch (e) { }
    awardRedTrophy();
    gaBossOstStop(); gaMusicStop(0.8); crowdCheer(1.0, 2.4); gsfx('roar', 0.6); gsfx('horn', 0.7);
    GS.excite = 0.95;
  }
  function victoryTick(dt) {
    GS.t += dt; const T = GS.t; lockKeys();
    try { miniFreeTick(dt, T); } catch (e) { }
    // champion death animation: stagger -> drop axe -> topple backwards -> dust
    if (T < 6.5) {
      BS.actT += dt;
      if (T >= 0.34 && !VIC.dropped) {
        VIC.dropped = true; setChampWeapon('none');
        if (AR.restAxe) { AR.restAxe.visible = true; AR.restAxe.scale.setScalar(0.92); AR.restAxe.position.set(BS.x - CX + Math.cos(BS.yaw) * 1.05, 0.12, BS.z - CZ - Math.sin(BS.yaw) * 1.05); AR.restAxe.rotation.set(1.42, BS.yaw + 0.7, 0.08); }
        gsfx('axeStick', 0.9); spawnDust(BS.x - CX + 1.0, BS.z - CZ, 5, 0.6, 0.75, 0.2, 0.35); GS.shake = Math.max(GS.shake, 0.4);
      }
      if (T >= 0.62) { const fk = eOut(Math.min(1, (T - 0.62) / 0.62)); BS.kneel = 0; }
      champAnim(dt);
      const fallK = eOut(Math.min(1, Math.max(0, (T - 0.55) / 0.66)));
      if (GR.root) { GR.root.rotation.x = fallK * 1.48; GR.root.position.y = 0.155 * fallK; }
      if (AR.champShadow) { AR.champShadow.position.set(BS.x - CX, 0.04, BS.z - CZ + 0.45 * fallK); }
      if (!GS.vicFallDone && fallK >= 0.99) {
        GS.vicFallDone = true; GS.shake = Math.max(GS.shake, 1.05);
        spawnDust(BS.x - CX, BS.z - CZ + 0.6, 20, 2.4, 1.7, 0.35, 0.5); spawnRing(BS.x - CX, BS.z - CZ + 0.4, 0.5, 5.5, 0.65, 0xffe2a0, 0.8);
        spawnDebris(BS.x - CX, 0.3, BS.z - CZ + 0.5, 10, 0x9a8468, 4.6, 1.0);
        gsfx('thud', 1.0); gsfx('land', 0.8);
        crowdCheer(1.0, 2.2);
      }
      // helmet pops off and rolls across the sand
      if (T >= 1.02 && !VIC.helmDone && GR.helm) {
        VIC.helmDone = true;
        try {
          GR.helm.getWorldPosition(_v1); _v1.sub(AR.group.position); AR.group.attach(GR.helm);
          VIC.hx = _v1.x; VIC.hy = Math.max(0.55, _v1.y); VIC.hz = _v1.z;
          const sx = Math.cos(BS.yaw), sz = -Math.sin(BS.yaw);
          VIC.vx = sx * 2.4 - Math.sin(BS.yaw) * 0.5; VIC.vz = sz * 2.4 - Math.cos(BS.yaw) * 0.5; VIC.vy = 3.7; VIC.wx = 8.5; VIC.wy = 4.5; VIC.wz = 7.5; VIC.rests = 0; VIC.helmOn = true;
          gsfx('pickupGet', 0.5);
        } catch (e) { }
      }
      if (VIC.helmOn && GR.helm) {
        const h = GR.helm;
        if (VIC.rests < 2) {
          VIC.vy -= 15 * dt; VIC.hx += VIC.vx * dt; VIC.hy += VIC.vy * dt; VIC.hz += VIC.vz * dt;
          h.rotation.x += VIC.wx * dt; h.rotation.y += VIC.wy * dt; h.rotation.z += VIC.wz * dt;
          if (VIC.hy < 0.17) {
            VIC.hy = 0.17;
            if (Math.abs(VIC.vy) > 1.5) { VIC.vy = -VIC.vy * 0.36; VIC.vx *= 0.5; VIC.vz *= 0.5; VIC.wx *= 0.5; VIC.wz *= 0.5; spawnDust(VIC.hx, VIC.hz, 4, 0.5, 0.7, 0.2, 0.3); gsfx('urn', 0.32); } else { VIC.rests = 2; VIC.vy = 0; }
          }
          h.position.set(VIC.hx, VIC.hy, VIC.hz);
        }
      }
      // camera A: low orbit on the fallen champion
      if (T < 3.0) {
        const u = sm(T / 3.0), a = lerp(-0.85, 0.42, u), r = lerp(5.7, 4.5, u);
        setCineCam(BS.x - CX + Math.sin(a) * r, lerp(1.95, 1.35, u), BS.z - CZ + Math.cos(a) * r, BS.x - CX, lerp(1.15, 0.62, Math.min(1, T / 1.5)), BS.z - CZ + 0.35, 0.015, 50);
      }
    }
    // camera B: VIP box — the Loan Shark shrugs, says his lines and walks off
    if (T >= 3.0 && T < VIC_FREED_START) {
      const u = sm(Math.min(1, (T - 3.0) / (VIC_FREED_START - 3.0)));
      setCineCam(lerp(-14.7, -17.2, u), lerp(7.45, 6.95, u), lerp(2.7, -1.8, u), -21.95, 6.72, 0.45, 0, 39);
      if (T >= 3.15 && GS.cf < 1) { GS.cf = 1; cap('LOAN SHARK', '"shi i dont care i made my money"'); try { gaVoice(VOICE.sharkRefuse, 1.0); } catch (e) { } }
      if (T >= 3.95 && GS.cf < 2) { GS.cf = 2; dogWalkOut(); try { if (typeof sfx === 'function') sfx('woof', 0.4); } catch (e) { } }
      if (T >= 5.55 && GS.cf < 3) { GS.cf = 3; cap('LOAN SHARK', '"pleasure doing business, buddy."'); try { gaVoice(VOICE.sharkIntro, 0.8); } catch (e) { } }
      if (T >= 6.85 && GS.cf < 4) { GS.cf = 4; cap('', ''); }
    }
    // camera B2: freeing beat — the east gate lifts and THE KOTELTANCOS steps out, no longer hostile
    if (T >= VIC_FREED_START && T < VIC_CARD_T - 0.3) {
      const u = sm(clamp01((T - VIC_FREED_START) / 5.25));
      setCineCam(lerp(12.3, 13.4, u), lerp(2.3, 2.15, u), lerp(6.9, 5.5, u), lerp(19.4, 17.9, u), 1.32, 0.15, 0, 44);
    }
    // camera C: back to first person, title card
    if (T >= VIC_CARD_T - 0.25 && GS.cf < 5) { GS.cf = 5; try { cap(''); } catch (e) { } flashFx('rgba(255,240,220,.7)', 150, 0.3); }
    if (T >= VIC_CARD_T && GS.cf < 6) { GS.cf = 6; try { UI.victory.classList.add('on'); } catch (e) { } }
    if (T >= VIC_DONE_T && GS.cf < 7) { GS.cf = 7; letterbox(false); }
    if (T >= VIC_DONE_T + 0.8 && GS.cf < 8) { GS.cf = 8; GS.victoryHintOn = true; try { UI.vicHint.classList.add('on'); } catch (e) { } }
    if (T >= VIC_END_T) endStoryAndReturn();
  }

  /* ---------- leave the story: restore world / env / player, clear everything ---------- */
  function endStoryAndReturn() {
    if (!GS.active) return false;
    GS._hpKey = ''; GS._hpAnchor = null;
    try { awardRedTrophy(); } catch (e) { }
    try { if (GS.mode === 'victory' && GS.victoryAwarded && !GS.ktFreedDone) completeKoteltancosFreeing(); } catch (e) { }
    clearPickups(); cancelAirBolts(); cancelThrownAxes(); clearBleed(); clearBlur(); hideDefeatOverlay();
    try { miniCleanupAll(true); } catch (e) { }
    try { miniFreeAbort(); } catch (e) { }
    despawnOpponent(); bullReset(); hideChampRider(); champVis(false); setChampWeapon('none'); BS.mounted = false; BS.hold = false; GS.bossHold = false; GS.phase = 0; GS.round = 0; GS.bossCutKind = '';
    if (AR.restAxe) AR.restAxe.visible = false;
    if (AR.opShadow) AR.opShadow.visible = false; if (AR.champShadow) AR.champShadow.visible = false; if (AR.bullShadow) AR.bullShadow.visible = false;
    hideAmbushGoon(); AMB.on = false;
    GS.miniHold = false; GS.roundFightT = 0;
    try { gaBossOstStop(); gaMusicStop(0.7); gaCrowdStop(0.8); } catch (e) { }
    try { if (MOVE) { MOVE.blocking = false; MOVE.rollT = 0; MOVE.rollCd = 0; MOVE.stunT = 0; MOVE.guardBreak = 0; MOVE.invuln = 0; } } catch (e) { }
    try { if (typeof resetSelf === 'function') resetSelf(); } catch (e) { if (FIGHT) { FIGHT.hp = maxHp(); FIGHT.wpn = ''; FIGHT.dead = false; FIGHT.downed = false; } }
    // restores the pre-arena scene background/fog and hides the arena BEFORE validating the return position
    try { setArenaEnv(false); } catch (e) { }
    try { if (CS) CS.inMine = false; } catch (e) { }
    try { if (typeof worldRoot !== 'undefined' && worldRoot) worldRoot.visible = true; } catch (e) { }
    try { if (CS && CS.stage) CS.stage.visible = false; } catch (e) { }
    let s = GS.saved || (typeof START !== 'undefined' ? START : null) || { x: 0, z: 0, yaw: 0, pitch: -0.04 };
    // validate the saved spot: never return the player inside a collider or the pantry/casino threshold (that could leave
    // them stuck / looking into the purple Lucky Room). Fall back to the safe living-room spot just outside the door.
    let okPos = false;
    try {
      if (s && isFinite(s.x) && isFinite(s.z)) {
        okPos = true;
        const m = (typeof player !== 'undefined' && player && player.radius) || 0.22;
        try { if (typeof hits === 'function' && hits(s.x, s.z, m)) okPos = false; } catch (e) { }
        try { if (okPos && typeof inWorld === 'function' && !inWorld(s.x, s.z, m)) okPos = false; } catch (e) { }
        const pan = (W.__casino && W.__casino.pantry) || null;
        if (pan && s.x < pan[0] + 0.6 && Math.abs(s.z - pan[1]) < 1.8) okPos = false;
      }
    } catch (e) { okPos = false; }
    if (!okPos) {
      const pan = (W.__casino && W.__casino.pantry) || null;
      s = pan ? { x: pan[0] + 0.95, z: pan[1], yaw: Math.PI / 2, pitch: 0 } : ((typeof START !== 'undefined' && START) ? START : { x: 0, z: 0, yaw: 0, pitch: -0.04 });
    }
    player.x = s.x; player.y = 0; player.z = s.z; player.yaw = s.yaw || 0; player.pitch = (s.pitch == null ? -0.04 : s.pitch); player.vx = 0; player.vz = 0; player.vy = 0; player.onGround = true; yVis = 0;
    GS.saved = null;
    try { for (const k in keys) keys[k] = false; } catch (e) { }
    try { if (typeof seated !== 'undefined' && seated && typeof standUp === 'function') standUp(); } catch (e) { }
    try { if (GS.wasThird) { GS.wasThird = false; if (typeof setThirdPerson === 'function') setThirdPerson(true); } } catch (e) { }
    GS.active = false; GS.mode = 'idle'; GS.lockMove = false; GS.t = 0; GS.cutT = 0; GS.cf = 0; GS.shake = 0; GS.hurtVig = 0; GS.excite = 0; GS.blurT = 0; GS.bleed.t = 0; GS.fearT = 0; GS.fearMax = 4.8;
    resetSharkDog(); setGate('N', 0); setGate('E', 0); setGate('S', 0); setGate('W', 0);
    cleanupReturnAfterStory(); rootOn(false);
    try { if (typeof applyPose === 'function') applyPose(); } catch (e) { }
    try { UI.fade.style.transition = 'none'; UI.fade.style.opacity = '1'; } catch (e) { }
    try { requestAnimationFrame(() => { try { UI.fade.style.transition = 'opacity 650ms ease'; UI.fade.style.opacity = '0'; } catch (e) { } }); } catch (e) { }
    try { if (typeof showToast === 'function') showToast('CHAMPION OF THE LUDUS - RED TROPHY PLACED ON YOUR ROOM DESK', true); } catch (e) { }
    return true;
  }

  /* ================================================================================================================
     20. STORY ENTRY POINTS, SKIP / INPUT HANDLERS, MAIN FRAME HOOK, DEBUG API
     ================================================================================================================ */
  function isBusy() { return !!(GS.active || AMB.on); }
  function beginFightQuick() {
    showCard('', '', '', '', false); countShow(''); GS.cf = 88; GS.lockMove = false; GS.mode = 'fight'; GS.cutT = 0; GS.modeT = 0; GS.roundFightT = 0.15;
    setCine(false); hudShow(true); phpShow(true); rootOn(true);
  }
  function finishIntro() {
    try { showCard('', '', '', '', false); } catch (e) { }
    countShow(''); cap(''); letterbox(false); showSkip(false); setGate('N', 0); fadeTo(0, 0);
    startRound(GS.round >= 1 && GS.round <= ROUNDS.length ? GS.round : 1);
  }
  function skipCutscene() {
    if (!GS.active) return false;
    const m = GS.mode;
    if (m === 'intro') { if (GS.t < 0.35) return false; finishIntro(); return true; }
    if (m === 'miniIntro') { if (GS.t < 0.35) return false; finishMiniIntro(); return true; }
    if (m === 'bossIntro') { if (GS.t < 0.35) return false; finishBossIntro(); return true; }
    if (m === 'bossCut') { if (GS.t < 0.45) return false; finishBossCut(); return true; }
    if (m === 'miniFight') {
      if (MINI.state === 'phaseShift') { if (MINI.shiftT < 0.25) return false; finalizeMiniPhase2(false); return true; }
      if (MINI.state === 'dead') { if (MINI.deadT < 0.25) return false; finishMiniDefeat(); return true; }
      return false;
    }
    if (m === 'victory') {
      if (GS.t >= VIC_DONE_T) { endStoryAndReturn(); return true; }
      if (GS.t >= 1.6) { if (!GS.ktFreedDone) completeKoteltancosFreeing(); try { miniFreeAbort(); } catch (e) { } GS.t = Math.max(GS.t, VIC_CARD_T - 0.15); }
      return false;
    }
    if (m === 'defeat') { if (GS.defeatShown) { retryDefeat('current'); return true; } return false; }
    return false;
  }
  function debugStartBoss(phase, leap) {
    if (antivirusActive()) return false;
    phase = Math.max(1, Math.min(3, (phase | 0) || 1));
    hideDefeatOverlay(); GS.defeatPending = false; GS.defeatShown = false;
    GS.bossCutKind = ''; GS.cutSpawned = false; GS.cutLanded = false; GS.cutFlashed = false; GS.cutFlashed2 = false;
    despawnOpponent(); bullReset(); resetChampionState(); if (GR.root) GR.root.visible = false; if (AR.champShadow) AR.champShadow.visible = false; if (BR.root) BR.root.visible = false;
    GS.phase = phase; GS.round = 10;
    beginBossCombat(phase, { leap: leap !== false });
    return true;
  }
  function startBossPhase(phase, fast, opts) {
    if (antivirusActive()) return false;
    phase = Math.max(1, Math.min(3, (phase | 0) || 1));
    if (!GS.active) return startStory({ skipIntro: true, boss: true, phase: phase });
    hideDefeatOverlay(); GS.defeatPending = false; GS.defeatShown = false;
    GS.bossCutKind = ''; GS.cutSpawned = false; GS.cutLanded = false; GS.cutFlashed = false; GS.cutFlashed2 = false;
    despawnOpponent(); resetChampionState(); if (GR.root) GR.root.visible = false; if (AR.champShadow) AR.champShadow.visible = false;
    bullReset(); if (BR.root) BR.root.visible = false;
    GS.phase = phase; GS.round = 10;
    setCine(false); letterbox(false); showSkip(false); cap(''); showCard('', '', '', '', false); countShow('');
    beginBossCombat(phase, { leap: true, fromCut: false });
    return true;
  }
  function startStory(opts) {
    opts = opts || {};
    if (antivirusActive()) return false;   // ordinary house in ANTIVIRUS ending: no colosseum story / no boss encounters
    if (GS.active) { if (!opts.force) return false; endStoryAndReturn(); }
    let playingOk = true; try { playingOk = (typeof playing !== 'undefined') && !!playing; } catch (e) { playingOk = true; }
    if (!playingOk) return false;
    try { const col = W.__colosseum; if (col && typeof col.active === 'function' && col.active()) col.exit(); } catch (e) { }
    if (GS.envOn) setArenaEnv(false);
    if (!GS.saved || opts.force || !isFinite(GS.saved.x)) GS.saved = { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch };
    hideAmbushGoon(); AMB.on = false;
    GS._hpKey = ''; GS._hpAnchor = null;
    GS.active = true; GS.victoryAwarded = false; GS.wasThird = false; GS.phase = 0; GS.round = 1; GS.bossCutKind = '';
    GS.defeatPending = false; GS.defeatShown = false; GS.victoryHintOn = false; GS.skipRoundTarget = 0;
    try { enterArenaStage(); } catch (e) { console.warn('[glad] enter', e); }
    const wantBoss = !!(opts.boss || opts.round === 10 || (opts.round | 0) > ROUNDS.length);
    if (opts.skipIntro) {
      if (wantBoss) { debugStartBoss(opts.phase || 1, opts.leap); }
      else if (opts.miniIntro) { startMiniIntro(); }
      else { const n = Math.max(1, Math.min(ROUNDS.length, (opts.round | 0) || 1)); startRound(n, opts.skipCountdown !== false); }
    } else {
      beginIntro(false);
      const want = (opts.round >= 1 && opts.round <= ROUNDS.length) ? (opts.round | 0) : 1; GS.skipRoundTarget = want; GS.round = want;
    }
    return true;
  }
  function skipRoundApi() {
    if (GS.mode === 'fight' && GS.op && GS.op.alive) { killOpponent(GS.op); return true; }
    if (GS.mode === 'roundIntro' && GS.op) { GS.op.alive = false; GS.mode = 'roundWin'; GS.cutT = 0; GS.lockMove = true; clearPickups(); showCard('', '', '', '', false); countShow(''); return true; }
    if (GS.mode === 'miniFight') {
      try { miniCleanupAll(true); } catch (e) { }
      GS.miniHold = false; GS.lockMove = false; try { setCine(false); letterbox(false); showSkip(false); cap(''); } catch (e) { }
      MINI.state = 'dead';
      winRound(); return true;
    }
    if (GS.mode === 'miniIntro') { finishMiniIntro(); return true; }
    return false;
  }
  function state() {
    const op = GS.op, b = BS, bl = BULL;
    let vict = false; try { vict = UI.victory.classList.contains('on'); } catch (e) { }
    return {
      active: GS.active, mode: GS.mode, t: +GS.t.toFixed(2), modeT: +GS.modeT.toFixed(2), fightT: +GS.roundFightT.toFixed(2), round: GS.round, phase: GS.phase, fearT: +GS.fearT.toFixed(2), bossOst: !!GA_OST.playing, bossOstEl: !!GA_OST.el, defeatShown: GS.defeatShown, victoryShown: vict, skipHint: !!GS.victoryHintOn,
      player: { x: +(player.x - CX).toFixed(2), z: +(player.z - CZ).toFixed(2), y: +(player.y || 0).toFixed(2), hp: FIGHT ? Math.round(FIGHT.hp) : 0, maxHp: maxHp(), wpn: FIGHT ? FIGHT.wpn : '', bleed: +GS.bleed.t.toFixed(2), blurT: +GS.blurT.toFixed(2), rollT: +MOVE.rollT.toFixed(2), blocking: !!MOVE.blocking, invuln: +MOVE.invuln.toFixed(2) },
      pickups: GS.pickups.map(p => ({ k: p.k, x: p.lx, z: p.lz, takenBy: p.takenBy })),
      opponent: op ? { name: op.def.name, title: op.def.title, hp: Math.round(op.hp), maxHp: op.maxHp, alive: op.alive, x: +(op.x - CX).toFixed(2), z: +(op.z - CZ).toFixed(2), weapon: op.weapon, blocking: !!op.blocking, enraged: !!op.enraged, state: op.attack ? 'attack' : (op.blocking ? 'block' : (op.staggerT > 0 ? 'stagger' : (op.leap ? 'leap' : (op.dodgeT > 0 ? 'dodge' : 'move')))), attack: op.attack ? op.attack.type : '', dodgeCd: +op.dodgeCd.toFixed(2), cd: +op.cd.toFixed(2), pickPhase: op.pickPhase, guardHp: op.guardHp } : null,
      boss: { hp: Math.round(b.hp), maxHp: b.maxHp, x: +(b.x - CX).toFixed(2), z: +(b.z - CZ).toFixed(2), y: +b.y.toFixed(2), act: b.act, mounted: !!b.mounted, axesLeft: b.axesLeft, weapon: b.handWeapon, invuln: +b.invuln.toFixed(2), airCd: +b.airCd.toFixed(2), chargeGlow: +b.chargeGlow.toFixed(2), visible: !!(GR.root && GR.root.visible) },
      bull: { hp: Math.round(bl.hp), maxHp: bl.maxHp, alive: !!bl.alive, state: bl.state, x: +(bl.x - CX).toFixed(2), z: +(bl.z - CZ).toFixed(2), t: +bl.t.toFixed(2), stunnedLeft: bl.state === 'stunned' ? +Math.max(0, bl.stunDur - bl.t).toFixed(2) : 0, locked: !!bl.locked },
      airBolts: (GS.airBolts || []).filter(x => x.on).map(x => ({ x: +(x.x - CX).toFixed(2), z: +(x.z - CZ).toFixed(2), hit: !!x.hit })),
      thrown: (GS.thrown || []).filter(x => x.on).map(x => ({ x: +(x.x - CX).toFixed(2), z: +(x.z - CZ).toFixed(2), hit: !!x.hit, stuck: !!x.stuck })),
      breaks: (AR.breaks || []).map(x => ({ type: x.type, broken: !!x.broken })),
      mini: { phase: MINI.phase, state: MINI.state, hp: Math.round(MINI.hp), maxHp: MINI.maxHp, x: +(MINI.x - CX).toFixed(2), z: +(MINI.z - CZ).toFixed(2), y: +(MINI.y || 0).toFixed(2), act: MINI.act, guard: +MINI.guard.toFixed(1), guardMax: MINI.guardMax, guardUp: !!MINI.guardUp, guardBroken: !!MINI.guardBroken, staggerT: +MINI.staggerT.toFixed(2), bleedT: +MINI.bleedT.toFixed(2), ropeStage: MINI.ropeStage, invuln: +MINI.invuln.toFixed(2), visible: !!(MINI.root && MINI.root.visible), freeOn: !!MINI.freeOn, freeDone: !!MINI.freeDone },
      turtles: TURTLES.map(t => ({ i: t.i, alive: !!t.alive, active: !!t.active, state: t.state, hp: Math.round(t.hp), maxHp: t.maxHp, x: +(t.x - CX).toFixed(2), z: +(t.z - CZ).toFixed(2), respawnT: +t.respawnT.toFixed(1) })),
      ktFreed: ktFreedGet(), lastAmbushFail: GS.lastAmbushFail || '', arenaReady: !!GS.arenaReady,
      arenaOn: !!GS.arenaOn, envOn: !!GS.envOn, cine: !!GS.cineOn, music: GS.music, crowd: CROWD.n, excite: +GS.excite.toFixed(2), dog: DOG.state,
      saved: GS.saved ? { x: +GS.saved.x.toFixed(2), z: +GS.saved.z.toFixed(2) } : null
    };
  }
  W.__gladiatorStory = {
    state, isBusy, busy: isBusy, ensureArena, arenaGroup: () => AR.group, setArenaEnv,
    beginAmbush, start: startStory, startStory,
    startRound: (n, skip) => { if (antivirusActive()) return false; if (!GS.active) { if (!startStory({ skipIntro: true })) return false; } startRound(n, skip !== false); return true; },
    skipRound: skipRoundApi,
    skipToBoss: () => { if (!GS.active) return startStory({ skipIntro: true, boss: true, phase: 1 }); return startBossPhase(1, true, { skipIntro: true }); },
    startBoss: (phase) => startBossPhase(phase || 1, true), startBossPhase, setPhase: (p) => startBossPhase(p, true),
    startBossIntro, finishBossIntro, skipIntro: skipCutscene, skipCut: skipCutscene, skipCutscene, finishIntro, finishBossCut, retryDefeat, end: endStoryAndReturn,
    beginBossCut: (kind) => { if (!GS.active) return false; startBossCut(kind === 'toPhase3' ? 'toPhase3' : 'toPhase2'); return true; },
    damageBoss: (n) => { if (GS.mode !== 'bossFight') return 0; return GS.phase === 2 ? bullDamage(n == null ? 100 : +n, false) : champDamage(n == null ? 100 : +n, false); },
    damageBull: (n) => bullDamage(n == null ? 100 : +n, false),
    setBossHp: (n) => { if (GS.phase === 2) { if (BULL.alive) BULL.hp = Math.max(1, Math.min(BULL.maxHp, +n || 1)); return BULL.hp; } if (GS.phase === 1 || GS.phase === 3) { BS.hp = Math.max(1, Math.min(BS.maxHp, +n || 1)); return BS.hp; } return 0; },
    killBoss: () => { if (GS.mode !== 'bossFight' || GS.bossHold) return false; if (GS.phase === 2) { if (BULL.alive) { BULL.hp = 1; bullDamage(99999, true); } return true; } BS.hp = 1; champDamage(99999, true); return true; },
    win: () => {
      if (!GS.active) return false;
      if (GS.mode === 'miniIntro') { finishMiniIntro(); if (GS.mode === 'miniFight') return skipRoundApi(); return true; }
      if (GS.mode === 'fight' || GS.mode === 'miniFight') return skipRoundApi();
      if (GS.mode === 'bossFight') { if (!(GS.phase === 3 && !GS.bossHold)) { if (!GS.bossHold) { startBossPhase(3, true); } } }
      if (GS.victoryAwarded) return true;
      startVictory(); return true;
    },
    /* ---- ROUND 9 THE KOTELTANCOS mini-boss debug hooks ---- */
    startMini: () => startMiniDirect(),
    startMiniIntro: () => { if (antivirusActive()) return false; if (!GS.active) { if (!startStory({ skipIntro: true, miniIntro: true })) return false; return true; } return startMiniIntro() !== false; },
    finishMiniIntro, skipMiniIntro: () => { if (GS.mode === 'miniIntro') { finishMiniIntro(); return true; } return false; },
    startMiniPhase2: () => miniBeginPhase2Instant(),
    miniPhase2: () => miniBeginPhase2Instant(),
    killMini: () => {
      if (GS.mode !== 'miniFight' || GS.miniHold || MINI.state !== 'fight') return false;
      MINI.invuln = 0; MINI.y = 0; if (MINI.ropeStage) { MINI.ropeStage = ''; MINI.act = 'idle'; MINI.actT = 0; teleArrowSet(false); teleRingSet(false); ropeGlowSet('B', 0); }
      if (MINI.phase === 1) { miniDamage(99999, true, null); return MINI.state === 'phaseShift'; }
      miniDamage(99999, true, null); return MINI.state === 'dead';
    },
    damageMini: (n) => { if (GS.mode !== 'miniFight' || MINI.state !== 'fight') return 0; return miniDamage(n == null ? 100 : +n, false, null); },
    setMiniHp: (n) => { if (GS.mode !== 'miniFight' || MINI.state !== 'fight') return 0; MINI.hp = Math.max(1, Math.min(MINI.maxHp, +n || 1)); return MINI.hp; },
    miniSummon: () => { if (GS.mode !== 'miniFight' || MINI.state !== 'fight') return false; miniSummonTurtles(MINI.phase >= 2 ? 3 : 2); return true; },
    miniRope: () => { if (GS.mode === 'miniFight' && MINI.state === 'fight' && MINI.phase >= 2 && !GS.miniHold) return startMiniRopeMove(); return false; },
    miniTurtles: () => TURTLES.map(t => ({ alive: !!t.alive, active: !!t.active, state: t.state, hp: t.hp, x: +(t.x - CX).toFixed(2), z: +(t.z - CZ).toFixed(2) })),
    isKoteltancosFreed: ktFreedGet,
    throwAxe: () => { if (GS.mode !== 'bossFight' || GS.phase !== 1 || GS.bossHold) return false; const dx = player.x - BS.x, dz = player.z - BS.z, d = Math.hypot(dx, dz) || 1; spawnThrownAxe(BS.x + dx / d * 1.1, BS.z + dz / d * 1.1, dx / d, dz / d, 26); gsfx('axeThrow', 0.9); return true; },
    bullCharge: () => { if (GS.mode === 'bossFight' && GS.phase === 2 && BULL.alive) { bullCharge(); return true; } return false; },
    bullStun: (sec) => { if (GS.mode === 'bossFight' && GS.phase === 2 && BULL.alive) { bullStun(sec); return true; } return false; },
    castAirCut: (dx, dz) => { if (GS.mode !== 'bossFight' || GS.phase !== 3 || GS.bossHold) return false; let ux = dx, uz = dz; if (typeof ux !== 'number' || typeof uz !== 'number') { ux = player.x - BS.x; uz = player.z - BS.z; } const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; const b = spawnAirBolt(BS.x + ux * 1.35, BS.z + uz * 1.35, ux, uz); gsfx('airCut', 1.0); return !!b; },
    hurtPlayer: (n) => { if (GS.mode !== 'fight' && GS.mode !== 'bossFight' && GS.mode !== 'miniFight') return 0; return playerHurt(n == null ? 20 : +n, { blockable: false, pierceRoll: true, shake: 0.4 }); },
    killPlayer: () => { if (GS.mode !== 'fight' && GS.mode !== 'bossFight' && GS.mode !== 'miniFight') return false; if (FIGHT) FIGHT.hp = 1; playerHurt(99999, { blockable: false, pierceRoll: true, shake: 0.4 }); return true; },
    applyBleed: () => { applyBleed(); return GS.bleed.t; },
    debug: {
      setInfinite: (v) => { GS.debugInfinite = !!v; return GS.debugInfinite; },
      clearBlur, blur: (s, p) => { blurScreen(s == null ? 0.5 : +s, p == null ? 6 : +p); return GS.blurT; },
      forcePunch: (v) => { if (GS.mode === 'bossFight' && GS.phase !== 2 && !GS.bossHold) { startBossPunch((v == null ? 0 : v | 0) % 3, 0.66, 0.4); return true; } return false; },
      forceWhirlwind: () => { if (GS.mode === 'bossFight' && GS.phase === 3 && !GS.bossHold) { BS.whirlCd = 0; startWhirlwind(); return true; } return false; },
      forceAxe: (a) => { if (GS.mode === 'bossFight' && GS.phase === 3 && !GS.bossHold) { startBossAxeAtk(a || 'axeOverhead'); return true; } return false; },
      forceLeap: () => { if (GS.mode === 'bossFight' && GS.phase === 1 && !GS.bossHold) { BS.act = 'idle'; champLeapStart(); return true; } return false; },
      forceAirCharge: () => { if (GS.mode === 'bossFight' && GS.phase === 3 && !GS.bossHold) { bsSetAct('airCharge', 0.82, 0.82); BS.airLocked = false; BS.chargeGlow = 0; BS.hitDone = false; gsfx('powerCharge', 0.85); return true; } return false; },
      forceStun: (sec) => { if (GS.mode === 'bossFight' && GS.phase === 2 && BULL.alive) { bullStun(sec == null ? BULL_STUN_DUR : +sec); return true; } return false; },
      haki: () => { hakiBlast(); return GS.fearT; },
      setBleed: (sec) => { applyBleed(); if (sec != null) GS.bleed.t = Math.max(0, +sec); return GS.bleed.t; },
      skipCutFlag: (v) => { GS.debugNoCut = !!v; return GS.debugNoCut; },
      jumpCut: (t) => {
        if (GS.mode === 'intro' || GS.mode === 'miniIntro' || GS.mode === 'bossIntro' || GS.mode === 'bossCut' || GS.mode === 'victory') { GS.t = Math.max(0, +t || 0); return GS.t; }
        if (GS.mode === 'miniFight' && MINI.state === 'phaseShift') { MINI.shiftT = Math.max(0, +t || 0); return MINI.shiftT; }
        return -1;
      },
      photo: (lx, ly, lz, tx, ty, tz, fov) => { GS.photo = { lx: +lx, ly: +ly, lz: +lz, tx: +tx, ty: +ty, tz: +tz, fov: +fov || 44 }; return true; },
      unphoto: () => { GS.photo = null; return true; },
      setExcite: (v) => { GS.excite = Math.max(0, Math.min(1.25, +v || 0)); return GS.excite; },
      forceDogOut: () => { dogWalkOut(); return DOG.state; },
      /* ---- ROUND 9 THE KOTELTANCOS hooks ---- */
      startMini: () => startMiniDirect(),
      startMiniIntro: () => { if (antivirusActive()) return false; if (!GS.active) { if (!startStory({ skipIntro: true, miniIntro: true })) return false; return true; } return startMiniIntro() !== false; },
      skipMiniIntro: () => { if (GS.mode === 'miniIntro') { finishMiniIntro(); return true; } return false; },
      miniPhase2: () => miniBeginPhase2Instant(),
      miniRope: () => { if (GS.mode === 'miniFight' && MINI.state === 'fight' && MINI.phase >= 2 && !GS.miniHold) return startMiniRopeMove(); return false; },
      miniFinisher: () => { if (GS.mode === 'miniFight' && MINI.state === 'fight' && !GS.miniHold && !MINI.ropeStage) { MINI.act = 'idle'; miniStartFinisher(); return true; } return false; },
      miniLeap: () => { if (GS.mode === 'miniFight' && MINI.state === 'fight' && !GS.miniHold && !MINI.ropeStage) { MINI.act = 'idle'; miniStartLeapCleave(); return true; } return false; },
      miniShellBash: () => { if (GS.mode === 'miniFight' && MINI.state === 'fight' && !GS.miniHold && !MINI.ropeStage) { MINI.act = 'idle'; miniStartShellBash(); return true; } return false; },
      miniGuard: (v) => { if (GS.mode === 'miniFight' && MINI.state === 'fight') { MINI.guardUp = v !== false; MINI.act = MINI.guardUp ? 'guard' : 'idle'; MINI.guardT = 3; MINI.guard = MINI.guardUp ? 1 : MINI.guardMax; return true; } return false; },
      summonTurtles: (phase) => { if (GS.mode === 'miniFight' && MINI.state === 'fight') { miniSummonTurtles(phase === 2 || MINI.phase >= 2 ? 3 : 2); return true; } return false; },
      killMini: () => W.__gladiatorStory.killMini(),
      miniKillTurtle: (i) => { const t = TURTLES[i | 0]; if (t && t.alive) { killTurtle(t); return true; } return false; }
    }
  };
  try { if (W.__colosseum) W.__colosseum.story = W.__gladiatorStory; } catch (e) { }

  /* ---------- skip button + keyboard / click handlers ---------- */
  try {
    UI.skip.addEventListener('click', (e) => { try { e.preventDefault(); e.stopPropagation(); } catch (er) { } skipCutscene(); });
    UI.skip.addEventListener('pointerdown', (e) => { try { e.stopPropagation(); } catch (er) { } });
  } catch (e) { }
  W.addEventListener('keydown', (e) => {
    if (!GS.active) return;
    if (window.__uiTyping && window.__uiTyping(e)) return;
    const tag = (e.target && e.target.tagName) || ''; if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    const code = e.code || e.key;
    if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') {
      const m = GS.mode;
      if (m === 'intro' || m === 'miniIntro' || m === 'bossIntro' || m === 'bossCut' || (m === 'miniFight' && (MINI.state === 'phaseShift' || MINI.state === 'dead'))) {
        if (skipCutscene()) { try { e.preventDefault(); e.stopImmediatePropagation(); } catch (er) { } }
      } else if (m === 'victory') {
        if (GS.t >= VIC_DONE_T) { endStoryAndReturn(); try { e.preventDefault(); e.stopImmediatePropagation(); } catch (er) { } }
        else if (GS.t >= 1.6) { skipCutscene(); try { e.preventDefault(); e.stopImmediatePropagation(); } catch (er) { } }
      } else if (m === 'defeat' && GS.defeatShown) {
        retryDefeat('current'); try { e.preventDefault(); e.stopImmediatePropagation(); } catch (er) { }
      }
    }
  }, true);
  W.addEventListener('pointerdown', (e) => {
    if (!GS.active || GS.mode !== 'victory' || !GS.victoryHintOn || GS.t < VIC_DONE_T) return;
    const t = e.target; if (t && t.closest && t.closest('button')) return;
    endStoryAndReturn();
  }, true);

  /* ---------- main frame hook ---------- */
  frameHooks.push(function gladFrame(dt) {
    if (!(dt > 0)) dt = 0.016; if (dt > 0.05) dt = 0.05;
    try { gaBossOstTick(dt); } catch (e) { }
    if (!GS.active) {
      if (GS.blurT > 0) { GS.blurT = 0; try { renderer.domElement.style.filter = ''; renderer.domElement.style.transition = ''; } catch (e) { } }
      return;
    }
    const m = GS.mode;
    // dialogue pacing: freeze the cutscene clock only on SPOKEN lines (named speaker); narration
    // captions (who = '') are timed beats and auto-advance so action/camera choreography stays intact
    let mdt = dt;
    try {
      if (GS._dlgMode !== m) { GS._dlgMode = m; if (window.__dlg) window.__dlg.reset(); }
      if ((m === 'intro' || m === 'miniIntro' || m === 'bossIntro' || m === 'bossCut' || m === 'victory' || m === 'ambush') && window.__dlg) {
        const capEl = document.querySelector('#glad-cap .gc-txt');
        const capTxt = capEl ? capEl.textContent : '';
        const whoEl = document.querySelector('#glad-cap .gc-who');
        const whoTxt = whoEl ? whoEl.textContent.trim() : '';
        if (capTxt && capTxt.trim() && whoTxt) {
          const gid = 'glad-' + m + '-' + (GS.cf || 0);
          if (window.__dlg.hold(gid, window.__dlgMin(whoTxt + ' ' + capTxt))) mdt = 0;
        } else window.__dlg.reset();
      }
    } catch (e) { }
    // visibility guard: the arena group must stay visible for every in-arena mode (prevents fighters vanishing for a frame)
    if (GS.arenaOn && AR.group && !AR.group.visible) AR.group.visible = true;
    // the story owns the HP pool while active: undo any passive heal the base game's regen/pet hooks applied this
    // frame before our tick runs (our own win / phase-transition heals happen inside this hook and stick)
    if (typeof FIGHT !== 'undefined' && FIGHT) {
      const hk = m + '|' + GS.round + '|' + GS.phase;
      if (GS._hpKey === hk && GS._hpAnchor != null && FIGHT.hp > GS._hpAnchor + 0.005) FIGHT.hp = Math.min(FIGHT.hp, GS._hpAnchor);
      GS._hpKey = hk;
    }
    try { teleArrowSet(false); teleRingSet(false); } catch (e) { }
    if (m === 'ambush') { try { ambushTick(mdt); } catch (e) { console.warn('[glad] ambush', e); } }
    else if (m === 'intro') { try { introTick(mdt); } catch (e) { console.warn('[glad] intro', e); } }
    else if (m === 'roundIntro') { GS.t += dt; try { roundIntroTick(dt); } catch (e) { console.warn('[glad] roundIntro', e); } }
    else if (m === 'fight') { GS.t += dt; try { fightTick(dt); } catch (e) { console.warn('[glad] fight', e); } }
    else if (m === 'miniIntro') { try { miniIntroTick(mdt); } catch (e) { console.warn('[glad] miniIntro', e); } }
    else if (m === 'miniFight') { GS.t += dt; try { miniFightTick(dt); } catch (e) { console.warn('[glad] miniFight', e); } }
    else if (m === 'roundWin') { GS.t += dt; try { roundWinTick(dt); } catch (e) { console.warn('[glad] roundWin', e); } }
    else if (m === 'defeat') { GS.t += dt; try { defeatTick(dt); } catch (e) { console.warn('[glad] defeat', e); } }
    else if (m === 'bossIntro') { try { bossIntroTick(mdt); } catch (e) { console.warn('[glad] bossIntro', e); } }
    else if (m === 'bossCut') { try { bossCutTick(mdt); } catch (e) { console.warn('[glad] bossCut', e); } }
    else if (m === 'bossFight') { GS.t += dt; try { bossFightTick(dt); } catch (e) { console.warn('[glad] bossFight', e); } }
    else if (m === 'victory') { try { victoryTick(mdt); } catch (e) { console.warn('[glad] victory', e); } }
    if (!GS.active) return;      // the tick above may have ended the story
    if (GS.photo) { try { setCineCam(GS.photo.lx, GS.photo.ly, GS.photo.lz, GS.photo.tx, GS.photo.ty, GS.photo.tz, 0, GS.photo.fov); } catch (e) { } }
    // ---- shared per-frame visuals ----
    try { blurTick(dt); } catch (e) { }
    try { floatsTick(dt); } catch (e) { }
    try { if (AR.group && AR.group.visible) { fxTick(dt); arenaTick(dt); } } catch (e) { }
    // hurt vignette
    const fighting = (GS.mode === 'fight' || GS.mode === 'bossFight' || GS.mode === 'miniFight');
    if (GS.hurtVig > 0.001 || GS.bleed.t > 0) {
      if (fighting) GS.hurtVig = Math.max(0, GS.hurtVig - dt * 1.9);
      else if (GS.mode !== 'defeat' && GS.mode !== 'ambush') GS.hurtVig = Math.max(0, GS.hurtVig - dt * 2.6);
      let v = GS.hurtVig * (GS.mode === 'ambush' || GS.mode === 'defeat' ? 0.55 : 0.72);
      if (fighting && GS.bleed.t > 0) v = Math.max(v, 0.18 + 0.1 * Math.sin(GS.t * 5));
      if (GS.hurtVig < 0.001 && !(fighting && GS.bleed.t > 0)) v = 0;
      setStyle(UI.vig, 'opacity', v > 0.004 ? v.toFixed(3) : '0');
    } else if (GS._vigWasOn) setStyle(UI.vig, 'opacity', '0');
    GS._vigWasOn = GS.hurtVig > 0.001;
    // camera shake (applied after every camera placement, FP or cinematic)
    if (GS.shake > 0.004) {
      const a = GS.shake;
      camera.position.x += (Math.random() - 0.5) * 0.085 * a; camera.position.y += (Math.random() - 0.5) * 0.07 * a; camera.position.z += (Math.random() - 0.5) * 0.04 * a;
      camera.rotateZ((Math.random() - 0.5) * 0.03 * a);
      GS.shake *= Math.exp(-dt * 5.2);
    } else GS.shake = 0;
    // conqueror's haki residual fear: high-frequency camera shiver + dark violet vignette + shaky viewmodel
    if (GS.fearT > 0) {
      GS.fearT = Math.max(0, GS.fearT - dt);
      const fk = Math.min(1, GS.fearT / 0.6) * Math.min(1, 0.35 + (GS.fearMax - GS.fearT) / 0.25);
      const tt = (typeof totalT === 'number' ? totalT : performance.now() / 1000);
      camera.position.x += (Math.sin(tt * 61.3) * 0.016 + Math.sin(tt * 43.1) * 0.008) * fk;
      camera.position.y += Math.sin(tt * 57.7 + 1.1) * 0.012 * fk;
      camera.rotateZ((Math.sin(tt * 47.9) * 0.010 + Math.sin(tt * 83.3) * 0.004) * fk);
      camera.rotateX(Math.sin(tt * 53.3) * 0.005 * fk);
      try { if (UI.haki) UI.haki.style.opacity = String(Math.min(0.85, (0.38 + 0.14 * Math.sin(tt * 16)) * Math.min(1, GS.fearT / 0.35) * Math.min(1, 0.35 + (GS.fearMax - GS.fearT) / 0.3))); } catch (e) { }
      try { if (typeof viewG !== 'undefined' && viewG && viewG.visible) { viewG.position.x += Math.sin(tt * 52.0) * 0.006 * fk; viewG.position.y += Math.cos(tt * 47.0) * 0.005 * fk; viewG.rotation.z += Math.sin(tt * 49.0) * 0.008 * fk; } } catch (e) { }
    } else if (GS._fearWasOn) { try { if (UI.haki) UI.haki.style.opacity = '0'; } catch (e) { } }
    GS._fearWasOn = GS.fearT > 0;
    // keep the arena floating-dust/motes clock & viewmodel consistent with first person
    if (GS.mode === 'fight' || GS.mode === 'bossFight' || GS.mode === 'miniFight' || GS.mode === 'roundIntro' || GS.mode === 'roundWin') {
      try { if (typeof viewG !== 'undefined' && viewG && !viewG.visible) viewG.visible = true; } catch (e) { }
    }
    if (typeof FIGHT !== 'undefined' && FIGHT && GS.active) { GS._hpKey = GS.mode + '|' + GS.round + '|' + GS.phase; GS._hpAnchor = FIGHT.hp; }
  });
})();
