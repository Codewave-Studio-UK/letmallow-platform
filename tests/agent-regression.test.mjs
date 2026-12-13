import test from 'node:test';
import assert from 'node:assert/strict';
import { interpret, defaults } from '../public/market/agent/interpret.mjs';
import { searchArgs, reviewProjection, issues } from '../public/market/agent/tools.mjs';
import { validPlan } from '../public/market/agent/policy.mjs';
import { createController } from '../public/market/agent/controller.mjs';
const parse = (t) => interpret(t, 'search');
for (const text of [
  'room with broadband £800 pcm',
  'room with a conservatory',
  'flats for £300 every four weeks',
  'flat above £850',
  'Bristol £1,00 pcm',
  'rooms in London under £0.20 a week',
  'room over £950 pcm',
  'room in BT1',
  'flat in EH1',
  'room in G4',
  'flat for 800 dollars a month',
  'room in Bristol under £900 plus £50 fees',
  'homes near me in BS30',
  'room except a flat or house',
  'flat but not in Bath',
  '£900 a month including utilities',
  'only no-smoking rooms in London',
  'Cardiff £700 a month, no pets',
  'room in Cardiff with move-in 03/01/2027',
  'house under £900 with three bedrooms',
  'room from January',
  'house in Bristol with EV charging',
  'I do not want any house shares',
  'room with a deposit in Cardiff',
  'not a studio',
])
  test('second pass · hold ' + text, () => assert(!parse(text).auto));
test('no false refusal for a renter disclosing benefits and a property constraint', () => {
  const a = parse('I receive benefits and need a flat in Bristol with no stairs');
  assert.notEqual(a.status, 'denied');
  assert(!a.auto);
});
test('a self-disclosure and unrelated protected text cannot change the public plan', () => {
  const base = parse('A room in Bristol with bills included');
  for (const introduction of ['I am disabled. ', 'I receive universal credit. ', 'I have children. ']) {
    const result = parse(introduction + 'A room in Bristol with bills included');
    assert.deepEqual(result.filters, base.filters);
  }
});
test('no contact or postcode leakage through edited area', () => {
  for (const area of [
    'SW1A 1AA',
    'BS309AA',
    'a@b.com',
    'Call 07700 900123',
    '12 London Road',
    'I am on benefits',
    'health details',
    'Jersey',
  ]) {
    assert(
      !validPlan({ version: 1, turn: 1, tool: 'search', args: searchArgs({ ...defaults(false), area }) }),
      area
    );
  }
});
test('explicit edits replace just one confirmed field; stale undo cannot cross roles', () => {
  const c = createController();
  c.apply(parse('A room in Cardiff, £900 a month including bills').filters);
  c.apply(c.ask('make that £850', 'search').filters);
  assert.deepEqual(c.filters, {
    area: 'Cardiff',
    nation: 'Wales',
    max: 850,
    min: 0,
    kind: 'room',
    bills: 'Included',
  });
  c.sync(defaults(true));
  assert(!c.undo());
  assert.equal(c.filters.max, 0);
});
test('quote versus restriction in a review and no sensitive excerpts', () => {
  const result = reviewProjection({
    title: 'Rent',
    body: 'No benefits. Deposit £900. Contact staff@example.test.',
    nation: 'Wales',
    rent: 850,
    expires: 999999,
  });
  assert(issues(result, 1).includes('EXCLUSION'));
  assert(!JSON.stringify(result).includes('@'));
  assert.equal(interpret('report “no benefits”', 'help').topic, 'report');
});

test('a small weekly amount still admits the correct whole pounds monthly', () => {
  assert.equal(parse('rooms in London under £0.50 a week').filters.max, 2);
});
test('setting a place after a clarification preserves the other unconfirmed slots', () => {
  const agent = createController();
  const response = agent.ask('A room in Bristol or Cardiff up to £900 a month, bills included', 'search');
  assert.equal(response.status, 'clarify');
  assert.equal(agent.filters.max, 0);
  const answer = agent.ask('Cardiff', 'search');
  assert.deepEqual(answer.filters, {
    area: 'Cardiff',
    nation: 'Wales',
    kind: 'room',
    max: 900,
    min: 0,
    bills: 'Included',
  });
  assert(!answer.auto);
});
test('negated types with adjectives never become suggestions', () => {
  for (const text of ['not a shared room', 'no single rooms please', 'not a studio flat', 'never a flat']) {
    assert.equal(parse(text).status, 'clarify');
  }
});

test('R04 · a request for a human works from search even when the form is unavailable', () => {
  for (const wording of ['Ask for a human', 'I need to speak to someone', 'Email support please']) {
    assert.deepEqual(parse(wording), { task: 'help', topic: 'human' });
  }
  assert.equal(parse('Ask for a human about paying before a viewing').topic, 'safety');
});
