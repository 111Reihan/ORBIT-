// Sign in with Google, Facebook or Apple (OAuth 2.0 authorization-code flow, server side).
// A provider is on only when its credentials are in the environment. Nothing here runs for a provider that is not configured.
//   Google:   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
//   Facebook: FACEBOOK_APP_ID, FACEBOOK_APP_SECRET
//   Apple:    APPLE_CLIENT_ID (Services ID), APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY (the .p8 text)
// Callback address to register with each provider: BASE_URL + /api/auth/oauth/<provider>/callback
import crypto from 'node:crypto';
import * as db from './db.js';
import { BASE, SECURE, IS_TEST, AUTH_MAX } from './config.js';
import { clientIp, limited } from './guard.js';

const env = process.env;
const b64u = (b) => Buffer.from(b).toString('base64url');
const rand = (n) => crypto.randomBytes(n).toString('base64url');
const clip = (v, n) => String(v ?? '').slice(0, n);
// Tests point the three providers at one fake server. This switch is ignored outside NODE_ENV=test.
const FAKE = IS_TEST && env.ORBIT_OAUTH_FAKE ? env.ORBIT_OAUTH_FAKE.replace(/\/$/, '') : '';

const appleSecret = () => { // Apple wants a short-lived JWT signed with the team's ES256 key instead of a fixed secret
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'ES256', kid: env.APPLE_KEY_ID }));
  const body = b64u(JSON.stringify({ iss: env.APPLE_TEAM_ID, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: env.APPLE_CLIENT_ID }));
  const sig = crypto.sign('sha256', Buffer.from(head + '.' + body), { key: String(env.APPLE_PRIVATE_KEY).replace(/\\n/g, '\n'), dsaEncoding: 'ieee-p1363' });
  return head + '.' + body + '.' + b64u(sig);
};

const P = {
  google: {
    label: 'Google', id: () => env.GOOGLE_CLIENT_ID, secret: () => env.GOOGLE_CLIENT_SECRET, pkce: true,
    auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', info: 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid email profile', extra: { prompt: 'select_account' },
    profile: (j) => ({ sub: j.sub, email: j.email, name: j.name, trusted: j.email_verified === true || j.email_verified === 'true' }),
  },
  facebook: {
    label: 'Facebook', id: () => env.FACEBOOK_APP_ID, secret: () => env.FACEBOOK_APP_SECRET, pkce: false,
    auth: 'https://www.facebook.com/v19.0/dialog/oauth', token: 'https://graph.facebook.com/v19.0/oauth/access_token', info: 'https://graph.facebook.com/me?fields=id,name,email',
    scope: 'email public_profile', extra: {},
    // Facebook does not say whether the address was confirmed, so it is never used to join an existing account.
    profile: (j) => ({ sub: j.id, email: j.email, name: j.name, trusted: false }),
  },
  apple: {
    label: 'Apple', id: () => env.APPLE_CLIENT_ID, secret: appleSecret, pkce: false, formPost: true,
    auth: 'https://appleid.apple.com/auth/authorize', token: 'https://appleid.apple.com/auth/token', info: '',
    scope: 'name email', extra: { response_mode: 'form_post' },
    ready: () => Boolean(env.APPLE_CLIENT_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY),
  },
};
const configured = (n) => Boolean(FAKE || (P[n].ready ? P[n].ready() : P[n].id() && P[n].secret()));
export const enabled = () => ({ google: configured('google'), facebook: configured('facebook'), apple: configured('apple') });

const COOKIE = 'orbit_oauth';
// Apple posts back from another site, so its short-lived state cookie must be allowed on that cross-site POST.
const stateCookie = (name, val, maxAge) => `${COOKIE}=${val}; Path=/api/auth/oauth; HttpOnly; SameSite=${name === 'apple' && SECURE ? 'None' : 'Lax'}${SECURE ? '; Secure' : ''}; Max-Age=${maxAge}`;
const url = (p, route) => (FAKE ? `${FAKE}/${route}` : P[p][route]);
const redirectUri = (n) => `${BASE}/api/auth/oauth/${n}/callback`;
const safeNext = (v) => (/^\/[a-z0-9-]+\.html$/.test(v || '') ? v : '/index.html');
const back = (res, code, extra = []) => { res.writeHead(302, { Location: '/login.html?error=' + code, 'Set-Cookie': extra }); res.end(); return true; };
const timeout = () => AbortSignal.timeout(8000);

async function exchange(n, code, verifier) {
  const p = P[n], form = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(n), client_id: p.id() || 'test' });
  form.set('client_secret', FAKE ? 'test' : p.secret());
  if (p.pkce) form.set('code_verifier', verifier);
  const r = await fetch(url(n, 'token'), { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body: form, signal: timeout() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !(j.access_token || j.id_token)) throw new Error('token exchange failed (' + r.status + ')');
  return j;
}
async function profileOf(n, tok, nonce, userField) {
  const p = P[n];
  if (n === 'apple' && !FAKE) { // the id_token came straight from Apple's token endpoint over TLS, so the claims are checked but the signature is not re-verified
    const c = JSON.parse(Buffer.from(String(tok.id_token).split('.')[1] || '', 'base64url').toString() || '{}');
    if (c.iss !== 'https://appleid.apple.com' || c.aud !== env.APPLE_CLIENT_ID || !(c.exp * 1000 > Date.now()) || c.nonce !== nonce || !c.sub) throw new Error('bad id_token');
    let name = ''; try { const u = JSON.parse(userField || '{}'); name = [u.name && u.name.firstName, u.name && u.name.lastName].filter(Boolean).join(' '); } catch { /* the name is optional */ }
    return { sub: c.sub, email: c.email, name, trusted: c.email_verified === true || c.email_verified === 'true' };
  }
  const r = await fetch(FAKE ? `${FAKE}/userinfo` : p.info, { headers: { authorization: 'Bearer ' + tok.access_token, accept: 'application/json' }, signal: timeout() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('profile request failed (' + r.status + ')');
  const prof = (FAKE && !p.profile ? P.google : p).profile(j);
  if (!prof.sub) throw new Error('no account id in profile');
  return prof;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function accountFor(n, prof) {
  const sub = clip(prof.sub, 200), email = EMAIL.test(prof.email || '') ? clip(prof.email, 254).toLowerCase() : '';
  let u = db.userByIdentity(n, sub);
  if (u) return u;
  // Join an existing confirmed account only when the provider vouches for the address, otherwise anyone could claim someone else's email.
  if (email && prof.trusted) u = db.findVerifiedByEmail(email);
  if (!u) u = db.addUser({ email, name: clip(prof.name, 40) || (email ? email.split('@')[0] : P[n].label + ' user'), pw: null, verified: true });
  db.linkIdentity(u.id, n, sub);
  return u;
}

// Returns true when the request was handled. h = { readBody, startSession }.
export async function handle(req, res, u, h) {
  const m = /^\/api\/auth\/oauth\/(google|facebook|apple)\/(start|callback)$/.exec(u.pathname);
  if (!m) return false;
  const [, n, step] = m;
  try {
    if (limited('oauth:' + clientIp(req), AUTH_MAX)) return back(res, 'busy');
    if (!configured(n)) return back(res, 'notset');
    if (step === 'start') {
      if (req.method !== 'GET') { res.writeHead(405); res.end(); return true; }
      const state = rand(24), verifier = rand(32), nonce = rand(16), next = safeNext(u.searchParams.get('next'));
      const q = new URLSearchParams({ client_id: P[n].id() || 'test', redirect_uri: redirectUri(n), response_type: 'code', scope: P[n].scope, state, nonce, ...P[n].extra });
      if (P[n].pkce) { q.set('code_challenge', b64u(crypto.createHash('sha256').update(verifier).digest())); q.set('code_challenge_method', 'S256'); }
      res.writeHead(302, { Location: url(n, 'auth') + '?' + q, 'Set-Cookie': stateCookie(n, b64u(JSON.stringify({ state, verifier, nonce, next })), 600), 'Cache-Control': 'no-store' }); res.end();
      return true;
    }
    // callback: GET for Google and Facebook, a form POST for Apple
    let params = u.searchParams;
    if (req.method === 'POST') params = new URLSearchParams(await h.readBody(req, 20_000));
    else if (req.method !== 'GET') { res.writeHead(405); res.end(); return true; }
    const clear = stateCookie(n, '', 0);
    let saved = null;
    try { saved = JSON.parse(Buffer.from((/(?:^|;\s*)orbit_oauth=([^;]+)/.exec(req.headers.cookie || '') || [])[1] || '', 'base64url').toString()); } catch { /* handled below */ }
    if (params.get('error')) return back(res, params.get('error') === 'access_denied' || params.get('error') === 'user_cancelled_authorize' ? 'denied' : 'failed', clear);
    const given = Buffer.from(String(params.get('state') || '')), want = Buffer.from(String(saved && saved.state || ''));
    if (!saved || !given.length || given.length !== want.length || !crypto.timingSafeEqual(given, want)) return back(res, 'expired', clear);
    const code = params.get('code'); if (!code) return back(res, 'failed', clear);
    const user = accountFor(n, await profileOf(n, await exchange(n, clip(code, 2000), saved.verifier), saved.nonce, params.get('user')));
    res.writeHead(req.method === 'POST' ? 303 : 302, { Location: safeNext(saved.next), 'Set-Cookie': [h.startSession(req, user.id, true), clear], 'Cache-Control': 'no-store' }); res.end();
    return true;
  } catch (e) {
    console.error('oauth error:', n, e.message); // never the code, token or profile
    return back(res, 'failed', stateCookie(n, '', 0));
  }
}
