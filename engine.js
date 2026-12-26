/* Retest engine: data, candle aggregation, trade simulation, process scoring. No DOM. */
(function (root) {
  'use strict';
  const SPREAD = 0.30;   // USD per oz, applied half each side on market entry/exit
  const LEV = 20;
  // SC: integer price scale of the loaded data (100 = prices stored in cents, 2 decimals).
  // DEC: decimals shown. UNIT: what one position unit is called. PK: how this market's
  // prices compare to gold's (spreads, slippage and swaps are defined in gold dollars).
  const E = { SPREAD, LEV, SC: 100, DEC: 2, UNIT: 'oz', PK: 1, IVL: 1, LOT: 100, LOTN: '100 oz' }; // LOT: units in one lot (commission is per lot) // IVL: minutes per candle
  E.rp = (p) => Math.round(p * E.SC) / E.SC;
  let A = null, N = 0;   // interleaved Int32: t(min), o, h, l, c (cents), vol

  E.setBuffers = function (bufs) {
    let total = 0;
    for (const b of bufs) total += b.byteLength / 4;
    A = new Int32Array(total);
    let o = 0;
    for (const b of bufs) { A.set(new Int32Array(b), o); o += b.byteLength / 4; }
    N = total / 6;
  };
  E.n = () => N;
  E.t = (i) => A[i * 6];
  E.bar = (i) => ({ t: A[i * 6], o: A[i * 6 + 1] / E.SC, h: A[i * 6 + 2] / E.SC, l: A[i * 6 + 3] / E.SC, c: A[i * 6 + 4] / E.SC, v: A[i * 6 + 5] });
  E.close = (i) => A[i * 6 + 4] / E.SC;

  // largest index with t <= tmin, or -1
  E.find = function (tmin) {
    let lo = 0, hi = N - 1, ans = -1;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      if (A[m * 6] <= tmin) { ans = m; lo = m + 1; } else hi = m - 1;
    }
    return ans;
  };

  // last `count` candles of timeframe tf (minutes) ending at 1m index `end` (inclusive)
  E.candles = function (tf, end, count) {
    const out = [];
    let i = end, curB = null, c = null;
    while (i >= 0) {
      const b = Math.floor(A[i * 6] / tf);
      if (b !== curB) {
        if (c) { out.push(c); if (out.length >= count) { c = null; break; } }
        curB = b;
        c = { time: b * tf * 60, open: A[i * 6 + 1] / E.SC, high: A[i * 6 + 2] / E.SC, low: A[i * 6 + 3] / E.SC, close: A[i * 6 + 4] / E.SC, volume: A[i * 6 + 5] };
      } else {
        c.open = A[i * 6 + 1] / E.SC;
        c.volume += A[i * 6 + 5];
        const h = A[i * 6 + 2] / E.SC, l = A[i * 6 + 3] / E.SC;
        if (h > c.high) c.high = h;
        if (l < c.low) c.low = l;
      }
      i--;
    }
    if (c) out.push(c);
    out.reverse();
    return out;
  };

  // fold 1m bar i into running candle c (or start a new one)
  E.mergeBar = function (c, tf, i) {
    const b = E.bar(i);
    const time = Math.floor(b.t / tf) * tf * 60;
    if (c && c.time === time) {
      if (b.h > c.high) c.high = b.h;
      if (b.l < c.low) c.low = b.l;
      c.close = b.c;
      c.volume += b.v;
      return c;
    }
    return { time, open: b.o, high: b.h, low: b.l, close: b.c, volume: b.v };
  };


  // ---- indicators (inputs: array of candles {time,open,high,low,close,volume}) ----
  E.sma = function (cs, p) {
    const out = []; let sum = 0;
    for (let i = 0; i < cs.length; i++) {
      sum += cs[i].close; if (i >= p) sum -= cs[i - p].close;
      if (i >= p - 1) out.push({ time: cs[i].time, value: sum / p });
    }
    return out;
  };
  E.ema = function (cs, p) {
    const out = [], k = 2 / (p + 1); let e = 0;
    for (let i = 0; i < cs.length; i++) {
      if (i < p - 1) { e += cs[i].close; continue; }
      if (i === p - 1) { e = (e + cs[i].close) / p; } else e = cs[i].close * k + e * (1 - k);
      out.push({ time: cs[i].time, value: e });
    }
    return out;
  };
  E.bb = function (cs, p, m) {
    const mid = [], up = [], lo = [];
    for (let i = p - 1; i < cs.length; i++) {
      let s = 0; for (let j = i - p + 1; j <= i; j++) s += cs[j].close;
      const mean = s / p; let v = 0; for (let j = i - p + 1; j <= i; j++) v += (cs[j].close - mean) * (cs[j].close - mean);
      const sd = Math.sqrt(v / p), t = cs[i].time;
      mid.push({ time: t, value: mean }); up.push({ time: t, value: mean + m * sd }); lo.push({ time: t, value: mean - m * sd });
    }
    return { mid, up, lo };
  };
  E.rsi = function (cs, p) {
    const out = []; let ag = 0, al = 0;
    for (let i = 1; i < cs.length; i++) {
      const d = cs[i].close - cs[i - 1].close, g = d > 0 ? d : 0, l = d < 0 ? -d : 0;
      if (i <= p) { ag += g / p; al += l / p; if (i < p) continue; }
      else { ag = (ag * (p - 1) + g) / p; al = (al * (p - 1) + l) / p; }
      out.push({ time: cs[i].time, value: al === 0 ? 100 : 100 - 100 / (1 + ag / al) });
    }
    return out;
  };
  // session VWAP, resets each UTC day
  E.vwap = function (cs) {
    const out = []; let day = -1, pv = 0, vv = 0;
    for (const c of cs) {
      const d = Math.floor(c.time / 86400);
      if (d !== day) { day = d; pv = 0; vv = 0; }
      const v = c.volume || 1; pv += (c.high + c.low + c.close) / 3 * v; vv += v;
      out.push({ time: c.time, value: pv / vv });
    }
    return out;
  };

  // ---- sizing & trades ----
  E.size = function (balance, riskPct, entry, sl) {
    const dist = Math.abs(entry - sl);
    if (!(dist > 0) || !(balance > 0)) return { units: 0, riskUsd: 0, notional: 0, margin: 0, capped: false, dist };
    const riskWanted = balance * riskPct / 100;
    let units = riskWanted / dist;
    const maxUnits = balance * E.LEV / entry;
    let capped = false;
    if (units > maxUnits) { units = maxUnits; capped = true; }
    units = Math.floor(units * 100) / 100;
    return { units, riskUsd: units * dist, notional: units * entry, margin: units * entry / E.LEV, capped, dist };
  };

  // rollover swap + commission for a trade closed (or floating) at minute t
  E.fees = function (tr, t) {
    const c = tr.cond; if (!c) return 0;
    let f = (c.comm || 0) * tr.units / (E.LOT || 100);
    if (c.swap) {
      let n = 0;
      for (let d = Math.floor(tr.t0 / 1440); d <= Math.floor(t / 1440); d++) {
        const r = d * 1440 + 1320; if (!(r > tr.t0 && r <= t)) continue;
        const w = (d + 4) % 7; if (w === 5 || w === 6) continue;
        n += w === 3 ? 3 : 1;
      }
      f += n * tr.units * (tr.dir > 0 ? c.swapL : c.swapS);
    }
    return f;
  };
  E.openTrade = function (o) {
    const entry = o.price + (o.dir > 0 ? E.SPREAD / 2 : -E.SPREAD / 2) + o.dir * (o.slip || 0);
    // SL/TP are optional: sl may be null (no line, no auto-exit). Sizing still uses a risk
    // distance either way -- the plan's risk % stays meaningful even with no literal stop.
    const sl = o.sl == null ? null : o.sl;
    const sizeSl = sl != null ? sl : (o.sizeSl != null ? o.sizeSl : entry);
    // o.units: size typed by the trader in the order panel. Without it the size follows from the risk %.
    const sz = o.units != null ? { units: o.units, riskUsd: o.units * Math.abs(entry - sizeSl), capped: false } : E.size(o.balance, o.riskPct, entry, sizeSl);
    return {
      id: Date.now() + '-' + Math.floor(Math.random() * 1e6),
      dir: o.dir, t0: o.t, entry, sl, sl0: sl, tp: o.tp || null, units: sz.units,
      riskUsd: sz.riskUsd, riskPct: o.riskPct, capped: sz.capped, cond: o.cond || null, slipIn: o.slip || 0,
      rr0: (o.tp && sl != null) ? Math.abs(o.tp - entry) / Math.abs(entry - sl) : 0,
      check: o.check, note: o.note || '', ctx: o.ctx || {}, widened: false, moved: false,
    };
  };

  E.setStop = function (tr, newSl) {
    if (newSl == null) { tr.moved = true; tr.sl = null; return; }
    if (tr.sl == null) { tr.sl = newSl; tr.moved = true; return; }
    const oldDist = Math.abs(tr.entry - tr.sl), newDist = Math.abs(tr.entry - newSl);
    const worse = tr.dir > 0 ? newSl < tr.sl : newSl > tr.sl;
    if (worse && newDist > oldDist) tr.widened = true;
    if (newSl !== tr.sl) tr.moved = true;
    tr.sl = newSl;
  };

  // check bar i against open trade; returns {price, reason} or null
  E.stepTrade = function (tr, i) {
    const b = E.bar(i);
    if (tr.dir > 0) {
      if (tr.sl != null && b.l <= tr.sl) return { price: Math.min(b.o, tr.sl), reason: 'SL' };
      if (tr.tp && b.h >= tr.tp) return { price: Math.max(b.o, tr.tp), reason: 'TP' };
    } else {
      if (tr.sl != null && b.h >= tr.sl) return { price: Math.max(b.o, tr.sl), reason: 'SL' };
      if (tr.tp && b.l <= tr.tp) return { price: Math.min(b.o, tr.tp), reason: 'TP' };
    }
    return null;
  };

  E.floating = function (tr, price) {
    const exit = price - tr.dir * E.SPREAD / 2;
    return tr.units * (exit - tr.entry) * tr.dir - E.fees(tr, E.nowT || tr.t0);
  };

  E.closeTrade = function (tr, price, t, reason, slip) {
    const mkt = reason !== 'SL' && reason !== 'TP';
    const exit = (mkt ? price - tr.dir * E.SPREAD / 2 : price) - tr.dir * (slip || 0);
    tr.exit = exit; tr.t1 = t; tr.reason = reason; tr.slip = slip || 0;
    tr.fees = E.fees(tr, t);
    tr.pnl = tr.units * (exit - tr.entry) * tr.dir - tr.fees;
    tr.r = tr.riskUsd > 0 ? tr.pnl / tr.riskUsd : 0;
    return tr;
  };

  // ---- process scoring ----
  // checklist completeness = steps + must-have confluences + no-go list (optional confluences are bonus only)
  E.completeness = function (plan, check) {
    let got = 0, tot = 0;
    plan.steps.forEach((_, i) => { tot += 1; if (check.steps[i]) got += 1; });
    plan.conf.forEach((c, i) => { if (c.required) { tot += 1; if (check.conf[i]) got += 1; } });
    plan.avoid.forEach((_, i) => { tot += 1; if (check.avoid[i]) got += 1; });
    return tot ? got / tot : 1;
  };

  E.adherence = function (tr, plan) {
    const comp = E.completeness(plan, tr.check);
    const riskOk = tr.riskPct <= plan.risk.pct + 1e-9;
    // No TP was ever set for this trade -> there's no target to grade R:R against; not applicable (null), not a fail.
    const rrOk = tr.tp == null ? null : tr.rr0 >= plan.risk.minRR - 1e-9;
    const limitsOk = !tr.ctx.overTrades && !tr.ctx.dailyBreach;
    const stopOk = !tr.widened;
    // A manual close is "clean" when there was never a mechanical SL/TP to hit in the first place.
    const exitClean = tr.reason === 'SL' || tr.reason === 'TP' || (tr.sl == null && tr.tp == null && tr.reason === 'MANUAL');
    const rrPass = rrOk === null ? true : rrOk;
    let level;
    if (comp >= 1 && riskOk && rrPass && limitsOk && stopOk) level = 2;
    else if (comp < 0.5 || !stopOk) level = 0;
    else level = 1;
    return { comp, riskOk, rrOk, limitsOk, stopOk, exitClean, level };
  };

  // Every point is intentional: 1 point per item, honesty graded 0-2 on its own.
  E.scoreTrade = function (tr, plan, review) {
    const a = E.adherence(tr, plan), ck = tr.check, rows = [];
    const add = (label, got, max, bonus) => rows.push({ label, got, max, bonus: !!bonus });
    plan.steps.forEach((s, i) => add('Step: ' + s, ck.steps[i] ? 1 : 0, 1));
    const must = plan.conf.map((c, i) => [c, i]).filter((x) => x[0].required);
    if (must.length) add('Must-have confluences (all)', must.every((x) => ck.conf[x[1]]) ? 1 : 0, 1);
    if (plan.avoid.length) add('Avoided your no-go list (all)', plan.avoid.every((_, i) => ck.avoid[i]) ? 1 : 0, 1);
    add('Risk size within plan', a.riskOk ? 1 : 0, 1);
    if (a.rrOk !== null) add('Reward : risk met', a.rrOk ? 1 : 0, 1);
    add('Daily limits respected', a.limitsOk ? 1 : 0, 1);
    add('Clean exit, no stop widening', a.stopOk ? 1 : 0, 1);
    const base = rows.reduce((s, r) => s + r.got, 0), max = rows.reduce((s, r) => s + r.max, 0);
    const bonusRows = plan.conf.map((c, i) => [c, i]).filter((x) => !x[0].required && ck.conf[x[1]]);
    bonusRows.forEach((x) => add('Bonus: ' + (x[0].name || (E.confName ? E.confName(x[0]) : x[0].id)), 1, 1, true));
    const bonus = bonusRows.length;
    const mistake = base < max;
    const said = review.followed; // yes = no mistake claimed, partly/no = admits one
    let honesty, verdict;
    if (!mistake) { if (said === 'yes') { honesty = 2; verdict = 'clean'; } else { honesty = 1; verdict = 'harsh'; } }
    else if (said === 'yes') { honesty = 0; verdict = 'overclaimed'; }
    else { honesty = 1; verdict = 'accountable'; }
    return { total: base, max, bonus, honesty, rows, mistake, adherence: a, verdict, parts: {} };
  };

  // Level curve (Adrian 2026-12-18): quick early levels, an average trader hits about level 20
  // around the time they rank up from E to D on the Bounty Board (~55 reviewed trades at ~50 XP).
  // XP needed for level lv = 5n(n+10) with n = lv-1: L2 55, L5 280, L10 855, L15 1730, L20 2755.
  // Saved XP is kept as is, so existing players only ever go up a level, never down.
  E.xpForLevel = (lv) => { const n = Math.max(0, lv - 1); return 5 * n * (n + 10); };
  E.levelFor = (xp) => {
    xp = Math.max(0, +xp || 0);
    let lv = Math.floor(Math.sqrt(25 + xp / 5) - 5) + 1;
    while (lv > 1 && E.xpForLevel(lv) > xp) lv--;
    while (E.xpForLevel(lv + 1) <= xp) lv++;
    return lv;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = E; else root.Engine = E;
})(typeof window !== 'undefined' ? window : globalThis);
