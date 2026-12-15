// SQLite store (node:sqlite, Node 22.13+). Holds only the daily AI usage counters; Orbit has no accounts.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FILE = process.env.ORBIT_DB_FILE || path.join(HERE, '..', 'data', 'orbit.db');
fs.mkdirSync(path.dirname(FILE), { recursive: true, mode: 0o700 });
const db = new DatabaseSync(FILE);
db.exec(`
PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS usage(day TEXT NOT NULL, scope TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(day, scope));
`);
const q = (sql) => db.prepare(sql);

// ----- AI usage budget (per UTC day) -----
const day = () => new Date().toISOString().slice(0, 10);
export function spend(scope, limit) { // true when allowed (and counted)
  if (!(limit > 0)) return false;
  return q('INSERT INTO usage(day,scope,n) VALUES(?,?,1) ON CONFLICT(day,scope) DO UPDATE SET n=n+1 WHERE n<?').run(day(), scope, limit).changes > 0;
}
export const refund = (scope) => { q('UPDATE usage SET n=n-1 WHERE day=? AND scope=? AND n>0').run(day(), scope); };

export const sweep = () => { q('DELETE FROM usage WHERE day<?').run(new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)); };
sweep();
setInterval(sweep, 10 * 60_000).unref();
export const close = () => db.close();
