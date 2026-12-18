// Central configuration, read once from the environment.
const env = process.env;
export const PORT = Number(env.PORT) || 3000;
export const BASE = (env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
export const SECURE = BASE.startsWith('https://');
export const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(BASE);
export const IS_TEST = env.NODE_ENV === 'test';
// "Production" = anything that is not plain-http localhost.
export const IS_PROD = env.NODE_ENV === 'production' || (!LOCAL && !IS_TEST);
export const TRUST_PROXY = env.TRUST_PROXY === '1';
// Dev mode (plain-http localhost) listens on 127.0.0.1 only. Production listens on all interfaces unless HOST says otherwise.
export const HOST = env.HOST || (IS_PROD ? '0.0.0.0' : '127.0.0.1');
export const isLoopback = (h) => /^(localhost|127\.\d+\.\d+\.\d+|::1|\[::1\])$/.test(h);
