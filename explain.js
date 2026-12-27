// Explanations: what each part of trading is, for people who have never traded. app.js opens them.
// Copy rules (Adrian, 2026-12-26): never call them lessons, and never tell the player how to trade or how much to risk.
// Say what a thing is, let them try it, and leave the decision to them. No emojis.
// Everything runs on its own small made-up chart: nothing here touches the player's session, account or stats.
// Finishing one gives a little gold, once each (app.js: EX_GOLD).
// To add one: add an entry to LIST with an id (saved as done in P.set.exDone), a group, a name, text and a try function.
(function () {
  'use strict';
  const VW = 360, VH = 200, PADR = 46;
  const money = (v) => (v < 0 ? '-' : '') + '$' + Math.abs(v).toFixed(2);
  const signed = (v) => (v > 0 ? '+' : '') + money(v);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Candles from a list of closing prices. The wicks come from a fixed seed, so a chart always looks the same.
  function bars(open, closes, seed, wick) {
    let s = seed || 7, p = open;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    return closes.map((c) => { const b = { o: p, c, h: Math.max(p, c) + rnd() * (wick || 0.5), l: Math.min(p, c) - rnd() * (wick || 0.5) }; p = c; return b; });
  }
  function group(list, n) {
    const out = [];
    for (let i = 0; i < list.length; i += n) { const g = list.slice(i, i + n); out.push({ o: g[0].o, c: g[g.length - 1].c, h: Math.max(...g.map((b) => b.h)), l: Math.min(...g.map((b) => b.l)) }); }
    return out;
  }
  // One chart: scale helpers plus the drawing. o: lo, hi = price range, slots = how many candles fit.
  function scale(o) {
    const y = (p) => 10 + (o.hi - p) / (o.hi - o.lo) * (VH - 20), step = (VW - PADR - 8) / o.slots;
    return { y, price: (py) => o.hi - (py - 10) / (VH - 20) * (o.hi - o.lo), x: (i) => 6 + step * (i + 0.5), w: Math.max(2, step * 0.62) };
  }
  const candle = (b, x, w, y) => {
    const c = b.c >= b.o ? 'var(--up)' : 'var(--dn)', top = y(Math.max(b.o, b.c)), bot = y(Math.min(b.o, b.c));
    return '<path d="M' + x.toFixed(1) + ' ' + y(b.h).toFixed(1) + 'V' + y(b.l).toFixed(1) + '" stroke="' + c + '" stroke-width="' + (w > 30 ? 3 : 1.3) + '"/><rect x="' + (x - w / 2).toFixed(1) + '" y="' + top.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + Math.max(1.5, bot - top).toFixed(1) + '" rx="1" fill="' + c + '"/>';
  };
  // A price line with its label on the right. key makes it draggable (mouse, finger or arrow keys).
  const line = (p, y, col, label, key) => {
    const py = y(p).toFixed(1);
    return '<g' + (key ? ' class="exdrag" data-line="' + key + '" tabindex="0" role="slider" aria-orientation="vertical" aria-label="' + label + '" aria-valuenow="' + p.toFixed(2) + '"' : '') + '><path d="M0 ' + py + 'H' + (VW - PADR) + '" stroke="' + col + '" stroke-width="1.5"' + (key ? '' : ' stroke-dasharray="3 3"') + '/>' +
      (key ? '<rect x="0" y="' + (py - 14) + '" width="' + VW + '" height="28" fill="transparent"/><circle cx="16" cy="' + py + '" r="6" fill="' + col + '"/>' : '') +
      '<rect x="' + (VW - PADR + 1) + '" y="' + (py - 9) + '" width="' + (PADR - 1) + '" height="18" rx="5" fill="' + col + '"/><text x="' + (VW - PADR / 2) + '" y="' + (+py + 4) + '" text-anchor="middle" class="extag">' + label + '</text></g>';
  };
  const svg = (inner, label) => '<svg class="exchart" viewBox="0 0 ' + VW + ' ' + VH + '" role="group" aria-label="' + label + '">' + inner + '</svg>';
  // Pointer position in chart units.
  const at = (el, e) => { const r = el.getBoundingClientRect(); return (e.clientY - r.top) / r.height * VH; };
  // Lets the player drag lines. The chart is redrawn on every move, so the listener sits on the box around it.
  function dragLines(box, get, set) {
    let key = null;
    box.onpointerdown = (e) => { const g = e.target.closest('[data-line]'); if (!g) return; key = g.dataset.line; try { box.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); };
    box.onpointermove = (e) => { if (key) set(key, get().sc.price(at(box, e))); };
    box.onpointerup = box.onpointercancel = () => { key = null; };
    box.onkeydown = (e) => {
      const g = e.target.closest && e.target.closest('[data-line]'), d = e.key === 'ArrowUp' ? 0.1 : e.key === 'ArrowDown' ? -0.1 : 0;
      if (!g || !d) return; e.preventDefault(); const k = g.dataset.line; set(k, get()[k] + d); const n = box.querySelector('[data-line="' + k + '"]'); if (n) n.focus();
    };
  }

  // ---------- the practice trade used by several explanations ----------
  const PAST = [98.6, 99.1, 98.8, 99.6, 99.2, 98.7, 99.3, 99.9, 99.5, 100.2, 99.8, 100];
  // Different charts, so nobody learns that one choice always wins: up after a dip, straight down, up then all the way back, down then up.
  const NEXT = [
    [99.7, 99.2, 98.8, 99.4, 100.1, 100.7, 100.4, 101.3, 101.9, 102.6, 102.2, 103.1, 103.6, 103.3],
    [100.3, 99.8, 99.1, 98.6, 98.9, 98.1, 97.5, 97.8, 97.0, 96.5, 96.8, 96.2, 95.9, 96.1],
    [100.5, 101.1, 100.8, 101.6, 102.2, 101.8, 101.1, 100.4, 99.7, 99.9, 99.1, 98.4, 97.9, 97.5],
    [99.6, 98.9, 98.1, 97.6, 97.9, 98.6, 99.3, 100.2, 100.9, 100.5, 101.4, 102.1, 102.7, 102.4],
  ];
  // o.dir: fixed side (else the player picks). o.sl / o.tp: draggable lines. o.info(state): text while setting up. o.end(state): text after.
  function tradeTry(el, done, o) {
    let round = o.first || 0, st, timer;
    const units = 10, E0 = 100;
    el.innerHTML = '<div class="exbox"></div><p class="exsay" aria-live="polite"></p><div class="exbtns"></div>';
    const box = el.querySelector('.exbox'), say = el.querySelector('.exsay'), btns = el.querySelector('.exbtns');
    const pl = () => units * (st.now - E0) * st.dir;
    function draw() {
      const y = st.sc.y, shown = st.list;
      let h = shown.map((b, i) => candle(b, st.sc.x(i), st.sc.w, y)).join('');
      if (st.dir) h += line(E0, y, 'var(--mu2)', 'Entry');
      if (o.sl) h += line(st.sl, y, 'var(--dn)', 'Stop', st.mode === 'set' ? 'sl' : '');
      if (o.tp) h += line(st.tp, y, 'var(--up)', 'Target', st.mode === 'set' ? 'tp' : '');
      box.innerHTML = svg(h, 'Example chart');
      if (st.mode === 'set') say.innerHTML = o.info(st, units);
      else if (st.mode === 'run') say.innerHTML = 'Result right now: <b class="' + (pl() >= 0 ? 'up' : 'dn') + '">' + signed(pl()) + '</b>';
    }
    function buttons(list) {
      btns.innerHTML = list.map((b, i) => '<button class="btn ' + (b[2] || '') + '" data-i="' + i + '">' + b[0] + '</button>').join('');
      btns.querySelectorAll('button').forEach((b, i) => (b.onclick = list[i][1]));
    }
    function setup() {
      clearInterval(timer);
      st = { mode: 'set', dir: o.dir || 0, now: E0, i: 0, sl: 98.5, tp: 102.5, list: bars(98.2, PAST, 11), sc: scale({ lo: 95.2, hi: 104.8, slots: 27 }) };
      st.next = bars(E0, NEXT[round % NEXT.length], 23 + round, 0.35);
      draw();
      buttons(o.dir ? [['Play the chart', () => run(o.dir)]] : [['Sell', () => run(-1), 'exsell'], ['Buy', () => run(1), 'exbuy']]);
    }
    function run(dir) {
      st.dir = dir; st.mode = 'run'; draw();
      buttons([['Close now', () => finish('hand'), 'ghost']]);
      timer = setInterval(() => { if (!el.isConnected) clearInterval(timer); else step(); }, calm() ? 700 : 380);
    }
    function step() {
      const b = st.next[st.i++]; st.list.push(b); st.now = b.c;
      // Lines are only used with a Buy. If one candle reaches both, count the stop, like the app does.
      if (o.sl && b.l <= st.sl) { st.now = st.sl; finish('sl'); } else if (o.tp && b.h >= st.tp) { st.now = st.tp; finish('tp'); }
      else if (st.i >= st.next.length) finish('end'); else draw();
    }
    function finish(why) {
      clearInterval(timer); st.mode = 'over'; st.why = why; st.pl = pl(); draw();
      const how = { sl: 'Price reached your stop loss, so the trade closed by itself.', tp: 'Price reached your take profit, so the trade closed by itself.', hand: 'You closed it yourself.', end: 'The example chart ends here, so the trade is closed.' }[why];
      say.innerHTML = how + ' Result: <b class="' + (st.pl >= 0 ? 'up' : 'dn') + '">' + signed(st.pl) + '</b>. ' + (o.end ? o.end(st) : '');
      buttons([['Try another chart', () => { round++; setup(); }, 'ghost']]);
      done();
    }
    if (o.sl || o.tp) dragLines(box, () => st, (k, p) => { if (st.mode !== 'set') return; st[k] = k === 'sl' ? clamp(p, 95.6, 99.6) : clamp(p, 100.4, 104.4); draw(); });
    setup();
  }

  // ---------- one small thing to try per explanation ----------
  function tryCandle(el, done) {
    let b, sc = scale({ lo: 94, hi: 106, slots: 3 }), touched;
    el.innerHTML = '<div class="exbox exgrab" tabindex="0" role="slider" aria-label="Price" aria-orientation="vertical"></div><p class="exsay" aria-live="polite"></p><div class="exbtns"></div>';
    const box = el.querySelector('.exbox'), say = el.querySelector('.exsay'), btns = el.querySelector('.exbtns');
    const reset = () => { b = { o: 100, c: 100, h: 100, l: 100 }; touched = false; draw(); };
    function draw() {
      const y = sc.y, x = sc.x(1), t = (p, s, side, dy) => '<text x="' + (x + side * 46) + '" y="' + (y(p) + 4 + (dy || 0)).toFixed(1) + '" text-anchor="' + (side > 0 ? 'start' : 'end') + '" class="exlab">' + s + '</text>';
      let h = candle(b, x, 60, y);
      h += t(b.o, 'Open', -1) + t(b.c, 'Close', 1, b.c < b.o ? 13 : -10);
      if (b.h - Math.max(b.o, b.c) > 0.9) h += '<text x="' + x + '" y="' + (y(b.h) - 3).toFixed(1) + '" text-anchor="middle" class="exlab">High</text>';
      if (Math.min(b.o, b.c) - b.l > 0.9) h += '<text x="' + x + '" y="' + (y(b.l) + 12).toFixed(1) + '" text-anchor="middle" class="exlab">Low</text>';
      box.innerHTML = svg(h + line(b.c, y, 'var(--mu2)', b.c.toFixed(1)), 'One candle');
      box.setAttribute('aria-valuenow', b.c.toFixed(1));
      const red = b.c < b.o - 0.3, wick = b.h - Math.max(b.o, b.c) > 1.5;
      if (red && wick) { say.innerHTML = '<b>That’s it.</b> Price went up first, then fell below where it opened. The line on top is where it had been.'; btns.innerHTML = '<button class="btn ghost">New candle</button>'; btns.firstChild.onclick = reset; done(); }
      else { say.innerHTML = touched ? (b.c >= b.o ? 'The close is above the open, so the candle is <b class="up">rising</b>. Now pull the price below the open.' : 'The close is below the open, so the candle is <b class="dn">falling</b>. Push the price up high first, then below the open.') : 'Drag the price up and down on the chart. Can you make a falling candle with a long line on top?'; btns.innerHTML = ''; }
    }
    const move = (p) => { p = clamp(p, 94.8, 105.2); touched = true; b.c = p; b.h = Math.max(b.h, p); b.l = Math.min(b.l, p); draw(); };
    let on = false;
    box.onpointerdown = (e) => { on = true; try { box.setPointerCapture(e.pointerId); } catch (x) {} move(sc.price(at(box, e))); };
    box.onpointermove = (e) => { if (on) move(sc.price(at(box, e))); };
    box.onpointerup = box.onpointercancel = () => { on = false; };
    box.onkeydown = (e) => { const d = e.key === 'ArrowUp' ? 0.5 : e.key === 'ArrowDown' ? -0.5 : 0; if (d) { e.preventDefault(); move(b.c + d); } };
    reset();
  }
  // Row of options. pick(i) runs on tap; the first one starts selected.
  function chips(row, names, pick) {
    row.innerHTML = names.map((n) => '<button class="chip">' + n + '</button>').join('');
    const all = [...row.children], go = (i, tap) => { all.forEach((c, j) => { c.classList.toggle('on', i === j); c.setAttribute('aria-pressed', i === j); }); pick(i, tap); };
    all.forEach((c, i) => (c.onclick = () => go(i, true))); go(0, false);
  }
  const chipBox = (el) => { el.innerHTML = '<div class="chips"></div><div class="exbox"></div><p class="exsay" aria-live="polite"></p>'; return [el.querySelector('.chips'), el.querySelector('.exbox'), el.querySelector('.exsay')]; };
  function fit(list, slots) {
    const hi = Math.max(...list.map((b) => b.h)), lo = Math.min(...list.map((b) => b.l)), m = (hi - lo) * 0.09;
    return scale({ lo: lo - m, hi: hi + m, slots: slots || list.length });
  }
  function tryFrames(el, done) {
    const [row, box, say] = chipBox(el), seen = {};
    const closes = []; for (let i = 0; i < 60; i++) closes.push(100 + Math.sin(i / 8) * 1.6 + Math.sin(i / 2.3) * 0.5 + i * 0.03);
    const base = bars(100, closes, 5, 0.35), FR = [1, 5, 15];
    chips(row, ['1 minute', '5 minutes', '15 minutes'], (i) => {
      const g = group(base, FR[i]), sc = fit(base, g.length); seen[i] = 1;
      box.innerHTML = svg(g.map((b, j) => candle(b, sc.x(j), Math.min(sc.w, 26), sc.y)).join(''), 'One hour of prices');
      say.innerHTML = '<b>' + g.length + ' candles.</b> ' + ['Each one is a single minute.', 'Each one holds five of the 1 minute candles.', 'The same hour, with the small moves folded away.'][i];
      if (Object.keys(seen).length === 3) done();
    });
  }
  const SHAPES = [
    [[100, 101, 102, 101.4, 100.9, 102, 103.2, 104, 103.3, 102.7, 103.8, 105, 105.8, 105, 104.5, 105.6, 106.8], [2, 7, 12], [4, 9, 14], 'Each high is above the last high, and each low is above the last low. People call that an <b>uptrend</b>.'],
    [[106, 105, 104, 104.7, 105.2, 104, 102.8, 102, 102.8, 103.3, 102.2, 101, 100.2, 101, 101.5, 100.4, 99.2], [4, 9, 14], [2, 7, 12], 'Each high is below the last high, and each low is below the last low. People call that a <b>downtrend</b>.'],
    [[102, 103, 104, 103, 102, 101.2, 102.2, 103.3, 104.1, 103, 102, 101.1, 102, 103.2, 103.9, 102.9, 101.8], [2, 8, 14], [5, 11], 'The highs sit near one price and the lows near another. People call that a <b>range</b>.'],
    [[100, 101, 102, 101.4, 100.9, 102, 103.4, 104.4, 103.6, 102.8, 103.6, 104.3, 103.5, 102.9, 103.7, 104.2, 103.4], [], [], ''],
  ];
  function tryTrend(el, done) {
    const [row, box, say] = chipBox(el);
    const btns = document.createElement('div'); btns.className = 'exbtns'; el.appendChild(btns);
    chips(row, ['Rising', 'Falling', 'Sideways', 'You name it'], (i) => {
      const s = SHAPES[i], list = bars(s[0][0] - 0.6, s[0], 9 + i, 0.3), sc = fit(list);
      const path = (ix, top, col) => (ix.length ? '<path d="' + ix.map((j, k) => (k ? 'L' : 'M') + sc.x(j).toFixed(1) + ' ' + (sc.y(top ? list[j].h : list[j].l) + (top ? -6 : 6)).toFixed(1)).join('') + '" fill="none" stroke="' + col + '" stroke-width="1.5" stroke-dasharray="4 3"/>' : '');
      box.innerHTML = svg(list.map((b, j) => candle(b, sc.x(j), sc.w, sc.y)).join('') + path(s[1], true, 'var(--tx2)') + path(s[2], false, 'var(--tx2)'), 'Example chart');
      btns.innerHTML = '';
      if (i < 3) { say.innerHTML = s[3]; return; }
      say.innerHTML = 'What would you call this one?';
      btns.innerHTML = '<button class="btn ghost">Rising</button><button class="btn ghost">Sideways</button><button class="btn ghost">Both</button>';
      btns.querySelectorAll('button').forEach((b) => (b.onclick = () => { btns.innerHTML = ''; say.innerHTML = 'You said <b>' + b.textContent.toLowerCase() + '</b>. It rises on the left and moves sideways on the right. Two traders can look at this chart and name it differently, depending on how far back they look.'; done(); }));
    });
  }
  function trySpread(el, done) {
    let sp = 0.4;
    el.innerHTML = '<div class="exbox"></div><label class="exsl"><span>Spread</span><input type="range" min="0.1" max="1.5" step="0.1" value="0.4"><b></b></label><p class="exsay" aria-live="polite"></p><div class="exbtns"><button class="btn">Buy, then close right away</button></div>';
    const box = el.querySelector('.exbox'), r = el.querySelector('input'), say = el.querySelector('.exsay'), sc = scale({ lo: 97.6, hi: 101.6, slots: 16 }), list = bars(98.4, PAST, 11, 0.35);
    const draw = () => { box.innerHTML = svg(list.map((b, i) => candle(b, sc.x(i), sc.w, sc.y)).join('') + line(100 + sp / 2, sc.y, 'var(--up)', 'Buy') + line(100 - sp / 2, sc.y, 'var(--dn)', 'Sell'), 'Buy price and sell price'); el.querySelector('.exsl b').textContent = money(sp); };
    r.oninput = () => { sp = +r.value; draw(); say.textContent = ''; };
    el.querySelector('.btn').onclick = () => { say.innerHTML = 'You bought 10 units at ' + (100 + sp / 2).toFixed(2) + ' and sold them at ' + (100 - sp / 2).toFixed(2) + '. The chart didn’t move, and the result is <b class="dn">' + signed(-sp * 10) + '</b>. That is the spread.'; done(); };
    draw();
  }
  // Lot names with their share of a standard lot, and what they usually are for gold and for currency pairs.
  const LOTS = [['Micro', 0.01, '1 ounce of gold', '1,000 units of a currency'], ['Mini', 0.1, '10 ounces of gold', '10,000 units of a currency'], ['Standard', 1, '100 ounces of gold', '100,000 units of a currency']];
  function trySize(el, done) {
    // The size is kept in units, 100 to a lot like gold and the practice market.
    const st = { sl: 98, u: 10, sc: scale({ lo: 95.2, hi: 101.8, slots: 16 }) }, list = bars(98.2, PAST, 11), moved = {};
    el.innerHTML = '<div class="chips">' + LOTS.map((l, i) => '<button class="chip" data-lot="' + i + '">' + l[0] + ' ' + l[1].toFixed(2) + '</button>').join('') + '</div><div class="exbox"></div><label class="exsl"><span>Size</span><input type="range" min="1" max="100" step="1" value="10"><b></b></label><p class="muted sm exlot"></p><div class="exnums"></div><p class="exsay" aria-live="polite">Change the size, then drag the stop. Watch what each one does to the numbers.</p>';
    const box = el.querySelector('.exbox'), r = el.querySelector('input'), lots = [...el.querySelectorAll('[data-lot]')];
    const draw = () => {
      box.innerHTML = svg(list.map((b, i) => candle(b, st.sc.x(i), st.sc.w, st.sc.y)).join('') + line(100, st.sc.y, 'var(--mu2)', 'Entry') + line(st.sl, st.sc.y, 'var(--dn)', 'Stop', 'sl'), 'Entry and stop loss');
      const loss = st.u * (100 - st.sl), on = LOTS.findIndex((l) => Math.round(l[1] * 100) === st.u);
      lots.forEach((c, i) => { c.classList.toggle('on', i === on); c.setAttribute('aria-pressed', i === on); });
      el.querySelector('.exsl b').textContent = (st.u / 100).toFixed(2) + ' lots';
      el.querySelector('.exlot').textContent = on >= 0 ? 'One ' + LOTS[on][0].toLowerCase() + ' lot is usually ' + LOTS[on][2] + ', or ' + LOTS[on][3] + '.' : 'For gold, that is usually ' + st.u + ' ounces.';
      el.querySelector('.exnums').innerHTML = '<div><i>If price moves $1</i><b>' + money(st.u) + '</b></div><div><i>If the stop is hit</i><b class="dn">' + money(-loss) + '</b></div><div><i>Part of a $1,000 account</i><b>' + (loss / 10).toFixed(1) + '%</b></div>';
      if (moved.u && moved.sl) { el.querySelector('.exsay').innerHTML = 'The amount at risk is <b>size times the distance to the stop</b>. A far stop with a small size can risk the same as a close stop with a big size.'; done(); }
    };
    const size = (u) => { st.u = u; moved.u = 1; draw(); };
    r.oninput = () => size(+r.value);
    lots.forEach((c, i) => (c.onclick = () => { r.value = Math.round(LOTS[i][1] * 100); size(+r.value); }));
    dragLines(box, () => st, (k, p) => { st.sl = clamp(p, 95.6, 99.6); moved.sl = 1; draw(); });
    draw();
  }
  function tryLeverage(el, done) {
    el.innerHTML = '<div class="exlev"><div><i>Your money</i><span><u></u></span><b>$1,000</b></div><div><i>Biggest position</i><span><u></u></span><b></b></div><div><i>Loss if price moves 1% against it</i><span><u class="r"></u></span><b class="dn"></b></div></div><label class="exsl"><span>Leverage</span><input type="range" min="1" max="100" step="1" value="1"><b></b></label><p class="exsay" aria-live="polite"></p>';
    const r = el.querySelector('input'), bs = el.querySelectorAll('.exlev b'), us = el.querySelectorAll('.exlev u');
    const draw = () => {
      const x = +r.value, big = x * 1000, loss = x * 10;
      el.querySelector('.exsl b').textContent = x + 'x'; bs[1].textContent = '$' + big.toLocaleString('en-US'); bs[2].textContent = '-$' + loss.toLocaleString('en-US');
      us[0].style.width = '1%'; us[1].style.width = x + '%'; us[2].style.width = x + '%';
      el.querySelector('.exsay').innerHTML = x === 100 ? 'At 100x with the biggest position, a 1% move against you equals <b>the whole $1,000</b>.' : 'Slide it to 100x and watch the last number.';
      if (x === 100) done();
    };
    r.oninput = draw; draw();
  }
  function tryReview(el, done) {
    const A = bars(103, [102.2, 101.5, 101.9, 101.1, 100.4, 100, 100.4, 99.9, 99.3, 98.8], 4, 0.25), B = bars(100.6, [101, 100.7, 101.3, 101.8, 102.2, 102, 102.7, 103.2, 103.6, 104], 6, 0.25);
    const pic = (list, i) => { const s = scale({ lo: 98, hi: 104.8, slots: 14 }); return svg(list.map((b, j) => candle(b, s.x(j), s.w, s.y)).join('') + '<path d="M0 ' + s.y(100) + 'H' + (VW - 60) + '" stroke="var(--tx2)" stroke-width="2" stroke-dasharray="6 5"/><text x="' + (VW - 8) + '" y="' + (s.y(100) + 9) + '" text-anchor="end" class="exbig">100</text><circle cx="' + s.x(i).toFixed(1) + '" cy="' + s.y(list[i].c).toFixed(1) + '" r="7" fill="none" stroke="var(--tx)" stroke-width="2.5"/>', 'Finished trade'); };
    el.innerHTML = '<p class="explan">The plan says: <b>wait for price to come down to 100, then buy.</b> The circle is where each trade was opened.</p><div class="extwo"><button data-r="a">' + pic(A, 5) + '<span>Trade A <b class="dn">-$12.00</b></span></button><button data-r="b">' + pic(B, 4) + '<span>Trade B <b class="up">+$18.00</b></span></button></div><p class="exsay" aria-live="polite">Which one followed the plan?</p>';
    el.querySelectorAll('button').forEach((b) => (b.onclick = () => {
      el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      el.querySelector('.exsay').innerHTML = (b.dataset.r === 'a' ? '<b>Yes, trade A.</b>' : '<b>It was trade A.</b> Trade B was opened above 100, without waiting.') + ' A followed the plan and lost. B skipped the plan and won. The result and the decision are two separate things, and a review looks at both.'; done();
    }));
  }
  function tryPlan(el, done, cx) {
    el.innerHTML = '<label>I open a trade when</label><input data-k="steps" maxlength="120" placeholder="Your own words"><label>I stay out when</label><input data-k="avoid" maxlength="120" placeholder="Your own words"><p class="exsay" aria-live="polite">Not sure yet? Leave it empty. You can write it any time.</p><div class="exbtns"><button class="btn ghost" data-open>Open my plan</button><button class="btn" data-add>Add to my plan</button></div>';
    el.querySelector('[data-open]').onclick = () => { done(); cx.openPlan(); };
    el.querySelector('[data-add]').onclick = () => {
      const got = [...el.querySelectorAll('input')].map((i) => [i.dataset.k, i.value.trim()]).filter((x) => x[1]);
      if (!got.length) { el.querySelector('.exsay').textContent = 'Write something in one of the boxes first.'; return; }
      got.forEach((g) => cx.addPlan(g[0], g[1])); el.querySelectorAll('input').forEach((i) => { i.value = ''; });
      el.querySelector('.exsay').innerHTML = '<b>Added to your plan.</b> If you journal after every trade, Retest asks you about it each time. You can change or remove it in the Plan tab.'; done();
    };
  }

  // id, group, name, short line for the list, text above the chart, what the player tries, what stays their decision
  const LIST = [
    { id: 'candle', g: 'Reading the chart', n: 'Candles', s: 'What one bar on the chart shows', t: 'A candle shows what price did during a set amount of time. The thick part runs from the <b>open</b> to the <b>close</b>. The thin lines, called wicks, reach to the <b>highest</b> and <b>lowest</b> price.', go: tryCandle, u: 'A candle tells you what already happened. What you read into it is your call.' },
    { id: 'frames', g: 'Reading the chart', n: 'Timeframes', s: 'The same prices, zoomed in or out', t: 'The timeframe is how much time one candle covers. Below is <b>the same hour</b> of prices, drawn three ways. Tap all three.', go: tryFrames, u: 'Some traders use one timeframe, others compare several. You can switch any time.' },
    { id: 'trend', g: 'Reading the chart', n: 'Trends and ranges', s: 'Names for the direction of price', t: 'Price moves in waves. Traders compare the <b>highs</b> and <b>lows</b> of those waves to describe where it has been going.', go: tryTrend, u: 'These names describe the past. They don’t say what comes next.' },
    { id: 'sides', g: 'Placing a trade', n: 'Buying and selling', s: 'Long and short', t: '<b>Buy</b>, also called going long, earns when price goes up. <b>Sell</b>, also called going short, earns when price goes down. Either one loses when price goes the other way.', go: (el, d) => tradeTry(el, d, { info: () => 'Pick a side. You can’t see what comes next, just like in a real market.', end: (s) => 'The opposite side would have made <b>' + signed(-s.pl) + '</b>, before costs.' }), u: 'Buy, sell, or do nothing. Staying out is a decision too.' },
    { id: 'spread', g: 'Placing a trade', n: 'The spread', s: 'Why a trade starts slightly negative', t: 'There are always two prices. You buy at the higher one and sell at the lower one. The gap between them is the <b>spread</b>, and it’s a cost of trading.', go: trySpread, u: 'Some brokers also charge a commission. These costs apply to every trade, whichever way it goes.' },
    { id: 'stop', g: 'Placing a trade', n: 'Stop loss', s: 'A line that closes a losing trade', t: 'A stop loss is a price you choose in advance. If price reaches it, the trade closes by itself. In a fast market it can close at a worse price than your line.', go: (el, d) => tradeTry(el, d, { dir: 1, sl: 1, info: (s, u) => 'You’re buying. Drag the <b class="dn">stop</b>. If it’s hit here, you lose <b>' + money(u * (100 - s.sl)) + '</b>.', end: (s) => (s.why === 'sl' ? 'After that, price could go anywhere, including back up.' : 'The stop wasn’t reached this time.') }), u: 'With the same size, a close stop loses less, but small moves reach it more often. A far stop leaves more room and loses more when it’s hit. Where it goes is your decision.' },
    { id: 'target', g: 'Placing a trade', n: 'Take profit', s: 'A line that closes a winning trade', t: 'A take profit works like a stop loss on the other side. If price reaches it, the trade closes with that profit.', go: (el, d) => tradeTry(el, d, { dir: 1, tp: 1, first: 2, info: (s, u) => 'You’re buying. Drag the <b class="up">target</b>. If price gets there, you make <b>' + money(u * (s.tp - 100)) + '</b>.', end: (s) => (s.why === 'tp' ? 'If price keeps rising after that, the trade is no longer part of it.' : 'The target wasn’t reached this time.') }), u: 'Some traders always set one. Others close by hand while they watch the chart. Both are ways to trade.' },
    { id: 'size', g: 'The numbers', n: 'Position size and risk', s: 'Micro, mini and standard lots', t: 'Size is how much you buy or sell, counted in <b>lots</b>. A <b>standard</b> lot is 1.00, a <b>mini</b> lot is 0.10 and a <b>micro</b> lot is 0.01. Your <b>risk</b> is what you’d lose if the stop is hit.', go: trySize, u: 'How much of your account you put at risk is yours to decide.' },
    { id: 'rr', g: 'The numbers', n: 'Risk and reward', s: 'What you could lose against what you could make', t: 'Compare the distance to your stop with the distance to your target. Risking $10 to make $20 is written as <b>1 to 2</b>. You’ll also see it as <b>2R</b>, where R is the amount you risked.', go: (el, d) => tradeTry(el, d, { dir: 1, sl: 1, tp: 1, first: 3, info: (s, u) => { const k = (s.tp - 100) / (100 - s.sl); return 'Drag both lines. Risk <b class="dn">' + money(u * (100 - s.sl)) + '</b>, reward <b class="up">' + money(u * (s.tp - 100)) + '</b>: <b>1 to ' + k.toFixed(1) + '</b>. To break even at this ratio, about <b>' + Math.round(100 / (1 + k)) + ' of 100</b> trades have to win, before costs.'; } }), u: 'A far target pays more and is reached less often. A close one is the other way around. You pick the mix.' },
    { id: 'lev', g: 'The numbers', n: 'Leverage', s: 'Trading with more than you have', t: 'Leverage lets you open a position bigger than your account. Your broker sets aside part of your money for it, called <b>margin</b>. Gains and losses count on the full position.', go: tryLeverage, u: 'Leverage only sets how big a position can get. How big yours is stays your choice.' },
    { id: 'plan', g: 'Your decisions', n: 'A trading plan', s: 'Your own rules, written down', t: 'A plan is what you decided <b>before</b> the chart started moving. It can be one sentence. Retest never writes it for you. It only shows you how your trades compare to it.', go: tryPlan, u: 'It’s your plan, so it can change whenever you change your mind.' },
    { id: 'review', g: 'Your decisions', n: 'Looking back at a trade', s: 'The result and the decision', t: 'After a trade, you can look at two things: <b>what it made or lost</b>, and <b>how you decided</b>. They don’t always match.', go: tryReview, u: 'What you learn from a trade, and what you change, is up to you.' },
  ];

  const TICK = '<svg class="extick" viewBox="0 0 24 24" aria-label="Done"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CHEV = '<svg class="rchev" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 7l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 7l-5 5 5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CLOSE = '<button class="exx" data-x aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></button>';

  // cx (from app.js): gold(id) = html for the gold still to earn there, or ''; show(html) opens the sheet and returns it, close(), isDone(id), setDone(id), openPlan(), addPlan(kind, text)
  function openList(cx) {
    const n = LIST.filter((x) => cx.isDone(x.id)).length;
    let h = '<div class="exhead"><h3>Explanations</h3>' + CLOSE + '</div><p class="muted exsub">What each part of trading is, with something to try. How you trade is up to you.' + (n ? ' <span>' + n + ' of ' + LIST.length + ' tried.</span>' : '') + '</p>', g = '';
    LIST.forEach((x) => { if (x.g !== g) { h += (g ? '</div>' : '') + '<h4>' + x.g + '</h4><div class="exlist">'; g = x.g; } h += '<button data-ex="' + x.id + '"><span><b>' + x.n + '</b><i>' + x.s + '</i></span>' + cx.gold(x.id) + (cx.isDone(x.id) ? TICK : '') + CHEV + '</button>'; });
    const el = cx.show(h + '</div>');
    el.querySelector('[data-x]').onclick = cx.close;
    el.querySelectorAll('[data-ex]').forEach((b) => (b.onclick = () => openOne(cx, b.dataset.ex)));
  }
  function openOne(cx, id) {
    const i = LIST.findIndex((x) => x.id === id), x = LIST[i], nx = LIST[i + 1];
    const el = cx.show('<div class="exhead"><button class="backbtn" data-back>' + BACK + 'Explanations</button>' + CLOSE + '</div><h3>' + x.n + '</h3><p class="extext">' + x.t + '</p><div class="extry"></div>' +
      '<div class="exup"><b>Up to you</b><p>' + x.u + '</p></div><button class="btn big' + (cx.isDone(id) ? '' : ' ghost') + '" data-next>' + (nx ? 'Next: ' + nx.n : 'Back to the list') + '</button>');
    el.scrollTop = 0;
    el.querySelector('[data-x]').onclick = cx.close;
    el.querySelector('[data-back]').onclick = () => openList(cx);
    const next = el.querySelector('[data-next]'); next.onclick = () => (nx ? openOne(cx, nx.id) : openList(cx));
    x.go(el.querySelector('.extry'), () => { next.classList.remove('ghost'); cx.setDone(id); }, cx);
  }
  window.RTEXPLAIN = { LIST, openList, openOne };
})();
