/* Retest: the built-in practice market. Made-up 1-minute prices, generated on this device from a fixed seed,
   so everyone gets the same market and nothing is downloaded. Not real market data: it is built to behave like a
   liquid market such as gold so traders can practise reading charts and following their plan:
   - quiet Asia, busy London and New York, with the busy hours fading in and out smoothly
   - calm and wild stretches that last (volatility clustering), and the odd outsized candle (fat tails)
   - trends that move in legs and pullbacks, and ranges with soft edges that eventually break
   - news-style spikes that overshoot, partly retrace and leave the market jumpy for a while
   - real-looking candles: wicks on both sides, dojis, and a little bid/ask noise inside each minute
   Real markets come from the user's own MetaTrader / CSV import (csvdata.js). No DOM, so it can be tested alone. */
(function (root) {
  'use strict';
  const SEED = 20251;
  const DAY0 = Math.floor(Date.UTC(2025, 0, 6) / 86400000); // Monday 6 Jan 2025
  const DAYS = 52 * 7;                                       // one year of weekdays
  const SC = 100;                                            // prices in cents
  const START = 1000;                                        // deliberately not a real market's price
  const SUB = 6;                                             // steps inside each minute (shapes the wicks)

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

  // How busy each UTC hour is (gold-like). The curve is blended minute by minute so sessions fade in and out.
  const HOURS = [0.50, 0.46, 0.50, 0.55, 0.50, 0.46, 0.55, 0.95, 1.05, 0.95, 0.85, 0.80,
                 0.95, 1.30, 1.45, 1.25, 1.00, 0.80, 0.70, 0.62, 0.55, 0, 0.42, 0.45];
  const ACT = new Float64Array(1440);
  for (let m = 0; m < 1440; m++) {
    const h = Math.floor(m / 60), f = (m % 60) / 60, nx = HOURS[(h + 1) % 24] || HOURS[h];
    let a = HOURS[h] + (nx - HOURS[h]) * f * f * (3 - 2 * f);
    if (m >= 420 && m < 450) a *= 1 + 0.35 * (1 - (m - 420) / 30);   // London open burst
    if (m >= 810 && m < 855) a *= 1 + 0.40 * (1 - (m - 810) / 45);   // New York open burst
    ACT[m] = a;
  }

  // Returns an ArrayBuffer of interleaved Int32: t(min since 1970 UTC), o, h, l, c (cents), volume.
  function build() {
    const r = rng(SEED);
    let spare = 0, hasSpare = false;
    const gauss = () => { // Box-Muller, keeping the second value for next time (half the work)
      if (hasSpare) { hasSpare = false; return spare; }
      let u = 0; while (u === 0) u = r(); const R = Math.sqrt(-2 * Math.log(u)), th = 6.283185307179586 * r();
      spare = R * Math.sin(th); hasSpare = true; return R * Math.cos(th);
    };
    // Fat-tailed shock with variance 1 (Student t, 5 degrees of freedom).
    const fat = () => { let u1 = r() || 1e-9, u2 = r() || 1e-9, u3 = r() || 1e-9; const chi = -2 * Math.log(u1 * u2) - 2 * Math.log(u3) * (0.5 + 0.5 * r()); return gauss() / Math.sqrt(chi / 5) * 0.7746; };
    const out = new Int32Array(DAYS * 1440 * 6);
    const BASE = 0.00024;       // typical 1-minute move, as a fraction of price
    let k = 0, fair = START, last = START;
    let h = 1;                  // short-term variance (GARCH style): big moves make the next ones bigger
    let slow = 0;               // day-to-day mood: some weeks are calm, some are wild (log scale)
    // Market structure: 'trend' (legs and pullbacks) or 'range' (soft walls around a middle)
    let mode = 'range', dir = 1, strength = 0, legLeft = 0, legPush = 1, regimeLeft = 0, mid = START, half = 0.01;
    let newsLeft = 0, newsPush = 0, retrace = 0, retraceLeft = 0;
    for (let d = 0; d < DAYS; d++) {
      const day = DAY0 + d, wd = (day + 4) % 7;       // 0 = Sunday
      if (wd === 0 || wd === 6) continue;              // closed at weekends
      slow = slow * 0.85 + 0.13 * gauss();
      const dayVol = Math.exp(slow);
      if (regimeLeft <= 0) {                           // a new phase every 1 to 7 days
        regimeLeft = 1 + Math.floor(r() * 7);
        if (r() < 0.45) { mode = 'range'; mid = fair; half = 0.004 + r() * 0.01; }
        else { mode = 'trend'; dir = r() < 0.5 ? 1 : -1; strength = (0.01 + r() * 0.03) * BASE; legLeft = 0; }
      }
      regimeLeft--;
      // News-style events: data at 12:30 or 14:00 UTC on about a third of days, rarely a late one at 18:00.
      const x = r();
      const newsMin = x < 0.2 ? 750 : x < 0.32 ? 840 : x < 0.35 ? 1080 : -1;
      if (wd === 1) { fair *= 1 + gauss() * BASE * 5; last = fair; } // small weekend gap
      for (let m = 0; m < 1440; m++) {
        if (m >= 1260 && m < 1320) continue;           // daily break, like many CFD markets
        let act = ACT[m] * dayVol;
        if (newsMin > 0 && m >= newsMin - 20 && m < newsMin) act *= 0.6; // quiet before the number
        // drift from the market structure
        let mu = 0;
        if (mode === 'trend') {
          if (legLeft <= 0) {                          // alternate impulse legs and pullbacks
            const impulse = legPush <= 0;
            legPush = impulse ? 1.8 + r() * 1.4 : -(0.5 + r() * 0.9);
            legLeft = impulse ? 40 + Math.floor(r() * 200) : 25 + Math.floor(r() * 120);
          }
          legLeft--;
          mu = dir * strength * legPush * act;
        } else {
          const off = (fair - mid) / mid / half;       // -1 .. 1 inside the range
          mu = -off * Math.abs(off) * 0.12 * BASE * act; // soft walls: weak pull in the middle, strong at the edges
          if (Math.abs(off) > 1.4 && r() < 0.002) { mode = 'trend'; dir = off > 0 ? 1 : -1; strength = (0.02 + r() * 0.03) * BASE; legLeft = 0; legPush = 0; regimeLeft = 1 + Math.floor(r() * 3); }
        }
        mu += (START - fair) / START * 0.00001;      // very slow pull home so the year stays in a sensible band
        if (m === newsMin) {                          // the number hits: a 2 to 4 minute burst, then a partial retrace
          newsLeft = 2 + Math.floor(r() * 3);
          newsPush = (r() < 0.5 ? -1 : 1) * (0.002 + r() * 0.006) / newsLeft;
          retrace = -newsPush * newsLeft * (r() * 0.7 - 0.1) / 45; retraceLeft = 45 + newsLeft;
          h += 4 + r() * 4;
        }
        let sig = BASE * act * Math.sqrt(h);
        if (newsLeft > 0) { mu += newsPush; sig *= 2.5; newsLeft--; }
        else if (retraceLeft > 0) { mu += retrace; retraceLeft--; }
        else retraceLeft = 0;
        // one minute of trading: the 'fair' price moves in small fat-tailed steps; what prints is fair price plus
        // a little bid/ask noise, which gives the wicks on both sides and the dojis you see on real charts
        const step = sig / Math.sqrt(SUB), noise = 0.35 * sig + 0.00002;
        const o = last; let hi = o, lo = o, z2 = 0;
        for (let s = 0; s < SUB; s++) {
          const e = s === 0 ? fat() : gauss();
          fair *= 1 + mu / SUB + step * e;
          const p = fair * (1 + noise * 2.45 * (r() + r() - 1));
          if (p > hi) hi = p; if (p < lo) lo = p;
        }
        const c = fair * (1 + noise * 0.6 * gauss());
        const ret = (c - o) / o / (BASE * act + 1e-12);
        z2 = Math.min(25, ret * ret / Math.max(0.2, h));
        h = 0.012 + 0.04 * z2 * h + 0.948 * h;        // volatility clustering (half-life about an hour)
        if (h > 16) h = 16;
        last = c;
        const oi = Math.round(o * SC), ci = Math.round(c * SC);
        out[k++] = (day * 1440 + m);
        out[k++] = oi;
        out[k++] = Math.max(Math.round(hi * SC), oi, ci);
        out[k++] = Math.min(Math.round(lo * SC), oi, ci);
        out[k++] = ci;
        out[k++] = Math.max(1, Math.round((25 + 160 * act * Math.sqrt(h) + 40 * Math.abs(ret)) * (0.6 + r() * 0.8)));
      }
    }
    return out.slice(0, k).buffer;
  }

  const Practice = { build, ID: 'practice', DV: 'practice-2', NAME: 'Practice market', SC, DEC: 2, SPREAD: 0.30 };
  if (typeof module !== 'undefined' && module.exports) module.exports = Practice; else root.Practice = Practice;
})(typeof self !== 'undefined' ? self : this);
