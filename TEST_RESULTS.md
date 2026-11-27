# TEST RESULTS — Call Break BD (factory run #463, 15:00 slot, 2026-11-27)

## Unit tests (Node, no deps)
Command: `node tests/test.js`
Result: **63 passed, 0 failed.**

Coverage: formatScore incl. Bengali digits and negatives; scoreRound exact/over/under bids
and edge bids 1 and 8; validateRound (bad bid 0/9/2.5, bad tricks -1/14, sums 12/14,
wrong count); roundScores; gameTotals incl. empty; leaderboard order and tied ranks
(1,1,3,3); winners incl. ties; validatePlayers (empty, spaces-only, duplicate
case-insensitive, >20 chars, 20 chars ok, wrong count); buildGame/validateGame
(totals and winners consistent; tampered score, tampered total, 4-round game, bad
date all rejected); stats (games/wins/best); export/import round-trip and
rejections (not-json, wrong-app, wrong-version, bad-players, bad-history);
erase gate (DELETE only).

## Headless-Chrome smoke tests (raw CDP, headless_shell, file://)
Command: `node tests/smoke.mjs 1280` and `node tests/smoke.mjs 390`
Result: **57/57 passed at 1280px, 57/57 passed at 390px.**
0 console errors, 0 failed requests, 0 http(s) requests, no horizontal overflow
at either width.

Hand-verified flows in the UI:
- Defaults: Player 1–4, "Round 1 of 5", 4 bid + 4 tricks inputs, empty state.
- Rejections: tricks summing to 12 rejected ("add up to 13"); bid 0 rejected
  ("1 to 8"); neither round saved.
- Round 1 (bids 2,3,3,5 / tricks 3,3,3,4): scores [21,30,30,-50]; leaderboard
  3.0 / -5.0; leader Player 2/3 tie.
- Edit round 1 (Player 1 bid 2 → 3): scores [30,30,30,-50]; back to Save mode.
- Rounds 2–5 played; game totals [174,0,54,-159]; winner Player 1 (17.4);
  round form hidden after round 5.
- Save to history: 1 game, stats table 4 players, best total 17.4 shown.
- Rules tab: 6 rules, mentions trump.
- New game: first click arms ("discarded" confirm), round kept; second click
  clears rounds, history kept.
- Rename: duplicate "Player 1" rejected; rename to "Karim" saved.
- Language: BN toggle shows Bengali tagline, "রাউন্ড ১" heading, "খেলা" tab;
  back to EN, language persisted.
- Data: export contains "call-break-bd"; wrong-app import rejected, history
  kept; wrong erase word keeps history; DELETE erases history and resets
  players to defaults.

## Repairs
- 1 test-side only (smoke getStore() defaulted when localStorage was empty
  before any save; and the DELETE-players check now reads the DOM inputs
  instead of storage, since erase removes the key). 0 app bugs.

## Screenshots
- tests/smoke-1280.png — read by eye, clean (Data tab with export JSON).
- tests/smoke-390.png — read by eye, clean, no overflow.
