/* Retest UI */
(function () {
  'use strict';
  const E = window.Engine, PT = window.Patterns;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const APP_VERSION = '0.97.0', BUILD = 'gr-v184';
  const KEY = 'goldreplay.v1';
  const TFS = [[1, '1m'], [3, '3m'], [5, '5m'], [10, '10m'], [15, '15m'], [30, '30m'], [60, '1h'], [120, '2h'], [240, '4h'], [1440, '1D']];
  const ICON = {
    replay: '<svg viewBox="0 0 24 24"><path d="M7 3v3M7 14v4M7 6h0M5 6h4v8H5zM17 6v3M17 17v3M15 9h4v8h-4z"/></svg>',
    stats: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    plan: '<svg viewBox="0 0 24 24"><path d="M9 4h6v3H9zM7 5H5v16h14V5h-2M9 12h6M9 16h4"/></svg>',
    board: '<svg viewBox="0 0 24 24"><path d="M3 5h18v12H3zM6 17l-1.5 4M18 17l1.5 4M6.5 8h5v6h-5zM14 8h4v4h-4z"/></svg>',
    settings: '<svg viewBox="0 0 24 24"><path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  };
  const SPEEDS = [1, 2, 5, 15, 60];
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const fmt = (n, d = 2) => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const fdate = (tmin) => new Date(tmin * 60000).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';

  let P = null;           // profile
  let S = null;           // live session (alias of P.session)
  let atStart = false;    // Replay tab shows the start screen even though a session is saved (fresh app open)
  let chart, series, lines = [], timer = null, speedI = 0, tab = 'replay';
  let W = null, wStep = 0; // wizard
  const STEPS = ['Basics', 'Entry steps', 'Confluences', 'Rules', 'Review']; // plan editor pages (numbered dots at the top)

  function loadP() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function saveP() { try { if (frozen) return; trackDraws(); if (P && !noStamp) P._m = Date.now(); localStorage.setItem(KEY, JSON.stringify(P)); if (window.Sync) window.Sync.changed(false); } catch (e) {} }
  let noStamp = false, frozen = false;
  // drawing undo / redo (Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z)
  let uStack = [], rStack = [], uSnap = null, uVid = null, uQuiet = false;
  function trackDraws() {
    if (uQuiet || !S) return;
    if (uVid !== S.vid) { uVid = S.vid; uStack = []; rStack = []; uSnap = JSON.stringify(S.draws || []); return; }
    const s = JSON.stringify(S.draws || []);
    if (s !== uSnap) { uStack.push(uSnap); if (uStack.length > 100) uStack.shift(); rStack = []; uSnap = s; }
  }
  function undoRedo(redo) {
    if (!S || !chart) return;
    trackDraws();
    const from = redo ? rStack : uStack, to = redo ? uStack : rStack;
    if (!from.length) { toast(redo ? 'Nothing to redo' : 'Nothing to undo'); return; }
    to.push(uSnap); uSnap = from.pop(); S.draws = JSON.parse(uSnap);
    dSel = null; dGrab = false; dDraft = null; uQuiet = true; try { saveP(); } finally { uQuiet = false; }
    setDirty(); drawTb(); setOvMode();
  }
  const IKEY = 'goldreplay.imgs';
  function loadImgs() { try { return JSON.parse(localStorage.getItem(IKEY)) || []; } catch (e) { return []; } }
  function saveImgs(a) { try { if (frozen) return false; localStorage.setItem(IKEY, JSON.stringify(a)); if (P) { P._m = Date.now(); localStorage.setItem(KEY, JSON.stringify(P)); } if (window.Sync) window.Sync.changed(true); return true; } catch (e) { toast('Storage full, remove a picture first'); return false; } }
  function shrink(file) {
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onerror = rej;
      fr.onload = () => {
        const im = new Image(); im.onerror = rej;
        im.onload = () => { const k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.72)); };
        im.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function backupJSON() { return JSON.stringify({ v: 1, profile: P, imgs: loadImgs() }); }
  function doExport() {
    const blob = new Blob([backupJSON()], { type: 'application/json' });
    const f = new File([blob], 'gold-replay-backup.json', { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: 'Retest backup' }).catch(() => {}); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'gold-replay-backup.json'; a.click();
  }
  function doImport(file) {
    const fr = new FileReader();
    fr.onload = () => { try { const d = JSON.parse(fr.result); if (!d.profile || !d.profile.plan) throw new Error('not a backup'); P = d.profile; localStorage.setItem(KEY, JSON.stringify(P)); saveImgs(d.imgs || []); toast('Backup restored'); setTimeout(() => location.reload(), 600); } catch (e) { toast('That file is not a valid backup'); } };
    fr.readAsText(file);
  }
  function newProfile() { return { plan: null, xp: 0, streak: 0, bestStreak: 0, honest: 0, journal: [], session: null, sessionsDone: 0 }; }
  function defaultPlan() {
    return { name: '', market: 'XAUUSD (gold)', tfs: ['1D', '1m'], balance: 1000, steps: [''], conf: [], avoid: [''],
      risk: { pct: 2, minRR: 2, maxTrades: 2, dailyLoss: 5 } };
  }

  // ---------- modal / toast ----------
  function modal(html, cls) {
    const m = $('#modal'); m.onclick = null;
    m.innerHTML = '<div class="sheet ' + (cls || '') + '">' + html + '</div>';
    m.classList.add('on');
  }
  // iPhone keyboard: it covers the bottom of the screen without resizing the page, so lift popups above it.
  // The visual viewport is the part still visible; everything below it is keyboard.
  function kbLift() {
    const vv = window.visualViewport, m = $('#modal'); if (!vv || !m) return;
    const ae = document.activeElement, typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && ae.type !== 'checkbox' && m.contains(ae);
    const kb = typing ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
    m.style.setProperty('--kb', kb + 'px'); m.style.setProperty('--vvh', Math.round(vv.height) + 'px');
    m.classList.toggle('kbup', kb > 40);
    if (kb > 40 && typing) requestAnimationFrame(() => { try { ae.scrollIntoView({ block: 'nearest' }); } catch (e) {} });
  }
  if (window.visualViewport) { visualViewport.addEventListener('resize', kbLift); visualViewport.addEventListener('scroll', kbLift); }
  document.addEventListener('focusin', () => setTimeout(kbLift, 50));
  document.addEventListener('focusout', () => setTimeout(kbLift, 120));
  // ---------- option rows (.chips) scroll left to right, never wrap (Adrian 2026-12-23) ----------
  // Works for every .chips row by itself: swipe on a phone; wheel or click-and-drag with a mouse. A fade shows which side has more.
  const chipRows = document.getElementsByClassName('chips');
  let chipRaf = 0, chipTap = null, chipDrag = null;
  function chipFade(r) {
    const more = r.scrollWidth - r.clientWidth;
    r.classList.toggle('fl', more > 1 && r.scrollLeft > 1); r.classList.toggle('fr', more > 1 && r.scrollLeft < more - 1);
  }
  // Scroll the row (not the page) until this chip is fully visible, with a bit of the next one showing.
  function chipShow(r, c, smooth) {
    const a = r.getBoundingClientRect(), b = c.getBoundingClientRect(), pad = 36;
    const d = b.left < a.left + pad ? b.left - a.left - pad : b.right > a.right - pad ? b.right - a.right + pad : 0;
    if (d) r.scrollBy({ left: d, behavior: smooth ? 'smooth' : 'auto' });
  }
  // If the row happens to end right between two chips it looks complete. Nudge the spacing so one is visibly cut off.
  const CHIP_FIT = [[14, 8], [14, 6], [14, 10], [14, 12], [12, 8], [12, 6], [12, 10], [16, 8], [16, 10], [16, 12], [16, 14]]; // side padding, gap
  function chipFit(r) {
    if (r.scrollWidth - r.clientWidth <= 1) return;
    const cut = () => { const e = r.getBoundingClientRect().right; return [...r.children].some((c) => { const b = c.getBoundingClientRect(); return e - b.left >= 30 && b.right - e >= 14; }); };
    if (cut()) return;
    r.classList.add('fit');
    for (const [p, g] of CHIP_FIT) { r.style.setProperty('--cp', p + 'px'); r.style.setProperty('--cg', g + 'px'); if (cut()) return; }
    r.classList.remove('fit');
  }
  function chipSync() {
    chipRaf = 0;
    for (const r of chipRows) {
      if (!r._chips && r.clientWidth) {
        r._chips = true; chipFit(r); r.addEventListener('scroll', () => chipFade(r), { passive: true });
        // Many screens redraw after a tap: keep the row where it was. Otherwise start at the chosen option.
        const on = r.querySelectorAll('.chip.on');
        if (chipTap && chipTap.key === r.textContent && Date.now() - chipTap.t < 1000) r.scrollLeft = chipTap.left;
        if (on.length === 1) chipShow(r, on[0]);
      }
      chipFade(r);
    }
  }
  const chipSoon = () => { if (!chipRaf) chipRaf = requestAnimationFrame(chipSync); };
  new MutationObserver(chipSoon).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('resize', chipSoon);
  const chipRow = (e) => (e.target.closest ? e.target.closest('.chips') : null);
  document.addEventListener('wheel', (e) => {
    const r = chipRow(e); if (!r || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const more = r.scrollWidth - r.clientWidth; if (more <= 1 || (e.deltaY < 0 ? r.scrollLeft <= 0 : r.scrollLeft >= more - 1)) return; // at the end the page scrolls as usual
    e.preventDefault(); r.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 30 : 1);
  }, { passive: false });
  document.addEventListener('pointerdown', (e) => { const r = chipRow(e); chipDrag = r && e.pointerType === 'mouse' && e.button === 0 ? { r, x: e.clientX, left: r.scrollLeft, moved: false } : null; });
  document.addEventListener('pointermove', (e) => {
    if (!chipDrag) return; if (!(e.buttons & 1)) { chipDrag = null; return; }
    const d = e.clientX - chipDrag.x; if (Math.abs(d) > 5) chipDrag.moved = true;
    if (chipDrag.moved) chipDrag.r.scrollLeft = chipDrag.left - d;
  });
  document.addEventListener('click', (e) => {
    const dr = chipDrag; chipDrag = null;
    if (dr && dr.moved) { e.preventDefault(); e.stopPropagation(); return; } // the end of a drag is not a tap
    const r = chipRow(e), c = r && e.target.closest('.chip'); if (!c) return;
    chipTap = { key: r.textContent, left: r.scrollLeft, t: Date.now() };
    setTimeout(() => { if (r.isConnected) chipShow(r, c, true); }, 0);
  }, true);
  function closeModal() { const m = $('#modal'); m.classList.remove('on'); m.innerHTML = ''; }
  // Menus and info sheets: a tap on the dimmed area around the sheet closes it.
  // keep() can stop it (e.g. while there is unsaved text in a box).
  function tapOut(keep) { $('#modal').onclick = (e) => { if (e.target.id === 'modal' && !(keep && keep())) closeModal(); }; }
  function toast(t) {
    const el = $('#toast'); el.textContent = t; el.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('on'), 2200);
  }

  // ---------- data ----------
  async function loadData() {
    const box = $('#app');
    const dsId = window.CsvData ? CsvData.active() : '';
    if (dsId) {
      try {
        const set = await CsvData.get(dsId);
        if (set && set.buf) {
          box.innerHTML = '<div class="center"><div class="logo">&#9672;</div><h2>Retest</h2><div class="muted">Loading ' + esc(set.name) + '&hellip;</div></div>';
          E.setBuffers([set.buf]); E.SC = Math.pow(10, set.dec); E.DEC = set.dec; E.UNIT = 'units'; E.PK = (set.spread || 10 / E.SC) / 0.30; E.IVL = set.ivl || 1;
          DV = 'csv-' + set.id; DS = { id: set.id, name: set.name, spread: set.spread, ivl: set.ivl };
          [E.LOT, E.LOTN] = lotFor(set.name, set.dec);
          if (set.id === GOLD_ID) { DV = 'duka-1'; DS.gold = true; E.UNIT = 'oz'; E.PK = 1; } // same id as the old built-in gold, so old journal charts match
          return;
        }
      } catch (e) {}
      CsvData.setActive(''); // missing or unreadable: fall back to the practice market
    }
    // Built-in practice market: made-up prices generated on this device (practice.js). Real markets come from the
    // user's own MetaTrader / CSV import, because free real data may not be shared inside an app.
    box.innerHTML = '<div class="center"><div class="logo">&#9672;</div><h2>Retest</h2><div class="muted sm">v'+APP_VERSION+'</div><div id="prog" class="muted">Loading practice market&hellip;</div></div>';
    await new Promise((r) => setTimeout(r, 20));
    const PR = window.Practice;
    E.setBuffers([PR.build()]); E.SC = PR.SC; E.DEC = PR.DEC; E.UNIT = 'units'; E.PK = 1; E.IVL = 1;
    DV = PR.DV; DS = { id: PR.ID, name: PR.NAME, spread: PR.SPREAD, ivl: 1, practice: true };
    E.LOT = 100; E.LOTN = '100 units';
  }

  // ---------- boot ----------
  async function boot() {
    P = loadP() || newProfile();
    if (!P.set) P.set = { tf: 15, speed: 0 };
    speedI = Math.min(SPEEDS.length - 1, P.set.speed || 0);
    if (!P.ind) P.ind = [{ type: 'ema', inp: { len: 20 } }, { type: 'vol' }];
    P.ind = P.ind.map((e) => window.RTIND.norm(e)).filter(Boolean);
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
    // Back from Polar checkout: say thanks and tidy the address bar.
    { const q = new URLSearchParams(location.search), th = q.get('premium') === 'thanks' ? 'Welcome to Retest Premium! It unlocks in a few seconds.' : q.get('tip') === 'thanks' ? 'Thank you for the tip, it really helps :)' : '';
      if (th) { setTimeout(() => toast(th), 1200); history.replaceState(null, '', location.pathname); } }
    if (window.Sync) window.Sync.attach({
      getP: () => P, getImgs: loadImgs, perks: () => perksHtml(),
      refresh: () => { if (tab === 'settings' && !document.activeElement.matches('input')) renderSettings(); },
      applyRemote: (p, imgs, m) => { frozen = true; p._m = m; localStorage.setItem(KEY, JSON.stringify(p)); localStorage.setItem(IKEY, JSON.stringify(imgs || [])); localStorage.setItem('retest.sync.m', String(m)); location.reload(); },
      wipe: () => { frozen = true; goldDrop(); try { indexedDB.deleteDatabase('retest.media'); } catch (e) {} localStorage.removeItem(KEY); localStorage.removeItem(IKEY); localStorage.removeItem('retest.sync.m'); localStorage.removeItem('retest.sync.uid'); location.reload(); },
      fresh: () => freshStart(),
      authChanged: () => goldGuard(),
      entKnown: () => sRoll(),
      ask: (html, onDev, onCloud) => { modal(html); $('#sy_dev').onclick = () => { closeModal(); onDev(); }; $('#sy_cl').onclick = () => { closeModal(); onCloud(); }; }
    });
    try { await loadData(); } catch (e) {
      $('#app').innerHTML = '<div class="center"><h2>Could not load data</h2><p class="muted">' + esc(e.message) + '</p><button class="btn" onclick="location.reload()">Retry</button></div>';
      return;
    }
    if (!P.plan) { startWizard(false); return; }
    if (P.session && P.session.dv !== DV) { P.session = null; saveP(); }
    S = P.session;
    // Open on the Replay start screen, not inside a saved session. An unfinished session stays saved
    // (S keeps pointing at it) and the start screen offers to continue it.
    atStart = !!S;
    showTab('replay');
    setTimeout(() => moveNotice(0), 3500);
    setTimeout(() => freeEndNotice(0), 4000);
  }
  // Tell everyone once that free Premium ends on 9 January 2027. Waits for sign-in, and never opens over a running session or another pop-up.
  function freeEndNotice(tries) {
    const SEEN = 'retest.freeEndSeen'; if (localStorage.getItem(SEEN) || !window.Sync || !Sync.freeEnding) return;
    const wait = (Sync.authKnown && !Sync.authKnown() && !Sync.offline()) || (S && !atStart) || $('#modal').classList.contains('on') || $('#loadov');
    if (wait) { if (tries < 60) setTimeout(() => freeEndNotice(tries + 1), 5000); return; }
    if (!Sync.freeEnding()) return;
    localStorage.setItem(SEEN, String(Date.now()));
    modal('<h3>Free Premium ends on 9 January</h3><p class="sm">Until the end of Saturday 9 January 2027, every Premium feature is free for you.</p>' +
      '<p class="sm">After that, the growth forecast, more than ' + FREE_IND + ' indicators and Looks are part of Premium. The first 100 subscribers pay \u20ac2.99 a month instead of \u20ac3.99, for as long as they stay subscribed.</p>' +
      '<p class="muted sm">The whole game stays free, and you are never charged unless you choose to subscribe.</p>' +
      '<button class="btn big" id="fe_ok">Got it</button><button class="btn ghost big" id="fe_go">See Premium</button>');
    $('#fe_ok').onclick = closeModal;
    $('#fe_go').onclick = () => { closeModal(); setPage = 'premium'; showTab('settings'); };
  }
  // Retest moved to https://retest.fly (2026-12-17). On the old GitHub address, tell people once a day how to take
  // their data along: browsers keep each address's data separate, so it only comes over through an account or a backup file.
  function moveNotice(tries) {
    tries = tries || 0;
    // Wait (up to ~20 s) until sign-in has loaded, so signed-in people get the right advice.
    if (window.Sync && Sync.authKnown && !Sync.authKnown() && tries < 8) { setTimeout(() => moveNotice(tries + 1), 2500); return; }
    if (location.hostname !== 'adrianchanchev-del.github.io' || !P.plan || $('#modal').classList.contains('on')) return;
    const SEEN = 'retest.moveSeen'; if (Date.now() - +(localStorage.getItem(SEEN) || 0) < 864e5) return;
    localStorage.setItem(SEEN, String(Date.now()));
    const signed = !!(window.Sync && Sync.signedIn && Sync.signedIn());
    modal('<h3>Retest is moving to retest.fly</h3><p class="sm">Soon this address will open the new one by itself. Data on this phone stays on this address, so take it with you:</p>' +
      (signed ? '<p class="sm">You are signed in, so your data is saved to your account. On retest.fly just sign in with the same account and everything comes back.</p>'
        : '<p class="sm">You are not signed in, so your data only lives on this device. Create a free account (it saves everything to the cloud), or save a backup file and restore it on retest.fly.</p>') +
      '<p class="muted sm">Using Retest from your Home Screen? Open retest.fly in Safari and add it to your Home Screen again.</p>' +
      '<div class="tbtns">' + (signed ? '' : '<button class="ghost2" id="mv_bk">Save backup</button><button class="ghost2" id="mv_ac">Create account</button>') + '<button class="close" id="mv_ok">Got it</button></div>');
    $('#mv_ok').onclick = closeModal;
    if (!signed) { $('#mv_bk').onclick = () => { closeModal(); doExport(); }; $('#mv_ac').onclick = () => { closeModal(); authSheet(true); }; }
  }

  // ---------- wizard ----------
  function startWizard(editing) {
    W = JSON.parse(JSON.stringify(P.plan || defaultPlan()));
    W._editing = !!editing; wStep = editing ? 0 : -2; renderWizard();
  }
  // Terms / Privacy open on top of the app (with Go back) instead of leaving it, so nothing in progress is lost.
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href$="terms.html"], a[href$="privacy.html"]'); if (!a) return;
    e.preventDefault();
    let ov = $('#legalov'); if (ov) ov.remove();
    ov = document.createElement('div'); ov.id = 'legalov';
    ov.innerHTML = '<div class="lghead"><button class="backbtn" id="lg_back">' + UI.back + 'Go back</button></div><iframe src="' + a.getAttribute('href') + '" title="' + esc(a.textContent) + '"></iframe>';
    document.body.appendChild(ov);
    $('#lg_back').onclick = () => ov.remove();
  }, true);
  // ---------- first start: just Sign in or Create account ----------
  // Signing in loads the account's data; a new account (or one with nothing saved yet) starts with an empty
  // beginner plan via freshStart(). The detailed plan stays optional (Plan > Edit plan).

  const OBKEY = 'retest.onboard';   // Create-account answers, kept until the account exists (survives the Google redirect)
  function freshStart() {
    if (P.plan) return;
    closeModal();
    let ob = null; try { ob = JSON.parse(localStorage.getItem(OBKEY) || 'null'); } catch (e) {}
    localStorage.removeItem(OBKEY);
    W = defaultPlan(); W.steps = []; W.conf = []; W.avoid = [];
    W.level = ob && ob.exp && ob.exp !== 'new' ? 'intermediate' : 'beginner';
    if (ob) { W.name = ob.nick || ''; P.profile = Object.assign({}, ob, { at: Date.now() }); }
    if (W.level === 'beginner') { finishWizard(); return; }
    // Traders with experience go on to their plan (every step can be skipped).
    W._editing = false; wStep = 1; renderWizard();
  }
  function renderWelcome() {
    const off = window.Sync && window.Sync.offline();
    $('#app').innerHTML = '<div class="wiz"><div class="wbody"><div class="wel"><img src="icon-192.png" class="welico" alt=""><h2>Your trading hub.</h2><p class="muted">Everything behind the scenes you need to succeed. Learn, Practice, and Evolve.</p>' +
      '<button class="btn big" id="w_create">Create account</button><button class="btn big ghost" id="w_signin">Sign in</button>' +
      (off || !window.Sync ? '<button class="linkb" id="w_local">No connection? Continue without an account</button>' : '') +
      (window.Sync && window.Sync.switchHtml ? window.Sync.switchHtml(true) : '') + '</div></div></div>';
    $('#w_create').onclick = () => { OB = { nick: '', cls: null, exp: null, markets: [], goal: null, heard: null, heardOther: '' }; createStep(0); };
    $('#w_signin').onclick = () => authSheet(false);
    const lo = $('#w_local'); if (lo) lo.onclick = freshStart;
    if (window.Sync && window.Sync.bindSwitch) window.Sync.bindSwitch($('#app'));
  }
  // ---------- Create account: 6 quick questions, then email or Google ----------
  let OB = null;
  // Classes (Adrian 2026-12-27): the type of trader you want to be. Bounty stories use the name, nothing in play depends on it.
  // Saved in P.profile.cls. Each row: id, name, style, then what the style aims for: trades, hold time, RR, win rate, risk per trade.
  const CLASSES = [
    ['sword', 'Swordsman', 'Day trader', '1-3 a day', '1-4 hours', '1:2', '45%', '1%'],
    ['msword', 'Magic Swordsman', 'Mixes day and swing trading', '3-5 a week', '4-24 hours', '1:3', '35%', '1%'],
    ['archer', 'Archer', 'Waits for one clean shot', '1-3 a week', '2-8 hours', '1:4', '30%', '1%'],
    ['cmage', 'Close-Combat Mage', 'Scalper', '5-10 a day', '1-15 minutes', '1:1', '60%', '0.5%'],
    ['lmage', 'Long-Range Mage', 'Swing trader', '2-4 a month', 'days to weeks', '1:5', '25%', '1%'],
    ['healer', 'Healer', 'Protects the account first', 'about 1 a day', '1-3 hours', '1:1.5', '50%', '0.25%'],
    ['support', 'Supporter', 'Slow and steady trend follower', '1-2 a week', '1-5 days', '1:2.5', '40%', '0.5%'],
  ];
  const CLASS_STATS = ['Trades', 'Hold', 'RR', 'Win rate', 'Risk'];
  const CLASS_NOTE = 'What the numbers need to look like for this style to make money on paper, before costs. Not advice, and not a promise.';
  const classOf = (id) => CLASSES.find((c) => c[0] === id);
  const className = () => (classOf(P.profile && P.profile.cls) || [, ''])[1];
  const clsArt = (id) => (window.ClassArt ? ClassArt.svg(id) : '');
  // Locked once the player has confirmed the warning. Classes picked before the warning existed (v0.89.0) are not locked: those players get one last choice.
  const clsLocked = () => !!(P.profile && P.profile.clsLock && className());
  const CLASS_Q = 'What type of trader do you want to be?';
  const clsStats = (c) => '<span class="clst">' + CLASS_STATS.map((n, i) => '<span>' + n + '<em>' + c[i + 3] + '</em></span>').join('') + '</span><span class="clnote">' + CLASS_NOTE + '</span>';
  const clsInfo = (c) => '<span class="clsty">' + c[2] + '</span>' + clsStats(c);
  // Class screen (Adrian 2027-01-02): a card is only the name and its drawing. Tapping one shows its description, averages and
  // "Choose class" in one fixed panel at the top, which stays in view while scrolling. The cards never move.
  const clsTop = (id) => { const c = classOf(id); return c ? '<div class="cltop"><div class="clhead">' + clsArt(id) + '<div><b>' + c[1] + '</b><span class="clsty">' + c[2] + '</span></div></div>' + clsStats(c) + '<button class="btn big" data-clgo="' + id + '">Choose class</button></div>' : ''; };
  const classGrid = (sel) => '<div id="cl_top">' + clsTop(sel) + '</div><div class="clgrid">' + CLASSES.map((c) => '<button class="clcard' + (sel === c[0] ? ' on' : '') + '" data-cls="' + c[0] + '" aria-pressed="' + (sel === c[0]) + '"><b>' + c[1] + '</b>' + clsArt(c[0]) + '</button>').join('') + '</div>';
  // pick(id): a class was chosen with the button.
  function bindClassGrid(pick) {
    const top = $('#cl_top'), sheet = top.closest('.sheet');
    top.onclick = (e) => { const b = e.target.closest('[data-clgo]'); if (b) pick(b.dataset.clgo); };
    document.querySelectorAll('[data-cls]').forEach((b) => (b.onclick = () => {
      const y = b.getBoundingClientRect().top;
      top.innerHTML = clsTop(b.dataset.cls);
      document.querySelectorAll('[data-cls]').forEach((k) => { k.classList.toggle('on', k === b); k.setAttribute('aria-pressed', k === b); });
      // The panel appearing pushes the cards down once. If the list was scrolled, keep the tapped card where it was.
      if (sheet.scrollTop > 0) sheet.scrollTop += b.getBoundingClientRect().top - y;
    }));
  }
  function classWarn(id, yes, back) {
    const c = classOf(id);
    modal('<div class="clpop"><h3>' + c[1] + '</h3>' + clsArt(id) + '<p>You can only change your class if you reset your whole progress, so choose wisely.</p></div><div class="tbtns"><button class="ghost2" id="cw_n">Go back</button><button class="close" id="cw_y">Choose ' + c[1] + '</button></div>');
    $('#cw_n').onclick = back; $('#cw_y').onclick = yes;
  }
  function setClass(id, done) {
    P.profile = Object.assign({}, P.profile, { cls: id, clsLock: Date.now() }); saveP(); closeModal(); toast('Class set: ' + className());
    if (tab === 'board') renderBoard();
    if (done) done();
  }
  // done() runs when the player is finished here, with or without a class.
  function classSheet(done, sel) {
    const cur = (P.profile && P.profile.cls) || '', end = () => { closeModal(); if (done) done(); };
    if (clsLocked()) {
      const c = classOf(cur);
      modal('<div class="clpop"><h3>' + c[1] + '</h3>' + clsArt(cur) + clsInfo(c) + '<p class="muted sm">You can only change your class by resetting your whole progress, in Settings under Reset everything.</p></div><button class="btn ghost big" id="cl_x">Close</button>');
      tapOut(); $('#cl_x').onclick = end; return;
    }
    modal('<h3>' + CLASS_Q + '</h3>' + classGrid(sel || cur) + '<button class="btn ghost big" id="cl_x">' + (cur ? 'Close' : 'Not now') + '</button>', 'auth clsheet');
    $('#modal').onclick = (e) => { if (e.target.id === 'modal') end(); }; $('#cl_x').onclick = end;
    bindClassGrid((id) => classWarn(id, () => setClass(id, done), () => classSheet(done, id)));
  }
  // The class whose averages sit closest to the plan's risk, reward and trades per day. Compared as ratios, so 1% against 2% weighs the same as 1:2 against 1:4.
  const CLASS_FIT = { sword: [2, 2, 1], msword: [3, 1, 1], archer: [4, 1, 1], cmage: [1, 7, 0.5], lmage: [5, 1, 1], healer: [1.5, 1, 0.25], support: [2.5, 1, 0.5] }; // RR, trades a day, risk %
  function expectedClass(r) {
    const off = (a, b) => Math.abs(Math.log(a / b));
    const score = (id) => { const f = CLASS_FIT[id]; return 1.5 * off(r.minRR, f[0]) + off(r.maxTrades, f[1]) + off(r.pct, f[2]); };
    return CLASSES.map((c) => c[0]).reduce((a, b) => (score(b) < score(a) ? b : a));
  }
  function expectedSheet(done) {
    const id = expectedClass(P.plan.risk), n = classOf(id)[1];
    modal('<div class="clpop"><h3>You are expected to be ' + (/^[AEIOU]/.test(n) ? 'an ' : 'a ') + n + '</h3>' + clsArt(id) + '</div><div class="tbtns"><button class="ghost2" id="ex_c">Change</button><button class="close" id="ex_a">Accept</button></div>');
    $('#ex_a').onclick = () => classWarn(id, () => setClass(id, done), () => expectedSheet(done));
    $('#ex_c').onclick = () => classSheet(done);
  }
  const OBQ = [
    { k: 'nick', q: 'What should we call you?' },
    { k: 'exp', q: 'How much have you traded?', one: [['new', 'Complete beginner'], ['some', 'Some experience'], ['pro', 'Experienced']] },
    { k: 'cls', q: CLASS_Q },   // beginners only: everyone else gets a class suggested from their plan answers (expectedSheet)
    { k: 'markets', q: 'What do you want to trade?', many: [['gold', 'Gold'], ['forex', 'Forex'], ['indices', 'Indices'], ['crypto', 'Crypto']], sub: 'If you don\'t know what these are, pick any and you can change them later.' },
    { k: 'goal', q: 'What\'s your main goal?', one: [['learn', 'Learn the basics'], ['prop', 'Pass a prop firm challenge'], ['test', 'Test my strategy']] },
    { k: 'heard', q: 'How did you hear about Retest?', one: [['shorts', 'Short videos (TikTok, Reels, Shorts)'], ['youtube', 'YouTube videos'], ['reddit', 'Reddit'], ['friend', 'A friend'], ['other', 'Other']] },
  ];
  const obSteps = () => OBQ.filter((Q) => Q.k !== 'cls' || !OB || !OB.exp || OB.exp === 'new');
  function createStep(i) {
    if (i >= obSteps().length) { authSheet(true); return; }
    const Q = obSteps()[i], dots = '<div class="obdots">' + obSteps().concat([0]).map((_, j) => '<i class="' + (j === i ? 'on' : j < i ? 'done' : '') + '"></i>').join('') + '</div>';
    let body = '';
    if (Q.k === 'nick') body = '<input id="ob_nick" placeholder="Nickname" maxlength="24" autocomplete="nickname" value="' + esc(OB.nick) + '">';
    else if (Q.k === 'cls') body = classGrid(OB.cls);
    else if (Q.one) body = Q.one.map((o) => '<button class="obopt' + (OB[Q.k] === o[0] ? ' sel' : '') + '" data-ob="' + o[0] + '">' + o[1] + '</button>').join('') +
      (Q.k === 'heard' && OB.heard === 'other' ? '<input id="ob_other" placeholder="Where? (optional)" maxlength="60" value="' + esc(OB.heardOther || '') + '">' : '');
    else body = '<div class="chips obchips">' + Q.many.map((o) => '<span class="chip' + (OB[Q.k].includes(o[0]) ? ' on' : '') + '" data-obm="' + o[0] + '">' + o[1] + '</span>').join('') + '</div>';
    const needNext = (!Q.one && Q.k !== 'cls') || (Q.k === 'heard' && OB.heard === 'other');
    modal('<div class="auhead">' + (i ? '<button class="ib" id="ob_back" title="Back">' + UI.back + '</button>' : '<span></span>') + dots + '<button class="ib" id="au_x" title="Close">' + UI.close + '</button></div>' +
      '<h3>' + Q.q + '</h3>' + body + (Q.sub ? '<p class="muted sm obsub">' + Q.sub + '</p>' : '') +
      (needNext ? '<button class="btn big" id="ob_next">Next</button>' : ''), Q.k === 'cls' ? 'auth clsheet' : 'auth');
    $('#au_x').onclick = closeModal; $('#modal').onclick = (e) => { if (e.target.id === 'modal') closeModal(); };
    const bk = $('#ob_back'); if (bk) bk.onclick = () => createStep(i - 1);
    document.querySelectorAll('[data-ob]').forEach((b) => (b.onclick = () => { OB[Q.k] = b.dataset.ob; if (Q.k === 'exp' && OB.exp !== 'new') { OB.cls = null; OB.clsLock = 0; } if (Q.k === 'heard' && b.dataset.ob === 'other') { createStep(i); const o = $('#ob_other'); if (o) o.focus(); return; } createStep(i + 1); }));
    if (Q.k === 'cls') bindClassGrid((id) => classWarn(id, () => { OB.cls = id; OB.clsLock = Date.now(); createStep(i + 1); }, () => { OB.cls = id; createStep(i); }));
    const oth = $('#ob_other'); if (oth) oth.oninput = () => { OB.heardOther = oth.value.trim(); };
    document.querySelectorAll('[data-obm]').forEach((c) => (c.onclick = () => { const v = c.dataset.obm, L = OB[Q.k]; OB[Q.k] = L.includes(v) ? L.filter((x) => x !== v) : L.concat(v); c.classList.toggle('on'); upd(); }));
    const nx = $('#ob_next'), nk = $('#ob_nick');
    const upd = () => { if (nx) nx.disabled = Q.k === 'nick' ? !nk.value.trim() : !OB[Q.k] || !OB[Q.k].length; };
    if (nk) { nk.oninput = () => { OB.nick = nk.value.trim(); upd(); }; nk.onkeydown = (e) => { if (e.key === 'Enter' && !nx.disabled) nx.click(); }; setTimeout(() => nk.focus(), 60); }
    if (nx) { upd(); nx.onclick = () => createStep(i + 1); }
  }
  function authSheet(create) {
    const noG = window.Sync.noGoogle(); // set inside Instagram, Facebook and similar, where Google sign-in is blocked
    const dots = create ? '<div class="obdots">' + obSteps().concat([0]).map((_, j) => '<i class="' + (j === obSteps().length ? 'on' : 'done') + '"></i>').join('') + '</div>' : '';
    modal('<div class="auhead">' + (create ? '<button class="ib" id="ob_back" title="Back">' + UI.back + '</button>' + dots : '<h3>Sign in</h3>') + '<button class="ib" id="au_x" title="Close">' + UI.close + '</button></div>' +
      (create ? '<h3>Create your account</h3>' : '') +
      '<input id="au_em" type="email" placeholder="Email" autocomplete="email">' +
      '<input id="au_pw" type="password" placeholder="Password' + (create ? ' (6+ characters)' : '') + '" autocomplete="' + (create ? 'new-password' : 'current-password') + '">' +
      (create ? '<label class="inl au_age"><input type="checkbox" id="au_age"> I confirm I\'m 18 or older</label>' : '') +
      '<p class="sm au_st" id="au_st"></p>' +
      '<button class="btn big" id="au_go">' + (create ? 'Create account' : 'Sign in') + '</button>' +
      (noG ? '<p class="muted sm au_nog">' + esc(noG) + '</p>' : '<button class="btn big ghost" id="au_g">Continue with Google</button>') +
      (create ? '<p class="muted sm au_legal">By creating an account you agree to the <a href="terms.html" target="_blank" rel="noopener">Terms</a> and <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</p>'
        : '<button class="linkb" id="au_rs">Forgot password?</button>'), 'auth');
    $('#au_x').onclick = closeModal; $('#modal').onclick = (e) => { if (e.target.id === 'modal') closeModal(); };
    const say = (t) => { const e = $('#au_st'); if (e) e.textContent = t || ''; };
    const age = $('#au_age'), bk = $('#ob_back');
    if (bk) bk.onclick = () => createStep(obSteps().length - 1);
    const busy = (on) => document.querySelectorAll('#modal .btn').forEach((b) => (b.disabled = on || (age && !age.checked)));
    if (age) { age.onchange = () => busy(false); busy(false); }
    const run = async (fn, wait) => { if (create && OB) localStorage.setItem(OBKEY, JSON.stringify(OB)); busy(true); say(wait); const err = await fn(); busy(false); say(err || (create ? 'Account created, loading\u2026' : 'Signed in, loading\u2026')); };
    $('#au_go').onclick = () => { const em = $('#au_em').value.trim(), pw = $('#au_pw').value; if (!em || !pw) return say('Type your email and password'); run(() => (create ? window.Sync.signUp(em, pw) : window.Sync.signIn(em, pw)), create ? 'Creating your account\u2026' : 'Signing in\u2026'); };
    if (!noG) $('#au_g').onclick = () => run(() => window.Sync.google(), 'Opening Google\u2026');
    $('#au_pw').onkeydown = (e) => { if (e.key === 'Enter') $('#au_go').click(); };
    const rs = $('#au_rs'); if (rs) rs.onclick = async () => { const err = await window.Sync.reset($('#au_em').value.trim()); say(err || 'Reset email sent. Check your inbox.'); };
    setTimeout(() => { const e = $('#au_em'); if (e) e.focus(); }, 60);
  }
  function renderWizard() {
    if (wStep < 0) { renderWelcome(); return; }
    const first = !W._editing, off = first ? 1 : 0;   // first start: basics were on the welcome screens
    const prog = '<div class="wprog">' + STEPS.slice(off).map((s, j) => { const i = j + off; return '<span class="' + (i === wStep ? 'on' : i < wStep ? 'done' : '') + '">' + (j + 1) + '</span>'; }).join('') + '</div>';
    let body = '';
    if (wStep === 0) {
      body = (!W._editing && !P.plan && window.Sync ? window.Sync.cardHtml(true) : '') + '' + '<h2>What are you trading?</h2><p class="muted">A practice market is built in. Add real markets (gold, forex, indices) from MetaTrader in Settings.</p>' +
        '<label>Your name or trader tag</label><input id="w_name" value="' + esc(W.name) + '" placeholder="e.g. Andi">' +
        '<label>Market you trade</label><input id="w_mkt" value="' + esc(W.market || '') + '" placeholder="e.g. XAUUSD, NAS100, EURUSD" maxlength="30">' +
        '<label>Timeframes you use (tap to toggle)</label><div class="chips">' +
        TFS.map((t) => '<span class="chip ' + (W.tfs.includes(t[1]) ? 'on' : '') + '" data-tf="' + t[1] + '">' + t[1] + '</span>').join('') + '</div>';
    } else if (wStep === 1) {
      body = '<h2>How will you trade it?</h2><p class="muted">What do you wait for before you enter? One step per line, in order.</p><div id="stepsList">' +
        W.steps.map((s, i) => '<div class="row"><b>' + (i + 1) + '</b><input data-step="' + i + '" value="' + esc(s) + '" placeholder="e.g. Daily candle gives direction"><button class="x" data-delstep="' + i + '">&times;</button></div>').join('') +
        '</div><button class="btn ghost" id="addStep">+ Add step</button>';
    } else if (wStep === 2) {
      body = '<h2>Your confluences</h2><p class="muted">Add what you need to see, then pick the picture closest to your version.</p>' +
        '<div class="chips">' + PT.list.map((c) => '<span class="chip add" data-addconf="' + c.id + '">+ ' + esc(c.name) + '</span>').join('') + '<span class="chip add" data-addconf="custom">+ Custom</span></div><div id="confList">' + W.conf.map(confCard).join('') + '</div>';
    } else if (wStep === 3) {
      body = '<h2>Your rules</h2><p class="muted">When you should NOT trade, and how much you risk.</p>' +
        '<label>Do NOT enter if&hellip;</label><div id="avoidList">' +
        W.avoid.map((s, i) => '<div class="row"><input data-avoid="' + i + '" value="' + esc(s) + '" placeholder="e.g. I am chasing a candle that already ran"><button class="x" data-delavoid="' + i + '">&times;</button></div>').join('') +
        '</div><button class="btn ghost" id="addAvoid">+ Add rule</button>' +
        '<div class="grid2"><div><label>Risk per trade %</label><input id="r_pct" type="number" step="0.5" inputmode="decimal" value="' + W.risk.pct + '"></div>' +
        '<div><label>Minimum reward : risk</label><input id="r_rr" type="number" step="0.5" inputmode="decimal" value="' + W.risk.minRR + '"></div>' +
        '<div><label>Max trades per day</label><input id="r_max" type="number" inputmode="numeric" value="' + W.risk.maxTrades + '"></div>' +
        '<div><label>Daily loss limit %</label><input id="r_dl" type="number" step="0.5" inputmode="decimal" value="' + W.risk.dailyLoss + '"></div></div>';
    } else {
      body = '<h2>Your trading plan</h2><div class="card">' + planSummary(W) + '</div><p class="muted">Your trades are scored against this plan. You can edit it any time.</p>';
    }
    $('#app').innerHTML = '<div class="wiz">' + prog + '<div class="wbody">' + body + '</div><div class="wnav">' +
      (wStep > (first ? 1 : 0) ? '<button class="btn ghost" id="wBack">Back</button>' : (W._editing ? '<button class="btn ghost" id="wCancel">Cancel</button>' : '<span></span>')) +
      (first && wStep < 4 ? '<button class="linkb" id="wSkip">Skip for now</button>' : '') +
      '<button class="btn" id="wNext">' + (wStep === 4 ? (W._editing ? 'Save plan' : 'Start training') : 'Next') + '</button></div></div>';
    bindWizard();
  }

  function confLabel(c) {
    const lib = PT.get(c.id);
    const name = c.id === 'custom' ? (c.name || 'Custom') : lib.name;
    let v = '';
    if (c.neither || c.id === 'custom') v = c.text || '';
    else if (c.variant) { const vv = lib.variants.find((x) => x.id === c.variant); v = vv ? vv.label : ''; }
    return { name, v };
  }
  function confCard(c, i) {
    const lib = c.id === 'custom' ? null : PT.get(c.id);
    let h = '<div class="card conf"><div class="ctop"><b>' + esc(lib ? lib.name : 'Custom confluence') + '</b><button class="x" data-delconf="' + i + '">&times;</button></div>';
    if (!lib) {
      h += '<label>Name</label><input data-cname="' + i + '" value="' + esc(c.name || '') + '" placeholder="e.g. Session open"><label>Describe exactly what you need to see (required)</label><textarea data-ctext="' + i + '" rows="3">' + esc(c.text || '') + '</textarea>';
    } else {
      h += '<div class="muted sm">' + esc(lib.blurb) + ' Which looks like yours?</div><div class="pics">' +
        lib.variants.map((v) => '<div class="pic ' + (c.variant === v.id && !c.neither ? 'sel' : '') + '" data-pick="' + i + '|' + v.id + '">' + PT.svg(v) + '<div class="cap">' + esc(v.label) + '</div></div>').join('') +
        '<div class="pic none ' + (c.neither ? 'sel' : '') + '" data-pick="' + i + '|__none"><div class="nonebox">None of these</div><div class="cap">Mine looks different</div></div></div>';
      if (c.neither) h += '<label>Explain it definitively (required, at least a sentence)</label><textarea data-ctext="' + i + '" rows="3" placeholder="What exactly do you look for, and what makes it valid?">' + esc(c.text || '') + '</textarea>';
    }
    h += '<label>Why this one? (optional)</label><textarea data-cwhy="' + i + '" rows="2">' + esc(c.why || '') + '</textarea>' +
      '<label class="inl"><input type="checkbox" data-creq="' + i + '" ' + (c.required ? 'checked' : '') + '> Must-have (counts double)</label></div>';
    return h;
  }

  function planSummary(p) {
    let h = '<div><b>' + esc(p.name || 'Trader') + '</b> &middot; ' + esc(p.market) + ' &middot; ' + p.tfs.join(', ') + '</div>';
    if (!p.steps.filter(Boolean).length && !p.conf.length && !p.avoid.filter(Boolean).length) h += '<p class="muted sm" style="margin:10px 0 0">No entry steps or rules yet. Add them any time with Edit plan.</p>';
    if (p.steps.filter(Boolean).length) h += '<h4>Steps</h4><ol>' + p.steps.filter(Boolean).map((s) => '<li>' + esc(s) + '</li>').join('') + '</ol>';
    if (p.conf.length) h += '<h4>Confluences</h4><ul>' + p.conf.map((c) => { const l = confLabel(c); return '<li><b>' + esc(l.name) + '</b>' + (c.required ? ' (must-have)' : '') + (l.v ? ': ' + esc(l.v) : '') + (c.why ? '<div class="muted sm">Why: ' + esc(c.why) + '</div>' : '') + '</li>'; }).join('') + '</ul>';
    if (p.avoid.filter(Boolean).length) h += '<h4>Do not enter if</h4><ul>' + p.avoid.filter(Boolean).map((s) => '<li>' + esc(s) + '</li>').join('') + '</ul>';
    h += '<h4>Risk</h4><div>' + p.risk.pct + '% per trade &middot; min RR ' + p.risk.minRR + ' &middot; max ' + p.risk.maxTrades + ' trades/day &middot; ' + p.risk.dailyLoss + '% daily loss limit</div>';
    return h;
  }

  function bindWizard() {
    const q = (s) => document.querySelectorAll(s);
    q('[data-tf]').forEach((el) => el.onclick = () => { const t = el.dataset.tf; W.tfs = W.tfs.includes(t) ? W.tfs.filter((x) => x !== t) : W.tfs.concat(t); el.classList.toggle('on'); });
    q('[data-step]').forEach((el) => el.oninput = () => { W.steps[+el.dataset.step] = el.value; });
    q('[data-delstep]').forEach((el) => el.onclick = () => { W.steps.splice(+el.dataset.delstep, 1); if (!W.steps.length) W.steps.push(''); renderWizard(); });
    const as = $('#addStep'); if (as) as.onclick = () => { W.steps.push(''); renderWizard(); };
    q('[data-avoid]').forEach((el) => el.oninput = () => { W.avoid[+el.dataset.avoid] = el.value; });
    q('[data-delavoid]').forEach((el) => el.onclick = () => { W.avoid.splice(+el.dataset.delavoid, 1); if (!W.avoid.length) W.avoid.push(''); renderWizard(); });
    const aa = $('#addAvoid'); if (aa) aa.onclick = () => { W.avoid.push(''); renderWizard(); };
    q('[data-addconf]').forEach((el) => el.onclick = () => { W.conf.push({ id: el.dataset.addconf, variant: null, neither: false, text: '', why: '', required: false, name: '' }); renderWizard(); setTimeout(() => { const L = $('#confList'); if (L && L.lastElementChild) L.lastElementChild.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 50); });
    q('[data-delconf]').forEach((el) => el.onclick = () => { W.conf.splice(+el.dataset.delconf, 1); renderWizard(); });
    q('[data-pick]').forEach((el) => el.onclick = () => { const [i, v] = el.dataset.pick.split('|'); const c = W.conf[+i]; if (v === '__none') { c.neither = true; c.variant = null; } else { c.neither = false; c.variant = v; } renderWizard(); });
    q('[data-cname]').forEach((el) => el.oninput = () => { W.conf[+el.dataset.cname].name = el.value; });
    q('[data-ctext]').forEach((el) => el.oninput = () => { W.conf[+el.dataset.ctext].text = el.value; });
    q('[data-cwhy]').forEach((el) => el.oninput = () => { W.conf[+el.dataset.cwhy].why = el.value; });
    q('[data-creq]').forEach((el) => el.onchange = () => { W.conf[+el.dataset.creq].required = el.checked; });
    if (window.Sync && document.querySelector('#sy_in, #sy_out')) window.Sync.bind($);
    const rs = $('#w_restore'); if (rs) { rs.onclick = () => $('#w_rfile').click(); $('#w_rfile').onchange = (e) => e.target.files[0] && doImport(e.target.files[0]); }
    const bk = $('#wBack'); if (bk) bk.onclick = () => { collect(); wStep = (!W._editing && wStep === 1) ? -1 : wStep - 1; renderWizard(); };
    const sk = $('#wSkip'); if (sk) sk.onclick = () => { collect(); W.conf = W.conf.filter((c) => c.id === 'custom' ? (c.name || '').trim() && (c.text || '').trim().length >= 15 : c.neither ? (c.text || '').trim().length >= 15 : !!c.variant); finishWizard(); };
    const cn = $('#wCancel'); if (cn) cn.onclick = () => { W = null; showTab('plan'); };
    $('#wNext').onclick = () => {
      collect();
      const err = validateStep();
      if (err) { toast(err); return; }
      if (wStep < 4) { wStep++; renderWizard(); window.scrollTo(0, 0); return; }
      finishWizard(true);
    };
  }
  function collect() {
    const g = (id) => document.getElementById(id);
    if (g('w_name')) W.name = g('w_name').value.trim();
    if (g('w_mkt')) W.market = g('w_mkt').value.trim() || W.market;
    if (g('r_pct')) { W.risk.pct = +g('r_pct').value; W.risk.minRR = +g('r_rr').value; W.risk.maxTrades = Math.max(1, Math.floor(+g('r_max').value || 1)); W.risk.dailyLoss = +g('r_dl').value; }
  }
  function validateStep() {
    if (wStep === 0 && !W.tfs.length) return 'Pick at least one timeframe';
    if (wStep === 2) {
      for (const c of W.conf) {
        if (c.id === 'custom') { if (!(c.name || '').trim() || (c.text || '').trim().length < 15) return 'Custom confluence needs a name and a proper description'; }
        else if (c.neither) { if ((c.text || '').trim().length < 15) return 'Explain your "none of these" confluence in a full sentence'; }
        else if (!c.variant) return 'Pick a picture (or "None of these") for every confluence';
      }
    }
    if (wStep === 3) {
      const r = W.risk;
      if (!(r.pct > 0 && r.pct <= 10)) return 'Risk per trade must be between 0 and 10%';
      if (!(r.minRR > 0)) return 'Minimum RR must be above 0';
      if (!(r.dailyLoss > 0)) return 'Set a daily loss limit';
    }
    return null;
  }
  // asked: every plan question was answered, so end with the class the plan points to (unless the class is already locked).
  function finishWizard(asked) {
    W.steps = W.steps.map((s) => s.trim()).filter(Boolean);
    W.avoid = W.avoid.map((s) => s.trim()).filter(Boolean);
    const editing = W._editing; delete W._editing;
    P.plan = W; W = null;
    if (!editing) P.session = null;
    saveP(); S = P.session; const ask = asked && !clsLocked(); if (editing && !ask) toast('Plan saved');
    showTab('replay');
    const next = () => { if (!editing && !P.set.tourDone) setTimeout(tour, 500); };
    if (ask) expectedSheet(next); else next();
  }

  // ---------- shell ----------
  // Tapping the app icon: ask, save everything (open trade and an unsent quick note included), then open the website.
  // If this browser refuses to save, stay here instead of leaving with changes lost.
  function siteSheet() {
    pause();
    modal('<h3>Are you sure you want to go to the main website?</h3><p class="muted sm" id="gs_t">Don\'t worry, everything will be saved.</p><div class="tbtns"><button class="ghost2" id="gs_x">Cancel</button><button class="close" id="gs_go">Continue</button></div>');
    tapOut();
    $('#gs_x').onclick = closeModal;
    $('#gs_go').onclick = () => {
      closeNote(); saveP();
      let ok = false; try { ok = localStorage.getItem(KEY) === JSON.stringify(P); } catch (e) {}
      if (!ok) { $('#gs_t').textContent = 'This browser could not save your latest changes, so you are still in the app. Free up some space and try again.'; return; }
      location.href = './?site';
    };
  }
  function showTab(t) {
    tab = t; pause(); qStrikeCatchUp(); sRoll();
    const live = !!S && !atStart; // a session is on screen in the Replay tab
    pageTheme(t === 'replay' && live);
    document.body.classList.remove('fschart'); // never leave the tab bar hidden outside an active replay screen
    if (!(t === 'replay' && live) && fsNow()) fsExit();
    if (t !== 'replay') destroyChart();
    $('#app').innerHTML = (t === 'replay' && live ? '' : '<div id="brandbar"><button class="gosite" aria-label="Retest website"><img src="icon-192.png" alt=""><b>Retest</b></button></div>') + '<div id="view"></div><div class="dock">' + (t === 'replay' && live ? '<div id="tradebar"></div>' : '') + '<nav class="nav">' +
      [['replay', 'Replay'], ['stats', 'Journal & Data']].concat([['board', 'Bounties'], ['plan', 'Plan'], ['settings', 'Settings']]).map((x) => '<button data-tab="' + x[0] + '" class="' + (t === x[0] ? 'on' : '') + '">' + ICON[x[0]] + '<span>' + x[1] + '</span></button>').join('') + '</nav>' +
      (t === 'replay' && live ? '' : '<button id="fb_btn" class="fbfab' + (P.set.fbSent ? ' mini' : '') + '" aria-label="Send feedback">' + UI.chat + '<span>Feedback</span></button>') + '</div>';
    document.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { if (b.dataset.tab !== tab) showTab(b.dataset.tab); });
    // The app icon exists on every tab and in the replay's top bar, so one listener covers both.
    $('#app').onclick = (e) => { if (e.target.closest('.gosite')) siteSheet(); };
    { const fbb = $('#fb_btn'); if (fbb) fbb.onclick = () => feedbackSheet(); }
    if (t === 'replay') (live ? renderReplay() : renderStart());
    else if (t === 'stats') renderStats();
    else if (t === 'settings') renderSettings();
    else if (t === 'board') renderBoard();
    else renderPlan();
  }

  // ---------- session start ----------
  let DV = 'practice-3'; // data version: a saved session only resumes on the same data set
  let DS = null;     // data set in use: the user's own import, or the practice market (DS.practice)
  // Standard lot size for an imported market, guessed from its name and price decimals (commission is per lot).
  function lotFor(name, dec) {
    const n = String(name || '').toUpperCase().replace(/[^A-Z]/g, '');
    if (/XAU|GOLD/.test(n)) return [100, '100 oz'];
    if (/XAG|SILVER/.test(n)) return [5000, '5,000 oz'];
    if (/(EUR|USD|GBP|JPY|AUD|NZD|CAD|CHF|SEK|NOK|SGD|HKD|ZAR|MXN|PLN|TRY)(EUR|USD|GBP|JPY|AUD|NZD|CAD|CHF|SEK|NOK|SGD|HKD|ZAR|MXN|PLN|TRY)/.test(n) || dec >= 4) return [100000, '100,000 units'];
    return [1, '1 unit'];
  }
  const SESSIONS = [['Asia', 0], ['London', 7], ['New York', 13]]; // UTC start hours
  const sessName = (tmin) => { const h = Math.floor((tmin % 1440) / 60); return h < 7 ? 'Asia' : h < 13 ? 'London' : h < 21 ? 'New York' : 'Late'; };
  const fmtDay = (d) => new Date(d * 86400000).toUTCString().slice(0, 16);
  function dayList() {
    const out = [], d0 = Math.floor(E.t(0) / 1440), d1 = Math.floor(E.t(E.n() - 1) / 1440);
    for (let d = d0; d <= d1; d++) {
      const a = E.find(d * 1440 - 1), b = E.find(d * 1440 + 1439);
      if (b - a >= Math.max(3, Math.floor(300 / (E.IVL || 1)))) out.push(d);
    }
    return out;
  }
  // A session may only start if at least RUNWAY_MIN minutes (one calendar week,
  // about 5 trading days) of data follow it, so a replay never runs out mid-trade.
  // If the whole data set is shorter than that, fall back to the old 2-hour minimum.
  const RUNWAY_MIN = 7 * 1440;
  const runway = () => (E.n() && E.t(E.n() - 1) - E.t(0) > RUNWAY_MIN * 2 ? RUNWAY_MIN : 120);
  function startIdx(day, hour) {
    const tm = day * 1440 + hour * 60, i = E.find(tm - 1) + 1;
    if (i >= E.n() || E.t(i) - tm > Math.max(180, E.IVL || 1)) return -1;
    if (i < Math.min(120, Math.floor(E.n() / 10)) || E.t(E.n() - 1) - E.t(i) < runway()) return -1;
    return i;
  }
  let selDay = null, selSess = 1;
  // Start screen card for a saved session that is not finished yet.
  function resumeCard() {
    const q = S; if (!q) return '';
    const pnl = (q.balance || 0) - (q.startBal || 0), when = q.cur < E.n() ? E.t(q.cur) : q.startT;
    return '<div class="card sessc"><b>Unfinished session</b><p class="sm">' + fmtDay(Math.floor(when / 1440)) + ' &middot; ' + plural(q.trades || 0, 'trade') +
      ' &middot; <span class="' + (pnl >= 0 ? 'up' : 'dn') + '">' + fmt(pnl) + '</span>' + (q.open ? ' &middot; 1 trade open' : '') + '</p>' +
      '<button class="btn" id="s_resume">Continue session</button></div>';
  }
  function resumeSess() { atStart = false; showTab('replay'); setTimeout(flushAlerts, 300); }
  // Only one session at a time: an unfinished one must be continued or ended before a new one
  // starts or its account is changed. Returns true (and asks) when a saved session is waiting.
  function sessBusy() {
    if (!S) return false;
    modal('<h3>Unfinished session</h3><p>You already have a session going. Continue it, or end it first.</p>' +
      '<button class="btn big" id="un_go">Continue session</button><button class="btn ghost big" id="un_end">End it</button><button class="btn ghost big" id="un_x">Cancel</button>');
    tapOut();
    $('#un_go').onclick = () => { closeModal(); resumeSess(); };
    $('#un_end').onclick = () => { closeModal(); resumeSess(); setTimeout(endSession, 60); };
    $('#un_x').onclick = closeModal;
    return true;
  }
  // ---------- explanations (explain.js): what each part of trading is, for beginners ----------
  // Finished ones are saved as P.set.exDone = { id: 1 }. The start screen card is for beginners, until they hide it or try them all.
  // Each one also gives EX_GOLD gold the first time it is finished: P.set.exGold = { id: 1 } once paid.
  const EX_GOLD = 2;
  function exOpen(id) {
    pause();
    const cx = {
      show: (h) => { modal(h, 'exsheet'); tapOut(() => [...document.querySelectorAll('#modal input:not([type=range])')].some((i) => i.value.trim())); return $('#modal .sheet'); },
      close: () => { closeModal(); if (tab === 'replay' && $('#ex_card')) renderStart(); },
      isDone: (k) => !!(P.set.exDone || {})[k],
      gold: (k) => ((P.set.exGold || {})[k] ? '' : '<em class="exgold" aria-label="' + EX_GOLD + ' gold">' + coinIco + '+' + EX_GOLD + '</em>'),
      setDone: (k) => {
        const pay = !(P.set.exGold || {})[k]; if (!pay && (P.set.exDone || {})[k]) return;
        P.set.exDone = Object.assign({}, P.set.exDone, { [k]: 1 });
        if (pay) { P.set.exGold = Object.assign({}, P.set.exGold, { [k]: 1 }); coinTx(EX_GOLD, 'Explanation: ' + window.RTEXPLAIN.LIST.find((x) => x.id === k).n); }
        saveP(); if (pay) { refreshGold(); toast('+' + EX_GOLD + ' gold'); }
      },
      openPlan: () => { closeModal(); showTab('plan'); },
      addPlan: (k, text) => { P.plan[k] = (P.plan[k] || []).filter(Boolean).concat(text); saveP(); if (tab === 'plan') renderPlan(); },
    };
    if (id) window.RTEXPLAIN.openOne(cx, id); else window.RTEXPLAIN.openList(cx);
  }
  function exCard() {
    const L = window.RTEXPLAIN && window.RTEXPLAIN.LIST, d = P.set.exDone || {};
    if (!L || P.set.exHide || !P.plan || P.plan.level !== 'beginner' || L.every((x) => d[x.id])) return '';
    const n = L.filter((x) => d[x.id]).length;
    return '<div class="card exstart" id="ex_card"><b>New to trading?</b><button class="exx" id="ex_hide" aria-label="Hide">' + UI.close + '</button><p class="muted sm">See what each part is and try it on a small chart.' + (n ? ' ' + n + ' of ' + L.length + ' tried.' : '') + '</p><button class="btn ghost" id="ex_go">Explanations</button></div>';
  }
  function bindExCard() {
    const c = $('#ex_card'); if (!c) return;
    $('#ex_go').onclick = () => exOpen();
    $('#ex_hide').onclick = () => { P.set.exHide = true; saveP(); c.remove(); toast('You can find it in Settings, under Explanations'); };
  }
  function renderStart() {
    ensureEcon();
    let days = dayList().filter((d) => SESSIONS.some((s) => startIdx(d, s[1]) >= 0));
    if (!days.length) { $('#view').innerHTML = '<div class="page"><h2>No data</h2></div>'; return; }
    if (selDay == null || !days.includes(selDay)) selDay = days[days.length - 1];
    if (!curAcct() && (P.accts || []).length) { const L = P.accts, pick = L.slice().reverse().find((x) => x.status === 'active' && !x.old) || L[0]; P.curAcct = pick.id; saveP(); }
    const a0 = curAcct();
    const d0 = fmtDay(days[0]), d1 = fmtDay(days[days.length - 1]);
    $('#view').innerHTML = '<div class="page"><div class="phead"><h2>New session</h2>' + coinPill('s_coin') + '</div>' +
      resumeCard() + '<div class="card" id="ac_box"></div>' +
      '<div class="card sessc"><b>Backtesting session</b><div class="two">' +
      '<button class="btn" id="s_pick">Choose day</button><button class="btn ghost" id="s_rand">Random</button></div></div>' + exCard() + '</div>';
    bindExCard();
    $('#s_coin').onclick = coinHistory;
    const drawSess = () => {
      if (startIdx(selDay, SESSIONS[selSess][1]) < 0) selSess = SESSIONS.findIndex((s) => startIdx(selDay, s[1]) >= 0);
      $('#s_sess').innerHTML = SESSIONS.map((s, i) => { const ok = startIdx(selDay, s[1]) >= 0; return '<span class="chip ' + (i === selSess ? 'on' : '') + (ok ? '' : ' dis') + '" data-sess="' + i + '">' + s[0] + ' ' + String(s[1]).padStart(2, '0') + ':00</span>'; }).join('');
      document.querySelectorAll('[data-sess]').forEach((el) => (el.onclick = () => { if (el.classList.contains('dis')) { toast('No data for that session'); return; } selSess = +el.dataset.sess; drawSess(); }));
    };
    const pickDay = () => {
      modal('<h3>Choose day</h3><div class="muted sm">' + (DS ? esc(DS.name) : 'Practice market') + ', ' + d0 + ' to ' + d1 + '</div>' + (DS && DS.practice ? (goldOK() ? '<button class="linkbtn sm" id="s_gold">Use real gold (your account only)</button>' : '<div class="muted sm">Made-up prices for practice. Add a real market from MetaTrader in Settings.</div>') : '') +
        '<label>Day</label><select id="s_day">' + days.slice().reverse().map((d) => '<option value="' + d + '"' + (d === selDay ? ' selected' : '') + '>' + fmtDay(d) + '</option>').join('') + '</select>' +
        '<label>Session (UTC)</label><div class="chips" id="s_sess"></div>' +
        '<button class="btn big" id="s_go">Begin session</button><button class="btn ghost big" id="s_x">Cancel</button>');
      drawSess();
      const sg = $('#s_gold'); if (sg) sg.onclick = () => { closeModal(); goldStart(); };
      $('#s_day').onchange = () => { selDay = +$('#s_day').value; drawSess(); };
      $('#s_go').onclick = begin; $('#s_x').onclick = closeModal;
    };
    { const rc = $('#s_resume'); if (rc) rc.onclick = resumeSess; }
    $('#s_pick').onclick = () => { if (!sessBusy()) pickDay(); };
    $('#s_rand').onclick = () => {
      if (sessBusy()) return;
      const opts = []; days.forEach((d) => SESSIONS.forEach((s, i) => { if (startIdx(d, s[1]) >= 0) opts.push([d, i]); }));
      const pick = opts[Math.floor(Math.random() * opts.length)]; selDay = pick[0]; selSess = pick[1]; begin();
    };
    bindAcctBox(a0);
    function begin() {
      const a1 = curAcct(), idx = startIdx(selDay, SESSIONS[selSess][1]);
      if (!a1) { toast('Create a trading account first'); AD = fundDraft('two'); acctForm(); return; }
      const bal = a1.bal;
      if (idx < 0) { toast('No data for that session'); return; }
      const t = E.t(idx);
      if (a1 && a1.status !== 'active') { toast('This account is ' + a1.status + '. Start a new attempt first.'); return; }
      S = P.session = { dv: DV, cur: idx, tf: (P.set && P.set.tf) || 15, vid: Date.now(), startBal: bal, balance: bal, trades: 0, open: null, dayKey: Math.floor(t / 1440), dayStartBal: bal, dayTrades: 0, startT: t, acct: a1 ? a1.id : null, alerts: [] };
      if (a1) {
        if (a1.stage === 'phase' && a1.phaseDay == null) a1.phaseDay = S.dayKey;
        if (a1.stage === 'funded' && a1.cycleDay == null) a1.cycleDay = S.dayKey;
        if (a1.dayKey !== S.dayKey) acctDay(); else { S.dayStartBal = a1.dayStart; S.dayTrades = a1.dTr || 0; }
        S.dayStartBal = a1.dayStart; a1.mcall = 0; a1.timeUp = false;
      }
      atStart = false; saveP(); closeModal(); showTab('replay'); setTimeout(flushAlerts, 300);
    }
  }

  // ---------- news calendar (news.js: official release schedules, July 2023 to December 2026) ----------
  const NEWS = (window.RTNEWS && window.RTNEWS.list) || [];
  const NEWS_IMP = { high: 3, med: 2, low: 1 };
  // which currencies' news moves this market: read from the data set's name; gold and US markets = USD
  function newsCursOf(name) {
    const n = String(name || '').toUpperCase(), out = new Set();
    ['USD', 'EUR', 'GBP'].forEach((c) => { if (n.includes(c)) out.add(c); });
    if (/XAU|XAG|GOLD|SILVER|OIL|WTI|BRENT|NAS|NDX|NQ|US ?30|US ?100|US ?500|SPX|S&P|DOW|DJ|YM|\bES\b|BTC|ETH/.test(n)) out.add('USD');
    if (/GER|DAX|DE ?40|EU ?50|STOXX|FRA ?40|CAC|EURO/.test(n)) out.add('EUR');
    if (/UK ?100|FTSE|CABLE|POUND|STERLING/.test(n)) out.add('GBP');
    if (!out.size) out.add('USD');
    return out;
  }
  let newsCK = null, newsCV = null;
  const newsCurs = () => { if (DS && DS.practice) return new Set(); const k = DS ? DS.id + '|' + DS.name : 'gold'; if (k !== newsCK) { newsCK = k; newsCV = newsCursOf(DS ? DS.name : 'XAUUSD'); } return newsCV; };
  function newsIdx(x) { let lo = 0, hi = NEWS.length; while (lo < hi) { const m = (lo + hi) >> 1; if (NEWS[m].t < x) lo = m + 1; else hi = m; } return lo; }
  // level: 'high' = high only, 'all' = high + medium, 'low' = everything
  const newsMin = (level) => (level === 'high' ? 3 : level === 'low' ? 1 : 2);
  function newsIn(a, b, level) {
    const c = newsCurs(), mn = newsMin(level), out = [];
    for (let i = newsIdx(a); i < NEWS.length && NEWS[i].t <= b; i++) { const e = NEWS[i]; if (NEWS_IMP[e.imp] >= mn && c.has(e.cur)) out.push(e); }
    return out;
  }
  function newsAt(t, win, level) { const r = newsIn(t - win, t + win, level); return r.length ? r.reduce((x, y) => (NEWS_IMP[y.imp] > NEWS_IMP[x.imp] ? y : x)) : null; }
  const newsCovered = (t) => !!window.RTNEWS && t >= RTNEWS.from && t < RTNEWS.to;
  const hhmm = (t) => { const m = ((t % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + ' UTC'; };

  // ---------- accounts: funded prep + live ----------
  const curAcct = () => (P.accts || []).find((x) => x.id === P.curAcct) || null;
  const AC = () => (P && P.accts && S && S.acct ? P.accts.find((x) => x.id === S.acct) || null : null);
  const dowOf = (t) => (Math.floor(t / 1440) + 4) % 7; // 0 = Sunday
  function spreadFor(t, a) {
    if (!a || !a.cond) return 0.30 * E.PK;
    const c = a.cond, base = { tight: 0.2, normal: 0.3, wide: 0.5 }[c.spreadLvl || 'normal'];
    if (!c.varSpread) return base * E.PK;
    const m = ((t % 1440) + 1440) % 1440; let k = 1;
    if (m >= 1260 && m < 1380) k = 3.5; else if (m < 420) k = 1.4;
    if (newsAt(t, 3, 'all')) k = Math.max(k, 8); else if (newsAt(t, 15, 'high')) k = Math.max(k, 2);
    return +(base * k * E.PK).toFixed(E.DEC + 1);
  }
  function slipAmt(t, c) {
    const lvl = { low: 0.5, normal: 1, high: 2 }[c.slipLvl || 'normal'], mx = (newsAt(t, 5, 'all') ? 1.2 : 0.25) * lvl * E.PK;
    let v = Math.random() * mx; if (Math.random() < 0.2) v = -v * 0.5; return E.rp(v);
  }
  function applyEnv() {
    const a = AC(); let lev = 20, sp = 0.30 * E.PK, real = false;
    if (a) { lev = a.lev || 20; if (a.cond) { real = !!a.cond.varSpread; sp = spreadFor(S ? E.t(S.cur) : 0, a); } }
    E.LEV = lev; E.SPREAD = sp; E.REAL = real; E.nowT = S ? E.t(S.cur) : 0;
  }
  function tradeCond(a) { if (!a) return null; const c = a.type === 'live' ? a.cond : { comm: (a.cfg && a.cfg.comm) || 0 }; return (c.comm || c.swap) ? { comm: c.comm || 0, swap: !!c.swap, swapL: 0.20 * E.PK, swapS: 0.05 * E.PK } : null; }

  const ACT_STAGE = (a) => (a.demo ? 'Practice' : a.type === 'live' ? 'Live' : a.status === 'failed' ? 'Failed' : a.stage === 'funded' ? 'Funded' : 'Phase ' + (a.phase + 1) + '/' + a.cfg.ph.length);
  function acctInit(a) {
    const size = a.type === 'live' ? a.size0 : a.cfg.size;
    Object.assign(a, { status: 'active', bal: size, base: size, hw: size, days: {}, void: 0, dayKey: null, dayStart: size, phaseDay: null, lastT: null, lastDay: null, hint: 0, timeUp: false, warned: false, fail: null });
    a.lev = a.type === 'live' ? a.lev : a.cfg.lev;
    if (a.type === 'funded') { a.phase = 0; a.stage = a.cfg.ph.length ? 'phase' : 'funded'; if (a.stage === 'funded') { a.cycleDay = null; } }
    return a;
  }
  function acctM(a, eq) {
    const c = a.cfg || {}, size = a.base, days = a.days || {}, vals = Object.keys(days).map((k) => days[k]);
    const cp = vals.reduce((x, y) => x + y, 0), best = vals.length ? Math.max.apply(null, vals) : 0, share = cp > 0 && best > 0 ? best / cp * 100 : 0;
    const ph = a.type === 'funded' && a.stage === 'phase' ? c.ph[a.phase] : null, target = ph ? size * ph.t / 100 : 0;
    const dLevel = c.dailyDD ? a.dayStart - size * c.dailyDD / 100 : null;
    let mLevel = null;
    if (c.maxDD) {
      const trail = (a.hw || size) - size * c.maxDD / 100;
      mLevel = c.maxMode === 'trailing' ? trail : c.maxMode === 'lock' ? Math.min(size, trail) : size * (1 - c.maxDD / 100);
    }
    const dUsed = dLevel != null ? Math.max(0, (a.dayStart - eq) / (a.dayStart - dLevel)) : 0, mUsed = mLevel != null ? Math.max(0, (a.hw - eq) / ((a.hw || size) - mLevel)) : 0;
    return { cp, best, share, ph, target, dLevel, mLevel, dUsed, mUsed, tdays: vals.length, consOK: !c.cons || share <= c.cons };
  }
  function breachReason(a, eq) {
    const m = acctM(a, eq);
    if (m.dLevel != null && eq <= m.dLevel + 1e-9) return 'Daily drawdown limit hit';
    if (m.mLevel != null && eq <= m.mLevel + 1e-9) return 'Max drawdown limit hit';
    if (a.type === 'live' && eq <= 0.5) return 'Account blown';
    return null;
  }
  function pushAlert(o) { S.alerts = S.alerts || []; S.alerts.push(o); }
  function flushAlerts() {
    const mo = $('#modal'); if (!S || !S.alerts || !S.alerts.length || (mo && mo.classList.contains('on'))) return;
    const al = S.alerts.shift(); saveP();
    if (al.ru) { rankUp(al.ru, () => { closeModal(); setTimeout(flushAlerts, 40); }); return; }
    if (al.kind === 'wound') { qFailPop(al.title, al.html, () => { closeModal(); setTimeout(flushAlerts, 40); }); return; }
    modal('<h3>' + al.title + '</h3>' + al.html + '<button class="btn big" id="al_ok">' + (al.kind === 'fail' ? 'End session' : 'OK') + '</button>', 'tall nodismiss');
    $('#al_ok').onclick = () => { if (al.kind === 'fail') { closeModal(); runEnd(); } else { closeModal(); setTimeout(flushAlerts, 40); } };
  }
  function acctFail(a, reason) {
    a.status = 'failed'; a.fail = { reason, t: E.t(S.cur) }; qEvent('fail', { a });
    pushAlert({ kind: 'fail', title: a.type === 'live' ? 'Account closed' : 'Challenge failed', html: '<p class="dn"><b>' + esc(reason) + '</b></p><p class="muted sm">' + (a.type === 'live' ? 'Your live account balance reached zero.' : 'The rules of this account were broken. You can start a new attempt from the account card.') + '</p>' });
    saveP();
  }
  function acctClose(t) {
    const a = AC(); if (!a) return;
    a.bal += t.pnl; a.lastT = Math.max(a.lastT || 0, t.t1); a.lastDay = Math.max(a.lastDay || 0, Math.floor(t.t1 / 1440));
    const dk = Math.floor(t.t1 / 1440), c = a.cfg || {}; let counted = t.pnl;
    if (a.type === 'funded' && c.minHold && t.t1 - t.t0 < c.minHold && t.pnl > 0) { counted = 0; t.voided = true; pushAlert({ kind: 'info', title: 'Profit not counted', html: '<p>This trade was held under ' + c.minHold + ' min, so its profit does not count toward your target or consistency.</p>' }); }
    a.days[dk] = (a.days[dk] || 0) + counted; a.hw = Math.max(a.hw || 0, a.bal);
    const br = breachReason(a, a.bal);
    if (br) { acctFail(a, br); return; }
    if (a.type === 'funded' && a.stage === 'phase') acctPass(a);
    if (a.timeUp && a.status === 'active' && a.stage === 'phase') acctFail(a, 'Time limit for this phase ran out');
  }
  function acctPass(a) {
    const c = a.cfg, m = acctM(a, a.bal), ph = m.ph; if (!ph || m.cp < m.target) return;
    const needD = ph.d || 0, consReq = c.cons && c.consScope === 'all';
    if (m.tdays < needD || (consReq && !m.consOK)) {
      if (!a.hint) { a.hint = 1; pushAlert({ kind: 'info', title: 'Profit target reached', html: '<p>Not passed yet:</p><ul>' + (m.tdays < needD ? '<li>Trade on ' + (needD - m.tdays) + ' more day(s) (min ' + needD + ')</li>' : '') + (consReq && !m.consOK ? '<li>Consistency: your best day is ' + m.share.toFixed(0) + '% of profit, the limit is ' + c.cons + '%. Keep trading to dilute it.</li>' : '') + '</ul>' }); }
      return;
    }
    const last = a.phase >= c.ph.length - 1;
    a.hint = 0; a.timeUp = false; a.days = {}; a.void = 0; a.bal = a.base = c.size; a.hw = c.size; a.dayStart = c.size; S.balance = c.size; S.startBal = c.size; S.dayStartBal = c.size;
    if (last) {
      a.stage = 'funded'; a.cycleDay = a.lastDay; a.phaseDay = a.lastDay; qEvent('stage', { a });
      pushAlert({ kind: 'info', title: 'You are funded', html: '<p>All phases passed. The balance is reset to <b>' + fmt(c.size) + '</b> and payout rules now apply (' + c.split + '% split).</p><p class="muted sm">Open the account card to see when you can request a payout.</p>' });
    } else {
      a.phase++; a.phaseDay = a.lastDay;
      pushAlert({ kind: 'info', title: 'Phase ' + a.phase + ' passed', html: '<p>Moving to phase ' + (a.phase + 1) + ' of ' + c.ph.length + '. Balance reset to <b>' + fmt(c.size) + '</b>. Next target: ' + c.ph[a.phase].t + '%.</p>' });
    }
    saveP();
  }
  function acctDay() {
    const a = AC(); if (!a) return;
    a.dayKey = S.dayKey; a.dayStart = S.balance; a.warned = false;
    const ph = a.type === 'funded' && a.stage === 'phase' ? a.cfg.ph[a.phase] : null;
    if (ph && ph.md && a.phaseDay != null && S.dayKey - a.phaseDay > ph.md) { if (S.open) a.timeUp = true; else if (a.status === 'active') acctFail(a, 'Time limit for this phase ran out'); }
  }
  // returns a forced-close reason, or null
  function acctForce() {
    const a = AC(); if (!a || a.status !== 'active') return null;
    const t = E.t(S.cur), c = a.cfg || {}, eq = equity();
    a.hw = Math.max(a.hw || 0, eq); a.lastT = Math.max(a.lastT || 0, t); a.lastDay = Math.max(a.lastDay || 0, Math.floor(t / 1440));
    if (!S.open) return null;
    if (breachReason(a, eq) || a.timeUp) return 'BREACH';
    if (c.noWeekend) { const d = dowOf(t), m = t % 1440; if ((d === 5 && m >= 1290) || d === 6) return 'WEEKEND'; }
    if (a.type === 'live' && a.cond.margin) {
      const used = S.open.units * S.open.entry / E.LEV, lvl = used > 0 ? eq / used * 100 : 999;
      if (lvl < (a.cond.stopOut || 50)) return 'STOPOUT';
      if (lvl < 100 && !a.mcall) { a.mcall = 1; toast('Margin call: margin level ' + Math.round(lvl) + '%'); } else if (lvl >= 130) a.mcall = 0;
    }
    const m = acctM(a, eq);
    if (m.dLevel != null && m.dUsed >= 0.8 && !a.warned) { a.warned = true; toast('80% of your daily drawdown is used'); }
    return null;
  }
  function openGate(a, dir) {
    if (S.lockUntil && Date.now() < S.lockUntil) return 'No connection. Reconnecting...';
    if (!a) return null;
    if (a.status !== 'active') return 'This account is ' + a.status + '.';
    const c = a.cfg || {}, t = E.t(S.cur);
    if (a.type === 'funded') {
      if (c.news !== 'off') { const ev = newsAt(t, c.newsWin, c.news === 'all' ? 'all' : 'high'); if (ev) return 'No-news rule: ' + ev.name + ' at ' + hhmm(ev.t) + '. Wait ' + c.newsWin + ' min after it.'; }
      if (c.maxTrades && S.dayTrades >= c.maxTrades) return 'Max trades per day reached (' + c.maxTrades + ').';
      if (c.noWeekend) { const d = dowOf(t), m = t % 1440; if ((d === 5 && m >= 1230) || d === 6) return 'Weekend rule: no new trades near the Friday close.'; }
    }
    return null;
  }
  function closeGate(a) {
    if (S.lockUntil && Date.now() < S.lockUntil) return 'No connection. Reconnecting...';
    if (a && a.type === 'funded' && a.cfg.news !== 'off' && a.cfg.newsApply === 'both') { const ev = newsAt(E.t(S.cur), a.cfg.newsWin, a.cfg.news === 'all' ? 'all' : 'high'); if (ev) return 'No-news rule: cannot close during ' + ev.name + ' (' + hhmm(ev.t) + ').'; }
    return null;
  }

  // ---------- payouts ----------
  function payoutCheck(a) {
    const c = a.cfg, m = acctM(a, a.bal), dNow = a.lastDay != null ? a.lastDay : 0, since = dNow - (a.cycleDay == null ? dNow : a.cycleDay);
    const cap = c.pMax ? c.size * c.pMax / 100 : Infinity, gross = Math.max(0, Math.min(m.cp, cap));
    const rows = [['Days since ' + (a.payouts && a.payouts.length ? 'last payout' : 'funded') + ': ' + since + ' / ' + c.pMinDays, since >= c.pMinDays], ['Trading days this cycle: ' + m.tdays + ' / ' + c.pMinTD, m.tdays >= c.pMinTD],
      ['Profit this cycle: ' + fmt(m.cp) + (c.pMinProfit ? ' (min ' + fmt(c.size * c.pMinProfit / 100) + ')' : ''), m.cp > 0 && m.cp >= c.size * c.pMinProfit / 100]];
    if (c.pCons && c.cons) rows.push(['Best day ' + m.share.toFixed(0) + '% of profit (max ' + c.cons + '%)', m.consOK]);
    return { rows, ok: rows.every((r) => r[1]) && gross > 0 && a.stage === 'funded', gross, net: gross * c.split / 100 };
  }
  function doPayout(a) {
    const p = payoutCheck(a); if (!p.ok) return;
    a.bal -= p.gross; a.hw = a.bal; a.dayStart = a.bal; a.earned = (a.earned || 0) + p.net; coinTx(Math.floor(p.net / COIN.pay), 'Payout from ' + a.name); a.payouts = a.payouts || [];
    a.payouts.push({ t: a.lastT, gross: p.gross, net: p.net }); a.days = {}; a.cycleDay = a.lastDay; saveP(); qEvent('payout', { a, gross: p.gross });
  }

  // ---------- gold coins ----------
  // 1 coin per $100 of challenge size; live deposits are $10 per coin; payouts pay 1 coin per $5.
  const COIN = { fund: 100, live: 10, pay: 5, base: 10, streakMax: 10 };
  // Leverage sets the price (Adrian 2026-12-17): at 1:20 $100 costs 1 gold, +1 gold for every +10 leverage, so 1:100 = 9 gold per $100.
  // Withdrawals pay back at the same price. Accounts opened before this keep their old price (no gpr saved: funded 1, live 10 per $100).
  const LEV_OPTS = [20, 30, 40, 50, 60, 70, 80, 90, 100];
  const PRACTICE_BAL = 100;
  const goldPer100 = (lev) => Math.max(1, Math.round(1 + ((+lev || 20) - 20) / 10));
  const acctGpr = (a) => a.gpr || (a.type === 'funded' ? 100 / COIN.fund : 100 / COIN.live);
  const usdPerGold = (a) => 100 / acctGpr(a);
  const coins = () => (P.coins || 0);
  // ---- Premium ----
  // pro() is true for Premium members, and for everyone while Premium is not on sale to them yet (sync.js PREMIUM_TESTERS).
  // Free Premium from rank S is part of Sync.pro(): the Premium worker checks it, not this device (sRoll asks it).
  const pro = () => !window.Sync || !Sync.pro || Sync.pro();
  // The whole game is free: the board, every rank and all stats (Adrian 2026-12-26). Premium has two halves: feedback and looks.
  const PERKS = [
    ['Deeper feedback on your trading', [['Growth forecast', 'Pick a starting amount and see where your account could go, built from the stats you have unlocked. It gets more accurate as you level up.'], ['Unlimited indicators', 'Stack as many as your strategy needs. Free plan: 3 at a time.']]],
    ['Your look', [['Looks', 'Titles, Bounty Board styles and chart themes.']]],
  ];
  // Small icons: a lock on things Premium unlocks, a crown for Premium itself.
  const LOCK = '<svg class="lockic" viewBox="0 0 24 24" aria-label="Premium"><rect x="5" y="11" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>';
  const CROWN = '<svg class="crownic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5Z" fill="currentColor"/></svg>';
  const lockIf = () => (pro() ? '' : LOCK);
  // Donate button in Settings > About, shown to everyone. Ko-fi, not Polar: Polar's rules don't allow donations. Donating unlocks nothing.
  const TIP_URL = 'https://ko-fi.com/a_choo_stone';
  const tipOn = () => !!TIP_URL;
  const FREE_IND = 3;
  const perksHtml = () => PERKS.map((g) => '<div class="plh">' + g[0] + '</div><div class="perks">' + g[1].map((p) => '<div class="perk"><b>' + CROWN + p[0] + '</b><span class="muted sm">' + p[1] + '</span></div>').join('') + '</div>').join('') +
    '<p class="muted sm perkfree">The whole game stays free. You can also earn Premium: reach rank S on the Bounty Board and keep S active.</p>';
  function needPro(what) {
    modal('<h3>' + esc(what) + '</h3><p class="muted sm">This is part of Retest Premium.</p>' + perksHtml() +
      '<button class="btn big" id="np_go">See Premium</button><button class="btn ghost big" id="np_x">Not now</button>');
    $('#np_x').onclick = closeModal; tapOut();
    $('#np_go').onclick = () => { closeModal(); setPage = 'premium'; showTab('settings'); };
  }
  // ---- looks (Premium): titles, board styles, chart themes. Data in looks.js, choice in P.look, picked in Settings > Looks ----
  // look(k) is what to show right now: without Premium it falls back to the free look, but the choice stays saved.
  const LK = window.RTLOOKS;
  const look = (k) => (pro() && P && P.look && P.look[k]) || '';
  const lookPlate = (id) => LK.plate(id); // title badge as HTML, '' for no title
  const chartTheme = () => LK.chart(look('chart'));
  // Volume bars keep any color the user picked; only the default green and red follow the theme.
  const themed = (c) => (c === '#26a69a' ? chartTheme().up : c === '#ef5350' ? chartTheme().dn : c);
  const boardCls = () => { const b = look('board'); return b && LK.BOARDS.some((x) => x[0] === b) ? ' bd-' + b : ''; };
  // The page around the chart takes the theme's background, so the chart never sits in a box of another color.
  const pageTheme = (on) => { const id = on ? chartTheme().id : ''; if (id) document.documentElement.dataset.cth = id; else delete document.documentElement.dataset.cth; };
  function setLook(k, id) {
    if (id && !pro()) { needPro('Looks'); return false; }
    P.look = Object.assign({}, P.look); if (id) P.look[k] = id; else delete P.look[k];
    saveP(); return true;
  }
  const lookTile = (k, id, name, pic) => '<button class="lktile' + (look(k) === id ? ' on' : '') + '" data-lk="' + k + '" data-id="' + id + '" aria-pressed="' + (look(k) === id) + '">' + pic + '<span>' + (id ? lockIf() : '') + name + '</span></button>';
  const chartTiles = () => '<div class="chips lkrow">' + LK.CHARTS.map((c) => lookTile('chart', c.id, c.name, LK.chartPic(c))).join('') + '</div>';
  const looksHtml = () => '<div class="card lkcard"><b>Looks</b><h4>Title</h4><p class="muted sm">Shows next to your rank on the Bounty Board.</p>' +
    '<div class="chips lkrow">' + [['', 'No title']].concat(LK.TITLES).map((t) => '<button class="lkt' + (look('title') === t[0] ? ' on' : '') + '" data-lk="title" data-id="' + t[0] + '" aria-pressed="' + (look('title') === t[0]) + '">' + (t[0] ? lockIf() + lookPlate(t[0]) : '<span class="tplate none">No title</span>') + '</button>').join('') + '</div>' +
    '<h4>Bounty Board</h4><div class="chips lkrow">' + LK.BOARDS.map((b) => lookTile('board', b[0], b[1], LK.boardPic(b[0]))).join('') + '</div>' +
    '<h4>Chart</h4>' + chartTiles() + '</div>';
  function bindLooks(root, done) {
    requestAnimationFrame(() => root.querySelectorAll('.lkrow').forEach((r) => { const on = r.querySelector('.on'); if (on) chipShow(r, on); })); // start each row at the chosen look
    root.querySelectorAll('[data-lk]').forEach((b) => (b.onclick = () => {
      if (!setLook(b.dataset.lk, b.dataset.id)) return;
      root.querySelectorAll('[data-lk="' + b.dataset.lk + '"]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      if (done) done();
    }));
  }
  // Every change to the gold balance goes through here so it shows up in the gold history.
  function coinTx(d, why) {
    d = Math.round(d * 100) / 100; if (!d) return;
    P.coins = Math.round((coins() + d) * 100) / 100;
    if (d > 0 && !/^(Cashed out|Withdrawal)/.test(why)) P.coinsEarned = Math.round(((P.coinsEarned || 0) + d) * 100) / 100;
    (P.coinLog = P.coinLog || []).push({ t: Date.now(), d, why, bal: P.coins });
    if (P.coinLog.length > 400) P.coinLog.splice(0, P.coinLog.length - 400);
  }

  // ---------- mission board (free for everyone) ----------
  // Quest notices on a wooden board. Ranks E to S. Two kinds (Adrian 2026-12-27):
  //   main quests (d.main), written by Adrian: gold + rank points (stars x rank bonus; bars in QNEED);
  //   filler bounties, all the rest: gold + EXP (QXP), never rank points. They open once the main quests of your rank are cleared.
  // Everything lives in P.quest, which syncs with the profile, so it follows the player to every device.
  const QRANKS = ['E', 'D', 'C', 'B', 'A', 'S'];
  const QNEED = { E: 7, D: 11, C: 17, B: 26, A: 39 };
  // Failing makes the player wounded (Adrian 2027-01-02): no new bounties until they wrote a short report and, for a main quest, rested.
  // By the quest's rank: days of rest (0 = until local midnight) and the gold that skips the rest (never the report).
  // One rank above the player both double, and "until midnight" becomes a full day. Failing filler only needs the report.
  // Failing another main quest while still wounded from one: rank down (qDrop).
  const QREST = { E: 0, D: 0, C: 0, B: 1, A: 3, S: 7 };
  const QHEAL = { E: 50, D: 100, C: 200, B: 600, A: 1800, S: 5000 };
  // Bounties one rank above the player count double: twice the rank points (filler: XP), and twice the rest and recovery gold after failing (Adrian 2027-01-02).
  // A cleared one (done) keeps what it was when it was cleared (P.quest.up), whatever rank the player has now.
  const qUp = (d, done) => (done ? !!QS().up[d.id] : qRi(d.rank) > qRi(QS().rank));
  const qRest = (d, up) => (up ? QREST[d.rank] * 2 || 1 : QREST[d.rank]); // days, 0 = until midnight
  const qHeal = (d, up) => QHEAL[d.rank] * (up ? 2 : 1);
  const qRestTxt = (n) => (!n ? 'until midnight' : n === 1 ? 'a full day' : n === 7 ? 'a week' : n === 14 ? 'two weeks' : n + ' days');
  const QDAY = 864e5, QSLOTS = 3;
  // Rank S pays for Premium in 30-day turns (sRoll). Filler comes back after a week, so there is always a hard S bounty to clear.
  const QTURN = 30 * QDAY, QGOOD = 90;
  const acctMade = (a) => +String(a.id || '').slice(1) || 0; // account ids are 'a' + creation time
  // 6 categories x 6 ranks x 5 bounties. Each row: kind, params, title. Stars go 1,1,2,2,3 within a rank;
  // gold comes from QGOLD. Task text and rules are written from the kind, so they always match how it is tracked.
  const QCATS = [['disc', 'Discipline'], ['pat', 'Patience'], ['risk', 'Risk'], ['jour', 'Journal'], ['vari', 'Variety'], ['grind', 'Grind']];
  const QGOLD = { E: [5, 10, 20], D: [12, 25, 50], C: [25, 60, 120], B: [60, 150, 300], A: [150, 400, 800], S: [400, 1000, 3000] };
  const QXP = { E: [20, 35, 60], D: [35, 60, 100], C: [60, 100, 180], B: [100, 180, 320], A: [180, 320, 600], S: [320, 600, 1200] }; // filler EXP by stars
  const QSTAR = [1, 1, 2, 2, 3];
  // Main quests. To add one: a row with a new id, category, rank, stars, title, mission line, story and what is tracked (kind + params, see qText).
  // Optional: details (own bullets instead of the ones from qText), fail (failure condition), win and lose (closing messages).
  // {name} in a story becomes the player's class and nickname. Steady Hand and From the Ground Up are main quests too, marked main: 1 in QROWS.
  const QMAIN = [
    { id: 'spiderprince', cat: 'vari', rank: 'E', stars: 1, title: 'The Demon Spider Prince', k: 'strike', p: { n: 1, R: 2 },
      task: 'Kill the enemy\'s general - the Demon Spider Prince',
      story: 'Using "Journal After Every Trade" mode of backtesting, get an RR bigger than 1:2, making sure to follow your strategy and tick every box of the checklist. Be wary, the Prince is cautious and could evade with a counter unless you see the perfect opportunity! Good luck{name}!' },
    // ears: n on-plan wins in one session, judged when it ends. Every ear after n pays twice the gold of a normal one (gold / n).
    // Fails if win rate dropped by `drop` points between the nth ear and the end (Adrian: win rate only, one greedy loss after 5 straight wins is the lesson).
    { id: 'goblins', cat: 'jour', rank: 'E', stars: 3, title: 'Protect the Forest of Gathering', k: 'ears', p: { n: 5, drop: 10 },
      story: 'There have been reports of increased goblin activity in the Forest of Gathering. Go and investigate! To believe you, we need proof, so bring back at least 5 goblins\' right ears to clear the mission. Every extra right ear will give a bonus reward, but remember: overstaying your welcome might bring about trouble! Good luck on your adventures{name}!',
      details: ['Start a "Journal after every trade" backtesting session', 'Get 5 or more winning trades, which fully follow your strategy. Every extra one counts as double the gold!', 'Mission is cleared after ending the session'],
      fail: 'WR drops by 10% or more after getting the 5 winning trades',
      win: (n, gold) => 'Thank you for your help in managing the forest! ' + (n ? 'You even got ' + n + ' more kill' + (n === 1 ? '' : 's') + ' than needed, thus getting a reward of ' + gold + ' bonus gold! ' : '') + 'Thank you for your help, trader of the future!',
      lose: 'You didn\'t take your fatigue into account and got swarmed by goblins! Have that in mind next time!' },
    // A fight in phases, rules and tracking under "the Goblin Shaman" below. deep: how far towards the stop price must go in the finishing blow.
    { id: 'shaman', cat: 'vari', rank: 'D', stars: 2, title: 'The Goblin Shaman', k: 'shaman', p: { traps: 2, curses: 3, deep: 0.5 },
      story: 'The enemy\'s goblin shaman is casting curses upon our main army! Go help your nation by slaying the problematic evil! Be careful, it specializes in curses and traps, so you need a multitude of skills in order to outsmart it and slay it. You will need to disarm 2 traps, evade 3 curses and deal the finishing blow to the back of its neck! You got this{name}!',
      details: ['Load up your own MT5 data, as that is the most accurate path to learning your targeted market.', 'Can be executed on any type of account and journal system.',
        'Traps: Close losing trades before hitting SL. If it goes to TP after manual close, it doesn\'t count. Learn to read the chart, not guess.',
        'Curses: If a setup is available but something is stopping you, write a quick note on what it is, connect it to an entry drawing and see if you were correct. All evasions count, even if the trade goes to TP. Trust your judgement, as it is better to lose out on winning money than losing money.',
        'Finishing blow: After clearing the other conditions, get a winning trade that goes at least halfway into SL but you keep holding instead of closing, writing a quick note on why and connecting it to the entry drawing, after which the trade needs to hit TP.'],
      fail: 'You widen your stop on any trade' },
  ];
  const QROWS = {
    disc: {
      E: [['plan', { n: 5 }, 'By the Book'], ['plan', { n: 3, row: 1 }, 'Clean Start'], ['limits', { n: 1 }, 'Inside the Lines'], ['widen', { n: 5 }, 'Stop Means Stop'], ['plan', { n: 5, row: 1 }, 'Five Clean']],
      D: [['plan', { n: 10 }, 'Rulebook'], ['revenge', { n: 1, m: 3 }, 'Cool Head'], ['limits', { n: 3 }, 'Fenced In'], ['widen', { n: 10 }, 'Iron Stop'], ['plan', { n: 8, row: 1 }, 'Clean Eight']],
      C: [['plan', { n: 20 }, 'Second Nature'], ['revenge', { n: 3, m: 3 }, 'No Payback'], ['limits', { n: 5 }, 'Limit Keeper'], ['widen', { n: 20 }, 'Unbending'], ['plan', { n: 12, row: 1 }, 'Twelve Clean']],
      B: [['plan', { n: 35 }, 'Muscle Memory'], ['revenge', { n: 5, m: 4 }, 'Ice in the Veins'], ['limits', { n: 8, row: 1 }, 'Wall Builder'], ['widen', { n: 30 }, 'Line in the Sand'], ['plan', { n: 15, row: 1 }, 'Fifteen Flawless']],
      A: [['plan', { n: 60 }, 'Machine'], ['revenge', { n: 8, m: 4 }, 'Stone Cold'], ['limits', { n: 12, row: 1 }, 'The Warden'], ['widen', { n: 50 }, 'Unmoved'], ['plan', { n: 25, row: 1 }, 'Twenty-Five Flawless']],
      S: [['plan', { n: 100 }, 'Living Rulebook'], ['revenge', { n: 12, m: 5 }, 'Zero Tilt'], ['limits', { n: 20, row: 1 }, 'Iron Fence'], ['widen', { n: 80 }, 'Bedrock'], ['plan', { n: 40, row: 1 }, 'Perfect Forty']],
    },
    pat: {
      E: [['calm', { n: 2, m: 2 }, 'Wait For It'], ['note', { n: 1 }, 'Let It Pass'], ['hold', { n: 2, h: 1 }, 'Sit Tight'], ['tp', { n: 2 }, 'Let It Ride'], ['calm', { n: 2, m: 1 }, 'One Shot']],
      D: [['calm', { n: 4, m: 2 }, 'Slow Hands'], ['note', { n: 3 }, 'Not My Setup'], ['hold', { n: 4, h: 1 }, 'Hold Steady'], ['tp', { n: 5 }, 'Full Ride'], ['calm', { n: 4, m: 1 }, 'Sniper']],
      C: [['calm', { n: 6, m: 2 }, 'The Long Wait'], ['note', { n: 6 }, 'Pass List'], ['hold', { n: 6, h: 2 }, 'Let It Breathe'], ['tp', { n: 10 }, 'Target Practice'], ['calm', { n: 7, m: 1 }, 'One and Done']],
      B: [['calm', { n: 10, m: 2 }, 'Hunter'], ['note', { n: 10 }, 'Selective'], ['hold', { n: 10, h: 2 }, 'Patient Profits'], ['tp', { n: 15 }, 'Hold the Line'], ['calm', { n: 10, m: 1 }, 'Deep Patience']],
      A: [['calm', { n: 15, m: 2 }, 'Ambush'], ['note', { n: 15 }, 'The Picky One'], ['hold', { n: 15, h: 4 }, 'Slow Money'], ['tp', { n: 25 }, 'Diamond Hands'], ['calm', { n: 15, m: 1 }, 'A Day for One']],
      S: [['calm', { n: 25, m: 2 }, 'Apex Predator'], ['note', { n: 25 }, 'Master of No'], ['hold', { n: 25, h: 4 }, 'Time in the Trade'], ['tp', { n: 40 }, 'All the Way'], ['calm', { n: 25, m: 1 }, 'The Monk']],
    },
    risk: {
      E: [['cap', { n: 5, cap: 1 }, 'Small Bites'], ['sl', { n: 5 }, 'Seatbelt'], ['profit', { pct: 2, cap: 1, id: 'steady', main: 1 }, 'Steady Hand'], ['rr', { n: 1, R: 2 }, 'Double Up'], ['profit', { pct: 3, cap: 1 }, 'Measured Climb']],
      D: [['cap', { n: 10, cap: 1 }, 'One Percent'], ['sl', { n: 10 }, 'Safety Net'], ['rr', { n: 3, R: 2 }, 'Twice the Risk'], ['upsize', { n: 10 }, 'Same Size'], ['profit', { pct: 5, cap: 1 }, 'Five Up']],
      C: [['cap', { n: 15, cap: 1 }, 'Risk Manager'], ['sl', { n: 20 }, 'Always Covered'], ['rr', { n: 5, R: 2.5 }, 'Big Payoff'], ['upsize', { n: 20 }, 'No Doubling Down'], ['profit', { pct: 8, cap: 1 }, 'Climber']],
      B: [['cap', { n: 25, cap: 1 }, 'Capital Guard'], ['sl', { n: 30 }, 'Armored'], ['rr', { n: 8, R: 3 }, 'Triple Threat'], ['upsize', { n: 30 }, 'Steel Nerves'], ['profit', { pct: 10, cap: 1 }, 'Double Digits']],
      A: [['cap', { n: 40, cap: 0.75 }, 'Featherweight'], ['sl', { n: 50 }, 'Fortress'], ['rr', { n: 12, R: 3 }, 'Asymmetric'], ['upsize', { n: 50 }, 'Unshaken'], ['profit', { pct: 15, cap: 1 }, 'The Grower']],
      S: [['cap', { n: 60, cap: 0.5 }, 'Half a Percent'], ['sl', { n: 80 }, 'Untouchable'], ['rr', { n: 20, R: 3 }, 'Edge Hunter'], ['upsize', { n: 80 }, 'Ice Cold'], ['ground', { id: 'ground', main: 1 }, 'From the Ground Up']],
    },
    jour: {
      E: [['rnote', { n: 3, len: 20 }, 'First Pages'], ['refl', { n: 1 }, 'Look Back'], ['honest', { n: 3 }, 'Mirror'], ['snote', { n: 1 }, 'Session Diary'], ['snote', { n: 3 }, 'Three Sessions Down']],
      D: [['rnote', { n: 8, len: 30 }, 'Paper Trail'], ['refl', { n: 3 }, 'Second Look'], ['honest', { n: 8 }, 'No Excuses'], ['snote', { n: 3 }, 'Logbook'], ['snote', { n: 5, row: 1 }, 'Five in a Row']],
      C: [['rnote', { n: 15, len: 40 }, 'The Analyst'], ['refl', { n: 6 }, 'Hindsight'], ['honest', { n: 15 }, 'Straight Talk'], ['snote', { n: 6 }, 'Chronicle'], ['snote', { n: 8, row: 1 }, 'Eight Straight']],
      B: [['rnote', { n: 25, len: 50 }, 'Case Files'], ['refl', { n: 10 }, 'The Reviewer'], ['honest', { n: 25 }, 'Glass House'], ['snote', { n: 10 }, 'Field Notes'], ['snote', { n: 12, row: 1 }, 'Unbroken Diary']],
      A: [['rnote', { n: 40, len: 60 }, 'The Archive'], ['refl', { n: 15 }, 'Deep Review'], ['honest', { n: 40 }, 'Truth Teller'], ['snote', { n: 15 }, 'Memoir'], ['snote', { n: 18, row: 1 }, 'The Scribe']],
      S: [['rnote', { n: 60, len: 80 }, 'Library'], ['refl', { n: 25 }, 'Master Reviewer'], ['honest', { n: 60 }, 'Radical Honesty'], ['snote', { n: 25 }, 'Life Story'], ['snote', { n: 25, row: 1 }, 'Never Missed a Page']],
    },
    vari: {
      E: [['both', { n: 1 }, 'Both Ways'], ['tfs', { n: 2 }, 'Zoom Out'], ['inds', { n: 1 }, 'New Lens'], ['sess', { n: 1 }, 'Around the World'], ['own', { n: 3 }, 'Home Market']],
      D: [['both', { n: 3 }, 'Two-Sided'], ['tfs', { n: 3 }, 'Timeframe Tourist'], ['inds', { n: 2 }, 'Toolbox'], ['sess', { n: 2 }, 'Jet Lag'], ['own', { n: 5 }, 'Your Own Charts']],
      C: [['both', { n: 5 }, 'Bull and Bear'], ['tfs', { n: 4 }, 'Multi-Frame'], ['inds', { n: 3 }, 'Lab Work'], ['sess', { n: 3 }, 'Night Shift'], ['accts', { n: 1 }, 'Every Account']],
      B: [['both', { n: 8 }, 'Ambidextrous'], ['tfs', { n: 5 }, 'Shape Shifter'], ['inds', { n: 4 }, 'Tinkerer'], ['sess', { n: 5 }, 'Globetrotter'], ['own', { n: 15 }, 'Real Data Regular']],
      A: [['both', { n: 12 }, 'Any Direction'], ['tfs', { n: 6 }, 'All Frames'], ['inds', { n: 5 }, 'Inventor'], ['sess', { n: 8 }, 'Around the Clock'], ['accts', { n: 3 }, 'Account Master']],
      S: [['both', { n: 20 }, 'Two Edges'], ['tfs', { n: 7 }, 'Time Lord'], ['inds', { n: 6 }, 'Mad Scientist'], ['sess', { n: 12 }, 'World Trader'], ['own', { n: 40 }, 'Own Market Veteran']],
    },
    grind: {
      E: [['trades', { n: 5 }, 'First Steps'], ['chart', { n: 1 }, 'First Chart Day'], ['sessions', { n: 1 }, 'Opening Bell'], ['active', { n: 2 }, 'Coming Back'], ['days', { n: 3 }, 'Three Day Streak']],
      D: [['trades', { n: 15 }, 'Warming Up'], ['chart', { n: 3 }, 'Three Days Deep'], ['sessions', { n: 3 }, 'Regular'], ['active', { n: 4 }, 'Habit Forming'], ['days', { n: 5 }, 'Five Day Streak']],
      C: [['trades', { n: 30 }, 'Workhorse'], ['chart', { n: 7 }, 'A Week of Charts'], ['sessions', { n: 6 }, 'Committed'], ['active', { n: 7 }, 'A Week of Work'], ['days', { n: 7 }, 'Full Week']],
      B: [['trades', { n: 60 }, 'Grinder'], ['chart', { n: 14 }, 'Two Weeks Deep'], ['sessions', { n: 10 }, 'Double Digits'], ['active', { n: 12 }, 'Dedicated'], ['days', { n: 10 }, 'Ten Day Streak']],
      A: [['trades', { n: 100 }, 'Centurion'], ['chart', { n: 30 }, 'A Month of Charts'], ['sessions', { n: 20 }, 'Veteran'], ['active', { n: 20 }, 'Devoted'], ['days', { n: 14 }, 'Two Week Streak']],
      S: [['trades', { n: 200 }, 'Legend'], ['chart', { n: 90 }, 'A Quarter of Charts'], ['sessions', { n: 40 }, 'Lifer'], ['active', { n: 40 }, 'Obsessed'], ['days', { n: 30 }, 'Thirty Day Streak']],
    },
  };
  const QSES = ['Asia', 'London', 'New York'];
  const QACC = [['practice', 'Practice'], ['live', 'Live'], ['funded', 'Funded prep']];
  const plTxt = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const JT = 'Journal "After every trade" so your plan is checked.';
  // What each kind asks for: task line, rules, and (when it can break) what breaks it.
  function qText(k, p) {
    const n = p.n;
    switch (k) {
      case 'plan': return p.row ? [plTxt(n, 'trade') + ' in a row that fully follow your plan.', [JT, 'A trade that does not follow your plan ' + 'resets the count.'], 'You take a trade that breaks your plan.']
        : ['Take ' + plTxt(n, 'trade') + ' that fully follow your plan.', [JT, 'Off-plan trades do not count.']];
      case 'revenge': return ['End ' + plTxt(n, 'session') + ' of ' + p.m + '+ trades with zero revenge trades.', ['A revenge trade is a new trade within 15 minutes (chart time) of a loss.', 'Sessions with fewer than ' + p.m + ' trades do not count.'], 'You end a session of ' + p.m + '+ trades with a revenge trade in it.'];
      case 'limits': return [p.row ? plTxt(n, 'session') + ' in a row without going past your daily limits.' : 'End ' + plTxt(n, 'session') + ' without going past your daily limits.', ['Stay within your plan\'s max trades and daily loss.', 'Only sessions with at least one trade count.'], 'You take a trade past your daily trade or loss limit.'];
      case 'widen': return [plTxt(n, 'trade') + ' in a row without widening your stop.', ['Moving your stop further away resets the count.'], 'You widen a stop loss.'];
      case 'calm': return ['Trade ' + plTxt(n, 'chart day') + ' taking ' + (p.m === 1 ? 'only 1 trade' : 'no more than ' + p.m + ' trades') + ' that day.', ['Counts per day on the chart, however long your session runs.', 'A chart day with more than ' + plTxt(p.m, 'trade') + ' does not count.', 'Progress is checked when you end the session.']];
      case 'note': return ['Skip ' + plTxt(n, 'setup') + ' on purpose and write a quick note on why.', ['Use the note button on the chart during a session.']];
      case 'hold': return ['Hold ' + plTxt(n, 'winning trade') + ' for ' + p.h + '+ hour' + (p.h === 1 ? '' : 's') + ' of chart time before it closes.', ['Time from entry to exit on the chart.', 'Only winning trades count.']];
      case 'tp': return ['Close ' + plTxt(n, 'trade') + ' at your take profit, not earlier.', ['Only trades closed by their take profit count.']];
      case 'cap': return [plTxt(n, 'trade') + ' in a row risking ' + p.cap + '% or less.', ['Every trade must risk ' + p.cap + '% of the balance or less.'], 'You risk more than ' + p.cap + '% on a trade.'];
      case 'sl': return [plTxt(n, 'trade') + ' in a row, each with a stop loss.', ['Every trade must close with a stop loss set.'], 'You close a trade with no stop loss.'];
      case 'profit': return ['Make ' + p.pct + '% profit on your Practice account.', ['Trade on your Practice account.', 'Risk ' + p.cap + '% or less on every trade.'], 'You risk more than ' + p.cap + '% on a trade.'];
      case 'ground': return ['Open a $100 live account. Through any means, get a 10% payout on a $200k funded account.', ['Open a new $100 live account after accepting.', 'Open a new funded prep account of $200k or more.', 'Take one payout of at least 10% of its size ($20,000 on $200k).'], 'Your $200k funded account breaks a rule.'];
      case 'rr': return ['Win ' + plTxt(n, 'trade') + ' of ' + p.R + 'R or more.', ['R is the profit divided by what you risked.']];
      case 'shaman': return ['', []]; // always has its own story and details
      case 'strike': return ['Win ' + plTxt(n, 'trade') + ' with an RR bigger than 1:' + p.R + ', on plan, with every box ticked.', ['Pick "After every trade" when the session asks how you journal.', 'One trade has to do it all: close with a profit of more than ' + p.R + ' times what you risked, follow your plan, and have every checklist box ticked. Optional confluences can stay empty.', 'Missed? Try again on the next trade.']];
      case 'upsize': return [plTxt(n, 'trade') + ' in a row without raising your risk after a loss.', ['After a losing trade, the next trade risks the same % or less.'], 'You raise your risk right after a loss.'];
      case 'rnote': return ['Write ' + plTxt(n, 'trade review') + ' of ' + p.len + '+ characters.', [JT, 'The "What did you do well?" box must have ' + p.len + ' characters or more.']];
      case 'refl': return ['Add ' + plTxt(n, 'reflection') + ' to past trades or sessions.', ['Open a trade or session in Stats and add a reflection.']];
      case 'honest': return ['Get "Fully honest" on ' + plTxt(n, 'trade review') + '.', [JT, 'Answer the honesty check truthfully.']];
      case 'snote': return [p.row ? 'Write a session journal for ' + plTxt(n, 'session') + ' in a row.' : 'Write a session journal for ' + plTxt(n, 'session') + '.', ['Journal "Once, after the session" and answer at least one question.'].concat(p.row ? ['A session with trades but no journal resets the count.'] : []), p.row ? 'You end a session with trades and no session journal.' : ''];
      case 'both': return ['Close ' + n + ' long and ' + n + ' short ' + (n === 1 ? 'trade' : 'trades') + '.', ['Longs and shorts are counted apart.']];
      case 'tfs': return ['Close trades on ' + n + ' different timeframes.', ['The chart timeframe when the trade closes counts.']];
      case 'inds': return ['Close trades with ' + plTxt(n, 'different indicator') + ' on the chart.', ['Any indicator shown on the chart when a trade closes counts.']];
      case 'sess': return ['Close ' + plTxt(n, 'trade') + ' in each session: Asia, London and New York.', ['Asia 00:00, London 07:00, New York 13:00 UTC start.']];
      case 'own': return ['Close ' + plTxt(n, 'trade') + ' on your own imported market.', ['Import MetaTrader data in Settings, then trade on it.']];
      case 'accts': return ['Close ' + plTxt(n, 'trade') + ' on each account type: Practice, Live and Funded prep.', ['All simulated accounts. No real money.']];
      case 'trades': return ['Close ' + plTxt(n, 'trade') + '.', ['Any account, any market.']];
      case 'chart': return ['Backtest ' + plTxt(n, 'day') + ' of chart time.', ['Chart time covered by your sessions adds up.', 'Only sessions with at least one trade count.']];
      case 'sessions': return ['Finish ' + plTxt(n, 'session') + ' with at least one trade.', ['End the session with the End button.']];
      case 'active': return ['Backtest on ' + n + ' different calendar days.', ['Finish a session with at least one trade on each day.']];
      case 'days': return ['Backtest ' + n + ' calendar days in a row.', ['Finish a session with at least one trade every real day.', 'Missing a day resets the count.']];
    }
    return ['', []];
  }
  // Breaks that can fail a bounty: always for cap, sl, profit and ground; from rank C up also for the kinds below ("in a row" ones,
  // daily limits, revenge trades), so 9 of the 30 rank C fillers carry a penalty (Adrian 2027-01-02).
  const QHARD = { cap: 1, sl: 1, profit: 1, ground: 1 }, QBREAK = { limits: 1, widen: 1, upsize: 1, revenge: 1 }, QBREAKROW = { plan: 1, snote: 1 };
  const QUESTS = [];
  QCATS.forEach(([c]) => QRANKS.forEach((r) => (QROWS[c][r] || []).forEach((row, i) => {
    const [k, p, title] = row, tx = qText(k, p), stars = QSTAR[i];
    const strict = QHARD[k] || ((QBREAK[k] || (QBREAKROW[k] && p.row)) && 'CBAS'.includes(r)), fail = strict && tx[2] ? tx[2] : '';
    QUESTS.push({ id: p.id || c + r + i, cat: c, rank: r, stars, gold: QGOLD[r][stars - 1], title, k, p, main: !!p.main, task: tx[0], rules: fail ? tx[1].map((z) => z.replace('resets the count', 'fails the bounty')) : tx[1], fail });
  })));
  QMAIN.forEach((m) => { const tx = qText(m.k, m.p); QUESTS.push(Object.assign({ gold: QGOLD[m.rank][m.stars - 1], task: tx[0], rules: tx[1], fail: QHARD[m.k] && tx[2] ? tx[2] : '' }, m, { main: true }, m.details ? { rules: m.details } : {})); });
  const qXpBase = (d) => (d.main ? 0 : QXP[d.rank][d.stars - 1]);
  const qXp = (d, done) => qXpBase(d) * (qUp(d, done) ? 2 : 1); // filler one rank up gives double XP, like rank points on main quests
  // Players from before the nickname question have their trader name in the plan instead.
  const qStory = (d) => { const n = [className(), ((P.profile && P.profile.nick) || (P.plan && P.plan.name) || '').trim()].filter(Boolean).join(' '); return d.story.replace('{name}', () => (n ? ', ' + n : '')); };
  const qDef = (id) => QUESTS.find((x) => x.id === id);
  const qCatName = (c) => (QCATS.find((z) => z[0] === c) || [, ''])[1];
  let qCat = 'all', qFill = false; // filler page: category filter; which page of the board is open
  const qRi = (r) => QRANKS.indexOf(r);
  function QS() {
    const q = P.quest = P.quest || {};
    q.rank = q.rank || 'E'; q.pts = q.pts || 0; q.done = q.done || {}; q.hard = q.hard || {}; q.act = q.act || []; q.cool = q.cool || {}; q.up = q.up || {}; q.fell = q.fell || []; q.again = q.again || {}; q.sUntil = q.sUntil || 0;
    return q;
  }
  // Cleared main quests never come back. Cleared filler can be picked again at the 7th midnight after it, so the same weekday
  // a week later (Adrian 2027-01-02): clearing all 6 every day leaves the last two days of the week empty, on purpose.
  // A new 3-star S bounty must also be added to S_HARD in premium-worker/worker.js.
  const qHard = (d) => d.rank === 'S' && d.stars === 3;
  const qHeld = (d) => { const at = QS().done[d.id]; return !!at && !qLife(d) && !qAgain(d) && (d.main || Date.now() < qBack(at)); };
  const qBack = (at) => { const n = new Date(at); return new Date(n.getFullYear(), n.getMonth(), n.getDate() + 7).getTime(); };
  // A rank won back starts from zero, so its main quests can be played again (qAnew): rank points only, no gold.
  const qAgain = (d) => !!QS().again[d.id];
  const qGold = (d) => (qAgain(d) ? 0 : d.gold);
  // Main quests still open at the player's own rank. Filler opens when there are none. Rank S always has filler,
  // because keeping S needs a 3-star S bounty every 30 days (sRoll).
  const qMainLeft = () => QUESTS.filter((d) => d.main && d.rank === QS().rank && !qHeld(d) && !qAgain(d));
  const qFillOpen = () => QS().rank === 'S' || !!qLost() || !qMainLeft().length;
  function sActive() { return !!(P && P.quest && P.quest.rank === 'S' && P.quest.sUntil > Date.now()); }
  // The five habits that keep S active, each as a % of the trades (or sessions) between two moments. pct is null when there is nothing to judge.
  // The checklist does not count (Adrian 2026-12-26). Trades from before v0.79 have no stop or risk data, so they are skipped for those.
  function sHabits(from, to) {
    const inW = (x) => x.at > from && x.at <= to, all = P.tlog || [], L = all.filter(inW), bySid = {};
    all.forEach((x) => { if (x.sid) (bySid[x.sid] = bySid[x.sid] || []).push(x); });
    const rate = (A, ok) => (A.length ? Math.floor(A.filter(ok).length / A.length * 100 + 1e-9) : null);
    // Steady risk: no more than a quarter above the trader's usual risk, the middle one of the 20 trades before it.
    const risky = all.filter((x) => typeof x.rp === 'number'), pos = new Map(risky.map((x, i) => [x, i]));
    const steady = (x) => { const i = pos.get(x), b = risky.slice(Math.max(0, i - 20), i).map((y) => y.rp).sort((u, v) => u - v); return b.length < 3 || x.rp <= b[Math.floor(b.length / 2)] * 1.25 + 1e-9; };
    const calm = (x) => !(bySid[x.sid] || []).some((g) => g !== x && g.pnl < 0 && g.t1 <= x.t0 && x.t0 - g.t1 < 15);
    const wrote = (l) => l.mode !== 'end' || Object.values(l.notes || {}).some((v) => v && String(v).trim());
    return [
      ['Never widen a stop', rate(L.filter((x) => x.wd != null), (x) => !x.wd)],
      ['Steady risk size', rate(L.filter((x) => typeof x.rp === 'number'), steady)],
      ['Always have a stop loss', rate(L.filter((x) => x.stp != null), (x) => x.stp)],
      ['No trade within 15 minutes of a loss', rate(L.filter((x) => x.sid), calm)],
      ['Journal every session', rate((P.sessLog || []).filter((l) => inW(l) && l.st && l.st.n > 0), wrote)],
    ].map((h) => ({ name: h[0], pct: h[1], ok: h[1] == null || h[1] >= QGOOD }));
  }
  const sHardDone = (from, to) => QUESTS.some((d) => qHard(d) && P.quest.done[d.id] > from && P.quest.done[d.id] <= to);
  const sPass = (from, to) => sHardDone(from, to) && sHabits(from, to).every((h) => h.ok);
  // Runs when a tab opens and when a bounty or session ends. A finished turn is judged once: pass = 30 more days, else Premium pauses.
  // While paused, the last 30 days are checked instead, so a good month always wins it back.
  function sRoll() {
    const q = P && P.quest; if (!q || q.rank !== 'S') return;
    const now = Date.now(); if (q.sUntil > now) { sClaim(); return; }
    let won = 0;
    if (!q.sOff) while (q.sUntil && q.sUntil <= now && sPass(q.sUntil - QTURN, q.sUntil)) { q.sUntil += QTURN; won = 1; }
    if (q.sUntil <= now && sPass(now - QTURN, now)) { q.sUntil = now + QTURN; won = 1; }
    if (won && q.sUntil > now) { q.sOff = 0; saveP(); sClaim(); toast('Rank S is active. Premium is free until ' + sDate()); }
    else if (!q.sOff) { q.sOff = 1; saveP(); toast('Rank S is paused. Open Bounties to win it back.'); }
  }
  // The worker makes the same check on the saved profile and unlocks Premium (premium-worker/worker.js, /rank-s).
  const sClaim = () => { if (window.Sync && Sync.claimS) Sync.claimS(); };
  const sDate = () => new Date(P.quest.sUntil).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  // Board card for rank S: what keeps free Premium, and how this turn is going.
  function sCard() {
    const now = Date.now(), on = sActive(), from = on ? Math.min(now, P.quest.sUntil - QTURN) : now - QTURN, hard = sHardDone(from, now);
    const row = (name, ok, val) => '<div class="srow"><span>' + name + '</span><b class="' + (ok == null ? 'muted' : ok ? 'up' : 'dn') + '">' + val + '</b></div>';
    return '<div class="card scard"><b>' + (on ? 'Keep S active' : 'Win S back') + '</b><p class="muted sm">' + (on ? 'By ' + sDate() + ': one' : 'Over the last 30 days: one') + ' 3-star S bounty, and ' + QGOOD + '% or more on each habit.</p>' +
      row('3-star S bounty', hard || null, hard ? 'Done' : 'Not yet') + sHabits(from, now).map((h) => row(h.name, h.pct == null ? null : h.ok, h.pct == null ? 'No data yet' : h.pct + '%')).join('') + '</div>';
  }
  const qPts = (d, done) => (!d.main ? 0 : qUp(d, done) ? d.stars * 2 : !done && qRi(d.rank) < qRi(QS().rank) ? 0 : d.stars);
  // Why a number is doubled. Shown on hover, or by tapping the number in the bounty itself.
  const qWhy = (d, done) => {
    const pen = d.main && d.fail && (done ? 'failing it would have cost twice the rest' : 'failing it costs twice the rest');
    return (d.main ? 'This quest ' : 'This bounty ') + (done ? 'was' : 'is') + ' one rank above yours, so ' + (done ? 'it gave' : 'it gives') + ' twice the ' + (d.main ? 'rank points' : 'XP') + (pen ? ', and ' + pen : '') + '.';
  };
  const qWas = (a, b) => '<s class="qold">' + a + '</s> ' + b;
  const qTwice = (d, done, a, b) => (qUp(d, done) ? '<button type="button" class="q2x" aria-label="' + b + ' instead of ' + a + '. ' + qWhy(d, done) + '">' + qWas(a, '<b>' + b + '</b>') + '</button>' : b);
  const qTip = (d, done) => (qUp(d, done) ? '<span class="qtip" role="tooltip">' + qWhy(d, done) + '</span>' : '');
  // Penalty line on a bounty: two words (Adrian), the rest times and prices open on tap or hover.
  const qPenTxt = (d, done) => {
    if (!d.fail) return 'None';
    const up = qUp(d, done), v = (f) => { const a = f(false), b = f(up); return a === b ? b : qWas(a, '<b>' + b + '</b>'); };
    const tip = 'No new bounties until you write a short report' + (!d.main ? '.' : ' and rest ' + v((u) => qRestTxt(qRest(d, u))) + '. Skip the rest for ' + v((u) => qHeal(d, u).toLocaleString('en-US')) + ' gold.' + (up ? ' Doubled, because this quest ' + (done ? 'was' : 'is') + ' one rank above yours.' : ''));
    return '<button type="button" class="q2x" aria-describedby="q_pen"><b>' + (d.main ? 'Wounded status' : 'Short report') + '</b></button><span class="qtip" id="q_pen" role="tooltip">' + tip + '</span>';
  };
  const qFee = (d) => Math.min(coins(), Math.round(qGold(d) * 0.1 * 100) / 100);
  const STARS = (n) => '<span class="qstars">' + '&#9733;'.repeat(n) + '<i>' + '&#9733;'.repeat(3 - n) + '</i></span>';
  function qNotify(title, html) {
    if (S) { pushAlert({ kind: 'info', title, html }); setTimeout(flushAlerts, 60); }
    else { modal('<h3>' + title + '</h3>' + html + '<button class="btn big" id="qn_ok">OK</button>'); $('#qn_ok').onclick = closeModal; }
  }
  // Goblin ears in a session: on-plan wins since the bounty was accepted, and how win rate moved after the nth one.
  const qEarGold = (d) => 2 * d.gold / d.p.n;
  function qEars(d, x, hist) {
    const L = (hist || []).filter((h) => h.at >= x.at), n = d.p.n;
    let ears = 0, wins = 0, at = null;
    L.forEach((h, i) => { if (h.pnl > 0) { wins++; if (h.onplan) ears++; } if (ears >= n && !at) at = { wr: wins / (i + 1) * 100 }; });
    const wr = L.length ? wins / L.length * 100 : 0, bad = !!at && at.wr - wr >= d.p.drop - 1e-9;
    return { ears, at, wr, bad, extra: Math.max(0, ears - n) };
  }
  // ---- the Goblin Shaman ----
  // x.tr, x.cu: traps and curses done. x.w: what still waits for price: a trap (k 't', losing trade closed by hand) or a curse (k 'c', setup with a note that was not traded).
  // A trap counts when price reaches the avoided stop before the target. A curse counts at either one. x.tid: last trade opened since accepting.
  // x.b: the finishing blow on that trade: deep = price got p.deep of the way to the stop, note = reason written after that, tp = the target back then.
  const shReady = (x, p) => (x.tr || 0) >= p.traps && (x.cu || 0) >= p.curses;
  const shOn = () => (S && P.quest && P.quest.act ? P.quest.act.filter((x) => { const d = qDef(x.id); return d && d.k === 'shaman'; }) : []);
  const shWait = (x, k) => (x.w || []).filter((w) => !w.ok && (!k || w.k === k)).length;
  const shIn = (w, px) => (px - w.sl) * (px - w.tp) < 0;
  const shDraw = (d) => ({ dir: d.type === 'longpos' ? 1 : -1, en: d.pts[0].p, tp: d.pts[1].p, sl: d.pts[2].p });
  // Taking the stop off, or putting it back further away, is widening it too.
  const shWide = (t) => t.widened || (t.sl0 != null && (t.sl == null || t.dir * (t.sl0 - t.sl) > 1e-9));
  const shSoon = (m) => setTimeout(() => toast(m), 2300); // after the message about the trade itself
  function shHit(x, p, w, why) {
    w.ok = 1; const trap = w.k === 't';
    if (trap && why === 'TP') return 'Price hit the target, so this trap does not count';
    if (trap) { if ((x.tr || 0) >= p.traps) return ''; x.tr = (x.tr || 0) + 1; } else { if ((x.cu || 0) >= p.curses) return ''; x.cu = (x.cu || 0) + 1; }
    return (trap ? 'Trap disarmed (' + x.tr + '/' + p.traps + ')' : 'Curse evaded (' + x.cu + '/' + p.curses + '). ' + (why === 'SL' ? 'You were right, it hit the stop' : 'It hit the target, still counts')) + (shReady(x, p) ? '. Time for the finishing blow' : '');
  }
  // One new candle. Returns true when the finishing blow just got deep enough, so the replay can stop for the note.
  function shBar(x) {
    const p = qDef(x.id).p, t = S.open, b = x.b; let msg = '';
    if (x.w && x.w.length) x.w.forEach((w) => {
      if (w.ok || w.vid !== S.vid) return;
      if (!w.in) { if (shIn(w, E.close(S.cur))) w.in = 1; return; }
      const r = E.stepTrade(w, S.cur); if (r) msg = shHit(x, p, w, r.reason) || msg;
    });
    if (msg) { toast(msg); qPins(); }
    if (!t || !b || t.id !== x.tid) return false;
    if (b.deep) { if (b.tp == null) b.tp = t.tp; return false; }
    const st = t.sl0 != null ? t.sl0 : t.sl, c = E.bar(S.cur); if (st == null) return false;
    if (t.dir * (t.entry - (t.dir > 0 ? c.l : c.h)) < p.deep * t.dir * (t.entry - st) - 1e-9 || t.dir * (t.entry - st) <= 0) return false;
    b.deep = 1; b.tp = t.tp; qPins(); return true;
  }
  function shOpen(x, p) {
    const t = S && S.open; if (!t) return;
    x.tid = t.id; x.b = shReady(x, p) ? {} : null;
    x.w = (x.w || []).filter((w) => w.ok || w.k !== 'c' || w.dir !== t.dir || !shIn(w, t.entry)); // traded after all, so not an evasion
  }
  // Returns true when the quest ended.
  function shTrade(x, p, t) {
    if (t.id !== x.tid) return false; // opened before the quest was accepted
    if (shWide(t)) { qFail(x); return true; }
    const b = x.b; x.b = null;
    if (b && b.deep && b.note && t.reason === 'TP' && t.pnl > 0 && (b.tp == null || t.dir * (t.tp - b.tp) > -1e-9)) { qComplete(x); return true; }
    if (t.reason !== 'MANUAL' || t.pnl >= 0 || (x.tr || 0) >= p.traps) return false;
    const sl = t.sl0 != null ? t.sl0 : t.sl;
    if (sl == null || !t.tp) { shSoon('A trap needs a stop and a target on the trade'); return false; }
    (x.w = x.w || []).push({ k: 't', vid: S.vid, dir: t.dir, en: t.entry, sl, tp: t.tp, in: 1 }); shSoon('Trap set. It counts if price reaches your stop first');
    return false;
  }
  // A quick note was connected to a long/short drawing. Returns what to tell the player.
  function shNote(x, p, d) {
    const w = Object.assign({ k: 'c', vid: S.vid, a: d.pts[0].t }, shDraw(d)), t = S.open;
    if (t && t.dir === w.dir && shIn(w, t.entry)) {
      if (!x.b || t.id !== x.tid) return 'You are in this trade, so it is not an evasion';
      if (!x.b.deep) return 'Write it once price is halfway to your stop';
      x.b.note = 1; return 'Now hold until the target';
    }
    if ((x.cu || 0) >= p.curses) return '';
    if ((S.hist || []).some((h) => h.dir === w.dir && h.t0 * 60 >= w.a && shIn(w, h.entry))) return 'You traded this setup, so it is not an evasion';
    if ((x.w || []).some((o) => o.k === 'c' && o.vid === w.vid && o.dir === w.dir && Math.abs(o.en - w.en) <= Math.abs(w.en - w.sl) / 4 && (!o.ok || o.a === w.a))) return 'This setup already has its note';
    w.in = shIn(w, E.close(S.cur)) ? 1 : 0; (x.w = x.w || []).push(w); return 'Play on to see if you were right';
  }
  // The session is over: look further down the chart for everything that was still waiting.
  function shEnd(x, p) {
    const L = (x.w || []).filter((w) => !w.ok && w.vid === S.vid), out = [], end = Math.min(E.n() - 1, S.cur + 20000);
    L.forEach((w) => { for (let i = S.cur + 1; i <= end; i++) { if (!w.in) { if (shIn(w, E.close(i))) w.in = 1; continue; } const r = E.stepTrade(w, i); if (r) { const m = shHit(x, p, w, r.reason); if (m) out.push(m); return; } } out.push((w.k === 't' ? 'A trap' : 'A curse') + ' was never decided by price, so it does not count'); });
    x.w = []; x.b = null;
    if (out.length) pushAlert({ kind: 'info', title: qDef(x.id).title, html: '<p>What price did after your session:</p><ul>' + out.map((m) => '<li>' + m + '</li>').join('') + '</ul>' });
  }
  function shHint(x, p) {
    const n = shWait(x), b = x.b;
    if (!shReady(x, p)) return n ? n + ' waiting on price' : '';
    return !b ? 'Open your final trade' : !b.deep ? 'Hold halfway to your stop' : !b.note ? 'Write why you are holding' : 'Now hit your target';
  }
  const shParts = (x, p) => [['Traps', x.tr || 0, p.traps], ['Curses', x.cu || 0, p.curses], ['Finishing blow', 0, 0]];
  // The counter on the chart. Shown while the quest is pinned; can be dragged.
  function shHud() {
    const wrap = $('#chartwrap'), x = wrap && shOn().find((y) => y.pin); let el = $('#qhud');
    if (!x) { if (el) el.remove(); return; }
    const d = qDef(x.id), rd = shReady(x, d.p), hint = shHint(x, d.p);
    if (!el) { el = document.createElement('div'); el.id = 'qhud'; el.className = 'qhud'; el.innerHTML = '<div class="grip" title="Drag to move">' + UI.grip + '</div><button></button>'; wrap.appendChild(el); bindGrip(el.querySelector('.grip'), el, 'hud'); }
    const bt = el.querySelector('button'); bt.title = d.title;
    bt.innerHTML = '<span class="qhr">' + shParts(x, d.p).map((z) => '<span class="' + (z[2] ? (z[1] >= z[2] ? 'ok' : '') : rd ? 'now' : 'off') + '">' + z[0] + (z[2] ? ' <b>' + z[1] + '/' + z[2] + '</b>' : '') + '</span>').join('') + '</span>' + (hint ? '<em>' + hint + '</em>' : '');
    bt.onclick = () => { pause(); questSheet(d); };
    placeMovable('hud');
  }
  const qSessHist = () => (S && S.jmode === 'trade' ? S.hist : []);
  // A failed or dropped main quest is back at the player's next local midnight (Adrian 2026-12-28), filler after 24 hours.
  const qMidnight = (t) => { const n = new Date(t); return new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1).getTime(); };
  function qCoolEnd(d) {
    const v = QS().cool[d.id] || 0; if (!d.main || !v) return v;
    const n = new Date(v), atMidnight = n.getHours() + n.getMinutes() + n.getSeconds() + n.getMilliseconds() === 0;
    return atMidnight ? v : qMidnight(v - QDAY); // saved before v0.85.2 as fail time + 24 hours
  }
  const qCoolTxt = (d) => (d.main ? 'at midnight' : 'in ' + Math.ceil((qCoolEnd(d) - Date.now()) / 36e5) + 'h');
  function qComplete(x, extra) {
    const q = QS(), d = qDef(x.id), pts = qPts(d), xp = qXp(d), lv = E.levelFor(P.xp);
    q.act = q.act.filter((y) => y !== x); q.done[d.id] = Date.now();
    if (qRi(d.rank) > qRi(q.rank)) q.up[d.id] = 1; else delete q.up[d.id];
    if (qAgain(d)) extra = 0;
    const bonus = extra ? Math.round(extra * qEarGold(d) * 100) / 100 : 0, gold = qGold(d) + bonus;
    if (gold) coinTx(gold, 'Mission cleared: ' + d.title);
    delete q.again[d.id];
    if (xp) P.xp = (P.xp || 0) + xp;
    if (d.main && d.stars === 3 && d.rank === q.rank) q.hard[q.rank] = 1;
    q.pts += pts;
    let up = '';
    const back = qRegain(d, x); // returned rank E points can be enough to rank up
    while ((d.main || back === 'E') && QNEED[q.rank] && q.pts >= QNEED[q.rank] && q.hard[q.rank]) { q.rank = QRANKS[qRi(q.rank) + 1]; q.pts = 0; q.again = {}; up = q.rank;
      q.fell = q.fell.filter((y) => y.rank !== 'E'); const l = qLost(); if (l && l.rank === q.rank) { q.fell.pop(); qAnew(); } } // climbed back the normal way
    // The first time at S gives 30 days. Coming back after a drop carries on from the old end date, like the worker does.
    if (up === 'S' || back === 'S') { if (!q.sUntil) q.sUntil = Date.now() + QTURN; q.sOff = q.sUntil > Date.now() ? 0 : 1; }
    saveP(); if (up === 'S' || back === 'S') sClaim();
    const won = d.win ? '<p>' + esc(d.win(extra || 0, bonus.toLocaleString('en-US'))) + '</p>' : back ? '<p class="up"><b>' + (back === 'E' ? 'Your rank E points are back.' : 'You are rank ' + back + ' again' + (back === 'S' ? '.' : ', starting from 0 points. Its main quests are open again.')) + '</b></p>' : '';
    if (up) { const ru = { up, id: d.id, pts, gold }; if (won && S) pushAlert({ kind: 'info', title: 'Mission cleared', html: '<p><b>' + esc(d.title) + '</b></p>' + won }); if (S) { pushAlert({ kind: 'rank', ru }); setTimeout(flushAlerts, 60); } else rankUp(ru, closeModal); return; }
    sRoll(); if (tab === 'board') setTimeout(() => { if (back) boardAgain(); }, 0);
    qNotify('Mission cleared', '<div class="qstamp big r' + d.rank + '">' + d.rank + '</div><p><b>' + esc(d.title) + '</b></p>' + won + '<p>' + [gold && '+' + gold.toLocaleString('en-US') + ' gold', pts && '+' + plTxt(pts, 'rank point')].filter(Boolean).join(' &middot; ') + (xp ? ' &middot; +' + xp + ' XP' : '') + '</p>' + (E.levelFor(P.xp) > lv ? '<p class="up">Level ' + E.levelFor(P.xp) + '!</p>' : ''));
  }
  // Rank-up celebration (Adrian 2026-12-26): a party, not an offer. Premium gets one small line at the bottom, nothing more.
  function rankUp(ru, done) {
    const d = qDef(ru.id), r = ru.up, next = QRANKS[qRi(r) + 1], old = QRANKS[qRi(r) - 1];
    const bits = Array.from({ length: 26 }, (_, i) => '<i style="--x:' + ((i * 37) % 100) + '%;--dx:' + ((i * 53) % 90 - 45) + 'px;--d:' + (0.55 + (i * 29 % 90) / 100).toFixed(2) + 's;--c:' + ['#dcb45c', '#3f9b6e', '#3d7fc4', '#8a5cc8', '#d0663a'][i % 5] + ';--r:' + (i * 71 % 360) + 'deg"></i>').join('');
    modal('<div class="ruwrap"><div class="rubits" aria-hidden="true">' + bits + '</div><div class="rustage" aria-hidden="true"><div class="rurays r' + r + '"></div><div class="qstamp ruold r' + old + '">' + old + '</div><div class="qstamp runew r' + r + '">' + r + '</div></div>' +
      '<h2>You are now rank ' + r + '</h2><p>' + (r === 'S' ? 'The top of the board. ' + (sActive() ? 'Premium is yours free until ' + sDate() + ', and for as long as you keep S active.' : 'Win S back to get free Premium again.') : 'Rank ' + next + ' bounties are now open on your board.') + '</p>' +
      '<div class="rugot"><span>' + esc(d.title) + '</span><b>+' + (ru.gold ? ru.gold.toLocaleString('en-US') + ' gold' : plTxt(ru.pts, 'rank point')) + '</b></div></div>' +
      '<button class="btn big" id="ru_ok">Keep going</button><button class="btn ghost big" id="ru_board">See my bounties</button>' +
      (r === 'S' || (window.Sync && Sync.isPremium && Sync.isPremium()) ? '' : '<button class="linkb ruprem" id="ru_prem">Want more feedback? Look at Premium</button>'), 'tall nodismiss rusheet');
    $('#ru_ok').onclick = () => { done(); if (tab === 'board') renderBoard(); };
    $('#ru_board').onclick = () => { closeModal(); showTab('board'); };
    const pr = $('#ru_prem'); if (pr) pr.onclick = () => { closeModal(); setPage = 'premium'; showTab('settings'); };
  }
  // P.quest.wound: reps = reports still owed [{ id, m: main quest }], until = end of the rest, cost = gold to skip it, k = the trade that caused it.
  function qWound() {
    const q = P && P.quest, w = q && q.wound; if (!w) return null;
    if (!w.reps.length && w.until <= Date.now()) { delete q.wound; return null; }
    return w;
  }
  const qLeft = (t) => { const m = Math.max(1, Math.ceil((t - Date.now()) / 6e4)), h = Math.floor(m / 60), dd = Math.floor(h / 24); return dd ? dd + 'd ' + (h % 24) + 'h' : h ? h + 'h ' + (m % 60) + 'm' : m + 'm'; };
  // One rank down; at E, which has no lower rank, the rank points go instead (Adrian 2027-01-02). P.quest.fell remembers what was lost
  // [{ rank, pts, at }], newest last. Clearing one filler bounty a rank above the player, accepted after the drop, gives the newest back:
  // rank E points as they were, a rank from zero with its main quests open again (qAnew).
  const QREGAIN = 2; // fewest stars that filler needs (Adrian)
  const qLost = () => { const f = QS().fell; return f[f.length - 1] || null; };
  const qNextUp = () => QRANKS[qRi(QS().rank) + 1];
  const qLife = (d) => { const l = qLost(); return !!l && l.id === d.id; };
  const qCounts = (d) => !d.main && d.rank === qNextUp() && d.stars >= QREGAIN;
  function qDrop() {
    const q = QS(), from = q.rank, l = qLost(), at = Date.now(), had = q.pts; q.pts = 0;
    if (from !== 'E') { q.fell.push({ rank: from, pts: 0, at }); q.rank = QRANKS[qRi(from) - 1]; }
    else if (had && !l) q.fell.push({ rank: 'E', pts: had, at });
    else if (had && l.rank === 'E') { l.pts += had; l.at = at; delete l.id; } // after a fall from D the way back gives rank D itself, so E points don't matter
    const n = qLost();
    return '<p class="dn"><b>You were already wounded, so you ' + (from !== 'E' ? 'drop to rank ' + q.rank : had ? 'lose your ' + plTxt(had, 'rank point') : 'would lose your rank points, but you have none') + '.</b></p>' +
      (n ? '<p>' + qBackTxt() + '</p>' : '') + (from === 'S' && q.sUntil > Date.now() ? '<p class="muted sm">Your free Premium stays until ' + sDate() + '.</p>' : '');
  }
  const qBackTxt = () => { const l = qLost(); return 'Clear a rank ' + qNextUp() + ' filler bounty with ' + QREGAIN + ' or more stars to get ' + (l.rank === 'E' ? 'your ' + plTxt(l.pts, 'rank point') : 'rank ' + l.rank) + ' back.'; };
  function qRegain(d, x) {
    const q = QS(), l = qLost(); if (!l || !qCounts(d) || x.at < l.at) return '';
    q.fell.pop();
    if (l.rank === 'E') q.pts += l.pts; else { q.rank = l.rank; q.pts = 0; q.again = {}; qAnew(); }
    return l.rank;
  }
  // Start the current rank over: its cleared main quests open again, and so do those from one rank up that gave points here,
  // otherwise the points could be out of reach. Rank S has no points to earn, so nothing reopens there.
  function qAnew() {
    const q = QS(); if (!QNEED[q.rank]) return;
    delete q.hard[q.rank];
    QUESTS.forEach((d) => { if (d.main && q.done[d.id] && (d.rank === q.rank || (d.rank === qNextUp() && q.up[d.id]))) q.again[d.id] = 1; });
  }
  // The way back must always be on the board: if none of today's notices fit, one is added, even if it is still on its weekly break.
  function qLifeline(today) {
    const q = QS(), l = qLost(); if (!l) return;
    const ok = (d) => qCounts(d) && qCoolEnd(d) <= Date.now(), act = (d) => q.act.find((y) => y.id === d.id);
    if (l.id && ok(qDef(l.id) || {}) ) return;
    if (QUESTS.some((d) => qCounts(d) && ((act(d) && act(d).at >= l.at) || (ok(d) && !act(d) && !qHeld(d) && today.has(d.id))))) return;
    const L = QUESTS.filter((d) => ok(d) && !act(d)), rnd = qRand(q.salt + l.at), A = L.filter((d) => !qHeld(d)), B = A.length ? A : L;
    if (B.length) { l.id = B[Math.floor(rnd() * B.length)].id; saveP(); }
  }
  // part = 1 after failing, 0.5 after quitting a quest you started
  function qRestAdd(w, d, up, part) {
    const now = Date.now(), days = qRest(d, up); if (w.until <= now) w.cost = 0;
    w.until = Math.max(w.until, now + (days ? days * QDAY : qMidnight(now) - now) * part); w.cost = Math.max(w.cost, qHeal(d, up) * part);
  }
  // Started = a trade that can count for the quest was opened (or closed) after accepting it. From then on quitting a main quest wounds too (Adrian).
  const qWorks = (d, x, a) => (d.k === 'profit' ? !!(a && a.demo) : d.k === 'ground' ? !!a && acctMade(a) >= x.at : d.k === 'ears' || d.k === 'strike' ? !!S && S.jmode === 'trade' : true);
  const qHurts = (x) => !!(qDef(x.id).main && (x.go || x.pnl || x.last)); // pnl, last: quests already going before v0.96.0
  const qHalfTxt = (n) => (!n ? 'for half the time left until midnight' : n < 4 ? 'for ' + n * 12 + ' hours' : n === 7 ? 'for 3 and a half days' : 'for a week');
  function qQuitAsk(x) {
    const d = qDef(x.id), hurt = qHurts(x), up = qUp(d);
    modal('<h3>Quit this bounty?</h3><p>You are going to lose <b>' + qFee(d).toLocaleString('en-US') + ' gold</b> (10% of the reward) if you proceed.</p>' +
      (hurt ? '<p class="qwarn">You already started this quest, so quitting will wound you. No new bounties until you write a short report and rest ' + qHalfTxt(qRest(d, up)) + '. That is half the normal rest.</p>' : '<p class="muted sm">' + (d.main ? 'You have not traded on this quest yet, so quitting' : 'Quitting') + ' will not wound you.</p>') +
      '<div class="tbtns"><button class="ghost2" id="qq_no">Cancel</button><button class="sell" id="qq_go">Proceed</button></div>');
    $('#qq_no').onclick = () => questSheet(d);
    $('#qq_go').onclick = () => { if (!QS().act.includes(x)) closeModal(); else if (qHurts(x) && !hurt) qQuitAsk(x); else qQuit(x, hurt); }; // never wound without the warning
  }
  function qFail(x) {
    const q = QS(), d = qDef(x.id), now = Date.now(), up = qUp(d), w = qWound();
    const key = S ? S.vid + ':' + (S.hist || []).length : 't' + now; // one bad trade that fails two quests is one wound, not a rank down
    const again = d.main && w && w.k !== key && (w.until > now || w.reps.some((y) => y.m));
    q.act = q.act.filter((y) => y !== x); q.cool[d.id] = d.main ? qMidnight(now) : now + QDAY;
    const n = w || (q.wound = { reps: [], until: 0, cost: 0 });
    n.reps.push({ id: d.id, m: d.main ? 1 : 0 });
    if (d.main) {
      qRestAdd(n, d, up, 1); n.k = key;
    }
    const drop = again ? qDrop() : ''; saveP();
    const html = '<p><b>' + esc(d.title) + '</b></p>' + (d.lose ? '<p>' + esc(d.lose) + '</p>' : '') + '<p class="dn">' + esc(d.fail || '') + '</p>' + drop +
      '<p><b>You are wounded.</b> No new bounties until you ' + (d.main ? 'write a short report and rest ' + qRestTxt(qRest(d, up)) : 'write a short report') + '.</p>' +
      '<p class="muted sm">' + (d.main && up ? 'The rest is doubled, because the quest was one rank above yours. ' : '') + 'Accepted bounties keep going. The notice returns to the board ' + (d.main ? 'at midnight' : 'in 24 hours') + '.</p>';
    if (S) { pushAlert({ kind: 'wound', title: 'Mission failed', html }); setTimeout(flushAlerts, 60); } else qFailPop('Mission failed', html, closeModal);
  }
  const boardAgain = () => { if (tab === 'board' && $('#q_swap')) renderBoard(); };
  function qFailPop(title, html, done) {
    modal('<h3>' + title + '</h3>' + html + '<button class="btn big" id="qf_rep">Write the report</button><button class="btn ghost big" id="qf_ok">Later</button>', 'tall nodismiss');
    $('#qf_rep').onclick = () => qReport(done); $('#qf_ok').onclick = () => { done(); boardAgain(); };
  }
  const QREPMIN = 10;
  function qReport(done) {
    const q = QS(), w = qWound(), rep = w && w.reps[0]; if (!rep) { done(); return; }
    const d = qDef(rep.id) || { title: 'Bounty' };
    modal('<h3>Report: ' + esc(d.title) + '</h3>' + (d.fail ? '<p class="muted sm">' + esc(d.fail) + '</p>' : '') +
      '<label class="qrl" for="qr_a">What went wrong?</label><textarea id="qr_a" rows="3" maxlength="600"></textarea><label class="qrl" for="qr_b">What will you do differently?</label><textarea id="qr_b" rows="3" maxlength="600"></textarea>' +
      '<button class="btn big" id="qr_ok">Hand in the report</button><button class="btn ghost big" id="qr_x">Later</button>', 'tall nodismiss');
    $('#qr_x').onclick = () => { done(); boardAgain(); };
    $('#qr_ok').onclick = () => {
      const a = $('#qr_a').value.trim(), b = $('#qr_b').value.trim();
      if (a.length < QREPMIN || b.length < QREPMIN) { toast('Write a few words in both boxes'); return; }
      q.reports = q.reports || []; q.reports.push({ id: rep.id, at: Date.now(), a, b }); if (q.reports.length > 60) q.reports.shift();
      w.reps.shift(); const more = w.reps.length, rest = w.until > Date.now(); qWound(); saveP();
      if (more) { qReport(done); return; }
      done(); boardAgain(); toast(rest ? 'Report handed in. Rest for ' + qLeft(w.until) : 'Report handed in. You can take bounties again');
    };
  }
  // Opened from the board's banner or when trying to take a bounty while wounded.
  function woundSheet() {
    const q = QS(), w = qWound(); if (!w) { closeModal(); boardAgain(); return; }
    const rest = w.until > Date.now(), hurt = rest || w.reps.some((y) => y.m), can = coins() >= w.cost;
    const row = (n, ok, v) => '<div class="srow"><span>' + n + '</span><b class="' + (ok ? 'up' : 'dn') + '">' + v + '</b></div>';
    modal('<h3>You are wounded</h3><p>You can\'t take new bounties yet. The ones you accepted keep going.</p>' + row(w.reps.length > 1 ? 'Reports' : 'Report', !w.reps.length, w.reps.length ? (w.reps.length > 1 ? w.reps.length + ' to write' : 'To write') : 'Done') +
      (w.cost ? row('Rest', !rest, rest ? qLeft(w.until) + ' left' : 'Done') : '') +
      (hurt ? '<p class="qwarn">Fail another main quest while wounded and you ' + (q.rank === 'E' ? 'lose your rank E points' : 'drop to rank ' + QRANKS[qRi(q.rank) - 1]) + '.</p>' : '') +
      (w.reps.length ? '<button class="btn big" id="qw_rep">Write the report</button>' : '') +
      (rest ? '<button class="btn ' + (w.reps.length ? 'ghost ' : '') + 'big" id="qw_pay"' + (can ? '' : ' disabled') + '>Skip the rest for ' + w.cost.toLocaleString('en-US') + ' gold</button>' + (can ? '' : '<p class="muted sm center2">You have ' + Math.floor(coins()).toLocaleString('en-US') + ' gold.</p>') : '') +
      '<button class="btn ghost big" id="qw_x">Close</button>', 'tall'); tapOut();
    $('#qw_x').onclick = closeModal;
    const rp = $('#qw_rep'); if (rp) rp.onclick = () => qReport(() => { closeModal(); });
    const pay = $('#qw_pay'); if (pay) pay.onclick = () => {
      const v = qWound(); if (!v || v.until <= Date.now() || coins() < v.cost) { woundSheet(); return; }
      coinTx(-v.cost, 'Skipped the rest'); v.until = 0; const left = qWound(); saveP(); refreshGold(); boardAgain();
      if (left) woundSheet(); else { closeModal(); toast('Recovered. You can take bounties again'); }
    };
  }
  // progress 0..1 and a line of text, per bounty
  function qProg(x) {
    const d = qDef(x.id); if (!d) return { f: 0, txt: '' };
    const p = d.p, n = p.n, c = x.c || 0, of = (v, w) => ({ f: Math.min(1, v / n), txt: v.toLocaleString('en-US') + ' of ' + n.toLocaleString('en-US') + (w ? ' ' + w : '') });
    switch (d.k) {
      case 'profit': { const f = x.base > 0 ? x.pnl / x.base * 100 : 0; return { f: Math.max(0, f / p.pct), txt: (f >= 0 ? '+' : '') + f.toFixed(2) + '% of +' + p.pct + '%' }; }
      case 'ground': { const k = [x.live, x.fund, x.funded].filter(Boolean).length; return { f: k / 4, txt: k + ' of 4 steps' }; }
      case 'both': { const l = Math.min(n, x.l || 0), s = Math.min(n, x.s || 0); return { f: (l + s) / (2 * n), txt: l + '/' + n + ' long, ' + s + '/' + n + ' short' }; }
      case 'sess': { const m = x.m || {}, v = QSES.map((s) => Math.min(n, m[s] || 0)); return { f: v.reduce((a, b) => a + b, 0) / (3 * n), txt: 'Asia ' + v[0] + ', London ' + v[1] + ', NY ' + v[2] + ' of ' + n }; }
      case 'accts': { const m = x.m || {}, v = QACC.map((a) => Math.min(n, m[a[0]] || 0)); return { f: v.reduce((a, b) => a + b, 0) / (3 * n), txt: v.join(' / ') + ' of ' + n + ' each' }; }
      case 'ears': { const g = qEars(d, x, qSessHist()); return { f: Math.min(1, g.ears / n), txt: g.ears > n ? g.ears + ' ears (' + g.extra + ' extra)' : g.ears + ' of ' + n + ' ears' }; }
      case 'shaman': { const b = x.b || {}, v = (x.tr || 0) + (x.cu || 0) + (b.deep ? 1 : 0) + (b.note ? 1 : 0); return { f: v / (p.traps + p.curses + 3), txt: shParts(x, p).map((z) => z[0] + (z[2] ? ' ' + z[1] + '/' + z[2] : '')).join(', ') }; }
      case 'tfs': case 'inds': return of((x.set || []).length);
      case 'active': return of((x.set || []).length, 'days');
      case 'days': return of(c, 'days');
      case 'chart': return { f: Math.min(1, (x.cm || 0) / (n * 1440)), txt: ((x.cm || 0) / 1440).toFixed(1) + ' of ' + n + ' days' };
      case 'calm': return of(qCalmDays(x, p.m), 'days');
      case 'hold': return of(x.hd || 0);
    }
    return of(c);
  }
  const qDayKey = () => { const t = new Date(); return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate(); };
  const qPrevDay = () => { const t = new Date(Date.now() - QDAY); return t.getFullYear() + '-' + (t.getMonth() + 1) + '-' + t.getDate(); };
  const qAcctKind = (a) => (!a || a.demo ? 'practice' : a.type === 'funded' ? 'funded' : 'live');
  const qCalmDays = (x, m) => Object.values(x.dc || {}).filter((v) => v >= 1 && v <= m).length;
  const qAdd = (x, k) => { x.set = x.set || []; if (!x.set.includes(k)) x.set.push(k); };
  // events: 'open' (trade opened), 'trade' (closed trade), 'review' (after-trade review), 'session' (session ended), 'note' (quick note),
  // 'refl' (reflection added),
  // 'acct' (account opened), 'stage' (funded), 'payout', 'fail'
  // "Every box ticked" means the same as a full score in the review: optional confluences are a bonus and may stay empty.
  const qTicked = (comp, rows) => comp >= 1 && rows.some((x) => x.ok);
  // Reviews from before v0.84.2 were missed when an optional confluence was empty. The journal still has them, so they count after all.
  function qStrikeCatchUp() {
    if (!P || !P.quest || !P.quest.act) return;
    P.quest.act.slice().forEach((x) => {
      const d = qDef(x.id); if (!d || d.k !== 'strike' || !x.last || x.last.every(Boolean)) return;
      const n = (P.journal || []).filter((j) => j.mode === 'trade' && j.at >= x.at && j.pnl > 0 && j.r > d.p.R + 1e-9 && j.level === 2 && qTicked(j.comp, j.checks || [])).length;
      if (n >= d.p.n) qComplete(x);
    });
  }
  function qEvent(type, o) {
    if (!P || !P.quest || !P.quest.act || !P.quest.act.length) return;
    o = o || {}; let ch = 0;
    QS().act.slice().forEach((x) => {
      const d = qDef(x.id); if (!d) return;
      const p = d.p, a = o.a, t = o.t, before = JSON.stringify(x);
      if (d.main && (type === 'open' || type === 'trade') && qWorks(d, x, a)) x.go = 1;
      const done = () => qComplete(x), brk = () => { if (d.fail) { qFail(x); return 1; } x.c = 0; return 0; };
      const hit = (v) => { x.c = (x.c || 0) + (v == null ? 1 : v); if (x.c >= p.n) { done(); return 1; } return 0; };
      if (d.k === 'shaman') {
        if (type === 'open') shOpen(x, p);
        else if (type === 'trade' && t) { if (shTrade(x, p, t)) return; }
        else if (type === 'note' && o.draw) { const m = shNote(x, p, o.draw); if (m) toast('Note connected. ' + m); }
        else if (type === 'session' && S) shEnd(x, p);
      }
      if (type === 'trade' && t) {
        if (d.k === 'profit' && a && a.demo) { if ((t.riskPct || 0) > p.cap + 1e-9) { qFail(x); return; } x.pnl += t.pnl; if (x.base > 0 && x.pnl / x.base >= p.pct / 100 - 1e-9) done(); }
        else if (d.k === 'widen') { if (t.widened) brk(); else hit(); }
        else if (d.k === 'cap') { if ((t.riskPct || 0) > p.cap + 1e-9) brk(); else hit(); }
        else if (d.k === 'sl') { if (t.sl == null) brk(); else hit(); }
        else if (d.k === 'upsize') { const up = x.lr != null && (t.riskPct || 0) > x.lr + 1e-9; if (up) { if (brk()) return; } else if (hit()) return; x.lr = t.pnl < 0 ? (t.riskPct || 0) : null; }
        else if (d.k === 'tp') { if (t.reason === 'TP') hit(); }
        else if (d.k === 'rr') { if (t.pnl > 0 && t.r >= p.R - 1e-9) hit(); }
        else if (d.k === 'trades') hit();
        else if (d.k === 'hold') { if (t.pnl > 0 && t.t1 - t.t0 >= p.h * 60) { x.hd = (x.hd || 0) + 1; if (x.hd >= p.n) done(); } }
        else if (d.k === 'calm') { const k = DV + ':' + Math.floor(t.t0 / 1440); x.dc = x.dc || {}; x.dc[k] = (x.dc[k] || 0) + 1; const ks = Object.keys(x.dc); if (ks.length > 300) delete x.dc[ks[0]]; }
        else if (d.k === 'own') { if (DS && !DS.practice) hit(); }
        else if (d.k === 'limits') { if (t.ctx && (t.ctx.overTrades || t.ctx.dailyBreach)) x.bad = S && S.vid; }
        else if (d.k === 'both') { if (t.dir > 0) x.l = (x.l || 0) + 1; else x.s = (x.s || 0) + 1; if (x.l >= p.n && x.s >= p.n) done(); }
        else if (d.k === 'sess') { const hr = Math.floor(((t.t0 % 1440) + 1440) % 1440 / 60), s = hr >= 13 ? 'New York' : hr >= 7 ? 'London' : 'Asia'; x.m = x.m || {}; x.m[s] = (x.m[s] || 0) + 1; if (QSES.every((k) => x.m[k] >= p.n)) done(); }
        else if (d.k === 'accts') { const k = qAcctKind(a); x.m = x.m || {}; x.m[k] = (x.m[k] || 0) + 1; if (QACC.every((k2) => x.m[k2[0]] >= p.n)) done(); }
        else if (d.k === 'tfs') { if (S) qAdd(x, S.tf); if (x.set.length >= p.n) done(); }
        else if (d.k === 'inds') { (P.ind || []).filter((e) => e.on).forEach((e) => qAdd(x, e.type)); if ((x.set || []).length >= p.n) done(); }
      }
      if (type === 'review') {
        if (d.k === 'plan') { if (o.onplan) hit(); else if (p.row) brk(); }
        else if (d.k === 'strike') { x.last = [o.pnl > 0 && o.r > p.R + 1e-9, !!o.onplan, !!o.allTicked].map(Number); if (x.last.every(Boolean)) hit(); }
        else if (d.k === 'ears') { const g = qEars(d, x, qSessHist()); if (g.ears === p.n && o.onplan && o.pnl > 0) toast(p.n + ' ears collected. End the session to clear the mission.'); }
        else if (d.k === 'rnote') { if ((o.note || '').length >= p.len) hit(); }
        else if (d.k === 'honest') { if (o.honesty >= 2) hit(); }
      }
      if (type === 'session') {
        const H = o.hist || [], nT = H.length;
        if (d.k === 'snote') { const w = o.notes && Object.values(o.notes).some((v) => v && String(v).trim()); if (w) hit(); else if (p.row && nT) brk(); }
        else if (nT) {
          if (d.k === 'ears') { const g = qEars(d, x, H); if (g.ears >= p.n) { if (g.bad) qFail(x); else qComplete(x, g.extra); return; } }
          else if (d.k === 'sessions') hit();
          else if (d.k === 'limits') { if (x.bad && x.bad === o.vid) brk(); else hit(); }
          else if (d.k === 'calm') { if (qCalmDays(x, p.m) >= p.n) done(); }
          else if (d.k === 'chart') { x.cm = (x.cm || 0) + Math.max(0, o.mins || 0); if (x.cm >= p.n * 1440) done(); }
          else if (d.k === 'revenge' && nT >= p.m) {
            const L = H.slice().sort((u, v) => u.t0 - v.t0);
            const rev = L.some((h, i) => L.slice(0, i).some((g) => g.pnl < 0 && g.t1 <= h.t0 && h.t0 - g.t1 < 15));
            if (!rev) hit(); else if (d.fail) brk();
          }
          else if (d.k === 'active') { qAdd(x, qDayKey()); if (x.set.length >= p.n) done(); }
          else if (d.k === 'days') { const k = qDayKey(); if (x.last !== k) { x.c = x.last === qPrevDay() ? (x.c || 0) + 1 : 1; x.last = k; if (x.c >= p.n) done(); } }
        }
      }
      if (type === 'note' && d.k === 'note') hit();
      if (type === 'refl' && d.k === 'refl') hit();
      if (d.k === 'ground' && a && acctMade(a) >= x.at) {
        const big = a.type === 'funded' && a.cfg && a.cfg.size >= 200000;
        if (type === 'acct' && a.type === 'live' && a.size0 <= 100) x.live = 1;
        if (type === 'acct' && big) { x.fund = 1; if (a.stage === 'funded') x.funded = 1; }
        if (type === 'stage' && big) x.funded = 1;
        if (type === 'fail' && big) qFail(x);
        else if (type === 'payout' && big && x.live && o.gross >= a.cfg.size * 0.1 - 1e-6) done();
      }
      if (JSON.stringify(x) !== before) ch = 1;
    });
    saveP(); qPins();
  }
  function qAccept(d) {
    const q = QS();
    if (qWound()) { woundSheet(); return; }
    if (q.act.length >= QSLOTS) { toast('You can hold ' + QSLOTS + ' bounties at once'); return; }
    const x = { id: d.id, at: Date.now(), pin: Date.now(), c: 0 };
    if (d.k === 'profit') { const a = (P.accts || []).find((y) => y.demo && !y.old); x.base = a ? a.bal : 1000; x.pnl = 0; }
    q.act.push(x); saveP(); closeModal(); toast('Bounty accepted'); if (tab === 'board') renderBoard(); qPins();
  }
  function qQuit(x, hurt) {
    const q = QS(), d = qDef(x.id), fee = qFee(d);
    q.act = q.act.filter((y) => y !== x); q.cool[d.id] = d.main ? qMidnight(Date.now()) : Date.now() + QDAY;
    if (fee > 0) coinTx(-fee, 'Quit mission: ' + d.title);
    if (hurt) { const w = qWound() || (q.wound = { reps: [], until: 0, cost: 0 }); w.reps.push({ id: d.id, m: 1 }); qRestAdd(w, d, qUp(d), 0.5); } // never a rank down
    saveP(); closeModal(); toast('Bounty dropped' + (fee > 0 ? ' (-' + fee + ' gold)' : '') + (hurt ? '. You are wounded' : '')); if (tab === 'board') renderBoard(); qPins();
  }
  // Replay top bar: pinned bounties live in a small menu under the board icon (v0.65.3), so the bar never overflows.
  // Tapping the icon opens/closes the menu (a count badge shows how many are pinned); the board opens from its last row.
  function qPins() {
    shHud();
    const el = $('#qpins'); if (!el) return;
    const L = ((P.quest && P.quest.act) || []).filter((x) => x.pin).sort((a, b) => b.pin - a.pin).slice(0, QSLOTS);
    const cnt = $('#qcount'); if (cnt) cnt.textContent = L.length;
    const inl = $('#qinl');
    if (inl) {
      inl.innerHTML = L.slice().reverse().map((x) => { const d = qDef(x.id), p = qProg(x); return '<button class="qpin1" data-qp="' + d.id + '" title="' + esc(d.title) + '"><span class="qstamp r' + d.rank + '">' + d.rank + '</span><i style="width:' + Math.min(100, p.f * 100).toFixed(0) + '%"></i></button>'; }).join('');
      inl.querySelectorAll('[data-qp]').forEach((b) => (b.onclick = () => { pause(); questSheet(qDef(b.dataset.qp)); }));
    }
    qFit();
    el.classList.remove('on');
    el.innerHTML = '<div class="qphead">Pinned bounties</div>' + (L.length ? '' : '<div class="qpnone">Nothing pinned yet. Open a bounty you accepted and tap Pin.</div>') + L.map((x) => { const d = qDef(x.id), p = qProg(x); return '<button class="qprow" data-qp="' + d.id + '"><span class="qstamp r' + d.rank + '">' + d.rank + '</span><span class="qpt"><b>' + esc(d.title) + '</b><span class="pbar"><i style="width:' + Math.min(100, p.f * 100).toFixed(0) + '%"></i></span></span></button>'; }).join('') +
      '<button class="qprow qpall" id="qp_board">Open Bounty Board</button>';
    el.querySelectorAll('[data-qp]').forEach((b) => (b.onclick = () => { el.classList.remove('on'); pause(); questSheet(qDef(b.dataset.qp)); }));
    const ob = $('#qp_board'); if (ob) ob.onclick = () => { pause(); showTab('board'); };
  }
  // Pinned bounties show on the bar when it has room (big screens); otherwise only the icon + count badge (v0.74.3).
  // Measured from the free space the bar's spacer takes up, so it switches as the window is resized.
  let qRO = null;
  function qFit() {
    const inl = $('#qinl'), g = $('#rptop .tgrow'), cnt = $('#qcount'); if (!inl || !g) return;
    inl.style.display = 'none';
    let show = false;
    if (inl.children.length) { const free = g.getBoundingClientRect().width; inl.style.display = ''; show = inl.getBoundingClientRect().width + 12 <= free; if (!show) inl.style.display = 'none'; }
    if (cnt) cnt.hidden = show || !inl.children.length;
    const top = $('#rptop');
    if (top && !top._qro && window.ResizeObserver) { if (qRO) qRO.disconnect(); qRO = new ResizeObserver(() => requestAnimationFrame(qFit)); qRO.observe(top); top._qro = 1; }
  }
  document.addEventListener('pointerdown', (e) => { const p = $('#qpins'); if (p && p.classList.contains('on') && !e.target.closest('.qbw')) p.classList.remove('on'); }, true);
  // old: opened from the Cleared list, so it is shown as cleared even when it may come back to the board.
  function questSheet(d, old) {
    const q = QS(), x = q.act.find((y) => y.id === d.id), done = !x && (!!old || qHeld(d)), pts = qPts(d, done), up = qUp(d, done), free = !done && qAgain(d), cool = qCoolEnd(d) > Date.now(), rep = !done && (q.reports || []).filter((y) => y.id === d.id).pop();
    const num = (v) => v.toLocaleString('en-US');
    let h = '<div class="qpaper"><div class="qstamp r' + d.rank + '">' + d.rank + '</div><div class="qkind">' + (d.main ? 'Main quest' : 'Filler') + ' &middot; Rank ' + d.rank + ' &middot; ' + qCatName(d.cat) + '</div><h3>' + esc(d.title) + '</h3>' + STARS(d.stars) +
      (d.task ? '<p class="qtask">' + esc(d.task) + '</p>' : '') + (d.story ? '<p class="qstory">' + esc(qStory(d)) + '</p><details class="qmore"><summary><span class="qm0">Show details</span><span class="qm1">Hide details</span></summary>' : '') + '<ul class="qrules">' + d.rules.map((r) => '<li>' + esc(r) + '</li>').join('') + '</ul>' + (d.story ? '</details>' : '') + // the story already tells the rules
      '<div class="qmeta"><span><b>Reward</b>' + (free ? '' : d.gold.toLocaleString('en-US') + ' gold') + (pts ? (free ? '' : ' &middot; ') + qTwice(d, done, d.stars, pts) + ' rank pt' + (pts === 1 ? '' : 's') : '') + (qXp(d) ? ' &middot; ' + qTwice(d, done, qXpBase(d), qXp(d, done)) + ' XP' : '') + (free ? '<br>Gold was paid the first time' : d.k === 'ears' ? '<br>+' + qEarGold(d) + ' gold per extra ear' : '') + (pts || qXp(d) ? qTip(d, done) : '') + '</span><span><b>Failure conditions</b>' + (d.fail ? esc(d.fail) : 'None') + '</span>' +
      '<span><b>Penalty</b>' + qPenTxt(d, done) + '</span></div>';
    if (rep) h += '<div class="qrep"><b>Your last report</b><p>' + esc(rep.a) + '</p><p>' + esc(rep.b) + '</p></div>';
    if (x) {
      const p = qProg(x);
      h += '<div class="qprog"><div class="pbar"><i style="width:' + Math.min(100, p.f * 100).toFixed(1) + '%"></i></div><span>' + p.txt + '</span></div>';
      if (d.k === 'strike' && x.last) h += '<p class="qlast">Your last try</p><ul class="qsteps">' + ['RR bigger than 1:' + d.p.R, 'Plan followed', 'Every box ticked'].map((s, i) => '<li class="' + (x.last[i] ? 'ok' : '') + '">' + s + '</li>').join('') + '</ul>';
      if (d.k === 'ears') { const g = qEars(d, x, qSessHist()), pc = (v) => Math.round(v) + '%'; h += '<p class="qlast">' + (g.at ? 'Since ear ' + d.p.n + ': win rate ' + pc(g.at.wr) + ' to ' + pc(g.wr) : 'All ' + d.p.n + ' ears have to come from one session.') + '</p>'; }
      if (d.k === 'shaman') {
        const b = x.b || {}, rd = shReady(x, d.p), wt = (k) => { const n = shWait(x, k); return n ? ' (' + n + ' waiting on price)' : ''; };
        h += '<ul class="qsteps">' + [['Traps disarmed: ' + (x.tr || 0) + ' of ' + d.p.traps + wt('t'), (x.tr || 0) >= d.p.traps], ['Curses evaded: ' + (x.cu || 0) + ' of ' + d.p.curses + wt('c'), (x.cu || 0) >= d.p.curses]]
          .concat(rd ? [['Finishing blow: price halfway to your stop', b.deep], ['Finishing blow: note on why you hold', b.note], ['Finishing blow: target hit', 0]] : [['Finishing blow', 0]]).map((s) => '<li class="' + (s[1] ? 'ok' : '') + '">' + s[0] + '</li>').join('') + '</ul>';
      }
      if (d.k === 'ground') h += '<ul class="qsteps">' + [['$100 live account opened', x.live], ['$200k funded account opened', x.fund], ['Funded stage reached', x.funded], ['10% payout taken', 0]].map((s) => '<li class="' + (s[1] ? 'ok' : '') + '">' + s[0] + '</li>').join('') + '</ul>';
    }
    h += '</div>';
    const noList = !done && d.k === 'strike' && planBare(P.plan);
    if (noList) h += '<p class="muted sm center2">Your plan has no checklist yet, so there are no boxes to tick. Add your steps first.</p><button class="btn ghost big" id="q_plan">Open my plan</button>';
    if (x) h += '<button class="btn big" id="q_pin">' + (x.pin ? 'Unpin from replay bar' : 'Pin to replay bar') + '</button><button class="btn ghost big" id="q_quit">Quit bounty (' + qFee(d).toLocaleString('en-US') + ' gold)</button>';
    else if (done) h += '<div class="qclr" role="status">Cleared</div>' + (!d.main && qHeld(d) ? '<p class="muted sm center2">Can return to the board from ' + new Date(qBack(q.done[d.id])).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + '</p>' : '');
    else if (cool) h += '<p class="muted sm center2">Back on the board ' + qCoolTxt(d) + '</p>';
    else if (qWound()) h += '<button class="btn big qhurt" id="q_hurt">You are wounded</button>';
    else h += '<button class="btn big" id="q_take">Accept bounty</button>';
    h += '<button class="btn ghost big" id="q_x">Close</button>';
    modal(h, 'tall qsheet' + boardCls()); tapOut();
    $('#q_x').onclick = closeModal;
    // Tapping a doubled number shows why (phones have no hover); tapping anywhere else hides it.
    document.querySelector('.qsheet').addEventListener('click', (e) => {
      const b = e.target.closest('.q2x'), t = b && b.parentElement.querySelector('.qtip');
      document.querySelectorAll('.qtip').forEach((z) => z.classList.toggle('on', z === t && !z.classList.contains('on')));
    });
    if (noList) $('#q_plan').onclick = () => { closeModal(); showTab('plan'); };
    const pn = $('#q_pin'); if (pn) pn.onclick = () => { x.pin = x.pin ? 0 : Date.now(); saveP(); qPins(); questSheet(d); };
    const hu = $('#q_hurt'); if (hu) hu.onclick = woundSheet;
    const tk = $('#q_take'); if (tk) tk.onclick = () => qAccept(d);
    const qt = $('#q_quit'); if (qt) qt.onclick = () => qQuitAsk(x);
  }
  // Daily filler notices (Adrian): main quests stay up until cleared; every local midnight each rank gets 6 filler notices, 1 per category, random difficulty,
  // with at least one 3-star and one that can be failed (so it has a penalty) per rank, whenever that rank still has one left. The pick is saved for the day
  // (P.quest.day), so clearing a bounty does not bring in another one from that category until midnight.
  const QPER = 1;
  function qRand(seed) { let h = 2166136261; for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
  function qToday() {
    const q = QS(), dk = qDayKey(); if (!q.salt) q.salt = Math.random().toString(36).slice(2, 8);
    if (q.day && q.day.k === dk && Array.isArray(q.day.ids) && q.day.v === 2) return new Set(q.day.ids);
    const old = q.day && q.day.k === dk && Array.isArray(q.day.ids) ? q.day.ids.map(qDef).filter((d) => d && !qHeld(d)) : null; // picked before v0.92 today: keep it, only add what is missing
    const rnd = qRand(q.salt + dk), out = new Set(), held = qHeld;
    const shuffle = (L) => { L = L.slice(); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; };
    QRANKS.forEach((r) => {
      const pick = [];
      if (old) pick.push(...old.filter((d) => d.rank === r));
      else QCATS.forEach(([c]) => shuffle(QUESTS.filter((d) => !d.main && d.rank === r && d.cat === c)).filter((d) => !held(d)).slice(0, QPER).forEach((d) => pick.push(d)));
      const star = (d) => d.stars === 3, risky = (d) => !!d.fail && qCoolEnd(d) <= Date.now();
      // Swap one in for its own category. keep: what the swap must not push out; if it would, the notice is added on top instead.
      const need = (ok, keep) => {
        if (pick.some(ok)) return;
        const L = shuffle(QUESTS.filter((d) => !d.main && d.rank === r)).filter((d) => !held(d) && ok(d)); if (!L.length) return;
        const swap = (d) => { const P2 = pick.filter((y) => y.cat !== d.cat).concat(d); return !keep || !pick.some(keep) || P2.some(keep) ? P2 : null; };
        const h = L.find(swap), N = h ? swap(h) : pick.concat(L[0]); pick.splice(0, pick.length, ...N);
      };
      need(star); need(risky, star);
      pick.forEach((d) => out.add(d.id));
    });
    q.day = { k: dk, ids: [...out], v: 2 }; saveP();
    return out;
  }
  function qUntilMidnight() { const n = new Date(), m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1); const mins = Math.max(1, Math.round((m - n) / 6e4)); return mins >= 60 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm'; }
  function woundBar() {
    const w = qWound(); if (!w) return '';
    const rest = w.until > Date.now(), todo = [w.reps.length && plTxt(w.reps.length, 'report') + ' to write', rest && qLeft(w.until) + ' of rest left'].filter(Boolean).join(', ');
    return '<button class="qwound" id="q_wound"><b>You are wounded</b><span>' + todo + '</span></button>';
  }
  function renderBoard() {
    const q = QS(), ri = qRi(q.rank), need = QNEED[q.rank];
    const open = qFillOpen(), fill = open && qFill, left = qMainLeft().length;
    const cf = fill ? qCat : 'all', inCat = (d) => cf === 'all' || d.cat === cf;
    const today = qToday(); qLifeline(today);
    const vis = QUESTS.filter((d) => { const on = q.act.some((y) => y.id === d.id);
      // Filler accepted earlier stays reachable from the main page while the filler page is locked.
      return inCat(d) && !qHeld(d) && (on || qRi(d.rank) <= ri + 1) && (fill ? !d.main && (on || today.has(d.id) || qLife(d)) : d.main || (on && !open)); }).sort((u, v) => (q.act.some((y) => y.id === v.id) - q.act.some((y) => y.id === u.id)) || qRi(u.rank) - qRi(v.rank));
    const sealed = QRANKS.filter((r) => qRi(r) > ri + 1).map((r) => [r, QUESTS.filter((d) => inCat(d) && !d.main === fill && d.rank === r && !qHeld(d)).length]).filter((z) => z[1] || !fill);
    const cleared = QUESTS.filter((d) => q.done[d.id] && !vis.includes(d) && !q.act.some((y) => y.id === d.id)); // filler stays listed here until it is back on the board
    const tilt = (i) => [-2.2, 1.6, -0.8, 2.4, -1.4, 0.9][i % 6];
    const note = (d, i) => {
      const x = q.act.find((y) => y.id === d.id), cool = !x && qCoolEnd(d) > Date.now(), p = x ? qProg(x) : null;
      return '<button class="qcard' + (x ? ' on' : '') + (cool ? ' cool' : '') + '" data-q="' + d.id + '" style="--tilt:' + tilt(i) + 'deg"><i class="qpin"></i>' +
        '<div class="qstamp r' + d.rank + '">' + d.rank + '</div><b>' + esc(d.title) + '</b>' + STARS(d.stars) + (d.task ? '<span class="qtk">' + esc(d.task) + '</span>' : '') +
        '<span class="qcat">' + (d.main || fill ? '' : 'Filler &middot; ') + qCatName(d.cat) + '</span><span class="qrw"' + (qUp(d) ? ' title="' + qWhy(d) + '"' : '') + '>' + (qAgain(d) ? 'Again' : d.gold.toLocaleString('en-US') + ' gold') + (qXp(d) ? ' &middot; ' + (qUp(d) ? qWas(qXpBase(d), qXp(d)) : qXp(d)) + ' XP' : qPts(d) ? ' &middot; ' + (qUp(d) ? qWas(d.stars, qPts(d)) : qPts(d)) + ' rank pt' + (qPts(d) === 1 ? '' : 's') : '') + '</span>' + (x ? '<span class="qtag">Accepted &middot; ' + p.txt + '</span>' : cool ? '<span class="qtag">Back ' + qCoolTxt(d) + '</span>' : '') + '</button>';
    };
    // One framed section per rank, E to S (Adrian 2026-12-27). Ranks still out of reach are a single locked bar.
    const section = (r) => {
      const L = vis.filter((d) => d.rank === r), z = sealed.find((y) => y[0] === r), k = qRi(r);
      const bar = (tag) => '<span class="qrkl">' + r + '</span><b>Rank ' + r + '</b><span class="qrkt">' + tag + '</span>';
      if (z && !L.length) return '<button class="qrk locked k' + r + '" data-seal="' + r + '"><span class="qrkh">' + bar('Locked' + (z[1] ? ' &middot; ' + z[1] + (fill ? (z[1] === 1 ? ' bounty' : ' bounties') : (z[1] === 1 ? ' main quest' : ' main quests')) : '')) + '</span></button>';
      const none = !fill && k >= ri && !L.length ? '<p class="qempty">No main quests ' + (k === ri ? 'left at your rank' : 'here yet') + '. New ones are on the way.</p>' : fill && k === ri && cf === 'all' && !L.length ? '<p class="qempty">No filler left today. Cleared ones come back after a week.</p>' : '';
      return L.length || none ? '<section class="qrk k' + r + '" aria-label="Rank ' + r + '"><div class="qrkh">' + bar(k === ri ? 'Your rank' : k > ri + 1 ? 'Above your reach' : k > ri ? 'One rank up' : 'Below your rank') + '</div><div class="qgrid">' + none + L.map(note).join('') + '</div></section>' : '';
    };
    let h = '<div class="page qpage"><div class="qhead"><div class="qstamp big r' + q.rank + '">' + q.rank + '</div><div class="qhi"><b>Rank ' + q.rank + (q.rank === 'S' ? (sActive() ? ' &middot; active' : ' &middot; paused') : '') + '</b>' + lookPlate(look('title')) + '<button class="linkb qcls" id="q_cls">' + (className() || 'Choose your class') + '</button>' +
      (need ? '<div class="pbar"><i style="width:' + Math.min(100, q.pts / need * 100).toFixed(1) + '%"></i></div><span class="muted sm">' + q.pts + ' / ' + need + ' rank points' + (q.hard[q.rank] ? '' : ' &middot; clear one 3-star rank ' + q.rank + ' main quest') + '</span>'
        : '<span class="muted sm">' + (sActive() ? 'Free Premium until ' + sDate() : 'Free Premium is paused') + '</span>') +
      '</div><span class="qslots">' + q.act.length + '/' + QSLOTS + '</span><button class="ib lkbtn" id="q_looks" title="Looks" aria-label="Looks">' + UI.brush + '</button></div>' +
      woundBar() + (qLost() ? '<button class="qwound qlost" id="q_lost"><b>' + (qLost().rank === 'E' ? 'Win your points back' : 'Win rank ' + qLost().rank + ' back') + '</b><span>' + qBackTxt() + '</span></button>' : '') + (q.rank === 'S' ? sCard() : '') + '<button class="btn ghost big qswap' + (open ? '' : ' off') + '" id="q_swap">' + (fill ? 'Back to main quests' : (open ? '' : LOCK) + 'Filler bounties') + '</button>' +
      '<p class="muted sm qnew">' + (fill ? 'Filler gives gold and XP, no rank points. New notices in ' + qUntilMidnight() + ' (midnight).' : open ? 'Main quests give rank points. Filler gives XP.' : 'Clear ' + (left === 1 ? 'the main quest' : 'the ' + left + ' main quests') + ' at rank ' + q.rank + ' to open filler bounties.') + '</p>' +
      (fill ? '<div class="chips qcats">' + [['all', 'All']].concat(QCATS).map((c) => '<button class="chip' + (c[0] === cf ? ' on' : '') + '" data-qc="' + c[0] + '">' + c[1] + '</button>').join('') + '</div>' : '') + '<div class="qwood' + boardCls() + '"><div class="qsign">' + (fill ? 'Filler' : 'Bounty Board') + '</div>' + QRANKS.map(section).join('') +
      (vis.length + sealed.length || (fill && cf === 'all') ? '' : '<p class="qempty">No notices right now. New missions are posted soon.</p>') + '</div>' +
      (cleared.length ? '<h4>Cleared</h4>' + cleared.map((d) => '<button class="card qdone" data-q="' + d.id + '"><span class="qstamp r' + d.rank + '">' + d.rank + '</span><b>' + esc(d.title) + ' <i class="qtype">' + (d.main ? 'Main' : 'Filler') + '</i></b><span class="muted sm">+' + d.gold.toLocaleString('en-US') + ' gold</span></button>').join('') : '') +
      '</div>';
    $('#view').innerHTML = h;
    $('#q_swap').onclick = () => { if (!open) { toast('Clear the rank ' + q.rank + ' main quests first'); return; } qFill = !fill; renderBoard(); window.scrollTo(0, 0); };
    const wb = $('#q_wound'); if (wb) wb.onclick = woundSheet;
    const lb = $('#q_lost'); if (lb) lb.onclick = () => { qFill = true; qCat = 'all'; renderBoard(); const k = document.querySelector('.qrk.k' + qNextUp()); if (k) k.scrollIntoView({ block: 'start' }); };
    $('#q_cls').onclick = () => classSheet();
    // Players from before classes existed get the question once; after that the button by the rank is enough.
    if (!className() && !P.set.clsAsked && !document.querySelector('#modal.on')) { P.set.clsAsked = true; saveP(); classSheet(); }
    $('#q_looks').onclick = () => { setPage = 'looks'; showTab('settings'); };
    document.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => questSheet(qDef(b.dataset.q), b.classList.contains('qdone'))));
    document.querySelectorAll('[data-qc]').forEach((b) => (b.onclick = () => { qCat = b.dataset.qc; renderBoard(); }));
    document.querySelectorAll('[data-seal]').forEach((b) => (b.onclick = () => toast('Reach rank ' + QRANKS[qRi(b.dataset.seal) - 1] + ' to break this seal')));
  }
  const coinIco = '<svg class="coinico" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.2" fill="#dcb45c"/><circle cx="10" cy="10" r="5.6" fill="none" stroke="#a8832f" stroke-width="1.4"/></svg>';
  // Gold amount, plus "/goal" when the user has set a gold goal.
  const goldTxt = () => Math.floor(coins()).toLocaleString('en-US') + (P.goldGoal ? '<span class="ggoal">/' + P.goldGoal.toLocaleString('en-US') + '</span>' : '');
  const coinPill = (id) => '<button class="coinpill" id="' + id + '" aria-label="Gold history">' + coinIco + '<span>' + goldTxt() + '</span></button>';
  function refreshGold() {
    const sc = $('#s_coin span'); if (sc) sc.innerHTML = goldTxt();
    const hc = $('#h_coin'); if (hc) hc.innerHTML = coinIco + goldTxt();
  }
  const goalIco = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/></svg>';
  function goldGoal() {
    const g = P.goldGoal || '';
    modal('<h3>Gold goal</h3><p class="muted sm">How much gold are you aiming for?</p><input id="gg_v" type="number" inputmode="numeric" min="1" step="1" placeholder="e.g. 500" value="' + g + '">' +
      '<button class="btn big" id="gg_ok">Save goal</button>' + (g ? '<button class="btn ghost big" id="gg_rm">Remove goal</button>' : '') + '<button class="btn ghost big" id="gg_x">Cancel</button>');
    setTimeout(() => { const i = $('#gg_v'); if (i) i.focus(); }, 50);
    const done = () => { saveP(); refreshGold(); coinHistory(); };
    $('#gg_ok').onclick = () => { const v = Math.floor(+$('#gg_v').value); if (!(v > 0)) { toast('Type a number above 0'); return; } P.goldGoal = v; done(); };
    const rm = $('#gg_rm'); if (rm) rm.onclick = () => { delete P.goldGoal; done(); };
    $('#gg_x').onclick = coinHistory;
    tapOut();
  }
  function coinHistory() {
    const L = (P.coinLog || []).slice().reverse();
    const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const gl = P.goldGoal, pct = gl ? Math.min(100, coins() / gl * 100) : 0;
    modal('<div class="ch-head">' + coinIco + '<b>' + goldTxt() + '</b><span class="muted">gold</span><button class="ggbtn" id="ch_goal" aria-label="Set gold goal" title="Gold goal">' + goalIco + '</button></div>' +
      (gl ? '<div class="ggbar"><i style="width:' + pct + '%"></i></div><p class="muted sm ggtx">' + (coins() >= gl ? 'Goal reached. Set a new one with the target button.' : Math.ceil(gl - coins()).toLocaleString('en-US') + ' gold to go') + '</p>' : '') +
      (L.length ? '<div class="chlist">' + L.map((x) => '<div class="chrow"><span><b>' + esc(x.why) + '</b><i>' + day(x.t) + '</i></span><em class="' + (x.d > 0 ? 'up' : 'dn') + '">' + (x.d > 0 ? '+' : '') + (Math.round(x.d * 100) / 100).toLocaleString('en-US') + '</em></div>').join('') + '</div>'
        : '<p class="muted">No gold yet. You earn it for trades that follow your plan.</p>') +
      '<button class="btn ghost big" id="ch_x">Close</button>');
    $('#ch_x').onclick = closeModal; $('#ch_goal').onclick = goldGoal; tapOut();
  }
  const acctCost = (a) => (a.demo ? 1 : Math.ceil((a.type === 'funded' ? a.cfg.size : a.size0) / 100 * acctGpr(a) - 1e-9));
  // no-checklist mode: 1 coin per winning trade x (1 + 0.01 per 1% WR + 0.01 per 0.02 avg R of wins), session stats
  function endModeCoins() {
    const H = S.hist || [], W = H.filter((h) => h.pnl > 0); if (!W.length) return { n: 0, mult: 1, wr: 0, ar: 0, total: 0 };
    const wr = W.length / H.length * 100, ar = W.reduce((x, h) => x + h.r, 0) / W.length;
    const mult = Math.round((1 + wr * 0.01 + Math.max(0, ar - 1) / 0.02 * 0.01) * 100) / 100;
    return { n: W.length, mult, wr, ar, total: Math.round(W.length * mult * 100) / 100 };
  }
  // Once-per-session journaling earns XP too, but less than a full review (~50 XP a trade). Adrian 2026-12-26.
  // Only the first `cap` trades of a session count, and a session without trades earns nothing, so it can't be farmed.
  const END_XP = { trade: 10, answer: 5, cap: 10, minLen: 8 };
  function endModeXp(notes) {
    const n = Math.min((S.hist || []).length, END_XP.cap); if (!n) return 0;
    const a = ['learned', 'changes', 'other'].filter((k) => notes && (notes[k] || '').trim().length >= END_XP.minLen).length;
    return n * END_XP.trade + a * END_XP.answer;
  }
  function ensureEcon() {
    P.coins = P.coins || 0; P.accts = P.accts || [];
    if (!P.accts.some((x) => x.demo && !x.old)) {
      const a = { id: 'practice', type: 'live', demo: true, name: 'Practice', cfg: {}, cond: { varSpread: false, spreadLvl: 'normal', slip: false, slipLvl: 'low', comm: 0, swap: false, margin: false, stopOut: 50, requote: false, disc: false }, lev: 20, size0: PRACTICE_BAL, attempt: 1, payouts: [], earned: 0 };
      acctInit(a); P.accts.unshift(a);
    }
    if (!P.curAcct || !P.accts.some((x) => x.id === P.curAcct && !x.old)) P.curAcct = (P.accts.find((x) => x.demo && !x.old) || {}).id;
    // v0.53.0 to v0.56.1: closed trades never reached the account balance (and a delete prompt showed instead).
    // Once per profile, add the profit of those trades back to the practice and live accounts they belong to.
    if (!P.fixBal57) {
      P.fixBal57 = 1; const from = Date.parse('2026-12-17T11:00:00Z'), L = P.tlog || [];
      P.accts.forEach((a) => {
        if (a.type === 'funded' || a.status !== 'active') return;
        const ids = new Set((a.tr || []).map((x) => x.id)); let d = 0;
        L.forEach((x) => { if (x.acct === a.id && x.at >= from && ids.has(x.id) && typeof x.pnl === 'number') d += x.pnl; });
        if (d) { a.bal = Math.round((a.bal + d) * 100) / 100; a.hw = Math.max(a.hw || 0, a.bal); }
      });
    }
    saveP();
  }

  // ---------- account UI ----------
  const pbar = (frac, bad) => '<div class="pbar"><i class="' + (bad ? 'bad' : '') + '" style="width:' + Math.max(0, Math.min(100, frac * 100)).toFixed(1) + '%"></i></div>';
  function acctPanelHtml(a, eq) {
    const c = a.cfg || {}, m = acctM(a, eq);
    const inTrade = !!(S && S.open && S.acct === a.id);
    let h = '<div class="srow"><span>Status</span><b class="' + (a.status === 'active' ? 'up' : 'dn') + '">' + ACT_STAGE(a) + (a.status !== 'active' ? ' (' + a.status + ')' : '') + '</b></div>' +
      (a.demo ? '<p class="muted sm">Practice money can\'t be turned into gold. Gold from this account comes only from backtesting rewards.</p>' : '') +
      (inTrade ? '<div class="srow"><span>Balance / Equity</span><b>' + fmt(a.bal) + ' / ' + fmt(eq) + '</b></div>' : '<div class="srow"><span>Balance</span><b>' + fmt(a.bal) + '</b></div>') +
      '<div class="srow"><span>Leverage</span><b>1:' + a.lev + (a.demo ? ' (fixed)' : '') + '</b></div>' +
      (a.demo ? '' : '<div class="srow"><span>$100 costs</span><b>' + (+acctGpr(a).toFixed(2)) + ' gold</b></div>');
    if (a.fail) h += '<p class="dn sm">' + esc(a.fail.reason) + '</p>';
    if (a.type === 'live') {
      const o = S && S.open && S.acct === a.id ? S.open : null, used = o ? o.units * o.entry / E.LEV : 0;
      h += '<div class="srow"><span>Total P&amp;L</span><b class="' + (eq - a.size0 >= 0 ? 'up' : 'dn') + '">' + fmt(eq - a.size0) + '</b></div>' + (o ? '<div class="srow"><span>Margin level</span><b>' + Math.round(eq / used * 100) + '%</b></div>' : '');
      const cd = a.cond, on = [cd.varSpread && 'variable spread', cd.slip && 'slippage', cd.comm && '$' + cd.comm + '/lot commission', cd.swap && 'overnight swap', cd.margin && 'margin call + stop-out ' + cd.stopOut + '%', cd.requote && 'requotes', cd.disc && 'random disconnects'].filter(Boolean);
      h += '<h4>Market conditions</h4><p class="sm">' + (on.length ? on.join(', ') : 'None (clean fills)') + '</p>';
      return h;
    }
    if (m.ph) {
      h += '<h4>Profit target ' + m.ph.t + '% (' + fmt(m.target) + ')</h4>' + pbar(m.cp / m.target) + '<div class="muted sm">' + fmt(m.cp) + ' of ' + fmt(m.target) + ' &middot; trading days ' + m.tdays + (m.ph.d ? ' / ' + m.ph.d : '') + (m.ph.md ? ' &middot; time limit ' + m.ph.md + ' days' : '') + '</div>';
    }
    if (m.dLevel != null) h += '<h4>Daily drawdown ' + c.dailyDD + '%</h4>' + pbar(m.dUsed, m.dUsed > 0.7) + '<div class="muted sm">Floor today ' + fmt(m.dLevel) + ' &middot; ' + fmt(Math.max(0, eq - m.dLevel)) + ' left</div>';
    if (m.mLevel != null) h += '<h4>Max drawdown ' + c.maxDD + '% (' + ({ static: 'static', trailing: 'trailing', lock: 'trailing, locks at start' }[c.maxMode]) + ')</h4>' + pbar(m.mUsed, m.mUsed > 0.7) + '<div class="muted sm">Floor ' + fmt(m.mLevel) + ' &middot; ' + fmt(Math.max(0, eq - m.mLevel)) + ' left</div>';
    if (c.cons) h += '<h4>Consistency (best day max ' + c.cons + '% of profit)</h4>' + pbar(m.share / c.cons, !m.consOK) + '<div class="muted sm">Best day ' + fmt(m.best) + ' = ' + m.share.toFixed(0) + '% of ' + fmt(m.cp) + (c.consScope === 'funded' && a.stage === 'phase' ? ' (applies once funded)' : '') + '</div>';
    if (a.stage === 'funded') {
      const p = payoutCheck(a);
      h += '<h4>Payout (' + c.split + '% split)</h4>' + p.rows.map((r) => '<div class="srow"><span>' + r[0] + '</span><b class="' + (r[1] ? 'up' : 'dn') + '">' + (r[1] ? 'OK' : 'no') + '</b></div>').join('') +
        '<div class="muted sm" style="margin-top:6px">Available now: ' + fmt(p.gross) + ' gross, ' + fmt(p.net) + ' to you. Total paid to you so far: ' + fmt(a.earned || 0) + ' (' + (a.payouts || []).length + ' payouts).</div>';
    }
    const rules = ['Leverage 1:' + c.lev, c.news !== 'off' && ('No trading ' + c.newsWin + ' min around ' + (c.news === 'all' ? 'high + medium' : 'high-impact') + ' news' + (c.newsApply === 'both' ? ' (open and close)' : ' (open)')), c.noWeekend && 'No weekend holding', c.minHold && 'Min hold ' + c.minHold + ' min or the profit does not count', c.maxRisk && 'Max risk per trade ' + c.maxRisk + '%', c.maxTrades && 'Max ' + c.maxTrades + ' trades/day', c.comm && '$' + c.comm + '/lot commission'].filter(Boolean);
    return h + '<h4>Other rules</h4><p class="sm">' + rules.join(' &middot; ') + '</p>';
  }
  function openAcctPanel(a, canPay) {
    const eq = a === AC() ? equity() : a.bal;
    let h = '<h3>' + esc(a.name) + '</h3>' + (a.old ? '<p class="muted sm">Past practice account, kept so you can track your progress. Read only.</p>' + acctMoreHtml(a) : '') + acctPanelHtml(a, eq);
    if (canPay && a.type === 'funded' && a.stage === 'funded') h += '<button class="btn big" id="ap_pay"' + (payoutCheck(a).ok ? '' : ' disabled') + '>Withdraw (request payout)</button>';
    if (canPay && !a.demo) h += '<button class="btn ghost big dn" id="ap_del">' + (a.type === 'live' && a.status === 'active' ? 'Cash out and close account' : 'Delete account') + '</button>';
    modal(h + '<button class="btn ghost big" id="ap_x">Close</button>', 'tall');
    $('#ap_x').onclick = closeModal;
    const ad = $('#ap_del'); if (ad) ad.onclick = () => acctDelete(a);
    const pb = $('#ap_pay'); if (pb) pb.onclick = () => { const p = payoutCheck(a); doPayout(a); closeModal(); toast('Payout: ' + fmt(p.net) + ' = ' + Math.floor(p.net / COIN.pay) + ' coins'); renderStart(); };
  }
  function acctChip() {
    const a = AC(), el = $('#h_acct'), sub = $('#h_asub'); if (!el) return;
    if (!a) { el.textContent = 'Free session'; el.className = 'dacn'; el.onclick = null; if (sub) sub.hidden = true; return; }
    const eq = equity(), m = acctM(a, eq);
    const used = Math.max(m.dUsed || 0, m.mUsed || 0), dd = m.dLevel != null || m.mLevel != null;
    el.textContent = a.name;
    el.className = 'dacn' + (a.status !== 'active' || used > 0.8 ? ' bad' : used > 0.5 ? ' warn' : '');
    el.onclick = () => { pause(); openAcctPanel(a, false); };
    if (sub) { const bits = [a.type === 'funded' ? ACT_STAGE(a) : '', dd ? Math.round(used * 100) + '% of drawdown used' : '', a.status !== 'active' ? a.status : ''].filter(Boolean); sub.textContent = bits.join(' \u00b7 '); sub.hidden = !bits.length; }
  }
  // "September 8th 2026 7:00am (UTC) London Session"
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function whenText(tmin) {
    const d = new Date(tmin * 60000), n = d.getUTCDate(), h = d.getUTCHours(), mi = d.getUTCMinutes();
    const th = (n % 100 >= 11 && n % 100 <= 13) ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
    return MONTHS[d.getUTCMonth()] + ' ' + n + th + ' ' + d.getUTCFullYear() + ' ' + ((h % 12) || 12) + ':' + String(mi).padStart(2, '0') + (h < 12 ? 'am' : 'pm') + ' (UTC) ' + sessName(tmin) + ' Session';
  }

  // ---------- account creation form ----------
  let AD = null;
  const getp = (o, k) => k.split('.').reduce((x, p) => (x == null ? x : x[p]), o);
  function setp(o, k, v) { const ks = k.split('.'); const last = ks.pop(); const t = ks.reduce((x, p) => x[p], o); t[last] = v; }
  const FUND_PRESETS = {
    two: { name: 'Two-phase challenge', size: 10000, phases: 2, ph: [{ t: 8, d: 4, md: 0 }, { t: 5, d: 4, md: 0 }, { t: 5, d: 4, md: 0 }], dailyDD: 5, maxDD: 10, maxMode: 'static', cons: 0, consScope: 'funded', split: 80, pMinDays: 14, pMinTD: 5, pMinProfit: 0, pMax: 0, pCons: true },
    one: { name: 'One-phase challenge', size: 10000, phases: 1, ph: [{ t: 10, d: 4, md: 0 }, { t: 5, d: 4, md: 0 }, { t: 5, d: 4, md: 0 }], dailyDD: 4, maxDD: 6, maxMode: 'trailing', cons: 0, consScope: 'funded', split: 80, pMinDays: 14, pMinTD: 5, pMinProfit: 0, pMax: 0, pCons: true },
    inst: { name: 'Instant funded', size: 10000, phases: 0, ph: [{ t: 8, d: 4, md: 0 }, { t: 5, d: 4, md: 0 }, { t: 5, d: 4, md: 0 }], dailyDD: 3, maxDD: 6, maxMode: 'lock', cons: 30, consScope: 'funded', split: 70, pMinDays: 7, pMinTD: 5, pMinProfit: 2, pMax: 0, pCons: true },
  };
  const fundDraft = (k) => Object.assign({ type: 'funded', news: 'off', newsWin: 2, newsApply: 'both', noWeekend: false, minHold: 0, maxRisk: 0, lev: 20, maxTrades: 0, comm: 0 }, JSON.parse(JSON.stringify(FUND_PRESETS[k || 'two'])));
  const LIVE_PRESETS = { real: { varSpread: true, slip: true, comm: 7, swap: true, margin: true, requote: true, disc: false, slipLvl: 'normal', spreadLvl: 'normal' }, light: { varSpread: true, slip: false, comm: 0, swap: false, margin: true, requote: false, disc: false, slipLvl: 'low', spreadLvl: 'normal' }, clean: { varSpread: false, slip: false, comm: 0, swap: false, margin: false, requote: false, disc: false, slipLvl: 'low', spreadLvl: 'normal' } };
  const liveDraft = (k) => Object.assign({ type: 'live', name: 'Live account', bal: 1000, lev: 20, stopOut: 50 }, LIVE_PRESETS[k || 'real']);
  const acctFormCost = () => Math.ceil((AD.type === 'funded' ? +AD.size || 0 : +AD.bal || 0) / 100 * goldPer100(AD.lev) - 1e-9);
  function acctForm() {
    const D = AD, sc = (document.querySelector('#modal .sheet') || {}).scrollTop || 0;
    const num = (k, l, hint) => '<div class="fcell"><label class="lbl">' + l + '</label><input type="number" inputmode="decimal" step="any" data-f="' + k + '" value="' + getp(D, k) + '">' + (hint ? '<div class="muted sm">' + hint + '</div>' : '') + '</div>';
    const sel = (k, l, opts, hint) => '<div class="fcell"><label class="lbl">' + l + '</label><select data-f="' + k + '">' + opts.map((o) => '<option value="' + o[0] + '"' + (String(getp(D, k)) === String(o[0]) ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>' + (hint ? '<div class="muted sm">' + hint + '</div>' : '') + '</div>';
    const chk = (k, l) => '<label class="inl"><input type="checkbox" data-f="' + k + '"' + (getp(D, k) ? ' checked' : '') + '> ' + l + '</label>';
    const LEVS = LEV_OPTS.map((v) => [v, '1:' + v + ' (' + goldPer100(v) + ' gold per $100)']);
    if (!LEV_OPTS.includes(+D.lev)) D.lev = 20;
    let h = '<h3>New account</h3><label class="lbl">Type</label><div class="seg"><button data-type="funded" class="' + (D.type === 'funded' ? 'sel' : '') + '">Funded prep</button><button data-type="live" class="' + (D.type === 'live' ? 'sel' : '') + '">Live account</button></div>' +
      '<label class="lbl">Name</label><input type="text" data-f="name" value="' + esc(D.name) + '">';
    if (D.type === 'funded') {
      h += '<label class="lbl">Start from a template (you can edit everything)</label><div class="chips"><span class="chip add" data-pre="two">2-phase</span><span class="chip add" data-pre="one">1-phase</span><span class="chip add" data-pre="inst">Instant funded</span></div>' +
        num('size', 'Account size ($)') + sel('phases', 'Phases to pass before funded', [[0, 'None (instant funded)'], [1, '1 phase'], [2, '2 phases'], [3, '3 phases']]);
      for (let i = 0; i < D.phases; i++) h += '<h4>Phase ' + (i + 1) + '</h4><div class="grid3 fgrid">' + num('ph.' + i + '.t', 'Target %') + num('ph.' + i + '.d', 'Min days') + num('ph.' + i + '.md', 'Max days', '0 = none') + '</div>';
      h += '<h4>Drawdown</h4><div class="grid2 fgrid">' + num('dailyDD', 'Daily drawdown %', '0 = off. From the day\'s starting balance.') + num('maxDD', 'Max drawdown %', '0 = off') + '</div>' +
        sel('maxMode', 'Max drawdown type', [['static', 'Static (from start balance)'], ['trailing', 'Trailing (follows highest equity)'], ['lock', 'Trailing, stops trailing at start balance']]) +
        '<h4>Rules</h4>' + num('cons', 'Consistency rule: best day max % of total profit', '0 = off') + sel('consScope', 'Consistency applies', [['funded', 'Funded stage + payouts only'], ['all', 'Every phase too']]) +
        sel('news', 'No-news rule', [['off', 'Off'], ['high', 'High-impact news (jobs, CPI, Fed, GDP, PCE, retail sales)'], ['all', 'High + medium (adds PPI, job openings, Fed minutes)']], 'Uses the official release calendar from July 2023 to December 2026.') +
        sel('newsWin', 'News window', [[2, '2 min either side'], [5, '5 min either side'], [10, '10 min either side'], [30, '30 min either side']]) + sel('newsApply', 'Blocks', [['both', 'Opening and manual closing'], ['open', 'Opening only']]) +
        chk('noWeekend', 'No weekend holding (auto-close Friday 21:30 UTC)') +
        '<div class="grid2 fgrid">' + sel('minHold', 'Min hold time', [[0, 'None'], [1, '1 min'], [2, '2 min'], [5, '5 min'], [15, '15 min']], 'Profit from faster trades does not count') + num('maxRisk', 'Max risk per trade %', '0 = off') + '</div>' +
        '<div class="grid2 fgrid">' + sel('lev', 'Leverage', LEVS) + num('maxTrades', 'Max trades per day', '0 = off') + '</div>' + num('comm', 'Commission $ per lot (' + E.LOTN + ')', '0 = none') +
        '<h4>Payout rules</h4><div class="grid2 fgrid">' + num('split', 'Profit split %') + num('pMinDays', 'Days before payout') + num('pMinTD', 'Min trading days') + num('pMinProfit', 'Min profit % of size') + '</div>' + num('pMax', 'Max payout % of size per request', '0 = no cap') + chk('pCons', 'Consistency rule must pass for payouts');
    } else {
      h += '<label class="lbl">Condition preset</label><div class="chips"><span class="chip add" data-lpre="real">Realistic</span><span class="chip add" data-lpre="light">Light</span><span class="chip add" data-lpre="clean">Clean fills</span></div>' +
        num('bal', 'Starting balance ($)') + sel('lev', 'Leverage', LEVS, 'Higher leverage allows bigger positions, so each $100 costs more gold.') +
        '<h4>Market conditions</h4>' + chk('varSpread', 'Variable spread (wider at rollover, Asia, and around news)') + sel('spreadLvl', 'Base spread', [['tight', 'Tight $0.20'], ['normal', 'Normal $0.30'], ['wide', 'Wide $0.50']]) +
        chk('slip', 'Slippage on market orders and stops (worse during news)') + sel('slipLvl', 'Slippage size', [['low', 'Low'], ['normal', 'Normal'], ['high', 'High']]) +
        num('comm', 'Commission $ per lot (' + E.LOTN + ')', '0 = none') + chk('swap', 'Overnight swap (charged at 22:00 UTC, triple on Wednesday)') +
        chk('margin', 'Margin call and stop-out') + num('stopOut', 'Stop-out margin level %') + chk('requote', 'Requotes (orders sometimes rejected, mostly around news)') + chk('disc', 'Random disconnects while playing (6 s without trading)');
    }
    h += '<p class="muted sm">Wallet: ' + coins() + ' gold. At 1:20 leverage $100 costs 1 gold, and every +10 leverage adds 1 gold (1:100 = 9 gold per $100). Money you withdraw turns back into gold at the same price.</p><div class="tbtns"><button class="ghost2" id="ac_cancel">Cancel</button><button class="buy" id="ac_create">Create (' + acctFormCost() + ' gold)</button></div>';
    modal(h, 'tall'); const sh = document.querySelector('#modal .sheet'); if (sh) sh.scrollTop = sc;
    document.querySelectorAll('[data-type]').forEach((b) => (b.onclick = () => { AD = b.dataset.type === 'funded' ? fundDraft('two') : liveDraft('real'); acctForm(); }));
    document.querySelectorAll('[data-pre]').forEach((b) => (b.onclick = () => { AD = fundDraft(b.dataset.pre); acctForm(); }));
    document.querySelectorAll('[data-lpre]').forEach((b) => (b.onclick = () => { Object.assign(AD, LIVE_PRESETS[b.dataset.lpre]); acctForm(); }));
    document.querySelectorAll('[data-f]').forEach((el) => (el.onchange = () => {
      const k = el.dataset.f; let v = el.type === 'checkbox' ? el.checked : el.value;
      if (el.type !== 'checkbox' && k !== 'name' && /^-?\d+(\.\d+)?$/.test(String(v).trim())) v = +v;
      setp(AD, k, v); if (k === 'phases' || k === 'size' || k === 'bal' || k === 'lev') acctForm();
    }));
    $('#ac_cancel').onclick = closeModal;
    $('#ac_create').onclick = () => {
      const D2 = AD, nm = String(D2.name || '').trim() || (D2.type === 'live' ? 'Live account' : 'Funded account');
      let a;
      if (D2.type === 'funded') {
        if (!(D2.size >= 100)) { toast('Account size is too small'); return; }
        if (D2.phases > 0 && D2.ph.slice(0, D2.phases).some((p) => !(p.t > 0))) { toast('Every phase needs a profit target'); return; }
        const cfg = JSON.parse(JSON.stringify(D2)); cfg.ph = cfg.ph.slice(0, cfg.phases); delete cfg.type; delete cfg.name; delete cfg.phases;
        a = { id: 'a' + Date.now(), type: 'funded', name: nm, cfg, gpr: goldPer100(cfg.lev), attempt: 1, payouts: [], earned: 0 };
      } else {
        if (!(D2.bal >= 100)) { toast('Starting balance is too small'); return; }
        const cond = { varSpread: !!D2.varSpread, spreadLvl: D2.spreadLvl, slip: !!D2.slip, slipLvl: D2.slipLvl, comm: +D2.comm || 0, swap: !!D2.swap, margin: !!D2.margin, stopOut: +D2.stopOut || 50, requote: !!D2.requote, disc: !!D2.disc };
        a = { id: 'a' + Date.now(), type: 'live', name: nm, cfg: {}, cond, lev: +D2.lev, gpr: goldPer100(D2.lev), size0: +D2.bal, attempt: 1, payouts: [], earned: 0 };
      }
      const cost = acctCost(a); if (cost > coins()) { toast('Not enough gold: need ' + cost + ', you have ' + coins()); return; }
      coinTx(-cost, 'Opened ' + a.name);
      acctInit(a); P.accts = P.accts || []; P.accts.push(a); P.curAcct = a.id; saveP(); closeModal(); qEvent('acct', { a }); renderStart();
    };
  }
  const hasDD = () => { const a = AC(); return !!(a && a.type === 'funded' && a.cfg && (a.cfg.dailyDD || a.cfg.maxDD)); };
  function dwForm(a, mode, val) {
    const upg = usdPerGold(a), maxW = Math.max(0, Math.floor((a.bal - 1) / upg)), dep = mode === 'dep', v = Math.max(0, parseInt(val, 10) || 0);
    const usd = v * upg, bad = v > 0 && (dep ? v > coins() : v > maxW);
    modal('<h3>Deposit / Withdraw</h3><div class="seg"><button data-dw="dep" class="' + (dep ? 'sel' : '') + '">Deposit</button><button data-dw="wd" class="' + (dep ? '' : 'sel') + '">Withdraw</button></div>' +
      '<label class="lbl">Account</label><div class="srow"><span>' + esc(a.name) + ' &middot; 1:' + a.lev + '</span><b>' + fmt(a.bal) + '</b></div>' +
      '<label class="lbl">Gold to ' + (dep ? 'deposit' : 'withdraw') + '</label><input type="number" inputmode="numeric" step="1" min="0" id="dw_v" value="' + (v || '') + '" placeholder="0">' +
      '<div class="muted sm">' + (dep ? 'Wallet: ' + Math.floor(coins()) + ' gold.' : 'Up to ' + maxW + ' gold can leave the account.') + ' 1 gold = ' + fmt(upg, upg % 1 ? 2 : 0) + ' on this account.</div>' +
      '<div class="srow"><span>' + (dep ? 'Adds' : 'Removes') + '</span><b id="dw_usd">' + fmt(usd) + '</b></div><div class="srow"><span>New balance</span><b id="dw_nb" class="' + (bad ? 'dn' : '') + '">' + fmt(a.bal + (dep ? usd : -usd)) + '</b></div>' +
      '<p class="dn sm" id="dw_err">' + (bad ? (dep ? 'Not enough gold.' : 'More than the account can give up.') : '') + '</p>' +
      '<div class="tbtns"><button class="ghost2" id="dw_x">Cancel</button><button class="buy" id="dw_ok"' + (v > 0 && !bad ? '' : ' disabled') + '>' + (dep ? 'Deposit' : 'Withdraw') + '</button></div>');
    document.querySelectorAll('[data-dw]').forEach((b) => (b.onclick = () => dwForm(a, b.dataset.dw, $('#dw_v').value)));
    $('#dw_v').oninput = () => {
      const n = Math.max(0, parseInt($('#dw_v').value, 10) || 0), u = n * upg, bd = n > 0 && (dep ? n > coins() : n > maxW);
      $('#dw_usd').textContent = fmt(u); $('#dw_nb').textContent = fmt(a.bal + (dep ? u : -u)); $('#dw_nb').className = bd ? 'dn' : '';
      $('#dw_err').textContent = bd ? (dep ? 'Not enough gold.' : 'More than the account can give up.') : ''; $('#dw_ok').disabled = !(n > 0 && !bd);
    };
    $('#dw_x').onclick = closeModal; tapOut();
    $('#dw_ok').onclick = () => {
      const v = Math.max(0, parseInt($('#dw_v').value, 10) || 0), usd = v * upg; if (!(v > 0) || (dep ? v > coins() : v > maxW)) return; const d = dep ? usd : -usd;
      coinTx(dep ? -v : v, (dep ? 'Deposit to ' : 'Withdrawal from ') + a.name); a.bal += d; a.size0 += d; a.base = (a.base || 0) + d; a.hw = dep ? Math.max(a.hw || 0, a.bal) : Math.min(a.hw || a.bal, a.bal); a.dayStart = (a.dayStart || 0) + d;
      saveP(); closeModal(); renderStart(); toast((dep ? 'Deposited ' : 'Withdrew ') + fmt(usd, 0));
    };
  }
  // Practice reset: back to $100 for 1 gold. Free only as a rescue (no gold and under $10 left), so nobody gets stuck.
  function practiceReset(a0) {
    const free = coins() < 1 && a0.bal < 10, fee = free ? 0 : 1;
    modal('<h3>Reset practice account</h3><p class="muted sm">You get a fresh account with ' + fmt(PRACTICE_BAL, 0) + '. This one is kept as Practice ' + (P.pracN || 1) + ' with its trades and stats, under Past practice accounts. ' + (free ? 'Free this time, since you have no gold and almost nothing left.' : 'This costs 1 gold. Wallet: ' + Math.floor(coins()) + ' gold.') + '</p>' +
      '<div class="tbtns"><button class="ghost2" id="pr_x">Cancel</button><button class="buy" id="pr_ok"' + (fee > coins() ? ' disabled' : '') + '>Reset' + (fee ? ' (1 gold)' : '') + '</button></div>');
    $('#pr_x').onclick = closeModal; tapOut();
    $('#pr_ok').onclick = () => {
      if (fee > coins()) { toast('Not enough gold'); return; }
      if (fee) coinTx(-fee, 'Reset ' + a0.name);
      // Keep the old run as "Practice N" with its trades and stats (Adrian 2026-12-22); the fresh one becomes "Practice N+1".
      const n = P.pracN || 1, arch = JSON.parse(JSON.stringify(a0));
      Object.assign(arch, { id: 'practice-' + n + '-' + Date.now(), name: 'Practice ' + n, old: true, endedAt: Date.now() });
      ['tlog', 'sessLog', 'journal'].forEach((k) => (P[k] || []).forEach((x) => { if (x && x.acct === a0.id) x.acct = arch.id; }));
      P.accts.push(arch); P.pracN = n + 1;
      const k2 = { id: a0.id, type: a0.type, name: 'Practice ' + (n + 1), cfg: a0.cfg, cond: a0.cond, lev: 20, size0: PRACTICE_BAL, demo: true, attempt: (a0.attempt || 1) + 1, payouts: [], earned: 0 };
      P.accts[P.accts.indexOf(a0)] = acctInit(k2); saveP(); closeModal(); renderStart(); toast('Saved as ' + arch.name + '. New practice account: ' + fmt(PRACTICE_BAL, 0));
    };
  }
  // Named acctDelete, not acctClose: a second acctClose (the one that books a closed trade) used to be overwritten by this one.
  function acctDelete(a0) {
    const cash = a0.type === 'live' && a0.status === 'active' ? Math.floor(a0.bal / usdPerGold(a0)) : 0;
    if (confirm(cash ? 'Cash out this account for ' + cash + ' gold and close it?' : 'Delete this account and its progress? No gold comes back.')) { coinTx(cash, 'Cashed out ' + a0.name); P.accts = P.accts.filter((x) => x !== a0); P.curAcct = 'practice'; saveP(); closeModal(); renderStart(); }
  }
  let acMore = false;
  // Same boxes, names and order as Journal & Data > Stats, for this account's trades.
  function acctMoreHtml(a) {
    const H = a.tr || [], n = H.length, pl = a.bal - a.base, rm = ddRoom(a, a.bal);
    const sum = (A, f) => A.reduce((x, y) => x + f(y), 0), W = H.filter((h) => h.pnl > 0), Lo = H.filter((h) => h.pnl < 0);
    const gw = sum(W, (h) => h.pnl), gl = Math.abs(sum(Lo, (h) => h.pnl)), exp = n ? sum(H, (h) => h.r || 0) / n : null, awR = W.length ? sum(W, (h) => h.r || 0) / W.length : null;
    const sgn = (v) => (v == null || Math.abs(v) < 0.005 ? '' : v > 0 ? 'up' : 'dn'), rx = (v) => (v == null ? '--' : (v >= 0 ? '+' : '') + v.toFixed(2) + 'R');
    const box = (l, v, c) => '<div class="sbox"><i>' + l + '</i><b class="' + (c || '') + '">' + v + '</b></div>';
    const pf = gl ? (gw / gl).toFixed(2) : (gw ? '99+' : '--');
    return '<div class="sboxes">' + box('Profit', fmt(pl), sgn(pl)) + box('Win rate', n ? Math.round(W.length / n * 100) + '%' : '--') + box('Trades', n) +
      box('Avg return', rx(exp), sgn(exp)) + box('Avg return, wins only', rx(awR), sgn(awR)) + box('Profit factor', pf) +
      (a.type === 'funded' && rm.d != null ? box('Room today', fmt(rm.d)) : '') + (a.type === 'funded' && rm.m != null ? box('Room in total', fmt(rm.m)) : '') + '</div>';
  }
  function acctPicker() {
    const L = (P.accts || []).filter((x) => !x.old), OLD = (P.accts || []).filter((x) => x.old).slice().reverse(), cur = curAcct();
    modal('<h3>Accounts</h3><div class="aclist">' + L.map((x) => '<button class="acrow' + (cur && cur.id === x.id ? ' on' : '') + '" data-ac="' + x.id + '"><span><b>' + esc(x.name) + '</b><i>' + (x.demo ? 'Practice' : x.type === 'live' ? 'Live' : 'Funded prep') + (x.type === 'funded' ? ' &middot; ' + ACT_STAGE(x) : '') + (x.status !== 'active' ? ' &middot; ' + x.status : '') + '</i></span><em>' + fmt(x.bal) + '</em></button>').join('') + '</div>' +
      '<button class="btn ghost big" id="ac_new">+ New account</button>' +
      (OLD.length ? '<h4>Past practice accounts</h4><div class="aclist">' + OLD.map((x) => '<button class="acrow" data-pa="' + x.id + '"><span><b>' + esc(x.name) + '</b><i>' + (x.tr || []).length + ' trades' + (x.endedAt ? ' &middot; reset ' + new Date(x.endedAt).toLocaleDateString() : '') + '</i></span><em class="' + (x.bal - x.base >= 0 ? 'up' : 'dn') + '">' + (x.bal - x.base >= 0 ? '+' : '') + fmt(x.bal - x.base) + '</em></button>').join('') + '</div>' : ''));
    document.querySelectorAll('[data-ac]').forEach((el) => (el.onclick = () => { P.curAcct = el.dataset.ac; saveP(); closeModal(); renderStart(); }));
    document.querySelectorAll('[data-pa]').forEach((el) => (el.onclick = () => { const a = P.accts.find((x) => x.id === el.dataset.pa); if (a) openAcctPanel(a, false); }));
    $('#ac_new').onclick = () => { AD = fundDraft('two'); acctForm(); }; tapOut();
  }
  function bindAcctBox(a0) {
    const box = $('#ac_box'); if (!box) return;
    const chev = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    let h = '<button class="acsel" id="ac_pick"><span class="acn">' + (a0 ? esc(a0.name) : 'Account') + '</span>' + chev + '</button>';
    if (!a0) h += '<button class="btn big" id="ac_first">Create an account</button>';
    if (a0) {
      const m = acctM(a0, a0.bal);
      h += '<div class="acsub">' + (a0.demo ? 'Free practice account' : a0.type === 'live' ? 'Live account' : 'Funded prep') + (a0.type === 'funded' ? ' &middot; ' + ACT_STAGE(a0) : '') + (a0.status !== 'active' ? ' &middot; <span class="dn">' + a0.status + '</span>' : '') + '</div>' +
        '<div class="balbox"><i>Balance</i><b>' + fmt(a0.bal) + '</b>' + (m.ph ? pbar(m.cp / m.target) + '<span class="muted sm">' + fmt(m.cp) + ' of ' + fmt(m.target) + ' target</span>' : '') + '</div>' +
        (a0.status !== 'active' ? '<button class="btn big" id="ac_again">' + (a0.demo ? 'Reset practice account' : 'New attempt (' + acctCost(a0) + ' gold)') + '</button>' : '') +
        '<button class="morebtn' + (acMore ? ' open' : '') + '" id="ac_more">' + (acMore ? 'Show less' : 'Show more') + chev + '</button>' +
        '<div id="ac_morebox"' + (acMore ? '' : ' hidden') + '>' + acctMoreHtml(a0) +
        '<div class="tbtns"><button class="ghost2" id="ac_rules">Rules and progress</button>' + (a0.demo ? '<button class="ghost2" id="ac_reset">Reset (1 gold)</button>' : a0.status === 'active' ? '<button class="ghost2" id="ac_dw">' + (a0.type === 'live' ? 'Deposit / Withdraw' : 'Withdraw') + '</button>' : '') + '</div></div>';
    }
    box.innerHTML = h;
    $('#ac_pick').onclick = () => { if (!sessBusy()) acctPicker(); };
    const af = $('#ac_first'); if (af) af.onclick = () => { AD = fundDraft('two'); acctForm(); };
    const mb = $('#ac_more'); if (mb) mb.onclick = () => { acMore = !acMore; bindAcctBox(a0); };
    if (a0) {
      $('#ac_rules').onclick = () => openAcctPanel(a0, !S);
      const rs = $('#ac_reset'); if (rs) rs.onclick = () => { if (!sessBusy()) practiceReset(a0); };
      const dw = $('#ac_dw'); if (dw) dw.onclick = () => {
        if (sessBusy()) return;
        if (a0.type === 'live') return dwForm(a0, 'dep', '');
        if (a0.stage === 'funded') return openAcctPanel(a0, true);
        toast('Withdrawals open once you pass the challenge');
      };
      const ag = $('#ac_again'); if (ag) ag.onclick = () => { if (sessBusy()) return; if (a0.demo) return practiceReset(a0); const fee = acctCost(a0); if (fee > coins()) { toast('Not enough gold: need ' + fee); return; } coinTx(-fee, 'New attempt: ' + a0.name); const keep = { id: a0.id, type: a0.type, name: a0.name, cfg: a0.cfg, cond: a0.cond, lev: a0.lev, gpr: a0.gpr, size0: a0.size0, demo: a0.demo, attempt: (a0.attempt || 1) + 1, payouts: a0.payouts || [], earned: a0.earned || 0 }; const i = P.accts.indexOf(a0); P.accts[i] = acctInit(keep); saveP(); renderStart(); toast('New attempt started'); };
    }
  }

  function discTick() {
    const a = AC(); if (!a || !a.cond || !a.cond.disc || !timer) return;
    if (S.lockUntil && Date.now() < S.lockUntil) return;
    if (Math.random() < 0.012) { S.lockUntil = Date.now() + 6000; toast('Connection lost. Reconnecting...'); setTimeout(() => { if (S) toast('Reconnected'); }, 6100); }
  }
  const dayHist = () => { const pid = S.pending && !S.pending.check ? S.pending.id : null, H = (S.hist || []).filter((h) => h.id !== pid); return { s: H, d: H.filter((h) => Math.floor(h.t1 / 1440) === S.dayKey) }; };
  const wrOf = (H) => (H.length ? Math.round(H.filter((h) => h.pnl > 0).length / H.length * 100) + '%' : '--');
  const avgROf = (H) => { const W = H.filter((h) => h.pnl > 0); return W.length ? W.reduce((x, h) => x + h.r, 0) / W.length : null; };
  const accHist = () => { const a = AC(), pid = S.pending && !S.pending.check ? S.pending.id : null, H = (a ? (a.tr || []) : (S.hist || [])).filter((h) => h.id !== pid); return { s: H, d: H.filter((h) => Math.floor(h.t1 / 1440) === S.dayKey) }; };
  const ddRoom = (a, eq) => { const m = acctM(a, eq); return { d: m.dLevel != null ? Math.max(0, eq - m.dLevel) : null, m: m.mLevel != null ? Math.max(0, eq - m.mLevel) : null }; };

  // ---------- replay ----------
  let HIST = [], IS = [];
  let mx = null, my = null, dTool = 'cur', dSel = null, dDraft = null, dDrag = null, dGrab = false, ovSig = '', ovRaf = 0, dVer = 0, dtbOpen = false, mkApi = null, man = false, touchy = false, gs = null, docBound = false;
  const PZ = { k: 1, off: 0 };
  const PALETTE = ['#e6c14b', '#4f8cff', '#ff9f43', '#c792ea', '#5ad1c4', '#ff6f91'];
  function destroyChart() { cancelAnimationFrame(ovRaf); ovRaf = 0; mkApi = null; if (chart && S) { const v = captureView(); if (v) savedView = v; } if (chart) { try { chart.remove(); } catch (e) {} chart = null; series = null; lines = []; IS = []; } }

  // ---- timeframe menu (collapsible, with pinned favourites) ----
  function tfLabel(v) { const t = TFS.find((x) => x[0] === v); return t ? t[1] : v + 'm'; }
  function tfFavs() { const f = P.set && P.set.favs; return Array.isArray(f) ? f : [1, 5, 15, 60, 240, 1440]; }
  function drawTfBits() {
    if (!S) return;
    const favs = tfFavs();
    const m = $('#tf_menu'); if (m) { const pinned = favs.includes(S.tf); m.innerHTML = pinned ? '&#9662;' : tfLabel(S.tf) + ' &#9662;'; m.classList.toggle('only', pinned); m.title = 'All timeframes'; }
    const pins = $('#tf_pins');
    if (pins) pins.innerHTML = TFS.filter((t) => favs.includes(t[0])).map((t) => '<button class="tf ' + (S.tf === t[0] ? 'on' : '') + '" data-tfs="' + t[0] + '">' + t[1] + '</button>').join('');
    // on narrow phones the pinned timeframes scroll sideways: keep the active one in view
    if (pins) requestAnimationFrame(() => { const on = pins.querySelector('.tf.on'); if (!on) return; const pr = pins.getBoundingClientRect(), r = on.getBoundingClientRect(); if (r.right > pr.right) pins.scrollLeft += r.right - pr.right + 4; else if (r.left < pr.left) pins.scrollLeft -= pr.left - r.left + 4; });
    const pn = $('#tf_panel');
    const tfOrd = TFS.filter((t) => favs.includes(t[0])).concat(TFS.filter((t) => !favs.includes(t[0])));
    if (pn) pn.innerHTML = tfOrd.map((t, i) => (i && favs.includes(tfOrd[i - 1][0]) && !favs.includes(t[0]) ? '<div class="tfsep"></div>' : '') + '<div class="tfr"><button class="tfo ' + (S.tf === t[0] ? 'on' : '') + '" data-tfs="' + t[0] + '">' + t[1] + '</button><button class="star ' + (favs.includes(t[0]) ? 'on' : '') + '" data-star="' + t[0] + '" title="Pin to the bar">' + (favs.includes(t[0]) ? '&#9733;' : '&#9734;') + '</button></div>').join('');
    document.querySelectorAll('#tf_pins [data-tfs], #tf_panel [data-tfs]').forEach((b) => (b.onclick = () => { setTF(+b.dataset.tfs); const p = $('#tf_panel'); if (p) p.classList.remove('on'); }));
    document.querySelectorAll('[data-star]').forEach((b) => (b.onclick = (e) => {
      e.stopPropagation(); const v = +b.dataset.star; let f = tfFavs().slice();
      f = f.includes(v) ? f.filter((x) => x !== v) : f.concat(v); P.set.favs = f; saveP(); drawTfBits();
    }));
  }
  function setTF(v) { if (!S || v === S.tf) return; const view = captureView(); S.tf = v; loadTF(view); drawTfBits(); saveP(); }

  function renderReplay() {
    applyEnv(); setTimeout(flushAlerts, 250);
    dTool = 'cur'; dSel = null; dDraft = null; dDrag = null; dGrab = false; ovSig = '';
    const drow = (id, icon, label, cls) => '<button class="drow" data-fw="' + id + '"><i id="' + id + '" class="dic' + (cls ? ' ' + cls : '') + '">' + icon + '</i><span>' + label + '</span></button>';
    $('#view').innerHTML = '<div class="rp"><div id="rpscrim"></div><aside id="rpdrawer" aria-label="Trading menu">' +
      '<div class="dhead"><b>Menu</b><button id="rp_x" class="ib" title="Close menu">' + UI.close + '</button></div>' +
      '<div class="top">' +
      '<div class="info2"><p id="h_when" class="dwhen"></p><div class="dacct"><button id="h_acct" class="dacn"></button><span id="h_coin" class="stag coin"></span></div><p id="h_asub" class="dasub" hidden></p>' +
      '<div id="h_stats" class="stats4 rps' + (P.set.rpMore ? ' more' : '') + '"><span class="kv"><i>Balance</i><b id="h_bal"></b><em class="sub">Eq <u id="h_eq"></u></em></span><span class="kv"><i>P&amp;L</i><b id="h_pnl"></b><em class="sub">Day <u id="h_dpnl"></u></em></span>' + (hasDD() ? '<span class="kv"><i>DD room</i><b id="h_dd"></b><em class="sub">Max <u id="h_mdd"></u></em></span>' : '') + '<span class="kv"><i>Trades</i><b id="h_cnt"></b><em class="sub">Day <u id="h_dcnt"></u></em></span><span class="kv xs"><i>Win rate</i><b id="h_wr"></b><em class="sub">Day <u id="h_dwr"></u></em></span><span class="kv xs"><i>Avg Reward</i><b id="h_rr"></b><em class="sub">Day <u id="h_drr"></u></em></span></div></div>' +
      '</div>' +
      '<div class="dsec"><h4>Chart</h4>' + drow('rp_draw', UI.pencil, 'Drawing tools') + '<div id="rp_favw" class="dfavw"></div>' + '</div>' +
      '<div class="dsec"><h4>Session</h4>' + drow('c_hist', UI.list, 'Trade history') + drow('c_ex', UI.book, 'Explanations') + drow('c_fb', UI.chat, 'Send feedback') + '</div>' +
      '<div class="dsec dnw"><h4>News<button id="nw_opt" class="nopt">Options</button></h4><div id="h_news" class="dnews"></div><div id="h_nset" class="nset" hidden></div></div>' +
      '<div class="dsec dend">' + drow('c_end', UI.close, 'End session', 'endi') + '</div></aside><aside id="dtpanel" aria-label="Drawing tools"></aside>' +
      '<div id="rptop"><button class="gosite rpbrand" title="Retest website" aria-label="Retest website"><img src="icon-192.png" alt=""></button><button id="rp_menu" class="tb" title="Menu">' + UI.menu + '</button><span class="tsep"></span>' +
      '<div class="tfrow"><div class="tfmw"><button class="tfm" id="tf_menu"></button><div id="tf_panel" class="tfpanel"></div></div><div class="tfpins" id="tf_pins"></div></div><span class="tsep"></span>' +
      '<button id="c_ct" class="tb" title="Chart type">' + CTICON[ctype()] + '</button><button id="c_ind" class="tb fx" title="Indicators">fx</button><button id="c_cross" class="tb" title="Crosshair">' + UI.cross + '</button><button id="c_mag" class="tb"></button>' +
      '<span class="tgrow"></span><button id="c_note" class="tb" title="Quick note">' + UI.note + '</button><button id="c_fs" class="tb" title="Full screen">' + UI.expand + '</button>' + '<span id="qinl" class="qpins" style="display:none"></span><div class="qbw"><button id="c_board" class="tb" title="Bounty Board">' + ICON.board + '<em id="qcount" hidden></em></button><div id="qpins" class="qpop"></div></div></div>' +
      '<div id="chartwrap"><div id="chart"></div><div id="ilg" class="ilg"></div><canvas id="ov"></canvas><div id="hnd"></div><div id="hndo"></div><div id="dtb"></div><div id="favis" class="favis"></div><div id="ctxm" class="ctxm"></div>' +
      '<div class="island"><div class="grip" data-grip="isl" title="Drag to move (double-click to reset)">' + UI.grip + '</div><div class="fxbar"><button id="c_play" class="pl">' + UI.play + '</button><button id="c_next" title="Next candle">' + UI.step + '</button><button id="c_sess" title="Next session">' + UI.skip + '</button><div class="spw"><button id="c_speed" title="Playback speed"></button><div id="c_menu" class="spmenu"></div></div></div></div></div></div>';
    if (!S.vid) S.vid = Date.now();
    trackDraws();
    mountChart(); loadTF(savedView && savedView.key === S.vid ? savedView : null); drawTfBits(); drawTb(); drawFav(); drawNewsSet(); drawNewsList(); bindDraw(); placeMovable('isl'); bindGrip($('.island .grip'), $('.island'), 'isl'); watchMovables();
    $('#tf_menu').onclick = (e) => { e.stopPropagation(); $('#tf_panel').classList.toggle('on'); };
    $('#h_stats').onclick = () => { P.set.rpMore = !P.set.rpMore; saveP(); $('#h_stats').classList.toggle('more', !!P.set.rpMore); };
    $('#c_next').onclick = () => { pause(); nextCandle(); };
    $('#c_sess').onclick = () => { pause(); nextSession(); };
    $('#c_play').onclick = () => (timer ? pause() : play());
    const setSp = () => { $('#c_speed').innerHTML = SPEEDS[speedI] + 'x &#9662;'; document.querySelectorAll('[data-sp]').forEach((b) => b.classList.toggle('on', +b.dataset.sp === speedI)); };
    setSp();
    $('#c_menu').innerHTML = SPEEDS.map((v, i) => '<button data-sp="' + i + '">' + v + 'x</button>').join(''); setSp();
    $('#c_speed').onclick = (e) => { e.stopPropagation(); $('#c_menu').classList.toggle('on'); };
    document.querySelectorAll('[data-sp]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); speedI = +b.dataset.sp; setSp(); $('#c_menu').classList.remove('on'); if (timer) { pause(); play(); } }));
    $('#chartwrap').addEventListener('pointerdown', (e) => { if (!e.target.closest('.spw')) $('#c_menu').classList.remove('on'); });
    $('#view').addEventListener('pointerdown', (e) => { if (!e.target.closest('.tfmw')) { const p = $('#tf_panel'); if (p) p.classList.remove('on'); } });
    $('#c_ind').onclick = () => { pause(); openInd(); };
    $('#c_ct').onclick = () => { pause(); openCtypes(); };
    setFs(fsAble() ? fsNow() : !!(P.set && P.set.fschart));
    $('#c_fs').onclick = toggleFs;
    wireCross();
    const crossBtn = $('#c_cross');
    if (crossBtn) { crossBtn.classList.toggle('on', !!P.set.cross); crossBtn.onclick = () => setCross(!P.set.cross); }
    $('#c_mag').onclick = cycleMagnet;
    $('#c_hist').onclick = () => { pause(); openHistory(); };
    $('#c_ex').onclick = () => exOpen();
    $('#c_fb').onclick = () => { pause(); feedbackSheet(); };
    $('#c_note').onclick = toggleNote;
    { const cb = $('#c_board'); if (cb) cb.onclick = () => { const pop = $('#qpins'); if (pop) pop.classList.toggle('on'); }; qPins(); }
    $('#c_end').onclick = endSession;
    // Left-side menu: everything except the chart, play / next candle and Buy / Sell lives here.
    const rp = $('.rp'), dMenu = (on) => { clearTimeout(hovT); rp.classList.remove('dhover'); rp.classList.toggle('dopen', on); if (on) pause(); else { rp.classList.remove('dtopen'); closeFavPop(); } };
    $('#rp_menu').onclick = () => dMenu(true);
    // Computers: the menu opens while the mouse is over the menu button (or the left edge) and closes when it leaves.
    // A click on the button or anywhere inside the menu keeps it open. Phones have no hover, so they keep tap to open.
    let hovT = 0;
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
      const dr = $('#rpdrawer'), inside = (el) => el && el.closest && el.closest('#rpdrawer,#dtpanel,#dfavpop,#rp_menu,#rpedge');
      const hOpen = () => { clearTimeout(hovT); if (!rp.classList.contains('dopen')) rp.classList.add('dopen', 'dhover'); };
      const hClose = (e) => { if (!rp.classList.contains('dhover') || inside(e.relatedTarget)) return; clearTimeout(hovT); hovT = setTimeout(() => { if (rp.classList.contains('dhover')) { rp.classList.remove('dopen', 'dhover', 'dtopen'); closeFavPop(); } }, 260); };
      const edge = document.createElement('div'); edge.id = 'rpedge'; rp.appendChild(edge);
      [$('#rp_menu'), edge, dr, $('#dtpanel')].forEach((el) => { el.addEventListener('mouseenter', hOpen); el.addEventListener('mouseleave', hClose); });
      $('#rp_menu').addEventListener('mouseenter', hOpen);
      const pin = () => { if (rp.classList.contains('dhover')) { rp.classList.remove('dhover'); pause(); } };
      dr.addEventListener('pointerdown', pin, true); $('#dtpanel').addEventListener('pointerdown', pin, true);
    }
    $('#rp_x').onclick = $('#rpscrim').onclick = () => dMenu(false);
    document.querySelector('[data-fw="rp_draw"]').onclick = () => { drawToolPanel(); rp.classList.add('dtopen'); };
    drawMenuFavs();
    const KEEP = { c_cross: 1 }; // toggles stay in the menu; everything else closes it
    document.querySelectorAll('#rpdrawer [data-fw]').forEach((r) => { if (r.dataset.fw === 'rp_draw') return; r.onclick = () => { const id = r.dataset.fw; if (!KEEP[id]) dMenu(false); $('#' + id).click(); }; });
    drawOrder(); drawTradebar(); refreshHud(); drawLines();
    cancelAnimationFrame(ovRaf); ovRaf = requestAnimationFrame(ovLoop);
    if (S.pending) (S.pending.check ? resultStep(S.pending) : checklistStep(S.pending));
    else if (!S.jmode) jmodeModal();
    if (P.set.tourDone && !P.set.tradeTourDone) setTimeout(tradeTour, 600);
  }
  function mountChart() {
    destroyChart();
    const LW = window.LightweightCharts, TH = chartTheme(); pageTheme(true);
    chart = LW.createChart($('#chart'), {
      autoSize: true, layout: { background: { color: TH.bg }, textColor: TH.tx, fontSize: 11, panes: { separatorColor: TH.sep }, attributionLogo: false },
      grid: { vertLines: { color: TH.grid }, horzLines: { color: TH.grid } },
      localization: { priceFormatter: (p) => p.toFixed(E.DEC) },
      timeScale: { timeVisible: true, secondsVisible: false, rightOffset: 6, borderColor: TH.axis, barSpacing: 9, minBarSpacing: 3 },
      rightPriceScale: { borderColor: TH.axis, scaleMargins: { top: 0.08, bottom: 0.14 } }, ...crossOpts(!!(P.set && P.set.cross)),
    });
    PZ.k = 1; PZ.off = 0; man = false;
    const ct = ctype(), UP = TH.up, DN = TH.dn;
    const ser = ct === 'hollow' ? [LW.CandlestickSeries, { upColor: 'rgba(0,0,0,0)', downColor: DN, borderVisible: true, borderUpColor: UP, borderDownColor: DN, wickUpColor: UP, wickDownColor: DN }]
      : ct === 'bars' || ct === 'hlc' ? [LW.BarSeries, { upColor: UP, downColor: DN, openVisible: ct === 'bars', thinBars: false }]
      : ct === 'line' || ct === 'step' ? [LW.LineSeries, { color: TH.line, lineWidth: 2, lineType: ct === 'step' ? 1 : 0, crosshairMarkerRadius: 3 }]
      : ct === 'area' ? [LW.AreaSeries, { lineColor: TH.line, topColor: hexA(TH.line, 0.35), bottomColor: hexA(TH.line, 0), lineWidth: 2 }]
      : ct === 'baseline' ? [LW.BaselineSeries, { baseValue: { type: 'price', price: 0 }, topLineColor: UP, topFillColor1: hexA(UP, 0.28), topFillColor2: hexA(UP, 0.04), bottomLineColor: DN, bottomFillColor1: hexA(DN, 0.04), bottomFillColor2: hexA(DN, 0.28), lineWidth: 2 }]
      : [LW.CandlestickSeries, { upColor: UP, downColor: DN, borderVisible: false, wickUpColor: UP, wickDownColor: DN }];
    series = chart.addSeries(ser[0], Object.assign(ser[1], {
      priceLineVisible: true,
      priceFormat: { type: 'price', precision: E.DEC, minMove: 1 / E.SC },
      // price-axis wheel zoom / pan is applied on top of the automatic range
      autoscaleInfoProvider: (base) => {
        const r = base(); if (!r || !r.priceRange || (PZ.k === 1 && !PZ.off)) return r;
        const a = r.priceRange.minValue, b = r.priceRange.maxValue, c = (a + b) / 2, hh = (b - a) / 2 * PZ.k, o = (b - a) * PZ.off;
        return { priceRange: { minValue: c - hh + o, maxValue: c + hh + o }, margins: r.margins };
      },
    }));
    mkApi = LW.createSeriesMarkers ? LW.createSeriesMarkers(series, []) : null;
    requestAnimationFrame(fitMargins);
  }
  // ---- chart types: the real candles (HIST) stay as they are; only what the main series shows changes ----
  const CTYPES = [['candles', 'Candles'], ['hollow', 'Hollow candles'], ['ha', 'Heikin Ashi'], ['bars', 'Bars'], ['hlc', 'HLC bars'], ['line', 'Line'], ['step', 'Step line'], ['area', 'Area'], ['baseline', 'Baseline']];
  const ctype = () => { const t = P.set && P.set.ctype; return CTYPES.some((x) => x[0] === t) ? t : 'candles'; };
  const ctName = () => CTYPES.find((x) => x[0] === ctype())[1];
  let HA = [];
  const haOf = (b, p) => { const c = (b.open + b.high + b.low + b.close) / 4, o = p ? (p.open + p.close) / 2 : (b.open + b.close) / 2; return { time: b.time, open: o, high: Math.max(b.high, o, c), low: Math.min(b.low, o, c), close: c }; };
  function mainSet() {
    const ct = ctype();
    if (ct === 'ha') { HA = []; HIST.forEach((b, i) => HA.push(haOf(b, HA[i - 1]))); series.setData(HA); return; }
    if (ct === 'line' || ct === 'step' || ct === 'area' || ct === 'baseline') {
      if (ct === 'baseline' && HIST.length) { try { series.applyOptions({ baseValue: { type: 'price', price: HIST[Math.max(0, HIST.length - 60)].close } }); } catch (e) {} }
      series.setData(HIST.map((b) => ({ time: b.time, value: b.close }))); return;
    }
    series.setData(HIST);
  }
  function mainUpd(b) {
    const ct = ctype();
    if (ct === 'ha') { const n = HIST.length; if (HA.length && HA[HA.length - 1].time === b.time) HA.pop(); while (HA.length > n - 1) HA.pop(); HA.push(haOf(b, HA[HA.length - 1])); series.update(HA[HA.length - 1]); return; }
    if (ct === 'line' || ct === 'step' || ct === 'area' || ct === 'baseline') { series.update({ time: b.time, value: b.close }); return; }
    series.update(b);
  }
  function setCtype(t) {
    if (!S || t === ctype()) return; P.set.ctype = t; saveP();
    reChart();
    const r = $('#c_ct'); if (r) r.innerHTML = CTICON[ctype()];
    toast(ctName());
  }
  function reChart() { const view = captureView(); mountChart(); loadTF(view); drawLines(); refreshHud(); }
  function openCtypes() {
    modal('<div class="ihead"><h3>Chart type</h3><button class="ib" id="ct_x" title="Close">' + UI.close + '</button></div><div class="ctlist">' + CTYPES.map((x) => '<button class="ctrow' + (x[0] === ctype() ? ' on' : '') + '" data-ct="' + x[0] + '"><span class="ctic">' + CTICON[x[0]] + '</span>' + x[1] + '</button>').join('') + '</div><h4>Theme</h4>' + chartTiles(), 'ind ctsheet');
    bindLooks($('#modal'), reChart);
    $('#ct_x').onclick = closeModal; $('#modal').onclick = (e) => { if (e.target.id === 'modal') closeModal(); };
    document.querySelectorAll('[data-ct]').forEach((b) => (b.onclick = () => { closeModal(); setCtype(b.dataset.ct); }));
  }
  // Indicator labels at the top left of the chart: tap one for its settings, the eye hides or shows it.
  function drawLegend() {
    const el = $('#ilg'); if (!el) return; const RT = window.RTIND;
    const L = (P.ind || []).map((e, i) => ({ e, i, d: RT.DEF[e.type] })).filter((x) => x.d);
    const open = !!(P.set && P.set.lgOpen), more = L.length > 2 && !open ? L.length - 2 : 0;
    el.classList.toggle('open', open);
    el.innerHTML = (more ? L.slice(0, 2) : L).map(({ e, i, d }) => '<span class="lgc' + (e.on ? '' : ' off') + '"><button class="lgn" data-lg="' + i + '" title="Settings"><i style="background:' + (d.pane === 'vol' ? themed(e.col[d.outs[0].k]) : e.col[d.outs[0].k]) + '"></i>' + esc(RT.label(e)) + '</button><button class="lge" data-lgon="' + i + '" title="' + (e.on ? 'Hide' : 'Show') + '" aria-label="' + (e.on ? 'Hide ' : 'Show ') + esc(d.short) + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + (e.on ? '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>' : '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" opacity=".4"/><path d="M4 4l16 16"/>') + '</svg></button></span>').join('') + (more ? '<button class="lgc lgm" id="lg_more">+' + more + ' more</button>' : L.length > 2 ? '<button class="lgc lgm" id="lg_more">Show less</button>' : '');
    const lm = $('#lg_more'); if (lm) lm.onclick = (ev) => { ev.stopPropagation(); P.set.lgOpen = !open; saveP(); drawLegend(); };
    el.querySelectorAll('[data-lg]').forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); pause(); openInd(+b.dataset.lg); }));
    el.querySelectorAll('[data-lgon]').forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); const e = P.ind[+b.dataset.lgon]; e.on = !e.on; saveP(); buildInd(); }));
  }
  // Reserve room at the top and bottom of the price scale for the floating panels
  // (drawing toolbar, favourite tools, play controls), so the newest candles and the
  // volume bars are never hidden underneath them. Re-run whenever a panel moves.
  let volSeries = null;
  function fitMargins() {
    const wrap = $('#chartwrap'); if (!chart || !series || !wrap) return;
    const wr = wrap.getBoundingClientRect(), H = wr.height; if (!H) return;
    let topPx = 0, botPx = 0;
    ['#dtb', '#favis', '.island', '#qnote'].forEach((sel) => {
      const el = $(sel); if (!el || el.offsetParent === null) return;
      const r = el.getBoundingClientRect(); if (!r.height || r.left > wr.left + wr.width * 0.75) return;
      const t = r.top - wr.top, b = r.bottom - wr.top;
      if (b <= H * 0.45) topPx = Math.max(topPx, b); else if (t >= H * 0.55) botPx = Math.max(botPx, H - t);
    });
    let ts = 0; try { ts = chart.timeScale().height(); } catch (e) {}
    try { if (chart.panes().length > 1) botPx = 0; } catch (e) {} // the island sits over the lower pane (RSI) instead
    const top = Math.min(0.4, Math.max(0.08, (topPx + 10) / H)), bot = Math.min(0.4, Math.max(0.05, (botPx - ts + 10) / H));
    const hasVol = !!volSeries, volH = hasVol ? 0.13 : 0;
    try { series.priceScale().applyOptions({ scaleMargins: { top, bottom: bot + volH } }); } catch (e) {}
    if (hasVol) { try { volSeries.priceScale().applyOptions({ scaleMargins: { top: 1 - bot - volH, bottom: bot } }); } catch (e) {} }
  }
  function loadTF(v) {
    HIST = E.candles(S.tf, S.cur, 700);
    mainSet(); S.run = HIST[HIST.length - 1] || null;
    buildInd(); refreshMarkers(); dVer++;
    if (v) { applyView(v); return; }
    PZ.k = 1; PZ.off = 0; man = false; try { series.priceScale().applyOptions({ autoScale: true }); } catch (e) {}
    chart.timeScale().applyOptions({ barSpacing: 9 });
    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, HIST.length - 60), to: HIST.length + 6 });
  }

  // ---------- drawing tools (overlay canvas on top of the chart) ----------
  const DCOL = '#e6c14b';
  const svg = (inner) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + inner + '</svg>';
  const Pa = (d, x) => '<path d="' + d + '"' + (x ? ' ' + x : '') + '/>';
  const Dt = (x, y) => '<circle cx="' + x + '" cy="' + y + '" r="1.8" fill="currentColor" stroke="none"/>';
  const DASH = 'stroke-dasharray="2 2"';
  const TOOLS = [
    // [id, name, category, points (0 = any number, -1 = freehand), icon]
    ['trend', 'Trend line', 'Lines', 2, Pa('M5 19L19 5') + Dt(5, 19) + Dt(19, 5)],
    ['ray', 'Ray', 'Lines', 2, Pa('M5 19L21 3') + Dt(5, 19)],
    ['info', 'Info line', 'Lines', 2, Pa('M4 19L14 9') + Dt(4, 19) + '<rect x="13" y="3" width="9" height="6" rx="1.5"/>'],
    ['extended', 'Extended line', 'Lines', 2, Pa('M2 22L22 2') + Dt(8, 16) + Dt(15, 9)],
    ['angle', 'Trend angle', 'Lines', 2, Pa('M4 19L19 7M4 19H21') + Pa('M12 19a8 8 0 0 0-3-6')],
    ['hline', 'Horizontal line', 'Lines', 1, Pa('M3 12H21') + Dt(12, 12)],
    ['hray', 'Horizontal ray', 'Lines', 1, Pa('M6 12H21') + Dt(6, 12)],
    ['vline', 'Vertical line', 'Lines', 1, Pa('M12 3V21') + Dt(12, 12)],
    ['cross', 'Cross line', 'Lines', 1, Pa('M3 12H21M12 3V21')],
    ['channel', 'Parallel channel', 'Channels', 3, Pa('M4 14L16 5M8 20L20 11')],
    ['regression', 'Regression trend', 'Channels', 2, Pa('M4 16L20 8') + Pa('M4 11L20 3M4 21L20 13', DASH)],
    ['flat', 'Flat top / bottom', 'Channels', 3, Pa('M4 19L20 9M4 5H20')],
    ['disjoint', 'Disjoint channel', 'Channels', 4, Pa('M3 10L11 4M13 20L21 14') + Pa('M3 10L13 20M11 4L21 14', 'opacity=".4"')],
    ['pitchfork', 'Pitchfork', 'Pitchforks', 3, Pa('M4 20L20 4') + Pa('M4 8L16 20M10 4L20 14', 'opacity=".6"')],
    ['schiff', 'Schiff pitchfork', 'Pitchforks', 3, Pa('M5 18L20 6') + Pa('M4 7L14 19M10 4L20 13', 'opacity=".6"') + Dt(5, 18)],
    ['mschiff', 'Modified Schiff pitchfork', 'Pitchforks', 3, Pa('M7 16L20 6') + Pa('M4 7L14 19M10 4L20 13', 'opacity=".6"') + Dt(7, 16)],
    ['inside', 'Inside pitchfork', 'Pitchforks', 3, Pa('M4 20L20 4') + Pa('M4 8L16 20M10 4L20 14M7 14L14 8', 'opacity=".5"')],
    ['pitchfan', 'Pitchfan', 'Pitchforks', 3, Pa('M4 12L20 4M4 12L20 12M4 12L20 20')],
    ['fib', 'Fib retracement', 'Fibonacci', 2, Pa('M4 5H20M4 10H20M4 15H20M4 20H20') + Pa('M6 19L18 6', DASH)],
    ['fibext', 'Trend-based fib extension', 'Fibonacci', 3, Pa('M4 6H20M4 12H20M4 18H20') + Pa('M4 20L9 10L14 15')],
    ['fibchan', 'Fib channel', 'Fibonacci', 3, Pa('M3 20L20 12M3 15L20 7M3 10L20 2')],
    ['fibtz', 'Fib time zone', 'Fibonacci', 2, Pa('M5 4V20M9 4V20M13 4V20M19 4V20')],
    ['fibfan', 'Fib speed resistance fan', 'Fibonacci', 2, Pa('M4 20L20 5M4 20L20 11M4 20L20 16M4 20L20 20')],
    ['fibtime', 'Trend-based fib time', 'Fibonacci', 3, Pa('M4 20H20') + Pa('M8 5V20M12 9V20M18 5V20')],
    ['fibcirc', 'Fib circles', 'Fibonacci', 2, '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/>'],
    ['fibspiral', 'Fib spiral', 'Fibonacci', 2, Pa('M12 12a2 2 0 0 1 2 2a4 4 0 0 1-4 4a7 7 0 0 1-7-7a11 11 0 0 1 11-9')],
    ['fibarc', 'Fib speed resistance arcs', 'Fibonacci', 2, Pa('M4 20A16 16 0 0 1 20 4') + Pa('M4 20A10 10 0 0 1 14 10')],
    ['fibwedge', 'Fib wedge', 'Fibonacci', 3, Pa('M4 20L20 6M4 20L20 16') + Pa('M14 8Q18 12 17 17')],
    ['gannbox', 'Gann box', 'Gann', 2, '<rect x="4" y="4" width="16" height="16"/>' + Pa('M4 4L20 20M4 20L20 4M12 4V20M4 12H20')],
    ['gannsq', 'Gann square', 'Gann', 2, '<rect x="4" y="4" width="16" height="16"/>' + Pa('M4 4L20 20M4 12H20M12 4V20M8 4V20M16 4V20')],
    ['gannsqf', 'Gann square fixed', 'Gann', 2, '<rect x="4" y="4" width="16" height="16"/>' + Pa('M4 20L20 4M4 12H20M12 4V20')],
    ['gannfan', 'Gann fan', 'Gann', 2, Pa('M4 20L20 4M4 20L20 10M4 20L20 15M4 20L12 4M4 20L8 4')],
    ['xabcd', 'XABCD pattern', 'Patterns', 5, Pa('M3 16L7 5L13 14L16 8L21 16')],
    ['cypher', 'Cypher pattern', 'Patterns', 5, Pa('M3 17L8 6L12 15L17 4L21 12')],
    ['abcd', 'ABCD pattern', 'Patterns', 4, Pa('M4 17L9 6L15 16L20 5')],
    ['hs', 'Head and shoulders', 'Patterns', 7, Pa('M2 18L6 12L9 15L12 5L15 15L18 12L22 18') + Pa('M2 15H22', 'opacity=".5"')],
    ['trianglep', 'Triangle pattern', 'Patterns', 4, Pa('M3 5L21 11M3 19L21 13')],
    ['threedrives', 'Three drives pattern', 'Patterns', 7, Pa('M2 18L5 10L7 14L11 6L13 11L18 3L21 8')],
    ['impulse', 'Elliott impulse wave (12345)', 'Elliott waves', 6, Pa('M2 19L6 9L9 14L14 4L16 9L21 2')],
    ['correction', 'Elliott correction wave (ABC)', 'Elliott waves', 4, Pa('M3 5L10 15L14 10L21 20')],
    ['trianglewave', 'Elliott triangle wave (ABCDE)', 'Elliott waves', 6, Pa('M2 6L7 18L11 8L14 16L17 10L21 14')],
    ['doublecombo', 'Elliott double combo (WXY)', 'Elliott waves', 4, Pa('M3 18L8 7L12 14L16 8L21 14')],
    ['triplecombo', 'Elliott triple combo (WXYXZ)', 'Elliott waves', 6, Pa('M2 18L5 8L8 14L11 6L14 14L17 7L21 15')],
    ['cyclic', 'Cyclic lines', 'Cycles', 2, Pa('M5 4V20M10 4V20M15 4V20M20 4V20')],
    ['timecycles', 'Time cycles', 'Cycles', 2, Pa('M3 18A4 6 0 0 1 11 18M11 18A4 6 0 0 1 19 18')],
    ['sine', 'Sine line', 'Cycles', 2, Pa('M2 12Q7 0 12 12T22 12')],
    ['longpos', 'Long position', 'Projection', 1, '<rect x="5" y="4" width="14" height="8" rx="1" fill="currentColor" fill-opacity=".25"/><rect x="5" y="12" width="14" height="8" rx="1"/>'],
    ['shortpos', 'Short position', 'Projection', 1, '<rect x="5" y="4" width="14" height="8" rx="1"/><rect x="5" y="12" width="14" height="8" rx="1" fill="currentColor" fill-opacity=".25"/>'],
    ['forecast', 'Forecast', 'Projection', 2, Pa('M3 18L11 12') + Pa('M11 12L21 5', DASH) + '<rect x="16" y="3" width="6" height="6" rx="1"/>'],
    ['barspattern', 'Bars pattern', 'Projection', 3, Pa('M5 8V16M5 10H7M5 14H3M10 5V14M10 7H12M10 12H8M15 11V19M15 13H17M15 17H13')],
    ['projection', 'Projection', 'Projection', 3, Pa('M3 18L10 8') + Pa('M12 20L20 10', DASH)],
    ['avwap', 'Anchored VWAP', 'Projection', 1, Pa('M4 18Q9 8 12 14T21 6') + Dt(4, 18)],
    ['volprofile', 'Fixed range volume profile', 'Projection', 2, Pa('M4 4V20') + Pa('M4 6H12M4 9H17M4 12H10M4 15H14M4 18H8')],
    ['avolprofile', 'Anchored volume profile', 'Projection', 1, Pa('M4 4V20') + Pa('M4 6H12M4 9H17M4 12H10M4 15H14M4 18H8') + Dt(4, 4)],
    ['pricerange', 'Price range', 'Measure', 2, Pa('M12 4V20M8 8L12 4L16 8M8 16L12 20L16 16')],
    ['daterange', 'Date range', 'Measure', 2, Pa('M4 12H20M8 8L4 12L8 16M16 8L20 12L16 16')],
    ['datepricerange', 'Date and price range', 'Measure', 2, '<rect x="4" y="6" width="16" height="12" rx="1"/>' + Pa('M12 8V16M8 12H16')],
    ['brush', 'Brush', 'Brushes and arrows', -1, Pa('M4 20L8 20L19 9L15 5L4 16Z') + Pa('M13 7L17 11')],
    ['highlighter', 'Highlighter', 'Brushes and arrows', -1, Pa('M5 19H12L20 11L15 6L7 14Z') + Pa('M4 21H20', 'opacity=".5"')],
    ['arrow', 'Arrow', 'Brushes and arrows', 2, Pa('M4 20L19 5M11 5H19V13')],
    ['arrowmark', 'Arrow marker', 'Brushes and arrows', 2, Pa('M5 19L17 7', 'stroke-width="3"') + Pa('M10 5H19V14')],
    ['arrowup', 'Arrow mark up', 'Brushes and arrows', 1, Pa('M12 20V6M6 12L12 5L18 12')],
    ['arrowdown', 'Arrow mark down', 'Brushes and arrows', 1, Pa('M12 4V18M6 12L12 19L18 12')],
    ['rect', 'Rectangle', 'Shapes', 2, '<rect x="4" y="6" width="16" height="12" rx="1"/>'],
    ['rotrect', 'Rotated rectangle', 'Shapes', 3, Pa('M3 14L13 4L21 12L11 22Z')],
    ['circle', 'Circle', 'Shapes', 2, '<circle cx="12" cy="12" r="8"/>'],
    ['ellipse', 'Ellipse', 'Shapes', 2, '<ellipse cx="12" cy="12" rx="9" ry="6"/>'],
    ['polyline', 'Polyline', 'Shapes', 0, Pa('M3 18L9 8L14 14L21 5')],
    ['path', 'Path', 'Shapes', 0, Pa('M3 18L9 8L14 14L20 6M15 6H20V11')],
    ['triangle', 'Triangle', 'Shapes', 3, Pa('M12 4L21 19H3Z')],
    ['arc', 'Arc', 'Shapes', 3, Pa('M4 18Q12 0 20 18')],
    ['curve', 'Curve', 'Shapes', 2, Pa('M4 18Q12 2 20 8')],
    ['doublecurve', 'Double curve', 'Shapes', 2, Pa('M3 18C10 18 14 6 21 6')],
    ['text', 'Text', 'Text and notes', 1, Pa('M5 6H19M12 6V19M9 19H15')],
    ['note', 'Note', 'Text and notes', 1, Pa('M5 4H19V16H11L7 20V16H5Z')],
    ['callout', 'Callout', 'Text and notes', 2, Pa('M5 4H19V14H13L9 20V14H5Z')],
    ['comment', 'Comment', 'Text and notes', 1, Pa('M5 5H19V15H12L8 19V15H5Z') + Dt(9, 10) + Dt(12, 10) + Dt(15, 10)],
    ['pricelabel', 'Price label', 'Text and notes', 1, Pa('M3 12L8 6H21V18H8Z')],
    ['pricenote', 'Price note', 'Text and notes', 2, Pa('M3 18L11 10') + '<rect x="11" y="4" width="10" height="6" rx="1"/>'],
    ['pin', 'Pin', 'Text and notes', 1, Pa('M12 21V12') + '<circle cx="12" cy="8" r="4.5"/>'],
    ['signpost', 'Signpost', 'Text and notes', 1, Pa('M6 21V4') + Pa('M6 5H19L16 9L19 13H6')],
    ['flagnote', 'Flag note', 'Text and notes', 1, Pa('M6 21V4') + Pa('M6 4H19V12H6')],
  ];
  const TOOL = {}; TOOLS.forEach((t) => (TOOL[t[0]] = { id: t[0], name: t[1], cat: t[2], n: t[3], icon: svg(t[4]) }));
  const CTICON = {
    candles: svg(Pa('M8 4V20M16 4V20') + '<rect x="5.5" y="8" width="5" height="8" rx="1" fill="currentColor"/><rect x="13.5" y="6" width="5" height="9" rx="1"/>'),
    hollow: svg(Pa('M8 4V20M16 4V20') + '<rect x="5.5" y="8" width="5" height="8" rx="1"/><rect x="13.5" y="6" width="5" height="9" rx="1"/>'),
    ha: svg(Pa('M8 3V21M16 3V21') + '<rect x="5.5" y="9" width="5" height="9" rx="1" fill="currentColor"/><rect x="13.5" y="5" width="5" height="9" rx="1" fill="currentColor" fill-opacity=".45"/>'),
    bars: svg(Pa('M8 4V20M5 8H8M8 16H11M16 4V20M13 7H16M16 15H19')),
    hlc: svg(Pa('M8 4V20M8 16H11M16 4V20M16 15H19')),
    line: svg(Pa('M3 17L9 11L13 14L21 6')),
    step: svg(Pa('M3 17H8V11H13V14H17V6H21')),
    area: svg(Pa('M3 17L9 11L13 14L21 6') + Pa('M3 17L9 11L13 14L21 6V20H3Z', 'fill="currentColor" fill-opacity=".25" stroke="none"')),
    baseline: svg(Pa('M3 12H21', 'stroke-dasharray="2 2"') + Pa('M3 15L8 8L13 16L21 9')),
  };
  const UI = {
    brush: svg(Pa('M20 4L11.5 12.5M14 15L9 10') + Pa('M9.5 12.5c-3 0-4 2-4 4 0 1.5-1 2.5-2 3 3.5 1 8.5.5 8.5-4')),
    book: svg(Pa('M12 6.5C10 5 7 4.5 4 5V18.5C7 18 10 18.5 12 20C14 18.5 17 18 20 18.5V5C17 4.5 14 5 12 6.5Z') + Pa('M12 6.5V20')),
    chat: svg(Pa('M4 5H20V16H10L6 20V16H4Z') + Pa('M8 9.5H16M8 12.5H13')),
    cross: svg(Pa('M12 3V9M12 15V21M3 12H9M15 12H21')),
    pencil: svg(Pa('M4 20L5 15L16 4L20 8L9 19Z') + Pa('M14 6L18 10')),
    cursor: svg(Pa('M6 3L18 12L12 13L9 19Z')),
    magnet: svg(Pa('M6 4V12a6 6 0 0 0 12 0V4M6 8H10M14 8H18')),
    trash: svg(Pa('M5 7H19M10 7V4H14V7M7 7L8 20H16L17 7')),
    star: svg(Pa('M12 3.5L14.6 9L20.5 9.7L16 13.8L17.3 19.8L12 16.8L6.7 19.8L8 13.8L3.5 9.7L9.4 9Z')),
    starOn: svg(Pa('M12 3.5L14.6 9L20.5 9.7L16 13.8L17.3 19.8L12 16.8L6.7 19.8L8 13.8L3.5 9.7L9.4 9Z', 'fill="currentColor"')),
    note: svg(Pa('M5 3H15L19 7V21H5Z') + Pa('M9 12H15M9 16H13')),
    list: svg(Pa('M8 6H20M8 12H20M8 18H20') + Dt(4, 6) + Dt(4, 12) + Dt(4, 18)),
    grip: svg(Dt(9, 6) + Dt(15, 6) + Dt(9, 12) + Dt(15, 12) + Dt(9, 18) + Dt(15, 18)),
    play: svg(Pa('M7 4L19 12L7 20Z', 'fill="currentColor"')),
    pause: svg(Pa('M8 5V19M16 5V19', 'stroke-width="3"')),
    reset: svg(Pa('M4 12a8 8 0 1 0 3-6.2M4 4V8H8')),
    expand: svg(Pa('M4 9V4H9') + Pa('M15 4H20V9') + Pa('M4 15V20H9') + Pa('M20 15V20H15')),
    step: svg(Pa('M6 5L15 12L6 19Z', 'fill="currentColor"') + Pa('M18 5V19', 'stroke-width="2.4"')),
    skip: svg(Pa('M3 5L11 12L3 19Z', 'fill="currentColor"') + Pa('M11 5L19 12L11 19Z', 'fill="currentColor"') + Pa('M21 5V19', 'stroke-width="2.2"')),
    close: svg(Pa('M6 6L18 18M18 6L6 18')),
    back: svg(Pa('M15 5L8 12L15 19')),
    menu: svg(Pa('M4 7H20M4 12H20M4 17H20')),
    collapse: svg(Pa('M9 4V9H4') + Pa('M15 4V9H20') + Pa('M9 20V15H4') + Pa('M15 20V15H20')),
    lock: svg(Pa('M6 11H18V20H6Z') + Pa('M8.5 11V8a3.5 3.5 0 0 1 7 0V11')),
    unlock: svg(Pa('M6 11H18V20H6Z') + Pa('M8.5 11V8a3.5 3.5 0 0 1 6.6-1.6')),
    clone: svg(Pa('M9 9H19V19H9Z') + Pa('M15 5H5V15')),
    sliders: svg(Pa('M4 7H13M17 7H20M4 17H7M11 17H20') + Pa('M13 7a2 2 0 1 0 4 0a2 2 0 1 0 -4 0') + Pa('M7 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0')),
    text: svg(Pa('M5 7V5H19V7M12 5V19M9 19H15')),
  };
  const FIBS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618, 2.618];
  const FCOL = ['#787b86', '#f23645', '#ff9800', '#4caf50', '#089981', '#00bcd4', '#787b86', '#2962ff', '#9c27b0'];
  const TEXTY = { text: 1, note: 1, callout: 1, comment: 1, pricenote: 1, pin: 1, signpost: 1, flagnote: 1 };

  // ---- coordinate helpers ----
  function t2l(t) {
    const n = HIST.length; if (!n) return 0; const step = S.tf * 60;
    if (t >= HIST[n - 1].time) return n - 1 + (t - HIST[n - 1].time) / step;
    if (t <= HIST[0].time) return (t - HIST[0].time) / step;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (HIST[m].time <= t) lo = m; else hi = m; }
    return lo + (t - HIST[lo].time) / (HIST[hi].time - HIST[lo].time);
  }
  function l2t(l) {
    const n = HIST.length; if (!n) return 0; const step = S.tf * 60;
    if (l >= n - 1) return HIST[n - 1].time + (l - (n - 1)) * step;
    if (l <= 0) return HIST[0].time + l * step;
    const lo = Math.floor(l); return HIST[lo].time + (l - lo) * (HIST[lo + 1].time - HIST[lo].time);
  }
  // The chart only knows whole candles (anything between two gives 0), so points between them are worked out here.
  // Needed when a drawing made on a small timeframe is shown on a bigger one.
  const xl = (l) => {
    const ts = chart.timeScale(), f = Math.floor(l + 1e-6), a = ts.logicalToCoordinate(f); if (l - f < 1e-6 || a == null) return a;
    const b = ts.logicalToCoordinate(f + 1); return b == null ? a : a + (b - a) * (l - f);
  };
  const yp = (p) => series.priceToCoordinate(p);
  const proj = (pt) => { const x = xl(t2l(pt.t)), y = yp(pt.p); return (x == null || y == null) ? null : { x, y }; };
  function unproj(x, y, snap) {
    const l = chart.timeScale().coordinateToLogical(x), p = series.coordinateToPrice(y);
    if (l == null || p == null) return null;
    let o = { t: l2t(l), p: E.rp(p), l };
    const m = snap && magSnap(x, y); if (m) o = m;
    return o;
  }
  // Magnet: the open, high, low or close of the candle under x that is nearest to y, or null when nothing should snap
  // (magnet off, weak magnet and too far away, the empty space after the last candle, a lower indicator pane).
  function magSnap(x, y) {
    const mg = (P.set && P.set.magnet) || 0; if (!mg || !HIST.length || !chart) return null;
    const l = chart.timeScale().coordinateToLogical(x); if (l == null) return null;
    const i = Math.round(l), b = HIST[i]; if (!b) return null;
    try { if (y > chart.panes()[0].getHeight()) return null; } catch (e) {}
    let best = null;
    [b.open, b.high, b.low, b.close].forEach((pr) => { const py = yp(pr); if (py == null) return; const dd = Math.abs(py - y); if (!best || dd < best.d) best = { d: dd, p: pr }; });
    return best && (mg === 2 || best.d <= 22) ? { t: b.time, p: best.p, l: i } : null;
  }
  function distSeg(px, py, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
    let u = L ? ((px - a.x) * dx + (py - a.y) * dy) / L : 0; u = Math.max(0, Math.min(1, u));
    return Math.hypot(px - (a.x + u * dx), py - (a.y + u * dy));
  }
  function plotSize() {
    const w = $('#chartwrap').clientWidth, h = $('#chartwrap').clientHeight; let pw = w - 56, ph = h - 26;
    try { pw = w - chart.priceScale('right').width(); } catch (e) {}
    try { ph = h - chart.timeScale().height(); } catch (e) {}
    return { w, h, pw, ph };
  }
  const sgn = (v) => (v >= 0 ? '+' : '');
  const f2 = (v) => v.toFixed(2);
  const pctOf = (a, b) => (a ? (b - a) / a * 100 : 0);
  function fdur(sec) {
    sec = Math.abs(sec); const d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60);
    return ((d ? d + 'd ' : '') + (h ? h + 'h ' : '') + (m || !(d || h) ? m + 'm' : '')).trim();
  }

  // ---- paint helpers ----
  function rrect(c, x, y, w, h, r) { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
  function tag(c, txt, x, y, bg, fg, al) {
    c.font = '600 11px sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
    const w = c.measureText(txt).width + 10, h = 18, x0 = al === 'r' ? x - w : al === 'c' ? x - w / 2 : x;
    c.fillStyle = bg; rrect(c, x0, y - h / 2, w, h, 4); c.fill();
    c.fillStyle = fg || '#fff'; c.fillText(txt, x0 + 5, y);
  }
  function arrowHead(c, a, b, s) {
    const an = Math.atan2(b.y - a.y, b.x - a.x); s = s || 10;
    c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(b.x - s * Math.cos(an - 0.45), b.y - s * Math.sin(an - 0.45)); c.lineTo(b.x - s * Math.cos(an + 0.45), b.y - s * Math.sin(an + 0.45)); c.closePath(); c.fill();
  }
  function mkEnv(c, pw, ph, d) {
    const col = d.color || DCOL, e = { c, pw, ph, col, post: [], xl, yp };
    e.L = (a, b) => { c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); };
    e.far = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, k = 1e5 / (Math.hypot(dx, dy) || 1); return { x: a.x + dx * k, y: a.y + dy * k }; };
    e.ray = (a, b) => e.L(a, e.far(a, b));
    e.path = (Q, close) => { c.beginPath(); Q.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); if (close) c.closePath(); };
    e.fillPoly = (Q, a) => { e.path(Q, true); c.globalAlpha = a || 0.12; c.fill(); c.globalAlpha = 1; };
    e.poly = (Q, close) => { e.path(Q, close); c.stroke(); };
    e.tag = (txt, x, y, bg, fg, al) => tag(c, txt, x, y, bg || col, fg, al);
    e.base = []; e.dash = (a) => c.setLineDash(a || e.base);
    e.mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    return e;
  }

  // ---- long / short position (TradingView's tool: same inputs, numbers and compact mode) ----
  // Settings live in d.o; anything missing falls back to POSD, so older drawings keep working.
  // acct, risk, lev, lot: null = follow the account, the plan and the market.
  const POSD = { acct: null, rm: '%', risk: null, lev: null, lot: null, qp: null, lc: '#9aa4b2', lw: 1, tc: '#26a69a', sc: '#ef5350', xc: '#ffffff', fs: 11, pl: true, cmp: false, show: true, tfs: null };
  const posO = (d) => Object.assign({}, POSD, d.o || {});
  const posC = new WeakMap(); // worked-out numbers per drawing; kept out of the saved data
  let axTags = [];            // price tags to draw on the axis this frame
  function posStats(d) {
    const o = posO(d), key = JSON.stringify([d.pts, d.o, S.cur, S.balance, P.plan.risk.pct, E.LEV]), was = posC.get(d);
    if (was && was.key === key) return was.v;
    const long = d.type === 'longpos', dir = long ? 1 : -1, en = d.pts[0].p, tp = d.pts[1].p, sl = d.pts[2].p, dist = Math.abs(en - sl);
    const acct = o.acct || S.balance, lot = o.lot || E.LOT || 100, lev = o.lev || E.LEV, risk = o.rm === '$' && o.risk ? o.risk : acct * (o.risk && o.rm === '%' ? o.risk : P.plan.risk.pct) / 100;
    const raw = dist > 0 && en > 0 ? Math.min(risk / (dist * lot), acct * lev / (en * lot)) : 0, qd = o.qp != null ? o.qp : lotDec(raw), k = Math.pow(10, qd);
    const qty = Math.floor(raw * k + 1e-9) / k, units = qty * lot;
    // Entered once price touches the entry inside the box; ends at the target, the stop or the right edge.
    let status = 'wait', px = null, t0 = null, t1 = null;
    const a = Math.min(d.pts[0].t, d.pts[1].t) / 60, i0 = Math.max(0, E.find(Math.ceil(a) - 1) + 1), edge = E.find(Math.floor(Math.max(d.pts[0].t, d.pts[1].t) / 60)), i1 = Math.min(S.cur, edge);
    for (let i = i0; i <= i1; i++) {
      const b = E.bar(i);
      if (status === 'wait') { if (b.l <= en && b.h >= en) { status = 'open'; t0 = b.t * 60; } continue; }
      if (long ? b.l <= sl : b.h >= sl) { status = 'stop'; px = sl; t1 = b.t * 60; break; }
      if (long ? b.h >= tp : b.l <= tp) { status = 'target'; px = tp; t1 = b.t * 60; break; }
    }
    if (status === 'open') { px = E.close(i1); t1 = E.t(i1) * 60; if (S.cur > edge) status = 'closed'; }
    const v = { long, en, tp, sl, qty, qd, units, acct, risk: units * dist, reward: units * Math.abs(tp - en), rr: dist > 0 ? Math.abs(tp - en) / dist : 0, status, t0, t1, px, pnl: px == null ? null : units * (px - en) * dir };
    posC.set(d, { key, v }); return v;
  }
  // Grab points like TradingView: entry, target and stop on the left edge, width in the middle of the right edge.
  const handlePts = (d) => (isPos(d) ? [d.pts[0], { t: d.pts[0].t, p: d.pts[1].p }, { t: d.pts[0].t, p: d.pts[2].p }, { t: d.pts[1].t, p: d.pts[0].p }] : d.pts);
  function dragPos(d, h, u) {
    const s = d.type === 'longpos' ? 1 : -1, tick = 1 / E.SC, [en, tp, sl] = d.pts, keep = (p, lo) => E.rp(s > 0 === lo ? Math.max(p, en.p + (s > 0 ? tick : -tick) * (lo ? 1 : -1)) : Math.min(p, en.p + (s > 0 ? tick : -tick) * (lo ? 1 : -1)));
    if (h === 1) tp.p = keep(u.p, true);
    else if (h === 2) sl.p = keep(u.p, false);
    else if (h === 3) { if (Math.abs(t2l(u.t) - t2l(en.t)) >= 1) tp.t = sl.t = u.t; }
    else { const lo = Math.min(tp.p, sl.p) + tick, hi = Math.max(tp.p, sl.p) - tick; en.p = E.rp(Math.max(lo, Math.min(hi, u.p))); if (Math.abs(t2l(u.t) - t2l(tp.t)) >= 1) en.t = u.t; }
  }

  // ---- shape renderers: (ctx, projected points, drawing, env) ----
  const RD = {};
  RD.trend = (c, Q, d, e) => e.L(Q[0], Q[1]);
  RD.ray = (c, Q, d, e) => e.ray(Q[0], Q[1]);
  RD.extended = (c, Q, d, e) => { e.ray(Q[0], Q[1]); e.ray(Q[1], Q[0]); };
  RD.info = (c, Q, d, e) => {
    e.L(Q[0], Q[1]); const a = d.pts[0], b = d.pts[1], dp = b.p - a.p, bars = Math.round(t2l(b.t) - t2l(a.t)), ang = Math.round(Math.atan2(-(Q[1].y - Q[0].y), Q[1].x - Q[0].x) * 180 / Math.PI);
    e.tag(sgn(dp) + f2(dp) + ' (' + sgn(dp) + f2(pctOf(a.p, b.p)) + '%)  ' + bars + ' bars  ' + fdur(b.t - a.t) + '  ' + ang + '\u00b0', Q[1].x + 8, Q[1].y - 14, '#363c4e');
  };
  RD.angle = (c, Q, d, e) => {
    e.L(Q[0], Q[1]); e.dash([4, 4]); e.L(Q[0], { x: Q[1].x, y: Q[0].y }); e.dash();
    const an = Math.atan2(Q[1].y - Q[0].y, Q[1].x - Q[0].x), deg = Math.round(-an * 180 / Math.PI);
    c.beginPath(); c.arc(Q[0].x, Q[0].y, 26, 0, an, an < 0); c.stroke();
    e.tag(deg + '\u00b0', Q[0].x + 34, Q[0].y + (an < 0 ? -10 : 10), '#363c4e');
  };
  RD.hline = (c, Q, d, e) => {
    e.L({ x: 0, y: Q[0].y }, { x: e.pw, y: Q[0].y });
    e.post.push(() => tag(c, d.pts[0].p.toFixed(E.DEC), e.pw + 1, Q[0].y, d.color || DCOL, '#10141a', 'l'));
  };
  RD.hray = (c, Q, d, e) => { e.L({ x: Q[0].x, y: Q[0].y }, { x: e.pw, y: Q[0].y }); };
  RD.vline = (c, Q, d, e) => e.L({ x: Q[0].x, y: 0 }, { x: Q[0].x, y: e.ph });
  RD.cross = (c, Q, d, e) => { e.L({ x: 0, y: Q[0].y }, { x: e.pw, y: Q[0].y }); e.L({ x: Q[0].x, y: 0 }, { x: Q[0].x, y: e.ph }); };
  RD.channel = (c, Q, d, e) => {
    const k = (Q[1].y - Q[0].y) / ((Q[1].x - Q[0].x) || 1), off = Q[2].y - (Q[0].y + (Q[2].x - Q[0].x) * k);
    const A = { x: Q[0].x, y: Q[0].y + off }, B = { x: Q[1].x, y: Q[1].y + off };
    e.fillPoly([Q[0], Q[1], B, A], 0.08); e.L(Q[0], Q[1]); e.L(A, B); e.dash([4, 4]); e.L(e.mid(Q[0], A), e.mid(Q[1], B)); e.dash();
  };
  RD.regression = (c, Q, d, e) => {
    let i0 = Math.round(Math.min(t2l(d.pts[0].t), t2l(d.pts[1].t))), i1 = Math.round(Math.max(t2l(d.pts[0].t), t2l(d.pts[1].t)));
    i0 = Math.max(0, i0); i1 = Math.min(HIST.length - 1, i1); if (i1 - i0 < 2) { e.L(Q[0], Q[1]); return; }
    const n = i1 - i0 + 1; let sx = 0, sy = 0, sxy = 0, sxx = 0;
    for (let i = i0; i <= i1; i++) { const x = i - i0, y = HIST[i].close; sx += x; sy += y; sxy += x * y; sxx += x * x; }
    const m = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), b0 = (sy - m * sx) / n; let ss = 0;
    for (let i = i0; i <= i1; i++) { const r = HIST[i].close - (b0 + m * (i - i0)); ss += r * r; }
    const sd = Math.sqrt(ss / n), X0 = xl(i0), X1 = xl(i1), pr = (i, k) => yp(b0 + m * (i - i0) + k * sd);
    const lines = [[0, d.color || DCOL, []], [2, '#4f8cff', []], [-2, '#4f8cff', []], [1, '#4f8cff', [3, 4]], [-1, '#4f8cff', [3, 4]]];
    e.fillPoly([{ x: X0, y: pr(i0, 2) }, { x: X1, y: pr(i1, 2) }, { x: X1, y: pr(i1, -2) }, { x: X0, y: pr(i0, -2) }], 0.07);
    lines.forEach((ln) => { c.strokeStyle = ln[1]; e.dash(ln[2]); e.L({ x: X0, y: pr(i0, ln[0]) }, { x: X1, y: pr(i1, ln[0]) }); }); e.dash();
  };
  RD.flat = (c, Q, d, e) => { e.L(Q[0], Q[1]); e.L({ x: Q[0].x, y: Q[2].y }, { x: Q[1].x, y: Q[2].y }); e.fillPoly([Q[0], Q[1], { x: Q[1].x, y: Q[2].y }, { x: Q[0].x, y: Q[2].y }], 0.08); };
  RD.disjoint = (c, Q, d, e) => { e.L(Q[0], Q[1]); e.L(Q[2], Q[3]); e.fillPoly([Q[0], Q[1], Q[3], Q[2]], 0.08); };
  function pf(kind) {
    return (c, Q, d, e) => {
      let O = Q[0];
      if (kind === 'schiff') O = { x: Q[0].x, y: (Q[0].y + Q[1].y) / 2 };
      if (kind === 'mschiff') O = e.mid(Q[0], Q[1]);
      const M = e.mid(Q[1], Q[2]), v = { x: M.x - O.x, y: M.y - O.y }, k = 1e5 / (Math.hypot(v.x, v.y) || 1);
      const fr = (p) => ({ x: p.x + v.x * k, y: p.y + v.y * k });
      e.fillPoly([Q[1], fr(Q[1]), fr(Q[2]), Q[2]], 0.06);
      e.L(O, fr(O)); e.L(Q[1], fr(Q[1])); e.L(Q[2], fr(Q[2]));
      if (kind === 'inside') { const a = e.mid(Q[1], M), b = e.mid(Q[2], M); c.globalAlpha = 0.6; e.L(a, fr(a)); e.L(b, fr(b)); c.globalAlpha = 1; }
      e.dash([4, 4]); e.L(Q[1], Q[2]); if (kind !== 'pitchfork' && kind !== 'inside') e.L(Q[0], O); e.dash();
    };
  }
  RD.pitchfork = pf('pitchfork'); RD.schiff = pf('schiff'); RD.mschiff = pf('mschiff'); RD.inside = pf('inside');
  RD.pitchfan = (c, Q, d, e) => { [0, 0.382, 0.5, 0.618, 1].forEach((f) => e.ray(Q[0], { x: Q[1].x + (Q[2].x - Q[1].x) * f, y: Q[1].y + (Q[2].y - Q[1].y) * f })); e.dash([4, 4]); e.L(Q[1], Q[2]); e.dash(); };
  function fibLines(e, levels, priceOf, x0, x1, label) {
    const c = e.c; let py = null, pc = null;
    levels.forEach((L, i) => {
      const y = yp(priceOf(L)); if (y == null) return; const col = FCOL[i % FCOL.length];
      if (py != null) { c.globalAlpha = 0.07; c.fillStyle = pc; c.fillRect(x0, Math.min(y, py), x1 - x0, Math.abs(y - py)); c.globalAlpha = 1; }
      c.strokeStyle = col; e.L({ x: x0, y }, { x: x1, y });
      c.fillStyle = col; c.font = '11px sans-serif'; c.textBaseline = 'bottom'; c.textAlign = 'left'; c.fillText(label(L, priceOf(L)), x0 + 4, y - 2);
      py = y; pc = col;
    });
  }
  RD.fib = (c, Q, d, e) => {
    const x0 = Math.min(Q[0].x, Q[1].x), x1 = Math.max(Q[0].x, Q[1].x) + (Math.abs(Q[1].x - Q[0].x) < 40 ? 60 : 0), a = d.pts[0].p, b = d.pts[1].p;
    fibLines(e, FIBS, (L) => b + (a - b) * L, x0, x1, (L, p) => L + ' (' + p.toFixed(E.DEC) + ')');
    c.strokeStyle = '#787b86'; e.dash([4, 4]); c.globalAlpha = 0.6; e.L(Q[0], Q[1]); c.globalAlpha = 1; e.dash();
  };
  RD.fibext = (c, Q, d, e) => {
    const lv = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.618, 2, 2.618], mv = d.pts[1].p - d.pts[0].p, base = d.pts[2].p;
    fibLines(e, lv, (L) => base + mv * L, Math.min(Q[1].x, Q[2].x), Math.max(Q[2].x + 120, Q[1].x + 120), (L, p) => L + ' (' + p.toFixed(E.DEC) + ')');
    c.strokeStyle = '#787b86'; e.dash([4, 4]); e.poly(Q.slice(0, 3)); e.dash();
  };
  RD.fibchan = (c, Q, d, e) => {
    const k = (Q[1].y - Q[0].y) / ((Q[1].x - Q[0].x) || 1), off = Q[2].y - (Q[0].y + (Q[2].x - Q[0].x) * k);
    [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618].forEach((L, i) => { c.strokeStyle = FCOL[i % FCOL.length]; e.L({ x: Q[0].x, y: Q[0].y + off * L }, { x: Q[1].x, y: Q[1].y + off * L }); });
  };
  const FSEQ = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
  RD.fibtz = (c, Q, d, e) => {
    const l0 = t2l(d.pts[0].t), dl = t2l(d.pts[1].t) - l0 || 1;
    FSEQ.forEach((f, i) => { const x = xl(l0 + dl * f); if (x == null) return; c.strokeStyle = FCOL[i % FCOL.length]; e.L({ x, y: 0 }, { x, y: e.ph }); c.fillStyle = c.strokeStyle; c.font = '11px sans-serif'; c.textBaseline = 'top'; c.fillText(String(f), x + 3, 4); });
  };
  RD.fibtime = (c, Q, d, e) => {
    const l2 = t2l(d.pts[2].t), u = (t2l(d.pts[1].t) - t2l(d.pts[0].t)) || 1;
    [0, 0.382, 0.5, 0.618, 1, 1.382, 1.618, 2, 2.618].forEach((f, i) => { const x = xl(l2 + u * f); if (x == null) return; c.strokeStyle = FCOL[i % FCOL.length]; e.L({ x, y: 0 }, { x, y: e.ph }); c.fillStyle = c.strokeStyle; c.font = '11px sans-serif'; c.textBaseline = 'top'; c.fillText(String(f), x + 3, 4); });
    c.strokeStyle = '#787b86'; e.dash([4, 4]); e.poly(Q.slice(0, 3)); e.dash();
  };
  RD.fibfan = (c, Q, d, e) => {
    [0.25, 0.382, 0.5, 0.618, 0.75, 1].forEach((L, i) => {
      c.strokeStyle = FCOL[(i + 1) % FCOL.length];
      e.ray(Q[0], { x: Q[1].x, y: Q[0].y + (Q[1].y - Q[0].y) * L }); e.ray(Q[0], { x: Q[0].x + (Q[1].x - Q[0].x) * L, y: Q[1].y });
    });
  };
  RD.fibcirc = (c, Q, d, e) => {
    const m = e.mid(Q[0], Q[1]), R = Math.hypot(Q[1].x - Q[0].x, Q[1].y - Q[0].y) / 2;
    [0.236, 0.382, 0.5, 0.618, 0.786, 1].forEach((L, i) => { c.strokeStyle = FCOL[(i + 1) % FCOL.length]; c.beginPath(); c.arc(m.x, m.y, R * L, 0, 6.2832); c.stroke(); });
  };
  RD.fibspiral = (c, Q, d, e) => {
    const R = Math.hypot(Q[1].x - Q[0].x, Q[1].y - Q[0].y), phi = 1.618034, TH = 3 * Math.PI, a = R / Math.pow(phi, TH / (Math.PI / 2)), base = Math.atan2(Q[1].y - Q[0].y, Q[1].x - Q[0].x), pts = [];
    for (let th = 0; th <= TH; th += 0.1) { const r = a * Math.pow(phi, th / (Math.PI / 2)), an = base + th - TH; pts.push({ x: Q[0].x + r * Math.cos(an), y: Q[0].y + r * Math.sin(an) }); }
    e.poly(pts); e.dash([3, 4]); e.L(Q[0], Q[1]); e.dash();
  };
  RD.fibarc = (c, Q, d, e) => {
    const R = Math.hypot(Q[1].x - Q[0].x, Q[1].y - Q[0].y), an = Math.atan2(Q[0].y - Q[1].y, Q[0].x - Q[1].x);
    [0.382, 0.5, 0.618, 1, 1.618].forEach((L, i) => { c.strokeStyle = FCOL[(i + 1) % FCOL.length]; c.beginPath(); c.arc(Q[1].x, Q[1].y, R * L, an - Math.PI / 2, an + Math.PI / 2); c.stroke(); });
    c.strokeStyle = '#787b86'; e.dash([4, 4]); e.L(Q[0], Q[1]); e.dash();
  };
  RD.fibwedge = (c, Q, d, e) => {
    const R = Math.hypot(Q[1].x - Q[0].x, Q[1].y - Q[0].y), a1 = Math.atan2(Q[1].y - Q[0].y, Q[1].x - Q[0].x), a2 = Math.atan2(Q[2].y - Q[0].y, Q[2].x - Q[0].x);
    e.ray(Q[0], Q[1]); e.ray(Q[0], Q[2]);
    let dl = a2 - a1; while (dl > Math.PI) dl -= 2 * Math.PI; while (dl < -Math.PI) dl += 2 * Math.PI;
    [0.236, 0.382, 0.5, 0.618, 0.786, 1].forEach((L, i) => { c.strokeStyle = FCOL[(i + 1) % FCOL.length]; c.beginPath(); c.arc(Q[0].x, Q[0].y, R * L, a1, a1 + dl, dl < 0); c.stroke(); });
  };
  RD.gannbox = (c, Q, d, e, n) => {
    const x0 = Math.min(Q[0].x, Q[1].x), x1 = Math.max(Q[0].x, Q[1].x), y0 = Math.min(Q[0].y, Q[1].y), y1 = Math.max(Q[0].y, Q[1].y);
    c.globalAlpha = 0.06; c.fillRect(x0, y0, x1 - x0, y1 - y0); c.globalAlpha = 1; c.strokeRect(x0, y0, x1 - x0, y1 - y0);
    const fr = n ? Array.from({ length: n - 1 }, (_, i) => (i + 1) / n) : [0.25, 0.382, 0.5, 0.618, 0.75];
    c.globalAlpha = 0.55; fr.forEach((f) => { e.L({ x: x0 + (x1 - x0) * f, y: y0 }, { x: x0 + (x1 - x0) * f, y: y1 }); e.L({ x: x0, y: y0 + (y1 - y0) * f }, { x: x1, y: y0 + (y1 - y0) * f }); });
    c.globalAlpha = 1; e.L({ x: x0, y: y0 }, { x: x1, y: y1 }); e.L({ x: x0, y: y1 }, { x: x1, y: y0 });
  };
  RD.gannsq = (c, Q, d, e) => RD.gannbox(c, Q, d, e, 8);
  RD.gannsqf = (c, Q, d, e) => {
    const s = Math.max(Math.abs(Q[1].x - Q[0].x), Math.abs(Q[1].y - Q[0].y)), sx = Q[1].x >= Q[0].x ? 1 : -1, sy = Q[1].y >= Q[0].y ? 1 : -1;
    RD.gannbox(c, [Q[0], { x: Q[0].x + sx * s, y: Q[0].y + sy * s }], d, e, 8);
  };
  RD.gannfan = (c, Q, d, e) => {
    const dx = Q[1].x - Q[0].x || 1, s = (Q[1].y - Q[0].y) / dx, dir = dx >= 0 ? 1 : -1;
    [[1 / 8, '1x8'], [1 / 4, '1x4'], [1 / 3, '1x3'], [1 / 2, '1x2'], [1, '1x1'], [2, '2x1'], [3, '3x1'], [4, '4x1'], [8, '8x1']].forEach((m, i) => {
      c.strokeStyle = m[0] === 1 ? (d.color || DCOL) : FCOL[(i % 8)]; const X = 4000 * dir;
      e.L(Q[0], { x: Q[0].x + X, y: Q[0].y + s * m[0] * X });
      const lx = Q[0].x + dir * 90; c.fillStyle = c.strokeStyle; c.font = '10px sans-serif'; c.textBaseline = 'bottom'; c.fillText(m[1], lx, Q[0].y + s * m[0] * dir * 90 - 2);
    });
  };
  function labelPts(c, Q, labels, col) {
    c.font = '700 11px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    Q.forEach((q, i) => {
      if (!labels[i]) return; const up = (!Q[i - 1] || Q[i - 1].y > q.y) && (!Q[i + 1] || Q[i + 1].y > q.y);
      const y = q.y + (up ? -12 : 12); c.fillStyle = col; c.fillText(labels[i], q.x, y);
    });
    c.textAlign = 'left';
  }
  const ratio = (a, b, c2, d2) => { const den = Math.abs(a - b); return den ? (Math.abs(c2 - d2) / den).toFixed(3) : '-'; };
  function harmonic(cypher) {
    return (c, Q, d, e) => {
      const p = d.pts.map((q) => q.p); e.fillPoly([Q[0], Q[1], Q[2]], 0.1); e.fillPoly([Q[2], Q[3], Q[4]], 0.1);
      e.poly(Q); e.dash([4, 4]); e.L(Q[0], Q[2]); e.L(Q[1], Q[3]); e.L(Q[2], Q[4]); e.L(Q[0], Q[4]); e.dash();
      labelPts(c, Q, ['X', 'A', 'B', 'C', 'D'], d.color || DCOL);
      e.tag(ratio(p[0], p[1], p[2], p[1]), (Q[1].x + Q[2].x) / 2, (Q[1].y + Q[2].y) / 2, '#363c4e', '#fff', 'c');
      e.tag(ratio(p[1], p[2], p[3], p[2]), (Q[2].x + Q[3].x) / 2, (Q[2].y + Q[3].y) / 2, '#363c4e', '#fff', 'c');
      e.tag(ratio(p[2], p[3], p[4], p[3]), (Q[3].x + Q[4].x) / 2, (Q[3].y + Q[4].y) / 2, '#363c4e', '#fff', 'c');
      e.tag(ratio(p[0], p[1], p[4], p[1]), Q[4].x + 6, Q[4].y, '#363c4e');
    };
  }
  RD.xabcd = harmonic(false); RD.cypher = harmonic(true);
  RD.abcd = (c, Q, d, e) => {
    const p = d.pts.map((q) => q.p); e.poly(Q); e.dash([4, 4]); e.L(Q[0], Q[2]); e.L(Q[1], Q[3]); e.dash(); labelPts(c, Q, ['A', 'B', 'C', 'D'], d.color || DCOL);
    e.tag(ratio(p[0], p[1], p[2], p[1]), (Q[1].x + Q[2].x) / 2, (Q[1].y + Q[2].y) / 2, '#363c4e', '#fff', 'c');
    e.tag(ratio(p[1], p[2], p[3], p[2]), (Q[2].x + Q[3].x) / 2, (Q[2].y + Q[3].y) / 2, '#363c4e', '#fff', 'c');
  };
  RD.hs = (c, Q, d, e) => {
    e.fillPoly([Q[2], Q[3], Q[4]], 0.1); e.poly(Q);
    const k = (Q[4].y - Q[2].y) / ((Q[4].x - Q[2].x) || 1), yat = (x) => Q[2].y + k * (x - Q[2].x);
    c.setLineDash([5, 4]); e.L({ x: Q[0].x, y: yat(Q[0].x) }, { x: Q[6].x, y: yat(Q[6].x) }); e.dash();
    labelPts(c, Q, ['', 'Left shoulder', '', 'Head', '', 'Right shoulder', ''], d.color || DCOL);
  };
  RD.trianglep = (c, Q, d, e) => { e.fillPoly([Q[0], Q[2], Q[3], Q[1]], 0.08); e.L(Q[0], Q[2]); e.L(Q[1], Q[3]); e.dash([4, 4]); e.L(Q[0], Q[1]); e.L(Q[2], Q[3]); e.dash(); };
  RD.threedrives = (c, Q, d, e) => { e.poly(Q); labelPts(c, Q, ['', '1', 'A', '2', 'B', '3', 'C'], d.color || DCOL); };
  const wave = (labels) => (c, Q, d, e) => { e.poly(Q); labelPts(c, Q, labels, d.color || DCOL); };
  RD.impulse = wave(['', '1', '2', '3', '4', '5']); RD.correction = wave(['', 'A', 'B', 'C']); RD.trianglewave = wave(['', 'A', 'B', 'C', 'D', 'E']);
  RD.doublecombo = wave(['', 'W', 'X', 'Y']); RD.triplecombo = wave(['', 'W', 'X', 'Y', 'X', 'Z']);
  RD.cyclic = (c, Q, d, e) => {
    const per = Q[1].x - Q[0].x; if (Math.abs(per) < 4) return;
    for (let k = -80; k <= 80; k++) { const x = Q[0].x + per * k; if (x < -2 || x > e.pw + 2) continue; e.L({ x, y: 0 }, { x, y: e.ph }); }
  };
  RD.timecycles = (c, Q, d, e) => {
    const per = Math.abs(Q[1].x - Q[0].x); if (per < 6) return; const ry = Math.max(20, Math.abs(Q[1].y - Q[0].y));
    for (let k = -40; k <= 40; k++) { const x0 = Q[0].x + per * k; if (x0 > e.pw + per || x0 + per < 0) continue; c.beginPath(); c.ellipse(x0 + per / 2, Q[0].y, per / 2, ry, 0, Math.PI, 2 * Math.PI); c.stroke(); }
  };
  RD.sine = (c, Q, d, e) => {
    const dx = Q[1].x - Q[0].x; if (Math.abs(dx) < 4) return; c.beginPath();
    for (let x = 0; x <= e.pw; x += 3) { const y = Q[0].y + (Q[1].y - Q[0].y) * Math.sin((x - Q[0].x) / dx * Math.PI / 2); if (x) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke();
  };
  function posDraw(c, Q, d, e) {
    const o = posO(d), st = posStats(d), x0 = Math.min(Q[0].x, Q[1].x), x1 = Math.max(Q[0].x, Q[1].x), w = x1 - x0, y = Q[0].y, yt = Q[1].y, ys = Q[2].y;
    const box = (col, a, xa, ya, xb, yb) => { c.globalAlpha = a; c.fillStyle = col; c.fillRect(Math.min(xa, xb), Math.min(ya, yb), Math.abs(xb - xa), Math.abs(yb - ya)); c.globalAlpha = 1; };
    e.dash([]);
    box(o.tc, 0.2, x0, y, x1, yt); box(o.sc, 0.2, x0, y, x1, ys);
    if (e.hit) return; // the whole box can be grabbed; labels are not part of it
    // how far the trade got: a stronger patch from the entry candle to where price is (or where it ended)
    if (st.t0 != null) {
      const xa = Math.max(x0, xl(t2l(st.t0))), xb = Math.min(x1, xl(t2l(st.t1))), yb = yp(st.px);
      if (yb != null && xb >= xa) { box(st.pnl >= 0 ? o.tc : o.sc, 0.22, xa, y, xb, yb); c.strokeStyle = o.lc; c.lineWidth = 1; e.dash([4, 4]); e.L({ x: xa, y }, { x: xb, y: yb }); e.dash([]); }
    }
    c.lineWidth = o.lw; [[yt, o.tc], [ys, o.sc], [y, o.lc]].forEach(([yy, col]) => { c.strokeStyle = col; e.L({ x: x0, y: yy }, { x: x1, y: yy }); });
    if (o.pl) axTags.push([st.tp, o.tc, '#fff'], [st.sl, o.sc, '#fff'], [st.en, '#5b616c', '#fff']);
    if (!o.show && !e.sel && !(mx != null && mx >= x0 && mx <= x1 && my >= Math.min(yt, ys) && my <= Math.max(yt, ys))) return;
    const D = E.DEC, off = (p) => Math.abs(p - st.en), pc = (p) => Math.abs(pctOf(st.en, p)).toFixed(2) + '%', tk = (p) => Math.round(off(p) * E.SC), q = st.qty.toFixed(st.qd), sg = (v) => (v > 0 ? '+' : '') + fmt(v);
    const line = (n, p, amt) => (o.cmp ? off(p).toFixed(D) + ' (' + pc(p) + ') ' + fmt(amt) : n + ': ' + off(p).toFixed(D) + ' (' + pc(p) + ') ' + tk(p) + ', Amount: ' + fmt(amt));
    const pl = st.pnl == null ? null : sg(st.pnl), nt = String(d.note || '').replace(/\s+/g, ' '), done = st.status === 'open' ? 'Open P&L: ' : 'Closed P&L: ';
    const mid = o.cmp ? [(pl == null ? '--' : pl) + ' ~ ' + q, st.rr.toFixed(2)] : [(pl == null ? 'Not filled yet' : done + pl) + ', Qty: ' + q + ' lots', 'Risk/Reward Ratio: ' + st.rr.toFixed(2)];
    const cx = x0 + w / 2, up = yt < ys, half = (o.fs + 8) / 2 + 4;
    posTag(c, [line('Target', st.tp, st.acct + st.reward)], cx, yt + (up ? -half : half), o.tc, o, e.pw);
    posTag(c, [line('Stop', st.sl, st.acct - st.risk)], cx, ys + (up ? half : -half), o.sc, o, e.pw);
    if (nt) posTag(c, ['Note: ' + (nt.length > 44 ? nt.slice(0, 42) + '...' : nt)], cx, Math.max(yt, ys) + half * 3, '#434956', o, e.pw);
    posTag(c, mid, cx, y, st.pnl == null || Math.abs(st.pnl) < 0.005 ? '#434956' : st.pnl > 0 ? o.tc : o.sc, o, e.pw);
  }
  // Centred label. Slides sideways to stay readable near the chart's edges while its box is still in view.
  function posTag(c, lines, x, y, bg, o, pw) {
    c.font = '500 ' + o.fs + 'px -apple-system,Segoe UI,Roboto,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const lh = o.fs + 4, w = Math.max(...lines.map((l) => c.measureText(l).width)) + 14, h = lines.length * lh + 4;
    if (x > 0 && x < pw && w < pw) x = Math.max(w / 2 + 2, Math.min(pw - w / 2 - 2, x));
    c.fillStyle = bg; rrect(c, x - w / 2, y - h / 2, w, h, 4); c.fill(); c.fillStyle = o.xc;
    lines.forEach((l, i) => c.fillText(l, x, y + (i - (lines.length - 1) / 2) * lh + 0.5));
  }
  RD.longpos = posDraw; RD.shortpos = posDraw;
  RD.forecast = (c, Q, d, e) => {
    e.dash([5, 4]); e.L(Q[0], Q[1]); e.dash(); c.fillStyle = d.color || DCOL; arrowHead(c, Q[0], Q[1], 9);
    const dp = d.pts[1].p - d.pts[0].p; e.tag(sgn(dp) + f2(dp) + ' (' + sgn(dp) + f2(pctOf(d.pts[0].p, d.pts[1].p)) + '%)  ' + Math.round(t2l(d.pts[1].t) - t2l(d.pts[0].t)) + ' bars', Q[1].x + 8, Q[1].y, '#363c4e');
  };
  RD.barspattern = (c, Q, d, e) => {
    let i0 = Math.round(Math.min(t2l(d.pts[0].t), t2l(d.pts[1].t))), i1 = Math.round(Math.max(t2l(d.pts[0].t), t2l(d.pts[1].t)));
    i0 = Math.max(0, i0); i1 = Math.min(HIST.length - 1, i1); if (i1 < i0) return;
    const x0 = xl(i0), x1 = xl(i1); c.globalAlpha = 0.12; c.fillRect(x0 - 3, 0, x1 - x0 + 6, e.ph); c.globalAlpha = 1;
    const l2 = t2l(d.pts[2].t), off = d.pts[2].p - HIST[i0].close, bw = Math.max(2, ((xl(1) - xl(0)) || 8) * 0.6);
    for (let i = i0; i <= i1; i++) {
      const b = HIST[i], x = xl(l2 + (i - i0)), yo = yp(b.open + off), yc = yp(b.close + off), yh = yp(b.high + off), yl = yp(b.low + off); if (x == null || yo == null) continue;
      const col = b.close >= b.open ? '#26a69a' : '#ef5350'; c.strokeStyle = col; c.fillStyle = col; c.globalAlpha = 0.75;
      e.L({ x, y: yh }, { x, y: yl }); c.fillRect(x - bw / 2, Math.min(yo, yc), bw, Math.max(1, Math.abs(yc - yo))); c.globalAlpha = 1;
    }
  };
  RD.projection = (c, Q, d, e) => { const v = { x: Q[1].x - Q[0].x, y: Q[1].y - Q[0].y }, E2 = { x: Q[2].x + v.x, y: Q[2].y + v.y }; e.L(Q[0], Q[1]); e.dash([5, 4]); e.L(Q[2], E2); e.dash(); e.fillPoly([Q[0], Q[1], E2, Q[2]], 0.06); };
  RD.avwap = (c, Q, d, e) => {
    const i0 = Math.max(0, Math.ceil(t2l(d.pts[0].t))); let pv = 0, vv = 0; const pts = [];
    for (let i = i0; i < HIST.length; i++) { const b = HIST[i], v = b.volume || 1; pv += (b.high + b.low + b.close) / 3 * v; vv += v; const x = xl(i), y = yp(pv / vv); if (x != null && y != null) pts.push({ x, y }); }
    if (pts.length > 1) e.poly(pts); c.fillStyle = d.color || DCOL; c.beginPath(); c.arc(Q[0].x, Q[0].y, 4, 0, 6.3); c.fill();
  };
  function volProf(e, i0, i1, x0, maxW, d) {
    const c = e.c; i0 = Math.max(0, i0); i1 = Math.min(HIST.length - 1, i1); if (i1 < i0) return;
    let lo = 1e9, hi = -1e9; for (let i = i0; i <= i1; i++) { lo = Math.min(lo, HIST[i].low); hi = Math.max(hi, HIST[i].high); }
    const rows = 30, step = (hi - lo) / rows || 1, up = new Array(rows).fill(0), dn = new Array(rows).fill(0);
    for (let i = i0; i <= i1; i++) { const b = HIST[i], r = Math.max(0, Math.min(rows - 1, Math.floor(((b.high + b.low + b.close) / 3 - lo) / step))); (b.close >= b.open ? up : dn)[r] += b.volume || 1; }
    let mx = 0, poc = 0; for (let r = 0; r < rows; r++) if (up[r] + dn[r] > mx) { mx = up[r] + dn[r]; poc = r; }
    for (let r = 0; r < rows; r++) {
      const ya = yp(lo + (r + 1) * step), yb = yp(lo + r * step); if (ya == null || yb == null) continue; const h = Math.max(1, yb - ya - 1), wu = up[r] / mx * maxW, wd = dn[r] / mx * maxW;
      c.globalAlpha = r === poc ? 0.75 : 0.4; c.fillStyle = '#4f8cff'; c.fillRect(x0, ya, wu, h); c.fillStyle = '#ff9f43'; c.fillRect(x0 + wu, ya, wd, h); c.globalAlpha = 1;
    }
    const py = yp(lo + (poc + 0.5) * step); if (py != null) { c.strokeStyle = '#f23645'; e.dash([4, 3]); e.L({ x: x0, y: py }, { x: e.pw, y: py }); e.dash(); }
  }
  RD.volprofile = (c, Q, d, e) => { const x0 = Math.min(Q[0].x, Q[1].x), x1 = Math.max(Q[0].x, Q[1].x); c.globalAlpha = 0.07; c.fillRect(x0, 0, x1 - x0, e.ph); c.globalAlpha = 1; volProf(e, Math.round(Math.min(t2l(d.pts[0].t), t2l(d.pts[1].t))), Math.round(Math.max(t2l(d.pts[0].t), t2l(d.pts[1].t))), x0, Math.max(40, (x1 - x0) * 0.8), d); };
  RD.avolprofile = (c, Q, d, e) => { volProf(e, Math.round(t2l(d.pts[0].t)), HIST.length - 1, Q[0].x, 140, d); e.L({ x: Q[0].x, y: 0 }, { x: Q[0].x, y: e.ph }); };
  function measure(box, vert, horiz) {
    return (c, Q, d, e) => {
      const a = d.pts[0], b = d.pts[1], up = b.p >= a.p, col = up ? '#2962ff' : '#ef5350', x0 = Math.min(Q[0].x, Q[1].x), x1 = Math.max(Q[0].x, Q[1].x), y0 = Math.min(Q[0].y, Q[1].y), y1 = Math.max(Q[0].y, Q[1].y);
      c.strokeStyle = col; c.fillStyle = col;
      if (box) { c.globalAlpha = 0.14; c.fillRect(x0, y0, x1 - x0, y1 - y0); c.globalAlpha = 1; }
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      if (vert) { e.L({ x: mx, y: Q[0].y }, { x: mx, y: Q[1].y }); arrowHead(c, { x: mx, y: Q[0].y }, { x: mx, y: Q[1].y }, 8); if (!box) { c.globalAlpha = 0.14; c.fillRect(x0, y0, x1 - x0, y1 - y0); c.globalAlpha = 1; } }
      if (horiz) { e.L({ x: Q[0].x, y: my }, { x: Q[1].x, y: my }); arrowHead(c, { x: Q[0].x, y: my }, { x: Q[1].x, y: my }, 8); if (!vert) { e.L({ x: x0, y: y0 }, { x: x0, y: y1 }); e.L({ x: x1, y: y0 }, { x: x1, y: y1 }); } }
      const dp = b.p - a.p, bars = Math.round(t2l(b.t) - t2l(a.t)), parts = [];
      if (vert) parts.push(sgn(dp) + f2(dp) + ' (' + sgn(dp) + f2(pctOf(a.p, b.p)) + '%)');
      if (horiz) parts.push(bars + ' bars, ' + fdur(b.t - a.t));
      e.tag(parts.join('   '), mx, (vert ? (up ? y0 - 14 : y1 + 14) : y0 - 14), col, '#fff', 'c');
    };
  }
  RD.pricerange = measure(false, true, false); RD.daterange = measure(false, false, true); RD.datepricerange = measure(true, true, true);
  RD.brush = (c, Q, d, e) => { c.lineJoin = 'round'; c.lineCap = 'round'; e.poly(Q); };
  RD.highlighter = (c, Q, d, e) => { c.lineJoin = 'round'; c.lineCap = 'round'; c.lineWidth = 14; c.globalAlpha = 0.32; e.poly(Q); c.globalAlpha = 1; };
  RD.arrow = (c, Q, d, e) => { e.L(Q[0], Q[1]); c.fillStyle = d.color || DCOL; arrowHead(c, Q[0], Q[1], 11); };
  RD.arrowmark = (c, Q, d, e) => { c.lineWidth = 5; c.lineCap = 'round'; e.L(Q[0], Q[1]); c.fillStyle = d.color || DCOL; arrowHead(c, Q[0], Q[1], 18); };
  RD.arrowup = (c, Q, d, e) => { c.fillStyle = '#26a69a'; e.path([{ x: Q[0].x, y: Q[0].y }, { x: Q[0].x + 10, y: Q[0].y + 12 }, { x: Q[0].x + 4, y: Q[0].y + 12 }, { x: Q[0].x + 4, y: Q[0].y + 28 }, { x: Q[0].x - 4, y: Q[0].y + 28 }, { x: Q[0].x - 4, y: Q[0].y + 12 }, { x: Q[0].x - 10, y: Q[0].y + 12 }], true); c.fill(); };
  RD.arrowdown = (c, Q, d, e) => { c.fillStyle = '#ef5350'; e.path([{ x: Q[0].x, y: Q[0].y }, { x: Q[0].x + 10, y: Q[0].y - 12 }, { x: Q[0].x + 4, y: Q[0].y - 12 }, { x: Q[0].x + 4, y: Q[0].y - 28 }, { x: Q[0].x - 4, y: Q[0].y - 28 }, { x: Q[0].x - 4, y: Q[0].y - 12 }, { x: Q[0].x - 10, y: Q[0].y - 12 }], true); c.fill(); };
  RD.rect = (c, Q, d, e) => { const x = Math.min(Q[0].x, Q[1].x), y = Math.min(Q[0].y, Q[1].y), w = Math.abs(Q[1].x - Q[0].x), h = Math.abs(Q[1].y - Q[0].y); c.globalAlpha = 0.14; c.fillRect(x, y, w, h); c.globalAlpha = 1; c.strokeRect(x, y, w, h); };
  RD.rotrect = (c, Q, d, e) => {
    const vx = Q[1].x - Q[0].x, vy = Q[1].y - Q[0].y, L = Math.hypot(vx, vy) || 1, nx = -vy / L, ny = vx / L, w = (Q[2].x - Q[0].x) * nx + (Q[2].y - Q[0].y) * ny;
    const P4 = [Q[0], Q[1], { x: Q[1].x + nx * w, y: Q[1].y + ny * w }, { x: Q[0].x + nx * w, y: Q[0].y + ny * w }]; e.fillPoly(P4, 0.14); e.poly(P4, true);
  };
  RD.circle = (c, Q, d, e) => { const R = Math.hypot(Q[1].x - Q[0].x, Q[1].y - Q[0].y); c.beginPath(); c.arc(Q[0].x, Q[0].y, R, 0, 6.2832); c.globalAlpha = 0.12; c.fill(); c.globalAlpha = 1; c.stroke(); };
  RD.ellipse = (c, Q, d, e) => { const m = e.mid(Q[0], Q[1]); c.beginPath(); c.ellipse(m.x, m.y, Math.abs(Q[1].x - Q[0].x) / 2 + 0.1, Math.abs(Q[1].y - Q[0].y) / 2 + 0.1, 0, 0, 6.2832); c.globalAlpha = 0.12; c.fill(); c.globalAlpha = 1; c.stroke(); };
  RD.polyline = (c, Q, d, e) => { if (Q.length > 2) e.fillPoly(Q, 0.08); e.poly(Q); };
  RD.path = (c, Q, d, e) => { e.poly(Q); if (Q.length > 1) { c.fillStyle = d.color || DCOL; arrowHead(c, Q[Q.length - 2], Q[Q.length - 1], 10); } };
  RD.triangle = (c, Q, d, e) => { e.fillPoly(Q, 0.14); e.poly(Q, true); };
  RD.arc = (c, Q, d, e) => { const C = { x: 2 * Q[2].x - (Q[0].x + Q[1].x) / 2, y: 2 * Q[2].y - (Q[0].y + Q[1].y) / 2 }; c.beginPath(); c.moveTo(Q[0].x, Q[0].y); c.quadraticCurveTo(C.x, C.y, Q[1].x, Q[1].y); c.globalAlpha = 0.1; c.fill(); c.globalAlpha = 1; c.stroke(); };
  RD.curve = (c, Q, d, e) => { const m = e.mid(Q[0], Q[1]), vx = Q[1].x - Q[0].x, vy = Q[1].y - Q[0].y; c.beginPath(); c.moveTo(Q[0].x, Q[0].y); c.quadraticCurveTo(m.x - vy * 0.3, m.y + vx * 0.3, Q[1].x, Q[1].y); c.stroke(); };
  RD.doublecurve = (c, Q, d, e) => { const mx = (Q[0].x + Q[1].x) / 2; c.beginPath(); c.moveTo(Q[0].x, Q[0].y); c.bezierCurveTo(mx, Q[0].y, mx, Q[1].y, Q[1].x, Q[1].y); c.stroke(); };
  RD.text = (c, Q, d, e) => { c.font = '600 14px sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = d.color || DCOL; c.fillText(d.text || '', Q[0].x, Q[0].y); };
  RD.note = (c, Q, d, e) => { e.tag(d.text || '', Q[0].x, Q[0].y, d.color || DCOL, '#10141a', 'c'); };
  RD.comment = (c, Q, d, e) => { e.tag(d.text || '', Q[0].x + 4, Q[0].y - 14, '#363c4e'); c.beginPath(); c.arc(Q[0].x, Q[0].y, 3, 0, 6.3); c.fillStyle = d.color || DCOL; c.fill(); };
  RD.callout = (c, Q, d, e) => { e.L(Q[0], Q[1]); c.beginPath(); c.arc(Q[0].x, Q[0].y, 3.5, 0, 6.3); c.fillStyle = d.color || DCOL; c.fill(); e.tag(d.text || '', Q[1].x, Q[1].y, d.color || DCOL, '#10141a', 'c'); };
  RD.pricelabel = (c, Q, d, e) => { c.fillStyle = d.color || DCOL; arrowHead(c, { x: Q[0].x + 12, y: Q[0].y }, { x: Q[0].x, y: Q[0].y }, 8); e.tag(d.pts[0].p.toFixed(E.DEC), Q[0].x + 6, Q[0].y, d.color || DCOL, '#10141a'); };
  RD.pricenote = (c, Q, d, e) => { e.dash([3, 4]); e.L(Q[0], Q[1]); e.dash(); c.beginPath(); c.arc(Q[0].x, Q[0].y, 3, 0, 6.3); c.fillStyle = d.color || DCOL; c.fill(); e.tag((d.text || '') + '  ' + d.pts[0].p.toFixed(E.DEC), Q[1].x + 6, Q[1].y, d.color || DCOL, '#10141a'); };
  RD.pin = (c, Q, d, e) => { e.L(Q[0], { x: Q[0].x, y: Q[0].y - 14 }); c.beginPath(); c.arc(Q[0].x, Q[0].y - 20, 7, 0, 6.3); c.fillStyle = d.color || DCOL; c.fill(); if (d.text) e.tag(d.text, Q[0].x + 12, Q[0].y - 22, '#363c4e'); };
  RD.signpost = (c, Q, d, e) => { e.L({ x: Q[0].x, y: Q[0].y }, { x: Q[0].x, y: e.ph }); e.tag(d.text || '', Q[0].x + 2, Q[0].y, d.color || DCOL, '#10141a'); };
  RD.flagnote = (c, Q, d, e) => { e.L(Q[0], { x: Q[0].x, y: Q[0].y - 36 }); e.tag(d.text || '', Q[0].x + 1, Q[0].y - 30, d.color || DCOL, '#10141a'); };

  // ---------- drawing state / UI ----------
  function setDirty() { dVer++; }
  const magLabel = () => ['Magnet off', 'Weak magnet', 'Strong magnet'][(P.set && P.set.magnet) || 0];
  const dfavs = () => { const f = P.set && P.set.dfavs; return Array.isArray(f) ? f : ['trend', 'hline', 'rect', 'fib', 'longpos', 'shortpos']; };
  function setOvMode() {
    const ov = $('#ov'); if (!ov) return;
    ov.classList.toggle('act', dTool !== 'cur' || dGrab);
    document.querySelectorAll('[data-dt]').forEach((b) => b.classList.toggle('on', b.dataset.dt === dTool));
  }
  function pickTool(id) {
    dTool = id; dDraft = null; if (id !== 'cur') { dSel = null; dGrab = false; }
    closeFavPop(); const rp = $('.rp'); if (rp && id !== 'cur') rp.classList.remove('dtopen', 'dopen');
    setDirty(); drawTb(); drawFav();
  }
  function setMagnet(v) {
    P.set.magnet = v; saveP(); setDirty(); drawTb();
    // With a mouse the crosshair costs nothing, so show it: a magnet with no crosshair looks like it does nothing.
    if (v && !P.set.cross && !touchDev()) setCross(true);
  }
  function cycleMagnet() { setMagnet(((P.set.magnet || 0) + 1) % 3); toast(['Magnet off', 'Weak magnet: snaps when close to a candle', 'Strong magnet: always snaps to the candle'][P.set.magnet]); }
  const magBadge = () => { const mg = (P.set && P.set.magnet) || 0; return UI.magnet + (mg ? '<span class="mgb">' + (mg === 1 ? 'W' : 'S') + '</span>' : ''); };
  function toggleFav(id) { let f = dfavs().slice(); f = f.includes(id) ? f.filter((x) => x !== id) : f.concat(id); P.set.dfavs = f; saveP(); drawFav(); drawToolPanel(); drawMenuFavs(); }
  function drawTb() {
    const el = $('#dtb'); if (!el) return;
    { const mb = $('#c_mag'); if (mb) { mb.innerHTML = magBadge(); mb.title = magLabel(); mb.classList.toggle('on', !!(P.set && P.set.magnet)); } }
    const mg = (P.set && P.set.magnet) || 0, d = dSel != null && S.draws ? S.draws[dSel] : null;
    // The drawing bar only shows while a tool is in use. A selected drawing gets its own floating toolbar (drawEdit).
    const open = dTool !== 'cur';
    const cw = $('#chartwrap'); if (cw) cw.classList.toggle('drawing', open);
    if (!open) {
      el.innerHTML = '';
      setOvMode(); drawEdit(); return;
    }
    el.innerHTML = '<button id="dt_x" class="ib" title="Done (Esc)">' + UI.close + '</button>' + (dTool !== 'cur' && TOOL[dTool] ? '<button id="dt_cur" class="ib on" title="' + TOOL[dTool].name + ' (tap to stop)">' + TOOL[dTool].icon + '</button>' : '') +
      '<button id="dt_mag" class="ib' + (mg ? ' on' : '') + '" title="' + magLabel() + '">' + magBadge() + '</button>';
    const dc = $('#dt_cur'); if (dc) dc.onclick = () => { pickTool('cur'); };
    $('#dt_x').onclick = () => { dSel = null; dGrab = false; pickTool('cur'); requestAnimationFrame(fitMargins); };
    $('#dt_mag').onclick = cycleMagnet;
    setOvMode(); drawEdit();
  }
  // ---- editing a selected drawing: a small floating toolbar near it (TradingView style) ----
  const DPAL = ['#ffffff', '#b2b5be', '#787b86', '#4a4e59', '#ef5350', '#ff9800', '#e6c14b', '#8bc34a', '#26a69a', '#00bcd4', '#4f8cff', '#2962ff', '#7e57c2', '#c792ea', '#e91e63', '#a1887f'];
  const DWID = [1, 1.5, 2, 3, 4];
  // Any color: swatches + your recent custom colors + a "+" that opens a spectrum picker (hue bar + shade square + hex).
  const dRecent = () => ((P.set && P.set.dcols) || []).filter((c) => !DPAL.includes(c)).slice(0, 8);
  function addRecent(c) { if (DPAL.includes(c)) return; P.set.dcols = [c].concat(dRecent().filter((x) => x !== c)).slice(0, 8); }
  const palHtml = (cur, at) => { cur = (cur || DCOL).toLowerCase(); const sw = (c) => '<button data-' + at + '="' + c + '" style="--c:' + c + '"' + (cur === c ? ' class="on"' : '') + ' aria-label="Color ' + c + '"></button>';
    const rc = dRecent(); return '<div class="dpal">' + DPAL.map(sw).join('') + rc.map(sw).join('') + '<button class="dplus' + (!DPAL.includes(cur) && !rc.includes(cur) ? ' on' : '') + '" data-' + at + '="+" title="Any color" aria-label="Any color">+</button></div>'; };
  const hex2hsv = (h) => { const n = parseInt(h.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
    let hu = 0; if (d) hu = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(hu * 60 + 360) % 360, mx ? d / mx : 0, mx]; };
  const hsv2hex = (h, s, v) => { const f = (n) => { const k = (n + h / 60) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255); }; return '#' + [f(5), f(3), f(1)].map((x) => x.toString(16).padStart(2, '0')).join(''); };
  // Builds the picker inside box; onPick(hex) runs live while dragging.
  function colorPicker(box, start, onPick) {
    let [h, sa, v] = hex2hsv(/^#[0-9a-f]{6}$/i.test(start || '') ? start : DCOL);
    box.innerHTML = '<div class="cpk"><div class="cpsv"><i class="cpdot"></i></div><div class="cphue"><i class="cpknob"></i></div><div class="cprow"><span class="cpcur"></span><input class="cphex" maxlength="7" spellcheck="false" autocomplete="off"></div></div>';
    const sv = box.querySelector('.cpsv'), dot = box.querySelector('.cpdot'), hue = box.querySelector('.cphue'), kn = box.querySelector('.cpknob'), cur = box.querySelector('.cpcur'), hx = box.querySelector('.cphex');
    const show = (fromHex) => { const c = hsv2hex(h, sa, v); sv.style.background = 'hsl(' + h + ',100%,50%)'; dot.style.left = sa * 100 + '%'; dot.style.top = (1 - v) * 100 + '%'; dot.style.background = c;
      kn.style.left = h / 360 * 100 + '%'; kn.style.background = 'hsl(' + h + ',100%,50%)'; cur.style.background = c; if (!fromHex) hx.value = c; return c; };
    const drag = (el, fn) => { const mv = (e) => { const r = el.getBoundingClientRect(); fn(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))); onPick(show()); };
      el.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); try { el.setPointerCapture(e.pointerId); } catch (x) {} mv(e); el.onpointermove = mv; };
      el.onpointerup = el.onpointercancel = () => { el.onpointermove = null; }; };
    drag(sv, (x, y) => { sa = x; v = 1 - y; }); drag(hue, (x) => { h = Math.min(359.9, x * 360); });
    hx.oninput = () => { let t = hx.value.trim(); if (t[0] !== '#') t = '#' + t; if (/^#[0-9a-f]{6}$/i.test(t)) { [h, sa, v] = hex2hsv(t.toLowerCase()); show(true); onPick(t.toLowerCase()); } };
    show();
  }
  const DSTY = ['Solid', 'Dashed', 'Dotted'];
  const dashFor = (ls, w) => ls === 1 ? [5 + w * 1.5, 3 + w] : ls === 2 ? [0.1, 2.5 + w * 1.6] : [];
  const lineSvg = (w, ls) => { const da = dashFor(ls || 0, w); return '<svg class="lnp" viewBox="0 0 40 12" aria-hidden="true"><path d="M3 6H37" fill="none" stroke="currentColor" stroke-width="' + w + '" stroke-linecap="' + (ls === 2 ? 'round' : 'butt') + '"' + (da.length ? ' stroke-dasharray="' + da.join(' ') + '"' : '') + '/></svg>'; };
  const sameW = (a, b) => Math.abs((a || 1.5) - b) < 0.01;
  const selDraw = () => (dTool === 'cur' && dSel != null && S && S.draws ? S.draws[dSel] || null : null);
  let deFor = null, dePop = '', dTap = null; // dTap: where the chart was last pressed
  function drawEdit() {
    noteLinks();
    const wrap = $('#chartwrap'); let el = $('#dedit'); const d = wrap ? selDraw() : null;
    if (!d) { if (el) el.remove(); closeDePop(); deFor = null; return; }
    if (!el) { el = document.createElement('div'); el.id = 'dedit'; el.className = 'dedit'; wrap.appendChild(el); }
    const pos = isPos(d), col = d.color || DCOL, w = d.w || 1.5, ls = d.ls || 0;
    const b = (k, t, ic, cls) => '<button class="ib' + (cls ? ' ' + cls : '') + (dePop === k ? ' act' : '') + '" data-de="' + k + '" title="' + t + '" aria-label="' + t + '">' + ic + '</button>';
    el.innerHTML = '<div class="grip" data-grip="edit" title="Drag to move">' + UI.grip + '</div>' +
      (pos ? '<button class="detr" data-de="order">Trade</button>' + b('tc', 'Target color', '<span class="dsw" style="--c:' + posO(d).tc + '"></span>') + b('sc', 'Stop color', '<span class="dsw" style="--c:' + posO(d).sc + '"></span>') : b('col', 'Color', '<span class="dcb">' + UI.pencil + '<i style="background:' + col + '"></i></span>') + b('w', 'Line width', lineSvg(Math.min(w, 4), 0)) + b('ls', 'Line style', lineSvg(2, ls === 0 ? 1 : ls))) +
      (pos ? b('note', d.note ? 'Add another note' : 'Connect a quick note', UI.note, d.note ? 'on' : '') : '') + (TEXTY[d.type] ? b('txt', 'Edit text', UI.text) : '') +
      b('set', 'Settings', UI.sliders) + '<span class="sep"></span>' +
      b('lock', d.lock ? 'Unlock' : 'Lock', d.lock ? UI.lock : UI.unlock, d.lock ? 'on' : '') + b('clone', 'Clone', UI.clone) + b('del', 'Delete', UI.trash, 'dn');
    el.querySelectorAll('[data-de]').forEach((x) => (x.onclick = (e) => { e.stopPropagation(); editAct(x.dataset.de, d); }));
    bindGrip(el.querySelector('.grip'), el, 'edit');
    if (deFor !== d) { deFor = d; closeDePop(); placeEdit(d); }
  }
  function commitEdit() { saveP(); setDirty(); drawEdit(); }
  function editAct(k, d) {
    if (k === 'col' || k === 'w' || k === 'ls' || k === 'tc' || k === 'sc') { openDePop(k, d); return; }
    closeDePop();
    if (k === 'txt') { const t = askText(d.text); if (t) { d.text = t; commitEdit(); } }
    else if (k === 'order') orderFromDraw(d);
    else if (k === 'note') noteOn(d);
    else if (k === 'set') (isPos(d) ? openPosSet : openDrawSet)(d);
    else if (k === 'lock') { d.lock = !d.lock; if (d.lock) dGrab = false; setOvMode(); commitEdit(); toast(d.lock ? 'Locked in place' : 'Unlocked'); }
    else if (k === 'clone') cloneSel();
    else if (k === 'del') delSel();
  }
  function placeEdit(d) {
    const el = $('#dedit'), wrap = $('#chartwrap'); if (!el || !wrap) return;
    if (P.set.pos && P.set.pos.edit) { placeMovable('edit'); return; }
    // Sit next to the part of the drawing that is on screen. When none of its points are (an extended line, or the chart
    // was scrolled away from them), sit next to where it was tapped. Whatever happens, stay inside the chart.
    const ps = plotSize(), ew = el.offsetWidth, eh = el.offsetHeight;
    let Q = d.pts.map(proj).filter((q) => q && q.x >= 0 && q.y >= 0 && q.x <= ps.pw && q.y <= ps.ph);
    if (!Q.length && dTap) Q = [dTap];
    let left = (ps.pw - ew) / 2, top = 8;
    if (Q.length) {
      const xs = Q.map((q) => q.x), ys = Q.map((q) => q.y), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      left = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2 - ew / 2;
      const gap = isPos(d) ? 36 : 18; top = y0 - eh - gap; if (top < 8) top = y1 + gap; if (top + eh > ps.ph - 8) top = 8;
    }
    left = Math.max(6, Math.min(wrap.clientWidth - ew - 6, left)); top = Math.max(6, Math.min(wrap.clientHeight - eh - 6, top));
    el.style.left = left + 'px'; el.style.top = top + 'px'; el.style.right = el.style.bottom = 'auto'; el.style.transform = 'none';
  }
  function closeDePop() { const p = $('#depop'); if (p) { if (p.dataset.custom) { addRecent(p.dataset.custom); if (deFor && isPos(deFor) && S && (S.draws || []).includes(deFor)) { p.dataset.custom = ''; posSave(deFor); } saveP(); } p.remove(); } if (dePop) { dePop = ''; const a = document.querySelector('#dedit .act'); if (a) a.classList.remove('act'); } }
  function openDePop(k, d) {
    if (dePop === k) { closeDePop(); return; }
    closeDePop(); const wrap = $('#chartwrap'), bar = $('#dedit'), bt = bar && bar.querySelector('[data-de="' + k + '"]'); if (!bt) return;
    dePop = k; bt.classList.add('act');
    const p = document.createElement('div'); p.id = 'depop'; p.className = 'depop';
    const pk = k === 'tc' || k === 'sc' ? k : '', cur = pk ? posO(d)[pk] : d.color, put = (c) => { if (pk) { d.o = d.o || {}; d.o[pk] = c; } else d.color = c; };
    if (k === 'col' || pk) p.innerHTML = palHtml(cur, 'pc') + '<div class="cpbox"></div>';
    else if (k === 'w') p.innerHTML = DWID.map((x) => '<button class="dpr' + (sameW(d.w, x) ? ' on' : '') + '" data-pw="' + x + '">' + lineSvg(x, 0) + '<span>' + x + 'px</span></button>').join('');
    else p.innerHTML = DSTY.map((n, i) => '<button class="dpr' + ((d.ls || 0) === i ? ' on' : '') + '" data-ps="' + i + '">' + lineSvg(2, i) + '<span>' + n + '</span></button>').join('');
    wrap.appendChild(p);
    const br = bar.getBoundingClientRect(), wr = wrap.getBoundingClientRect(), bb = bt.getBoundingClientRect();
    let top = br.bottom - wr.top + 6; if (top + p.offsetHeight > wrap.clientHeight - 6) top = Math.max(6, br.top - wr.top - p.offsetHeight - 6);
    p.style.top = top + 'px'; p.style.left = Math.max(6, Math.min(wrap.clientWidth - p.offsetWidth - 6, bb.left - wr.left - 6)) + 'px';
    const place = () => { let t = top; if (t + p.offsetHeight > wrap.clientHeight - 6) t = Math.max(6, br.top - wr.top - p.offsetHeight - 6); p.style.top = t + 'px'; };
    p.querySelectorAll('[data-pc]').forEach((x) => (x.onclick = () => {
      if (x.dataset.pc !== '+') { put(x.dataset.pc); closeDePop(); if (pk) posSave(d); else commitEdit(); return; }
      const bx = p.querySelector('.cpbox'); if (bx.innerHTML) { bx.innerHTML = ''; place(); return; }
      x.classList.add('on'); colorPicker(bx, cur, (c) => { put(c); p.dataset.custom = c; setDirty(); p.querySelectorAll('.dpal .on').forEach((o) => o.classList.toggle('on', o.classList.contains('dplus'))); const cb = document.querySelector(pk ? '#dedit [data-de="' + pk + '"] .dsw' : '#dedit .dcb i'); if (cb) { if (pk) cb.style.setProperty('--c', c); else cb.style.background = c; } }); place();
    }));
    p.querySelectorAll('[data-pw]').forEach((x) => (x.onclick = () => { d.w = +x.dataset.pw; closeDePop(); commitEdit(); }));
    p.querySelectorAll('[data-ps]').forEach((x) => (x.onclick = () => { d.ls = +x.dataset.ps; closeDePop(); commitEdit(); }));
  }
  document.addEventListener('pointerdown', (e) => { if (dePop && !e.target.closest('#depop,#dedit')) closeDePop(); }, true);
  function cloneSel() {
    const d = selDraw(); if (!d) return;
    const c = JSON.parse(JSON.stringify(d)); delete c.lock; delete c.note;
    c.pts = c.pts.map((q) => ({ t: l2t(t2l(q.t) + 4), p: q.p }));
    S.draws.push(c); dSel = S.draws.length - 1; saveP(); setDirty(); drawTb(); toast('Copy added');
  }
  // Settings: everything about one drawing on a sheet (text, look, exact prices, lock).
  function openDrawSet(d) {
    const tl = TOOL[d.type], many = d.pts.length > 6 || /^(brush|highlighter)$/.test(d.type);
    const nm = (i) => d.pts.length === 1 ? 'Price' : d.pts.length === 2 ? ['Start', 'End'][i] : 'Point ' + (i + 1);
    let custom = '', cpOpen = false;
    const look = () => '<div class="dsl">Color</div>' + palHtml(d.color, 'sc') + '<div class="cpbox"></div>' +
      '<div class="dsl">Line</div><div class="dsseg">' + DWID.map((x) => '<button data-sw="' + x + '"' + (sameW(d.w, x) ? ' class="on"' : '') + ' title="' + x + 'px">' + lineSvg(x, 0) + '</button>').join('') + '</div>' +
      '<div class="dsseg">' + DSTY.map((n, i) => '<button data-ss="' + i + '"' + ((d.ls || 0) === i ? ' class="on"' : '') + '>' + lineSvg(2, i) + '<span>' + n + '</span></button>').join('') + '</div>';
    modal('<div class="dshh"><b>' + esc(tl ? tl.name : 'Drawing') + '</b><button class="ib" id="ds_x" aria-label="Close">' + UI.close + '</button></div>' +
      (TEXTY[d.type] ? '<div class="dsl">Text</div><input id="ds_t" value="' + esc(d.text || '') + '" maxlength="120">' : '') +
      '<div id="ds_look">' + look() + '</div>' +
      (many ? '' : '<div class="dsl">' + (d.pts.length > 1 ? 'Prices' : 'Price') + '</div>' + d.pts.map((q, i) => '<label class="dsrow"><span>' + nm(i) + '</span><input type="number" step="any" inputmode="decimal" data-sp="' + i + '" value="' + (+q.p).toFixed(E.DEC) + '"></label>').join('')) +
      '<label class="dtog dslock"><span>Lock in place</span><input type="checkbox" id="ds_l"' + (d.lock ? ' checked' : '') + '><i></i></label>' +
      '<div class="dsbtns"><button class="btn ghost" id="ds_del">Delete</button><button class="btn" id="ds_ok">Done</button></div>', 'dset');
    const done = () => { if (custom) addRecent(custom); closeModal(); saveP(); setDirty(); drawTb(); };
    const bindLook = () => {
      const lk = $('#ds_look'); if (!lk) return;
      lk.querySelectorAll('[data-sc]').forEach((x) => (x.onclick = () => {
        if (x.dataset.sc === '+') { cpOpen = !cpOpen; lk.innerHTML = look(); bindLook(); return; }
        d.color = x.dataset.sc; cpOpen = false; setDirty(); lk.innerHTML = look(); bindLook(); }));
      if (cpOpen) { lk.querySelector('.dplus').classList.add('on'); colorPicker(lk.querySelector('.cpbox'), d.color, (c) => { d.color = c; custom = c; setDirty(); lk.querySelectorAll('.dpal .on').forEach((o) => o.classList.toggle('on', o.classList.contains('dplus'))); }); }
      lk.querySelectorAll('[data-sw]').forEach((x) => (x.onclick = () => { d.w = +x.dataset.sw; setDirty(); lk.innerHTML = look(); bindLook(); }));
      lk.querySelectorAll('[data-ss]').forEach((x) => (x.onclick = () => { d.ls = +x.dataset.ss; setDirty(); lk.innerHTML = look(); bindLook(); }));
    };
    bindLook();
    const t = $('#ds_t'); if (t) t.oninput = () => { d.text = t.value; setDirty(); };
    document.querySelectorAll('[data-sp]').forEach((x) => (x.oninput = () => { const v = parseFloat(x.value); if (isFinite(v) && v > 0) { d.pts[+x.dataset.sp].p = E.rp(v); setDirty(); } }));
    $('#ds_l').onchange = (e) => { d.lock = e.target.checked; if (d.lock) dGrab = false; };
    $('#ds_x').onclick = done; $('#ds_ok').onclick = done;
    $('#modal').onclick = (e) => { if (e.target.id === 'modal') done(); };
    $('#ds_del').onclick = () => { closeModal(); delSel(); };
  }
  // ---- long / short position settings: Inputs, Style and Visibility, as in TradingView ----
  // Style choices are remembered for the next position you draw.
  let posTab = 'in';
  const POSKEEP = ['lc', 'lw', 'tc', 'sc', 'xc', 'fs', 'pl', 'cmp', 'show', 'qp'];
  function posSave(d) { const k = {}; POSKEEP.forEach((x) => { if (d.o && d.o[x] !== undefined) k[x] = d.o[x]; }); P.set.posDef = k; commitEdit(); }
  function openPosSet(d) {
    const long = d.type === 'longpos', s = long ? 1 : -1; let colOpen = '', custom = '';
    const set = (k, v) => { d.o = d.o || {}; if (v === undefined || v === POSD[k]) delete d.o[k]; else d.o[k] = v; setDirty(); };
    const inp = (id, name, val, ph, unit) => '<label class="dsrow"><span>' + name + (unit ? ' <em>' + unit + '</em>' : '') + '</span><input type="text" inputmode="decimal" autocomplete="off" data-pi="' + id + '" value="' + (val == null ? '' : val) + '"' + (ph != null ? ' placeholder="' + ph + '"' : '') + '></label>';
    const tog = (k, name, v) => '<label class="dtog"><span>' + name + '</span><input type="checkbox" data-pk="' + k + '"' + (v ? ' checked' : '') + '><i></i></label>';
    const lvls = () => { const [en, tp, sl] = d.pts; return { en: en.p.toFixed(E.DEC), tp: tp.p.toFixed(E.DEC), sl: sl.p.toFixed(E.DEC), tpt: Math.round(Math.abs(tp.p - en.p) * E.SC), slt: Math.round(Math.abs(sl.p - en.p) * E.SC) }; };
    const body = () => {
      const o = posO(d), L = lvls();
      if (posTab === 'in') return inp('acct', 'Account size', o.acct, S.balance.toFixed(2), '$') +
        '<div class="dsrow"><span>Risk</span><div class="dsrk"><div class="segs"><button data-prm="%"' + (o.rm === '%' ? ' class="on"' : '') + '>%</button><button data-prm="$"' + (o.rm === '$' ? ' class="on"' : '') + '>$</button></div><input type="text" inputmode="decimal" autocomplete="off" aria-label="Risk" data-pi="risk" value="' + (o.risk == null ? '' : o.risk) + '" placeholder="' + (o.rm === '%' ? P.plan.risk.pct : (S.balance * P.plan.risk.pct / 100).toFixed(2)) + '"></div></div>' +
        inp('en', 'Entry price', L.en) + inp('lev', 'Leverage', o.lev, E.LEV, '1:') + inp('lot', 'Lot size', o.lot, E.LOT || 100, 'units') +
        '<div class="dsl">Profit level</div><div class="dspair">' + inp('tpt', 'Ticks', L.tpt) + inp('tp', 'Price', L.tp) + '</div><div class="dsl">Stop level</div><div class="dspair">' + inp('slt', 'Ticks', L.slt) + inp('sl', 'Price', L.sl) + '</div>' +
        '<label class="dsrow"><span>Qty precision</span><select data-pq><option value="">Default</option>' + [0, 1, 2, 3, 4, 5, 6].map((n) => '<option value="' + n + '"' + (o.qp === n ? ' selected' : '') + '>' + (n ? (0).toFixed(n) : '0') + '</option>').join('') + '</select></label>';
      if (posTab === 'st') {
        const col = (k, name) => '<div class="dsrow"><span>' + name + '</span><button class="dscol' + (colOpen === k ? ' on' : '') + '" data-pcol="' + k + '" aria-label="' + name + ' color" style="--c:' + o[k] + '"></button></div>' + (colOpen === k ? palHtml(o[k], 'pp') + '<div class="cpbox"></div>' : '');
        return col('lc', 'Lines') + '<div class="dsseg">' + DWID.map((x) => '<button data-plw="' + x + '"' + (sameW(o.lw, x) ? ' class="on"' : '') + ' title="' + x + 'px">' + lineSvg(x, 0) + '</button>').join('') + '</div>' +
          col('tc', 'Target color') + col('sc', 'Stop color') + col('xc', 'Text') + '<div class="dsseg">' + [10, 11, 12, 14, 16].map((x) => '<button data-pfs="' + x + '"' + (o.fs === x ? ' class="on"' : '') + '>' + x + '</button>').join('') + '</div>' +
          tog('pl', 'Price labels', o.pl) + tog('cmp', 'Compact stats mode', o.cmp) + tog('show', 'Always show stats', o.show);
      }
      return '<div class="dsl">Show on these timeframes</div><div class="chips">' + TFS.map((t) => '<button class="chip' + (!o.tfs || o.tfs.includes(t[0]) ? ' on' : '') + '" data-ptf="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>' +
        '<label class="dtog dslock"><span>Lock in place</span><input type="checkbox" id="ds_l"' + (d.lock ? ' checked' : '') + '><i></i></label>';
    };
    modal('<div class="dshh"><b>' + (long ? 'Long' : 'Short') + ' position</b><button class="ib" id="ds_x" aria-label="Close">' + UI.close + '</button></div>' +
      '<div class="opseg" id="ps_t">' + [['in', 'Inputs'], ['st', 'Style'], ['vis', 'Visibility']].map((t) => '<button data-pt2="' + t[0] + '">' + t[1] + '</button>').join('') + '</div><div id="ps_b" class="psb"></div>' +
      '<div class="dsbtns"><button class="btn ghost" id="ds_del">Delete</button><button class="btn" id="ds_ok">Done</button></div>', 'dset pset');
    const done = () => { if (custom) addRecent(custom); closeModal(); posSave(d); drawTb(); };
    const each = (sel, f) => document.querySelectorAll('#ps_b ' + sel).forEach(f);
    const paint = () => {
      document.querySelectorAll('[data-pt2]').forEach((b) => { b.classList.toggle('on', b.dataset.pt2 === posTab); b.onclick = () => { posTab = b.dataset.pt2; colOpen = ''; paint(); }; });
      $('#ps_b').innerHTML = body();
      const sync = (skip) => { const L = lvls(); each('[data-pi]', (x) => { const k = x.dataset.pi; if (k !== skip && L[k] != null) x.value = L[k]; }); };
      each('[data-pi]', (x) => {
        x.oninput = () => {
          const k = x.dataset.pi, v = opNum(x.value), [en, tp, sl] = d.pts, tick = 1 / E.SC; let ok = true;
          if (/^(acct|risk|lev|lot)$/.test(k)) { ok = v == null || (v > 0 && (k !== 'risk' || posO(d).rm !== '%' || v <= 100)); if (ok) set(k, v == null ? undefined : v); }
          else if (!(v > 0)) ok = false;
          else if (k === 'tpt') tp.p = E.rp(en.p + s * Math.round(v) * tick); else if (k === 'slt') sl.p = E.rp(en.p - s * Math.round(v) * tick);
          else { const p = E.rp(v), a = k === 'en' ? p : en.p, b = k === 'tp' ? p : tp.p, z = k === 'sl' ? p : sl.p; ok = s * (b - a) > 0 && s * (a - z) > 0; if (ok) { en.p = a; tp.p = b; sl.p = z; } }
          x.closest('.dsrow').classList.toggle('bad', !ok); setDirty(); if (ok) sync(k);
        };
      });
      each('[data-prm]', (x) => (x.onclick = () => { if (posO(d).rm === x.dataset.prm) return; set('rm', x.dataset.prm); set('risk', undefined); paint(); }));
      each('[data-pq]', (x) => (x.onchange = () => set('qp', x.value === '' ? undefined : +x.value)));
      each('[data-pk]', (x) => (x.onchange = () => set(x.dataset.pk, x.checked)));
      each('[data-plw]', (x) => (x.onclick = () => { set('lw', +x.dataset.plw); paint(); }));
      each('[data-pfs]', (x) => (x.onclick = () => { set('fs', +x.dataset.pfs); paint(); }));
      each('[data-pcol]', (x) => (x.onclick = () => { colOpen = colOpen === x.dataset.pcol ? '' : x.dataset.pcol; paint(); }));
      each('[data-pp]', (x) => (x.onclick = () => {
        if (x.dataset.pp !== '+') { set(colOpen, x.dataset.pp); paint(); return; }
        const bx = document.querySelector('#ps_b .cpbox'), k = colOpen; if (bx.innerHTML) { bx.innerHTML = ''; return; }
        colorPicker(bx, posO(d)[k], (c) => { set(k, c); custom = c; const sw = document.querySelector('[data-pcol="' + k + '"]'); if (sw) sw.style.setProperty('--c', c); });
      }));
      each('[data-ptf]', (x) => (x.onclick = () => { const all = TFS.map((t) => t[0]), t = +x.dataset.ptf; let f = (posO(d).tfs || all).slice(); f = f.includes(t) ? f.filter((y) => y !== t) : f.concat(t); set('tfs', f.length === all.length ? undefined : f); x.classList.toggle('on', f.includes(t)); }));
      const lk = $('#ds_l'); if (lk) lk.onchange = () => { d.lock = lk.checked; if (d.lock) dGrab = false; };
    };
    paint();
    $('#ds_x').onclick = done; $('#ds_ok').onclick = done;
    $('#modal').onclick = (e) => { if (e.target.id === 'modal') done(); };
    $('#ds_del').onclick = () => { closeModal(); delSel(); };
  }
  // "Trade" on a position drawing: its entry, stop and target go into the order panel, the volume is left for the trader.
  function orderFromDraw(d) {
    if (S.open) { toast('Close your open trade first'); return; }
    if (S.pending) return;
    const dir = d.type === 'longpos' ? 1 : -1, en = d.pts[0].p, q = quote(dir), near = Math.abs(en - q) <= Math.max(E.SPREAD, defaultDist() * 0.1), F = (p) => E.rp(p).toFixed(E.DEC);
    openOrder(dir, { kind: near ? 'market' : dir * (q - en) > 0 ? 'limit' : 'stop', price: F(en), sl: F(d.pts[2].p), tp: F(d.pts[1].p) });
    if (OP) { dSel = null; dGrab = false; drawTb(); setOvMode(); setDirty(); }
  }
  // Drawing tools: a side panel over the menu, grouped the way TradingView groups them.
  const DGROUPS = [['Trend line tools', ['Lines', 'Channels', 'Pitchforks']], ['Gann and Fibonacci', ['Fibonacci', 'Gann']], ['Patterns', ['Patterns', 'Elliott waves', 'Cycles']],
    ['Forecasting and measuring', ['Projection', 'Measure']], ['Shapes and brushes', ['Brushes and arrows', 'Shapes']], ['Text and notes', ['Text and notes']]];
  const DCATN = { Patterns: 'Chart patterns' };
  const favOnChart = () => !(P.set && P.set.favChart === false);
  function drawToolPanel() {
    const pn = $('#dtpanel'); if (!pn) return; const fav = dfavs(), og = (P.set && P.set.dtGroups) || [0], mg = (P.set && P.set.magnet) || 0, sc = pn.scrollTop;
    const row = (t) => '<div class="tprow"><button class="tpn" data-pt="' + t[0] + '"><span class="tpi">' + TOOL[t[0]].icon + '</span>' + t[1] + '</button><button class="tps' + (fav.includes(t[0]) ? ' on' : '') + '" data-pf="' + t[0] + '" title="Favorite" aria-label="Favorite ' + t[1] + '">' + (fav.includes(t[0]) ? UI.starOn : UI.star) + '</button></div>';
    let h = '<div class="dhead"><button class="backbtn" id="dt_back">' + UI.back + 'Menu</button><button id="dt_x2" class="ib" title="Close">' + UI.close + '</button></div><b class="dttl">Drawing tools</b>' +
      '<label class="dtog"><span>Show favorites on chart</span><input type="checkbox" id="dt_fc"' + (favOnChart() ? ' checked' : '') + '><i></i></label>' +
      '<div class="dmag"><span>Magnet</span><div class="segs">' + ['Off', 'Weak', 'Strong'].map((l, i) => '<button data-mg="' + i + '" class="' + (mg === i ? 'on' : '') + '">' + l + '</button>').join('') + '</div></div>';
    DGROUPS.forEach((g, gi) => {
      const ts = TOOLS.filter((t) => g[1].includes(t[2])), open = og.includes(gi);
      h += '<div class="dtg' + (open ? ' gopen' : '') + '"><button class="dtgh" data-dg="' + gi + '"><span>' + g[0] + '</span><em>' + ts.length + '</em><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div class="dtgb">' +
        g[1].map((c) => (g[1].length > 1 ? '<div class="tpcat">' + (DCATN[c] || c) + '</div>' : '') + ts.filter((t) => t[2] === c).map(row).join('')).join('') + '</div></div>';
    });
    pn.innerHTML = h; pn.scrollTop = sc;
    const rp = $('.rp');
    $('#dt_back').onclick = () => rp.classList.remove('dtopen');
    $('#dt_x2').onclick = () => rp.classList.remove('dtopen', 'dopen');
    $('#dt_fc').onchange = (e) => { P.set.favChart = e.target.checked; saveP(); drawFav(); };
    pn.querySelectorAll('[data-mg]').forEach((b) => (b.onclick = () => { setMagnet(+b.dataset.mg); drawToolPanel(); }));
    pn.querySelectorAll('[data-dg]').forEach((b) => (b.onclick = () => { const gi = +b.dataset.dg; let o = ((P.set && P.set.dtGroups) || [0]).slice(); o = o.includes(gi) ? o.filter((x) => x !== gi) : o.concat(gi); P.set.dtGroups = o; saveP(); drawToolPanel(); }));
    pn.querySelectorAll('[data-pt]').forEach((b) => (b.onclick = () => pickTool(b.dataset.pt)));
    pn.querySelectorAll('[data-pf]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); toggleFav(b.dataset.pf); }));
  }
  // Menu > Favorites: only there once something is starred. Hover (or tap) opens a small list beside the menu.
  let favPopT = 0;
  function closeFavPop() { clearTimeout(favPopT); const p = $('#dfavpop'); if (p) p.remove(); }
  const closeFavSoon = () => { clearTimeout(favPopT); favPopT = setTimeout(closeFavPop, 220); };
  function openFavPop() {
    const row = $('#rp_favs'); if (!row) return; closeFavPop();
    const fav = dfavs().filter((id) => TOOL[id]), r = row.getBoundingClientRect(), pop = document.createElement('div');
    pop.id = 'dfavpop'; pop.className = 'dfavpop';
    pop.innerHTML = fav.map((id) => '<div class="fprow"><button class="tpn" data-fp="' + id + '"><span class="tpi">' + TOOL[id].icon + '</span>' + TOOL[id].name + '</button><button class="tps on" data-fpx="' + id + '" title="Remove from favorites" aria-label="Remove ' + TOOL[id].name + ' from favorites">' + UI.starOn + '</button></div>').join('');
    document.body.appendChild(pop);
    const W = innerWidth, pw = pop.offsetWidth, ph = pop.offsetHeight, dr = $('#rpdrawer').getBoundingClientRect();
    let left = dr.right + 6, top = Math.max(8, Math.min(innerHeight - ph - 8, r.top - 6));
    if (left + pw > W - 6) { left = Math.max(6, W - pw - 6); top = Math.min(innerHeight - ph - 8, r.bottom + 4); }
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
    pop.querySelectorAll('[data-fp]').forEach((b) => (b.onclick = () => pickTool(b.dataset.fp)));
    pop.querySelectorAll('[data-fpx]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); toggleFav(b.dataset.fpx); if (dfavs().length) openFavPop(); }));
    pop.onmouseenter = () => clearTimeout(favPopT);
    pop.onmouseleave = closeFavSoon;
  }
  function drawMenuFavs() {
    const w = $('#rp_favw'); if (!w) return; const fav = dfavs().filter((id) => TOOL[id]);
    if (!fav.length) { w.innerHTML = ''; closeFavPop(); return; }
    w.innerHTML = '<button class="drow" id="rp_favs"><i class="dic">' + UI.star + '</i><span>Favorites</span><svg class="rchev" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 7l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>';
    const b = $('#rp_favs'), hover = matchMedia('(hover: hover)').matches;
    if (hover) { b.onmouseenter = () => { clearTimeout(favPopT); if (!$('#dfavpop')) openFavPop(); }; b.onmouseleave = closeFavSoon; }
    b.onclick = (e) => { e.stopPropagation(); if ($('#dfavpop') && !hover) closeFavPop(); else openFavPop(); };
  }
  document.addEventListener('pointerdown', (e) => { if ($('#dfavpop') && !e.target.closest('#dfavpop,#rp_favs')) closeFavPop(); }, true);
  function drawFav() {
    const el = $('#favis'); if (!el) return; const fav = dfavs().filter((id) => TOOL[id]);
    el.style.display = fav.length ? '' : 'none';
    el.classList.toggle('hid', !favOnChart());
    el.innerHTML = '<div class="grip" data-grip="fav" title="Drag to move">' + UI.grip + '</div>' + fav.map((id) => '<button class="ib' + (dTool === id ? ' on' : '') + '" data-dt="' + id + '" title="' + TOOL[id].name + '">' + TOOL[id].icon + '</button>').join('');
    el.querySelectorAll('[data-dt]').forEach((b) => (b.onclick = () => pickTool(dTool === b.dataset.dt ? 'cur' : b.dataset.dt)));
    placeMovable('fav'); bindGrip(el.querySelector('.grip'), el, 'fav'); requestAnimationFrame(fitMargins);
  }
  function delSel() {
    if (dSel == null || !S.draws || !S.draws[dSel]) return;
    S.draws.splice(dSel, 1); dSel = null; dGrab = false; saveP(); setDirty(); drawTb();
  }

  // ---- movable islands ----
  function placeMovable(key) {
    const el = key === 'fav' ? $('#favis') : key === 'note' ? $('#qnote') : key === 'hud' ? $('#qhud') : key === 'edit' ? $('#dedit') : key === 'op' ? $('#opanel') : $('.island'), wrap = $('#chartwrap'); if (!el || !wrap) return;
    const p = P.set && P.set.pos && P.set.pos[key]; if (!p) return;
    const W = wrap.clientWidth, H = wrap.clientHeight, w = el.offsetWidth, h = el.offsetHeight;
    if (!W || !H) return; // layout not settled yet; a pending resize-observer pass will place it
    el.style.left = Math.max(0, Math.min(W - w, p.fx * W)) + 'px'; el.style.top = Math.max(0, Math.min(H - h, p.fy * H)) + 'px';
    el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = 'none';
  }
  // Re-clamp every floating panel whenever the chart area changes size (e.g. the
  // top info bar grows an extra row for a funded account). Without this, a
  // position saved against a taller chartwrap can end up below the new, shorter
  // one -- visually trapped under the dock, which swallows the touch before the
  // grip ever sees it.
  let movableRO = null;
  function watchMovables() {
    const wrap = $('#chartwrap'); if (!wrap) return;
    if (movableRO) { try { movableRO.disconnect(); } catch (e) {} }
    movableRO = new ResizeObserver(() => { ['isl', 'fav', 'note', 'op', 'hud'].forEach(placeMovable); { const d = selDraw(); if (d) placeEdit(d); } fitMargins(); });
    movableRO.observe(wrap);
  }
  function resetMovables() { if (P.set) delete P.set.pos; saveP(); ['.island', '#favis', '#qnote', '#opanel', '#qhud'].forEach((s) => { const el = $(s); if (el) el.style.left = el.style.top = el.style.right = el.style.bottom = el.style.transform = ''; }); }
  function bindGrip(g, el, key) {
    if (!g) return; let st = null;
    g.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); const r = el.getBoundingClientRect(); st = { dx: e.clientX - r.left, dy: e.clientY - r.top }; try { g.setPointerCapture(e.pointerId); } catch (x) {} };
    g.onpointermove = (e) => {
      if (!st) return; const wr = $('#chartwrap').getBoundingClientRect();
      const x = Math.max(0, Math.min(wr.width - el.offsetWidth, e.clientX - wr.left - st.dx)), y = Math.max(0, Math.min(wr.height - el.offsetHeight, e.clientY - wr.top - st.dy));
      el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = 'none';
    };
    g.onpointerup = g.onpointercancel = () => {
      if (!st) return; st = null; const wr = $('#chartwrap'); P.set.pos = P.set.pos || {};
      P.set.pos[key] = { fx: parseFloat(el.style.left) / wr.clientWidth, fy: parseFloat(el.style.top) / wr.clientHeight }; saveP(); fitMargins();
    };
    g.ondblclick = () => { if (P.set.pos) delete P.set.pos[key]; saveP(); el.style.left = el.style.top = el.style.right = el.style.bottom = el.style.transform = ''; if (key === 'edit') { const d = selDraw(); if (d) placeEdit(d); } };
  }

  // ---------- painting ----------
  function paintOne(ctx, d, sel, pw, ph, hit) {
    const r = RD[d.type]; if (!r || (d.o && d.o.tfs && !d.o.tfs.includes(S.tf))) return;
    const Q = d.pts.map(proj); if (!Q.length || Q.some((q) => !q)) return;
    const col = d.color || DCOL, e = mkEnv(ctx, pw, ph, d); e.hit = hit; e.sel = sel;
    e.base = hit ? [] : dashFor(d.ls || 0, d.w || 1.5);
    ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = hit ? 12 : (d.w || 1.5); ctx.setLineDash(e.base); ctx.lineJoin = 'round'; ctx.lineCap = d.ls === 2 && !hit ? 'round' : 'butt'; ctx.globalAlpha = 1;
    try { r(ctx, Q, d, e); } catch (x) { /* a bad drawing must never break the chart */ }
    ctx.restore();
    if (!hit && e.post.length) { ctx.save(); e.post.forEach((f) => { try { f(); } catch (x) {} }); ctx.restore(); }
    if (sel && !hit && d.type !== 'brush' && d.type !== 'highlighter') {
      // handles: hollow rings like TradingView, a bit bigger for fingers; grey when the drawing is locked
      const hr = touchy ? 6.5 : 5;
      ctx.save(); ctx.fillStyle = chartTheme().bg; ctx.strokeStyle = d.lock ? '#787b86' : isPos(d) ? '#4f8cff' : col; ctx.lineWidth = 2;
      (isPos(d) ? handlePts(d).map(proj).filter(Boolean) : Q).slice(0, 14).forEach((q) => { ctx.beginPath(); ctx.arc(q.x, q.y, hr, 0, 6.3); ctx.fill(); ctx.stroke(); }); ctx.restore();
    }
  }
  function draftPts() {
    const d = dDraft; if (!d) return null; const pts = d.pts.slice(), cur = d.cur || pts[pts.length - 1];
    if (d.n > 0) { while (pts.length < d.n) pts.push(cur); } else if (!(d.n === -1)) pts.push(cur);
    return pts;
  }
  function ovDraw() {
    const cv = $('#ov'), wrap = $('#chartwrap'); if (!cv || !wrap || !chart || !series || !S) return;
    const ps = plotSize(), dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(ps.w * dpr) || cv.height !== Math.round(ps.h * dpr)) { cv.width = Math.round(ps.w * dpr); cv.height = Math.round(ps.h * dpr); cv.style.width = ps.w + 'px'; cv.style.height = ps.h + 'px'; }
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, ps.w, ps.h); axTags = [];
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, ps.pw, ps.ph); ctx.clip();
    if (!S.hideMk) (S.hist || []).forEach((h) => {
      const a = proj({ t: h.t0 * 60, p: h.entry }), b = proj({ t: h.t1 * 60, p: h.exit }); if (!a || !b) return;
      ctx.strokeStyle = h.pnl >= 0 ? '#26a69a' : '#ef5350'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([]);
    });
    (S.draws || []).forEach((d, i) => paintOne(ctx, d, i === dSel, ps.pw, ps.ph));
    const dp = draftPts(); if (dp) paintOne(ctx, { type: dDraft.type, pts: dp, color: DCOL, w: 1.5, text: '' }, true, ps.pw, ps.ph);
    paintOrder(ctx, ps);
    ctx.restore();
    axTags.forEach(([p, bg, fg]) => { const y = yp(p); if (y != null && y > 0 && y < ps.ph) axTag(ctx, p.toFixed(E.DEC), y, bg, fg, ps); });
    ovExtras(ctx, ps);
  }
  function axTag(c, txt, y, bg, fg, ps) {
    c.font = '11px -apple-system,Segoe UI,Roboto,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = bg;
    c.fillRect(ps.pw + 1, y - 8, ps.w - ps.pw - 1, 16); c.fillStyle = fg; c.fillText(txt, ps.pw + (ps.w - ps.pw) / 2, y + 0.5);
  }
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function tlabel(tsec, withDate) {
    const d = new Date(tsec * 1000), hm = String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
    return withDate ? d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + hm : hm;
  }
  const ovOwns = () => dTool !== 'cur' || dGrab || !!dDrag;
  const showXh = () => mx != null && (ovOwns() || (HIST.length && mx > xl(HIST.length - 1) + 2));
  function ovExtras(ctx, ps) {
    const n = HIST.length; if (!n) return;
    if (newsOnChart()) newsFlags(ctx, ps);
    ctx.font = '11px -apple-system,Segoe UI,Roboto,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // time labels to the right of the last real candle (the chart draws none there)
    const x0 = xl(n - 1), x1 = xl(n), bp = x0 != null && x1 != null ? x1 - x0 : 0;
    if (bp > 0.5) {
      let k = 1; const ks = [1, 2, 3, 5, 10, 15, 30, 60, 120, 240]; for (const c of ks) { k = c; if (c * bp >= 78) break; }
      const unit = k * S.tf, lastM = HIST[n - 1].time / 60; let t = (Math.floor(lastM / unit) + 1) * unit, prevDay = Math.floor(lastM / 1440), guard = 0;
      ctx.fillStyle = '#9aa4b2';
      while (guard++ < 60) {
        const x = xl(t2l(t * 60)); if (x == null || x > ps.pw - 14) break;
        if (x > x0 + 28) { const dk = Math.floor(t / 1440); ctx.fillText(tlabel(t * 60, dk !== prevDay), x, ps.ph + 14); prevDay = dk; }
        t += unit;
      }
    }
    // own crosshair readout while a drawing is selected / a tool is active, and over the empty future area
    if (showXh() && mx >= 0 && mx <= ps.pw && my >= 0 && my <= ps.ph) {
      // follows the magnet whenever the point being placed or dragged does (a whole drawing being moved doesn't snap)
      const own = ovOwns(), pt = own && (dDrag ? dDrag.h >= 0 : dTool !== 'cur'), m = pt ? magSnap(mx, my) : null;
      const cx = m ? xl(m.l) : pt ? xl(chart.timeScale().coordinateToLogical(mx)) : mx, cy = m ? yp(m.p) : my; // points sit on whole candles
      const l = chart.timeScale().coordinateToLogical(cx), p = m ? m.p : series.coordinateToPrice(cy);
      if (own) { ctx.save(); ctx.strokeStyle = 'rgba(154,164,178,.55)'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(Math.round(cx) + .5, 0); ctx.lineTo(Math.round(cx) + .5, ps.ph); ctx.moveTo(0, Math.round(cy) + .5); ctx.lineTo(ps.pw, Math.round(cy) + .5); ctx.stroke(); ctx.restore(); }
      const pill = (txt, X, Y) => { const w = ctx.measureText(txt).width + 12; ctx.fillStyle = '#363c4e'; ctx.fillRect(X - w / 2, Y - 9, w, 18); ctx.fillStyle = '#e6edf3'; ctx.fillText(txt, X, Y); };
      if (l != null) { const lab = tlabel(l2t(l), true); const w = ctx.measureText(lab).width + 12; pill(lab, Math.max(w / 2, Math.min(ps.pw - w / 2, cx)), ps.ph + 14); }
      if (p != null && own) pill(p.toFixed(E.DEC), ps.pw + (ps.w - ps.pw) / 2, cy);
    }
  }
  function ovLoop() {
    ovRaf = 0;
    if (!chart || !series || !S || !$('#ov')) return;
    try {
      const lr = chart.timeScale().getVisibleLogicalRange(), n = HIST.length, c = n ? HIST[n - 1].close : 0, w = $('#chartwrap'), man = isManual();
      if (!man && !series.priceScale().options().autoScale) { man = true; viewTouched = true; }
      const ab = $('#c_auto'); if (ab) ab.classList.toggle('on', !man);
      const sig = [lr ? lr.from.toFixed(3) + lr.to.toFixed(3) : '', series.priceToCoordinate(c), series.priceToCoordinate(c + 10), S.cur, n, w.clientWidth, w.clientHeight, dVer, dSel, S.tf, S.hideMk ? 1 : 0, showXh() || (S.draws || []).some((d) => d.o && d.o.show === false) ? Math.round(mx) + ',' + Math.round(my) : '', my != null && my > w.clientHeight - 70 ? 'n' + Math.round(mx) : ''].join('|');
      if (sig !== ovSig) { ovSig = sig; ovDraw(); }
    } catch (e) {}
    ovRaf = requestAnimationFrame(ovLoop);
  }

  // ---------- chart view: remember it, reset it only on request ----------
  let savedView = null, viewTouched = false;
  function setPR(top, bot) { const sp = (top - bot) / 0.78; try { series.priceScale().setVisibleRange({ from: bot - 0.14 * sp, to: top + 0.08 * sp }); } catch (e) {} }
  function getPR() {
    try { const vr = series.priceScale().getVisibleRange(); if (vr && isFinite(vr.from) && isFinite(vr.to) && vr.to > vr.from) return { top: vr.to, bot: vr.from }; } catch (e) {}
    const ph = plotSize().ph; return { top: series.coordinateToPrice(ph * 0.08), bot: series.coordinateToPrice(ph * 0.86) };
  }

  const isManual = () => man;
  function captureView() {
    if (!chart || !series || !S || !HIST.length) return null;
    try {
      const lr = chart.timeScale().getVisibleLogicalRange(); if (!lr) return null;
      return { key: S.vid, tfSec: S.tf * 60, edgeT: l2t(lr.to), span: lr.to - lr.from, manual: isManual(), top: getPR().top, bot: getPR().bot, k: PZ.k, off: PZ.off, touched: viewTouched };
    } catch (e) { return null; }
  }
  function applyView(v) {
    // Same timeframe: restore exactly. Different timeframe: keep the same number of
    // bars on screen (converting by time made 15m -> 1m show ~900 hair-thin candles)
    // and never leave the right edge more than a few bars past the newest candle.
    const sameTf = !v.tfSec || v.tfSec === S.tf * 60;
    let l1 = t2l(v.edgeT), span = Math.max(10, Math.min(900, v.span));
    if (!sameTf) { span = Math.max(20, Math.min(300, v.span)); l1 = Math.min(l1, HIST.length - 1 + 6); if (l1 - span < -6) l1 = Math.min(HIST.length - 1 + 6, span - 6); }
    man = !!v.manual && sameTf;
    chart.timeScale().setVisibleLogicalRange({ from: l1 - span, to: l1 });
    if (man && v.top != null && v.bot != null && isFinite(v.top) && isFinite(v.bot) && v.top > v.bot) { try { series.priceScale().setVisibleRange({ from: v.bot, to: v.top }); } catch (e) {} }
    else { PZ.k = v.k || 1; PZ.off = v.off || 0; try { series.priceScale().applyOptions({ autoScale: true }); } catch (e) {} }
    viewTouched = !!v.touched;
  }
  function setManual(on) {
    man = on;
    try { series.priceScale().applyOptions({ autoScale: !on }); } catch (e) {}
    if (!on) { PZ.k = 1; PZ.off = 0; setDirty(); }
  }
  function resetView() {
    viewTouched = false; setManual(false); PZ.k = 1; PZ.off = 0;
    chart.timeScale().applyOptions({ barSpacing: 9 });
    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, HIST.length - 60), to: HIST.length + 6 });
    setDirty(); toast('Chart reset');
  }

  // ---------- hit testing: render each drawing thick on an offscreen canvas ----------
  let hcv = null;
  function hitTest(x, y) {
    const ds = S.draws || []; if (!ds.length) return null;
    if (dSel != null && ds[dSel] && !ds[dSel].lock && !/^(brush|highlighter)$/.test(ds[dSel].type)) {
      const Q = handlePts(ds[dSel]).map(proj), R = touchy ? 22 : 14;
      for (let k = 0; k < Q.length; k++) if (Q[k] && Math.hypot(x - Q[k].x, y - Q[k].y) < R) return { i: dSel, h: k };
    }
    const ps = plotSize(); hcv = hcv || document.createElement('canvas');
    if (hcv.width !== Math.round(ps.w) || hcv.height !== Math.round(ps.h)) { hcv.width = Math.round(ps.w); hcv.height = Math.round(ps.h); }
    const hc = hcv.getContext('2d', { willReadFrequently: true });
    for (let i = ds.length - 1; i >= 0; i--) {
      hc.setTransform(1, 0, 0, 1, 0, 0); hc.clearRect(0, 0, hcv.width, hcv.height);
      paintOne(hc, ds[i], false, ps.pw, ps.ph, true);
      if (x >= 0 && y >= 0 && x < hcv.width && y < hcv.height && hc.getImageData(Math.round(x), Math.round(y), 1, 1).data[3] > 0) return { i, h: -1 };
    }
    return null;
  }
  function localXY(e) { const r = $('#chartwrap').getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function inPlot(x, y) { const ps = plotSize(); return x >= 0 && y >= 0 && x <= ps.pw && y <= ps.ph; }
  const isPos = (d) => d.type === 'longpos' || d.type === 'shortpos';

  // ---------- creating drawings ----------
  function addDraw(o) {
    S.draws = S.draws || []; o.color = o.color || DCOL; o.w = o.w || 1.5; S.draws.push(o); dSel = S.draws.length - 1; saveP();
    dTool = 'cur'; dGrab = touchy; setDirty(); drawTb(); drawFav(); setOvMode();
  }
  function askText(def) { const t = window.prompt('Text', def || ''); return t == null ? null : t.trim(); }
  function finishDraft() {
    const d = dDraft; dDraft = null; if (!d) return;
    let pts = d.pts.map((q) => ({ t: q.t, p: q.p }));
    const need = d.n > 0 ? d.n : 2;
    if (pts.length < need) { dTool = 'cur'; setDirty(); drawTb(); drawFav(); setOvMode(); return; }
    const o = { type: d.type, pts };
    if (d.type === 'callout' || d.type === 'pricenote') { const t = askText(''); if (t == null) { dTool = 'cur'; setDirty(); drawTb(); setOvMode(); return; } o.text = t; }
    addDraw(o);
  }
  function startDraft(u, e, ov) {
    const tl = TOOL[dTool], n = tl.n;
    if (n === 1) {
      if (dTool === 'longpos' || dTool === 'shortpos') {
        const dir = dTool === 'longpos' ? 1 : -1, dist = defaultDist(), t1 = l2t(u.l + 30);
        addDraw({ type: dTool, o: Object.assign({}, P.set.posDef), pts: [{ t: u.t, p: u.p }, { t: t1, p: E.rp(u.p + dir * dist * Math.max(1, P.plan.risk.minRR)) }, { t: t1, p: E.rp(u.p - dir * dist) }] }); return;
      }
      const o = { type: dTool, pts: [{ t: u.t, p: u.p }] };
      if (TEXTY[dTool]) { const t = askText(''); if (!t) { dTool = 'cur'; drawTb(); setOvMode(); return; } o.text = t; }
      addDraw(o); return;
    }
    dDraft = { type: dTool, n, pts: [u], cur: u, sx: e.clientX, sy: e.clientY, fresh: true }; setDirty();
    try { ov.setPointerCapture(e.pointerId); } catch (x) {}
  }
  function bindDraw() {
    const ov = $('#ov'), wrap = $('#chartwrap');
    ov.addEventListener('pointerdown', (e) => {
      const { x, y } = localXY(e); e.preventDefault(); e.stopPropagation();
      if (dTool !== 'cur') {
        const u = unproj(x, y, true); if (!u || !inPlot(x, y)) return;
        if (!dDraft) { startDraft(u, e, ov); return; }
        if (dDraft.n === 0) {
          const q = proj(dDraft.pts[dDraft.pts.length - 1]); if (q && Math.hypot(q.x - x, q.y - y) < 9) { finishDraft(); return; }
          dDraft.pts.push(u);
        } else { dDraft.pts.push(u); if (dDraft.pts.length >= dDraft.n) { finishDraft(); return; } }
        dDraft.fresh = false; dDraft.cur = u; setDirty(); return;
      }
      // pick up / reshape the selected drawing
      const h = hitTest(x, y);
      if (!h) { dSel = null; dGrab = false; setDirty(); drawTb(); setOvMode(); return; }
      dSel = h.i; const d = S.draws[h.i], u = unproj(x, y);
      if (d.lock) { dGrab = false; setOvMode(); setDirty(); drawTb(); return; }
      dDrag = { i: h.i, h: h.h, l0: u ? u.l : 0, p0: u ? u.p : 0, orig: d.pts.map((q) => ({ t: q.t, p: q.p })), moved: false };
      try { ov.setPointerCapture(e.pointerId); } catch (x2) {} setDirty(); drawTb();
    });
    ov.addEventListener('pointermove', (e) => {
      const { x, y } = localXY(e);
      if (dDraft) {
        const u = unproj(x, y, true); if (!u) return; dDraft.cur = u;
        if (dDraft.n === -1 && e.buttons) { const q = proj(dDraft.pts[dDraft.pts.length - 1]); if (!q || Math.hypot(q.x - x, q.y - y) > 3) dDraft.pts.push(u); }
        setDirty(); return;
      }
      if (dDrag) {
        const u = unproj(x, y, dDrag.h >= 0); if (!u) return; const d = S.draws[dDrag.i]; if (!d) return; dDrag.moved = true;
        if (dDrag.h >= 0) {
          if (isPos(d)) {
            dragPos(d, dDrag.h, u);
          } else d.pts[dDrag.h] = { t: u.t, p: u.p };
        } else { const dl = u.l - dDrag.l0, dp = u.p - dDrag.p0; d.pts = dDrag.orig.map((q) => ({ t: l2t(t2l(q.t) + dl), p: E.rp(q.p + dp) })); }
        setDirty();
      }
    });
    const up = (e) => {
      if (dDraft && dDraft.fresh) {
        dDraft.fresh = false;
        if (dDraft.n === -1) { finishDraft(); return; }
        if (dDraft.pts.length === 1 && Math.hypot(e.clientX - dDraft.sx, e.clientY - dDraft.sy) > 8) {
          dDraft.pts.push(dDraft.cur); if (dDraft.n > 0 && dDraft.pts.length >= dDraft.n) finishDraft();
        }
        return;
      }
      if (dDrag) { const m = dDrag.moved; dDrag = null; if (m) saveP(); setDirty(); }
    };
    ov.addEventListener('pointerup', up); ov.addEventListener('pointercancel', () => { dDrag = null; });
    ov.addEventListener('dblclick', () => { if (dDraft && dDraft.n === 0) finishDraft(); });
    wrap.addEventListener('pointerdown', (e) => { touchy = e.pointerType !== 'mouse'; if (!e.target.closest('#dedit,#depop')) { dTap = localXY(e); mx = dTap.x; my = dTap.y; } }, true);
    // cursor mode with a mouse: click a drawing to pick it up
    wrap.addEventListener('pointerdown', (e) => {
      if (e.button === 2 || e.target.closest('#opanel,#oppick,#dtb,#dedit,#depop,#favis,#toolpanel,#qnote,.island,.hd,.spw,#c_auto,#ctxm')) return;
      if (dTool !== 'cur' || dGrab || e.target === ov) return;
      const { x, y } = localXY(e), h = (S.draws || []).length ? hitTest(x, y) : null;
      if (!h) { if (dSel != null) { dSel = null; setDirty(); drawTb(); } return; }
      dSel = h.i; dGrab = e.pointerType !== 'mouse' && !S.draws[h.i].lock; setOvMode(); setDirty(); drawTb();
      if (e.pointerType === 'mouse' && !S.draws[h.i].lock) {
        e.preventDefault(); e.stopImmediatePropagation();
        const u = unproj(x, y), d = S.draws[h.i];
        dDrag = { i: h.i, h: h.h, l0: u ? u.l : 0, p0: u ? u.p : 0, orig: d.pts.map((q) => ({ t: q.t, p: q.p })), moved: false };
        try { ov.setPointerCapture(e.pointerId); } catch (x2) {}
      }
    }, true);
    // dragging the plot or the price axis vertically unlocks the price scale (stays until you reset it)
    wrap.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('#opanel,#oppick,#dtb,#dedit,#depop,#favis,#toolpanel,#qnote,.island,.hd,.spw,#c_auto,#ctxm') || e.target === ov) return;
      viewTouched = true;
      const rr = wrap.getBoundingClientRect(); let pw2 = 56; try { pw2 = chart.priceScale('right').width(); } catch (x2) {}
      const onAxis = e.clientX - rr.left >= rr.width - pw2 && e.clientY - rr.top < rr.height - 26;
      gs = onAxis ? { y: e.clientY, x: e.clientX } : null;
    }, true);
    if (!docBound) {
      docBound = true;
      document.addEventListener('pointermove', (e) => { if (gs && (e.buttons & 1) && Math.abs(e.clientY - gs.y) > 3) { gs = null; viewTouched = true; if (chart && !isManual()) { man = true; } } });
      document.addEventListener('pointerup', () => { gs = null; });
    }
    // double-click the price axis: back to auto-fit (TradingView)
    wrap.addEventListener('dblclick', (e) => {
      const rr = wrap.getBoundingClientRect(); let pw2 = 56; try { pw2 = chart.priceScale('right').width(); } catch (x2) {}
      if (e.clientX - rr.left >= rr.width - pw2 && e.clientY - rr.top < rr.height - 26 && chart) { setManual(false); series.priceScale().applyOptions({ autoScale: true }); setDirty(); }
    }, true);
    wrap.addEventListener('pointermove', (e) => { const q = localXY(e); mx = q.x; my = q.y; }, true);
    wrap.addEventListener('pointerleave', () => { mx = null; my = null; }, true);
    // wheel over the price axis: zoom the price scale (shift = pan up/down)
    wrap.addEventListener('wheel', (e) => {
      if (!chart || !series || e.target.closest('#opanel')) return;
      const r = wrap.getBoundingClientRect(); let pw = 56; try { pw = chart.priceScale('right').width(); } catch (x2) {}
      if (e.clientX - r.left < r.width - pw) { viewTouched = true; return; }
      e.preventDefault(); e.stopPropagation(); viewTouched = true;
      // mouse wheel = big rare clicks; trackpad = many tiny events plus momentum. Accumulate and apply once per frame.
      const raw = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      const pad = e.deltaMode === 0 && Math.abs(e.deltaY) < 50 && !Number.isInteger(e.deltaY / 100);
      wAcc.dy += Math.max(-40, Math.min(40, raw)) * (pad ? 0.35 : 1); wAcc.shift = e.shiftKey;
      if (!wAcc.raf) wAcc.raf = requestAnimationFrame(() => {
        wAcc.raf = 0; const dy = Math.max(-40, Math.min(40, wAcc.dy)); wAcc.dy = 0; if (!chart || !series || Math.abs(dy) < 0.05) return;
        if (isManual()) {
          const pr = getPR(), top = pr.top, bot = pr.bot;
          if (top != null && bot != null) {
            let c = (top + bot) / 2, hh = (top - bot) / 2;
            if (wAcc.shift) c -= dy * 0.0008 * (top - bot); else hh *= Math.exp(dy * 0.0016);
            try { series.priceScale().setVisibleRange({ from: c - hh, to: c + hh }); } catch (x3) {}
          }
        } else {
          if (wAcc.shift) PZ.off = Math.max(-3, Math.min(3, PZ.off - dy * 0.0008));
          else PZ.k = Math.max(0.15, Math.min(12, PZ.k * Math.exp(dy * 0.0016)));
          series.priceScale().applyOptions({ autoScale: true });
        }
        setDirty();
      });
    }, { capture: true, passive: false });
    
    // right-click menu
    wrap.addEventListener('contextmenu', (e) => { if (e.target.closest('#opanel')) return; e.preventDefault(); const { x, y } = localXY(e); openCtx(x, y); });
    wrap.addEventListener('pointerdown', (e) => { if (!e.target.closest('#ctxm')) closeCtx(); }, true);
  }

  // ---------- right-click menu ----------
  function closeCtx() { const m = $('#ctxm'); if (m) m.classList.remove('on'); }
  function openCtx(x, y) {
    const m = $('#ctxm'); if (!m || !S) return;
    const nd = (S.draws || []).length, nh = (S.hist || []).length + (S.open ? 1 : 0);
    const items = [['reset', 'Reset chart view', 1], ['clrd', 'Remove all drawings' + (nd ? ' (' + nd + ')' : ''), nd],
      ['clrp', 'Remove position drawings', (S.draws || []).some(isPos)], ['mk', S.hideMk ? 'Show buy / sell markers' : 'Hide buy / sell markers', nh]];
    m.innerHTML = items.map((it) => '<button data-cx="' + it[0] + '"' + (it[2] ? '' : ' class="dis"') + '>' + it[1] + '</button>').join('');
    m.classList.add('on'); const w = $('#chartwrap'); m.style.left = Math.min(x, w.clientWidth - 220) + 'px'; m.style.top = Math.min(y, w.clientHeight - 170) + 'px';
    m.querySelectorAll('[data-cx]').forEach((b) => (b.onclick = () => {
      const k = b.dataset.cx; if (b.classList.contains('dis')) return; closeCtx();
      if (k === 'reset') resetView();
      else if (k === 'clrd') { if (confirm('Remove all drawings?')) { S.draws = []; dSel = null; dGrab = false; saveP(); setDirty(); drawTb(); setOvMode(); } }
      else if (k === 'clrp') { S.draws = (S.draws || []).filter((d) => !isPos(d)); dSel = null; dGrab = false; saveP(); setDirty(); drawTb(); setOvMode(); }
      else if (k === 'mk') { S.hideMk = !S.hideMk; saveP(); refreshMarkers(); }
    }));
  }

  // ---------- quick notes during a session ----------
  function noteModal() {
    pause();
    const list = (S.notes || []).slice(-3).reverse().map((n) => '<div class="muted sm">' + fdate(n.t).slice(5, 16) + ' &middot; ' + esc(n.text) + '</div>').join('');
    modal('<h3>Quick note</h3><p class="muted sm">Anything worth remembering from this session?</p><textarea id="qn_t" rows="4" placeholder="What did you notice?"></textarea>' +
      (list ? '<h4>Recent</h4>' + list : '') + '<div class="tbtns"><button class="ghost2" id="qn_c">Cancel</button><button class="buy" id="qn_s">Save</button></div>');
    setTimeout(() => { const t = $('#qn_t'); if (t) t.focus(); }, 50);
    $('#qn_c').onclick = closeModal;
    $('#qn_s').onclick = () => {
      const t = $('#qn_t').value.trim(); if (!t) { closeModal(); return; }
      S.notes = S.notes || []; S.notes.push({ t: E.t(S.cur), px: E.close(S.cur), text: t, at: Date.now() }); saveP(); closeModal(); refreshMarkers(); toast('Note saved'); qEvent('note');
    };
  }

  // Quick notes can be connected to a long/short drawing. qnD = the drawing the open note is connected to.
  let qnD = null, qnSel = null;
  const qnText = (d) => (d.type === 'longpos' ? 'Long ' : 'Short ') + d.pts[0].p.toFixed(E.DEC);
  function noteLinks() {
    const box = $('#qn_lk'); if (!box || !S) return;
    const L = (S.draws || []).filter(isPos).reverse().slice(0, 12), sel = selDraw();
    if (sel !== qnSel) { qnSel = sel; if (sel && isPos(sel)) qnD = sel; } // tapping a drawing while writing connects it
    if (qnD && !L.includes(qnD)) qnD = null;
    box.hidden = !L.length; if (!L.length) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="qnch"><span>Connect to</span>' + L.map((d, i) => '<button data-qk="' + i + '" class="' + (d === qnD ? 'on' : '') + '">' + qnText(d) + '</button>').join('') + '</div><button class="qnsv">Save</button>';
    box.querySelectorAll('[data-qk]').forEach((b) => (b.onclick = () => { const d = L[+b.dataset.qk]; qnD = qnD === d ? null : d; noteLinks(); }));
    box.querySelector('.qnsv').onclick = () => { const ta = $('#qn_ta'); if (!ta.value.trim()) { toast('Write the note first'); ta.focus(); return; } closeNote(); };
  }
  function saveQNote(text) {
    const t = String(text || '').trim(); if (!t || !S) return false;
    const n = { t: E.t(S.cur), px: E.close(S.cur), text: t, at: Date.now(), vid: S.vid, g: 1 }, d = qnD && (S.draws || []).includes(qnD) ? qnD : null;
    if (d) { n.d = shDraw(d); d.note = t; setDirty(); }
    S.notes = S.notes || []; S.notes.push(n); P.qnotes = P.qnotes || []; P.qnotes.push(n); if (P.qnotes.length > 1000) P.qnotes.shift(); saveP(); toast(d ? 'Note connected' : 'Note saved'); qEvent('note', { draw: d }); return true;
  }
  function closeNote() {
    const el = $('#qnote'); if (!el) return; const ta = $('#qn_ta');
    if (ta) saveQNote(ta.value);
    qnD = null; el.remove(); const b = $('#c_note'); if (b) b.classList.remove('on');
  }
  function noteOn(d) { // the note button on a drawing's toolbar
    if (!$('#qnote')) toggleNote(); qnD = d; noteLinks(); const ta = $('#qn_ta'); if (ta) ta.focus();
  }
  function toggleNote() {
    if (!S) return; if ($('#qnote')) { closeNote(); return; }
    const wrap = $('#chartwrap'); if (!wrap) return;
    const el = document.createElement('div'); el.id = 'qnote'; el.className = 'qnote';
    el.innerHTML = '<div class="grip" title="Drag to move">' + UI.grip + '</div><textarea id="qn_ta" rows="4" placeholder="Note. Enter saves, Shift+Enter new line, Esc closes"></textarea><div class="qnlk" id="qn_lk" hidden></div>';
    wrap.appendChild(el); qnD = qnSel = null; noteLinks(); const b = $('#c_note'); if (b) b.classList.add('on');
    bindGrip(el.querySelector('.grip'), el, 'note'); placeMovable('note');
    const ta = $('#qn_ta');
    ta.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const lk = !!qnD; if (saveQNote(ta.value)) { ta.value = ''; if (lk) { closeNote(); return; } ta.placeholder = 'Saved. Next note...'; } }
      else if (e.key === 'Escape') { e.preventDefault(); closeNote(); }
    });
    ['pointerdown', 'wheel'].forEach((ev) => ta.addEventListener(ev, (e) => e.stopPropagation()));
    setTimeout(() => ta.focus(), 30);
  }

  // ---------- keyboard shortcuts ----------
  let kbCapture = null;
  const clickEl = (s) => { const el = $(s); if (el) el.click(); };
  const ACTIONS = [
    ['next', 'Next candle', () => clickEl('#c_next')], ['play', 'Play / pause', () => clickEl('#c_play')], ['sesh', 'Next session', () => clickEl('#c_sess')],
    ['speed', 'Cycle playback speed', () => { speedI = (speedI + 1) % SPEEDS.length; const b = $('#c_speed'); if (b) b.innerHTML = SPEEDS[speedI] + 'x &#9662;'; if (timer) { pause(); play(); } toast('Speed ' + SPEEDS[speedI] + 'x'); }],
    ['buy', 'Buy', () => clickEl('#b_buy')], ['sell', 'Sell', () => clickEl('#b_sell')], ['close', 'Close trade', () => clickEl('#b_close')], ['stops', 'Edit SL / TP', () => clickEl('#b_edit')],
    ['end', 'End session', () => clickEl('#c_end')], ['hist', 'Session trades', () => clickEl('#c_hist')], ['ind', 'Indicators', () => clickEl('#c_ind')], ['note', 'Quick note', () => clickEl('#c_note')],
    ['reset', 'Reset chart view', () => { if (chart) resetView(); }], ['tools', 'Drawing tools list', () => { const rp = $('.rp'); if (!rp || !chart) return; rp.classList.add('dopen'); drawToolPanel(); rp.classList.add('dtopen'); }], ['cursor', 'Cursor', () => { if (chart) pickTool('cur'); }],
    ['magnet', 'Cycle magnet', () => { if (chart) cycleMagnet(); }], ['del', 'Delete selected drawing', () => { if (chart) delSel(); }], ['clrd', 'Remove all drawings', () => { if (chart && (S.draws || []).length && confirm('Remove all drawings?')) { S.draws = []; dSel = null; dGrab = false; saveP(); setDirty(); drawTb(); setOvMode(); } }],
    ['tfup', 'Next timeframe up', () => { const i = TFS.findIndex((t) => t[0] === S.tf); if (i < TFS.length - 1) setTF(TFS[i + 1][0]); }], ['tfdn', 'Next timeframe down', () => { const i = TFS.findIndex((t) => t[0] === S.tf); if (i > 0) setTF(TFS[i - 1][0]); }],
  ].concat(TFS.map((t) => ['tf' + t[0], 'Timeframe ' + t[1], () => setTF(t[0])]))
    .concat([['tabReplay', 'Go to Replay', () => showTab('replay')], ['tabStats', 'Go to Stats', () => showTab('stats')], ['tabPlan', 'Go to Plan', () => showTab('plan')], ['tabSettings', 'Go to Settings', () => showTab('settings')]]);
  const KDEF = { next: 'ArrowRight', play: 'Space', sesh: 'Shift+ArrowRight', note: 'KeyN', reset: 'KeyR', del: 'Delete' };
  const keysMap = () => Object.assign({}, KDEF, (P && P.set && P.set.keys) || {});
  function comboOf(e) {
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return null;
    return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + e.code;
  }
  const comboLabel = (c) => (c ? c.split('+').map((p) => ({ ArrowRight: '\u2192', ArrowLeft: '\u2190', ArrowUp: '\u2191', ArrowDown: '\u2193', Space: 'Space' }[p] || p.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num '))).join(' + ') : 'Not set');
  function onKey(e) {
    if (kbCapture) {
      e.preventDefault(); e.stopPropagation(); const c = comboOf(e); if (!c) return;
      const id = kbCapture; kbCapture = null; P.set.keys = P.set.keys || {};
      if (c === 'Escape') { /* cancel */ } else if (c === 'Backspace' || c === 'Delete') P.set.keys[id] = '';
      else { const km = keysMap(); Object.keys(km).forEach((k) => { if (km[k] === c && k !== id) P.set.keys[k] = ''; }); P.set.keys[id] = c; }
      saveP(); renderSettings(); return;
    }
    if (!P || !P.plan) return;
    const tg = e.target && e.target.tagName; if (/INPUT|TEXTAREA|SELECT/.test(tg || '')) return;
    const mo = $('#modal'); if (mo && mo.classList.contains('on')) return;
    if (e.key === 'Escape') { if (chart) { dDraft = null; dTool = 'cur'; dSel = null; dGrab = false; closeCtx(); const p = $('#toolpanel'); if (p) p.classList.remove('on'); setDirty(); drawTb(); drawFav(); setOvMode(); } return; }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.code === 'KeyZ' || e.code === 'KeyY') && S && tab === 'replay' && chart) { e.preventDefault(); undoRedo(e.code === 'KeyY' || e.shiftKey); return; }
    if (e.key === 'Enter' && dDraft && dDraft.n === 0) { e.preventDefault(); finishDraft(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && chart && dSel != null) { e.preventDefault(); delSel(); return; }
    const c = comboOf(e); if (!c) return;
    const km = keysMap(), a = ACTIONS.find((x) => km[x[0]] === c); if (!a) return;
    const isTab = /^tab/.test(a[0]); if (!isTab && !(S && tab === 'replay' && chart)) return;
    e.preventDefault(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); a[2]();
  }
  function kbCardHtml() {
    const km = keysMap();
    if (!kbOpen && kbCapture == null) return '<div class="card"><b>Keyboard shortcuts</b><p class="muted sm">For laptops and tablets with a keyboard.</p><button class="btn ghost" id="kb_show">Show shortcuts</button></div>';
    return '<div class="card"><b>Keyboard shortcuts</b><p class="muted sm">Click a button, then press the key you want. Backspace clears, Esc cancels.</p>' +
      ACTIONS.map((a) => '<div class="kbrow"><span>' + a[1] + '</span><button class="kbb' + (kbCapture === a[0] ? ' cap' : '') + '" data-kb="' + a[0] + '">' + (kbCapture === a[0] ? 'Press a key\u2026' : comboLabel(km[a[0]])) + '</button></div>').join('') +
      '<button class="btn ghost" id="kb_reset" style="margin-top:12px">Reset shortcuts to default</button></div>';
  }
  // Collapsed by default: ~40 rows of laptop shortcuts are noise on a phone.
  let kbOpen = typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches;
  function bindKbUI() {
    const sh = $('#kb_show'); if (sh) sh.onclick = () => { kbOpen = true; renderSettings(); };
    document.querySelectorAll('[data-kb]').forEach((b) => (b.onclick = () => { kbCapture = b.dataset.kb; renderSettings(); }));
    const r = $('#kb_reset'); if (r) r.onclick = () => { P.set.keys = {}; kbCapture = null; saveP(); renderSettings(); };
  }

  // ---------- news in the session: menu list, chart dots, heads-up ----------
  const newsLvl = () => (P.set && P.set.newsLvl) || 'all';
  const newsOnChart = () => !(P.set && P.set.newsChart === false);
  const NCOL = { high: '#ef5350', med: '#f0a03c', low: '#8a93a3' }, NIMPN = { high: 'High', med: 'Medium', low: 'Low' };
  const NDOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const hm = (t) => { const m = ((t % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const inTxt = (m) => (m < 60 ? 'in ' + m + ' min' : 'in ' + Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : ''));
  function drawNewsList() {
    const box = $('#h_news'); if (!box || !S) return;
    const t = E.t(S.cur), d0 = Math.floor(t / 1440) * 1440, lv = newsLvl(), ev = newsIn(d0, d0 + 1439, lv);
    let h;
    if (!newsCovered(t)) h = '<p class="nempty">No calendar for this date yet.</p>';
    else if (!ev.length) { const nx = newsIn(t + 1, t + 14 * 1440, lv)[0]; h = '<p class="nempty">Nothing scheduled today.' + (nx ? '<br>Next: ' + esc(nx.name) + ', ' + NDOW[new Date(nx.t * 60000).getUTCDay()] + ' ' + hm(nx.t) : '') + '</p>'; }
    else h = ev.map((e) => { const m = e.t - t, st = m > 0 ? inTxt(m) : m > -3 ? 'now' : 'released'; return '<div class="nrow' + (m <= -3 ? ' past' : m <= 30 ? ' soon' : '') + '"><i class="ndot ' + e.imp + '" title="' + NIMPN[e.imp] + ' impact"></i><span class="ntm">' + hm(e.t) + '</span><span class="nnm">' + esc(e.name) + '</span><em>' + st + '</em></div>'; }).join('');
    if (box.innerHTML !== h) box.innerHTML = h;
  }
  function drawNewsSet() {
    const b = $('#h_nset'), o = $('#nw_opt'); if (!b) return; const lv = newsLvl();
    b.innerHTML = '<div class="dmag"><span>Show</span><div class="segs">' + [['high', 'High'], ['all', '+ Medium'], ['low', 'All']].map((x) => '<button data-nl="' + x[0] + '" class="' + (lv === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div></div>' +
      '<label class="dtog"><span>News on chart</span><input type="checkbox" id="nw_ch"' + (newsOnChart() ? ' checked' : '') + '><i></i></label>' +
      '<label class="dtog"><span>Pause before big news</span><input type="checkbox" id="nw_pz"' + (P.set.newsPause ? ' checked' : '') + '><i></i></label>';
    b.querySelectorAll('[data-nl]').forEach((x) => (x.onclick = () => { P.set.newsLvl = x.dataset.nl; saveP(); drawNewsSet(); drawNewsList(); setDirty(); }));
    $('#nw_ch').onchange = (e) => { P.set.newsChart = e.target.checked; saveP(); setDirty(); };
    $('#nw_pz').onchange = (e) => { P.set.newsPause = e.target.checked; saveP(); };
    if (o) o.onclick = () => { b.hidden = !b.hidden; o.classList.toggle('on', !b.hidden); };
  }
  // dots along the bottom of the chart: filled = released, hollow = coming up; hover shows the names
  function newsFlags(ctx, ps) {
    const lr = chart.timeScale().getVisibleLogicalRange(); if (!lr) return;
    const ev = newsIn(Math.floor(l2t(lr.from) / 60), Math.ceil(l2t(lr.to) / 60), newsLvl()); if (!ev.length) return;
    const now = E.t(S.cur), y = ps.ph - 10, groups = []; let lastX = -99, hov = null;
    ev.forEach((e) => { const g = groups[groups.length - 1]; if (g && g.t === e.t) g.e.push(e); else groups.push({ t: e.t, e: [e] }); });
    ctx.save(); ctx.font = '10px -apple-system,Segoe UI,Roboto,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    groups.forEach((g) => {
      const x = xl(t2l(g.t * 60)); if (x == null || x < 5 || x > ps.pw - 5) return;
      const top = g.e.reduce((p, c) => (NEWS_IMP[c.imp] > NEWS_IMP[p.imp] ? c : p)), col = NCOL[top.imp], fut = g.t > now;
      if (fut && top.imp === 'high') { ctx.strokeStyle = 'rgba(239,83,80,.28)'; ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, y - 20); ctx.stroke(); ctx.setLineDash([]); }
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 6.3);
      if (fut) { ctx.fillStyle = chartTheme().bg; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.stroke(); } else { ctx.fillStyle = col; ctx.fill(); }
      if (x - lastX > 44) { ctx.fillStyle = '#9aa4b2'; ctx.fillText(top.short + (g.e.length > 1 ? ' +' + (g.e.length - 1) : ''), x, y - 13); lastX = x; }
      if (mx != null && my != null && Math.abs(mx - x) < 10 && my > y - 24 && my < y + 12) hov = { x, g };
    });
    if (hov) {
      const lines = hov.g.e.map((e) => e.name), head = hm(hov.g.t) + ' UTC', w = Math.max(ctx.measureText(head).width, ...lines.map((l) => ctx.measureText(l).width)) + 16, hh = 18 + lines.length * 14;
      const bx = Math.max(2, Math.min(ps.pw - w - 2, hov.x - w / 2)), by = y - 22 - hh;
      ctx.fillStyle = 'rgba(30,34,40,.96)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx, by, w, hh, 8); else ctx.rect(bx, by, w, hh); ctx.fill();
      ctx.textAlign = 'left'; ctx.fillStyle = '#9aa4b2'; ctx.fillText(head, bx + 8, by + 10);
      ctx.fillStyle = '#e6edf3'; lines.forEach((l, i) => ctx.fillText(l, bx + 8, by + 24 + i * 14));
    }
    ctx.restore();
  }
  // a heads-up 5 minutes before high-impact news, and an optional pause 2 minutes before
  function newsTick(tA) {
    const tB = E.t(S.cur); if (tB <= tA || tB - tA > 2880) return;
    for (const e of newsIn(tA + 1, tB + 5, 'high')) {
      if (P.set.newsPause && e.t - 2 > tA && e.t - 2 <= tB) { pause(); toast(e.name + ' at ' + hm(e.t) + ' UTC. Paused.'); return; }
      if (e.t - 5 > tA && e.t - 5 <= tB) { toast(e.name + ' in 5 min'); return; }
    }
  }

  // ---------- trade markers + session history ----------
  function refreshMarkers() {
    if (!mkApi || !S) return;
    const tf = S.tf * 60, first = HIST.length ? HIST[0].time : 0, ms = [];
    const bt = (m) => Math.floor(m * 60 / tf) * tf;
    (S.hist || []).forEach((h) => {
      const te = bt(h.t0), tx = bt(h.t1), buy = h.dir > 0;
      if (te >= first) ms.push({ time: te, position: buy ? 'belowBar' : 'aboveBar', color: buy ? '#26a69a' : '#ef5350', shape: buy ? 'arrowUp' : 'arrowDown', text: buy ? 'Buy' : 'Sell' });
      if (tx >= first) ms.push({ time: tx, position: buy ? 'aboveBar' : 'belowBar', color: h.pnl >= 0 ? '#26a69a' : '#ef5350', shape: 'circle', text: (h.pnl >= 0 ? '+' : '-') + '$' + Math.abs(h.pnl).toFixed(2) });
    });
    const o = S.open;
    if (o && bt(o.t0) >= first) ms.push({ time: bt(o.t0), position: o.dir > 0 ? 'belowBar' : 'aboveBar', color: '#e6c14b', shape: o.dir > 0 ? 'arrowUp' : 'arrowDown', text: o.dir > 0 ? 'Buy' : 'Sell' });
    ms.sort((a, b) => a.time - b.time);
    if (S.hideMk) ms.length = 0;
    try { mkApi.setMarkers(ms); } catch (e) {}
    setDirty();
  }
  function recordHist(t, sc) {
    S.hist = S.hist || [];
    const rec = { id: t.id, at: Date.now(), t0: t.t0, t1: t.t1, dir: t.dir, entry: t.entry, exit: t.exit, units: t.units, pnl: t.pnl, r: t.r, reason: t.reason, score: sc ? sc.total : null, max: sc ? sc.max : null, onplan: sc ? !sc.mistake : null, mood: t.mood || null, moodTxt: t.moodTxt || null,
      stp: t.sl != null ? 1 : 0, wd: t.widened ? 1 : 0, rp: +t.riskPct || 0 }; // had a stop, widened it, risk %: rank S habits (sHabits)
    S.hist.push(rec);
    P.tlog = P.tlog || []; if (!P.tlog.some((x) => x.id === rec.id)) { P.tlog.push(Object.assign({}, rec, { acct: S.acct || null, mode: S.jmode || 'trade', sid: S.vid })); if (P.tlog.length > 5000) P.tlog.shift(); }
    const ac = AC(); if (ac) { ac.tr = ac.tr || []; if (!ac.tr.some((x) => x.id === rec.id)) ac.tr.push({ id: rec.id, t1: rec.t1, pnl: rec.pnl, r: rec.r }); }
    refreshMarkers();
  }
  function openHistory() {
    const H = S.hist || [], o = S.open, net = S.balance - S.startBal;
    const row = (h, tag) => '<div class="card hrow"><div class="jt"><b>' + (h.dir > 0 ? 'LONG' : 'SHORT') + '</b> <span class="muted sm">' + fdate(h.t0).slice(5, 16) + '</span>' + (tag ? '<span class="sc">' + tag + '</span>' : '<span class="muted sm" style="margin-left:auto">' + h.reason + '</span>') + '</div>' +
      '<div class="muted sm">' + h.entry.toFixed(E.DEC) + (h.exit != null ? ' &rarr; ' + h.exit.toFixed(E.DEC) : '') + ' &middot; ' + h.units + ' ' + E.UNIT + '</div>' +
      (h.pnl != null ? '<div class="' + (h.pnl >= 0 ? 'up' : 'dn') + '">' + fmt(h.pnl) + ' (' + h.r.toFixed(2) + 'R)</div>' : '') + '</div>';
    let h = '<h3>Session trades</h3><div class="srow"><span>Closed trades</span><b>' + H.length + '</b></div><div class="srow"><span>Session P&amp;L</span><b class="' + (net >= 0 ? 'up' : 'dn') + '">' + fmt(net) + '</b></div>';
    if (o) { const f = E.floating(o, E.close(S.cur)); h += row({ dir: o.dir, t0: o.t0, entry: o.entry, units: o.units, pnl: f, r: o.riskUsd ? f / o.riskUsd : 0 }, 'OPEN'); }
    h += H.length ? H.slice().reverse().map((x) => row(x)).join('') : (o ? '' : '<p class="muted">No closed trades yet.</p>');
    h += '<button class="btn big" id="hs_ok">Close</button>';
    modal(h, 'tall'); $('#hs_ok').onclick = closeModal;
  }

  // ---------- journal mode, session stats ----------
  function jmodeModal() {
    modal('<h3>How will you journal this session?</h3><p class="muted sm">Pick before your first trade. You can\'t change it mid-session.</p>' +
      '<div class="jopt" data-jm="trade"><b>After every trade</b><span>Full review each time: checklist, honesty check, score and full XP. Slower and strict.</span></div>' +
      '<div class="jopt" data-jm="end"><b>Once, after the session</b><span>No review between trades. When you end, you answer a few reflection questions instead. Trades are not scored, so you earn less XP: ' + END_XP.trade + ' per trade (first ' + END_XP.cap + ' trades) and ' + END_XP.answer + ' per answer.</span></div>', 'nodismiss');
    document.querySelectorAll('[data-jm]').forEach((b) => (b.onclick = () => { S.jmode = b.dataset.jm; saveP(); closeModal(); toast(S.jmode === 'trade' ? 'Journaling after every trade' : 'Journaling after the session'); }));
  }
  function sessStats() {
    const H = S.hist || [], n = H.length, wins = H.filter((h) => h.pnl > 0), losses = H.filter((h) => h.pnl < 0);
    const gw = wins.reduce((a, h) => a + h.pnl, 0), gl = Math.abs(losses.reduce((a, h) => a + h.pnl, 0)), sc = H.filter((h) => h.score != null && h.max);
    const net = S.balance - S.startBal, totR = H.reduce((a, h) => a + h.r, 0);
    return { t: Date.now(), n, net, ret: S.startBal ? net / S.startBal * 100 : 0, wr: n ? wins.length / n * 100 : null, totR: n ? totR : null, avgR: avgROf(H),
      pf: gl > 0 ? gw / gl : (gw > 0 ? 99 : null), score: sc.length ? sc.reduce((a, h) => a + h.score / h.max * 100, 0) / sc.length : null,
      best: n ? Math.max.apply(null, H.map((h) => h.pnl)) : null, worst: n ? Math.min.apply(null, H.map((h) => h.pnl)) : null, mode: S.jmode || 'trade' };
  }
  // Shared "Wrapped" card (Adrian 2026-12-21): emoji, title, one headline line, a big number that counts up, then tiles.
  // Used by the end-of-session recap and the Journal & Data detail sheets.
  function wrapHTML(o) {
    let h = '<div class="rcap"><h2 class="rctitle">' + o.title + '</h2>' + (o.sub ? '<p class="rcsub">' + o.sub + '</p>' : '');
    if (o.big != null) h += '<div class="rcbig ' + (o.bigCls || '') + '" style="--d:.2s"><u' + (o.bigTo != null && isFinite(o.bigTo) ? ' data-cu="' + o.bigTo + '"' : '') + '>' + o.big + '</u>' + (o.bigSub ? '<span>' + o.bigSub + '</span>' : '') + '</div>';
    if (o.extra) h += o.extra;
    if (o.tiles && o.tiles.length) h += (o.lbl ? '<div class="rclbl">' + o.lbl + '</div>' : '') + '<div class="rctiles">' + o.tiles.map((t, i) => '<div class="rctile' + (t.hot ? ' hot' : '') + '" style="--d:' + (0.35 + i * 0.08).toFixed(2) + 's"><i>' + t.l + '</i><b class="' + (t.cls || '') + '">' + t.v + '</b>' + (t.chip || '') + '</div>').join('') + '</div>';
    return h + (o.foot || '') + '</div>';
  }
  // Count the big number up from zero, like a scoreboard. f formats the value.
  function countUp(f) {
    const el = document.querySelector('#modal [data-cu]'); if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = +el.dataset.cu, t0 = performance.now() + 200;
    const step = (t) => { const k = Math.max(0, Math.min(1, (t - t0) / 900)); el.innerHTML = f(to * (1 - Math.pow(1 - k, 3))); if (k < 1 && el.isConnected) requestAnimationFrame(step); };
    el.innerHTML = f(0); requestAnimationFrame(step);
  }
  const pct2 = (v) => (v >= 0 ? '+' : '') + v.toFixed(2) + '%', rr2 = (v) => (v >= 0 ? '+' : '') + v.toFixed(2) + 'R';
  // Session recap, "Wrapped" style: a big headline, then only the stats the player has unlocked
  // (same level gates as Journal & Data), each compared with their AVERAGE past session, not just the last one.
  const SMET = [
    ['net', 'Profit', (v) => fmt(v), 1, 1], ['ret', 'Return', pct2, 1, 1], ['wr', 'Win rate', (v) => Math.round(v) + '%', 1, 1],
    ['n', 'Trades', (v) => String(v), 0, 5], ['totR', 'Total R', rr2, 1, 10], ['avgR', 'Avg win', rr2, 1, 10],
    ['pf', 'Profit factor', (v) => (v >= 99 ? '&infin;' : v.toFixed(2)), 1, 15], ['score', 'Plan score', (v) => Math.round(v) + '%', 1, 20], ['best', 'Best trade', (v) => fmt(v), 1, 20], ['worst', 'Worst trade', (v) => fmt(v), 1, 20],
  ];
  // How each stat's "better than usual" reads as a sentence. d = difference vs average, already formatted.
  const SHEAD = { wr: (d) => 'Your win rate was <em>' + d + '</em> higher than your average', ret: (d) => 'You made <em>' + d + '</em> more return than your average session',
    net: (d) => 'You made <em>' + d + '</em> more than your average session', totR: (d) => 'You banked <em>' + d + '</em> more than usual', avgR: (d) => 'Your wins were <em>' + d + '</em> bigger than usual',
    pf: (d) => 'Your profit factor beat your average by <em>' + d + '</em>', score: (d) => 'You followed your plan <em>' + d + '</em> better than usual', best: (d) => 'Your best trade beat your usual best by <em>' + d + '</em>' };
  function sessAvg(log, skip) {
    const L = (log || []).filter((x) => x !== skip).map((x) => x.st).filter((s) => s && s.n), o = {};
    if (!L.length) return null;
    SMET.forEach((m) => { const v = L.map((s) => s[m[0]]).filter((v) => v != null && isFinite(v) && v < 99); if (v.length) o[m[0]] = v.reduce((a, b) => a + b, 0) / v.length; });
    o.count = L.length; return o;
  }
  // The Wrapped card for one session's stats vs the average of the others. done = true once the session is over.
  function sessWrap(st, avg, live, xp) {
    const has = (v) => v != null && isFinite(v), lv = E.levelFor(P.xp || 0);
    const M = SMET.filter((m) => lv >= m[4] && has(st[m[0]]) && (st.n || m[0] === 'n' || m[0] === 'net'));
    const dfmt = (m, d) => (m[0] === 'wr' || m[0] === 'score' ? Math.round(Math.abs(d)) + '%' : m[0] === 'ret' ? Math.abs(d).toFixed(2) + '%' : m[0] === 'pf' ? Math.abs(d).toFixed(2) : m[0] === 'n' ? String(Math.round(Math.abs(d) * 10) / 10) : m[0] === 'totR' || m[0] === 'avgR' ? Math.abs(d).toFixed(2) + 'R' : m[2](Math.abs(d)));
    const delta = (m) => (avg && has(avg[m[0]]) && st[m[0]] < 99 ? st[m[0]] - avg[m[0]] : null);
    // Headline: a better win rate if there is one, else the stat that beat the average by the most (relative).
    let top = null, topRel = 0;
    if (st.n && avg) M.forEach((m) => { const d = delta(m); if (!SHEAD[m[0]] || d == null || d <= 0.005) return; const rel = d / Math.max(Math.abs(avg[m[0]]), 1); if (rel > topRel) { topRel = rel; top = m; } });
    { const w = M.find((m) => m[0] === 'wr'), d = w && delta(w); if (d > 0.5) top = w; }
    const win = st.n && st.net > 0;
    const title = live ? 'Session in progress' : !st.n ? 'Session done' : win ? 'Congrats on this session!' : top ? 'Nice work this session' : 'Session done. You showed up.';
    const sub = !st.n ? (live ? 'No trades yet. Wait for your setup.' : 'No trades this time. Sitting on your hands is a skill too.') : top ? SHEAD[top[0]](dfmt(top, delta(top))) + '.' :
      !avg ? 'Your first recorded session. Next time you\'ll see how you compare.' : win ? 'A green session. Keep stacking them.' : 'Red sessions teach the most. Review, then go again.';
    const tiles = M.filter((m) => m[0] !== 'ret' && m[0] !== 'net').map((m) => {
      const v = st[m[0]], d = delta(m), sg = m[3] && v !== 0 ? (v > 0 || m[0] === 'wr' || m[0] === 'pf' || m[0] === 'score' ? 'up' : 'dn') : '';
      return { l: m[1], v: m[2](v), cls: sg, hot: top === m, chip: d == null || Math.abs(d) < 0.005 ? '' : '<span class="rcchip ' + (m[3] ? (d > 0 ? 'up' : 'dn') : '') + '">' + (d > 0 ? '&#9650; ' : '&#9660; ') + dfmt(m, d) + '</span>' };
    });
    const nx = STAT_LV.find((x) => lv < x[0]), hasRet = has(st.ret);
    let foot = st.n && tiles.length && avg ? '<p class="rcfoot">Arrows compare with your average of ' + plural(avg.count, 'session') + '.</p>' : '';
    if (st.n && nx) foot += '<p class="rcfoot">Level ' + nx[0] + ' unlocks ' + nx[1].toLowerCase() + '.</p>';
    return { html: wrapHTML({ title, sub, big: st.n ? (hasRet ? pct2(st.ret) : fmt(st.net)) : null, bigTo: hasRet ? st.ret : st.net, bigSub: hasRet ? fmt(st.net) : null, bigCls: st.net >= 0 ? 'up' : 'dn',
      extra: (S && !live && S.endCoins && S.endCoins.total > 0 ? '<div class="rcgold" style="--d:.3s">+' + S.endCoins.total.toFixed(2) + ' gold</div>' : '') + (xp ? '<div class="rcgold" style="--d:.4s">+' + xp + ' XP' + (E.levelFor((P.xp || 0) + xp) > lv ? ' &middot; Level ' + E.levelFor((P.xp || 0) + xp) + '!' : '') + '</div>' : ''), lbl: st.n ? 'You also had' : '', tiles: st.n ? tiles : [], foot }),
      fmt: hasRet ? pct2 : (v) => fmt(v) };
  }
  function statsModal(st, avg, xp, done) {
    const w = sessWrap(st, avg, false, xp);
    modal(w.html + '<button class="btn big" id="st_done">Done</button>', 'rcsheet nodismiss'); $('#st_done').onclick = done;
    countUp(w.fmt);
  }
  function reflectModal(next) {
    modal('<h3>Session journal</h3><p class="muted sm">Anything to try next session?</p>' +
      '<label class="lbl">Did you learn something? What was it?</label><textarea id="rf_a" rows="3"></textarea>' +
      '<label class="lbl">Any change to a step in your plan, another confluence, or anything new worth noting?</label><textarea id="rf_b" rows="3"></textarea>' +
      '<label class="lbl">Anything else to try next session?</label><textarea id="rf_c" rows="3"></textarea>' +
      '<button class="btn big" id="rf_go">Save and see stats</button>', 'tall nodismiss');
    $('#rf_go').onclick = () => next({ learned: $('#rf_a').value.trim(), changes: $('#rf_b').value.trim(), other: $('#rf_c').value.trim() });
  }

  // ---- indicators ----
  function clearInd() { IS.forEach((x) => x.s.forEach((s) => { try { chart.removeSeries(s.ser); } catch (e) {} })); IS = []; }
  const hexA = (h, a) => { const n = parseInt(h.slice(1), 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; };
  function buildInd() {
    clearInd(); volSeries = null; if (!chart) return;
    const LW = window.LightweightCharts, RT = window.RTIND; let pane = 0;
    (P.ind || []).forEach((e) => {
      const d = RT.DEF[e.type]; if (!d || !e.on) return;
      const pi = d.pane === 'own' ? ++pane : 0, out = [];
      d.outs.forEach((o) => {
        if (e.hide[o.k]) return;
        const col = d.pane === 'vol' ? themed(e.col[o.k] || o.color) : e.col[o.k] || o.color, ps = d.pane === 'vol' ? { priceScaleId: 'vol' } : {};
        let ser;
        if (o.kind === 'hist') ser = chart.addSeries(LW.HistogramSeries, Object.assign({ color: col, priceLineVisible: false, lastValueVisible: d.pane === 'own', priceFormat: d.pane === 'vol' ? { type: 'volume' } : undefined }, ps), pi);
        else ser = chart.addSeries(LW.LineSeries, Object.assign({ color: o.alpha ? hexA(col, o.alpha) : col, lineWidth: e.w, lineStyle: o.dash ? 2 : 0, lineVisible: !o.dots, pointMarkersVisible: !!o.dots, pointMarkersRadius: 1.6, priceLineVisible: false, lastValueVisible: d.pane === 'own', crosshairMarkerVisible: false }, ps), pi);
        out.push({ k: o.k, ser, o, col });
      });
      if (!out.length) return;
      if (d.levels && d.pane === 'own') d.levels.forEach((v) => out[0].ser.createPriceLine({ price: v, color: '#3a4152', lineWidth: 1, lineStyle: 2, axisLabelVisible: false }));
      if (d.pane === 'vol') { out[0].ser.priceScale().applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } }); volSeries = out[0].ser; }
      IS.push({ d: e, def: d, s: out });
    });
    try { chart.panes().forEach((p, i) => { if (i) p.setStretchFactor(0.35); }); } catch (e) {}
    updateInd(); fitMargins(); drawLegend();
  }
  function updateInd() {
    if (!IS.length || !HIST.length) return;
    IS.forEach(({ d: e, def, s }) => {
      let r; try { r = def.calc(HIST, e.inp); } catch (x) { return; }
      s.forEach(({ k, ser, o, col }) => {
        let data = r[k] || [];
        if (o.kind === 'hist') data = data.map((p) => ({ time: p.time, value: p.value, color: hexA(((p.up != null ? p.up : p.value >= 0) ? col : (def.pane === 'vol' ? themed(e.col[o.k + '_neg'] || o.neg || col) : e.col[o.k + '_neg'] || o.neg || col)), o.alpha || 0.85) }));
        ser.setData(data);
      });
    });
  }
  // ---- indicator picker: search, favourites, categories, and settings for each indicator on the chart ----
  const ICOLS = ['#e6c14b', '#ff9f43', '#ef5350', '#ff6f91', '#c792ea', '#9b8cff', '#4f8cff', '#5ad1c4', '#26a69a', '#8d929a', '#e6e8eb'];
  const ifavs = () => (P.set && Array.isArray(P.set.ifav) ? P.set.ifav : []);
  function openInd(start) {
    P.ind = P.ind || []; const RT = window.RTIND;
    let q = '', view = start == null ? -1 : start;
    const apply = () => { saveP(); buildInd(); };
    const addInd = (id) => { if (!pro() && P.ind.length >= FREE_IND) { needPro('More than ' + FREE_IND + ' indicators'); return; } const e = RT.norm({ type: id }); if (id !== 'vol' && RT.DEF[id].pane === 'main' && RT.DEF[id].outs.length === 1) { const used = P.ind.map((x) => x.col[RT.DEF[x.type].outs[0].k]); const c = ICOLS.find((x) => !used.includes(x)); if (c) e.col[RT.DEF[id].outs[0].k] = c; } P.ind.push(e); apply(); toast(RT.DEF[id].short + ' added'); };
    const star = (on) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5L14.6 9L20.5 9.7L16 13.8L17.3 19.8L12 16.8L6.7 19.8L8 13.8L3.5 9.7L9.4 9Z"' + (on ? ' fill="currentColor"' : '') + '/></svg>';
    const eye = (on) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + (on ? '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>' : '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" opacity=".4"/><path d="M4 4l16 16"/>') + '</svg>';
    const gear = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>';
    const addRow = (d) => '<div class="irow"><button class="iadd" data-iadd="' + d.id + '"><b>' + (!pro() && P.ind.length >= FREE_IND ? LOCK : '') + esc(d.name) + '</b><i>' + (d.pane === 'main' ? 'On the chart' : d.pane === 'vol' ? 'Under the candles' : 'Own panel below') + '</i></button><button class="istar' + (ifavs().includes(d.id) ? ' on' : '') + '" data-istar="' + d.id + '" aria-label="Favorite">' + star(ifavs().includes(d.id)) + '</button></div>';
    function list() {
      const t = q.trim().toLowerCase(), hits = RT.DEFS.filter((d) => !t || (d.name + ' ' + d.short + ' ' + d.cat).toLowerCase().includes(t));
      let h = '';
      if (!t && P.ind.length) h += '<h4>On your chart</h4>' + P.ind.map((e, i) => { const d = RT.DEF[e.type]; return '<div class="irow on"><span class="idot" style="background:' + e.col[d.outs[0].k] + '"></span><button class="iname" data-iset="' + i + '">' + esc(RT.label(e)) + '</button><button class="iib" data-ion="' + i + '" title="' + (e.on ? 'Hide' : 'Show') + '">' + eye(e.on) + '</button><button class="iib" data-iset="' + i + '" title="Settings">' + gear + '</button><button class="iib" data-idel="' + i + '" title="Remove">' + UI.close + '</button></div>'; }).join('');
      if (!t && ifavs().length) h += '<h4>Favorites</h4>' + ifavs().filter((id) => RT.DEF[id]).map((id) => addRow(RT.DEF[id])).join('');
      if (t) h += hits.length ? '<h4>Results</h4>' + hits.map(addRow).join('') : '<p class="muted sm">No indicator called "' + esc(q) + '".</p>';
      else RT.CATS.forEach((c) => { h += '<h4>' + c + '</h4>' + RT.DEFS.filter((d) => d.cat === c).map(addRow).join(''); });
      return h;
    }
    function settings(i) {
      const e = P.ind[i], d = RT.DEF[e.type];
      let h = '<div class="ihead"><button class="backbtn" id="i_back">' + UI.back + 'Indicators</button><button class="ib" id="i_x" title="Close">' + UI.close + '</button></div><h3>' + esc(d.name) + '</h3>';
      if (d.inputs.length) h += '<h4>Inputs</h4><div class="iform">' + d.inputs.map((x) => '<label><span>' + esc(x.label) + '</span>' + (x.opts ? '<select data-ik="' + x.k + '">' + x.opts.map((o) => '<option' + (e.inp[x.k] === o ? ' selected' : '') + '>' + o + '</option>').join('') + '</select>' : '<input type="number" inputmode="decimal" data-ik="' + x.k + '" min="' + x.min + '" max="' + x.max + '" step="' + x.step + '" value="' + e.inp[x.k] + '">') + '</label>').join('') + '</div>';
      h += '<h4>Style</h4>' + d.outs.map((o) => '<div class="istyle"><label class="inl"><input type="checkbox" data-ivis="' + o.k + '"' + (e.hide[o.k] ? '' : ' checked') + '> ' + esc(o.label) + '</label><div class="isw">' + ICOLS.map((c) => '<i data-icol="' + o.k + '" data-c="' + c + '" style="background:' + c + '"' + (e.col[o.k] === c ? ' class="on"' : '') + '></i>').join('') + '</div></div>').join('');
      if (d.outs.some((o) => o.kind === 'line')) h += '<div class="iwid"><span>Line width</span><div class="segs">' + [1, 1.5, 2, 3].map((w) => '<button data-iw="' + w + '" class="' + (e.w === w ? 'on' : '') + '">' + w + '</button>').join('') + '</div></div>';
      h += '<div class="ibtns"><button class="btn ghost" id="i_reset">Reset to defaults</button><button class="btn ghost dnb" id="i_rm">Remove</button></div>';
      return h;
    }
    function draw(keepFocus) {
      const sh = document.querySelector('#modal .sheet'), sc = sh && $('#modal').classList.contains('on') ? sh.scrollTop : 0;
      if (view >= 0 && P.ind[view]) { modal(settings(view), 'tall ind'); bindSet(view); return; }
      view = -1;
      if (keepFocus && $('#i_list')) { $('#i_list').innerHTML = list(); bindList(); return; }
      modal('<div class="ihead"><h3>Indicators</h3><button class="ib" id="i_x" title="Close">' + UI.close + '</button></div><input id="i_q" type="search" placeholder="Search indicators" autocomplete="off" value="' + esc(q) + '"><div id="i_list">' + list() + '</div>', 'tall ind');
      const s2 = document.querySelector('#modal .sheet'); if (s2) s2.scrollTop = sc;
      $('#i_q').oninput = (ev) => { q = ev.target.value; draw(true); };
      $('#i_x').onclick = closeModal; $('#modal').onclick = (ev) => { if (ev.target.id === 'modal') closeModal(); };
      bindList();
    }
    function bindList() {
      const all = (sel, f) => document.querySelectorAll('#modal ' + sel).forEach((el) => (el.onclick = (ev) => { ev.stopPropagation(); f(el); }));
      all('[data-iadd]', (el) => { addInd(el.dataset.iadd); draw(); });
      all('[data-istar]', (el) => { const id = el.dataset.istar; let f = ifavs().slice(); f = f.includes(id) ? f.filter((x) => x !== id) : f.concat(id); P.set.ifav = f; saveP(); draw(true); });
      all('[data-ion]', (el) => { const e = P.ind[+el.dataset.ion]; e.on = !e.on; apply(); draw(true); });
      all('[data-idel]', (el) => { P.ind.splice(+el.dataset.idel, 1); apply(); draw(true); });
      all('[data-iset]', (el) => { view = +el.dataset.iset; draw(); });
    }
    function bindSet(i) {
      const e = P.ind[i], d = RT.DEF[e.type];
      $('#i_back').onclick = () => { view = -1; draw(); }; $('#i_x').onclick = closeModal; $('#modal').onclick = (ev) => { if (ev.target.id === 'modal') closeModal(); };
      document.querySelectorAll('#modal [data-ik]').forEach((el) => (el.onchange = () => { const x = d.inputs.find((y) => y.k === el.dataset.ik); if (x.opts) e.inp[x.k] = el.value; else { let v = +el.value; if (!isFinite(v)) v = x.def; v = Math.max(x.min, Math.min(x.max, v)); if (x.step >= 1) v = Math.round(v); e.inp[x.k] = v; el.value = v; } apply(); }));
      document.querySelectorAll('#modal [data-ivis]').forEach((el) => (el.onchange = () => { e.hide[el.dataset.ivis] = !el.checked; apply(); }));
      document.querySelectorAll('#modal [data-icol]').forEach((el) => (el.onclick = () => { e.col[el.dataset.icol] = el.dataset.c; apply(); draw(); }));
      document.querySelectorAll('#modal [data-iw]').forEach((el) => (el.onclick = () => { e.w = +el.dataset.iw; apply(); draw(); }));
      $('#i_reset').onclick = () => { P.ind[i] = RT.norm({ type: e.type }); apply(); draw(); };
      $('#i_rm').onclick = () => { P.ind.splice(i, 1); view = -1; apply(); draw(); };
    }
    draw();
    if (view < 0 && !('ontouchstart' in window)) setTimeout(() => { const f = $('#i_q'); if (f) f.focus(); }, 60);
  }

  function dayRoll() {
    const dk = Math.floor(E.t(S.cur) / 1440);
    if (dk !== S.dayKey) { S.dayKey = dk; S.dayStartBal = S.balance; S.dayTrades = 0; acctDay(); }
  }
  const wAcc = { dy: 0, shift: false, raf: 0 };
  let trimView = null;
  function setDataKeep() { const v = trimView || captureView(); trimView = null; mainSet(); updateInd(); if (v && v.gap > -1) v.edgeT = l2t(HIST.length - 1 + v.gap); if (v) applyView(v); } // gap: keep following the newest candle
  function sync(crossed, stepped, trimmed) {
    if (!stepped || !series) return;
    if (trimmed) setDataKeep(); else updateInd();
  }
  function advance(n) {
    let crossed = false, stepped = 0, trimmed = false; const tA = E.t(S.cur), sh = shOn();
    for (let k = 0; k < n; k++) {
      if (S.cur >= E.n() - 1) { pause(); toast('End of loaded data'); break; }
      S.cur++; stepped++; applyEnv();
      S.run = E.mergeBar(S.run, S.tf, S.cur);
      const last = HIST[HIST.length - 1];
      if (!last || last.time !== S.run.time) { HIST.push(S.run); crossed = true; if (HIST.length > 3000) { if (!trimView) { trimView = captureView(); if (trimView) trimView.gap = t2l(trimView.edgeT) - (HIST.length - 2); } HIST.splice(0, 500); trimmed = true; } } else HIST[HIST.length - 1] = S.run;
      if (series && !trimmed) mainUpd(S.run);
      dayRoll();
      const deep = sh.length > 0 && sh.map(shBar).some(Boolean);
      if (S.ord && !S.open && stepOrder()) { sync(crossed, stepped, trimmed); refreshHud(); flushAlerts(); return; }
      if (S.open) {
        const r = E.stepTrade(S.open, S.cur);
        if (r) { sync(crossed, stepped, trimmed); finishTrade(r.price, E.t(S.cur), r.reason); return; }
      }
      { const f = acctForce(); if (f) { sync(crossed, stepped, trimmed); finishTrade(E.close(S.cur), E.t(S.cur), f); return; } }
      if (deep) { pause(); toast('Halfway to your stop. Write why you are holding'); break; }
    }
    sync(crossed, stepped, trimmed); newsTick(tA); refreshHud();
    flushAlerts();
  }
  function nextCandle() {
    const tf = S.tf, b = Math.floor(E.t(S.cur) / tf);
    let tgt = S.cur;
    for (let k = 0; k < 8 && tgt <= S.cur; k++) tgt = E.find((b + 1 + k) * tf - 1);
    if (tgt <= S.cur) tgt = Math.min(S.cur + 1, E.n() - 1);
    advance(tgt - S.cur);
  }
  function nextSession() {
    const t = E.t(S.cur), d = Math.floor(t / 1440);
    let target = null;
    for (let k = 0; k < 3 && target == null; k++) for (const s of SESSIONS) { const c = (d + k) * 1440 + s[1] * 60; if (c > t) { target = c; break; } }
    const idx = E.find(target - 1) + 1;
    if (idx <= S.cur) { toast('No more data'); return; }
    advance(Math.min(idx, E.n() - 1) - S.cur);
  }
  function play() {
    if (timer) return;
    const b = $('#c_play'); b.innerHTML = UI.pause; b.classList.add('on');
    timer = setInterval(() => { advance(SPEEDS[speedI]); discTick(); }, 300);
  }
  function pause() {
    if (timer) { clearInterval(timer); timer = null; }
    const b = $('#c_play'); if (b) { b.innerHTML = UI.play; b.classList.remove('on'); }
    if (S) saveP();
  }
  function equity() { return S.balance + (S.open ? E.floating(S.open, E.close(S.cur)) : 0); }
  function refreshHud() {
    if (!$('#h_when')) return;
    $('#h_when').textContent = whenText(E.t(S.cur));
    const masked = S.pending && !S.pending.check, DOT = '\u2022\u2022\u2022\u2022';
    const put = (id, txt, v) => { const el = $('#' + id); if (!el) return; el.textContent = txt; el.className = v == null || Math.abs(v) < 0.005 ? '' : (v > 0 ? 'up' : 'dn'); };
    const eq = equity(), sg = (v) => (v >= 0 ? '+' : '') + fmt(v), hh = dayHist(), ss = hh.s, rs = avgROf(ss), rd = avgROf(hh.d), ac = AC(), plBase = S.startBal;
    const rt = (v) => (v == null ? '--' : (v >= 0 ? '+' : '') + v.toFixed(2) + 'R');
    const fv = hasDD() ? (n) => fmt(n, 0) : fmt; // 5 boxes on a phone width: drop the cents so the number fits
    $('#h_bal').textContent = masked ? DOT : fv(S.balance);
    put('h_eq', masked ? DOT : fv(eq), masked ? null : eq - S.balance);
    put('h_pnl', masked ? DOT : sg(eq - plBase), masked ? null : eq - plBase);
    if (ac && $('#h_dd')) { const rm = ddRoom(ac, eq); put('h_dd', masked ? DOT : (rm.d != null ? fv(rm.d) : '--'), null); put('h_mdd', masked ? DOT : (rm.m != null ? fv(rm.m) : '--'), null); }
    put('h_dpnl', masked ? DOT : sg(eq - S.dayStartBal), masked ? null : eq - S.dayStartBal);
    put('h_cnt', String(ss.length), null); put('h_dcnt', S.dayTrades + '/' + P.plan.risk.maxTrades, null);
    put('h_wr', wrOf(ss)); put('h_dwr', wrOf(hh.d));
    put('h_rr', rt(rs), rs); put('h_drr', rt(rd), rd);
    acctChip(); { const hc = $('#h_coin'); if (hc) { hc.innerHTML = coinIco + goldTxt(); hc.onclick = coinHistory; } }
    if (S.open) updateOpenPanel();
    liveOrder();
    drawNewsList();
  }

  // ---------- trade bar / lines ----------
  let lineObjs = {}, trackId = 0, drag = null;
  const isSetup = (t) => S.cur <= (t.i0 == null ? -1 : t.i0);
  function refit() { try { if (!man && series && !series.priceScale().options().autoScale) { man = true; viewTouched = true; } } catch (e) {} if (man) return; try { series.priceScale().applyOptions({ autoScale: true }); } catch (e) {} }

  function drawLines() {
    if (!series) return;
    Object.keys(lineObjs).forEach((k) => { try { series.removePriceLine(lineObjs[k]); } catch (e) {} });
    lineObjs = {};
    const hn = $('#hnd'), t = S && S.open;
    if (!t) { if (hn) hn.innerHTML = ''; refit(); return; }
    const mk = (price, color, title) => series.createPriceLine({ price, color, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title });
    lineObjs.entry = mk(t.entry, '#9aa0a6', 'Entry');
    if (t.sl != null) lineObjs.sl = mk(t.sl, '#ef5350', 'SL');
    if (t.tp) lineObjs.tp = mk(t.tp, '#26a69a', 'TP');
    if (hn && !hn.firstChild) buildHandles(hn);
    refit();
    if (!trackId) trackId = requestAnimationFrame(track);
  }

  // ---- draggable SL / TP pills ----
  function buildHandles(hn) {
    hn.innerHTML = '<div class="hd sl" data-hd="sl"><span></span></div><div class="hd tp" data-hd="tp"><span></span></div>';
    hn.querySelectorAll('.hd').forEach((el) => {
      el.addEventListener('pointerdown', onDown);
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onUp);
      el.addEventListener('pointercancel', onUp);
    });
  }
  function lvText(t, which, price) {
    const setup = isSetup(t), units = t.units, risk = setup && t.sl != null ? units * Math.abs(t.entry - (which === 'sl' ? price : t.sl)) : t.riskUsd;
    const pnl = units * (price - t.entry) * t.dir, r = risk ? pnl / risk : 0;
    if (which === 'sl') return 'SL ' + fmt(pnl) + (setup ? ' \u00b7 ' + (risk / t.startBal * 100).toFixed(1) + '%' : '');
    return 'TP +' + fmt(Math.abs(pnl)).replace('$', '$') + ' \u00b7 ' + Math.abs(r).toFixed(1) + 'R';
  }
  function track() {
    trackId = 0;
    const t = S && S.open, hn = $('#hnd'), ch = $('#chart');
    if (!t || !series || !hn || !ch) return;
    const h = ch.clientHeight;
    hn.querySelectorAll('.hd').forEach((el) => {
      const which = el.dataset.hd, price = drag && drag.which === which && drag.price != null ? drag.price : t[which];
      if (price == null) { el.style.display = 'none'; return; }
      const y = series.priceToCoordinate(price);
      el.style.display = '';
      const yy = y == null ? (price > E.close(S.cur) ? 18 : h - 18) : Math.max(18, Math.min(h - 18, y));
      el.style.top = yy + 'px';
      const txt = lvText(t, which, price);
      if (el._t !== txt) { el._t = txt; el.firstChild.textContent = txt; }
    });
    trackId = requestAnimationFrame(track);
  }
  function onDown(e) {
    const t = S && S.open; if (!t) return;
    e.preventDefault(); e.stopPropagation();
    pause();
    drag = { which: e.currentTarget.dataset.hd, pid: e.pointerId, price: null };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) {}
    e.currentTarget.classList.add('drag');
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.pid || !S || !S.open || !series) return;
    const rect = $('#chart').getBoundingClientRect();
    let p = series.coordinateToPrice(e.clientY - rect.top);
    if (p == null) return;
    p = E.rp(p);
    const t = S.open, cur = E.close(S.cur), md = 0.5;
    if (drag.which === 'sl') p = t.dir > 0 ? Math.min(p, cur - md) : Math.max(p, cur + md);
    else p = t.dir > 0 ? Math.max(p, cur + md) : Math.min(p, cur - md);
    drag.price = p;
    if (lineObjs[drag.which]) lineObjs[drag.which].applyOptions({ price: p });
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    const d = drag; drag = null;
    e.currentTarget.classList.remove('drag');
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (x) {}
    const t = S && S.open;
    if (t && d.price != null) { if (d.which === 'sl') setSL(t, d.price); else setTP(t, d.price); saveP(); }
    drawLines(); updateOpenPanel();
  }

  // ---- level changes ----
  function applyLive(t, sl, tp) {
    if (sl == null) { t.sl = null; t.sl0 = null; t.tp = tp || null; t.rr0 = 0; return true; } // dropping SL keeps the current size, just removes the line
    // Moving the stop on the entry candle changes the risk, never the lots: the trader chose those.
    const risk = t.units * Math.abs(t.entry - sl), pct = t.startBal > 0 ? risk / t.startBal * 100 : 0, cap = riskCap();
    if (cap && pct > cap + 0.005) { toast('This account allows ' + cap + '% risk per trade'); return false; }
    t.riskUsd = risk; t.riskPct = pct; t.sl = sl; t.sl0 = sl; t.tp = tp || null;
    t.rr0 = tp ? Math.abs(tp - t.entry) / Math.abs(t.entry - sl) : 0;
    return true;
  }
  function setSL(t, p) { if (isSetup(t)) applyLive(t, p, t.tp); else E.setStop(t, p); }
  function setTP(t, p) { if (isSetup(t)) applyLive(t, t.sl, p); else t.tp = p; }

  function drawTradebar() {
    const tb = $('#tradebar'); if (!tb) return;
    if (!S.open) {
      const w = S.ord;
      if (w && !OP) {
        tb.innerHTML = '<div class="dk open"><div class="oi"><div id="o_dir">' + ordName(w) + ' ' + lotTxt(w.units) + ' lots</div><div class="muted">Waiting for ' + w.price.toFixed(E.DEC) + '</div></div><button class="ghost2" id="b_oed">Edit</button><button class="close" id="b_ocx">Cancel</button></div>';
        $('#b_ocx').onclick = () => cancelOrder('Order cancelled');
        const F = (v) => (v == null ? '' : v.toFixed(E.DEC));
        $('#b_oed').onclick = () => { openOrder(w.dir, { kind: w.kind, price: F(w.price), lots: lotTxt(w.units), sl: F(w.sl), tp: F(w.tp) }); drawTradebar(); };
        return;
      }
      tb.innerHTML = '<div class="dk"><button class="sell" id="b_sell">Sell</button><button class="buy" id="b_buy">Buy</button></div>';
      $('#b_sell').onclick = () => openOrder(-1); $('#b_buy').onclick = () => openOrder(1);
    } else {
      tb.innerHTML = '<div class="dk open"><div class="oi"><div id="o_dir"></div><div id="o_info" class="muted"></div><button class="omood" id="b_mood"></button></div><div id="o_pnl" class="big"></div><button class="ghost2" id="b_edit">SL/TP</button><button class="close" id="b_close">Close</button></div>';
      $('#b_close').onclick = () => { pause(); const cg = closeGate(AC()); if (cg) { toast(cg); return; } finishTrade(E.close(S.cur), E.t(S.cur), 'MANUAL'); };
      $('#b_edit').onclick = editStops; moodBtn(); updateOpenPanel();
    }
  }
  function updateOpenPanel() {
    const t = S.open, el = $('#o_pnl'); if (!t || !el) return;
    const f = E.floating(t, E.close(S.cur)), r = t.riskUsd ? f / t.riskUsd : 0;
    $('#o_dir').textContent = (t.dir > 0 ? 'Long ' : 'Short ') + lotTxt(t.units) + ' lots';
    $('#o_info').textContent = '@ ' + t.entry.toFixed(E.DEC);
    el.textContent = fmt(f) + '  (' + r.toFixed(2) + 'R)'; el.className = 'big ' + (f >= 0 ? 'up' : 'dn');
  }

  function defaultDist() {
    const cs = E.candles(S.tf, S.cur, 20); let s = 0; cs.forEach((c) => (s += c.high - c.low));
    if (E.PK !== 1) { const avg = cs.length ? s / cs.length : 0; return Math.max(10 / E.SC, E.rp(avg * 1.5)); } // own data: any market
    const avg = cs.length ? s / cs.length : 5; return Math.max(1, Math.round(avg * 1.5 * 10) / 10);
  }
  // ---------- order panel (Adrian 2026-12-26) ----------
  // Buy / Sell opens an order window like MetaTrader 5's: the trader types the lots, stop and target, the app only checks
  // them and shows a suggested size. It floats over the chart (drag, fold, chart stays usable) until it is placed or closed.
  // OP holds what is typed, as text. S.ord is a limit / stop order waiting for its price.
  let OP = null, opPick = null, opKeyLift = 0;
  const OPK = [['market', 'Market'], ['limit', 'Limit'], ['stop', 'Stop']];
  const opNum = (v) => { const s = String(v == null ? '' : v).replace(/\s/g, '').replace(',', '.'); if (s === '') return null; const n = +s; return isFinite(n) ? n : NaN; };
  // The practice account starts at $100, so sizes go below a broker's usual 0.01 lots, down to 0.01 units.
  const lotDecMax = () => Math.max(2, Math.round(Math.log10((E.LOT || 100) / 0.01)));
  const lotDec = (lots) => (lots > 0 ? Math.max(2, Math.min(lotDecMax(), Math.ceil(-Math.log10(lots)) + 1)) : lotDecMax());
  const lotTxt = (units) => String(+(units / (E.LOT || 100)).toFixed(Math.max(lotDecMax(), 4)));
  const toUnits = (lots) => Math.round(lots * (E.LOT || 100) * 1e6) / 1e6;
  const symName = () => (DS && !DS.practice && DS.name ? DS.name : 'XAUUSD');
  const quote = (dir) => E.rp(E.close(S.cur) + dir * E.SPREAD / 2); // buy at the ask, sell at the bid
  const ordName = (o) => (o.dir > 0 ? 'Buy' : 'Sell') + (o.kind === 'market' ? '' : ' ' + o.kind);
  function riskCap() { const a = AC(), c = a && a.cfg && a.cfg.maxRisk; return c || null; }

  // Everything the panel shows, worked out from what is typed. err = what still has to be filled in or fixed.
  function opCalc(o) {
    const lots = opNum(o.lots), sl = opNum(o.sl), tp = opNum(o.tp), mkt = o.kind === 'market', q = quote(o.dir), px = mkt ? q : opNum(o.price);
    const r = { lots, sl, tp, px, q, units: lots > 0 ? toUnits(lots) : 0, bad: {}, err: '' }, fail = (k, m) => { r.bad[k] = 1; if (!r.err) r.err = m; };
    const need = (m) => { if (!r.err) r.err = m; }, side = o.dir > 0, chk = mkt ? quote(-o.dir) : px; // a stop is hit at the other side of the spread
    if (!mkt) {
      if (px == null) need('Fill in the price');
      else if (!(px > 0)) fail('price', 'Price is not a number');
      else if (o.kind === 'limit' && !(side ? px < q : px > q)) fail('price', (side ? 'A buy limit goes below' : 'A sell limit goes above') + ' the current price');
      else if (o.kind === 'stop' && !(side ? px > q : px < q)) fail('price', (side ? 'A buy stop goes above' : 'A sell stop goes below') + ' the current price');
    }
    if (sl == null) { if (!(P.set && P.set.noSL)) need('Fill in the stop loss'); }
    else if (!(sl > 0)) fail('sl', 'Stop loss is not a number');
    else if (px > 0 && !(side ? sl < chk : sl > chk)) fail('sl', 'Stop loss must be ' + (side ? 'below' : 'above') + ' the price');
    if (tp == null) { if (!(P.set && P.set.noTP)) need('Fill in the take profit'); }
    else if (!(tp > 0)) fail('tp', 'Take profit is not a number');
    else if (px > 0 && !(side ? tp > chk : tp < chk)) fail('tp', 'Take profit must be ' + (side ? 'above' : 'below') + ' the price');
    const cap = riskCap(), plan = P.plan.risk.pct, rp = cap && plan > cap ? cap : plan;
    r.rp = rp; r.dist = px > 0 && sl > 0 && !r.bad.sl && !r.bad.price ? Math.abs(px - sl) : 0;
    if (r.dist > 0) {
      const sz = E.size(S.balance, rp, px, sl), raw = sz.units / (E.LOT || 100), dc = lotDec(raw), k = Math.pow(10, dc);
      r.hint = Math.floor(raw * k + 1e-9) / k; r.capped = sz.capped; r.dec = dc;
    }
    r.maxLots = px > 0 ? S.balance * E.LEV / px / (E.LOT || 100) : 0;
    if (lots == null) need('Fill in the volume');
    else if (!(lots > 0) || r.units < 0.01) fail('lots', lots > 0 ? 'Volume is too small' : 'Volume is not a number');
    else if (px > 0 && r.units * px / E.LEV > S.balance + 1e-6) fail('lots', 'Not enough money for this volume');
    // With no stop there is no exact risk, so a normal stop distance stands in for it (the plan check needs a number).
    r.refDist = r.dist || defaultDist(); r.risk = r.units * r.refDist; r.riskPct = S.balance > 0 ? r.risk / S.balance * 100 : 0;
    r.reward = tp > 0 && px > 0 && !r.bad.tp ? r.units * Math.abs(tp - px) : null; r.margin = px > 0 ? r.units * px / E.LEV : 0;
    r.rr = r.dist > 0 && tp > 0 && !r.bad.tp ? Math.abs(tp - px) / r.dist : null;
    if (cap && r.units > 0 && !r.bad.lots && r.riskPct > cap + 0.005) fail('lots', 'This account allows ' + cap + '% risk per trade');
    return r;
  }

  function openOrder(dir, pre) {
    pause();
    if (!S || S.open || S.pending) return;
    const gate = openGate(AC(), dir); if (gate) { toast(gate); return; }
    if (OP && OP.vid === S.vid && !pre) { if (OP.dir !== dir) { OP.dir = dir; } OP.min = false; drawOrder(); return; } // the other button flips the side, typed numbers stay
    OP = Object.assign({ vid: S.vid, dir, kind: 'market', price: '', lots: '', sl: '', tp: '', min: false }, pre || {}, { dir });
    drawOrder();
  }
  function closeOrder() { OP = null; opPickEnd(); const el = $('#opanel'); if (el) el.remove(); drawTradebar(); setDirty(); }
  function drawOrder() {
    const wrap = $('#chartwrap'); let el = $('#opanel');
    if (OP && (!S || OP.vid !== S.vid || S.open || S.pending)) OP = null;
    if (!OP || !wrap) { if (el) el.remove(); opPickEnd(); return; }
    const fresh = !el; if (fresh) { el = document.createElement('div'); el.id = 'opanel'; el.className = 'opan'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'New order'); wrap.appendChild(el); }
    const o = OP, side = o.dir > 0;
    const row = (k, name, pick) => '<div class="oprow" data-or="' + k + '"><label for="op_' + k + '">' + name + '</label><div class="opin"><button data-os="' + k + ',-1" aria-label="Lower ' + name.toLowerCase() + '">&minus;</button><input id="op_' + k + '" data-of="' + k + '" type="text" inputmode="decimal" autocomplete="off" value="' + esc(o[k]) + '"><button data-os="' + k + ',1" aria-label="Raise ' + name.toLowerCase() + '">+</button></div>' +
      (pick ? '<button class="oppk" data-op="' + k + '" title="Set on the chart" aria-label="Set ' + name.toLowerCase() + ' on the chart">' + UI.cross + '</button>' : '<span class="opu">lots</span>') + '</div>';
    el.classList.toggle('min', !!o.min);
    el.innerHTML = '<div class="ophead"><div class="opgrip" title="Drag to move">' + UI.grip + '<b class="' + (side ? 'up' : 'dn') + '">' + ordName(o) + '</b><span>' + esc(symName()) + '</span></div><button class="ib" id="op_min" aria-expanded="' + !o.min + '" aria-label="' + (o.min ? 'Unfold' : 'Fold') + ' order window"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + (o.min ? 'M7 10l5 5 5-5' : 'M7 14l5-5 5 5') + '" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button class="ib" id="op_x" aria-label="Close order window">' + UI.close + '</button></div>' +
      (o.min ? '' : '<div class="opbody"><div class="opq"><span>Bid <b class="dn" id="op_bid"></b></span><span>Ask <b class="up" id="op_ask"></b></span></div>' +
      '<div class="opseg">' + OPK.map((k) => '<button data-ok="' + k[0] + '"' + (o.kind === k[0] ? ' class="on"' : '') + '>' + k[1] + '</button>').join('') + '</div>' +
      row('lots', 'Volume') + (o.kind === 'market' ? '' : row('price', 'Price', 1)) + row('sl', 'Stop loss', 1) + row('tp', 'Take profit', 1) +
      '<div class="ophint" id="op_hint"></div><div class="opsum" id="op_sum"></div>' +
      '<button class="opgo ' + (side ? 'buy' : 'sell') + '" id="op_go"></button></div>');
    $('#op_x').onclick = closeOrder;
    $('#op_min').onclick = () => { o.min = !o.min; opPickEnd(); drawOrder(); };
    if (!o.min) {
      el.querySelectorAll('[data-of]').forEach((x) => { x.oninput = () => { o[x.dataset.of] = x.value; liveOrder(); setDirty(); }; x.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') x.blur(); }; });
      el.querySelectorAll('[data-ok]').forEach((x) => (x.onclick = () => { o.kind = x.dataset.ok; opPickEnd(); drawOrder(); }));
      el.querySelectorAll('[data-op]').forEach((x) => (x.onclick = () => (opPick === x.dataset.op ? opPickEnd() : opPickStart(x.dataset.op))));
      el.querySelectorAll('[data-os]').forEach((x) => {
        const [k, d] = x.dataset.os.split(','); let t1 = 0, t2 = 0; const stop = () => { clearTimeout(t1); clearInterval(t2); };
        x.onpointerdown = (e) => { e.preventDefault(); stop(); opStep(k, +d); t1 = setTimeout(() => { t2 = setInterval(() => (x.isConnected ? opStep(k, +d) : stop()), 70); }, 400); };
        x.onpointerup = x.onpointerleave = x.onpointercancel = stop;
        x.onclick = (e) => { if (e.detail === 0) opStep(k, +d); }; // keyboard press
      });
      $('#op_go').onclick = placeOrder;
    }
    bindGrip(el.querySelector('.opgrip'), el, 'op');
    if (P.set.pos && P.set.pos.op) placeMovable('op');
    else { el.style.right = 'auto'; el.style.left = Math.max(6, wrap.clientWidth - el.offsetWidth - 64) + 'px'; el.style.top = '8px'; if (wrap.clientWidth < 600) el.style.left = '6px'; }
    liveOrder(); setDirty();
  }
  // Prices, hint and totals follow the chart and the typing; the boxes themselves are never rewritten here.
  function liveOrder() {
    if (!OP || !S || OP.min || !$('#op_go')) return;
    const c = opCalc(OP), D = E.DEC, risky = c.units > 0 && !c.bad.lots;
    $('#op_bid').textContent = quote(-1).toFixed(D); $('#op_ask').textContent = quote(1).toFixed(D);
    document.querySelectorAll('#opanel [data-or]').forEach((x) => x.classList.toggle('bad', !!c.bad[x.dataset.or]));
    $('#op_hint').innerHTML = c.hint > 0 ? 'Suggested: <b>' + c.hint.toFixed(c.dec) + ' lots</b><i>' + (c.capped ? 'The most your 1:' + E.LEV + ' leverage allows' : c.rp + '% risk (' + fmt(S.balance * c.rp / 100) + ') &divide; (' + c.dist.toFixed(D) + ' stop &times; ' + (E.LOT || 100) + ')') + '</i>' : 'Set a stop loss to see a suggested size.';
    const cell = (l, v) => '<span><i>' + l + '</i><b>' + v + '</b></span>';
    $('#op_sum').innerHTML = cell('Risk', risky && c.dist ? fmt(c.risk) + ' <u' + (c.riskPct > c.rp + 0.005 ? ' class="dn"' : '') + '>' + c.riskPct.toFixed(1) + '%</u>' : '--') + cell('Reward', risky && c.reward != null ? fmt(c.reward) : '--') + cell('Risk : reward', c.rr ? '1 : ' + c.rr.toFixed(1) : '--') + cell('Margin', risky && c.px > 0 ? fmt(c.margin) : '--');
    const go = $('#op_go'); go.disabled = !!c.err; go.textContent = c.err || (OP.kind === 'market' ? (OP.dir > 0 ? 'Buy' : 'Sell') + ' by market' : 'Place ' + ordName(OP).toLowerCase());
  }
  // + and - like MetaTrader: an empty price box starts at the current price.
  function opStep(k, d) {
    if (!OP) return; let v = opNum(OP[k]);
    if (k === 'lots') {
      const c = opCalc(OP), dc = c.dec || lotDec(c.maxLots), st = Math.pow(10, -dc); v = Math.max(st, (v > 0 ? v : 0) + d * st); OP.lots = String(+v.toFixed(Math.max(dc, String(OP.lots).split(/[.,]/)[1] ? Math.min(8, String(OP.lots).split(/[.,]/)[1].length) : 0)));
    } else {
      const st = 10 / E.SC; v = v > 0 ? v + d * st : (k !== 'price' && opNum(OP.price) > 0 && OP.kind !== 'market' ? opNum(OP.price) : quote(OP.dir)) + d * st; OP[k] = E.rp(Math.max(1 / E.SC, v)).toFixed(E.DEC);
    }
    const i = $('#op_' + k); if (i) i.value = OP[k]; liveOrder(); setDirty();
  }
  function opSet(k, p) { OP[k] = E.rp(p).toFixed(E.DEC); const i = $('#op_' + k); if (i) i.value = OP[k]; liveOrder(); setDirty(); }
  // "Set on the chart": the next press on the chart sets the price; it can be held and dragged, and follows the magnet.
  function opPickStart(k) {
    opPickEnd(); const wrap = $('#chartwrap'); if (!wrap || !OP) return;
    if (dTool !== 'cur') pickTool('cur');
    if (document.activeElement) document.activeElement.blur();
    opPick = k; const l = document.createElement('div'); l.id = 'oppick'; wrap.appendChild(l); let down = false;
    document.querySelectorAll('#opanel [data-op]').forEach((x) => x.classList.toggle('on', x.dataset.op === k));
    const at = (e) => { const { x, y } = localXY(e), u = unproj(x, y, true); if (u && OP) opSet(k, u.p); };
    l.onpointerdown = (e) => { e.preventDefault(); down = true; try { l.setPointerCapture(e.pointerId); } catch (x) {} at(e); };
    l.onpointermove = (e) => { if (down) at(e); };
    l.onpointerup = l.onpointercancel = () => opPickEnd();
    toast('Tap the chart to set the ' + ({ sl: 'stop loss', tp: 'take profit', price: 'price' })[k]);
  }
  function opPickEnd() { opPick = null; const l = $('#oppick'); if (l) l.remove(); document.querySelectorAll('#opanel [data-op].on').forEach((x) => x.classList.remove('on')); }
  // Phone keyboard over the panel: slide it up while typing.
  function opLift() {
    const vv = window.visualViewport, el = $('#opanel'); if (!vv || !el) return;
    const ae = document.activeElement, on = ae && ae.tagName === 'INPUT' && el.contains(ae) && window.innerHeight - vv.height > 80;
    const r = ae && ae.getBoundingClientRect ? ae.getBoundingClientRect() : null, bot = on ? r.bottom + opKeyLift + 12 : 0, up = on ? Math.max(0, Math.round(bot - vv.height - vv.offsetTop)) : 0;
    if (up !== opKeyLift) { opKeyLift = up; el.style.transform = up ? 'translateY(-' + up + 'px)' : 'none'; }
  }
  if (window.visualViewport) visualViewport.addEventListener('resize', opLift);
  document.addEventListener('focusin', () => setTimeout(opLift, 60)); document.addEventListener('focusout', () => setTimeout(opLift, 130));

  function placeOrder() {
    if (!OP || !S || S.open || S.pending) return;
    pause(); const o = OP, c = opCalc(o); if (c.err) { liveOrder(); return; }
    const ac = AC(), gate = openGate(ac, o.dir); if (gate) { toast(gate); return; }
    if (o.kind !== 'market') {
      S.ord = { dir: o.dir, kind: o.kind, price: c.px, units: c.units, sl: c.sl, tp: c.tp, t: E.t(S.cur) };
      closeOrder(); saveP(); toast(ordName(S.ord) + ' placed at ' + c.px.toFixed(E.DEC)); return;
    }
    if (ac && ac.cond && ac.cond.requote && Math.random() < (newsAt(E.t(S.cur), 5, 'all') ? 0.35 : 0.04)) { toast('Requote: price moved. Try again.'); return; }
    const slip = ac && ac.cond && ac.cond.slip ? slipAmt(E.t(S.cur), ac.cond) : 0;
    S.ord = null; enterTrade({ dir: o.dir, price: E.close(S.cur), sl: c.sl, tp: c.tp, units: c.units, riskPct: c.riskPct, refDist: c.refDist, slip });
  }
  // A position opens: by market from the panel, or when a waiting order's price is reached.
  function enterTrade(o, quiet) {
    const plan = P.plan, ac = AC(), over = S.dayTrades >= plan.risk.maxTrades, breach = (S.dayStartBal - S.balance) >= S.dayStartBal * plan.risk.dailyLoss / 100;
    const tr = E.openTrade({ dir: o.dir, price: o.price, sl: o.sl, tp: o.tp, sizeSl: o.price - o.dir * o.refDist, units: o.units, balance: S.balance, riskPct: o.riskPct, slip: o.slip, cond: tradeCond(ac), t: E.t(S.cur), check: null, note: '', ctx: { overTrades: over, dailyBreach: breach } });
    tr.startBal = S.balance; tr.i0 = S.cur; tr.lots = o.units / (E.LOT || 100);
    OP = null; S.open = tr; S.dayTrades++; S.trades++; if (ac) ac.dTr = S.dayTrades;
    qEvent('open', { a: ac });
    drawOrder(); drawTradebar(); drawLines(); refreshHud(); saveP(); refreshMarkers(); setDirty();
    if (breach) toast('Daily loss limit reached. Your plan says stop for the day.');
    else if (over) toast('Trade ' + S.dayTrades + ' today. Your limit is ' + plan.risk.maxTrades + '.');
    if (!P.set.noMood && !quiet) moodStep();
    return tr;
  }
  function cancelOrder(msg) { if (!S || !S.ord) return; S.ord = null; saveP(); drawTradebar(); setDirty(); if (msg) toast(msg); }
  // Has the newest candle reached the waiting order? Returns true when the replay must stop there.
  function stepOrder() {
    const o = S.ord, b = E.bar(S.cur), hs = E.SPREAD / 2, up = o.dir > 0, lim = o.kind === 'limit';
    const hit = up === lim ? b.l + o.dir * hs <= o.price : b.h + o.dir * hs >= o.price; if (!hit) return false;
    pause(); const ac = AC(), gate = openGate(ac, o.dir), nm = ordName(o);
    if (gate) { cancelOrder(nm + ' cancelled. ' + gate); return true; }
    const open = b.o + o.dir * hs, fill = up === lim ? Math.min(open, o.price) : Math.max(open, o.price); // a gap past the price fills at the open
    if (o.units * fill / E.LEV > S.balance + 1e-6) { cancelOrder(nm + ' cancelled: not enough money'); return true; }
    const slip = !lim && ac && ac.cond && ac.cond.slip ? Math.abs(slipAmt(E.t(S.cur), ac.cond)) : 0;
    const ref = o.sl != null ? Math.abs(o.price - o.sl) : defaultDist(), riskPct = o.units * ref / S.balance * 100;
    // The same candle can also reach the stop or target. What must have come after the fill counts; the rest only if the candle closed there.
    const past = (p, s) => p != null && (s < 0 ? (lim ? (up ? b.l : -b.h) : (up ? b.c : -b.c)) <= (up ? p : -p) : (lim ? (up ? b.c : -b.c) : (up ? b.h : -b.l)) >= (up ? p : -p));
    const out = past(o.sl, -1) ? ['SL', o.sl] : past(o.tp, 1) ? ['TP', o.tp] : null;
    S.ord = null; enterTrade({ dir: o.dir, price: fill - o.dir * hs, sl: o.sl, tp: o.tp, units: o.units, riskPct, refDist: ref, slip }, !!out);
    if (out) finishTrade(out[1], E.t(S.cur), out[0]); else toast(nm + ' filled at ' + S.open.entry.toFixed(E.DEC));
    return true;
  }

  // Lines and tags on the chart for the order being filled in (its tags can be dragged) or waiting.
  let opDrag = null;
  function paintOrder(ctx, ps) {
    const lay = $('#hndo'); if (!lay) return;
    const live = OP && S && OP.vid === S.vid ? OP : null, o = live || (S && S.ord); if (!o) { if (lay.firstChild) lay.innerHTML = ''; return; }
    const c = live ? opCalc(o) : null, px = live ? c.px : o.price, units = live ? c.units : o.units;
    const lv = [['price', o.kind === 'market' ? null : px, '#9aa0a6'], ['sl', live ? c.sl : o.sl, '#ef5350'], ['tp', live ? c.tp : o.tp, '#26a69a']];
    const pn = live && $('#opanel'), right = !!pn && pn.offsetLeft + pn.offsetWidth / 2 < ps.pw / 2;
    lv.forEach(([k, p, col]) => {
      let el = lay.querySelector('[data-ol="' + k + '"]'); const y = p > 0 ? yp(p) : null;
      if (y == null || y < 0 || y > ps.ph) { if (el) el.remove(); return; }
      if (!el) { el = document.createElement('div'); el.className = 'hd ol ' + k; el.dataset.ol = k; lay.appendChild(el); bindOl(el, k); }
      el.classList.toggle('still', !live);
      const amt = units > 0 && px > 0 ? fmt(units * Math.abs(p - px)) : '';
      const txt = k === 'price' ? ordName(o) + (units > 0 ? ' ' + lotTxt(units) : '') : k === 'sl' ? 'SL' + (amt ? ' -' + amt : '') : 'TP' + (amt ? ' +' + amt : '');
      if (el.textContent !== txt) el.textContent = txt;
      el.style.top = Math.max(12, Math.min(ps.ph - 12, y)) + 'px';
      // tags sit on the side the panel is not on, the order's own price a step further in so close levels don't cover each other
      const inset = k === 'price' ? 118 : 0; el.style.left = right ? 'auto' : 52 + inset + 'px'; el.style.right = right ? ps.w - ps.pw + 8 + inset + 'px' : 'auto';
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(0, Math.round(y) + .5); ctx.lineTo(ps.pw, Math.round(y) + .5); ctx.stroke(); ctx.restore();
      axTags.push([p, col, '#fff']);
    });
  }
  function bindOl(el, k) {
    el.onpointerdown = (e) => { if (!OP) return; e.preventDefault(); e.stopPropagation(); opDrag = k; try { el.setPointerCapture(e.pointerId); } catch (x) {} el.classList.add('drag'); };
    el.onpointermove = (e) => { if (opDrag !== k || !OP) return; const { x, y } = localXY(e), u = unproj(x, y, true); if (u) opSet(k, u.p); };
    el.onpointerup = el.onpointercancel = () => { opDrag = null; el.classList.remove('drag'); };
  }

  // ---------- "Why?", right after entering (Adrian 2026-12-23) ----------
  // Asked on entry, not after the close, so the trader notices the feeling while it can still change what they do.
  // A text box with plain word templates under it, no emojis (Adrian's rule). The words are saved as t.moodTxt.
  // t.mood is the group for "Results by mood": the template the text uses, or 'own' for the trader's own words.
  // Trades without a mood, and older ones with a mood but no text, stay valid.
  const MOODS = [['calm', 'Calm'], ['confident', 'Confident'], ['nervous', 'Nervous'], ['bored', 'Bored'], ['fomo', 'FOMO'], ['revenge', 'Revenge']];
  const MOOD_OWN = ['own', 'Own words'];
  const moodOf = (k) => (k === 'own' ? MOOD_OWN : MOODS.find((m) => m[0] === k)) || null;
  const moodText = (t) => t.moodTxt || (moodOf(t.mood) || [])[1] || '';
  const hasWord = (txt, m) => new RegExp('\\b' + m[1] + '\\b', 'i').test(txt);
  // The tapped template counts while its word is still in the text; typed text counts when it starts with one ("bored, nothing to do").
  function moodKey(txt, tapped) {
    if (!txt) return null;
    const m = moodOf(tapped); if (m && m !== MOOD_OWN && hasWord(txt, m)) return m[0];
    const f = MOODS.find((x) => new RegExp('^' + x[1] + '\\b', 'i').test(txt));
    return f ? f[0] : 'own';
  }
  function moodBtn() {
    const b = $('#b_mood'); if (!b || !S.open) return;
    const x = moodText(S.open);
    b.textContent = x || 'Why?'; b.setAttribute('aria-label', x ? 'Why: ' + x + '. Change' : 'Add why you took this trade'); b.onclick = moodStep;
  }
  function moodStep() {
    const t = S && S.open; if (!t) return;
    pause();
    const was = moodText(t); let tapped = t.mood || null;
    modal('<h3 id="md_h">Why?</h3><textarea id="md_txt" rows="2" maxlength="300" aria-labelledby="md_h">' + esc(was) + '</textarea><div class="chips moods">' + MOODS.map((m) => '<button class="chip" data-mood="' + m[0] + '">' + m[1] + '</button>').join('') + '</div>' +
      '<button class="btn big" id="md_ok">Save</button><button class="linkb moodskip" id="md_skip">Skip</button>', 'moodsheet');
    // On phones the sheet opens over Buy/Sell: ignore the tail of a double tap.
    const at = Date.now(), early = () => Date.now() - at < 350, box = $('#md_txt'), txt = () => box.value.trim();
    const done = () => { closeModal(); setTimeout(flushAlerts, 60); };
    const paint = () => { const k = moodKey(txt(), tapped); document.querySelectorAll('#modal [data-mood]').forEach((b) => b.classList.toggle('on', b.dataset.mood === k)); $('#md_ok').disabled = !txt() && !was; };
    // A tap fills an empty box, swaps the template already in it, or goes in front of the trader's own words.
    document.querySelectorAll('#modal [data-mood]').forEach((b) => (b.onclick = () => {
      if (early()) return;
      const m = moodOf(b.dataset.mood), cur = moodOf(moodKey(txt(), tapped)), v = txt();
      if (!v) box.value = m[1];
      else if (cur && cur !== MOOD_OWN) box.value = v.replace(new RegExp('\\b' + cur[1] + '\\b', 'i'), m[1]);
      else box.value = (m[1] + ', ' + v).slice(0, 300);
      tapped = m[0]; paint();
    }));
    box.oninput = paint; paint();
    $('#md_ok').onclick = () => { if (early()) return; const v = txt(); t.moodTxt = v || null; t.mood = moodKey(v, tapped); saveP(); moodBtn(); done(); };
    $('#md_skip').onclick = () => { if (!early()) done(); };
    $('#modal').onclick = (e) => { if (e.target.id === 'modal' && !early() && txt() === was) done(); }; // a tap outside never throws typed text away
  }
  function editStops() {
    pause(); const t = S.open;
    modal('<h3>Type SL / TP</h3><div class="grid2"><div><label>Stop loss</label><input id="e_sl" type="number" inputmode="decimal" step="0.01" value="' + (t.sl == null ? '' : t.sl) + '" placeholder="none"></div><div><label>Take profit</label><input id="e_tp" type="number" inputmode="decimal" step="0.01" value="' + (t.tp || '') + '" placeholder="none"></div></div>' +
      '<p class="muted sm">Leave blank for no SL or TP. Widening your stop after the first candle counts against you.</p><div class="tbtns"><button class="ghost2" id="e_c">Cancel</button><button class="buy" id="e_s">Save</button></div>');
    $('#e_c').onclick = closeModal;
    $('#e_s').onclick = () => {
      const slRaw = $('#e_sl').value, tpRaw = $('#e_tp').value, px = E.close(S.cur);
      const sl = slRaw === '' ? null : +slRaw, tp = tpRaw === '' ? null : +tpRaw;
      if (sl != null && !(t.dir > 0 ? sl < px : sl > px)) { toast('Stop would trigger immediately'); return; }
      if (tp != null && !(t.dir > 0 ? tp > px : tp < px)) { toast('Target is on the wrong side'); return; }
      if (sl !== t.sl) setSL(t, sl);
      if (tp !== t.tp) setTP(t, tp);
      closeModal(); drawLines(); updateOpenPanel(); saveP();
    };
  }

  // ---------- trade end: checklist first, then result + self review ----------
  function finishTrade(price, tmin, reason) {
    pause();
    const t = S.open, ac = AC(); let sl = 0;
    if (ac && ac.cond && ac.cond.slip) { sl = slipAmt(tmin, ac.cond); if (reason === 'SL') sl = Math.abs(sl); else if (reason === 'TP') sl = 0; }
    E.closeTrade(t, price, tmin, reason, sl);
    S.balance += t.pnl; S.open = null; recordHist(t, null); acctClose(t); qEvent('trade', { t, a: ac });
    if (S.jmode === 'end') {
      saveP(); drawTradebar(); drawLines(); refreshHud();
      toast(({ SL: 'Stopped out', TP: 'Target hit', MANUAL: 'Closed', BREACH: 'Closed by account rules', WEEKEND: 'Closed for the weekend', STOPOUT: 'Margin stop-out' }[reason]) + ': ' + (t.pnl >= 0 ? '+' : '') + fmt(t.pnl) + ' (' + t.r.toFixed(2) + 'R)');
      flushAlerts();
      return;
    }
    S.pending = t; saveP();
    drawTradebar(); drawLines(); refreshHud();
    checklistStep(t);
  }
  function checklistStep(t) {
    const plan = P.plan, bare = planBare(plan);
    modal('<h3>Trade closed</h3>' + (bare ? '' : '<p class="muted sm">Tick what was true when you entered. The result comes after.</p>') +
      '<div class="chk">' + (plan.steps.length ? '<h4>Your steps</h4>' : '') + plan.steps.map((s, i) => '<label class="inl"><input type="checkbox" data-cs="' + i + '"> ' + esc(s) + '</label>').join('') +
      (plan.conf.length ? '<h4>Confluences</h4>' : '') + plan.conf.map((c, i) => { const l = confLabel(c); return '<label class="inl"><input type="checkbox" data-cc="' + i + '"> <span><b>' + esc(l.name) + '</b>' + (c.required ? ' *' : '') + '<br><span class="muted sm">' + esc(l.v) + '</span></span></label>'; }).join('') +
      (plan.avoid.length ? '<h4>Confirm none of these were true</h4>' + plan.avoid.map((s, i) => '<label class="inl"><input type="checkbox" data-ca="' + i + '"> ' + esc(s) + ' (not true)</label>').join('') : '') + '</div>' +
      '<label>Why did you take it? (optional)</label><textarea id="t_note" rows="2"></textarea>' +
      '<button class="btn big" id="ck_go">Reveal result</button>', 'tall nodismiss');
    $('#ck_go').onclick = () => {
      t.check = { steps: [...document.querySelectorAll('[data-cs]')].map((x) => x.checked), conf: [...document.querySelectorAll('[data-cc]')].map((x) => x.checked), avoid: [...document.querySelectorAll('[data-ca]')].map((x) => x.checked) };
      t.note = $('#t_note').value.trim(); saveP(); refreshHud(); resultStep(t);
    };
  }
  // A plan with no steps, confluences or no-go rules (new traders start like this): keep the review light.
  const planBare = (p) => !p || (!p.steps.length && !p.conf.length && !p.avoid.length);
  function resultStep(t) {
    const bare = planBare(P.plan);
    const rsn = ({ SL: 'Stopped out', TP: 'Target hit', MANUAL: 'Closed by you', BREACH: 'Closed by account rules', WEEKEND: 'Closed for the weekend', STOPOUT: 'Margin stop-out' }[t.reason]);
    modal('<h3>' + rsn + '</h3><div class="resbig ' + (t.pnl >= 0 ? 'up' : 'dn') + '">' + fmt(t.pnl) + ' <span class="muted">(' + t.r.toFixed(2) + 'R)</span></div>' +
      '<h4>' + (bare ? 'Happy with how you traded it?' : 'Be honest. Did you follow your plan on this trade?') + '</h4><div class="seg" id="rv_seg"><button data-f="yes">Yes, fully</button><button data-f="partly">Partly</button><button data-f="no">No</button></div>' +
      '<label>What did you do well? What would you change?' + (bare ? ' (optional)' : ' (required)') + '</label><textarea id="rv_note" rows="3" placeholder="' + (bare ? 'A few words help you learn faster.' : 'Be specific. Was it the setup, the entry, the stop, your emotions?') + '"></textarea>' +
      '<button class="btn big" id="rv_go" disabled>Submit review</button>', 'tall nodismiss');
    let said = null; const go = $('#rv_go');
    const check = () => (go.disabled = !(said && (bare || $('#rv_note').value.trim().length >= 8)));
    document.querySelectorAll('#rv_seg button').forEach((b) => b.onclick = () => { said = b.dataset.f; document.querySelectorAll('#rv_seg button').forEach((x) => x.classList.toggle('sel', x === b)); check(); });
    $('#rv_note').oninput = check;
    go.onclick = () => submitReview(t, said, $('#rv_note').value.trim());
  }
  // What the user ticked on the checklist, with the wording of the plan at that moment (plans change later).
  function checkRows(t) {
    const p = P.plan, c = t.check; if (!p || !c) return [];
    return p.steps.map((x, i) => ({ g: 'Step', l: x, ok: !!c.steps[i] })).concat(p.conf.map((x, i) => ({ g: 'Confluence', l: confLabel(x).name, ok: !!c.conf[i] })), p.avoid.map((x, i) => ({ g: 'Not true', l: x, ok: !!c.avoid[i] })));
  }
  E.confName = (c) => { try { return confLabel(c).name; } catch (x) { return c.id; } };
  const VTXT = { clean: 'No mistake, and you said so. That is the most honest result there is.', accountable: 'You made a mistake and owned it. That is how it gets fixed.', overclaimed: 'You said you followed the plan, but the log says otherwise. That gap is where accounts get blown.', harsh: 'You did nothing wrong but marked yourself down. Be accurate, not harsh.' };
  function submitReview(t, said, note) {
    S.pending = null;
    const sc = E.scoreTrade(t, P.plan, { followed: said });
    const hh = (S.hist || []).find((x) => x.id === t.id); if (hh) { hh.score = sc.total; hh.max = sc.max; hh.onplan = !sc.mistake; }
    const lvBefore = E.levelFor(P.xp);
    const gain = sc.total * 5 + sc.bonus * 2 + sc.honesty * 5 + (sc.mistake ? 0 : 10);
    P.xp += gain;
    if (!sc.mistake) { P.streak++; P.bestStreak = Math.max(P.bestStreak, P.streak); } else P.streak = 0;
    const coinGain = !sc.mistake ? COIN.base + Math.min(COIN.streakMax, P.streak - 1) : 0;
    if (coinGain) coinTx(coinGain, 'Trade on plan' + (P.streak > 1 ? ' (streak ' + P.streak + ')' : ''));
    if (sc.honesty >= 1) P.honest++;
    P.journal.push({ t0: t.t0, t1: t.t1, dir: t.dir, entry: t.entry, exit: t.exit, units: t.units, pnl: t.pnl, r: t.r, reason: t.reason, score: sc.total, max: sc.max, bonus: sc.bonus, honesty: sc.honesty, verdict: sc.verdict, said, level: sc.mistake ? 1 : 2,
      flags: { incomplete: sc.adherence.comp < 1, risk: !sc.adherence.riskOk, rr: sc.adherence.rrOk === false, limits: !sc.adherence.limitsOk, widened: !sc.adherence.stopOk, manual: t.reason === 'MANUAL' }, note, why: t.note, comp: sc.adherence.comp,
      at: Date.now(), sl: t.sl, tp: t.tp, acct: S.acct || null, mode: 'trade', checks: checkRows(t), tf: S.tf, dv: DV, mood: t.mood || null, moodTxt: t.moodTxt || null });
    if (P.journal.length > 600) P.journal.shift();
    qEvent('review', { onplan: !sc.mistake, honesty: sc.honesty, note, pnl: t.pnl, r: t.r, allTicked: qTicked(sc.adherence.comp, checkRows(t)) });
    { const tl = (P.tlog || []).find((x) => x.id === t.id); if (tl) { const jj = P.journal[P.journal.length - 1]; Object.assign(tl, { score: jj.score, max: jj.max, level: jj.level, flags: jj.flags, verdict: jj.verdict, honesty: jj.honesty, mode: 'trade' }); } }
    P.sessionsDone = P.sessionsDone || 0; saveP();
    const lvAfter = E.levelFor(P.xp);
    const vtxt = VTXT[sc.verdict];
    const hl = ['No honesty', 'Accountable', 'Fully honest'][sc.honesty];
    modal('<h3>Score: ' + sc.total + '/' + sc.max + (sc.bonus ? ' <span class=\"up\">+' + sc.bonus + ' bonus</span>' : '') + '</h3>' +
      sc.rows.map((r) => '<div class=\"srow\"><span>' + esc(r.label) + '</span><b class=\"' + (r.got >= r.max ? 'up' : 'dn') + '\">' + (r.bonus ? '+' : '') + r.got + (r.bonus ? '' : '/' + r.max) + '</b></div>').join('') +
      '<div class=\"srow hon\"><span><b>Honesty</b> &middot; ' + hl + '</span><b class=\"' + (sc.honesty === 2 ? 'up' : sc.honesty === 0 ? 'dn' : '') + '\">' + sc.honesty + '/2</b></div>' +
      '<p class=\"vt\">' + vtxt + '</p><div class=\"xpline\">+' + gain + ' XP' + (coinGain ? ' &middot; +' + coinGain + ' coins' : ' &middot; no coins (plan not fully followed)') + ' &middot; Level ' + lvAfter + (lvAfter > lvBefore ? ' (level up!)' : '') + ' &middot; Clean streak ' + P.streak + '</div>' +
      '<button class=\"btn big\" id=\"rs_ok\">Continue</button>', 'tall nodismiss');
    $('#rs_ok').onclick = () => { closeModal(); setTimeout(flushAlerts, 60); drawTradebar(); const risk = (S.dayStartBal - S.balance) >= S.dayStartBal * P.plan.risk.dailyLoss / 100; if (risk) toast('Daily loss limit hit. Plan says stop for today.'); };
  }

  function endSession() {
    pause();
    if (S.open) { toast('Close your open trade first'); return; }
    if (OP) closeOrder();
    const pnl = S.balance - S.startBal;
    modal('<h3>End session?</h3><p>Result: <b class="' + (pnl >= 0 ? 'up' : 'dn') + '">' + fmt(pnl) + '</b> over ' + plural(S.trades, 'trade') + '.</p><div class="tbtns"><button class="ghost2" id="en_no">Keep going</button><button class="sell" id="en_yes">End</button></div>');
    $('#en_no').onclick = closeModal;
    $('#en_yes').onclick = runEnd;
  }
  function runEnd() {
    {
      closeModal();
      const st = sessStats(), prev = sessAvg(P.sessLog);
      S.endCoins = S.jmode === 'end' ? endModeCoins() : null;
      const fin = (notes) => { const xp = S.jmode === 'end' ? endModeXp(notes) : 0; statsModal(st, prev, xp, () => {
        P.xp = (P.xp || 0) + xp;
        if (S.endCoins && S.endCoins.total > 0) coinTx(S.endCoins.total, 'Session wins (' + S.endCoins.n + ')');
        P.sessLog = P.sessLog || []; P.sessLog.push({ st, notes, at: Date.now(), t0: S.startT, t1: E.t(S.cur), vid: S.vid, acct: S.acct || null, mode: S.jmode || 'trade' }); if (P.sessLog.length > 100) P.sessLog.shift();
        qEvent('session', { hist: S.hist || [], notes, vid: S.vid, mins: E.t(S.cur) - (S.startT || E.t(S.cur)) });
        P.sessionsDone++; const later = (S.alerts || []).filter((y) => y.kind !== 'fail'); P.session = null; S = null; saveP(); closeModal(); showTab('replay');
        // Bounties cleared by ending the session: the session is gone, so their messages show here, one after another.
        const nextUp = () => { const y = later.shift(); if (!y) return; if (y.ru) rankUp(y.ru, () => { closeModal(); nextUp(); }); else if (y.kind === 'wound') qFailPop(y.title, y.html, () => { closeModal(); nextUp(); }); else { modal('<h3>' + y.title + '</h3>' + y.html + '<button class="btn big" id="al_ok">OK</button>', 'tall nodismiss'); $('#al_ok').onclick = () => { closeModal(); nextUp(); }; } };
        nextUp();
      }); };
      if (S.jmode === 'end') reflectModal(fin); else fin(null);
    }
  }

  // ---------- stats ----------
  // Journal & Data is one overview page (Adrian 2026-12-21): level, then stats on the left and the growth forecast on the right
  // (stacked on phones), then side-scrolling rows for Journal, Sessions, Quick notes and the user's own Spaces.
  // The last tile of a row ("Show more") opens the full list below; jdSub = which full list is open (null = overview).
  const STT = [['journal', 'Journal'], ['sessions', 'Sessions'], ['quick', 'Quick notes'], ['spaces', 'Your spaces'], ['history', 'Trade history']];
  let dataMore = false, jdSub = null;
  function ensureTlog() {
    P.tlog = P.tlog || [];
    if (!P.tlogInit) { P.tlogInit = 1; (P.journal || []).forEach((j) => { if (!P.tlog.some((x) => x.t0 === j.t0 && x.t1 === j.t1)) P.tlog.push(Object.assign({}, j, { id: 'j' + j.t0 + '_' + j.t1, acct: null, mode: 'trade' })); }); P.tlog.sort((a, b) => a.t1 - b.t1); }
    const SL = P.sessLog || [];
    P.tlog.forEach((x) => { if (x.sid) return; const m = SL.filter((l) => x.t0 >= l.t0 && x.t1 <= l.t1 + 1); if (m.length === 1) x.sid = m[0].vid || ('t' + m[0].t0); });
    if (S && S.hist) S.hist.forEach((h) => { if (!P.tlog.some((x) => x.id === h.id)) P.tlog.push(Object.assign({}, h, { acct: S.acct || null, mode: S.jmode || 'trade', sid: S.vid })); });
  }
  function dataFilter() { const f = (P.set && P.set.dfil) || {}; return { mode: f.mode || 'all', acct: f.acct || 'all', sess: f.sess || 'all' }; }
  function filterBar(all) {
    const f = dataFilter(), accts = [['all', 'All accounts'], ['none', 'Practice']].concat((P.accts || []).map((a) => [a.id, a.name]));
    const sel = (k, opts) => '<select data-df="' + k + '">' + opts.map((o) => '<option value="' + o[0] + '"' + (f[k] === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
    return '<div class="fbar">' + sel('mode', [['all', 'All modes'], ['trade', 'Per trade'], ['end', 'End of session']]) + sel('acct', accts) + sel('sess', [['all', 'All sessions'], ['Asia', 'Asia'], ['London', 'London'], ['New York', 'New York']]) + '</div>';
  }
  function filteredTrades() {
    ensureTlog(); const f = dataFilter();
    return P.tlog.filter((j) => (f.mode === 'all' || (j.mode || 'trade') === f.mode) && (f.acct === 'all' || (f.acct === 'none' ? !j.acct : j.acct === f.acct)) && (f.sess === 'all' || sessName(j.t0) === f.sess));
  }
  // Premium: trades as a spreadsheet file (opens in Excel, Numbers, Google Sheets).
  function exportTradesCsv(J) {
    const iso = (m) => new Date(m * 60000).toISOString().slice(0, 16).replace('T', ' ');
    const q = (v) => { const x = v == null ? '' : String(v); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    const rows = [['Opened (UTC)', 'Closed (UTC)', 'Direction', 'Entry', 'Exit', 'Size', 'P&L', 'R', 'How it ended', 'Session', 'On plan', 'Why', 'Note', 'Mood']];
    J.forEach((j) => rows.push([iso(j.t0), iso(j.t1), j.dir > 0 ? 'Long' : 'Short', j.entry, j.exit, j.units, j.pnl != null ? j.pnl.toFixed(2) : '', j.r != null ? j.r.toFixed(2) : '', j.reason || '', sessName(j.t0), !j.max ? '' : j.level === 2 ? 'Yes' : 'No', j.why || '', j.note || '', moodText(j)]));
    const blob = new Blob([rows.map((r) => r.map(q).join(',')).join('\n')], { type: 'text/csv' });
    const name = 'retest-trades.csv', f = new File([blob], name, { type: 'text/csv' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: 'Retest trades' }).catch(() => {}); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  }
  function renderStats() {
    if (S && S.notes) { P.qnotes = P.qnotes || []; S.notes.forEach((n) => { if (!n.g) { n.g = 1; n.at = n.at || Date.now(); n.vid = S.vid; P.qnotes.push(n); } }); }
    const sub = STT.find((x) => x[0] === jdSub);
    let h = '<div class="page jd">';
    if (sub) {
      h += '<div class="phead jdhead"><button class="ib" id="jd_back" aria-label="Back to Journal &amp; Data">' + UI.back + '</button><h2>' + sub[1] + '</h2>' + (jdSub === 'spaces' ? '<button class="btn sm" data-spnew>New space</button>' : '<span></span>') + '</div>';
      if (jdSub === 'journal') h += statsJournal(); else if (jdSub === 'quick') h += statsQuick(); else if (jdSub === 'sessions') h += jFilter() + statsSessions();
      else if (jdSub === 'spaces') h += '<div class="wgrid">' + spaceTiles(true) + '</div>';
      else { const J = filteredTrades(); h += filterBar() + (tradeHistory(J) || '<div class="card muted">No trades match these filters.</div>'); }
    } else h += '<div class="phead"><h2>Journal &amp; Data</h2></div>' + jdHome();
    $('#view').innerHTML = h + '</div>';
    const top = () => { $('#view').scrollTop = 0; window.scrollTo(0, 0); };
    const bk = $('#jd_back'); if (bk) bk.onclick = () => { jdSub = null; renderStats(); top(); };
    document.querySelectorAll('#view [data-jsub]').forEach((b) => (b.onclick = () => { jdSub = b.dataset.jsub; renderStats(); top(); }));
    const dm = $('#dt_more'); if (dm) dm.onclick = () => { dataMore = !dataMore; renderStats(); };
    const ps = $('#pro_stats'); if (ps) ps.onclick = () => needPro('Growth forecast');
    bindForecast();
    const dc = $('#dt_csv'); if (dc) dc.onclick = () => exportTradesCsv(filteredTrades());
    const tm = $('#th_more'); if (tm) tm.onclick = () => { histAll = !histAll; renderStats(); };
    document.querySelectorAll('[data-df]').forEach((el) => (el.onchange = () => { P.set.dfil = Object.assign(dataFilter(), { [el.dataset.df]: el.value }); saveP(); renderStats(); }));
    document.querySelectorAll('[data-jm]').forEach((el) => (el.onchange = () => { P.set.jmodeF = el.value; saveP(); renderStats(); }));
    document.querySelectorAll('#view [data-ji]').forEach((el) => (el.onclick = () => tradeSheet(+el.dataset.ji)));
    document.querySelectorAll('#view [data-ss]').forEach((el) => (el.onclick = () => sessSheet(el.dataset.ss)));
    document.querySelectorAll('#view [data-qn]').forEach((el) => (el.onclick = () => noteSheet(+el.dataset.qn)));
    document.querySelectorAll('#view [data-sp]').forEach((el) => (el.onclick = () => openSpace(el.dataset.sp)));
    document.querySelectorAll('#view [data-spnew]').forEach((el) => (el.onclick = () => newSpace()));
  }
  let jdW = 0;
  window.addEventListener('resize', () => { if (tab === 'stats' && !jdSub && Math.max(innerWidth, jdW) > 2000 && innerWidth !== jdW && !/^(INPUT|SELECT)$/.test((document.activeElement || {}).tagName)) renderStats(); });
  function jdHome() {
    jdW = innerWidth;
    const J = filteredTrades(), lv = E.levelFor(P.xp), lo = E.xpForLevel(lv), hi = E.xpForLevel(lv + 1);
    let h = '<div class="card lvl"><div class="lvrow"><span class="lvn">Level ' + lv + '</span><span class="muted sm">' + P.xp + ' / ' + hi + ' XP</span></div><div class="bar"><i style="width:' + Math.min(100, (P.xp - lo) / (hi - lo) * 100) + '%"></i></div></div>';
    h += '<div class="jdtop"><section class="jdl"><h3 class="jdh">Your stats</h3>' + filterBar() + statsData(J, lv) + '</section><section class="jdr">' + forecastCard(J, lv) + '</section></div>';
    h += jdRow('Journal', 'journal', jItems(true), 'No journal entries yet. They appear after each reviewed trade.');
    h += jdRow('Sessions', 'sessions', sItems('all', true), 'No sessions yet.');
    h += jdRow('Quick notes', 'quick', qItems(true), 'No quick notes yet. Tap the note button on the chart to write one.');
    h += '<section class="jdsec"><div class="jdsh"><h3 class="jdh">Your spaces</h3></div><p class="muted sm jdtx">Free-form journals for anything: a real trading account, a strategy, an idea. Import your real trades from MetaTrader 5, add notes, pictures and voice memos, and see it all as a mind map or a list.</p><div class="jdrow">' + spaceTiles(false) + '</div></section>';
    return h;
  }
  // One side-scrolling row, newest first: 12 tiles, or as many as reach the right edge of a wide screen. The last tile opens the full list.
  function jdRow(title, key, items, empty) {
    const L = items.map((x, i) => Object.assign({ i }, x)).sort((a, b) => (b.at || 0) - (a.at || 0) || b.i - a.i);
    const fit = Math.floor(($('#view').clientWidth - 184) / (key === 'quick' ? 210 : 162)), top = L.slice(0, Math.max(12, fit)), full = fit >= 12 && L.length >= fit;
    return '<section class="jdsec"><div class="jdsh"><h3 class="jdh">' + title + '</h3></div>' +
      (L.length ? '<div class="jdrow' + (full ? ' full' : '') + '">' + top.map((x, i) => x.html.replace('<button ', '<button style="--i:' + i + '" ')).join('') +
        '<button class="wg wmore" data-jsub="' + key + '" style="--i:' + top.length + '"><b>Show more</b><span class="wbot">' + L.length + ' in total</span></button></div>' : '<div class="card muted sm">' + empty + '</div>') + '</section>';
  }

  // ----- journal-style lists: grouped by the real-life day, shown as widgets -----
  const dayKey = (ms) => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function dayLabel(k) {
    if (k === 'old') return 'Earlier';
    const now = Date.now(); if (k === dayKey(now)) return 'Today'; if (k === dayKey(now - 86400000)) return 'Yesterday';
    const [y, m, d] = k.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + (y !== new Date().getFullYear() ? ' ' + y : '');
  }
  const clock = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const whenIrl = (ms) => (ms ? dayLabel(dayKey(ms)) + ', ' + clock(ms) : null);
  // items: [{ at, html }] in the order they were made. Newest first; items from before dates were saved go last.
  function byDay(items, empty) {
    if (!items.length) return '<div class="card muted">' + empty + '</div>';
    const L = items.map((x, i) => Object.assign({ i }, x)).sort((a, b) => (b.at || 0) - (a.at || 0) || b.i - a.i), g = []; let cur = null;
    L.forEach((x) => { const k = x.at ? dayKey(x.at) : 'old'; if (!cur || cur.k !== k) g.push(cur = { k, h: [] }); cur.h.push(x.html); });
    return g.map((x) => '<div class="wday"><h4>' + dayLabel(x.k) + '</h4><div class="wgrid">' + x.h.map((hh, i) => hh.replace('<button ', '<button style="--i:' + i + '" ')).join('') + '</div></div>').join('');
  }
  const nRefl = (o) => (o && o.refl && o.refl.length ? UI.note + o.refl.length : '');
  const wg = (attr, top, big, bigCls, bot, badge) => '<button class="wg ' + (bigCls || '') + '" ' + attr + '><span class="wtop">' + top + '</span><b class="wbig ' + (bigCls || '') + '">' + big + '</b><span class="wbot">' + bot + '</span>' + (badge ? '<i class="wbadge">' + badge + '</i>' : '') + '</button>';
  const sgnc = (v) => (v > 0 ? 'up' : v < 0 ? 'dn' : '');
  const RSN = { SL: 'Stopped out', TP: 'Target hit', MANUAL: 'Closed by you', BREACH: 'Account rules', WEEKEND: 'Weekend close', STOPOUT: 'Margin stop-out' };
  const acctName = (id) => { const a = (P.accts || []).find((x) => x.id === id); return a ? a.name : 'Practice'; };
  const sessKey = (l) => l.vid || ('t' + l.t0);
  function jFilter() {
    const f = (P.set && P.set.jmodeF) || 'all';
    return '<div class="fbar"><select data-jm>' + [['all', 'All modes'], ['trade', 'Journal every trade'], ['end', 'Journal after session']].map((o) => '<option value="' + o[0] + '"' + (f === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></div>';
  }
  // Journal = per-trade entries (the "journal after every trade" mode). Sessions of both modes live in Sessions.
  // row = the tile sits in a side-scrolling row on the overview, so it also names the day.
  const dayTag = (at, row) => (row && at ? dayLabel(dayKey(at)) + ' &middot; ' : '');
  function jItems(row) {
    return (P.journal || []).map((j, i) => ({ at: j.at, html: wg('data-ji="' + i + '"', row ? (j.at ? dayLabel(dayKey(j.at)) : 'Earlier') : (j.dir > 0 ? 'Long' : 'Short') + (j.at ? ' &middot; ' + clock(j.at) : ''), (j.r >= 0 ? '+' : '') + j.r.toFixed(2) + 'R', sgnc(j.r), (row ? (j.dir > 0 ? 'Long' : 'Short') + ' &middot; ' : '') + esc(RSN[j.reason] || j.reason || '') + (j.max && !row ? ' &middot; ' + j.score + '/' + j.max : ''), nRefl(j)) }));
  }
  function statsJournal() { return byDay(jItems(false), 'No journal entries yet. They appear after each reviewed trade.'); }
  function sessList() {
    ensureTlog(); const out = (P.sessLog || []).map((l) => ({ key: sessKey(l), t0: l.t0, t1: l.t1, at: l.at, acct: l.acct || null, mode: l.mode || 'trade', live: false, l }));
    if (S) out.push({ key: S.vid, t0: S.startT, t1: E.t(S.cur), at: Date.now(), acct: S.acct || null, mode: S.jmode || 'trade', live: true, l: null });
    return out;
  }
  const sessTrades = (x) => (P.tlog || []).filter((t) => String(t.sid) === String(x.key));
  function sItems(f, row) {
    return sessList().filter((x) => f === 'all' || x.mode === f).map((x) => { const T = sessTrades(x), net = T.reduce((a, t) => a + t.pnl, 0), w = T.filter((t) => t.pnl > 0).length;
      return { at: x.at, html: wg('data-ss="' + esc(x.key) + '"', row ? (x.at ? dayLabel(dayKey(x.at)) : 'Earlier') : esc(sessName(x.t0)) + ' &middot; ' + esc(acctName(x.acct)), fmt(net, 0), sgnc(net), (row ? esc(sessName(x.t0)) + ' &middot; ' : '') + plural(T.length, 'trade') + (T.length ? ' &middot; ' + Math.round(w / T.length * 100) + '% WR' : ''), x.live ? 'Now' : nRefl(x.l)) }; });
  }
  function statsSessions() {
    const f = (P.set && P.set.jmodeF) || 'all';
    return byDay(sItems(f, false), f === 'all' ? 'No sessions yet.' : 'No sessions in this mode yet.');
  }
  function qItems(row) {
    return (P.qnotes || []).map((n, k) => ({ at: n.at, html: '<button class="wg wnote" data-qn="' + k + '"><span class="wtop">' + (row ? dayTag(n.at, row) : n.at ? clock(n.at) + ' &middot; ' : '') + fmt(n.px) + '</span><span class="wtxt">' + esc(n.text) + '</span>' + (nRefl(n) ? '<i class="wbadge">' + nRefl(n) + '</i>' : '') + '</button>' }));
  }
  function statsQuick() { return byDay(qItems(false), 'No quick notes yet. Tap the note button on the chart to write one.'); }

  // ----- Spaces: the user's own free-form journals (Adrian 2026-12-21) -----
  // A space is a mind map: notes, pictures, videos and voice memos placed anywhere and connected with lines.
  // The layout and the text live in P.spaces (synced like the rest of the profile). Pictures, videos and voice memos are
  // too big for that, so they stay on this device in IndexedDB ('retest.media'); other devices show a placeholder.
  let mediaDB = null;
  function mdb() { return mediaDB || (mediaDB = new Promise((ok, no) => { const r = indexedDB.open('retest.media', 1); r.onupgradeneeded = () => r.result.createObjectStore('m'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); })); }
  async function mPut(id, blob) { const db = await mdb(); return new Promise((ok, no) => { const t = db.transaction('m', 'readwrite'); t.objectStore('m').put(blob, id); t.oncomplete = () => ok(); t.onerror = () => no(t.error); }); }
  async function mGet(id) { try { const db = await mdb(); return await new Promise((ok) => { const r = db.transaction('m').objectStore('m').get(id); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); }); } catch (e) { return null; } }
  async function mDel(id) { try { const db = await mdb(); db.transaction('m', 'readwrite').objectStore('m').delete(id); } catch (e) {} }
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const MMC = ['#24272d', '#3b3421', '#1d3631', '#3d2427', '#212f47', '#34263f']; // note colours: plain, gold, green, red, blue, purple
  // ---- Trades in a space (Adrian 2026-12-21): a screenshot of a real trade, read on the device, written up with the stats
  // the user has unlocked. n.tr = { sym, dir 1|-1, lots, entry, exit, sl, tp, pnl, open, close (ms), note }.
  // Imported from a file (tradeimport.js, Adrian 2026-12-23): also tk (position number), tkc (its close time in the file), fee
  // (commission + swap, already inside pnl) and cur (account currency, dollars when missing). n.off = only in the list, not on the map.
  // Per-trade facts unlock with the same levels as Journal & Data stats.
  const TR_LV = [[1, 'Result'], [5, 'Time in the trade'], [10, 'Return in R'], [15, 'Planned reward to risk'], [20, 'How it ended']];
  const pxs = (v) => (v == null || v === '' ? '' : String(+v));
  const CURS = { USD: '$', EUR: '\u20ac', GBP: '\u00a3' };
  // cur: undefined = dollars, '' = mixed currencies (number only), others by code
  const money = (v, cur) => { if (v == null) return ''; const c = cur == null ? '$' : CURS[cur] || (cur ? cur + ' ' : ''); return (v < 0 ? '-' : '+') + c + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  const oneCur = (T) => { const a = [...new Set(T.filter((t) => t.pnl != null).map((t) => t.cur || 'USD'))]; return a.length > 1 ? '' : a[0]; };
  const hmin = (m) => (m >= 1440 ? Math.floor(m / 1440) + 'd ' + Math.floor(m % 1440 / 60) + 'h' : m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm');
  function trCalc(tr) {
    const c = {}, risk = tr.entry && tr.sl && !(tr.dir && (tr.entry - tr.sl) * tr.dir < 0) ? Math.abs(tr.entry - tr.sl) : 0; // a stop moved past the entry says nothing about the risk taken
    if (risk && tr.exit && tr.dir) c.r = (tr.exit - tr.entry) * tr.dir / risk;
    if (risk && tr.tp) c.rr = Math.abs(tr.tp - tr.entry) / risk;
    if (tr.open && tr.close && tr.close > tr.open) c.hold = Math.round((tr.close - tr.open) / 60000);
    if (tr.entry && tr.exit) { const near = (v) => v && Math.abs(tr.exit - v) <= Math.max(Math.abs(tr.entry - v) * 0.05, tr.entry * 0.0002); c.ended = near(tr.tp) ? 'Target hit' : near(tr.sl) ? 'Stopped out' : 'Closed by hand'; }
    c.win = tr.pnl != null ? tr.pnl > 0 : c.r != null ? c.r > 0 : tr.entry && tr.exit && tr.dir ? (tr.exit - tr.entry) * tr.dir > 0 : null;
    return c;
  }
  function trDesc(tr) {
    const l = tr.lots ? ' ' + tr.lots + ' lot' + (tr.lots === 1 ? '' : 's') + ' of' : '';
    let d = (tr.dir < 0 ? 'Sold' : tr.dir > 0 ? 'Bought' : 'Traded') + l + ' ' + esc(tr.sym || 'this market') + (tr.entry ? ' at ' + pxs(tr.entry) : '') + (tr.exit ? ' and closed at ' + pxs(tr.exit) : '') + '.';
    const st = [tr.sl ? 'stop ' + pxs(tr.sl) : '', tr.tp ? 'target ' + pxs(tr.tp) : ''].filter(Boolean).join(', ');
    if (st) d += ' ' + st[0].toUpperCase() + st.slice(1) + '.';
    return d;
  }
  // [label, value, class] for every fact this level shows, plus the next locked one.
  function trStats(tr, lv) {
    const c = trCalc(tr), o = [];
    o.push(['Result', tr.pnl != null ? money(tr.pnl, tr.cur) : c.win == null ? '--' : c.win ? 'Win' : 'Loss', c.win ? 'up' : c.win === false ? 'dn' : '']);
    if (lv >= 5 && c.hold != null) o.push(['Held', hmin(c.hold)]);
    if (lv >= 10 && c.r != null) o.push(['Return', (c.r >= 0 ? '+' : '') + c.r.toFixed(2) + 'R', c.r > 0 ? 'up' : c.r < 0 ? 'dn' : '']);
    if (lv >= 15 && c.rr != null) o.push(['Planned', '1:' + c.rr.toFixed(1)]);
    if (lv >= 20 && c.ended) o.push(['Ended', c.ended]);
    return { rows: o, next: TR_LV.find((x) => lv < x[0]) };
  }
  function spaceMini(s) { // tiny map of where things sit, for the space's tile
    const N = (s.nodes || []).filter((n) => !n.off); if (!N.length) return '';
    const xs = N.map((n) => n.x), ys = N.map((n) => n.y), x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys), w = Math.max(1, Math.max.apply(null, xs) - x0 + 220), hh = Math.max(1, Math.max.apply(null, ys) - y0 + 140);
    const id = (k) => N.find((n) => n.id === k), cx = (n) => n.x - x0 + 110, cy = (n) => n.y - y0 + 60;
    return '<svg class="spmini" viewBox="0 0 ' + w + ' ' + hh + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
      (s.links || []).map((l) => { const a = id(l[0]), b = id(l[1]); return a && b ? '<line x1="' + cx(a) + '" y1="' + cy(a) + '" x2="' + cx(b) + '" y2="' + cy(b) + '" stroke="#5c6370" stroke-width="' + Math.max(4, w / 60) + '"/>' : ''; }).join('') +
      N.map((n) => '<rect x="' + (n.x - x0) + '" y="' + (n.y - y0) + '" width="220" height="120" rx="24" fill="' + (n.t === 'text' ? MMC[n.c || 0] : n.t === 'trade' ? (trCalc(n.tr || {}).win ? '#1d3631' : '#3d2427') : '#2e3440') + '" stroke="#3a3f48" stroke-width="' + Math.max(3, w / 90) + '"/>').join('') + '</svg>';
  }
  function spaceTiles(all) {
    const L = (P.spaces || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0)), top = all ? L : L.slice(0, 12);
    return '<button class="wg spnew" data-spnew style="--i:0"><span class="spplus">+</span><b>New space</b></button>' +
      top.map((s, i) => '<button class="wg sptile" data-sp="' + esc(s.id) + '" style="--i:' + (i + 1) + '">' + spaceMini(s) + '<b class="spn">' + esc(s.name) + '</b><span class="wbot">' + plural((s.nodes || []).length, 'item') + (s.at ? ' &middot; ' + dayLabel(dayKey(s.at)) : '') + '</span></button>').join('') +
      (!all && L.length > 12 ? '<button class="wg wmore" data-jsub="spaces"><b>Show more</b><span class="wbot">' + L.length + ' in total</span></button>' : '');
  }
  function newSpace() {
    modal('<h3>New space</h3><p class="muted sm">A blank page for anything you want to keep: a real trading account, a strategy, a mistake you keep making.</p><label>Name</label><input id="sp_nm" maxlength="60" placeholder="e.g. FTMO 100k account"><div class="ibtns"><button class="btn ghost" id="sp_x">Cancel</button><button class="btn" id="sp_ok">Create</button></div>');
    tapOut(() => !!$('#sp_nm').value.trim());
    const go = () => {
      const name = $('#sp_nm').value.trim() || 'My space';
      P.spaces = P.spaces || [];
      const s = { id: newId(), name, at: Date.now(), nodes: [{ id: newId(), t: 'text', x: -110, y: -60, c: 1, text: name + '\n\nTap + below to add notes, pictures, videos or voice memos. Drag things around, and connect them with lines.' }], links: [] };
      P.spaces.push(s); saveP(); closeModal(); openSpace(s.id);
    };
    $('#sp_x').onclick = closeModal; $('#sp_ok').onclick = go;
    $('#sp_nm').onkeydown = (e) => { if (e.key === 'Enter') go(); };
    setTimeout(() => $('#sp_nm').focus(), 60);
  }
  // The space editor: a full-screen canvas. Drag empty space to move around, pinch or ctrl+scroll to zoom,
  // drag an item to move it, tap it to select (then Edit / Open / Connect / Delete).
  function openSpace(id) {
    const s = (P.spaces || []).find((x) => x.id === id); if (!s) return;
    s.nodes = s.nodes || []; s.links = s.links || [];
    const urls = {}; let sel = null, linking = null, saveT = 0;
    const cam = { x: 0, y: 0, z: 1 };
    const ov = document.createElement('div'); ov.id = 'mmx'; document.body.appendChild(ov); document.body.classList.add('mmopen');
    ov.innerHTML = '<div class="mmbar"><button class="ib" id="mm_back" aria-label="Back">' + UI.back + '</button><button class="mmname" id="mm_name"></button><div class="mmseg" role="group" aria-label="View"><button id="mm_vm">Map</button><button id="mm_vl">List</button></div><button class="ib" id="mm_menu" aria-label="Space menu">' + UI.menu + '</button></div>' +
      '<div class="mmmid"><div class="mmvp" id="mm_vp"><div class="mmw" id="mm_w"><svg class="mmlk" id="mm_lk"></svg></div></div><div class="mmlist" id="mm_list" hidden></div></div>' +
      '<div class="mmsel" id="mm_sel" hidden></div><div class="mmhint" id="mm_hint" hidden></div>' +
      '<div class="mmadd"><button id="mm_txt">' + UI.note + '<span>Note</span></button><button id="mm_pic">' + svg(Pa('M4 6H20V18H4Z') + Pa('M4 15L9 11L13 14L16 12L20 15') + Dt(15.5, 9)) + '<span>Picture or video</span></button><button id="mm_mic">' + svg(Pa('M12 4a3 3 0 0 1 3 3V12a3 3 0 0 1-6 0V7a3 3 0 0 1 3-3Z') + Pa('M6 11a6 6 0 0 0 12 0M12 17V20')) + '<span>Voice memo</span></button><button id="mm_trd">' + svg(Pa('M4 19L9 13L13 16L20 7') + Pa('M15 7H20V12')) + '<span>Trade</span></button><button id="mm_fit">' + UI.expand + '<span>Fit</span></button></div>' +
      '<input type="file" id="mm_file" accept="image/*,video/*" hidden><input type="file" id="mm_tfile" accept="image/*" hidden><input type="file" id="mm_hfile" accept=".xlsx,.html,.htm,.csv,.txt,text/html,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden>';
    const vp = $('#mm_vp'), W = $('#mm_w'), LK = $('#mm_lk');
    const touch = () => { s.at = Date.now(); clearTimeout(saveT); saveT = setTimeout(saveP, 400); };
    const node = (k) => s.nodes.find((n) => n.id === k);
    const onMap = () => s.nodes.filter((n) => !n.off);
    const isList = () => s.view === 'list';
    const applyCam = () => { W.style.transform = 'translate(' + cam.x + 'px,' + cam.y + 'px) scale(' + cam.z + ')'; };
    const dur = (t) => (isFinite(t) && t > 0 ? Math.floor(t / 60) + ':' + String(Math.round(t % 60)).padStart(2, '0') : '');
    async function mediaUrl(n) { if (urls[n.m]) return urls[n.m]; const b = await mGet(n.m); return b ? (urls[n.m] = URL.createObjectURL(b)) : null; }
    function nodeHTML(n) {
      if (n.t === 'trade') {
        const tr = n.tr || {}, st = trStats(tr, E.levelFor(P.xp)), c = trCalc(tr);
        return (n.m ? '<div class="mmmd" style="aspect-ratio:' + (n.ar || 1.6) + '"><span class="muted sm">Loading&hellip;</span></div>' : '') +
          '<div class="mmtrb"><div class="mmtrh"><b>' + esc(tr.sym || 'Trade') + '</b>' + (tr.dir ? '<span class="mmdir ' + (tr.dir > 0 ? 'up' : 'dn') + '">' + (tr.dir > 0 ? 'Long' : 'Short') + (tr.lots ? ' ' + tr.lots : '') + '</span>' : '') + (tr.open ? '<i>' + dayLabel(dayKey(tr.open)) + '</i>' : '') + '</div>' +
          '<p>' + trDesc(tr) + '</p><div class="mmtrs">' + st.rows.map((r) => '<span><i>' + r[0] + '</i><b class="' + (r[2] || '') + '">' + r[1] + '</b></span>').join('') + '</div>' +
          (st.next ? '<div class="mmtrl">' + LOCK.replace('aria-label="Premium"', 'aria-hidden="true"') + 'Level ' + st.next[0] + ' shows ' + st.next[1] + '</div>' : '') +
          (tr.note ? '<div class="mmcap">' + esc(tr.note) + '</div>' : '') + '</div>';
      }
      if (n.t === 'text') return '<div class="mmtx">' + (esc(n.text) || '<i class="muted">Empty note</i>') + '</div>';
      if (n.t === 'audio') return '<div class="mmau"><button class="mmplay" data-play="' + n.id + '" aria-label="Play">' + UI.play + '</button><span>Voice memo</span><em>' + dur(n.d) + '</em></div>' + (n.cap ? '<div class="mmcap">' + esc(n.cap) + '</div>' : '');
      return '<div class="mmmd" style="aspect-ratio:' + (n.ar || 1.5) + '"><span class="muted sm">Loading&hellip;</span></div>' + (n.cap ? '<div class="mmcap">' + esc(n.cap) + '</div>' : '');
    }
    function draw() {
      $('#mm_name').textContent = s.name;
      W.querySelectorAll('.mmn').forEach((el) => el.remove());
      onMap().forEach((n) => {
        const el = document.createElement('div'); el.className = 'mmn mm' + n.t + (sel === n.id ? ' sel' : '') + (linking === n.id ? ' lnk' : ''); el.dataset.n = n.id;
        el.style.left = n.x + 'px'; el.style.top = n.y + 'px'; if (n.t === 'text') el.style.background = MMC[n.c || 0];
        el.innerHTML = nodeHTML(n); W.appendChild(el);
        if ((n.t === 'img' || n.t === 'video' || n.t === 'trade') && n.m) mediaUrl(n).then((u) => {
          const box = el.querySelector('.mmmd'); if (!box) return;
          if (!u) { box.innerHTML = '<span class="muted sm">Saved on another device</span>'; return; }
          box.innerHTML = n.t !== 'video' ? '<img src="' + u + '" alt="" draggable="false">' : '<video src="' + u + '#t=0.1" muted playsinline preload="metadata"></video><span class="mmvbadge">' + UI.play + '</span>';
        });
      });
      lines(); bar(); drawList();
    }
    // ---- list view: the same things as on the map, in order, plus imported trades that are not on the map ----
    let listMax = 100;
    function drawList() {
      const L = $('#mm_list'), on = isList(); L.hidden = !on; $('#mm_fit').hidden = on;
      $('#mm_vm').classList.toggle('on', !on); $('#mm_vl').classList.toggle('on', on);
      if (!on) { L.innerHTML = ''; return; }
      const at = (n) => (n.tr && (n.tr.close || n.tr.open)) || 0, T = s.nodes.filter((n) => n.t === 'trade').sort((a, b) => at(b) - at(a)), O = s.nodes.filter((n) => n.t !== 'trade');
      const row = (n, ic, a, b, end) => '<button class="mmrow" data-li="' + n.id + '">' + ic + '<span class="mmrt"><b>' + a + '</b>' + (b ? '<i>' + b + '</i>' : '') + '</span>' + (end || '') + '</button>';
      let h = '<div class="mmlin">', day = null, open = false;
      T.slice(0, listMax).forEach((n) => {
        const tr = n.tr || {}, c = trCalc(tr), k = at(n) ? dayKey(at(n)) : 'old';
        if (k !== day) { h += (open ? '</div>' : '') + '<h4>' + (k === 'old' ? 'No date' : dayLabel(k)) + '</h4><div class="mmgrp">'; day = k; open = true; }
        h += row(n, tr.dir ? '<span class="mmdir ' + (tr.dir > 0 ? 'up' : 'dn') + '">' + (tr.dir > 0 ? 'Long' : 'Short') + '</span>' : '<span class="mmdir">Trade</span>', esc(tr.sym || 'Trade') + (tr.lots ? ' <em>' + tr.lots + '</em>' : ''),
          [at(n) ? clock(at(n)) : '', tr.entry && tr.exit ? pxs(tr.entry) + ' to ' + pxs(tr.exit) : '', tr.note ? esc(tr.note.slice(0, 60)) : ''].filter(Boolean).join(' &middot; '),
          '<span class="mmres ' + (c.win ? 'up' : c.win === false ? 'dn' : '') + '">' + (tr.pnl != null ? money(tr.pnl, tr.cur) : c.win == null ? '--' : c.win ? 'Win' : 'Loss') + '</span>');
      });
      if (open) h += '</div>';
      if (T.length > listMax) h += '<button class="morebtn" id="mm_lmore">Show more (' + (T.length - listMax) + ')</button>';
      if (O.length) h += '<h4>Notes and media</h4><div class="mmgrp">' + O.map((n) => {
        const tx = (n.text || '').trim().split('\n').filter(Boolean);
        return n.t === 'text' ? row(n, '<span class="mmric">' + UI.note + '</span>', esc((tx[0] || 'Empty note').slice(0, 80)), esc(tx.slice(1).join(' ').slice(0, 90))) :
          row(n, '<span class="mmric">' + (n.t === 'img' ? UI.expand : UI.play) + '</span>', n.t === 'img' ? 'Picture' : n.t === 'video' ? 'Video' : 'Voice memo' + (n.d ? ' <em>' + dur(n.d) + '</em>' : ''), esc((n.cap || '').slice(0, 90)));
      }).join('') + '</div>';
      if (!T.length && !O.length) h += '<p class="muted mmnone">Nothing here yet. Tap Trade below to import your trades, or add a note.</p>';
      L.innerHTML = h + '</div>';
      L.querySelectorAll('[data-li]').forEach((b) => (b.onclick = () => { const n = node(b.dataset.li); if (n) (n.t === 'text' ? editText(n) : n.t === 'trade' ? tradeView(n) : openMedia(n)); }));
      const mo = $('#mm_lmore'); if (mo) mo.onclick = () => { listMax += 200; drawList(); };
    }
    function setView(v) { if (s.view === v) return; s.view = v; sel = linking = null; touch(); draw(); $('#mm_list').scrollTop = 0; }
    $('#mm_vm').onclick = () => setView('map'); $('#mm_vl').onclick = () => setView('list');
    function lines() {
      const c = (n) => { const el = W.querySelector('[data-n="' + n.id + '"]'); return el ? [n.x + el.offsetWidth / 2, n.y + el.offsetHeight / 2] : [n.x, n.y]; };
      LK.innerHTML = s.links.map((l) => { const a = node(l[0]), b = node(l[1]); if (!a || !b) return ''; const p = c(a), q = c(b), mx = (p[0] + q[0]) / 2;
        return '<path d="M' + p[0] + ' ' + p[1] + ' C' + mx + ' ' + p[1] + ' ' + mx + ' ' + q[1] + ' ' + q[0] + ' ' + q[1] + '"/>'; }).join('');
    }
    function bar() {
      const b = $('#mm_sel'), n = sel && node(sel), hint = $('#mm_hint');
      hint.hidden = !linking; if (linking) hint.textContent = 'Tap another item to connect it (tap a connected one to remove the line)';
      if (!n || isList()) { b.hidden = true; return; }
      b.hidden = false;
      b.innerHTML = (n.t === 'text' ? '<button data-a="edit">Edit</button>' : n.t === 'trade' ? '<button data-a="open">Open</button><button data-a="tedit">Edit</button>' : '<button data-a="open">Open</button><button data-a="cap">Caption</button>') +
        '<button data-a="link"' + (linking ? ' class="on"' : '') + '>Connect</button><button data-a="del" class="dn">Delete</button>';
      b.querySelectorAll('[data-a]').forEach((x) => (x.onclick = () => act(x.dataset.a, n)));
    }
    function act(a, n) {
      if (a === 'edit') editText(n);
      else if (a === 'cap') editText(n, true);
      else if (a === 'open') (n.t === 'trade' ? tradeView(n) : openMedia(n));
      else if (a === 'tedit') tradeForm(n.tr || {}, n);
      else if (a === 'link') { linking = linking ? null : n.id; draw(); }
      else if (a === 'del') {
        if (n.t !== 'text' && !confirm('Delete this ' + (n.t === 'audio' ? 'voice memo' : n.t === 'video' ? 'video' : n.t === 'trade' ? 'trade' : 'picture') + '?')) return;
        s.nodes = s.nodes.filter((x) => x !== n); s.links = s.links.filter((l) => l[0] !== n.id && l[1] !== n.id);
        if (n.m) { mDel(n.m); if (urls[n.m]) URL.revokeObjectURL(urls[n.m]); }
        sel = linking = null; touch(); draw();
      }
    }
    function editText(n, cap) {
      modal('<h3>' + (cap ? 'Caption' : 'Note') + '</h3><textarea id="mm_ta" rows="' + (cap ? 3 : 7) + '" placeholder="' + (cap ? 'What is this?' : 'Write anything') + '">' + esc(cap ? n.cap || '' : n.text || '') + '</textarea>' +
        (cap ? '' : '<label>Colour</label><div class="mmcols">' + MMC.map((c, i) => '<button class="mmcol' + ((n.c || 0) === i ? ' on' : '') + '" data-c="' + i + '" style="background:' + c + '" aria-label="Colour ' + (i + 1) + '"></button>').join('') + '</div>') +
        '<div class="ibtns"><button class="btn ghost" id="mm_cx">Cancel</button><button class="btn" id="mm_ok">Save</button></div>');
      let col = n.c || 0;
      document.querySelectorAll('.mmcol').forEach((b) => (b.onclick = () => { col = +b.dataset.c; document.querySelectorAll('.mmcol').forEach((x) => x.classList.toggle('on', x === b)); }));
      $('#mm_cx').onclick = closeModal;
      $('#mm_ok').onclick = () => { const v = $('#mm_ta').value.slice(0, 4000); if (cap) n.cap = v.trim(); else { n.text = v; n.c = col; } touch(); closeModal(); draw(); };
      setTimeout(() => $('#mm_ta').focus(), 60);
    }
    async function openMedia(n) {
      const u = await mediaUrl(n); if (!u) { toast('This file is saved on another device'); return; }
      modal('<div class="mmview">' + (n.t === 'img' ? '<img src="' + u + '" alt="">' : n.t === 'video' ? '<video src="' + u + '" controls playsinline autoplay></video>' : '<audio src="' + u + '" controls autoplay></audio>') + '</div>' + (n.cap ? '<p class="dvtx" style="margin-top:10px">' + esc(n.cap) + '</p>' : '') + '<button class="btn ghost" id="mm_vx" style="width:100%;margin-top:10px">Close</button>', 'mmsheet');
      tapOut(); $('#mm_vx').onclick = closeModal;
    }
    const center = () => { const r = vp.getBoundingClientRect(); return [(r.width / 2 - cam.x) / cam.z, (r.height / 2 - cam.y) / cam.z]; };
    // New things go next to the selected item (and get connected to it, like a mind map), otherwise in the middle of the view.
    // They slide down until they don't cover anything.
    const size = (n) => { const el = W.querySelector('[data-n="' + n.id + '"]'); return el ? [el.offsetWidth, el.offsetHeight] : [n.t === 'text' ? 220 : 240, n.t === 'audio' ? 60 : 160]; };
    function add(n) { n.id = newId(); s.nodes.push(n); return place(n); }
    function place(n) {
      const par = sel && node(sel), c = center(), nw = n.t === 'text' ? 220 : n.t === 'trade' ? 270 : 240, nh = n.t === 'audio' ? 60 : n.t === 'text' ? 90 : n.t === 'trade' ? 340 : Math.round(240 / (n.ar || 1.5));
      let x = par ? par.x + size(par)[0] + 60 : Math.round(c[0] - nw / 2), y = par ? par.y : Math.round(c[1] - nh / 2);
      const hit = () => onMap().some((o) => { if (o === n) return false; const z = size(o); return x < o.x + z[0] + 16 && x + nw + 16 > o.x && y < o.y + z[1] + 16 && y + nh + 16 > o.y; });
      for (let i = 0; i < 60 && hit(); i++) y += 40;
      n.x = Math.round(x); n.y = Math.round(y);
      if (par) s.links.push([par.id, n.id]);
      sel = n.id; linking = null; touch(); draw();
      requestAnimationFrame(() => { const r = vp.getBoundingClientRect(), sx = n.x * cam.z + cam.x, sy = n.y * cam.z + cam.y; if (sx < 0 || sy < 0 || sx + nw * cam.z > r.width || sy + nh * cam.z > r.height) { cam.x = r.width / 2 - (n.x + nw / 2) * cam.z; cam.y = r.height / 2 - (n.y + nh / 2) * cam.z; applyCam(); } });
      return n;
    }
    function fit() {
      const r = vp.getBoundingClientRect(); if (!onMap().length) { cam.x = r.width / 2; cam.y = r.height / 2; cam.z = 1; applyCam(); return; }
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      onMap().forEach((n) => { const el = W.querySelector('[data-n="' + n.id + '"]'), w = el ? el.offsetWidth : 220, h = el ? el.offsetHeight : 120; x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x + w); y1 = Math.max(y1, n.y + h); });
      cam.z = Math.max(0.2, Math.min(1.2, Math.min((r.width - 48) / (x1 - x0), (r.height - 48) / (y1 - y0))));
      cam.x = r.width / 2 - (x0 + x1) / 2 * cam.z; cam.y = r.height / 2 - (y0 + y1) / 2 * cam.z; applyCam();
    }
    // ---- adding things ----
    $('#mm_txt').onclick = () => editText(add({ t: 'text', text: '', c: 0 }));
    $('#mm_pic').onclick = () => $('#mm_file').click();
    $('#mm_file').onchange = async (e) => {
      const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      try {
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        if (/^image\//.test(f.type)) {
          const sh = await shrink(f), m = newId();
          await mPut(m, sh.blob); add({ t: 'img', m, ar: sh.ar });
        } else if (/^video\//.test(f.type)) {
          if (f.size > 300 * 1024 * 1024) { toast('That video is too big (300 MB max)'); return; }
          const ar = await new Promise((ok) => { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => { ok(v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 1.78); URL.revokeObjectURL(v.src); }; v.onerror = () => ok(1.78); v.src = URL.createObjectURL(f); });
          const m = newId(); await mPut(m, f); add({ t: 'video', m, ar: +ar.toFixed(3) });
        } else toast('Pick a picture or a video');
      } catch (err) { toast('Could not add that file. Your device may be out of space.'); }
    };
    async function shrink(blob) { // any picture -> JPEG at most 1600px, kept on this device
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = URL.createObjectURL(blob); });
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement('canvas');
      cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(img.src);
      return { blob: await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.85)), ar: +(cv.width / cv.height).toFixed(3) };
    }
    // ---- trades: screenshot -> read on the device -> check the form -> card on the map ----
    $('#mm_trd').onclick = () => {
      modal('<h3>Add trades</h3><div class="aclist"><button class="acrow" data-ta="file"><span><b>Import from MetaTrader 5</b><small>Your whole trade history from one file</small></span></button><button class="acrow" data-ta="shot"><span><b>From a screenshot</b><small>One trade, from any platform</small></span></button><button class="acrow" data-ta="hand"><span><b>Type it in</b></span></button></div>');
      tapOut();
      document.querySelectorAll('[data-ta]').forEach((b) => (b.onclick = () => (b.dataset.ta === 'file' ? importStart() : b.dataset.ta === 'shot' ? shotStart() : tradeForm({}, null, null))));
    };
    // ---- a whole trade history from one file: how to get it -> read on the device -> check -> into the list ----
    function importStart() {
      modal('<h3>Import from MetaTrader 5</h3><ol class="mmsteps"><li>On a computer, open MetaTrader 5 and press <b>Ctrl+T</b>.</li><li>Open the <b>History</b> tab. Right-click it to pick the period.</li><li>Right-click again, choose <b>Report</b>, then <b>Open XML</b> or <b>HTML</b>, and save the file.</li><li>Choose that file here, or send it to your phone and choose it there.</li></ol>' +
        '<p class="muted sm">The MetaTrader phone app can\'t make this file. The file itself is read on this device. The trades you add are saved with this space.</p><button class="btn big" id="ti_pick">Choose file</button><p class="muted sm">MetaTrader 4 statements and CSV files with a trade list often work too.</p>');
      tapOut(); $('#ti_pick').onclick = () => $('#mm_hfile').click();
    }
    $('#mm_hfile').onchange = async (e) => {
      const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      modal('<div class="mmrec"><div class="mmspin"></div><b style="font-size:18px">Reading your trades</b></div>');
      let r;
      try { r = await TradeImport.read(await f.arrayBuffer()); }
      catch (err) {
        modal('<h3>That file didn\'t work</h3><p>' + esc(err && err.code ? err.message : 'Retest could not read this file. Export it from MetaTrader again and try once more.') + '</p><div class="ibtns"><button class="btn ghost" id="ti_x">Close</button><button class="btn" id="ti_again">Try another file</button></div>');
        tapOut(); $('#ti_x').onclick = closeModal; $('#ti_again').onclick = () => $('#mm_hfile').click(); return;
      }
      if (ov.isConnected) importCheck(r);
    };
    function importCheck(r) {
      const have = s.nodes.filter((n) => n.t === 'trade' && n.tr).map((n) => n.tr), d = TradeImport.compare(have, r.trades), upd = d.change.filter((c) => c[1].tkc && c[0].tk).length;
      // The whole profile has to stay under the cloud limit (900 KB, sync.js), so very long histories keep the newest trades.
      const room = Math.max(0, Math.floor((700000 - JSON.stringify(P).length) / 260)), add = d.fresh.slice(0, Math.min(room, 1500)), cut = d.fresh.length - add.length;
      const by = {}; r.trades.forEach((t) => (by[t.sym] = (by[t.sym] || 0) + 1));
      const syms = Object.keys(by).sort((a, b) => by[b] - by[a]), span = add.length ? add : r.trades, last = span[0].close, first = span[span.length - 1].close, day = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      let cur = r.cur || (have.find((t) => t.tk) || {}).cur || 'USD';
      const line = (a, b) => '<div class="srow"><span>' + a + '</span><b>' + b + '</b></div>', net = () => { const v = add.reduce((a, t) => a + t.pnl, 0); return '<em class="' + (v > 0 ? 'up' : v < 0 ? 'dn' : '') + '">' + money(v, cur) + '</em>'; };
      modal('<h3>' + (add.length ? 'Found ' + plural(add.length, 'new trade') : upd ? 'Found updates' : 'Nothing new') + '</h3><div class="card tisum">' + line('Dates', day(first) === day(last) ? day(last) : day(first) + ' to ' + day(last)) + line('Markets', syms.slice(0, 3).map(esc).join(', ') + (syms.length > 3 ? ' +' + (syms.length - 3) : '')) +
        (add.length ? line('Result after costs', '<span id="ti_net">' + net() + '</span>') : '') + (d.same ? line('Already in this space', d.same) : '') + (upd ? line('Updated since last import', upd) : '') + '</div>' +
        (add.length && !r.cur ? '<label>Account currency</label><div class="chips">' + Object.keys(CURS).map((c) => '<button class="chip' + (c === cur ? ' on' : '') + '" data-tcur="' + c + '">' + c + '</button>').join('') + '</div>' : '') +
        (cut ? '<p class="muted sm">There is room for the newest ' + add.length + '. ' + plural(cut, 'older trade') + ' will be left out.</p>' : '') +
        '<p class="muted sm">These stay out of your practice stats, gold and XP.</p><div class="ibtns">' + (add.length || d.change.length ? '<button class="btn ghost" id="ti_x">Cancel</button><button class="btn" id="ti_ok">' + (add.length ? 'Add ' + plural(add.length, 'trade') : 'Update') + '</button>' : '<button class="btn" id="ti_x">OK</button>') + '</div>');
      tapOut(); $('#ti_x').onclick = closeModal;
      document.querySelectorAll('[data-tcur]').forEach((b) => (b.onclick = () => { cur = b.dataset.tcur; document.querySelectorAll('[data-tcur]').forEach((x) => x.classList.toggle('on', x === b)); $('#ti_net').innerHTML = net(); }));
      const ok = $('#ti_ok'); if (ok) ok.onclick = () => {
        d.change.forEach((c) => { Object.keys(c[1]).forEach((k) => { if (c[1][k] != null) c[0][k] = c[1][k]; }); if (cur !== 'USD' && !c[0].cur) c[0].cur = cur; });
        add.forEach((t) => { if (cur !== 'USD') t.cur = cur; s.nodes.push({ id: newId(), t: 'trade', off: 1, x: 0, y: 0, tr: t }); });
        s.view = 'list'; sel = linking = null; listMax = 100; touch(); closeModal(); draw(); $('#mm_list').scrollTop = 0;
        toast(add.length ? plural(add.length, 'trade') + ' added' : 'Trades updated');
      };
    }
    const shotStart = () => {
      modal('<h3>Add a trade</h3><p class="muted sm">Pick a screenshot of a trade you took, from MetaTrader, TradingView or your broker\'s app. Retest reads it on this device (nothing is uploaded) and writes it up with the stats you have unlocked.</p>' +
        '<div class="mmdemo"><img src="ocr/demo-trade.png" alt="Example of a trade screenshot"><span>Example</span></div>' +
        '<div class="ibtns"><button class="btn ghost" id="tr_demo">Try the example</button><button class="btn" id="tr_pick">Choose screenshot</button></div>');
      tapOut();
      if (window.TradeOCR) TradeOCR.warm();
      $('#tr_pick').onclick = () => $('#mm_tfile').click();
      $('#tr_demo').onclick = async () => { try { readShot(await (await fetch('ocr/demo-trade.png')).blob()); } catch (e) { toast('Could not load the example'); } };
    };
    $('#mm_tfile').onchange = (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) readShot(f); };
    async function readShot(blob) {
      modal('<div class="mmrec"><div class="mmspin"></div><b style="font-size:18px">Reading your screenshot</b><p class="muted sm" id="tr_prog">Getting the reader ready&hellip;</p></div>');
      let shot = null, tr = {};
      try { shot = await shrink(blob); } catch (e) { closeModal(); toast('That file is not a picture'); return; }
      try {
        if (!window.TradeOCR) throw new Error('no reader');
        const r = await TradeOCR.read(blob, (m) => { const el = $('#tr_prog'); if (!el) return; el.textContent = m.status === 'recognizing text' ? 'Reading the numbers ' + Math.round((m.progress || 0) * 100) + '%' : /load/.test(m.status || '') ? 'Getting the reader ready (only slow the first time)' : 'Working on it'; });
        tr = r.trade || {};
      } catch (e) { tr = {}; }
      tradeForm(tr, null, shot);
    }
    // Check-and-fix form. n = existing trade node (edit), shot = { blob, ar } for a new one.
    function tradeForm(tr, n, shot) {
      const f = Object.assign({}, tr), isNew = !n, found = Object.keys(tr).filter((k) => k !== 'note').length;
      const dt = (ms) => { if (!ms) return ''; const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
      const inp = (k, label, type, ph) => '<div><label>' + label + '</label><input data-tf="' + k + '" type="' + (type || 'number') + '"' + (type ? '' : ' inputmode="decimal" step="any"') + ' value="' + esc(type === 'datetime-local' ? dt(f[k]) : f[k] == null ? '' : f[k]) + '" placeholder="' + (ph || '') + '"></div>';
      const prev = shot ? URL.createObjectURL(shot.blob) : null;
      modal('<h3>' + (isNew ? 'Check your trade' : 'Edit trade') + '</h3>' +
        (isNew && shot ? '<p class="muted sm">' + (found >= 4 ? 'Here is what Retest read. Fix anything that is off.' : found ? 'Retest could only read part of it. Fill in the rest.' : 'Retest couldn\'t read this one. Type in what you know.') + '</p>' : '') +
        (prev ? '<img class="mmtrimg" src="' + prev + '" alt="">' : '') +
        '<div class="grid2">' + inp('sym', 'Market', 'text', 'XAUUSD') + '<div><label>Direction</label><div class="chips"><button class="chip' + (f.dir > 0 ? ' on' : '') + '" data-tdir="1">Buy</button><button class="chip' + (f.dir < 0 ? ' on' : '') + '" data-tdir="-1">Sell</button></div></div>' +
        inp('entry', 'Entry price') + inp('exit', 'Exit price') + inp('sl', 'Stop loss') + inp('tp', 'Take profit') + inp('lots', 'Lots') + inp('pnl', 'Profit (' + (CURS[f.cur || 'USD'] || esc(f.cur)) + ')', null, '-50 for a loss') +
        inp('open', 'Opened', 'datetime-local') + inp('close', 'Closed', 'datetime-local') + '</div>' +
        '<label>Your note</label><textarea data-tf="note" rows="3" placeholder="Why you took it, how it felt">' + esc(f.note || '') + '</textarea>' +
        '<div class="ibtns"><button class="btn ghost" id="tf_x">Cancel</button><button class="btn" id="tf_ok">' + (isNew ? 'Add to space' : 'Save') + '</button></div>', 'mmtrf');
      document.querySelectorAll('[data-tdir]').forEach((b) => (b.onclick = () => { f.dir = +b.dataset.tdir; document.querySelectorAll('[data-tdir]').forEach((x) => x.classList.toggle('on', x === b)); }));
      $('#tf_x').onclick = () => { if (prev) URL.revokeObjectURL(prev); closeModal(); };
      $('#tf_ok').onclick = async () => {
        const o = { dir: f.dir || 0 };
        document.querySelectorAll('[data-tf]').forEach((el) => {
          const k = el.dataset.tf, v = el.value.trim(); if (!v) return;
          if (k === 'sym') o.sym = v.toUpperCase().slice(0, 16); else if (k === 'note') o.note = v.slice(0, 2000);
          else if (k === 'open' || k === 'close') { const t = new Date(v).getTime(); if (isFinite(t)) o[k] = t; }
          else { const x = parseFloat(v.replace(',', '.')); if (isFinite(x)) o[k] = x; }
        });
        if (!o.dir) delete o.dir;
        ['tk', 'tkc', 'fee', 'cur'].forEach((k) => { if (tr[k] != null) o[k] = tr[k]; }); // where an imported trade came from
        if (prev) URL.revokeObjectURL(prev);
        if (n) { n.tr = o; touch(); closeModal(); draw(); return; }
        const t = { t: 'trade', tr: o };
        if (shot) { try { t.m = newId(); await mPut(t.m, shot.blob); t.ar = shot.ar; } catch (e) { delete t.m; toast('Could not keep the screenshot, the trade is saved'); } }
        closeModal(); add(t);
      };
    }
    async function tradeView(n) {
      const tr = n.tr || {}, st = trStats(tr, E.levelFor(P.xp)), u = n.m ? await mediaUrl(n) : null;
      modal('<div class="ihead"><h3>' + esc(tr.sym || 'Trade') + (tr.dir ? ' &middot; ' + (tr.dir > 0 ? 'Long' : 'Short') : '') + '</h3><button class="ib" id="tv_x" aria-label="Close">' + UI.close + '</button></div>' +
        (u ? '<img class="mmtrimg big" src="' + u + '" alt="">' : n.m ? '<p class="muted sm">The screenshot is saved on another device.</p>' : '') +
        '<p class="dvtx" style="margin-top:10px">' + trDesc(tr) + (tr.open ? ' Opened ' + whenIrl(tr.open) + (tr.close ? ', closed ' + whenIrl(tr.close) : '') + '.' : '') + '</p>' +
        '<div class="sboxes">' + st.rows.map((r) => '<div class="sbox"><i>' + r[0] + '</i><b class="' + (r[2] || '') + '">' + r[1] + '</b></div>').join('') + '</div>' +
        (st.next ? '<div class="card lockc" style="margin-top:10px">' + LOCK.replace('aria-label="Premium"', 'aria-hidden="true"') + '<span>Level ' + st.next[0] + ' shows <b>' + st.next[1] + '</b></span></div>' : '') +
        (tr.fee ? '<p class="muted sm">Result includes ' + money(tr.fee, tr.cur) + ' commission and swap.</p>' : '') +
        (tr.note ? '<div class="dvsec"><h4>Your note</h4><p class="dvtx">' + esc(tr.note) + '</p></div>' : '') +
        '<div class="ibtns">' + (isList() ? '<button class="btn ghost dnb" id="tv_d">Delete</button><button class="btn ghost" id="tv_m">Show on map</button>' : '') + '<button class="btn ghost" id="tv_e">' + (tr.note ? 'Edit' : 'Edit or add note') + '</button></div>', 'dv mmsheet');
      if (isList()) {
        $('#tv_d').onclick = () => { closeModal(); act('del', n); };
        $('#tv_m').onclick = () => { closeModal(); s.view = 'map'; if (n.off) { delete n.off; sel = null; place(n); } else { sel = n.id; draw(); } const r = vp.getBoundingClientRect(); cam.z = Math.max(cam.z, 0.8); cam.x = r.width / 2 - (n.x + 135) * cam.z; cam.y = r.height / 2 - (n.y + 110) * cam.z; applyCam(); };
      }
      tapOut(); $('#tv_x').onclick = closeModal; $('#tv_e').onclick = () => tradeForm(tr, n);
    }
    // Stats for this space's trades only (from the space menu). Same level gates as Journal & Data.
    function spaceStats() {
      const lv = E.levelFor(P.xp), T = s.nodes.filter((x) => x.t === 'trade').map((x) => Object.assign({ c: trCalc(x.tr || {}) }, x.tr || {}));
      const box = (l, v, c) => '<div class="sbox"><i>' + l + '</i><b class="' + (c || '') + '">' + v + '</b></div>', sg = (v) => (v > 0 ? 'up' : v < 0 ? 'dn' : '');
      const cur = oneCur(T);
      let h = '<div class="ihead"><h3>' + esc(s.name) + ' stats</h3><button class="ib" id="ss_x" aria-label="Close">' + UI.close + '</button></div>';
      if (!T.length) h += '<p class="muted">Add trades to this space (the Trade button at the bottom) and their stats show up here.</p>';
      else {
        const P$ = T.filter((t) => t.pnl != null), net = P$.reduce((a, t) => a + t.pnl, 0), dec = T.filter((t) => t.c.win != null), w = dec.filter((t) => t.c.win).length;
        const R = T.filter((t) => t.c.r != null), avgR = R.length ? R.reduce((a, t) => a + t.c.r, 0) / R.length : null;
        const gw = P$.filter((t) => t.pnl > 0).reduce((a, t) => a + t.pnl, 0), gl = -P$.filter((t) => t.pnl < 0).reduce((a, t) => a + t.pnl, 0);
        h += '<div class="sboxes">' + box('Profit', P$.length ? money(net, cur) : '--', sg(net)) + box('Win rate', dec.length ? Math.round(w / dec.length * 100) + '%' : '--') +
          (lv >= 5 ? box('Trades', T.length) : '') + (lv >= 10 ? box('Avg return', avgR == null ? '--' : (avgR >= 0 ? '+' : '') + avgR.toFixed(2) + 'R', sg(avgR)) : '') +
          (lv >= 15 ? box('Profit factor', gl ? (gw / gl).toFixed(2) : gw ? '99+' : '--') : '') + '</div>';
        if (lv >= 20) {
          const H = T.filter((t) => t.c.hold != null), grp = {}; T.forEach((t) => { const k = t.sym || 'Other'; (grp[k] = grp[k] || []).push(t); });
          const side = (d) => { const a = dec.filter((t) => t.dir === d); return a.length ? Math.round(a.filter((t) => t.c.win).length / a.length * 100) + '% of ' + a.length : '--'; };
          h += '<div class="card" style="margin-top:10px">' + [['Best / worst trade', P$.length ? money(Math.max.apply(null, P$.map((t) => t.pnl)), cur) + ' / ' + money(Math.min.apply(null, P$.map((t) => t.pnl)), cur) : '--'], ['Average time in a trade', H.length ? hmin(Math.round(H.reduce((a, t) => a + t.c.hold, 0) / H.length)) : '--'], ['Longs won', side(1)], ['Shorts won', side(-1)]].map((r) => '<div class="srow"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('') + '</div>' +
            '<div class="card"><b>By market</b><table class="dt"><tr><th></th><th>n</th><th>WR</th><th>Net</th></tr>' + Object.keys(grp).map((k) => { const a = grp[k], d = a.filter((t) => t.c.win != null), p = a.filter((t) => t.pnl != null).reduce((x, t) => x + t.pnl, 0); return '<tr><td>' + esc(k) + '</td><td>' + a.length + '</td><td>' + (d.length ? Math.round(d.filter((t) => t.c.win).length / d.length * 100) + '%' : '--') + '</td><td class="' + sg(p) + '">' + money(p, cur) + '</td></tr>'; }).join('') + '</table></div>';
        }
        const nx = STAT_LV.find((x) => lv < x[0]);
        if (nx) h += '<div class="card lockc" style="margin-top:10px">' + LOCK.replace('aria-label="Premium"', 'aria-hidden="true"') + '<span>Level ' + nx[0] + ' unlocks <b>' + nx[1] + '</b></span></div>';
        h += '<p class="muted sm">' + (cur === '' ? 'These trades are in different currencies, so the totals are rough. ' : '') + 'Only the trades in this space count. Your Retest practice stats stay separate.</p>';
      }
      modal(h, 'dv'); tapOut(); $('#ss_x').onclick = closeModal;
    }
    $('#mm_mic').onclick = async () => {
      if (!window.MediaRecorder || !navigator.mediaDevices) { toast('Voice memos are not supported in this browser'); return; }
      let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { toast('Microphone access was blocked'); return; }
      const rec = new MediaRecorder(stream), parts = [], t0 = Date.now(); let keep = true, tick = 0;
      rec.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop()); clearInterval(tick); if (!keep || !parts.length) return;
        const blob = new Blob(parts, { type: rec.mimeType || 'audio/mp4' }), m = newId();
        try { await mPut(m, blob); add({ t: 'audio', m, d: Math.round((Date.now() - t0) / 1000) }); } catch (e) { toast('Could not save the memo'); }
      };
      rec.start();
      modal('<div class="mmrec"><span class="mmdot"></span><b id="mm_rt">0:00</b><p class="muted sm">Recording&hellip;</p></div><div class="ibtns"><button class="btn ghost" id="mm_rc">Cancel</button><button class="btn" id="mm_rs">Stop and save</button></div>');
      tick = setInterval(() => { const e = $('#mm_rt'); if (e) e.textContent = dur((Date.now() - t0) / 1000) || '0:00'; if (Date.now() - t0 > 600000) $('#mm_rs').click(); }, 250);
      $('#mm_rc').onclick = () => { keep = false; rec.stop(); closeModal(); };
      $('#mm_rs').onclick = () => { rec.stop(); closeModal(); };
    };
    $('#mm_fit').onclick = fit;
    // ---- header ----
    const close = () => { clearTimeout(saveT); saveP(); Object.values(urls).forEach((u) => URL.revokeObjectURL(u)); document.removeEventListener('keydown', key); ov.remove(); document.body.classList.remove('mmopen'); if (tab === 'stats') renderStats(); };
    $('#mm_back').onclick = close;
    const rename = () => {
      modal('<h3>Rename space</h3><input id="mm_nm" maxlength="60" value="' + esc(s.name) + '"><div class="ibtns"><button class="btn ghost" id="mm_nx">Cancel</button><button class="btn" id="mm_ny">Save</button></div>');
      $('#mm_nx').onclick = closeModal; $('#mm_ny').onclick = () => { s.name = $('#mm_nm').value.trim() || s.name; touch(); closeModal(); draw(); };
    };
    $('#mm_name').onclick = rename;
    $('#mm_menu').onclick = () => {
      modal('<h3>' + esc(s.name) + '</h3><div class="aclist"><button class="acrow" data-m="stats"><span><b>Stats</b><small>From the trades in this space</small></span></button>' + (s.nodes.some((n) => n.off) ? '<button class="acrow" data-m="unimp"><span><b>Remove imported trades</b><small>Keeps the ones on your map or with a note</small></span></button>' : '') + '<button class="acrow" data-m="ren"><span><b>Rename</b></span></button><button class="acrow" data-m="fit"><span><b>Fit everything on screen</b></span></button><button class="acrow" data-m="del"><span><b class="dn">Delete this space</b></span></button></div><p class="muted sm">Notes and lines sync with your account. Pictures, videos and voice memos are kept on this device.</p>');
      tapOut();
      document.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => {
        const m = b.dataset.m; closeModal();
        if (m === 'stats') spaceStats(); else if (m === 'ren') rename(); else if (m === 'unimp') { const k = s.nodes.filter((n) => n.off && !(n.tr && n.tr.note)); if (!k.length) toast('All of them have notes or are on your map'); else if (confirm('Remove ' + plural(k.length, 'imported trade') + ' from this space?')) { s.nodes = s.nodes.filter((n) => !k.includes(n)); touch(); draw(); } } else if (m === 'fit') { setView('map'); fit(); }
        else if (confirm('Delete "' + s.name + '" and everything in it? This can\'t be undone.')) { s.nodes.forEach((n) => n.m && mDel(n.m)); P.spaces = P.spaces.filter((x) => x !== s); saveP(); close(); }
      }));
    };
    const key = (e) => {
      if ($('#modal').classList.contains('on') || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName)) return;
      if (e.key === 'Escape') { if (sel || linking) { sel = linking = null; draw(); } else close(); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) act('del', node(sel));
    };
    document.addEventListener('keydown', key);
    // ---- moving around: pan, pinch-zoom, drag items, tap to select ----
    const pts = new Map(); let g = null;
    const zoomAt = (px, py, z) => { z = Math.max(0.2, Math.min(3, z)); cam.x = px - (px - cam.x) * z / cam.z; cam.y = py - (py - cam.y) * z / cam.z; cam.z = z; applyCam(); };
    vp.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.mmplay')) return;
      vp.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const p = [...pts.values()]; g = { pinch: true, d: Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]), z: cam.z }; return; }
      const el = e.target.closest('.mmn');
      g = { sx: e.clientX, sy: e.clientY, moved: false, n: el ? node(el.dataset.n) : null, el, ox: cam.x, oy: cam.y };
      if (g.n) { g.nx = g.n.x; g.ny = g.n.y; }
    });
    vp.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId) || !g) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
      const r = vp.getBoundingClientRect();
      if (g.pinch) { const p = [...pts.values()]; if (p.length < 2) return; const d = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]); zoomAt((p[0][0] + p[1][0]) / 2 - r.left, (p[0][1] + p[1][1]) / 2 - r.top, g.z * d / g.d); return; }
      const dx = e.clientX - g.sx, dy = e.clientY - g.sy; if (!g.moved && Math.hypot(dx, dy) < 5) return; g.moved = true;
      if (g.n) { g.n.x = Math.round(g.nx + dx / cam.z); g.n.y = Math.round(g.ny + dy / cam.z); g.el.style.left = g.n.x + 'px'; g.el.style.top = g.n.y + 'px'; lines(); }
      else { cam.x = g.ox + dx; cam.y = g.oy + dy; applyCam(); }
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId);
      if (!g) return;
      if (g.pinch) { if (!pts.size) g = null; return; }
      if (g.moved) { if (g.n) touch(); }
      else if (g.n) {
        if (linking && linking !== g.n.id) { const a = linking, b = g.n.id, i = s.links.findIndex((l) => (l[0] === a && l[1] === b) || (l[0] === b && l[1] === a)); if (i >= 0) s.links.splice(i, 1); else s.links.push([a, b]); linking = null; sel = b; touch(); }
        else if (sel === g.n.id && !linking) { if (g.n.t === 'text') editText(g.n); else if (g.n.t === 'trade') tradeView(g.n); else openMedia(g.n); }
        else sel = g.n.id;
        draw();
      } else if (sel || linking) { sel = linking = null; draw(); }
      g = null;
    };
    vp.addEventListener('pointerup', up); vp.addEventListener('pointercancel', up);
    vp.addEventListener('wheel', (e) => { e.preventDefault(); const r = vp.getBoundingClientRect(); if (e.ctrlKey || e.metaKey) zoomAt(e.clientX - r.left, e.clientY - r.top, cam.z * Math.exp(-e.deltaY / 300)); else { cam.x -= e.deltaX; cam.y -= e.deltaY; applyCam(); } }, { passive: false });
    vp.addEventListener('click', async (e) => {
      const b = e.target.closest('.mmplay'); if (!b) return; e.stopPropagation();
      const n = node(b.dataset.play), u = n && await mediaUrl(n); if (!u) { toast('This memo is saved on another device'); return; }
      const cur = openSpace._au; if (cur && cur.src === u && !cur.paused) { cur.pause(); b.innerHTML = UI.play; return; }
      if (cur) cur.pause(); const a = openSpace._au = new Audio(u); a.play().catch(() => {}); b.innerHTML = UI.pause; a.onended = () => (b.innerHTML = UI.play);
    });
    draw(); requestAnimationFrame(() => { fit(); lines(); });
  }

  // ----- detail sheets: everything that was entered, read-only, plus reflections added later -----
  const dvr = (l, v, cls) => (v == null || v === '' ? '' : '<div class="srow"><span>' + l + '</span><b class="' + (cls || '') + '">' + v + '</b></div>');
  const dvtx = (title, t) => (t ? '<div class="dvsec"><h4>' + title + '</h4><p class="dvtx">' + esc(t) + '</p></div>' : '');
  function detailSheet(o) {
    const R = o.obj ? o.obj.refl || [] : null;
    modal('<div class="ihead"><h3>' + (o.title || '') + '</h3><button class="ib" id="dv_x" title="Close">' + UI.close + '</button></div>' + (o.sub ? '<div class="muted sm">' + o.sub + '</div>' : '') + o.body +
      (R ? '<div class="dvsec"><h4>Reflections</h4>' + R.map((r) => '<div class="rfl"><i>' + whenIrl(r.at) + '</i><p>' + esc(r.text) + '</p></div>').join('') +
        '<textarea id="rf_new" rows="3" placeholder="' + (R.length ? 'Add another reflection' : 'Looking back, what do you see? Anything to add?') + '"></textarea><button class="btn big" id="rf_add">Add reflection</button></div>' : '') +
      (o.del ? '<button class="linkb dvdel" id="dv_del">' + o.delLabel + '</button>' : ''), 'tall dv');
    $('#dv_x').onclick = closeModal;
    tapOut(() => { const t = $('#rf_new'); return t && t.value.trim(); });
    if (R) $('#rf_add').onclick = () => {
      const v = $('#rf_new').value.trim(); if (!v) { $('#rf_new').focus(); return; }
      (o.obj.refl = o.obj.refl || []).push({ at: Date.now(), text: v }); saveP(); qEvent('refl'); renderStats(); o.again(); toast('Reflection added');
      const sh = document.querySelector('#modal .sheet'); if (sh) sh.scrollTop = sh.scrollHeight;
    };
    if (o.del) $('#dv_del').onclick = o.del;
    if (o.cu) countUp(o.cu);
  }
  // ----- trade replay: the market around a closed trade, drawn like the trade is still on the chart -----
  // Candles come from the loaded market, so this only works when the entry's market is the one loaded now.
  function tradeCandles(j) {
    if (!E.n()) return { err: 'No market loaded.' };
    if (j.dv && j.dv !== DV) return { err: 'This trade was on another market. Switch to it in Settings to see the chart.' };
    const i0 = E.find(j.t0), i1 = E.find(j.t1);
    if (i0 < 0 || i1 < 0 || j.t0 - E.t(i0) > 1440) return { err: 'The prices for this trade are not in the loaded market.' };
    if (!j.dv) { // older entries did not save their market: check the entry price fits the bar it was taken on
      const bb = E.bar(i0), pad = (bb.h - bb.l) + Math.abs(bb.c) * 0.004;
      if (j.entry < bb.l - pad || j.entry > bb.h + pad) return { err: 'This trade was on another market. Switch to it in Settings to see the chart.' };
    }
    // the chart timeframe used for the trade; a long trade steps up so it fits on a phone
    let k = Math.max(0, TFS.findIndex((x) => x[0] === (j.tf || 15)));
    while (k < TFS.length - 1 && (j.t1 - j.t0) / TFS[k][0] > 40) k++;
    const tf = TFS[k][0], bk = (m) => Math.floor(m / tf);
    const after = 5 + Math.floor(Math.max(0, 34 - (Math.ceil((j.t1 - j.t0) / tf) + 11)) / 2);
    let e = i1, seen = 0, last = bk(E.t(i1)); // walk forward past the close: 5 candles, plus extra context so a short trade still looks zoomed out
    while (e + 1 < E.n()) { const b2 = bk(E.t(e + 1)); if (b2 !== last) { if (seen === after) break; seen++; last = b2; } e++; }
    const all = E.candles(tf, e, 80 + Math.ceil((j.t1 - j.t0) / tf));
    const ia = all.findIndex((c) => c.time / 60 + tf > j.t0), ib = all.findIndex((c) => c.time / 60 + tf > j.t1);
    if (ia < 0 || ib < 0) return { err: 'The prices for this trade are not in the loaded market.' };
    const extra = Math.max(0, 34 - (ib - ia + 11)), from = Math.max(0, ia - 5 - Math.ceil(extra / 2));
    return { tf, cs: all.slice(from, ib + 6 + Math.floor(extra / 2)), a: ia - from, b: ib - from };
  }
  function tradeChart(j, d) {
    if (d.err) return '<div class="tcnone muted sm">' + d.err + '</div>';
    // fixed candle spacing, like the main chart zoomed out, so wide screens don't stretch the candles
    const cs = d.cs, n = cs.length, cw = 9, R = 52, W = n * cw + R, H = 180, T = 10, B = 20;
    const px = [j.entry, j.exit, j.sl, j.tp].filter((v) => v != null && isFinite(v));
    let lo = Math.min.apply(null, cs.map((c) => c.low).concat(px)), hi = Math.max.apply(null, cs.map((c) => c.high).concat(px));
    const pd = (hi - lo) * 0.06 || 1; lo -= pd; hi += pd;
    const y = (v) => T + (hi - v) / (hi - lo) * (H - T - B), x = (i) => i * cw + cw / 2, f = (v) => v.toFixed(1);
    const x0 = d.a * cw, x1 = (d.b + 1) * cw, ye = y(j.entry), win = j.pnl >= 0;
    let s = '<svg class="tcsvg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Chart of this trade">';
    // position boxes, like the trade is still open: green to the target, red to the stop
    if (j.tp) s += '<rect x="' + f(x0) + '" y="' + f(Math.min(ye, y(j.tp))) + '" width="' + f(x1 - x0) + '" height="' + f(Math.abs(y(j.tp) - ye)) + '" fill="rgba(38,166,154,.16)"/>';
    if (j.sl != null) s += '<rect x="' + f(x0) + '" y="' + f(Math.min(ye, y(j.sl))) + '" width="' + f(x1 - x0) + '" height="' + f(Math.abs(y(j.sl) - ye)) + '" fill="rgba(239,83,80,.16)"/>';
    cs.forEach((c, i) => {
      const up = c.close >= c.open, col = up ? '#26a69a' : '#ef5350', bt = y(Math.max(c.open, c.close)), bh = Math.max(1, y(Math.min(c.open, c.close)) - bt), op = i < d.a || i > d.b ? 0.55 : 1;
      s += '<g opacity="' + op + '"><line x1="' + f(x(i)) + '" x2="' + f(x(i)) + '" y1="' + f(y(c.high)) + '" y2="' + f(y(c.low)) + '" stroke="' + col + '" stroke-width="1"/>' +
        '<rect x="' + f(x(i) - 3) + '" y="' + f(bt) + '" width="6" height="' + f(bh) + '" fill="' + col + '" rx="0.6"/></g>';
    });
    const line = (v, col, dash) => '<line x1="' + f(x0) + '" x2="' + f(x1) + '" y1="' + f(y(v)) + '" y2="' + f(y(v)) + '" stroke="' + col + '" stroke-width="1.2"' + (dash ? ' stroke-dasharray="3 3"' : '') + '/>';
    if (j.tp) s += line(j.tp, '#26a69a', 1);
    if (j.sl != null) s += line(j.sl, '#ef5350', 1);
    s += line(j.entry, '#c2c6cc', 0);
    // entry to exit path, then where it closed
    if (j.exit != null) s += '<line x1="' + f(x(d.a)) + '" y1="' + f(ye) + '" x2="' + f(x(d.b)) + '" y2="' + f(y(j.exit)) + '" stroke="#e6e8eb" stroke-width="1" stroke-dasharray="2 3" opacity=".7"/>' +
      '<circle cx="' + f(x(d.b)) + '" cy="' + f(y(j.exit)) + '" r="3.6" fill="' + (win ? '#26a69a' : '#ef5350') + '" stroke="#141619" stroke-width="1.4"/>';
    s += '<circle cx="' + f(x(d.a)) + '" cy="' + f(ye) + '" r="3.2" fill="#e6e8eb" stroke="#141619" stroke-width="1.4"/>';
    // price labels on the right, nudged apart so they never overlap
    const L = [[j.tp, 'TP', '#26a69a'], [j.entry, 'Entry', '#c2c6cc'], [j.sl, 'SL', '#ef5350']].filter((l) => l[0] != null).map((l) => ({ v: l[0], n: l[1], c: l[2], y: y(l[0]) })).sort((p, q) => p.y - q.y);
    for (let q = 1; q < L.length; q++) if (L[q].y - L[q - 1].y < 22) L[q].y = L[q - 1].y + 22;
    L.forEach((l) => { const yy = Math.min(H - 12, Math.max(10, l.y)); s += '<rect x="' + (W - R + 4) + '" y="' + f(yy - 10) + '" width="' + (R - 4) + '" height="20" rx="5" fill="' + l.c + '" opacity=".18"/><text x="' + (W - R + 8) + '" y="' + f(yy - 1.5) + '" fill="' + l.c + '" font-size="7.5">' + l.n + '</text><text x="' + (W - R + 8) + '" y="' + f(yy + 7) + '" fill="' + l.c + '" font-size="8" font-weight="600">' + l.v.toFixed(E.DEC) + '</text>'; });
    const tl = (c) => new Date(c.time * 1000).toISOString().slice(d.tf >= 1440 ? 5 : 11, d.tf >= 1440 ? 10 : 16);
    s += '<text x="' + f(x(d.a)) + '" y="' + (H - 6) + '" fill="#8d929a" font-size="8" text-anchor="middle">' + tl(cs[d.a]) + '</text>';
    if (d.b - d.a > 3) s += '<text x="' + f(x(d.b)) + '" y="' + (H - 6) + '" fill="#8d929a" font-size="8" text-anchor="middle">' + tl(cs[d.b]) + '</text>';
    return '<div class="tchart">' + s + '</svg></div>';
  }
  function tradeSheet(i) {
    const j = (P.journal || [])[i]; if (!j) return;
    const tl = (P.tlog || []).find((x) => x.t0 === j.t0 && x.t1 === j.t1), acct = j.acct !== undefined ? j.acct : tl ? tl.acct : null, fl = j.flags || {};
    const offs = [['Skipped checklist items', fl.incomplete], ['Risked more than plan', fl.risk], ['Took below-minimum RR', fl.rr], ['Broke daily limits', fl.limits], ['Widened a stop', fl.widened], ['Closed by hand', fl.manual]].filter((x) => x[1]);
    const rsn = { SL: 'Stopped out', TP: 'Target hit', MANUAL: 'Closed by you', BREACH: 'Closed by account rules', WEEKEND: 'Closed for the weekend', STOPOUT: 'Margin stop-out' }[j.reason] || RSN[j.reason] || '';
    // 1. the trade on the chart
    const d = tradeCandles(j);
    // Wrapped card: what happened, compared with your average trade
    const oth = (P.journal || []).filter((x) => x !== j && isFinite(x.r)), avgR = oth.length ? oth.reduce((a, x) => a + x.r, 0) / oth.length : null, full = j.max && j.score >= j.max;
    const sub = avgR != null && j.r - avgR > 0.05 ? 'This trade made <em>' + (j.r - avgR).toFixed(2) + 'R</em> more than your average trade.' : full ? 'You followed your plan to the letter.' :
      j.pnl < 0 && j.said === 'yes' ? 'A loss with the plan followed is still a good trade.' : j.pnl > 0 ? 'Money in the bank. Was it by the plan?' : 'Every trade is data. Read it back below.';
    const tiles = [j.max ? { l: 'Plan score', v: j.score + '/' + j.max, cls: full ? 'up' : 'dn', hot: full } : null, j.honesty != null ? { l: 'Honesty', v: ['None', 'Accountable', 'Fully honest'][j.honesty], cls: j.honesty === 2 ? 'up' : j.honesty === 0 ? 'dn' : '' } : null,
      j.said ? { l: 'Followed plan', v: { yes: 'Yes', partly: 'Partly', no: 'No' }[j.said], cls: j.said === 'yes' ? 'up' : j.said === 'no' ? 'dn' : '' } : null,
      avgR != null ? { l: 'Your avg trade', v: rr2(avgR), chip: '<span class="rcchip ' + (j.r >= avgR ? 'up' : 'dn') + '">' + (j.r >= avgR ? '&#9650; ' : '&#9660; ') + Math.abs(j.r - avgR).toFixed(2) + 'R</span>' } : null].filter(Boolean);
    let b = wrapHTML({ title: esc(rsn || ((j.dir > 0 ? 'Long' : 'Short') + ' trade')), sub, big: rr2(j.r), bigTo: j.r, bigSub: fmt(j.pnl), bigCls: sgnc(j.r), tiles }) + 
      '<div class="tmeta muted sm">' + (d.tf ? '<span class="tf on">' + tfLabel(d.tf) + '</span>' : '') + esc(rsn) + ' &middot; ' + fdate(j.t0).slice(0, 16) + ' to ' + (fdate(j.t1).slice(0, 10) === fdate(j.t0).slice(0, 10) ? fdate(j.t1).slice(11, 16) : fdate(j.t1).slice(0, 16)) + ' &middot; ' + esc(sessName(j.t0)) + ' &middot; ' + esc(acctName(acct)) + '</div>' + tradeChart(j, d);
    // 2. the checklist exactly as it was ticked when the trade closed
    const C = j.checks || [], grp = (g, h, lab) => { const r = C.filter((c) => c.g === g); return r.length ? '<h4>' + h + '</h4>' + r.map((c) => '<div class="inl ro"><i class="rbox' + (c.ok ? ' on' : '') + '">' + (c.ok ? '&#10003;' : '') + '</i><span>' + esc(lab ? lab(c.l) : c.l) + '</span></div>').join('') : ''; };
    if (C.length) b += '<div class="dvsec"><h4 class="dvh">Your checklist</h4><div class="chk ro">' + grp('Step', 'Your steps') + grp('Confluence', 'Confluences') + grp('Not true', 'Confirm none of these were true', (l) => l + ' (not true)') + '</div></div>';
    if (moodText(j)) b += '<div class="dvsec"><h4>Why, going in</h4><p class="dvtx">' + esc(moodText(j)) + '</p></div>';
    if (j.why) b += '<div class="dvsec"><h4>Why did you take it?</h4><p class="dvtx">' + esc(j.why) + '</p></div>';
    // 3. the review: what was answered, then the result screen
    if (j.said) b += '<div class="dvsec"><h4 class="dvh">Did you follow your plan?</h4><div class="seg ro">' + [['yes', 'Yes, fully'], ['partly', 'Partly'], ['no', 'No']].map((o) => '<button disabled class="' + (j.said === o[0] ? 'sel' : '') + '">' + o[1] + '</button>').join('') + '</div></div>';
    if (j.note) b += '<div class="dvsec"><h4>What you did well, what you would change</h4><p class="dvtx">' + esc(j.note) + '</p></div>';
    if (offs.length || VTXT[j.verdict]) b += '<div class="dvsec tscore">' +
      (offs.length ? offs.map((x) => '<div class="ckrow no"><span>&#10005;</span>' + x[0] + '</div>').join('') : '') + (VTXT[j.verdict] ? '<p class="vt">' + VTXT[j.verdict] + '</p>' : '') + '</div>';
    detailSheet({ title: '', sub: (j.dir > 0 ? 'Long' : 'Short') + ' trade' + (j.at ? ' &middot; ' + whenIrl(j.at) : ''), body: b, obj: j, again: () => tradeSheet(i), delLabel: 'Delete entry', cu: rr2,
      del: () => { if (confirm('Delete this entry? XP stays.')) { P.journal.splice(i, 1); saveP(); closeModal(); renderStats(); } } });
  }
  function sessSheet(key) {
    const x = sessList().find((s) => String(s.key) === String(key)); if (!x) return;
    const T = sessTrades(x), net = T.reduce((a, t) => a + t.pnl, 0), w = T.filter((t) => t.pnl > 0).length, l = x.l, nt = l && l.notes;
    // Wrapped card: the saved session stats (or live ones), compared with the average of your other sessions
    const st = x.live ? sessStats() : l && l.st ? l.st : { n: T.length, net, ret: null, wr: T.length ? w / T.length * 100 : null, totR: T.length ? T.reduce((a, t) => a + t.r, 0) : null,
      best: T.length ? Math.max.apply(null, T.map((t) => t.pnl)) : null, worst: T.length ? Math.min.apply(null, T.map((t) => t.pnl)) : null };
    const wr = sessWrap(st, sessAvg(P.sessLog, l), x.live);
    let b = wr.html;
    b += '<div class="dvsec"><h4>Session</h4>' + dvr('Market time', fdate(x.t0).slice(0, 16) + ' to ' + fdate(x.t1).slice(11)) + dvr('Market session', sessName(x.t0)) + dvr('Account', esc(acctName(x.acct))) +
      dvr('Journaling', x.mode === 'end' ? 'Once, after the session' : 'After every trade') + '</div>';
    if (nt) b += dvtx('What you learned', nt.learned) + dvtx('Changes / ideas', nt.changes) + dvtx('Next time', nt.other);
    if (T.length) b += '<div class="dvsec"><h4>Trades</h4>' + T.slice().sort((a, c) => a.t1 - c.t1).map((t) => { const ji = (P.journal || []).findIndex((j) => j.t0 === t.t0 && j.t1 === t.t1);
      return '<div class="chrow' + (ji >= 0 ? ' tap" data-tj="' + ji : '') + '"><span><b>' + (t.dir > 0 ? 'Long' : 'Short') + ' &middot; ' + esc(RSN[t.reason] || t.reason || '') + '</b><i>' + fdate(t.t1).slice(11, 16) + ' market time' + (ji >= 0 ? ' &middot; tap for journal' : '') + '</i></span><em class="' + sgnc(t.r) + '">' + (t.r >= 0 ? '+' : '') + t.r.toFixed(2) + 'R</em></div>'; }).join('') + '</div>';
    detailSheet({ title: '', sub: x.live ? 'Current session' : x.at ? 'Session &middot; ' + whenIrl(x.at) : 'Session', body: b, obj: l, again: () => sessSheet(key), cu: wr.fmt });
    document.querySelectorAll('#modal [data-tj]').forEach((el) => (el.onclick = () => tradeSheet(+el.dataset.tj)));
  }
  function noteSheet(k) {
    const n = (P.qnotes || [])[k]; if (!n) return;
    detailSheet({ title: '', sub: 'Quick note' + (n.at ? ' &middot; ' + whenIrl(n.at) : ''), body: wrapHTML({ title: 'Note to self', sub: 'Written at <em>' + fmt(n.px) + '</em>, chart time ' + fdate(n.t).slice(0, 16) + '.', extra: '<div class="dvnote">' + esc(n.text) + '</div>' + (n.d ? '<p class="muted sm">Connected to a ' + (n.d.dir > 0 ? 'long' : 'short') + ': entry ' + [n.d.en, n.d.sl, n.d.tp].map((v) => v.toLocaleString('en-US', { maximumFractionDigits: 5 })).join(', stop ').replace(/, stop ([^ ]+)$/, ', target $1') + '</p>' : '') }), obj: n, again: () => noteSheet(k), delLabel: 'Delete note',
      del: () => { if (confirm('Delete this note?')) { P.qnotes.splice(k, 1); if (S && S.notes) S.notes = S.notes.filter((x) => x !== n && x.at !== n.at); saveP(); closeModal(); renderStats(); } } });
  }
  // Level gates for Journal & Data stats (Adrian 2026-12-18): the next locked one is shown as a hint.
  const STAT_LV = [[5, 'Number of trades'], [10, 'Average return'], [15, 'Profit factor'], [20, 'Edge, risk, breakdowns and all other stats']];
  // ---- Growth forecast (Premium) ----
  // Simulates a money amount the user picks, traded the way their unlocked stats say they trade.
  // The more stats they have unlocked, the closer the model is to their real trades:
  // below level 10 = win rate + the plan's reward:risk, level 10 = real average win / loss in R, level 20 = replays their actual trades.
  // Practice results only, never a promise. Fixed seed so the chart doesn't jump on every redraw.
  const FC_TRADES = [50, 100, 250, 500];
  function fcSet() {
    const f = P.set.fc = P.set.fc || {};
    if (!(f.amt > 0)) f.amt = 1000;
    if (!(f.risk > 0)) f.risk = (P.plan && P.plan.risk && P.plan.risk.pct) || 1;
    if (FC_TRADES.indexOf(f.n) < 0) f.n = 100;
    return f;
  }
  function fcModel(J, lv) {
    const R = J.map((j) => +j.r).filter((r) => isFinite(r));
    if (R.length < 10) return null;
    const W = R.filter((r) => r > 0), L = R.filter((r) => r <= 0), wr = W.length / R.length;
    const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
    if (lv >= 20) return { pick: (u) => R[Math.floor(u * R.length) % R.length], uses: 'every one of your ' + R.length + ' trades, replayed in random order' };
    if (lv >= 10) { const aw = avg(W) || 0, al = L.length ? avg(L) : -1; return { pick: (u) => (u < wr ? aw : al), uses: 'your win rate (' + Math.round(wr * 100) + '%) and your real average win (' + aw.toFixed(2) + 'R) and loss (' + al.toFixed(2) + 'R)', next: 'Level 20 replays your actual trades' }; }
    const rr = (P.plan && P.plan.risk && P.plan.risk.minRR) || 1;
    return { pick: (u) => (u < wr ? rr : -1), uses: 'your win rate (' + Math.round(wr * 100) + '%) and your plan\'s ' + rr + ':1 reward to risk', next: 'Level 10 adds your real average win and loss' };
  }
  function fcRun(m, f) {
    let seed = 1234567;
    const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const RUNS = 400, n = f.n, k = f.risk / 100, paths = [];
    let halved = 0;
    for (let r = 0; r < RUNS; r++) {
      const p = new Float64Array(n + 1); let b = f.amt, low = false; p[0] = b;
      for (let i = 1; i <= n; i++) { b = Math.max(0, b * (1 + k * m.pick(rnd()))); if (b <= f.amt / 2) low = true; p[i] = b; }
      if (low) halved++; paths.push(p);
    }
    const q = (arr, x) => arr[Math.min(arr.length - 1, Math.floor(x * arr.length))], lo = [], mid = [], hi = [];
    for (let i = 0; i <= n; i++) { const col = paths.map((p) => p[i]).sort((a, b) => a - b); lo.push(q(col, 0.1)); mid.push(q(col, 0.5)); hi.push(q(col, 0.9)); }
    const ends = paths.map((p) => p[n]);
    return { lo, mid, hi, up: ends.filter((e) => e > f.amt).length / RUNS, halved: halved / RUNS };
  }
  function fcSvg(res, f) {
    const Wd = 320, Ht = 150, pad = 4, n = f.n, top = Math.max.apply(null, res.hi), bot = Math.min.apply(null, res.lo);
    const span = (top - bot) || 1, x = (i) => (pad + i / n * (Wd - 2 * pad)).toFixed(1), y = (v) => (pad + (top - v) / span * (Ht - 2 * pad)).toFixed(1);
    const line = (a) => a.map((v, i) => x(i) + ',' + y(v)).join(' ');
    const band = line(res.hi) + ' ' + res.lo.map((v, i) => [i, v]).reverse().map((p) => x(p[0]) + ',' + y(p[1])).join(' ');
    const end = res.mid[n], col = end >= f.amt ? 'var(--up)' : 'var(--dn)';
    return '<svg class="fcsvg" viewBox="0 0 ' + Wd + ' ' + Ht + '" preserveAspectRatio="none" role="img" aria-label="Predicted account growth">' +
      '<polygon points="' + band + '" fill="' + col + '" opacity=".16"/>' +
      '<line x1="' + pad + '" x2="' + (Wd - pad) + '" y1="' + y(f.amt) + '" y2="' + y(f.amt) + '" stroke="var(--mu2)" stroke-dasharray="4 4" stroke-width="1" vector-effect="non-scaling-stroke"/>' +
      '<polyline points="' + line(res.mid) + '" fill="none" stroke="' + col + '" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>' +
      '<div class="fcax muted sm">Dashed line = starting amount &middot; shaded = 80% of runs &middot; range ' + fmt(bot, 0) + ' to ' + fmt(top, 0) + '</div>';
  }
  function fcBody(res, f, m, demo) {
    const end = res.mid[f.n], dis = demo ? ' disabled' : '';
    return '<div class="grid2"><div><label>Starting amount ($)</label><input id="fc_amt" type="number" inputmode="decimal" min="1" step="100" value="' + f.amt + '"' + dis + '></div><div><label>Risk per trade %</label><input id="fc_risk" type="number" inputmode="decimal" min="0.1" max="20" step="0.5" value="' + f.risk + '"' + dis + '></div></div>' +
      '<label>Number of trades</label><div class="chips">' + FC_TRADES.map((v) => '<button class="chip' + (v === f.n ? ' on' : '') + '"' + (demo ? ' tabindex="-1"' : ' data-fcn="' + v + '"') + '>' + v + '</button>').join('') + '</div>' +
      fcSvg(res, f) +
      '<div class="sboxes"><div class="sbox"><i>Most likely after ' + f.n + ' trades</i><b class="' + (end >= f.amt ? 'up' : 'dn') + '">' + fmt(end) + '</b></div><div class="sbox"><i>Chance to end in profit</i><b>' + Math.round(res.up * 100) + '%</b></div>' +
      '<div class="sbox"><i>Good run (top 10%)</i><b>' + fmt(res.hi[f.n]) + '</b></div><div class="sbox"><i>Bad run (bottom 10%)</i><b>' + fmt(res.lo[f.n]) + '</b></div></div>' +
      (demo ? '' : '<p class="muted sm" style="margin-top:10px">Chance to drop to half the starting amount on the way: <b>' + Math.round(res.halved * 100) + '%</b></p>' +
      '<p class="muted sm">Uses ' + m.uses + '.' + (m.next ? ' ' + m.next + '.' : '') + '</p>') +
      '<p class="muted sm">A simulation of your practice results, not a promise. Real markets, fees and emotions change things.</p>';
  }
  // Locked forecast: a sample chart (made-up trader, not the user's data) shown blurred behind a note and a button.
  function fcLocked(head, title, text, btn) {
    const f = { amt: 1000, risk: 1, n: 100 }, demo = { pick: (u) => (u < 0.47 ? 1.8 : -1) };
    return '<div class="card fc fclock">' + head + '<div class="fcwrap"><div class="fcblur" aria-hidden="true" inert>' + fcBody(fcRun(demo, f), f, demo, true) + '</div>' +
      '<div class="fcgate"><span class="fcgl">' + LOCK.replace('aria-label="Premium"', 'aria-hidden="true"') + title + '</span><p>' + text + '</p>' + (btn || '') + '</div></div></div>';
  }
  function forecastCard(J, lv) {
    const head = '<b>' + CROWN + 'Growth forecast</b>';
    if (!pro()) return fcLocked(head, 'Premium users only', 'A simulated look at where your account could go, built from your own trades. The more you level up, the more accurate it gets.', '<button class="btn" id="pro_stats">See where you\'re heading</button>');
    const m = fcModel(J, lv);
    if (!m) return fcLocked(head, 'Almost there', 'Take at least 10 trades (with these filters) and your own forecast appears here.');
    const f = fcSet(), res = fcRun(m, f);
    return '<div class="card fc">' + head + fcBody(res, f, m, false) + '</div>';
  }
  function bindForecast() {
    const f = () => fcSet(), redraw = () => { saveP(); setTimeout(renderStats, 0); }; // after the input's blur finishes
    const a = $('#fc_amt'); if (a) a.onchange = () => { const v = +a.value; if (v > 0) f().amt = Math.min(1e9, v); redraw(); };
    const r = $('#fc_risk'); if (r) r.onchange = () => { const v = +r.value; if (v > 0) f().risk = Math.min(20, v); redraw(); };
    document.querySelectorAll('[data-fcn]').forEach((b) => (b.onclick = () => { f().n = +b.dataset.fcn; redraw(); }));
  }
  let histAll = false;
  function tradeHistory(J) {
    if (!J.length) return '';
    const rows = J.slice().sort((a, b) => b.t1 - a.t1), shown = histAll ? rows : rows.slice(0, 25), NM = { SL: 'Stop', TP: 'Target', MANUAL: 'Manual', BREACH: 'Rules', WEEKEND: 'Weekend', STOPOUT: 'Stop-out' };
    const px = (v) => (v == null ? '--' : (+v).toFixed(E.DEC));
    return '<div class="card"><b>Trade history</b><div style="overflow-x:auto"><table class="dt th2"><tr><th>Closed</th><th>Dir</th><th>Entry</th><th>Exit</th><th>End</th><th>R</th><th>P&amp;L</th></tr>' +
      shown.map((j) => '<tr><td>' + fdate(j.t1).slice(5, 16) + '</td><td>' + (j.dir > 0 ? 'Long' : 'Short') + '</td><td>' + px(j.entry) + '</td><td>' + px(j.exit) + '</td><td>' + esc(NM[j.reason] || j.reason || '--') + '</td><td class="' + (j.r > 0 ? 'up' : j.r < 0 ? 'dn' : '') + '">' + (j.r == null ? '--' : j.r.toFixed(2)) + '</td><td class="' + (j.pnl > 0 ? 'up' : j.pnl < 0 ? 'dn' : '') + '">' + fmt(j.pnl, 0) + '</td></tr>').join('') + '</table></div>' +
      (rows.length > 25 ? '<button class="btn ghost" id="th_more" style="margin-top:8px">' + (histAll ? 'Show latest 25' : 'Show all ' + rows.length) + '</button>' : '') + '</div>';
  }
  // Results by mood. Profit and win rate are open to everyone, average return follows its level 10 gate.
  // The headline needs MOOD_MIN trades in a mood, so one unlucky trade never becomes "you lose when you're calm".
  const MOOD_MIN = 5;
  function moodCard(J, lv) {
    const rows = MOODS.concat([MOOD_OWN]).map((m) => { const a = J.filter((j) => j.mood === m[0]), n = a.length; return n ? { m, n, wr: a.filter((j) => j.pnl > 0).length / n * 100, r: a.reduce((x, j) => x + (+j.r || 0), 0) / n, p: a.reduce((x, j) => x + j.pnl, 0) } : null; }).filter(Boolean);
    if (!rows.length) return '';
    const ok = rows.filter((x) => x.n >= MOOD_MIN && x.m !== MOOD_OWN).sort((a, b) => a.r - b.r), lo = ok[0], hi = ok[ok.length - 1];
    const say = (x) => ({ fomo: 'you have FOMO', revenge: 'you want revenge' }[x.m[0]] || 'you\'re ' + x.m[1].toLowerCase());
    const line = !lo ? 'Tag ' + MOOD_MIN + ' trades with the same mood to see what it does to your results.' : ok.length > 1 && lo.r < 0 ? 'You lose most when <em class="dn">' + say(lo) + '</em>.' :
      ok.length > 1 ? 'You trade best when <em>' + say(hi) + '</em>.' : 'You win <em' + (lo.r < 0 ? ' class="dn"' : '') + '>' + Math.round(lo.wr) + '%</em> of trades when ' + say(lo) + '.';
    const c = (v) => (v > 0 ? 'up' : v < 0 ? 'dn' : '');
    return '<div class="card moodc"><b>Results by mood</b><p>' + line + '</p><table class="dt"><tr><th></th><th>n</th><th>WR</th>' + (lv >= 10 ? '<th>Avg Reward</th>' : '') + '<th>Net</th></tr>' +
      rows.map((x) => '<tr><td>' + x.m[1] + '</td><td>' + x.n + '</td><td>' + Math.round(x.wr) + '%</td>' + (lv >= 10 ? '<td class="' + c(x.r) + '">' + x.r.toFixed(2) + '</td>' : '') + '<td class="' + c(x.p) + '">' + fmt(x.p, 0) + '</td></tr>').join('') + '</table></div>';
  }
  function statsData(J, lv) {
    const n = J.length; let h = '';
    if (!n) return '<div class="card muted">No trades match these filters.</div>';
    const histBtn = '<button class="linkrow" data-jsub="history"><span>Trade history</span><em>' + plural(n, 'trade') + '</em><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>';
    { // Wrapped-style headline: your last 10 trades vs your average (Adrian 2026-12-21)
      const wAll = J.filter((j) => j.pnl > 0).length / n * 100, L10 = J.slice(-10), w10 = L10.filter((j) => j.pnl > 0).length / L10.length * 100, d = w10 - wAll;
      h += '<div class="card sthero"><p>' +
        (n < 15 ? plural(n, 'trade') + ' logged. At 15 you\'ll see how your recent form compares.' : d >= 1 ? 'Your last 10 trades won <em>' + Math.round(w10) + '%</em>, ' + Math.round(d) + '% above your average.' :
          d <= -1 ? 'Your last 10 trades won <em class="dn">' + Math.round(w10) + '%</em>, ' + Math.round(-d) + '% below your average. Time to slow down?' : 'Your last 10 trades match your average win rate of <em>' + Math.round(wAll) + '%</em>.') + '</p></div>';
    }
    const sum = (a, f) => a.reduce((x, y) => x + f(y), 0), W = J.filter((j) => j.pnl > 0), Lo = J.filter((j) => j.pnl < 0);
    const gw = sum(W, (j) => j.pnl), gl = Math.abs(sum(Lo, (j) => j.pnl)), net = sum(J, (j) => j.pnl), tr = sum(J, (j) => j.r);
    const aw = W.length ? gw / W.length : 0, al = Lo.length ? gl / Lo.length : 0, awR = W.length ? sum(W, (j) => j.r) / W.length : 0, alR = Lo.length ? sum(Lo, (j) => j.r) / Lo.length : 0;
    const wr = W.length / n * 100, payoff = al ? aw / al : null, be = payoff ? 100 / (1 + payoff) : null, exp = tr / n;
    let cum = 0, peak = 0, mdd = 0, cw = 0, cl = 0, bw = 0, bl = 0;
    J.forEach((j) => { cum += j.r; peak = Math.max(peak, cum); mdd = Math.max(mdd, peak - cum); if (j.pnl > 0) { cw++; cl = 0; } else if (j.pnl < 0) { cl++; cw = 0; } else { cw = cl = 0; } bw = Math.max(bw, cw); bl = Math.max(bl, cl); });
    const hold = (a) => (a.length ? Math.round(sum(a, (j) => j.t1 - j.t0) / a.length) : null), hm = (m) => (m == null ? '--' : m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + 'm');
    const rr = (l, v, cls) => '<div class="srow"><span>' + l + '</span><b class="' + (cls || '') + '">' + v + '</b></div>';
    const sgn = (v) => (v > 0 ? 'up' : v < 0 ? 'dn' : '');
    const sbox = (l, v, c) => '<div class="sbox"><i>' + l + '</i><b class="' + (c || '') + '">' + v + '</b></div>';
    // Stats unlock with your level (Adrian 2026-12-18): 1 profit + win rate, 5 trade count, 10 average return, 15 profit factor,
    // 20 everything else, breakdowns and CSV export included. All stats are free; Premium adds the growth forecast.
    const pf = gl ? (gw / gl).toFixed(2) : (gw ? '99+' : '--'), nx = STAT_LV.find((x) => lv < x[0]);
    h += '<div class="sboxes">' + sbox('Profit', fmt(net), sgn(net)) + sbox('Win rate', wr.toFixed(0) + '%') + (lv >= 5 ? sbox('Trades', n) : '') +
      (lv >= 10 ? sbox('Avg return', (exp >= 0 ? '+' : '') + exp.toFixed(2) + 'R', sgn(exp)) + sbox('Avg return, wins only', (awR >= 0 ? '+' : '') + awR.toFixed(2) + 'R', sgn(awR)) : '') + (lv >= 15 ? sbox('Profit factor', pf) : '') + '</div>' + moodCard(J, lv);
    if (nx) return h + '<div class="card lockc">' + LOCK.replace('aria-label="Premium"', 'aria-hidden="true"') + '<span>Level ' + nx[0] + ' unlocks <b>' + nx[1] + '</b></span></div>' + histBtn;
    h += '<button class="morebtn' + (dataMore ? ' open' : '') + '" id="dt_more">' + (dataMore ? 'Show less' : 'Show more') + '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>';
    if (!dataMore) return h + histBtn;
    h += '<div class="sboxes" style="margin-bottom:10px">' + sbox('Total R', tr.toFixed(2) + 'R', sgn(tr)) + sbox('Payoff ratio', payoff ? payoff.toFixed(2) : '--') + '</div>';
    h += '<div class="card"><b>Edge</b>' + rr('Net P&amp;L', fmt(net), sgn(net)) + rr('Total R', tr.toFixed(2) + 'R', sgn(tr)) + rr('Average win / loss', fmt(aw) + ' / ' + fmt(-al)) + rr('Average win / loss in R', awR.toFixed(2) + 'R / ' + alR.toFixed(2) + 'R') +
      rr('Payoff ratio (avg win / avg loss)', payoff ? payoff.toFixed(2) : '--') + rr('Win rate you need to break even', be ? be.toFixed(0) + '%' : '--', be ? (wr >= be ? 'up' : 'dn') : '') + rr('Best / worst trade', fmt(Math.max.apply(null, J.map((j) => j.pnl))) + ' / ' + fmt(Math.min.apply(null, J.map((j) => j.pnl)))) + '</div>';
    h += '<div class="card"><b>Risk and streaks</b>' + rr('Max drawdown (in R)', mdd.toFixed(2) + 'R', mdd > 6 ? 'dn' : '') + rr('Longest win streak / loss streak', bw + ' / ' + bl) + rr('Average hold: all / wins / losses', hm(hold(J)) + ' / ' + hm(hold(W)) + ' / ' + hm(hold(Lo))) + '</div>';
    const grp = (title, keyf, order) => {
      const m = {}; J.forEach((j) => { const k = keyf(j); (m[k] = m[k] || []).push(j); });
      const keys = (order || Object.keys(m)).filter((k) => m[k]);
      return '<div class="card"><b>' + title + '</b><table class="dt"><tr><th></th><th>n</th><th>WR</th><th>Avg Reward</th><th>Net</th></tr>' + keys.map((k) => { const a = m[k], r = sum(a, (j) => j.r) / a.length, p = sum(a, (j) => j.pnl); return '<tr><td>' + esc(k) + '</td><td>' + a.length + '</td><td>' + Math.round(a.filter((j) => j.pnl > 0).length / a.length * 100) + '%</td><td class="' + sgn(r) + '">' + r.toFixed(2) + '</td><td class="' + sgn(p) + '">' + fmt(p, 0) + '</td></tr>'; }).join('') + '</table></div>';
    };
    const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], NM = { SL: 'Stopped out', TP: 'Target hit', MANUAL: 'Closed by hand', BREACH: 'Account rules', WEEKEND: 'Weekend close', STOPOUT: 'Margin stop-out' };
    h += grp('By direction', (j) => (j.dir > 0 ? 'Long' : 'Short'), ['Long', 'Short']) + grp('By session (entry time)', (j) => sessName(j.t0), ['Asia', 'London', 'New York', 'Late']) +
      grp('By weekday', (j) => DOW[new Date(j.t0 * 60000).getUTCDay()], ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sun', 'Sat']) + grp('By how it ended', (j) => NM[j.reason] || j.reason) +
      grp('By plan adherence', (j) => (!j.max ? 'Not scored' : j.level === 2 ? 'On plan' : 'Off plan'), ['On plan', 'Off plan', 'Not scored']) + grp('By result size', (j) => (j.r <= -1.05 ? 'Worse than -1R' : j.r < 0 ? '0 to -1R' : j.r < 1 ? '0 to 1R' : j.r < 2 ? '1R to 2R' : '2R or more'), ['Worse than -1R', '0 to -1R', '0 to 1R', '1R to 2R', '2R or more']);
    const sc = J.filter((j) => j.max); const scd = J.filter((j) => j.max), ad = scd.filter((j) => j.level === 2).length;
    const leaks = [['Skipped checklist items', J.filter((j) => j.flags && j.flags.incomplete).length], ['Risked more than plan', J.filter((j) => j.flags && j.flags.risk).length], ['Took below-minimum RR', J.filter((j) => j.flags && j.flags.rr).length], ['Broke daily limits', J.filter((j) => j.flags && j.flags.limits).length], ['Widened a stop', J.filter((j) => j.flags && j.flags.widened).length], ['Closed manually', J.filter((j) => j.flags && j.flags.manual).length], ['Overclaimed in review', J.filter((j) => j.verdict === 'overclaimed').length]].sort((a, b) => b[1] - a[1]);
    h += '<div class="card"><b>Discipline</b>' + rr('Fully on plan (scored trades: ' + scd.length + ')', scd.length ? Math.round(ad / scd.length * 100) + '%' : '--') + rr('Average process score', sc.length ? Math.round(sum(sc, (j) => j.score / j.max * 100) / sc.length) + '%' : '--') + '<h4>Where you leak</h4>' + leaks.map((l) => rr(l[0], l[1], l[1] ? 'dn' : 'up')).join('') + '</div>';
    h += '<button class="btn ghost" id="dt_csv" style="margin:4px 0 12px">Export these trades (CSV)</button>';
    const ses = P.sessLog || []; if (ses.length) { const sw = ses.filter((x) => x.st.net > 0).length; h += '<div class="card"><b>Sessions</b>' + rr('Sessions played', ses.length) + rr('Profitable sessions', Math.round(sw / ses.length * 100) + '%') + rr('Best / worst session', fmt(Math.max.apply(null, ses.map((x) => x.st.net))) + ' / ' + fmt(Math.min.apply(null, ses.map((x) => x.st.net)))) + '</div>'; }
    return h + histBtn;
  }

  // ---------- plan ----------
  function renderPlan() {
    $('#view').innerHTML = '<div class="page"><h2>Your plan</h2><div class="card">' + planSummary(P.plan) + '</div><button class="btn" id="p_edit">Edit plan</button></div>';
    $('#p_edit').onclick = () => startWizard(true);
  }
  async function latestBuild() {
    try { const t = await (await fetch('sw.js?x=' + Date.now(), { cache: 'no-store' })).text(); const m = t.match(/const V='([^']+)'/); return m ? m[1] : null; } catch (e) { return null; }
  }
  let crossWired = null;
  function wireCross() {
    const el = $('#chart'); if (!el || crossWired === el) return; crossWired = el;
    const put = (e) => {
      if (!P.set.cross || !e.touches || e.touches.length !== 1 || dTool !== 'cur') return;
      const r = el.getBoundingClientRect(), x = e.touches[0].clientX - r.left, y = e.touches[0].clientY - r.top;
      try {
        const m = magSnap(x, y), pr = m ? m.p : series.coordinateToPrice(y), tm = m ? m.t : chart.timeScale().coordinateToTime(x);
        if (pr != null && tm != null) chart.setCrosshairPosition(pr, tm, series);
      } catch (x2) {}
    };
    const clear = () => { try { chart.clearCrosshairPosition(); } catch (x2) {} };
    el.addEventListener('touchstart', put, { passive: true, capture: true });
    el.addEventListener('touchmove', put, { passive: true, capture: true });
    // Mouse: the chart moves its own crosshair first, then the magnet pulls it onto the candle.
    el.addEventListener('mousemove', (e) => {
      if (!P.set.cross || e.buttons || dTool !== 'cur') return;
      const r = el.getBoundingClientRect(), m = magSnap(e.clientX - r.left, e.clientY - r.top);
      if (m) try { chart.setCrosshairPosition(m.p, m.t, series); } catch (x2) {}
    });
    el.addEventListener('touchcancel', clear, { passive: true, capture: true });
  }
  // Bottom edge. iOS Home Screen apps (WebKit bug 301994, iOS 26.1+) can hand the page a viewport
  // that stops short of the screen bottom while the system paints the rest. Measure it and keep the
  // tab bar flush with the real bottom of the page instead of padding for a home indicator twice.
  const EDGE = { sh: 0, vh: 0, top: 0, bot: 0, gap: 0 };
  function insets() {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)';
    document.body.appendChild(d);
    const cs = getComputedStyle(d), r = [parseFloat(cs.paddingTop) || 0, parseFloat(cs.paddingBottom) || 0];
    d.remove();
    return r;
  }
  function applyBx() {
    const ae = document.activeElement;
    if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) return; // keyboard up: sizes are not trustworthy
    const root = document.documentElement;
    const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; // not display-mode: fullscreen, which is also true for a normal browser tab in full screen
    const portrait = window.innerHeight >= window.innerWidth;
    const [top, bot] = insets();
    const sh = portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
    const vh = window.innerHeight;
    let gap = 0, pb = null;
    if (standalone && portrait && top > 0 && sh - vh > 12 && sh - vh < 140) {
      // Page starts at the screen top but ends early: the strip below is the system's, and it already
      // covers the home indicator. Reach into it if iOS lets us; keep every control above it either way.
      gap = sh - vh;
      // EDGE_OK: this phone showed it can draw inside the strip (Settings > App version > test).
      pb = edgeOk() ? Math.max(Math.round(bot) - 8, 14) : Math.max(gap, bot);
    } else if (standalone && portrait && top === 0 && bot === 0 && sh - vh > 12) {
      // Page starts under the status bar and runs to the screen bottom with no insets reported:
      // leave room for the home indicator ourselves.
      pb = 22;
    }
    Object.assign(EDGE, { sh, vh, top, bot, gap });
    // iOS 26+ Home Screen apps draw a frosted blur that reaches ~20px below the status bar:
    // start our content below it so nothing sits in the blur, even at the top of a page.
    root.classList.toggle('sa', standalone);
    root.style.setProperty('--gap', gap + 'px');
    if (pb == null) root.style.removeProperty('--navpb'); else root.style.setProperty('--navpb', pb + 'px');
    const el = document.getElementById('v_disp');
    if (el) el.textContent = dispLine();
  }
  const edgeOk = () => { try { return localStorage.getItem('retest.edge') === '1'; } catch (e) { return false; } };
  const edgeAns = () => { try { return localStorage.getItem('retest.edge'); } catch (e) { return null; } };
  const dispLine = () => 'Display ' + EDGE.sh + '/' + EDGE.vh + ', edges ' + Math.round(EDGE.top) + '/' + Math.round(EDGE.bot) + (EDGE.gap ? ', iOS gap ' + EDGE.gap + (edgeAns() === '1' ? ', strip: yes' : edgeAns() === '0' ? ', strip: no' : '') : '');
  // One-tap check: can this phone draw inside the strip iOS leaves under the page?
  function edgeTest() {
    const g = EDGE.gap; if (!g) return;
    const o = document.createElement('div');
    o.style.cssText = 'position:fixed;left:0;right:0;top:0;bottom:' + (-g) + 'px;z-index:99999;background:#141619;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:24px;text-align:center';
    o.innerHTML = '<div style="position:absolute;left:0;right:0;bottom:0;height:' + g + 'px;background:#2ea043"></div>' +
      '<div style="max-width:320px"><h3 style="margin:0 0 10px">Quick screen check</h3><p class="muted" style="margin:0 0 18px">Look at the very bottom edge of your screen. Is there a <b style="color:#2ea043">green bar</b> there?</p>' +
      '<button class="btn" id="eg_y" style="width:100%;margin-bottom:10px">Yes, I see green</button><button class="btn ghost" id="eg_n" style="width:100%">No, it\'s dark</button></div>';
    document.body.appendChild(o);
    const done = (v) => { try { localStorage.setItem('retest.edge', v); } catch (e) {} o.remove(); applyBx(); toast(v === '1' ? 'Tab bar moved to the bottom' : 'Thanks, layout kept as is'); };
    o.querySelector('#eg_y').onclick = () => done('1');
    o.querySelector('#eg_n').onclick = () => done('0');
  }
  // Crosshair. On touch screens the chart can't tell "move the crosshair" from "scroll the chart" with one finger,
  // which made both jumpy. With the crosshair on, one finger moves the crosshair and two fingers still zoom;
  // turn it off to drag the chart around again.
  const touchDev = () => matchMedia('(pointer: coarse)').matches;
  const crossOpts = (on) => ({ crosshair: { mode: on ? 0 : 2 }, handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: !(on && touchDev()), vertTouchDrag: !(on && touchDev()) } });
  function setCross(on) { P.set.cross = !!on; saveP(); { const b = $('#c_cross'); if (b) b.classList.toggle('on', !!on); } try { chart.applyOptions(crossOpts(on)); if (!on) chart.clearCrosshairPosition(); } catch (e) {} if (on && touchDev()) toast('Crosshair on: one finger moves it, turn it off to scroll'); }
  // Full screen: hides the tab bar and asks the browser for real full screen where it allows it (computers, Android,
  // iPad). There the browser is the one source of truth: the layout follows 'fullscreenchange', so leaving with Esc or a
  // swipe can never leave the button and the layout out of step. iPhones don't allow it, so there only the tab bar hides.
  const fsAble = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  const fsNow = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  function fsExit() { try { const r = (document.exitFullscreen || document.webkitExitFullscreen).call(document); if (r && r.catch) r.catch(() => {}); } catch (e) {} }
  function setFs(on) {
    document.body.classList.toggle('fschart', on);
    const b = $('#c_fs'); if (b) { b.innerHTML = on ? UI.collapse : UI.expand; b.title = on ? 'Exit full screen' : 'Full screen'; }
    setTimeout(() => ['isl', 'fav', 'note', 'op', 'hud'].forEach(placeMovable), 60);
  }
  function toggleFs() {
    if (!fsAble()) { const on = !document.body.classList.contains('fschart'); P.set.fschart = on; saveP(); setFs(on); return; }
    if (fsNow()) { fsExit(); return; }
    const el = document.documentElement, no = () => toast('Your browser did not allow full screen');
    try { const r = (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' }); if (r && r.catch) r.catch(no); } catch (e) { no(); }
  }
  ['fullscreenchange', 'webkitfullscreenchange'].forEach((n) => document.addEventListener(n, () => { if ($('#c_fs')) setFs(fsNow()); }));
  async function forceRefresh() {
    try { const rs = await navigator.serviceWorker.getRegistrations(); for (const r of rs) await r.unregister(); } catch (e) {}
    try { for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
    const files = ['./', 'index.html', 'app.js', 'engine.js', 'indicators.js', 'news.js', 'sync.js', 'csvdata.js', 'patterns.js', 'style.css', 'lightweight-charts.js', 'manifest.json', 'sw.js', 'practice.js'];
    await Promise.all(files.map((f) => fetch(f, { cache: 'reload' }).catch(() => {})));
    location.replace(location.pathname + '?r=' + Date.now());
  }
  // ---------- your own price data (CSV import, kept in IndexedDB by csvdata.js) ----------
  const ivlLabel = (m) => (!m || m === 1 ? '1-minute' : m < 60 ? m + '-minute' : m % 1440 === 0 ? (m / 1440) + '-day' : m % 60 === 0 ? (m / 60) + '-hour' : m + '-minute');
  const ddate = (tm) => new Date(tm * 60000).toISOString().slice(0, 10);
  function switchData(id, label) {
    const go = () => { CsvData.setActive(id); if (P.session) { P.session = null; saveP(); } location.reload(); };
    if (!P.session) { go(); return; }
    modal('<h3>Switch to ' + esc(label) + '?</h3><p class="muted sm">Your replay session in progress will end. Your journal, plan and accounts are kept.</p><div class="tbtns"><button class="ghost2" id="sw_no">Cancel</button><button class="close" id="sw_yes">Switch</button></div>');
    $('#sw_no').onclick = closeModal; $('#sw_yes').onclick = () => { closeModal(); go(); };
  }
  async function bindDataSets() {
    const box = $('#ds_list'); if (!box || !window.CsvData) return;
    const cur = CsvData.active();
    let sets = []; try { sets = await CsvData.list(); } catch (e) { box.textContent = 'Saved data sets could not be read on this device.'; }
    if (!$('#ds_list')) return;
    const row = (id, name, info) => '<div class="tr" style="display:flex;align-items:center;gap:6px;padding:6px 0;border-top:1px solid #2a2e39"><div style="flex:1;min-width:0"><b>' + esc(name) + '</b>' + (id === cur ? ' <span class="up">in use</span>' : '') + '<div class="muted sm">' + info + '</div></div>' +
      (id === cur ? '' : '<button class="btn ghost" data-dsuse="' + esc(id) + '">Use</button>') + (id ? '<button class="btn ghost" data-dsdel="' + esc(id) + '" title="Delete">&times;</button>' : '') + '</div>';
    const goldRow = goldOK() && !sets.some((x) => x.id === GOLD_ID) ? '<div class="tr" style="display:flex;align-items:center;gap:6px;padding:6px 0;border-top:1px solid #2a2e39"><div style="flex:1;min-width:0"><b>Real gold (XAUUSD)</b><div class="muted sm">Dukascopy 1-minute, Jan to Oct 2026. Only on your account.</div></div><button class="btn" id="ds_gold">' + (P.vk ? 'Install' : 'Unlock') + '</button></div>' : '';
    box.innerHTML = row('', 'Practice market (built-in)', 'Made-up prices, 1-minute') + goldRow + sets.map((x) => row(x.id, x.name, ivlLabel(x.ivl) + ', ' + x.n.toLocaleString() + ' candles, ' + ddate(x.first) + ' to ' + ddate(x.last))).join('');
    box.querySelectorAll('[data-dsuse]').forEach((b) => (b.onclick = () => { const id = b.dataset.dsuse, x = sets.find((y) => y.id === id); switchData(id, x ? x.name : 'Practice market'); }));
    box.querySelectorAll('[data-dsdel]').forEach((b) => (b.onclick = () => {
      const id = b.dataset.dsdel, x = sets.find((y) => y.id === id); if (!x) return;
      modal('<h3>Delete ' + esc(x.name) + '?</h3><p class="muted sm">This removes the imported candles from this device. Journal entries stay.</p><div class="tbtns"><button class="ghost2" id="dd_no">Cancel</button><button class="close" id="dd_yes">Delete</button></div>');
      $('#dd_no').onclick = closeModal;
      $('#dd_yes').onclick = async () => { closeModal(); await CsvData.remove(id).catch(() => {}); if (id === cur) switchData('', 'Practice market'); else { toast('Deleted'); bindDataSets(); } };
    }));
    const gb = $('#ds_gold'); if (gb) gb.onclick = goldStart;
    $('#ds_imp').onclick = () => $('#ds_file').click();
    $('#ds_how').onclick = mtGuide;
    $('#ds_file').onchange = (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) importCsv(f); };
  }
  // ---------- real gold, for the owner's own account only (Adrian 2026-12-21) ----------
  // Dukascopy's data is free for personal use but not for commercial use, so it is never offered to other users.
  // vault/gold.bin is encrypted (AES-GCM, key from PBKDF2 of an unlock code only Adrian has). Unlocking turns it into
  // a normal data set on this device (CsvData id GOLD_ID). The code is kept in his own profile (P.vk, owner-only in
  // Firestore) so his other devices install it with one tap. Signing in as anyone else removes it from the device.
  const GOLD_ID = 'duka-gold';
  const goldOK = () => !!(window.Sync && Sync.goldOK && Sync.goldOK());
  const vkNorm = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  async function goldUnlock(code) {
    const r = await fetch('vault/gold.bin', { cache: 'no-cache' });
    if (!r.ok) throw new Error('Could not download the gold data (' + r.status + ')');
    const u8 = new Uint8Array(await r.arrayBuffer());
    if (String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'RTV1') throw new Error('Gold data file looks damaged');
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(vkNorm(code)), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: u8.slice(4, 20), iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    let gz; try { gz = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.slice(20, 32) }, key, u8.slice(32)); } catch (e) { throw new Error('That code is not right'); }
    const raw = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const A = new Int32Array(raw), n = A.length / 6;
    await CsvData.save({ id: GOLD_ID, name: 'XAUUSD (real gold)', n, first: A[0], last: A[(n - 1) * 6], dec: 2, ivl: 1, spread: 0.30, added: Date.now(), buf: raw });
  }
  async function goldStart() {
    if (!goldOK()) { toast('Real gold is only on the owner account'); return; }
    try { const g = await CsvData.get(GOLD_ID); if (g && g.buf) { switchData(GOLD_ID, 'real gold'); return; } } catch (e) {}
    const run = async (code, say) => {
      say('Downloading and unlocking (about 3.5 MB)&hellip;');
      try { await goldUnlock(code); } catch (e) { say(esc(e.message || 'Failed')); return false; }
      if (P.vk !== vkNorm(code)) { P.vk = vkNorm(code); saveP(); }
      closeModal(); switchData(GOLD_ID, 'real gold'); return true;
    };
    modal('<h3>Real gold</h3><p class="muted sm">Dukascopy XAUUSD 1-minute candles, January to October 2026. For your own practice only: other Retest users never get it.</p>' +
      (P.vk ? '' : '<label>Unlock code</label><input id="vk_in" placeholder="XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off" spellcheck="false">') +
      '<p class="sm" id="vk_st"></p><div class="tbtns"><button class="ghost2" id="vk_no">Cancel</button><button class="close" id="vk_go">' + (P.vk ? 'Install' : 'Unlock') + '</button></div>');
    const say = (t) => { const e = $('#vk_st'); if (e) e.innerHTML = t; };
    $('#vk_no').onclick = closeModal;
    $('#vk_go').onclick = async () => {
      const code = P.vk || ($('#vk_in') ? $('#vk_in').value : '');
      if (!vkNorm(code)) { say('Type the unlock code first'); return; }
      $('#vk_go').disabled = true;
      if (!(await run(code, say))) { if (P.vk) { delete P.vk; saveP(); } const b = $('#vk_go'); if (b) b.disabled = false; }
    };
  }
  // Remove real gold from this device (anyone but the owner signed in, or signing out).
  function goldDrop() {
    if (!window.CsvData) return;
    if (CsvData.active() === GOLD_ID) CsvData.setActive('');
    CsvData.remove(GOLD_ID).catch(() => {});
  }
  function goldGuard() {
    if (goldOK()) { if (tab === 'settings') bindDataSets(); return; }
    const was = CsvData.active() === GOLD_ID;
    if (P && P.vk) { delete P.vk; saveP(); }
    goldDrop();
    if (was) { if (P.session) { P.session = null; saveP(); } location.reload(); }
  }
  // Step-by-step guide for exporting candles from a broker's MetaTrader (free with almost every broker).
  function mtGuide() {
    const step = (n, title, body) => '<div style="display:flex;gap:10px;margin:10px 0"><div style="flex:none;width:26px;height:26px;border-radius:50%;background:var(--acc);color:var(--on-acc);display:flex;align-items:center;justify-content:center;font-weight:700">' + n + '</div><div style="flex:1"><b>' + title + '</b><div class="muted sm">' + body + '</div></div></div>';
    const key = (k) => '<span style="display:inline-block;padding:1px 6px;border:1px solid var(--line);border-radius:5px;font-family:monospace">' + k + '</span>';
    modal('<h3>Get data from MetaTrader</h3><p class="muted sm">Any broker\'s free MetaTrader works: forex, gold, indices like US30 or NAS100, oil. You need a computer (Windows, or MetaTrader 5 for Mac). A free demo account is enough.</p>' +
      '<p class="sm"><b>MetaTrader 5</b></p>' +
      step(1, 'Open the Symbols window', 'Press ' + key('Ctrl') + ' + ' + key('U') + ', or go to View &rarr; Symbols.') +
      step(2, 'Pick your instrument', 'Open the <b>Bars</b> tab, then choose the symbol (for example NAS100) and the timeframe <b>M1</b>.') +
      step(3, 'Choose dates and load', 'Set a start and end date (a few months is a good start) and press <b>Request</b>.') +
      step(4, 'Export', 'Press <b>Export Bars</b> and save the .csv file.') +
      '<p class="sm"><b>MetaTrader 4</b></p>' +
      step(1, 'Open the History Center', 'Press ' + key('F2') + ', or go to Tools &rarr; History Center.') +
      step(2, 'Pick symbol and M1', 'Open your symbol, double-click <b>1 Minute (M1)</b>, then press <b>Export</b> and save the .csv file.') +
      '<p class="sm"><b>Then</b></p>' +
      step('&check;', 'Import it into Retest', 'Send the file to your phone (email, iCloud, Google Drive), then tap <b>Import CSV file</b> here and pick it.') +
      '<p class="muted sm">The data is for your own practice and stays on this device. Retest does not upload or share it.</p>' +
      '<div class="tbtns"><button class="close" id="mg_ok">Got it</button></div>');
    $('#mg_ok').onclick = closeModal;
  }
  async function importCsv(file) {
    if (file.size > 150 * 1024 * 1024) { toast('That file is over 150 MB. Export a shorter date range.'); return; }
    modal('<h3>Reading ' + esc(file.name) + '&hellip;</h3><p class="muted sm">Big files can take a few seconds.</p>');
    let p;
    try { const text = CsvData.decode(await file.arrayBuffer()); await new Promise((r) => setTimeout(r, 30)); p = CsvData.parse(text); }
    catch (e) { modal('<h3>Could not import</h3><p class="sm">' + esc(e.message || String(e)) + '</p><div class="tbtns"><button class="close" id="ci_ok">OK</button></div>'); $('#ci_ok').onclick = closeModal; return; }
    const sp = CsvData.guessSpread(p), base = CsvData.niceName(file.name);
    modal('<h3>Import ' + p.n.toLocaleString() + ' candles</h3><p class="muted sm">' + ivlLabel(p.ivl) + ' candles from ' + ddate(p.first) + ' to ' + ddate(p.last) + ', prices to ' + p.dec + ' decimals. Times are treated as UTC.' + (p.skipped ? ' Skipped ' + p.skipped + ' unreadable lines.' : '') + '</p>' +
      p.warnings.map((w) => '<p class="sm dn">' + esc(w) + '</p>').join('') +
      '<label>Name</label><input id="ci_name" value="' + esc(base) + '" maxlength="40" style="width:100%">' +
      '<label>Spread (in price, e.g. 0.30 for gold, 0.0001 for EURUSD)</label><input id="ci_sp" type="number" step="any" min="0" value="' + sp + '" style="width:100%">' +
      '<div class="tbtns"><button class="ghost2" id="ci_no">Cancel</button><button class="close" id="ci_yes">Save and use</button></div>');
    $('#ci_no').onclick = closeModal;
    $('#ci_yes').onclick = async () => {
      const name = ($('#ci_name').value || '').trim() || base, spread = Math.max(0, +$('#ci_sp').value || 0) || Math.pow(10, -p.dec);
      $('#ci_yes').disabled = true; $('#ci_yes').textContent = 'Saving…';
      const id = 'ds' + Date.now().toString(36);
      try {
        await CsvData.save({ id, name, n: p.n, first: p.first, last: p.last, dec: p.dec, ivl: p.ivl, spread, added: Date.now(), buf: CsvData.pack(p) });
        closeModal(); switchData(id, name);
      } catch (e) { modal('<h3>Could not save</h3><p class="sm">' + esc(e.message || 'Not enough storage space on this device.') + '</p><div class="tbtns"><button class="close" id="ci_ok">OK</button></div>'); $('#ci_ok').onclick = closeModal; }
    };
  }

  // ---------- spotlight tour: dims the screen and highlights what each step talks about ----------
  const SPOT_START = [
    { tab: 'replay', sel: '#ac_box', t: 'Your practice account', d: 'Practice money, not real money. Tap the name to switch or add accounts.' },
    { tab: 'replay', sel: '#s_coin', t: 'Your gold', d: 'You earn gold by practicing well. Tap it to see where it came from.' },
    { tab: 'replay', sel: '.sessc', t: 'Start practicing', d: 'Pick a day, or tap Random. You trade it candle by candle, as if it were live.' },
    { tab: 'replay', sel: '#ex_card', t: 'New to trading?', d: 'Open this to see what each part of trading is. How you trade is up to you.' },
  ];
  const SPOT_TRADE = [
    { tab: 'replay', sel: '#chartwrap', t: 'The chart', d: 'Prices replay candle by candle. Pinch to zoom, drag to look around.' },
    { tab: 'replay', sel: '.island', t: 'Move time forward', d: 'Play runs the candles. The arrow moves one candle at a time.' },
    { tab: 'replay', sel: '#tradebar', t: 'Trade', d: 'Buy if you think price goes up, Sell if you think it goes down. You fill in the lots, stop and target yourself, like on a real platform.' },
    { tab: 'replay', sel: '#rp_menu', t: 'Everything else', d: 'Balance, timeframes, drawing tools and more live in this menu.' },
  ];
  const SPOT_NAV = [
    { tab: 'replay', sel: '[data-tab=stats]', t: 'Journal & Data', d: 'Your trades, notes and stats, all in one place.' },
    { tab: 'replay', sel: '[data-tab=plan]', t: 'Your plan', d: 'Add your trading rules when you\'re ready. Your trades get checked against them.' },
    { tab: 'settings', sel: '[data-sp-go=tour]', prep: () => { setPage = null; }, t: 'See this again', d: 'You can replay this tour here any time.' },
  ];
  const tourSteps = () => (S ? SPOT_TRADE : SPOT_START).concat(SPOT_NAV);
  // ---------- feedback ----------
  // A short form. It goes to the Premium worker, which files it as a task in ClickUp for Adrian and Claude to review.
  function devName() {
    const ua = navigator.userAgent, m = (re) => (ua.match(re) || [])[1];
    let os = /iPhone/.test(ua) ? 'iPhone' : /iPad|Macintosh/.test(ua) && navigator.maxTouchPoints > 1 ? 'iPad' : /Android/.test(ua) ? 'Android ' + (m(/Android ([\d.]+)/) || '') : /CrOS/.test(ua) ? 'Chromebook' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Other';
    const ios = m(/OS (\d+[_\d]*) like Mac/); if (ios) os += ' iOS ' + ios.replace(/_/g, '.');
    const br = /CriOS|Chrome\//.test(ua) && !/Edg\//.test(ua) ? 'Chrome' : /Edg\//.test(ua) ? 'Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : 'browser';
    const app = window.matchMedia && matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'home-screen app' : br;
    return os.trim() + ', ' + app;
  }
  function feedbackSheet() {
    const draft = (P.set.fbDraft || {}), signed = !!(window.Sync && Sync.signedIn && Sync.signedIn());
    let type = draft.type || '';
    modal('<h3>Send feedback</h3><p class="muted sm">Found a bug or have an idea? Tell us here.</p>' +
      '<div class="chips" id="fb_type">' + [['bug', 'Bug'], ['idea', 'Idea'], ['other', 'Other']].map((x) => '<button class="chip' + (type === x[0] ? ' on' : '') + '" data-fbt="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
      '<textarea id="fb_text" rows="5" maxlength="3000" placeholder="What happened, or what would make Retest better?">' + esc(draft.text || '') + '</textarea>' +
      '<input id="fb_web" name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px;width:1px;height:1px" aria-hidden="true">' +
      (signed ? '<label class="fbreply"><input type="checkbox" id="fb_reply"> You can email me about this</label>' : '') +
      '<p class="muted sm fbinfo">Your app version and device are added automatically.</p>' +
      '<div class="two"><button class="btn ghost" id="fb_x">Cancel</button><button class="btn" id="fb_go">Send</button></div>');
    const ta = $('#fb_text'), keep = () => { P.set.fbDraft = { type, text: ta.value }; saveP(); };
    document.querySelectorAll('[data-fbt]').forEach((b) => (b.onclick = () => { type = type === b.dataset.fbt ? '' : b.dataset.fbt; document.querySelectorAll('[data-fbt]').forEach((x) => x.classList.toggle('on', x.dataset.fbt === type)); }));
    $('#fb_x').onclick = () => { keep(); closeModal(); };
    setTimeout(() => ta.focus(), 60);
    $('#fb_go').onclick = async () => {
      const text = ta.value.trim();
      if (text.length < 3) { toast('Write a few words first'); ta.focus(); return; }
      if (!window.Sync || !Sync.sendFeedback) { keep(); toast('Feedback needs an internet connection'); return; }
      const go = $('#fb_go'); go.disabled = true; go.textContent = 'Sending\u2026';
      try {
        await Sync.sendFeedback({ type, text, reply: !!($('#fb_reply') || {}).checked, website: $('#fb_web').value, version: APP_VERSION + ' (' + BUILD + ')', device: devName(), screen: innerWidth + 'x' + innerHeight, where: tab });
        delete P.set.fbDraft; P.set.fbSent = true; saveP(); closeModal(); toast('Thanks! Your feedback was sent.');
        const fbb = $('#fb_btn'); if (fbb) fbb.classList.add('mini');
      } catch (e) { keep(); go.disabled = false; go.textContent = 'Send'; toast(/fetch|network|load/i.test(e.message) ? 'No connection. Your text is saved, try again later.' : e.message); }
    };
  }
  function tour() { pause(); spot(tourSteps(), 0, () => { P.set.tourDone = true; saveP(); showTab('replay'); }); }
  function spotEnd() { ['spotov', 'spothole', 'spottip'].forEach((id) => { const e = document.getElementById(id); if (e) e.remove(); }); }
  function spot(steps, i, done) {
    const st = steps[i];
    if (!st) { spotEnd(); if (done) done(); return; }
    closeModal();
    if (st.prep) st.prep();
    if (st.tab && (tab !== st.tab || st.prep)) showTab(st.tab);
    setTimeout(() => {
      const el = document.querySelector(st.sel);
      if (!el || !el.getClientRects().length) { spot(steps, i + 1, done); return; }
      try { el.scrollIntoView({ block: 'nearest' }); } catch (e) {}
      const r = el.getBoundingClientRect(), pad = 6, W0 = window.innerWidth, H0 = window.innerHeight;
      let ov = $('#spotov'), hole = $('#spothole'), tip = $('#spottip');
      if (!ov) { ov = document.createElement('div'); ov.id = 'spotov'; document.body.appendChild(ov); }
      if (!hole) { hole = document.createElement('div'); hole.id = 'spothole'; document.body.appendChild(hole); }
      if (!tip) { tip = document.createElement('div'); tip.id = 'spottip'; document.body.appendChild(tip); }
      const x = Math.max(4, r.left - pad), y = Math.max(4, r.top - pad), w = Math.min(W0 - 8, r.width + pad * 2), h = Math.min(H0 - 8, r.height + pad * 2);
      Object.assign(hole.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      const last = i === steps.length - 1;
      tip.innerHTML = '<b>' + st.t + '</b><p>' + st.d + '</p><div class="sprow"><span class="muted sm">' + (i + 1) + ' of ' + steps.length + '</span>' +
        (last ? '' : '<button class="linkb" id="sp_skip">Skip</button>') + '<button class="btn" id="sp_next">' + (last ? 'Done' : 'Next') + '</button></div>';
      const th = tip.offsetHeight, below = y + h + 12, above = y - 12 - th;
      tip.style.top = (below + th < H0 - 8 ? below : Math.max(8, above)) + 'px';
      $('#sp_next').onclick = () => spot(steps, i + 1, done);
      const sk = $('#sp_skip'); if (sk) sk.onclick = () => { spotEnd(); if (done) done(); };
    }, st.tab && tab !== st.tab ? 260 : 120);
  }
  // First time a session opens: a short tour of the trading screen (waits for any popup to close first).
  function tradeTour() {
    if (P.set.tradeTourDone || !S) return;
    if (document.querySelector('#modal.on') || tab !== 'replay') { setTimeout(tradeTour, 700); return; }
    P.set.tradeTourDone = true; saveP(); pause();
    spot(SPOT_TRADE, 0);
  }
  // Settings is a menu: each row opens its own page with a Back button.
  let setPage = null;
  const SET_MENU = [['tour', 'How Retest works'], ['explain', 'Explanations'], ['account', 'Account'], ['premium', 'Premium'], ['looks', 'Looks'], ['data', 'Market data'], ['replay', 'Replay defaults'], ['pics', 'Plan pictures'], ['keys', 'Keyboard shortcuts'], ['panels', 'Stuck panels'], ['version', 'App version'], ['feedback', 'Send feedback'], ['about', 'About'], ['danger', 'Reset everything']];
  // Categories on the menu (Adrian 2027-01-02). A page missing from every group would vanish, so anything left over goes in the last one.
  const SET_GROUPS = [['You', ['account', 'looks']], ['Trading', ['pics', 'replay', 'data', 'keys']], ['Help', ['tour', 'explain', 'panels', 'feedback']], ['App', ['version', 'about', 'danger']]];
  const SET_ICON = {
    account: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6"/>',
    looks: '<path d="M14.5 4.5l5 5L10 19c-1.5 1.5-4 1.5-6 1 1.3-1 1-2.5 1.5-4z"/><path d="M11.5 7.5l5 5"/>',
    pics: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.7"/><path d="M4 17l5-4 3.5 2.5L16 12l4.5 4"/>',
    replay: '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.5" cy="7" r="2.3"/><circle cx="8.5" cy="17" r="2.3"/>',
    data: '<path d="M7 3.5v3M7 15v5.5M17 3.5V8M17 16.5v4"/><rect x="4.5" y="6.5" width="5" height="8.5" rx="1.2"/><rect x="14.5" y="8" width="5" height="8.5" rx="1.2"/>',
    keys: '<rect x="2.5" y="6" width="19" height="12" rx="3"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M8.5 14h7"/>',
    tour: '<path d="M6 21V4M6 5h11.5l-2.5 4 2.5 4H6"/>',
    explain: '<path d="M12 6.5C10 5 7 4.5 3.5 4.5v13.5c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2V4.5C17 4.5 14 5 12 6.5zM12 6.5V20"/>',
    panels: '<path d="M12 3.5v17M3.5 12h17M9.5 6L12 3.5l2.5 2.5M9.5 18l2.5 2.5 2.5-2.5M6 9.5L3.5 12 6 14.5M18 9.5l2.5 2.5-2.5 2.5"/>',
    feedback: '<path d="M5.5 4.5h13a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H12l-5 4v-4H5.5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z"/>',
    version: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M4.5 20h15"/>',
    about: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.7h.01"/>',
    danger: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.5 11v5.5M13.5 11v5.5"/>',
  };
  const setIcon = (k) => '<svg class="smic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (SET_ICON[k] || SET_ICON.about) + '</svg>';
  const SET_OF = { 'How Retest works': 'tour', 'App version': 'version', 'Data': 'data', 'Your own price data': 'data', 'Replay defaults': 'replay', 'Plan pictures': 'pics', 'Keyboard shortcuts': 'keys', 'About': 'about', 'Danger zone': 'danger', 'Account': 'account', 'Switch account': 'account', 'Retest Premium': 'premium', 'Looks': 'looks' };
  function settingsNav() {
    const pg = document.querySelector('#view .page'); if (!pg) return;
    const cards = [...pg.querySelectorAll(':scope > .card')], have = {};
    cards.forEach((c) => { const t = (c.querySelector('b') || {}).textContent || ''; c.dataset.sp = SET_OF[t.trim()] || 'account'; have[c.dataset.sp] = (have[c.dataset.sp] || 0) + 1; });
    if (setPage && !have[setPage]) setPage = null;
    const chev = '<svg class="rchev" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 7l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const h2 = pg.querySelector(':scope > h2');
    if (!setPage) {
      pg.classList.add('setmenu'); pg.classList.remove('setpage');
      const menu = document.createElement('div'); menu.className = 'smgroups';
      const prem = have.premium ? '<button class="smprem" data-sp-go="premium">' + CROWN + '<span>Retest Premium</span>' + (window.Sync && Sync.onSale && !Sync.onSale() ? '<em>' + Sync.freeTxt() + '</em>' : window.Sync && Sync.isPremium && Sync.isPremium() ? '<em class="pbadge">Active</em>' : '<em>Upgrade</em>') + chev + '</button>' : '';
      const shown = SET_MENU.filter((m) => (have[m[0]] || m[0] === 'feedback' || m[0] === 'explain' || m[0] === 'panels') && m[0] !== 'premium');
      // Stuck panels is one action, so its button sits on the row itself (Adrian 2027-01-02).
      const row = (m) => m[0] === 'panels' ? '<div class="smrow smact">' + setIcon(m[0]) + '<span>' + m[1] + '</span><button class="btn ghost sm" id="p_unstick">Put back</button></div>' : '<button class="smrow' + (m[0] === 'danger' ? ' dn' : '') + '" data-sp-go="' + m[0] + '">' + setIcon(m[0]) + '<span>' + m[1] + '</span>' + (m[0] === 'version' ? '<em>v' + APP_VERSION + '</em>' : '') + chev + '</button>';
      const grouped = SET_GROUPS.flatMap((g) => g[1]), rest = shown.filter((m) => !grouped.includes(m[0]));
      menu.innerHTML = SET_GROUPS.map((g, i) => {
        const L = g[1].map((k) => shown.find((m) => m[0] === k)).filter(Boolean).concat(i === SET_GROUPS.length - 1 ? rest : []);
        return L.length ? '<h3 class="smhead">' + g[0] + '</h3><div class="smenu">' + L.map(row).join('') + '</div>' : '';
      }).join('');
      h2.after(menu);
      if (prem) menu.insertAdjacentHTML('beforebegin', prem);
      $('#p_unstick').onclick = () => { resetMovables(); toast('Panels are back on screen'); };
      pg.querySelectorAll('[data-sp-go]').forEach((b) => (b.onclick = () => {
        const k = b.dataset.spGo; if (k === 'tour') { tour(); return; } if (k === 'feedback') { feedbackSheet(); return; } if (k === 'explain') { exOpen(); return; }
        setPage = k; if (k === 'keys') kbOpen = true; renderSettings(); $('#view').scrollTop = 0;
      }));
      return;
    }
    pg.classList.add('setpage'); pg.classList.remove('setmenu');
    cards.forEach((c) => c.classList.toggle('sp-cur', c.dataset.sp === setPage));
    if (have[setPage] === 1) pg.classList.add('sp-one');
    h2.innerHTML = '<button class="backbtn" id="sp_back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 7l-5 5 5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>Settings</button><span>' + (SET_MENU.find((m) => m[0] === setPage) || ['', ''])[1] + '</span>';
    $('#sp_back').onclick = () => { setPage = null; renderSettings(); $('#view').scrollTop = 0; };
  }
  function renderSettings() {
    const imgs = loadImgs(), ft = E.t(0), lt = E.t(E.n() - 1), nd = dayList().length;
    const tfOpts = TFS.map((t) => '<option value="' + t[0] + '"' + ((P.set.tf || 15) === t[0] ? ' selected' : '') + '>' + t[1] + '</option>').join('');
    const spOpts = SPEEDS.map((v, i) => '<option value="' + i + '"' + (P.set.speed === i ? ' selected' : '') + '>' + v + 'x</option>').join('');
    $('#view').innerHTML = '<div class="page"><h2>Settings</h2>' +
      '<div class="card"><b>How Retest works</b><button class="btn ghost" id="st_tour" style="margin-top:6px">Start the tour</button></div>' +
      '<div class="card"><b>App version</b><div class="verbig">v' + APP_VERSION + '</div><div id="v_disp" class="muted sm"' + (EDGE.gap ? '' : ' hidden') + '>' + dispLine() + '</div>' + (EDGE.gap ? '<button class="btn ghost sm" id="v_edge" style="margin-top:8px">Test the bottom strip</button>' : '') + '<div id="v_latest" class="muted sm" style="margin-top:6px">Checking for updates&hellip;</div>' +
      '<div class="tbtns"><button class="ghost2" id="v_check">Check for update</button><button class="close" id="v_force">Force refresh</button></div></div>' +
      '<div class="card"><b>Data</b><div class="muted sm" style="margin-top:4px">' + (DS && DS.practice ? '<b>Practice market</b>: made-up 1-minute prices that behave like a real market. For real prices, import a market from MetaTrader below.' : DS ? 'Your data: <b>' + esc(DS.name) + '</b>, ' + ivlLabel(DS.ivl) + ' candles, prices to ' + E.DEC + ' decimals, spread ' + DS.spread + ', times treated as UTC.' : 'Gold (XAUUSD), 1-minute candles.') + '<br>' + fdate(ft) + ' to ' + fdate(lt) + ', ' + nd + ' trading days' + '</div></div>' +
      '<div class="card" id="ds_card"><b>Your own price data</b><div class="muted sm" style="margin-top:4px">Real prices for any market: export candles from your broker\'s free MetaTrader (or any CSV) and import them here. 1-minute data works best. The file stays on this device.</div><div id="ds_list" class="sm" style="margin:8px 0">Loading&hellip;</div><button class="btn" id="ds_imp">Import CSV file</button> <button class="btn ghost" id="ds_how">How to get data from MetaTrader</button><input type="file" id="ds_file" accept=".csv,.txt,.tsv,text/csv,text/plain" style="display:none"></div>' +
      '<div class="card"><b>Replay defaults</b><label>Starting chart timeframe</label><select id="st_tf">' + tfOpts + '</select><label>Chart crosshair (follows your finger)</label><select id="st_cr"><option value="0"' + (P.set.cross ? '' : ' selected') + '>Off</option><option value="1"' + (P.set.cross ? ' selected' : '') + '>On</option></select><label>Starting playback speed</label><select id="st_sp">' + spOpts + '</select>' +
      '<label>Stop-loss on new trades</label><select id="st_sl"><option value="1"' + (P.set.noSL ? '' : ' selected') + '>Required</option><option value="0"' + (P.set.noSL ? ' selected' : '') + '>Optional (off by default)</option></select>' +
      '<label>Take-profit on new trades</label><select id="st_tp"><option value="1"' + (P.set.noTP ? '' : ' selected') + '>Required</option><option value="0"' + (P.set.noTP ? ' selected' : '') + '>Optional (off by default)</option></select>' +
      '<label>Ask "Why?" after entering</label><select id="st_mood"><option value="1"' + (P.set.noMood ? '' : ' selected') + '>On</option><option value="0"' + (P.set.noMood ? ' selected' : '') + '>Off</option></select>' +
      '<button class="btn ghost" id="st_ind" style="margin-top:12px">Indicators&hellip;</button></div>' +
      '<div class="card"><b>Plan pictures</b><p class="muted sm">Add a photo or screenshot of your written plan. Retest reads it on this device and drafts a checklist you can fix before it goes into your plan.</p><div class="thumbs">' + imgs.map((d, i) => '<div class="th"><img src="' + d + '" data-view="' + i + '"><button class="x" data-rmimg="' + i + '">&times;</button></div>').join('') + '</div>' +
      '<button class="btn ghost" id="p_addimg">+ Add pictures</button><input type="file" id="p_imgfile" accept="image/*" multiple hidden></div>' +
      looksHtml() + (window.Sync ? window.Sync.cardHtml() : '') + kbCardHtml() +
      '<div class="card"><b>About</b><p><a class="btn ghost sm" href="./?site" target="_blank" rel="noopener">Retest website</a></p>' + (tipOn() ? '<div class="tipbox"><span class="sm">Y\'all can learn to trade now, but I\'m kinda broke :)</span><a class="btn ghost sm" href="' + TIP_URL + '" target="_blank" rel="noopener">Donate</a></div>' : '') + '<div class="muted sm">Charts by <a href="https://www.tradingview.com/" target="_blank" rel="noopener" style="text-decoration:underline">TradingView</a> Lightweight Charts&trade;. Build ' + BUILD + '.</div></div>' +
      '<div class="card"><b>Danger zone</b><p><button class="btn ghost" id="p_reset">Reset everything</button></p></div></div>';
    latestBuild().then((lb) => { const el = $('#v_latest'); if (!el) return; el.innerHTML = !lb ? 'Could not check for updates (offline?)' : lb === BUILD ? '<span class="up">Up to date</span>' : '<span class="dn">Update available: ' + lb + '. Tap Force refresh.</span>'; });
    $('#v_check').onclick = () => { $('#v_latest').textContent = 'Checking\u2026'; latestBuild().then((lb) => { $('#v_latest').innerHTML = !lb ? 'Could not check' : lb === BUILD ? '<span class="up">Up to date</span>' : '<span class="dn">Update available: ' + lb + '. Tap Force refresh.</span>'; }); };
    $('#v_force').onclick = forceRefresh;
    bindDataSets();
    $('#st_tf').onchange = () => { P.set.tf = +$('#st_tf').value; saveP(); toast('Saved'); };
    if ($('#v_edge')) $('#v_edge').onclick = edgeTest;
    $('#st_tour').onclick = () => tour(0);
    $('#st_cr').onchange = () => { P.set.cross = $('#st_cr').value === '1'; saveP(); toast('Saved'); };
    $('#st_sp').onchange = () => { P.set.speed = +$('#st_sp').value; speedI = P.set.speed; saveP(); toast('Saved'); };
    $('#st_sl').onchange = () => { P.set.noSL = $('#st_sl').value === '0'; saveP(); toast('Saved'); };
    $('#st_mood').onchange = () => { P.set.noMood = $('#st_mood').value === '0'; saveP(); toast('Saved'); };
    $('#st_tp').onchange = () => { P.set.noTP = $('#st_tp').value === '0'; saveP(); toast('Saved'); };
    $('#st_ind').onclick = openInd; bindKbUI();
    $('#p_addimg').onclick = () => { if (window.TradeOCR) TradeOCR.warm(); $('#p_imgfile').click(); };
    $('#p_imgfile').onchange = async (e) => {
      const a = loadImgs(), got = [];
      for (const f of [...e.target.files].slice(0, 8)) { try { a.push(await shrink(f)); got.push(f); } catch (x) {} }
      if (!got.length) { toast('That file is not a picture'); return; }
      if (a.length > 12) a.splice(0, a.length - 12);
      if (saveImgs(a)) renderSettings();
      readPlanPics(got);   // the original files, they read better than the small saved copies
    };
    document.querySelectorAll('[data-rmimg]').forEach((b) => (b.onclick = () => { const a = loadImgs(); a.splice(+b.dataset.rmimg, 1); saveImgs(a); renderSettings(); }));
    document.querySelectorAll('[data-view]').forEach((im) => (im.onclick = () => showImg(+im.dataset.view)));
    if (window.Sync) window.Sync.bind($);
    bindLooks($('.lkcard'));
    settingsNav();
    $('#p_reset').onclick = resetSheet;
  }
  // Full reset, the only way to change a locked class. Signed in, the cloud copy is replaced too (otherwise it would load straight back),
  // and the cloud goes first: if that fails, nothing is deleted anywhere. The nickname and sign-up answers stay, like the login.
  function resetSheet() {
    const st = window.Sync && Sync.resetState ? Sync.resetState() : 'out';
    modal('<h3>Reset everything?</h3><p>Deletes your plan, journal, gold, rank, class and settings ' + (st === 'out' ? 'on this device' : 'on this device and in your cloud account') + '. This cannot be undone.</p>' +
      (st === 'out' ? '' : '<p class="muted sm">Your login and Premium stay.</p>') + '<p class="sm dn" id="rs_t"></p><div class="tbtns"><button class="ghost2" id="rs_n">Cancel</button><button class="sell" id="rs_y">Delete</button></div>');
    $('#rs_n').onclick = closeModal;
    $('#rs_y').onclick = async () => {
      if (st === 'out') { frozen = true; localStorage.removeItem(KEY); localStorage.removeItem(IKEY); location.reload(); return; }
      if (st === 'wait') { $('#rs_t').textContent = 'Connect to the internet first, so your cloud copy can be reset too.'; return; }
      $('#rs_y').disabled = $('#rs_n').disabled = true; $('#rs_t').textContent = 'Resetting\u2026';
      const N = newProfile(), pr = Object.assign({}, P.profile); delete pr.cls; delete pr.clsLock;
      N.plan = Object.assign(defaultPlan(), { name: P.plan.name, steps: [], avoid: [], level: P.plan.level }); N.profile = pr; N.set = { tf: 15, speed: 0, tourDone: true }; N._m = N.resetAt = Date.now();
      const err = await Sync.resetCloud(N);
      if (err) { if ($('#rs_t')) { $('#rs_t').textContent = 'Nothing was deleted: ' + err; $('#rs_y').disabled = $('#rs_n').disabled = false; } return; }
      frozen = true; localStorage.setItem(KEY, JSON.stringify(N)); localStorage.removeItem(IKEY); location.reload();
    };
  }
  function showImg(i) {
    const a = loadImgs(); if (!a[i]) return;
    const m = $('#modal'); m.innerHTML = '<div class="sheet tall"><img class="bigimg" src="' + a[i] + '"><div class="tbtns"><button class="ghost2" id="im_c">Close</button><button class="close" id="im_r">Make checklist</button></div></div>'; m.classList.add('on');
    $('#im_c').onclick = closeModal;
    $('#im_r').onclick = async () => { try { readPlanPics([await (await fetch(a[i])).blob()]); } catch (e) { toast('Could not open that picture'); } };
  }
  // ---------- plan pictures -> checklist (Adrian 2027-01-02) ----------
  // Read on the device (tradeocr.js + planread.js), then always a form to check and fix. Nothing touches the plan until "Add to my plan".
  let picRun = 0;
  async function readPlanPics(blobs) {
    const run = ++picRun, draft = { steps: [], avoid: [], risk: {} }; let failed = false;
    modal('<div class="mmrec"><div class="mmspin"></div><b style="font-size:18px">Reading your plan</b><p class="muted sm" id="pp_prog">Getting the reader ready&hellip;</p><button class="btn ghost" id="pp_x">Cancel</button></div>', 'nodismiss');
    $('#pp_x').onclick = () => { picRun++; closeModal(); };
    for (let i = 0; i < blobs.length; i++) {
      try {
        const lines = await TradeOCR.lines(blobs[i], (m) => { const el = $('#pp_prog'); if (!el || run !== picRun) return; el.textContent = m.status === 'recognizing text' ? (blobs.length > 1 ? 'Picture ' + (i + 1) + ' of ' + blobs.length + ', ' : '') + Math.round((m.progress || 0) * 100) + '%' : 'Getting the reader ready (only slow the first time)'; });
        const r = PlanRead.parse(lines);
        ['steps', 'avoid'].forEach((k) => r[k].forEach((t) => { if (!draft[k].includes(t)) draft[k].push(t); }));
        draft.risk = Object.assign({}, r.risk, draft.risk);
      } catch (e) { failed = true; }
      if (run !== picRun) return;
    }
    if (draft.steps.length || draft.avoid.length || Object.keys(draft.risk).length) { planDraft(draft); return; }
    // Nothing readable (a chart, messy handwriting): ask for the rules in words instead (Adrian 2027-01-02).
    planDraft({ steps: [''], avoid: [''], risk: {} }, failed ? 'The picture reader could not start' : 'Retest couldn\'t read that picture');
  }
  const PD_RISK = [['pct', 'Risk per trade', (v) => v + '%'], ['minRR', 'Minimum reward : risk', (v) => '1:' + v], ['maxTrades', 'Max trades per day', (v) => v], ['dailyLoss', 'Daily loss limit', (v) => v + '%']];
  function planDraft(d, why) {
    const has = P.plan.steps.length + P.plan.conf.length + P.plan.avoid.length;
    const nums = PD_RISK.filter((r) => d.risk[r[0]] != null && d.risk[r[0]] !== P.plan.risk[r[0]]);
    const swap = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16M8 20l-3.5-3.5M8 20l3.5-3.5M16 20V4M16 4l-3.5 3.5M16 4l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const list = (k) => d[k].map((t, i) => '<div class="row pdrow"><textarea rows="1" maxlength="200" data-pd="' + k + '|' + i + '" placeholder="' + (k === 'steps' ? 'e.g. Price is at a support zone' : 'e.g. Big news comes out soon') + '">' + esc(t) + '</textarea><button class="ib" data-pdmv="' + k + '|' + i + '" title="' + (k === 'steps' ? 'Move to Do not enter if' : 'Move to Steps') + '" aria-label="' + (k === 'steps' ? 'Move to Do not enter if' : 'Move to Steps') + '">' + swap + '</button><button class="x" data-pdx="' + k + '|' + i + '" aria-label="Remove">&times;</button></div>').join('');
    modal('<h3>' + (why || 'Check your checklist') + '</h3><p class="muted sm">' + (why ? 'Type your rules out instead, one short rule per box. Under Steps, what you wait for before you enter. Under Do not enter if, what keeps you out.' : 'Here is what Retest read. Fix anything that is off.') + (has ? ' These get added to the checklist you already have.' : '') + '</p><div id="pd_l"></div>' +
      (nums.length ? '<h4>Risk</h4>' + nums.map((r) => '<label class="inl"><input type="checkbox" checked data-pdr="' + r[0] + '"> <span>' + r[1] + ' ' + r[2](d.risk[r[0]]) + ' <span class="muted sm">now ' + r[2](P.plan.risk[r[0]]) + '</span></span></label>').join('') : '') +
      '<div class="tbtns"><button class="ghost2" id="pd_c">Cancel</button><button class="close" id="pd_ok">Add to my plan</button></div>', 'tall nodismiss');
    const at = (s) => { const x = s.split('|'); return [x[0], +x[1]]; }, fit = (t) => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; };
    const draw = (focus) => {
      $('#pd_l').innerHTML = '<h4>Steps</h4>' + list('steps') + '<button class="btn ghost sm" data-pda="steps">+ Add step</button><h4>Do not enter if</h4>' + list('avoid') + '<button class="btn ghost sm" data-pda="avoid">+ Add rule</button>';
      const q = (s) => document.querySelectorAll('#pd_l ' + s);
      q('[data-pd]').forEach((t) => { fit(t); t.oninput = () => { const [k, i] = at(t.dataset.pd); d[k][i] = t.value.replace(/\n/g, ' '); fit(t); }; });
      q('[data-pdx]').forEach((b) => (b.onclick = () => { const [k, i] = at(b.dataset.pdx); d[k].splice(i, 1); draw(); }));
      q('[data-pdmv]').forEach((b) => (b.onclick = () => { const [k, i] = at(b.dataset.pdmv); d[k === 'steps' ? 'avoid' : 'steps'].push(d[k].splice(i, 1)[0]); draw(); }));
      q('[data-pda]').forEach((b) => (b.onclick = () => { d[b.dataset.pda].push(''); draw(b.dataset.pda); }));
      if (focus) { const t = $('#pd_l [data-pd="' + focus + '|' + (d[focus].length - 1) + '"]'); if (t) t.focus(); }
    };
    draw();
    $('#pd_c').onclick = closeModal;
    $('#pd_ok').onclick = () => {
      let n = 0;
      ['steps', 'avoid'].forEach((k) => d[k].map((t) => t.trim()).filter(Boolean).forEach((t) => { if (!P.plan[k].some((x) => x.trim().toLowerCase() === t.toLowerCase())) { P.plan[k].push(t); n++; } }));
      document.querySelectorAll('[data-pdr]').forEach((c) => { if (c.checked) { P.plan.risk[c.dataset.pdr] = d.risk[c.dataset.pdr]; n++; } });
      if (!n) { toast('Nothing new to add'); return; }
      saveP(); closeModal(); showTab('plan'); $('#view').scrollTop = 0; toast('Added to your plan');
    };
  }

  ['gesturestart', 'gesturechange', 'gestureend'].forEach((n) => document.addEventListener(n, (e) => e.preventDefault()));
  document.addEventListener('focusout', () => setTimeout(() => window.scrollTo(0, 0), 60));
  window.addEventListener('scroll', () => { if (window.scrollY || window.scrollX) window.scrollTo(0, 0); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('pagehide', () => { if (P) saveP(); });
  applyBx();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', () => setTimeout(applyBx, 50));
  window.addEventListener('orientationchange', () => setTimeout(applyBx, 300));
  window.addEventListener('pageshow', () => setTimeout(applyBx, 50));
  document.addEventListener('focusout', () => setTimeout(applyBx, 400));
  window.addEventListener('resize', () => { if ($('#chartwrap')) { placeMovable('isl'); placeMovable('fav'); placeMovable('note'); placeMovable('hud'); } });
  boot();
  // Ask the bottom-strip question once, automatically, on phones where iOS leaves the strip.
  setTimeout(() => { if (EDGE.gap && edgeAns() == null && !document.querySelector('#modal.on')) edgeTest(); }, 2500);
})();
