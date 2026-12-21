# Wordsmith

[![Play Wordsmith](https://img.shields.io/badge/Play-Wordsmith-d97757?style=for-the-badge)](https://claude.ai/artifact/BJBsyyFQaKvAwcy8yfMa6K)

A crossword tile word game that runs as a Claude artifact. Place lettered tiles on a 15×15 board with bonus squares, build words, and score points.

[![Wordsmith](thumb.jpg)](https://claude.ai/artifact/BJBsyyFQaKvAwcy8yfMa6K)

## Features

- **Play Claude** at three levels (casual, balanced, ruthless). Claude picks its move from the engine's candidates and chats about the game. Without Claude available, it falls back to a local opponent.
- **Pass and play** for 2 to 4 players on one device, with each player's tiles hidden until they tap.
- **Daily board**: one rack, one shot, with streaks and Wordle-style share text.
- **Six table themes**: walnut, midnight, marble, matcha, seaside, diner.
- **iOS-style interface**: tab bar, bottom sheets, alerts and banners.
- **Tap to place**: tap a square, or a letter already on the board, set the direction with the arrow button (it guesses from the letters nearby), then tap your tiles in order. You can still drag them or type.
- **Zoom on a phone**: on a touch screen, the first tap on the board zooms it in until the squares are 44px, centred on that square. The board scrolls under your finger, keeps the next square in view as your tiles go down, and zooms back out when the turn ends. The small map in the corner shows where you are; tap it to see the whole board. Boards whose squares are already big enough, such as on an iPad, don't zoom.
- **Words are checked only when you press Play.** Two bad words in a turn and you lose that turn.
- **Score celebrations** that grow with the score: Nice, Great!, Excellent!, and Spectacular! or Bingo!
- Tap a bonus square to see what it does. Tap Claude's message for the chat history.

## Files

| File | What it is |
|---|---|
| `index.html` | Page markup. It loads the CSS and scripts below. |
| `css/app.css` | Styles: system colors, the six table scenes, iOS controls, board, tiles, sheets and effects |
| `js/engine.js` | Rules, scoring, dictionary and move generation. It runs on the page, inside the background worker that finds Claude's moves, and in Node for tests. |
| `js/core.js` | Shared helpers, dates, worker and dictionary loading, themes, sheets/alerts/banners, settings |
| `js/fx.js` | Tile sounds, chimes, haptics, confetti, fireworks and score celebrations |
| `js/stats.js` | The player's name, stats, daily results and streak |
| `js/save.js` | Saves progress to the player's Claude account when they may save there, with the browser as a local copy |
| `js/app.js` | Navigation, home, game state, board, Claude opponent, moves, daily board, input and start-up |
| `words.txt` | 170,303 words. Uppercase lines are the "common" tier that Claude and the daily board use. |
| `thumb.jpg` | 1200×630 link-preview image |
| `tests/` | Engine tests (Node) and a browser smoke test (Playwright) |
| `LICENSE` | MIT License for the game code |
| `licenses/` | License notices for the word list sources |

The scripts are plain `<script>` tags that share one global scope, with no modules and no build step. Load order matters: `engine`, `core`, `fx`, `stats`, then `app`, which starts the game.

## Running locally

```sh
python3 -m http.server 8765
# open http://localhost:8765/index.html
```

Locally there's no `window.claude`, so Claude falls back to the built-in opponent. Everything else works the same.

## Tests

```sh
node tests/engine.test.js   # dictionary, move generation, scoring, daily board (no dependencies)
node tests/smoke.test.js    # plays the game in Chromium with a simulated claude.ai runtime
```

The smoke test needs Playwright with Chromium (`npm i -D playwright && npx playwright install chromium`). It checks:

- Playing a word celebrates it, and Claude answers.
- Tapping a square and then tiles places them in order, Across or Down.
- On a touch screen the board zooms in to 44px squares, places nothing on the zooming tap, follows the tiles, and zooms out after the move. A mouse doesn't zoom it.
- A word can start from a letter already on the board.
- Two bad words lose the turn.
- Bonus-square popups explain each square.
- Claude's messages don't move the board, and the history opens.
- The tiles-left counter shows only the number.
- Pass and play hides each player's tiles until they tap.
- There are no online games or leaderboards, and progress is saved only in the player's private area.
- Progress saved to the account comes back in a fresh browser.
- A player who may not save to the account keeps progress in the browser.
- With browser storage blocked, the game still works and says it cannot save.
- Walnut is the default theme, even in dark mode.
- The daily board locks in, saves, and builds the share text.
- The game works with no claude.ai runtime.

## Updating the artifact

Upload `index.html`, `css/`, `js/`, `words.txt` and `thumb.jpg` with their folder paths kept.

## Artifact capabilities

The page declares these artifact capabilities:

- `sample`: asks Claude to choose a move and write a line of chat.
- `ui`: the page draws its own header.
- `db` and `user`: save each player's stats, streak, settings and game in progress to their own `data/users/<id>/` area, which nobody else can read, not even the artifact's owner. Nothing is shared between players.

Saving to the account works for signed-in players who may save on the artifact: its owner, Editors and Contributors. Viewers, Commenters and visitors on a public link can't save there, so their progress stays in the browser, which claude.ai may block or clear. The Profile tab says where progress is being saved.

## Word list

`words.txt` combines:

- **ENABLE** (Enhanced North American Benchmark Lexicon), which is in the public domain.
- **SCOWL** (Spell Checker Oriented Word Lists) by Kevin Atkinson, sizes 55 and below. Levels 50 and below mark the common tier. See [`licenses/SCOWL-Copyright.txt`](licenses/SCOWL-Copyright.txt) for its copyright and permission notice, which must stay with copies of the list.
- A handful of everyday additions: ew, ok, qi, za, ki, oi, po, te.

Profanity and slurs were removed from the common tier with the help of the `naughty-words` list (CC BY 4.0). No part of that list is included here.

## License

The game code (`index.html`) and `thumb.jpg` are under the [MIT License](LICENSE).

`words.txt` keeps the terms of its sources: ENABLE is public domain, and SCOWL's notice is in [`licenses/SCOWL-Copyright.txt`](licenses/SCOWL-Copyright.txt). The SCOWL terms are also permissive, but they require keeping that notice with any copy of the list.
