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

### Combat & rounds (multiplayer arena)

- **Hit:** `Left click` = punch (fists, 10 dmg) or swing the weapon in your hand. Melee cone check at the hit frame — no hits during the countdown or after the round ends.
- **Round flow (automatic, host-arbitrated):** as soon as at least 2 players are connected the host puts everyone on spawn points and runs a **3-2-1 countdown** (`GET READY`). When it hits zero the round goes **live**: everybody starts with **nothing but fists** for 8 seconds (`FISTS ONLY · WEAPONS IN 8s`). At the 8-second mark the host drops **2 random weapons** in the room (picked from 6 floor spots, preferring spots far from the players), each with a glowing ring and a floating name label. Walk over a weapon to pick it up. First player to reach 0 HP loses; the winner is announced (`PLAYER WINS` / `YOU WIN!` / `DRAW`) for 4 seconds, then the next round starts on a fresh countdown with HP, weapons and positions reset. If the lobby drops back to one player the arena goes idle until someone joins again.
- **Weapons:** Baseball bat 30 dmg / 1.05 m, Crowbar 34 / 0.98, Dumbbell 46 / 0.92 (slow), Knife 22 / 0.82 (fast), Frying pan 28 / 0.98. Each has its own swing time, hit frame, cooldown and 3D model (world pickup + held view model + remote avatar hand item). HP is 100.
- **Feedback:** first-person view model (fist sleeve / weapon hand) with wind-up → strike → recover animation, camera kick + crosshair hit-marker on connect, red damage vignette + camera shake + knockback when hit, flinch animation on the victim's avatar, fall-over death animation, low rolled death camera, `ELIMINATED` banner, HP bars for every player at the top, own HP + weapon card bottom-left.
- **Protocol additions:** state packets carry `hp, d (dead), w (weapon), ac (attack counter), ak (attack kind), hc (hit counter)`; extra messages `{t:'round', st, seq, order, winner}`, `{t:'wpn', list}`, `{t:'hit', i, to, d, w}`, `{t:'take', k}` are relayed by the host (star hub) and applied by the target client (the victim is authoritative about its own HP).
- Each player needs their own foreground window/device — browsers pause/throttle rendering in hidden tabs, so a minimised game window will freeze its round clock.

### Online multiplayer + characters

- **Panel (top-left, always clickable):** `Host` creates a room and shows a 4-letter code (also copied into the CODE field); a friend types the code and hits `Join`. Status line shows `HOST · room XXXX · N players` / `connected · room XXXX` / error text. Press `P` (or Esc) while playing to release the mouse so you can click the panel.
- **Transport:** PeerJS (WebRTC data channels) with the free public PeerJS broker for signalling only — game traffic is peer-to-peer. Host is a star hub: clients send their state to the host, the host relays it to everyone. Room ids are `room3d-<CODE>`; names are whatever is typed in the name box.
- **What syncs (15 Hz):** position, yaw, seated/crouch/jump flags and speed. Remote players appear as stylised humanoid avatars with a floating name tag, coloured shirt from their peer id, interpolated movement, walk cycle, sitting pose when they sit in the chair, crouch pose and jump pose.
- **Your own body:** a first-person body (torso, arms, legs, shoes) is drawn under the camera with the head hidden — look down to see it; it sits/crouches/jumps with you.
- Any peer with the room code can join while the host page is open; closing the host tab ends the room. Corporate NATs/relays without UDP may need a TURN server (not bundled).

## What is in the room (from the photos)

- **North wall:** two-pane window with perforated roller shutters (open lower third showing the yard, parked SUV and wooden garage), dark curtain, white pedestal fan, black 3-tier nightstand cart with bottles/remotes, double bed (slate-blue sheet, rumpled grey duvet, cream duvet, taupe/dark/floral pillows, tablet + white charger cable on the bed).
- **East wall:** Drake *More Life* and *Nothing Was the Same* framed posters (textures rectified from the actual photos), Wu-Tang plaque, black vinyl ornament, artificial ivy garlands; bed along this wall.
- **South wall:** two doors — cream whitewashed door with dark lever + keyhole, split AC above with conduit and switch plate; built-in wood closet in the SW corner right of the cream door (narrow dark gap between door frame and closet, ivy hanging from its top); grey door with dark lever (east); between them the gaming desk: carbon-weave mat, dual monitors (left = colourful game wallpaper, right = desktop with the “Ask Hermes anything” window), full-size keyboard, pink mouse, headphones, ZERO bottles, yellow vase with dark plant, PC tower with glowing blue fans under the desk, small *Tulsi* framed print, tissue-box shelf and 2-gang switch beside the east door.
- **West wall:** white mini-fridge with stickers, leaning framed print and plates/bottles on top; `tectake` multi-gym (weight stack, arms, lat bar, pink towel + black garment draped, laundry pile, plastic bag, paper plates on the floor); tall wood climbing board with holds (holds contained on the panel); glossy balls at the bottom of the dark gap next to the closet.
- **Ceiling:** red LED strip around the whole perimeter, square flush ceiling lamp, dark ceiling.
- **Characters:** `makeCharacter({shirt, pants, hair, headphones})` builds a ~1.75 m stylised humanoid from rounded boxes (two-segment legs with knee joints, torso group, arms with shoulder pivots, head with hair, eyes, brows, mouth, optional headphones); `poseCharacter(char, {v, phase, seated, crouch, grounded})` drives idle/walk/sit/crouch/air poses and returns the vertical offset for sitting/crouching.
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
  part_05_char_net.js character builder + pose solver, own first-person body, remote avatars + name tags (incl. weapon hand item, attack swing, flinch, fall-over), PeerJS multiplayer (host/join/relay), lobby panel UI
  part_06_fight.js  weapon defs + weapon models, first-person view model (fist / weapon hand), world pickups with ring+label, attack timeline + melee hit detection, HP/damage/knockback/death, round manager (countdown → live → 8 s weapon drop → winner → next round), fight HUD (banner, HP bars, own card, damage vignette, hit-marker)
vendor/three.min.js three.js r147 (UMD) — inlined into the build
vendor/post/       r147 examples/js passes inlined after three: CopyShader, LuminosityHighPassShader, EffectComposer, MaskPass, RenderPass, ShaderPass, UnrealBloomPass (order matters: EffectComposer defines THREE.Pass, MaskPass extends it)
vendor/peerjs.min.js  PeerJS 1.5.4 (WebRTC, window.Peer) — inlined after the post scripts
analysis/          contact sheets, crops, diagnostic screenshots used while reconstructing
build.py           bundles template + css + three + base64 textures + game parts -> dist/room3d.html
dist/room3d.html   the deliverable (single file, ~1 MB, works offline via file://)
```

## Free hosting (GitHub Pages)

The game is one static HTML file, so no game server is required. GitHub Pages serves the repository over HTTPS and a global CDN.

- Live link: **https://pxti.github.io/room3d-fight/** (the root `index.html` redirects to `dist/`).
- `build.py` writes both `dist/room3d.html` and `dist/index.html`; the copy is what makes the clean `dist/` URL work.
- Pages is configured to publish the repository root from `master`. To update the site: `git add -A && git commit -m "..." && git push`; the live link refreshes after the Pages build finishes (usually under a minute).
- Multiplayer still uses the free public PeerJS broker for WebRTC signalling only. The host's browser is the room hub, so the host tab must stay open while playing.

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

Console API: `__room.setPose(x,z,yaw,pitch)`, `__room.getPose()` (x,z,y,eye,ground,seated,yaw,pitch), `__room.setRed(bool)`, `__room.setLamp(bool)`, `__room.resetPlayer()`, `__room.sit()`, `__room.stand()`, `__room.jump()`, `__room.supportAt(x,z)`, `__room.colliders` (each `{x1,x2,z1,z2,top}`), `__room.pump(seconds)` (advance the simulation without drawing), `__room.setSkip(bool)`, `__room.frame(now)`; `__post` exposes `{on, composer, bloom, final}`; `__mp` exposes `{host(), join(), leave(), state(), remotes, MP, sendNow(), addTestRemote(msg)}`; `__fight` exposes `{attack(), applyHit({d,i}), killSelf(), resetSelf(), hostSpawnWeapons(), setWeapons(list), state(), FIGHT, WEAPONS, PUNCH}`; `window.frameHooks` is the per-frame hook list (body + net live here).

## Coordinate convention (metres)

`x`: west wall `-1.8` → east wall `+1.8`; `z`: window/north wall `-1.8` → desk/south wall `+1.8`; `y` up, ceiling `2.6`. Eye height `1.62`.
Colliders are AABBs `{x1,x2,z1,z2}` in `colliders[]`; the player is a circle (radius 0.22) sliding axis-by-axis.

## Known simplifications / next steps

- Everything is built from primitives (boxes, cylinders, displaced planes) — no photogrammetry mesh; proportions were estimated from the sweep.
- Posters are real crops from 2 photos; the leaning picture above the fridge and the wall colours are approximations.
- No audio, no interaction beyond light toggles and walking.
- Easy next wins: touch joystick for phones, E-to-inspect hotspots (“PC”, “gym”, “fan”), soft AO/contact shadows, richer window exterior, more bedding wrinkles.
