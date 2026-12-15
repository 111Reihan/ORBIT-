// Starts a throw-away server (temp database, dev mail printed to a log) and runs the browser test against it.
// Needs: pip install playwright && playwright install chromium. Optional: npm i --no-save axe-core (adds accessibility scans).
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-e2e-'));
const log = path.join(tmp, 'server.log'), port = 3400 + Math.floor(Math.random() * 400);
const out = fs.openSync(log, 'a');
const srv = spawn('node', ['--no-warnings', 'server.js'], { cwd: root, stdio: ['ignore', out, out], env: { ...process.env, NODE_ENV: 'test', GEMINI_API_KEY: '', GOOGLE_API_KEY: '', PORT: String(port), ORBIT_DB_FILE: path.join(tmp, 'e2e.db'), ANTHROPIC_API_KEY: '' } });
for (let i = 0; i < 50 && !fs.readFileSync(log, 'utf8').includes('running'); i++) await new Promise((r) => setTimeout(r, 100));
const axe = path.join(root, 'node_modules', 'axe-core', 'axe.min.js');
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const r = spawnSync(python, [path.join(root, 'tools', 'e2e.py'), `http://localhost:${port}`], { stdio: 'inherit', env: { ...process.env, ORBIT_LOG: log, ...(fs.existsSync(axe) ? { AXE_PATH: axe } : {}) } });
if (srv.exitCode === null) {
  await new Promise((resolve) => { srv.once('exit', resolve); srv.kill(); });
}
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(r.status ?? 1);
