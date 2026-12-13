import test from 'node:test';
import assert from 'node:assert/strict';
import { interpret, defaults } from '../public/market/agent/interpret.mjs';
import { monthly } from '../public/market/agent/price.mjs';
import { match } from '../public/market/domain.mjs';
import { critical, ambiguous } from './agent/unseen.mjs';
const search = (s, base) => interpret(s, 'search', base);
test('R01 · six historical probes now confirm, clarify or respect the bound', () => {
  const studio = search('a studio in Caerdydd up to £900');
  assert.equal(studio.filters.area, 'Cardiff');
  assert.match(studio.warnings.join(), /Studios/);
  const neg = search('a flat, not a room in Bristol under £900');
  assert.equal(neg.filters.max, 899);
  assert.equal(neg.filters.kind, 'flat');
  assert.equal(neg.auto, false);
  const weekly = search('room in BS30 £200 pw');
  assert.equal(weekly.filters.max, 866);
  assert.match(weekly.basis, /52/);
  assert.equal(search('in Bristol or Cardiff up to £900').code, 'AMBIGUOUS_PLACE');
  assert.equal(search('house in Ynys Môn').filters.area, 'Anglesey');
  assert.equal(search('room in Jersey £900').status, 'denied');
});
test('R01 · independently check strict and inclusive comparisons in pence', () => {
  for (const weekly of [true, false])
    for (const strict of [true, false])
      for (const minimum of [true, false])
        for (const pence of [
          105, 1000, 1234, 15000, 20000, 20001, 89999, 90000, 90001, 100000, 101500, 210300, 400000,
        ]) {
          const n = monthly(pence, { weekly, minimum, strict });
          for (const rent of [n - 1, n, n + 1]) {
            const diff = rent * 100 * (weekly ? 12 : 1) - pence * (weekly ? 52 : 1);
            assert.equal(
              minimum ? rent >= n : rent <= n,
              minimum ? (strict ? diff > 0 : diff >= 0) : strict ? diff < 0 : diff <= 0
            );
          }
        }
});
test('R01 · filter changes preserve bills, mode, district and roles', () => {
  const f = search('Room in BS30 9AA up to £900 a month with bills included').filters;
  assert.deepEqual(f, { ...defaults(false), area: 'BS30', max: 900, kind: 'room', bills: 'Included' });
  const changed = search('Make that £850', f);
  assert.deepEqual(changed.filters, { ...f, max: 850 });
  assert.equal(f.max, 900);
  const a = { area: 'BS30', kind: 'room', nation: 'England', rent: 900, bills: 'Included' };
  assert(match(a, f));
  for (const delta of [
    { rent: 901 },
    { kind: 'wanted' },
    { bills: 'Part included' },
    { bills: 'To confirm' },
    { area: 'BS3' },
  ])
    assert(!match({ ...a, ...delta }, f));
  const tenant = search('Bristol budgets from £200 per week', defaults(true));
  assert.equal(tenant.filters.min, 867);
  for (const rent of [866, 867, 900])
    assert.equal(match({ ...a, area: 'Bristol', rent, kind: 'wanted' }, tenant.filters), rent >= 867);
  assert.equal(search('£900', defaults(true)).auto, false);
});
test('R01 · jurisdiction and directional aliases', () => {
  for (const [q, area, nation, ok] of [
    ['Cardiff', 'Caerdydd', 'Wales', true],
    ['Holyhead', 'Anglesey', 'Wales', false],
    ['Caergybi', 'Holyhead', 'Wales', true],
    ['Anglesey', 'Caergybi', 'Wales', true],
    ['Cardiff', 'Cardiff', 'England', false],
    ['Isle of Wight', 'Isle of Wight', 'England', true],
    ['BS3', 'BS30', 'England', false],
    ['Bath', 'Bathgate', 'England', false],
  ]) {
    assert.equal(match({ area, nation, kind: 'flat' }, search(q).filters), ok, q);
  }
});
test('R07 · sensitive context and Unicode limits', () => {
  assert.deepEqual(
    search('I receive benefits and need a flat in Cardiff'),
    search('I need a flat in Cardiff')
  );
  assert.equal(search('🧭'.repeat(501)).code, 'BAD_INPUT');
  assert.notEqual(search('🧭'.repeat(500)).code, 'BAD_INPUT');
});
for (const [topic, examples] of Object.entries(critical))
  for (const text of examples)
    test('R04/R07 · ' + text, () => assert.equal(search(text).topic ?? search(text).status, topic));
for (const text of ambiguous) test('R01 · hold ' + text, () => assert(!search(text).auto, text));
