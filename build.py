#!/usr/bin/env python3
"""Assemble the single-file room game: template + css + three.min.js + postprocessing shaders + textures + game js."""
import base64, os, glob, json, shutil

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "src")
DIST = os.path.join(ROOT, "dist")
TEX = os.path.join(ROOT, "textures")
POST = os.path.join(ROOT, "vendor", "post")
os.makedirs(DIST, exist_ok=True)

tpl = open(os.path.join(SRC, "template.html"), encoding="utf-8").read()
css = open(os.path.join(SRC, "style.css"), encoding="utf-8").read()

three = open(os.path.join(ROOT, "vendor", "three.min.js"), encoding="utf-8").read()
# r147 examples/js GLTFLoader (UMD-style, attaches THREE.GLTFLoader) — loads the Jazzy dog glb
loader_p = os.path.join(ROOT, "vendor", "GLTFLoader.js")
if os.path.exists(loader_p):
    three += "\n;\n" + open(loader_p, encoding="utf-8").read()
# r147 examples/js post-processing passes (UMD-style, attach to THREE.*) — order matters
for name in ("CopyShader.js", "LuminosityHighPassShader.js", "EffectComposer.js", "MaskPass.js",
             "RenderPass.js", "ShaderPass.js", "UnrealBloomPass.js",
             "SSAOShader.js", "SimplexNoise.js", "SSAOPass.js"):
    p = os.path.join(POST, name)
    if os.path.exists(p):
        three += "\n;\n" + open(p, encoding="utf-8").read()
# peerjs (WebRTC, exposes window.Peer) for the online multiplayer
peer_p = os.path.join(ROOT, "vendor", "peerjs.min.js")
if os.path.exists(peer_p):
    three += "\n;\n" + open(peer_p, encoding="utf-8").read()
three = three.replace("</script", "<\\/script")

tex_items = []
_TEX_MIME = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}
for fn in sorted(os.listdir(TEX)) if os.path.isdir(TEX) else []:
    ext = os.path.splitext(fn)[1].lower()
    if ext not in _TEX_MIME:
        continue
    p = os.path.join(TEX, fn)
    nm = os.path.splitext(fn)[0]
    b = base64.b64encode(open(p, "rb").read()).decode("ascii")
    tex_items.append(f'"{nm}":"data:{_TEX_MIME[ext]};base64,{b}"')
texjs = "window.TEX={" + ",".join(tex_items) + "};"

# GLB models are copied to dist/assets/glb/*.glb and fetched in parallel during prewarm
# (window.__GLB_ASSETS manifest below). Previously each GLB was base64-inlined into the HTML
# (~6.8 MB of b64 that had to download + parse before the game could start). The __*_B64 slots
# stay defined (empty) so older loader code paths keep working; loaders prefer the external
# URL and fall back to procedural visuals if a fetch fails. Missing file => key omitted.
GLB_ASSET_DIR = os.path.join(DIST, "assets", "glb")
os.makedirs(GLB_ASSET_DIR, exist_ok=True)
for _old in glob.glob(os.path.join(GLB_ASSET_DIR, "*.glb")):
    try:
        os.remove(_old)
    except OSError:
        pass

def copy_glb(src_path, dst_name):
    try:
        shutil.copyfile(src_path, os.path.join(GLB_ASSET_DIR, dst_name))
        return "assets/glb/" + dst_name
    except Exception as _e:
        print("glb copy failed:", src_path, _e)
        return ""

# approved Blender dog model (vendor/jazzy_dog.glb; fallback: gitignored analysis work folder)
glb_p = os.path.join(ROOT, "vendor", "jazzy_dog.glb")
if not os.path.exists(glb_p):
    glb_p = os.path.join(ROOT, "analysis", "dog-model", "jazzy_dog.glb")
_glb_assets = {}
if os.path.exists(glb_p):
    _u = copy_glb(glb_p, "jazzy_dog.glb")
    if _u:
        _glb_assets["jazzy"] = _u
else:
    print("jazzy: dog GLB missing -> procedural dog stays")
glbjs = 'window.__JAZZY_GLB_B64="";'

# high-detail roommodels GLBs (vendor/models/*.glb)
_MODELS = [("revolver", "revolver.glb"), ("headphones", "headphones.glb"), ("mouse", "mouse.glb"),
           ("crane", "crane_bottle.glb"), ("crane_empty", "crane_bottle_empty.glb"),
           ("koteltancos", "koteltancos.glb")]
_model_assets = {}
for _mk, _mfn in _MODELS:
    _mp = os.path.join(ROOT, "vendor", "models", _mfn)
    if os.path.exists(_mp):
        _u = copy_glb(_mp, _mfn)
        if _u:
            _model_assets[_mk] = _u
    else:
        print("models: vendor/models/%s missing -> key '%s' skipped (procedural fallback stays)" % (_mfn, _mk))
_glb_assets["models"] = _model_assets
glbjs += '\nwindow.__MODEL_GLB_B64={};'

# CC0 hero character GLB (vendor/hero_cc0.glb) — missing => part_05 keeps procedural humanoids.
_hero_p = os.path.join(ROOT, "vendor", "hero_cc0.glb")
if os.path.exists(_hero_p):
    _u = copy_glb(_hero_p, "hero_cc0.glb")
    if _u:
        _glb_assets["hero"] = _u
else:
    print("hero: vendor/hero_cc0.glb missing -> procedural characters stay")
glbjs += '\nwindow.__HERO_GLB_B64="";'

# CC0 PSX first-person arms (vendor/fp_hands_psx.glb) — missing => procedural fallback stays.
_fp_hands_p = os.path.join(ROOT, "vendor", "fp_hands_psx.glb")
if os.path.exists(_fp_hands_p):
    _u = copy_glb(_fp_hands_p, "fp_hands_psx.glb")
    if _u:
        _glb_assets["fpHands"] = _u
else:
    print("fp hands: vendor/fp_hands_psx.glb missing -> procedural fallback stays")
glbjs += '\nwindow.__FP_HANDS_GLB_B64="";'
glbjs += '\nwindow.__GLB_ASSETS=' + json.dumps(_glb_assets) + ';'

# Audio tracks are copied to dist/assets/*.mp3 and referenced by URL. Previously each track was emitted as a sibling
# base64 <script> (~22 MiB total) which had to be downloaded and parsed on every page load before the game could start.
AUDIO_ASSET_DIR = os.path.join(DIST, "assets")
os.makedirs(AUDIO_ASSET_DIR, exist_ok=True)
for _old in glob.glob(os.path.join(AUDIO_ASSET_DIR, "audio_*.js")):
    try:
        os.remove(_old)
    except OSError:
        pass
for _old in glob.glob(os.path.join(AUDIO_ASSET_DIR, "audio_*.mp3")):
    try:
        os.remove(_old)
    except OSError:
        pass
media_scripts = []


def copy_audio_file(src_path, dst_name):
    try:
        shutil.copyfile(src_path, os.path.join(AUDIO_ASSET_DIR, dst_name))
        return "assets/" + dst_name
    except Exception as _e:
        print("audio copy failed:", src_path, _e)
        return ""


# D4N1GX fight music (cust_audio/d4_audio/PHASE{1,2,3}_MUSIC.mp3)
_D4_AUDIO = [("d4_p1", "cust_audio/d4_audio/PHASE1_MUSIC.mp3"), ("d4_p2", "cust_audio/d4_audio/PHASE2_MUSIC.mp3"),
             ("d4_p3", "cust_audio/d4_audio/PHASE3_MUSIC.mp3")]
_d4_map = {}
for _ak, _ap in _D4_AUDIO:
    _full = os.path.join(ROOT, _ap)
    if os.path.exists(_full):
        _u = copy_audio_file(_full, "d4_%s.mp3" % _ak.split("_")[1])
        if _u:
            _d4_map[_ak] = _u
    else:
        print("d4 audio: %s missing -> key '%s' skipped (synth fallback stays)" % (_ap, _ak))
glbjs += '\nwindow.__D4_AUDIO_B64=' + json.dumps(_d4_map) + ';'

# THE PROPHET boss audio (cust_audio/ostr_ost.mp3 + ostr_voice.mp3)
_OSTR_AUDIO = [("ostr_music", "cust_audio/ostr_ost.mp3"), ("ostr_voice", "cust_audio/ostr_voice.mp3")]
_ostr_map = {}
for _ak, _ap in _OSTR_AUDIO:
    _full = os.path.join(ROOT, _ap)
    if os.path.exists(_full):
        _u = copy_audio_file(_full, _ap.split("/")[-1])
        if _u:
            _ostr_map[_ak] = _u
    else:
        print("prophet audio: %s missing -> key '%s' skipped (synth fallback stays)" % (_ap, _ak))
glbjs += '\nwindow.__OSTR_AUDIO_B64=' + json.dumps(_ostr_map) + ';'

# round-10 gladiator boss entrance OST (cust_audio/glad_boss_ost.mp3)
glbjs += '\nwindow.__GLAD_BOSS_OST="";'
_glad_boss_p = os.path.join(ROOT, "cust_audio", "glad_boss_ost.mp3")
if os.path.exists(_glad_boss_p):
    _u = copy_audio_file(_glad_boss_p, "glad_boss_ost.mp3")
    if _u:
        glbjs += 'window.__GLAD_BOSS_OST=' + json.dumps(_u) + ';'
else:
    print("glad boss ost: cust_audio/glad_boss_ost.mp3 missing -> procedural boss music stays")

# main-room song loop (cust_audio/ost_main_1.mp3)
_main_song_p = os.path.join(ROOT, "cust_audio", "ost_main_1.mp3")
if os.path.exists(_main_song_p):
    _u = copy_audio_file(_main_song_p, "ost_main_1.mp3")
    glbjs += '\nwindow.__MAIN_SONG_B64=' + json.dumps(_u) + ';'
else:
    print("main song: cust_audio/ost_main_1.mp3 missing -> key '__MAIN_SONG_B64' left empty (silent)")
    glbjs += '\nwindow.__MAIN_SONG_B64="";'


# Accounts/casino/levels backend URL (Cloudflare Worker + D1 in server/).
# Priority: ROOM_API_BASE env var -> server/api_base.txt -> api_base.txt (first non-comment line)
_api_base = os.environ.get('ROOM_API_BASE', '').strip()
if not _api_base:
    for _ab in (os.path.join(ROOT, 'server', 'api_base.txt'), os.path.join(ROOT, 'api_base.txt')):
        if os.path.exists(_ab):
            try:
                for _line in open(_ab, encoding='utf-8').read().splitlines():
                    _s = _line.strip()
                    if _s and not _s.startswith('#'):
                        _api_base = _s
                        break
            except Exception:
                pass
        if _api_base:
            break
glbjs += '\nwindow.__ROOM_API_BASE=' + json.dumps(_api_base) + ';'
# expose the API base early in <head> too, so the pre-landing /unplug/status gate can run before game scripts load
tpl = tpl.replace('/*__API_BASE_EARLY__*/ ""', json.dumps(_api_base))

parts = sorted(glob.glob(os.path.join(SRC, "part_*.js")))
# staged boot: the whole game lives in one async closure (shared lexical scope, same load order) that only runs on PLAY.
# Between parts the loader gets a real progress step (stage text + cumulative %), yielding frames so the UI stays fluid.
STAGES = {
    "part_01_core.js":      ("RENDERER · TONE MAPPING · BEDROOM SHELL", 7),
    "part_02_props.js":     ("BEDROOM FURNITURE + MATERIAL KIT", 7),
    "part_02b_living.js":   ("LIVING ROOM · KITCHEN · BATHROOM", 8),
    "part_02c_spareroom.js": ("SPARE ROOM · HALLWAY DOOR · DESK", 3),
    "part_03_player.js":    ("PLAYER · PHYSICS · CONTROLS", 4),
    "part_04_post.js":      ("LIGHTING · POST-PROCESSING + IBL", 15),
    "part_05_char_net.js":  ("CHARACTER RIGS · MULTIPLAYER", 8),
    "part_06_fight.js":     ("WEAPONS · COMBAT · ROUNDS", 6),
    "part_07_extras.js":    ("CUSTOMIZER · BOOMBOX · HEAL BOTTLE", 3),
    "part_08_optimize.js":  ("MESH MERGE / DRAW-CALL PASS", 2),
    "part_09_audio.js":     ("AUDIO ENGINE + SOUNDS", 3),
    "part_10_features.js":  ("HIT FX · JAZZY · BOTS · LEVELS", 6),
    "part_11_peta.js":      ("PETA CUTSCENE", 2),
    "part_12_debug.js":     ("DEBUG TOOLS", 1),
    "part_13_hangout.js":   ("TV · LOUNGE · LIGHT SWITCHES", 2),
    "part_14_props.js":     ("PROP PHYSICS", 4),
    "part_15_voice.js":     ("VOICE · EMOTE WHEEL", 3),
    "part_16_screen.js":    ("DESK PC SCREEN SHARE", 1),
    "part_17_settings.js":  ("SETTINGS · FINAL TOUCHES", 2),
    "part_18_boss.js":      ("BOSS ARENA · THE PROPHET", 2),
    "part_19_easter.js":    ("EASTER EGG · HOUSE EXPLOSION", 1),
    "part_20_juice.js":     ("AUDIO JUICE · SQUASH & STRETCH", 1),
    "part_21_fx.js":        ("DECALS · THROW RETICLE · ARROW", 1),
    "part_22_models.js":    ("HIGH-DETAIL PROPS · REVOLVER · HEADPHONES · BOTTLE", 2),
    "part_23_d4n1gx.js":    ("MONITOR-VERSE · D4N1GX-48", 5),
    "part_24_sandbox.js":   ("SANDBOX FREEMODE READY", 1),
    "part_25_jazzy.js":     ("SECRET BOSS · JAZZY", 1),
    "part_26_polish.js":    ("DUST · FINAL POLISH", 1),
    "part_27_ui.js":        ("MENU · UI READY", 1),
    "part_28_casino_core.js":  ("LUCKY ROOM · ACCOUNTS", 2),
    "part_29_casino_room.js":  ("LUCKY ROOM · CASINO", 2),
    "part_30_casino_games.js": ("LUCKY ROOM · GAMES · SHOP", 2),
    "part_32_sim_core.js": ("BREAK SIM · ASSETS", 1),
    "part_33_dealer.js":     ("TRENCH-COAT DOG · DEALER", 1),
    "part_34_jackpot_loan.js": ("JACKPOT FX · LOAN SHARK", 1),
    "part_35_admin.js": ("ADMIN MODE · HAKI", 1),
    "part_36_colosseum.js": ("COLOSSEUM · ARENA", 1),
    "part_37_meta.js": ("REALITY.ENGINE · TROPHIES", 1),
    "part_38_main_song.js": ("MAIN ROOM SONG · AMBIENCE", 1),
    "part_39_gladiator_story.js": ("GLADIATOR STORY · COLOSSEUM", 2),
    "part_40_sim_corruption.js": ("REALITY CORRUPTION · POST-SIM", 2),
    "part_41_bed_sleep.js": ("ROOM · BED · MIDNIGHT", 1),
    "part_42_void_endgame.js": ("THE VOID · ANTIVIRUS", 1),
    "part_43_the_one_boss.js": ("THE ONE · FINAL ENCOUNTER", 2),
    "part_44_endings.js": ("ENDINGS · REALITY RESTORED", 1),
    "part_45_letters.js": ("THE LETTER · SKETCHING JAZZY · GLASS HUM", 1),
}
# parts whose synchronous top-level build is heavy enough that the loader label must paint a frame
# before they start (forced yield in __boot.step); light parts keep the ~55 ms throttled yield
HEAVY_PARTS = {
    "part_01_core.js", "part_04_post.js", "part_05_char_net.js", "part_10_features.js",
    "part_18_boss.js", "part_22_models.js", "part_23_d4n1gx.js", "part_36_colosseum.js",
    "part_39_gladiator_story.js", "part_43_the_one_boss.js",
}

def step_js(label, pct, force=False):
    # json.dumps safely escapes the stage label for the single-quoted JS call (labels are rendered in the terminal loader log)
    if force:
        return ";try { if (window.__boot) await window.__boot.step(%s, %d, true); } catch (e) { }" % (json.dumps(label), pct)
    return ";try { if (window.__boot) await window.__boot.step(%s, %d); } catch (e) { }" % (json.dumps(label), pct)

# prewarm (warm-up): after every part has run, parts that own lazily built assets (boss arena, easter-egg FX, weapon
# models, ...) register a task on window.__prewarm = [{ run, show, hide }].
#   run()  : build the hidden assets (may await __bootPause() to stay cooperative)
#   show() : temporarily put them in the exact render state gameplay will use
#   hide() : restore the hidden state
# The warm-up render frame runs once in the base state, then once per task with task.show() applied, so every material /
# program variant (incl. light-count variants) is compiled and every texture/buffer uploaded during the loader instead
# of on first use mid-game.
COMPILE_JS = ""
step_code = []
cum = 0
for p in parts:
    name = os.path.basename(p)
    label, weight = STAGES.get(name, ("LOADING", 2))
    cum = min(88, cum + weight)
    # show the stage label + % BEFORE the part's synchronous build runs, so the loader bar/label repaint for the true current stage
    step_code.append(step_js(label, cum, name in HEAVY_PARTS))
    step_code.append(";try{window.__bootPerf=window.__bootPerf||{parts:[],prewarm:[],renders:[],t0:performance.now(),renderStart:0};window.__bootPerf.renderStart=window.__bootPerf.renderStart||performance.now();var __bootPartT0=performance.now();}catch(e){}")
    step_code.append(open(p, encoding="utf-8").read())
    step_code.append(";try{window.__bootPerf.parts.push(['%s',Math.round(performance.now()-__bootPartT0)]);}catch(e){}" % label.replace("'", ""))
# warm-up after everything is built: build the lazily-created extras, then compile the materials (characters/weapons/post
# passes + alternate render states) and upload textures via warm frames
PREWARM = "".join([
    "\n;try {",
    step_js("PREPARING ARENA · EFFECTS · WEAPON MODELS", 92),
    """;try {
      var __pl = window.__prewarm || (window.__prewarm = []);
      window.__prewarmLazy = window.__prewarmLazy || [];
      for (var __pi = 0; __pi < __pl.length; __pi++) {
        var __pt = __pl[__pi];
        if (__pt && __pt.lazy) { window.__prewarmLazy.push(__pt); continue; }
        // progress + a real frame between tasks so the terminal loader paints and percentages move
        // during GLB/actor parsing instead of freezing on the prewarm label
        try { if (window.__boot && window.__boot.warm) await window.__boot.warm(__pi, Math.max(1, __pl.length)); } catch (eW0) { }
        try { if (typeof window.__bootPause === 'function') await window.__bootPause(); } catch (eY0) { }
        var __prT0 = performance.now();
        if (__pt && typeof __pt.run === 'function') { try { await __pt.run(); } catch (e) { console.warn('[boot] prewarm', e); } }
        try { window.__bootPerf.prewarm.push({ i: __pi, label: (__pt && __pt.label) || '', run: Math.round(performance.now() - __prT0), show: typeof (__pt && __pt.show) === 'function' }); } catch (eP) { }
        try { if (window.__boot && window.__boot.warm) await window.__boot.warm(__pi + 1, Math.max(1, __pl.length)); } catch (eW1) { }
      }
      try { window.__prewarmLazy.sort(function (a, b) { return (b.lazyPrio || 0) - (a.lazyPrio || 0); }); } catch (eS) { }
      try { if (window.__warmNormalizeMats) window.__warmNormalizeMats(); } catch (eN) { }
    } catch (e) { console.warn('[boot] prewarm list', e); }""",
    step_js("WARMING UP RENDER PIPELINE", 97),
    """;try {
      if (typeof adoptViewmodel === 'function') adoptViewmodel();
      var __fwBase = null;   // keep authored visibility: only the main room is warmed at boot; heavy side stages are deferred
      var __wrT0 = performance.now();
      try { if (typeof window.__bootPause === 'function') await window.__bootPause(); } catch (eY1) { }
      try {
        // ONE base composer frame (its SSAO pass also compiles the override/normal-material variants for
        // everything visible). The per-task SSAO-override + lite renders that used to run here are replaced
        // by __warmCompile() in the variant loop below.
        if (typeof window.__warmFull === 'function') window.__warmFull();
        else if (typeof renderFn === 'function' && renderFn) renderFn(); else if (typeof renderer !== 'undefined') renderer.render(scene, camera);
      } finally {
        try { window.__bootPerf.renders.push({ label: 'base', ms: Math.round(performance.now() - __wrT0) }); } catch (eR) { }
        if (typeof window.__warmRestoreAll === 'function') window.__warmRestoreAll(__fwBase);
      }
    } catch (e) { console.warn('[boot] warm render', e); }
    try { if (window.__boot && window.__boot.warm) { await window.__boot.warm(1, (window.__prewarm || []).length + 1); } } catch (e) { }""",
    """;try {
      var __pl2 = window.__prewarm || [];
      for (var __pj = 0; __pj < __pl2.length; __pj++) {
        var __ps = __pl2[__pj];
        if (__ps && __ps.lazy) continue;
        if (!__ps || typeof __ps.show !== 'function') { if (window.__boot && window.__boot.warm) { try { await window.__boot.warm(__pj + 2, __pl2.length + 1); } catch (eW) { } } continue; }
        try { if (typeof window.__bootPause === 'function') await window.__bootPause(); } catch (eY2) { }
        var __shT0 = performance.now();
        try { __ps.show(); } catch (e) { console.warn('[boot] prewarm show', e); continue; }
        try { if (window.__warmNormalizeMats) window.__warmNormalizeMats(); } catch (eN3) { }
        try {
          // Targeted compile/upload pass instead of a full render per task: renderer.compile() in the linear
          // post context compiles every program for the shown context (incl. hidden pooled objects, which
          // __warmCompile forces visible for the compile and restores after), and uploads all textures.
          // show() is still needed for the few tasks with a distinct light-count/env context (boss arena):
          // compile() derives its light state from the visible graph, so at most that one extra show matters.
          if (window.__warmCompile) window.__warmCompile();
          else if (typeof window.__warmLite === 'function') window.__warmLite();
        } catch (e2) { console.warn('[boot] prewarm compile', e2); }
        try { window.__bootPerf.renders.push({ label: (__ps && __ps.label) || ('task' + __pj), ms: Math.round(performance.now() - __shT0) }); } catch (eR2) { }
        try { if (typeof __ps.hide === 'function') __ps.hide(); } catch (e3) { console.warn('[boot] prewarm hide', e3); }
        if (window.__boot && window.__boot.warm) { try { await window.__boot.warm(__pj + 2, __pl2.length + 1); } catch (eW) { } }
      }
      // one deduped texture-upload sweep after every variant show (compile() already uploads; this catches
      // any texture a show() wired up after its own compile pass)
      try { if (window.__warmUploadTextures) window.__warmUploadTextures(); } catch (eU0) { }
    } catch (e) { console.warn('[boot] prewarm variants', e); }""",
    step_js("READY", 100),
    """;try {
      window.__lazyChip = null;
      window.__lazyChipShow = function (txt) {
        try {
          if (!window.__lazyChip) {
            var el = document.createElement('div'); el.id = 'extra-warm-chip';
            el.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:2147480000;padding:7px 12px;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.8);color:#fff;font:700 10px Consolas,monospace;letter-spacing:.14em;pointer-events:none;border-radius:4px';
            document.body.appendChild(el); window.__lazyChip = el;
          }
          window.__lazyChip.textContent = txt || '';
          window.__lazyChip.style.display = txt ? 'block' : 'none';
        } catch (e) { }
      };
      /* Budgeted, resumable idle queue for lazy prewarm tasks (sorted by lazyPrio desc at build time;
         the Prophet boss is NO LONGER lazy - it builds during the loader - D4 prio 10 runs first here).
         One task per idle slice (requestIdleCallback, setTimeout fallback); long run()s yield internally
         via __bootPause. The queue pauses while the tab is hidden, during cutscenes/boss fights, and
         during play when fps is unhealthy (FPS guard ema worse than ~42fps), then resumes by itself -
         __lazyStoppedForPlay is now a transient "currently suspended for play/busy" flag, cleared on
         resume/drain (nothing outside this generated block reads it). A task that becomes busy mid-run
         is requeued at the front (run()s are idempotent builds) instead of being left half-built. */
      window.__lazyStoppedForPlay = false;
      var __lazyBusyNow = function () {
        try {
          if (document.hidden) return true;
          if (document.body.classList.contains('boss-active')) return true;
          var bs = window.__bossStage; if (bs && bs.active) return true;
          if (window.__cutscene && window.__cutscene.active) return true;
          if (document.body.classList.contains('playing')) {
            var fg = window.__fpsguard;
            if (fg && typeof fg.state === 'function') {
              var st = fg.state();
              if (st && typeof st.ema === 'number' && st.ema > 0.024) return true;   // sustained >~42 fps only
            } else return true;   // playing with no fps telemetry: stay safe
          }
        } catch (e) { return true; }
        return false;
      };
      var __lazyDefer = function () {
        window.__lazyChipShow('');
        try { window.__lazyStoppedForPlay = document.body.classList.contains('playing'); } catch (e) { }
        // single slow backoff poll while busy - not a retry spin
        if (window.__lazyPollTimer) clearTimeout(window.__lazyPollTimer);
        window.__lazyPollTimer = setTimeout(function () { window.__lazyPollTimer = null; try { window.__warmLazyTick(); } catch (e) { } }, 1200);
      };
      window.__warmLazyTick = function () {
        if (window.__lazyWarming || window.__lazyScheduled) return;
        if (typeof location !== 'undefined' && /[?&]nolazy=1/.test(location.search || '')) return;
        var q = window.__prewarmLazy || [];
        if (!q.length) { window.__lazyChipShow(''); window.__lazyStoppedForPlay = false; return; }
        window.__lazyScheduled = true;
        var runIdle = function () {
          window.__lazyScheduled = false;
          if (window.__lazyWarming) return;
          q = window.__prewarmLazy || [];
          if (!q.length) { window.__lazyChipShow(''); window.__lazyStoppedForPlay = false; return; }
          if (__lazyBusyNow()) { __lazyDefer(); return; }
          window.__lazyStoppedForPlay = false;
          window.__lazyWarming = true;
          (async function () {
            var pt = q[0];
            try {
              var playingNow = false;
              try { playingNow = document.body.classList.contains('playing'); } catch (e) { }
              if (!playingNow) window.__lazyChipShow('PREPARING EXTRA SCENE ' + q.length + ' ...');
              try { if (pt && typeof pt.run === 'function') await pt.run(); } catch (eL) { }
              if (__lazyBusyNow()) { __lazyDefer(); return; }   // clean requeue: pt stays at q[0], rerun next slice
              q.shift();
              try { if (window.__warmNormalizeMats) window.__warmNormalizeMats(); } catch (eN2) { }
              if (pt && typeof pt.show === 'function') {
                try { pt.show(); } catch (eS) { }
                try {
                  if (window.__warmCompile) window.__warmCompile();
                  else if (typeof window.__warmLite === 'function') window.__warmLite();
                } catch (eW) { }
                try { if (typeof pt.hide === 'function') pt.hide(); } catch (eH) { }
              }
              try { if (window.__warmUploadTextures) window.__warmUploadTextures(); } catch (eU) { }
            } finally {
              window.__lazyWarming = false;
              window.__lazyChipShow('');
            }
            if (q.length) { try { window.__warmLazyTick(); } catch (e) { } }   // next idle slice
          })();
        };
        if (typeof requestIdleCallback === 'function') requestIdleCallback(runIdle, { timeout: 1000 });
        else setTimeout(runIdle, 50);
      };
    } catch (e) { }""",
    "} catch (e) { }\n",
])
game = ("window.__startRoomGame = function () { return (async function () {\n"
        + "\n;\n".join(step_code)
        + PREWARM
        + "\n;\n})().then(function () { try { if (window.__bootPerf) window.__bootPerf.done = Math.round(performance.now() - window.__bootPerf.t0); if (window.__boot) window.__boot.finish(); } catch (e) { } try { setTimeout(function () { if (window.__warmLazyTick) window.__warmLazyTick(); }, 260); } catch (e) { } })"
        + ".catch(function (e) { console.error(e); try { if (window.__boot) window.__boot.fail(e); } catch (_) { } }); };\n")
game = game.replace("</script", "<\\/script")

media_tags = "\n".join('<script src="%s"></script>' % src for src in media_scripts)
out = (tpl.replace("/*__CSS__*/", css).replace("/*__THREE__*/", three).replace("/*__TEX__*/", texjs)
       .replace("/*__DOGGLB__*/", glbjs).replace("/*__MEDIA_SCRIPTS__*/", media_tags).replace("/*__GAME__*/", game))
for name in ("room3d.html", "index.html"):
    dst = os.path.join(DIST, name)
    open(dst, "w", encoding="utf-8").write(out)
    print("built", dst, f"{os.path.getsize(dst)/1024:.0f} KB", "parts:", [os.path.basename(p) for p in parts])
for _src in media_scripts:
    _p = os.path.join(DIST, _src.replace("/", os.sep))
    print("built", _p, f"{os.path.getsize(_p)/1024:.0f} KB")
