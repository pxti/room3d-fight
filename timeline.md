# Change Timeline

Plain-language log of changes. Newest entries at the top.

## 2026-12-18 — The Lucky Room: accounts, casino, shop, coal mine

- **Money and accounts.** You now have a wallet. You start as a guest; press U (or open the room menu) to create an account with a username and password. Accounts, money and shop items are saved in this browser only (local storage). The wallet shows at the top right, and the guest wallet merges into the account when you sign in.
- **Earn money from every activity.** XP from fights, petting and all other actions now gives coins. Landed hits give coins. Round wins give a bonus.
- **Pantry door opens the Lucky Room.** The closed pantry door next to the sink now says E — ENTER THE LUCKY ROOM. You need an account to enter. Inside is a purple neon casino with slot machines, a roulette table, a blackjack table and a plinko board, plus an exit door back to the room.
- **Four gambling games with big win effects.** Slots (3 reels, up to 50x), roulette (red, black, green, odd, even), blackjack (deal, hit, stand, double) and plinko (13 buckets, up to 13x). Wins show coin bursts, screen flashes, shake, big banners, and synthesized sound effects. Jackpots get the biggest effects.
- **Jazzy's shop.** Jazzy stands on two legs behind a counter with a fake moustache. He sells 4 cosmetics (top hat, gold chain, shades, gold knuckles) and 5 power upgrades (Iron Fists damage, Thick Skin max HP, Quick Feet speed, Midas Luck casino payout bonus, Easy Money activity coin bonus).
- **Coal mine bailout.** If your money drops to 10% or less of your best balance and you lost money in the last 10 minutes, you get an offer: work 2 minutes in the coal mine. Digging fills the timer; when the shift ends you get back 30% of what you lost in the last 10 minutes.
- Files: new `src/part_28_casino_core.js`, `src/part_29_casino_room.js`, `src/part_30_casino_games.js`, `src/part_31_coal_mine.js`; `build.py` stages.

## 2026-12-18 — Menu / UI rework

- **New start / pause menu.** The plain ENTER overlay is now a full menu: big "THE ROOM" title, one clear PLAY button, four quick buttons (Settings, Customize, Progress, Quality) and a 3-column controls guide with key chips. On touch devices the guide is replaced by a short touch controls note. After you have played once, the menu shows PAUSED and the button says RESUME.
- **Normal loads now show the menu first.** Before, the loader jumped straight into the room. Only test links (autoplay=1, overlay=0, nolock=1) still skip the menu.
- **Room menu panel cleaned up.** The left panel is now split into numbered sections: 1 PLAY TOGETHER (name, Host, Join, code, status), 2 INVITE A FRIEND (link, Copy), 3 LOOK & PLAY (Customize, Quality, fullscreen) and chat/voice below. The handle now says ROOM MENU with a TAB key chip, and is hidden while the start menu is open. New in-game hint chips: Esc pause, Tab room menu, O options.
- Files: `src/part_01_core.js` (menu markup), `src/style.css` (menu and panel styles), `src/part_05_char_net.js` (panel sections), new `src/part_27_ui.js` (button wiring and label sync), `src/template.html` (keep the menu on normal loads), `build.py`.

## 2026-12-18 — Graphics & animation polish pass

- **Better boss field.** The Jazzy stage now has a graded blue sky dome, a glowing sun, a ring of trees, rolling hills, drifting clouds, swaying grass tufts, glowing fireflies, mowed lawn stripes and a soft ground shadow under the giant dog. The giant dog also breathes, bobs his head, wags his tail and digs his front paws during attacks. His eyes pulse. Explosions now throw planks and bone chunks, leave fire trails behind flying projectiles, and show a growing orange warning ring on the ground before impact.
- **Living first-person arms.** The hands and weapon now lag a little behind fast look turns and catch up, so they feel heavier and less stiff.
- **Footstep dust.** New `src/part_26_polish.js`: small dust puffs at each footstep while walking or sprinting, a ring of dust on hard landings and a dust trail on dodge rolls. The dust colour follows the floor type.
- **Stronger hits.** Heavy hits now show a shockwave ring and hot sparks outside ULTRA+ mode too.
- **Post-processing tune.** Slightly stronger bloom and ambient occlusion for more depth (same quality levels and no new passes).
- Files: `src/part_25_jazzy.js`, `src/part_06_fight.js`, `src/part_04_post.js`, `src/part_10_features.js`, new `src/part_26_polish.js`, `build.py`.

## 2026-12-18 — Heavy right punch shortened

- **Heavy punch no longer shows the cut-off right arm.** The heavy punch still turned the right arm and the whole view too far, so the cropped arm end came into view. I reduced the right-hand forward reach and swing of the heavy punch, cut its view tilt, and added hard limits on the right fist angles and view tilt. The light punch was left as is. The reason: the arm should stay behind the screen edge.

## 2026-12-18 — Secret boss: Jazzy the Irish Setter

- **New secret boss fight against Jazzy the dog.** If you hit Jazzy for the 5th time within 2 minutes of the first hit, he says "I guess I'm taking matters into my own hands" and pulls you into a grass-field stage. There he is about 10 times bigger, has glowing eyes and long sharp teeth, 10 phases shown and 99999 HP, and he cannot be hurt. Every hit on him only makes sparks.
- **His attacks:** he spams giant bones and doghouses that fly at you and explode like nukes (shock rings, flash, screen shake, damage and knockback). He also fires a huge white laser beam from his mouth. A red guide line and a growing glow warn you first, then the beam fires along that fixed line. It does not follow you, so you can step aside. If it hits you, you die and black ash blows away in the white light.
- **He wins in about 15-25 seconds** because of the attack spam. When he wins he says "good boy lmao". There is no respawn in his dimension: you are sent back to the room with full HP. For the rest of the page load you cannot hit Jazzy at all, and a small badge plus a toast say you are scared of him.
- Files: new `src/part_25_jazzy.js` (stage, boss model, attacks, cutscenes, HUD, `window.__jazzyBoss` test API), `src/part_11_peta.js` (every hit on Jazzy is counted before the PETA cooldown/trigger), `src/part_06_fight.js` (first-person hands hidden in Jazzy cutscenes), `build.py` (new part added).

## 2026-12-18 — Right punch reach shortened

- **Right cross and heavy punch no longer show the cut-off arm.** The right hand still moved and turned too far forward, which brought the cropped arm end into view. I reduced the right punch forward reach and swing, and lowered the right-hand forward limit. The left punch was left as is because it looked good. The reason: the right arm should stay hidden behind the camera edge like the left one.

## 2026-12-18 — Better fists

- **Fists rebuilt to look like real closed fists.** The old fist cover was a ball with thin finger sausages. Now it has a wider palm and back of the hand, a clear knuckle ridge, four separate fingers with knuckles and folded tips, a fuller thumb with a nail hint, a darker shaded skin tone for creases and a thicker sleeve cuff. The skin is slightly rougher so it does not look shiny. The reason: bare-hand punches are the base combat look and should read clearly in first person.

## 2026-12-18 — Lower bloom in the D4N1GX stage

- **Bloom lowered for the fight.** The stage bloom is now capped at 0.34 strength with a higher threshold (0.86) and a smaller radius (0.52). I also reduced the extra saturation and contrast a little. The reason: bright screens, beams and particles washed out and hurt visibility.

## 2026-12-18 — First-person punch reach fix

- **Punch hands no longer show the cut-off arm end.** The left jab, right cross and heavy punch moved the hands too far forward, so the back end of the cropped arm came into view. I shortened the forward travel of all three punches and added a hard limit on how far the hands and the whole view model can move forward. The reason: the view model should never show a floating cut-off sleeve.

## 2026-12-18 — D4N1GX-48 big battle pass

- **Revolver grip fixed.** The gun in first person looked wrong: it was too big and the hand hid the grip and body. I made it smaller, moved it out of the fist, and rolled it so the grip, cylinder and barrel are visible. The reason: the player should clearly see the weapon they are aiming.
- **Revolver now uses bullets.** Shots no longer use energy. Each cylinder holds 6 bullets, bullets are unlimited, and the gun reloads itself in 1 second when empty. I added a small dip-and-roll animation while reloading and a "RELOAD" label in the HUD. The reason: the revolver should feel like a real revolver.
- **Better muzzle flash.** Firing now shows a bright layered star flash, hot core, side jets, a smoke puff, stronger light and a brighter tracer. The reason: the old shot looked weak.
- **Boss HP raised to 2300.** Phase thresholds were scaled with it: phase 2 starts at 1150, phase 3 at 460, and the sword appears at 230. The reason: the fight was too short.
- **Phase 3 boss is slower.** He now chases at 1.85 / 1.72 speed. The reason: kiting him was too hard before.
- **Phase 1 tracking laser is a real threat.** The red beam now moves faster than the player's sprint and aims ahead of the player's movement, and the beam is a bit wider. The reason: it was too easy to outrun.
- **Phase 1 laser blasters fire three times.** In about 3 seconds, each blaster fires, slides to a new lane, fires again, slides, and fires a third time. Every volley keeps at least one lane close to the player, with a safe gap always open. The reason: one shot each was too easy to dodge.
- **New phase 2 attack: giant arm punch.** A huge robotic fist hovers over the target, then slams down. It cannot be blocked or dodged, deals a fixed 10 damage, and throws the player to the edge of the arena. The reason: phase 2 needed more pressure and a fun hazard.
- **Phase 3 sword has crazy effects.** Every swing now sends golden slash bursts, light pillars, spinning aura sparks, light flashes and a screen pulse. Picking up the sword has its own big golden burst. The reason: the final blade should feel powerful.
- **Reveal cutscene is longer and deeper.** It now runs about 11 seconds with letterbox bars and captions. It shows the arm drop, a light brown-out and flicker, a close-up on the monitor booting, a red eye lock on the player, and a summon gate before the fight starts. The reason: the old intro was short and plain.
- **Victory cutscene is longer and bigger.** After the final blow, the pocket dimension breaks apart for about 10 seconds: chain explosions, flying debris, crack glows on the walls, faster binary rain, a pulling-back rolling camera, screen flashes and captions, then a final white collapse. The reason: the ending should feel like a real victory.
- **Boss orbits the arena during the fight.** The monitor arm now keeps circling the map center at changing radius and height instead of weaving around one spot. The reason: he should be harder to shoot.
- **First-person hand and weapon hidden in cutscenes.** The view model now disappears during all D4N1GX cutscenes. The reason: cutscenes should look cinematic and not show floating hands.
- **Checked in the preview:** revolver look (screenshots), 6-shot reload loop, 3-wave laser timing, arm punch damage and edge knock, cutscene length and clean return to the room, and the hidden hand in the reveal cutscene. Not viewed frame by frame: the arm punch model, sword effects and final collapse visuals.

## Earlier work (summary)

- D4N1GX-48 boss added to the spare-room PS4: phases, summons, printer soldiers, rage chase, holy sword, tracking laser, angled laser lanes, arena stage and HUD.
- Persistent username and XP levels saved in localStorage; bot fights give reduced XP.
- Pause overlay made half transparent; left first-person hand now shows only for left punches or blocking.
- Removed unused texture files from the repo and pushed everything to GitHub.
