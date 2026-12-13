import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createDemo, demoKey } from '../public/market/demo-market.mjs';
import { match, contactQuestions, contactReplies } from '../public/market/domain.mjs';

function fixture() {
  const entries = new Map([['lm-resume-offer', 'legacy'], ['lm-searches', 'legacy']]);
  const storage = {
    getItem: (key) => entries.get(key),
    setItem: (key, value) => entries.set(key, value),
    removeItem: (key) => entries.delete(key),
  };
  return { entries, storage, open: () => createDemo(() => storage) };
}

const draft = {
  title: 'Fictional flat', body: 'A sample flat with a separate kitchen and a desk.',
  area: 'Cardiff', nation: 'Wales', rent: '850', kind: 'flat', bills: 'Included',
};

test('demo data supports both price boundaries, Welsh aliases and islands in both journeys', () => {
  const { ads } = fixture().open().feed();
  const prices = (filter) => ads.filter((ad) => match(ad, filter)).map((a) => a.rent);
  const room = { area: 'BS30', kind: 'room', max: 900, bills: 'Included' };
  assert.deepEqual(prices(room), [850, 900]);
  assert.deepEqual(prices({ ...room, max: 850 }), [850]);
  assert.deepEqual(prices({ area: 'Bristol', kind: 'wanted' }), [900, 899]);
  assert.deepEqual(prices({ area: 'Bristol', kind: 'wanted', min: 900 }), [900]);
  for (const area of ['Caerdydd', 'Ynys Môn', 'Isle of Wight']) {
    for (const kind of ['any', 'wanted']) assert.ok(prices({ area, kind }).length);
  }
});

test('pending records survive reload and cannot be found, saved, contacted or made live by form fields', () => {
  const { open } = fixture();
  const demo = open();
  const id = demo.submit({ ...draft, id: 'injected', status: 'live', proof: 'discard', reviewer: true });
  const wanted = demo.submit({ ...draft, kind: 'wanted' });
  const next = open();
  assert.deepEqual(next.pending().map((ad) => ad.id), [wanted, id]);
  assert.equal(next.account().ads[0].id, wanted);
  assert.throws(() => next.withdraw(id));
  next.select('landlord');
  assert.equal(next.account().ads[0].id, id);
  for (const ad of next.pending()) {
    assert.equal(ad.status, 'pending');
    assert.equal(ad.rent, 850);
    assert.ok(!('proof' in ad || 'reviewer' in ad));
    assert.ok(!next.feed().ads.some((a) => a.id === ad.id));
    assert.throws(() => next.toggle('homes', ad.id));
    assert.throws(() => next.enquire(ad.id, contactQuestions[0]));
  }
  next.pending()[0].status = 'live';
  assert.equal(next.pending()[0].status, 'pending');
  next.withdraw(id);
  assert.deepEqual(open().pending().map((a) => a.id), [wanted]);
  assert.throws(() => next.select('reviewer'));
});

test('submission validates structured fields and rejects contact details without saving the input', () => {
  const { open } = fixture();
  const demo = open();
  for (const invalid of [{ rent: 0 }, { rent: '850.50' }, { kind: 'other' }, { nation: 'Scotland' },
    { area: 'Glasgow' }, { bills: 'maybe' }, { title: 'tiny' }, { body: 'short' },
    { title: 'Contact test@example.invalid' }, { body: 'Find the listing at https://example.invalid/demo' }]) {
    assert.throws(() => demo.submit({ ...draft, ...invalid }));
  }
  assert.deepEqual(open().pending(), []);
});

test('fixed enquiries and replies stay with the correct profiles in both directions', () => {
  for (const [advert, sender, recipient, q, r] of [
    ['garden', 'renter', 'landlord', 2, 2], ['bristol-wanted', 'landlord', 'renter', 3, 4],
  ]) {
    const { open } = fixture();
    const demo = open();
    assert.throws(() => demo.enquire(advert, 'free text'));
    demo.enquire(advert, contactQuestions[q]);
    assert.equal(demo.role, sender);
    const message = demo.account().sent[0];
    assert.throws(() => demo.reply(message.id, contactReplies[r]));
    demo.select(recipient);
    assert.deepEqual(demo.account().inbox[0], message);
    assert.throws(() => demo.reply(message.id, 'free text'));
    demo.reply(message.id, contactReplies[r]);
    const next = open();
    next.select(sender);
    assert.equal(next.account().sent[0].answer, contactReplies[r]);
    next.select(recipient);
    next.withdraw(advert);
    assert.ok(!open().account().inbox.some((m) => m.id === message.id));
  }
});

test('saved items and local changes persist together, and reset touches only the demo', () => {
  const { open, entries } = fixture();
  const demo = open(), start = demo.session;
  const values = { homes: 'loft', places: 'bristol', searches: '/?view=search&area=BS30&max=900' };
  for (const [key, value] of Object.entries(values)) {
    assert.ok(demo.toggle(key, value));
    assert.deepEqual(open().saved(key), [value]);
  }
  demo.enquire('loft', contactQuestions[1]);
  demo.submit(draft);
  demo.withdraw('loft');
  assert.deepEqual(open().saved('homes'), []);
  demo.reset();
  const next = open();
  assert.notEqual(next.session, start);
  for (const key of Object.keys(values)) assert.deepEqual(next.saved(key), []);
  assert.deepEqual(next.pending(), []);
  assert.equal(next.role, 'renter');
  assert.deepEqual(next.account().sent, []);
  assert.ok(next.feed().ads.find((ad) => ad.id === 'loft'));
  assert.equal(entries.get('lm-resume-offer'), 'legacy');
  assert.equal(entries.get('lm-searches'), 'legacy');
  assert.equal(entries.size, 3);
});

test('missing, corrupt, quota-limited and revoked storage never trigger a remote fallback', (t) => {
  const send = t.mock.method(globalThis, 'fetch', () => { throw Error('Unexpected network'); });
  const { open, storage, entries } = fixture();
  for (const raw of ['{', '{}', 'null', '{"session":"x","role":"reviewer"}']) {
    entries.set(demoKey, raw);
    assert.ok(open().feed().ads.length);
  }
  const deny = () => { throw Error('Access denied'); };
  const existing = open();
  storage.setItem = deny;
  for (const demo of [existing, createDemo(deny), open(), createDemo(() => ({ getItem: deny }))]) {
    demo.toggle('homes', 'garden');
    assert.equal(demo.persistent, false);
    demo.submit(draft);
    assert.equal(demo.pending().length, 1);
    demo.enquire('loft', contactQuestions[0]);
    assert.equal(demo.account().sent.length, 1);
    demo.reset();
    assert.deepEqual(demo.saved('homes'), []);
    assert.deepEqual(demo.pending(), []);
  }
  assert.equal(send.mock.callCount(), 0);
});

test('browser modules have no marketplace transport, live sign-in, billing or data submission URLs', () => {
  const root = new URL('../public/market/', import.meta.url);
  for (const file of readdirSync(root, { recursive: true }).filter((name) => /\.m?js$/.test(name))) {
    const source = readFileSync(new URL(file, root), 'utf8');
    assert.doesNotMatch(source, /\/api\/|sign(in|out)-with-chatgpt|mailto:|tally\.so|data-pay|data-sim|data-nav="plans"|\b(fetch|sendBeacon|XMLHttpRequest|WebSocket)\s*\(/, file);
  }
});
