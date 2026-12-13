import { validId, validPrice } from '../snapshot.mjs';
import { billsText } from '../domain.mjs';
import { outside, outward, locations } from '../locations.mjs';
import { helpCards } from './cards.mjs';

const exact = (v, props) =>
  v &&
  Object.getPrototypeOf(v) === Object.prototype &&
  Object.keys(v).length === props.length &&
  props.every((k) => Object.hasOwn(v, k));
const turnOK = (n) => Number.isInteger(n) && n > 0 && n <= 2147483647;
export const safeArea = (s) =>
  typeof s === 'string' &&
  s.length <= 80 &&
  outward(s) === s &&
  !outside(s) &&
  !/\b(?:benefits?|universal credit|dss|disabled|email|phone|health|medication|address|contact|pip|uc|children|family|my name|i am)\b/i.test(
    s
  ) &&
  (!s || /^[\p{L}][\p{L} .,’'-]*(?: [a-z]{1,2}\d[\da-z]?)?$/iu.test(s) || /^[a-z]{1,2}\d[\da-z]?$/i.test(s));

export function validPlan(plan) {
  if (!exact(plan, ['turn', 'version', 'tool', 'args']) || !turnOK(plan.turn) || plan.version !== 1)
    return false;
  const a = plan.args;
  switch (plan.tool) {
    case 'search': {
      const tenant = a?.mode === 'tenants',
        bound = tenant ? 'minPcm' : 'maxPcm';
      return Boolean(
        exact(a, ['mode', 'area', 'kind', 'nation', 'bills', bound]) &&
          (tenant
            ? a.kind === 'wanted'
            : a.mode === 'homes' && ['room', 'house', 'flat', 'any'].includes(a.kind)) &&
          (a[bound] === null || validPrice(a[bound])) &&
          [null, 'England', 'Wales'].includes(a.nation) &&
          safeArea(a.area) &&
          locations(a.area).every((p) => !a.nation || p.nation === a.nation) &&
          (a.bills === 'any' || Object.hasOwn(billsText, a.bills))
      );
    }
    case 'compare':
      return Boolean(
        exact(a, ['ids']) &&
          Array.isArray(a.ids) &&
          [2, 3].includes(a.ids.length) &&
          a.ids.every(validId) &&
          new Set(a.ids).size === a.ids.length
      );
    case 'help':
      return Boolean(exact(a, ['topic']) && helpCards.some((c) => c.topic === a.topic));
    case 'area':
      return Boolean(exact(a, ['areaId']) && ['other', 'E06000023', 'W06000015'].includes(a.areaId));
    case 'draft':
      return Boolean(
        exact(a, ['mode', 'selection']) &&
          ['wanted', 'offer'].includes(a.mode) &&
          a.selection === 'active-form'
      );
    case 'review':
      return Boolean(exact(a, ['selection']) && a.selection === 'active-review-row');
    case 'sources':
      return Boolean(exact(a, []));
    default:
      return false;
  }
}
export function permitted(plan, host) {
  if (!validPlan(plan) || plan.turn !== host.turn || plan.tool !== host.task) return false;
  switch (plan.tool) {
    case 'review':
    case 'sources':
      return (
        (host.surface === 'demo-review' || (host.surface === 'review' && host.authorised === true)) &&
        (plan.tool === 'sources' || Boolean(host.row))
      );
    case 'draft':
      return host.surface === 'editor' && host.mode === plan.args.mode && Boolean(host.form);
    case 'compare':
      return host.surface === 'public' && JSON.stringify(plan.args.ids) === JSON.stringify(host.selected);
    case 'search':
      return (
        host.surface === 'public' &&
        host.confirmed === true &&
        JSON.stringify(plan.args) === JSON.stringify(host.criteria)
      );
    default:
      return host.surface === 'public';
  }
}
const actions = {
  search: 'show-results edit undo',
  compare: 'open-advert edit',
  draft: 'preview edit dismiss',
  help: 'open-help open-report open-account open-provider open-source',
  area: 'open-source',
  review: 'open-review dismiss',
  sources: 'open-source dismiss',
  clarify: 'edit reset open-manual',
  empty: 'edit open-provider open-manual',
  stale: 'open-source retry open-manual',
  unavailable: 'retry open-manual open-provider open-help',
  denied: 'open-help open-report dismiss reset',
  handoff: 'open-help open-report open-source open-account open-provider open-manual',
};
const fields = {
  search: ['advertId', 'truncated'],
  compare: ['kind', 'rentPcm', 'area', 'bills', 'monthlyDifference'],
  help: ['helpTopic'],
  draft: ['title', 'body'],
  review: ['issueCode', 'checklistId'],
  area: ['period', 'averagePcm'],
  sources: ['cardId', 'sourceState'],
};
const reasons =
  'AMBIGUOUS_PLACE AMBIGUOUS_KIND AMBIGUOUS_MONEY UNSUPPORTED NO_MATCH EXPIRED OFFLINE ROLE DISCRIMINATION UNSAFE TEXT_HELP BAD_INPUT TRUNCATED INVALID_SOURCE UNCONFIRMED LOW_CONFIDENCE EXTERNAL MISSING_FACT CONFLICT'.split(
    ' '
  );
export function validShape(r) {
  if (
    !exact(r, ['version', 'turn', 'tool', 'status', 'facts', 'sourceIds', 'reasonCodes', 'next']) ||
    r.version !== 1 ||
    !turnOK(r.turn)
  )
    return false;
  const { tool, status, facts, sourceIds, reasonCodes, next } = r;
  if (
    !['ok', 'clarify', 'empty', 'stale', 'unavailable', 'denied', 'handoff'].includes(status) ||
    (tool !== null && !Object.hasOwn(fields, tool)) ||
    (status === 'denied' && tool !== null) ||
    (status === 'empty' && tool !== 'search') ||
    ![facts, sourceIds, reasonCodes, next].every((v) => Array.isArray(v) && new Set(v).size === v.length) ||
    facts.length > 501 ||
    sourceIds.length > 501 ||
    !reasonCodes.every((k) => reasons.includes(k)) ||
    !sourceIds.every((id) => /^(ad|card|form|rule|feed|help|check):[A-Za-z0-9_-]{1,64}$/.test(id))
  )
    return false;
  if (status === 'ok' ? !tool || !facts.length : facts.length > 0) return false;
  const allowed = actions[status === 'ok' ? tool : status].split(' ');
  return (
    next.every((v) => allowed.includes(v)) &&
    facts.every(
      (f) =>
        exact(f, ['field', 'value', 'sourceId']) &&
        fields[tool].includes(f.field) &&
        sourceIds.includes(f.sourceId)
    )
  );
}
