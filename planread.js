// Retest plan picture reader (Adrian 2027-01-02): turns the text lines tradeocr.js reads from a picture of a
// trading plan into a draft checklist: steps, "do not enter if" rules and risk numbers. Simple text rules, on the
// user's own device, no AI service. The draft is always shown in a form to check and fix before it is saved.
(function () {
  'use strict';
  const HEAD = new Set('my the a a+ your our trading trade trades plan entry entries exit exits rules rule step steps setup setups checklist confirmation confirmations confluence confluences strategy risk management money conditions condition criteria before i enter entering buy sell long short bias model and for to of'.split(' '));
  const NOHEAD = /^(?:(?:do\s?n.?t|do not|never|when not to|not) (?:trade|enter|take)(?: (?:a |the |any )?(?:trades?|entry))?(?: (?:if|when|of|it))?|avoid(?: (?:if|when|trading))?|no[- ]?(?:go|trade|trading|entry)s?(?: (?:list|zones?|rules?|days?|if|when|conditions))?|stay out(?: (?:if|when))?|invalidations?)[\s:.\u2026]*$/i;
  const num = (s) => parseFloat(String(s).replace(',', '.'));
  const words = (s) => s.toLowerCase().replace(/[^a-z0-9+' ]/g, ' ').split(/\s+/).filter(Boolean);
  const median = (a) => { const b = a.slice().sort((x, y) => x - y); return b.length ? b[b.length >> 1] : 0; };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // Bullets, numbers and tick boxes come out of the reader as all kinds of characters.
  const BUL = /^(?:\[[\s\]JIl1xXvV/]{0,2}\s*(?=\S)|\(?\d{1,2}\s?[.):]\s+|(?:[-\u2010-\u2015*\u2022\u00b7\u25aa\u25cf\u25cb\u25e6\u2023\u2192\u2713\u2714\u2610-\u2612\u25a1>\u00bb\u00ab+\u00ae\u00a9\u00b0\u00a2~=]+)\s*(?=\S)|[eoO0vVQ/]\s+(?=[A-Z|]))/;
  function clean(raw) {
    let t = raw.replace(/[\u2018\u2019`]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').trim(), bullet = false;
    const m = BUL.exec(t); if (m && t.length > m[0].length + 1) { bullet = true; t = t.slice(m[0].length).trim(); }
    t = t.replace(/\s*\|$/, '').replace(/^\|\s+(?=\|)/, '').replace(/^\|\s+(?=[A-Z])/, '').replace(/\s\|\s+(?=[A-Z])/g, ': ').replace(/(^|\s)\|(?=\s)/g, '$1I').trim();
    return { t, bullet };
  }
  // Is this a written line, not a price scale, toolbar or smudge?
  function written(l) {
    const solid = l.t.replace(/\s/g, ''), letters = (solid.match(/[a-z\u00c0-\u024f]/gi) || []).length, w = l.t.match(/[a-z\u00c0-\u024f]{3,}/gi) || [];
    return l.conf >= 55 && letters / (solid.length || 1) >= 0.55 && (w.length >= 2 || (w.length === 1 && (l.bullet || l.conf >= 80)));
  }

  // Risk numbers the plan has its own boxes for. Returns true when the line was about one of them.
  function risk(t, r) {
    let hit = false, m;
    const set = (k, v, lo, hi) => { if (v >= lo && v <= hi) { if (r[k] == null) r[k] = v; hit = true; } };
    const pct = /(\d+(?:[.,]\d+)?)\s?%/.exec(t), day = /\b(daily|per day|a day|day)\b/i.test(t);
    if (pct && day && /loss|lose|drawdown|down/i.test(t)) set('dailyLoss', num(pct[1]), 0.1, 50);
    else if (pct && /\brisk/i.test(t) && !/week|month/i.test(t)) set('pct', num(pct[1]), 0.01, 10);
    if (/\br\s?[:/]?\s?r\b|reward|risk|aim|target|minimum|at least/i.test(t)) {
      if ((m = /\b1\s?:\s?(\d+(?:[.,]\d+)?)/.exec(t)) || (m = /\b(\d+(?:[.,]\d+)?)\s?:\s?1\b/.exec(t)) || (m = /\bRR\b\D{0,12}(\d+(?:[.,]\d+)?)(?!\s?%)/i.exec(t))) set('minRR', num(m[1]), 0.5, 20);
    }
    if (!/week|month/i.test(t) && ((m = /\b(?:max(?:imum)?|up to|no more than|at most|only)\s(?:of\s)?(\d{1,2})\s(?:trades?|setups?|entries)/i.exec(t)) || (m = /\b(\d{1,2})\s(?:trades?|setups?)\s(?:max\b|(?:per|a|each)\sday)/i.exec(t)) || (m = /\bmax(?:imum)?\s(?:daily\s)?trades?\D{0,10}(\d{1,2})\b/i.exec(t)))) set('maxTrades', +m[1], 1, 50);
    return hit;
  }

  // The app asks "confirm none of these were true", so "No trades after 8pm" has to become "Trading after 8pm".
  const NEG = /^(?:i\s+)?(?:no|never|avoid|do\s?n'?t|do not)\b|\bI (?:never|don't|do not)\b/i;
  function flip(t) {
    let m; t = t.replace(/^(?:avoid|never|do not enter|don't enter)\s?:\s?/i, '');
    if ((m = /^no (.+?)\s?[,=:-]*\s?(?:=|then|means)?\s?no (?:trade|entry)\b/i.exec(t))) return 'No ' + m[1].replace(/[\s,=:-]+$/, '');
    if ((m = /^(?:no|never|avoid|do\s?n'?t|do not|i never|i don't)\s(?:trad(?:e|es|ing)|enter(?:ing)?|entry|entries)(?: (?:a )?trades?)?\s(?:if|when)\s(.+)/i.exec(t))) return cap(m[1]);
    if ((m = /^(?:no|never|avoid|do\s?n'?t|do not)\s(?:trad(?:e|es|ing))\s(.+)/i.exec(t))) return 'Trading ' + m[1];
    if ((m = /^(?:never|do\s?n'?t|do not)\s(.+)/i.exec(t))) return 'I ' + m[1].charAt(0).toLowerCase() + m[1].slice(1);
    if ((m = /^(?:no|avoid)\s(.+)/i.exec(t))) return cap(m[1]);
    return cap(t.replace(/\bI (?:never|don't|do not)\b/gi, 'I'));
  }

  // lines: [{ text, conf, x0, x1, y0, y1 }] top to bottom -> { steps, avoid, risk }
  function parse(lines) {
    const out = { steps: [], avoid: [], risk: {} };
    const all = (lines || []).filter((l) => l.text && l.text.trim()).map((l) => Object.assign({}, l, clean(l.text)));
    const L = all.filter(written), bul = L.filter((l) => l.bullet);
    // Charts and app screenshots: most of what is readable is prices and buttons. Nothing useful to draft from.
    if (!L.length || (L.length / all.length < 0.6 && bul.length < 3)) return out;
    const listy = bul.length >= 2, bx = median(bul.map((l) => l.x0)), h = median(L.map((l) => l.y1 - l.y0)) || 1, right = Math.max.apply(null, L.map((l) => l.x1));
    const items = []; let sec = 'steps', prev = null;
    all.forEach((l) => {
      const i = L.indexOf(l), ok = i >= 0;
      // the short tail of a wrapped line ("for 1:2.") is mostly numbers, so it only counts as part of the line above
      if (!ok) { if (prev && !l.bullet && l.conf >= 80 && l.y0 - prev.y1 < h * 1.1 && !/[.!?]$/.test(prev.t) && /^[a-z]|^\d+\s?:\s?\d/.test(l.t)) { prev.t += ' ' + l.t; prev.y1 = l.y1; prev.x1 = l.x1; } return; }
      const w = words(l.t), tall = l.y1 - l.y0;
      if (NOHEAD.test(l.t) && !l.bullet) { sec = 'avoid'; prev = null; return; }
      const known = w.length <= 6 && w.every((x) => HEAD.has(x));
      if (!l.bullet && w.length <= 7 && (known || /:$/.test(l.t) || (listy && w.length <= 5 && (i === 0 || (l.x0 < bx - h * 0.4 && /^[A-Z]/.test(l.t)))) || (i === 0 && tall > h * 1.3))) { sec = 'steps'; prev = null; return; }
      const near = prev && l.y0 - prev.y1 < h * 1.1;
      const cont = near && !l.bullet && !/[.!?]$/.test(prev.t) && (/^[a-z]/.test(l.t) || /^\d/.test(l.t) && !listy || (listy && l.x0 > bx + h * 0.6) || (!listy && prev.x1 > right * 0.85 && l.x1 <= right));
      const para = near && !l.bullet && !listy && /[.!?]$/.test(prev.t) && prev.x1 > right * 0.6;
      if (cont || para) { prev.t += ' ' + l.t; prev.y1 = l.y1; prev.x1 = l.x1; return; }
      prev = { t: l.t, y1: l.y1, x1: l.x1, sec }; items.push(prev);
    });
    const seen = new Set();
    items.forEach((it) => it.t.split(/(?<=[.!?])\s+(?=[A-Z])/).forEach((s) => {
      const t = s.replace(/[\s.;,]+$/, '').slice(0, 200).trim(); if (t.length < 4) return;
      if (risk(t, out.risk)) return;
      const no = it.sec === 'avoid' || NEG.test(t), v = no && NEG.test(t) ? flip(t) : cap(t), k = v.toLowerCase();
      if (seen.has(k)) return; seen.add(k);
      const a = no ? out.avoid : out.steps; if (a.length < 20) a.push(v);
    }));
    return out;
  }
  window.PlanRead = { parse };
})();
