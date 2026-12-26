/* Party Play: friends trade the same chart at the same time, joined with a party code (Adrian 2026-12-26).
 * Everyone plays on their own device, at their own pace and on their own account. Friends see each other's chart time,
 * result in % and number of trades, never entries, stops or account size. Parties always use the built-in practice market,
 * because it is the one chart that is identical on every device (imported data never leaves the owner's device).
 * Storage: Firestore parties/{code} + parties/{code}/members/{uid}, reached through Sync.party (sync.js). */
(function () {
  'use strict';
  const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LEN = 6, MAX = 8; // no 0/O, 1/I/L: codes get read out loud on a call
  const JOIN_H = 12;      // a code works this many hours
  const BEAT = 20000;     // chart time alone is sent at most this often (free Firestore plan); trades are sent at once
  const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(LEN)), (v) => ABC[v % ABC.length]).join('');
  const cleanCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LEN);

  window.PartyPlay = function (H) {
    const { $, esc, modal, closeModal, toast, E } = H;
    const api = () => window.Sync && window.Sync.party;
    let W = null;            // the party being watched: { c, party, mem, off }
    let sent = null, sentAt = 0, tmr = null;
    let lobbyUp = false, launching = false;

    const P = () => H.getP(), S = () => H.getS();
    const myName = () => (P().set.ptName || (P().profile && P().profile.nick) || '').slice(0, 24);
    const pct = (p) => (p > 0 ? '+' : '') + (p / 100).toFixed(2) + '%';
    const cls = (p) => (p > 0 ? 'up' : p < 0 ? 'dn' : '');
    const gap = (m) => { m = Math.abs(Math.round(m)); const d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), x = m % 60; return d ? d + 'd ' + h + 'h' : h ? h + 'h' + (x ? ' ' + x + 'm' : '') : x + 'm'; };
    const hhmm = (t) => String(Math.floor(t % 1440 / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
    const dayText = (t) => H.fmtDay(Math.floor(t / 1440)) + ', ' + H.sessName(t) + ' ' + hhmm(t) + ' UTC';
    const errText = (e) => e && e.user ? e.message : e && e.code === 'permission-denied' ? 'Party play is not available right now. Try again later.' : 'No connection. Check your internet and try again.';
    const fail = (m) => Object.assign(new Error(m), { user: true });

    // ---------- watching ----------
    function watch(c) {
      if (W && W.c === c) return;
      unwatch();
      if (!api() || !api().uid()) return;
      const w = W = { c, party: null, mem: [], off: null };
      w.off = api().watch(c, (d) => { if (W === w) { const was = w.party; w.party = d; onParty(was); } }, (m) => { if (W === w) { w.mem = m; draw(); } });
    }
    function unwatch() { if (W && W.off) W.off(); W = null; clearTimeout(tmr); tmr = null; sent = null; sentAt = 0; }
    function onParty(was) {
      const s = S(), wait = P().party;
      if (s && s.party) { draw(); return; }
      if (!wait) return;
      if (!W.party) { // the host closed it before starting
        const up = lobbyUp; unwatch(); P().party = null; H.saveP(); lobbyUp = false;
        if (up) closeModal();
        toast('The party was closed'); H.data(false).then(H.refresh);
        return;
      }
      if (W.party.s === 'live' && lobbyUp) launch();
      else if (W.party.s === 'live' && (!was || was.s !== 'live')) { toast('Your party has started'); H.refresh(); }
      else draw();
    }

    // ---------- own state ----------
    function mine(over) {
      const s = S(); if (!s) return null;
      // The app hides a trade's result until it is reviewed, so friends do not see it before you do either.
      const hid = !!(s.pending && !s.pending.check), net = s.balance - s.startBal - (hid ? s.pending.pnl || 0 : 0);
      const p = (s.startBal ? Math.round(net / s.startBal * 10000) : 0) || 0; // "|| 0" also turns -0 into 0, which Firestore would store as a decimal
      return { n: myName() || 'Trader', t: E.t(s.cur), p: Math.max(-1e7, Math.min(1e7, p)), k: Math.max(0, s.trades - (s.open || hid ? 1 : 0)), o: hid ? 2 : s.open ? 1 : 0, s: over || 'play' };
    }
    function touch() {
      const s = S(); if (!s || !s.party || !W || W.c !== s.party.c) return;
      const m = mine(), big = !sent || sent.p !== m.p || sent.k !== m.k || sent.o !== m.o || sent.s !== m.s;
      drawBar();
      if (!big && (sent.t === m.t || W.mem.length < 2)) return;
      const wait = big ? 800 : Math.max(800, BEAT - (Date.now() - sentAt));
      if (tmr && !big) return;
      clearTimeout(tmr); tmr = setTimeout(push, wait);
    }
    function push() {
      tmr = null; const s = S(); if (!s || !s.party || !W) return;
      sent = mine(); sentAt = Date.now();
      api().set(W.c, sent).catch((e) => console.warn('party', e.code || e));
    }

    // ---------- start and join ----------
    function open() {
      if (H.busy()) return;
      if (!api() || !window.Sync.signedIn()) {
        modal('<h3>Party play</h3><p>You need a free account, so your friends can find you.</p><button class="btn big" id="pt_up">Create account</button><button class="btn ghost big" id="pt_in">Sign in</button><button class="btn ghost big" id="pt_x">Cancel</button>');
        H.tapOut(); $('#pt_x').onclick = closeModal;
        $('#pt_up').onclick = () => { closeModal(); H.auth(true); }; $('#pt_in').onclick = () => { closeModal(); H.auth(false); };
        return;
      }
      if (P().party) { lobby(); return; }
      if (!H.acctOk()) return;
      modal('<h3>Party play</h3><p class="muted sm">Trade the same chart as your friends. Everyone plays on their own screen while you talk on Discord.</p>' +
        '<label>Your name in the party</label><input id="pt_n" maxlength="24" autocomplete="off" value="' + esc(myName()) + '">' +
        '<label>Got a code from a friend?</label><div class="ptjoin"><input id="pt_c" placeholder="Party code" maxlength="12" autocapitalize="characters" autocomplete="off" spellcheck="false"><button class="btn" id="pt_j">Join</button></div>' +
        '<p class="sm" id="pt_st"></p><button class="btn big" id="pt_new">Start a party</button><button class="btn ghost big" id="pt_x">Cancel</button>');
      $('#pt_x').onclick = closeModal;
      $('#pt_c').onkeydown = (e) => { if (e.key === 'Enter') $('#pt_j').click(); };
      const name = () => { const n = $('#pt_n').value.trim(); if (!n) { say('Type your name first'); return false; } P().set.ptName = n; H.saveP(); return true; };
      $('#pt_j').onclick = () => { const c = cleanCode($('#pt_c').value); if (!name()) return; if (c.length < LEN) { say('The code has ' + LEN + ' letters and numbers'); return; } run(() => join(c)); };
      $('#pt_new').onclick = async () => { if (!name()) return; await H.data(true); pick(); };
    }
    const say = (t) => { const e = $('#pt_st'); if (e) e.textContent = t || ''; };
    async function run(fn) {
      const bs = [...document.querySelectorAll('#modal .btn')]; bs.forEach((b) => (b.disabled = true)); say('One moment\u2026');
      try { await Promise.race([fn(), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 15000))]); } catch (e) { say(errText(e)); bs.forEach((b) => (b.disabled = false)); }
    }
    // Host picks the day (or a random one), then the code is made.
    function pick() {
      const days = H.days(), ok = (d, i) => H.startIdx(d, H.SESSIONS[i][1]) >= 0;
      let day = days[days.length - 1], ses = ok(day, 1) ? 1 : 0;
      modal('<h3>Start a party</h3><p class="muted sm">Pick what you will all trade. Parties use the practice market, so everyone gets the same chart.</p>' +
        '<button class="btn big" id="pt_r">Random day</button>' +
        '<label>Or choose the day</label><select id="pt_d">' + days.slice().reverse().map((d) => '<option value="' + d + '">' + H.fmtDay(d) + '</option>').join('') + '</select>' +
        '<label>Session (UTC)</label><div class="chips" id="pt_s"></div><p class="sm" id="pt_st"></p>' +
        '<button class="btn ghost big" id="pt_g">Use this day</button><button class="btn ghost big" id="pt_x">Cancel</button>');
      const chips = () => {
        if (!ok(day, ses)) ses = H.SESSIONS.findIndex((_, i) => ok(day, i));
        $('#pt_s').innerHTML = H.SESSIONS.map((s, i) => '<span class="chip ' + (i === ses ? 'on' : '') + (ok(day, i) ? '' : ' dis') + '" data-i="' + i + '">' + s[0] + ' ' + String(s[1]).padStart(2, '0') + ':00</span>').join('');
        document.querySelectorAll('#pt_s .chip').forEach((el) => (el.onclick = () => { if (!el.classList.contains('dis')) { ses = +el.dataset.i; chips(); } }));
      };
      chips();
      $('#pt_d').onchange = () => { day = +$('#pt_d').value; chips(); };
      $('#pt_x').onclick = () => { closeModal(); H.data(false).then(H.refresh); };
      $('#pt_g').onclick = () => run(() => create(H.startIdx(day, H.SESSIONS[ses][1])));
      $('#pt_r').onclick = () => { const o = []; days.forEach((d) => H.SESSIONS.forEach((s, i) => { if (ok(d, i)) o.push(H.startIdx(d, s[1])); })); run(() => create(o[Math.floor(Math.random() * o.length)])); };
    }
    const hello = (t) => ({ n: myName(), t, p: 0, k: 0, o: 0, s: 'lobby' });
    // Parties this account made or joined, so their cloud records can be deleted later (tidy(), and account deletion in sync.js).
    function note(c, h) { const L = (P().parties || []).filter((x) => x.c !== c); L.push({ c, h: !!h, at: Date.now() }); P().parties = L; }
    async function create(idx) {
      const t = E.t(idx); let c = null;
      for (let i = 0; i < 3 && !c; i++) {
        const k = newCode();
        try { if (!(await api().get(k))) { await api().create(k, { n: myName(), dv: H.dv(), t }); c = k; } } catch (e) { if (i === 2 || e.code !== 'permission-denied') throw e; }
      }
      if (!c) throw fail('Could not make a code. Try again.');
      note(c, true); P().party = { c, h: true }; H.saveP();
      await api().set(c, hello(t));
      lobby();
    }
    async function join(c) {
      const d = await api().get(c);
      if (!d || Date.now() - d.at > JOIN_H * 36e5) throw fail('No open party with that code. Check it with your friend.');
      if (d.dv !== H.partyDv) throw fail('You and your friend have different versions of Retest. Both reload the app, then try again.');
      const m = await api().members(c), me = api().uid();
      if (m.length >= MAX && !m.some((x) => x.id === me)) throw fail('This party is full (' + MAX + ' people).');
      note(c, d.h === me); P().party = { c, h: d.h === me }; H.saveP();
      await api().set(c, hello(d.t));
      lobby();
    }

    // ---------- lobby ----------
    function lobby() {
      const w = P().party; if (!w) return;
      watch(w.c); lobbyUp = true;
      modal('<h3>Your party</h3><p class="muted sm">Friends open Retest, tap Party play and type this code.</p><div class="ptcode" id="pt_code">' + w.c + '</div>' +
        '<button class="btn ghost big" id="pt_copy">Copy code</button><p class="sm" id="pt_day"></p><div id="pt_list" class="ptlist"></div><p class="sm" id="pt_st"></p>' +
        (w.h ? '<button class="btn big" id="pt_go">Start for everyone</button>' : '') +
        '<button class="btn ghost big" id="pt_x">' + (w.h ? 'Close party' : 'Leave party') + '</button>');
      $('#pt_copy').onclick = () => copy(w.c);
      $('#modal').onclick = (e) => { if (e.target.id === 'modal') { lobbyUp = false; closeModal(); H.refresh(); } };
      if (w.h) $('#pt_go').onclick = () => run(async () => { if (!H.acctOk()) { say(''); $('#pt_go').disabled = false; return; } await api().start(w.c); await launch(); });
      $('#pt_x').onclick = () => { leave(); closeModal(); };
      if (W && W.party && W.party.s === 'live') launch(); else draw();
    }
    const copy = async (c) => { try { await navigator.clipboard.writeText(c); toast('Code copied'); } catch (e) { toast('Party code: ' + c); } };
    function leave() {
      const w = P().party; lobbyUp = false; unwatch(); if (!w) return;
      P().party = null; P().parties = (P().parties || []).filter((x) => x.c !== w.c); H.saveP();
      api().remove(w.c, w.h).catch(() => {});
      H.data(false).then(H.refresh);
    }
    async function launch() {
      const w = P().party; if (!w || launching) return;
      launching = true;
      try {
        const d = (W && W.party) || await api().get(w.c); if (!d) { say('The party was closed'); return; }
        if (!H.acctOk()) return;
        await H.data(true);
        const i = E.find(d.t);
        if (i < 0 || E.t(i) !== d.t) { toast('This chart could not be loaded. Reload the app and try again.'); return; }
        lobbyUp = false; P().party = null; sent = null;
        H.begin(i, { c: w.c, h: w.h });
      } catch (e) { say(errText(e)); } finally { launching = false; }
    }

    // ---------- during the session ----------
    function people() {
      const me = api() && api().uid(), s = S();
      return ((W && W.mem) || []).map((m) => { const x = Object.assign({ me: m.id === me }, m); if (x.me && s && s.party) Object.assign(x, mine()); return x; })
        .sort((a, b) => (b.me - a.me) || String(a.n).localeCompare(String(b.n)));
    }
    // One line under the top bar: who is here, how they are doing and where on the chart they are.
    function mount() {
      const s = S(), top = $('#rptop'); if (!s || !s.party || !top) return;
      const el = document.createElement('div'); el.id = 'ptbar'; el.innerHTML = '<button id="pt_open" aria-label="Party">Party</button><div class="chips" id="pt_chips"></div>';
      top.after(el); el.onclick = () => { H.pause(); sheet(); };
      watch(s.party.c); drawBar(); touch();
    }
    function where(m) { const s = S(), d = m.t - E.t(s.cur); return d === 0 ? hhmm(m.t) : gap(d) + (d > 0 ? ' ahead' : ' behind'); }
    function drawBar() {
      const el = $('#pt_chips'), s = S(); if (!el || !s) return;
      const L = people().filter((m) => !m.me);
      const html = L.length ? L.map((m) => '<span class="chip"><b>' + esc(m.n) + '</b> ' + (m.s === 'lobby' ? 'joining' : '<em class="' + cls(m.p) + '">' + pct(m.p) + '</em> ' + (m.s === 'done' ? 'finished' : m.o === 1 ? 'in a trade' : where(m))) + '</span>').join('') : '<span class="ptnone">' + (W && W.mem.length ? 'Code ' + s.party.c + '. Waiting for friends.' : 'Connecting\u2026') + '</span>';
      if (el._h !== html) { el._h = html; const x = el.scrollLeft; el.innerHTML = html; el.scrollLeft = x; }
    }
    function rows(L, live) {
      const s = S();
      return L.map((m) => '<div class="ptrow"><div><b>' + esc(m.n) + (m.me ? ' (you)' : '') + '</b><i>' + (m.s === 'lobby' ? 'In the lobby' : [m.s === 'done' ? 'Finished' : m.o === 1 ? 'In a trade' : m.o === 2 ? 'Reviewing a trade' : '', m.k + (m.k === 1 ? ' trade' : ' trades'), live && !m.me && m.s === 'play' ? (m.t === E.t(s.cur) ? 'same time as you' : where(m) + (m.t > E.t(s.cur) ? '' : ' you')) : ''].filter(Boolean).join(' &middot; ')) + '</i></div>' +
        (m.s === 'lobby' ? '' : '<b class="' + cls(m.p) + '">' + pct(m.p) + '</b>') + (live && !m.me && m.s === 'play' && m.t > E.t(s.cur) ? '<button class="btn ghost" data-cu="' + esc(m.id) + '">Catch up</button>' : '') + '</div>').join('');
    }
    function sheet() {
      const s = S(); if (!s || !s.party) return;
      modal('<h3>Party</h3><div class="ptlist" id="pt_live"></div><p class="muted sm">Friends see your result in % and your chart time. They never see your entries, stops or balance.</p><button class="btn ghost big" id="pt_copy">Copy code ' + s.party.c + '</button><button class="btn big" id="pt_x">Back to the chart</button>');
      H.tapOut(); $('#pt_x').onclick = closeModal; $('#pt_copy').onclick = () => copy(s.party.c);
      draw();
    }
    function catchUp(id) {
      const s = S(), m = W && W.mem.find((x) => x.id === id); if (!s || !m) return;
      if (s.open || s.pending) { toast('Close your trade first'); return; }
      const i = E.find(m.t); if (i > s.cur) { closeModal(); H.advance(i - s.cur); H.saveP(); }
    }
    function draw() {
      drawBar(); touch();
      const s = S();
      { const el = $('#pt_live'); if (el && s) { el.innerHTML = rows(people(), true) || '<p class="muted sm">Connecting\u2026</p>'; el.querySelectorAll('[data-cu]').forEach((b) => (b.onclick = () => catchUp(b.dataset.cu))); } }
      { const el = $('#pt_res'); if (el) el.innerHTML = rows(((W && W.mem) || []).map((m) => Object.assign({ me: m.id === api().uid() }, m)).filter((m) => m.s !== 'lobby').sort((a, b) => b.p - a.p), false); }
      const el = $('#pt_list'); if (!el || !lobbyUp || !W) return;
      el.innerHTML = people().map((m) => '<div class="ptrow"><div><b>' + esc(m.n) + (m.me ? ' (you)' : '') + '</b></div>' + (W.party && m.id === W.party.h ? '<i>Host</i>' : '') + '</div>').join('');
      if (W.party) { $('#pt_day').textContent = dayText(W.party.t); if (!P().party.h) say('Waiting for ' + W.party.n + ' to start'); }
    }
    // Called with the finished session, before it is cleared.
    function finish(s) {
      if (!s || !s.party || !api() || !api().uid()) return;
      watch(s.party.c); clearTimeout(tmr); tmr = null;
      const m = mine('done'); m.o = 0;
      api().set(s.party.c, m).catch(() => {});
    }
    // After it is cleared: put the user's own data back and show how everyone did.
    async function after() {
      await H.data(false);
      H.refresh();
      if (!W) return;
      if (W.mem.length < 2) { unwatch(); return; }
      modal('<h3>Party results</h3><div class="ptlist" id="pt_res"></div><p class="muted sm">Updates while your friends finish.</p><button class="btn big" id="pt_x">Done</button>');
      $('#pt_x').onclick = () => { closeModal(); unwatch(); };
      draw();
    }
    // Start screen: a party that has not started yet.
    function card() { const w = P().party; if (!w || S()) return ''; return '<div class="card sessc"><b>Your party</b><p class="sm">Code ' + w.c + '</p><button class="btn" id="s_ptopen">Open party</button></div>'; }
    function bind() { const b = $('#s_ptopen'); if (b) b.onclick = open; const p = $('#s_party'); if (p) p.onclick = open; if (P().party && !S()) watch(P().party.c); }
    // Sign-in finished (it loads after the app opens): pick the running party up again, and delete old party records.
    function signedIn() {
      const s = S() || P().session, w = P().party;
      if (s && s.party) { watch(s.party.c); touch(); } else if (w) watch(w.c);
      const old = (P().parties || []).filter((x) => Date.now() - x.at > 48 * 36e5 && !(s && s.party && s.party.c === x.c));
      if (w && old.some((x) => x.c === w.c)) { P().party = null; unwatch(); H.refresh(); }
      old.forEach((x) => api().remove(x.c, x.h).then(() => { P().parties = (P().parties || []).filter((y) => y.c !== x.c); H.saveP(); }).catch(() => {}));
    }
    return { open, card, bind, mount, touch, finish, after, signedIn, signedOut: unwatch };
  };
})();
