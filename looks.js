// Premium looks: titles, Bounty Board styles and chart themes. Data and small drawings only; app.js applies them.
// The player's choice is saved as P.look = { title, board, chart } (ids below). A missing id means the free look.
// To add one: titles and chart themes need a line here; a board style also needs its .bd-<id> colors in style.css.
(function () {
  const ic = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
  // id, name, color, emblem
  const TITLES = [
    ['reader', 'Candle Reader', '#e0a458', ic('<path d="M8 3v3M8 16v5M16 3v5M16 18v3"/><rect x="5.5" y="6" width="5" height="10" rx="1" fill="currentColor"/><rect x="13.5" y="8" width="5" height="10" rx="1"/>')],
    ['owl', 'Night Owl', '#a9a4f0', ic('<path d="M19.5 14.5A8 8 0 1 1 10 4.3a6.5 6.5 0 0 0 9.5 10.2Z" fill="currentColor"/>')],
    ['rider', 'Trend Rider', '#6fc3a0', ic('<path d="M3 18l6-6 4 3 8-9"/><path d="M15.5 6H21v5.5"/>')],
    ['ice', 'Ice Veins', '#7cc4ea', ic('<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>')],
    ['sharp', 'Sharpshooter', '#e58a7b', ic('<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>')],
    ['vault', 'Vault Keeper', '#dcc06a', ic('<circle cx="8" cy="15.5" r="4.5"/><path d="M11.3 12.2L20 3.5M16.5 7l3 3M13.8 9.7l2 2"/>')],
  ];
  const BOARDS = [['', 'Wood'], ['castle', 'Castle wall'], ['night', 'Night sky'], ['dojo', 'Dojo']];
  // up / dn: candles. line: line and area charts. The rest matches the page around the chart (html[data-cth] in style.css).
  const CHARTS = [
    { id: '', name: 'Classic', up: '#26a69a', dn: '#ef5350', line: '#4f8cff', bg: '#141619', grid: '#1a1d21', axis: '#2a2e39', sep: '#24272c', tx: '#8d929a' },
    { id: 'ocean', name: 'Ocean', up: '#4db6e6', dn: '#f0876a', line: '#5fd0e0', bg: '#0f1a26', grid: '#152332', axis: '#22364a', sep: '#1e3042', tx: '#8aa0b4' },
    { id: 'gold', name: 'Gold rush', up: '#e6b84f', dn: '#8f8576', line: '#e6b84f', bg: '#1a1611', grid: '#221d16', axis: '#3a3226', sep: '#322b20', tx: '#a39a8a' },
    { id: 'ink', name: 'Ink', up: '#f0f0ec', dn: '#676b72', line: '#f0f0ec', bg: '#121212', grid: '#191919', axis: '#2e2e2e', sep: '#282828', tx: '#929292' },
  ];
  // Preview pictures
  const CS = [[30, 22, 34, 18, 0], [24, 32, 36, 20, 1], [31, 41, 45, 29, 1], [40, 35, 43, 31, 0], [36, 50, 53, 34, 1], [49, 44, 54, 39, 0], [45, 58, 61, 42, 1], [57, 66, 69, 53, 1]]; // open, close, high, low, up
  function chartPic(t) {
    const y = (v) => (76 - v).toFixed(1);
    return '<svg viewBox="0 0 120 72" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="120" height="72" fill="' + t.bg + '"/>' +
      '<path d="M0 18H120M0 36H120M0 54H120M30 0V72M60 0V72M90 0V72" stroke="' + t.grid + '" stroke-width="1"/>' +
      CS.map((c, i) => { const x = 12 + i * 13.4, k = c[4] ? t.up : t.dn; return '<path d="M' + (x + 3.5) + ' ' + y(c[2]) + 'V' + y(c[3]) + '" stroke="' + k + '" stroke-width="1.2"/><rect x="' + x + '" y="' + y(Math.max(c[0], c[1])) + '" width="7" height="' + Math.abs(c[0] - c[1]) + '" rx=".8" fill="' + k + '"/>'; }).join('') + '</svg>';
  }
  const boardPic = (id) => '<span class="bdmini' + (id ? ' bd-' + id : '') + '"><i class="bm-sign"></i><i class="bm-note"></i><i class="bm-note"></i><i class="bm-note"></i></span>';
  const plate = (id) => { const t = TITLES.find((x) => x[0] === id); return t ? '<span class="tplate" style="--tc:' + t[2] + '">' + t[3] + t[1] + '</span>' : ''; };
  const chart = (id) => CHARTS.find((c) => c.id === (id || '')) || CHARTS[0];
  window.RTLOOKS = { TITLES, BOARDS, CHARTS, chartPic, boardPic, plate, chart };
})();
