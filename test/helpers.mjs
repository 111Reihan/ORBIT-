// Shared test helpers: spawn the server, temp dirs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const KEY = crypto.randomBytes(32).toString('hex');
export const tmpdir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-'));

export function start(env, port) {
  return new Promise((resolve, reject) => {
    const p = spawn('node', ['--no-warnings', 'server.js'], { cwd: root, env: { ...process.env, NODE_ENV: 'test', GEMINI_API_KEY: '', GOOGLE_API_KEY: '', PORT: String(port), ANTHROPIC_API_KEY: '', ANTHROPIC_AUTH_TOKEN: '', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; if (out.includes('running')) resolve({ p, out: () => out, err: () => err, port, base: `http://localhost:${port}` }); });
    p.stderr.on('data', (d) => { err += d; });
    p.on('exit', (c) => { if (!out.includes('running')) reject(new Error('server exited ' + c + ': ' + err)); });
  });
}
export const stop = (s) => new Promise((r) => { if (s.p.exitCode !== null) return r(); s.p.once('exit', r); s.p.kill(); });

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
