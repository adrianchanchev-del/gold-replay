// Retest economic calendar: scheduled release times, July 2023 to December 2026.
// Sources (official schedules, public facts, no third-party calendar):
//   BLS release calendar (jobs, CPI, PPI, JOLTS, ECI), BEA release schedule (GDP, PCE),
//   Census economic indicator calendar (retail sales, durable goods), Federal Reserve FOMC calendar,
//   Department of Labor weekly jobless claims (every Thursday, a day early in holiday weeks),
//   ECB Governing Council monetary policy meetings, Bank of England MPC dates.
// Includes the 2025 US shutdown changes (delayed or cancelled releases).
// Each date is local time at the source (ET, CET or UK time); times are turned into UTC below,
// with daylight saving. "2024-11-27@10:00" overrides the default time for that day.
(function () {
  // [key, name, short, impact, currency, zone, default time, dates]
  const SRC = [
    ['nfp', 'US jobs report (NFP)', 'NFP', 'high', 'USD', 'ET', '08:30',
      '2023: 07-07 08-04 09-01 10-06 11-03 12-08; 2024: 01-05 02-02 03-08 04-05 05-03 06-07 07-05 08-02 09-06 10-04 11-01 12-06; 2025: 01-10 02-07 03-07 04-04 05-02 06-06 07-03 08-01 09-05 11-20 12-16; 2026: 01-09 02-11 03-06 04-03 05-08 06-05 07-02 08-07 09-04 10-02 11-06 12-04'],
    ['cpi', 'US inflation (CPI)', 'CPI', 'high', 'USD', 'ET', '08:30',
      '2023: 07-12 08-10 09-13 10-12 11-14 12-12; 2024: 01-11 02-13 03-12 04-10 05-15 06-12 07-11 08-14 09-11 10-10 11-13 12-11; 2025: 01-15 02-12 03-12 04-10 05-13 06-11 07-15 08-12 09-11 10-24 12-18; 2026: 01-13 02-13 03-11 04-10 05-12 06-10 07-14 08-12 09-11 10-14 11-10 12-10'],
    ['fomc', 'Fed rate decision (FOMC)', 'FOMC', 'high', 'USD', 'ET', '14:00',
      '2023: 07-26 09-20 11-01 12-13; 2024: 01-31 03-20 05-01 06-12 07-31 09-18 11-07 12-18; 2025: 01-29 03-19 05-07 06-18 07-30 09-17 10-29 12-10; 2026: 01-28 03-18 04-29 06-17 07-29 09-16 10-28 12-09'],
    ['fomcpc', 'Fed press conference', 'Fed talk', 'med', 'USD', 'ET', '14:30',
      '2023: 07-26 09-20 11-01 12-13; 2024: 01-31 03-20 05-01 06-12 07-31 09-18 11-07 12-18; 2025: 01-29 03-19 05-07 06-18 07-30 09-17 10-29 12-10; 2026: 01-28 03-18 04-29 06-17 07-29 09-16 10-28 12-09'],
    ['gdp', 'US GDP (first estimate)', 'GDP', 'high', 'USD', 'ET', '08:30',
      '2023: 07-27 10-26; 2024: 01-25 04-25 07-25 10-30; 2025: 01-30 04-30 07-30 12-23; 2026: 02-20 04-30 07-30 10-29'],
    ['pce', 'US PCE inflation', 'PCE', 'high', 'USD', 'ET', '08:30',
      '2023: 07-28 08-31 09-29 10-27 11-30 12-22; 2024: 01-26 02-29 03-29 04-26 05-31 06-28 07-26 08-30 09-27 10-31 11-27@10:00 12-20; 2025: 01-31 02-28 03-28 04-30@10:00 05-30 06-27 07-31 08-29 09-26 12-05@10:00; 2026: 01-22@10:00 02-20 03-13 04-09 04-30 05-28 06-25 07-30 08-26 09-30 10-29 11-25 12-23'],
    ['retail', 'US retail sales', 'Retail', 'high', 'USD', 'ET', '08:30',
      '2023: 07-18 08-15 09-14 10-17 11-15 12-14; 2024: 01-17 02-15 03-14 04-15 05-15 06-18 07-16 08-15 09-17 10-17 11-15 12-17; 2025: 01-16 02-14 03-17 04-16 05-15 06-17 07-17 08-15 09-16 11-25 12-16; 2026: 01-14 02-10 03-06 04-01 04-21 05-14 06-17 07-16 08-14 09-16 10-15 11-17 12-16'],
    ['ppi', 'US producer prices (PPI)', 'PPI', 'med', 'USD', 'ET', '08:30',
      '2023: 07-13 08-11 09-14 10-11 11-15 12-13; 2024: 01-12 02-16 03-14 04-11 05-14 06-13 07-12 08-13 09-12 10-11 11-14 12-12; 2025: 01-14 02-13 03-13 04-11 05-15 06-12 07-16 08-14 09-10 11-25; 2026: 01-14 01-30 02-27 03-18 04-14 05-13 06-11 07-15 08-13 09-10 10-15 11-13 12-15'],
    ['jolts', 'US job openings (JOLTS)', 'JOLTS', 'med', 'USD', 'ET', '10:00',
      '2023: 07-06 08-01 08-29 10-03 11-01 12-05; 2024: 01-03 01-30 03-06 04-02 05-01 06-04 07-02 07-30 09-04 10-01 10-29 12-03; 2025: 01-07 02-04 03-11 04-01 04-29 06-03 07-01 07-29 09-03 09-30 12-09; 2026: 01-07 02-05 03-13 03-31 05-05 06-02 06-30 08-04 09-01 09-29 11-03 12-01'],
    ['eci', 'US wage costs (ECI)', 'ECI', 'med', 'USD', 'ET', '08:30',
      '2023: 07-28 10-31; 2024: 01-31 04-30 07-31 10-31; 2025: 01-31 04-30 07-31 12-10; 2026: 02-10 04-30 07-31 10-30'],
    ['gdp2', 'US GDP (update)', 'GDP', 'med', 'USD', 'ET', '08:30',
      '2023: 08-30 09-28 11-29 12-21; 2024: 02-28 03-28 05-30 06-27 08-29 09-26 11-27 12-19; 2025: 02-27 03-27 05-29 06-26 08-28 09-25; 2026: 01-22 03-13 04-09 05-28 06-25 08-26 09-30 11-25 12-23'],
    ['mins', 'FOMC minutes', 'Minutes', 'med', 'USD', 'ET', '14:00',
      '2023: 07-05 08-16 10-11 11-21; 2024: 01-03 02-21 04-10 05-22 07-03 08-21 10-09 11-26; 2025: 01-08 02-19 04-09 05-28 07-09 08-20 10-08 11-19 12-30; 2026: 02-18 04-08 05-20 07-08 08-19 10-07 11-18'],
    ['dur', 'US durable goods orders', 'Durables', 'low', 'USD', 'ET', '08:30',
      '2023: 07-27 08-24 09-27 10-26 11-22 12-22; 2024: 01-25 02-27 03-26 04-24 05-24 06-27 07-25 08-26 09-26 10-25 11-27 12-23; 2025: 01-28 02-27 03-26 04-24 05-27 06-26 07-25 08-26 09-25 11-26 12-23; 2026: 01-26 02-18 03-13 04-07 04-29 05-28 06-25 07-27 08-26 09-25 10-27 11-25 12-23'],
    ['ecb', 'ECB rate decision', 'ECB', 'high', 'EUR', 'CET', '14:15',
      '2023: 07-27 09-14 10-26 12-14; 2024: 01-25 03-07 04-11 06-06 07-18 09-12 10-17 12-12; 2025: 01-30 03-06 04-17 06-05 07-24 09-11 10-30 12-18; 2026: 02-05 03-19 04-30 06-11 07-23 09-10 10-29 12-17'],
    ['ecbpc', 'ECB press conference', 'ECB talk', 'med', 'EUR', 'CET', '14:45',
      '2023: 07-27 09-14 10-26 12-14; 2024: 01-25 03-07 04-11 06-06 07-18 09-12 10-17 12-12; 2025: 01-30 03-06 04-17 06-05 07-24 09-11 10-30 12-18; 2026: 02-05 03-19 04-30 06-11 07-23 09-10 10-29 12-17'],
    ['boe', 'Bank of England rate decision', 'BoE', 'high', 'GBP', 'UK', '12:00',
      '2023: 08-03 09-21 11-02 12-14; 2024: 02-01 03-21 05-09 06-20 08-01 09-19 11-07 12-19; 2025: 02-06 03-20 05-08 06-19 08-07 09-18 11-06 12-18; 2026: 02-05 03-19 04-30 06-18 07-30 09-17 11-05 12-17'],
  ];
  const FROM = Date.UTC(2023, 6, 1) / 60000, TO = Date.UTC(2027, 0, 1) / 60000;

  // nth weekday (0 = Sunday) of a month; n = -1 for the last one
  const nthDow = (y, m, dow, n) => {
    if (n > 0) { const f = new Date(Date.UTC(y, m, 1)).getUTCDay(); return 1 + ((dow - f + 7) % 7) + (n - 1) * 7; }
    const ld = new Date(Date.UTC(y, m + 1, 0)), l = ld.getUTCDate(); return l - ((ld.getUTCDay() - dow + 7) % 7);
  };
  // UTC offset in hours for a local wall time
  function offset(zone, y, m, d, h) {
    if (zone === 'ET') { // DST from 2nd Sunday of March 02:00 to 1st Sunday of November 02:00
      const s = nthDow(y, 2, 0, 2), e = nthDow(y, 10, 0, 1);
      const dst = (m > 2 && m < 10) || (m === 2 && (d > s || (d === s && h >= 2))) || (m === 10 && (d < e || (d === e && h < 2)));
      return dst ? -4 : -5;
    }
    // Europe: summer time from last Sunday of March to last Sunday of October (01:00 UTC)
    const s = nthDow(y, 2, 0, -1), e = nthDow(y, 9, 0, -1);
    const dst = (m > 2 && m < 9) || (m === 2 && d >= s) || (m === 9 && d < e);
    return (zone === 'CET' ? 1 : 0) + (dst ? 1 : 0);
  }
  const toUtc = (zone, y, m, d, hh, mm) => Date.UTC(y, m, d, hh - offset(zone, y, m, d, hh), mm) / 60000;

  const list = [];
  const add = (key, name, short, imp, cur, t) => list.push({ t, key, name, short, imp, cur });
  SRC.forEach(([key, name, short, imp, cur, zone, tm, s]) => {
    s.split(';').forEach((blk) => {
      const c = blk.indexOf(':'), y = +blk.slice(0, c).trim(), days = blk.slice(c + 1);
      days.split(/\s+/).filter(Boolean).forEach((dd) => {
        const [md, at] = dd.split('@'), [mo, da] = md.split('-').map(Number), [hh, mi] = (at || tm).split(':').map(Number);
        add(key, name, short, imp, cur, toUtc(zone, y, mo - 1, da, hh, mi));
      });
    });
  });

  // Weekly jobless claims: Thursdays 08:30 ET, the Wednesday before when Thursday is a federal holiday.
  // Not published during the October to mid-November 2025 shutdown.
  const holiday = (y, m, d) => (m === 0 && d === 1) || (m === 6 && d === 4) || (m === 11 && d === 25) || (m === 5 && d === 19) || (m === 10 && d === nthDow(y, 10, 4, 4));
  for (let ms = Date.UTC(2023, 6, 6); ms < Date.UTC(2027, 0, 1); ms += 7 * 864e5) {
    const dt = new Date(ms); let y = dt.getUTCFullYear(), m = dt.getUTCMonth(), d = dt.getUTCDate();
    if (ms >= Date.UTC(2025, 9, 1) && ms <= Date.UTC(2025, 10, 13)) continue;
    if (holiday(y, m, d)) { const w = new Date(ms - 864e5); y = w.getUTCFullYear(); m = w.getUTCMonth(); d = w.getUTCDate(); }
    add('claims', 'US jobless claims', 'Claims', 'low', 'USD', toUtc('ET', y, m, d, 8, 30));
  }

  list.sort((a, b) => a.t - b.t);
  window.RTNEWS = { list, from: FROM, to: TO };
})();
