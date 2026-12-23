/* Retest: real trade history from a file (Adrian 2026-12-23). Reads the MetaTrader 5 history report
   (Toolbox > History > right-click > Report > Open XML or HTML), MetaTrader 4 statements and trade lists in CSV
   with English column names. Everything happens on this device. No DOM, so it can be tested on its own. */
(function (root) {
  'use strict';
  const MAX_FILE = 25 * 1024 * 1024, MAX_XML = 200 * 1024 * 1024;
  const fail = (code, msg) => Object.assign(new Error(msg), { code });

  // ---------- small helpers ----------
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  const unent = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, k) => {
    if (k[0] === '#') { const c = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : +k.slice(1); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : m; }
    return k.toLowerCase() in ENT ? ENT[k.toLowerCase()] : m;
  });
  const clean = (s) => String(s == null ? '' : s).replace(/[\s\u00a0\u202f]+/g, ' ').trim();
  // "10 000.00", "1,234.50", "-1.234,56", "0,02" -> number. decComma: the file uses "," for decimals.
  function num(s, decComma) {
    s = clean(s).replace(/ /g, '').replace(/^\+/, '').replace(/[\u2212\u2013]/g, '-').replace(/(lots?|[$\u20ac\u00a3])/gi, '');
    if (/^\(.*\)$/.test(s)) s = '-' + s.slice(1, -1);
    if (!/^-?[\d.,]+$/.test(s) || !/\d/.test(s)) return NaN;
    const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
    if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (c >= 0) s = !decComma && /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
    return +s;
  }
  // Date text -> { ms: the same clock time on this device, key: seconds that don't depend on the time zone }
  const DT = /^(\d{1,4})[.\-\/](\d{1,2})[.\-\/](\d{1,4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?/;
  function when(s, mdy) {
    s = clean(s); let y, mo, d, h = 0, mi = 0, se = 0;
    const m = DT.exec(s);
    if (m) {
      if (m[1].length === 4) { y = +m[1]; mo = +m[2]; d = +m[3]; } else if (m[3].length === 4) { y = +m[3]; mo = +(mdy ? m[1] : m[2]); d = +(mdy ? m[2] : m[1]); } else return null;
      h = +(m[4] || 0); mi = +(m[5] || 0); se = +(m[6] || 0);
    } else if (/^\d{5}\.\d+$/.test(s)) { // a date cell that a spreadsheet program turned into a day number
      const x = new Date(Math.round((+s - 25569) * 86400) * 1000); y = x.getUTCFullYear(); mo = x.getUTCMonth() + 1; d = x.getUTCDate(); h = x.getUTCHours(); mi = x.getUTCMinutes(); se = x.getUTCSeconds();
    } else return null;
    if (!(y > 1990 && y < 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
    return { ms: new Date(y, mo - 1, d, h, mi, se).getTime(), key: Date.UTC(y, mo - 1, d, h, mi, se) / 1000 };
  }
  const dirOf = (s) => { s = clean(s).toLowerCase(); return /^(buy|long)\b/.test(s) ? 1 : /^(sell|short)\b/.test(s) ? -1 : 0; };
  const symOf = (s) => clean(s).toUpperCase().replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/g, '').slice(0, 16); // "XAUUSD+" -> "XAUUSD"

  // ---------- file -> rows of cells ----------
  function htmlRows(t) {
    const out = [], tr = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi; let m;
    while ((m = tr.exec(t))) {
      const row = [], td = /<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi; let c;
      while ((c = td.exec(m[1]))) if (!/class\s*=\s*["']?hidden/i.test(c[1])) row.push(clean(unent(c[2].replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')))); // hidden cells hold the order comment
      out.push(row);
    }
    return out;
  }
  function csvRows(t) {
    const lines = t.split(/\r?\n/).filter((l) => l.trim()), n = { ',': 0, ';': 0, '\t': 0 };
    lines.slice(0, 40).forEach((l) => { for (const ch of l) if (ch in n) n[ch]++; });
    const sep = n['\t'] > n[','] && n['\t'] > n[';'] ? '\t' : n[';'] > n[','] ? ';' : ',';
    const rows = lines.map((l) => {
      const r = []; let v = '', q = false;
      for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"') { if (l[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += ch; } else if (ch === '"') q = true; else if (ch === sep) { r.push(clean(v)); v = ''; } else v += ch; }
      r.push(clean(v)); return r;
    });
    rows.decComma = sep === ';';
    return rows;
  }
  async function unzip(b, want) { // the few files we need out of an .xlsx
    if (typeof DecompressionStream === 'undefined') throw fail('old', 'This browser is too old to open .xlsx files. In MetaTrader choose Report, then HTML, and import that file.');
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), out = {}; let e = b.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw fail('bad', 'This file is damaged. Export it again.');
    let p = v.getUint32(e + 16, true), left = MAX_XML;
    for (let i = v.getUint16(e + 10, true); i > 0 && p + 46 <= b.length && v.getUint32(p, true) === 0x02014b50; i--) {
      const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
      const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      if (!want.test(name)) continue;
      const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = b.subarray(s, s + size);
      if (!how) { out[name] = new TextDecoder().decode(raw); continue; }
      const rd = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), dec = new TextDecoder(); let t = '';
      for (;;) { const c = await rd.read(); if (c.done) break; left -= c.value.length; if (left < 0) { rd.cancel(); throw fail('big', 'This file is too big. Pick a shorter period in MetaTrader and export again.'); } t += dec.decode(c.value, { stream: true }); }
      out[name] = t + dec.decode();
    }
    return out;
  }
  async function xlsxRows(b) {
    const Z = await unzip(b, /^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/i);
    const texts = (x) => (x.match(/<t\b[^>]*>[\s\S]*?<\/t>/g) || []).map((y) => unent(y.replace(/<[^>]+>/g, ''))).join('');
    const ss = ((Z['xl/sharedStrings.xml'] || '').match(/<si\b[^>]*>[\s\S]*?<\/si>/g) || []).map(texts), out = [];
    const col = (r) => { let n = 0; for (const ch of r) { const k = ch.charCodeAt(0); if (k < 65 || k > 90) break; n = n * 26 + k - 64; } return n - 1; };
    Object.keys(Z).filter((k) => /sheet\d+\.xml$/i.test(k)).sort((a, b2) => parseInt(a.match(/\d+/)[0], 10) - parseInt(b2.match(/\d+/)[0], 10)).forEach((k) => {
      const tr = /<row\b[^>]*>([\s\S]*?)<\/row>/g; let m;
      while ((m = tr.exec(Z[k]))) {
        const row = [], td = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let c;
        while ((c = td.exec(m[1]))) {
          const ref = /\br="([A-Z]+)\d+"/.exec(c[1]), i = ref ? col(ref[1]) : row.length, ty = (/\bt="(\w+)"/.exec(c[1]) || [])[1], x = c[2] || '';
          if (i > 200) continue;
          const val = (/<v\b[^>]*>([\s\S]*?)<\/v>/.exec(x) || [])[1];
          row[i] = clean(ty === 's' ? ss[+val] : ty === 'inlineStr' ? texts(x) : unent(val || ''));
        }
        for (let i = 0; i < row.length; i++) if (row[i] == null) row[i] = '';
        out.push(row);
      }
    });
    return out;
  }

  // ---------- rows -> trades ----------
  // A closed position in the MetaTrader 5 report, recognised by its shape and not by its headings, because the
  // report uses the language MetaTrader is set to:
  // open time, position, symbol, type, volume, price, S/L, T/P, close time, price, commission, swap, profit
  function mt5Row(c, dc) {
    if (c.length < 13 || !/^\d{3,}$/.test(c[1]) || !c[2]) return null;
    let open = when(c[0]); if (!open) return null;
    if (!when(c[8]) && when(c[9])) c = c.slice(0, 4).concat(c.slice(5)); // a visible comment column before the volume
    const close = when(c[8]), n = (i) => num(c[i], dc), entry = n(5), exit = n(9), profit = n(12);
    if (!close || !(entry > 0) || !(exit > 0) || !isFinite(profit)) return null;
    const fee = (n(10) || 0) + (n(11) || 0);
    return { tk: c[1], sym: symOf(c[2]), dir: dirOf(c[3]) || Math.sign(profit) * Math.sign(exit - entry), lots: num(c[4].split('/')[0], dc), entry, exit, sl: n(6), tp: n(7), pnl: profit + fee, fee, open, close };
  }
  // Any other list with headings (MetaTrader 4 statement, CSV from another app).
  const HEAD = {
    tk: /^(ticket|position|position id|trade id|id|trade #|deal id|order id)$/, sym: /^(symbol|item|instrument|market|pair|ticker)$/, dir: /^(type|side|direction|action|opening direction|buy\/sell|long\/short)$/,
    lots: /^(volume|size|lots?|units\/lots|quantity|qty|closing quantity|amount)$/, open: /^(open(ing)? (time|date)|open date\/time|entry (time|date)|opened( at)?|date opened)$/, close: /^(clos(e|ing) (time|date)|exit (time|date)|closed( at)?|date closed)$/,
    entry: /^(open(ing)? price|entry( price)?|open)$/, exit: /^(clos(e|ing) price|exit( price)?|close)$/, sl: /^(s ?\/ ?l|sl|stop( loss)?)$/, tp: /^(t ?\/ ?p|tp|take profit|target)$/,
    net: /^net( (profit|p ?[&\/]? ?l|pnl|[a-z]{3}))?$/, pnl: /^(profit|p ?[&\/] ?l|pnl|profit\/loss|gross( (profit|[a-z]{3}))?|realized pnl)$/, com: /^commissions?$/, tax: /^taxes$/, swap: /^swap$/
  };
  function headMap(row) {
    const h = row.map((x) => clean(x).toLowerCase().replace(/_/g, ' ')), m = {};
    Object.keys(HEAD).forEach((k) => { const i = h.findIndex((x) => HEAD[k].test(x)); if (i >= 0) m[k] = i; });
    const two = (name, a, b) => { const i = h.indexOf(name), j = i < 0 ? -1 : h.indexOf(name, i + 1); if (j > 0) { if (m[a] == null) m[a] = i; if (m[b] == null) m[b] = j; } else if (i >= 0 && m[a] != null && m[b] == null) m[b] = i; };
    two('time', 'open', 'close'); two('price', 'entry', 'exit');
    if (m.sym == null || m.dir == null || m.close == null || m.exit == null || m.entry == null || (m.pnl == null && m.net == null)) return null;
    m.mt = m.tax != null && m.sl != null; // MetaTrader 4: costs are signed and not part of the profit yet
    return m;
  }
  function headTrades(rows, dc) {
    let m = null, mdy = false; const out = [];
    rows.forEach((r, i) => {
      const h = headMap(r);
      if (h) { m = h; const D = rows.slice(i + 1).map((x) => /^(\d{1,2})[.\-\/](\d{1,2})[.\-\/]\d{4}/.exec(x[m.close] || '')).filter(Boolean); mdy = D.some((x) => +x[2] > 12) && !D.some((x) => +x[1] > 12); return; }
      if (!m) return;
      const n = (k) => (m[k] == null ? NaN : num(r[m[k]], dc)), dir = dirOf(r[m.dir]), close = when(r[m.close], mdy), open = m.open == null ? null : when(r[m.open], mdy), lots = n('lots');
      if (!dir || !close || !clean(r[m.sym]) || !(n('entry') > 0) || !(n('exit') > 0) || lots === 0 || /limit|stop/i.test(r[m.dir])) return;
      const fee = m.mt ? (n('com') || 0) + (n('tax') || 0) + (n('swap') || 0) : 0, pnl = m.net != null ? n('net') : n('pnl') + fee;
      if (!isFinite(pnl)) return;
      out.push({ tk: m.tk == null ? '' : clean(r[m.tk]), sym: symOf(r[m.sym]), dir, lots: Math.abs(lots), entry: n('entry'), exit: n('exit'), sl: n('sl'), tp: n('tp'), pnl, fee, open, close });
    });
    return out;
  }
  const r2 = (v) => Math.round(v * 100) / 100, r6 = (v) => +v.toPrecision(10);
  // One card per position: parts closed at different times are added together.
  function tidy(L) {
    const by = new Map(), out = [];
    L.forEach((t) => {
      const k = t.tk && t.tk + '|' + t.sym + '|' + (t.open ? t.open.key : ''), o = k && by.get(k);
      if (!o) { const c = Object.assign({}, t); if (k) by.set(k, c); out.push(c); return; }
      const w = (o.lots || 0) + (t.lots || 0);
      if (w > 0) { o.exit = (o.exit * (o.lots || 0) + t.exit * (t.lots || 0)) / w; o.lots = w; }
      o.pnl += t.pnl; o.fee += t.fee; if (t.close.key > o.close.key) { o.close = t.close; o.sl = t.sl; o.tp = t.tp; }
    });
    return out.map((t) => {
      // tk / tkc remember where the trade came from: the position number and its close time in the file.
      const o = { sym: t.sym, entry: r6(t.entry), exit: r6(t.exit), pnl: r2(t.pnl), close: t.close.ms, tk: t.tk || [t.sym, t.dir, t.open ? t.open.key : t.close.key, r6(t.entry), t.lots || 0].join(':'), tkc: t.close.key };
      if (t.dir) o.dir = t.dir; if (t.lots > 0) o.lots = r6(t.lots); if (t.sl > 0) o.sl = t.sl; if (t.tp > 0) o.tp = t.tp; if (t.open) o.open = t.open.ms; if (r2(t.fee)) o.fee = r2(t.fee);
      return o;
    }).sort((a, b) => b.close - a.close);
  }
  // "12345678 (EUR, Server, real, Hedge)" in MetaTrader 5, "Currency: USD" in MetaTrader 4. The account number is not kept.
  function currency(rows) {
    for (const r of rows.slice(0, 15)) for (const c of r) { const m = /\(([A-Z]{3}),/.exec(c) || /^Currency: ?([A-Z]{3})$/.exec(c); if (m) return m[1]; }
    return '';
  }
  function fromRows(rows) {
    const dc = !!rows.decComma; let L = rows.map((r) => mt5Row(r, dc)).filter(Boolean);
    if (!L.length) L = headTrades(rows, dc);
    return { trades: tidy(L), cur: currency(rows) };
  }
  // ArrayBuffer -> { trades (newest first), cur }. Throws an Error whose message can be shown as is.
  async function read(buf) {
    const b = new Uint8Array(buf), at = (s) => [...s].every((ch, i) => b[i] === ch.charCodeAt(0));
    if (!b.length) throw fail('empty', 'This file is empty.');
    if (b.length > MAX_FILE) throw fail('big', 'This file is too big. Pick a shorter period in MetaTrader and export again.');
    if (at('%PDF')) throw fail('pdf', 'The PDF from MetaTrader is a summary without a list of your trades. On a computer, choose Report, then Open XML or HTML.');
    let rows;
    if (at('PK')) rows = await xlsxRows(b);
    else if (b[0] === 0xd0 && b[1] === 0xcf) throw fail('xls', 'This is an old Excel file. Save it as .xlsx or .csv and try again.');
    else {
      const wide = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : b.length > 3 && !b[1] && !b[3] ? 'utf-16le' : 'utf-8';
      const t = new TextDecoder(wide).decode(b).replace(/^\uFEFF/, '');
      rows = /<tr\b/i.test(t) ? htmlRows(t) : csvRows(t);
    }
    const r = fromRows(rows);
    if (!r.trades.length) throw fail('none', 'No closed trades found in this file. In MetaTrader 5, open the History tab, right-click, and choose Report, then Open XML or HTML.');
    return r;
  }

  // ---------- against what is already in the space ----------
  // have: existing trades (objects are not changed). Returns { fresh: new trades, same: count, change: [[existing, updates]] }.
  function compare(have, list) {
    const tks = new Map(), rest = [], near = (a, b) => a != null && b != null && Math.abs(a - b) <= Math.abs(b) * 1e-6;
    have.forEach((t) => { if (t.tk) tks.set(t.tk, t); else rest.push(t); });
    const out = { fresh: [], same: 0, change: [] };
    list.forEach((t) => {
      const old = tks.get(t.tk);
      if (old) { // same position: only newer if more of it was closed since the last import
        if (t.tkc > (old.tkc || 0)) out.change.push([old, { exit: t.exit, pnl: t.pnl, close: t.close, lots: t.lots, sl: t.sl, tp: t.tp, fee: t.fee, tkc: t.tkc }]); else out.same++;
        return;
      }
      // the same trade added earlier from a screenshot or by hand: keep that card, fill in what it was missing
      const i = rest.findIndex((o) => symOf(o.sym) === t.sym && (!o.dir || o.dir === t.dir) && near(o.entry, t.entry) && (!o.lots || !t.lots || near(o.lots, t.lots)) && (o.open && t.open && Math.abs(o.open - t.open) < 61000 || near(o.exit, t.exit) && (!o.open || !t.open || Math.abs(o.open - t.open) < 14 * 3600000)));
      if (i >= 0) { const o = rest.splice(i, 1)[0], add = {}; Object.keys(t).forEach((k) => { if (o[k] == null || o[k] === '') add[k] = t[k]; }); out.same++; out.change.push([o, add]); return; }
      out.fresh.push(t);
    });
    return out;
  }

  const api = { read, compare, fromRows, csvRows, htmlRows, num, when };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TradeImport = api;
})(this);
