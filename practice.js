/* Retest: the built-in practice market. Made-up 1-minute prices, generated on this device from a fixed seed,
   so everyone gets the same market and nothing is downloaded. Not real market data: it behaves like a liquid
   market (quiet Asia, busy London and New York, trends, ranges, volatility clusters, sudden news-style spikes)
   so traders can practise reading charts and following their plan. Real markets come from the user's own
   MetaTrader / CSV import (csvdata.js). No DOM, so it can be tested on its own. */
(function (root) {
  'use strict';
  const SEED = 20251;
  const DAY0 = Math.floor(Date.UTC(2025, 0, 6) / 86400000); // Monday 6 Jan 2025
  const DAYS = 52 * 7;                                       // one year of weekdays
  const SC = 100;                                            // prices in cents
  const START = 1000;                                        // deliberately not a real market's price

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Relative activity by UTC minute of day: Asia quiet, London open, NY open busiest, dead hour before the daily close.
  function activity(m) {
    const h = m / 60;
    let a = 0.45;
    if (h >= 7 && h < 13) a = 0.95;
    if (h >= 13 && h < 17) a = 1.35;
    if (h >= 17 && h < 21) a = 0.75;
    if (h >= 21) a = 0.35;
    if (m >= 7 * 60 && m < 7 * 60 + 30) a *= 1.6;      // London open burst
    if (m >= 13 * 60 + 30 && m < 14 * 60 + 15) a *= 1.7; // New York open burst
    return a;
  }

  // Returns an ArrayBuffer of interleaved Int32: t(min since 1970 UTC), o, h, l, c (cents), volume.
  function build() {
    const r = rng(SEED);
    const gauss = () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const out = new Int32Array(DAYS * 1440 * 6);
    let k = 0, px = START, anchor = START;
    let vol = 1;              // volatility clustering factor
    let drift = 0, regimeLeft = 0, ranging = false;
    const BASE = 0.0002;      // typical 1-minute move, as a fraction of price
    for (let d = 0; d < DAYS; d++) {
      const day = DAY0 + d, wd = (day + 4) % 7;       // 0 = Sunday
      if (wd === 0 || wd === 6) continue;              // closed at weekends
      if (regimeLeft <= 0) {                           // new regime every 2 to 8 days: trend up, trend down or range
        regimeLeft = 2 + Math.floor(r() * 7);
        const x = r();
        ranging = x < 0.4;
        drift = ranging ? 0 : (x < 0.7 ? 1 : -1) * (0.008 + r() * 0.025) * BASE; // about 0.3% to 1.3% a day
        anchor = px;
      }
      regimeLeft--;
      const dayVol = 0.7 + r() * 0.8;                  // some days are just busier
      const newsMin = r() < 0.35 ? (r() < 0.6 ? 12 * 60 + 30 : 14 * 60) : -1; // news-style spike on about a third of days
      if (wd === 1) px *= 1 + gauss() * BASE * 6;      // small weekend gap
      for (let m = 0; m < 1440; m++) {
        if (m >= 21 * 60 && m < 22 * 60) continue;     // daily break, like many CFD markets
        const act = activity(m) * dayVol;
        vol = Math.max(0.5, Math.min(3, vol * 0.995 + 0.005 + (r() < 0.002 ? r() * 1.2 : 0)));
        let sigma = BASE * act * vol;
        let mu = drift * act;
        if (ranging) mu += (anchor - px) / anchor * 0.004; // pull back toward the middle of the range
        mu += (START - px) / START * 0.00002;            // very slow pull home so the year stays in a sensible band
        if (m === newsMin) { sigma *= 9; mu += (r() < 0.5 ? -1 : 1) * BASE * (6 + r() * 10); vol = Math.min(3, vol + 1.2); }
        // four sub-steps make a believable high and low inside the minute
        const o = px; let h = o, l = o, p = o;
        for (let s = 0; s < 4; s++) {
          p *= 1 + mu / 4 + sigma / 2 * gauss();
          if (p > h) h = p; if (p < l) l = p;
        }
        px = p;
        const oi = Math.round(o * SC), ci = Math.round(p * SC);
        out[k++] = (day * 1440 + m);
        out[k++] = oi;
        out[k++] = Math.max(Math.round(h * SC), oi, ci);
        out[k++] = Math.min(Math.round(l * SC), oi, ci);
        out[k++] = ci;
        out[k++] = Math.max(1, Math.round((20 + 180 * act * vol) * (0.6 + r() * 0.8) * (m === newsMin ? 6 : 1)));
      }
    }
    return out.slice(0, k).buffer;
  }

  const Practice = { build, ID: 'practice', DV: 'practice-1', NAME: 'Practice market', SC, DEC: 2, SPREAD: 0.30 };
  if (typeof module !== 'undefined' && module.exports) module.exports = Practice; else root.Practice = Practice;
})(typeof self !== 'undefined' ? self : this);
