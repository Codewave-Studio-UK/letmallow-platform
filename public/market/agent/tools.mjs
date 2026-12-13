import { match, money } from '../domain.mjs';
import { validFields, validPrice, live, fresh } from '../snapshot.mjs';
import { locations } from '../locations.mjs';
import { cards, sourceState } from './cards.mjs';
import { safeArea } from './policy.mjs';
import { priority } from './interpret.mjs';

export const fact = (sourceId, field, value) => ({ field, value, sourceId });
export function response(
  plan,
  status,
  facts = [],
  next = [],
  reasonCodes = [],
  sourceIds = [...new Set(facts.map((f) => f.sourceId))]
) {
  return { version: 1, turn: plan.turn, tool: plan.tool, status, facts, sourceIds, reasonCodes, next };
}
const success = (p, facts, ...actions) => response(p, 'ok', facts, actions);
const invalid = (p) => response(p, 'clarify', [], ['edit'], ['BAD_INPUT']);
export function searchArgs(f) {
  const tenant = f.kind === 'wanted';
  return {
    mode: tenant ? 'tenants' : 'homes',
    area: f.area,
    kind: f.kind,
    nation: f.nation || null,
    bills: f.bills || 'any',
    ...(tenant ? { minPcm: f.min || null } : { maxPcm: f.max || null }),
  };
}
export function publicForm({ kind, nation, area, rent, bills }) {
  return { kind, nation, area, rent: Number(rent), bills };
}
export function drafting(ad, mode) {
  if (
    !validFields(ad) ||
    !safeArea(ad.area) ||
    priority(ad.area) ||
    locations(ad.area).some((p) => p.nation !== ad.nation) ||
    (ad.kind === 'wanted') !== (mode === 'wanted')
  )
    return null;
  const wanted = mode === 'wanted',
    place = ad.area.trim();
  const title = (wanted ? 'Home wanted' : ad.kind[0].toUpperCase() + ad.kind.slice(1)) + ' in ' + place;
  const clause = {
    Included: 'Bills are included.',
    Excluded: 'Bills are excluded.',
    'Part included': 'Some bills are included.',
    'To confirm': 'Bills need confirming.',
  };
  const preference = {
    Included: ' I’m looking for bills included.',
    Excluded: ' My budget excludes bills.',
    'Part included': ' I’d like some bills included.',
    'To confirm': '',
  };
  const body = wanted
    ? 'I’m looking for a home in ' +
      place +
      ', ' +
      ad.nation +
      '. My budget is up to ' +
      money(ad.rent) +
      ' a month.' +
      preference[ad.bills]
    : 'The ' +
      ad.kind +
      ' is in ' +
      place +
      ', ' +
      ad.nation +
      '. Rent is ' +
      money(ad.rent) +
      ' a month. ' +
      clause[ad.bills];
  return title.length <= 90 ? { title, body } : null;
}

// Only this projection can cross the review boundary. Never echo the original prose.
export function reviewProjection({ kind, nation, bills, rent, expires, title, body }) {
  const text = title + ' ' + body;
  return {
    kind,
    nation,
    bills,
    rent,
    expires,
    conflict: [...text.matchAll(/£\s*([\d,]+(?:\.\d+)?)/g)].some(
      (m) => Number(m[1].replaceAll(',', '')) !== rent
    ),
    bidding: /\bbid(?:ding|s)?\b|highest offer|offers (?:over|above)/i.test(text),
    terms: /\bfees?|charges?|licence|tenancy to confirm\b/i.test(text),
    exclusion: priority(text) === 'denied',
    contact: /@|\+?\d[\d ()-]{7,}\d|https?:|whatsapp|pay(?:ment)?\b|transfer|deposit/i.test(text),
  };
}
export function issues(r, now) {
  const flags = [];
  if (!validPrice(r.rent) || r.conflict || r.bidding) flags.push('PRICE');
  if (r.terms || r.bills === 'To confirm' || r.bills === 'Part included') flags.push('TERMS');
  if (r.exclusion) flags.push('EXCLUSION');
  if (r.contact) flags.push('CONTACT');
  if (!['England', 'Wales'].includes(r.nation) || !(r.expires > now / 1000)) flags.push('CONTEXT');
  return flags;
}
export const column = (a, ceiling) => ({
  kind: a.kind,
  area: a.area,
  rentPcm: a.rent,
  bills: a.bills,
  ...(validPrice(ceiling) ? { monthlyDifference: ceiling - a.rent } : {}),
});
export const factsFor = (id, values) =>
  Object.entries(values).map(([field, value]) => fact(id, field, value));
export function matches(ad, args) {
  return match(ad, { ...args, min: args.minPcm, max: args.maxPcm });
}

// One pure selection. No fetch, storage, DOM, identity, or marketplace action.
export function run(plan, host) {
  const { tool, args } = plan;
  const registry = host.registry ?? cards;
  if (tool === 'search' || tool === 'compare') {
    if (!fresh(host.feed, host.tick))
      return response(plan, 'unavailable', [], ['retry', 'open-manual'], ['OFFLINE']);
    const ads = live(host.feed, host.tick);
    if (tool === 'search') {
      const found = ads.filter((a) => matches(a, args));
      if (!found.length)
        return response(plan, 'empty', [], ['edit', 'open-provider'], ['NO_MATCH'], ['feed:homes']);
      const facts = found.map((a) => fact('ad:' + a.id, 'advertId', a.id));
      if (!host.feed.legacy) facts.push(fact('feed:homes', 'truncated', host.feed.truncated));
      return success(plan, facts, 'show-results', 'edit', 'undo');
    }
    const picks = args.ids.map((id) => ads.find((a) => a.id === id && a.kind !== 'wanted')).filter(Boolean);
    if (picks.length < 2) return response(plan, 'stale', [], ['open-manual'], ['MISSING_FACT']);
    return success(
      plan,
      picks.flatMap((a) => factsFor('ad:' + a.id, column(a, host.ceiling))),
      'open-advert',
      'edit'
    );
  }
  if (tool === 'draft') {
    const values = drafting(host.form, args.mode);
    return values
      ? success(plan, factsFor('form:' + args.mode, values), 'preview', 'edit', 'dismiss')
      : invalid(plan);
  }
  if (tool === 'review') {
    const codes = issues(host.row, host.now);
    return success(
      plan,
      [
        fact('check:terms', 'checklistId', host.row.nation === 'Wales' ? 'wales-review' : 'england-review'),
        ...codes.map((v) => fact('check:' + v.toLowerCase(), 'issueCode', v)),
      ],
      'open-review',
      'dismiss'
    );
  }
  if (tool === 'sources')
    return success(
      plan,
      registry.flatMap((c) =>
        factsFor('card:' + c.id, { cardId: c.id, sourceState: sourceState(c, host.now) })
      ),
      'open-source'
    );
  const card = registry.find((c) => (tool === 'area' ? c.areaCode === args.areaId : c.topic === args.topic));
  if (!card) return response(plan, 'handoff', [], ['open-source'], ['MISSING_FACT']);
  const state = sourceState(card, host.now);
  if (state === 'disabled' || state === 'expired')
    return response(plan, 'stale', [], ['open-source'], [state === 'expired' ? 'EXPIRED' : 'INVALID_SOURCE']);
  if (tool === 'area')
    return success(
      plan,
      factsFor('card:' + card.id, { averagePcm: card.value, period: card.period }),
      'open-source'
    );
  return success(plan, [fact('help:' + card.topic, 'helpTopic', card.topic)], 'open-help', 'open-report');
}
