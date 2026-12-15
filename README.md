# MY ROOM — 3D walkthrough

A first-person 3D reconstruction of the bedroom / gaming / home-gym room from 34 phone photos.
Single self-contained HTML file — no server, no build step needed to play.

## Play

Open **`dist/room3d.html`** in any desktop browser (Chrome/Edge/Firefox), click once to lock the mouse, and walk around.

| Key | Action |
| --- | --- |
| `W A S D` / arrows | walk |
| Mouse | look around (click to lock pointer, `Esc` releases) |
| `Space` | jump (gravity hop, apex ~0.68 m) — you can hop onto the bed (0.57), chair (0.52), cart (0.70), desk (0.77) and fridge (0.90) and walk on them; walking off an edge drops you |
| `C` / `Ctrl` | crouch (hold; eye height 1.62 → 1.02, slower walk) |
| `E` | sit in the office chair when the prompt shows (camera moves to a seated pose at the desk, FOV narrows); `E`, `Space` or any movement key stands you back up beside the chair |
| `Shift` | sprint |
| `F` | toggle the red LED ceiling strip |
| `L` | toggle the ceiling lamp |
| `M` | toggle minimap |
| `R` | reset view |

Touch: drag to look. (No on-screen stick yet.)

## What is in the room (from the photos)

- **North wall:** two-pane window with perforated roller shutters (open lower third showing the yard, parked SUV and wooden garage), dark curtain, white pedestal fan, black 3-tier nightstand cart with bottles/remotes, double bed (slate-blue sheet, rumpled grey duvet, cream duvet, taupe/dark/floral pillows, tablet + white charger cable on the bed).
- **East wall:** Drake *More Life* and *Nothing Was the Same* framed posters (textures rectified from the actual photos), Wu-Tang plaque, black vinyl ornament, artificial ivy garlands; bed along this wall.
- **South wall:** two doors — cream whitewashed door with dark lever + keyhole, split AC above with conduit and switch plate; built-in wood closet in the SW corner right of the cream door (narrow dark gap between door frame and closet, ivy hanging from its top); grey door with dark lever (east); between them the gaming desk: carbon-weave mat, dual monitors (left = colourful game wallpaper, right = desktop with the “Ask Hermes anything” window), full-size keyboard, pink mouse, headphones, ZERO bottles, yellow vase with dark plant, PC tower with glowing blue fans under the desk, small *Tulsi* framed print, tissue-box shelf and 2-gang switch beside the east door.
- **West wall:** white mini-fridge with stickers, leaning framed print and plates/bottles on top; `tectake` multi-gym (weight stack, arms, lat bar, pink towel + black garment draped, laundry pile, plastic bag, paper plates on the floor); tall wood climbing board with holds (holds contained on the panel); glossy balls at the bottom of the dark gap next to the closet.
- **Ceiling:** red LED strip around the whole perimeter, square flush ceiling lamp, dark ceiling.
- **Graphics pipeline:** HDR half-float + 4× MSAA render target → UnrealBloom (threshold 0.82, strength 0.42) → custom final pass (linear→sRGB, saturation/contrast/toe grade, radial chromatic aberration, soft vignette, animated film grain); PMREM environment map captured from the room itself (CubeCamera once at start-up) for PBR reflections on metal/glass/floor ("poor man's ray tracing" — no real RT in a single-file WebGL build); 2048² PCF-soft sun shadow through the window; clearcoat floor; skirting boards; rounded-box geometry (`rbox`) on mattress, pillows, chair, desk, monitors, pads, fridge; fabric/leather bump maps; blob contact shadows under every piece of furniture.
- **Extras:** spinning fan blades, subtle LED flicker, monitor/PC glow, minimap, soft window daylight with shadows.

## Repository layout

```
photos/            original imgbb downloads (33 thumbnails + full/ 34 full-res 3213x5712 JPEGs)
textures/          rectified poster textures cut out of the photos (morelife, nwts, tulsi)
src/
  template.html    HTML shell with /*__CSS__*/ /*__THREE__*/ /*__TEX__*/ /*__GAME__*/ slots
  style.css        HUD / overlay / minimap styling
  part_01_core.js  renderer, helpers, canvas textures, room shell, window, lighting
  part_02_props.js bed, cart, fan, fridge, posters, wardrobe, gym, doors/AC, desk, chair
  part_03_player.js player, collision + vertical physics (jump/step/land), sitting, pointer lock, UI, minimap, loop, test API
  part_04_post.js   IBL (CubeCamera + PMREM), EffectComposer chain: RenderPass → UnrealBloomPass → FinalGradeShader; renderFn hook
vendor/three.min.js three.js r147 (UMD) — inlined into the build
vendor/post/       r147 examples/js passes inlined after three: CopyShader, LuminosityHighPassShader, EffectComposer, MaskPass, RenderPass, ShaderPass, UnrealBloomPass (order matters: EffectComposer defines THREE.Pass, MaskPass extends it)
analysis/          contact sheets, crops, diagnostic screenshots used while reconstructing
build.py           bundles template + css + three + base64 textures + game parts -> dist/room3d.html
dist/room3d.html   the deliverable (single file, ~1 MB, works offline via file://)
```

## Rebuild & test

```bash
python build.py
# serve locally if you want http instead of file://
python -m http.server 8765 --bind 127.0.0.1
# open http://127.0.0.1:8765/dist/room3d.html
```

Debug URL parameters (handy for screenshots):

- `?nolock=1` — skip pointer lock (keyboard still works)
- `?hideui=1` — hide HUD elements
- `?overlay=0` — skip the start screen
- `?debug=1` — show FPS / draw calls
- `?pose=x,z,yaw,pitch` — spawn at a fixed camera pose
- `?nopost=1` — bypass the post-processing chain (plain renderer.render fallback)

Console API: `__room.setPose(x,z,yaw,pitch)`, `__room.getPose()` (x,z,y,eye,ground,seated,yaw,pitch), `__room.setRed(bool)`, `__room.setLamp(bool)`, `__room.resetPlayer()`, `__room.sit()`, `__room.stand()`, `__room.jump()`, `__room.supportAt(x,z)`, `__room.colliders` (each `{x1,x2,z1,z2,top}`), `__room.pump(seconds)` (advance the simulation without drawing), `__room.setSkip(bool)`, `__room.frame(now)`; `__post` exposes `{on, composer, bloom, final}`.

## Coordinate convention (metres)

`x`: west wall `-1.8` → east wall `+1.8`; `z`: window/north wall `-1.8` → desk/south wall `+1.8`; `y` up, ceiling `2.6`. Eye height `1.62`.
Colliders are AABBs `{x1,x2,z1,z2}` in `colliders[]`; the player is a circle (radius 0.22) sliding axis-by-axis.

## Known simplifications / next steps

- Everything is built from primitives (boxes, cylinders, displaced planes) — no photogrammetry mesh; proportions were estimated from the sweep.
- Posters are real crops from 2 photos; the leaning picture above the fridge and the wall colours are approximations.
- No audio, no interaction beyond light toggles and walking.
- Easy next wins: touch joystick for phones, E-to-inspect hotspots (“PC”, “gym”, “fan”), soft AO/contact shadows, richer window exterior, more bedding wrinkles.
