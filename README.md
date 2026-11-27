# Call Break BD

Offline bilingual (English / বাংলা) scorekeeper for real-life Call Break card games — the 4-player trick-taking game played across Bangladesh. Enter each player's bid ("call") and tricks won per round; the app scores, totals, and crowns the winner over a standard 5-round game, and keeps a history of finished games with all-time stats.

## Features

- **4-player setup** — rename players (names must be different, max 20 characters), colour-coded throughout.
- **Round entry with validation** — bids 1–8, tricks 0–13, and tricks must add up to exactly 13; bad input is rejected with a plain-language error and nothing is saved.
- **Standard Call Break scoring** — meet your bid to score it plus 0.1 per extra trick (bid 3, win 5 → 3.2); miss your bid to lose it (bid 3, win 2 → −3.0). Scores are stored as integer tenths, so 0.1s never drift.
- **Edit / delete rounds** — fix a mis-entered round; totals and the leaderboard recompute instantly.
- **Live leaderboard** — running totals ranked after every round, ties share a rank.
- **Game finish** — after 5 rounds the winner (or shared winners on a tie) is declared; save the game to history or start a new one (two-click confirm, names kept).
- **History & stats** — finished games with date, per-player totals and winner; all-time games / wins / best total per player; delete any game.
- **Rules reference** — the standard rules as played in Bangladesh, in English and Bengali, including the spades-are-trump and spades-must-be-broken notes (agree house rules before round 1).
- **Data tools** — strict JSON export / import (wrong app, version, or tampered scores rejected), typed-DELETE erase-all.
- **Bilingual UI** — full English/বাংলা toggle, persisted, with Bengali digits in Bengali mode.
- **Fully offline** — no account, no network requests; everything in localStorage on the device.

## Stack

Vanilla HTML + CSS + JavaScript. No build step, no dependencies, no framework. Pure functions in `js/logic.js` are unit-tested with Node; the UI is smoke-tested in headless Chrome over CDP.

## Prerequisites

Any modern browser. For tests: Node.js 18+ and the Playwright-cached `headless_shell` binary used by `tests/smoke.mjs` (path is inside the script; adjust `CHROME` if yours differs).

## Install & run

```sh
# open directly — no server needed
open index.html
# or serve locally
python3 -m http.server 8000
# then visit http://localhost:8000/
```

## Development commands

```sh
node tests/test.js          # 63 Node unit tests
node tests/smoke.mjs 1280   # 57 headless-Chrome checks @ 1280px
node tests/smoke.mjs 390    # 57 headless-Chrome checks @ 390px
python3 escape.py           # escape non-ASCII in shipped sources to pure ASCII (one-time, before push)
python3 prepare-push.py     # build ASCII-safe push payloads under /tmp/bpb-push (does not push)
```

## Environment

None. No keys, no backend, no environment variables.

## Testing

- `tests/test.js`: 63/63 pass — scoring (exact-bid, over-bid, under-bid, edge bids 1 and 8), round validation (bad bid, bad tricks, wrong sum, wrong count), totals, leaderboard ordering and tied ranks, winners incl. ties, player-name validation, game build/validation incl. tampered scores and totals, stats, strict export/import round-trip and rejections, erase gate.
- `tests/smoke.mjs`: 57/57 pass at 1280px and 57/57 at 390px — page load, defaults, sum-12 and bid-0 rejections, a full 5-round game played in the UI (round scores [21,30,30,-50] after edit, game totals [174,0,54,-159], winner Player 1 at 17.4), round edit, save-to-history, stats, rules tab, two-click new game, duplicate-name rejection, rename, EN↔বাংলা toggle with Bengali digits, export/import/erase gates, no horizontal overflow, 0 console errors, 0 failed requests. Screenshots: `tests/smoke-1280.png`, `tests/smoke-390.png` (hand-verified, clean at both widths).

## Deployment

Static site — copy the project to any static host, or enable GitHub Pages (main branch, root) on the repo.

## Limitations

- One device only: games live in that browser's localStorage; there is no sync or account.
- The app trusts the players to enter bids and tricks honestly — it validates the arithmetic, not the cards.
- Spades-led house rules vary by group; the rules page notes the common "spades must be broken first" convention and tells players to agree before round 1.
- Scores display to one decimal place by design (the game's standard scoring unit is 0.1).

## Status

Factory run #463 (15:00 slot, 2026-11-27). Built, tested (63/63 unit + 57/57 smoke @1280 + 57/57 @390), pushed to a public GitHub repo; GitHub Pages enabled (main branch, root).
