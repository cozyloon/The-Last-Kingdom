# The Last Kingdom

A Sri Lankan dark fantasy action RPG for desktop and mobile browsers, solo or in co-op for up to four players.

Built with Babylon.js, TypeScript and Vite. The world, textures and music are generated in code. Characters and sound effects are free CC0 (public-domain) packs, so the project has no paid or restrictively licensed assets.

## Run

```
npm install
npm run dev      # the game, at http://localhost:5173 (also served on your LAN)
npm run server   # the co-op relay, on port 2567 (only needed for co-op)
npm run build    # static site in dist/, deployable to any free static host
```

## Co-op

Every player can create a party, and every player can join one.

- **Create:** Co-op → give the party a name → **Create party**. It appears in everyone's party list (untick the box to keep it private and share the four-letter code instead).
- **Join:** Co-op → pick a party from the list and press **Join**, or type a code.

The creator's game owns the enemies, story and chapter; each player keeps their own hero, experience and loot. A party holds four players and ends when its creator leaves.

### Playing on one network

Run `npm run dev` and `npm run server` on one machine. Others open `http://<that-machine's-ip>:5173`.

### Playing online

The party server also serves the game, so one hosted Node process is all that is needed:

```
npm install
npm run build
npm start        # serves the game and the parties on $PORT (default 2567)
```

Put that on any Node host (Render, Railway, Fly.io, a VPS). Players open the host's address; the lobby connects to the same address by itself, and uses `wss://` when the page is `https://`.

## Chapters

| | Chapter | Era |
|---|---|---|
| I | Anuradhapura, the Fallen Kingdom | c. 140 BCE, reign of Dutugamunu |
| II | Sigiriya, the Fortress of Blood | 477–495 CE, reign of Kashyapa I |
| III | Polonnaruwa, the Empire of Kings | 1153–1186 CE, reign of Parakramabahu I |
| IV | Kandy, the Last Kingdom | 1594 CE, the hill kingdom defies Portugal at Danture |
| V | Galle, the Colonial Coast | 1640 CE, the Dutch take the fort from Portugal |
| VI | Lankapura, the Tale of Ravana | Legend: the Ramayana, told from Lanka's side |

Chapter VI is played as Ravana: board the Dandu Monara (Z) and fly to the forest stronghold of Panchavati, break its guard, carry Sita back to the Ashoka grove, then defend Lankapura against Hanuman, the Vanara host, Lakshmana and Rama. The last battle is played as Rama, with Hanuman fighting beside you.

Each chapter: slay ten of the dead, kill the elite, kill the boss, then step through the gate on the road.
Unlocked chapters can be revisited from the bag (I). The supernatural story is fiction set against these periods.

## Story, cutscenes, music and enemies

- **Cutscenes:** every objective opens with its own comic panels, drawn from the game at the place the objective sends you (`src/game/cuts.ts`, English and Sinhala). Skip with Esc.
- **Music:** the score is synthesised and changes with the scene: haven, open road, jungle, desert, dungeon, flight on the Dandu Monara, told story, battle, champion and boss each have their own instruments and tempo, in the chapter's own key and mode.
- **Enemies:** each kind fights in its own way (`Trait` in `src/game/data.ts`): some blink behind you, fade out of reach, block with a shield, heal on a hit, kite, snipe, fire salvos, lob stones, flank, strike and fall back, heal their fellows, or burst when they die. Leaps and large red warning pools belong to bosses and champions only; common enemies' small warnings are amber.
- **Custom GLSL shaders:** ground decals for attack warnings, objective markers and boss shockwaves (`src/game/decal.ts`); rippling, lit water, drifting ground mist that thickens with weather and place, and fire around bosses and champions that flares when they are enraged (`src/game/shaders.ts`).
- **Roads:** every chapter's road winds its own way between the Haven and the waystation (`src/game/road.ts`); the bridge, roadside scenery, the first clue and the opening fight follow it.
- **Chests:** up to nine treasure chests stand at random places on each visit to a map (T to open); three kinds of spot hold royal chests with better loot.
- **Idle enemies:** packs patrol, pace or drift around their posts until they notice you.
- **Opening:** a new game begins with a comic cutscene about the Seal and the Watch before Chapter I's own prologue.

## Story

One story runs through all five chapters; the full script is in [STORY.md](STORY.md). Each chapter is nine scenes: conversations with people of that age, clues to find and examine, fights, an elite and a boss. A comic-style cutscene opens every chapter, and another closes it by narrating the real history that leads into the next one; the panels are drawn from the game's own scenes with an ink and halftone filter. Enemies appear only when a scene calls for them: conversations and searches are peaceful, fights bring their own pack, and the whole map opens for hunting once the chapter's story is told. The bag (I) holds a Chronicle of the story so far.

The kings, wars and dates follow the chronicles; the Seal, the Watch and the people you talk to are invented.

## Language

English or Sinhala, chosen on the title screen. Interface text is in `src/game/i18n.ts` and the Sinhala story in `src/game/story.si.ts`. The Sinhala was machine-written and has not been reviewed by a native speaker.

## Skill tree

Each class has eight skills but only four slots on the bar (Q, E, R, F): learn a skill, then choose which slot it sits in, or swap it for another, from the tree. Each level gives one skill point (K opens the tree). Points learn the class's four skills, rank every skill up to 5 (more damage, shorter cooldown), and buy passives (life, damage, critical chance, prana, damage reduction, speed). Deeper tiers open as more points are spent. **Reset skills** refunds everything for free.

## The map

Every chapter is one long map with its own places, weather and enemies. The story starts in **the Haven**, a walled village in the south where the Keeper, the trader and the stable master stand and where nothing can attack you. From there **the King's Road** runs north through thick woods (stalkers and brutes prowl it), past **the Sunken Vault** (a walled dungeon west of the road, held by the Vault Warden, who drops an epic), over the one bridge across the river, through **the Drowned Marsh** (ghosts and bone shamans in the fog) to the waystation under the walls of **the Old City**, where the chapter's captain and boss wait. West of the road lie two wild lands: **the Whispering Jungle** around the vault (dense trees, endless rain, hunters and stalkers; tree tops in front of your hero are hidden so you never lose sight of them) and **the Dry Sands** beside the marsh (dunes, thorn scrub, half-buried pillars, dust on the wind, sand raiders and dune archers). Rain, fog, storms with lightning, drifting embers and dust change from place to place and from chapter to chapter. Packs appear ahead of you as you travel and are put away far behind you. Fall near the city and you rise at the waystation.

## Accounts and saved progress

Without an account, the hero and progress are kept in the browser they were played in. With one, they are kept on the server as well and follow the player to any device.

- On the main menu, type a username (3–20 letters, digits or `_`) and a password (8 or more characters), then **Register** or **Log in**.
- Registering keeps the hero already in the browser. Logging in loads the account's hero. Logging out saves first, then clears the hero from that browser.
- Progress is sent to the server a few seconds after each save and when the page is closed. **Start over** erases the account's progress too.
- The server needs `DATABASE_URL` (a Postgres address) in its environment or in a `.env` file beside `package.json`; it creates its three tables (`tlk_users`, `tlk_sessions`, `tlk_saves`) itself. Without it the game still runs, with browser saves only. Passwords are stored only as salted scrypt hashes.
- `.env` holds the database password: keep it off public repositories (it is in `.gitignore`), and serve the game over HTTPS when it goes online so passwords are not sent in the clear.

## Performance

The game watches its own frame rate. If a machine cannot hold about 50 frames a second it gives up effects one step at a time (ambient occlusion first, then render resolution, then glow) until it runs smoothly; this is decided afresh each time the game is opened. Phones and tablets start without the heavy effects and can lower resolution the same way. Scenery far from the camera is switched off, shadows are drawn only for what stands near the hero, and enemies nobody can see are not animated.

## Mounts and pets

In Chapter I the stable master in the Haven asks you to bring back his runaway horse from the standing stones east of the King's Road. Clear the dead around it, calm it (T), and the bay stallion and the village dog are yours. **Z** mounts and dismounts (a button on touch screens). Riding is much faster, and you fight from the saddle: attacks, skills and taking a hit do not dismount you. Your pet follows you and fetches gold and potions. The stable master sells faster horses and other pets (mongoose, leopard cub, elephant calf).

## Loot and the market

Items come in four rarities: common (white), rare (blue), epic (purple) and legendary (orange). They are tossed out of the fallen enemy, land with a ring and a beam of light in their colour, and carry a name plate. A boss drops a hoard with every rarity, a legendary included. Healing potions drop from enemies now and then.

The bag has a tab each for weapons, armor and amulets. Common gear fits anyone and rare gear fits when found; epic pieces need one more level and legendary pieces two, so they wait in the bag (marked red with the level) until the hero has grown into them.

A trader stands on the plaza of every town ($ on the map). Talk to them (T) to buy gear and potions and to sell what you do not need: right-click an item, or drag it between the stall and your bag.

## Bag and map

- **Bag (I):** a grid. Drag an item onto its equipment slot to wear it, onto another item to swap places, or onto the sell box. Right-click or double-tap equips. Hovering shows the item card with a comparison against what you wear.
- **Map:** the corner map is centred on the hero and only shows ground you have explored; far objectives sit on its rim. Tab (or tapping the corner map) opens the full map over the screen.

## Classes

Warrior, Ranger, Mystic and Giant Slayer, each with six skills. Pick a class, name and look under **Choose your hero**.

## Controls

| | Desktop | Mobile |
|---|---|---|
| Move | WASD / arrows | thumb stick (nipple.js): touch anywhere in the lower-left of the screen |
| Attack | hold left mouse (aims at cursor) | large button (auto-aim) |
| Skills | Q, E, R, F | round buttons |
| Talk, examine, next line | T or Enter (Esc closes) | tap the prompt or the text box |
| Dodge | Space | button |
| Potion / bag and chapters | H / I | buttons |
| Skill tree | K | Skills button |
| Mount / dismount | Z | 🐎 button |
| Map | Tab | tap the corner map |
| Game menu (resume, settings, controls, exit) | Esc | ☰ button |

## Layout

- `src/game/game.ts` – loop, player, skills, enemy AI, loot, quests, chapters, co-op sync, saving
- `src/game/world.ts` – the five chapter maps, lighting, procedural textures
- `src/game/story.ts` – the script: people, clues, scenes and narration for each chapter
- `src/game/models.ts` – loads the character models and maps their animations to game states; falls back to built-in figures if a model is missing
- `src/game/audio.ts` – synthesised music and ambience, recorded sound effects (synthesised fallback)
- `public/assets/` – character models and sound effects
- `src/game/data.ts` – items, classes, skills, enemies, chapters
- `src/game/net.ts`, `server/server.mjs` – co-op client and relay server
- `src/ui/hud.ts` – HUD, minimap, inventory, chapter list

## Asset credits

All packs are CC0 1.0 (public domain); the licence texts sit next to the files.

- Characters: **KayKit Adventurers** and **KayKit Skeletons** by Kay Lousberg (kaylousberg.com) – `public/assets/models`
- Enemy weapons and shields: from **KayKit Skeletons** – `public/assets/weapons`
- Walls, pillars, chests, barrels, crates and banners: **KayKit Dungeon Remastered** by Kay Lousberg – `public/assets/props`
- Trees, bushes and rocks: **KayKit Forest Nature Pack** (free tier) by Kay Lousberg – `public/assets/nature`
- Lankapura's palace, towers and town: **KayKit Medieval Hexagon Pack** by Kay Lousberg – `public/assets/medieval`

The touch thumb stick is [nipple.js](https://github.com/yoannmoinet/nipplejs) (MIT). On phones held upright the game shows a rotate-your-phone screen; on Android, pressing Play also goes full screen and holds landscape.
- Sound effects: **RPG Sound Pack** by artisticdude (opengameart.org) – `public/assets/sfx`

## Install as an app

- **Any phone (PWA):** open the game link, then "Add to Home Screen" (Safari: Share menu; Chrome: the three-dot menu). It opens full screen in landscape, and files it has loaded once are kept for offline play.
- **Android APK:** `npm run build`, `npx cap sync android`, then `gradlew assembleDebug` inside `android/` (JDK 17, Android SDK 34). The APK is written to `android/app/build/outputs/apk/debug/`. The game's files are inside the APK; login, cloud saves and co-op use the online server.
