# instructions.md — context for future sessions

Project: **MY ROOM — 3D walkthrough**, a first-person Three.js game reconstructing the user's actual bedroom / gaming corner / home gym from 34 phone photos. Read this first; it has everything needed to pick up without re-deriving anything.

## TL;DR

- **Deliverable:** `G:\Apps\ccProjects\room-game\dist\room3d.html` — one self-contained file (~960 KB): three.js r147 UMD + base64 poster textures + game code, works offline via `file://`.
- **Play:** open it in the browser, click the title screen (pointer lock), walk around. Show it with `desktop_preview(action="open", url="G:\\Apps\\ccProjects\\room-game\\dist\\room3d.html")`.
- **Build:** `cd G:/Apps/ccProjects/room-game && python build.py` (also run `node --check` on the concatenated parts, see below).
- **Skill:** `skill_view(name='threejs-3d-scene')` holds the general Three.js/room-game conventions (lighting traps, testing harness, etc.). This file holds the project-specific facts.

## User working style (important)

- Terse, decisive, sends screenshots of what's wrong, hates overthinking/"stuck in a loop". Make the edit, rebuild, test once, ship, offer to fix the next thing.
- Wants a `git commit` every few iterations (repo is already initialised in the project folder).
- Feedback arrives as in-game screenshots vs real-life photos; act on the specific object mentioned, don't refactor the room.
- If something looks bad, say so plainly and fix in the next pass; don't gold-plate.

## Repo layout

```
photos/            thumbnails (360x640) + urls.txt + full_urls.json + full/ (34 full-res 3213x5712 JPEGs, IMG-8564..8598)
photos/full/       source of truth for what the room really looks like
textures/          rectified poster crops cut from photos: morelife.jpg, nwts.jpg, tulsi.jpg
src/template.html  HTML shell with /*__CSS__*/ /*__THREE__*/ /*__TEX__*/ /*__GAME__*/ slots
src/style.css      start overlay, HUD, minimap, hint bar, vignette
src/part_01_core.js   renderer, helpers, canvas textures, materials, room shell (walls/floor/ceiling/window/curtain), LED strip, lights
src/part_02_props.js  ivy helper, framedPoster, bed, cart, fan, fridge, posters wall, climbing board + closet, gym, doors/AC, desk, chair
src/part_03_player.js player state, collision, pointer lock, keys, minimap, loop, toggles, window.__room test API, URL params
vendor/three.min.js   three.js r147 UMD (inlined by build)
build.py           bundles everything -> dist/room3d.html
dist/room3d.html   THE artifact (rebuilt by build.py; don't edit by hand)
analysis/          reference material: sheet_1..6.jpg contact sheets, view/ (1080px copies), crops/, grid/, shots*/ (test screenshots), irl_*.jpg (user's IRL door/closet photo crops)
```

`build.py` concatenates `src/part_*.js` in sorted order, so part files must stay in that order. `</script` is escaped automatically for inlined JS/textures.

## Rebuild + test loop

```bash
cd G:/Apps/ccProjects/room-game
python build.py
cat src/part_01_core.js src/part_02_props.js src/part_03_player.js > dist/_check.js && node --check dist/_check.js && rm dist/_check.js
```

Browser testing (`browser_exec`): either `file:///G:/Apps/ccProjects/room-game/dist/room3d.html?...` directly (preferred — this is what the user runs) or `python -m http.server 8765 --bind 127.0.0.1` as a background terminal process from the project dir.

- URL params: `?nolock=1` (skip pointer lock; keyboard events then work), `?overlay=0` (skip start screen), `?hideui=1` (hide minimap/hint/crosshair), `?debug=1` (FPS + draw calls), `?pose=x,z,yaw,pitch` (spawn camera).
- `window.__room = { setPose(x,z,yaw,pitch), getPose() -> {x,z,y,eye,ground,yaw,pitch}, setRed(bool), setLamp(bool), resetPlayer(), scene, camera, renderer, colliders, player }`.
- `capture_screenshot()` overwrites the same path — `shutil.copyfile` to `analysis/shotsN/<name>.png` immediately.
- Simulate input: `window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}))` / `keyup`; sleep; read `__room.getPose()`.
- `#err` div shows uncaught JS errors — read it after every load.
- Vision checks: send ~700 px JPEG copies, one image per call; on timeout downscale/retry. For lighting, sample pixels with PIL (walls should be dark grey ~55–85, not pink R>110) instead of trusting captions.
- Test poses must be OUTSIDE furniture colliders, otherwise movement silently blocks and looks like broken collision.

## Controls / mechanics (current)

| Input | Action |
| --- | --- |
| `W A S D` / arrows | walk (1.55 m/s; Shift 2.55 m/s) |
| Mouse | look (pointer lock; `Esc` releases; drag-look fallback when not locked; touch drag) |
| `Space` | jump — `JUMP_V 4.3`, `GRAV 14.5` → apex ~0.6 m, lands on floor (y=0). No climbing onto furniture (colliders are 2D AABBs) |
| `C` or `Ctrl` (hold) | crouch — eye height lerps 1.62 → 1.02, speed ×0.45, bob damped |
| `F` / `L` / `M` / `R` | red LED strip on/off · ceiling lamp on/off · minimap · reset view |
| touch | drag to look only (no on-screen move stick yet) |

Player: circle radius 0.22, sliding circle-vs-AABB collision (x then z, sub-stepped), start pose `x=-0.58, z=0.46, yaw=-0.24, pitch=-0.04` (yaw 0 looks toward -z/north; forward = (-sin yaw, -cos yaw)).

## Coordinates (metres)

`x`: west wall −1.8 → east wall +1.8 · `z`: window/north wall −1.8 → desk/south wall +1.8 · `y` up, floor 0, ceiling 2.6. Room is 3.6 × 3.6.

Colliders (AABB x1,z1,x2,z2) in `colliders[]`:
- bed `(0.31,-1.78, 1.80, 0.36)`
- nightstand cart `(-0.22,-1.76, 0.32,-1.28)`
- pedestal fan `(-1.06,-1.46,-0.66,-1.06)`
- fridge `(-1.78,-1.76,-1.14,-1.10)`
- gym machine `(-1.79,-1.02,-0.84, 0.10)`
- climbing board (W wall) `(-1.79, 0.28,-1.35, 1.36)`
- wood closet (S wall, SW corner) `(-1.80, 1.40,-1.29, 1.80)`
- desk `(-0.46, 1.13, 0.76, 1.80)`
- office chair `(-0.22, 0.48, 0.42, 1.12)`

Walkable: the north strip in front of the cart/fan/bed, a narrow lane between bed and chair, and the west corridor between climbing-board front (−1.35) and desk west edge (−0.42) down to the cream door (stops at z≈1.54). Corridor widths were checked against radius 0.22 — keep that in mind when moving furniture.

## Room contents (as built)

- **North wall (z=-1.8):** window opening x[−1.06, 0.36] y[0.95, 2.2]; white PVC frame + center mullion + handle, perforated roller shutter over the upper ~60% (canvas texture), faint glass plane, outside backdrop plane 4.6×2.9 at (−0.45, 1.62, −4.2) with a canvas-painted daylight scene (sky, wooden building + white garage doors, SUV, fence, dry grass, sapling); dark curtain at x −1.8..−1.18, z≈−1.70; white pedestal fan at (−0.86, −1.26) ry −0.55 (spinning blades, `fanBlades`); black 3-tier nightstand cart at (0.05, −1.52) with ZERO bottles, pump bottle, remotes, papers; double bed x 0.35..1.8, z −1.74..0.32 (black base, slate sheet, rippled grey duvet + skirts, cream duvet, taupe/dark/floral pillows, tablet + white cables).
- **East wall (x=1.8):** framed *More Life* at z 0.50 (frame 0.64×0.88), *Nothing Was the Same* at z 1.335 (0.57×0.795) — `framedPoster(texKey,z,y,w,h,matW,matH)` puts black frame + white mat + emissive print at x≈1.75..1.80 facing −x; Wu-Tang plaque at (1.76, 2.01, 0.925) + vinyl record + red label at (1.77, 1.77, 0.925); ivy strands (E wall) at z≈0.14, 0.845, 1.64 and along the top.
- **South wall (z=1.8):** `door(cx, tex, handleSide)` builds casing + slab (0.85×2.04) + dark lever & lock (handleSide +1 = east, −1 = west). **Cream door 2** at cx **−0.735** (handle east at x≈−0.385, hinges at −1.155), **AC** above it at x −0.735, y 2.36, conduit to x≈0.1, single switch at (−0.185, 1.30). **Grey door 1** at cx 1.245 (handle west, hinges 1.665), 2-gang switch at (0.755, 1.30). **Desk** between them: top x −0.42..0.72 (cyl 0.15, w 1.14, z 1.16..1.80, top y 0.768), carbon-weave mat, **monitors**: game screen at (0.41, 1.085, 1.60) ry π−0.14, desktop/"Ask Hermes anything" screen at (−0.03, 1.065, 1.60) ry π+0.14 (canvas 1024×576 textures `gameTex` / `deskTex` inside the desk IIFE); keyboard, pink mouse, headphones, cone card, ZERO bottles + yellow vase + dark spiky plant at the west end (−0.36..−0.41), pink notes, dark cloth; PC tower at pcx=−0.295, pcz=1.42 with 2 glowing blue fan rings on the glass side (+x); wall socket (−0.395, 0.32); *Tulsi* framed print at (0.19, 1.64).
- **Closet (S wall, SW corner, from IRL photo):** x −1.79..−1.31, z 1.42..1.80, h 2.16, front facing −z: two wood door panels with dark center seam, dark east stile facing the 8 cm gap to the cream door casing, top cap + plinth, ivy hanging on the east side and along the top (leaf plane normal faces −z → `ivy(pts, Math.PI, {tan:'x'})`), 3 glossy balls at the foot of the gap (≈ −1.27, 1.42). Shape reads as: cream door → narrow dark gap → wood closet on the same wall.
- **West wall (x=−1.8):** white fridge x −1.75..−1.18, z −1.74..−1.14, h 0.88 (stickers, plates, ZERO bottles, dark thermos on top; black-framed print leaning above at y≈1.20 rotated z 0.10); `tectake` multi-gym footprint x −1.79..−0.86, z −1.02..0.06 (weight-stack tower on the south side z≈−0.14, tilted backrest with white "tectake" text at x≈−1.155, seat, two curved arms w/ foam rollers at z −0.76/−0.18, overhead boom + pulley at (−0.955, 1.975), lat bar at y 1.58, pink towel + black garment, laundry pile + bag, paper plates on the floor at (−0.74,−0.62)/(−0.66,−0.38)); **climbing board** x −1.79..−1.37, z 0.30..1.34, h 2.16, wood front at x≈−1.35, two panels with dark trim on the south edge, **40 holds** (icosahedron geometry, 8 muted colours) at x=−1.342, z∈[0.40,1.24], y∈[1.05,2.02], scales ≤(0.028, 0.055, 0.062) so nothing leaves the panel; grey box on top at y 2.245.
- **Chair:** at (0.10, 0, 0.80) ry 0.12 — 5-star base + wheels, chrome gas lift, leather seat/backrest with bolsters, seams, headrest pad, armrests; dark brown leather `#2a2220`.
- **Ceiling:** `ledGroup` = 4 LED strip boxes (canvas `ledTex` red gradient + hot dots, repeat = length×5) at y≈2.565 + 4 flat additive glow quads (inside rotated Groups — do NOT pass both rx and ry to a plane, it's XYZ Euler); square lamp box at (0, 2.58, 0.1); `redSet` toggles `ledGroup` visibility; 8 red PointLights in `redLights` toggled by `setRed`.

## Lighting (tuned — don't undo casually)

- Renderer: sRGB output, ACESFilmic, exposure 0.95, PCFSoft shadows.
- `HemisphereLight(0x7b82a6, 0x1c1918, 0.22)`, `AmbientLight(0x24262f, 0.22)`, fog `FogExp2(0x0b0a10, 0.028)`.
- Sun (window daylight): `DirectionalLight(0xd6e6ff, 0.68)` at (−0.45, 4.4, −5.0) → target (−0.32, 0.05, 0.45), shadow.radius 4, shadow cam ±2.4 / 2.6 / −1.2, bias −0.0006. **Keep x-drift ≈ 0**: any eastward drift projects the window patch onto the east wall as an ugly diagonal wedge (that was a real bug, fixed twice).
- 8 red PointLights `(0xff2208, 0.95, 1.75, 2)` at y 2.5, 0.93× the perimeter points; `winFill` `(0xcfe0ff, 0.32, 4.2, 2)` at (−0.35, 1.62, −1.30); `lampLight` `(0xffe6d8, 0.30, 4.2, 2)` at (0, 2.2, 0.1); PC blue light `(0x5060ff, 0.55, 1.7, 2)`; monitor light `(0x8a7cff, 0.38, 1.7, 2)`.
- Wall `0x4a4753`, ceiling `0x2c2933`, floor `floorTex` × color `0xb9a996`. **Raising ambient/hemi above these values turns the room pastel pink** (see skill).
- Accent textures (posters, doors, Tulsi, prints) use `emissive 0xffffff + emissiveMap` at 0.2–0.55 so they read in the dim room.

## History / decisions already made

1. **Initial build** from 34 imgbb photos (full-res fetched via each page's `og:image`; capture order from EXIF; contact sheets → pans → floor plan → rectified poster crops). All primitives, ~170 draw calls, ~180 fps headless.
2. **Fix pass (user feedback):** the wood "wardrobe" was originally on the west wall (z 0.20..1.52) and visually blocked the cream door from the desk side; user sent an IRL photo of the corner: door → dark gap → wood closet on the SAME wall. So: closet moved to the S wall SW corner, cream door shifted east to cx −0.735, AC/conduit/switches moved with it, desk narrowed from x[−0.58,0.78] to x[−0.42,0.72] with monitors/items shifted, W-wall piece reduced to the climbing board (holds kept inside the panels — user had called the protruding holds "dumbbells clipping through the door").
3. **Mechanics added:** jump (Space) + crouch (C/Ctrl, hold), HUD/title text updated.
4. Small black wall shelf + tissue box beside door 1 was removed to make room for the desk.

## Known simplifications / likely next asks

- Props are primitives; the vision model calls it "stylized low-poly". Fine.
- Climbing holds still look like faceted pebbles ("rocks") to a vision caption — they are meant to be climbing holds; if the user complains, make them smaller/darker/less protruding or replace with flat discs.
- Window exterior is a flat canvas backdrop; blinds texture can moiré at distance.
- No audio, no E-interaction, no on-screen touch joystick, can't stand on furniture.
- The room is 3.6×3.6; the real S wall probably has a bit more length, but everything fits with the current layout — don't widen the room unless asked (it would require shifting all east-wall x-coordinates).
- If the user sends more IRL photos, compare against `photos/full/IMG-*.jpg` (names map to capture time order; 8564→8575 is a left-pan from desk over posters/bed/window to gym/door; 8576–8589 desk/gym/bed details; 8590–8598 second sweep).
- The user's IRL door-corner photo crops are in `analysis/irl_*.jpg`.

## Quick sanity commands

```bash
# build + syntax check
cd G:/Apps/ccProjects/room-game && python build.py && (cat src/part_01_core.js src/part_02_props.js src/part_03_player.js > dist/_check.js; node --check dist/_check.js && echo OK; rm dist/_check.js)
# commit after a pass
git add -A && git -c user.name="Peti" -c user.email="peti@local" commit -m "what changed"
```
