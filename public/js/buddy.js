// Orbit Buddy: a small cat in a corner. Click it and a chat panel docks on the right, beside the page instead of over it.
// Students can type a doubt, attach files (photos, PDFs, text and code), paste or drop them in, or dictate by voice.
// The cat can be dragged or nudged with the arrow keys; its place is remembered in this browser.
// Answers come from Gemini when the server has a key and the student is signed in; otherwise from simple rules (labelled).
(function (g) {
  'use strict';
  const O = g.Orbit;
  if (!O || document.getElementById('buddy')) return;
  const { esc } = O;
  const PREFS = 'orbit.buddy', CHAT = 'orbit.buddy.chat', OPEN = 'orbit.buddy.open';
  const CAT_PX = 60, MARGIN = 12;
  const MAX_FILES = 3, MAX_PDF = 1_000_000, MAX_TEXT = 200_000, MAX_TOTAL = 2_200_000, TEXT_CHARS = 12000, MAX_CHARS = 1500;
  const TEXT_EXT = /\.(txt|md|csv|tsv|json|js|ts|jsx|tsx|py|java|c|cc|cpp|h|cs|go|rs|php|rb|swift|kt|html|css|sql|xml|yml|yaml|sh|r|ipynb|log)$/i;
  const read = (store, k, d) => { try { const v = JSON.parse(store.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } };
  const write = (store, k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch (e) { /* storage may be blocked */ } };

  const prefs = Object.assign({ right: 20, bottom: 20 }, read(localStorage, PREFS, {}));
  let history = read(sessionStorage, CHAT, []);
  if (!Array.isArray(history)) history = [];
  history = history.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').slice(-30)
    .map((m) => Object.assign({}, m, { names: Array.isArray(m.names) ? m.names.slice(0, MAX_FILES).map(String) : [] }));
  let busy = false, dragMoved = false, mode = { ai: false, signedIn: false }, files = [], rec = null, errTimer = 0;

  const CAT = '<img src="img/buddy.jpg" alt="" width="256" height="256" draggable="false">';
  const ico = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
  const ICON = {
    clip: ico('<path d="M21 12.5 12.5 21a5.5 5.5 0 0 1-7.8-7.8l9-9a3.7 3.7 0 0 1 5.2 5.2l-9 9a1.8 1.8 0 0 1-2.6-2.6l8.3-8.3"/>'),
    mic: ico('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'),
    send: ico('<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>'),
    close: ico('<path d="M18 6 6 18M6 6l12 12"/>'),
  };

  const root = document.createElement('div');
  root.id = 'buddy';
  root.innerHTML = `
    <section id="bdPanel" class="bd-panel" role="dialog" aria-label="Orbit Buddy chat" hidden>
      <header class="bd-head">
        <span class="bd-mini" aria-hidden="true">${CAT}</span>
        <span class="bd-title"><b>Orbit Buddy</b><span id="bdMode" class="badge demo">Checking…</span></span>
        <button id="bdClose" class="bd-ib" type="button" aria-label="Close chat" title="Close">${ICON.close}</button>
      </header>
      <div id="bdLog" class="bd-log" role="log" aria-live="polite" aria-label="Chat messages" tabindex="0"></div>
      <p id="bdErr" class="bd-err" role="status"></p>
      <ul id="bdFiles" class="bd-files" aria-label="Attached files"></ul>
      <form id="bdForm" class="bd-form" autocomplete="off">
        <input id="bdPick" type="file" class="sr-only" tabindex="-1" aria-hidden="true" multiple accept="image/*,application/pdf,text/*,.md,.csv,.json,.py,.js,.java,.c,.cpp,.sql,.html,.css">
        <button id="bdAttach" class="bd-ib" type="button" aria-label="Attach a photo, PDF or text file" title="Attach a file">${ICON.clip}</button>
        <label for="bdInput" class="sr-only">Ask Orbit Buddy a question</label>
        <textarea id="bdInput" rows="1" maxlength="${MAX_CHARS}" placeholder="Ask a doubt or attach a file"></textarea>
        <button id="bdMic" class="bd-ib" type="button" aria-label="Speak your question" aria-pressed="false" title="Speak" hidden>${ICON.mic}</button>
        <button id="bdSend" class="bd-send" type="submit" aria-label="Send" title="Send">${ICON.send}</button>
      </form>
    </section>
    <button id="bdCat" class="bd-cat" type="button" aria-expanded="false" aria-controls="bdPanel" aria-label="Chat with Orbit Buddy, the cat helper">${CAT}</button>`;
  document.body.appendChild(root);

  const $ = (s) => root.querySelector(s);
  const panel = $('#bdPanel'), cat = $('#bdCat'), log = $('#bdLog'), input = $('#bdInput'), form = $('#bdForm');
  const tray = $('#bdFiles'), errEl = $('#bdErr'), pick = $('#bdPick'), mic = $('#bdMic'), send = $('#bdSend');

  // ----- the cat: position, drag, keys -----
  function place() {
    const maxR = Math.max(MARGIN, innerWidth - CAT_PX - MARGIN), maxB = Math.max(MARGIN, innerHeight - CAT_PX - MARGIN);
    prefs.right = Math.min(maxR, Math.max(MARGIN, Math.round(prefs.right)));
    prefs.bottom = Math.min(maxB, Math.max(MARGIN, Math.round(prefs.bottom)));
    root.style.right = prefs.right + 'px'; root.style.bottom = prefs.bottom + 'px';
  }
  const save = () => write(localStorage, PREFS, { right: prefs.right, bottom: prefs.bottom });
  let drag = null;
  cat.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, right: prefs.right, bottom: prefs.bottom, id: e.pointerId }; dragMoved = false;
    try { cat.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  cat.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!dragMoved && Math.hypot(dx, dy) < 6) return;
    dragMoved = true; root.classList.add('bd-dragging');
    prefs.right = drag.right - dx; prefs.bottom = drag.bottom - dy; place();
  });
  const endDrag = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    drag = null; root.classList.remove('bd-dragging');
    if (dragMoved) save();
  };
  cat.addEventListener('pointerup', endDrag); cat.addEventListener('pointercancel', endDrag);
  cat.addEventListener('click', () => { if (dragMoved) { dragMoved = false; return; } setOpen(true); });
  cat.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 60 : 20, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault(); prefs.right -= d[0] * step; prefs.bottom -= d[1] * step; place(); save();
  });
  addEventListener('resize', place);

  // ----- chat log -----
  function addMsg(role, text, src, names, quiet) {
    const m = document.createElement('div');
    m.className = 'bd-msg ' + (role === 'user' ? 'me' : 'bot');
    if (names && names.length) { // file names as plain text chips; the files themselves are never kept
      const u = document.createElement('ul'); u.className = 'bd-att';
      names.forEach((n) => { const li = document.createElement('li'); li.textContent = n; u.appendChild(li); });
      m.appendChild(u);
    }
    if (!quiet) { const t = document.createElement('p'); t.textContent = text; m.appendChild(t); } // text only: never HTML
    if (role !== 'user' && src === 'demo') { const s = document.createElement('small'); s.className = 'bd-src'; s.textContent = 'Rule-based, not AI'; m.appendChild(s); }
    log.appendChild(m); log.scrollTop = log.scrollHeight;
    return m;
  }
  const GREETING = 'Meow! Ask me about careers, skills, study doubts or Orbit.';
  function render() {
    log.innerHTML = '';
    addMsg('assistant', GREETING);
    history.forEach((m) => addMsg(m.role, m.content, m.src, m.names, m.auto));
  }

  // ----- attachments -----
  function showErr(msg) { errEl.textContent = msg; clearTimeout(errTimer); errTimer = setTimeout(() => { errEl.textContent = ''; }, 5000); }
  const b64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = no; r.readAsDataURL(blob); });
  async function toAttachment(f) {
    const name = (f.name || 'photo').slice(0, 80);
    if (/^image\/(png|jpe?g|webp|gif)$/.test(f.type)) { // shrink photos so a phone picture stays small
      const bmp = await createImageBitmap(f), k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
      if (!blob) throw new Error('image');
      return { name, type: 'image/jpeg', data: await b64(blob) };
    }
    if (f.type === 'application/pdf' || /\.pdf$/i.test(name)) {
      if (f.size > MAX_PDF) throw new Error('PDF is over 1 MB');
      return { name, type: 'application/pdf', data: await b64(f) };
    }
    if (f.type.startsWith('text/') || TEXT_EXT.test(name)) {
      if (f.size > MAX_TEXT) throw new Error('File is over 200 KB');
      const text = (await f.text()).slice(0, TEXT_CHARS); // shortcut: only the start of long files is read, raise TEXT_CHARS if students need more
      if (text.includes('\u0000')) throw new Error('Unsupported file');
      return { name, type: 'text', text };
    }
    throw new Error('Unsupported file');
  }
  const weight = (a) => (a.data ? a.data.length : 0);
  async function addFiles(list) {
    for (const f of Array.from(list || [])) {
      if (files.length >= MAX_FILES) return showErr('Up to 3 files per message');
      try {
        const a = await toAttachment(f);
        if (files.reduce((n, x) => n + weight(x), weight(a)) > MAX_TOTAL) return showErr('Files are too large together');
        files.push(a); renderTray();
      } catch (e) { showErr(e && e.message && e.message !== 'image' ? e.message : 'Could not read ' + (f.name || 'that file')); }
    }
  }
  function renderTray() {
    tray.innerHTML = files.map((f, i) => `<li class="bd-file"><span>${esc(f.name)}</span><button type="button" data-rm="${i}" aria-label="Remove ${esc(f.name)}">×</button></li>`).join('');
    tray.hidden = !files.length;
  }
  tray.addEventListener('click', (e) => { const b = e.target.closest('[data-rm]'); if (b) { files.splice(Number(b.dataset.rm), 1); renderTray(); input.focus(); } });
  $('#bdAttach').addEventListener('click', () => pick.click());
  pick.addEventListener('change', () => { addFiles(pick.files); pick.value = ''; });
  input.addEventListener('paste', (e) => { const fl = e.clipboardData && e.clipboardData.files; if (fl && fl.length) { e.preventDefault(); addFiles(fl); } });
  const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
  panel.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); panel.classList.add('bd-drop'); } });
  panel.addEventListener('dragleave', (e) => { if (!panel.contains(e.relatedTarget)) panel.classList.remove('bd-drop'); });
  panel.addEventListener('drop', (e) => { if (!hasFiles(e)) return; e.preventDefault(); panel.classList.remove('bd-drop'); addFiles(e.dataTransfer.files); });

  // ----- voice (only where the browser offers it) -----
  const SR = g.SpeechRecognition || g.webkitSpeechRecognition;
  if (SR) {
    mic.hidden = false;
    const stop = () => { rec = null; mic.setAttribute('aria-pressed', 'false'); mic.classList.remove('on'); };
    mic.addEventListener('click', () => {
      if (rec) { rec.stop(); return; }
      const base = input.value.trim();
      try {
        rec = new SR(); rec.lang = navigator.language || 'en-US'; rec.interimResults = false;
        rec.onresult = (e) => { input.value = (base ? base + ' ' : '') + Array.from(e.results).map((r) => r[0].transcript).join(' '); fit(); };
        rec.onend = stop; rec.onerror = () => { stop(); showErr('Voice input is not available'); };
        rec.start(); mic.setAttribute('aria-pressed', 'true'); mic.classList.add('on');
      } catch (e) { stop(); showErr('Voice input is not available'); }
    });
  }

  // ----- sending -----
  function fit() { input.style.setProperty('height', 'auto'); input.style.setProperty('height', Math.min(input.scrollHeight, 130) + 'px'); }
  async function ask(raw) {
    const text = String(raw || '').replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_CHARS);
    if ((!text && !files.length) || busy) return;
    busy = true; if (rec) rec.stop();
    const sent = files, names = sent.map((f) => f.name);
    files = []; renderTray(); input.value = ''; fit(); errEl.textContent = '';
    history.push({ role: 'user', content: text || 'Please explain this file.', names, auto: !text }); addMsg('user', text, '', names, !text);
    const wait = addMsg('assistant', 'Thinking…'); wait.setAttribute('aria-busy', 'true'); send.disabled = true;
    let r;
    try { r = await O.buddy(history.map(({ role, content }) => ({ role, content })), sent); } catch (e) { r = { source: 'demo', text: 'Something went wrong. Please try again.', chips: [] }; }
    wait.remove();
    history.push({ role: 'assistant', content: r.text, src: r.source, names: [] });
    addMsg('assistant', r.text, r.source);
    if (r.note) { const n = document.createElement('p'); n.className = 'muted small bd-note'; n.textContent = r.note; log.lastChild.appendChild(n); }
    history = history.slice(-30); write(sessionStorage, CHAT, history);
    busy = false; send.disabled = false; input.focus();
  }

  // ----- open / close: the panel docks on the right and the page makes room for it -----
  function setOpen(on, quiet) {
    if (on === !panel.hidden) return;
    panel.hidden = !on; cat.setAttribute('aria-expanded', String(on));
    root.classList.toggle('bd-open', on); document.body.classList.toggle('bd-docked', on);
    write(sessionStorage, OPEN, on);
    setTimeout(() => dispatchEvent(new Event('resize')), 360); // pages that size to the window (the home ring) re-measure once the page has moved over
    if (on) { log.scrollTop = log.scrollHeight; if (!quiet) setTimeout(() => input.focus(), 0); } else if (!quiet) cat.focus();
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value); });
  input.addEventListener('input', fit);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(input.value); } });
  $('#bdClose').addEventListener('click', () => setOpen(false));
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) setOpen(false); });

  place(); render(); renderTray();
  if (read(sessionStorage, OPEN, false)) setOpen(true, true);
  O.ready.then(() => O.status()).then((s) => {
    mode = { ai: Boolean(s.ai), signedIn: Boolean(O.user) };
    const b = $('#bdMode'), on = mode.ai;
    b.textContent = on ? 'AI: Gemini' : 'Demo mode';
    b.className = 'badge ' + (on ? 'ai' : 'demo');
    b.title = on ? 'Answers come from Gemini. Attached files are sent to it.' : 'No AI key on this server. Answers come from simple rules, not AI.';
    if (!history.length) render();
  });
})(window);
