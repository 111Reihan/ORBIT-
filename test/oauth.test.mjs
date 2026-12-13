// Google / Facebook / Apple sign-in, tested end to end against a fake provider (real providers need real credentials).
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { start, stop, client, jar, tmpdir, countMails, consoleMails, tokenFrom } from './helpers.mjs';

// ----- fake provider: /authorize, /token, /userinfo -----
let profile = { sub: 'g-1', email: 'new@example.com', email_verified: true, name: 'New Person' };
let lastAuth = null, tokenFails = false;
const codes = new Map();
const fake = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/token') {
    let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => {
      const f = new URLSearchParams(b), c = codes.get(f.get('code'));
      if (tokenFails || !c || f.get('client_secret') !== 'test' || !f.get('redirect_uri').endsWith('/callback')) { res.writeHead(400, { 'content-type': 'application/json' }); return res.end('{"error":"invalid_grant"}'); }
      if (c.challenge && crypto.createHash('sha256').update(f.get('code_verifier') || '').digest('base64url') !== c.challenge) { res.writeHead(400); return res.end('{"error":"bad_verifier"}'); }
      codes.delete(f.get('code')); res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ access_token: 'tok', token_type: 'Bearer' }));
    }); return;
  }
  if (u.pathname === '/userinfo') { res.writeHead(req.headers.authorization === 'Bearer tok' ? 200 : 401, { 'content-type': 'application/json' }); return res.end(JSON.stringify(profile)); }
  res.writeHead(404); res.end();
}).listen(4030);
// What the provider's login page does after the person agrees: make a code and build the return address.
function consent(location, { deny = false } = {}) {
  const u = new URL(location); lastAuth = Object.fromEntries(u.searchParams);
  const back = new URL(u.searchParams.get('redirect_uri'));
  if (deny) back.searchParams.set('error', 'access_denied'); else { const code = 'c' + crypto.randomBytes(6).toString('hex'); codes.set(code, { challenge: u.searchParams.get('code_challenge') }); back.searchParams.set('code', code); }
  back.searchParams.set('state', u.searchParams.get('state'));
  return back;
}

const tmp = tmpdir();
const S = await start({ ORBIT_DB_FILE: path.join(tmp, 'o.db'), ORBIT_OAUTH_FAKE: 'http://localhost:4030', ORBIT_AUTH_LIMIT: '10000' }, 3240);
const N = await start({ ORBIT_DB_FILE: path.join(tmp, 'n.db'), ORBIT_OAUTH_FAKE: '', ORBIT_AUTH_LIMIT: '10000' }, 3241); // no provider configured
const { req, api } = client(S.base);
const err = (r) => new URL(r.headers.get('location'), S.base).searchParams.get('error');

// run the whole round trip for one provider and return the jar that holds the new session
async function signIn(provider, { next } = {}) {
  const j = jar();
  const r1 = await req(j, `/api/auth/oauth/${provider}/start` + (next ? '?next=' + encodeURIComponent(next) : '')); assert.equal(r1.status, 302);
  const back = consent(r1.headers.get('location'));
  const r2 = await req(j, back.pathname + back.search); return { j, r: r2 };
}
const me = async (j) => (await (await api(j, 'GET', '/api/me')).json()).user;

try {
  // nothing configured: the buttons are inactive and the routes say why
  assert.deepEqual((await (await fetch(N.base + '/api/status')).json()).oauth, { google: false, facebook: false, apple: false });
  { const r = await fetch(N.base + '/api/auth/oauth/google/start', { redirect: 'manual' }); assert.equal(r.status, 302); assert.match(r.headers.get('location'), /login\.html\?error=notset/); assert.ok(!r.headers.get('set-cookie'), 'no state cookie when not configured'); }
  assert.deepEqual((await (await fetch(S.base + '/api/status')).json()).oauth, { google: true, facebook: true, apple: true });

  // start: goes to the provider with state, scope and (for Google) a PKCE challenge, and sets a short-lived HttpOnly cookie
  { const r = await fetch(S.base + '/api/auth/oauth/google/start?next=/roadmap.html', { redirect: 'manual' }); assert.equal(r.status, 302);
    const u = new URL(r.headers.get('location')); assert.equal(u.origin + u.pathname, 'http://localhost:4030/auth');
    for (const k of ['client_id', 'redirect_uri', 'state', 'nonce', 'code_challenge']) assert.ok(u.searchParams.get(k), k);
    assert.equal(u.searchParams.get('response_type'), 'code'); assert.equal(u.searchParams.get('code_challenge_method'), 'S256'); assert.match(u.searchParams.get('scope'), /email/);
    assert.equal(u.searchParams.get('redirect_uri'), S.base + '/api/auth/oauth/google/callback');
    const c = r.headers.get('set-cookie'); assert.match(c, /orbit_oauth=/); assert.match(c, /HttpOnly/); assert.match(c, /Max-Age=600/); assert.match(c, /SameSite=Lax/); }
  { const r = await fetch(S.base + '/api/auth/oauth/facebook/start', { redirect: 'manual' }); assert.ok(!new URL(r.headers.get('location')).searchParams.get('code_challenge'), 'Facebook gets no PKCE'); }
  { const r = await fetch(S.base + '/api/auth/oauth/apple/start', { redirect: 'manual' }); assert.equal(new URL(r.headers.get('location')).searchParams.get('response_mode'), 'form_post'); }
  assert.equal((await fetch(S.base + '/api/auth/oauth/google/start', { method: 'POST', redirect: 'manual' })).status, 405);
  assert.ok((await fetch(S.base + '/api/auth/oauth/twitter/start', { redirect: 'manual' })).status >= 400, 'unknown provider is refused');

  // a full Google sign-up, then the same person signing in again lands on the same account
  const a = await signIn('google', { next: '/roadmap.html' });
  assert.equal(a.r.status, 302); assert.equal(a.r.headers.get('location'), '/roadmap.html'); assert.ok(a.j.has('orbit_sid'), 'session cookie set'); assert.ok(!a.j.has('orbit_oauth'), 'state cookie cleared');
  const u1 = await me(a.j); assert.equal(u1.email, 'new@example.com'); assert.equal(u1.name, 'New Person'); assert.equal(u1.hasPassword, false);
  const a2 = await signIn('google'); assert.equal((await me(a2.j)).id, u1.id, 'same Google account, same Orbit account'); assert.equal(a2.r.headers.get('location'), '/index.html');
  // the account works like any other: progress saves
  { const g = await api(a.j, 'GET', '/api/data'); assert.equal(g.status, 200); }

  // a page address that is not one of ours is never followed
  { const x = await signIn('google', { next: 'https://evil.example/x.html' }); assert.equal(x.r.headers.get('location'), '/index.html'); }

  // joining an existing confirmed email account is allowed only when the provider vouches for the address
  const email = 'alice@example.com', m = countMails(S);
  await api(jar(), 'POST', '/api/auth/register', { email, password: 'longenough1' });
  for (let i = 0; i < 80 && countMails(S) < m + 1; i++) await wait(50);
  await api(jar(), 'POST', '/api/auth/verify', { password: 'longenough1', token: tokenFrom(consoleMails(S), 'verify') });
  const pj = jar(); await api(pj, 'POST', '/api/auth/login', { email, password: 'longenough1' }); const alice = await me(pj); assert.ok(alice && alice.id);
  profile = { sub: 'g-2', email, email_verified: true, name: 'Alice G' };
  assert.equal((await me((await signIn('google')).j)).id, alice.id, 'verified Google email joins the confirmed account');
  profile = { id: 'f-1', sub: 'f-1', email, name: 'Alice F' };
  const fb = await me((await signIn('facebook')).j); assert.notEqual(fb.id, alice.id, 'an address Facebook does not vouch for never joins an existing account');
  profile = { sub: 'g-3', email, email_verified: false, name: 'Mallory' };
  assert.notEqual((await me((await signIn('google')).j)).id, alice.id, 'unverified Google email never joins an account');
  // no email at all (Facebook phone-only accounts) still works
  profile = { id: 'f-2', name: 'No Mail' }; const nm = await me((await signIn('facebook')).j); assert.equal(nm.email, ''); assert.equal(nm.name, 'No Mail');

  // Apple answers with a form POST from another site
  { profile = { sub: 'a-1', email: 'apple@example.com', email_verified: true, name: 'Ap' };
    const j = jar(), r1 = await req(j, '/api/auth/oauth/apple/start'), back = consent(r1.headers.get('location'));
    const r2 = await req(j, '/api/auth/oauth/apple/callback', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://appleid.apple.com' }, body: new URLSearchParams({ code: back.searchParams.get('code'), state: back.searchParams.get('state') }) });
    assert.equal(r2.status, 303); assert.equal((await me(j)).email, 'apple@example.com'); }

  // failures end on the sign-in page with a short code and never create a session
  { const j = jar(), r1 = await req(j, '/api/auth/oauth/google/start'), back = consent(r1.headers.get('location'), { deny: true });
    const r = await req(j, back.pathname + back.search); assert.equal(err(r), 'denied'); assert.ok(!j.has('orbit_sid')); }
  { const j = jar(), r1 = await req(j, '/api/auth/oauth/google/start'), back = consent(r1.headers.get('location'));
    back.searchParams.set('state', 'forged'); const r = await req(j, back.pathname + back.search); assert.equal(err(r), 'expired', 'wrong state'); assert.ok(!j.has('orbit_sid')); }
  { const j = jar(), r1 = await req(jar(), '/api/auth/oauth/google/start'), back = consent(r1.headers.get('location'));
    const r = await req(j, back.pathname + back.search); assert.equal(err(r), 'expired', 'a link followed in a browser that never started the sign-in (login CSRF)'); assert.ok(!j.has('orbit_sid')); }
  { const j = jar(), r1 = await req(j, '/api/auth/oauth/google/start'), back = consent(r1.headers.get('location')); tokenFails = true;
    const r = await req(j, back.pathname + back.search); tokenFails = false; assert.equal(err(r), 'failed'); assert.ok(!j.has('orbit_sid')); }
  { const j = jar(), r1 = await req(j, '/api/auth/oauth/google/start'), back = consent(r1.headers.get('location'));
    const r = await req(j, back.pathname + '?state=' + back.searchParams.get('state')); assert.equal(err(r), 'failed', 'missing code'); }
  { const j = jar(), r1 = await req(j, '/api/auth/oauth/google/start'), saved = j.header(), back = consent(r1.headers.get('location'));
    await req(j, back.pathname + back.search); assert.ok(j.has('orbit_sid'));
    const again = await fetch(S.base + back.pathname + back.search, { redirect: 'manual', headers: { cookie: saved } }); assert.equal(err(again), 'failed', 'an authorization code works once'); }

  // account deletion removes the sign-in link too, so the same Google account starts fresh
  profile = { sub: 'g-9', email: 'gone@example.com', email_verified: true, name: 'Gone' };
  const d = await signIn('google'), idA = (await me(d.j)).id;
  assert.equal((await api(d.j, 'DELETE', '/api/me', {})).status, 200);
  const d2 = await signIn('google'); assert.notEqual((await me(d2.j)).id, idA);

  // nothing secret appears in the server log
  assert.ok(!/\btok\b|c[0-9a-f]{12}|g-9/.test(S.err()), 'no codes or tokens in stderr: ' + S.err());
  console.log('oauth tests passed');
} finally { await Promise.all([S, N].map(stop)); fake.closeAllConnections?.(); fake.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
