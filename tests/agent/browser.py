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
            or req.post_data or any(x in url for x in ('BS30', 'Cardiff', 'Bristol', 'demo-copy', 'lookup-canary', 'row-1'))
            or (parts.path == '/' and set(parse_qs(parts.query)) - {'view', 'mode', 'id'})):
        errors.append('Unexpected request during demo')
        return route.abort()
    calls.append(url)
    if missing and url.endswith('agent/model.mjs'):
        return route.abort()
    return route.continue_()


def observe(page):
    def check_console(message):
        if any(x in message.text for x in ('Content Security Policy', 'demo-copy', 'lookup-canary')):
            errors.append('Unexpected console output')
    page.on('pageerror', lambda _: errors.append('Page error'))
    page.on('console', check_console)
    page.on('websocket', lambda _: errors.append('Unexpected WebSocket'))
    page.route('**/*', handle)


def check_boundaries():
    # Separate loopback probes, never counted as browser traffic.
    assert not Path('netlify-dist/_redirects').exists()
    for action in ('homes', 'session', 'account', 'queue', 'enquire', 'submit', 'moderate', 'checkout'):
        # Rapid connections can catch the local Wrangler proxy restarting.
        # Space the probes. Keep the exact 404 contract and never retry a write.
        time.sleep(0.35)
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


def scan(page, selector):
    if os.environ.get('AXE_JS'):
        page.evaluate(Path(os.environ['AXE_JS']).read_text())
        problems=page.evaluate("""async selector => (await axe.run(document.querySelector(selector), {
          runOnly: {type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations
          .map(v=>[v.id,v.nodes.map(n=>n.target)])""", selector)
        assert not problems, problems
        print('Accessibility scan passed',selector,flush=True)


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
    scan(page, 'dialog')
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
    for route in ('plans', 'checkout'):
        page.goto(site+'/?view='+route)
        expect(page.locator('#search-form')).to_be_visible()
        assert not page.locator('[href*=signin],[href*=mailto],[data-pay],[data-sim],[data-nav=plans],#staff-panel').count()
    print('Both profiles, save, reply, minimum, islands, preview, pending, withdrawal and reset passed', flush=True)


def lookup(page, reference):
    page.fill('#review-lookup input', reference)
    page.click('#review-lookup button')
    expect(page.locator('#review-list h2')).to_contain_text('Reference lookup')


def decide(page, action):
    page.click('[data-decision="'+action+'"]:visible')
    expect(page.locator('#review-decision [name=confirmed]')).not_to_be_checked()
    page.check('#review-decision [name=confirmed]')
    check_width(page)
    page.click('#review-decision [type=submit]')
    expect(page.locator('#review-result')).to_be_focused()


def review(page, site):
    reset(page)
    home = submit(page, site, 'offer')
    wanted = submit(page, site, 'wanted')
    page.click('main [data-nav=review]')
    expect(page.locator('h1')).to_have_text('Simulated administrator')
    expect(page.locator('[data-queue=pending] span')).to_have_text('2')
    expect(page.locator('[data-queue=live] span')).to_have_text('14')
    check_width(page)
    assert not page.locator('main [name=proof],main [href],main [data-role]').count()
    lookup(page, 'lookup-canary')
    expect(page.locator('#review-list')).to_contain_text('No pending or published')
    expect(page.locator('[data-decision]')).to_have_count(0)
    assert page.url == site+'/?view=review'
    page.reload()
    expect(page.locator('#review-lookup input')).to_have_value('')
    page.click('[data-sources]')
    expect(page.locator('#source-health')).to_contain_text(version)
    page.click('#source-health [data-dismiss]')
    lookup(page, home)
    expect(page.locator('[data-row]')).to_have_count(1)
    page.click('[data-check]')
    expect(page.locator('[data-advice]').first).to_contain_text('Welsh occupation contracts')
    check_width(page)
    scan(page, '#staff-panel')
    page.click('[data-dismiss]')
    page.click('[data-leave-row]')
    expect(page.locator('[data-row] summary')).to_be_focused()
    page.click('[data-row] summary')
    page.click('[data-decision=approve]')
    expect(page.locator('#review-decision')).to_contain_text(home)
    scan(page, 'dialog')
    page.click('#review-decision [type=submit]')
    expect(page.locator('#review-decision')).to_be_visible()
    page.check('#review-decision [name=confirmed]')
    page.click('#review-decision [data-close]')
    expect(page.locator('[data-decision=approve]')).to_be_focused()
    page.click('[data-decision=reject]')
    page.keyboard.press('Escape')
    expect(page.locator('[data-decision=reject]')).to_be_focused()
    page.click('footer [data-nav=community]')
    expect(page.locator('main')).not_to_contain_text('demo-copy')
    page.click('footer [data-nav=review]')
    lookup(page, home)
    decide(page, 'approve')
    expect(page.locator('#review-result')).to_contain_text('Approved')
    page.click('#review-result button')
    expect(page.locator('#community-results')).to_contain_text('demo-copy offer')
    page.reload()
    expect(page.locator('#community-results')).to_contain_text('demo-copy offer')
    expect(page.locator('#community-results')).not_to_contain_text('demo-copy wanted')
    page.click('[data-save-home="'+home+'"]')
    page.click('[data-ad="'+home+'"]')
    page.click('[data-enquire]')
    page.click('#msg-form button')
    expect(page.locator('main')).to_contain_text('demo-copy offer')
    page.click('footer [data-nav=review]')
    lookup(page, home)
    expect(page.locator('[data-row]')).to_contain_text('Published')
    decide(page, 'unpublish')
    expect(page.locator('#review-result')).to_contain_text('Unpublished')
    page.reload()
    page.click('footer [data-nav=account]')
    expect(page.locator('[data-role=renter]')).to_have_attribute('aria-pressed','true')
    page.click('[data-role=landlord]')
    expect(page.locator('article').filter(has_text='demo-copy offer')).to_contain_text('Unpublished')
    page.click('main [data-nav=messages]')
    expect(page.locator('main')).not_to_contain_text('demo-copy offer')
    page.click('footer [data-nav=review]')
    lookup(page, wanted)
    page.click('[data-check]')
    page.wait_for_selector('[data-dismiss]')
    page.click('[data-disable]')
    expect(page.locator('[data-check]')).to_be_hidden()
    expect(page.locator('[data-dismiss]')).to_have_count(0)
    decide(page, 'reject')
    expect(page.locator('#review-result')).to_contain_text('Rejected')
    page.reload()
    page.click('main [data-nav=account]')
    page.click('[data-role=renter]')
    expect(page.locator('article').filter(has_text='demo-copy wanted')).to_contain_text('Rejected')
    page.click('footer [data-nav=community]')
    expect(page.locator('main')).not_to_contain_text('demo-copy')
    page.goto(site+'/?view=saved')
    expect(page.locator('main')).not_to_contain_text('demo-copy')
    page.goto(site+'/?view=advert&id='+home)
    expect(page.locator('main')).to_contain_text('Advert unavailable')
    reset(page)
    ref = submit(page, site, 'wanted')
    page.click('main [data-nav=review]')
    lookup(page, ref)
    decide(page, 'approve')
    page.click('#review-result button')
    expect(page.locator('#community-results')).to_contain_text('demo-copy wanted')
    page.click('footer [data-nav=account]')
    page.click('[data-withdraw="'+ref+'"]')
    page.click('#confirm-action')
    page.click('footer [data-nav=review]')
    lookup(page, ref)
    expect(page.locator('[data-row]')).to_have_count(0)
    page.click('footer [data-nav=community]')
    expect(page.locator('main')).not_to_contain_text('demo-copy')
    print('Assisted checks, cancellation, approval, search, unpublish, rejection and withdrawal passed', flush=True)


def older_records(page, site):
    reset(page)
    page.click('footer [data-nav=review]')
    for size in (151, 501):
        # Equal timestamps, oldest insertion last. Only the isolated test tab is seeded.
        page.evaluate("""size => {
          const key = 'letmallow-demo-v1';
          const data = JSON.parse(sessionStorage.getItem(key));
          data.messages = [];
          data.records = Array.from({length:size}, (_,i) => ({
            ...data.records[0], id:'row-'+(size-i), title:'Fictional home '+(size-i)
          }));
          sessionStorage.setItem(key, JSON.stringify(data));
        }""", size)
        page.reload()
        page.click('[data-queue=live]')
        expect(page.locator('[data-queue=live] span')).to_have_text(str(size))
        if size == 151:
            for _ in range(15):
                page.click('[data-page="1"]')
            expect(page.locator('[data-row=row-1]')).to_be_visible()
            expect(page.locator('[data-page="1"]')).to_have_count(0)
            page.click('[data-page="-1"]')
        lookup(page, 'row-1')
        expect(page.locator('[data-row=row-1]')).to_be_visible()
        check_width(page)
        decide(page, 'unpublish')
        page.reload()
        expect(page.locator('[data-queue=live] span')).to_have_text(str(size-1))
        lookup(page, 'row-1')
        expect(page.locator('[data-row]')).to_have_count(0)
    reset(page)
    page.click('footer [data-nav=review]')
    expect(page.locator('[data-queue=live] span')).to_have_text('14')
    lookup(page, 'garden')
    page.click('[data-decision=unpublish]')
    page.check('[name=confirmed]')
    now = page.evaluate('Date.now()')
    page.clock.set_fixed_time((now / 1000) + 31*86400)
    page.click('#review-decision [type=submit]')
    expect(page.locator('#review-result')).to_contain_text('No decision was applied')
    expect(page.locator('[data-queue=live] span')).to_have_text('0')
    page.clock.set_fixed_time(now / 1000)
    page.reload()
    expect(page.locator('[data-queue=live] span')).to_have_text('14')
    print('Pagination, lookup, oldest of 151 and 501, reset and stale confirmation passed', flush=True)


def resilience(browser, site):
    page = browser.new_page(viewport={'width':320,'height':700})
    page.set_default_timeout(8000)
    observe(page)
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
    page.click('main [data-nav=review]')
    page.click('[data-row] summary')
    expect(page.locator('[data-check]')).to_be_hidden()
    decide(page, 'approve')
    page.click('#review-result button')
    expect(page.locator('#community-results')).to_contain_text('demo-copy blocked')
    page.reload()
    expect(page.locator('main')).not_to_contain_text('demo-copy')
    expect(page.locator('#storage-note')).to_contain_text('until reload')
    page.close()
    print('Blocked storage, manual enquiry, submission, approval, search and reload passed', flush=True)


def rollback(browser, site):
    # Serve the built module with the release switch off, leaving both builds intact.
    page = browser.new_page()
    page.set_default_timeout(10000)
    observe(page)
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
    ref = submit(page, site, 'offer')
    page.click('main [data-nav=review]')
    lookup(page, ref)
    expect(page.locator('[data-check]')).to_be_hidden()
    expect(page.locator('[data-sources]')).to_be_hidden()
    decide(page, 'approve')
    page.click('#review-result button')
    expect(page.locator('#community-results')).to_contain_text('demo-copy offer')
    assert not any('/agent/' in url for url in calls)
    page.close()
    print('Manual search, editor and review with the build switch off passed on',site,flush=True)


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
        for site, width in [(public,320),(private,1280)]:
            page = browser.new_page(viewport={'width':width,'height':820})
            page.set_default_timeout(12000)
            observe(page)
            exercise(page,site)
            journeys(page,site)
            reset_history(page,site)
            review(page,site)
            older_records(page,site)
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
