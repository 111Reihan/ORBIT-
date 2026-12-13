// Sign-in page: email + password (with email confirmation and reset), or continue as a guest.
(function () {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s) => document.querySelector(s);
  const I = OrbitIcons;
  const params = new URLSearchParams(location.search);
  const next = /^\/[a-z0-9-]+\.html$/.test(params.get('next') || '') ? params.get('next') : '/index.html';
  // Email links look like login.html#verify=TOKEN or #reset=TOKEN. The fragment never reaches server logs; we remove it from the address bar at once.
  const readLink = () => { const hm = /^#(verify|reset)=([A-Za-z0-9_-]{20,100})$/.exec(location.hash); if (hm) history.replaceState(null, '', location.pathname + location.search); return hm ? { kind: hm[1], token: hm[2] } : null; };
  const OAUTH_ERR = { denied: 'Sign-in was cancelled. You can try again or use email.', expired: 'That sign-in took too long or came from another browser. Please try again.', failed: 'Sign-in did not finish. Please try again.', busy: 'Too many attempts. Try again in a minute.', notset: 'That sign-in method is not set up on this server yet. Use email or continue as a guest.' };
  const oauthErr = OAUTH_ERR[params.get('error')] || null;
  if (params.has('error')) { params.delete('error'); history.replaceState(null, '', location.pathname + (params.toString() ? '?' + params : '')); }
  let link = readLink(), mode = link ? link.kind : 'in', flash = oauthErr ? { kind: 'bad', text: oauthErr } : null, pending = '';
  window.addEventListener('hashchange', () => { const l = readLink(); if (l) { link = l; mode = l.kind; flash = null; pending = ''; render(); } }); // link opened in a tab that already shows this page

  async function api(path, body) {
    const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Orbit': '1' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Please try again.'), { code: j.code });
    return j;
  }
  const note = (t, kind) => `<div class="notice ${kind === 'ok' ? 'ok' : 'bad'}" role="${kind === 'ok' ? 'status' : 'alert'}">${esc(t)}</div>`;
  const field = (id, label, inner) => `<div class="field"><label for="${id}">${label}</label><div class="glass">${inner}</div></div>`;
  const pwField = (id, label, auto) => `<div class="field"><label for="${id}">${label}</label><div class="glass pw"><input id="${id}" type="password" autocomplete="${auto}" maxlength="128" placeholder="Enter your password" required><button type="button" class="eye" data-eye="${id}" aria-label="Show password" aria-pressed="false">${I.glyph('eye', 20)}</button></div></div>`;

  const BRAND = {
    google: '<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#1877F2" d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.25h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z"/></svg>',
    apple: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M16.37 1.43c0 1.14-.46 2.22-1.2 3.01-.8.85-2.1 1.5-3.14 1.42-.13-1.1.41-2.25 1.15-3 .83-.86 2.2-1.49 3.19-1.43zM20.5 17.1c-.55 1.27-.82 1.84-1.53 2.96-1 1.56-2.4 3.5-4.14 3.52-1.55.02-1.95-1.01-4.05-1-2.1.01-2.54 1.02-4.09 1-1.74-.02-3.07-1.77-4.07-3.33C-.3 15.9-.6 11.2 1.1 8.6c1.2-1.84 3.1-2.92 4.88-2.92 1.81 0 2.95 1 4.45 1 1.45 0 2.33-1 4.43-1 1.58 0 3.26.86 4.46 2.35-3.92 2.15-3.28 7.76.58 9.07z"/></svg>',
  };
  const SOCIAL = [['google', 'Google'], ['facebook', 'Facebook'], ['apple', 'Apple']];
  const socialHTML = (st) => `<div class="social" role="group" aria-label="Sign in with another account">${SOCIAL.map(([k, n]) => st.oauth && st.oauth[k]
    ? `<a class="social-btn" href="/api/auth/oauth/${k}/start?next=${encodeURIComponent(next)}">${BRAND[k]}<span>Continue with ${n}</span></a>`
    : `<span class="social-btn off" aria-disabled="true" title="${n} sign-in is not set up on this server yet">${BRAND[k]}<span>Continue with ${n}</span></span>`).join('')}</div><div class="or"><span>or use email</span></div>`;

  function formHTML(st) {
    if (mode === 'verify') return `<form id="emailForm" novalidate><p class="muted">Enter the password you chose when you signed up to confirm your email.</p>${pwField('pw', 'Password', 'current-password')}<div id="ferr" class="notice bad" role="alert" hidden></div><button class="btn lg" id="sub" type="submit">Confirm email</button></form>`;
    if (mode === 'forgot') return `<form id="emailForm" novalidate>${field('em', 'Email address', '<input id="em" type="text" inputmode="email" autocomplete="email" maxlength="254" placeholder="Enter your email address" required>')}<div id="ferr" class="notice bad" role="alert" hidden></div><button class="btn lg" id="sub" type="submit">Email me a reset link</button><p class="center muted"><a href="#" data-mode="in">Back to sign in</a></p></form>`;
    if (mode === 'reset') return `<form id="emailForm" novalidate>${pwField('pw', 'New password (8+ characters)', 'new-password')}<div id="ferr" class="notice bad" role="alert" hidden></div><button class="btn lg" id="sub" type="submit">Set new password</button></form>`;
    return `<form id="emailForm" novalidate>
      ${mode === 'up' ? field('nm', 'Name', '<input id="nm" type="text" maxlength="40" autocomplete="name" placeholder="Your name">') : ''}
      ${field('em', 'Email address', '<input id="em" type="text" inputmode="email" autocomplete="email" maxlength="254" placeholder="Enter your email address" required>')}
      ${pwField('pw', 'Password' + (mode === 'up' ? ' (8+ characters)' : ''), mode === 'up' ? 'new-password' : 'current-password')}
      ${mode === 'in' ? '<div class="row between"><label class="check"><input type="checkbox" id="rem" checked> Keep me signed in</label><a href="#" data-mode="forgot">Forgot password?</a></div>' : ''}
      <div id="ferr" class="notice bad" role="alert" hidden></div><div id="resend" hidden><a href="#" id="resendLink">Send the confirmation email again</a></div>
      <button class="btn lg" id="sub" type="submit">${mode === 'in' ? 'Sign in' : 'Create account'}</button></form>`;
  }

  const boot = Promise.all([
    fetch('/api/status', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : { email: false })).catch(() => ({ email: false })), // no server behind this page (static hosting): guests only
    fetch('/api/me', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({ user: null })),
  ]);
  async function render() {
    const v = $('#view');
    const [st, me] = await boot;
    if (me.user) {
      v.innerHTML = `<section class="card login"><a class="brand" href="index.html"><span class="brand-icon" aria-hidden="true">${Orbit.mark}</span>orbit</a><h1>You are signed in</h1><p>Signed in as <b>${esc(me.user.name)}</b>. Your progress saves automatically.</p><a class="btn" href="${esc(next)}">Continue</a></section>`;
      return;
    }
    const emailOn = st.email !== false;
    const title = { in: '<span class="light">Welcome</span> back', up: 'Create your <span class="light">account</span>', forgot: 'Reset your <span class="light">password</span>', reset: 'Choose a new <span class="light">password</span>', verify: 'Confirming your <span class="light">email</span>' }[mode];
    const social = (mode === 'in' || mode === 'up') && !pending ? socialHTML(st) : '';
    const body = pending ? `${note(pending, 'ok')}<p class="center muted"><a href="#" data-mode="in">Back to sign in</a></p>` : social + (emailOn ? formHTML(st) : '<p class="muted">Email sign-in is switched off on this server. Use an account above, or continue as a guest.</p>');
    v.innerHTML = `<div class="split">
      <section class="split-form"><div class="split-in">
        <a class="brand" href="index.html"><span class="brand-icon" aria-hidden="true">${Orbit.mark}</span>orbit</a>
        <h1 class="rise d1">${title}</h1>
        <p class="muted rise d2">Your skills, exam results and roadmap can be saved to your account and follow you across devices. No account is needed to look around.</p>
        ${flash ? note(flash.text, flash.kind) : ''}
        <div class="rise d3">${body}</div>
        ${st.mail === 'console' && emailOn ? '<p class="muted small">Developer mode: no mail server is set, so confirmation and reset emails are printed in the server console.</p>' : ''}
        <a class="btn ghost block rise d6" href="index.html">${I.glyph('user', 16)} Continue as guest</a>
        <p class="muted small rise d6">Guests keep progress in this browser only. Clearing browser data erases it. <a href="privacy.html">Privacy: what we store</a></p>
        ${mode === 'in' || mode === 'up' ? `<p class="center muted rise d7">${mode === 'in' ? 'New to Orbit?' : 'Already have an account?'} <a href="#" data-mode="${mode === 'in' ? 'up' : 'in'}">${mode === 'in' ? 'Create account' : 'Sign in'}</a></p>` : ''}
      </div></section>
      <aside class="split-art" aria-hidden="true">
        <svg class="art" viewBox="0 0 600 600" preserveAspectRatio="xMidYMid slice"><defs><radialGradient id="g1" cx="50%" cy="40%" r="70%"><stop offset="0" stop-color="#8f84f5"/><stop offset="1" stop-color="#2d2680"/></radialGradient></defs><rect width="600" height="600" fill="url(#g1)"/>
          <g fill="none" stroke="#fff" stroke-opacity=".22"><circle cx="300" cy="300" r="70"/><circle cx="300" cy="300" r="130"/><circle cx="300" cy="300" r="190"/><circle cx="300" cy="300" r="250"/></g>
          <circle cx="300" cy="300" r="26" fill="#fff"/>
          <g class="rev rv1"><circle cx="370" cy="300" r="9" fill="#f2b45a"/></g><g class="rev rv2"><circle cx="430" cy="300" r="11" fill="#52d0a6"/></g><g class="rev rv3"><circle cx="490" cy="300" r="8" fill="#fff" fill-opacity=".85"/></g><g class="rev rv4"><circle cx="550" cy="300" r="7" fill="#c8c0ff"/></g></svg>
      </aside></div>`;
    wire(st);
  }

  function go(m) { mode = m; flash = null; pending = ''; render(); }
  function wire() {
    document.querySelectorAll('[data-mode]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); go(a.dataset.mode); }));
    document.querySelectorAll('[data-eye]').forEach((b) => b.addEventListener('click', () => {
      const i = $('#' + b.dataset.eye), on = i.type === 'password'; i.type = on ? 'text' : 'password';
      b.innerHTML = I.glyph(on ? 'eye-off' : 'eye', 20); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Hide password' : 'Show password');
    }));
    const form = $('#emailForm'); if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const ferr = $('#ferr'), btn = $('#sub'); ferr.hidden = true; btn.disabled = true;
      try {
        if (mode === 'in') { await api('/api/auth/login', { email: $('#em').value, password: $('#pw').value, remember: $('#rem').checked }); location.href = next; return; }
        if (mode === 'up') { const j = await api('/api/auth/register', { email: $('#em').value, password: $('#pw').value, name: $('#nm').value }); pending = j.message; render(); return; }
        if (mode === 'forgot') { const j = await api('/api/auth/forgot', { email: $('#em').value }); pending = j.message; render(); return; }
        if (mode === 'verify') { await api('/api/auth/verify', { token: link.token, password: $('#pw').value }); flash = { kind: 'ok', text: 'Email confirmed. You can sign in now.' }; mode = 'in'; render(); return; }
        if (mode === 'reset') { await api('/api/auth/reset', { token: link.token, password: $('#pw').value }); flash = { kind: 'ok', text: 'Password changed. Sign in with the new password.' }; mode = 'in'; render(); return; }
      } catch (x) {
        ferr.textContent = x.message; ferr.hidden = false; btn.disabled = false;
        if (x.code === 'unverified') { const r = $('#resend'); r.hidden = false; $('#resendLink').onclick = async (ev) => { ev.preventDefault(); try { const j = await api('/api/auth/resend', { email: $('#em').value }); ferr.textContent = j.message; } catch (y) { ferr.textContent = y.message; } }; }
      }
    });
  }
  document.addEventListener('DOMContentLoaded', render);
})();
