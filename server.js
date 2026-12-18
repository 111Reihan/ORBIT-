// Orbit server: static files and security headers. No accounts, no database, no AI service.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { SECURE, IS_PROD, IS_TEST, LOCAL, HOST, isLoopback, BASE, TRUST_PROXY } from './lib/config.js';
if (IS_PROD && !SECURE && !LOCAL) { console.error('Refusing to start: BASE_URL must be https:// in production, otherwise cookies cannot be marked Secure.'); process.exit(1); }
if (!IS_PROD && !IS_TEST && !isLoopback(HOST)) { console.error(`Refusing to start: BASE_URL is localhost (dev mode) but HOST=${HOST} is reachable from the network. Set BASE_URL to your public https URL, or NODE_ENV=production.`); process.exit(1); }

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const PORT = Number(process.env.PORT) || 3000;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};
const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  ...(SECURE ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {}),
  'Content-Security-Policy': "default-src 'self'; script-src 'self' https://cdn.jsdelivr.net/npm/@n8n/chat/; style-src 'self' https://cdn.jsdelivr.net/npm/@n8n/chat/ 'sha256-pagVKdWpLd7r20si9qLd6btCG5jUrPw6NQhbOK3q414='; img-src 'self' data:; connect-src 'self' https://reihan111.app.n8n.cloud https://cdn.jsdelivr.net/npm/@n8n/chat/; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
};

// ---------- helpers ----------
function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SECURITY, ...headers });
  res.end(body);
}
const json = (res, status, obj) => send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
const cache = new Map(); // file -> { mtime, raw, gz, type, etag }
function serveStatic(req, res, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return send(res, 400, 'Bad request'); }
  if (rel.includes('\0')) return send(res, 400, 'Bad request');
  if (rel.endsWith('/')) rel += 'index.html';
  if (!path.extname(rel)) rel += '.html';
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT + path.sep)) return send(res, 403, 'Forbidden');
  let st;
  try { st = fs.statSync(file); if (!st.isFile()) throw 0; } catch {
    const nf = path.join(ROOT, '404.html');
    return send(res, 404, fs.existsSync(nf) ? fs.readFileSync(nf) : 'Not found', { 'Content-Type': MIME['.html'] });
  }
  let e = cache.get(file);
  if (!e || e.mtime !== st.mtimeMs) {
    const raw = fs.readFileSync(file);
    const type = MIME[path.extname(file)] || 'application/octet-stream';
    const compressible = /^(text|application\/json|image\/svg)/.test(type);
    e = { mtime: st.mtimeMs, raw, type, gz: compressible ? zlib.gzipSync(raw, { level: 9 }) : null, etag: `"${st.size}-${Math.floor(st.mtimeMs)}"` };
    cache.set(file, e);
  }
  // HTML always revalidates; css/js may be reused for 5 minutes (ETag revalidation after that).
  const isAsset = /\.(css|js|jpg|png|svg|webp)$/.test(file);
  const headers = { 'Content-Type': e.type, ETag: e.etag, Vary: 'Accept-Encoding', 'Cache-Control': isAsset ? 'public, max-age=300' : 'no-cache' };
  if (req.headers['if-none-match'] === e.etag) return send(res, 304, '', headers);
  if (e.gz && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
    return send(res, 200, req.method === 'HEAD' ? '' : e.gz, { ...headers, 'Content-Encoding': 'gzip' });
  }
  send(res, 200, req.method === 'HEAD' ? '' : e.raw, headers);
}

// ---------- server ----------
const server = http.createServer(async (req, res) => {
  try {
    // Platform-friendly liveness probe. Keep the response minimal: no secrets or config details.
    if (req.url === '/healthz' && (req.method === 'GET' || req.method === 'HEAD')) {
      return json(res, 200, { status: 'ok' });
    }
    // Behind a TLS-terminating proxy: send plain-http requests to https (the proxy must set X-Forwarded-Proto).
    if (SECURE && TRUST_PROXY && String(req.headers['x-forwarded-proto'] || '').split(',').pop().trim() === 'http') {
      res.writeHead(308, { ...SECURITY, Location: BASE + req.url }); return res.end();
    }
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'Not found' });
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    serveStatic(req, res, url.pathname);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, 'Server error');
  }
});

server.requestTimeout = 20_000;
server.headersTimeout = 10_000;
process.on('unhandledRejection', (e) => console.error('unhandledRejection:', e && e.message));
server.listen(PORT, HOST, () => {
  console.log(`Orbit running at http://localhost:${PORT}`);
});
