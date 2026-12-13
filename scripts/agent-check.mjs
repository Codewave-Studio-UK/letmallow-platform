import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { createController } from '../public/market/agent/controller.mjs';
import { searchArgs } from '../public/market/agent/tools.mjs';
import { snapshot } from '../public/market/snapshot.mjs';

const root = 'public/market/';
const files = [
  ...readdirSync(root + 'agent')
    .sort()
    .map((name) => 'agent/' + name),
  'locations.mjs',
  'review.mjs',
  'snapshot.mjs',
  'draft-review.mjs',
  'assistance.mjs',
  'smart-search.mjs',
];
const digest = createHash('sha256');
let bytes = 0;
for (const file of files) {
  const data = readFileSync(root + file);
  digest.update(file).update(data);
  bytes += gzipSync(data).byteLength;
  if (file.startsWith('agent/')) {
    assert.doesNotMatch(
      data.toString(),
      /\b(?:fetch|sendBeacon|eval|WebSocket)\s*\(|\b(?:indexedDB|sessionStorage|localStorage)\b/
    );
  }
  for (const output of ['netlify-dist', 'dist/client']) {
    assert(data.equals(readFileSync(output + '/market/' + file)), output + ' differs for ' + file);
  }
}
assert(bytes <= 100 * 1024);
console.log('Agent and adapters, gzip bytes', bytes);
console.log('Ordered input SHA-256', digest.digest('hex'));
const agent = createController();
const ads = Array.from({ length: 500 }, (_, i) => ({
  id: 'synthetic-' + i,
  kind: 'room',
  area: 'BS30',
  nation: 'England',
  rent: 650 + (i % 250),
  bills: 'Included',
  title: 'A room to rent',
  body: 'A synthetic advert in the district.',
  created: 1,
  expires: 100000,
}));
const feed = snapshot({ ads, serverNow: 100, truncated: true });
const run = () => {
  const request = agent.ask('Room in BS30 up to £900 a month with bills included', 'search');
  const args = searchArgs(request.filters);
  const result = agent.call('search', args, { feed, criteria: args, confirmed: true });
  assert.equal(result.status, 'ok');
  assert.equal(result.facts.length, 501);
  assert.equal(result.facts.at(-1).value, true);
};
const timed = () => {
  const start = performance.now();
  run();
  return performance.now() - start;
};
const first = timed();
const times = Array.from({ length: 100 }, timed).sort((a, b) => a - b);
console.log({
  node: process.version,
  platform: process.platform,
  firstTurnMs: first,
  p95Ms: times[94],
  peakProcessKiB: process.resourceUsage().maxRSS,
});
agent.reset();
