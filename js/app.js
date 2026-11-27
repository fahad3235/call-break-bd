// Call Break BD \u2014 DOM layer. State lives in localStorage; all scoring
// and validation live in js/logic.js (unit-tested).
'use strict';
(function () {
  var L = window.CallBreakLogic;
  var DATA = window.CallBreakData;
  var STRINGS = window.CallBreakI18n;
  var KEY = 'call-break-bd-v1';
  var COLORS = ['#b3261e', '#0b6e4f', '#8a6d00', '#1d4ed8'];

  var state = load();
  var editingIndex = -1; // -1 = entering a new round
  var gameSaved = false; // true once the current 5-round game was saved
  var armNewGame = false;

  function defaultState() {
    return { lang: 'en', players: DATA.defaultPlayers.slice(), rounds: [], history: [] };
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return defaultState();
      var obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object') return defaultState();
      var s = defaultState();
      if (obj.lang === 'en' || obj.lang === 'bn') s.lang = obj.lang;
      if (L.validatePlayers(obj.players) === null) s.players = obj.players.slice();
      if (Array.isArray(obj.rounds)) {
        s.rounds = obj.rounds.filter(function (r) {
          return r && L.validateRound(r.entries) === null &&
            Array.isArray(r.scores) && r.scores.length === 4;
        }).slice(0, L.ROUNDS_PER_GAME);
      }
      if (Array.isArray(obj.history)) {
        s.history = obj.history.filter(function (g) { return L.validateGame(g) === null; });
      }
      return s;
    } catch (e) { return defaultState(); }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* storage full/blocked */ }
  }

  function t(key) { return STRINGS[state.lang][key] || STRINGS.en[key] || key; }
  function $(id) { return document.getElementById(id); }
  function fmtScore(n) { return L.formatScore(n, state.lang); }
  function fmtCount(n) { return L.formatCount(n, state.lang); }

  var toastTimer = null;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  function applyI18n() {
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    $('lang-btn').textContent = t('langBtn');
    document.documentElement.lang = state.lang === 'bn' ? 'bn' : 'en';
  }

  function showTab(name) {
    ['play', 'history', 'rules', 'data'].forEach(function (n) {
      $('panel-' + n).style.display = n === name ? '' : 'none';
      $('tab-' + n).classList.toggle('active', n === name);
    });
    if (name === 'history') renderHistory();
    if (name === 'rules') renderRules();
    if (name === 'data') renderData();
  }

  // ---- Play panel ----
  function renderPlayers() {
    var wrap = $('player-inputs');
    wrap.innerHTML = '';
    state.players.forEach(function (name, i) {
      var label = document.createElement('label');
      label.className = 'player-field';
      var dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = COLORS[i];
      var input = document.createElement('input');
      input.type = 'text';
      input.value = name;
      input.maxLength = 20;
      input.setAttribute('data-player', i);
      input.setAttribute('aria-label', 'Player ' + (i + 1));
      label.appendChild(dot);
      label.appendChild(input);
      wrap.appendChild(label);
    });
  }

  function currentRoundNo() {
    return editingIndex >= 0 ? editingIndex + 1 : state.rounds.length + 1;
  }

  function renderRoundForm() {
    var n = currentRoundNo();
    $('round-heading').textContent = t('roundTitle') + ' ' + fmtCount(n) + ' ' + t('roundOf') + ' ' + fmtCount(L.ROUNDS_PER_GAME);
    var wrap = $('round-rows');
    wrap.innerHTML = '';
    state.players.forEach(function (name, i) {
      var row = document.createElement('div');
      row.className = 'round-row';
      var dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.background = COLORS[i];
      var nm = document.createElement('span');
      nm.className = 'round-name';
      nm.textContent = name;
      var bid = document.createElement('input');
      bid.type = 'number'; bid.min = 1; bid.max = 8; bid.step = 1;
      bid.inputMode = 'numeric';
      bid.setAttribute('data-bid', i);
      bid.setAttribute('aria-label', t('bidLabel') + ' \u2014 ' + name);
      bid.placeholder = t('bidLabel');
      var tr = document.createElement('input');
      tr.type = 'number'; tr.min = 0; tr.max = 13; tr.step = 1;
      tr.inputMode = 'numeric';
      tr.setAttribute('data-tricks', i);
      tr.setAttribute('aria-label', t('tricksLabel') + ' \u2014 ' + name);
      tr.placeholder = t('tricksLabel');
      if (editingIndex >= 0) {
        var e = state.rounds[editingIndex].entries[i];
        bid.value = e.bid;
        tr.value = e.tricks;
      }
      [bid, tr].forEach(function (inp) { inp.addEventListener('input', updateTricksSum); });
      row.appendChild(dot); row.appendChild(nm); row.appendChild(bid); row.appendChild(tr);
      wrap.appendChild(row);
    });
    $('save-round-btn').textContent = editingIndex >= 0 ? t('updateRound') : t('saveRound');
    $('cancel-edit-btn').style.display = editingIndex >= 0 ? '' : 'none';
    $('round-form').style.display = state.rounds.length >= L.ROUNDS_PER_GAME && editingIndex < 0 ? 'none' : '';
    $('round-error').textContent = '';
    updateTricksSum();
  }

  function readEntries() {
    var entries = [];
    for (var i = 0; i < 4; i++) {
      var bid = parseInt(document.querySelector('[data-bid="' + i + '"]').value, 10);
      var tr = parseInt(document.querySelector('[data-tricks="' + i + '"]').value, 10);
      entries.push({ bid: isNaN(bid) ? null : bid, tricks: isNaN(tr) ? null : tr });
    }
    return entries;
  }

  function updateTricksSum() {
    var sum = 0, filled = 0;
    for (var i = 0; i < 4; i++) {
      var v = parseInt(document.querySelector('[data-tricks="' + i + '"]').value, 10);
      if (!isNaN(v)) { sum += v; filled++; }
    }
    $('tricks-sum').textContent = filled ? (t('tricksLabel') + ': ' + fmtCount(sum) + ' / ' + fmtCount(13)) : '';
  }

  function saveRound() {
    var err = L.validatePlayers(state.players);
    if (err !== null) { $('round-error').textContent = t('errPlayers'); return; }
    var entries = readEntries();
    var v = L.validateRound(entries);
    if (v === 'bad-bid') { $('round-error').textContent = t('errBadBid'); return; }
    if (v === 'bad-tricks') { $('round-error').textContent = t('errBadTricks'); return; }
    if (v === 'bad-sum') {
      var sum = 0;
      entries.forEach(function (e) { sum += e.tricks; });
      $('round-error').textContent = t('errBadSum') + fmtCount(sum) + '.';
      return;
    }
    var round = { entries: entries, scores: L.roundScores(entries) };
    if (editingIndex >= 0) {
      state.rounds[editingIndex] = round;
      editingIndex = -1;
      toast(t('roundUpdated'));
    } else {
      state.rounds.push(round);
      toast(t('roundSaved'));
    }
    gameSaved = false;
    save();
    renderAll();
  }

  function renderRounds() {
    var wrap = $('rounds-list');
    wrap.innerHTML = '';
    if (!state.rounds.length) {
      $('no-rounds').style.display = '';
    } else {
      $('no-rounds').style.display = 'none';
    }
    state.rounds.forEach(function (round, ri) {
      var card = document.createElement('div');
      card.className = 'round-card';
      var head = document.createElement('div');
      head.className = 'round-card-head';
      var title = document.createElement('strong');
      title.textContent = t('roundTitle') + ' ' + fmtCount(ri + 1);
      var btns = document.createElement('span');
      var edit = document.createElement('button');
      edit.type = 'button'; edit.className = 'icon-btn'; edit.textContent = t('editRound');
      edit.addEventListener('click', function () { editingIndex = ri; renderAll(); window.scrollTo(0, 0); });
      var del = document.createElement('button');
      del.type = 'button'; del.className = 'icon-btn'; del.textContent = t('deleteRound');
      del.addEventListener('click', function () {
        state.rounds.splice(ri, 1);
        if (editingIndex === ri) editingIndex = -1;
        else if (editingIndex > ri) editingIndex--;
        gameSaved = false;
        save(); renderAll(); toast(t('roundDeleted'));
      });
      btns.appendChild(edit); btns.appendChild(del);
      head.appendChild(title); head.appendChild(btns);
      card.appendChild(head);
      var table = document.createElement('table');
      table.className = 'mini-table';
      round.entries.forEach(function (e, i) {
        var tr = document.createElement('tr');
        var td1 = document.createElement('td');
        td1.textContent = state.players[i];
        var td2 = document.createElement('td');
        td2.textContent = t('bidLabel') + ' ' + fmtCount(e.bid) + ' \u00b7 ' + t('tricksLabel') + ' ' + fmtCount(e.tricks);
        var td3 = document.createElement('td');
        td3.className = 'num';
        td3.textContent = fmtScore(round.scores[i]);
        tr.appendChild(td1); tr.appendChild(td2); tr.appendChild(td3);
        table.appendChild(tr);
      });
      card.appendChild(table);
      wrap.appendChild(card);
    });
  }

  function renderTotals() {
    var totals = L.gameTotals(state.rounds);
    var lb = L.leaderboard(state.players, totals);
    var wrap = $('totals-body');
    wrap.innerHTML = '';
    lb.forEach(function (row) {
      var tr = document.createElement('tr');
      var tdRank = document.createElement('td'); tdRank.textContent = fmtCount(row.rank);
      var tdName = document.createElement('td'); tdName.textContent = row.name;
      var tdTotal = document.createElement('td'); tdTotal.className = 'num'; tdTotal.textContent = fmtScore(row.total);
      tr.appendChild(tdRank); tr.appendChild(tdName); tr.appendChild(tdTotal);
      wrap.appendChild(tr);
    });
    $('totals-card').style.display = state.rounds.length ? '' : 'none';

    var done = state.rounds.length === L.ROUNDS_PER_GAME;
    $('finish-card').style.display = done ? '' : 'none';
    if (done) {
      var winners = L.winners(totals);
      var names = winners.map(function (i) { return state.players[i]; }).join(', ');
      $('winner-text').textContent = (winners.length > 1 ? t('sharedWin') : t('winnerIs')) + ' ' + names +
        ' (' + fmtScore(totals[winners[0]]) + ')';
      $('save-game-btn').disabled = gameSaved;
      $('save-game-btn').textContent = gameSaved ? t('gameSaved') : t('saveGame');
    }
  }

  // ---- History panel ----
  function renderHistory() {
    var stats = L.stats(state.history);
    var wrap = $('stats-body');
    wrap.innerHTML = '';
    Object.keys(stats).forEach(function (name) {
      var s = stats[name];
      var tr = document.createElement('tr');
      [['', name], ['', fmtCount(s.games)], ['', fmtCount(s.wins)],
       ['num', s.best === null ? '\u2014' : fmtScore(s.best)]].forEach(function (pair) {
        var td = document.createElement('td');
        if (pair[0]) td.className = pair[0];
        td.textContent = pair[1];
        tr.appendChild(td);
      });
      wrap.appendChild(tr);
    });
    $('stats-card').style.display = state.history.length ? '' : 'none';

    var list = $('history-list');
    list.innerHTML = '';
    $('no-history').style.display = state.history.length ? 'none' : '';
    state.history.slice().reverse().forEach(function (g) {
      var card = document.createElement('div');
      card.className = 'round-card';
      var head = document.createElement('div');
      head.className = 'round-card-head';
      var title = document.createElement('strong');
      var d = new Date(g.date);
      title.textContent = d.toLocaleDateString(state.lang === 'bn' ? 'bn-BD' : 'en-GB',
        { year: 'numeric', month: 'short', day: 'numeric' });
      var del = document.createElement('button');
      del.type = 'button'; del.className = 'icon-btn'; del.textContent = t('historyDelete');
      del.addEventListener('click', function () {
        state.history = state.history.filter(function (x) { return x.id !== g.id; });
        save(); renderHistory(); toast(t('gameDeleted'));
      });
      head.appendChild(title); head.appendChild(del);
      card.appendChild(head);
      var table = document.createElement('table');
      table.className = 'mini-table';
      g.players.forEach(function (name, i) {
        var tr = document.createElement('tr');
        var td1 = document.createElement('td');
        td1.textContent = name + (g.winnerIndices.indexOf(i) !== -1 ? ' \u2605' : '');
        var td2 = document.createElement('td'); td2.className = 'num';
        td2.textContent = fmtScore(g.totals[i]);
        tr.appendChild(td1); tr.appendChild(td2);
        table.appendChild(tr);
      });
      card.appendChild(table);
      list.appendChild(card);
    });
  }

  // ---- Rules panel ----
  function renderRules() {
    var wrap = $('rules-list');
    wrap.innerHTML = '';
    DATA.rules[state.lang].forEach(function (r) {
      var div = document.createElement('div');
      div.className = 'rule';
      var h = document.createElement('h3');
      h.textContent = r.title;
      var p = document.createElement('p');
      p.textContent = r.body;
      div.appendChild(h); div.appendChild(p);
      wrap.appendChild(div);
    });
  }

  // ---- Data panel ----
  function renderData() {
    $('data-games-count').textContent = fmtCount(state.history.length);
  }

  function renderAll() {
    applyI18n();
    renderPlayers();
    renderRoundForm();
    renderRounds();
    renderTotals();
    renderHistory();
    renderRules();
    renderData();
  }

  function init() {
    ['play', 'history', 'rules', 'data'].forEach(function (n) {
      $('tab-' + n).addEventListener('click', function () { showTab(n); });
    });
    $('lang-btn').addEventListener('click', function () {
      state.lang = state.lang === 'en' ? 'bn' : 'en';
      save(); renderAll();
    });
    $('save-names-btn').addEventListener('click', function () {
      var names = [];
      for (var i = 0; i < 4; i++) {
        names.push(document.querySelector('[data-player="' + i + '"]').value);
      }
      var err = L.validatePlayers(names);
      if (err !== null) { $('players-error').textContent = t('errPlayers'); return; }
      $('players-error').textContent = '';
      state.players = names.map(function (n) { return n.trim(); });
      save(); renderAll(); toast(t('renameSaved'));
    });
    $('save-round-btn').addEventListener('click', saveRound);
    $('cancel-edit-btn').addEventListener('click', function () { editingIndex = -1; renderAll(); });
    $('save-game-btn').addEventListener('click', function () {
      if (state.rounds.length !== L.ROUNDS_PER_GAME || gameSaved) return;
      var game = L.buildGame(state.players, state.rounds, new Date().toISOString());
      state.history.push(game);
      state.rounds = [];
      editingIndex = -1;
      gameSaved = true;
      save(); renderAll(); toast(t('gameSaved'));
    });
    $('new-game-btn').addEventListener('click', function () {
      if (!armNewGame) {
        armNewGame = true;
        $('new-game-btn').textContent = t('confirmNewGame');
        setTimeout(function () {
          armNewGame = false;
          $('new-game-btn').textContent = t('newGame');
        }, 4000);
        return;
      }
      armNewGame = false;
      state.rounds = [];
      editingIndex = -1;
      gameSaved = false;
      save(); renderAll(); toast(t('newGameDone'));
    });
    $('export-btn').addEventListener('click', function () {
      var box = $('export-box');
      box.value = L.exportData(state);
      box.style.display = '';
      $('export-msg').textContent = t('exportDone');
    });
    $('import-btn').addEventListener('click', function () {
      var res = L.importData($('import-text').value);
      if (!res.ok) { $('import-msg').textContent = t('importBad'); return; }
      state.players = res.state.players;
      state.history = res.state.history;
      state.rounds = [];
      editingIndex = -1;
      gameSaved = false;
      save(); renderAll();
      $('import-msg').textContent = t('importOk');
    });
    $('erase-btn').addEventListener('click', function () {
      if (!L.eraseConfirmed($('erase-input').value)) {
        $('erase-msg').textContent = t('eraseWrong');
        return;
      }
      state = defaultState();
      try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
      editingIndex = -1; gameSaved = false;
      renderAll();
      $('erase-msg').textContent = t('eraseDone');
    });
    renderAll();
    showTab('play');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
