// Call Break BD \u2014 Node unit tests for js/logic.js.
// Run: node tests/test.js   (exits non-zero on any failure)
'use strict';
const L = require('../js/logic.js');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? ' :: ' + extra : '')); }
}
function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

// --- formatScore ---
check('formatScore 21 -> 2.1', L.formatScore(21, 'en') === '2.1');
check('formatScore -30 -> -3.0', L.formatScore(-30, 'en') === '-3.0');
check('formatScore 0 -> 0.0', L.formatScore(0, 'en') === '0.0');
check('formatScore 35 bn -> \u09e9.\u09eb', L.formatScore(35, 'bn') === '\u09e9.\u09eb');
check('formatScore -20 bn -> -\u09e8.\u09e6', L.formatScore(-20, 'bn') === '-\u09e8.\u09e6');
check('bnDigits 2026', L.bnDigits('2026') === '\u09e8\u09e6\u09e8\u09ec');

// --- scoreRound ---
check('score bid 3 win 5 -> 32 tenths', L.scoreRound(3, 5) === 32);
check('score bid 3 win 3 -> 30 tenths', L.scoreRound(3, 3) === 30);
check('score bid 3 win 2 -> -30 tenths', L.scoreRound(3, 2) === -30);
check('score bid 8 win 13 -> 85 tenths', L.scoreRound(8, 13) === 85);
check('score bid 1 win 0 -> -10 tenths', L.scoreRound(1, 0) === -10);
check('score bid 8 win 8 -> 80 tenths', L.scoreRound(8, 8) === 80);

// --- validateRound ---
const good = [
  { bid: 2, tricks: 3 }, { bid: 3, tricks: 3 },
  { bid: 3, tricks: 3 }, { bid: 5, tricks: 4 }
];
check('validateRound good -> null', L.validateRound(good) === null);
check('validateRound bid 0 -> bad-bid',
  L.validateRound([{ bid: 0, tricks: 3 }, { bid: 3, tricks: 3 }, { bid: 3, tricks: 3 }, { bid: 5, tricks: 4 }]) === 'bad-bid');
check('validateRound bid 9 -> bad-bid',
  L.validateRound([{ bid: 9, tricks: 3 }, { bid: 3, tricks: 3 }, { bid: 3, tricks: 3 }, { bid: 5, tricks: 1 }]) === 'bad-bid');
check('validateRound bid 2.5 -> bad-bid',
  L.validateRound([{ bid: 2.5, tricks: 3 }, { bid: 3, tricks: 3 }, { bid: 3, tricks: 3 }, { bid: 5, tricks: 4 }]) === 'bad-bid');
check('validateRound tricks 14 -> bad-tricks',
  L.validateRound([{ bid: 2, tricks: 14 }, { bid: 3, tricks: 3 }, { bid: 3, tricks: 3 }, { bid: 5, tricks: -4 }]) === 'bad-tricks');
check('validateRound tricks -1 -> bad-tricks',
  L.validateRound([{ bid: 2, tricks: 3 }, { bid: 3, tricks: 3 }, { bid: 3, tricks: 3 }, { bid: 5, tricks: -1 }]) === 'bad-tricks');
check('validateRound sum 12 -> bad-sum',
  L.validateRound([{ bid: 2, tricks: 3 }, { bid: 3, tricks: 3 }, { bid: 3, tricks: 3 }, { bid: 5, tricks: 3 }]) === 'bad-sum');
check('validateRound sum 14 -> bad-sum',
  L.validateRound([{ bid: 2, tricks: 4 }, { bid: 3, tricks: 3 }, { bid: 3, tricks: 3 }, { bid: 5, tricks: 4 }]) === 'bad-sum');
check('validateRound 3 players -> bad-count',
  L.validateRound(good.slice(0, 3)) === 'bad-count');
check('validateRound null entries -> bad-count', L.validateRound(null) === 'bad-count');

// --- roundScores / gameTotals ---
check('roundScores good -> [21,30,30,-50]',
  eq(L.roundScores(good), [21, 30, 30, -50]));
const rounds = [
  { entries: good, scores: L.roundScores(good) },
  { entries: [{ bid: 4, tricks: 4 }, { bid: 2, tricks: 2 }, { bid: 1, tricks: 5 }, { bid: 6, tricks: 2 }],
    scores: L.roundScores([{ bid: 4, tricks: 4 }, { bid: 2, tricks: 2 }, { bid: 1, tricks: 5 }, { bid: 6, tricks: 2 }]) }
];
check('roundScores r2 -> [40,20,14,-60]',
  eq(rounds[1].scores, [40, 20, 14, -60]));
check('gameTotals 2 rounds -> [61,50,44,-110]',
  eq(L.gameTotals(rounds), [61, 50, 44, -110]));
check('gameTotals empty -> zeros', eq(L.gameTotals([]), [0, 0, 0, 0]));

// --- leaderboard / winners ---
const lb = L.leaderboard(['A', 'B', 'C', 'D'], [61, 50, 44, -110]);
check('leaderboard order A,B,C,D', lb.map(function (r) { return r.name; }).join(',') === 'A,B,C,D');
check('leaderboard ranks 1,2,3,4', lb.map(function (r) { return r.rank; }).join(',') === '1,2,3,4');
const lbTie = L.leaderboard(['A', 'B', 'C', 'D'], [50, 50, 30, 30]);
check('leaderboard ties share rank 1,1,3,3',
  lbTie.map(function (r) { return r.rank; }).join(',') === '1,1,3,3');
check('winners single -> [0]', eq(L.winners([61, 50, 44, -110]), [0]));
check('winners tie -> [0,1]', eq(L.winners([50, 50, 30, 30]), [0, 1]));
check('winners all tie -> [0,1,2,3]', eq(L.winners([0, 0, 0, 0]), [0, 1, 2, 3]));

// --- validatePlayers ---
check('validatePlayers good -> null', L.validatePlayers(['A', 'B', 'C', 'D']) === null);
check('validatePlayers empty -> empty-name', L.validatePlayers(['A', '', 'C', 'D']) === 'empty-name');
check('validatePlayers spaces-only -> empty-name', L.validatePlayers(['A', '   ', 'C', 'D']) === 'empty-name');
check('validatePlayers dup -> duplicate-name', L.validatePlayers(['A', 'a', 'C', 'D']) === 'duplicate-name');
check('validatePlayers too long -> name-too-long',
  L.validatePlayers(['A', 'B', 'C', '123456789012345678901']) === 'name-too-long');
check('validatePlayers 20 chars ok -> null',
  L.validatePlayers(['A', 'B', 'C', '12345678901234567890']) === null);
check('validatePlayers 3 names -> bad-count', L.validatePlayers(['A', 'B', 'C']) === 'bad-count');

// --- buildGame / validateGame ---
function fullGame() {
  const r = [];
  const bids = [[2, 3, 3, 5], [4, 2, 1, 6], [3, 3, 3, 4], [5, 2, 2, 4], [2, 4, 4, 3]];
  const tricks = [[3, 3, 3, 4], [4, 2, 5, 2], [5, 2, 3, 3], [6, 2, 2, 3], [3, 3, 3, 4]];
  for (let i = 0; i < 5; i++) {
    const entries = bids[i].map(function (b, j) { return { bid: b, tricks: tricks[i][j] }; });
    r.push({ entries: entries, scores: L.roundScores(entries) });
  }
  return L.buildGame(['Rahim', 'Karim', 'Sadia', 'Tanvir'], r, '2026-11-27T09:00:00.000Z');
}
const g = fullGame();
check('buildGame totals consistent', eq(g.totals, L.gameTotals(g.rounds)));
check('buildGame winners consistent', eq(g.winnerIndices, L.winners(g.totals)));
check('validateGame good -> null', L.validateGame(g) === null);
const gBadScore = JSON.parse(JSON.stringify(g)); gBadScore.rounds[0].scores[0] += 1;
check('validateGame tampered score -> bad-game', L.validateGame(gBadScore) !== null);
const gBadTotal = JSON.parse(JSON.stringify(g)); gBadTotal.totals[0] += 10;
check('validateGame tampered total -> bad-game', L.validateGame(gBadTotal) !== null);
const gShort = JSON.parse(JSON.stringify(g)); gShort.rounds.pop();
check('validateGame 4 rounds -> bad-game', L.validateGame(gShort) !== null);
check('validateGame null -> bad-game', L.validateGame(null) !== null);
check('validateGame bad date -> bad-game',
  L.validateGame(Object.assign({}, g, { date: 'not-a-date' })) !== null);

// --- stats ---
const g2 = fullGame(); g2.id = 'g2';
const st = L.stats([g, g2]);
check('stats games counted 2', st.Rahim.games === 2 && st.Karim.games === 2);
check('stats wins sum matches winner count',
  (st.Rahim.wins + st.Karim.wins + st.Sadia.wins + st.Tanvir.wins) === g.winnerIndices.length * 2);
check('stats best equals max total',
  st.Rahim.best === Math.max(g.totals[0], g2.totals[0]));
check('stats empty -> {}', eq(L.stats([]), {}));

// --- export / import ---
const exported = L.exportData({ players: ['A', 'B', 'C', 'D'], history: [g] });
const imp = L.importData(exported);
check('import round-trip ok', imp.ok === true);
check('import round-trip players', eq(imp.state.players, ['A', 'B', 'C', 'D']));
check('import round-trip history length 1', imp.state.history.length === 1);
check('import not-json -> not-json', L.importData('nope{').error === 'not-json');
check('import wrong app -> wrong-app',
  L.importData(JSON.stringify({ app: 'other', version: 1, players: ['A', 'B', 'C', 'D'], history: [] })).error === 'wrong-app');
check('import wrong version -> wrong-version',
  L.importData(JSON.stringify({ app: 'call-break-bd', version: 2, players: ['A', 'B', 'C', 'D'], history: [] })).error === 'wrong-version');
check('import dup players -> bad-players',
  L.importData(JSON.stringify({ app: 'call-break-bd', version: 1, players: ['A', 'A', 'C', 'D'], history: [] })).error === 'bad-players');
check('import bad history -> bad-history',
  L.importData(JSON.stringify({ app: 'call-break-bd', version: 1, players: ['A', 'B', 'C', 'D'], history: [gBadScore] })).error === 'bad-history');
check('import empty history ok',
  L.importData(JSON.stringify({ app: 'call-break-bd', version: 1, players: ['A', 'B', 'C', 'D'], history: [] })).ok === true);

// --- erase gate ---
check('eraseConfirmed DELETE -> true', L.eraseConfirmed('DELETE') === true);
check('eraseConfirmed delete -> false', L.eraseConfirmed('delete') === false);
check('eraseConfirmed empty -> false', L.eraseConfirmed('') === false);

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
