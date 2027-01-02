/* Retest class drawings: one emblem per class, drawn for Retest. 120x120, flat two-tone shading, colors stay the same on every card. */
(function () {
  'use strict';
  const S1 = '#dfe5eb', S2 = '#a9b4bf', S3 = '#6f7b87', G1 = '#f0cf7e', G2 = '#dcb45c', G3 = '#a8832f', W1 = '#a9743f', W2 = '#7a4f28';
  const p = (d, f, x) => '<path d="' + d + '" fill="' + f + '"' + (x || '') + '/>';
  const ln = (d, c, w, x) => '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (x || '') + '/>';
  const c = (x, y, r, f, e) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + f + '"' + (e || '') + '/>';
  const star = (x, y, r, f) => p('M' + x + ' ' + (y - r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x - r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y - r) + 'Z', f);
  // A sword standing point up, centred on x = 60.
  const sword = (b1, b2, mid) => p('M60 6L69 18V76H60Z', b2) + p('M60 6L51 18V76H60Z', b1) + ln('M60 20V70', mid, 2.5) +
    p('M36 74H84Q88 74 88 78T84 84H36Q32 84 32 79T36 74Z', G2) + p('M36 80H87Q86 84 84 84H36Q32 84 32 80Z', G3) + c(60, 79, 5, G1) +
    p('M55 84H65V103H55Z', W1) + p('M60 84H65V103H60Z', W2) + ln('M55 90L65 87M55 97L65 94', G3, 2) + c(60, 108, 6.5, G2) + c(58.5, 106.5, 2.4, G1);
  const ART = {
    // Sword over a round-bottomed shield
    sword: p('M60 24Q78 34 100 34V62Q100 92 60 112Q20 92 20 62V34Q42 34 60 24Z', '#8f3036') + p('M60 24Q78 34 100 34V62Q100 92 60 112Z', '#73262c') +
      ln('M60 24Q78 34 100 34V62Q100 92 60 112Q20 92 20 62V34Q42 34 60 24Z', S2, 5) + [[29, 43], [91, 43]].map((a) => c(a[0], a[1], 2.6, S1)).join('') + sword(S1, S2, S3),
    // Sword wrapped in an arcane ribbon
    msword: c(60, 52, 44, '#5b6ee0', ' opacity=".16"') + c(60, 52, 31, '#5b6ee0', ' opacity=".2"') + ln('M90 34C100 46 74 56 60 58', '#6f83ff', 6) +
      sword('#dbe4ff', '#93a5f2', '#5b6ee0') + ln('M60 58C44 60 28 50 34 40C40 31 70 36 84 24', '#9fb0ff', 6) + ln('M34 40C40 31 70 36 84 24', '#dbe4ff', 2) +
      star(98, 18, 9, '#dbe4ff') + star(20, 24, 7, '#9fb0ff') + star(100, 64, 6, '#9fb0ff') + star(22, 66, 5, '#dbe4ff'),
    // Bow drawn with a nocked arrow
    archer: ln('M34 14L24 60L34 106', S1, 1.8) + ln('M34 14Q46 14 54 24Q80 40 80 60Q80 80 54 96Q46 106 34 106', W2, 9) + ln('M34 14Q46 14 54 24Q80 40 80 60Q80 80 54 96Q46 106 34 106', W1, 4.5) +
      ln('M79 50Q80.500 60 79 70', G2, 10) + ln('M79 50Q80.500 60 79 70', G3, 3) + ln('M18 60H96', '#c99a63', 4) + p('M92 49L112 60L92 71L96 60Z', S1) + p('M96 60H112L92 71Z', S2) +
      p('M12 50H24L32 60H20Z', '#4fa27c') + p('M12 70H24L32 60H20Z', '#35795b'),
    // Spell flame held in an open hand
    cmage: c(60, 42, 38, '#ff7a3d', ' opacity=".14"') + p('M62 4C66 20 90 28 88 52C87 69 75 78 60 78C45 78 32 68 33 50C34 38 42 34 44 22C51 27 53 31 54 37C60 28 63 18 62 4Z', '#f0642f') +
      p('M62 28C65 39 77 43 76 57C75 68 69 74 60 74C51 74 44 67 45 57C46 49 51 47 52 41C56 44 57 47 58 50C61 44 63 37 62 28Z', '#ffad42') + p('M61 50C63 56 68 58 67 65C66 71 64 73 60 73C55 73 52 70 53 65C54 60 60 58 61 50Z', '#ffe7a3') +
      p('M22 78Q20 70 27 70Q32 70 35 77Q46 86 60 86Q74 86 85 77Q88 70 93 70Q100 70 98 78Q92 97 76 102V114H44V102Q28 97 22 78Z', '#8c5aa8') + p('M60 86Q74 86 85 77Q88 70 93 70Q100 70 98 78Q92 97 76 102V114H60Z', '#6d4387') +
      p('M40 104H80V114H40Z', G2) + p('M60 104H80V114H60Z', G3) + c(60, 109, 3.500, '#ffe7a3'),
    // Crystal staff calling down a far-away star
    lmage: ln('M24 112L62 50', W2, 8) + ln('M23 111L61 49', W1, 3.500) + ln('M52 50Q44 34 58 26M68 60Q84 62 86 46', G2, 6) + p('M70 20L84 34L74 54L58 44Z', '#58c7d8') + p('M70 20L74 54L58 44Z', '#a5ebf2') + p('M70 20L84 34L74 54Z', '#2f8fa6') +
      ln('M92 30L104 12M98 38L112 20', '#a5ebf2', 2.500, ' opacity=".65"') + star(104, 14, 11, '#e6fbff') + star(34, 22, 9, '#a5ebf2') + star(100, 76, 7, '#a5ebf2') + c(18, 46, 2, '#e6fbff') + c(84, 90, 2, '#e6fbff') + c(54, 10, 2, '#e6fbff') +
      ln('M30 92L40 98', G2, 5),
    // Healing heart between two laurel branches
    healer: ln('M60 108Q20 100 18 50', '#35795b', 4) + ln('M60 108Q100 100 102 50', '#35795b', 4) +
      [[19, 50, -12], [21, 66, -32], [28, 82, -50], [40, 96, -66]].map((a) => '<g transform="translate(' + a[0] + ' ' + a[1] + ') rotate(' + a[2] + ')">' + p('M0 2Q-10 -6 -5 -18Q5 -10 0 2Z', '#63c295') + p('M0 2Q12 -2 12 -13Q1 -11 0 2Z', '#4fa27c') + '</g><g transform="translate(' + (120 - a[0]) + ' ' + a[1] + ') scale(-1 1) rotate(' + a[2] + ')">' + p('M0 2Q-10 -6 -5 -18Q5 -10 0 2Z', '#63c295') + p('M0 2Q12 -2 12 -13Q1 -11 0 2Z', '#4fa27c') + '</g>').join('') +
      p('M60 88C34 70 28 54 32 42C37 28 53 28 60 41C67 28 83 28 88 42C92 54 86 70 60 88Z', '#e8636b') + p('M60 88V41C67 28 83 28 88 42C92 54 86 70 60 88Z', '#c9484f') + p('M54 44H66V53H75V65H66V74H54V65H45V53H54Z', '#fff5e6') +
      star(60, 15, 9, '#fff5e6') + star(88, 20, 6, G1) + star(32, 20, 6, G1),
    // War banner that leads the party
    support: ln('M34 12V112', W2, 7) + ln('M33 12V112', W1, 3) + p('M34 20H98Q92 34 98 50L84 62L98 76Q66 72 34 78Z', '#2f6fb0') + p('M34 62Q66 58 84 62L98 76Q66 72 34 78Z', '#245686') + ln('M38 26H91M38 72Q62 67 84 69', G2, 3) +
      p('M61 31L65.500 42L77 43L68 50.500L71 62L61 55.500L51 62L54 50.500L45 43L56.500 42Z', G1) + p('M61 31L65.500 42L77 43L68 50.500L71 62L61 55.500Z', G2) + c(34, 11, 6.500, G2) + c(32.500, 9.500, 2.400, G1) +
      ln('M34 84Q48 88 46 104', G2, 3) + c(46, 106, 3.500, G3),
  };
  window.ClassArt = { svg: (id) => '<svg class="clart" viewBox="' + (id === 'support' ? '6 0' : '0 0') + ' 120 120" aria-hidden="true">' + (ART[id] || '') + '</svg>' };
})();
