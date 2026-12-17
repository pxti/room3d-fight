#!/usr/bin/env python3
"""Assemble the single-file room game: template + css + three.min.js + postprocessing shaders + textures + game js."""
import base64, os, glob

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
for name in ("morelife", "nwts", "tulsi"):
    p = os.path.join(TEX, name + ".jpg")
    if os.path.exists(p):
        b = base64.b64encode(open(p, "rb").read()).decode("ascii")
        tex_items.append(f'"{name}":"data:image/jpeg;base64,{b}"')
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

parts = sorted(glob.glob(os.path.join(SRC, "part_*.js")))
# staged boot: the whole game lives in one async closure (shared lexical scope, same load order) that only runs on PLAY.
# Between parts the loader gets a real progress step (stage text + cumulative %), yielding frames so the UI stays fluid.
STAGES = {
    "part_01_core.js":      ("RENDERER · TONE MAPPING · BEDROOM SHELL", 8),
    "part_02_props.js":     ("BEDROOM FURNITURE + MATERIAL KIT", 7),
    "part_02b_living.js":   ("LIVING ROOM · KITCHEN · BATHROOM", 8),
    "part_03_player.js":    ("PLAYER · PHYSICS · CONTROLS", 7),
    "part_04_post.js":      ("LIGHTING · POST-PROCESSING", 9),
    "part_05_char_net.js":  ("CHARACTER RIGS · MULTIPLAYER", 10),
    "part_06_fight.js":     ("WEAPONS · COMBAT · ROUNDS", 8),
    "part_07_extras.js":    ("CUSTOMIZER · BOOMBOX · HEAL BOTTLE", 4),
    "part_08_optimize.js":  ("MESH MERGE / DRAW-CALL PASS", 3),
    "part_09_audio.js":     ("AUDIO ENGINE + SOUNDS", 4),
    "part_10_features.js":  ("HIT FX · JAZZY · BOTS · LEVELS", 6),
    "part_11_peta.js":      ("PETA CUTSCENE", 2),
    "part_12_debug.js":     ("DEBUG TOOLS", 1),
    "part_13_hangout.js":   ("TV · LOUNGE · LIGHT SWITCHES", 3),
    "part_14_props.js":     ("PROP PHYSICS", 5),
    "part_15_voice.js":     ("VOICE · EMOTE WHEEL", 4),
    "part_16_screen.js":    ("DESK PC SCREEN SHARE", 2),
    "part_17_settings.js":  ("SETTINGS · FINAL TOUCHES", 3),
    "part_18_boss.js":      ("BOSS ARENA · THE GREAT OSTRICH", 4),
    "part_19_easter.js":    ("EASTER EGG · HOUSE EXPLOSION", 2),
}
step_code = []
cum = 0
for p in parts:
    name = os.path.basename(p)
    label, weight = STAGES.get(name, ("LOADING", 2))
    cum = min(100, cum + weight)
    step_code.append(open(p, encoding="utf-8").read())
    step_code.append(";try { if (window.__boot) await window.__boot.step('%s', %d); } catch (e) { }" % (label.replace("'", ""), cum))
game = ("window.__startRoomGame = function () { return (async function () {\n"
        + "\n;\n".join(step_code)
        + "\n;\n})().then(function () { try { if (window.__boot) window.__boot.finish(); } catch (e) { } })"
        + ".catch(function (e) { console.error(e); try { if (window.__boot) window.__boot.fail(e); } catch (_) { } }); };\n")
game = game.replace("</script", "<\\/script")

out = tpl.replace("/*__CSS__*/", css).replace("/*__THREE__*/", three).replace("/*__TEX__*/", texjs).replace("/*__DOGGLB__*/", glbjs).replace("/*__GAME__*/", game)
for name in ("room3d.html", "index.html"):
    dst = os.path.join(DIST, name)
    open(dst, "w", encoding="utf-8").write(out)
    print("built", dst, f"{os.path.getsize(dst)/1024:.0f} KB", "parts:", [os.path.basename(p) for p in parts])
