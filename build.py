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

parts = sorted(glob.glob(os.path.join(SRC, "part_*.js")))
game = "\n;\n".join(open(p, encoding="utf-8").read() for p in parts)
game = game.replace("</script", "<\\/script")

out = tpl.replace("/*__CSS__*/", css).replace("/*__THREE__*/", three).replace("/*__TEX__*/", texjs).replace("/*__GAME__*/", game)
for name in ("room3d.html", "index.html"):
    dst = os.path.join(DIST, name)
    open(dst, "w", encoding="utf-8").write(out)
    print("built", dst, f"{os.path.getsize(dst)/1024:.0f} KB", "parts:", [os.path.basename(p) for p in parts])
