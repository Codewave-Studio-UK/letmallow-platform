export const support = 'mailto:codewavestudiohq@gmail.com';
export const fraud = 'https://www.reportfraud.police.uk/rental-fraud/';
export const ons = 'https://www.ons.gov.uk/explore-local-statistics/';
const published = '2026-11-18';
const day = 86400000;

export const helpApproved = true;
const council = {
  E06000023: ['Bristol', 'England', 'D1'],
  W06000015: ['Cardiff', 'Wales', 'D2'],
};
const licence = 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/';
const credit = 'Office for National Statistics · Open Government Licence v3.0';
const metric = 'ONS average monthly private rent';
export const areas = Object.entries(council).map(([areaCode, [label, nation, sourceId]]) => ({
  id: label.toLowerCase() + '-202610',
  areaCode,
  label,
  nation,
  sourceId,
  unit: 'GBP/month',
  metric,
  period: '2026-10',
  source: 'https://www.ons.gov.uk/visualisations/housingpriceslocal/' + areaCode + '/',
  licence,
  credit,
  published,
  checked: '2026-12-13',
  reviewerRole: 'content reviewer',
  version: 1,
  approved: false,
  due: Date.parse(published) + 28 * day,
  expires: Date.parse(published) + 45 * day,
}));
const topics = {
  safety: [
    'Pause before paying. Arrange an in-person viewing yourself or through someone you trust. I can’t verify this advertiser.',
    'L16',
  ],
  report: [
    'Copy the advert reference and describe the concern in the report form. Opening the form does not send a report.',
    'P7',
  ],
  account: [
    'An advert might be awaiting review, expired or removed. Open Your account to check its status.',
    'P4',
  ],
  contact: [
    'Open the advert and choose Send a free enquiry. You choose the question and when to send it. Sign-in is required.',
    'P4',
  ],
  privacy: [
    'Questions stay in this tab. Applied filters can appear in browser history. Remove saved searches under Saved.',
    'P3',
  ],
  provider: [
    'External searches open another website. Enter the filters again and check rent and availability.',
    'P3',
  ],
  field: [
    'Use a general area, £1 to £100,000 per month, a title of 5–90 characters and a description of 25–1,200 characters.',
    'P6',
  ],
  lookup: ['Council averages cannot establish the price of a room or street. Check the ONS lookup.', 'D3'],
  limits: [
    'I recognise some Welsh place names. Questions and answers are in English. You can also use the standard filters for England and Wales.',
    'P2',
  ],
  human: [
    'Use the report form or email Codewave Studio. Include only the details needed for your question.',
    'P7',
  ],
};
const reviewed = '2026-12-13';
export const helpCards = Object.entries(topics).map(([topic, [text, sourceId]]) => ({
  id: 'help-' + topic,
  topic,
  text,
  sourceId,
  version: 1,
  scope: 'England and Wales',
  reviewerRole: 'content reviewer',
  checked: reviewed,
  due: Date.parse(reviewed) + 60 * day,
  expires: Date.parse(reviewed) + 90 * day,
  approved: helpApproved,
}));
export const cards = [...areas, ...helpCards];
export function sourceState(card, now = Date.now()) {
  const ref = cards.find((c) => c.id === card?.id);
  const area = Boolean(ref?.areaCode);
  if (
    !ref ||
    !card.approved ||
    (area && (!Number.isInteger(card.value) || card.value < 1 || card.value > 1000000)) ||
    !Number.isFinite(now) ||
    !(now >= Date.parse(card.checked)) ||
    Object.keys(ref).some((k) => k !== 'approved' && card[k] !== ref[k]) ||
    Object.keys(card).some((k) => !(area && k === 'value') && !Object.hasOwn(ref, k))
  )
    return 'disabled';
  return now >= card.expires ? 'expired' : now >= card.due ? 'due' : 'current';
}
for (const card of cards) Object.freeze(card);
Object.freeze(cards);
