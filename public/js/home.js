(function () {
  const { esc, $, bar } = Orbit, D = OrbitData, E = OrbitEngine, I = OrbitIcons;
  // The logos are the entry point: hover or focus one to see what it covers and which careers use it.
  const TILES = ['python', 'sql', 'web', 'js', 'react', 'backend', 'git', 'devops', 'ml', 'analytics', 'design', 'excel'];
  const careersFor = (id) => D.CAREERS.filter((c) => c.reqs[id]).sort((x, y) => y.reqs[id] - x.reqs[id]).slice(0, 4);
  const tile = (id) => {
    const sk = D.SKILLS[id], cs = careersFor(id), res = sk.res && sk.res[0];
    return `<li class="tile dd-item"><button class="tile-btn" type="button" aria-expanded="false" aria-controls="tp-${id}" aria-label="${esc(sk.name)}">${I.icon(D.LOGO.skill[id], 64)}</button>
      <div class="tile-pop dd-panel" id="tp-${id}"><h3>${esc(sk.name)}</h3>
        ${cs.length ? `<p class="small muted">Used in</p><div class="tile-careers">${cs.map((c) => `<a href="career.html?id=${esc(c.id)}">${I.icon(D.LOGO.career[c.id], 20)} ${esc(c.title)}</a>`).join('')}</div>` : ''}
        ${res ? `<a class="tile-learn" href="${esc(res.url)}" target="_blank" rel="noopener noreferrer">${esc(res.title)}</a>` : ''}</div></li>`;
  };
  const showcase = (more) => `<section class="orbit-stage${more ? '' : ' lock'}" aria-label="What you can learn with Orbit"><h1 class="sr-only">Orbit</h1>
    <div class="orbit-track" aria-hidden="true"></div><div class="orbit-core" aria-hidden="true">${Orbit.mark}</div>
    <ul class="tiles">${TILES.filter((id) => D.SKILLS[id]).map(tile).join('')}</ul>
    ${more ? '<button class="orbit-more" type="button" aria-label="Go to your dashboard"><i aria-hidden="true"></i></button>' : ''}</section>`;

  // Logos sit on a tilted ring. Scroll, drag or use the arrow keys to spin it; hover or focus a logo for what it covers.
  function wireShowcase(root) {
    const stage = root.querySelector('.orbit-stage'); if (!stage) return;
    const items = [...stage.querySelectorAll('.tile')], btns = items.map((li) => li.querySelector('.tile-btn')), n = items.length;
    const track = stage.querySelector('.orbit-track'), core = stage.querySelector('.orbit-core');
    const scrolls = !stage.classList.contains('lock'); // home dashboard lives below, so the page may scroll
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (d) => d - TAU * Math.round(d / TAU);
    let W = 0, H = 0, tw = 88, ang = 0, vel = 0, goal = null, spread = reduce ? 1 : 0, raf = 0, last = 0, drag = null, started = false, armedAt = 0;
    Orbit.popovers(stage.querySelector('.tiles'), '.tile', '.tile-btn', '.tile-pop');

    function draw() {
      const e = 1 - Math.pow(1 - spread, 3), rx = Math.min(W * 0.4, 560) * e, ry = Math.min(H * 0.3, 300) * e, a0 = ang - (1 - e) * 2.4;
      track.style.setProperty('width', rx * 2 + 'px'); track.style.setProperty('height', ry * 2 + 'px'); track.style.setProperty('opacity', String(e * 0.9));
      core.style.setProperty('--a', ang.toFixed(3) + 'rad');
      for (let i = 0; i < n; i++) {
        const t = a0 + (i * TAU) / n + Math.PI / 2, depth = (Math.sin(t) + 1) / 2, x = W / 2 + rx * Math.cos(t), y = H / 2 + ry * Math.sin(t);
        items[i].style.setProperty('transform', `translate(${(x - tw / 2).toFixed(1)}px,${(y - tw / 2).toFixed(1)}px)`);
        items[i].style.setProperty('z-index', String(Math.round(depth * 100)));
        items[i].classList.toggle('up', y > H / 2); // lower half: the panel opens upward so it stays on screen
        btns[i].style.setProperty('--s', ((0.55 + 0.45 * depth) * (0.4 + 0.6 * e)).toFixed(3));
        btns[i].style.setProperty('opacity', ((0.45 + 0.55 * depth) * clamp(e * 1.6, 0, 1)).toFixed(3));
      }
      stage.classList.toggle('live', spread > 0.6);
    }
    function measure() { const r = stage.getBoundingClientRect(); W = r.width; H = r.height; tw = btns[0].offsetWidth || 88; draw(); }
    function frame(now) {
      raf = 0; const dt = Math.min((now - last) / 1000, 0.05); last = now;
      if (spread < 1) spread = Math.min(1, spread + dt / 1.7);
      if (goal !== null) { const d = wrap(goal - ang); ang += d * Math.min(1, dt * 6); vel = 0; if (Math.abs(d) < 0.002) goal = null; }
      else if (!drag) { ang += vel * dt; vel *= Math.exp(-dt * (stage.querySelector('.tile.open') ? 14 : 2.8)); if (Math.abs(vel) < 0.02) vel = 0; }
      draw();
      if (spread < 1 || vel || goal !== null || drag) raf = requestAnimationFrame(frame);
    }
    const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const live = () => started && performance.now() >= armedAt; // wheel momentum from the opening must not spin the ring
    const spin = (v) => { if (!live()) return; goal = null; vel = clamp(vel + v, -9, 9); revealNav(); kick(); };

    stage.addEventListener('wheel', (e) => {
      if (!started || (scrolls && scrollY > 8)) return; if (!live()) return e.preventDefault(); // the dashboard below scrolls normally once the page has moved
      e.preventDefault(); spin((e.deltaY + e.deltaX) * (e.deltaMode === 1 ? 16 : 1) * 0.0055);
    }, { passive: false });
    stage.addEventListener('pointerdown', (e) => {
      if (!live() || e.button || e.target.closest('.orbit-more,.tile-pop')) return;
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, t: performance.now(), v: 0 };
    });
    stage.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.on) {
        if (Math.abs(dx) + Math.abs(dy) < 8) return;
        drag.on = true; try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        stage.querySelectorAll('.tile.open').forEach((t) => { t.classList.remove('open'); t.querySelector('.tile-btn').setAttribute('aria-expanded', 'false'); });
        stage.classList.add('dragging'); goal = null; vel = 0; revealNav();
      }
      const now = performance.now(), d = (dx + (scrolls ? 0 : -dy)) * 0.0065, dt = Math.max((now - drag.t) / 1000, 0.008);
      ang += d; drag.v = d / dt; drag.x = e.clientX; drag.y = e.clientY; drag.t = now; kick();
    });
    const endDrag = (e) => { if (!drag || e.pointerId !== drag.id) return; if (drag.on) vel = clamp(performance.now() - drag.t < 90 ? drag.v : 0, -9, 9); stage.classList.remove('dragging'); drag = null; kick(); };
    stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener('lostpointercapture', () => { if (drag && drag.on) { vel = 0; drag = null; stage.classList.remove('dragging'); } });
    addEventListener('keydown', (e) => {
      if (!live() || e.altKey || e.ctrlKey || e.metaKey || e.target.closest('input,textarea,select,#buddy,#profile')) return;
      if (e.key === 'ArrowRight' || (!scrolls && e.key === 'ArrowDown')) spin(1.6);
      else if (e.key === 'ArrowLeft' || (!scrolls && e.key === 'ArrowUp')) spin(-1.6);
    });
    stage.addEventListener('focusin', (e) => { // keyboard focus brings that logo to the front of the ring
      const li = e.target.closest('.tile'); if (!li || !e.target.matches(':focus-visible')) return;
      goal = ang + wrap(-(items.indexOf(li) * TAU) / n - ang); kick();
    });
    const more = stage.querySelector('.orbit-more');
    if (more) more.addEventListener('click', () => { revealNav(); const t = document.querySelector('.page-head'); if (t) t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); });

    // The options in the header appear after the first spin, when the pointer nears the top, or on keyboard focus.
    let shown = false;
    function revealNav() { if (shown) return; shown = true; document.body.classList.remove('nav-hidden'); }
    if (document.body.dataset.page === 'index') {
      document.body.classList.add('nav-hidden');
      document.addEventListener('pointermove', (e) => { if (e.clientY < 80) revealNav(); });
      document.addEventListener('focusin', (e) => { if (e.target.closest('#nav,#topbar')) revealNav(); });
    }
    addEventListener('scroll', () => { if (scrollY > 8) revealNav(); }, { passive: true });
    function start() { if (started) return; started = true; armedAt = performance.now() + (document.querySelector('.intro') || introDone ? 1300 : 0); measure(); last = performance.now(); setTimeout(revealNav, 6000); kick(); }
    addEventListener('resize', measure);
    measure(); // hidden at the centre until the opening finishes
    let introDone = false;
    if (document.querySelector('.intro')) document.addEventListener('orbit:intro-done', () => { introDone = true; start(); }, { once: true }); else start();
  }
  document.addEventListener('DOMContentLoaded', () => {
    const v = $('#view');
    if (!Orbit.state.onboarded) {
      v.innerHTML = showcase(false); wireShowcase(v);
      return;
    }
    const s = Orbit.state, first = s.profile.name.split(/\s+/)[0] || 'there';
    const ranked = E.rankCareers(s).slice(0, 3);
    const career = D.CAREERS.find((c) => c.id === s.career);
    let planCard = `<p class="muted">You have not chosen a career yet. Pick one to get a roadmap.</p><a class="btn" href="careers.html">Choose a career</a>`;
    if (career) {
      const road = E.buildRoadmap(s), pr = E.progress(s, road), pc = E.pace(s, road);
      const nt = pr.next && pr.next.tasks.find((t) => !s.done[t.id]);
      planCard = `<div class="row between"><h3 class="row u-gap10">${I.icon(D.LOGO.career[career.id], 34)} ${esc(career.title)}</h3><b>${pr.percent}%</b></div>${bar(pr.percent, 'green')}
        <p class="small muted">${esc(pc.text)}</p>
        ${nt ? `<p><b>Next task:</b> ${esc(nt.text)}</p>` : '<p>Every task is done. Update your skills and choose a stretch goal.</p>'}
        <div class="row"><a class="btn" href="roadmap.html">Open roadmap</a><a class="btn ghost" href="exam.html?scope=roadmap">Test what I am learning</a></div>`;
    }
    // The three questions a student comes with, answered from their own data (rule-based, not AI).
    const road0 = career ? E.buildRoadmap(s) : null, pr0 = road0 ? E.progress(s, road0) : null;
    const rated = Object.entries(s.skills || {}).filter(([k, n]) => n > 0 && D.SKILLS[k]).sort((x, y) => y[1] - x[1]);
    const gaps0 = career && s.assessed ? E.skillGaps(career, s.skills).filter((x) => x.gap > 0).slice(0, 3) : [];
    const nextT = pr0 && pr0.next && pr0.next.tasks.find((t) => !s.done[t.id]);
    const snap = `<section class="card" aria-label="Your career snapshot"><div class="row between"><h2>Your career snapshot</h2><span class="badge demo">Rule-based, not AI</span></div><div class="grid g3 u-mt12">
      <div><h3>1. Where you stand</h3>${s.assessed ? `<p>You rated ${rated.length} skill${rated.length === 1 ? '' : 's'} above "None".${rated.length ? ' Strongest: ' + esc(rated.slice(0, 3).map(([k]) => D.SKILLS[k].name).join(', ')) + '.' : ''}</p><a href="assessment.html">Update my ratings</a>` : '<p class="muted">You have not rated your skills yet.</p><a class="btn sm" href="assessment.html">Rate my skills</a>'}</div>
      <div><h3>2. What to develop</h3>${!career ? '<p class="muted">Choose a career to see the skills it needs.</p><a class="btn sm" href="careers.html">Choose a career</a>' : !s.assessed ? '<p class="muted">Rate your skills to see your gaps for ' + esc(career.title) + '.</p>' : gaps0.length ? '<ul class="reasons">' + gaps0.map((x) => `<li>${esc(x.name)}: ${esc(D.LEVELS[x.have])} → ${esc(D.LEVELS[x.need])}</li>`).join('') + '</ul><a href="gaps.html">See all skill gaps</a>' : '<p>Your ratings meet every target for ' + esc(career.title) + '.</p>'}</div>
      <div><h3>3. What to do next</h3>${nextT ? `<p>${esc(nextT.text)}</p><a href="roadmap.html">Open my roadmap</a>` : career ? '<p>Every roadmap task is done. Raise your ratings or pick a stretch career.</p>' : '<p class="muted">Pick a career and Orbit builds your step-by-step plan.</p>'}</div>
    </div></section>`;
    v.innerHTML = showcase(true) + `<div class="home-dash"><div class="page-head"><div class="eyebrow">${new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</div><h1>Welcome back, ${esc(first)}</h1><p>Here is where you stand.</p></div>
      ${snap}
      <div class="grid g-main">
        <section class="card"><h2>Top career fits</h2><p class="muted small">Rule-based scores from your profile.</p>
          ${ranked.map((r) => `<div class="skill"><div class="head"><span class="row">${I.icon(D.LOGO.career[r.id], 26)} <a href="career.html?id=${esc(r.id)}">${esc(r.title)}</a></span><span>${r.score}/100</span></div>${bar(r.score)}<p class="small muted u-m6">${esc(r.reasons[0])}</p></div>`).join('')}
          <p><a href="careers.html">See all careers →</a></p></section>
        <section class="card"><h2>Your plan</h2>${planCard}</section>
      </div>
      <div class="u-mt20">${Orbit.readyCard(s)}</div>
      ${s.assessed ? '' : '<div class="notice u-mt20">You have not rated your skills yet. <a href="assessment.html">Take the skill assessment</a> to sharpen your matches.</div>'}</div>`;
    wireShowcase(v);
    const onScroll = () => document.body.classList.toggle('home-scrolled', scrollY > 40); // the fixed crumb bar steps aside over the dashboard
    addEventListener('scroll', onScroll, { passive: true }); onScroll();
  });
})();
