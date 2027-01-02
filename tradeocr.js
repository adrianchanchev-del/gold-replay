// Retest trade screenshot reader (Adrian 2026-12-21).
// Reads a screenshot of a trade (MetaTrader, TradingView, a broker app...) on the user's own device with
// Tesseract.js (open source OCR, files self-hosted in /ocr, nothing is uploaded, no AI service, no cost),
// then pulls out symbol, direction, lots, prices, stop, target, profit and times with simple text rules.
// The result is always shown in a form to check and fix, because screenshots differ a lot.
(function () {
  'use strict';
  let workerP = null;
  function loadScript(src) { return new Promise((ok, no) => { if (window.Tesseract) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('load')); document.head.appendChild(s); }); }
  async function worker(progress) {
    if (!workerP) workerP = (async () => {
      await loadScript('ocr/tesseract.min.js');
      const base = new URL('ocr/', location.href).href;
      return window.Tesseract.createWorker('eng', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base.replace(/\/$/, ''), gzip: true, logger: (m) => { if (worker.cb) worker.cb(m); } });
    })().catch((e) => { workerP = null; throw e; });
    worker.cb = progress; return workerP;
  }
  // Bigger, grey and dark-on-light reads much better than small light text on a dark app background.
  // max: longest side in pixels, for camera photos (a full 12 megapixel canvas is slow and can crash a phone).
  async function prep(blob, max) {
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
      let k = Math.max(1, Math.min(3, 1600 / img.naturalWidth)); if (max) k = Math.min(k, max / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height), a = d.data; let sum = 0;
      for (let i = 0; i < a.length; i += 4) { const y = 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2]; a[i] = a[i + 1] = a[i + 2] = y; sum += y; }
      if (sum / (a.length / 4) < 128) for (let i = 0; i < a.length; i += 4) a[i] = a[i + 1] = a[i + 2] = 255 - a[i];
      g.putImageData(d, 0, 0); return c;
    } finally { URL.revokeObjectURL(url); }
  }
  async function read(blob, progress) {
    const w = await worker(progress), c = await prep(blob);
    const r = await w.recognize(c);
    return { text: r.data.text || '', trade: parse(r.data.text || '') };
  }

  // Every line of text with its place on the picture and how sure the reader is (used for trading plans, planread.js).
  async function lines(blob, progress) {
    const w = await worker(progress), c = await prep(blob, 2600);
    const r = await w.recognize(c, { rotateAuto: true }, { text: true, blocks: true }), out = [];
    (r.data.blocks || []).forEach((b) => (b.paragraphs || []).forEach((p) => (p.lines || []).forEach((l) => out.push({ text: (l.text || '').trim(), conf: l.confidence || 0, x0: l.bbox.x0, x1: l.bbox.x1, y0: l.bbox.y0, y1: l.bbox.y1 }))));
    return out;
  }

  // ---------- text -> trade ----------
  const KNOWN = ['XAUUSD', 'XAGUSD', 'BTCUSD', 'ETHUSD', 'US30', 'US100', 'NAS100', 'USTEC', 'US500', 'SPX500', 'GER40', 'DE40', 'GER30', 'UK100', 'JP225', 'USOIL', 'UKOIL', 'WTI', 'BRENT', 'DXY', 'GOLD', 'SILVER'];
  const FX = ['EUR', 'USD', 'GBP', 'JPY', 'CHF', 'AUD', 'NZD', 'CAD', 'SGD', 'HKD', 'SEK', 'NOK', 'ZAR', 'MXN', 'TRY', 'PLN', 'XAU', 'XAG', 'BTC', 'ETH'];
  function num(s) {
    if (s == null) return null; s = String(s).replace(/\s/g, '').replace(/^\+/, '');
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    else if (/^-?\d{1,3}(\.\d{3})+(,\d+)$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
    const v = parseFloat(s); return isFinite(v) ? v : null;
  }
  const N = '([-+]?\\d[\\d,]*(?:\\.\\d+)?)';
  function parse(raw) {
    let t = String(raw || '').replace(/[\u2012-\u2015]/g, '-').replace(/[|]/g, ' ');
    const out = {};
    // dates and times first, then blank them out so they are not read as prices
    const DT = /(\d{4})[.\-\/](\d{1,2})[.\-\/](\d{1,2})[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?/g, dts = [];
    let m; while ((m = DT.exec(t))) dts.push(new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)).getTime());
    if (dts.length) { out.open = Math.min.apply(null, dts); if (dts.length > 1) out.close = Math.max.apply(null, dts); }
    t = t.replace(DT, ' ').replace(/\d{4}[.\-\/]\d{1,2}[.\-\/]\d{1,2}/g, ' ').replace(/\d{1,2}:\d{2}(:\d{2})?/g, ' ');
    const U = t.toUpperCase(), lines = t.split(/\n/).map((x) => x.trim()).filter(Boolean);
    // symbol
    const kn = KNOWN.find((k) => new RegExp('\\b' + k + '[A-Z.]{0,3}\\b').test(U.replace(/[\/ ]/g, '')) || new RegExp('\\b' + k + '\\b').test(U));
    if (kn) out.sym = kn === 'GOLD' ? 'XAUUSD' : kn === 'SILVER' ? 'XAGUSD' : kn;
    else { const fx = U.match(/\b([A-Z]{3})\s?\/?\s?([A-Z]{3})(?:[.\-_]?[A-Z0-9]{0,3})?\b/g) || []; for (const f of fx) { const z = f.replace(/[^A-Z]/g, ''); if (FX.includes(z.slice(0, 3)) && FX.includes(z.slice(3, 6))) { out.sym = z.slice(0, 6); break; } } }
    // direction: prefer the line with the symbol, then the first buy/sell word anywhere
    const symLine = out.sym ? lines.find((l) => l.toUpperCase().replace(/[\/ ]/g, '').includes(out.sym.slice(0, 6))) : null;
    const dirIn = (s) => { const b = s.search(/\b(buy|long)\b/i), se = s.search(/\b(sell|short)\b/i); if (b < 0 && se < 0) return 0; if (b < 0) return -1; if (se < 0) return 1; return b < se ? 1 : -1; };
    out.dir = (symLine && dirIn(symLine)) || dirIn(t) || 0;
    // labelled values
    const lab = (re) => { const r = new RegExp('(?:' + re + ')\\s*[:=]?\\s*' + N, 'i').exec(t); return r ? num(r[1]) : null; };
    out.sl = lab('s\\s*/\\s*l|stop\\s*loss|\\bsl\\b');
    out.tp = lab('t\\s*/\\s*p|take\\s*profit|\\btp\\b');
    let lots = (/(?:buy|sell|long|short)(?:\s*(?:limit|stop|market))?\s*[:\s]\s*(\d+(?:[.,]\d+)?)/i.exec(t) || [])[1];
    if (lots == null) lots = (/(\d+(?:[.,]\d+)?)\s*lots?\b/i.exec(t) || [])[1];
    if (lots == null) { const v = lab('volume|lots?|size|qty|quantity'); if (v != null) lots = String(v); }
    out.lots = num(lots);
    let pnl = lab('(?<!take\\s{0,3})profit|p\\s*/\\s*l|p\\s*&\\s*l|pnl|net\\s*(?:profit|p\\s*&?\\s*l)?');
    // entry -> exit
    const ar = new RegExp(N + '\\s*(?:\\u2192|->|=>|>|\\u2014|-{1,2}>?|\\u00bb|to)\\s*' + N).exec(t);
    if (ar && num(ar[1]) > 0 && num(ar[2]) > 0 && Math.abs(num(ar[1]) - num(ar[2])) / num(ar[1]) < 0.2) { out.entry = num(ar[1]); out.exit = num(ar[2]); }
    if (out.entry == null) out.entry = lab('open\\s*price|entry(?:\\s*price)?|avg\\.?\\s*(?:fill|entry)|\\bopen\\b');
    if (out.exit == null) out.exit = lab('close\\s*price|exit(?:\\s*price)?|\\bclose\\b');
    // profit with no label: last number on the symbol line that isn't the lot size
    if (pnl == null && symLine) { const ns = (symLine.match(/[-+]?\d[\d,]*(?:\.\d+)?/g) || []).map(num).filter((v) => v != null && v !== out.lots); if (ns.length) pnl = ns[ns.length - 1]; }
    out.pnl = pnl;
    // fill missing prices from other decimals that look like prices (same size as the stop/target)
    const ref = out.entry || out.sl || out.tp;
    if (ref && (out.entry == null || out.exit == null)) {
      const used = [out.sl, out.tp, out.lots, out.pnl, out.entry, out.exit];
      const cand = (t.match(/\d[\d,]*\.\d+/g) || []).map(num).filter((v) => v && !used.includes(v) && Math.abs(v - ref) / ref < 0.1);
      if (out.entry == null && cand.length) out.entry = cand.shift();
      if (out.exit == null && cand.length) out.exit = cand.shift();
    }
    if (out.entry == null) { // no labels at all: the first two numbers that sit close together are entry and exit
      const used = [out.sl, out.tp, out.lots, out.pnl], c = (t.match(/\d[\d,]*\.\d+/g) || []).map(num).filter((v) => v && !used.includes(v));
      for (let i = 0; i + 1 < c.length && out.entry == null; i++) if (Math.abs(c[i] - c[i + 1]) / c[i] < 0.05) { out.entry = c[i]; out.exit = c[i + 1]; }
    }
    if (!out.dir && out.entry && out.exit && out.pnl) out.dir = Math.sign(out.pnl) * Math.sign(out.exit - out.entry) || 0;
    if (!out.dir && out.entry && out.sl) out.dir = out.sl < out.entry ? 1 : -1;
    Object.keys(out).forEach((k) => { if (out[k] == null || out[k] === '' || (typeof out[k] === 'number' && !isFinite(out[k]))) delete out[k]; });
    return out;
  }
  window.TradeOCR = { read, lines, parse, warm: () => worker().catch(() => {}) };
})();
