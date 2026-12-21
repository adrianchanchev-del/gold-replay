/* Retest: the built-in practice market. Made-up 1-minute prices, generated on this device from a fixed seed,
   so everyone gets the same market and nothing is downloaded. Not real market data: it is built to behave like a
   liquid market such as gold so traders can practise reading charts and following their plan:
   - a day shaped like gold's: lively Asia around the China open, a lull before London, the busiest stretch from
     the 12:30 US data through the New York open, then a slow evening (from averages only, no real prices)
   - London and New York opens that sometimes sweep the early high or low and then turn (stop hunts)
   - calm and wild stretches that last (volatility clustering), and the odd outsized candle (fat tails)
   - trends that move in legs and pullbacks, and ranges with soft edges that eventually break
   - news-style spikes that overshoot, partly retrace and leave the market jumpy for a while
   - real-looking candles: wicks on both sides, dojis, and a little bid/ask noise inside each minute
   Real markets come from the user's own MetaTrader / CSV import (csvdata.js). No DOM, so it can be tested alone. */
(function (root) {
  'use strict';
  const SEED = 23;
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

  // How busy each quarter hour (UTC) is. v3 (2026-12-21): shaped like real gold's average day in 2026, from
  // averages only (no real prices are used): Asia is NOT quiet (busy around the 01:00 China open), a dip at
  // 03:00-05:00, steady London, the strongest stretch from the 12:30 data to the 13:30 New York open and the
  // 15:00 London fix, fading into the evening. Each quarter blends into the next so there are no steps.
  const Q15 = [1.35, 1.29, 1.19, 0.82, 2.28, 1.51, 1.42, 1.23, 1.40, 0.86, 1.32, 1.15, 1.11, 0.94, 0.94, 0.70,
               0.81, 0.64, 0.70, 0.55, 0.83, 0.64, 1.36, 1.13, 1.23, 1.13, 1.09, 0.93, 1.11, 0.97, 1.06, 0.86,
               1.25, 1.03, 1.14, 0.96, 1.00, 0.94, 0.98, 0.88, 0.92, 0.88, 0.95, 0.83, 1.08, 0.97, 0.99, 0.95,
               1.11, 1.28, 0.98, 0.84, 1.30, 0.92, 1.57, 1.36, 1.18, 1.07, 1.44, 1.21, 1.39, 1.39, 1.25, 1.04,
               1.09, 1.05, 1.15, 0.85, 1.01, 0.95, 1.00, 0.76, 0.92, 0.83, 1.00, 0.77, 1.00, 0.83, 0.87, 0.88,
               0.85, 0.69, 0.69, 0.55, 1.07, 0.81, 0.87, 0.86, 1.28, 0.77, 0.68, 0.60, 1.22, 0.87, 0.92, 0.85];
  const ACT = new Float64Array(1440);
  for (let m = 0; m < 1440; m++) {
    const k = Math.floor(m / 15), f = (m % 15) / 15, a = Q15[k], b = Q15[(k + 1) % 96];
    ACT[m] = a + (b - a) * f * f * (3 - 2 * f);
  }

  // Returns an ArrayBuffer of interleaved Int32: t(min since 1970 UTC), o, h, l, c (cents), volume.
  const FDF = 4, FSC = Math.SQRT1_2;   // Student t with 4 degrees of freedom, scaled to variance 1
  // Tuning (v3, 2026-12-21), matched to real gold's 2026 averages: typical 1-minute move ~2 bp, daily range ~2%,
  // volatility that clusters for hours, rare outsized minutes, little bid/ask chop. Only summary numbers were used.
  // base: typical 1-minute move. sp/sv: day-to-day mood. nz: bid/ask noise. ga/gb: volatility clustering.
  // nh/nm/nj: news aftershock, burst size and jump. jp: chance of a sudden jolt. sw: chance of a session-open sweep.
  let K = { base: 0.00022, sp: 0.87, sv: 0.13, nz: 0.22, ga: 0.06, gb: 0.932, nh: 1.5, nm: 2, nj: 1.6, jp: 0.0005, sw: 0.3 };
  function build(opt) {
    if (opt) K = Object.assign({}, K, opt);
    const r = rng(K.seed || SEED);
    let spare = 0, hasSpare = false;
    const gauss = () => { // Box-Muller, keeping the second value for next time (half the work)
      if (hasSpare) { hasSpare = false; return spare; }
      let u = 0; while (u === 0) u = r(); const R = Math.sqrt(-2 * Math.log(u)), th = 6.283185307179586 * r();
      spare = R * Math.sin(th); hasSpare = true; return R * Math.cos(th);
    };
    // Fat-tailed shock with variance 1 (Student t, 5 degrees of freedom).
    const fat = () => { const chi = -2 * Math.log((r() || 1e-9) * (r() || 1e-9)); return Math.min(12, Math.max(-12, gauss() / Math.sqrt(chi / FDF) * FSC)); };
    const out = new Int32Array(DAYS * 1440 * 6);
    const BASE = K.base;        // typical 1-minute move, as a fraction of price
    let k = 0, fair = START, last = START;
    let h = 1;                  // short-term variance (GARCH style): big moves make the next ones bigger
    let slow = 0;               // day-to-day mood: some weeks are calm, some are wild (log scale)
    // Market structure: 'trend' (legs and pullbacks) or 'range' (soft walls around a middle)
    let mode = 'range', dir = 1, strength = 0, legLeft = 0, legPush = 1, regimeLeft = 0, mid = START, half = 0.01;
    let newsLeft = 0, newsPush = 0, retrace = 0, retraceLeft = 0;
    // Session-open sweeps (gold's classic stop hunt): London or New York runs the early range's high or low, then turns.
    let rHi = 0, rLo = 0, swLeft = 0, swMu = 0, revLeft = 0, revMu = 0;
    for (let d = 0; d < DAYS; d++) {
      const day = DAY0 + d, wd = (day + 4) % 7;       // 0 = Sunday
      if (wd === 0 || wd === 6) continue;              // closed at weekends
      slow = slow * K.sp + K.sv * gauss();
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
        if (m === 0 || m === 420) { rHi = fair; rLo = fair; }
        if (m < 420 || (m >= 420 && m < 810)) { if (fair > rHi) rHi = fair; if (fair < rLo) rLo = fair; }
        if ((m === 420 && r() < K.sw) || (m === 810 && r() < K.sw * 0.7)) {
          const up = (rHi - fair) < (fair - rLo), tgt = (up ? rHi : rLo) * (1 + (up ? 1 : -1) * (0.0004 + r() * 0.0008));
          const dist = Math.log(tgt / fair);
          if (Math.abs(dist) < 0.007) { swLeft = 6 + Math.floor(r() * 14); swMu = dist / swLeft; revLeft = 0; revMu = -dist * (0.5 + r() * 0.8); }
        }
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
          newsPush = (r() < 0.5 ? -1 : 1) * (0.002 + r() * 0.006) * K.nj / newsLeft;
          retrace = -newsPush * newsLeft * (r() * 0.7 - 0.1) / 45; retraceLeft = 45 + newsLeft;
          h += K.nh * (1 + r());
        }
        let sig = BASE * act * Math.sqrt(h);
        if (swLeft > 0) { mu += swMu; swLeft--; if (!swLeft) { revLeft = 30 + Math.floor(r() * 50); revMu /= revLeft; } }
        else if (revLeft > 0) { mu += revMu; revLeft--; }
        if (newsLeft > 0) { mu += newsPush; sig *= K.nm; newsLeft--; }
        else if (r() < K.jp * act) { mu += (r() < 0.5 ? -1 : 1) * sig * (5 + 9 * r()); h += 1 + 2 * r(); } // the odd sudden jolt (big order, headline)
        else if (retraceLeft > 0) { mu += retrace; retraceLeft--; }
        else retraceLeft = 0;
        // one minute of trading: the 'fair' price moves in small fat-tailed steps; what prints is fair price plus
        // a little bid/ask noise, which gives the wicks on both sides and the dojis you see on real charts
        const step = sig / Math.sqrt(SUB), noise = K.nz * sig + 0.00002;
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
        h = (1 - K.ga - K.gb) + K.ga * z2 * h + K.gb * h; // volatility clustering (half-life about an hour)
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

  const Practice = { build, ID: 'practice', DV: 'practice-3', NAME: 'Practice market', SC, DEC: 2, SPREAD: 0.30 };
  if (typeof module !== 'undefined' && module.exports) module.exports = Practice; else root.Practice = Practice;
})(typeof self !== 'undefined' ? self : this);
