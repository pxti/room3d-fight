#!/usr/bin/env python3
"""Assemble the single-file room game: template + css + three.min.js + postprocessing shaders + textures + game js."""
import base64, os, glob, json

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

# approved Blender dog model (analysis/dog-model/jazzy_dog.glb, gitignored) -> one base64 script slot.
# Missing file => empty string => part_10 keeps its procedural dog (the build never breaks).
glb_p = os.path.join(ROOT, "vendor", "jazzy_dog.glb")
if not os.path.exists(glb_p):
    glb_p = os.path.join(ROOT, "analysis", "dog-model", "jazzy_dog.glb")   # fallback: gitignored Blender work folder
glb_b64 = ""
if os.path.exists(glb_p):
    glb_b64 = base64.b64encode(open(glb_p, "rb").read()).decode("ascii")
glbjs = 'window.__JAZZY_GLB_B64="' + glb_b64 + '";'

# high-detail roommodels GLBs (vendor/models/*.glb, converted from G:/Apps/ccProjects/roommodels) -> second base64 block.
# Missing file => key omitted => part_22 keeps the procedural visual for that item (the build never breaks).
_MODELS = [("revolver", "revolver.glb"), ("headphones", "headphones.glb"), ("mouse", "mouse.glb"),
           ("crane", "crane_bottle.glb"), ("crane_empty", "crane_bottle_empty.glb")]
_model_items = []
for _mk, _mfn in _MODELS:
    _mp = os.path.join(ROOT, "vendor", "models", _mfn)
    if os.path.exists(_mp):
        _model_items.append('"%s":"%s"' % (_mk, base64.b64encode(open(_mp, "rb").read()).decode("ascii")))
    else:
        print("models: vendor/models/%s missing -> key '%s' skipped (procedural fallback stays)" % (_mfn, _mk))
glbjs += '\nwindow.__MODEL_GLB_B64={' + ",".join(_model_items) + '};'

# CC0 hero character GLB (vendor/hero_cc0.glb, analysis/char-model/cc0) -> base64 script slot next to DOGGLB/MODELGLB.
# Missing file => empty string => part_05 keeps its procedural humanoid (the build never breaks).
_hero_p = os.path.join(ROOT, "vendor", "hero_cc0.glb")
_hero_b64 = ""
if os.path.exists(_hero_p):
    _hero_b64 = base64.b64encode(open(_hero_p, "rb").read()).decode("ascii")
else:
    print("hero: vendor/hero_cc0.glb missing -> procedural characters stay")
glbjs += '\nwindow.__HERO_GLB_B64="' + _hero_b64 + '";'

# CC0 PSX first-person arms (vendor/fp_hands_psx.glb) -> base64 slot read by part_06's FP viewmodel hand builder.
# Poses were baked from the asset's own rig animations (closed-fist jabs + knife grip) and decimated low-poly.
_fp_hands_p = os.path.join(ROOT, "vendor", "fp_hands_psx.glb")
_fp_hands_b64 = ""
if os.path.exists(_fp_hands_p):
    _fp_hands_b64 = base64.b64encode(open(_fp_hands_p, "rb").read()).decode("ascii")
else:
    print("fp hands: vendor/fp_hands_psx.glb missing -> procedural fallback stays")
glbjs += '\nwindow.__FP_HANDS_GLB_B64="' + _fp_hands_b64 + '";'

# Audio slots are emitted as sibling scripts in dist/assets/ instead of inline in the HTML. Cloudflare Pages rejects
# files over 25 MiB and the base64 audio alone is ~22 MiB; classic <script src="assets/..."> works on Pages, GitHub
# Pages and file:// alike. Each track gets its own small file so no single asset approaches the limit.
AUDIO_ASSET_DIR = os.path.join(DIST, "assets")
os.makedirs(AUDIO_ASSET_DIR, exist_ok=True)
for _old in glob.glob(os.path.join(AUDIO_ASSET_DIR, "audio_*.js")):
    try:
        os.remove(_old)
    except OSError:
        pass
media_scripts = []


def emit_audio_asset(fname, js):
    p = os.path.join(AUDIO_ASSET_DIR, fname)
    open(p, "w", encoding="utf-8").write(js.replace("</script", "<\\/script"))
    media_scripts.append("assets/" + fname)


# D4N1GX fight music (cust_audio/d4_audio/PHASE{1,2,3}_MUSIC.mp3) -> per-track base64 asset scripts.
# Missing file => key omitted => part_23 keeps its synth fallback.
_D4_AUDIO = [("d4_p1", "cust_audio/d4_audio/PHASE1_MUSIC.mp3"), ("d4_p2", "cust_audio/d4_audio/PHASE2_MUSIC.mp3"),
             ("d4_p3", "cust_audio/d4_audio/PHASE3_MUSIC.mp3")]
glbjs += '\nwindow.__D4_AUDIO_B64=window.__D4_AUDIO_B64||{};'
for _ak, _ap in _D4_AUDIO:
    _full = os.path.join(ROOT, _ap)
    if os.path.exists(_full):
        _url = "data:audio/mpeg;base64," + base64.b64encode(open(_full, "rb").read()).decode("ascii")
        emit_audio_asset("audio_%s.js" % _ak,
                         'window.__D4_AUDIO_B64=window.__D4_AUDIO_B64||{};window.__D4_AUDIO_B64[%s]=%s;' % (json.dumps(_ak), json.dumps(_url)))
    else:
        print("d4 audio: %s missing -> key '%s' skipped (synth fallback stays)" % (_ap, _ak))

# THE PROPHET boss audio (cust_audio/ostr_ost.mp3 + ostr_voice.mp3) -> base64 asset script.
_OSTR_AUDIO = [("ostr_music", "cust_audio/ostr_ost.mp3"), ("ostr_voice", "cust_audio/ostr_voice.mp3")]
glbjs += '\nwindow.__OSTR_AUDIO_B64=window.__OSTR_AUDIO_B64||{};'
_ostr_js = 'window.__OSTR_AUDIO_B64=window.__OSTR_AUDIO_B64||{};'
_ostr_any = False
for _ak, _ap in _OSTR_AUDIO:
    _full = os.path.join(ROOT, _ap)
    if os.path.exists(_full):
        _url = "data:audio/mpeg;base64," + base64.b64encode(open(_full, "rb").read()).decode("ascii")
        _ostr_js += 'window.__OSTR_AUDIO_B64[%s]=%s;' % (json.dumps(_ak), json.dumps(_url))
        _ostr_any = True
    else:
        print("prophet audio: %s missing -> key '%s' skipped (synth fallback stays)" % (_ap, _ak))
if _ostr_any:
    emit_audio_asset("audio_ostr.js", _ostr_js)

# round-10 gladiator boss entrance OST (cust_audio/glad_boss_ost.mp3) -> base64 asset script read by part_39.
glbjs += '\nwindow.__GLAD_BOSS_OST="";'
_glad_boss_p = os.path.join(ROOT, "cust_audio", "glad_boss_ost.mp3")
if os.path.exists(_glad_boss_p):
    _glad_boss_url = "data:audio/mpeg;base64," + base64.b64encode(open(_glad_boss_p, "rb").read()).decode("ascii")
    emit_audio_asset("audio_glad_boss.js", 'window.__GLAD_BOSS_OST=' + json.dumps(_glad_boss_url) + ';')
else:
    print("glad boss ost: cust_audio/glad_boss_ost.mp3 missing -> procedural boss music stays")

# main-room song loop (cust_audio/ost_main_1.mp3) -> base64 asset script read by part_38_main_song.js.
# Missing file => empty string => part_38 stays silent (no errors).
_main_song_p = os.path.join(ROOT, "cust_audio", "ost_main_1.mp3")
if os.path.exists(_main_song_p):
    _main_song_url = "data:audio/mpeg;base64," + base64.b64encode(open(_main_song_p, "rb").read()).decode("ascii")
    emit_audio_asset("audio_main_song.js", 'window.__MAIN_SONG_B64=' + json.dumps(_main_song_url) + ';')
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
def step_js(label, pct):
    return ";try { if (window.__boot) await window.__boot.step('%s', %d); } catch (e) { }" % (label.replace("'", ""), pct)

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
    step_code.append(step_js(label, cum))
    step_code.append(open(p, encoding="utf-8").read())
# warm-up after everything is built: build the lazily-created extras, then compile the materials (characters/weapons/post
# passes + alternate render states) and upload textures via warm frames
PREWARM = "".join([
    "\n;try {",
    step_js("PREPARING ARENA · EFFECTS · WEAPON MODELS", 92),
    """;try {
      var __pl = window.__prewarm || (window.__prewarm = []);
      for (var __pi = 0; __pi < __pl.length; __pi++) {
        var __pt = __pl[__pi];
        if (__pt && typeof __pt.run === 'function') { try { await __pt.run(); } catch (e) { console.warn('[boot] prewarm', e); } }
      }
    } catch (e) { console.warn('[boot] prewarm list', e); }""",
    step_js("WARMING UP RENDER PIPELINE", 97),
    """;try {
      if (typeof adoptViewmodel === 'function') adoptViewmodel();
      var __fwBase = (typeof window.__warmForceAll === 'function') ? window.__warmForceAll() : null;
      try {
        if (window.__warmCompile) window.__warmCompile();
        if (window.__warmOverridePass) window.__warmOverridePass();
        if (typeof window.__warmFull === 'function') window.__warmFull();
        else if (typeof renderFn === 'function' && renderFn) renderFn(); else if (typeof renderer !== 'undefined') renderer.render(scene, camera);
      } finally {
        if (typeof window.__warmRestoreAll === 'function') window.__warmRestoreAll(__fwBase);
      }
    } catch (e) { console.warn('[boot] warm render', e); }
    try { if (window.__boot && window.__boot.warm) { await window.__boot.warm(1, (window.__prewarm || []).length + 1); } } catch (e) { }""",
    """;try {
      var __pl2 = window.__prewarm || [];
      for (var __pj = 0; __pj < __pl2.length; __pj++) {
        var __ps = __pl2[__pj];
        if (!__ps || typeof __ps.show !== 'function') { if (window.__boot && window.__boot.warm) { try { await window.__boot.warm(__pj + 2, __pl2.length + 1); } catch (eW) { } } continue; }
        try { __ps.show(); } catch (e) { console.warn('[boot] prewarm show', e); continue; }
        try {
          if (window.__warmCompile) window.__warmCompile();
          if (window.__warmOverridePass) window.__warmOverridePass();
          if (typeof window.__warmLite === 'function') window.__warmLite(); else if (typeof renderFn === 'function' && renderFn) renderFn(); else renderer.render(scene, camera);
        } catch (e2) { console.warn('[boot] prewarm render', e2); }
        try { if (typeof __ps.hide === 'function') __ps.hide(); } catch (e3) { console.warn('[boot] prewarm hide', e3); }
        if (window.__boot && window.__boot.warm) { try { await window.__boot.warm(__pj + 2, __pl2.length + 1); } catch (eW) { } }
      }
    } catch (e) { console.warn('[boot] prewarm variants', e); }""",
    step_js("READY", 100),
    "} catch (e) { }\n",
])
game = ("window.__startRoomGame = function () { return (async function () {\n"
        + "\n;\n".join(step_code)
        + PREWARM
        + "\n;\n})().then(function () { try { if (window.__boot) window.__boot.finish(); } catch (e) { } })"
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
