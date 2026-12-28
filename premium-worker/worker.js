/*
 * Retest Premium worker (Cloudflare Workers, free plan).
 * Paste this whole file into a Cloudflare Worker. What it does:
 *   POST /checkout  -> makes a Polar checkout for the signed-in Retest user and returns its link
 *   POST /portal    -> returns a link where a Premium user can manage or cancel their subscription
 *   POST /webhook   -> Polar calls this after a payment; it checks the signature and marks the user Premium in Firestore
 *   POST /rank-s    -> checks the player's saved profile and gives rank S players 30 days of free Premium
 *   POST /feedback  -> the in-app feedback form; it becomes a task in ClickUp ("7. User feedback" list)
 *
 * Settings it needs (Cloudflare: Worker > Settings > Variables and Secrets):
 *   POLAR_ACCESS_TOKEN     secret  Polar organization access token (scopes: checkouts:write, customer_sessions:write)
 *   POLAR_WEBHOOK_SECRET   secret  The secret Polar shows when you add the webhook endpoint
 *   FIREBASE_SERVICE_ACCOUNT secret The whole JSON key file of a Firebase service account
 *   POLAR_PRODUCT_MONTHLY  text    Product ID of "Retest Premium" (monthly)
 *   POLAR_PRODUCT_YEARLY   text    Product ID of "Retest Premium Yearly"
 *   POLAR_MODE             text    "sandbox" while testing, "live" for real payments
 *   CLICKUP_TOKEN          secret  ClickUp personal API token (Settings > Apps), used only to add feedback tasks
 *   CLICKUP_LIST           text    ID of the ClickUp list that receives feedback
 */
// Retest's home is https://retest.fly (since 2026-12-17). The old GitHub address stays allowed while people move over.
const APP_ORIGIN = 'https://retest.fly';
const APP_ORIGINS = [APP_ORIGIN, 'https://www.retest.fly', 'https://adrianchanchev-del.github.io'];
const APP_URL = APP_ORIGIN + '/';
const FIREBASE_API_KEY = 'AIzaSyCpJyXT7bKU5hx9EmyXeyHMSO7ZSq8wvhY'; // public web key, same as in sync.js
const FIREBASE_PROJECT = 'retest-16dee';

const cors = { 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Vary': 'Origin' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors } });
const polarBase = (env) => (env.POLAR_MODE === 'live' ? 'https://api.polar.sh' : 'https://sandbox-api.polar.sh');

export default {
  // Answer every call with the CORS origin of whichever Retest address asked.
  async fetch(req, env) {
    const o = req.headers.get('Origin'), res = await route(req, env), out = new Response(res.body, res);
    out.headers.set('Access-Control-Allow-Origin', APP_ORIGINS.includes(o) ? o : APP_ORIGIN);
    return out;
  }
};

async function route(req, env) {
  const path = new URL(req.url).pathname.replace(/\/+$/, '');
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return new Response('Retest Premium worker is running.', { headers: cors });
  try {
    if (path === '/webhook') return await webhook(req, env);
    if (path === '/checkout') return await checkout(req, env);
    if (path === '/portal') return await portal(req, env);
    if (path === '/rank-s') return await rankS(req, env);
    if (path === '/feedback') return await feedback(req, env);
    return json({ error: 'not found' }, 404);
  } catch (e) {
    console.log('error', e && e.stack || e);
    return json({ error: String(e && e.message || e) }, 500);
  }
}

// ---- who is calling: check the Firebase ID token with Google ----
async function firebaseUser(req) {
  const m = (req.headers.get('Authorization') || '').match(/^Bearer (.+)$/);
  if (!m) throw new Error('Sign in first');
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FIREBASE_API_KEY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: m[1] }) });
  const d = await r.json();
  const u = d.users && d.users[0];
  if (!r.ok || !u) throw new Error('Sign-in expired, sign in again');
  return { uid: u.localId, email: u.email || null };
}

async function polar(env, path, body) {
  const r = await fetch(polarBase(env) + path, { method: 'POST', headers: { 'Authorization': 'Bearer ' + env.POLAR_ACCESS_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('Polar ' + r.status + ': ' + JSON.stringify(d).slice(0, 300));
  return d;
}

async function checkout(req, env) {
  const user = await firebaseUser(req);
  const { plan } = await req.json().catch(() => ({}));
  const product = plan === 'yearly' ? env.POLAR_PRODUCT_YEARLY : env.POLAR_PRODUCT_MONTHLY;
  if (!product) throw new Error('Product ID not set in the worker');
  // Polar rejects test addresses on reserved domains (e.g. dev@retest.example.com): leave those out, the buyer types one at checkout.
  const email = ((e) => !e || /[@.](example\.(com|net|org)|example|test|invalid|localhost)$/i.test(e) ? undefined : e)(user.email || '');
  const d = await polar(env, '/v1/checkouts/', {
    products: [product],
    external_customer_id: user.uid,
    customer_email: email,
    metadata: { uid: user.uid },
    success_url: APP_URL + '?premium=thanks'
  });
  return json({ url: d.url });
}

async function portal(req, env) {
  const user = await firebaseUser(req);
  const d = await polar(env, '/v1/customer-sessions/', { external_customer_id: user.uid });
  return json({ url: d.customer_portal_url });
}

// ---- Polar webhook (Standard Webhooks signature) ----
const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function hmac(keyBytes, text) {
  const k = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', k, enc.encode(text)));
}
async function verified(req, raw, secret) {
  const id = req.headers.get('webhook-id'), ts = req.headers.get('webhook-timestamp'), sigs = req.headers.get('webhook-signature') || '';
  if (!id || !ts || !secret) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 600) return false; // older than 10 minutes: reject replays
  const content = id + '.' + ts + '.' + raw;
  // New Polar secrets are "whsec_<base64>"; older ones are used as plain text. Accept either.
  const keys = [enc.encode(secret)];
  if (secret.startsWith('whsec_')) { try { keys.unshift(unb64(secret.slice(6))); } catch (e) {} }
  const given = sigs.split(' ').map((s) => s.split(',')[1]).filter(Boolean);
  for (const k of keys) { const want = await hmac(k, content); if (given.some((g) => timingSafeEq(g, want))) return true; }
  return false;
}
function timingSafeEq(a, b) { if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }

async function webhook(req, env) {
  const raw = await req.text();
  if (!(await verified(req, raw, env.POLAR_WEBHOOK_SECRET))) return json({ error: 'bad signature' }, 401);
  const ev = JSON.parse(raw), type = ev.type || '', s = ev.data || {};
  if (!type.startsWith('subscription.')) return json({ ok: true, ignored: type });
  const uid = (s.metadata && s.metadata.uid) || (s.customer && s.customer.external_id);
  if (!uid) return json({ ok: true, ignored: 'no uid' });
  const active = type !== 'subscription.revoked' && (s.status === 'active' || s.status === 'trialing');
  await setEntitlement(env, uid, {
    premium: active,
    status: s.status || '',
    until: s.current_period_end ? Date.parse(s.current_period_end) : 0,
    cancelAtEnd: !!s.cancel_at_period_end,
    product: s.product_id || '',
    updated: Date.now()
  });
  return json({ ok: true });
}

// ---- Firestore write as the service account (bypasses the app's rules) ----
let tokenCache = { token: '', exp: 0 };
async function googleToken(env) {
  if (tokenCache.token && Date.now() < tokenCache.exp - 60000) return tokenCache.token;
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const now = Math.floor(Date.now() / 1000);
  const part = (o) => b64(enc.encode(JSON.stringify(o))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const unsigned = part({ alg: 'RS256', typ: 'JWT' }) + '.' + part({ iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const key = await crypto.subtle.importKey('pkcs8', unb64(pem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = b64(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(unsigned))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=' + unsigned + '.' + sig });
  const d = await r.json();
  if (!d.access_token) throw new Error('Google token failed: ' + JSON.stringify(d).slice(0, 200));
  tokenCache = { token: d.access_token, exp: Date.now() + d.expires_in * 1000 };
  return d.access_token;
}

async function setEntitlement(env, uid, f) {
  const fields = {
    premium: { booleanValue: f.premium }, status: { stringValue: f.status }, until: { integerValue: String(f.until) },
    cancelAtEnd: { booleanValue: f.cancelAtEnd }, product: { stringValue: f.product }, updated: { integerValue: String(f.updated) }
  };
  await patchEntitlement(env, uid, fields);
}
const docUrl = (path) => 'https://firestore.googleapis.com/v1/projects/' + FIREBASE_PROJECT + '/databases/(default)/documents/' + path;
// Writes only the given fields: the subscription and the rank S date live in the same document and must not erase each other.
async function patchEntitlement(env, uid, fields) {
  const url = docUrl('entitlements/' + encodeURIComponent(uid)) + '?' + Object.keys(fields).map((k) => 'updateMask.fieldPaths=' + k).join('&');
  const r = await fetch(url, { method: 'PATCH', headers: { 'Authorization': 'Bearer ' + (await googleToken(env)), 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
  if (!r.ok) throw new Error('Firestore ' + r.status + ': ' + (await r.text()).slice(0, 300));
}

async function readDoc(env, path, field) {
  const r = await fetch(docUrl(path) + '?mask.fieldPaths=' + field, { headers: { 'Authorization': 'Bearer ' + (await googleToken(env)) } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('Firestore ' + r.status + ': ' + (await r.text()).slice(0, 300));
  return ((await r.json()).fields || {})[field] || null;
}

// ---- rank S: free Premium in 30-day turns ----
// Same rules as sRoll, sPass and sHabits in app.js: change them together. The end date (sUntil) is kept in entitlements,
// which the app can't write. The trades themselves come from the player's own saved profile, so this stops people
// setting their own end date, not someone who invents a whole trade history.
const DAY = 864e5, TURN = 30 * DAY, GOOD = 90;
const S_HARD = ['discS4', 'patS4', 'ground', 'jourS4', 'variS4', 'grindS4']; // ids of the 3-star S bounties
function sHabits(P, from, to) {
  const inW = (x) => x.at > from && x.at <= to, all = P.tlog || [], L = all.filter(inW), bySid = {};
  all.forEach((x) => { if (x.sid) (bySid[x.sid] = bySid[x.sid] || []).push(x); });
  const rate = (A, ok) => (A.length ? Math.floor(A.filter(ok).length / A.length * 100 + 1e-9) : null);
  const risky = all.filter((x) => typeof x.rp === 'number'), pos = new Map(risky.map((x, i) => [x, i]));
  const steady = (x) => { const i = pos.get(x), b = risky.slice(Math.max(0, i - 20), i).map((y) => y.rp).sort((u, v) => u - v); return b.length < 3 || x.rp <= b[Math.floor(b.length / 2)] * 1.25 + 1e-9; };
  const calm = (x) => !(bySid[x.sid] || []).some((g) => g !== x && g.pnl < 0 && g.t1 <= x.t0 && x.t0 - g.t1 < 15);
  const wrote = (l) => l.mode !== 'end' || Object.values(l.notes || {}).some((v) => v && String(v).trim());
  return [
    rate(L.filter((x) => x.wd != null), (x) => !x.wd),
    rate(L.filter((x) => typeof x.rp === 'number'), steady),
    rate(L.filter((x) => x.stp != null), (x) => x.stp),
    rate(L.filter((x) => x.sid), calm),
    rate((P.sessLog || []).filter((l) => inW(l) && l.st && l.st.n > 0), wrote)
  ];
}
// New end date, or 0 for no. sUntil = the end of the last turn this worker gave (0 = never had one).
function sNext(P, sUntil, now) {
  const q = P.quest || {}, done = q.done || {}, hard = q.hard || {};
  if (q.rank !== 'S') return 0;
  if (sUntil > now) return sUntil;
  if (!sUntil) return ['E', 'D', 'C', 'B', 'A'].every((r) => hard[r]) ? now + TURN : 0; // reaching S needs a 3-star main quest at every rank
  const pass = (from, to) => S_HARD.some((id) => done[id] > from && done[id] <= to) && sHabits(P, from, to).every((p) => p == null || p >= GOOD);
  let u = sUntil;
  while (u <= now && pass(u - TURN, u)) u += TURN;
  return u > now ? u : pass(now - TURN, now) ? now + TURN : 0;
}
async function rankS(req, env) {
  const user = await firebaseUser(req), now = Date.now();
  const had = await readDoc(env, 'entitlements/' + encodeURIComponent(user.uid), 'sUntil');
  const sUntil = had ? Number(had.integerValue || 0) : 0;
  if (sUntil > now) return json({ until: sUntil });
  const prof = await readDoc(env, 'users/' + encodeURIComponent(user.uid), 'profile');
  const until = prof && prof.stringValue ? sNext(JSON.parse(prof.stringValue), sUntil, now) : 0;
  if (until) await patchEntitlement(env, user.uid, { sUntil: { integerValue: String(until) } });
  return json({ until });
}

// ---- in-app feedback -> ClickUp task ----
const fbSeen = new Map(); // ip -> recent send times (per worker instance; a light brake on spam)
const clip = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);
async function feedback(req, env) {
  if (!env.CLICKUP_TOKEN || !env.CLICKUP_LIST) return json({ error: 'Feedback is not set up yet' }, 503);
  const ip = req.headers.get('CF-Connecting-IP') || '?', now = Date.now();
  const recent = (fbSeen.get(ip) || []).filter((t) => now - t < 3600e3);
  if (recent.length >= 8) return json({ error: 'Too many messages, try again later' }, 429);
  const b = await req.json().catch(() => ({}));
  if (b.website) return json({ ok: true }); // hidden field only bots fill in
  const text = clip(b.text, 3000);
  if (text.length < 3) return json({ error: 'Write a few words first' }, 400);
  const type = ['bug', 'idea', 'other'].includes(b.type) ? b.type : 'other';
  let who = null;
  if (req.headers.get('Authorization')) { try { who = await firebaseUser(req); } catch (e) {} }
  recent.push(now); fbSeen.set(ip, recent);
  const label = { bug: 'Bug', idea: 'Idea', other: 'Feedback' }[type];
  const first = text.split('\n')[0];
  const name = label + ': ' + (first.length > 70 ? first.slice(0, 67).trim() + '...' : first);
  const lines = [text, '', '---', 'Type: ' + label, 'App version: ' + clip(b.version, 30), 'Device: ' + clip(b.device, 120), 'Screen: ' + clip(b.screen, 60), 'Where in the app: ' + clip(b.where, 40),
    'User: ' + (who ? who.uid : 'not signed in'), 'Reply allowed: ' + (who && who.email && b.reply ? 'yes, ' + who.email : 'no'), 'Sent: ' + new Date(now).toISOString().replace('T', ' ').slice(0, 16) + ' UTC'];
  const r = await fetch('https://api.clickup.com/api/v2/list/' + env.CLICKUP_LIST + '/task', { method: 'POST', headers: { 'Authorization': env.CLICKUP_TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify({ name, description: lines.join('\n') }) });
  if (!r.ok) { console.log('clickup', r.status, await r.text()); return json({ error: 'Could not send right now, try again later' }, 502); }
  return json({ ok: true });
}
