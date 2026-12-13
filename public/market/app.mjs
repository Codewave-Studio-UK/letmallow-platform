import { agentEnabled } from './assistance.mjs';
import { createDemo, profiles, ownerOf, enquirerFor, questionsFor, repliesFor, hasContact } from './demo-market.mjs';
import { reviewDraft } from './draft-review.mjs';
import { reviewPage, mountReview } from './review.mjs';
import { scopeNote } from './snapshot.mjs';
import { outward } from './locations.mjs';
import {
  places,
  label,
  money,
  billsText,
  advertStates,
  kindNames,
  findPlace,
  match,
} from './domain.mjs';
import {
  e,
  icon,
  card,
  hero,
  landing,
  locationField,
  searchForm,
  dateMarkup,
  navigationLinks,
} from './shell.mjs';
import { advertEditor, chooseAdvert } from './advert-editor.mjs';
const main = document.querySelector('#content'),
  dialog = document.querySelector('#panel'),
  panel = document.querySelector('#panel-body'),
  notice = document.querySelector('#notice');
const header = document.querySelector('.site-header');
const nav = header.querySelector('.nav-wrap');
let stickyToolbar;
const stickySizes = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    if (!target.isConnected) continue;
    const name = target === header ? '--navbar-height' : '--result-toolbar-height';
    document.documentElement.style.setProperty(name, target.getBoundingClientRect().height + 'px');
  }
});
stickySizes.observe(header);
const dropdown = nav.querySelector('.nav-dropdown');
const desktopMenu = nav.querySelector('.nav-desktop-menu');
const demo = createDemo();
const state = { view: 'home' };
let feed = demo.feed();
const readFeed = () => demo.feed();
function storageNotice() {
  document.querySelector('#storage-note').textContent = demo.persistent
    ? 'Changes stay in this tab.'
    : 'Storage unavailable. Changes last until reload.';
}
const draftState = { offer: { ad: {}, step: 0 }, wanted: { ad: {}, step: 0 } };
const param = (key) => new URLSearchParams(location.search).get(key);
const mode = () => (['wanted', 'offer'].includes(param('mode')) ? param('mode') : '');
const letting = () => state.view === 'landlords' || (state.view === 'areas' && mode() === 'wanted');
const say = (s) => {
  notice.textContent = s;
  clearTimeout(say.timer);
  say.timer = setTimeout(() => {
    notice.textContent = '';
  }, 3700);
};
function modal(title, content, variant = '') {
  dialog.className = variant;
  panel.innerHTML =
    '<h2 id="dialog-title">' +
    e(title) +
    '</h2>' +
    content +
    '<p class="error" id="modal-error" role="alert"></p>';
  if (!dialog.open) dialog.showModal();
}
function leave() {
  if (dialog.open) dialog.close();
}
function heading(title, description, image) {
  return hero({ title, description, image, action: { label: 'Home', view: 'home' } });
}
const opts = (list, current = '') =>
  list.map((s) => '<option ' + (s === current ? 'selected' : '') + '>' + e(s) + '</option>').join('');
const fm = (el) => Object.fromEntries(new FormData(el));
const buttons = (id, field, text, cls = 'outline') =>
  '<button class="btn ' + cls + '" ' + field + '="' + e(id) + '">' + e(text) + '</button>';
const urlFor = (view, filters = {}) => {
  const p = new URLSearchParams();
  if (view !== 'home') p.set('view', view);
  for (const [k, v] of Object.entries(filters)) if (v && v !== 'any') p.set(k, String(v));
  return '/' + (p.size ? '?' + p : '');
};
// Keep entered filters in the history entry, out of the URL and reload requests.
// A reset rotates the session so Back cannot restore a previous demo's filters.
function markEntry() {
  if (history.state?.demo && history.state.demo !== demo.session)
    history.replaceState({ letmallow: true, demo: demo.session }, '', '/');
  else history.replaceState({ ...history.state, letmallow: true, demo: demo.session }, '');
}
markEntry();
function go(view, filters = {}) {
  leave();
  history.replaceState({ ...history.state, map: prefersMap, y: window.scrollY }, '');
  const browsing = browseViews.includes(view);
  if (!browsing) prefersMap = false;
  const criteria = browsing ? urlFor(view, filters).slice(1) : undefined;
  history.pushState(
    { letmallow: true, demo: demo.session, from: state.view, criteria },
    '', urlFor(view, browsing ? {} : filters)
  );
  render();
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
}
function reflectSaved() {
  document.querySelectorAll('[data-save]').forEach((b) => {
    const on = demo.saved('places').includes(b.dataset.save);
    b.setAttribute('aria-pressed', String(on));
    const p = places.find((x) => x.id === b.dataset.save);
    b.setAttribute(
      'aria-label',
      (on ? 'Remove ' : 'Save ') + (p ? label(p) : 'location') + (on ? ' from saved areas' : '')
    );
  });
}
function filters(query = history.state?.criteria ?? location.search) {
  const p = new URLSearchParams(query);
  const amount = (name) => Math.min(100000, Math.max(0, Math.round(Number(p.get(name)) || 0)));
  const bills = p.get('bills'),
    nation = p.get('nation');
  return {
    area: outward((p.get('area') || '').slice(0, 80)),
    bills: Object.hasOwn(billsText, bills) ? bills : 'any',
    nation: ['England', 'Wales'].includes(nation) ? nation : null,
    kind: Object.hasOwn(kindNames, p.get('kind')) ? p.get('kind') : 'any',
    max: amount('max'),
    min: amount('min'),
  };
}
function setFields(form, filter) {
  form.elements.area.value = filter.area;
  if (form.elements.bills) form.elements.bills.value = filter.bills;
  if (form.elements.nation) form.elements.nation.value = filter.nation || '';
  form.elements.kind.value = filter.kind;
  const field = form.elements.min || form.elements.max;
  const value = filter[field.name];
  if (value && !Array.from(field.options).some((option) => +option.value === value))
    field.add(new Option(money(value), String(value)));
  field.value = value ? String(value) : '';
}
function resultFilters(view) {
  const current = filters();
  if (view === 'wanted') {
    current.kind = 'wanted';
    current.min = current.min || 0;
    current.max = 0;
  } else {
    current.min = 0;
    if (view === 'search' && current.kind === 'wanted') current.kind = 'any';
  }
  return current;
}
const searchKey = () => urlFor(state.view, resultFilters(state.view));
function savedPage() {
  const areas = demo.saved('places'), favourites = demo.saved('homes');
  const arr = places.filter((p) => areas.includes(p.id));
  const homes = feed.ads.filter((a) => a.kind !== 'wanted' && favourites.includes(a.id));
  const rows = demo.saved('searches')
    .map((key, i) => {
      const f = filters(key.split('?')[1]);
      const description = [
        kindNames[f.kind],
        f.min ? 'From ' + money(f.min) + ' pcm' : f.max ? 'Up to ' + money(f.max) + ' pcm' : 'Any budget',
        billsText[f.bills],
        f.nation,
      ]
        .filter(Boolean)
        .join(' · ');
      return `<div class="item box"><div><h3>${e(f.area || 'England and Wales')}</h3><p>${e(description)}</p></div>
      <button class="btn primary" data-open-search="${i}">Search again</button>
      <button class="link-button" data-remove-search="${i}">Remove</button></div>`;
    })
    .join('');
  return (
    heading('Saved', 'Saved homes, areas and searches are shared by both sample profiles in this tab.') +
    `
    <h2 class="results-head">Homes</h2>
    ${homes.length ? `<div class="result-grid">${adRows(homes)}</div>` : '<p class="empty">Choose “Save home” on any sample property. <button class="link-button" data-nav="home">Find a home</button></p>'}
    <h2 class="results-head">Searches</h2><div class="rows">${rows || '<div class="empty">Select “Save search” on a results page to keep your filters. <button class="link-button" data-nav="home">Find a home</button></div>'}</div>
    <h2 class="results-head">Areas</h2>${arr.length ? `<div class="grid">${arr.map((p) => card(p)).join('')}</div>` : '<div class="empty">Use the heart on an area to save it here. <button class="link-button" data-nav="areas">Browse areas</button></div>'}`
  );
}
function guide() {
  return (
    heading('How LetMallow works', 'Explore a fictional marketplace for England and Wales, including islands.') +
    `
  <div class="split guide">
    <article class="box stack"><h2>${icon('home', 25)} For renters</h2>
      <h3>Search for a home</h3><p>Choose an area, a home type and a monthly budget. Ask LetMallow can suggest filters from your own words. You can change them before searching.</p>
      <h3>Save or enquire</h3><p>Try BS30 with a £900 monthly limit. Save a home or search, then try an enquiry as Alex. Switch to Sam in Messages to reply.</p>
      <div class="actions"><button class="btn primary" data-nav="home">Find a home</button><button class="link-button" data-nav="post" data-mode="wanted">Post a wanted advert</button></div>
    </article>
    <article class="box stack"><h2>${icon('users', 25)} For landlords</h2>
      <h3>List your property</h3><p>Describe a fictional home and set the rent. Preview the advert and submit it to the local queue. Check its status under Sam’s sample account.</p>
      <h3>Find tenants</h3><p>Browse wanted adverts by area and minimum budget. Try Bristol with a minimum of £900. Enquire as Sam, then switch to Alex in Messages.</p>
      <div class="actions"><button class="btn primary" data-nav="landlords">Find tenants</button><button class="link-button" data-nav="post" data-mode="offer">List a property</button></div>
    </article>
  </div><section class="box stack"><h3>Where do the adverts come from?</h3>
  <p>All homes, wanted adverts, profiles and messages are fictional. Photos show examples. Nothing is published or sent to anyone. Reset demo restores the starting examples.</p>
  <div class="actions"><button class="link-button" data-nav="community">Demo adverts</button><button class="link-button" data-nav="review">Simulated administrator</button><button class="link-button" data-nav="privacy">Privacy and safety</button></div></section>`
  );
}

function resultToolbar(filter) {
  const wanted = state.view === 'wanted';
  const active =
    Number(!wanted && filter.kind !== 'any') +
    Number(!!(filter.max || filter.min)) +
    Number(filter.bills !== 'any') +
    Number(!!filter.nation);
  const collected = demo.saved('searches').includes(searchKey());
  const price = filter.min
    ? 'From ' + money(filter.min)
    : filter.max
      ? 'Up to ' + money(filter.max)
      : 'Any budget';
  return `<div class="result-toolbar">
    <form id="result-search" method="dialog" role="search">
      ${locationField('result-search')}
      <button class="btn primary" type="submit" aria-label="Search">${icon('search', 20)}<span>Search</span></button>
    </form>
    <button class="btn outline filter-button${active ? ' is-filtered' : ''}" type="button" data-filter="all" aria-haspopup="dialog">${icon('filter', 20)} Filters${active ? ' (' + active + ')' : ''}</button>
    <div class="filter-pills">
      ${wanted ? '' : `<button class="btn outline${filter.kind !== 'any' ? ' is-filtered' : ''}" type="button" data-filter="kind" aria-haspopup="dialog">${e(kindNames[filter.kind])} ${icon('down', 16)}</button>`}
      <button class="btn outline${filter.max || filter.min ? ' is-filtered' : ''}" type="button" data-filter="${wanted ? 'min' : 'max'}" aria-haspopup="dialog">${price} ${icon('down', 16)}</button>
      <button class="btn outline" data-filter="bills">Bills</button>
    </div>
    <button class="btn outline save-search" data-save-search aria-pressed="${collected}" aria-label="Save search">${icon('heart', 19)} <span>${collected ? 'Saved' : 'Save search'}</span></button>
  </div>`;
}

function saveHomeButton(id) {
  const on = demo.saved('homes').includes(id);
  return `<button type="button" class="btn outline small" data-save-home="${e(id)}" aria-pressed="${on}">
    ${icon('heart', 18)} <span>${on ? 'Remove saved home' : 'Save home'}</span></button>`;
}

function resultCard({ title, label, description, action }) {
  return `<article class="result-card local-ad">
    <div class="result-card-content">
      <p class="eyebrow">${icon('pin', 16)} ${e(label)}</p>
      <h3>${e(title)}</h3>
      <div>${description}</div>
      <div class="actions">${action}</div>
    </div>
  </article>`;
}

function matchingAdverts(view) {
  const filter = resultFilters(view);
  if (view === 'community' && filter.kind === 'any') {
    return feed.ads.filter((ad) => match(ad, { ...filter, kind: ad.kind }));
  }
  return feed.ads.filter((ad) => match(ad, filter));
}

function adRows(ads) {
  if (!ads.length) {
    const tenants = state.view === 'wanted';
    return `<div class="empty stack">
      <h3>${tenants ? 'No matching sample budgets' : 'No matching demo adverts'}</h3>
      <p>${tenants ? 'Try a lower minimum budget or draft a property advert.' : 'Try a wider search or post what you’re looking for.'}</p>
      <div class="actions"><button class="btn outline small" data-nav="post" data-use-search data-mode="${tenants ? 'offer' : 'wanted'}">${tenants ? 'List a property' : 'Post a wanted advert'}</button>
      <button class="link-button" data-filter="all">Change filters</button></div>
    </div>`;
  }
  return ads
    .map((ad) =>
      resultCard({
        title: ad.title,
        label: ad.area + ' · ' + (kindNames[ad.kind] || 'Advert'),
        description: `<p class="ad-price">${ad.kind === 'wanted' ? 'Budget of ' : ''}<strong>${money(ad.rent)}</strong> a month</p>
      <p>${e(billsText[ad.bills] || 'Bills to confirm')}</p>
      <p class="muted">${icon('shield', 16)} Fictional advert</p>`,
        action:
          buttons(ad.id, 'data-ad', 'View advert', 'primary') +
          (ad.kind === 'wanted' ? '' : saveHomeButton(ad.id)) +
          (enabled && state.view !== 'saved' && ad.kind !== 'wanted'
            ? `<label class="check"><input type="checkbox" data-pick="${e(ad.id)}" ${assistant?.controller.selected.has(ad.id) ? 'checked' : ''}> Compare</label>`
            : ''),
      })
    )
    .join('');
}

const browseViews = ['search', 'community', 'wanted'];
const splitView = matchMedia('(min-width: 1024px)');
let prefersMap = false;
let listScroll = 0;
let rentalMap;

function resultPage(view) {
  const filter = resultFilters(view);
  const community = view === 'community';
  const wanted = view === 'wanted';
  const scope = filter.area ? ' in ' + filter.area : '';
  const title = community
    ? 'Demo adverts' + scope
    : wanted
      ? 'Wanted adverts' + scope
      : scope
        ? 'Rentals' + scope
        : 'Homes to rent';
  const matches = matchingAdverts(view);
  const summary = [
    wanted
      ? 'People looking for a home'
      : community && filter.kind === 'any'
        ? 'All adverts'
        : kindNames[filter.kind],
    filter.min
      ? 'Budget from ' + money(filter.min) + ' a month'
      : filter.max
        ? 'Up to ' + money(filter.max) + ' a month'
        : 'Any budget',
    billsText[filter.bills],
    filter.nation,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    hero({
      title,
      description: summary,
      action: { label: wanted ? 'Find tenants' : 'Find a home', view: wanted ? 'landlords' : 'home' },
    }) +
    `
  <div class="result-workspace">
    ${resultToolbar(filter)}
    <div class="result-layout">
      <section class="result-feed" aria-label="Search results" id="result-feed" tabindex="0">
        <div class="result-group">
          <h2>${matches.length} matching ${matches.length === 1 ? 'advert' : 'adverts'}</h2>
          <p class="muted" id="feed-note">${e(scopeNote(feed))}</p>
          ${assistant?.controller.basis ? `<p>${e(assistant.controller.basis)}</p>` : ''}
          <div class="actions agent-bar"><button class="link-button" data-nav="smart">Ask LetMallow</button>
          ${wanted ? '' : '<button class="link-button" data-compare>Compare selected</button>'}
          ${assistant?.controller.canUndo ? '<button class="link-button" data-undo>Undo filters</button>' : ''}</div>
          <div class="result-grid" id="community-results">${adRows(matches)}</div>
          ${community ? '<button class="btn primary" data-nav="post">Post an advert</button>' : ''}
        </div>
      </section>
      <section class="result-map" id="result-map" aria-labelledby="map-heading" tabindex="-1" hidden>
        <h2 id="map-heading">Explore the map</h2>
        <div id="map-content"><p class="empty" role="status">Loading map…</p></div>
      </section>
    </div>
  </div>
    <button type="button" class="btn primary view-toggle" data-toggle-map aria-controls="result-feed result-map">Map view</button>`
  );
}

function updateMap() {
  rentalMap?.update(resultFilters(state.view), matchingAdverts(state.view), state.view, {});
}

async function mountMap(container) {
  if (container.dataset.mounted) return;
  container.dataset.mounted = 'true';
  container.innerHTML = '<p class="empty" role="status">Loading map…</p>';
  try {
    const { createRentalMap } = await import('./rental-map.mjs');
    if (!container.isConnected) return;
    rentalMap = createRentalMap(container);
    updateMap();
  } catch {
    if (!container.isConnected) return;
    delete container.dataset.mounted;
    container.innerHTML =
      '<p class="empty" role="alert">We couldn’t load the map. <button class="link-button" type="button" data-retry-map>Try again</button></p>';
  }
}

function setResultView() {
  const feed = main.querySelector('#result-feed');
  if (!feed) return;
  const map = main.querySelector('#result-map');
  const toggle = main.querySelector('[data-toggle-map]');
  const active = splitView.matches || prefersMap;
  const focused = document.activeElement;
  feed.hidden = active && !splitView.matches;
  map.hidden = !active;
  toggle.innerHTML = active ? icon('list') + ' List view' : icon('map') + ' Map view';
  feed.tabIndex = splitView.matches ? 0 : -1;
  if (splitView.matches && focused === toggle) feed.focus({ preventScroll: true });
  if ((feed.hidden && feed.contains(focused)) || (map.hidden && map.contains(focused))) toggle.focus();
  if (active) void mountMap(map.querySelector('#map-content'));
}
splitView.addEventListener('change', setResultView);

function privacy() {
  return heading('Privacy and safety', 'This is a simulation. Please use fictional details only.') +
    `<div class="stack">
      <section class="box stack"><h2>What stays in this tab</h2>
        <p>Search, drafting and assistance run here. Applied filters can remain in browser history. Unsubmitted drafts and questions disappear on reload.</p>
        <p>Where tab storage is available, saved items, sample profiles, messages and submitted adverts survive reloads. If storage is blocked, changes last until reload.</p></section>
      <section class="box stack"><h2>Starting again</h2>
        <p>Reset demo restores the original examples and clears your demo changes. It leaves other browser data alone. It cannot erase your browser history.</p>
        <button class="link-button" data-reset-demo>Reset demo</button></section>
      <section class="box stack"><h2>Fictional records</h2>
        <p>Nothing is sent to an advertiser, support team or reviewer. Do not use real contact information, private documents, a full address or payment details.</p>
        <p>Official information links in Ask LetMallow open separate websites when you choose them.</p></section>
    </div>`;
}
function reflectNav(view) {
  for (const button of nav.querySelectorAll('[data-nav]:not([data-nav="menu"])')) {
    if (button.dataset.nav === (view === 'wanted' ? 'landlords' : view === 'search' ? 'home' : view))
      button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
}
let renderID = 0;
function render() {
  storageNotice();
  feed = demo.feed();
  const view = new URLSearchParams(location.search).get('view') || 'home';
  state.view = view;
  const id = ++renderID;
  let html = '';
  if (browseViews.includes(view)) {
    assistant?.controller.sync(resultFilters(view));
    html = resultPage(view);
  } else if (view === 'areas') {
    html =
      heading(
        letting() ? 'Find tenants by area' : 'Explore all areas',
        'Choose a featured area or search anywhere in England and Wales.'
      ) +
      searchForm({ letting: letting() }) +
      '<div class="grid area-grid">' +
      places.map((p) => card(p, letting())).join('') +
      '</div>';
  } else if (view === 'guide') html = guide();
  else if (view === 'saved') html = savedPage();
  else if (view === 'privacy') html = privacy();
  else if (view === 'advert') html = details(new URLSearchParams(location.search).get('id'));
  else if (view === 'post') html = postPage();
  else if (view === 'review') html = reviewPage();
  else if (view === 'account' || view === 'messages') html = accountPage(view);
  else if (id === 1 && main.firstElementChild) html = null;
  else html = landing(letting());
  rentalMap?.destroy();
  rentalMap = undefined;
  main.classList.toggle('browsing', browseViews.includes(view));
  if (stickyToolbar) stickySizes.unobserve(stickyToolbar);
  if (html !== null) main.innerHTML = html;
  if (view === 'review') mountReview(main.querySelector('#staff-panel'), {
    demo, assistance, modal, panel, leave,
    changed(id) {
      storageNotice();
      assistant?.controller.selected.delete(id);
    },
    showSearch(ad) {
      go(ad.kind === 'wanted' ? 'wanted' : 'search', { area: ad.area, kind: ad.kind });
    },
  });
  stickyToolbar = main.querySelector('.result-toolbar');
  if (stickyToolbar) stickySizes.observe(stickyToolbar);
  reflectSaved();
  reflectNav(view);
  document.title = (main.querySelector('h1')?.textContent || 'Find a home') + ' · LetMallow demo';

  if (browseViews.includes(view)) {
    main.querySelector('#result-search').elements.area.value = resultFilters(view).area;
    setResultView();
  }
}
function postPage() {
  const type = mode();
  if (!type)
    return (
      heading(
        'Post an advert',
        'Use fictional details only. No advert will be published.'
      ) + chooseAdvert()
    );
  const intro = hero({
    title: type === 'wanted' ? 'Post a wanted advert' : 'List a property',
    action: { label: 'Post an advert', view: 'post' },
  });
  const draft = draftState[type];
  return intro + advertEditor(type, draft.ad, draft.step);
}
function changeStep(step) {
  draftState[mode()].step = step;
  render();
  window.scrollTo(0, 0);
  const title = main.querySelector('.entry h2');
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
}
function updateDraft(form) {
  const fields = fm(form);
  delete fields.fictional;
  Object.assign(draftState[mode()].ad, fields);
}
main.addEventListener('input', (event) => {
  const f = event.target.form;
  if (f?.id !== 'ad-form') return;
  updateDraft(f);
  if (event.target.name === 'body')
    f.querySelector('#char-count').textContent = event.target.value.length + ' / 1,200';
  f.querySelector('.error').textContent = '';
});
function accountPage(view) {
  const { ads, inbox, sent } = demo.account();
  const role = demo.role;
  const other = role === 'renter' ? 'landlord' : 'renter';
  const messages = (items, received) => items.map((m) => `<article class="box stack">
      <h3>${e(m.title)}</h3>
      <p><strong>${received ? profiles[other] : profiles[role]}</strong> · ${e(m.question)}</p>
      <p>${m.answer ? `<strong>${received ? profiles[role] : profiles[other]}</strong> · ${e(m.answer)}` : 'Awaiting a sample reply'}</p>
      ${received ? buttons(m.id, 'data-answer', m.answer ? 'Change reply' : 'Reply') : ''}
    </article>`).join('') || '<p class="empty">No enquiries yet.</p>';
  const adverts = ads.map((ad) => `<article class="item box">
    <div><span class="badge">${e(ad.expires <= Date.now() / 1000 ? advertStates.expired : ad.status === 'live' ? 'In demo search' : advertStates[ad.status])}</span>
      <h3>${e(ad.title)}</h3><p>${e(ad.area)} · ${money(ad.rent)} a month</p>
      <small>Reference ${e(ad.id)} · Expires ${dateMarkup(ad.expires)}</small></div>
    ${buttons(ad.id, 'data-withdraw', 'Withdraw')}</article>`).join('');
  return heading(view === 'messages' ? 'Messages' : 'Sample accounts',
    'Switch sample profiles to see both sides. Messages and adverts stay in this tab.') +
    `<div class="role-tabs" role="group" aria-label="Sample profile">
      ${Object.entries(profiles).map(([key, name]) => `<button data-role="${key}" aria-pressed="${role === key}">${name} · ${key}</button>`).join('')}
    </div>
    ${view === 'messages' ? `
      <button class="link-button" data-nav="account">View ${profiles[role]}’s adverts</button>
      <h2 class="results-head">Received enquiries</h2><div class="rows">${messages(inbox, true)}</div>
      <h2 class="results-head">Sent enquiries</h2><div class="rows">${messages(sent, false)}</div>` : `
      <div class="actions"><button class="btn primary" data-nav="post" data-mode="${role === 'renter' ? 'wanted' : 'offer'}">${role === 'renter' ? 'Post a wanted advert' : 'List a property'}</button>
      <button class="btn outline" data-nav="messages">Messages</button>
      <button class="btn outline" data-nav="review">Simulated administrator</button></div>
      <h2 class="results-head">${profiles[role]}’s demo adverts</h2>
      <div class="rows">${adverts || '<p class="empty">No sample adverts.</p>'}</div>`}`;
}
function details(id) {
  const a = feed.ads.find((x) => x.id === id);
  if (!a)
    return (
      heading('Advert unavailable', 'This advert may have expired or been withdrawn.') +
      '<button class="btn outline" data-nav="community">Browse demo adverts</button>'
    );
  const fromResults = browseViews.includes(history.state?.from);
  return (
    hero({
      title: a.title,
      description: a.area + ' · ' + a.nation,
      action: fromResults
        ? { label: 'Back to results', view: 'return' }
        : { label: 'Demo adverts', view: 'community' },
    }) +
    `<div class="advert-detail">
   <div class="detail-main">
     <section class="box stack" aria-labelledby="description-title">
       <h2 id="description-title">About this advert</h2>
       <p class="adtext">${e(a.body)}</p>
       ${a.kind === 'wanted' ? '' : `<p class="muted">${icon('image', 18)} No property photos supplied</p>`}
       <small>Advert reference ${e(a.id)} · Expires ${dateMarkup(a.expires)}</small>
     </section>
   </div>
   <aside class="box stack detail-contact" aria-labelledby="enquiry-title">
     <h2 id="enquiry-title">${a.kind === 'wanted' ? 'Rental budget' : 'Rent and bills'}</h2>
     <p class="ad-price">${a.kind === 'wanted' ? 'Budget of ' : ''}<strong>${money(a.rent)}</strong> a month</p>
     <p>${e(billsText[a.bills] || 'Bills to confirm')}</p>
     <p class="muted">${icon('shield', 16)} Fictional advert</p>
     <div class="actions">${buttons(a.id, 'data-enquire', 'Try an enquiry', 'primary')}
       ${a.kind === 'wanted' ? '' : saveHomeButton(a.id)}</div>
   </aside>
 </div>`
  );
}
let enabled = agentEnabled,
  assistant,
  loadingAgent;
function disable() {
  enabled = false;
  assistant?.reset();
  document.body.classList.add('manual-only');
  document.querySelectorAll('[data-advice]').forEach((el) => el.replaceChildren());
  say('Assistance disabled in this tab until reload.');
}
if (!enabled) disable();
async function assistance() {
  if (!enabled) return;
  try {
    loadingAgent ??= import('./agent/render.mjs');
    const { connect } = await loadingAgent;
    if (!enabled) return;
    assistant ??= connect({
      modal,
      panel,
      dialog,
      say,
      read: readFeed,
      disable,
      show: (filters, message) => {
        go(filters.kind === 'wanted' ? 'wanted' : 'search', filters);
        say(message);
      },
    });
    return assistant;
  } catch {
    disable();
    modal(
      'Use the ordinary controls',
      '<p>Assistance couldn’t load. You can still search, edit and get help.</p><div class="actions"><button data-nav="home" class="btn outline">Search</button><button data-nav="post" class="link-button">Post an advert</button><button data-nav="guide" class="link-button">Help</button></div>'
    );
  }
}
async function openSmart(button, compare = false) {
  const version = renderID,
    agent = await assistance();
  if (!agent || version !== renderID) return;
  let current;
  if (browseViews.includes(state.view)) current = resultFilters(state.view);
  else if (main.querySelector('#search-form')) {
    const form = main.querySelector('#search-form'),
      v = fm(form);
    current = {
      area: outward(v.area),
      kind: v.kind,
      min: Number(v.min || 0),
      max: Number(v.max || 0),
      nation: null,
      bills: 'any',
    };
  }
  agent.open(button, compare ? 'compare' : current ? 'search' : '', current);
}
function confirmAction(title, description, confirm) {
  modal(title, `<p>${e(description)}</p>
    <div class="actions dialog-actions"><button class="btn outline" data-close>Cancel</button>
    <button class="btn danger" id="confirm-action">Confirm</button></div>`);
  panel.querySelector('#confirm-action').onclick = () => {
    try {
      confirm();
    } catch (err) {
      panel.querySelector('.error').textContent = err.message;
    }
  };
}
function resetDemo() {
  demo.reset();
  assistant?.reset();
  leave();
  panel.replaceChildren();
  dropdown.open = false;
  for (const type of ['offer', 'wanted']) draftState[type] = { ad: {}, step: 0 };
  prefersMap = false;
  listScroll = 0;
  history.replaceState({ letmallow: true, demo: demo.session }, '', '/');
  render();
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
  say('Demo reset. The original examples are back.');
}
document.addEventListener('change', async (ev) => {
  const box = ev.target.closest('[data-pick]');
  if (box) {
    const agent = await assistance();
    if (agent && box.isConnected) {
      agent.controller.sync(resultFilters(state.view));
      agent.pick(box);
    }
  }
});
document.addEventListener('click', async (ev) => {
  // Follow internal links without discarding in-memory changes if storage is blocked.
  const link = ev.target.closest('a.brand, .agent-comparison a');
  if (link && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && !ev.altKey && ev.button === 0) {
    ev.preventDefault();
    const id = new URL(link.href).searchParams.get('id');
    if (id) go('advert', { id });
    else go('home');
    return;
  }
  const b = ev.target.closest('button,[data-nav]');
  if (!b) return;
  const d = b.dataset;
  if ('disable' in d) {
    disable();
    main.querySelector('.manual-note')?.focus();
    return;
  }
  if ('undo' in d) {
    assistant?.undo();
    return;
  }
  if ('compare' in d) {
    void openSmart(b, true);
    return;
  }
  if ('resetDemo' in d) {
    confirmAction('Reset this demo?', 'Clear saved items, messages, drafts, submitted adverts and review decisions for both sample profiles? The original examples will return.', resetDemo);
    return;
  }
  if ('close' in d) {
    leave();
    return;
  }
  if (d.scroll) {
    const strip = main.querySelector('#area-strip');
    const increment = strip.children[1].offsetLeft - strip.children[0].offsetLeft;
    const end = strip.scrollWidth - strip.clientWidth;
    const next =
      d.scroll === '1'
        ? strip.scrollLeft >= end - 2
          ? 0
          : strip.scrollLeft + increment
        : strip.scrollLeft < 2
          ? end
          : strip.scrollLeft - increment;
    strip.scrollTo({
      left: next,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
    return;
  }
  if (d.saveHome || d.save || 'saveSearch' in d || 'removeSearch' in d) {
    const key = d.saveHome ? 'homes' : d.save ? 'places' : 'searches';
    const value = d.saveHome || d.save || ('saveSearch' in d ? searchKey() : demo.saved(key)[Number(d.removeSearch)]);
    const on = demo.toggle(key, value);
    storageNotice();
    if (state.view === 'saved') render();
    else if (d.save) reflectSaved();
    else {
      b.setAttribute('aria-pressed', String(on));
      b.querySelector('span').textContent = d.saveHome
        ? (on ? 'Remove saved home' : 'Save home')
        : (on ? 'Saved' : 'Save search');
    }
    say(({ homes: 'Home', places: 'Area', searches: 'Search' })[key] + (on ? ' saved.' : ' removed.') +
      (demo.persistent ? '' : ' This change lasts until reload.'));
    return;
  }
  if ('openSearch' in d) {
    const query = demo.saved('searches')[Number(d.openSearch)].slice(1);
    const view = new URLSearchParams(query).get('view');
    if (browseViews.includes(view)) go(view, filters(query));
    return;
  }
  if ('stepBack' in d) {
    const draft = draftState[mode()];
    updateDraft(main.querySelector('#ad-form'));
    if (draft.step === 0) go('post');
    else changeStep(draft.step - 1);
    return;
  }
  if (d.filter) {
    modal(
      'Search filters',
      searchForm({
        id: state.view === 'community' ? 'community-filters' : 'filter-form',
        inDialog: true,
        letting: state.view === 'wanted',
      }),
      'filter-dialog'
    );
    const form = panel.querySelector('form');
    setFields(form, resultFilters(state.view));
    form.elements.area.value = main.querySelector('#result-search').elements.area.value;
    if (d.filter === 'all') dialog.querySelector('.close').focus();
    else form.elements[d.filter].focus();
    return;
  }
  if ('toggleMap' in d) {
    if (!prefersMap) listScroll = window.scrollY;
    prefersMap = !prefersMap;
    setResultView();
    if (prefersMap) {
      const map = main.querySelector('#result-map');
      map.scrollIntoView({ block: 'start' });
      map.focus({ preventScroll: true });
    } else {
      window.scrollTo(0, listScroll);
      main.querySelector('#result-feed').focus({ preventScroll: true });
    }
    return;
  }
  if ('retryMap' in d) {
    void mountMap(main.querySelector('#map-content'));
    return;
  }
  if (d.mapArea) {
    go(state.view, { ...resultFilters(state.view), area: d.mapArea });
    return;
  }
  if (d.nav) {
    dropdown.open = false;
    if (d.nav === 'return') {
      history.back();
      return;
    }
    if (d.nav === 'smart') {
      void openSmart(b);
      return;
    }
    if (d.nav === 'menu') {
      modal('Navigation', navigationLinks());
      desktopMenu.setAttribute('aria-expanded', 'true');
      return;
    }
    if ('useSearch' in d && d.mode && !Object.keys(draftState[d.mode].ad).length) {
      const filter = resultFilters(state.view);
      const ad = draftState[d.mode].ad;
      if (filter.area) {
        ad.area = filter.area;
        ad.nation = findPlace(filter.area)?.nation;
      }
      if (d.mode === 'wanted' && filter.max) ad.rent = filter.max;
    }
    if (d.nav === 'post' && !d.mode && (letting() || state.view === 'wanted')) go('post', { mode: 'offer' });
    else go(d.nav, d.mode ? { mode: d.mode } : {});
    return;
  }
  if (d.place) {
    const p = places.find((x) => x.id === d.place);
    const form = main.querySelector('#search-form');
    if (p) go('wanted' in d ? 'wanted' : 'search', { ...(form ? fm(form) : {}), area: label(p) });
    return;
  }
  if (d.role) {
    assistant?.reset();
    demo.select(d.role);
    render();
    main.querySelector('[data-role][aria-pressed=true]').focus({ preventScroll: true });
    return;
  }
  if (d.ad) {
    go('advert', { id: d.ad });
    return;
  }
  if ('draft' in d) {
    const f = main.querySelector('#ad-form');
    updateDraft(f);
    const agent = await assistance();
    if (agent && f.isConnected)
      reviewDraft({
        form: f,
        ad: draftState[mode()].ad,
        mode: mode(),
        modal,
        panel,
        leave,
        controller: agent.controller,
      });
    return;
  }
  if (d.enquire || d.answer) {
    const answer = !!d.answer;
    const ad = answer
      ? demo.account().inbox.find((m) => m.id === d.answer)
      : feed.ads.find((a) => a.id === d.enquire);
    if (!ad) return;
    const sender = answer ? demo.role : enquirerFor(ad);
    const recipient = answer ? enquirerFor(ad) : ownerOf(ad);
    modal(
      answer ? 'Reply to sample enquiry' : 'Try an enquiry',
      `<p>From ${profiles[sender]} to ${profiles[recipient]} · ${e(ad.title)}</p>
      <p>Only the sample inbox in this tab receives your message.</p>
      <form class="form" id="msg-form" method="dialog" data-mode="${answer ? 'answer' : 'enquire'}" data-id="${e(d.answer || d.enquire)}">
        <label>Message<select name="message">${opts(answer ? repliesFor(ad) : questionsFor(ad))}</select></label>
        <button class="btn primary" type="submit">Send demo message</button>
      </form>`
    );
    return;
  }
  if (d.withdraw) {
    confirmAction('Withdraw this demo advert?', 'Remove it from this tab along with its enquiries?', () => {
      demo.withdraw(d.withdraw);
      assistant?.controller.selected.delete(d.withdraw);
      leave();
      render();
      say('Demo advert withdrawn.');
    });
  }
});
document.addEventListener('submit', (ev) => {
  const f = ev.target;
  if (
    !['search-form', 'result-search', 'filter-form', 'community-filters', 'ad-form', 'msg-form'].includes(
      f.id
    )
  )
    return;
  ev.preventDefault();
  const data = fm(f);
  if (['search-form', 'result-search', 'filter-form', 'community-filters'].includes(f.id)) {
    const selection = { ...resultFilters(state.view), ...data, area: outward(data.area) };
    const view = state.view === 'community' ? 'community' : selection.kind === 'wanted' ? 'wanted' : 'search';
    if (view === 'wanted') {
      selection.min = selection.min || 0;
      delete selection.max;
    } else delete selection.min;
    if (!('nation' in data) && selection.area !== resultFilters(state.view).area) selection.nation = null;
    go(view, selection);
    return;
  }
  if (f.id === 'ad-form') {
    const draft = draftState[mode()];
    updateDraft(f);
    const ad = draft.ad;
    const error = f.querySelector('.error');
    const problem = (field, text) => {
      error.textContent = text;
      f.elements[field].focus();
    };
    for (const [name, min] of [
      ['area', 2],
      ['title', 5],
      ['body', 25],
    ]) {
      if (!f.elements[name]) continue;
      ad[name] = ad[name].trim();
      if (ad[name].length < min) return problem(name, 'Enter at least ' + min + ' characters.');
      if (hasContact(ad[name])) return problem(name, 'Remove contact details and links from your demo advert.');
    }
    if (draft.step < 2) {
      changeStep(draft.step + 1);
      return;
    }
    if (!f.elements.fictional?.checked) return;
  }
  const button = f.querySelector('button[type=submit]');
  button.disabled = true;
  try {
    if (f.id === 'ad-form') {
      const type = mode();
      demo.submit(draftState[type].ad);
      draftState[type] = { ad: {}, step: 0 };
      go('account');
      say('Pending demo review. Nothing was published.');
    } else {
      if (f.dataset.mode === 'answer') demo.reply(f.dataset.id, data.message);
      else demo.enquire(f.dataset.id, data.message);
      go('messages');
      say('Demo message saved. Switch profiles to see the other inbox.');
    }
  } catch (err) {
    const errBox = f.querySelector('.error') || panel.querySelector('.error');
    if (errBox) errBox.textContent = err.message;
    else say(err.message);
    button.disabled = false;
  }
});
function dismissDropdownOutside(event) {
  if (dropdown.open && !dropdown.contains(event.target)) dropdown.open = false;
}
document.addEventListener('click', dismissDropdownOutside);
document.addEventListener('focusin', dismissDropdownOutside);
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !dropdown.open) return;
  dropdown.open = false;
  if (dropdown.contains(event.target)) dropdown.querySelector('summary').focus();
});
matchMedia('(min-width: 1024px)').addEventListener('change', () => {
  dropdown.open = false;
});
dialog.addEventListener('close', () => desktopMenu.removeAttribute('aria-expanded'));
window.addEventListener('letmallow:restore', (event) => {
  event.preventDefault();
  leave();
  dropdown.open = false;
  markEntry();
  prefersMap = !!history.state.map;
  render();
  main.focus({ preventScroll: true });
  window.scrollTo(0, history.state.y || 0);
});
window.addEventListener('pageshow', (ev) => {
  // A cached document may predate a reset or withdrawal in this tab.
  if (ev.persisted) location.reload();
});
dialog.addEventListener('click', (ev) => {
  if (ev.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) leave();
  }
});
render();
