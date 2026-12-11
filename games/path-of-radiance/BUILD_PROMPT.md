# Build prompt: Path of Radiance

Copy everything below the line into the other AI.

---

You are a senior game developer and technical artist. Build me a complete, playable 3D action game that runs in a phone web browser, from the spec below. Deliver working code, all of it. Do not leave placeholders, TODOs or "add your logic here" stubs. If the answer gets long, split it into numbered parts and keep going until every file is complete.

## 1. The game in one paragraph

**Path of Radiance** is a mobile 3D musou-style action game set in an ancient Chinese fantasy world. I play as myself: I build a hero with my own photo as the face, then cut through armies of hundreds of soldiers with sword slashes, spins, dashes and blasts of light. Every enemy I defeat bursts into light that streams into my body. When my light meter fills, I sit down to meditate, read a line of wisdom, breathe with a guided rhythm, then survive a Trial of the Heavens (lightning, fire, water, wind) to break through to the next cultivation rank. Each rank multiplies my power, so the fights get bigger and more spectacular. The music is classical Chinese instruments that turn into rock when the battle gets intense. Friends on their own phones can join my party and fight a battalion together, with a combined super move.

The feeling I want: the beauty and warmth of a classic console adventure game, the scale of a game where one hero scatters a hundred soldiers per swing, and the calm of a meditation app in between fights.

## 2. Hard constraints

1. **Runs on one phone, in the browser.** Portrait and landscape. Touch controls first, keyboard as a bonus for desktop testing.
2. **No build step.** Plain HTML, CSS and JavaScript files I can host as static files. Load libraries from public CDNs (Three.js is a good choice). No server of my own, no paid services, no API keys.
3. **Original game.** Original characters, names, art and music. Inspired by the genre only.
4. **Assets:** use only free CC0 or permissively licensed assets (for example Poly Haven textures, a free rigged humanoid from the Three.js examples), generated in code, or both. Tell me exactly where each asset comes from and how to download it.
5. **Performance:** target 30+ fps on a mid-range phone with 100+ enemies on screen. Include Low, Medium and High graphics settings, default to Medium on phones, and drop a level automatically if the frame rate stays below about 26 fps.
6. **Saves** in localStorage: rank, light, score, best score, missions completed, meditation journal, avatar look, graphics level.

## 3. File structure

Split the code into modules so each piece stays readable, for example:

- `index.html`: all screens, HUD, styles
- `js/gfx.js`: renderer, asset loading with a progress bar, shadows, post-processing, quality levels
- `js/audio.js`: procedural music and sound effects
- `js/avatar.js` and `js/hero.js`: character creation and animation
- `js/world.js`: terrain, regions, sky, weather, vegetation, buildings, presents
- `js/combat.js`: enemies, bosses, hit detection, particles and effects
- `js/net.js`: friends, parties, co-op sync
- `js/main.js`: game loop, input, camera, combos, cultivation, meditation, missions, menus

## 4. Screens and flow

1. **Loading screen** with a calligraphy glyph (光), the title and a progress bar.
2. **Title screen** over a slowly orbiting shot of the world: buttons "Enter the world", "Create your hero", "Friends and co-op". A one-line hint: "Sound on for the music. Left thumb moves, right thumb looks and fights."
3. **Hero creator** (first time Enter is pressed, or from the menu). The camera frames the hero in the world while I edit:
   - Name
   - Face: upload a photo, crop it to a circle and use it as the hero's face. "Clear" goes back to a painted face.
   - Skin tone (6 swatches)
   - Hair style: topknot, flowing, short, wild, high tail, shaved
   - Hair color (7 swatches)
   - Outfit: Azure robe, Crimson warrior, Shadow wanderer, Jade sage, White lotus, Golden emperor. Each has its own robe, trim, sash and trouser colors, plus extras like shoulder armor, a cloak or wide sleeves.
   - Weapon: straight sword (jian), broadsword (dao), twin blades, glaive
   - Aura color (6 swatches), used for all my light effects
4. **The world** with the HUD.
5. **Menu**: mission list, Meditate, Friends, Edit hero, Music on/off, Graphics Low/Medium/High.
6. **Dialogue box** for story scenes: speaker name, line, and one or more reply buttons.
7. **Super move overlay**, **meditation card** and **trial overlay** (described below).

## 5. Controls (touch)

- **Floating joystick**: touch anywhere on the lower left of the screen and the stick appears under the thumb.
- **Look**: drag anywhere else to orbit the camera.
- **Four action buttons** on the right, sized for thumbs: **Slash** (largest), **Spin**, **Light Blast**, **Dash**. Spin, Blast and Dash show a circular cooldown sweep.
- **Camera buttons**, top right: **Eyes** (first person, hide my body) and **Shoulder** (over the shoulder, the default).
- **Menu** button.
- **Keyboard**: WASD move, arrows turn the camera, J slash, K blast, L spin, Space dash, V toggles camera.
- **Input buffer**: if I press a button while an attack is still playing, queue up to 3 presses and fire them in order. Fast thumbs should never lose inputs.
- **Soft aim**: attacks turn me toward the nearest enemy in front of me within about 7.5 m.

## 6. Combat

### Basic moves
| Move | Effect | Cooldown |
|---|---|---|
| Slash | 3-hit string (forehand, backhand, overhead finisher) when pressed within 0.75 s. Cone in front, radius about 3.3 m. Finisher hits harder and knocks back further. | none |
| Spin | 360 degree hit around me, radius about 4.6 m, hits twice | 1.1 s |
| Light Blast | Glowing projectile in my aura color that flies forward and pierces through enemies | 1.4 s |
| Dash | Burst forward a few meters, short invincibility, knocks aside anyone in the path | 0.9 s |

Attack reach grows by about 14% per rank. Damage multiplies by the rank multiplier.

### Combos (discovered by playing, shown as a small input trail on screen)
- **Dash, Light Blast, Slash** = **Radiant Dragon Descent** (the super move, section 7)
- **Slash, Slash, Spin** = **Lotus Whirlwind**: huge spinning shockwave, radius about 9 m
- **Dash, Spin** = **Comet Spiral**: I drill forward in a spinning line, hitting 4 times

### Facing and timing
Every enemy and boss has a front and a back.
- **Shadow Strike**: hitting an enemy from behind does 3x damage and +3 points.
- **Mirror Counter**: hitting an enemy while it is winding up an attack (it flashes red and raises its weapon) does a huge counter, stuns bosses, releases a golden shockwave and gives +5 points.
- Bosses **block** hits from the front (only 12% damage) unless they are winding up or stunned.
- A ring under the targeted enemy shows the opening: gold means "counter now", violet means "their back is exposed".

### Scoring
- Each defeated enemy: **2 points** plus **1 combo**.
- Every 10 combo: +5 bonus. When the combo ends after 10 or more, add the combo count as bonus points.
- Presents: +10 points. Boss defeat: +60.
- Show the combo counter big and gold in the center when it is 2 or more.

### Defeated enemies burst into light
On death, enemies fly from the knockback, then explode into a flash and a burst of particles. Part of the particles **home in on me** and absorb into my body, making my aura flare. This is how I gain light for my cultivation meter.

### Enemy behavior (a horde of up to about 420 at once)
- States: guard (idle, looks around), chase, windup (0.75 s telegraph), strike, recover, fly (knocked into the air).
- At most about 7 attack me at once. The rest circle and wait, like a crowd in a musou game.
- After striking, some enemies turn away for a moment, which opens their back for a Shadow Strike.
- Enemy types: soldier, thug, demon, frost warrior, officer (more HP, bigger, gold armor). Spawn level scales HP and damage.
- Draw enemies with GPU instancing so hundreds stay fast. Each soldier needs: lamellar armor torso and skirt, shoulder guards, helmet with spike and colored plume, glowing eyes, a cape, spear with a steel tip and red tassel, and separate arms and legs that swing when they march, raise the spear on windup and thrust on the strike.

### Player health
- HP scales with rank. Short invincibility after a dash. Health slowly regenerates when no enemy is active.
- If I fall: "The light carries you back to the shrine", respawn at the start, mission fails.

## 7. Super move: combo, timing, then my voice

When I complete Dash, Light Blast, Slash (and the super is off its 10 s cooldown):

1. **Time slows almost to a stop.** A gong sounds and the music ducks.
2. **Timing stage:** a ring shrinks toward a target circle three times. I tap STRIKE when they line up. Each beat is judged Perfect (2), Good (1) or Missed (0), for a score out of 6.
3. **Voice stage:** a battle cry appears, picked at random from: "Heaven, lend me your light!", "Radiant dragon, descend!", "For my family, shine!", "Light of a thousand suns!". If the browser supports speech recognition, I hold a mic button and shout it. Matching at least one key word gives a 1.5x power bonus. Without a mic there is an "I shouted it" button (smaller bonus), and it auto-fires after 9 seconds.
4. **Release:** white flash, a pillar of light, four expanding shockwave rings and a spiral of dragon particles rising into the sky. Damage hits everything within a radius of about 20 m + 4 m per rank, scaled by timing and voice. Show "N foes swept away".
5. **Twin Dragon Ascension:** if a friend in my party fired their super within the last 5 seconds, mine doubles in power and range.

## 8. Cultivation ranks

| Rank | Light needed | Power multiplier |
|---|---|---|
| Mortal Body | 40 | x1 |
| Qi Condensation | 120 | x2.2 |
| Foundation Establishment | 300 | x5 |
| Golden Core | 700 | x11 |
| Nascent Soul | 1500 | x25 |
| Spirit Severing | 3000 | x55 |
| Void Tribulation | 6000 | x120 |
| Immortal Ascension | max | x260 |

Each rank also grows my aura, attack reach, health and the brightness of my weapon glow. The HUD shows rank, multiplier, vitality bar and light meter. When the light meter is full it pulses and a **Meditate** button appears (only when no enemies are within 35 m).

## 9. Meditation and the Trial of the Heavens

Required to rank up. Three steps:

1. **Stillness.** My hero sits cross-legged and the camera slowly circles. A card shows one passage of wisdom at random. Use these:
   - The river keeps moving around the stone, and in time the stone takes the shape of the river.
   - Strength that protects is lighter to carry than strength that proves.
   - Breathe in what is here. Breathe out what you are still holding from before.
   - A calm heart sees the opening a racing heart walks past.
   - Every enemy who falls before you was someone's light. Take it with gratitude and use it well.
   - The mountain is climbed one step at a time, and every step is already the path.
   - When you defend the people you love, your feet find ground that does not move.
   - Stillness is where power settles into the bones. Without it, power spills.
   - Anger is a fire you borrow. Return it before it burns the house you meant to protect.
   - Growth is becoming more fully yourself, one honest breath at a time.

   Below it, a text box: "Your reflection (kept on this device)". Saved reflections go into a journal in localStorage.
2. **Breathe.** Four guided breaths: press and hold a large circle to breathe in for 4 counts (it grows), release to breathe out for 4 (it shrinks). Soft in and out sounds. Score how close each breath is to 4 seconds; that calm score gives a small bonus in the trial. Each breath restores health.
3. **Trial of the Heavens.** The sky goes dark and violet, lightning strikes around me. Glyphs appear on screen: 雷 lightning, 火 fire, 水 water, 風 wind, each with a ring closing in. Tap each before its ring closes. The red 魔 heart demon must be left alone; tapping it counts as a miss. A miss calls a lightning strike, a screen flash and camera shake. Number of glyphs: 8 + 2 per rank. Window gets shorter at higher ranks. Pass at 70% or better.
   - Pass: "Breakthrough", the new rank name, a big rank-up effect (pillars of light, five shockwave rings, a new rank sound).
   - Fail: "The foundation trembles", light is kept, try again later.

If I meditate without a full meter, it is just rest: breathing restores health fully.

## 10. Story missions (from the menu)

1. **The Iron Fang Raid** (Willow Village, at night). A warlord and his warriors raid my family's village. Named villagers (my mother, a child named Mei) cower and flee from soldiers. Three waves of soldiers, some of them sent after the villagers. Then **Warlord Gao** arrives as a boss: he taunts me in dialogue, has a boss health bar, guards from the front, winds up big attacks I can counter, and can be struck from behind. Villager health is shown in the mission panel. Victory dialogue with my family afterward.
2. **The Market Insult.** In the market square a rival publicly insults my loved ones. I get dialogue choices for how to answer, then a duel with him and his thugs.
3. **Storm mission** on the Thunder Plains and **Frost mission** in the peaks, each with its own enemy type and boss.
4. **Battalion (co-op)**: my party fights a battalion of 150+ soldiers and officers together.

Mission panel in the HUD shows the objective, wave number and foes remaining. Missions are completed once and saved.

Free roam: outside missions, roaming warbands spawn near me based on the region, so there is always something to fight.

## 11. The world

One open map about 1.1 km square, with five regions that blend into each other. As I walk between them the sky, sun, fog, weather, light color and music mood all crossfade smoothly based on my distance to each region center.

| Region | Look and weather |
|---|---|
| Bamboo Valley (start) | Clear spring morning, tall bamboo groves, a pagoda, a red gate, a stone lotus shrine at the spawn point |
| Willow Village | Lantern night with fireflies: houses with curved upturned roofs, market stalls with awnings and fruit, a stone well, dozens of glowing red paper lanterns |
| Frostfang Peaks | Snowfall at dawn, mountains, snowy pines, a purple gate, a tall pagoda |
| Thunder Plains | Storm: heavy rain, lightning bolts that strike the ground with thunder, a ring of standing stones |
| Blossom Shore | Sunset over the sea, cherry blossom trees, falling petals |

Also:
- Winding dirt roads connecting the regions.
- A lake and sea with reflective, gently moving water.
- Distant misty mountain ranges on the horizon for scale.
- Day and night by region: stars and a moon at night, sun disk by day, drifting clouds.
- **70 presents** scattered around (3 near the start), wrapped boxes with gold ribbons that glow, bob and spin. Opening one gives a random gift: Qi pearl (light), Spirit peach (full health), Thunder charm (super ready now) or Jade coin pouch (+50 points). Presents respawn after 90 seconds.
- Collision with buildings, and the world edge keeps me inside the map.

## 12. Graphics: aim for as realistic as a phone browser can render

This is the part I care about most. Push the visuals:
- **Physically based materials** everywhere, ACES filmic tone mapping, sRGB output.
- **Photo textures (CC0)** with normal maps: forest grass, dirt path, mossy rock, snow, beach sand, tree bark, grey roof tiles, plastered wall, dark wood planks, a fabric weave for clothing, and water normals.
- **Terrain splatting**: blend grass, rock (on steep slopes), snow (in the peaks), sand (by the shore) and dirt (roads and village) per vertex, with normal maps.
- **Sky** shader with gradient, sun disk and glow, moon, twinkling stars and animated clouds. Use it as the environment map so armor and water reflect the sky.
- **Real-time sun shadows** that follow the player, soft edges.
- **Post-processing**: bloom (lanterns, light attacks, weapon glow), a color grade per region (tint, saturation, gentle contrast curve, vignette, subtle film grain), anti-aliasing. Screen flash for lightning and supers.
- **Vegetation**: wind-animated grass tufts with small flowers around the player; bamboo with jointed culms and leaf sprays; layered pines, snow-dusted in the north; bent-trunk broadleaf and cherry trees with leaf-card canopies; rocks. Use instancing and split the world into chunks with distance culling.
- **Architecture**: curved hip roofs with upswept corners, red lacquered pillars, lit windows, gates with gold plaques, multi-story pagodas.
- **Weather particles**: rain streaks, snowflakes, blossom petals, fireflies, lightning bolts.
- **Hero**: a real rigged human model with skeletal animation (idle, walk, run blended by speed), clothing colors and trim painted onto the body, cloth panels, belt, collar, shoulder armor, cloak, hair, the face (photo or painted), weapon in a closed fist. Attack poses applied on top of the animation for every move (forehand, backhand, overhead, spin, blast, dash, super, meditation sitting cross-legged, windup, taunt, cower). Hit flash when damaged.
- **Weapon trail**: a glowing ribbon in my aura color following the blade during slashes and spins.
- **Aura**: glow around me and a ring at my feet that pulses when my light meter is full; a point light in my aura color that brightens when I attack.
- **Camera**: over-the-shoulder by default, pulling back as the battle grows; a big dramatic pull-back during the super; screen shake on heavy hits; first person "Eyes" mode.

At the end, tell me honestly how close this gets to a commercial console game and what would need hand-made models or motion capture to go further.

## 13. Music and sound (all generated in code with the Web Audio API)

- **Calm layer** (exploring): guzheng-style plucked strings (Karplus-Strong) on a D minor pentatonic scale, dizi flute and erhu-style bowed lead melodies, a soft drone.
- **Battle layer**: taiko drums join.
- **Intense layer** (bosses, big hordes, supers): rock enters with distorted electric guitar power chords, kick, snare, hi-hat and bass, while the Chinese instruments keep the melody.
- Tempo around 76 calm, 120 battle, 140 intense. Chord loop D, Bb, C, A. Smooth crossfades between layers.
- Weather sounds: rain and wind noise that follow the region. Thunder after each lightning strike.
- Sound effects: slash, spin, dash, blast, boom, hit, kill, special, pickup, tick, good, miss, gong, super, thunder, hurt, rank up, breath in, breath out.
- Music on/off in the menu. Audio starts on the first tap (mobile autoplay rules).

## 14. Friends and co-op

- **Friends screen**: my profile name, a list of saved friends, a way to search or add a friend by name or code, remove a friend, see who is online.
- **Party**: create a party to get a short code to share, or join a friend's party by entering their code.
- **In a party**: see friends in my world as their own customized heroes, with name tags and health, moving, attacking and casting supers in real time (send position, facing, movement, current action, combo step, health, rank, kills, about 10 times per second, and smooth it on the receiving end).
- Kills sync so an enemy defeated on one phone dies on all phones.
- **Twin Dragon** combined super (section 7).
- **Battalion** co-op mission started by any party member.
- Use a free realtime option that needs no server of my own (for example WebRTC with a free public signaling service, or a free tier realtime backend). Explain the setup step by step and what happens if it is offline: the game must still work fully solo.

## 15. HUD layout

- Top left: rank and multiplier, vitality bar, light meter with text ("Light 12 / 40", "Ready to break through", "Ascended").
- Top center: score.
- Top right: region name and weather line, camera buttons, menu.
- Center: combo counter, toasts for named moves ("Shadow Strike", "Lotus Whirlwind", "+3 points, struck from behind"), boss name and health bar.
- Left side: mission panel.
- Bottom: joystick left, four action buttons right, input trail of recent moves.
- Name tags above villagers, bosses and friends.
- Layout must work in portrait and landscape on small phones without overlapping.

Style: dark ink navy panels with soft blur, jade (#46e0b8), gold (#f5cc63) and red (#e5483a) accents, an elegant serif for titles, Chinese calligraphy for glyphs, a clean sans for body text.

## 16. First-time tips

On the first visit, after entering the world, show two toasts a few seconds apart: "Dash, Light, Slash: this combo calls the dragon" and "Presents hold gifts: find them all over the world".

## 17. Done means

Before you finish, check your own work against this list and fix anything that fails:
1. Loads with a progress bar and reaches the title screen with no console errors.
2. Creator works, photo upload shows on the hero's face, choices persist after reload.
3. I can walk through all five regions and see the sky, weather and lighting change.
4. 120 enemies spawned around me stay playable; slash, spin, blast and dash all hit and knock enemies into the air.
5. Dash, Blast, Slash opens the timing and voice stages and the super clears the area.
6. Shadow Strike and Mirror Counter both trigger and show their toasts.
7. The village raid runs through all waves, the boss, and the victory dialogue.
8. With a full light meter, meditation, breathing and the trial lead to a rank up that is saved.
9. Graphics Low, Medium and High all work; Low is clearly lighter.
10. Two phones in the same party see each other move and fight.

Give me the full code for every file, the asset download list, and short instructions to run it locally and to host it for free.
