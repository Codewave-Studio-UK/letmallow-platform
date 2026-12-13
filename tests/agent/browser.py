"""Offline, synthetic acceptance test. Run from repo root after both builds."""
import json
import os
import signal
import subprocess
import threading
import time
import urllib.request
import urllib.error
from urllib.parse import urlsplit, parse_qs
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

public = 'http://127.0.0.1:8091'
private = 'http://127.0.0.1:8790'
version = json.loads(Path('package.json').read_text())['version']
errors = []
missing = False
calls = []
total = 0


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
    # Exercise the real built client. Do not supply mocked API responses.
    global total
    req = route.request
    url = req.url
    parts = urlsplit(url)
    total += 1
    if (not url.startswith((public+'/', private+'/')) or req.method != 'GET'
            or parts.path.startswith(('/api/', '/signin', '/signout', '/callback'))
            or req.resource_type in ('fetch', 'xhr', 'eventsource', 'ping', 'websocket')
            or req.post_data or any(x in url for x in ('BS30', 'Cardiff', 'Bristol', 'demo-copy'))
            or (parts.path == '/' and set(parse_qs(parts.query)) - {'view', 'mode', 'id'})):
        errors.append('Unexpected request during demo')
        return route.abort()
    calls.append(url)
    if missing and url.endswith('agent/model.mjs'):
        return route.abort()
    return route.continue_()


def check_boundaries():
    # Separate loopback probes, never counted as browser traffic.
    assert not Path('netlify-dist/_redirects').exists()
    for action in ('homes', 'session', 'account', 'queue', 'enquire', 'submit', 'moderate', 'checkout'):
        data = None if action in ('homes', 'session', 'account', 'queue') else b'{}'
        req = urllib.request.Request(private+'/api/'+action, data=data, headers={'Content-Type':'application/json'})
        try:
            urllib.request.urlopen(req, timeout=5)
            raise AssertionError('Demo route accepted a marketplace request')
        except urllib.error.HTTPError as response:
            body = response.read()
            assert response.code == 404 and b'This demo runs in your browser' in body, (action, response.code)
    print('No static proxy and all eight framework probes refused locally', flush=True)


def check_width(page):
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert page.evaluate("""[...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth+1)""")


def question(page, text):
    page.fill('#agent-question textarea', text)
    page.click('#agent-question button')


def exercise(page, site):
    global missing
    print('Testing', site, flush=True)
    calls.clear()
    page.goto(site)
    page.wait_for_selector('.hero-shortcut')
    expect(page.locator('meta[name=letmallow-version]')).to_have_attribute('content', version)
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
    assert page.url == site+'/?view=search'
    expect(page.locator('.page-intro')).to_contain_text('Bills included')
    assert page.locator('[data-pick]').count() == 2
    check_width(page)
    page.click('[data-save-search]')
    page.click('.agent-bar [data-nav=smart]')
    question(page, 'Make that £850')
    expect(page.locator('input[name=confirm]')).not_to_be_checked()
    page.check('input[name=confirm]')
    page.click('.agent-preview button[type=submit]')
    expect(page.locator('[data-pick]')).to_have_count(1)
    expect(page.locator('#community-results')).to_contain_text('£850')
    page.click('[data-undo]')
    expect(page.locator('[data-pick]')).to_have_count(2)
    for choice in ('garden','loft'):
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
    assert not page.locator('[href^=mailto], [href*=tally]').count()
    question(page, 'Ask for a human')
    expect(page.locator('#agent-output')).to_contain_text('Text support')
    assert not page.locator('[href^=mailto], [href*=tally]').count()
    page.click('[data-task=area]')
    assert 'ONS' in page.inner_text('#agent-output') and '£' not in page.inner_text('#agent-output')
    assert '9AA' not in page.evaluate('JSON.stringify(localStorage)+JSON.stringify(sessionStorage)')
    page.keyboard.press('Escape')
    page.goto(site+'/?view=saved')
    page.click('[data-open-search]')
    expect(page.locator('.page-intro')).to_contain_text('Bills included')
    expect(page.locator('[data-pick]')).to_have_count(2)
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
    expect(page.locator('.preview-ad')).to_contain_text('Original title')
    assert not page.locator('[href*=signin], [name=proof]').count()
    missing=True
    page.goto(site)
    page.click('.hero-shortcut')
    page.wait_for_selector('#dialog-title')
    assert 'ordinary controls' in page.inner_text('#dialog-title')
    page.keyboard.press('Escape')
    assert page.is_visible('#search-form') and page.is_hidden('.hero-shortcut')
    missing=False
    print('Search, comparison, draft, help, saved filters, recovery passed', flush=True)


def submit(page, site, mode):
    page.goto(site+'/?view=post&mode='+mode)
    page.fill('#ad-form [name=area]', 'Cardiff')
    page.select_option('#ad-form [name=nation]', 'Wales')
    page.fill('#ad-form [name=rent]', '900')
    page.select_option('#ad-form [name=bills]', 'Included')
    page.click('#ad-form [type=submit]')
    page.fill('#ad-form [name=title]', 'demo-copy '+mode)
    page.fill('#ad-form [name=body]', 'A sample room with a desk and a large window.')
    page.click('#ad-form [type=submit]')
    expect(page.locator('.preview-ad')).to_contain_text('demo-copy '+mode)
    expect(page.locator('.preview-ad')).to_contain_text('£900')
    check_width(page)
    page.check('[name=fictional]')
    page.click('#ad-form [type=submit]')
    row = page.locator('main article').filter(has_text='demo-copy '+mode)
    expect(row).to_contain_text('Pending review')
    check_width(page)
    return row.locator('[data-withdraw]').get_attribute('data-withdraw')


def reset(page):
    page.click('.demo-strip [data-reset-demo]')
    page.click('#confirm-action')
    expect(page.locator('#search-form')).to_be_visible()
    expect(page.locator('#search-form [name=area]')).to_have_value('')


def reset_history(page, site):
    page.goto(site)
    page.click('.hero-shortcut')
    page.check('[name=auto]')
    question(page, 'Room in BS30 up to £900 a month, bills included')
    page.check('[data-pick=loft]')
    page.click('[data-ad=garden]')
    page.click('[data-nav=return]')
    expect(page.locator('#result-search [name=area]')).to_have_value('BS30')
    expect(page.locator('[data-pick=loft]')).to_be_checked()
    page.go_forward()
    expect(page.locator('[data-enquire=garden]')).to_be_visible()
    reset(page)
    page.go_back()
    page.wait_for_url(site+'/')
    expect(page.locator('#search-form')).to_be_visible()
    expect(page.locator('#search-form [name=area]')).to_have_value('')
    page.click('.hero-shortcut')
    expect(page.locator('[name=auto]')).not_to_be_checked()
    page.keyboard.press('Escape')
    page.click('#search-form [type=submit]')
    expect(page.locator('[data-pick=loft]')).not_to_be_checked()
    assert not page.locator('[data-undo]').count()
    print('Reset cleared assistance, selection and stale history', flush=True)


def journeys(page, site):
    page.goto(site)
    expect(page.locator('.demo-strip')).to_contain_text('Fictional')
    check_width(page)
    page.evaluate('''() => {
      localStorage.setItem('lm-searches', '["/?view=search&area=OldTown"]');
      sessionStorage.setItem('lm-resume-offer', 'untouched');
    }''')
    reset(page)
    page.click('[data-save=bristol]')
    page.fill('#search-form [name=area]', 'BS30')
    page.select_option('#search-form [name=kind]', 'room')
    page.select_option('#search-form [name=max]', '900')
    page.click('#search-form button[type=submit]')
    page.click('[data-filter=all]:visible, [data-filter=bills]:visible')
    page.select_option('#filter-form [name=bills]', 'Included')
    page.click('#filter-form [type=submit]')
    expect(page.locator('[data-ad]')).to_have_count(2)
    page.click('[data-save-search]')
    page.click('[data-save-home=garden]')
    page.reload()
    expect(page.locator('#result-search [name=area]')).to_have_value('BS30')
    expect(page.locator('[data-save-home=garden]')).to_have_attribute('aria-pressed','true')
    expect(page.locator('[data-save-search]')).to_have_attribute('aria-pressed','true')
    page.goto(site+'/?view=saved')
    assert 'OldTown' not in page.inner_text('main')
    expect(page.locator('[data-save=bristol]')).to_have_attribute('aria-pressed', 'true')
    expect(page.locator('[data-open-search]')).to_have_count(1)
    page.click('[data-ad=garden]')
    check_width(page)
    page.click('[data-enquire]')
    page.select_option('#msg-form select', label='Which bills are included?')
    page.click('#msg-form button')
    expect(page.locator('main')).to_contain_text('Which bills are included?')
    page.click('[data-role=landlord]')
    page.click('[data-answer]')
    page.select_option('#msg-form select', index=2)
    page.click('#msg-form button')
    page.reload()
    page.click('[data-role=renter]')
    expect(page.locator('main')).to_contain_text('Please see the bills information')
    check_width(page)
    page.goto(site+'/?view=landlords')
    page.fill('#search-form [name=area]', 'Bristol')
    page.select_option('#search-form [name=min]', '900')
    page.click('#search-form button[type=submit]')
    expect(page.locator('#community-results [data-ad]')).to_have_count(1)
    expect(page.locator('#community-results')).to_contain_text('£900')
    expect(page.locator('#community-results')).not_to_contain_text('£899')
    page.click('#community-results [data-ad]')
    page.click('[data-enquire]')
    page.click('#msg-form button')
    page.click('[data-role=renter]')
    expect(page.locator('[data-answer]')).to_have_count(2)
    page.locator('[data-answer]').first.click()
    page.click('#msg-form button')
    page.click('[data-role=landlord]')
    expect(page.locator('main')).to_contain_text('Yes, I’m still looking')
    for area in ('Ynys Môn','Caerdydd','Isle of Wight'):
        page.goto(site)
        page.fill('#search-form [name=area]', area)
        page.click('#search-form button[type=submit]')
        expect(page.locator('#community-results [data-ad]')).to_have_count(1)
        if page.is_visible('[data-toggle-map]'):
            page.click('[data-toggle-map]')
            expect(page.locator('#map-content .map-stage')).to_be_visible()
            page.click('[data-toggle-map]')

    offer = submit(page, site, 'offer')
    wanted = submit(page, site, 'wanted')
    page.reload()
    expect(page.locator('main')).to_contain_text('demo-copy wanted')
    page.click('[data-role=landlord]')
    expect(page.locator('main')).to_contain_text('demo-copy offer')
    page.goto(site+'/?view=community')
    expect(page.locator('main')).not_to_contain_text('demo-copy')
    for ref in (offer, wanted):
        page.goto(site+'/?view=advert&id='+ref)
        expect(page.locator('main')).to_contain_text('Advert unavailable')
        assert not page.locator('[data-enquire]').count()
    page.goto(site+'/?view=account')
    page.click('[data-withdraw="'+offer+'"]')
    page.click('#confirm-action')
    expect(page.locator('main')).not_to_contain_text('demo-copy offer')
    page.goto(site+'/?view=post&mode=offer')
    page.fill('#ad-form [name=area]', 'OldTown')
    page.click('.demo-strip [data-reset-demo]')
    page.click('.dialog-actions [data-close]')
    expect(page.locator('#ad-form [name=area]')).to_have_value('OldTown')
    reset(page)
    page.click('main [data-mode=offer]')
    expect(page.locator('#ad-form [name=area]')).to_have_value('')
    page.goto(site+'/?view=account')
    expect(page.locator('main')).not_to_contain_text('demo-copy')
    page.goto(site+'/?view=messages')
    expect(page.locator('main')).not_to_contain_text('Which bills are included?')
    page.goto(site+'/?view=saved')
    assert not page.locator('main [data-open-search], main [data-ad], main [data-save]').count()
    assert page.evaluate("sessionStorage.getItem('lm-resume-offer')") == 'untouched'
    assert 'OldTown' in page.evaluate("localStorage.getItem('lm-searches')")
    for route in ('plans', 'review', 'checkout'):
        page.goto(site+'/?view='+route)
        expect(page.locator('#search-form')).to_be_visible()
        assert not page.locator('[href*=signin],[href*=mailto],[data-pay],[data-sim],[data-nav=plans],#staff-panel').count()
    print('Both profiles, save, reply, minimum, islands, preview, pending, withdrawal and reset passed', flush=True)


def resilience(browser, site):
    page = browser.new_page(viewport={'width':320,'height':700})
    page.set_default_timeout(8000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', handle)
    page.add_init_script('''
    for (const key of ['localStorage','sessionStorage']) {
      Object.defineProperty(window,key,{get(){throw new DOMException('disabled','SecurityError')}});
    }
    ''')
    page.goto(site)
    expect(page.locator('#storage-note')).to_contain_text('until reload')
    page.click('.hero-shortcut')
    page.click('[data-assist=disable]')
    expect(page.locator('.hero-shortcut')).to_be_hidden()
    page.fill('#search-form [name=area]', 'BS30')
    page.click('#search-form button[type=submit]')
    page.click('[data-save-search]')
    page.click('[data-save-home=loft]')
    page.click('header .brand')
    page.click('.nav-dropdown summary')
    page.click('.nav-dropdown [data-nav=saved]')
    expect(page.locator('[data-open-search]')).to_have_count(1)
    page.click('[data-ad=loft]')
    page.click('[data-enquire]')
    page.click('#msg-form button')
    expect(page.locator('main')).to_contain_text('Is this still available?')
    reset(page)
    page.click('main [data-mode=offer]')
    page.fill('#ad-form [name=area]', 'Bristol')
    page.fill('#ad-form [name=rent]', '850')
    page.click('#ad-form [type=submit]')
    page.fill('#ad-form [name=title]', 'demo-copy blocked')
    page.fill('#ad-form [name=body]', 'A sample room with a desk and a large window.')
    page.click('#ad-form [type=submit]')
    page.check('[name=fictional]')
    page.click('#ad-form [type=submit]')
    expect(page.locator('main')).to_contain_text('Pending review')
    page.reload()
    expect(page.locator('main')).not_to_contain_text('demo-copy')
    expect(page.locator('#storage-note')).to_contain_text('until reload')
    page.close()
    print('Blocked storage, manual enquiry, submission and reload passed', flush=True)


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
            journeys(page,site)
            reset_history(page,site)
            resilience(browser, site)
            page.close()
            rollback(browser,site)
        browser.close()
        assert not errors,errors
        print(total, 'observed browser requests. No API traffic, unexpected writes, external traffic, CSP violations or page errors.')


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
            check_boundaries()
        finally:
            http.shutdown()
            if worker.poll() is None:
                os.killpg(worker.pid,signal.SIGTERM)
                worker.wait(timeout=15)
