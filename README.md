# THE ROOM — 1v1 Death Battle

A free, single-file WebGL fighting game set in a detailed 3D home: a bedroom / gaming corner that opens onto a living room, kitchen, dining table, hallway and a tiled portal bathroom — reconstructed from 34 phone photos and rebuilt with procedural Three.js models.

Play solo against up to two bots, or host / join a peer-to-peer room and fight friends with **fists, 9 melee weapons and a rare golden revolver**. The game also has a dog you can pet for buffs, loose props you can throw, radial emote wheel, proximity voice, a shared desk PC screen-share, real wall light switches, XP levels, a full mobile touch HUD, cloud accounts with server-synced wallets/progression, four secret encounters with account-tied desk trophies, and the REALITY.ENGINE unlock after completing the SIM encounter.

## Play

Open **https://pxti.github.io/room3d-fight/** (or `dist/room3d.html` locally), tap/click TAP TO ENTER (desktop locks the mouse), then host a room or join one with a code. Phones and tablets detect touch and get the mobile HUD automatically.

### Controls

| Input | Action |
| --- | --- |
| `W A S D` / arrows | move (1.55 m/s, `Shift` 2.55 m/s) |
| Mouse | look (click to lock pointer, `Esc` / `P` releases) |
| `Left click` / `LMB` | light attack (fists, swing held weapon or fire the revolver) |
| `Right click` / `RMB` | heavy attack — slower, 1.6× damage, breaks guard |
| `Q` (hold) | block — frontal damage heavily reduced, drains guard integrity |
| `V` | kick — independent of the held weapon |
| `X` | dodge roll — i-frames + burst of movement |
| `Space` | jump (furniture tops like bed, chair, desk are reachable) |
| `T` | third-person camera |
| `G` | drop the held weapon (becomes a pickup) |
| `H` | throw the held weapon ? spins, damages targets on hit, then lands as a pickup |
| `4` `5` `6` | consume TURBO KIBBLE / MOON DUST / DEMON ESPRESSO from your drug stash |
| `F` | open the interaction panel near a player/bot (`Esc` closes; only within ~1.9 m) |
| `C` / `Ctrl` (hold) | crouch |
| `E` | context **use** — only when aimed at the thing: sit/stand (chair), open door, TV, light switches, dog petting, boombox, bathroom door, pick up a prop, use the desk PC when seated |
| `G` / click (while carrying) | throw the held prop (mobile: the USE button becomes THROW) |
| `N` (hold) | push-to-talk proximity voice (in a room) |
| `B` | radial **emote wheel** (hold + release or tap a wedge, centre cancels) |
| `K` | smart camera lock on/off (soft target framing, default ON) |
| `1` `2` `3` | pick a finisher style when offered (BRUTAL / HUMILIATING / THEATRICAL) |
| `Enter` | chat box |
| `F` / `L` | bedroom red LED strip / ceiling lamp (same circuits as the wall switches) |
| `M` / `R` | minimap / reset to start |
| `O` / `F8` | settings panel / mute audio |

### Mobile

- Left thumbstick, right swipe-to-look pad, compact `YOU · <level> / WEAPON / ENERGY / READY / DODGE` card, minimap, and two button clusters:
  - `VIEW` `USE` `RUN` `TALK` (USE glows only when something is targeted; becomes **PC** seated at the desk, **THROW** while carrying a prop),
  - `LIGHT` `HEAVY` `BLOCK` `KICK` `ROLL` `JUMP`.
- Round emote button opens the same radial wheel; ◎ button under the minimap toggles smart camera lock.
- `PLAYERS` opens the lobby drawer (host/join, customize, bots, chat, voice, settings, light switches) and includes fullscreen/landscape helpers.
- Haptics: light `navigator.vibrate` taps on button presses, landed hits, crits and guard breaks — toggle **VIBRATION** in Settings.
- `?mobile=1` forces the mobile UI on desktop for testing.

### Combat & rounds

- **Fighting:** light / heavy / kick / block / roll with a 100-point energy meter (light 10, heavy 26, kick 18, roll 22; regen 16/s while idle). Combos build with chained hits; critical hits and counters hit harder (COMBO system), heavy hits land impact frames.
- **Health & downs:** HP 300 by default (rewards can raise it). At 0 HP in a match you drop **downed** — the opponent chooses a finisher (brutal / humiliating / theatrical): a multi-beat cutscene synced for both players with camera choreography, hit beats, victim reactions and a final blow. Downed players who aren't finished get back up after 7 s.
- **Weapons (10, 2 drop per round at the 8 s mark):** Baseball bat 30 · Crowbar 34 · Dumbbell 46 · Knife 22 · Frying pan 28 · Katana 27 · Sledgehammer 50 · Pipe wrench 26 · Golf club 23 · **Golden Revolver** 30 dmg / 20 m / 5 rounds (7% per slot, max one per round, hitscan with tracer + muzzle flash). Walk over a glowing pickup to take it. Heavy attack does 1.6× damage. Hit cooldowns are trimmed for snappier chains; attacks have a readable telegraph and a brief micro-hitstop when they land.
- **Round flow (host authoritative):** the lobby starts in **free roam**; press `START MATCH` to begin (solo needs a bot or a second player). A 3-2-1 countdown teleports everyone to spawns in a random room (bedroom / living / hall / bath — spawn set matches the room), then the round goes live: fists only for 8 s, then weapons drop. Winner announced for ~4 s, then the next round auto-starts. `FREE ROAM` ends the match back to free movement.
- **Rooms & arena:** bedroom is the original scaled room (×1.25). The living room has sofa, TV wall, kitchen counters, fridge, dining table (rotated sideways) with chairs, and a hallway; the portal bathroom has sink/vanity/mirror on the north wall, window on the west wall, toilet, shower and towel shelf. The living-room door opens with E/USE — bots open it themselves.
- **Bots (0–2, host-run):** `BOTS` button in the ROOM panel adds bots; works solo and online (the host simulates them, clients see them as normal remotes). Each bot gets one of 3 random personalities: **BRAWLER** (rushes in, heavy swings, jumps in), **DODGER** (keeps range, guards your swings, counters the whiff), **GOOFY** (wanders after props, flails, hops and emotes in chat). They pathfind with a height-aware grid (they hop onto bed/chair/desk, open doors, spawn with the round's room).
- **Health bottle:** once per round, when someone drops to ≤10 HP, a random ZERO bottle turns into a glowing `HEALTH +50` pickup (walk into range to drink).
- **Levels & buffs:** XP from damage/rounds feeds a level track with unlockable rewards (damage bonuses, heal-on-hit, regen thresholds, pet buffs, frenzy chances, cosmetic titles) — shown on the level widget and LEVELS panel; saved locally.

### Props & physics (fixed-timestep)

- 16 loose props (bottles, cans, cups, plates, box, dumbbell) on a clamped 120 Hz fixed-timestep simulation: gravity, restitution bounce, sliding friction, rolling/spin, sleep when slow, prop-vs-prop and prop-vs-wall collisions, and **speed-based toppling** (hit hard enough and they tip over, tumble and settle on their side).
- **Pick up / carry / throw:** E or mobile USE grabs the prop you face (reach ~1.35 m); it follows smoothly in front of the camera; G / click / USE throws it with spin; a fast thrown prop damages and knocks back whoever it hits (including bots). Combat swings also knock props around (`strikeSweep`), and walking into light props nudges them.
- **Pedestal fan:** topple it by sprinting/rolling into it, bumping it while carrying a prop, hitting it with a thrown prop or a melee swing. Props, fan and carried state reset each round and sync over `MP`.

### Life in the flat

- **Jazzy the setter:** an Irish-setter dog — a Blender-modelled GLB (deep mahogany coat, feathered chest/ears/legs and plume tail, black nose pad, almond eyes; `analysis/dog-model/jazzy_dog.glb` is inlined as base64 into the page, loaded with the vendored `vendor/GLTFLoader.js`, with the old procedural setter kept as a fallback if the model is missing) roams the living room: he trots over to you in free roam, but once a match starts he just keeps walking his route and you have to go to him. Pet him with E/USE when aimed at him to raise your happiness meter and earn a pet buff; he gets a crown when maxed. Stray swings nearby don't hurt him — only a swing really aimed at him (or a gun shot lined up on him) triggers the PETA cutscene.
- **Light switches are real:** the bedroom has physical wall plates for the ceiling lamp and LED strip, the living room has a wall switch by the door. Each switch has a rocker key + amber pilot LED. `E`/USE flips them when aimed at them; the drawer buttons **LAMP · LED STRIP · LIVING** flip the same circuits; `F`/`L` keys too — all views always show the same state.
- **TV & sofa:** TV cycles NEWS → CARTOON → STATIC → SCREENSAVER with a matching dynamic point light; lounge on the sofa for a seated camera; energy drinks on the counter refill energy when you walk past below full energy.
- **Boombox:** on the bed headboard; play a direct audio/video link for 60 s synced to the room (LED bar pulses).
- **Desk PC:** sit in the office chair and press `E` / the mobile USE button (label `PC`) to enter PC focus (movement/attack keys locked, panel opens). On desktop you can `SHARE SCREEN` (getDisplayMedia) — the stream appears on the 3D monitor and relays to peers; `✕` / `E` / `Esc` exits (mobile: `✕`).
- **Bathroom portal:** walk into / use the light-oak door on the bedroom south wall to fade-teleport into the bathroom; the door inside returns you.

### Online multiplayer, chat and voice

- **Panel:** `Host` creates a room (5-char code + shareable link), `Join` takes a 4–6 char code. Invite links like `https://pxti.github.io/room3d-fight/?room=CODE` (also `/dist/OW23L` pretty path, `?room=`, `#CODE`) auto-join.
- **Transport:** PeerJS (WebRTC data channels) with the free public broker for signalling; host is a star hub. State sync ~15 Hz: position/yaw/pitch/speed, look, animated pose state (attack counters, block, roll, strafe, seated, crouch, grounded), HP/death/downed, weapon, emotes, chat, prop snapshots, finisher messages.
- **Remote avatars** use the same unified pose evaluator as your own body, so every movement, attack, block, roll, finisher, gesture and prop action looks the same for everyone.
- **Chat:** panel chat box or `Enter` in game → 3D speech bubble above your head + chat log; bots use it for emotes.
- **Proximity voice:** `Enable voice` or hold `N` / mobile `TALK`; WebRTC audio calls with distance-based volume. Needs HTTPS + mic permission.
- **Emotes:** radial wheel (6: wave, laugh, taunt, dance, point, GG) — broadcast as `{t:'emote'}` with a procedural gesture pose on your character for everyone.
- **Character customizer:** `CUSTOMIZE` opens a live preview with colours (skin, shirt, pants, shoes, hair, eyes) + headphones / glasses / cap and preset bodies; saved locally and synced live via the `lk` field.

### Graphics & quality

- **Renderer:** ACES tone mapping (exposure 1.04, same value used inside the post grade so post on/off match), PCF soft shadows (sun key 2048 desktop / 1024 mobile + desk lamp spot on desktop, extra living/dining spots at 512), fill/rim/accent lights, room cubemap IBL via CubeCamera + PMREM (re-runnable), SSAO (desktop high), UnrealBloom, god rays, FXAA, custom final grade (ACES, S-curve, sat/contrast, chromatic aberration, vignette, grain, dither), clearcoat floor, procedural micro-bump/roughness detail maps, P2 calibrated material kit for all props, contact-shadow decals and wall AO strips.
- **10-step quality slider (Settings → QUALITY · 1-10):** on first launch the game estimates your hardware from the GPU string (via WebGL renderer info) + CPU cores/memory/mobile flag and picks a level (an RX 9070 XT lands at 10/10). You can override with the slider (saved), or press `AUTO` to return to the estimate. Each step drives: pixel-ratio cap (0.6 → 1.85 desktop, ≤1.25 mobile), post chain on/off thresholds, bloom/FXAA/god rays/SSAO gating (SSAO ≥ 8 desktop, god rays ≥ 7 desktop), sun shadow size (512/1024/2048), lamp shadow, dust/beam effects.
- **FPS guard (AUTO QUALITY toggle, on by default):** watches real frame time; sustained < ~39 fps for ~1.6 s steps the pixel ratio down (4 steps to 58%), halves shadow resolution at step 2, and steps back up once comfortably > ~54 fps.
- **ULTRA+ showcase (⚠ Settings, OFF by default):** opt-in max-quality mode — fake multi-bounce GI (3 bounced IBL captures), boosted env reflections, maxed bloom + SSAO + god rays + dust/beams, a dedicated showcase pass (radial chromatic aberration, lens-glow halo, cinematic vignette, film grain, warm impact pulse) and shockwave rings + extra sparks on every hit. Probes WebGL2/float render targets/non-software GPU; if unsupported or too slow (>~3 s under 33 fps) it falls back to a lighter "max raster showcase" automatically. Toggling off restores the previous level, bloom defaults, single-bounce IBL and disposes the extra pass.
- **Smart camera lock (Settings toggle / `K` / ◎ mobile button):** softly steers yaw/pitch toward the nearest live opponent at a capped rate with a dead zone; always yields while you drag the camera yourself; only active during a live round in first person.
- **Contact & polish:** grounded shadows under furniture and props, wall-base AO strips, emissive cues (LED strip, lamp, TV, PC rings, displays), impact frames restyle the live frame (invert flash → high-contrast desat → fade, 0.15 s) with a red screen-blend vignette.

## Easter egg — THE PROPHET

- **Trigger:** stand at the TV while it is switched **ON** and chain **LIGHT, LIGHT, HEAVY, LIGHT, JUMP** (desktop or mobile buttons, within ~6 s). The living room blows up in a ~3 s cutscene (flash, fireballs, smoke, debris, screen shake) and every player in the lobby is sent to a boss arena.
- **Boss stage (`part_18_boss.js`):** a 48 m basalt plateau with lava cracks, spires, braziers and a blood moon, at world `(260, 0, 0)` (the room's camera/ceiling limits are handed over to `__bossStage.cameraBounds()` while the fight is on). **THE PROPHET** is a ~7 m emu-like horror with a shaggy black feather coat (blue-grey tips), slim bare dark neck, small tapered head with a pale horn bill and glowing white eyes, long thin pale legs: 1200 HP and its own HUD bar, peck/stomp shockwaves, and telegraphed **explosions** — a pulsing warning ring (~2 s fuse, 2.3 m radius, enough time to sprint clear) followed by a compact nuke-style blast: fireball core, rising fiery cap/stem, rolling smoke skirt and ground shockwave. You respawn on the stage 2.5 s after going down. **Phase 2 (below 50% HP):** hotter eyes, faster timers (fuse ~1.6 s), double bomb barrages, the boss-music/voice loop continues, and two new toys appear: (1) **SKY BEAM** (up to 3 times): the Prophet leaps ~14 m up, fires a golden-white beam from its beak into the arena centre, and the impact expands into a low ground-hugging ring wave (~13 m/s, 1.3 m band) that rolls out to the whole arena and only damages you if your feet are on the floor when it crosses you — jump over it like jump rope (toast: `THE PROPHET CALLS THE SKY BEAM — JUMP THE RING!`); (2) the **HOLY BLADE** — a golden radiant greatsword (`WEAPONS.holy`, 160–170 dmg per hit to the Prophet, excluded from normal random weapon pools) spawns at a glowing golden beacon at the arena centre and can be picked up by walking over it (re-dropped at the beacon if the carrier goes down). Kill the Prophet (finale explosions + toast) to return everyone to the room; the egg is re-triggerable.
- **Trigger / cutscene / audio (`part_19_easter.js`):** wraps `triggerAttack` / `doJump` to detect the combo, wraps `handleExtraMsg` to route `t:'boss'` messages (`start`, `tele`, `atk`, `hp`, `dmg`, `end`) between peers, and broadcasts `start` so the whole lobby gets teleported.
- **Custom audio:** the boss tracks live in `cust_audio/` — `ostr_ost.mp3` (boss fight music, 2:07; loops continuously from the moment the fight starts and keeps playing through phase 2) and `ostr_voice.mp3` (the Prophet's voice line, 5.3 s; plays from fight start and repeats with a 4 s gap between lines until the fight ends) — the `music` and `roar` slots in `bossAudioCfg`. Any slot left empty (`explosion`, `intro`, `phase2`, `victory`, `defeat`) uses the built-in WebAudio synth fallback. Override at runtime with `window.__bossAudio.set({ music: 'cust_audio/ostr_ost.mp3', phase2: '…', explosion: '…' })`; inspect with `window.__bossAudio.cfg` / `.state()`, or `window.__bossAudio.stopVoiceLoop()` / `startVoiceLoop()`.
- **Debug / console:** `window.__bossEaster.trigger()` forces the cutscene, `window.__bossEaster.state()` reports combo progress/TV proximity, `window.__bossStage.state()` returns boss HP/phase/animation/specialLeft/holy, `window.__bossAudio.playMusic('music')` / `stopAll()`.

## Repository layout

```
photos/            reference photo downloads (not required at runtime)
textures/          rectified poster textures (morelife, nwts, tulsi)
src/
  template.html    HTML shell with /*__CSS__*/ /*__THREE__*/ /*__TEX__*/ /*__GAME__*/ slots
  style.css        all UI styling: title/overlay, drawer, HUD, compact mobile layout, emote wheel, safe areas
  part_01_core.js  renderer/tone mapping, helpers (mat/canvasTex/mesh builders), bedroom shell, lights, materials, mobile button HTML
  part_02_props.js bedroom furniture + P2 material kit, bed/boombox, cart, fan, fridge, posters, wardrobe, gym, doors/AC, desk, PC tower, chair
  part_02b_living.js living room + hallway + kitchen + dining set + TV wall + sofa, DOOR, portal bathroom + BATH_DOOR
  part_03_player.js player state, fixed-timestep movement, collision, prompts/aim targeting + doUse, mobile controls + USE button, smart camera lock, FPS guard, look/mouse, minimap, loop, test API
  part_04_post.js  IBL, post chain (SSAO/beauty/viewmodel/bloom/god rays/FXAA/final), quality levels 1-10, ULTRA+ showcase, renderFn
  part_05_char_net.js character rig (30 joints incl. pelvis) + unified pose evaluator/clips, local body + remote avatars, weapons in hand, PeerJS multiplayer, invite links, chat bubbles, proximity voice, lobby panel
  part_06_fight.js weapon defs/models, first-person view model + clips, attack timeline/telegraph/micro-hitstop, combos/crits, finisher cutscene flow, round manager, fight HUD
  part_07_extras.js character customizer modal, boombox modal/audio, health bottle, gesture state (poseAct/__act/__carryK/__sitK)
  part_08_optimize.js static mesh merging / draw-call reduction
  part_09_audio.js WebAudio SFX engine + procedural sounds
  part_10_features.js hit FX, impact frames, dog, XP/levels/rewards/buffs, bots (AIs + nav grid + personalities), progress HUD
  part_11_peta.js   PETA cutscene
  part_12_debug.js  debug overlay / F7 host tools
  part_13_hangout.js TV channels, lounge, energy drinks, light switch circuits + drawer switch buttons, mood multipliers
  part_14_props.js  dynamic prop system (fixed 120 Hz physics, toppling, grab/carry/throw, strikeSweep, MP sync)
  part_15_voice.js  voice wrapper + emote catalogue, radial emote wheel, chat presence
  part_16_screen.js live shared desk PC monitor (screen share) + PC focus
  part_17_settings.js settings modal (sens, FOV, volume, quality slider, vibration, smart lock, auto quality, ULTRA+), haptics helper, boot screen
vendor/three.min.js   three.js r147 UMD (inlined)
vendor/post/          r147 passes (CopyShader … UnrealBloomPass, SSAO) inlined in order
vendor/peerjs.min.js  PeerJS 1.5.4 (inlined)
server/               Cloudflare Worker + D1 backend (accounts, wallet, XP, casino RNG, shop, admin roles) — see server/README.md
build.py              bundles everything -> dist/room3d.html + dist/index.html
dist/                 built deliverable (do not edit by hand)
```

## Accounts backend (optional cloud saves)

The game works offline with browser-local guest data, but real accounts, saved money/levels, verified gambling payouts and admin roles need the Cloudflare Worker in `server/`. Deploy it (steps in `server/README.md`), put its URL in `server/api_base.txt` (or pass `?api=URL`, or set the `ROOM_API_BASE` env var), then rebuild with `python build.py`. Without a configured URL the admin menu stays disabled and accounts fall back to localStorage.

## Rebuild & test

```bash
cd room-game
python build.py            # writes dist/room3d.html + dist/index.html
# optional: serve locally instead of file://
python -m http.server 8765 --bind 127.0.0.1
```

Debug URL parameters: `?nolock=1` (no pointer lock; keyboard works), `?overlay=0` (skip start screen), `?hideui=1`, `?debug=1` (FPS + draw calls), `?pose=x,z,yaw,pitch`, `?nopost=1`, `?low=1` / `?high=1`, `?mobile=1`, `?room=CODE`, `?hint=1` (keep the key hint up), `?nolandscape=1` (skip forced landscape on mobile).

Console APIs (partial): `__room` (setPose, getPose, pump, frame, frameHooks, setRed/setLamp, toggleLockOn, fpsGuardState, …), `__post` (`on, quality, composer, bloom, final, ssao, god, fxaa, rebuildIBL(), setQuality()`), `__qlevel` (`level, auto, cap, set(n), estimate()`), `__ultra` (`on, fallback, supported, probe(), set(bool), impact()`, `state()`), `__pose` (`poseCharacter, POSE_CLIPS, POSE_JOINTS, POSE_EASE`), `__fight` (`attack, roll, applyHit, attackSpec, hostStartCountdown, state(), vm`), `__mp` (`host, join, leave, state, remotes, MP, sendNow`), `__props` (`list, FAN, grab, drop, throwHeld, tryUse, strikeSweep, toppleFan, reset, state()`), `__bots` (`add, clear, state, NAV, navFindPath, PERSONAS`), `__dog`, `__lvl`, `__bath`, `__living`, `__mood`, `__hangout`, `__emoteWheel`, `__settings`, `__screen`, `__fx`.

## Live build (GitHub Pages)

- Live link: **https://pxti.github.io/room3d-fight/** — Pages serves the built single-file game from the orphan `gh-pages` branch (root = `dist/` contents). The `master` branch holds the source; after committing changes, rebuild with `python build.py` and force-push `dist/` to `gh-pages` to publish.
- Multiplayer/voice use the free public PeerJS broker for signalling only; game traffic is peer-to-peer. The host's tab is the room hub and must stay open.

## Known simplifications

- Everything is built from procedural primitives (boxes, rounded boxes, lathes/cylinders, spheres, displaced planes) — no sculpted meshes or textures from photogrammetry; proportions were estimated from the reference photos.
- ULTRA+ is a showcase approximation (multi-bounce cube-capture GI + staging effects), not real hardware ray tracing; it auto-falls back on unsupported or slow devices.
- PeerJS's public signalling broker is free but best-effort; strict NATs may need a TURN server (not bundled).
- The boombox takes direct audio/video links; browser autoplay rules may require a tap before remote music is audible.
- Voice uses WebAudio with distance-based gain (no HRTF), needs HTTPS + mic permission.
