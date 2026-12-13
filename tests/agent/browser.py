"""Offline, synthetic acceptance test. Run from repo root after both builds."""
import os
import signal
import subprocess
import threading
import time
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

public = 'http://127.0.0.1:8091'
private = 'http://127.0.0.1:8790'
errors = []
now = int(time.time())
ad = dict(kind='room', area='BS30', title='Double room', nation='England',
          rent=850, bills='Included', body='A bright double room with a separate desk.',
          created=now - 300, expires=now + 3600)
offers = [dict(ad, id='A'), dict(ad, id='B', rent=900), dict(ad, id='C', bills='Part included')]
row = dict(ad, id='P', status='pending', proof='https://www.openrent.co.uk/example', body='£990, deposit required. No benefits.')
pending = True
reviewer = True
writes = []
delay = False
missing = False
calls = []


class Static(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory='netlify-dist', **kwargs)

    def log_message(self, *args):
        pass

    def end_headers(self):
        headers = Path('netlify-dist/_headers').read_text().splitlines()[1:]
        for header in headers:
            self.send_header(*header.strip().split(': ', 1))
        super().end_headers()


def handle(route):
    global pending
    url = route.request.url
    if not url.startswith((public+'/', private+'/')):
        errors.append('Unexpected network destination')
        return route.abort()
    calls.append(url)
    if '/api/' not in url:
        if missing and url.endswith('agent/model.mjs'):
            return route.abort()
        return route.continue_()
    op = url.split('/')[-1]
    if route.request.method == 'POST':
        writes.append(op)
    if op == 'homes':
        if delay:
            return route.fulfill(status=503, json={'error': 'Unavailable'})
        return route.fulfill(json=dict(ads=offers, serverNow=now, truncated=False))
    assert url.startswith(private)
    if op == 'session':
        return route.fulfill(json={'signedIn': True, 'reviewer': reviewer, 'stripe': False})
    if op == 'queue':
        if not reviewer:
            return route.fulfill(status=403, json={'error': 'Access revoked'})
        return route.fulfill(json={'ads': [row] if pending else []})
    if op == 'moderate':
        assert route.request.post_data_json == {'id': 'P', 'decision': 'approve', 'checked': True}
        pending = False
        return route.fulfill(status=409, json={'error': 'Changed'})
    raise AssertionError(op)


def check_width(page):
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert page.evaluate("""[...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth+1)""")


def question(page, text):
    page.fill('#agent-question textarea', text)
    page.click('#agent-question button')


def exercise(page, site):
    global delay, missing
    print('Testing', site, flush=True)
    calls.clear()
    page.goto(site)
    page.wait_for_selector('.hero-shortcut')
    assert not any('/agent/' in url for url in calls)
    page.focus('.hero-shortcut')
    page.keyboard.press('Enter')
    page.wait_for_selector('#agent-question')
    if os.environ.get('AXE_JS'):
        page.evaluate(Path(os.environ['AXE_JS']).read_text())
        problems=page.evaluate("""async()=> (await axe.run(document.querySelector('dialog'), {
          runOnly: {type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations
          .map(v=>[v.id,v.nodes.map(n=>n.target)])""")
        assert not problems, problems
        print('Dialog accessibility scan passed',flush=True)
    check_width(page)
    assert not page.is_checked('input[name=auto]')
    page.keyboard.press('Escape')
    expect(page.locator('.hero-shortcut')).to_be_focused()
    page.click('.hero-shortcut')
    question(page, 'Room in BS30 9AA up to £900 a month, bills included')
    check_width(page)
    assert page.input_value('.agent-preview [name=area]') == 'BS30'
    assert page.input_value('.agent-preview [name=bills]') == 'Included'
    assert page.url == site + '/'
    page.click('.agent-preview button[type=submit]')
    page.wait_for_selector('[data-undo]')
    assert '9AA' not in page.url and 'bills=Included' in page.url
    assert page.locator('[data-pick]').count() == 2
    check_width(page)
    page.click('[data-save-search]')
    page.click('.agent-bar [data-nav=smart]')
    question(page, 'Make that £850')
    expect(page.locator('input[name=confirm]')).not_to_be_checked()
    page.check('input[name=confirm]')
    page.click('.agent-preview button[type=submit]')
    page.wait_for_url('**max=850**')
    page.click('[data-undo]')
    page.wait_for_url('**max=900**')
    for choice in ('A','B'):
        page.check('[data-pick='+choice+']')
    page.click('[data-compare]')
    page.wait_for_selector('.agent-comparison')
    check_width(page)
    assert '£50' in page.inner_text('#agent-output')
    assert page.locator('.agent-comparison a').count() == 2
    page.click('[data-task=search]')
    page.check('[name=auto]')
    question(page, 'a flat, not a room in Bristol under £900')
    assert page.input_value('.agent-preview [name=kind]') == 'flat'
    assert page.input_value('[name=amount]') == '899'
    page.select_option('[name=mode]', 'tenants')
    assert not page.is_checked('[name=auto]')
    question(page,'Bristol budgets from £200 per week')
    assert page.input_value('[name=amount]') == '867'
    question(page, 'Pay before viewing in Cardiff?')
    assert 'Pause before paying' in page.inner_text('#agent-output')
    assert page.get_attribute('.agent-support a[href^=mailto]', 'href') == 'mailto:codewavestudiohq@gmail.com'
    question(page, 'Ask for a human')
    expect(page.locator('#agent-output')).to_contain_text('Text support')
    assert page.get_attribute('.agent-support a[href^=mailto]', 'href') == 'mailto:codewavestudiohq@gmail.com'
    page.click('[data-task=area]')
    assert 'ONS' in page.inner_text('#agent-output') and '£' not in page.inner_text('#agent-output')
    assert '9AA' not in page.evaluate('JSON.stringify(localStorage)+JSON.stringify(sessionStorage)')
    page.keyboard.press('Escape')
    page.goto(site+'/?view=saved')
    page.click('[data-open-search]')
    assert 'bills=Included' in page.url
    page.goto(site+'/?view=post&mode=wanted')
    page.fill('#ad-form [name=area]', 'Cardiff')
    page.select_option('#ad-form [name=nation]', 'Wales')
    page.fill('#ad-form [name=rent]', '900')
    page.click('#ad-form [type=submit]')
    page.fill('[name=title]','Original title')
    page.click('[data-draft]')
    page.wait_for_selector('#draft-preview')
    page.click('#draft-preview [data-close]')
    assert page.input_value('[name=title]') == 'Original title'
    page.click('[data-draft]')
    page.check('#draft-preview input[name=body]')
    page.click('#draft-preview .primary')
    assert 'up to £900' in page.input_value('#ad-form [name=body]')
    assert page.input_value('[name=title]') == 'Original title'
    page.click('#ad-form [type=submit]')
    page.wait_for_selector('.preview-ad')
    assert not writes
    delay = True
    page.goto(site)
    page.click('.hero-shortcut')
    page.check('[name=auto]')
    question(page, 'Room in Bristol up to £850 a month')
    page.wait_for_selector('[data-assist=retry]')
    assert 'couldn’t check' in page.inner_text('#agent-output')
    assert page.url == site+'/'
    delay = False
    page.click('[data-assist=retry]')
    page.wait_for_url('**view=search**')
    missing=True
    page.goto(site)
    page.click('.hero-shortcut')
    page.wait_for_selector('#dialog-title')
    assert 'ordinary controls' in page.inner_text('#dialog-title')
    page.keyboard.press('Escape')
    assert page.is_visible('#search-form') and page.is_hidden('.hero-shortcut')
    missing=False
    print('Search, comparison, draft, help, saved filters, recovery passed', flush=True)


def staff(page):
    global reviewer, pending
    page.goto(private+'/?view=review')
    page.click('.review-row summary')
    page.click('[data-check]')
    page.wait_for_selector('[data-advice] h3')
    assert 'openrent' not in page.inner_html('.review-row [data-advice]')
    assert 'Rent' in page.inner_text('.review-row [data-advice]')
    page.click('[data-sources]')
    page.wait_for_selector('#source-health h3')
    assert 'disabled' in page.inner_text('#source-health')
    page.click('[data-leave-row]')
    assert not writes
    page.click('.review-row summary')
    reviewer=False
    page.click('[data-check]')
    page.wait_for_selector('[data-refresh]')
    assert not page.locator('.review-row').count()
    reviewer=True
    page.reload()
    page.click('.review-row summary')
    page.click('[data-approve]')
    assert not page.is_checked('#decision input')
    page.check('#decision input')
    page.click('#decision button[type=submit]')
    expect(page.locator('#staff-panel')).to_contain_text('No adverts')
    assert writes == ['moderate']
    # Simulate a lost response after a human decision, then check the queue.
    pending = True
    page.reload()
    page.click('.review-row summary')
    page.click('[data-approve]')
    page.check('#decision input')
    page.evaluate("""() => {
        const send=window.fetch;
        window.fetch=(url,init)=>{
          if(url!='/api/moderate') return send(url,init);
          window.attempts=(window.attempts||0)+1;
          return Promise.reject(new DOMException('no reply','TimeoutError'));
        };
    }""")
    reads = calls.count(private+'/api/queue')
    page.click('#decision button[type=submit]')
    expect(page.locator('#notice')).to_contain_text('Check the queue')
    page.wait_for_selector('.review-row')
    assert calls.count(private+'/api/queue') >= reads+2
    assert page.evaluate('window.attempts') == 1
    # A new page or bfcache restore must both require fresh authorisation.
    page.goto(private)
    reviewer = False
    page.go_back()
    expect(page.locator('main')).not_to_contain_text('Double room')
    assert not page.locator('[data-row], [href*=openrent]').count()
    reviewer = True
    print('Reviewer denial on back, conflict, timeout and no automatic retries passed',flush=True)


def resilience(browser):
    page = browser.new_page(viewport={'width':320,'height':640})
    page.set_default_timeout(10000)
    page.on('pageerror', lambda e:errors.append(str(e)))
    page.route('**/*',handle)
    page.add_init_script("""
    for (const key of ['localStorage','sessionStorage']) {
      Object.defineProperty(window,key,{get(){throw new DOMException('disabled','SecurityError')}});
    }
    const send=window.fetch;
    window.fetch=(url,init)=>{
      if(url!='/api/homes') return send(url,init);
      return new Promise((resolve,reject)=>{
        window.finishFeed=()=>resolve(Response.json({ads:[],truncated:false,serverNow:1}));
        init.signal.addEventListener('abort',()=>reject(init.signal.reason));
      });
    };
    """)
    page.goto(public)
    page.click('.hero-shortcut')
    page.check('[name=auto]')
    question(page,'Flat in Bristol up to £940 pcm')
    page.wait_for_function('!!window.finishFeed')
    page.click('[data-assist=clear]')
    page.evaluate('window.finishFeed()')
    assert page.url == public+'/' and not page.is_checked('[name=auto]')
    assert page.is_visible('#agent-question')
    page.reload()
    page.click('.hero-shortcut')
    page.check('[name=auto]')
    question(page, 'Room in Bristol up to £850 a month')
    page.wait_for_selector('[data-assist=retry]', timeout=4000)
    assert page.url == public+'/'
    page.click('[data-assist=disable]')
    expect(page.locator('.hero-shortcut')).to_be_hidden()
    assert page.is_visible('#search-form')
    page.click('#search-form button[type=submit]')
    page.wait_for_selector('[data-save-search]')
    page.click('[data-save-search]')
    assert 'close the page' in page.inner_text('#notice')
    page.close()
    print('Blocked storage, cancelled turn, stalled read and local rollback passed',flush=True)


def rollback(browser, site):
    # Serve the built module with the release switch off, leaving both builds intact.
    page = browser.new_page()
    page.set_default_timeout(10000)
    page.on('pageerror', lambda e:errors.append(str(e)))
    page.route('**/*',handle)
    config = Path('public/market/assistance.mjs').read_text().replace('agentEnabled = true','agentEnabled = false')
    page.route('**/market/assistance.mjs',lambda route: route.fulfill(body=config,content_type='text/javascript'))
    calls.clear()
    page.goto(site)
    page.wait_for_selector('body.manual-only')
    assert page.is_hidden('.hero-shortcut')
    page.click('#search-form button[type=submit]')
    page.wait_for_selector('[data-save-search]')
    page.goto(site+'/?view=post&mode=offer')
    page.wait_for_selector('#ad-form')
    assert not any('/agent/' in url for url in calls)
    page.close()
    print('Manual search and editor with the build switch off passed on',site,flush=True)


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
        for site, width in [(public,320),(private,1280)]:
            page = browser.new_page(viewport={'width':width,'height':820})
            page.set_default_timeout(12000)
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if 'Content Security Policy' in m.text else None)
            page.route('**/*',handle)
            exercise(page,site)
            if site==private:
                staff(page)
            page.close()
            rollback(browser,site)
        resilience(browser)
        browser.close()
        assert not errors,errors
        print('No page errors, CSP violations or external traffic')


if __name__ == '__main__':
    http = ThreadingHTTPServer(('127.0.0.1',8091),Static)
    threading.Thread(target=http.serve_forever,daemon=True).start()
    with open(os.devnull,'w') as log:
        worker=subprocess.Popen(['npm','run','start','--','--port','8790'],start_new_session=True,stdout=log,stderr=log)
        try:
            for _ in range(120):
                if worker.poll() is not None:
                    raise RuntimeError('Build the framework before running the browser checks')
                try:
                    with urllib.request.urlopen(private,timeout=5) as response:
                        assert 'nonce-' in response.headers.get('Content-Security-Policy','')
                    break
                except OSError:
                    time.sleep(.5)
            else:
                raise RuntimeError('Local service unavailable')
            run()
        finally:
            http.shutdown()
            if worker.poll() is None:
                os.killpg(worker.pid,signal.SIGTERM)
                worker.wait(timeout=15)
