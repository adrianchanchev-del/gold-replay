/* Retest: bring-your-own price data. Parses candle CSV files and keeps them on this
   device in IndexedDB. No DOM, so it can be tested on its own. */
(function (root) {
  'use strict';
  const MAX_ROWS = 1500000;              // ~36 MB in memory; keeps phones happy
  const DB = 'retest-data', STORE = 'sets';

  // ---------- parsing ----------
  const num = (s) => { if (s == null) return NaN; s = String(s).trim().replace(/^"|"$/g, ''); if (s === '') return NaN; return +s.replace(/\s/g, ''); };
  const clean = (s) => String(s == null ? '' : s).trim().replace(/^"|"$/g, '').replace(/^﻿/, '');
  function splitter(line) {
    const c = { ',': 0, ';': 0, '\t': 0 };
    for (const ch of line) if (ch in c) c[ch]++;
    if (c['\t'] >= 3) return '\t';
    if (c[';'] >= 4) return ';';
    return ',';
  }
  // Decide how ambiguous "aa/bb/yyyy" dates are ordered by looking at the whole file.
  function slashOrder(rows, col) {
    let dmy = 0, mdy = 0;
    for (let i = 0; i < Math.min(rows.length, 3000); i++) {
      const m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/.exec(clean(rows[i][col]));
      if (!m) continue;
      if (+m[1] > 12) dmy++; else if (+m[2] > 12) mdy++;
    }
    return mdy > dmy ? 'mdy' : 'dmy';
  }
  // Returns minutes since 1970 (UTC) or NaN.
  function parseTime(dateStr, timeStr, order) {
    let s = clean(dateStr); const ts = timeStr != null ? clean(timeStr) : '';
    if (/^\d{9,13}(\.\d+)?$/.test(s) && !ts) { let v = +s; if (v > 1e11) v /= 1000; return Math.floor(v / 60); }
    if (ts) s = s + ' ' + ts;
    let y, mo, d, rest;
    let m = /^(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})(.*)$/.exec(s);
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; rest = m[4]; }
    else if ((m = /^(\d{1,2})[.\-\/](\d{1,2})[.\-\/](\d{4})(.*)$/.exec(s))) {
      y = +m[3]; rest = m[4];
      if (order === 'mdy') { mo = +m[1]; d = +m[2]; } else { d = +m[1]; mo = +m[2]; }
    } else if ((m = /^(\d{4})(\d{2})(\d{2})(.*)$/.exec(s))) { y = +m[1]; mo = +m[2]; d = +m[3]; rest = m[4]; }
    else return NaN;
    if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return NaN;
    let hh = 0, mm = 0, off = 0;
    const tm = /[T\s]+(\d{1,2}):?(\d{2})(?::?(\d{2}))?(?:\.\d+)?\s*(Z|[+\-]\d{2}:?\d{2})?/i.exec(rest || '');
    if (tm) {
      hh = +tm[1]; mm = +tm[2];
      if (tm[4] && tm[4].toUpperCase() !== 'Z') { const z = tm[4].replace(':', ''); off = (z[0] === '-' ? -1 : 1) * (+z.slice(1, 3) * 60 + +z.slice(3, 5)); }
    }
    return Math.floor(Date.UTC(y, mo - 1, d, hh, mm) / 60000) - off;
  }
  const decimalsOf = (s) => { s = clean(s).replace(',', '.'); const i = s.indexOf('.'); return i < 0 ? 0 : s.length - i - 1; };

  // text -> { t:Int32Array(minutes), o,h,l,c:Float64Array, v:Float64Array, n, dec, ivl, skipped, warnings[] }
  function parse(text) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
    if (lines.length < 2) throw new Error('The file is empty or has only one line.');
    const sep = splitter(lines[1]);
    const N = sep === ';' ? (x) => num(String(x == null ? '' : x).replace(',', '.')) : num; // "2063,15" in ; files
    let rows = lines.map((l) => l.split(sep));
    // header?
    let col = null; const h0 = rows[0].map((x) => clean(x).toLowerCase().replace(/[<>]/g, ''));
    const hasHeader = h0.some((x) => /^(open|o|high|close|date|time|timestamp|datetime|gmt time|local time)$/.test(x));
    if (hasHeader) {
      const find = (re) => h0.findIndex((x) => re.test(x));
      col = { date: find(/^(date|time|timestamp|datetime|gmt time|local time|day)$/), time: -1, o: find(/^(open|o)$/), h: find(/^(high|h)$/), l: find(/^(low|l)$/), c: find(/^(close|c|last|price)$/), v: find(/^(tickvol|tick volume|volume|vol|v|real volume)$/) };
      const iDate = h0.indexOf('date'), iTime = h0.indexOf('time');
      if (iDate >= 0 && iTime >= 0) { col.date = iDate; col.time = iTime; }
      if (col.date < 0) col.date = 0;
      if (col.o < 0 || col.h < 0 || col.l < 0 || col.c < 0) {
        if (h0.some((x) => x === 'bid' || x === 'ask')) throw new Error('This looks like tick data (Bid/Ask). In MetaTrader, export Bars with the 1-minute timeframe (M1) instead of Ticks.');
        throw new Error('Could not find Open, High, Low and Close columns in the header.');
      }
      rows = rows.slice(1);
    } else {
      const r = rows[0];
      const timeSecond = /^\d{1,2}:\d{2}(:\d{2})?$/.test(clean(r[1]));
      col = timeSecond ? { date: 0, time: 1, o: 2, h: 3, l: 4, c: 5, v: r.length > 6 ? 6 : -1 } : { date: 0, time: -1, o: 1, h: 2, l: 3, c: 4, v: r.length > 5 ? 5 : -1 };
    }
    const order = slashOrder(rows, col.date);
    const out = []; let skipped = 0, dec = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const t = parseTime(r[col.date], col.time >= 0 ? r[col.time] : null, order);
      const o = N(r[col.o]), h = N(r[col.h]), l = N(r[col.l]), c = N(r[col.c]), v = col.v >= 0 ? N(r[col.v]) : 0;
      if (!isFinite(t) || !(o > 0) || !(h > 0) || !(l > 0) || !(c > 0)) { skipped++; continue; }
      if (i < 2000) dec = Math.max(dec, decimalsOf(r[col.o]), decimalsOf(r[col.c]));
      out.push([t, o, Math.max(o, h, l, c), Math.min(o, h, l, c), c, isFinite(v) && v > 0 ? v : 0]);
    }
    if (out.length < 50) throw new Error('Found only ' + out.length + ' usable candles. Check that the file has date/time, open, high, low and close columns.');
    out.sort((a, b) => a[0] - b[0]);
    const uniq = []; for (const r of out) { if (uniq.length && uniq[uniq.length - 1][0] === r[0]) { uniq[uniq.length - 1] = r; continue; } uniq.push(r); }
    const warnings = [];
    let rowsUse = uniq;
    if (uniq.length > MAX_ROWS) { rowsUse = uniq.slice(uniq.length - MAX_ROWS); warnings.push('The file was large, so only the newest ' + MAX_ROWS.toLocaleString() + ' candles were kept.'); }
    // bar interval = most common gap (minutes)
    const gaps = {}; for (let i = 1; i < Math.min(rowsUse.length, 5000); i++) { const g = rowsUse[i][0] - rowsUse[i - 1][0]; gaps[g] = (gaps[g] || 0) + 1; }
    const ivl = +Object.keys(gaps).sort((a, b) => gaps[b] - gaps[a])[0] || 1;
    if (ivl < 1) throw new Error('Candles closer than 1 minute apart are not supported. Export 1-minute (or bigger) candles.');
    if (ivl > 1440) warnings.push('These are ' + Math.round(ivl / 1440) + '-day candles. Replay works best with 1-minute to 1-hour candles.');
    // integer scale: keep the file's decimals (max 5), but stay inside Int32
    const maxP = rowsUse.reduce((m, r) => Math.max(m, r[2]), 0);
    dec = Math.min(5, Math.max(dec, 0));
    while (dec > 0 && maxP * Math.pow(10, dec) > 2e9) dec--;
    return { rows: rowsUse, n: rowsUse.length, dec, ivl, skipped, warnings, first: rowsUse[0][0], last: rowsUse[rowsUse.length - 1][0] };
  }

  // parsed -> ArrayBuffer in the engine's layout (Int32: t, o, h, l, c, vol)
  function pack(p) {
    const sc = Math.pow(10, p.dec), A = new Int32Array(p.n * 6);
    for (let i = 0; i < p.n; i++) {
      const r = p.rows[i], k = i * 6;
      A[k] = r[0]; A[k + 1] = Math.round(r[1] * sc); A[k + 2] = Math.round(r[2] * sc); A[k + 3] = Math.round(r[3] * sc); A[k + 4] = Math.round(r[4] * sc);
      A[k + 5] = Math.min(2e9, Math.round(r[5]));
    }
    return A.buffer;
  }
  // A starting spread guess: a tenth of the typical candle range, rounded to the price tick.
  function guessSpread(p) {
    const rs = []; for (let i = Math.max(0, p.n - 3000); i < p.n; i++) rs.push(p.rows[i][2] - p.rows[i][3]);
    rs.sort((a, b) => a - b); const med = rs[Math.floor(rs.length / 2)] || 0, tick = Math.pow(10, -p.dec);
    return +Math.max(tick, Math.round(med * 0.1 / tick) * tick).toFixed(p.dec);
  }

  // File bytes -> text. MetaTrader can save exports as UTF-16, so check the byte order mark
  // (and stray zero bytes) before falling back to UTF-8.
  function decode(buf) {
    const b = new Uint8Array(buf);
    let enc = 'utf-8';
    if (b[0] === 0xff && b[1] === 0xfe) enc = 'utf-16le';
    else if (b[0] === 0xfe && b[1] === 0xff) enc = 'utf-16be';
    else if (b.length > 3 && b[1] === 0 && b[3] === 0 && b[0] !== 0) enc = 'utf-16le';
    else if (b.length > 3 && b[0] === 0 && b[2] === 0 && b[1] !== 0) enc = 'utf-16be';
    return new TextDecoder(enc).decode(b).replace(/^\uFEFF/, '');
  }
  // "EURUSD_M1_202401020000_202412312359.csv" (MetaTrader 5 export) -> "EURUSD M1"
  function niceName(file) {
    const base = String(file).replace(/\.(csv|txt|tsv)$/i, '');
    const m = /^([A-Za-z0-9.#!_-]+?)_(M1|M5|M15|M30|H1|H4|D1)(?:_\d{8,12}){0,2}$/.exec(base) || /^([A-Za-z0-9.#!-]+?)(1|5|15|30|60|240|1440)$/.exec(base);
    if (m) return (m[1].replace(/_+$/, '') + ' ' + (/^\d+$/.test(m[2]) ? ({ 60: 'H1', 240: 'H4', 1440: 'D1' }[m[2]] || 'M' + m[2]) : m[2])).slice(0, 40);
    return base.slice(0, 40);
  }

  // ---------- storage (IndexedDB) ----------
  function db() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error || new Error('Storage unavailable'));
    });
  }
  async function tx(mode, fn) {
    const d = await db();
    return new Promise((res, rej) => { const t = d.transaction(STORE, mode), s = t.objectStore(STORE); const out = fn(s); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error || new Error('Storage error')); t.onabort = () => rej(t.error || new Error('Not enough storage space on this device')); });
  }
  const save = (set) => tx('readwrite', (s) => s.put(set));
  const get = (id) => tx('readonly', (s) => s.get(id));
  const remove = (id) => tx('readwrite', (s) => s.delete(id));
  async function list() {
    const d = await db();
    return new Promise((res, rej) => {
      const out = [], t = d.transaction(STORE, 'readonly'), c = t.objectStore(STORE).openCursor();
      c.onsuccess = () => { const cur = c.result; if (!cur) return; const v = cur.value; out.push({ id: v.id, name: v.name, n: v.n, first: v.first, last: v.last, dec: v.dec, ivl: v.ivl, spread: v.spread, added: v.added }); cur.continue(); };
      t.oncomplete = () => res(out.sort((a, b) => b.added - a.added)); t.onerror = () => rej(t.error);
    });
  }

  const ACTIVE = 'retest.ds';
  const api = { parse, decode, niceName, pack, guessSpread, save, get, remove, list,
    active: () => { try { return localStorage.getItem(ACTIVE) || ''; } catch (e) { return ''; } },
    setActive: (id) => { try { if (id) localStorage.setItem(ACTIVE, id); else localStorage.removeItem(ACTIVE); } catch (e) {} } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CsvData = api;
})(this);
