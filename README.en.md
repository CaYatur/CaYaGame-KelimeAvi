# Word Hunt (Kelime Avı)

[Türkçe](README.md) · **English** · Player guide: [ABOUT.en.md](ABOUT.en.md) · [ABOUT.tr.md](ABOUT.tr.md)

![Word Hunt](assets/cover.webp)

A word search game for [game.cayadev.com](https://game.cayadev.com). Drag across the letter grid to find hidden words, in Turkish or English, each with its own dictionary. Plain static files: no build step and no dependencies.

## Features

- **16 theme packs, 128 levels.** Each pack has 8 levels: the grid grows from 8×8 to 14×14 and the word list from 6 to 13. Early levels hide words only right and down, middle levels add diagonals, the last levels use every direction including backwards. Stars unlock new packs.
- **Daily puzzle.** A seed made from the date and language gives everyone the same grid. Solving on consecutive days grows your streak, and the result can be copied to the clipboard.
- **Time attack.** 120 seconds; each word adds 4 seconds, clearing a grid adds 10 seconds, 200 points and a fresh grid.
- **Multiplayer race.** 2 to 8 players on the same grid; whoever finds a word first takes it. The host picks the theme, grid size, duration and grid language. Invite link, live scoreboard, quick reactions, late join and host hand-over.
- **Scoring.** Points per letter, a bonus for 8+ letters, +20% backwards, +10% diagonal; words found within 7 seconds of each other grow a combo multiplier up to 3×. Time and no-hint bonuses at the end of a level, 1 to 3 stars.
- **Bonus words.** A word that isn't on the list but is in that language's dictionary and readable in the grid gives bonus points and coins.
- **Hint, shuffle, rotate.** A hint costs 20 coins: the first lights up the word's first letter, the second shows its position. Shuffle refreshes only the filler letters (words stay put). Rotate turns the grid 90°.
- **18 achievements and 4 leaderboards** (time attack, total words, daily streak, total stars).
- **Turkish letter rules.** The grid and words use each language's own uppercase rules (i → İ, ı → I). Filler letters follow the language's letter frequencies, with more "decoy" letters from the hidden words as levels get harder. Grids where a hidden word can be read twice are thrown away and regenerated.
- **Look and feel.** The CaYaDev visual language: flat near-black surface, the 14 degree cut and a single red main action. A letter board solves itself in the menu; found words get flat coloured ribbons. All icons and the cover are original.
- **Sound.** Every effect is synthesized with WebAudio (no audio files): rising notes while selecting, an arpeggio when a word is found, brighter as the combo grows.
- **Accessibility.** Touch (drag or tap-tap), mouse and keyboard (arrow keys, Space, Esc; H hint, S shuffle, R rotate, P pause). `prefers-reduced-motion` plus a manual "Reduce motion" switch, high contrast and a left-handed layout.

## Files

| Path | Contents |
| --- | --- |
| `index.html` | Page and icons (SVG sprite) |
| `js/core.js` | Pure game logic: seeded random, letter rules, grid generation, selection, scoring, levels. Same file in the browser and in Node |
| `js/board.js` | Grid rendering (letters + SVG capsules) and input (pointer, keyboard) |
| `js/game.js` | UI, modes, saving, achievements, scores |
| `js/multi.js` | Multiplayer race (CaYaGame SDK rooms) |
| `js/audio.js`, `js/fx.js` | WebAudio sounds, canvas effects |
| `js/boot.js`, `vendor/cayagame.js` | Loads the bundled SDK copy when opened outside the site |
| `words/tr.json`, `words/en.json` | Dictionaries (theme packs) |
| `locales/tr.json`, `locales/en.json` | UI text |
| `cayagame.json` | game.cayadev.com manifest |
| `docs/` | Game page description (tr, en) |
| `assets/` | Icon, cover, default avatar, typeface |
| `test/` | Tests (`harness.js`: a browserless fake DOM) |
| `tools/` | Local server, image generator |

## Running locally

```bash
npm start            # or: node tools/serve.js 8080
```

Open `http://127.0.0.1:8080`. Don't open the file directly (`file://`): dictionaries are loaded with `fetch`. Add `?lang=en` to the address to try another language.

Outside the site the SDK switches to standalone mode: the player is a guest and saves, scores and achievements stay in the browser. **Multiplayer works between two tabs of the same browser**: open the game in two tabs and choose "Race your friends" → "Quick match" in both.

## Adding it to game.cayadev.com

Admin panel → **Add game** → `https://github.com/CaYatur/CaYaGame-KelimeAvi` → **Check** → **Import** → **Try** → **Publish**. On the site the SDK comes from the site itself (`/sdk/v1/cayagame.js`); the bundled copy is only used outside the site.

## How multiplayer works

It uses the SDK's host-authoritative rooms. Every device generates the grid from the same seed, so only the seed and the selected cells travel over the network:

1. When the host starts a race it writes the `round` state: seed, language, pack, size, word count, duration.
2. When a player selects a word, the cells are sent to the host (`{ t: 'claim', r, cells }`).
3. The host checks the line and the word; first come, first served. It writes the `found` and `scores` states and every screen updates. If the word was already taken, the sender gets `taken`.
4. The host writes the remaining time (`clock`) once a second. When time runs out or every word is taken, `end` is written.
5. If the host leaves, the SDK hands hosting to the next player, who continues from the last known time.

## Tests

```bash
npm test
```

Node 22 or newer is enough; nothing is installed. The tests:

- `core.test.js`: grid generation for every language, pack and level (each word readable exactly once, directions match the difficulty), selection lines, judging, rotation, shuffling, scoring, stars, streaks.
- `content.test.js`: dictionaries (alphabet, duplicates, enough short words), identical translation keys and working formats in both languages, every key used in the code exists, achievements and leaderboards match `cayagame.json`, image sizes. If the GameCaYaDev-System repo sits in a sibling folder (or `GAMECAYADEV_DIR` points to it), `cayagame.json` is run through the site's own validator.
- `play.test.js` and `multi.test.js`: all of the game's scripts run in a small fake DOM; levels, hints, shuffle, rotate, keyboard, the daily puzzle, time attack, language switching and a real multiplayer race between two pages (claiming words, the "taken" warning, end of race, host hand-over) are exercised end to end.

The icon, cover and the living scene in the menu use the same drawing helper (`js/iso.js`, `js/scene.js`).

## Dictionaries

`words/tr.json` and `words/en.json` were compiled by hand for this game: common everyday words, more than 550 per language across 16 theme packs. They are not copied from another dictionary and are distributed under the same license as the game (MIT). Words are lowercase and use only that language's alphabet (no spaces, hyphens or circumflexes). When you add words or packs, `npm test` checks the rules; a pack's name goes in the `pack.<id>` key of `locales/*.json` and its icon in the `i-<icon>` symbol in `index.html`.

## License

[MIT](LICENSE) © 2026 Çağan Turgut (CaYaDev).

The Geist typeface (`assets/fonts/`) is by Vercel and is distributed under the [SIL Open Font License 1.1](assets/fonts/OFL-Geist.txt).
