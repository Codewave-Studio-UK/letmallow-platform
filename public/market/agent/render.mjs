import { money, kindNames, billsText } from '../domain.mjs';
import { outward, locations, district } from '../locations.mjs';
import { e, icon } from '../shell.mjs';
import { validPrice, live, scopeNote } from '../snapshot.mjs';
import { createController } from './controller.mjs';
import { searchArgs, reviewProjection } from './tools.mjs';
import { defaults } from './interpret.mjs';
import { validPlan } from './policy.mjs';
import { cards, helpCards, areas, ons, fraud, sourceState } from './cards.mjs';

const link = (href, title) =>
  `<a class="link-button" target="_blank" rel="noopener noreferrer" href="${e(href)}">${e(title)} ${icon('external', 15)}</a>`;
const supportLinks = `<div class="agent-support"><small>This demo uses fictional adverts. Messages stay in this tab.</small>
  <button class="link-button" data-nav="guide">How the demo works</button></div>`;
const action = (key, title, style = 'outline') =>
  `<button type="button" class="btn ${style} small" data-assist="${key}">${e(title)}</button>`;
const topics = {
  safety: 'Payment concerns',
  report: 'Report an advert',
  contact: 'Contact an advertiser',
  account: 'Missing advert',
  privacy: 'Privacy',
  human: 'Text support',
  limits: 'What I can do',
  provider: 'Rental websites',
  field: 'Advert fields',
  lookup: 'Local rents',
};
const tasks = { search: 'Search', compare: 'Compare', draft: 'Draft', area: 'Area info', help: 'Help' };
const options = (values, current) =>
  Object.entries(values)
    .map(([k, v]) => `<option value="${e(k)}"${k === current ? ' selected' : ''}>${e(v)}</option>`)
    .join('');
function controls(f) {
  const tenant = f.kind === 'wanted';
  return `<div class="agent-fields">
    <label>Area or district<input name="area" value="${e(f.area)}" maxlength="80" autocomplete="off"></label>
    <label>Country<select name="nation">${options({ '': 'Either', England: 'England', Wales: 'Wales' }, f.nation)}</select></label>
    ${tenant ? '' : `<label>Property type<select name="kind">${options({ any: 'All properties', room: 'Rooms', flat: 'Flats', house: 'Houses' }, f.kind)}</select></label>`}
    <label>${tenant ? 'Minimum budget' : 'Maximum rent'} (£ pcm)<input name="amount" type="number" min="1" max="100000" step="1" inputmode="numeric" value="${f.min || f.max || ''}"></label>
    <label>${tenant ? 'Bills preference' : 'Bills'}<select name="bills">${options({ any: 'Any bills', ...billsText }, f.bills)}</select></label></div>`;
}
export const summary = (f) =>
  [
    f.area,
    f.nation,
    f.kind === 'any' ? '' : kindNames[f.kind],
    f.min ? 'From ' + money(f.min) + ' pcm' : f.max ? 'Up to ' + money(f.max) + ' pcm' : '',
    billsText[f.bills],
  ]
    .filter(Boolean)
    .join(' · ');

export function compareHTML(result, feed, basis) {
  const columns = result.sourceIds.map((id) => {
    const facts = result.facts.filter((f) => f.sourceId === id);
    const get = (key) => facts.find((f) => f.field === key)?.value;
    const diff = get('monthlyDifference');
    const budget =
      diff === undefined
        ? ''
        : diff === 0
          ? 'At the ceiling'
          : money(Math.abs(diff)) + (diff > 0 ? ' below' : ' above') + ' your ceiling';
    return `<section class="agent-column">
      <h3><a href="/?view=advert&amp;id=${e(id.slice(3))}">${e(get('area'))} · ${e(get('kind'))} ↗</a></h3>
      <small>Advert ${e(id.slice(3))}</small>
      <strong>Rent · ${money(get('rentPcm'))} pcm</strong>
      ${budget ? `<span>${budget} (rent only)</span>` : ''}
      <span>${e(billsText[get('bills')])}</span>
      <span>Step-free access · Not stated</span></section>`;
  });
  const rents = result.facts.filter((f) => f.field === 'rentPcm').map((f) => f.value);
  const gap = Math.max(...rents) - Math.min(...rents);
  return `<div class="agent-comparison">${columns.join('')}</div>
    <p>${gap ? money(gap) + ' a month between the lowest and highest rents.' : 'The monthly rents are equal.'} I can’t compare the total cost of bills. Open an advert to ask “Which bills are included?”</p>
    <small>${e(basis)} ${e(scopeNote(feed))} Each column comes from the linked advert.</small>`;
}

// One dialog, a labelled task picker and an ordinary, editable filter form.
// The adapter can read the public feed and open existing views. It cannot write.
export function connect({ modal, panel, dialog, say, read, show, disable }) {
  const controller = createController(() => {
    if (dialog.matches('.agent-dialog[open]')) dialog.close();
    document.querySelectorAll('[data-pick]').forEach((el) => (el.checked = false));
    document.querySelectorAll('[data-undo]').forEach((el) => (el.hidden = true));
    document.querySelectorAll('[data-advice]').forEach((el) => el.replaceChildren());
    say('Assistance cleared after 15 minutes. Saved searches are unchanged.');
  });
  let task, proposal, origin, clock;
  const output = () => panel.querySelector('#agent-output');
  const message = (html) => {
    if (output()) output().innerHTML = html;
  };
  const field = (name) => panel.querySelector('[name="' + name + '"]');
  function stop() {
    controller.cancel();
    clearTimeout(clock);
    proposal = null;
    if (!dialog.open && dialog.classList.contains('agent-dialog')) {
      panel.replaceChildren();
      if (origin?.isConnected) origin.focus({ preventScroll: true });
    }
    origin = null;
  }
  dialog.addEventListener('close', () => {
    if (!dialog.open) stop();
  });
  function reset() {
    controller.reset();
    clearTimeout(clock);
    proposal = null;
    if (dialog.open && dialog.classList.contains('agent-dialog')) dialog.close();
  }
  function undo() {
    if (controller.undo()) show(controller.filters, 'Previous filters restored.');
  }
  function help(topic) {
    const r = controller.call('help', { topic });
    const card = helpCards.find((c) => c.topic === topic);
    message(`<h3>${e(topics[topic])}</h3><p>${r.status === 'ok' ? e(card.text) : 'This guidance is unavailable. Choose How the demo works for help.'}</p>
      ${topic === 'safety' ? link(fraud, 'Report Fraud guidance') : ''}
      ${topic === 'lookup' ? link(ons, 'ONS local statistics') : ''}
      ${topic === 'account' ? '<button class="link-button" data-nav="account">Sample accounts</button>' : ''}
      ${topic === 'contact' ? '<button class="link-button" data-nav="community">Browse adverts</button>' : ''}
      ${topic === 'privacy' ? '<button class="link-button" data-nav="privacy">Privacy and safety</button>' : ''}`);
    if (r.status === 'ok') {
      const recheck = () => {
        if (!dialog.open || !output()) return;
        if (!['current', 'due'].includes(sourceState(card))) help(topic);
        else clock = setTimeout(recheck, Math.min(card.expires - Date.now() + 20, 86400000));
      };
      recheck();
    }
  }
  function area(areaId) {
    controller.call('area', { areaId });
    const local = areas.find((c) => c.areaCode === areaId);
    message(`<p>Check official council-area figures. They don’t establish what a particular room or street costs.</p>
      <div class="actions">${(local ? [local] : areas).map((c) => link(c.source, 'ONS · ' + c.label)).join('')}${link(ons, 'Other places')}</div>`);
  }
  async function compare() {
    const selected = [...controller.selected];
    if (selected.length < 2)
      return message(
        '<p>Tick Compare on two or three property adverts first.</p><button class="link-button" data-nav="search">Find a home</button>'
      );
    const id = controller.begin();
    message('<p>Checking the selected adverts…</p>');
    const feed = await read();
    if (!controller.current(id) || !output()) return;
    if (!feed) return unavailable('compare');
    const available = live(feed).filter((a) => selected.includes(a.id) && a.kind !== 'wanted');
    const removed = available.length < selected.length;
    const r = controller.call(
      'compare',
      { ids: selected },
      { selected, feed, ceiling: controller.filters.max }
    );
    for (const key of selected) if (!available.some((a) => a.id === key)) controller.selected.delete(key);
    if (r.status !== 'ok')
      return message('<p>A selected offer is no longer available. Choose at least two current offers.</p>');
    message(
      (removed ? '<p>An unavailable advert was removed.</p>' : '') + compareHTML(r, feed, controller.basis)
    );
    const remaining =
      Math.min(...available.map((a) => (a.expires - feed.serverNow) * 1000)) -
      (performance.now() - feed.tick);
    clock = setTimeout(
      () => {
        message(
          '<p>Check availability again to compare current offers.</p>' + action('compare', 'Check again')
        );
      },
      Math.max(1, Math.min(remaining, 60000 - performance.now() + feed.tick))
    );
  }
  function unavailable(key) {
    message(
      '<p>I couldn’t read the demo adverts. Try again or reset the demo.</p><div class="actions">' +
        action(key, 'Retry') +
        '</div>'
    );
  }
  function preview(answer) {
    proposal = answer;
    const f = answer.filters,
      old = controller.filters;
    const warnings = answer.warnings;
    const previous = summary(old),
      basis = answer.basis ?? controller.basis;
    message(`<form method="dialog" class="form agent-preview"><h3>Check your filters</h3>
      ${previous && previous !== summary(f) ? `<small>Before · ${e(previous)}</small>` : ''}
      ${controls(f)}
      <small>${e([basis, ...answer.notes].filter(Boolean).join(' '))}</small>
      ${warnings.length ? `<label class="check"><input required type="checkbox" name="confirm"><span>${e(warnings.join(' '))} I confirm these filters.</span></label>` : ''}
      <div class="actions"><button class="btn primary" type="submit">Search</button>${action('edit', 'Edit')}${action('clear', 'Clear')}</div>
    </form>`);
    const form = output().querySelector('form');
    form.onsubmit = (ev) => {
      ev.preventDefault();
      const fields = Object.fromEntries(new FormData(form));
      const tenants = f.kind === 'wanted',
        area = outward(fields.area);
      const nation = fields.nation || locations(area)[0]?.nation || null;
      const filters = {
        ...defaults(tenants),
        area,
        nation,
        bills: fields.bills,
        kind: fields.kind || 'wanted',
        [tenants ? 'min' : 'max']: Number(fields.amount),
      };
      if (area && !nation && !district.test(area)) return error('Choose the country for an area text match.');
      if (area && !locations(area).length && !district.test(area) && !fields.nation)
        return error('Select a country for the text filter.');
      if (fields.amount && !validPrice(Number(fields.amount)))
        return error('Use a whole monthly amount from £1 to £100,000.');
      const unedited = f.min === filters.min && f.max === filters.max;
      void apply(filters, unedited ? answer.basis : '');
    };
  }
  function error(text) {
    panel.querySelector('#modal-error').textContent = text;
  }
  async function apply(filters, basis) {
    const args = searchArgs(filters);
    if (!validPlan({ version: 1, turn: 1, tool: 'search', args }))
      return error('Check the area, country and amount. Use a general area or district only.');
    const id = controller.begin();
    message('<p>Checking LetMallow adverts…</p>');
    const feed = await read();
    if (!controller.current(id) || !output()) return;
    const r = controller.call('search', args, { feed, criteria: args, confirmed: true });
    if (!['ok', 'empty'].includes(r.status)) {
      proposal = { filters, basis };
      unavailable('retry');
      return;
    }
    controller.apply(filters, basis);
    show(filters, 'Applied · ' + (summary(filters) || 'All homes') + '. Undo is available.');
  }
  function choose(key) {
    controller.cancel();
    clearTimeout(clock);
    proposal = null;
    task = key;
    error('');
    const search = task === 'search';
    panel
      .querySelectorAll('[data-task]')
      .forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.task === task)));
    panel.querySelector('.agent-search-choice').hidden = !search;
    panel.querySelector('#agent-question').hidden = !['help', 'area', 'search', ''].includes(task);
    const text = field('question');
    text.placeholder = search
      ? controller.filters.kind === 'wanted'
        ? 'Bristol, budgets from £900 a month'
        : 'Room in BS30 up to £900 a month, bills included'
      : task === 'area'
        ? 'Local rents in Cardiff'
        : 'How do I contact an advertiser?';
    if (search)
      message(`<p>${e(summary(controller.filters) || 'Add a location, property type or budget.')}</p>
      <div class="actions">${action('edit', 'Edit filters')}${action('example', 'Use example')}${controller.canUndo ? action('undo', 'Undo') : ''}</div>`);
    else if (task === 'compare') void compare();
    else if (task === 'draft')
      message(`<p>Enter the facts first, then choose Draft a description. Review each suggestion before using it.</p>
      <div class="actions"><button class="btn outline" data-nav="post" data-mode="offer">List a property</button>
      <button class="btn outline" data-nav="post" data-mode="wanted">Post a wanted advert</button></div>`);
    else if (task === 'help')
      message(
        '<div class="actions">' +
          Object.entries(topics)
            .map(([k, v]) => action('help-' + k, v))
            .join('') +
          '</div>'
      );
    else if (task === 'area') area('other');
    else message('<p>Choose a task or type a question for a suggestion.</p>');
  }
  function open(button, initial, filters) {
    origin = button;
    if (filters) controller.sync(filters);
    const tenant = controller.filters.kind === 'wanted';
    modal(
      'Ask LetMallow',
      `<div class="agent-stack">
      <p>I can help with rentals in England and Wales. This demo uses fictional adverts. Your question stays on this device. Leave out names, contact details and documents.</p>
      <div class="agent-tasks" aria-label="Choose a task">${Object.entries(tasks)
        .map(([k, v]) => `<button type="button" data-task="${k}">${v}</button>`)
        .join('')}</div>
      <div class="agent-search-choice form">
        <label>Search mode<select name="mode">${options({ homes: 'Find a home', tenants: 'Find tenants' }, tenant ? 'tenants' : 'homes')}</select></label>
        <label class="check"><input name="auto" type="checkbox" ${controller.auto ? 'checked' : ''}><span>Apply clear filters automatically in this tab</span></label>
        <small>Only explicit filters. Applying them updates browser history. Saving a search is separate.</small>
      </div>
      <form method="dialog" id="agent-question" class="form">
        <label>Your question<textarea rows="2" name="question" required autocomplete="off" spellcheck="false"></textarea></label>
        <button class="btn primary" type="submit">${icon('spark', 18)} Ask LetMallow</button>
      </form>
      <div id="agent-output" role="status" aria-live="polite" aria-atomic="true"></div>
      <div class="actions">${action('clear', 'Start again', 'outline')}${action('disable', 'Disable assistance')}</div>
      ${supportLinks}</div>`,
      'agent-dialog'
    );
    const root = panel.querySelector('.agent-stack');
    choose(initial);
    if (!root.querySelector('#agent-question').hidden) field('question').focus({ preventScroll: true });
    root.querySelector('#agent-question').onsubmit = (ev) => {
      ev.preventDefault();
      clearTimeout(clock);
      error('');
      const answer = controller.ask(field('question').value, task);
      field('question').value = '';
      if (answer.task === 'help') return help(answer.topic);
      if (answer.task === 'area') return area(answer.areaId);
      if (answer.status === 'preview') {
        if (controller.auto && answer.auto) void apply(answer.filters, answer.basis);
        else preview(answer);
      } else
        message(`<p>${e(answer.message)}</p>${answer.suggested ? `<p>Suggested task · ${tasks[answer.suggested]}</p>` : ''}
        ${task === 'search' ? action('edit', 'Edit filters') : ''} <button class="link-button" data-close>Use ordinary controls</button>`);
    };
    field('auto').onchange = (ev) => {
      controller.auto = ev.target.checked;
    };
    field('mode').onchange = (ev) => {
      const old = controller.filters;
      controller.reset(ev.target.value === 'tenants');
      controller.sync({ ...controller.filters, area: old.area, nation: old.nation });
      field('auto').checked = false;
      field('question').value = '';
      choose('search');
    };
    root.onclick = (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      if (b.dataset.task !== undefined) return choose(b.dataset.task);
      const key = b.dataset.assist;
      if (!key) return;
      clearTimeout(clock);
      controller.cancel();
      if (key.startsWith('help-')) help(key.slice(5));
      if (key === 'clear') {
        controller.reset(field('mode').value === 'tenants');
        field('auto').checked = false;
        field('question').value = '';
        choose(task);
        say('Assistance cleared. Saved searches and browser history remain.');
      }
      if (key === 'undo') undo();
      if (key === 'retry' && proposal) void apply(proposal.filters, proposal.basis);
      if (key === 'compare') void compare();
      if (key === 'example') {
        field('question').value = field('question').placeholder;
        field('question').focus();
      }
      if (key === 'edit') {
        if (!output().querySelector('form'))
          preview({ filters: controller.filters, notes: [], warnings: [] });
        field('area').focus();
      }
      if (key === 'disable') {
        reset();
        disable();
      }
    };
  }
  function pick(box) {
    const id = box.dataset.pick;
    if (box.checked && controller.selected.size >= 3) {
      box.checked = false;
      say('Choose up to three offers.');
      return;
    }
    controller.begin();
    if (box.checked) controller.selected.add(id);
    else controller.selected.delete(id);
    say(controller.selected.size + ' selected. Choose Compare to see them together.');
  }
  // This local surface has no staff identity, store handle or decision callback.
  function checkAdvert(ad) {
    return controller.call('review', { selection: 'active-review-row' }, {
      surface: 'demo-review', row: reviewProjection(ad),
    });
  }
  function checkSources() {
    return { result: controller.call('sources', {}, { surface: 'demo-review' }), registry: cards };
  }
  return { open, pick, controller, undo, reset, checkAdvert, checkSources };
}
