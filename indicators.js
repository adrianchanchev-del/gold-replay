/* Retest indicators: standard, public-domain formulas. Each one says what it needs (inputs), what it draws
   (outputs) and where (on the price chart or in its own pane below). Candles: {time, open, high, low, close, volume}. */
(function () {
  'use strict';
  const pt = (c, v) => ({ time: c.time, value: v });
  const src = (cs, s) => cs.map((c) => s === 'open' ? c.open : s === 'high' ? c.high : s === 'low' ? c.low : s === 'hl2' ? (c.high + c.low) / 2 : s === 'hlc3' ? (c.high + c.low + c.close) / 3 : c.close);
  // moving averages over a plain number array; null until there is enough data
  function sma(a, p) { const o = new Array(a.length).fill(null); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= p) s -= a[i - p]; if (i >= p - 1) o[i] = s / p; } return o; }
  function ema(a, p, start) {
    const o = new Array(a.length).fill(null), k = 2 / (p + 1); let e = null, s = 0, n = 0;
    for (let i = start || 0; i < a.length; i++) {
      if (a[i] == null) continue;
      if (e == null) { s += a[i]; n++; if (n === p) { e = s / p; o[i] = e; } continue; }
      e = a[i] * k + e * (1 - k); o[i] = e;
    }
    return o;
  }
  function rma(a, p) { // Wilder's smoothing
    const o = new Array(a.length).fill(null); let r = null, s = 0, n = 0;
    for (let i = 0; i < a.length; i++) { if (a[i] == null) continue; if (r == null) { s += a[i]; n++; if (n === p) { r = s / p; o[i] = r; } continue; } r = (r * (p - 1) + a[i]) / p; o[i] = r; }
    return o;
  }
  function wma(a, p) { const o = new Array(a.length).fill(null), d = p * (p + 1) / 2; for (let i = p - 1; i < a.length; i++) { let s = 0; for (let j = 0; j < p; j++) s += a[i - j] * (p - j); o[i] = s / d; } return o; }
  function stdev(a, p) { const m = sma(a, p), o = new Array(a.length).fill(null); for (let i = p - 1; i < a.length; i++) { let v = 0; for (let j = i - p + 1; j <= i; j++) v += (a[j] - m[i]) ** 2; o[i] = Math.sqrt(v / p); } return o; }
  function hh(a, p) { const o = new Array(a.length).fill(null); for (let i = p - 1; i < a.length; i++) { let m = -Infinity; for (let j = i - p + 1; j <= i; j++) m = Math.max(m, a[j]); o[i] = m; } return o; }
  function ll(a, p) { const o = new Array(a.length).fill(null); for (let i = p - 1; i < a.length; i++) { let m = Infinity; for (let j = i - p + 1; j <= i; j++) m = Math.min(m, a[j]); o[i] = m; } return o; }
  function tr(cs) { return cs.map((c, i) => i ? Math.max(c.high - c.low, Math.abs(c.high - cs[i - 1].close), Math.abs(c.low - cs[i - 1].close)) : c.high - c.low); }
  const ser = (cs, a) => { const o = []; for (let i = 0; i < cs.length; i++) if (a[i] != null && isFinite(a[i])) o.push(pt(cs[i], a[i])); return o; };
  const ma = (t, a, p) => t === 'EMA' ? ema(a, p) : t === 'WMA' ? wma(a, p) : t === 'RMA' ? rma(a, p) : sma(a, p);

  const SRC = ['close', 'open', 'high', 'low', 'hl2', 'hlc3'], MAT = ['SMA', 'EMA', 'WMA', 'RMA'];
  const N = (k, label, def, min, max, step) => ({ k, label, def, min: min == null ? 1 : min, max: max == null ? 500 : max, step: step || 1 });
  const C = (k, label, def, opts) => ({ k, label, def, opts });
  const L = (k, label, color, x) => Object.assign({ k, label, color, kind: 'line' }, x || {});
  const Hs = (k, label, color, x) => Object.assign({ k, label, color, kind: 'hist' }, x || {});

  const DEFS = [
    // ---- trend (on the price chart) ----
    { id: 'sma', name: 'Moving Average (SMA)', short: 'SMA', cat: 'Trend', pane: 'main', inputs: [N('len', 'Length', 50), C('src', 'Source', 'close', SRC)], outs: [L('v', 'Line', '#4f8cff')],
      calc: (cs, i) => ({ v: ser(cs, sma(src(cs, i.src), i.len)) }) },
    { id: 'ema', name: 'Exponential Moving Average (EMA)', short: 'EMA', cat: 'Trend', pane: 'main', inputs: [N('len', 'Length', 20), C('src', 'Source', 'close', SRC)], outs: [L('v', 'Line', '#e6c14b')],
      calc: (cs, i) => ({ v: ser(cs, ema(src(cs, i.src), i.len)) }) },
    { id: 'wma', name: 'Weighted Moving Average (WMA)', short: 'WMA', cat: 'Trend', pane: 'main', inputs: [N('len', 'Length', 20), C('src', 'Source', 'close', SRC)], outs: [L('v', 'Line', '#5ad1c4')],
      calc: (cs, i) => ({ v: ser(cs, wma(src(cs, i.src), i.len)) }) },
    { id: 'hma', name: 'Hull Moving Average', short: 'HMA', cat: 'Trend', pane: 'main', inputs: [N('len', 'Length', 21, 2), C('src', 'Source', 'close', SRC)], outs: [L('v', 'Line', '#ff9f43')],
      calc: (cs, i) => { const a = src(cs, i.src), h = Math.max(1, Math.floor(i.len / 2)), w1 = wma(a, h), w2 = wma(a, i.len), d = a.map((_, j) => (w1[j] == null || w2[j] == null ? null : 2 * w1[j] - w2[j])); const f = d.findIndex((x) => x != null); const sub = f < 0 ? [] : wma(d.slice(f), Math.max(1, Math.round(Math.sqrt(i.len)))); return { v: ser(cs, d.map((_, j) => (j < f ? null : sub[j - f]))) }; } },
    { id: 'vwap', name: 'VWAP (resets daily)', short: 'VWAP', cat: 'Trend', pane: 'main', inputs: [], outs: [L('v', 'VWAP', '#ff9f43')],
      calc: (cs) => { const o = []; let day = -1, pv = 0, vv = 0; cs.forEach((c) => { const d = Math.floor(c.time / 86400); if (d !== day) { day = d; pv = 0; vv = 0; } const v = c.volume || 1; pv += (c.high + c.low + c.close) / 3 * v; vv += v; o.push(pt(c, pv / vv)); }); return { v: o }; } },
    { id: 'ichimoku', name: 'Ichimoku Cloud', short: 'Ichimoku', cat: 'Trend', pane: 'main', inputs: [N('conv', 'Conversion line', 9), N('base', 'Base line', 26), N('spanb', 'Span B', 52)],
      outs: [L('conv', 'Conversion', '#4f8cff'), L('base', 'Base', '#ef5350'), L('a', 'Span A', '#26a69a', { alpha: 0.7 }), L('b', 'Span B', '#ef5350', { alpha: 0.5 })],
      calc: (cs, i) => { const H = cs.map((c) => c.high), Lo = cs.map((c) => c.low), mid = (p) => { const a = hh(H, p), b = ll(Lo, p); return a.map((x, j) => (x == null ? null : (x + b[j]) / 2)); }; const cv = mid(i.conv), bs = mid(i.base), sa = cv.map((x, j) => (x == null || bs[j] == null ? null : (x + bs[j]) / 2)), sb = mid(i.spanb); return { conv: ser(cs, cv), base: ser(cs, bs), a: ser(cs, sa), b: ser(cs, sb) }; } },
    { id: 'psar', name: 'Parabolic SAR', short: 'SAR', cat: 'Trend', pane: 'main', inputs: [N('start', 'Start', 0.02, 0.001, 1, 0.001), N('inc', 'Step', 0.02, 0.001, 1, 0.001), N('max', 'Maximum', 0.2, 0.01, 1, 0.01)], outs: [L('v', 'SAR', '#c792ea', { dots: true })],
      calc: (cs, i) => { const o = []; if (cs.length < 2) return { v: o }; let up = cs[1].close >= cs[0].close, af = i.start, ep = up ? cs[0].high : cs[0].low, sar = up ? cs[0].low : cs[0].high;
        for (let j = 1; j < cs.length; j++) { const c = cs[j]; sar = sar + af * (ep - sar);
          if (up) { sar = Math.min(sar, cs[j - 1].low, j > 1 ? cs[j - 2].low : cs[j - 1].low); if (c.low < sar) { up = false; sar = ep; ep = c.low; af = i.start; } else if (c.high > ep) { ep = c.high; af = Math.min(i.max, af + i.inc); } }
          else { sar = Math.max(sar, cs[j - 1].high, j > 1 ? cs[j - 2].high : cs[j - 1].high); if (c.high > sar) { up = true; sar = ep; ep = c.high; af = i.start; } else if (c.low < ep) { ep = c.low; af = Math.min(i.max, af + i.inc); } }
          o.push(pt(c, sar)); } return { v: o }; } },
    { id: 'supertrend', name: 'Supertrend', short: 'Supertrend', cat: 'Trend', pane: 'main', inputs: [N('len', 'ATR length', 10), N('mult', 'Multiplier', 3, 0.1, 20, 0.1)], outs: [L('up', 'Up trend', '#26a69a'), L('dn', 'Down trend', '#ef5350')],
      calc: (cs, i) => { const at = rma(tr(cs), i.len), up = [], dn = []; let fu = null, fl = null, dir = 1;
        cs.forEach((c, j) => { if (at[j] == null) return; const m = (c.high + c.low) / 2, bu = m + i.mult * at[j], bl = m - i.mult * at[j], pc = j ? cs[j - 1].close : c.close;
          fu = fu == null || bu < fu || pc > fu ? bu : fu; fl = fl == null || bl > fl || pc < fl ? bl : fl;
          if (dir === 1 && c.close < fl) dir = -1; else if (dir === -1 && c.close > fu) dir = 1;
          if (dir === 1) { up.push(pt(c, fl)); dn.push({ time: c.time }); } else { dn.push(pt(c, fu)); up.push({ time: c.time }); } });
        return { up, dn }; } },
    // ---- volatility ----
    { id: 'bb', name: 'Bollinger Bands', short: 'BB', cat: 'Volatility', pane: 'main', inputs: [N('len', 'Length', 20, 2), N('mult', 'Std dev', 2, 0.1, 10, 0.1), C('src', 'Source', 'close', SRC)],
      outs: [L('up', 'Upper', '#9b8cff'), L('mid', 'Basis', '#9b8cff', { dash: true }), L('lo', 'Lower', '#9b8cff')],
      calc: (cs, i) => { const a = src(cs, i.src), m = sma(a, i.len), s = stdev(a, i.len); return { up: ser(cs, m.map((x, j) => (x == null ? null : x + i.mult * s[j]))), mid: ser(cs, m), lo: ser(cs, m.map((x, j) => (x == null ? null : x - i.mult * s[j]))) }; } },
    { id: 'kc', name: 'Keltner Channels', short: 'KC', cat: 'Volatility', pane: 'main', inputs: [N('len', 'Length', 20), N('mult', 'Multiplier', 2, 0.1, 10, 0.1)], outs: [L('up', 'Upper', '#5ad1c4'), L('mid', 'Basis', '#5ad1c4', { dash: true }), L('lo', 'Lower', '#5ad1c4')],
      calc: (cs, i) => { const m = ema(src(cs, 'close'), i.len), a = rma(tr(cs), i.len); return { up: ser(cs, m.map((x, j) => (x == null || a[j] == null ? null : x + i.mult * a[j]))), mid: ser(cs, m), lo: ser(cs, m.map((x, j) => (x == null || a[j] == null ? null : x - i.mult * a[j]))) }; } },
    { id: 'dc', name: 'Donchian Channels', short: 'DC', cat: 'Volatility', pane: 'main', inputs: [N('len', 'Length', 20)], outs: [L('up', 'Upper', '#4f8cff'), L('mid', 'Middle', '#4f8cff', { dash: true }), L('lo', 'Lower', '#4f8cff')],
      calc: (cs, i) => { const u = hh(cs.map((c) => c.high), i.len), l = ll(cs.map((c) => c.low), i.len); return { up: ser(cs, u), mid: ser(cs, u.map((x, j) => (x == null ? null : (x + l[j]) / 2))), lo: ser(cs, l) }; } },
    { id: 'env', name: 'Envelopes', short: 'Env', cat: 'Volatility', pane: 'main', inputs: [N('len', 'Length', 20), N('pct', 'Percent', 1, 0.01, 50, 0.01), C('mat', 'Average', 'SMA', MAT)], outs: [L('up', 'Upper', '#ff6f91'), L('mid', 'Basis', '#ff6f91', { dash: true }), L('lo', 'Lower', '#ff6f91')],
      calc: (cs, i) => { const m = ma(i.mat, src(cs, 'close'), i.len); return { up: ser(cs, m.map((x) => (x == null ? null : x * (1 + i.pct / 100)))), mid: ser(cs, m), lo: ser(cs, m.map((x) => (x == null ? null : x * (1 - i.pct / 100)))) }; } },
    { id: 'atr', name: 'Average True Range (ATR)', short: 'ATR', cat: 'Volatility', pane: 'own', inputs: [N('len', 'Length', 14), C('mat', 'Smoothing', 'RMA', MAT)], outs: [L('v', 'ATR', '#ef5350')],
      calc: (cs, i) => ({ v: ser(cs, ma(i.mat, tr(cs), i.len)) }) },
    // ---- momentum (own pane) ----
    { id: 'rsi', name: 'Relative Strength Index (RSI)', short: 'RSI', cat: 'Momentum', pane: 'own', inputs: [N('len', 'Length', 14, 2), C('src', 'Source', 'close', SRC)], outs: [L('v', 'RSI', '#c792ea')], levels: [70, 30], range: [0, 100],
      calc: (cs, i) => { const a = src(cs, i.src), g = a.map((x, j) => (j ? Math.max(0, x - a[j - 1]) : null)), l = a.map((x, j) => (j ? Math.max(0, a[j - 1] - x) : null)), ag = rma(g, i.len), al = rma(l, i.len); return { v: ser(cs, ag.map((x, j) => (x == null ? null : al[j] === 0 ? 100 : 100 - 100 / (1 + x / al[j])))) }; } },
    { id: 'macd', name: 'MACD', short: 'MACD', cat: 'Momentum', pane: 'own', inputs: [N('fast', 'Fast length', 12), N('slow', 'Slow length', 26), N('sig', 'Signal length', 9), C('src', 'Source', 'close', SRC)],
      outs: [Hs('h', 'Histogram', '#26a69a', { neg: '#ef5350' }), L('m', 'MACD', '#4f8cff'), L('s', 'Signal', '#ff9f43')], levels: [0],
      calc: (cs, i) => { const a = src(cs, i.src), f = ema(a, i.fast), s = ema(a, i.slow), m = f.map((x, j) => (x == null || s[j] == null ? null : x - s[j])), fi = m.findIndex((x) => x != null), sg = ema(m, i.sig, fi < 0 ? 0 : fi), h = m.map((x, j) => (x == null || sg[j] == null ? null : x - sg[j])); return { h: ser(cs, h), m: ser(cs, m), s: ser(cs, sg) }; } },
    { id: 'stoch', name: 'Stochastic', short: 'Stoch', cat: 'Momentum', pane: 'own', inputs: [N('k', '%K length', 14), N('ks', '%K smoothing', 1), N('d', '%D smoothing', 3)], outs: [L('k', '%K', '#4f8cff'), L('d', '%D', '#ff9f43')], levels: [80, 20], range: [0, 100],
      calc: (cs, i) => { const H = hh(cs.map((c) => c.high), i.k), Lo = ll(cs.map((c) => c.low), i.k), raw = cs.map((c, j) => (H[j] == null ? null : H[j] === Lo[j] ? 50 : (c.close - Lo[j]) / (H[j] - Lo[j]) * 100)); const sm = (a, p) => { const f = a.findIndex((x) => x != null); if (f < 0) return a; const s = sma(a.slice(f), p); return a.map((_, j) => (j < f ? null : s[j - f])); }; const k = sm(raw, i.ks), d = sm(k, i.d); return { k: ser(cs, k), d: ser(cs, d) }; } },
    { id: 'srsi', name: 'Stochastic RSI', short: 'Stoch RSI', cat: 'Momentum', pane: 'own', inputs: [N('rsi', 'RSI length', 14, 2), N('st', 'Stochastic length', 14), N('k', '%K', 3), N('d', '%D', 3)], outs: [L('k', '%K', '#4f8cff'), L('d', '%D', '#ff9f43')], levels: [80, 20], range: [0, 100],
      calc: (cs, i) => { const r = DEF.rsi.calc(cs, { len: i.rsi, src: 'close' }).v, rv = r.map((x) => x.value), H = hh(rv, i.st), Lo = ll(rv, i.st), raw = rv.map((x, j) => (H[j] == null ? null : H[j] === Lo[j] ? 50 : (x - Lo[j]) / (H[j] - Lo[j]) * 100)); const sm = (a, p) => { const f = a.findIndex((x) => x != null); if (f < 0) return a; const s = sma(a.slice(f), p); return a.map((_, j) => (j < f ? null : s[j - f])); }; const k = sm(raw, i.k), d = sm(k, i.d); return { k: ser(r, k), d: ser(r, d) }; } },
    { id: 'cci', name: 'Commodity Channel Index (CCI)', short: 'CCI', cat: 'Momentum', pane: 'own', inputs: [N('len', 'Length', 20)], outs: [L('v', 'CCI', '#5ad1c4')], levels: [100, -100],
      calc: (cs, i) => { const a = src(cs, 'hlc3'), m = sma(a, i.len), o = a.map((x, j) => { if (m[j] == null) return null; let d = 0; for (let q = j - i.len + 1; q <= j; q++) d += Math.abs(a[q] - m[j]); d /= i.len; return d ? (x - m[j]) / (0.015 * d) : 0; }); return { v: ser(cs, o) }; } },
    { id: 'willr', name: 'Williams %R', short: '%R', cat: 'Momentum', pane: 'own', inputs: [N('len', 'Length', 14)], outs: [L('v', '%R', '#c792ea')], levels: [-20, -80], range: [-100, 0],
      calc: (cs, i) => { const H = hh(cs.map((c) => c.high), i.len), Lo = ll(cs.map((c) => c.low), i.len); return { v: ser(cs, cs.map((c, j) => (H[j] == null ? null : H[j] === Lo[j] ? -50 : (H[j] - c.close) / (H[j] - Lo[j]) * -100))) }; } },
    { id: 'adx', name: 'Average Directional Index (ADX)', short: 'ADX', cat: 'Momentum', pane: 'own', inputs: [N('len', 'Length', 14, 2)], outs: [L('adx', 'ADX', '#e6c14b'), L('p', '+DI', '#26a69a'), L('m', '-DI', '#ef5350')], levels: [25],
      calc: (cs, i) => { const pd = cs.map((c, j) => { if (!j) return null; const u = c.high - cs[j - 1].high, d = cs[j - 1].low - c.low; return u > d && u > 0 ? u : 0; }), md = cs.map((c, j) => { if (!j) return null; const u = c.high - cs[j - 1].high, d = cs[j - 1].low - c.low; return d > u && d > 0 ? d : 0; }), t = tr(cs).map((x, j) => (j ? x : null));
        const at = rma(t, i.len), ps = rma(pd, i.len), ms = rma(md, i.len), p = ps.map((x, j) => (x == null || !at[j] ? null : 100 * x / at[j])), m = ms.map((x, j) => (x == null || !at[j] ? null : 100 * x / at[j])), dx = p.map((x, j) => (x == null || m[j] == null ? null : x + m[j] ? 100 * Math.abs(x - m[j]) / (x + m[j]) : 0)), adx = rma(dx, i.len);
        return { adx: ser(cs, adx), p: ser(cs, p), m: ser(cs, m) }; } },
    { id: 'mom', name: 'Momentum', short: 'Mom', cat: 'Momentum', pane: 'own', inputs: [N('len', 'Length', 10), C('src', 'Source', 'close', SRC)], outs: [L('v', 'Momentum', '#4f8cff')], levels: [0],
      calc: (cs, i) => { const a = src(cs, i.src); return { v: ser(cs, a.map((x, j) => (j >= i.len ? x - a[j - i.len] : null))) }; } },
    { id: 'roc', name: 'Rate of Change (ROC)', short: 'ROC', cat: 'Momentum', pane: 'own', inputs: [N('len', 'Length', 9), C('src', 'Source', 'close', SRC)], outs: [L('v', 'ROC', '#5ad1c4')], levels: [0],
      calc: (cs, i) => { const a = src(cs, i.src); return { v: ser(cs, a.map((x, j) => (j >= i.len && a[j - i.len] ? (x - a[j - i.len]) / a[j - i.len] * 100 : null))) }; } },
    { id: 'ao', name: 'Awesome Oscillator', short: 'AO', cat: 'Momentum', pane: 'own', inputs: [N('fast', 'Fast length', 5), N('slow', 'Slow length', 34)], outs: [Hs('v', 'AO', '#26a69a', { neg: '#ef5350' })], levels: [0],
      calc: (cs, i) => { const m = src(cs, 'hl2'), f = sma(m, i.fast), s = sma(m, i.slow); return { v: ser(cs, f.map((x, j) => (x == null || s[j] == null ? null : x - s[j]))) }; } },
    // ---- volume ----
    { id: 'vol', name: 'Volume', short: 'Volume', cat: 'Volume', pane: 'vol', inputs: [N('ma', 'Average length (0 = off)', 0, 0)], outs: [Hs('v', 'Volume', '#26a69a', { neg: '#ef5350', alpha: 0.45 }), L('ma', 'Average', '#8d929a')],
      calc: (cs, i) => { const v = cs.map((c) => c.volume || 0); return { v: cs.map((c) => ({ time: c.time, value: c.volume || 0, up: c.close >= c.open })), ma: i.ma > 0 ? ser(cs, sma(v, i.ma)) : [] }; } },
    { id: 'obv', name: 'On Balance Volume (OBV)', short: 'OBV', cat: 'Volume', pane: 'own', inputs: [], outs: [L('v', 'OBV', '#4f8cff')],
      calc: (cs) => { let o = 0; return { v: cs.map((c, j) => { if (j) o += c.close > cs[j - 1].close ? (c.volume || 0) : c.close < cs[j - 1].close ? -(c.volume || 0) : 0; return pt(c, o); }) }; } },
    { id: 'mfi', name: 'Money Flow Index (MFI)', short: 'MFI', cat: 'Volume', pane: 'own', inputs: [N('len', 'Length', 14)], outs: [L('v', 'MFI', '#c792ea')], levels: [80, 20], range: [0, 100],
      calc: (cs, i) => { const t = src(cs, 'hlc3'), o = cs.map((c, j) => { if (j < i.len) return null; let p = 0, n = 0; for (let q = j - i.len + 1; q <= j; q++) { const f = t[q] * (cs[q].volume || 0); if (t[q] > t[q - 1]) p += f; else if (t[q] < t[q - 1]) n += f; } return n === 0 ? 100 : 100 - 100 / (1 + p / n); }); return { v: ser(cs, o) }; } },
  ];
  const DEF = {}; DEFS.forEach((d) => (DEF[d.id] = d));
  const CATS = ['Trend', 'Volatility', 'Momentum', 'Volume'];
  // Fill in defaults, and read entries saved by older versions ({type, p, color}).
  function norm(e) {
    const d = DEF[e.type]; if (!d) return null;
    const inp = Object.assign({}, e.inp || {}), col = Object.assign({}, e.col || {});
    d.inputs.forEach((x) => { if (inp[x.k] == null) inp[x.k] = (x.k === 'len' && e.p) ? e.p : x.def; });
    if (e.color && !e.col && d.id !== 'vol' && d.outs[0]) d.outs.forEach((o) => (col[o.k] = col[o.k] || (o.k === d.outs[0].k || d.id === 'bb' ? e.color : o.color)));
    d.outs.forEach((o) => { if (!col[o.k]) col[o.k] = o.color; });
    return { type: e.type, on: e.on !== false, inp, col, w: e.w || 1.5, hide: e.hide || {} };
  }
  const label = (e) => { const d = DEF[e.type]; if (!d) return e.type; const v = d.inputs.filter((x) => typeof x.def === 'number' && x.k !== 'ma').map((x) => e.inp[x.k]); return d.short + (v.length ? ' ' + v.join(', ') : ''); };
  window.RTIND = { DEFS, DEF, CATS, norm, label };
})();
