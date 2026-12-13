import { normalise } from './domain.mjs';

export const modelExamples = {
  room: [
    'a double room',
    'a room in a shared house',
    'flatshare',
    'share with housemates',
    'a bedroom in a shared flat',
    'a room with flatmates',
    'single room to rent',
    'a lodger room',
    'house share',
    'flat share',
  ],
  flat: [
    'a studio flat',
    'self contained apartment',
    'entire flat',
    'a flat to myself',
    'one bedroom apartment',
    'a maisonette',
    'two bedroom flat',
    'self contained studio',
  ],
  house: [
    'a terraced house',
    'detached property',
    'a house with a garden',
    'entire house',
    'whole townhouse',
    'family bungalow',
    'standalone cottage',
    'semi detached home',
  ],
};
const tokens = (t) =>
  normalise(t)
    .split(' ')
    .filter((w) => w && !['a', 'the', 'in', 'with', 'to', 'for', 'my', 'of', 'i'].includes(w));
const vocabulary = new Set(),
  model = {};
for (const [label, examples] of Object.entries(modelExamples)) {
  const counts = new Map();
  let total = 0;
  for (const e of examples)
    for (const word of tokens(e)) {
      counts.set(word, (counts.get(word) || 0) + 1);
      vocabulary.add(word);
      total++;
    }
  model[label] = { counts, total };
}
export function inferType(text) {
  // Let explicit home types take precedence over an ambiguous word such as “bedroom”.
  const phrase = normalise(text);
  if (/\b(rooms?|flat ?shares?|house ?shares?|shared (house|flat)|lodger)\b/.test(phrase)) return 'room';
  if (/\b(flats?|apartments?|studios?|maisonettes?)\b/.test(phrase)) return 'flat';
  if (/\b(houses?|bungalows?|cottages?|townhouses?)\b/.test(phrase)) return 'house';
  const words = tokens(text).filter((w) => vocabulary.has(w));
  if (!words.length) return 'any';
  const ranked = Object.entries(model)
    .map(([k, m]) => [
      k,
      words.reduce((s, w) => s + Math.log(((m.counts.get(w) || 0) + 1) / (m.total + vocabulary.size)), 0),
    ])
    .sort((a, b) => b[1] - a[1]);
  return ranked[0][1] - ranked[1][1] > 0.45 ? ranked[0][0] : 'any';
}
