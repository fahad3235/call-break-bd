// Call Break BD \u2014 DOM-free logic (unit-tested with Node).
// Pure functions only: scoring, round validation, totals, winners,
// player validation, stats, export/import, Bengali digits.
// Scoring (standard Call Break): a round has 13 tricks. If a player's
// tricks won >= their bid, they score bid + 0.1 per extra trick.
// If tricks won < bid, they score -bid. Scores are kept as integer
// tenths to avoid float error (e.g. 2.1 is stored as 21).
'use strict';
(function (root) {
  var L = {};
  var APP = 'call-break-bd';
  var BN_DIGITS = ['\u09e6', '\u09e7', '\u09e8', '\u09e9', '\u09ea', '\u09eb', '\u09ec', '\u09ed', '\u09ee', '\u09ef'];

  L.APP = APP;
  L.ROUNDS_PER_GAME = 5;
  L.TRICKS_PER_ROUND = 13;
  L.MIN_BID = 1;
  L.MAX_BID = 8;
  L.PLAYER_COUNT = 4;
  L.MAX_NAME_LEN = 20;

  L.bnDigits = function (v) {
    return String(v).replace(/[0-9]/g, function (d) { return BN_DIGITS[+d]; });
  };

  // Format an integer-tenths score with exactly one decimal.
  // lang 'bn' renders Bengali digits; '-' stays ASCII in both.
  L.formatScore = function (tenths, lang) {
    var sign = tenths < 0 ? '-' : '';
    var abs = Math.abs(tenths);
    var s = sign + Math.floor(abs / 10) + '.' + (abs % 10);
    return lang === 'bn' ? L.bnDigits(s) : s;
  };

  L.formatCount = function (n, lang) {
    return lang === 'bn' ? L.bnDigits(n) : String(n);
  };

  // Score one player's round in integer tenths.
  L.scoreRound = function (bid, tricks) {
    if (tricks >= bid) return bid * 10 + (tricks - bid);
    return -bid * 10;
  };

  // Score all four players of one round. entries = [{bid, tricks} x4].
  L.roundScores = function (entries) {
    return entries.map(function (e) { return L.scoreRound(e.bid, e.tricks); });
  };

  // Validate one round's entries. Returns null when valid, else an error key:
  // 'bad-bid' (not an integer 1-8), 'bad-tricks' (not an integer 0-13),
  // 'bad-sum' (tricks do not add up to 13).
  L.validateRound = function (entries) {
    if (!Array.isArray(entries) || entries.length !== L.PLAYER_COUNT) return 'bad-count';
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (!e || typeof e.bid !== 'number' || Math.floor(e.bid) !== e.bid ||
          e.bid < L.MIN_BID || e.bid > L.MAX_BID) return 'bad-bid';
      if (typeof e.tricks !== 'number' || Math.floor(e.tricks) !== e.tricks ||
          e.tricks < 0 || e.tricks > L.TRICKS_PER_ROUND) return 'bad-tricks';
    }
    var sum = 0;
    for (var j = 0; j < entries.length; j++) sum += entries[j].tricks;
    if (sum !== L.TRICKS_PER_ROUND) return 'bad-sum';
    return null;
  };

  // Running totals (integer tenths) across saved rounds.
  // rounds = [{ entries: [...], scores: [tenths x4] }, ...]
  L.gameTotals = function (rounds) {
    var totals = [0, 0, 0, 0];
    for (var r = 0; r < rounds.length; r++) {
      var sc = rounds[r].scores || L.roundScores(rounds[r].entries);
      for (var p = 0; p < L.PLAYER_COUNT; p++) totals[p] += sc[p];
    }
    return totals;
  };

  // Leaderboard: sorted desc by total. Returns [{index, name, total, rank}].
  // Tied players share a rank (1, 1, 3, 4 style).
  L.leaderboard = function (players, totals) {
    var rows = players.map(function (name, i) {
      return { index: i, name: name, total: totals[i] };
    });
    rows.sort(function (a, b) { return b.total - a.total; });
    var rank = 0;
    for (var i = 0; i < rows.length; i++) {
      if (i === 0 || rows[i].total !== rows[i - 1].total) rank = i + 1;
      rows[i].rank = rank;
    }
    return rows;
  };

  // Indices of the player(s) with the highest total (ties possible).
  L.winners = function (totals) {
    var max = Math.max.apply(null, totals);
    var out = [];
    for (var i = 0; i < totals.length; i++) if (totals[i] === max) out.push(i);
    return out;
  };

  // Validate 4 player names: non-empty after trim, <= 20 chars, all distinct
  // (case-insensitive). Returns null when valid, else an error key.
  L.validatePlayers = function (names) {
    if (!Array.isArray(names) || names.length !== L.PLAYER_COUNT) return 'bad-count';
    var seen = [];
    for (var i = 0; i < names.length; i++) {
      var n = (names[i] || '').trim();
      if (!n) return 'empty-name';
      if (n.length > L.MAX_NAME_LEN) return 'name-too-long';
      if (seen.indexOf(n.toLowerCase()) !== -1) return 'duplicate-name';
      seen.push(n.toLowerCase());
    }
    return null;
  };

  // ---- Game history ----
  // A finished game: { id, date (ISO), players: [4 names],
  //   rounds: [ { entries: [{bid,tricks} x4], scores: [tenths x4] } x5 ],
  //   totals: [tenths x4], winnerIndices: [i] }
  L.buildGame = function (players, rounds, dateIso) {
    var totals = L.gameTotals(rounds);
    return {
      id: 'g' + Date.now().toString(36),
      date: dateIso || new Date().toISOString(),
      players: players.slice(),
      rounds: rounds,
      totals: totals,
      winnerIndices: L.winners(totals)
    };
  };

  // Validate one saved game object (for import). Returns null or an error key.
  L.validateGame = function (g) {
    if (!g || typeof g !== 'object' || Array.isArray(g)) return 'bad-game';
    if (typeof g.id !== 'string' || !g.id) return 'bad-game';
    if (typeof g.date !== 'string' || isNaN(Date.parse(g.date))) return 'bad-game';
    if (L.validatePlayers(g.players) !== null) return 'bad-game';
    if (!Array.isArray(g.rounds) || g.rounds.length !== L.ROUNDS_PER_GAME) return 'bad-game';
    for (var r = 0; r < g.rounds.length; r++) {
      var rd = g.rounds[r];
      if (!rd || typeof rd !== 'object') return 'bad-game';
      if (L.validateRound(rd.entries) !== null) return 'bad-game';
      if (!Array.isArray(rd.scores) || rd.scores.length !== L.PLAYER_COUNT) return 'bad-game';
      for (var p = 0; p < L.PLAYER_COUNT; p++) {
        if (typeof rd.scores[p] !== 'number' || Math.floor(rd.scores[p]) !== rd.scores[p]) return 'bad-game';
        if (rd.scores[p] !== L.scoreRound(rd.entries[p].bid, rd.entries[p].tricks)) return 'bad-game';
      }
    }
    var totals = L.gameTotals(g.rounds);
    if (!Array.isArray(g.totals) || g.totals.length !== L.PLAYER_COUNT) return 'bad-game';
    for (var q = 0; q < L.PLAYER_COUNT; q++) if (g.totals[q] !== totals[q]) return 'bad-game';
    if (!Array.isArray(g.winnerIndices) || !g.winnerIndices.length) return 'bad-game';
    var w = L.winners(totals);
    if (g.winnerIndices.length !== w.length) return 'bad-game';
    for (var s = 0; s < w.length; s++) if (g.winnerIndices[s] !== w[s]) return 'bad-game';
    return null;
  };

  // Stats across finished games, keyed by player name:
  // { name: { games, wins, best } } \u2014 best = highest single-game total (tenths).
  L.stats = function (games) {
    var out = {};
    for (var i = 0; i < games.length; i++) {
      var g = games[i];
      for (var p = 0; p < L.PLAYER_COUNT; p++) {
        var name = g.players[p];
        if (!out[name]) out[name] = { games: 0, wins: 0, best: null };
        out[name].games++;
        if (g.winnerIndices.indexOf(p) !== -1) out[name].wins++;
        if (out[name].best === null || g.totals[p] > out[name].best) out[name].best = g.totals[p];
      }
    }
    return out;
  };

  // ---- Export / import (strict) ----
  L.exportData = function (state) {
    return JSON.stringify({
      app: APP, version: 1,
      players: state.players || [],
      history: state.history || []
    });
  };

  // Returns { ok, state } or { ok: false, error }.
  L.importData = function (text) {
    var obj;
    try { obj = JSON.parse(text); } catch (e) { return { ok: false, error: 'not-json' }; }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, error: 'not-object' };
    if (obj.app !== APP) return { ok: false, error: 'wrong-app' };
    if (obj.version !== 1) return { ok: false, error: 'wrong-version' };
    if (L.validatePlayers(obj.players) !== null) return { ok: false, error: 'bad-players' };
    if (!Array.isArray(obj.history)) return { ok: false, error: 'bad-history' };
    for (var i = 0; i < obj.history.length; i++) {
      if (L.validateGame(obj.history[i]) !== null) return { ok: false, error: 'bad-history' };
    }
    return { ok: true, state: { players: obj.players, history: obj.history } };
  };

  // Erase-all gate: only the exact word DELETE (case-sensitive) clears data.
  L.eraseConfirmed = function (word) { return word === 'DELETE'; };

  if (typeof module !== 'undefined' && module.exports) module.exports = L;
  else root.CallBreakLogic = L;
})(typeof self !== 'undefined' ? self : this);
