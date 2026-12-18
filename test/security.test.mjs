// Starts the server and checks security-relevant behaviour of every page and route.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEY = 'test-key-not-a-real-secret-12345';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-sec-'));
function start(env, port) {
  return new Promise((resolve) => {
    const p = spawn('node', ['server.js'], { cwd: root, env: { ...process.env, NODE_ENV: 'test', PORT: port, ORBIT_DATA_KEY: 'a'.repeat(64), ORBIT_DB_FILE: path.join(tmp, port + '.db'), ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = ''; p.stdout.on('data', (d) => { out += d; if (out.includes('running')) resolve({ p, out: () => out }); });
  });
}
const get = (port, url, opt = {}) => fetch(`http://localhost:${port}${url}`, opt);

const noKey = await start({}, 3200);
const withKey = await start({}, 3201);
try {
  const pages = fs.readdirSync(path.join(root, 'public')).filter((f) => f.endsWith('.html'));
  assert.ok(pages.length >= 10);
  for (const port of [3200, 3201]) {
    for (const f of pages) {
      const r = await get(port, '/' + f); const body = await r.text();
      assert.ok(r.status === 200 || (f === '404.html' && r.status === 200), f + ' ' + r.status);
      const csp = r.headers.get('content-security-policy');
      assert.match(csp, /default-src 'self'/); assert.match(csp, /script-src 'self'( https:\/\/cdn\.jsdelivr\.net\/npm\/@n8n\/chat\/)?(;|$)/); assert.match(csp, /frame-ancestors 'none'/); assert.match(csp, /base-uri 'none'/);
      assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.equal(r.headers.get('x-frame-options'), 'DENY'); assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
      assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(body), f + ' has an inline script (blocked by CSP)');
      assert.ok(!/\son[a-z]+\s*=/i.test(body), f + ' has an inline event handler');
      assert.ok(!/https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(body.replace(/%3Csvg[^"]*/g, '')), f + ' loads an external resource');
      assert.ok(!body.includes(KEY));
    }
    // secrets / source never served, traversal blocked, odd inputs do not crash
    for (const u of ['/server.js', '/package.json', '/package-lock.json', '/.env', '/.env.example', '/.git/config', '/node_modules/', '/test/security.test.mjs', '/../server.js', '/%2e%2e/server.js', '/..%2fserver.js', '/%2e%2e%2fpackage.json', '/js/../../server.js', '/%00', '/%E0%A4%A', '//etc/passwd', '/js/', '/css']) {
      const r = await get(port, u); const t = await r.text();
      assert.ok(r.status >= 400 || u === '/js/' || u === '/css', `${u} -> ${r.status}`);
      assert.ok(!t.includes('createServer') && !t.includes('"name": "orbit') && !t.includes(KEY), u + ' leaked content');
    }
    // static JS/CSS never contain a key
    for (const f of ['js/app.js', 'js/engine.js', 'js/data.js', 'css/app.css']) assert.ok(!(await (await get(port, '/' + f)).text()).includes(KEY));
    assert.equal((await get(port, '/index.html', { method: 'POST' })).status, 405);
    assert.equal((await get(port, '/api/nope')).status, 404);
  }
  // there is no AI service and no server-side state: those routes do not exist
  const H = { 'content-type': 'application/json', 'x-orbit': '1' };
  for (const [m, u] of [['GET', '/api/status'], ['POST', '/api/coach'], ['POST', '/api/chat'], ['POST', '/api/exam']]) assert.equal((await get(3201, u, { method: m, headers: H, body: m === 'POST' ? '{}' : undefined })).status, 404, m + ' ' + u);
  // there are no accounts: the old account routes do not exist
  for (const [m, u] of [['GET', '/api/data'], ['PUT', '/api/data'], ['GET', '/api/me'], ['POST', '/api/auth/login'], ['GET', '/api/auth/oauth/google/start']]) assert.equal((await get(3201, u, { method: m, headers: H, body: m === 'PUT' ? '{}' : undefined })).status, 404, m + ' ' + u);
  // error responses never carry stack traces or file paths
  for (const [u, o] of [['/api/coach', { method: 'POST', headers: H, body: '{bad' }], ['/%E0%A4%A', {}], ['/api/chat', { method: 'POST', headers: H, body: '[]' }]]) { const t = await (await get(3201, u, o)).text(); assert.ok(!/\bat .*\.js|node_modules|\/home\//.test(t), u + ' leaked internals'); }
  // a malformed cookie must not crash anything
  assert.equal((await get(3201, '/index.html', { headers: { cookie: 'x=%E0%A4%A; y' } })).status, 200);
  console.log('security tests passed');
} finally {
  const stop = (child) => new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once('exit', resolve);
    child.kill();
  });
  await Promise.all([stop(noKey.p), stop(withKey.p)]);
  fs.rmSync(tmp, { recursive: true, force: true });
}
