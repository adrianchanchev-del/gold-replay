/* Retest website: the playable replay at the top of the page. Made-up prices, nothing is saved. */
(function () {
  'use strict';
  // People who already use Retest and came to look at the website.
  if (document.documentElement.classList.contains('known')) document.querySelectorAll('[data-go]').forEach((a) => { a.textContent = 'Open Retest'; });

  const cv = document.getElementById('replay'), desk = document.getElementById('desk'), note = document.getElementById('notice');
  if (!cv || !desk || !note) return;
  const cx = cv.getContext('2d'), LEVEL = 100, STOP = 99.4, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STEPS = ['Price broke the level', 'It came back to the level', 'A candle then closed upwards'];

  // Two rounds with the same setup. In the first the plan wins, in the second the plan loses, because both happen.
  // RETEST and CONFIRM are positions in these lists of closing prices.
  const ROUNDS = [
    [101.2, 100.6, 100.1, 100.9, 100.65, 101.4, 102.3, 101.9, 102.9, 103.6, 104.1, 103.4, 102.2, 101, 100, 99.1],
    [101.3, 100.7, 100.1, 100.9, 101.2, 100.75, 100.2, 99.2]
  ], RETEST = 2, CONFIRM = 3;

  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bar = (o, c, wick) => ({ o, c, h: Math.max(o, c) + rnd() * wick, l: Math.min(o, c) - rnd() * wick });
  function history() {
    const out = []; let p = 97;
    for (let i = 0; i < 150; i++) {
      const pull = (97 + Math.sin(i / 9) * 1.9 - p) * 0.22, c = Math.min(99.6, p + pull + (rnd() - 0.5) * 1.3);
      const b = bar(p, c, 0.45); b.h = Math.min(b.h, 100.05); out.push(b); p = c;
    }
    const up = (98.8 - p) / 5; // climb back up, then break the level
    [p + up * 1.3, p + up * 2.1, p + up * 1.9, p + up * 3.6, 98.8, 98.5, 99.5, 100.9, 101.9].forEach((c) => { out.push(bar(p, c, 0.2)); p = c; });
    return out;
  }

  let round = 0, bars, base, path, at, trade, timer;
  function start() {
    clearInterval(timer); seed = 7 + round * 5; bars = history(); base = bars.length; path = ROUNDS[round % ROUNDS.length]; at = -1; trade = null;
    note.classList.remove('cleared');
    say('The bounty says when to buy. Whether you wait for it is your decision.',
      'Price just broke the level. Buy now, or wait?', [['Next candle', next, 'quiet'], ['Buy', buy]]);
    draw();
  }
  function step() { at++; const o = bars[bars.length - 1].c; bars.push(bar(o, path[at], 0.12)); draw(); }
  function next() {
    step();
    if (at >= CONFIRM + 2) {
      say('Leaving a trade alone is a decision too. The bounty stays on the board.', 'You let this one go.', [['Try again', again]]);
    } else say('Break the level, come back to it, then a candle that closes upwards.',
      at < RETEST ? 'Price is falling back towards the level.' : at === RETEST ? 'It touched the level. Has a candle closed upwards yet?' : 'That candle closed upwards.', [['Next candle', next, 'quiet'], ['Buy', buy]]);
  }
  function buy() {
    const e = bars[bars.length - 1].c; trade = { e, i: bars.length - 1, at, tp: e + 2 * (e - STOP) };
    say('The app plays on until the price hits your stop loss or your target.', 'You are in.', []); draw();
    const tick = () => {
      step(); const b = bars[bars.length - 1];
      if (b.l <= STOP) trade.r = -1; else if (b.h >= trade.tp) trade.r = 2; else return false;
      clearInterval(timer); review(); return true;
    };
    if (calm) { while (!tick()); } else timer = setInterval(tick, 420);
  }
  function review() {
    trade.hide = true; draw();
    say('Tick what was true when you bought. You see the result after.', 'Trade closed.', [['Reveal result', reveal]]);
    const box = document.createElement('div'); box.className = 'ticks';
    STEPS.forEach((s) => { const l = document.createElement('label'), i = document.createElement('input'); i.type = 'checkbox'; l.append(i, s); box.append(l); });
    desk.querySelector('.msg').append(box);
  }
  function reveal() {
    const said = [...desk.querySelectorAll('input')].map((i) => i.checked), real = [true, trade.at >= RETEST, trade.at >= CONFIRM];
    const wrong = real.findIndex((t, i) => said[i] && !t), missed = real.some((t, i) => t && !said[i]), clean = real.every(Boolean), won = trade.r > 0;
    trade.hide = false; draw();
    const text = wrong >= 0 ? 'You ticked "' + STEPS[wrong] + '", but on the chart that had not happened yet. Retest keeps track of that gap.'
      : !clean ? (won ? 'You bought before the bounty said to, and you were honest about it. It made money this time. Was it a good decision?' : 'You bought before the bounty said to, and you were honest about it. Would you make the same decision again?')
      : missed ? 'You waited for all three, even though you didn’t tick them all.'
      : won ? 'You waited for all three, and you know why you bought.' : 'You waited for all three and lost anyway. That happens in trading, and the bounty still counts.';
    say(text, '', [['Try another', again, 'quiet'], ['Play free', () => { location.href = './?app'; }]]);
    const b = desk.querySelector('b'), s = document.createElement('span');
    s.className = won ? 'win' : 'loss'; s.textContent = won ? 'You won twice what you risked.' : 'You lost what you risked.';
    b.append(clean ? 'Bounty cleared. ' : 'Bounty not cleared. ', s); note.classList.toggle('cleared', clean);
  }
  function again() { round++; start(); }

  function say(text, head, acts) {
    const had = desk.contains(document.activeElement);
    const m = document.createElement('div'), b = document.createElement('b'), p = document.createElement('p'), a = document.createElement('div');
    m.className = 'msg'; m.setAttribute('role', 'status'); b.textContent = head; p.textContent = text; m.append(b, p); a.className = 'acts';
    acts.forEach((x) => { const k = document.createElement('button'); k.type = 'button'; k.className = 'btn ' + (x[2] || ''); k.textContent = x[0]; k.onclick = x[1]; a.append(k); });
    desk.replaceChildren(m, a);
    if (had && a.firstChild) a.firstChild.focus({ preventScroll: true });
  }

  function draw() {
    const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, w, h);
    const gap = w < 700 ? 11 : 16, bw = gap * 0.62, top = trade ? Math.max(103.4, trade.tp + 0.5) : 103.4, low = 94.4;
    const y = (p) => 12 + (top - p) / (top - low) * (h - 24), right = w * (w < 700 ? 0.7 : 0.68), last = bars.length - 1, x = (i) => right - (last - i) * gap;
    const line = (p, col, dash, x0) => { cx.strokeStyle = col; cx.lineWidth = 1.5; cx.setLineDash(dash); cx.beginPath(); cx.moveTo(x0, y(p)); cx.lineTo(w, y(p)); cx.stroke(); cx.setLineDash([]); };
    const tag = (t, p, col, above) => { cx.font = '600 14px "Rethink Sans",sans-serif'; cx.textAlign = 'right'; cx.fillStyle = col; cx.fillText(t, w - 16, y(p) + (above ? -8 : 19)); };
    line(LEVEL, '#e6c14b', [], 0);
    if (trade) { line(trade.tp, '#26a69a', [5, 5], x(trade.i)); tag('Target', trade.tp, '#4fc0b5', false); line(STOP, '#ef5350', [5, 5], x(trade.i)); tag('Stop loss', STOP, '#f27d7a', false); }
    tag('The level', LEVEL, '#e6c14b', true);
    bars.forEach((b, i) => {
      const X = x(i); if (X < -gap || (trade && trade.hide && i > trade.i)) return;
      cx.fillStyle = b.c >= b.o ? '#26a69a' : '#ef5350';
      cx.fillRect(Math.round(X) - 0.5, y(b.h), 1.5, y(b.l) - y(b.h));
      cx.fillRect(X - bw / 2, y(Math.max(b.o, b.c)), bw, Math.max(1.5, Math.abs(y(b.o) - y(b.c))));
    });
    if (trade) {
      const X = x(trade.i), Y = y(bars[trade.i].l) + 10; cx.fillStyle = '#eceef0';
      cx.beginPath(); cx.moveTo(X, Y); cx.lineTo(X - 6, Y + 9); cx.lineTo(X + 6, Y + 9); cx.fill();
      cx.font = '600 14px "Rethink Sans",sans-serif'; cx.textAlign = 'center'; cx.fillText('You bought', X, Y + 26);
      if (trade.hide) { cx.fillStyle = '#949aa3'; cx.textAlign = 'left'; cx.fillText('Result hidden', X + 18, y(102.3)); }
    }
  }
  addEventListener('resize', draw);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  start();
})();
