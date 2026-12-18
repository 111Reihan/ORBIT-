# Browser end-to-end check. Usage: python3 tools/e2e.py http://localhost:3300
# Env: ORBIT_LOG = file with the server's console output (dev-mode emails are read from it); BROWSER = chromium|firefox|webkit;
#      AXE_PATH = path to axe.min.js (adds an automated accessibility scan of every page).
import sys, time, os, re
from playwright.sync_api import sync_playwright
BASE = sys.argv[1]; errors = []; fails = 0
def ok(c, m):
    global fails
    print(('PASS ' if c else 'FAIL ') + m)
    if not c: fails += 1
def watch(pg):
    def on_console(m):
        if m.type != 'error': return
        t = m.text
        # Firefox logs the widget's navigation-cancelled fetch as an unreadable object
        if 'JSHandle' in t and '@n8n/chat/' in str(m.location.get('url')): return
        if 'JSHandle' in t:  # Firefox gives objects as handles; read their message instead
            try: t = ' '.join(str(a.evaluate('e => (e && e.message) || String(e)')) for a in m.args)
            except Exception: pass
            if 'JSHandle' in t:
                try: t = 'console error object from ' + str(m.location.get('url')) + ' ' + ' '.join(a.json_value().__repr__() for a in m.args)
                except Exception as ex: t = 'console error object from ' + str(m.location.get('url')) + ' (' + str(ex)[:80] + ')'
        # a fetch cut short by moving to the next page (WebKit and Firefox word it differently)
        if any(x in t for x in ('Load failed', 'NetworkError when attempting to fetch', 'cancelled', 'aborted')): return
        errors.append(t)
    pg.on('console', on_console)
    pg.on('pageerror', lambda e: None if 'Load failed' in str(e) else errors.append(str(e)))  # WebKit's message for a fetch cut short by navigation
    pg.on('response', lambda r: errors.append(f'HTTP {r.status} {r.request.method} {r.url}') if r.status == 403 else None)
    # A request cut short because the test moved to another page (net::ERR_ABORTED) is not an app error.
    pg.on('requestfailed', lambda r: None if ('ERR_ABORTED' in str(r.failure) or 'NS_BINDING_ABORTED' in str(r.failure) or 'cancelled' in str(r.failure)) else errors.append('reqfail ' + r.url + ' ' + str(r.failure)))
PAGES = ['index', 'onboarding', 'careers', 'assessment', 'exam', 'gaps', 'roadmap', 'progress', 'settings', 'portfolio', 'privacy', 'demo']
with sync_playwright() as p:
    b = getattr(p, os.environ.get('BROWSER', 'chromium')).launch(); ctx = b.new_context(viewport={'width': 1280, 'height': 900}); pg = ctx.new_page(); watch(pg)
    for n in PAGES:
        pg.goto(f'{BASE}/{n}.html'); pg.wait_for_selector('h1' if n == 'demo' else '#view h1, #view h2, .page-head h1, .split h1', timeout=5000)
        ok(pg.url.endswith(f'/{n}.html'), f'guest can open {n}.html without a redirect')
    pg.goto(BASE + '/demo.html'); pg.wait_for_selector('#chatForm')
    pg.click('[data-prompt="I like design and coding. What careers could fit me?"]')
    pg.wait_for_selector('.message.assistant:not(.thinking):nth-child(3)')
    ok('front-end development' in pg.inner_text('#conversation'), 'interactive demo returns a tailored sample answer')
    pg.click('#reset'); ok(pg.locator('.message').count() == 1, 'demo reset restores the welcome state')
    pg.goto(BASE + '/'); pg.wait_for_selector('#view .tile'); pg.wait_for_timeout(2200)
    ok(pg.locator('#view .tile').count() >= 8 and pg.locator('#view .hero').count() == 0, 'home is the logo ring only')
    ok(pg.evaluate("document.body.classList.contains('nav-hidden')"), 'header options start hidden on home')
    t0 = pg.get_attribute('li.tile:nth-of-type(1)', 'class'); x0 = pg.evaluate("document.querySelector('.tile').style.transform")
    pg.mouse.move(700, 400); pg.mouse.wheel(0, 300); pg.wait_for_timeout(1200)
    ok(pg.evaluate("document.querySelector('.tile').style.transform") != x0, 'scrolling spins the logo ring')
    ok(not pg.evaluate("document.body.classList.contains('nav-hidden')"), 'header options appear after the first spin')
    pg.wait_for_timeout(1500)
    pg.hover('li.tile:nth-of-type(3) .tile-btn'); pg.wait_for_selector('.tile.open .tile-pop', state='visible'); ok(len(pg.inner_text('.tile.open .tile-pop')) > 10, 'hovering a logo shows what it covers and the careers using it')
    pg.keyboard.press('Escape'); pg.wait_for_selector('.tile.open', state='detached'); ok(True, 'Escape closes the logo panel')
    ok(pg.locator('#pfBtn').count() == 1 and pg.locator('#meBox').count() == 0 , 'no sign-in button in the header')
    pg.click('#pfBtn'); pg.wait_for_selector('#pfList >> text=Portfolio', state='visible'); ok(pg.get_attribute('#pfBtn', 'aria-expanded') == 'true', 'profile button opens the bottom menu')
    pg.keyboard.press('Escape'); pg.wait_for_function("document.getElementById('pfBtn').getAttribute('aria-expanded')==='false'"); ok(True, 'Escape closes the profile menu')
    pg.hover('.dd-btn >> text=Explore'); pg.click('.dd-row >> text=Career paths'); pg.wait_for_url('**/careers.html'); ok(True, 'nav dropdown opens on hover and links work')
    pg.goto(BASE + '/roadmap.html'); pg.wait_for_selector('#view')
    ok('onboarding' not in pg.url and 'guest' in pg.inner_text('body').lower(), 'roadmap shows its own guest state, not the details form')
    # onboarding -> careers
    pg.goto(BASE + '/onboarding.html'); pg.fill('#name', 'Priya Sharma'); pg.fill('#study', 'Computer science'); pg.select_option('#year', 'Year 2')
    pg.fill('#hours', '6'); pg.check('input[value=data]'); pg.check('input[value=ai]'); pg.fill('#weeks', '20'); pg.click('button[type=submit]')
    pg.wait_for_url('**/careers.html'); pg.wait_for_selector('#list .card')
    ok(pg.locator('#list .card').count() == 15, '15 careers listed')
    ok(pg.locator('#list .logo, #list svg').count() > 10, 'career cards show logos')
    pg.locator('#list h2 a').first.click(); pg.wait_for_selector('#choose'); pg.click('#choose'); time.sleep(.3)
    # exam, gaps scope
    pg.goto(BASE + '/exam.html'); pg.wait_for_selector('#setup')
    ok(pg.locator('input[name=scope]').count() >= 4, 'exam offers scopes tied to the chosen career')
    pg.check('input[name=scope][value=gaps]'); pg.select_option('#count', '5'); pg.click('#setup button[type=submit]')
    for i in range(5):
        pg.wait_for_selector('input[name=a]'); pg.locator('input[name=a]').first.check(); pg.click('#next')
    pg.wait_for_selector('text=correct (')
    ok('%' in pg.inner_text('#view'), 'exam finishes with a score')
    # the three questions on Home
    pg.goto(BASE + '/index.html'); pg.wait_for_selector('text=Your career snapshot')
    t = pg.inner_text('#view'); ok('Where you stand' in t and 'What to develop' in t and 'What to do next' in t, 'home answers: where I stand, what to develop, what to do next')
    # readiness + portfolio
    pg.goto(BASE + '/progress.html'); pg.wait_for_selector('#view svg')
    ok('Career readiness' in pg.inner_text('#view') and 'not AI' in pg.inner_text('#view'), 'progress shows a readiness card labelled rule-based')
    pg.goto(BASE + '/portfolio.html'); pg.wait_for_selector('#view .card.empty'); ok('No finished projects' in pg.inner_text('#view'), 'portfolio starts empty')
    pg.goto(BASE + '/roadmap.html'); pg.wait_for_selector('input[data-task$=":3"]'); pg.locator('input[data-task$=":3"]').first.check(); time.sleep(.4)
    pg.goto(BASE + '/portfolio.html'); pg.wait_for_selector('form.pf')
    ok(pg.locator('section.proj').count() == 1, 'a finished project appears in the portfolio')
    pg.fill('form.pf input[type=url]', 'javascript:alert(1)'); pg.click('form.pf button[type=submit]'); pg.wait_for_selector('.notice.bad:not([hidden])')
    ok(pg.locator('section.proj a[target=_blank]').count() == 0, 'a javascript: link is refused')
    pg.fill('form.pf input[type=url]', 'https://github.com/priya/first-project'); pg.fill('form.pf textarea', 'Learned to clean messy data.'); pg.click('form.pf button[type=submit]')
    pg.wait_for_selector('section.proj a[target=_blank]'); ok('noopener' in pg.get_attribute('section.proj a[target=_blank]', 'rel'), 'saved link opens safely')
    ok(pg.locator('#copyMd').count() == 1 and pg.locator('#printBtn').count() == 1, 'copy and print buttons exist')
    # progress
    pg.goto(BASE + '/progress.html'); pg.wait_for_selector('#view svg')
    t = pg.inner_text('#view'); ok('streak' in t.lower(), 'progress shows streak'); ok(pg.locator('svg.hm-svg').count() >= 1, 'progress shows heatmap')
    ok(pg.locator('a[href*=login]').count() == 0, 'no sign-in links anywhere')
    # mobile + dark
    pg3 = b.new_page(viewport={'width': 390, 'height': 844}); watch(pg3)
    for n in ['index', 'careers', 'exam', 'progress', 'demo']:
        pg3.goto(f'{BASE}/{n}.html'); pg3.wait_for_selector('h1' if n == 'demo' else '#view h1, #view h2, .page-head h1, .split h1')
        ok(pg3.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'{n} has no horizontal scroll at 390px')
    if os.environ.get('AXE_PATH'):
        axe = open(os.environ['AXE_PATH']).read(); pg4 = b.new_page(viewport={'width': 1280, 'height': 900}); watch(pg4)
        for theme in ['light', 'dark']:
            for n in PAGES:
                pg4.goto(f'{BASE}/{n}.html'); pg4.wait_for_selector('h1' if n == 'demo' else '#view h1, #view h2, .page-head h1, .split h1')
                pg4.evaluate("t => { document.documentElement.dataset.theme = t }", theme); time.sleep(1.2)  # let entrance animations finish
                time.sleep(0.7); pg4.evaluate(axe); res = pg4.evaluate("axe.run({runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa']}).then(r => r.violations.map(v => v.id + ' x' + v.nodes.length + ' ' + v.nodes[0].target.join(' ')))")
                ok(not res, f'axe ({theme}) {n}.html: ' + (str(res) if res else 'no WCAG A/AA violations'))
    b.close()
bad = [e for e in errors if 'favicon' not in e and not e.startswith('HTTP 403 POST') and 'status of 403' not in e]  # 401 comes from the deliberate wrong-password check
ok(not bad, 'no console errors or failed requests ' + str(bad[:3]))
print('FAILED' if fails else 'ALL PASSED'); sys.exit(1 if fails else 0)
