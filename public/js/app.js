// Shared shell: state storage, navigation, toasts, AI/demo coaching helper.
(function (g) {
  const KEY = 'orbit.v2';
  const D = g.OrbitData, E = g.OrbitEngine;

  const defaults = () => ({
    v: 2, onboarded: false, assessed: false, career: null, startedAt: null,
    profile: { name: '', study: '', year: '', interests: [], style: { analytical: 3, creative: 3, social: 3, technical: 3 }, hours: 5, weeks: 24 },
    skills: {}, done: {}, activity: {}, notes: [], exams: [], projects: {}, updatedAt: 0,
  });

  let mem = null; // fallback if localStorage is blocked
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) { const s = JSON.parse(raw); if (s && s.v === 2) return Object.assign(defaults(), s, { profile: Object.assign(defaults().profile, s.profile) }); }
    } catch (e) { /* ignore corrupt or blocked storage */ }
    return mem || defaults();
  }
  let state = load();
  function save(patch) {
    if (typeof patch === 'function') patch(state); else if (patch) Object.assign(state, patch);
    state.updatedAt = Date.now();
    pushSoon();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { mem = state; }
    return state;
  }
  function reset() { user = null; state = defaults(); try { localStorage.removeItem(KEY); } catch (e) { mem = null; } }
  // ----- account + sync (only when signed in; guests stay local) -----
  // The server keeps one revision number per account. A save is accepted only if it was based on the latest revision;
  // otherwise the server answers 409 with its copy, we merge the two and try again. Nothing is silently overwritten.
  let user = null, syncT, rev = 0, synced = false, dirty = false;
  const H = { 'Content-Type': 'application/json', 'X-Orbit': '1' };
  const sig = (s) => JSON.stringify(Object.assign({}, s, { updatedAt: 0 }));
  const hasContent = (s) => Boolean(s && (s.onboarded || s.assessed || s.career || Object.keys(s.done || {}).length || (s.exams || []).length || Object.keys(s.activity || {}).length));
  function mergeStates(local, remote, first) {
    // Newest save wins for profile, ratings and ticked tasks. First sync of a browser: the account wins instead, so a guest session cannot wipe it.
    const localWins = !first && (local.updatedAt || 0) >= (remote.updatedAt || 0);
    const base = JSON.parse(JSON.stringify(localWins ? local : remote)), other = localWins ? remote : local;
    base.activity = Object.assign({}, other.activity); for (const [d, n] of Object.entries((localWins ? local : remote).activity || {})) base.activity[d] = Math.max(Number(base.activity[d]) || 0, Number(n) || 0);
    const ex = new Map(); for (const e of [...(other.exams || []), ...(base.exams || [])]) ex.set(e.t + ':' + e.total + ':' + e.correct, e);
    base.exams = [...ex.values()].sort((x, y) => x.t - y.t).slice(-60);
    const nt = new Map(); for (const n of [...(base.notes || []), ...(other.notes || [])]) nt.set(n.t + ':' + n.text, n);
    base.notes = [...nt.values()].sort((x, y) => y.t - x.t).slice(0, 100);
    base.projects = Object.assign({}, other.projects, base.projects);
    if (first) { base.done = Object.assign({}, local.done, remote.done); }
    base.updatedAt = Math.max(local.updatedAt || 0, remote.updatedAt || 0);
    return Object.assign(defaults(), base, { profile: Object.assign(defaults().profile, base.profile) });
  }
  const persistLocal = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { mem = state; } };
  function pushSoon() {
    if (!user) return;
    if (!synced) { dirty = true; return; }
    clearTimeout(syncT); syncT = setTimeout(() => push(0), 700);
  }
  async function push(tries) {
    if (!user) return;
    try {
      const r = await fetch('/api/data', { method: 'PUT', headers: H, body: JSON.stringify({ data: state, baseRev: rev }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) { rev = j.rev; return; }
      if (r.status === 409 && tries < 3) {
        rev = j.rev;
        if (j.data) { const m = mergeStates(state, j.data, false); if (sig(m) !== sig(state)) { state = m; persistLocal(); toast('Updated from another device. Reload to see it.'); } }
        return push(tries + 1);
      }
    } catch (e) { /* offline: the next save retries */ }
  }
  const mePromise = fetch('/api/me', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : { user: null })).catch(() => ({ user: null }));
  async function syncDown() {
    const me = await mePromise; user = me.user;
    if (!user) return;
    try {
      const r = await fetch('/api/data', { cache: 'no-store' }); if (!r.ok) return;
      const j = await r.json(); rev = j.rev;
      let first = true; try { first = localStorage.getItem('orbit.uid') !== user.id; } catch (e) { /* ignore */ }
      if (j.data && hasContent(j.data)) {
        const m = hasContent(state) ? mergeStates(state, j.data, first) : Object.assign(defaults(), j.data, { profile: Object.assign(defaults().profile, j.data.profile) });
        const changed = sig(m) !== sig(state), needPush = sig(m) !== sig(j.data);
        state = m; persistLocal();
        try { localStorage.setItem('orbit.uid', user.id); } catch (e) { /* ignore */ }
        synced = true;
        if (needPush || dirty) await push(0);
        if (changed) location.reload();
      } else {
        synced = true;
        try { localStorage.setItem('orbit.uid', user.id); } catch (e) { /* ignore */ }
        if (hasContent(state) || dirty) await push(0);
      }
    } catch (e) { /* offline: keep local copy */ }
  }
  async function logout() {
    try { const r = await fetch('/api/auth/logout', { method: 'POST', headers: H, body: '{}' }); await r.text(); } catch (e) { /* ignore */ } // read the body so leaving the page cannot cut the request short
    try { localStorage.removeItem('orbit.uid'); } catch (e) { /* ignore */ }
    reset(); location.href = 'index.html';
  }

  const today = () => new Date().toISOString().slice(0, 10);
  function markActive() { save((s) => { s.activity[today()] = (Number(s.activity[today()]) || 0) + 1; }); }
  function streak() {
    let n = 0; const d = new Date();
    if (!state.activity[d.toISOString().slice(0, 10)]) d.setDate(d.getDate() - 1);
    while (state.activity[d.toISOString().slice(0, 10)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  let toastT;
  function toast(msg) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show'); clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), 2600);
  }

  // Bars, logo sizes and phase colours are set through the style API from data-* attributes, so the page needs no inline style="" (CSP: style-src 'self').
  const NUM = /^\d{1,4}$/, COLOR = /^(var\(--[a-z-]+\)|#[0-9a-f]{3,8})$/i;
  function paintOne(el) {
    const w = el.getAttribute('data-w'), sz = el.getAttribute('data-s'), bg = el.getAttribute('data-bg');
    if (w !== null && NUM.test(w)) el.style.width = Math.min(100, Number(w)) + '%';
    if (sz !== null && NUM.test(sz)) { el.style.width = sz + 'px'; el.style.height = sz + 'px'; }
    if (bg !== null && COLOR.test(bg)) el.style.background = bg;
  }
  const paint = (root) => { if (root.nodeType !== 1) return; if (root.matches('[data-w],[data-s],[data-bg]')) paintOne(root); root.querySelectorAll('[data-w],[data-s],[data-bg]').forEach(paintOne); };
  new MutationObserver((list) => { for (const m of list) m.addedNodes.forEach(paint); }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', () => paint(document.body));

  // [href, label, glyph] is a plain link; [group, [[href, label, glyph, hint], ...]] is a dropdown.
  const NAV = [
    ['index.html', 'Home', 'house'],
    ['Explore', [['careers.html', 'Career paths', 'compass', 'Careers ranked by fit'], ['gaps.html', 'Skills to develop', 'target', 'Your gaps for a chosen career']]],
    ['Assess', [['assessment.html', 'Skill assessment', 'clipboard-list', 'Rate what you can do today'], ['exam.html', 'Exams', 'square-pen', 'Quizzes from your goal']]],
    ['roadmap.html', 'Plan', 'list-checks'],
    ['settings.html', 'Settings', 'settings'],
  ];
  // Orbit symbol: a ring with a dot circling it, the same ring the opening animation dives through.
  const MARK = '<svg class="mark" viewBox="0 0 32 32" width="26" height="26" aria-hidden="true" focusable="false"><circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" stroke-width="3"/><g class="mk-orb"><circle cx="16" cy="2.8" r="2.6" fill="currentColor"/></g></svg>';

  // Bottom-left profile: a round button that grows upward into a menu (account, settings, privacy).
  function renderProfile() {
    const I = g.OrbitIcons, layout = $('.layout');
    if (!layout) return;
    let pf = $('#profile');
    const wasOpen = !!pf && pf.classList.contains('open');
    if (!pf) { pf = document.createElement('div'); pf.id = 'profile'; layout.appendChild(pf); wireProfile(pf); }
    const name = user ? user.name : state.profile.name || 'Guest';
    const ic = (n) => `<span class="pf-ic" aria-hidden="true">${I.glyph(n, 16)}</span>`;
    pf.innerHTML = `<div class="pf-box"><button id="pfBtn" class="pf-btn" type="button" aria-expanded="false" aria-controls="pfList" aria-label="Account menu for ${esc(name)}"><span class="avatar" aria-hidden="true">${esc(name[0].toUpperCase())}</span><span class="pf-who"><b>${esc(name)}</b><small>${user ? 'Signed in · progress saved' : 'Guest · saved on this device only'}</small></span></button>
      <ul id="pfList" class="pf-list">
        <li><a class="pf-link" href="settings.html"${page0 === 'settings' ? ' aria-current="page"' : ''}>${ic('user')}Profile</a></li>
        <li><a class="pf-link" href="progress.html"${page0 === 'progress' ? ' aria-current="page"' : ''}>${ic('chart-no-axes-column')}Progress</a></li>
        <li><a class="pf-link" href="portfolio.html"${page0 === 'portfolio' ? ' aria-current="page"' : ''}>${ic('briefcase')}Portfolio</a></li>
        <li>${user ? `<button id="logoutBtn" class="pf-link" type="button">${ic('log-out')}Sign out</button>` : `<a class="pf-link" href="login.html">${ic('log-in')}Sign in to save</a>`}</li>
      </ul></div>`;
    glide($('#pfList'), 'li');
    const lb = $('#logoutBtn'); if (lb) lb.addEventListener('click', logout);
    if (wasOpen) setProfile(true);
  }
  const page0 = document.body.dataset.page;
  function setProfile(on) {
    const pf = $('#profile'), btn = $('#pfBtn'), list = $('#pfList'); if (!pf || !btn) return;
    pf.classList.toggle('open', on); btn.setAttribute('aria-expanded', String(on));
    if (on) pf.style.setProperty('--h', (btn.offsetHeight + list.offsetHeight + 2) + 'px');
  }
  function wireProfile(pf) {
    pf.addEventListener('click', (e) => { if (e.target.closest('#pfBtn')) setProfile(!pf.classList.contains('open')); });
    document.addEventListener('pointerdown', (e) => { if (!pf.contains(e.target)) setProfile(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pf.classList.contains('open')) { setProfile(false); const b = $('#pfBtn'); if (b) b.focus(); } });
    pf.addEventListener('focusout', (e) => { if (!pf.contains(e.relatedTarget)) setProfile(false); });
  }
  const GUEST_SKIP = ['index', 'onboarding', 'settings', 'login'];
  function renderShell() {
    const page = document.body.dataset.page;
    const nav = $('#nav');
    if (!nav) return;
    const I = g.OrbitIcons;
    const cur = (href) => (href.startsWith(page) ? ' aria-current="page"' : '');
    const link = ([href, label]) => `<li><a class="dd-link" href="${href}"${cur(href)}>${label}</a></li>`;
    const group = ([name, rows], i) => `<li class="dd-item"><button class="dd-btn" type="button" aria-expanded="false" aria-controls="dd${i}"${rows.some((r) => r[0].startsWith(page)) ? ' aria-current="true"' : ''}>${name}</button>
      <div class="dd-panel" id="dd${i}"><ul>${rows.map(([href, label, ic, hint]) => `<li><a class="dd-row" href="${href}"${cur(href)}><span class="dd-ic" aria-hidden="true">${I.glyph(ic, 18)}</span><span><b>${label}</b><small>${hint}</small></span></a></li>`).join('')}</ul></div></li>`;
    nav.innerHTML = `<a class="brand" href="index.html"><span class="brand-icon" aria-hidden="true">${MARK}</span>orbit</a>
      <nav aria-label="Main"><ul class="dd">${NAV.map((n, i) => (typeof n[1] === 'string' ? link(n) : group(n, i))).join('')}</ul></nav>`;
    wireNav(nav);
    renderProfile(); mePromise.then((m) => { if (m.user && !user) user = m.user; renderProfile(); });
    syncDown();
    const bar = $('#topbar');
    if (bar) bar.setAttribute('role', 'region'), bar.setAttribute('aria-label', 'Page tools'); // a landmark, so the breadcrumb is not loose content
    if (bar) bar.innerHTML = `<span class="crumb">Orbit / <b>${esc(document.title.split('·')[0].trim())}</b></span>`;
    // Guests can use every page. Only a gentle, optional hint is shown on pages that personalise.
    const head = $('.page-head');
    if (head && !state.onboarded && !GUEST_SKIP.includes(page)) head.insertAdjacentHTML('afterend', '<div class="notice guest-note">You are exploring as a guest, so results use neutral defaults. <a href="onboarding.html">Personalise in 2 minutes</a> or <a href="login.html">sign in</a> to save your progress. Both are optional.</div>');
  }

  let statusP;
  function status() {
    if (!statusP) statusP = fetch('/api/status', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : { ai: false })).catch(() => ({ ai: false }));
    return statusP;
  }

  // Ask for coaching. Returns { source: 'ai'|'demo', result, note? }. Never throws.
  async function coach(task, question) {
    const s = await status(); await mePromise;
    if (s.ai) {
      try {
        const r = await fetch('/api/coach', { method: 'POST', headers: H, body: JSON.stringify(E.makeCoachPayload(state, task, question)) });
        const j = await r.json();
        if (r.ok && j.result) return { source: 'ai', model: j.model, result: j.result };
        return { source: 'demo', result: E.demoAdvice(state, task), note: j.error || 'AI unavailable.' };
      } catch (e) { return { source: 'demo', result: E.demoAdvice(state, task), note: 'Could not reach the AI service.' }; }
    }
    return { source: 'demo', result: E.demoAdvice(state, task) };
  }

  // Chat with the buddy. history = [{role,content}] ending with the student's question. Never throws.
  // Returns { source: 'ai'|'demo', text, chips?, note? }.
  async function buddy(history, files) {
    const question = history.length ? history[history.length - 1].content : '';
    const withFiles = files && files.length;
    const demo = (note) => Object.assign({ source: 'demo', note: withFiles ? 'I can only read files when the AI is on.' + (note ? ' ' + note : '') : note }, E.buddyReply(state, question));
    const s = await status(); await mePromise;
    if (!s.ai) return demo('');
    try {
      const r = await fetch('/api/chat', { method: 'POST', headers: H, body: JSON.stringify({ messages: history.slice(-10), context: E.makeCoachPayload(state, 'career_advice'), files: withFiles ? files : undefined }) });
      const j = await r.json();
      if (r.ok && j.reply) return { source: 'ai', text: j.reply, chips: [] };
      return demo(j.error || 'AI unavailable. Using simple rules instead.');
    } catch (e) { return demo('Could not reach the AI service. Using simple rules instead.'); }
  }

  function coachHTML(c) {
    const r = c.result;
    const tag = c.source === 'ai' ? `<span class="badge ai">AI-generated by Gemini</span>` : `<span class="badge demo">Demo mode: rule-based text, not AI</span>`;
    const list = (a) => (a && a.length ? '<ul>' + a.map((x) => `<li>${esc(x)}</li>`).join('') + '</ul>' : '');
    return `<div class="coach">${tag}${c.note ? `<p class="muted small">${esc(c.note)}</p>` : ''}<h3>${esc(r.headline)}</h3>
      ${(r.explanations || []).map((e) => `<div class="why"><b>${esc(e.title)}</b><p>${esc(e.detail)}</p></div>`).join('')}
      ${r.next_steps?.length ? '<h4>Next steps</h4>' + list(r.next_steps) : ''}${r.watch_outs?.length ? '<h4>Keep in mind</h4>' + list(r.watch_outs) : ''}</div>`;
  }

  // Wires up a "Get coaching" button + container on a page.
  function wireCoach(btnSel, outSel, task) {
    const btn = $(btnSel), out = $(outSel);
    if (!btn || !out) return;
    btn.addEventListener('click', async () => {
      btn.disabled = true; const old = btn.textContent; btn.textContent = 'Thinking…';
      out.setAttribute('aria-busy', 'true');
      const c = await coach(task);
      out.innerHTML = coachHTML(c); out.removeAttribute('aria-busy');
      btn.disabled = false; btn.textContent = old;
    });
  }

  const bar = (pct, cls) => `<div class="bar" role="img" aria-label="${pct}%"><div class="fill ${cls || ''}" data-w="${pct}"></div></div>`;

  // Career-readiness card (rule-based). Shared by Home and Progress.
  function readyCard(s) {
    const E = g.OrbitEngine, road = E.buildRoadmap(s), r = E.readiness(s, road);
    const tag = '<span class="badge demo">Rule-based estimate, not AI</span>';
    if (!r) return `<section class="card"><h2>Career readiness</h2>${tag}<p class="muted">Choose a career to see how ready you are for it.</p><a class="btn" href="careers.html">Choose a career</a></section>`;
    if (r.score === null) return `<section class="card"><h2>Career readiness: ${esc(r.career)}</h2>${tag}<p class="muted">${esc(r.next)}</p><a class="btn" href="assessment.html">Rate my skills</a></section>`;
    return `<section class="card"><h2>Career readiness: ${esc(r.career)}</h2>${tag}
      <div class="ready-ring u-mt12"><span class="ready-num">${r.score}<small>/100</small></span><div><b>${esc(r.label)}</b><p class="muted small u-m0">${esc(r.next)}</p></div></div>
      <div class="ready-parts">${r.parts.map((p) => `<div><div class="row"><span>${esc(p.label)}</span><span>${p.pct === null ? 'not measured yet' : p.pct + '%'}</span></div>${p.pct === null ? '' : bar(p.pct)}</div>`).join('')}</div>
      <p class="muted small u-m0">Weights: skills 50%, roadmap 30%, exams 20%. Targets are illustrative entry-level goals, so this is a guide, not a hiring prediction.</p></section>`;
  }
  // Click ripple for every .btn: sets the pointer position, CSS draws the wave.
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('.btn'); if (!b || b.disabled) return;
    const r = b.getBoundingClientRect();
    b.style.setProperty('--rx', `${e.clientX - r.left}px`); b.style.setProperty('--ry', `${e.clientY - r.top}px`);
    b.classList.remove('rip'); void b.offsetWidth; b.classList.add('rip');
    b.addEventListener('animationend', () => b.classList.remove('rip'), { once: true });
  });
  // Vanilla version of a shared-layout hover pill: one element glides to whichever item is hovered or focused.
  function glide(root, sel) {
    const pill = document.createElement('span'); pill.className = 'glide-pill'; pill.setAttribute('aria-hidden', 'true'); root.prepend(pill);
    const to = (el) => { pill.style.setProperty('--x', el.offsetLeft + 'px'); pill.style.setProperty('--y', el.offsetTop + 'px'); pill.style.setProperty('--w', el.offsetWidth + 'px'); pill.style.setProperty('--h', el.offsetHeight + 'px'); pill.classList.add('on'); };
    const hide = () => pill.classList.remove('on');
    root.addEventListener('pointerover', (e) => { const el = e.target.closest(sel); if (el && root.contains(el)) to(el); });
    root.addEventListener('focusin', (e) => { const el = e.target.closest(sel); if (el) to(el); });
    root.addEventListener('pointerleave', hide); root.addEventListener('focusout', (e) => { if (!root.contains(e.relatedTarget)) hide(); });
  }
  // Open one popover at a time: hover or focus opens, Esc or outside click closes, click toggles (touch). Keeps it on screen.
  function popovers(root, itemSel, btnSel, panelSel) {
    const items = [...root.querySelectorAll(itemSel)];
    const set = (it, on) => {
      const b = it.querySelector(btnSel); if (!b) return;
      if (on) items.forEach((o) => o !== it && set(o, false));
      b.setAttribute('aria-expanded', String(on)); it.classList.toggle('open', on);
      const pn = it.querySelector(panelSel); if (on && pn) { pn.style.setProperty('--shift', '0px'); const r = pn.getBoundingClientRect(), vw = document.documentElement.clientWidth; pn.style.setProperty('--shift', (r.left < 8 ? 8 - r.left : r.right > vw - 8 ? vw - 8 - r.right : 0) + 'px'); }
    };
    items.forEach((it) => {
      it.addEventListener('pointerenter', (e) => e.pointerType !== 'touch' && set(it, true));
      it.addEventListener('pointerleave', (e) => e.pointerType !== 'touch' && !it.contains(document.activeElement) && set(it, false));
      it.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) set(it, true); }); // keyboard only: a mouse or tap click toggles below
      let touch = false; it.addEventListener('pointerdown', (e) => { touch = e.pointerType === 'touch'; });
      it.addEventListener('focusout', (e) => { if (!it.contains(e.relatedTarget)) set(it, false); });
      const b = it.querySelector(btnSel); if (b) b.addEventListener('click', (e) => set(it, e.detail === 0 || touch ? b.getAttribute('aria-expanded') !== 'true' : true));
    });
    document.addEventListener('pointerdown', (e) => { if (!root.contains(e.target)) items.forEach((o) => set(o, false)); });
    document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; const it = items.find((o) => o.classList.contains('open')); if (it) { const had = it.contains(document.activeElement); set(it, false); if (had) it.querySelector(btnSel).focus(); } });
  }
  function wireNav(nav) { const ul = nav.querySelector('.dd'); glide(ul, '.dd-link, .dd-btn'); popovers(ul, '.dd-item', '.dd-btn', '.dd-panel'); }
  g.Orbit = { mark: MARK, glide, popovers, readyCard, get state() { return state; }, get user() { return user; }, logout, ready: mePromise, save, reset, markActive, streak, esc, $, $$, toast, coach, buddy, coachHTML, wireCoach, bar, status };
  document.addEventListener('DOMContentLoaded', () => {
    renderShell();
    if (document.body.dataset.page !== 'login') { const sc = document.createElement('script'); sc.src = 'js/buddy.js'; sc.defer = true; document.body.appendChild(sc); } // cat helper, loaded after the shell (not on the sign-in page)
    const sk = document.createElement('script'); sk.src = 'js/sky.js'; sk.defer = true; document.body.appendChild(sk); // night-sky background
  });
})(window);
