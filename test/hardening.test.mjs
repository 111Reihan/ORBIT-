// Hardening: https redirect behind a proxy, dev mode never listens publicly, security headers, minimal status.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { start, stop, tmpdir } from './helpers.mjs';

const tmp = tmpdir(), base = (port) => `http://localhost:${port}`;
const H = await start({ ORBIT_DB_FILE: path.join(tmp, 'h.db') }, 3230), extra = [];
try {
  // ---- https redirect behind a proxy, and dev mode never listens publicly ----
  { const P = await start({ NODE_ENV: 'production', BASE_URL: 'https://orbit.test', TRUST_PROXY: '1', ORBIT_DB_FILE: path.join(tmp, 'p.db') }, 3234); extra.push(P);
    let r = await fetch(base(3234) + '/careers.html?x=1', { redirect: 'manual', headers: { 'x-forwarded-proto': 'http' } }); assert.equal(r.status, 308); assert.equal(r.headers.get('location'), 'https://orbit.test/careers.html?x=1');
    assert.match(r.headers.get('strict-transport-security') || '', /max-age=31536000/);
    r = await fetch(base(3234) + '/careers.html', { headers: { 'x-forwarded-proto': 'https' } }); assert.equal(r.status, 200);
    assert.equal((await fetch(base(3234) + '/healthz')).status, 200, 'health check works with no secrets configured');
    await assert.rejects(start({ NODE_ENV: 'development', BASE_URL: 'http://localhost:3235', HOST: '0.0.0.0', ORBIT_DB_FILE: path.join(tmp, 'x.db') }, 3235), /Refusing to start/); }

  // ---- headers, status ----
  { const r = await fetch(base(3230) + '/index.html'); const csp = r.headers.get('content-security-policy');
    assert.ok(!/unsafe-inline|unsafe-eval/.test(csp), 'CSP has no unsafe-inline'); assert.match(csp, /object-src 'none'/);
    assert.deepEqual(Object.keys(await (await fetch(base(3230) + '/api/status')).json()), ['ai'], 'status exposes no model name or setup hints');
    const pub = path.join(import.meta.dirname, '..', 'public');
    for (const f of fs.readdirSync(pub).filter((x) => x.endsWith('.html'))) assert.ok(!/ style="/.test(fs.readFileSync(path.join(pub, f), 'utf8')), f + ' has no inline style');
    assert.equal((await fetch(base(3230) + '/login.html')).status, 404, 'there is no login page'); }

  console.log('hardening tests passed');
} finally { await Promise.all([H, ...extra].map((s) => stop(s))); fs.rmSync(tmp, { recursive: true, force: true }); }
