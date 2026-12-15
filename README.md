# THE ROOM — 1v1 Death Battle

A free, single-file WebGL 1v1 fighting game set in a detailed 3D bedroom / gaming / home-gym room built from 34 phone photos. Improved character and weapon models, expanded arena, light/heavy/kick/block/dodge combat, third-person camera, mobile touch controls, chat bubbles and proximity voice.

## Play

Open **`https://pxti.github.io/room3d-fight/`** (or `dist/room3d.html` locally), click once to enter, and either host a room or join one. A desktop browser with WebGL (Chrome/Edge/Firefox) is recommended; phones get on-screen controls automatically.

| Input | Action |
| --- | --- |
| `W A S D` / arrows | move |
| Mouse | look (click to lock pointer, `Esc`/`P` releases it) |
| `Left click` | light attack (fists or held weapon) |
| `Right click` | heavy attack — slower, hits harder, breaks guard |
| `Q` (hold) | block — frontal damage is heavily reduced |
| `V` | kick |
| `X` | dodge roll — brief invulnerability frames and a burst of movement |
| `Space` | jump (now reaches the bed and desk) |
| `Shift` | sprint |
| `T` | toggle third-person camera |
| `C` / `Ctrl` | crouch (hold) |
| `E` | sit / stand in the office chair |
| `B` (hold) | push-to-talk proximity voice, once a room is active |
| `Enter` | open chat (releases the mouse and focuses the chat box) |
| `F` / `L` / `M` / `R` | red LED strip / ceiling lamp / minimap / reset view |

- **Mobile:** landscape or portrait, the game detects Android/iOS/touch devices and shows a left joystick, a swipe-to-look pad, and buttons for light, heavy, block, kick, roll, jump, third-person, sit, run and push-to-talk. Use the `PLAYERS` button to open the lobby and chat/voice panel. `?mobile=1` forces the phone UI on desktop for testing.
- **Third person:** the camera orbits behind and above you, chooses a clearer shoulder side when furniture blocks the view, and shows your full model and held weapon. In tight corners it falls back closer rather than clipping through walls.
- **Bed jump fix:** the arena is scaled up and jump speed was raised, so the bed/desk top are reachable from the floor.

### Combat & rounds

- **Actions:** light attack (`LMB`), heavy attack (`RMB`), kick (`V`), block (`Q` hold), dodge roll (`X`). Light is quick; heavy does 1.6× damage with a longer wind-up and cooldown and breaks guard; kick is independent of the held weapon; roll gives brief i-frames and a quick burst of movement. Guard only protects the front, and heavy hits reduce guard integrity.
- **Round flow (automatic, host-arbitrated):** as soon as at least 2 players are connected the host puts everyone on spawn points and runs a **3-2-1 countdown** (`GET READY`). When it hits zero the round goes **live**: everybody starts with **nothing but fists** for 8 seconds (`FISTS ONLY · WEAPONS IN 8s`). At the 8-second mark the host drops **2 random weapons** in the room (picked from 6 floor spots, preferring spots far from the players), each with a glowing ring and a floating name label. Walk over a weapon to pick it up. First player to reach 0 HP loses; the winner is announced for 4 seconds, then the next round starts on a fresh countdown with HP, weapons and positions reset. If the lobby drops back to one player the arena goes idle until someone joins again.
- **Weapons (10):** Baseball bat 30 dmg / 1.05 m · Crowbar 34 / 0.98 · Dumbbell 46 / 0.92 (slow) · Knife 22 / 0.82 (fast) · Frying pan 28 / 0.98 · Katana 27 / 1.20 · Sledgehammer 50 / 1.12 (slow, huge knockback) · Pipe wrench 26 / 1.00 · Golf club 23 / 1.24 · **Golden Revolver** 30 / 20 m, 5 rounds, rare. The revolver is the rare drop: **7% per weapon slot**, and at most one per round. It is a hitscan gun with a muzzle flash, golden tracer, recoil, a free-aim crosshair and a five-shot cylinder (it disappears when empty). Heavy shots do 1.6× damage. Each weapon has its own timing and detailed 3D model (world pickup, first-person view model and remote avatar hand item). HP is 100.
- **Feedback:** first-person view model with wind-up → strike → recover animation and a kick boot; revolver aim/recoil/tracer/muzzle-flash and a rare-drop toast; camera kick + hit-marker on connect; red damage vignette, camera shake and knockback when hit; flinch animation; fall-over death animation; low rolled death camera; `ELIMINATED` banner; HP bars with numbers and a VS divider for 1v1; own HP, weapon, ammo and action card bottom-left.
- **Protocol:** state packets carry position/yaw/pitch/speed, `hp, d (dead), w (weapon), am (ammo), pt (pitch), ac (attack counter), ak (light/heavy/kick), hc (hit counter), bl (blocking), rl (rolling)`. Extra messages `{t:'round'}`, `{t:'wpn'}`, `{t:'hit'}`, `{t:'take'}`, `{t:'chat'}`, `{t:'voice'}` and `{t:'toast'}` are relayed by the host (star hub); the victim is authoritative about its own HP; gun shots are hitscan rays checked against remote hit spheres and solid room geometry.
- Each player needs their own foreground window/device — browsers pause/throttle rendering in hidden tabs, so a minimised game window will freeze its round clock.

### Online multiplayer, chat and voice

- **Panel (top-left):** `Host` creates a room (5-character code by default) and fills in a shareable invite link; a friend can open the link or type a 4–6 character room code and hit `Join`. Status line shows host/guest state and player count. Press `P`/`Esc` to release the mouse so you can click the panel.
- **Code-in-URL auto-join:** host invite links look like `https://pxti.github.io/room3d-fight/dist/OW23L`. Opening one auto-joins that room without typing the code. `?room=OW23L`, `#OW23L`, and local `?room=` links are also accepted. GitHub Pages serves the root `404.html` for pretty room paths; it redirects to `/dist/?room=CODE`, preserving the code. The host panel also has a `Copy` button for the share link.
- **Transport:** PeerJS (WebRTC data channels) with the free public PeerJS broker for signalling only — game traffic is peer-to-peer. Host is a star hub: clients send state to the host, the host relays it. Room ids are `room3d-<CODE>`; names come from the name box.
- **What syncs (15 Hz):** position, yaw, speed, seated/crouch/jump, blocking/rolling, HP/death, weapon, attacks and hit counters. Remote players have detailed avatars, name tags, held weapons, movement/sit/crouch/jump/block/attack/kick/death animations and body contact shadows.
- **Chat:** type in the panel's chat box (or press `Enter` while playing to focus it) and the message appears as a 3D speech bubble above your head for other players and in the compact chat log. On mobile, open `PLAYERS` to reach the chat box. Speech bubbles are canvas textures on sprites, with white-space wrapping and a tail.
- **Proximity voice:** `Enable voice` (or hold `B` / the mobile `TALK` button) asks for the microphone, opens direct WebRTC audio calls between players, and scales each remote player's audio volume by in-game distance (loud nearby, quiet far away). It is push-to-talk by default; voice is relayed peer-to-peer through PeerJS media calls, not through the data relay. Microphone capture requires a secure context (GitHub Pages is HTTPS) and browser permission; the game only asks when you enable voice or press talk.
- **Your own body:** a detailed body (layered clothing, hands, shoes, head and optional headphones) is drawn under the first-person camera with the head hidden; in third person the full model is visible and holds the current weapon.
- Any peer with the room code can join while the host page is open; closing the host tab ends the room. Corporate NATs/relays without UDP may need a TURN server (not bundled).

## What is in the room (from the photos)

- **North wall:** two-pane window with perforated roller shutters (open lower third showing the yard, parked SUV and wooden garage), dark curtain, white pedestal fan, black 3-tier nightstand cart with bottles/remotes, double bed (slate-blue sheet, rumpled grey duvet, cream duvet, taupe/dark/floral pillows, tablet + white charger cable on the bed).
- **East wall:** Drake *More Life* and *Nothing Was the Same* framed posters (textures rectified from the actual photos), Wu-Tang plaque, black vinyl ornament, artificial ivy garlands; bed along this wall.
- **South wall:** two doors — cream whitewashed door with dark lever + keyhole, split AC above with conduit and switch plate; built-in wood closet in the SW corner right of the cream door (narrow dark gap between door frame and closet, ivy hanging from its top); grey door with dark lever (east); between them the gaming desk: carbon-weave mat, dual monitors (left = colourful game wallpaper, right = desktop with the “Ask Hermes anything” window), full-size keyboard, pink mouse, headphones, ZERO bottles, yellow vase with dark plant, PC tower with glowing blue fans under the desk, small *Tulsi* framed print, tissue-box shelf and 2-gang switch beside the east door.
- **West wall:** white mini-fridge with stickers, leaning framed print and plates/bottles on top; `tectake` multi-gym (weight stack, arms, lat bar, pink towel + black garment draped, laundry pile, plastic bag, paper plates on the floor); tall wood climbing board with holds (holds contained on the panel); glossy balls at the bottom of the dark gap next to the closet.
- **Ceiling:** red LED strip around the whole perimeter, square flush ceiling lamp, dark ceiling.
- **Characters:** `makeCharacter({shirt, pants, hair, headphones})` builds a ~1.8 m stylised humanoid from rounded boxes with layered clothing, shoulder/elbow/wrist joints, hands and fingers, belt, pockets, sneakers with soles/laces, face (eyes, brows, nose, mouth), layered hair and optional headphones. `poseCharacter(char, {v, phase, seated, crouch, grounded, block})` drives idle/walk/sit/crouch/air/guard poses and returns the sitting/crouching height offset.
- **Graphics pipeline:** HDR half-float + 4× MSAA render target → UnrealBloom (threshold 0.79, strength 0.52, radius 0.58) → HDR temporal **motion blur** (damping driven by camera turn rate, movement speed and rolling) → custom final pass (linear→sRGB, teal-shadow/warm-highlight grade, saturation/contrast/toe grade, radial chromatic aberration, soft vignette, animated film grain, dithering); PMREM environment map captured from the room for PBR reflections; 2048² PCF-soft sun shadow; clearcoat floor; rounded-box geometry; fabric/leather bump maps; body and furniture contact shadows; floating dust motes near the window.
- **Arena:** the whole room was scaled 1.25× while keeping the same layout, to give fighters more room; jump/step physics and camera were adjusted for the larger arena and furniture tops.
- **Interface:** glass lobby panel with a collapsible social section, invite link + copy, voice status, chat log, gradient buttons/inputs; fighting HUD with numeric HP bars and a VS divider, ring crosshair (gold when the revolver is held), weapon/ammo card, rare gold styling, rare-drop toast, damage/hit feedback and animated banners.
- **Extras:** spinning fan blades, subtle LED flicker, monitor/PC glow, minimap, soft window daylight with shadows, on-screen mobile controls.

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
  part_04_post.js   IBL (CubeCamera + PMREM), EffectComposer chain: RenderPass → UnrealBloomPass → MotionBlurPass → FinalGradeShader; renderFn hook
  part_05_char_net.js character builder + pose solver, own body, remote avatars + name tags, held weapons, PeerJS multiplayer (host/join/relay), invite links + URL auto-join, chat bubbles/log, proximity voice WebRTC calls, lobby panel UI
  part_06_fight.js  weapon defs + detailed weapon models (incl. golden revolver), first-person view model (fist / weapon hand / kick boot), world pickups, light/heavy/kick/block/roll, gun hitscan + tracer/FX, HP/damage/knockback/death, round manager, fight HUD
vendor/three.min.js three.js r147 (UMD) — inlined into the build
vendor/post/       r147 examples/js passes inlined after three: CopyShader, LuminosityHighPassShader, EffectComposer, MaskPass, RenderPass, ShaderPass, UnrealBloomPass, custom HDR MotionBlurPass (order matters: EffectComposer defines THREE.Pass, MaskPass extends it)
vendor/peerjs.min.js  PeerJS 1.5.4 (WebRTC, window.Peer) — inlined after the post scripts
analysis/          contact sheets, crops, diagnostic screenshots used while reconstructing
build.py           bundles template + css + three + base64 textures + game parts -> dist/room3d.html
dist/room3d.html   the deliverable (single file, ~1.2 MB, works offline via file://)
dist/index.html    same build copied to the clean dist/ URL
index.html         root redirect to dist/, preserving ?room= and #hash
404.html           GitHub Pages fallback: /dist/CODE -> /dist/?room=CODE (pretty invite links)
```

## Free hosting (GitHub Pages)

The game is one static HTML file, so no game server is required. GitHub Pages serves the repository over HTTPS and a global CDN.

- Live link: **https://pxti.github.io/room3d-fight/** (the root `index.html` redirects to `dist/`).
- Invite link format: **https://pxti.github.io/room3d-fight/dist/OW23L**. The root `404.html` maps missing `/dist/CODE` paths to `/dist/?room=CODE`; the game reads `?room=`, `#CODE`, or a final room-code path segment and auto-joins. Both `?room=CODE` and pretty links work.
- `build.py` writes both `dist/room3d.html` and `dist/index.html`; the copy is what makes the clean `dist/` URL work. `404.html` and the root `index.html` are tracked separately.
- Pages is configured to publish the repository root from `master`. To update the site: `git add -A && git commit -m "..." && git push`; the live link refreshes after the Pages build finishes (usually under a minute).
- Multiplayer and voice use the free public PeerJS broker for WebRTC signalling only. Data and voice media are peer-to-peer; the host's browser is the room hub, so the host tab must stay open while playing.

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
- `?mobile=1` — force the mobile touch-control UI (useful for testing on desktop)
- `?room=CODE` — auto-join that room once the page loads

Console API: `__room.setPose(x,z,yaw,pitch)`, `__room.getPose()` (x,z,y,eye,ground,seated,yaw,pitch,thirdPerson), `__room.setRed(bool)`, `__room.setLamp(bool)`, `__room.resetPlayer()`, `__room.sit()`, `__room.stand()`, `__room.jump()`, `__room.roll()`, `__room.toggleThird()`, `__room.supportAt(x,z)`, `__room.colliders` (each `{x1,x2,z1,z2,top}`), `__room.pump(seconds)` (advance the simulation without drawing), `__room.setSkip(bool)`, `__room.frame(now)`; `__post` exposes `{on, composer, bloom, final}`; `__mp` exposes `{host(), join(), leave(), autoJoin(), state(), remotes, MP, sendNow(), addTestRemote(msg), voice, chat}`; `__fight` exposes `{attack(action), roll(), applyHit({d,i,a,kb}), killSelf(), resetSelf(), hostSpawnWeapons(), setWeapons(list), attackSpec(wpn,action), state(), FIGHT, WEAPONS, PUNCH, ACTIONS}`; `window.frameHooks` is the per-frame hook list (body + net live here).

## Coordinate convention (metres)

The room is built at the original coordinates then scaled by 1.25: `x` west wall `-2.25` → east wall `+2.25`; `z` window/north wall `-2.25` → desk/south wall `+2.25`; `y` up, ceiling `3.25`. Eye height stays `1.62`, so the arena feels roomier relative to the player. The player is a circle (radius `0.22`) sliding axis-by-axis against AABB colliders; step height is `0.24`, jump velocity `5.45` (apex ≈ 1.02 m), gravity `14.5`.

## Known simplifications / next steps

- Everything is built from primitives (boxes, cylinders, extruded rounded boxes, displaced planes) — no photogrammetry mesh; proportions were estimated from the sweep.
- Posters are real crops from 2 photos; the leaning picture above the fridge and the wall colours are approximations.
- Voice uses remote `<audio>` elements with distance-based volume (no HRTF panning), relies on browser echo cancellation, and needs HTTPS/localhost plus microphone permission. It is push-to-talk by default; the host tab must remain open for data relay.
- Third-person camera still collides with dense furniture; it picks clearer shoulder offsets, and when no line of sight exists it moves close and hides the body instead of clipping through walls.
- PeerJS's public signalling broker is free but best-effort; strict NATs may need a TURN server (not bundled).
