/* Retest cloud sync (Firebase Auth + Firestore). Loads Firebase lazily, so the app still starts offline. */
(function () {
  'use strict';
  // authDomain is our own site, so Google sign-in stays same-site (that is what makes it work in the iPhone home-screen app).
  // On retest.fly the helper pages are this repo's __/auth/. On the old address they live in repo adrianchanchev-del/adrianchanchev-del.github.io.
  const AUTH_DOMAIN = /(^|\.)retest\.fly$/.test(location.hostname) ? 'retest.fly' : 'adrianchanchev-del.github.io';
  const CFG = { apiKey: 'AIzaSyCpJyXT7bKU5hx9EmyXeyHMSO7ZSq8wvhY', authDomain: AUTH_DOMAIN, projectId: 'retest-16dee', storageBucket: 'retest-16dee.firebasestorage.app', messagingSenderId: '777287438035', appId: '1:777287438035:web:69bae0f0b1f947ea0f8e26' };
  const V = '10.14.1', BASE = 'https://www.gstatic.com/firebasejs/' + V + '/';
  const MKEY = 'retest.sync.m', UKEY = 'retest.sync.uid';
  const LEGAL = '<p class="muted sm" style="margin-top:8px"><a href="privacy.html" target="_blank" rel="noopener" style="color:#c2c6cc;text-decoration:underline">Privacy Policy</a> \u00b7 <a href="terms.html" target="_blank" rel="noopener" style="color:#c2c6cc;text-decoration:underline">Terms of Use</a></p>';
  // Address of the Retest Premium worker on Cloudflare (premium-worker/worker.js). Empty = Premium buttons stay hidden.
  const PREMIUM_URL = 'https://retest-premium.adrian-chanchev.workers.dev';
  // While Premium runs in Polar test mode, only these accounts see it. Empty the list to show it to everyone.
  const PREMIUM_TESTERS = ['dev@retest.example.com']; // Adrian removed 2026-12-10 so he sees what users see
  // Premium is on sale to this person: everyone once PREMIUM_TESTERS is empty, otherwise only the testers.
  // Paid launch switch: needs Adrian's explicit yes. Until then Premium is free for everyone except testers.
  const PAID_LAUNCHED = false;
  // Free Premium ends when Saturday 9 January 2027 ends in Sofia (Adrian, 2026-12-28). This only changes what the app says;
  // the date passing does not start charging anyone, PAID_LAUNCHED does.
  const FREE_END = Date.parse('2027-01-10T00:00:00+02:00');
  const freeDated = () => Date.now() < FREE_END;
  const freeTxt = () => (freeDated() ? 'Free until 9 January' : 'Free now');
  // Pricing (Adrian, 2026-12-19): regular \u20ac3.99/month or \u20ac29.99/year. The first 100 paying subscribers (founders) lock
  // \u20ac2.99/month or \u20ac23.99/year while subscribed, and keep founder pricing if they switch monthly to yearly while subscribed.
  // While FOUNDING_OPEN is true the Polar monthly product must cost \u20ac2.99. After 100 paid subs: set the Polar price to \u20ac3.99
  // (Polar keeps existing subscribers on their old price) and set FOUNDING_OPEN = false. Never show a fake "was" price (EU rules).
  const FOUNDING_OPEN = true;
  const PRICE_M = FOUNDING_OPEN ? '\u20ac2.99' : '\u20ac3.99', PRICE_REG = '\u20ac3.99', PRICE_Y = FOUNDING_OPEN ? '\u20ac23.99' : '\u20ac29.99';
  // Owner accounts: always Premium, paid launch or not (Adrian, 2026-12-17).
  const PREMIUM_FREE = ['adrian.chanchev@gmail.com', 'dev@retest.example.com'];
  // Real Dukascopy gold is free for personal use only, so only the owner's own account may unlock it (app.js goldOK).
  const GOLD_OWNERS = ['adrian.chanchev@gmail.com'];
  const goldOK = () => !!(user && GOLD_OWNERS.includes((user.email || '').toLowerCase()));
  const comped = () => !!(user && PREMIUM_FREE.includes((user.email || '').toLowerCase()));
  const onSale = () => !!PREMIUM_URL && (PAID_LAUNCHED || !!(user && PREMIUM_TESTERS.includes((user.email || '').toLowerCase())));
  // The last known Premium status is kept on the device, so paying members keep Premium offline and while the app starts.
  const EKEY = 'retest.ent';
  let ent = null, entOff = null, wasComped = false;
  try { const c = JSON.parse(localStorage.getItem(EKEY) || 'null'); if (c && c.uid === localStorage.getItem('retest.sync.uid')) { ent = c.ent; wasComped = !!c.comp; } } catch (e) {}
  let H = null, fb = null, auth = null, db = null, user = null, status = 'Not signed in', timer = null, busy = false, ready = false;
  let authKnown = false;   // true once Firebase has said whether someone is signed in
  let leaving = false, redirP = Promise.resolve(), ovT = null;

  // Several logins on one device. Each saved login lives in its own Firebase app "slot", which keeps its own
  // sign-in session, so switching never asks for a password. Only one slot is active at a time.
  const AKEY = 'retest.accts', SLOT = 'retest.slot', SWKEY = 'retest.switching', MAXA = 5;
  const accts = () => { try { const a = JSON.parse(localStorage.getItem(AKEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const setAccts = (a) => localStorage.setItem(AKEY, JSON.stringify(a));
  const slot = () => localStorage.getItem(SLOT) || '[DEFAULT]';
  function remember(u) {
    const s = slot(), a = accts().filter((x) => x.uid !== u.uid && x.s !== s);
    a.unshift({ s, uid: u.uid, em: u.email || '', nm: u.displayName || '' });
    setAccts(a.slice(0, MAXA));
  }
  const forget = (s) => setAccts(accts().filter((x) => x.s !== s));
  const freeSlot = () => { const used = new Set(accts().map((x) => x.s).concat(slot())); if (!used.has('[DEFAULT]')) return '[DEFAULT]'; for (let i = 2; ; i++) if (!used.has('a' + i)) return 'a' + i; };

  // Full-screen loading screen while a sign-in finishes and the account's data comes down.
  const SKEY = 'retest.signing';   // set just before leaving for Google, so the app knows a sign-in is on its way back
  const signingBack = () => { const t = +(localStorage.getItem(SKEY) || 0); return t && Date.now() - t < 10 * 60 * 1000; };
  function overlay(on, text) {
    let o = document.querySelector('#loadov');
    clearTimeout(ovT);
    if (!on) { if (o) o.remove(); return; }
    if (!o) {
      o = document.createElement('div'); o.id = 'loadov';
      o.innerHTML = '<div class="lo-in"><img src="icon-192.png" alt="" class="lo-ico"><div class="lo-spin"></div><p id="lo_t"></p><button class="btn ghost" id="lo_skip" hidden>Skip</button></div>';
      document.body.appendChild(o);
      o.querySelector('#lo_skip').onclick = () => overlay(false);
    }
    o.querySelector('#lo_t').textContent = text;
    o.querySelector('#lo_skip').hidden = true;
    ovT = setTimeout(() => { const x = document.querySelector('#loadov'); if (!x) return; x.querySelector('#lo_t').textContent = 'Still loading. Your connection may be slow.'; x.querySelector('#lo_skip').hidden = false; }, 15000);
  }
  const swTo = localStorage.getItem(SWKEY);
  if (swTo !== null) { localStorage.removeItem(SWKEY); overlay(true, swTo ? 'Switching to ' + swTo + '\u2026' : 'One moment\u2026'); }
  else if (signingBack()) overlay(true, 'Signing you in\u2026');

  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('load ' + src)); document.head.appendChild(s); }); }
  async function boot() {
    try {
      await loadScript(BASE + 'firebase-app-compat.js');
      await Promise.all([loadScript(BASE + 'firebase-auth-compat.js'), loadScript(BASE + 'firebase-firestore-compat.js')]);
      fb = window.firebase; const app = fb.initializeApp(CFG, slot()); auth = app.auth(); db = app.firestore(); ready = true;
      // Finish a Google sign-in that used a redirect (iPhone home-screen app). Errors show in the account card.
      redirP = auth.getRedirectResult().catch((e) => { status = errMsg(e); refresh(); });
      auth.onAuthStateChanged(async (u) => {
        authKnown = true;
        user = u; status = u ? 'Signed in as ' + (u.email || u.displayName) : 'Not signed in'; watchPremium(); refresh();
        if (u && H.authChanged) H.authChanged();
        if (u) {
          remember(u);
          if (!hasPlanLocal() || signingBack()) overlay(true, 'Loading your account\u2026');
          await firstSync();
          localStorage.removeItem(SKEY);
          if (!leaving) overlay(false);
        } else {
          await redirP;
          if (!user) { forget(slot()); localStorage.removeItem(SKEY); overlay(false); H.refresh && H.refresh(); }
        }
      });
    } catch (e) { status = 'Sync unavailable (offline?)'; refresh(); localStorage.removeItem(SKEY); overlay(false); }
  }
  // Premium status lives in entitlements/{uid}. Only the Premium worker can write it; the app can only read it.
  function watchPremium() {
    if (entOff) { entOff(); entOff = null; } ent = null; wasComped = false;
    if (!user) { localStorage.removeItem(EKEY); return; }
    const uid = user.uid, keep = () => { try { localStorage.setItem(EKEY, JSON.stringify({ uid, ent, comp: comped() })); } catch (e) {} };
    try { const c = JSON.parse(localStorage.getItem(EKEY) || 'null'); if (c && c.uid === uid) ent = c.ent; } catch (e) {}
    entOff = db.collection('entitlements').doc(uid).onSnapshot((s) => {
      if (!s.exists && s.metadata && s.metadata.fromCache) return; // offline: keep what we knew
      ent = s.exists ? s.data() : null; keep(); refresh(); if (H.entKnown) H.entKnown();
    }, () => {});
  }
  // Free Premium from rank S. The worker checks the saved profile and keeps the end date, so it can't be set on the device.
  const rankSOn = () => !!(ent && ent.sUntil > Date.now());
  let sAsked = 0;
  async function claimS() {
    if (!user || rankSOn() || Date.now() - sAsked < 10 * 60 * 1000) return;
    sAsked = Date.now();
    try {
      await pushAll(false); // the worker reads the profile from the cloud
      const r = await fetch(PREMIUM_URL + '/rank-s', { method: 'POST', headers: { 'Authorization': 'Bearer ' + (await user.getIdToken()) } });
      if (!r.ok) console.warn('rank S check', r.status); // when it says yes, the new date arrives through watchPremium
    } catch (e) { console.warn('rank S check', e); }
  }
  const isPremium = () => !!(ent && ent.premium && (!ent.until || ent.until > Date.now() - 3 * 864e5));
  async function premiumCall(path, body) {
    const tok = await user.getIdToken();
    const r = await fetch(PREMIUM_URL.replace(/\/+$/, '') + path, { method: 'POST', headers: { 'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.url) throw new Error(d.error || ('Error ' + r.status));
    location.href = d.url;
  }
  // Premium page (Adrian 2026-12-20): hero, perks, then big plan cards, each with its own punchline. Yearly is preselected.
  // live=false shows the same cards as a preview while Premium is "Free now" (not tappable).
  const PLANS = () => FOUNDING_OPEN
    ? [{ id: 'yearly', name: 'Yearly', price: PRICE_Y, per: '/ year', tag: 'Best value', line: 'Founding price \u00b7 under \u20ac2 a month' },
       { id: 'monthly', name: 'Monthly', price: PRICE_M, per: '/ month', tag: 'Founding price', line: 'Kept while you stay subscribed' }]
    : [{ id: 'yearly', name: 'Yearly', price: PRICE_Y, per: '/ year', tag: 'Save 37%', line: 'About \u20ac2.50 a month' },
       { id: 'monthly', name: 'Monthly', price: PRICE_M, per: '/ month', tag: '', line: 'Cancel anytime' }];
  let planSel = 'yearly';
  const planCards = (live) => '<div class="plans' + (live ? '' : ' preview') + '">' + PLANS().map((p) =>
    '<button class="plan' + (live && p.id === planSel ? ' on' : '') + '" data-plan="' + p.id + '"' + (live ? '' : ' disabled') + '>' +
    '<span class="pl_top"><span class="pl_nm">' + p.name + '</span>' + (p.tag ? '<span class="pl_tag">' + p.tag + '</span>' : '') + '</span>' +
    '<span class="pl_pr"><b>' + p.price + '</b><em>' + p.per + '</em></span>' +
    '<span class="pl_ln">' + p.line + '</span>' + (live ? '<span class="pl_rd"></span>' : '') + '</button>').join('') + '</div>';
  const HERO = (badge, sub) => '<div class="phero"><div class="pcrown"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5Z" fill="currentColor"/></svg></div><b>Retest Premium</b>' + (badge ? '<span class="pbadge">' + badge + '</span>' : '') + '<p class="sm">' + sub + '</p></div>';
  // Founding members: the locked price for the first 100, and where the money goes.
  const FOUND = '<div class="found"><b>Founding members</b><p class="sm">The first 100 subscribers keep their founding price for as long as they stay subscribed, even when switching from monthly to yearly. After that, Premium costs ' + PRICE_REG + ' a month or \u20ac29.99 a year.</p><p class="muted sm">Premium income pays for a real market data licence, so every early member helps bring it to the app.</p></div>';
  function premiumHtml() {
    if (!PREMIUM_URL) return '';
    const perks = H && H.perks ? H.perks() : '';
    // While Premium is not on sale yet, everyone gets the Premium features free (early access).
    if (!onSale()) return '<div class="card prem">' + HERO(freeTxt(), (freeDated() ? 'All Premium features are free until the end of Saturday 9 January 2027.' : 'All Premium features are free right now.') + ' You are never charged unless you choose to subscribe.') + perks +
      '<div class="plh">' + (freeDated() ? 'Prices from 10 January' : 'Prices when paid Premium starts') + '</div>' + planCards(false) + (FOUNDING_OPEN ? FOUND : '') + '</div>';
    if (!user) return '<div class="card prem">' + HERO('', 'Go further with your practice.') + perks + '<p class="muted sm">Sign in first, then you can upgrade.</p></div>';
    if (isPremium()) return '<div class="card prem">' + HERO('Active', (ent.cancelAtEnd ? 'Cancelled, Premium stays on until ' : 'Renews ') + new Date(ent.until).toLocaleDateString() + '.') + perks + '<p class="sm" id="pr_st"></p><button class="btn ghost big" id="pr_manage">Manage subscription</button></div>';
    return '<div class="card prem">' + (rankSOn() ? HERO('Free with rank S', 'Yours until ' + new Date(ent.sUntil).toLocaleDateString() + ', and longer if you keep S active. No need to subscribe.') : HERO('', 'Go further with your practice.')) + perks + '<div class="plh">Choose your plan</div>' + planCards(true) +
      '<button class="btn big pgo" id="pr_go">Continue</button><p class="sm" id="pr_st"></p><p class="muted sm pfine">Prices include VAT. Cancel anytime. Cloud sync stays free.</p>' + (FOUNDING_OPEN ? FOUND : '') + '</div>';
  }
  function bindPremium($) {
    const say = (t) => { const e = $('#pr_st'); if (e) e.textContent = t; };
    const go = (path, body) => async () => { say('Opening secure checkout\u2026'); try { await premiumCall(path, body); } catch (e) { console.warn('checkout', e); say('Checkout could not open. Please try again in a minute.'); } };
    document.querySelectorAll('.plans:not(.preview) .plan').forEach((b) => { b.onclick = () => { planSel = b.dataset.plan; document.querySelectorAll('.plans .plan').forEach((x) => x.classList.toggle('on', x === b)); }; });
    const gb = $('#pr_go'), mg = $('#pr_manage');
    if (gb) gb.onclick = () => go('/checkout', { plan: planSel })();
    if (mg) mg.onclick = go('/portal');
  }
  function refresh() { const e = document.querySelector('#sy_st'); if (e) e.textContent = status; if (H && H.refresh) H.refresh(); }
  const hasPlanLocal = () => { const P = H.getP(); return !!(P && P.plan); };
  const getM = () => +(localStorage.getItem(MKEY) || 0);
  const docRef = () => db.collection('users').doc(user.uid);
  const imgCol = () => docRef().collection('imgs');

  async function pushAll(withImgs) {
    if (!user || busy) return; busy = true; status = 'Syncing\u2026'; refresh();
    try {
      const P = H.getP(); if (!P || !P.plan) { status = 'Signed in, nothing to upload yet'; busy = false; refresh(); return; }
      const m = P._m || Date.now();
      const body = JSON.stringify(P);
      if (body.length > 900000) throw new Error('Profile too large for cloud (' + Math.round(body.length / 1024) + ' KB)');
      await docRef().set({ profile: body, m, v: 1, saved: Date.now() });
      if (withImgs) {
        const imgs = H.getImgs(), old = await imgCol().get(), b = db.batch();
        imgs.forEach((d, i) => b.set(imgCol().doc(String(i).padStart(4, '0')), { d }));
        old.forEach((x) => { if (+x.id >= imgs.length) b.delete(x.ref); });
        await b.commit();
      }
      localStorage.setItem(MKEY, String(m));
      status = 'Synced ' + new Date().toLocaleTimeString();
    } catch (e) { status = 'Sync error: ' + (e.message || e.code); }
    busy = false; refresh();
  }
  // Full reset: swap the cloud copy for an empty profile and remove its pictures, in one step. Returns an error text, or null when done.
  // The document stays (instead of being deleted) so other devices load the empty profile rather than uploading their old one.
  async function resetCloud(p) {
    clearTimeout(timer); timer = null;
    for (let i = 0; busy && i < 50; i++) await new Promise((r) => setTimeout(r, 200));
    if (busy || !user) return 'still syncing, try again in a moment.';
    busy = true;
    try {
      await docRef().get({ source: 'server' }); // fails when offline; a write would silently wait instead
      const old = await imgCol().get({ source: 'server' }), b = db.batch();
      b.set(docRef(), { profile: JSON.stringify(p), m: p._m, v: 1, saved: Date.now() });
      old.forEach((x) => b.delete(x.ref));
      await b.commit();
      localStorage.setItem(MKEY, String(p._m));
      return null; // busy stays on, so nothing old is uploaded before the app reloads
    } catch (e) { busy = false; return e.code === 'unavailable' ? 'no connection.' : (e.message || e.code); }
  }
  // snap / imgsP let firstSync reuse what it already fetched instead of asking the server twice.
  async function pullApply(snap, imgsP) {
    snap = snap || await docRef().get(); if (!snap.exists) return false;
    const d = snap.data(), q = (imgsP && await imgsP) || await imgCol().get();
    leaving = true;
    H.applyRemote(JSON.parse(d.profile), q.docs.map((x) => x.data().d), d.m);
    return true;
  }
  // The account was fully reset on another device after this one last loaded it: take the reset, or the old progress would come back.
  const resetElsewhere = (snap, P) => { try { return (JSON.parse(snap.data().profile).resetAt || 0) > ((P && P.resetAt) || 0); } catch (e) { return false; } };
  async function firstSync() {
    if (!user) return;
    try {
      const prev = localStorage.getItem(UKEY);
      // On a fresh device, fetch the pictures at the same time as the profile: they will be needed straight away.
      const imgsP = hasPlanLocal() ? null : imgCol().get().catch(() => null);
      const snap = await docRef().get(), P = H.getP(), same = prev === user.uid;
      if (prev && !same) { if (snap.exists) await pullApply(snap, imgsP); else { leaving = true; H.wipe(); } localStorage.setItem(UKEY, user.uid); return; }  // device holds another account's data
      localStorage.setItem(UKEY, user.uid);
      if (!snap.exists) { if (hasPlanLocal()) await pushAll(true); else { status = 'Signed in. This account has no saved plan yet.'; refresh(); if (H.fresh) H.fresh(); } return; }
      const rm = snap.data().m || 0, lm = P ? (P._m || 0) : 0, hasLocal = P && P.plan;
      if (!hasLocal) { await pullApply(snap, imgsP); return; }
      if (same && resetElsewhere(snap, P)) { await pullApply(snap); return; }
      if (same) {
        if (rm > getM() && lm <= getM()) { await pullApply(snap); return; }     // other device changed, we didn't
        if (lm > getM() && rm <= getM()) { await pushAll(true); return; }   // we changed, other didn't
        if (rm === lm) { status = 'Synced'; refresh(); return; }
      }
      // conflict, or first time this device meets this account
      overlay(false);
      H.ask('<h3>Which data do you keep?</h3><p class="muted sm">This device and your cloud account both have data.</p><p class="sm">Cloud: saved ' + new Date(snap.data().saved || rm).toLocaleString() + '<br>This device: last change ' + (lm ? new Date(lm).toLocaleString() : 'unknown') + '</p><div class="tbtns"><button class="ghost2" id="sy_dev">Use this device</button><button class="close" id="sy_cl">Use cloud</button></div>',
        () => pushAll(true), () => pullApply());
    } catch (e) { status = 'Sync error: ' + (e.message || e.code); refresh(); }
  }
  // Save this login's data to the cloud, then reload into another slot. The next login's data comes down on start.
  async function leaveTo(s, label) {
    if (user) {
      if (timer) { clearTimeout(timer); timer = null; }
      await pushAll(true);
      if (/error/i.test(status)) { notice('Not switched', 'Your latest changes could not be saved to the cloud (' + esc(status) + '). Check your connection and try again.'); return false; }
    }
    localStorage.setItem(SLOT, s);
    localStorage.setItem(SWKEY, label || '');
    leaving = true; H.wipe();
    return true;
  }
  const switchTo = (s) => { const a = accts().find((x) => x.s === s); if (!a || s === slot()) return; return leaveTo(s, a.nm || a.em); };
  const addAccount = () => leaveTo(freeSlot(), '');
  async function forgetAcct(s) {
    forget(s);
    try { if (s !== slot() && fb) { const ap = fb.apps.find((x) => x.name === s) || fb.initializeApp(CFG, s); await ap.auth().signOut(); } } catch (e) {}
    refresh();
  }
  function switchHtml(onWelcome) {
    const cur = slot(), others = accts().filter((x) => x.s !== cur);
    if (onWelcome && !others.length) return '';
    const row = (x) => '<div class="swrow"><button class="swgo" data-sw="' + esc(x.s) + '"><span class="swav">' + esc((x.nm || x.em || '?').trim().charAt(0).toUpperCase()) + '</span><span class="swtx"><b>' + esc(x.nm || x.em.split('@')[0]) + '</b><i>' + esc(x.em) + '</i></span></button><button class="ib swx" data-swx="' + esc(x.s) + '" title="Remove from this device" aria-label="Remove from this device"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>';
    if (onWelcome) return '<div class="swlist wel"><p class="muted sm">Your accounts on this device</p>' + others.map(row).join('') + '</div>';
    return '<div class="card"><b>Switch account</b><p class="muted sm">Jump between your accounts without signing in again.</p><div class="swlist">' + others.map(row).join('') + '</div>' +
      (accts().length < MAXA ? '<button class="btn ghost" id="sw_add">+ Add another account</button>' : '<p class="muted sm">Up to ' + MAXA + ' accounts per device.</p>') + '</div>';
  }
  // In-app feedback goes to the Premium worker, which turns it into a ClickUp task. Signed-in users send their
  // login token so the worker can note who wrote it (and their email, only if they allow a reply).
  async function sendFeedback(d) {
    const headers = { 'Content-Type': 'application/json' };
    try { if (user) headers.Authorization = 'Bearer ' + (await user.getIdToken()); } catch (e) {}
    const r = await fetch(PREMIUM_URL + '/feedback', { method: 'POST', headers, body: JSON.stringify(d) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || 'Could not send right now');
    return true;
  }
  function bindSwitch(root) {
    const q = (sel) => (root || document).querySelectorAll(sel);
    q('[data-sw]').forEach((b) => (b.onclick = () => switchTo(b.dataset.sw)));
    q('[data-swx]').forEach((b) => (b.onclick = () => forgetAcct(b.dataset.swx)));
    const ad = document.querySelector('#sw_add'); if (ad) ad.onclick = () => addAccount();
  }
  function changed(imgs) {
    if (!user) return; clearTimeout(timer);
    timer = setTimeout(() => pushAll(!!imgs), imgs ? 800 : 4000);
    if (imgs) window.__rtImgs = true;
  }
  async function checkRemote() {
    if (!user || busy) return;
    try {
      const snap = await docRef().get(); if (!snap.exists) return;
      const rm = snap.data().m || 0, P = H.getP();
      if (P && resetElsewhere(snap, P)) { await pullApply(snap); return; }
      if (rm > getM() && (!P || (P._m || 0) <= getM())) H.ask('<h3>Newer data found</h3><p class="muted sm">Another device saved changes. Load them now?</p><div class="tbtns"><button class="ghost2" id="sy_dev">Not now</button><button class="close" id="sy_cl">Load</button></div>', () => {}, () => pullApply());
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { if (timer) { clearTimeout(timer); timer = null; pushAll(!!window.__rtImgs); } }
    else checkRemote();
  });

  // Permanently delete the signed-in account: cloud data first, then the Firebase Auth user.
  // Required by the App Store and Google Play for apps with accounts.
  const esc = (t) => String(t || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const who = () => user ? (user.email || user.displayName || 'this account') : '';
  const notice = (title, text) => H.ask('<h3>' + title + '</h3><p class="sm">' + text + '</p><div class="tbtns"><button class="ghost2" id="sy_dev" style="display:none"></button><button class="close" id="sy_cl">OK</button></div>', () => {}, () => {});
  const usesPassword = () => !!(user && user.providerData.some((p) => p.providerId === 'password'));
  // Permanently delete the signed-in account: confirm identity, delete cloud data, delete the login, then clear this device.
  async function deleteAccount(pw) {
    if (!user) return;
    const gone = who();
    busy = true; clearTimeout(timer); timer = null; status = 'Deleting account\u2026'; refresh();
    try {
      if (usesPassword()) {
        if (!pw) throw { code: 'retest/no-password' };
        await user.reauthenticateWithCredential(fb.auth.EmailAuthProvider.credential(user.email, pw));
      } else {
        await user.reauthenticateWithPopup(new fb.auth.GoogleAuthProvider());
      }
      const docs = (await imgCol().get()).docs;
      for (let i = 0; i < docs.length; i += 400) { const b = db.batch(); docs.slice(i, i + 400).forEach((d) => b.delete(d.ref)); await b.commit(); }
      await docRef().delete();
      await user.delete();
      forget(slot());
      busy = false;
      H.ask('<h3>Account deleted</h3><p class="sm">' + esc(gone) + ' and all its cloud data are gone. This device will now start fresh.</p><div class="tbtns"><button class="ghost2" id="sy_dev" style="display:none"></button><button class="close" id="sy_cl">OK</button></div>', () => H.wipe(), () => H.wipe());
      return;
    } catch (e) {
      const m = { 'retest/no-password': 'Type your password to confirm.', 'auth/wrong-password': 'Wrong password, nothing was deleted.', 'auth/invalid-credential': 'Wrong password, nothing was deleted.', 'auth/popup-closed-by-user': 'Google confirmation was cancelled, nothing was deleted.', 'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.' }[e.code] || ('Nothing was deleted: ' + (e.message || e.code));
      status = 'Signed in as ' + gone; busy = false; refresh();
      notice('Could not delete', esc(m));
    }
  }

  // iPhone/iPad home-screen apps can't use Google's pop-up window, so they go to Google and come back instead.
  const standalone = () => (window.navigator.standalone === true) || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // Browsers built into social apps (someone tapped an ad or a link there). Google refuses to sign anyone in inside them.
  const inApp = () => { const u = navigator.userAgent; return /Barcelona/.test(u) ? 'Threads' : /Instagram/.test(u) ? 'Instagram' : /FBAN|FBAV|FB_IAB/.test(u) ? 'Facebook' : /musical_ly|Bytedance|TikTok/i.test(u) ? 'TikTok' : ''; };
  const inAppMsg = () => 'Google sign-in doesn\u2019t work inside ' + inApp() + '. Use your email here, or open retest.fly in ' + (isIOS() ? 'Safari' : 'Chrome') + ' to continue with Google.';
  const googleSignIn = () => { if (inApp()) throw new Error(inAppMsg()); const p = new fb.auth.GoogleAuthProvider(); if (isIOS() && standalone()) { localStorage.setItem(SKEY, String(Date.now())); return auth.signInWithRedirect(p); } return auth.signInWithPopup(p); };
  const errMsg = (e) => ({ 'auth/invalid-credential': 'Wrong email or password', 'auth/invalid-email': 'That email looks wrong', 'auth/weak-password': 'Password needs 6+ characters', 'auth/email-already-in-use': 'That email already has an account, use Sign in', 'auth/popup-closed-by-user': 'Sign-in cancelled', 'auth/unauthorized-domain': 'This site is not an authorized domain in Firebase', 'auth/operation-not-allowed': 'That sign-in method is not enabled in Firebase' }[e.code] || e.message || 'Failed');

  // Small API for the app's own Sign in / Create account screens.
  const need = () => { if (!ready) throw new Error(/unavailable/.test(status) ? 'No connection. Check your internet and try again.' : 'Still loading, try again in a moment.'); };
  const wrap = (fn) => async (...a) => { try { need(); await fn(...a); return null; } catch (e) { return errMsg(e); } };
  window.Sync = {
    signIn: wrap((em, pw) => auth.signInWithEmailAndPassword(em, pw)),
    signUp: wrap((em, pw) => auth.createUserWithEmailAndPassword(em, pw)),
    google: wrap(() => googleSignIn()),
    noGoogle: () => (inApp() ? inAppMsg() : ''),
    reset: wrap((em) => { if (!em) throw new Error('Type your email first'); return auth.sendPasswordResetEmail(em); }),
    offline: () => /unavailable/.test(status),
    signedIn: () => !!user,
    authKnown: () => authKnown,
    switchHtml, bindSwitch, switchTo, addAccount,
    attach(h) { H = h; boot(); },
    changed,
    resetCloud,
    // 'in' = signed in, 'out' = this device has no cloud copy, 'wait' = it has one, but sign-in has not loaded (offline)
    resetState: () => (user ? 'in' : authKnown || !localStorage.getItem(UKEY) ? 'out' : 'wait'),
    isPremium,
    goldOK,
    sendFeedback,
    pro: () => comped() || (!authKnown && wasComped) || !onSale() || isPremium() || rankSOn(),
    onSale,
    claimS,
    freeTxt,
    // One-time notice about the end of free Premium: only for people it changes something for.
    freeEnding: () => freeDated() && !onSale() && !comped(),
    cardHtml(welcome) {
      if (user) return (welcome ? '' : premiumHtml() + switchHtml(false)) + '<div class="card"><b>Account</b><p style="margin:6px 0">Signed in as <b style="color:#e6edf3">' + esc(who()) + '</b></p><p class="muted sm">Your plan, journal, accounts, notes, settings and pictures follow you to any device you sign in on.</p><p class="sm" id="sy_st">' + status + '</p><div class="acbtns"><button class="btn ghost" id="sy_now">Upload this device</button><button class="btn ghost" id="sy_pull">Load from cloud</button><button class="btn" id="sy_out">Sign out</button></div><div class="acdanger"><button class="btn ghost" id="sy_del">Delete account</button></div>' + LEGAL + '</div>';
      return (welcome ? '' : premiumHtml()) + '<div class="card"><b>' + (welcome ? 'Already have an account?' : 'Account') + '</b><p class="muted sm">' + (welcome ? 'Sign in and your plan, journal and settings load straight in. No setup needed.' : 'Sign in to keep your data in the cloud and use it on other devices. ') + (ready || /unavailable/.test(status) ? '' : ' Loading\u2026') + '</p><p class="sm" id="sy_st">' + status + '</p>' +
        '<input id="sy_em" type="email" placeholder="Email" autocomplete="email" style="width:100%;margin:4px 0"><input id="sy_pw" type="password" placeholder="Password" autocomplete="current-password" style="width:100%;margin:4px 0">' +
        '<button class="btn" id="sy_in">Sign in</button> <button class="btn ghost" id="sy_up">Create account</button> <button class="btn ghost" id="sy_g">Google</button> <button class="btn ghost" id="sy_rs">Forgot password</button>' + LEGAL + '</div>';
    },
    bind($) {
      bindPremium($); bindSwitch();
      const say = (t) => { const e = $('#sy_st'); if (e) e.textContent = t; };
      const go = (fn) => async () => { if (!ready) return say('Not loaded yet, check your connection'); try { await fn(); } catch (e) { say(errMsg(e)); } };
      if (user) { $('#sy_now').onclick = () => { pushAll(true); }; $('#sy_pull').onclick = async () => { try { status = 'Loading\u2026'; refresh(); if (!(await pullApply())) { status = 'Nothing saved in the cloud yet'; refresh(); } } catch (e) { status = 'Load error: ' + (e.message || e.code); refresh(); } }; $('#sy_out').onclick = async () => { status = 'Saving and signing out\u2026'; refresh(); try { if (timer) { clearTimeout(timer); timer = null; } await pushAll(true); } catch (e) {} if (/error/i.test(status)) { notice('Not signed out', 'Your latest changes could not be saved to the cloud (' + esc(status) + '). Check your connection and try again.'); return; } await auth.signOut(); forget(slot()); H.wipe(); };
        $('#sy_del').onclick = () => {
          let pw = '';
          H.ask('<h3>Delete this account?</h3><p class="sm">You are signed in as <b>' + esc(who()) + '</b>.</p><p class="sm">Only this account is deleted, with everything it saved in the cloud: plan, journal, accounts, notes, settings and pictures. Any other Retest account you have is not touched. This cannot be undone.</p>' + (isPremium() ? '<p class="sm" style="color:#d29922">You have Retest Premium. Cancel it first with Manage subscription, or it will keep charging.</p>' : '') + '' +
            (usesPassword() ? '<input id="sy_dpw" type="password" placeholder="Your password, to confirm" autocomplete="current-password" style="width:100%;margin:6px 0">' : '<p class="muted sm">You will be asked to confirm with Google.</p>') +
            '<div class="tbtns"><button class="ghost2" id="sy_dev">Cancel</button><button class="close" id="sy_cl" style="background:#da3633">Delete forever</button></div>', () => {}, () => deleteAccount(pw));
          const f = document.querySelector('#sy_dpw'), b = document.querySelector('#sy_cl'), go2 = b.onclick;
          b.onclick = () => { pw = f ? f.value : ''; go2(); };
          if (f) f.focus();
        };
        return; }
      const cr = () => [$('#sy_em').value.trim(), $('#sy_pw').value];
      $('#sy_in').onclick = go(() => auth.signInWithEmailAndPassword(...cr()));
      $('#sy_up').onclick = go(() => auth.createUserWithEmailAndPassword(...cr()));
      $('#sy_g').onclick = go(() => { say('Opening Google\u2026'); return googleSignIn(); });
      $('#sy_rs').onclick = go(async () => { const e = $('#sy_em').value.trim(); if (!e) return say('Type your email first'); await auth.sendPasswordResetEmail(e); say('Reset email sent'); });
    }
  };
})();
