import { contactQuestions, contactReplies, places } from './domain.mjs';
import { outside } from './locations.mjs';
import { snapshot, validFields, validId } from './snapshot.mjs';

export const demoKey = 'letmallow-demo-v1';
export const profiles = Object.freeze({ renter: 'Alex', landlord: 'Sam' });
export const ownerOf = (ad) => ad.kind === 'wanted' ? 'renter' : 'landlord';
export const enquirerFor = (ad) => ad.kind === 'wanted' ? 'landlord' : 'renter';
const lifetime = 30 * 86400;
const outcomes = { pending: { approve: 'live', reject: 'rejected' }, live: { unpublish: 'unpublished' } };
const now = () => Math.floor(Date.now() / 1000);
const reference = () => 'demo-' + crypto.getRandomValues(new Uint32Array(2)).join('-');

const samples = [
  ['garden', 'room', 'Bristol, BS30', 'England', 850, 'Included', 'Garden-facing double room',
    'Furnished double room with a desk and a shared garden. Rent includes heating, water, electricity and broadband.'],
  ['loft', 'room', 'Bristol, BS30', 'England', 900, 'Included', 'Loft room with an en suite',
    'A double room on the top floor with its own shower room. Heating, electricity, water and broadband are included.'],
  ['bristol-wanted', 'wanted', 'Bristol', 'England', 900, 'Included', 'Double room wanted near a bus route',
    'Looking for a furnished room in Bristol with bills included and space for a desk.'],
  ['bristol-share', 'wanted', 'Bristol', 'England', 899, 'Included', 'Looking for a Bristol house share',
    'I would like a room with a shared kitchen and somewhere to store a bicycle.'],
  ['cardiff', 'flat', 'Cardiff, CF10', 'Wales', 1050, 'Excluded', 'One-bedroom flat with a balcony',
    'A first-floor flat with a separate kitchen, a small balcony and space to work from home.'],
  ['cardiff-wanted', 'wanted', 'Cardiff', 'Wales', 1100, 'Excluded', 'One-bedroom flat wanted in Cardiff',
    'I am looking for an unfurnished flat within walking distance of a railway station.'],
  ['anglesey', 'house', 'Holyhead, Anglesey', 'Wales', 980, 'Excluded', 'Two-bedroom terraced house',
    'An unfurnished terraced house with a rear yard and a separate dining room.'],
  ['anglesey-wanted', 'wanted', 'Anglesey', 'Wales', 1000, 'To confirm', 'Home wanted on Anglesey',
    'Looking for a two-bedroom home on Anglesey with some outside space.'],
  ['wight', 'room', 'Ryde, Isle of Wight', 'England', 675, 'Included', 'Furnished room in Ryde',
    'A room in a shared house with use of the garden. Rent includes heating, water and electricity.'],
  ['wight-wanted', 'wanted', 'Isle of Wight', 'England', 750, 'Included', 'Room wanted on the Isle of Wight',
    'Looking for a room near a bus stop with bills included in the monthly rent.'],
  ['london', 'flat', 'London', 'England', 1650, 'Excluded', 'Flat with a shared courtyard',
    'A one-bedroom flat overlooking a shared courtyard. The kitchen has room for a dining table.'],
  ['london-wanted', 'wanted', 'London', 'England', 1700, 'To confirm', 'Looking for a London flat',
    'I would like a one-bedroom flat with access to a garden or courtyard.'],
  ['manchester', 'house', 'Manchester', 'England', 1250, 'Part included', 'Terraced home with a patio',
    'A two-bedroom house with a patio and a small study. Water is included in the rent.'],
  ['manchester-wanted', 'wanted', 'Manchester', 'England', 1300, 'To confirm', 'House wanted in Manchester',
    'Looking for a two-bedroom house with a separate room for home working.'],
];

function initial() {
  const created = now();
  return {
    session: reference(),
    role: 'renter',
    records: samples.map(([id, kind, area, nation, rent, bills, title, body]) => ({
      id, kind, area, nation, rent, bills, title, body, created, expires: created + lifetime, status: 'live',
    })),
    messages: [{ id: 'example', advert: 'cardiff-wanted', question: contactQuestions[3], answer: '' }],
    homes: [],
    places: [],
    searches: [],
  };
}

function feedFor(records) {
  const serverNow = now();
  const rows = records.filter((a) => a.status === 'live' && a.expires > serverNow);
  const ads = rows.slice(0, 500).map(({ id, kind, area, nation, rent, bills, title, body, created, expires }) =>
    ({ id, kind, area, nation, rent, bills, title, body, created, expires }));
  return snapshot({ ads, serverNow, truncated: rows.length > ads.length });
}

export function questionsFor(ad) {
  return ad.kind === 'wanted' ? contactQuestions.slice(3) : contactQuestions.slice(0, 3);
}
export function repliesFor(ad) {
  return ad.kind === 'wanted' ? contactReplies.slice(4) : contactReplies.slice(0, 4);
}

export const hasContact = (s) => /[\w.+-]+@[\w.-]+\.[a-z]{2,}|https?:\/\/|(?:\+44|\b0)\s*\d[\d\s()-]{8,}\d/i.test(s);
function content(input) {
  const { kind, nation, bills } = input;
  const clean = (s) => typeof s === 'string' ? s.trim() : '';
  const area = clean(input.area), title = clean(input.title), body = clean(input.body);
  const rent = ['number', 'string'].includes(typeof input.rent) ? Number(input.rent) : NaN;
  const ad = { kind, nation, area, rent, bills, title, body };
  if (!validFields(ad) || outside(area) || !title || title.length < 5 || title.length > 90 ||
      !body || body.length < 25 || body.length > 1200 || [area, title, body].some(hasContact))
    throw Error('Check the area, price and description. Use fictional details without contact information or links.');
  return ad;
}

function validSaved(kind, value) {
  if (kind === 'homes') return validId(value);
  if (kind === 'places') return places.some((p) => p.id === value);
  return kind === 'searches' && typeof value === 'string' &&
    /^\/\?view=(search|community|wanted)(&|$)/.test(value) && value.length < 2048;
}

function restore(raw) {
  const data = JSON.parse(raw);
  if (!validId(data.session) || !Object.hasOwn(profiles, data.role) ||
      !['homes', 'places', 'searches'].every((key) => Array.isArray(data[key]) &&
        data[key].every((value) => validSaved(key, value)))) throw Error('Invalid demo');
  if (!Array.isArray(data.records)) throw Error('Invalid sample records');
  const records = new Map();
  for (const ad of data.records) {
    if (!validId(ad.id) || records.has(ad.id) || !['live', 'pending', 'rejected', 'unpublished'].includes(ad.status) ||
        !Number.isSafeInteger(ad.created) || ad.created < 0 || ad.expires !== ad.created + lifetime ||
        ad.expires > 8640000000000 || !validFields(ad)) throw Error('Invalid sample advert');
    content(ad);
    records.set(ad.id, ad);
  }
  if (!Array.isArray(data.messages) || !data.messages.every((m) => {
    const ad = records.get(m.advert);
    return validId(m.id) && ad?.status === 'live' && questionsFor(ad).includes(m.question) &&
      (m.answer === '' || repliesFor(ad).includes(m.answer));
  })) throw Error('Invalid sample message');
  return data;
}

// A single tab owns both fictional profiles. There is no remote transport or
// authentication option, even if reading, writing or removing storage fails.
export function createDemo(openStorage = () => sessionStorage) {
  let storage, state;
  function save() {
    if (!storage) return;
    try {
      storage.setItem(demoKey, JSON.stringify(state));
    } catch {
      try { storage.removeItem(demoKey); } catch { /* Storage was revoked. */ }
      storage = undefined;
    }
  }
  try {
    storage = openStorage();
    const raw = storage.getItem(demoKey);
    if (raw) {
      try { state = restore(raw); } catch { /* Discard incompatible demo state only. */ }
    }
  } catch {
    storage = undefined;
  }
  if (!state) {
    state = initial();
    save();
  }

  const active = (id) => state.records.find((ad) => ad.id === id && ad.expires > now());
  function removeRelated(id) {
    state.messages = state.messages.filter((m) => m.advert !== id);
    state.homes = state.homes.filter((value) => value !== id);
  }
  return {
    get session() { return state.session; },
    get persistent() { return Boolean(storage); },
    get role() { return state.role; },
    select(role) {
      if (!Object.hasOwn(profiles, role)) throw Error('Choose a sample profile.');
      state.role = role;
      save();
    },
    saved(key) {
      if (!['homes', 'places', 'searches'].includes(key)) throw Error('Unknown collection.');
      return [...state[key]];
    },
    toggle(key, value) {
      if (!validSaved(key, value)) throw Error('Invalid saved item.');
      const on = state[key].includes(value);
      if (key === 'homes' && !on) {
        const ad = active(value);
        if (ad?.status !== 'live' || ad.kind === 'wanted') throw Error('Choose a sample home.');
      }
      state[key] = on ? state[key].filter((v) => v !== value) : [value, ...state[key]];
      save();
      return !on;
    },
    feed: () => feedFor(state.records),
    pending: () => structuredClone(state.records.filter((a) => a.status === 'pending' && a.expires > now())),
    // Both profiles share the simulation. Keep insertion order even when dates tie.
    reviewQueue() {
      const time = now();
      return structuredClone(state.records.filter((ad) => ad.expires > time && Object.hasOwn(outcomes, ad.status)));
    },
    decide({ session, id, status, action, confirmed }) {
      const ad = active(id);
      // Records cannot be edited or reopened. Reset can reuse sample IDs.
      if (session !== state.session || !ad || ad.status !== status) return 'stale';
      if (confirmed !== true || !Object.hasOwn(outcomes, status) || !Object.hasOwn(outcomes[status], action))
        throw Error('Choose and confirm a valid demo decision.');
      ad.status = outcomes[status][action];
      if (ad.status === 'unpublished') removeRelated(id);
      save();
      return ad.status;
    },
    account() {
      const ads = state.records.filter((a) => ownerOf(a) === state.role);
      const inbox = [], sent = [];
      for (const message of state.messages) {
        const ad = active(message.advert);
        if (!ad || ad.status !== 'live') continue;
        const list = ownerOf(ad) === state.role ? inbox : sent;
        list.push({ ...message, title: ad.title, kind: ad.kind });
      }
      return structuredClone({ ads, inbox, sent });
    },
    submit(input) {
      const ad = content(input);
      const created = now(), id = reference();
      state.records.unshift({ ...ad, id, created, expires: created + lifetime, status: 'pending' });
      state.role = ownerOf(ad);
      save();
      return id;
    },
    withdraw(id) {
      const ad = state.records.find((a) => a.id === id);
      if (!ad || ownerOf(ad) !== state.role) throw Error('This advert is unavailable for this profile.');
      state.records = state.records.filter((a) => a.id !== id);
      removeRelated(id);
      save();
    },
    enquire(id, question) {
      const ad = active(id);
      if (ad?.status !== 'live' || !questionsFor(ad).includes(question)) throw Error('Check the advert and question.');
      state.role = enquirerFor(ad);
      state.messages.unshift({ id: reference(), advert: id, question, answer: '' });
      save();
    },
    reply(id, answer) {
      const message = state.messages.find((m) => m.id === id);
      const ad = message && active(message.advert);
      if (ad?.status !== 'live' || state.role !== ownerOf(ad) || !repliesFor(ad).includes(answer))
        throw Error('This enquiry is unavailable for this profile.');
      message.answer = answer;
      save();
    },
    reset() {
      state = initial();
      save();
    },
  };
}
