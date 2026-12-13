import { places } from './places.mjs';
export const normalise = (v) =>
  String(v || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
export const label = (p) => (p.id === 'anglesey' ? 'Anglesey' : p.place);

const names = [
  ...places.map((p) => [
    label(p),
    p.nation,
    ...({ cardiff: ['Caerdydd'], anglesey: ['Ynys Môn', 'Isle of Anglesey'] }[p.id] ?? []),
  ]),
  ['Holyhead', 'Wales', 'Caergybi'],
  ['Swansea', 'Wales', 'Abertawe'],
  ['Isles of Scilly', 'England'],
  ['Newport', 'Wales', 'Casnewydd'],
  ['Bath', 'England'],
  ['Horfield', 'England'],
  ['Leeds', 'England'],
  ['Birmingham', 'England'],
  ['Oxford', 'England'],
  ['Exeter', 'England'],
  ['Plymouth', 'England'],
];
const entries = names.map(([name, nation, ...aliases]) => ({
  name,
  nation,
  aliases: [name, ...aliases].map(normalise),
}));
const contains = (text, term) => (' ' + text + ' ').includes(' ' + term + ' ');
export const district = /^[a-z]{1,2}\d[\da-z]?$/i;
export const postcode = /\b([a-z]{1,2}\d[\da-z]?)\s*\d[a-z]{2}\b/gi;
export const outward = (s) => s.replace(postcode, (_, part) => part.toUpperCase()).trim();
export const outside = (s) =>
  /\b(jersey|guernsey|isle of man|scotland|edinburgh|glasgow|ireland|belfast|dublin|aberdeen|orkney|shetland|channel islands)\b/.test(
    normalise(s)
  );
export function locations(text) {
  const value = normalise(text);
  return entries.filter((p) => p.aliases.some((alias) => contains(value, alias)));
}
export function findPlace(text) {
  const found = locations(text);
  return places.find((p) =>
    found.some((x) => x.name === label(p) || (p.id === 'anglesey' && x.name === 'Holyhead'))
  );
}
export function placeMatches(ad, filter) {
  const query = normalise(filter.area);
  const country = filter.nation;
  if (!['England', 'Wales'].includes(ad.nation) || (country && country !== ad.nation) || outside(query))
    return false;
  if (!query || normalise(ad.nation) === query) return true;
  const value = normalise(outward(ad.area));
  if (district.test(query)) return contains(value, query);
  const known = entries.find((p) => p.aliases.includes(query));
  if (!known) return contains(value, query);
  if (known.nation !== ad.nation) return false;
  return (
    known.aliases.some((alias) => contains(value, alias)) ||
    (known.name === 'Anglesey' && (contains(value, 'holyhead') || contains(value, 'caergybi')))
  );
}
