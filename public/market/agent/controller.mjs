import { defaults, interpret } from './interpret.mjs';
import { permitted, validShape } from './policy.mjs';
import { cards, sourceState } from './cards.mjs';
import { run, response, column, drafting, issues, matches } from './tools.mjs';
import { fresh, live } from '../snapshot.mjs';

const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Check correspondence to actual host data as well as shape. Never execute a
// returned action. The UI owns every navigation and edit.
export function grounded(result, plan, host) {
  if (!permitted(plan, host) || !validShape(result) || result.turn !== plan.turn || result.tool !== plan.tool)
    return false;
  const { status, tool, facts, sourceIds } = result;
  const { args } = plan;
  const registry = host.registry ?? cards;
  const expected = new Map();
  if (tool === 'search' || tool === 'compare') {
    if (!fresh(host.feed, host.tick)) return status === 'unavailable' && !sourceIds.length;
    const ads = live(host.feed, host.tick);
    if (tool === 'search') {
      const selected = ads.filter((a) => matches(a, args));
      if (!selected.length) return status === 'empty' && equal(sourceIds, ['feed:homes']);
      for (const ad of selected) expected.set('ad:' + ad.id, { advertId: ad.id });
      if (!host.feed.legacy) expected.set('feed:homes', { truncated: host.feed.truncated });
    } else {
      for (const id of args.ids) {
        const ad = ads.find((a) => a.id === id);
        if (ad && ad.kind !== 'wanted') expected.set('ad:' + id, column(ad, host.ceiling));
      }
      if (expected.size < 2) return status === 'stale' && !sourceIds.length;
    }
  } else if (tool === 'draft') {
    const proposal = drafting(host.form, args.mode);
    if (!proposal) return status === 'clarify' && !sourceIds.length;
    expected.set('form:' + args.mode, proposal);
  } else if (tool === 'review') {
    expected.set('check:terms', {
      checklistId: host.row.nation === 'Wales' ? 'wales-review' : 'england-review',
    });
    for (const code of issues(host.row, host.now)) {
      const id = 'check:' + code.toLowerCase();
      expected.set(id, { ...expected.get(id), issueCode: code });
    }
  } else if (tool === 'sources') {
    for (const c of registry)
      expected.set('card:' + c.id, { cardId: c.id, sourceState: sourceState(c, host.now) });
  } else {
    const c = registry.find((x) => (tool === 'area' ? x.areaCode === args.areaId : x.topic === args.topic));
    if (!c) return status === 'handoff' && !sourceIds.length;
    if (!['current', 'due'].includes(sourceState(c, host.now)))
      return status === 'stale' && !sourceIds.length;
    if (tool === 'area') expected.set('card:' + c.id, { period: c.period, averagePcm: c.value });
    else expected.set('help:' + c.topic, { helpTopic: c.topic });
  }
  if (status !== 'ok' || !equal(sourceIds, [...expected.keys()])) return false;
  for (const { sourceId, field, value } of facts) {
    const record = expected.get(sourceId);
    if (!record || !Object.hasOwn(record, field) || record[field] !== value) return false;
    delete record[field];
  }
  return [...expected.values()].every((row) => !Object.keys(row).length);
}
export function execute(plan, context) {
  const host = { tick: performance.now(), now: Date.now(), ...context };
  const safe = { turn: host.turn, tool: null };
  if (!permitted(plan, host)) return response(safe, 'denied', [], ['dismiss'], ['ROLE']);
  try {
    const result = run(plan, host);
    if (grounded(result, plan, host)) return result;
  } catch {
    /* Discard broken sources without copying data into diagnostics. */
  }
  return response(safe, 'unavailable', [], ['open-manual'], ['INVALID_SOURCE']);
}

// A tab owns a controller. Host callbacks are deliberately limited to reads.
// A newer turn invalidates every earlier read, even if the host fulfils it later.
export function createController(expired = () => {}) {
  let turn = 0,
    timeout,
    auto = false,
    previous,
    filters = defaults(false),
    basis = '',
    pending = 0,
    partial,
    lastTask;
  const selected = new Set();
  const cancel = () => ++turn;
  function reset(tenants = false) {
    clearTimeout(timeout);
    cancel();
    selected.clear();
    auto = false;
    previous = undefined;
    filters = defaults(tenants);
    pending = 0;
    partial = undefined;
    basis = '';
    lastTask = undefined;
  }
  function begin() {
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      reset();
      expired();
    }, 900000);
    timeout.unref?.();
    return cancel();
  }
  function call(tool, args, host = {}) {
    const id = begin();
    return execute(
      { version: 1, turn: id, tool, args },
      { surface: 'public', ...host, turn: id, task: tool }
    );
  }
  return {
    reset,
    cancel,
    begin,
    call,
    selected,
    get filters() {
      return { ...filters };
    },
    get basis() {
      return basis;
    },
    get canUndo() {
      return Boolean(previous);
    },
    get auto() {
      return auto;
    },
    set auto(value) {
      auto = value === true;
      begin();
    },
    current: (id) => turn === id,
    sync(next) {
      if ((filters.kind === 'wanted') !== (next.kind === 'wanted')) reset(next.kind === 'wanted');
      if (!Object.keys(filters).every((k) => next[k] === filters[k])) {
        partial = undefined;
        filters = { ...next };
        previous = undefined;
        basis = '';
        selected.clear();
        cancel();
      }
      begin();
    },
    ask(text, task) {
      begin();
      if (task !== lastTask) {
        pending = 0;
        partial = undefined;
      }
      lastTask = task;
      const answer = interpret(text, task, partial?.filters ?? filters);
      if (partial && answer.status === 'preview') {
        if (
          !answer.filters.area ||
          (answer.filters.area === filters.area &&
            !answer.notes.length &&
            !text.toLowerCase().includes(answer.filters.area.toLowerCase()))
        ) {
          answer.status = 'clarify';
          answer.message = 'Choose one area or district first.';
        } else {
          answer.basis ??= partial.basis;
          answer.warnings = [...new Set([...partial.warnings, ...answer.warnings])];
          answer.auto = false;
        }
      }
      partial = answer.status === 'clarify' ? (answer.pending ?? partial) : undefined;
      if (answer.status === 'clarify') {
        if (++pending > 2) {
          partial = undefined;
          return { status: 'handoff', message: 'Try the ordinary controls or contact us by text.' };
        }
      } else pending = 0;
      return answer;
    },
    apply(next, nextBasis) {
      begin();
      partial = undefined;
      previous = { filters, basis };
      if (next.max !== filters.max || next.min !== filters.min) basis = '';
      basis = nextBasis ?? basis;
      filters = { ...next };
      selected.clear();
    },
    undo() {
      if (!previous) return false;
      begin();
      ({ filters, basis } = previous);
      previous = undefined;
      selected.clear();
      return true;
    },
  };
}
