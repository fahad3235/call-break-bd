// Headless-Chrome smoke test for Call Break BD.
// Drives the Playwright-cached headless_shell over CDP with Node's built-in
// WebSocket (no npm deps). Run from the project root:
//   node tests/smoke.mjs [1280|390]
// Exits 0 only if every check passes.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = path.join(process.env.HOME, '.cache/ms-playwright/chromium_headless_shell-1187/chrome-linux/headless_shell');
const PORT = 9233;
const WIDTH = parseInt(process.argv[2] || '1280', 10);
const HEIGHT = WIDTH <= 480 ? 844 : 800;
const URL = 'file://' + path.join(ROOT, 'index.html');

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra ? ' :: ' + extra : '')); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, timeout = 15000, label = 'condition') {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    try { if (await fn()) return true; } catch { /* retry */ }
    await sleep(150);
  }
  throw new Error('timeout waiting for ' + label);
}

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu',
  '--remote-debugging-port=' + PORT,
  '--window-size=' + WIDTH + ',' + HEIGHT,
  'about:blank',
], { stdio: 'ignore' });

let ws;
try {
  let targets = null;
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      targets = await res.json();
      break;
    } catch { await sleep(250); }
  }
  if (!targets) throw new Error('DevTools endpoint never came up');

  const pageTarget = targets.find((t) => t.type === 'page');
  ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let id = 0;
  const pending = new Map();
  const consoleErrors = [];
  const failedReqs = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception?.description || ''));
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
    }
    if (msg.method === 'Network.loadingFailed') {
      failedReqs.push(msg.params.errorText);
    }
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error('page JS error: ' + JSON.stringify(r.result.exceptionDetails));
    return r.result?.result?.value;
  };
  const setVal = async (elId, value) => {
    await evalJs(`document.getElementById("${elId}").value = ${JSON.stringify(value)}`);
    await evalJs(`document.getElementById("${elId}").dispatchEvent(new Event("input", { bubbles: true }))`);
  };
  const getStore = () => evalJs('(JSON.parse(localStorage.getItem("call-break-bd-v1") || "null") || {rounds:[],history:[],players:[]})');
  const fillRound = async (bids, tricks) => {
    for (let i = 0; i < 4; i++) {
      await evalJs(`document.querySelector('[data-bid="${i}"]').value = ${JSON.stringify(String(bids[i]))}`);
      await evalJs(`document.querySelector('[data-tricks="${i}"]').value = ${JSON.stringify(String(tricks[i]))}`);
      await evalJs(`document.querySelector('[data-tricks="${i}"]').dispatchEvent(new Event("input", { bubbles: true }))`);
    }
    await evalJs('document.getElementById("save-round-btn").click()');
    await sleep(300);
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: WIDTH <= 480 });
  await send('Page.navigate', { url: URL });
  await waitFor(async () => (await evalJs('document.readyState')) === 'complete', 15000, 'page load');
  await sleep(500);
  await evalJs('localStorage.clear()');
  await send('Page.navigate', { url: URL });
  await waitFor(async () => (await evalJs('document.readyState')) === 'complete', 15000, 'reload');
  await sleep(500);

  console.log(`smoke @ ${WIDTH}x${HEIGHT}: ${URL}`);
  check('page title', (await evalJs('document.title')).includes('Call Break BD'));
  check('app heading rendered', (await evalJs('document.querySelector("h1").textContent')) === 'Call Break BD');
  check('tagline EN', (await evalJs('document.querySelector(".tagline").textContent')).includes('Scorekeeper for real-life Call Break'));
  check('4 player inputs, defaults Player 1-4',
    (await evalJs('[...document.querySelectorAll("[data-player]")].map(e => e.value).join(",")')) === 'Player 1,Player 2,Player 3,Player 4');
  check('round heading = Round 1 of 5', (await evalJs('document.getElementById("round-heading").textContent')) === 'Round 1 of 5');
  check('4 bid + 4 tricks inputs',
    (await evalJs('document.querySelectorAll("[data-bid]").length')) === 4 &&
    (await evalJs('document.querySelectorAll("[data-tricks]").length')) === 4);
  check('empty state shown', (await evalJs('document.getElementById("no-rounds").style.display')) !== 'none');
  check('no console errors on load', consoleErrors.length === 0, consoleErrors.join(' | '));
  check('no failed requests on load', failedReqs.length === 0, failedReqs.join(' | '));

  // ---- Validation: tricks sum 12 rejected ----
  await fillRound([2, 3, 3, 5], [3, 3, 3, 3]);
  check('sum-12 round rejected with error', (await evalJs('document.getElementById("round-error").textContent')).includes('add up to 13'));
  check('sum-12 round not saved', (await getStore()).rounds.length === 0);

  // ---- Validation: bid 0 rejected ----
  await fillRound([0, 3, 3, 5], [3, 3, 3, 4]);
  check('bid-0 round rejected', (await evalJs('document.getElementById("round-error").textContent')).includes('1 to 8'));
  check('bid-0 round not saved', (await getStore()).rounds.length === 0);

  // ---- Round 1 valid: bids 2,3,3,5 tricks 3,3,3,4 -> scores 2.1, 3.0, 3.0, -5.0 ----
  await fillRound([2, 3, 3, 5], [3, 3, 3, 4]);
  check('round 1 saved', (await getStore()).rounds.length === 1);
  check('round 1 scores [21,30,30,-50]', JSON.stringify((await getStore()).rounds[0].scores) === '[21,30,30,-50]');
  check('leaderboard shows 3.0 and -5.0',
    (await evalJs('document.getElementById("totals-body").textContent')).includes('3.0') &&
    (await evalJs('document.getElementById("totals-body").textContent')).includes('-5.0'));
  check('leaderboard leader is Player 2 or 3 (tie 3.0)',
    ['Player 2', 'Player 3'].includes(await evalJs('document.querySelector("#totals-body tr td:nth-child(2)").textContent')));
  check('round heading advances to Round 2 of 5', (await evalJs('document.getElementById("round-heading").textContent')) === 'Round 2 of 5');
  check('round card lists Bid 2 for Player 1', (await evalJs('document.querySelector("#rounds-list").textContent')).includes('Bid 2'));

  // ---- Edit round 1: change Player 1 bid 2 -> 3 (tricks stay 3) -> score 3.0 ----
  await evalJs('document.querySelector("#rounds-list .round-card .icon-btn").click()');
  await sleep(300);
  check('edit mode shows Update round button', (await evalJs('document.getElementById("save-round-btn").textContent')) === 'Update round');
  check('edit form prefilled bid 2', (await evalJs('document.querySelector(\'[data-bid="0"]\').value')) === '2');
  await evalJs('document.querySelector(\'[data-bid="0"]\').value = "3"');
  await evalJs('document.getElementById("save-round-btn").click()');
  await sleep(300);
  check('edited round scores [30,30,30,-50]', JSON.stringify((await getStore()).rounds[0].scores) === '[30,30,30,-50]');
  check('back to save mode after update', (await evalJs('document.getElementById("save-round-btn").textContent')) === 'Save round');

  // ---- Rounds 2-5 ----
  await fillRound([4, 2, 1, 6], [4, 2, 5, 2]);
  await fillRound([3, 3, 3, 4], [5, 2, 3, 3]);
  await fillRound([5, 2, 2, 4], [6, 2, 2, 3]);
  await fillRound([2, 4, 4, 3], [3, 3, 3, 4]);
  check('5 rounds saved', (await getStore()).rounds.length === 5);
  check('finish card visible', (await evalJs('document.getElementById("finish-card").style.display')) !== 'none');
  check('winner text shown', (await evalJs('document.getElementById("winner-text").textContent')).includes('Winner'));
  check('round form hidden after 5 rounds', (await evalJs('document.getElementById("round-form").style.display')) === 'none');

  // ---- Save game to history ----
  await evalJs('document.getElementById("save-game-btn").click()');
  await sleep(300);
  check('game saved to history', (await getStore()).history.length === 1);
  check('rounds cleared after save', (await getStore()).rounds.length === 0);
  // Rounds: r1 [30,30,30,-50] (edited), r2 [40,20,14,-60], r3 [32,-30,30,-40], r4 [51,20,20,-40], r5 [21,-40,-40,31]
  const totals = (await getStore()).history[0].totals;
  check('history totals = [174,0,54,-159]', JSON.stringify(totals) === '[174,0,54,-159]', JSON.stringify(totals));
  await evalJs('document.getElementById("tab-history").click()');
  await sleep(300);
  check('history tab shows 1 game', (await evalJs('document.querySelectorAll("#history-list .round-card").length')) === 1);
  check('stats table has 4 players', (await evalJs('document.querySelectorAll("#stats-body tr").length')) === 4);
  check('stats best total 17.4 shown', (await evalJs('document.getElementById("stats-body").textContent')).includes('17.4'));

  // ---- Rules tab ----
  await evalJs('document.getElementById("tab-rules").click()');
  await sleep(300);
  check('6 rules rendered', (await evalJs('document.querySelectorAll("#rules-list .rule").length')) === 6);
  check('rules mention trump', (await evalJs('document.getElementById("rules-list").textContent')).toLowerCase().includes('trump'));

  // ---- New game (two-click arm) ----
  await evalJs('document.getElementById("tab-play").click()');
  await sleep(300);
  await fillRound([2, 3, 3, 5], [3, 3, 3, 4]);
  check('new game round 1 saved', (await getStore()).rounds.length === 1);
  await evalJs('document.getElementById("new-game-btn").click()');
  await sleep(200);
  check('first click arms confirm', (await evalJs('document.getElementById("new-game-btn").textContent')).includes('discarded'));
  check('round still there after arm', (await getStore()).rounds.length === 1);
  await evalJs('document.getElementById("new-game-btn").click()');
  await sleep(300);
  check('second click clears rounds', (await getStore()).rounds.length === 0);
  check('history kept after new game', (await getStore()).history.length === 1);

  // ---- Player rename validation ----
  await evalJs('document.querySelector(\'[data-player="1"]\').value = "Player 1"');
  await evalJs('document.getElementById("save-names-btn").click()');
  await sleep(300);
  check('duplicate name rejected', (await evalJs('document.getElementById("players-error").textContent')).includes('different'));
  check('duplicate name not saved', (await getStore()).players[1] === 'Player 2');
  await evalJs('document.querySelector(\'[data-player="1"]\').value = "Karim"');
  await evalJs('document.getElementById("save-names-btn").click()');
  await sleep(300);
  check('rename to Karim saved', (await getStore()).players[1] === 'Karim');

  // ---- Language toggle ----
  await evalJs('document.getElementById("lang-btn").click()');
  await sleep(300);
  check('BN tagline after toggle', (await evalJs('document.querySelector(".tagline").textContent')).includes('\u0995\u09b2 \u09ac\u09cd\u09b0\u09c7\u0995'));
  check('BN round heading uses Bengali digits', (await evalJs('document.getElementById("round-heading").textContent')).includes('\u09b0\u09be\u0989\u09a8\u09cd\u09a1 \u09e7'));
  check('BN tab label', (await evalJs('document.getElementById("tab-play").textContent')) === '\u0996\u09c7\u09b2\u09be');
  await evalJs('document.getElementById("lang-btn").click()');
  await sleep(300);
  check('back to EN tagline', (await evalJs('document.querySelector(".tagline").textContent')).includes('Scorekeeper for real-life'));
  check('language persisted', (await getStore()).lang === 'en');

  // ---- Data tab: export + erase ----
  await evalJs('document.getElementById("tab-data").click()');
  await sleep(300);
  check('data tab shows 1 game', (await evalJs('document.getElementById("data-games-count").textContent')) === '1');
  await evalJs('document.getElementById("export-btn").click()');
  await sleep(300);
  check('export box has app tag', (await evalJs('document.getElementById("export-box").value')).includes('"app":"call-break-bd"'));
  await setVal('import-text', '{"app":"wrong","version":1,"players":["A","B","C","D"],"history":[]}');
  await evalJs('document.getElementById("import-btn").click()');
  await sleep(300);
  check('bad import rejected, history kept', (await getStore()).history.length === 1);
  await setVal('erase-input', 'nope');
  await evalJs('document.getElementById("erase-btn").click()');
  await sleep(300);
  check('wrong erase word keeps history', (await getStore()).history.length === 1);
  await setVal('erase-input', 'DELETE');
  await evalJs('document.getElementById("erase-btn").click()');
  await sleep(300);
  check('DELETE erases history', (await getStore()).history.length === 0);
  check('DELETE resets players to defaults',
    (await evalJs('[...document.querySelectorAll("[data-player]")].map(e => e.value).join(",")')) === 'Player 1,Player 2,Player 3,Player 4');

  // ---- Layout / errors ----
  const overflow = await evalJs('document.documentElement.scrollWidth - document.documentElement.clientWidth');
  check('no horizontal overflow', overflow === 0, 'overflow=' + overflow);
  check('no console errors during whole run', consoleErrors.length === 0, consoleErrors.join(' | '));
  check('no failed requests during whole run', failedReqs.length === 0, failedReqs.join(' | '));

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(ROOT, 'tests', `smoke-${WIDTH}.png`), Buffer.from(shot.result.data, 'base64'));
  console.log(`screenshot saved: tests/smoke-${WIDTH}.png`);
} catch (e) {
  console.log('  FAIL smoke harness error :: ' + (e && e.message ? e.message : e));
  fail++;
} finally {
  try { if (ws) ws.close(); } catch { /* ignore */ }
  chrome.kill();
}

console.log(`\nsmoke @ ${WIDTH}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
