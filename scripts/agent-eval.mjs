import { development } from '../tests/agent/development.mjs';
import { unseen } from '../tests/agent/unseen.mjs';
import { predict } from '../public/market/agent/model.mjs';

const flatten = (set) =>
  Object.entries(set).flatMap(([intent, lines]) => lines.map((text) => ({ intent, text, ...score(text) })));
const score = (text) => {
  const { intent: guess, margin } = predict(text);
  return { guess, margin };
};
function measure(set, threshold, intent) {
  const eligible = set.filter((r) => (intent ? r.intent === intent : r.intent !== 'unknown'));
  const routed = set.filter((r) => r.guess && r.margin > threshold && (!intent || r.guess === intent));
  const correct = routed.filter((r) => r.guess === r.intent);
  return {
    correct: correct.length,
    routed: routed.length,
    precision: correct.length / routed.length,
    coverage: eligible.filter((r) => r.guess && r.margin > threshold).length / eligible.length,
  };
}
const dev = flatten(development);
const threshold = [0, ...dev.map((x) => x.margin)]
  .sort((a, b) => a - b)
  .find((t) => {
    const { precision, coverage } = measure(dev, t);
    return precision >= 0.95 && coverage >= 0.85;
  });
console.log({ threshold, development: measure(dev, threshold) });
if (process.argv.includes('--test')) {
  const test = flatten(unseen);
  for (const key of [...Object.keys(unseen), undefined])
    console.log(key || 'all', measure(test, threshold, key));
}
