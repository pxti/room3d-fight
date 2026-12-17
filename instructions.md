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
src/part_03_player.js player state, collision + vertical physics (tops/step/jump/landing), sitting, pointer lock, keys, prompt, minimap, loop, toggles, window.__room test API, URL params
src/part_04_post.js   IBL setup (CubeCamera→PMREM→scene.environment), EffectComposer chain (RenderPass → UnrealBloomPass → FinalGradeShader), resize handling, __post debug handle
src/part_05_char_net.js  makeCharacter()/poseCharacter() humanoid avatars, own first-person body (selfBody, head+neck hidden), remote avatar interp + name-tag sprites + combat visuals (hand weapon, attack swing on `ac` counter, flinch on `hc`, fall-over on dead), PeerJS multiplayer (host/join/leave/relay), #mp lobby panel, frameHooks.push(...), window.__mp API
src/part_06_fight.js  combat + rounds: WEAPONS/PUNCH defs, makeWeapon() models, first-person view model (viewG/fistR/wpnHand on the camera), world weapon pickups (ring+glow+label), attack timeline & melee doHit(), applyHit()/killSelf(), round manager (host: countdown 3s → live → weapon drop at 8s → ended 4.2s → next round), #fight HUD, window.__fight API
vendor/three.min.js   three.js r147 UMD (inlined by build)
vendor/peerjs.min.js  PeerJS 1.5.4 (window.Peer) — inlined into the same block after the post scripts
vendor/post/          r147 examples/js passes inlined AFTER three.min.js, in this exact order: CopyShader, LuminosityHighPassShader, EffectComposer, MaskPass, RenderPass, ShaderPass, UnrealBloomPass. (EffectComposer.js defines THREE.Pass / FullScreenQuad; MaskPass/RenderPass/ShaderPass/UnrealBloomPass `extends THREE.Pass` at load time, so EffectComposer must come before them or they silently fail to register. The post script block runs BEFORE the game script, so load errors there do NOT reach the on-page #err div — if THREE.EffectComposer is undefined, check ordering first.)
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
- **Startup is slow in the software-GL test browser (~8–16 s: cube capture + PMREM + shader compile of the composer chain).** Don't call `wait_for_load()` right after `goto_url`; do `goto_url(...)` then `time.sleep(12–16)` then probe. Background tabs throttle/pause `requestAnimationFrame` — if poses don't change in real time, either use `goto_url` in the active tab or drive the sim deterministically: `__room.pump(seconds)` (runs frame() with synthetic timestamps and `skipRender`), then `frame(performance.now())` once to draw, then screenshot. `__room.setSkip(true)` pauses drawing entirely for pure physics tests.
- Simulate input: `window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}))` / `keyup`; sleep; read `__room.getPose()`.
- `#err` div shows uncaught JS errors — read it after every load.
- Vision checks: send ~700 px JPEG copies, one image per call; on timeout downscale/retry. For lighting, sample pixels with PIL (walls should be dark grey ~55–85, not pink R>110) instead of trusting captions.
- Test poses must be OUTSIDE furniture colliders, otherwise movement silently blocks and looks like broken collision.

## Controls / mechanics (current)

| Input | Action |
| --- | --- |
| `W A S D` / arrows | walk (1.55 m/s; Shift 2.55 m/s) |
| Mouse | look (pointer lock; `Esc` releases; drag-look fallback when not locked; touch drag) |
| `Space` | jump — `JUMP_V 4.45`, `GRAV 14.5` → apex ~0.68 m. Colliders carry a walkable `top`; `hits()` lets you through when `top <= feet + STEP (0.24)`, `supportAt(x,z)` returns the surface under you, so you can hop onto & walk on the bed (0.57), chair (0.52), cart (0.70), desk (0.77), fridge (0.90); walls/gym/board/closet have top ≥ 2.1 (always block). Walking off an edge makes you fall; landing gives a small camera squash; `yVis` smooths step-ups |
| `E` | sit in the chair when `canSit()` (within 0.95 m, on the ground, feet < 0.3 m); seated pose = `SIT` (x≈0.09, z≈0.75, eye 1.34, yaw π+0.12, pitch −0.22, FOV 72→68); mouse-look still works; `E`/`Space`/any WASD stands you up at `STAND_SPOT` (−0.50, 0.82). `#prompt` pill shows "E — sit in the chair" / "E — stand up" |
| `C` or `Ctrl` (hold) | crouch — eye height lerps 1.62 → 1.02, speed ×0.45, bob damped |
| `F` / `L` / `M` / `R` | red LED strip on/off · ceiling lamp on/off · minimap · reset view |
| touch | drag to look only (no on-screen move stick yet) |

Player: circle radius 0.22, sliding circle-vs-AABB collision (x then z, sub-stepped), start pose `x=-0.58, z=0.46, yaw=-0.24, pitch=-0.04` (yaw 0 looks toward -z/north; forward = (-sin yaw, -cos yaw)).

## Coordinates (metres)

`x`: west wall −1.8 → east wall +1.8 · `z`: window/north wall −1.8 → desk/south wall +1.8 · `y` up, floor 0, ceiling 2.6. Room is 3.6 × 3.6.

Colliders are `{x1,x2,z1,z2,top}` in `colliders[]` (`addCol(x1,z1,x2,z2, top)`; default top 3.0 = wall):
- bed `(0.31,-1.78, 1.80, 0.36)` top **0.57**
- nightstand cart `(-0.22,-1.76, 0.32,-1.28)` top **0.70**
- pedestal fan `(-1.06,-1.46,-0.66,-1.06)` top 1.30
- fridge `(-1.78,-1.76,-1.14,-1.10)` top **0.90**
- gym machine `(-1.79,-1.02,-0.86, 0.10)` top 2.10
- climbing board (W wall) `(-1.79, 0.28,-1.35, 1.36)` top 2.20
- wood closet (S wall, SW corner) `(-1.80, 1.40,-1.29, 1.80)` top 2.20
- desk `(-0.46, 1.13, 0.76, 1.80)` top **0.77**
- office chair `(-0.22, 0.48, 0.42, 1.12)` top **0.52**
Only tops ≤ 1.2 are walkable (`supportAt`); raise `JUMP_V` or `STEP` if the user wants more parkour.

Walkable: the north strip in front of the cart/fan/bed, a narrow lane between bed and chair, and the west corridor between climbing-board front (−1.35) and desk west edge (−0.42) down to the cream door (stops at z≈1.54). Corridor widths were checked against radius 0.22 — keep that in mind when moving furniture.

## Room contents (as built)

- **North wall (z=-1.8):** window opening x[−1.06, 0.36] y[0.95, 2.2]; white PVC frame + center mullion + handle, perforated roller shutter over the upper ~60% (canvas texture), faint glass plane, outside backdrop plane 4.6×2.9 at (−0.45, 1.62, −4.2) with a canvas-painted daylight scene (sky, wooden building + white garage doors, SUV, fence, dry grass, sapling); dark curtain at x −1.8..−1.18, z≈−1.70; white pedestal fan at (−0.86, −1.26) ry −0.55 (spinning blades, `fanBlades`); black 3-tier nightstand cart at (0.05, −1.52) with ZERO bottles, pump bottle, remotes, papers; double bed x 0.35..1.8, z −1.74..0.32 (black base, slate sheet, rippled grey duvet + skirts, cream duvet, taupe/dark/floral pillows, tablet + white cables).
- **East wall (x=1.8):** framed *More Life* at z 0.50 (frame 0.64×0.88), *Nothing Was the Same* at z 1.335 (0.57×0.795) — `framedPoster(texKey,z,y,w,h,matW,matH)` puts black frame + white mat + emissive print at x≈1.75..1.80 facing −x; Wu-Tang plaque at (1.76, 2.01, 0.925) + vinyl record + red label at (1.77, 1.77, 0.925); ivy strands (E wall) at z≈0.14, 0.845, 1.64 and along the top.
- **South wall (z=1.8):** `door(cx, tex, handleSide)` builds casing + slab (0.85×2.04) + dark lever & lock (handleSide +1 = east, −1 = west). **Cream door 2** at cx **−0.735** (handle east at x≈−0.385, hinges at −1.155), **AC** above it at x −0.735, y 2.36, conduit to x≈0.1, single switch at (−0.185, 1.30). **Grey door 1** at cx 1.245 (handle west, hinges 1.665), 2-gang switch at (0.755, 1.30). **Desk** between them: top x −0.42..0.72 (cyl 0.15, w 1.14, z 1.16..1.80, top y 0.768), carbon-weave mat, **monitors**: game screen at (0.41, 1.085, 1.60) ry π−0.14, desktop/"Ask Hermes anything" screen at (−0.03, 1.065, 1.60) ry π+0.14 (canvas 1024×576 textures `gameTex` / `deskTex` inside the desk IIFE); keyboard, pink mouse, headphones, cone card, ZERO bottles + yellow vase + dark spiky plant at the west end (−0.36..−0.41), pink notes, dark cloth; PC tower at pcx=−0.295, pcz=1.42 with 2 glowing blue fan rings on the glass side (+x); wall socket (−0.395, 0.32); *Tulsi* framed print at (0.19, 1.64).
- **Closet (S wall, SW corner, from IRL photo):** x −1.79..−1.31, z 1.42..1.80, h 2.16, front facing −z: two wood door panels with dark center seam, dark east stile facing the 8 cm gap to the cream door casing, top cap + plinth, ivy hanging on the east side and along the top (leaf plane normal faces −z → `ivy(pts, Math.PI, {tan:'x'})`), 3 glossy balls at the foot of the gap (≈ −1.27, 1.42). Shape reads as: cream door → narrow dark gap → wood closet on the same wall.
- **West wall (x=−1.8):** white fridge x −1.75..−1.18, z −1.74..−1.14, h 0.88 (stickers, plates, ZERO bottles, dark thermos on top; black-framed print leaning above at y≈1.20 rotated z 0.10); `tectake` multi-gym footprint x −1.79..−0.86, z −1.02..0.06 (weight-stack tower on the south side z≈−0.14, tilted backrest with white "tectake" text at x≈−1.155, seat, two curved arms w/ foam rollers at z −0.76/−0.18, overhead boom + pulley at (−0.955, 1.975), lat bar at y 1.58, pink towel + black garment, laundry pile + bag, paper plates on the floor at (−0.74,−0.62)/(−0.66,−0.38)); **climbing board** x −1.79..−1.37, z 0.30..1.34, h 2.16, wood front at x≈−1.35, two panels with dark trim on the south edge, **40 holds** (icosahedron geometry, 8 muted colours) at x=−1.342, z∈[0.40,1.24], y∈[1.05,2.02], scales ≤(0.028, 0.055, 0.062) so nothing leaves the panel; grey box on top at y 2.245.
- **Chair:** at (0.10, 0, 0.80) ry 0.12 — 5-star base + wheels, chrome gas lift, leather seat/backrest with bolsters, seams, headrest pad, armrests; dark brown leather `#2a2220`.
- **Ceiling:** `ledGroup` = 4 LED strip boxes (canvas `ledTex` red gradient + hot dots, repeat = length×5) at y≈2.565 + 4 flat additive glow quads (inside rotated Groups — do NOT pass both rx and ry to a plane, it's XYZ Euler); square lamp box at (0, 2.58, 0.1); `redSet` toggles `ledGroup` visibility; 8 red PointLights in `redLights` toggled by `setRed`.

## Character models + multiplayer (part_05)

- `makeCharacter({shirt, pants, hair, headphones})`: ~1.75 m humanoid, origin at the feet, **faces −z at rotation 0** (so `char.rotation.y = player.yaw` matches the camera). Parts in `char.userData.parts = {legL, legR, kneeL, kneeR, armL, armR, torso, head}`; legs are thigh (pivot at HIP 0.86) → knee → shin + shoe. `hideHead()` hides head + neck (used for the first-person body).
- `poseCharacter(char, {v, phase, seated, crouch, grounded})` sets limb rotations and **returns a dy offset** (seated −0.24, crouch −0.36); caller sets `char.position.y = floorY + dy`. Walk cycle uses shin/knee negative bends; `phase` advances with `player.bob*1.6` for self, `dt*(4.5 + v*3.4)` for remotes.
- Self body: `selfBody` (head/neck hidden), positioned each frame at player x/z + visual `yVis` + dy, `rotation.y = player.yaw`. When looking straight down you see hoodie torso; legs are hidden under it (accepted).
- Multiplayer: PeerJS (`window.Peer`, vendored) on the free public broker; host id `room3d-<4-char code>`, clients `peer.connect('room3d-'+code, {reliable:true})`. Star topology: clients send `{t:'s', i, n, c, x, y, z, yaw, se, cr, v, g}` to host; host relays to other conns (`mpRelay`) and every receiver calls `mpUpdateRemote(d)` (creates a `makeCharacter` avatar + name-tag Sprite on first packet, lerps `cur→tgt`, drops after 8 s silence; `{t:'bye', i}` on leave/close). Send rate 15 Hz from the frame hook. `#mp` panel is appended to `#ui` after `#overlay` (z-index 20) so it stays clickable while the start overlay is up; `P` releases pointer lock to reach it.
- Test hooks: `__mp.host()`, `__mp.join()` (reads `#mp-code`), `__mp.state()`, `__mp.addTestRemote({i,n,c,x,y,z,yaw,se,cr,v,g})` (spawns a fake avatar without networking), `__mp.remotes`.
- Verified live: host tab → room code; second tab joined → both got each other's state and avatars; closing the client tab triggers host disconnect cleanup on the client side.
- `frameHooks` (declared in part_03, invoked in frame() before ambient animation) is where part_05 hooks own-body, remote avatars and net send. Physics-only tests via `__room.pump()` DO run frameHooks (skipRender only skips drawing), so pumping sends network packets too.

## Combat + rounds (part_06)

- **Controls:** left mouse button (`renderer.domElement` mousedown, gated on `playing`) → `triggerAttack()`. Pickup is automatic: walk within 0.55 m of a world weapon while empty-handed (`player.y < 0.4`).
- **Timeline:** `FIGHT.atk = {on, t, def, ac, hitDone, kind}`; `t` advances in the part_06 hook; `doHit(def)` fires once at `def.hitT`. Melee test: horizontal distance ≤ `range + 0.32`, forward-dot ≥ 0.55 (0.2 when hugging <0.55 m), |dy| < 1.5. On connect: `{t:'hit', i, to, d}` → target's `applyHit` (victim authoritative on own hp; clamp 1..80 dmg). Knockback pushes `player.vx/vz` away from attacker.
- **Round state object:** `FIGHT.round = {st: 'idle'|'countdown'|'live'|'ended', t, seq, order:[ids], winner:{i,n}|null, wpnSpawned, nPlayers}`. Host `hostSetRound(st, extra)` bumps `seq`, sets `t` (3.0 / 4.2), broadcasts `{t:'round',...}` and applies locally. Clients only apply received messages (never run host timers except local countdown UI). `resetSelf()` + `clearWeapons()` + `teleportPlayer(SPAWNS[idx])` happen on every `countdown`.
- **Host polling loop** (in hook): `n = 1 + open conns`; if `n` changed or state is idle with n≥2 → `hostStartCountdown()`; n<2 → idle. live: after 8 s `hostSpawnWeapons()` (2 random weapons; spots scored by min-distance-to-players and the two farthest are used — do NOT pick nearest, players stand on spawn points). any dead (`FIGHT.dead` or `remote.tgt.dead`) → ended with `winner = first id in order not dead` (null → DRAW).
- **Spawns:** `SPAWNS = [[-0.55,-0.25,-2.18],[0.85,0.72,0.965],[-0.95,0.75,-1.124],[0.05,-0.70,2.678]]` (x,z,yaw), spawn index = `indexOf(myId)` in `round.order`; host is index 0. `WSPOTS` = 6 clear floor spots; each WSPOT must stay ≥0.2 m from colliders (checked).
- **Character combat:** remote avatar gets `makeWeapon(k)` parented to `parts.armR` at local (0.026,-0.60,0) rot (-1.15,0,0.12) scale 0.92; `r.curAc / curHc / wpnKey` are INITIALISED TO 0/0/' ' so the first state packet triggers the setup (a real bug: initialising to the packet's values meant the first weapon/swing never showed). Attack swing & flinch override `armR`/`torso` rotations AFTER `poseCharacter()`; death = `char.rotation.x → 1.45` (root uses `rotation.order = 'YXZ'` so yaw stays correct) + `position.y` lift 0.09.
- **View model:** `viewG` is a child of the camera; `fistR` (sleeve, cuff, fist, knuckles) and `wpnHand` (holds `makeWeapon(wpn)` scaled by VIEW_SCALE). Fist at right-bottom rest, jabs to centre on strike. Hidden while seated/dead (`sitBlend > 0.55`).
- **Own death:** `FIGHT.dead` → input zeroed in part_03, camera drops to y 0.34 & rolls 1.15 rad over 0.5 s (`applyPose`), `selfBody.rotation.x → 1.45`, view model hidden. Reset by `resetSelf()`.
- **HUD:** `#fight` (banner + hpbars + selfcard), `#dmgflash` radial red vignette (opacity from `FIGHT.hitFlash`), `#hitmark` CSS X (opacity from `FIGHT.hitMark`). HP bars rebuilt only when signature string changes.
- **Pitfall (fixed):** `FIGHT` must be declared with `var` (not `const`) because part_03's `applyPose` references it via `FIGHT && FIGHT.dead` before part_06 runs (const → TDZ ReferenceError on first call, killed parts 04–06). Also `frame()` clamps `dt = Math.max(0, min(0.05, …))`: `__room.pump()` advances synthetic time ahead of real time, and without the clamp the next real frame got a NEGATIVE dt (round clock ran backwards). When pumping in tests, expect no sim progress until real time catches up.

## Graphics pipeline (post + IBL)

- `part_04_post.js`: IBL via `CubeCamera` (256 cube, shadows off during the 6-face capture) → `PMREMGenerator.fromCubemap` → `scene.environment`; traverses meshes and sets `envMapIntensity` 1.25 for metals / 0.5 otherwise. IBL runs once at startup (this is the closest thing to „ray tracing" in a single-file build — no real RT in three r147).
- Composer: own `WebGLRenderTarget` with `HalfFloatType` + `samples: 4` (WebGL2 MSAA) → `RenderPass` → `UnrealBloomPass(strength 0.42, radius 0.52, threshold 0.82)` → `FinalGradeShader` (linear→sRGB conversion, saturation 1.07, contrast 1.035, soft S-curve, radial chromatic aberration 0.0012, vignette 0.30, animated film grain 0.02). `renderFn` (declared in part_03) is swapped for `composer.render()`; `?nopost=1` falls back to plain `renderer.render`; `__room.setPost(false)` toggles at runtime; `__post` global exposes the chain.
- If you raise vignette/grain/CA the captions immediately complain about crushed blacks / noise — current values were tuned down from 0.5/0.045/0.0022.
- Exposure 1.04, hemi 0.21, ambient 0.19 (raised again after IBL + post made it darker; wall pixel ~ (70-110, 55-90, 60-95)).
- Fake AO: `blob(w,d,x,z,op)` (radial black gradient quad, y=0.004) under every furniture piece; `shadowBlobTex` is the gradient canvas.
- `rbox(w,h,d,r,mat,x,y,z,o)` = rounded box via `ExtrudeGeometry` (bevel), used on mattress, pillows, chair, desk top, monitor bodies, gym pads, fridge. `fabricBump` = grayscale noise CanvasTexture used as bumpMap for fabric/leather materials.

## Lighting (tuned — don't undo casually)

- Renderer: sRGB output, ACESFilmic, exposure 0.95, PCFSoft shadows.
- `HemisphereLight(0x7b82a6, 0x1c1918, 0.22)`, `AmbientLight(0x24262f, 0.22)`, fog `FogExp2(0x0b0a10, 0.028)`.
- Sun (window daylight): `DirectionalLight(0xd6e6ff, 0.68)` at (−0.45, 4.4, −5.0) → target (−0.32, 0.05, 0.45), shadow.radius 4, shadow cam ±2.4 / 2.6 / −1.2, bias −0.0006. **Keep x-drift ≈ 0**: any eastward drift projects the window patch onto the east wall as an ugly diagonal wedge (that was a real bug, fixed twice).
- 8 red PointLights `(0xff2208, 0.95, 1.75, 2)` at y 2.5, 0.93× the perimeter points; `winFill` `(0xcfe0ff, 0.32, 4.2, 2)` at (−0.35, 1.62, −1.30); `lampLight` `(0xffe6d8, 0.30, 4.2, 2)` at (0, 2.2, 0.1); PC blue light `(0x5060ff, 0.55, 1.7, 2)`; monitor light `(0x8a7cff, 0.38, 1.7, 2)`.
- Wall `0x4a4753`, ceiling `0x2c2933`, floor `floorTex` × color `0xb9a996`. **Raising ambient/hemi above these values turns the room pastel pink** (see skill).
- Accent textures (posters, doors, Tulsi, prints) use `emissive 0xffffff + emissiveMap` at 0.2–0.55 so they read in the dim room.

## History / decisions already made

-1. **Monitors / characters / multiplayer pass:** monitors were overlapping each other by 15 cm → shrunk to 545×335 mm bezels, screens 520×295, moved to x = −0.15 and +0.455 with ±0.11 rad toe-in (gap ~6 cm, verified in the seated view). Added stylised humanoid characters (own body + remote avatars with name tags) and PeerJS online multiplayer with a Host/Join lobby panel and room codes.

0. **Graphics + parkour pass (latest):** added post-processing (bloom + graded final pass with CA/vignette/grain, MSAA half-float target), IBL environment map, 2048² shadows, clearcoat floor, skirting, rounded-box modelling pass (rbox), fabric bump, blob contact shadows; physics now has walkable collider tops so the player can jump onto the bed/desk/chair/cart/fridge and walk off edges; `E` sits in the chair (seated camera at the desk, prompt pill, stand up on E/Space/WASD). Seated eye set to 1.34 with pitch −0.22 after the first version (1.27 / −0.06) read as „too low, monitors too high in frame".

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

## Multiplayer arena testing recipe (single tab, no second browser needed)

1. `__mp.host()` → wait ~5 s → room code in `__mp.state().code`.
2. Inject a fake open client so the round manager sees 2 players: `__mp.MP.conns.set('fakeclient1', {open:true, peer:'fakeclient1', send(m){window.__lastSent=m}, on(){}, close(){}})`; then `__room.setSkip(true); __room.pump(2)` (skipRender keeps DOM/HUD updating but skips the composer so pumps are fast).
3. Assertions along the way: `__fight.state().round.st` ('countdown'→'live'), banner text via `#banner-main/#banner-sub`, `round.wpnSpawned` + `state().weapons.length===2` after +8.2 s, `__room.getPose()` at the spawn point on countdown.
4. Kill self: `__fight.applyHit({d:80,i:'fakeclient1'})` twice (dmg is clamped to 80) → host detects death → `round.st 'ended'`, `winner` = fakeclient1 → after +4.5 s next countdown, hp 100, dead false, teleported to SPAWN[0].
5. Combat visuals without a network: `__mp.addTestRemote({i,n,c,x,z,yaw,hp,d,w,ac,ak,hc})` — `w:'bat'` shows the weapon in hand, `ac` increments trigger swings, `hc` triggers flinch, `d:1` triggers the fall-over. **Stale remotes expire 8 s (`totalT - seen`) of sim time** — real time counts too, so re-add them just before the assertion.
6. `window.onFightMsg({t:'hit', to: __mp.state().myId, d: 30, i:'tA'})` simulates an incoming hit (top-level function declarations are on `window`).
7. Real two-tab check: tab A hosts, `new_tab` tab B joins with the code → tab B receives `round` messages and teleports to SPAWN[1] (verified: st went countdown→live, order [host, client]). The peerjs channel is event-driven so it works even when a tab is in the background, but a background tab's rAF is paused → its HUD/DOM only updates after `__room.pump(0.3)`, and it doesn't send state packets until then. Buttons: `#mp-host`, `#mp-join`, inputs `#mp-name`, `#mp-code`.

## browser_exec tab quirks (multiplayer testing)

- `new_tab()` makes the new tab the target for `js()`, but the helper's CDP session can stay bound to a closed/old target after `switch_tab()/close_tab()` — `js()` then keeps returning state from the STALE page. Reliable pattern: keep the tab you need to read, or open a fresh tab with the page again. Background tabs also throttle rAF → use `__room.pump()` / `__mp.sendNow()`.
- PeerJS needs outbound WebSocket to `0.peerjs.com` and WebRTC data channels; it worked in the headless test browser, so if a connection fails check `#mp-status` text / `__mp.state().status`.

## Quick sanity commands

```bash
# build + syntax check
cd G:/Apps/ccProjects/room-game && python build.py && (cat src/part_01_core.js src/part_02_props.js src/part_03_player.js > dist/_check.js; node --check dist/_check.js && echo OK; rm dist/_check.js)
# commit after a pass
git add -A && git -c user.name="Peti" -c user.email="peti@local" commit -m "what changed"
```

## Animation system + bots (latest)

- `part_05_char_net.js`: unified pose evaluator `poseCharacter(g, s)` with 30 joints (pelvis + legZ + armY + foreZ + handZ added), eased/overshoot `POSE_EASE`, 27 clips in `POSE_CLIPS` (chest/jab, cross, swing, heavy, kick, aim, shoot, block, blockHit, roll, fin0-2, hit, knockdown, downed, use, carry, throw, throwSide, jump, land, ready, lounge, free). Layered base: idle/guard, walk, strafe (`s.strafe`), sprint, crouch, air (`s.vy`), block, sitK/loungeK/carryK blends, hit flinch. Local + remote avatars share it; net adds `sx/cm/rdy/rd`. Debug: `window.__pose`.
- `part_06_fight.js`: first-person view-model clips (`window.__fight.vm`, 31 clips, 30 channels: viewG/fistL/fistR/wpnHand/kickLeg additive offsets), attack telegraph keys at 0.42/0.80 * hitT, `FIGHT.atk.stopT` micro-hitstop (28-34 ms) on landed hits only crucial? (melee/gun). SPAWNS[1] is `[-0.20, 0.25, 0.965]` (old `[0.85, 0.72]` was a sealed pocket between bed/chair/desk).
- `part_07/13/14/11`: `poseAct(type, dur, style)` sets `window.__act {type,k,style}`, `window.__carryK`, `window.__sitK` for non-combat gestures.
- Bots (`part_10_features.js`): nav grid `NAV` (cell 0.1 m, max hop 0.97 m) + A* with jump/drop edges across the 0.22 m keep-out ring; bots open the living-room door when their route crosses it; vertical physics (`botGravity`, `botStepPhys`) lets them hop onto bed/chair/desk; spawn in the round room at their `R.order` slot like humans. Debug: `window.__bots.{NAV, navFindPath, navBuild, state}`.
- Interaction targeting: `aimDotTo/lookingAt` in part_03 (use prompt only while looking at the target, range bumped ~1.4x); mobile has a dedicated `data-act="use"` button (`#m-extra`, `.ready` glow) that calls `doUse()`; `window.__room.use`.
- Impact frames: the live canvas is restyled (CSS filter invert flash -> high-contrast desat -> fade, 0.15 s) + red screen-blend vignette, instead of the conic blur overlay.
