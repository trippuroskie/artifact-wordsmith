# Wordsmith

A crossword tile word game that runs as a Claude artifact. Place lettered tiles on a 15×15 board with bonus squares, build words, and score points.

![Wordsmith](thumb.jpg)

## Features

- **Play Claude** at three levels (casual, balanced, ruthless). Claude picks its move from the engine's candidates and chats about the game. Without Claude available, it falls back to a local opponent.
- **Online games** with up to 4 friends, joined with a 4-letter code.
- **Pass and play** on one device.
- **Daily board**: one rack, one shot, with streaks, a leaderboard and Wordle-style share text.
- **Six table themes**: walnut, midnight, marble, matcha, seaside, diner.
- **iOS-style interface**: tab bar, bottom sheets, alerts and banners.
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
| `js/online.js` | Identity, cloud stats, access checks, leaderboards and online multiplayer |
| `js/app.js` | Navigation, home, game state, board, Claude opponent, moves, daily board, input and start-up |
| `words.txt` | 170,303 words. Uppercase lines are the "common" tier that Claude and the daily board use. |
| `thumb.jpg` | 1200×630 link-preview image |
| `tests/` | Engine tests (Node) and a browser smoke test (Playwright) |
| `LICENSE` | MIT License for the game code |
| `licenses/` | License notices for the word list sources |

The scripts are plain `<script>` tags that share one global scope, with no modules and no build step. Load order matters: `engine`, `core`, `fx`, `online`, then `app`, which starts the game.

## Running locally

```sh
python3 -m http.server 8765
# open http://localhost:8765/index.html
```

Locally there's no `window.claude`, so Claude falls back to the built-in opponent and online play and leaderboards are off. Those need the claude.ai artifact runtime.

## Tests

```sh
node tests/engine.test.js   # dictionary, move generation, scoring, daily board (no dependencies)
node tests/smoke.test.js    # plays the game in Chromium with a simulated claude.ai runtime
```

The smoke test needs Playwright with Chromium (`npm i -D playwright && npx playwright install chromium`). It checks:

- Playing a word celebrates it, and Claude answers.
- Two bad words lose the turn.
- Bonus-square popups explain each square.
- Claude's messages don't move the board, and the history opens.
- Online create, join and sync work, and old games are cleaned up.
- Rude names are refused, and rude leaderboard names show as "Player".
- Visitors without save access get a clear message.
- The game works with no claude.ai runtime.

## Updating the artifact

Upload `index.html`, `css/`, `js/`, `words.txt` and `thumb.jpg` with their folder paths kept.

## Artifact capabilities

The page declares these artifact capabilities:

- `db`: shared data. Rules:
  - `players`: everyone can read; only the owner can write.
  - `players/{self}`: each person (interact level) writes their own profile and stats.
  - Game rooms live at `games/{CODE}` under the default rules.
- `user`: the player's id, and whether they can save shared data.
- `sample`: asks Claude to choose a move and write a line of chat.
- `ui`: the page draws its own header.

Visitors who can't save shared data still get Claude, the daily board and pass and play. Their stats stay on their device.

## Word list

`words.txt` combines:

- **ENABLE** (Enhanced North American Benchmark Lexicon), which is in the public domain.
- **SCOWL** (Spell Checker Oriented Word Lists) by Kevin Atkinson, sizes 55 and below. Levels 50 and below mark the common tier. See [`licenses/SCOWL-Copyright.txt`](licenses/SCOWL-Copyright.txt) for its copyright and permission notice, which must stay with copies of the list.
- A handful of everyday additions: ew, ok, qi, za, ki, oi, po, te.

Profanity and slurs were removed from the common tier with the help of the `naughty-words` list (CC BY 4.0). No part of that list is included here.

## License

The game code (`index.html`) and `thumb.jpg` are under the [MIT License](LICENSE).

`words.txt` keeps the terms of its sources: ENABLE is public domain, and SCOWL's notice is in [`licenses/SCOWL-Copyright.txt`](licenses/SCOWL-Copyright.txt). The SCOWL terms are also permissive, but they require keeping that notice with any copy of the list.
