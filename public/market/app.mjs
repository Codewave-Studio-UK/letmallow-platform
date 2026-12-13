import { agentEnabled } from './assistance.mjs';
import { reviewPage, checklist, health } from './review.mjs';
import { reviewDraft } from './draft-review.mjs';
import { fresh, live, snapshot, scopeNote } from './snapshot.mjs';
import { outward } from './locations.mjs';
import {
  places,
  label,
  feedback,
  canonical,
  money,
  billsText,
  advertStates,
  kindNames,
  findPlace,
  match,
  contactQuestions,
  contactReplies,
  plans,
  limits,
} from './domain.mjs';
import {
  e,
  icon,
  card,
  hero,
  landing,
  locationField,
  placePhoto,
  searchForm,
  dateMarkup,
  navigationLinks,
} from './shell.mjs';
import { requestMarketplace as api } from './client-api.mjs';
import { advertEditor, chooseAdvert, rememberDraft, takeDraft } from './advert-editor.mjs';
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
const mirror = document.querySelector('meta[name=rental-host]')?.content === 'netlify';
const state = {
  ads: [],
  adsLoading: true,
  loadError: false,
  view: 'home',
  sessionLoading: !mirror,
  sessionError: false,
  session: { signedIn: false, reviewer: false, stripe: false },
  role: 'renter',
  coupon: null,
  paidPasses: [],
};
const store = {
  read(k, alt) {
    try {
      return JSON.parse(localStorage.getItem('lm-' + k)) ?? alt;
    } catch {
      return alt;
    }
  },
  write(k, v) {
    try {
      localStorage.setItem('lm-' + k, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  },
};
let saved = store.read('places', []);
if (!Array.isArray(saved)) saved = [];
let searches = store.read('searches', []);
searches = Array.isArray(searches)
  ? searches.filter((key) => typeof key === 'string' && /^\/\?view=(search|community|wanted)(&|$)/.test(key))
  : [];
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
const heroImages = {
  plans: { src: '/market/photos/daylight-lounge.webp', width: 1280, height: 853, position: '50% 56%' },
};

function heading(title, description, image) {
  return hero({ title, description, image, action: { label: 'Home', view: 'home' } });
}
const opts = (list, current = '') =>
  list.map((s) => '<option ' + (s === current ? 'selected' : '') + '>' + e(s) + '</option>').join('');
const external = (url, title) =>
  '<a class="btn outline small" target="_blank" rel="noopener noreferrer" href="' +
  e(url) +
  '">' +
  e(title) +
  ' ' +
  icon('external', 16) +
  '</a>';
const fm = (el) => Object.fromEntries(new FormData(el));
const buttons = (id, field, text, cls = 'outline') =>
  '<button class="btn ' + cls + '" ' + field + '="' + e(id) + '">' + e(text) + '</button>';
async function loadSession() {
  if (mirror) return;
  state.sessionLoading = true;
  const before = state.session;
  try {
    const current = await api('session');
    if (current.signedIn !== before.signedIn || current.reviewer !== before.reviewer) assistant?.reset();
    state.session = current;
    state.sessionError = false;
  } catch {
    state.sessionError = true;
    state.session = { signedIn: false, reviewer: false, stripe: false };
  } finally {
    state.sessionLoading = false;
  }
}
let adsRequest;
let sessionRequest;
const sessionViews = ['account', 'messages', 'review', 'advert', 'post', 'plans'];
const accountTitles = { account: 'Your account', messages: 'Messages', review: 'Review adverts' };
let feed, reading, lastRead, expiryTimer;
function expireRows() {
  clearTimeout(expiryTimer);
  state.ads = feed ? live(feed) : [];
  if (!state.ads.length) return;
  const cutoff = Math.min(...state.ads.map((a) => a.expires));
  const delay = (cutoff - feed.serverNow) * 1000 - (performance.now() - feed.tick);
  expiryTimer = setTimeout(
    () => {
      expireRows();
      refreshResults();
    },
    Math.max(1, Math.min(2147483647, delay + 10))
  );
}
async function loadAds() {
  if (reading) return reading;
  state.adsLoading = true;
  reading = (async () => {
    try {
      const start = performance.now();
      feed = snapshot(await api('homes', undefined, { timeoutMs: 3400 }), start);
      lastRead = Date.now();
      state.loadError = false;
    } catch {
      feed = null;
      state.loadError = true;
    } finally {
      expireRows();
      state.adsLoading = false;
      reading = null;
    }
    return feed;
  })();
  return reading;
}
async function readFeed() {
  if (fresh(feed)) {
    expireRows();
    return feed;
  }
  adsRequest = loadAds().then((result) => {
    refreshResults();
    return result;
  });
  return adsRequest;
}
function sessionNotice() {
  if (state.sessionLoading) return '<p class="empty" role="status">Checking your account…</p>';
  if (state.sessionError)
    return '<p class="empty" role="alert">We couldn’t check if you’re signed in. <button class="link-button" data-refresh>Try again</button></p>';
  return '';
}
const urlFor = (view, filters = {}) => {
  const p = new URLSearchParams();
  if (view !== 'home') p.set('view', view);
  for (const [k, v] of Object.entries(filters)) if (v && v !== 'any') p.set(k, String(v));
  return '/' + (p.size ? '?' + p : '');
};
// The shared Sites and Netlify client owns its query-string routes.
history.replaceState({ ...history.state, letmallow: true }, '');
function go(view, filters = {}) {
  leave();
  history.replaceState({ ...history.state, letmallow: true, map: prefersMap, y: window.scrollY }, '');
  if (!browseViews.includes(view)) prefersMap = false;
  history.pushState({ letmallow: true, from: state.view }, '', urlFor(view, filters));
  render();
  window.scrollTo(0, 0);
  main.focus({ preventScroll: true });
}
function reflectSaved() {
  document.querySelectorAll('[data-save]').forEach((b) => {
    const on = saved.includes(b.dataset.save);
    b.setAttribute('aria-pressed', String(on));
    const p = places.find((x) => x.id === b.dataset.save);
    b.setAttribute(
      'aria-label',
      (on ? 'Remove ' : 'Save ') + (p ? label(p) : 'location') + (on ? ' from saved areas' : '')
    );
  });
}
function filters(query = location.search) {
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
  const arr = places.filter((p) => saved.includes(p.id));
  const rows = searches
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
    heading('Saved', 'These areas and searches are saved in this browser.') +
    `
    <h2 class="results-head">Searches</h2><div class="rows">${rows || '<div class="empty">Select “Save search” on a results page to keep your filters. <button class="link-button" data-nav="home">Find a home</button></div>'}</div>
    <h2 class="results-head">Areas</h2>${arr.length ? `<div class="grid">${arr.map((p) => card(p)).join('')}</div>` : '<div class="empty">Use the heart on an area to save it here. <button class="link-button" data-nav="areas">Browse areas</button></div>'}`
  );
}
function guide() {
  return (
    heading('How LetMallow works', 'Search and post for free across England and Wales during the alpha.') +
    `
  <div class="split guide">
    <article class="box stack"><h2>${icon('home', 25)} For renters</h2>
      <h3>Search for a home</h3><p>Choose an area, a home type and a monthly budget. Ask LetMallow can suggest filters from your own words. You can change them before searching.</p>
      <h3>Save or enquire</h3><p>Save a search in this browser or sign in to contact an advertiser for free. You can also post a wanted advert so landlords can find you.</p>
      <div class="actions"><button class="btn primary" data-nav="home">Find a home</button><button class="link-button" data-nav="post" data-mode="wanted">Post a wanted advert</button></div>
    </article>
    <article class="box stack"><h2>${icon('users', 25)} For landlords</h2>
      <h3>List your property</h3><p>Describe your room, flat or house and set the rent. Preview the advert and sign in to submit it. We check each advert before publication.</p>
      <h3>Find tenants</h3><p>Browse wanted adverts by area and minimum budget. Manage your advert in your account and reply to enquiries in Messages.</p>
      <div class="actions"><button class="btn primary" data-nav="landlords">Find tenants</button><button class="link-button" data-nav="post" data-mode="offer">List a property</button></div>
    </article>
  </div><section class="box stack"><h3>Where do the adverts come from?</h3>
  <p>Community adverts are posted directly on LetMallow. We also link to searches on other rental websites. Check prices and availability with each provider.</p>
  <div class="actions"><button class="link-button" data-nav="community">Community adverts</button><button class="link-button" data-nav="privacy">Privacy and safety</button><button class="link-button" data-nav="plans">Try membership plans</button></div></section>`
  );
}

function resultToolbar(filter) {
  const wanted = state.view === 'wanted';
  const active =
    Number(!wanted && filter.kind !== 'any') +
    Number(!!(filter.max || filter.min)) +
    Number(filter.bills !== 'any') +
    Number(!!filter.nation);
  const collected = searches.includes(searchKey());
  const price = filter.min
    ? 'From ' + money(filter.min)
    : filter.max
      ? 'Up to ' + money(filter.max)
      : 'Any budget';
  return `<div class="result-toolbar">
    <form id="result-search" role="search">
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

function resultCard({ title, label: subtitle, description, place, action, location }) {
  const thumbnail = place
    ? placePhoto(
        place,
        '(min-width: 1440px) 360px, (min-width: 1024px) 160px, (min-width: 768px) 46vw, (min-width: 640px) 190px, 96vw',
        ''
      )
    : icon('home', 24);
  return `<article class="result-card${location ? ' local-ad' : ''}">
    ${location ? '' : `<div class="result-media"${place ? '' : ' aria-hidden="true"'}>${thumbnail}</div>`}
    <div class="result-card-content">
      <p class="eyebrow">${location ? icon('pin', 16) + ' ' : ''}${e(subtitle)}</p>
      <h3>${e(title)}</h3>
      <div>${description}</div>
      <div class="actions">${action}</div>
    </div>
  </article>`;
}

function providerRows(filter) {
  const place = findPlace(filter.area);
  if (filter.kind === 'wanted') {
    return resultCard({
      title: 'Find people looking for a room',
      label: 'SpareRoom',
      place,
      description: '<p>Choose “Rooms wanted” and enter the area you want to search.</p>',
      action: external('https://www.spareroom.co.uk/flatshare/search.pl', 'Search on SpareRoom'),
    });
  }
  if (!place) {
    return resultCard({
      title: 'Search on rental websites',
      label: 'External searches',
      description:
        '<p>Enter ' +
        (filter.area ? '<strong>' + e(filter.area) + '</strong>' : 'your town, island or postcode') +
        ' on the rental website.</p>',
      action:
        external('https://www.spareroom.co.uk/flatshare/search.pl', 'SpareRoom') +
        external('https://www.openrent.co.uk/', 'OpenRent'),
    });
  }
  if (filter.kind === 'any') {
    return `<article class="provider-list">
      <div class="area-banner">${placePhoto(place, '(min-width: 1024px) 48vw, 94vw', '')}<h3>${e(label(place))}</h3></div>
      ${['room', 'flat', 'house']
        .map((type) => {
          const source = place[type + 's'];
          return `<div><strong>${kindNames[type]}</strong>${external(source.url, source.provider)}</div>`;
        })
        .join('')}
    </article>`;
  }
  const type = filter.kind;
  const source = place[type + 's'];
  return resultCard({
    title: kindNames[type] + ' in ' + label(place),
    label: source.provider,
    place,
    description: '<p>Browse current adverts on ' + e(source.provider) + '.</p>',
    action: external(source.url, 'View adverts'),
  });
}

function matchingAdverts(view) {
  const filter = resultFilters(view);
  if (view === 'community' && filter.kind === 'any') {
    return state.ads.filter((ad) => match(ad, { ...filter, kind: ad.kind }));
  }
  return state.ads.filter((ad) => match(ad, filter));
}

function adRows(ads) {
  if (state.adsLoading) return '<p class="empty" role="status">Loading community adverts…</p>';
  if (state.loadError)
    return '<div class="empty" role="alert">We couldn’t load community adverts. <button class="link-button" data-refresh>Try again</button></div>';
  if (!ads.length) {
    const tenants = state.view === 'wanted';
    return `<div class="empty stack">
      <h3>${tenants ? 'No matching wanted adverts yet' : 'No matching community adverts yet'}</h3>
      <p>${tenants ? 'List your property so renters can contact you.' : 'Try a wider search or post what you’re looking for.'}</p>
      <div class="actions"><button class="btn outline small" data-nav="post" data-use-search data-mode="${tenants ? 'offer' : 'wanted'}">${tenants ? 'List a property' : 'Post a wanted advert'}</button>
      <button class="link-button" data-filter="all">Change filters</button></div>
    </div>`;
  }
  return ads
    .map((ad) =>
      resultCard({
        title: ad.title,
        label: ad.area + ' · ' + (kindNames[ad.kind] || 'Advert'),
        location: true,
        description: `<p class="ad-price">${ad.kind === 'wanted' ? 'Budget of ' : ''}<strong>${money(ad.rent)}</strong> a month</p>
      <p>${e(billsText[ad.bills] || 'Bills to confirm')}</p>
      <p class="muted">${icon('shield', 16)} Reviewed by LetMallow</p>`,
        action:
          buttons(ad.id, 'data-ad', 'View advert', 'primary') +
          (enabled && ad.kind !== 'wanted'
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
    ? 'Community adverts' + scope
    : wanted
      ? 'Wanted adverts' + scope
      : scope
        ? 'Rentals' + scope
        : 'Homes to rent';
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
          <h2>${wanted ? 'People looking to rent' : 'Community adverts'}</h2>
          <p class="muted" id="feed-note">${e(scopeNote(feed))}</p>
          <p>${e(assistant?.controller.basis)}</p>
          <div class="actions agent-bar"><button class="link-button" data-nav="smart">Ask LetMallow</button>
          ${wanted ? '' : '<button class="link-button" data-compare>Compare selected</button>'}
          ${assistant?.controller.canUndo ? '<button class="link-button" data-undo>Undo filters</button>' : ''}</div>
          <div class="result-grid" id="community-results">${adRows(matchingAdverts(view))}</div>
          ${community ? '<button class="btn primary" data-nav="post">Post an advert</button>' : ''}
        </div>
        ${
          community
            ? ''
            : `<details class="result-group">
          <summary>Search other rental websites</summary>
          <p>Check your filters again on the provider’s website. ${filter.max || filter.min ? 'Set your budget again on the provider’s site and check availability.' : 'Check prices and availability on the provider’s site.'}</p>
          <div class="result-grid">${providerRows(filter)}</div>
        </details>`
        }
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
  rentalMap?.update(resultFilters(state.view), matchingAdverts(state.view), state.view, {
    loading: state.adsLoading,
    failed: state.loadError,
  });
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

function refreshResults() {
  const list = main.querySelector('#community-results');
  if (!list) {
    if (state.view === 'advert') render();
    return;
  }
  main.querySelector('#feed-note').textContent = scopeNote(feed);
  list.innerHTML = adRows(matchingAdverts(state.view));
  updateMap();
}

function safePlanState(role) {
  const d = store.read('sim-' + role, {});
  const verified = state.paidPasses.filter((x) => x.expires > Date.now() / 1000);
  return {
    plus: !!d.plus || verified.some((x) => x.product === role),
    used: Math.max(0, Number(d.used) || 0),
    extra: Math.max(verified.some((x) => x.product === 'extra') ? 1 : 0, Math.min(1, Number(d.extra) || 0)),
    early: !!d.early,
    wanted: Math.max(0, Number(d.wanted) || 0),
  };
}
function planPage() {
  const role = state.role,
    l = role === 'landlord',
    s = safePlanState(role),
    max = limits(role, s.plus),
    free = l
      ? ['1 active advert', 'Manage your advert', 'Receive enquiries']
      : ['3 replies to test adverts every 30 days', '1 wanted advert for 30 days', 'Search and save areas'];
  const plus = l
    ? ['5 active adverts', 'See how many replies each advert gets', 'Try an extra advert separately']
    : [
        '30 replies to test adverts every 30 days',
        'Reply to test adverts before they open to everyone',
        '3 wanted adverts for 30 days',
      ];
  return (
    heading(
      'Membership plans',
      'Posting and sending enquiries are free during alpha. Try the proposed 30-day plans below.',
      heroImages.plans
    ) +
    '<div class="role-tabs" aria-label="Choose renter or landlord"><button data-role="renter" aria-pressed="' +
    !l +
    '">Renter</button><button data-role="landlord" aria-pressed="' +
    l +
    '">Landlord</button></div><div class="split">' +
    [
      ['Free', 0, free, false],
      [plans[role].name, plans[role].amount / 100, plus, true],
    ]
      .map(
        ([t, n, items, isPlus]) =>
          '<article class="box plan"><h3>' +
          t +
          '</h3><b>' +
          money(n) +
          ' <small class="muted">' +
          (n ? 'for 30 days in test mode' : '') +
          '</small></b><ul>' +
          items.map((x) => '<li>' + x + '</li>').join('') +
          '</ul><div class="actions"><button class="btn ' +
          (isPlus ? 'primary' : 'outline') +
          '" data-sim="' +
          (isPlus ? 'plus' : 'free') +
          '">Try ' +
          (isPlus ? t : 'the free plan') +
          '</button></div></article>'
      )
      .join('') +
    '</div><h2 class="results-head">Try a plan</h2><div class="box stack"><b>' +
    e(s.plus ? plans[role].name : 'Free') +
    ' test plan</b><p>' +
    (l
      ? 'Adverts posted: ' + s.used + ' of ' + (max.ads + s.extra) + '.'
      : s.used +
        ' of ' +
        max.responses +
        ' test replies used. Wanted adverts: ' +
        s.wanted +
        ' of ' +
        max.wanted +
        '.') +
    '</p><div class="actions">' +
    (l
      ? '<button class="btn outline small" data-sim="use">Post test advert</button><button class="btn outline small" data-sim="extra">Try one extra advert (£3)</button>'
      : '<button class="btn outline small" data-sim="use">Reply to a test advert</button><button class="btn outline small" data-sim="early">Try early access</button><button class="btn outline small" data-sim="wanted">Post test wanted advert</button>') +
    '<button class="link-button" data-sim="reset">Reset</button></div>' +
    (l && s.plus
      ? '<p>' + s.used + (s.used === 1 ? ' advert' : ' adverts') + ' posted in this test.</p>'
      : '') +
    '</div><div class="box stack payment-box"><h3>Stripe test checkout</h3><p>' +
    (mirror
      ? 'Open LetMallow to see whether Stripe test checkout is available.'
      : state.sessionLoading
        ? 'Checking test checkout availability…'
        : state.sessionError
          ? 'We couldn’t check whether Stripe test checkout is available. Reload the page to try again.'
          : state.session.stripe
            ? 'Use Stripe test card details. You won’t be charged.'
            : 'Stripe test checkout is unavailable. You can still try the plans above without entering payment details.') +
    '</p>' +
    (mirror
      ? '<p><a class="btn outline" target="_top" href="' +
        canonical +
        '/?view=plans">Continue to LetMallow</a></p>'
      : state.session.stripe
        ? '<div class="actions"><button class="btn outline" data-pay="' +
          role +
          '">Open Stripe test checkout</button>' +
          (l ? '<button class="btn outline" data-pay="extra">Test extra advert</button>' : '') +
          '</div>'
        : '') +
    '</div>'
  );
}
function privacy() {
  return (
    heading(
      'Privacy and safety',
      'Codewave Studio operates the LetMallow alpha for residential rentals in England and Wales.'
    ) +
    `<div class="stack"><section class="box"><h3>Browsing and smart search</h3><p>Ask LetMallow processes your question on this device. It forgets its filters and selection after 15 minutes of inactivity. Start again clears assistance separately. Applying filters can put country, area, type, bills and price in browser history. Avoid entering an address or personal circumstances. This browser stores saved areas, searches and plan choices. When you sign in from a preview, your draft is kept in this tab for the return trip and can be restored within 30 minutes. Open Saved to remove areas and searches or reset the test plan on the Plans page.</p></section><section class="box"><h3>Adverts, enquiries and account data</h3><p>When you sign in, ChatGPT shares an account ID and email address. We use the ID to link your adverts and enquiries to your account and manage access. We use your email to check if you can review adverts. Advert text becomes public only after review. Only reviewers can see private evidence links. When replying, you can choose to share your sign-in email with the person who contacted you to arrange a viewing. To remove your email from their inbox, reply again and leave the box unticked. They may have already copied it. Use a town or island rather than an exact address.</p><p>We process account records to provide the service you request and carry out safety checks in the legitimate interests of users and the studio. Adverts are listed for up to 30 days from submission. Adverts disappear from public results as soon as they expire. When someone submits an advert, the service can remove adverts that expired more than 30 days ago and enquiries more than 60 days old. Withdrawing an advert removes it and its enquiries. You can delete your LetMallow records from your account.</p></section><section class="box"><h3>Providers and your choices</h3><p>ChatGPT Sites hosts your account and its current database. The Netlify site uses the same account service. Other rental websites run their own searches. Tally processes feedback or reports you choose to submit. Stripe receives a checkout request only when you use its connected test checkout. No advert text is sent to an AI provider.</p><p>For access, correction, removal, restriction, objection or questions about transfers and safeguards, contact Codewave Studio through the feedback form or <a href="mailto:codewavestudiohq@gmail.com">email support</a>. You can also complain to the UK Information Commissioner. Avoid sending identity documents or bank details.</p><div class="actions">${external(feedback, 'Contact the studio')}${external('https://ico.org.uk/make-a-complaint/', 'Complain to the ICO')}</div></section><section class="box"><h3>Report a concern</h3><p>Report suspicious adverts with their reference. The studio can remove an advert during investigation. Check that the advertiser has permission to let the home and view it before sending money. LetMallow does not collect rent, deposits or holding payments.</p>${external(feedback, 'Report an advert')}</section></div>`
  );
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
  queueRevision++;
  if (assistant && state.view === 'review') assistant.reset();
  const view = new URLSearchParams(location.search).get('view') || 'home';
  state.view = view;
  const id = ++renderID;
  let html = '';
  if (browseViews.includes(view)) {
    if (!fresh(feed) && !reading) {
      state.adsLoading = true;
      adsRequest = null;
    }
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
  else if (view === 'plans') html = planPage();
  else if (view === 'privacy') html = privacy();
  else if (view === 'advert') html = details(new URLSearchParams(location.search).get('id'));
  else if (view === 'post') html = postPage();
  else if (Object.hasOwn(accountTitles, view)) {
    html =
      heading(accountTitles[view]) +
      (state.session.signedIn ? '<p class="empty" role="status">Loading your account…</p>' : signIn(view));
    if (state.session.signedIn) loadAccount(view, id);
  } else if (id === 1 && main.firstElementChild) html = null;
  else html = landing(letting());
  rentalMap?.destroy();
  rentalMap = undefined;
  main.classList.toggle('browsing', browseViews.includes(view));
  if (stickyToolbar) stickySizes.unobserve(stickyToolbar);
  if (html !== null) main.innerHTML = html;
  stickyToolbar = main.querySelector('.result-toolbar');
  if (stickyToolbar) stickySizes.observe(stickyToolbar);
  reflectSaved();
  reflectNav(view);
  document.title = (main.querySelector('h1')?.textContent || 'Find a home') + ' · LetMallow';

  if (browseViews.includes(view)) {
    main.querySelector('#result-search').elements.area.value = resultFilters(view).area;
    setResultView();
  }
  if ((browseViews.includes(view) || view === 'advert') && !adsRequest) {
    adsRequest = loadAds().then(refreshResults);
  }
  if (!mirror && sessionViews.includes(view) && !sessionRequest) {
    sessionRequest = loadSession().then(() => {
      if (
        sessionViews.includes(state.view) &&
        (state.view !== 'post' || (mode() && draftState[mode()].step === 2))
      )
        render();
      if (!state.session.signedIn || state.view !== 'plans') return;
      api('account')
        .then((out) => {
          state.paidPasses = out.passes || [];
          if (state.view === 'plans') render();
        })
        .catch(() => {});
      const checkout = new URLSearchParams(location.search).get('checkout');
      if (checkout === 'return')
        say('Your test pass will appear in your account once Stripe confirms the test payment.');
      if (checkout === 'cancel') say('You cancelled Stripe test checkout.');
    });
  }
}
function signIn(view) {
  const pending = sessionNotice();
  if (pending) return pending;
  const path = urlFor(view);
  const destination = mirror
    ? canonical + path
    : '/signin-with-chatgpt?return_to=' + encodeURIComponent(path);
  return (
    '<div class="box stack"><h3>' +
    (mirror ? 'Open your LetMallow account' : 'Sign in to your account') +
    '</h3><p>You can browse without an account. Sign in with ChatGPT to post or withdraw an advert, or to send and reply to enquiries.</p><div><a class="btn primary" target="_top" href="' +
    e(destination) +
    '">' +
    (mirror ? 'Continue to LetMallow' : 'Sign in with ChatGPT') +
    '</a></div></div>'
  );
}
function postPage() {
  const type = mode();
  if (!type)
    return (
      heading(
        'Post an advert',
        'Choose the type of advert you’d like to create. Both are free during the alpha.'
      ) + chooseAdvert()
    );
  const path = urlFor('post', { mode: type });
  const intro = hero({
    title: type === 'wanted' ? 'Post a wanted advert' : 'List a property',
    action: { label: 'Post an advert', view: 'post' },
  });
  if (mirror && draftState[type].step === 2)
    return (
      intro +
      advertEditor(type, draftState[type].ad, 2, { signedIn: false, pending: '<p>Preview only</p>' }) +
      `<div class="box stack"><p>Copy your draft before continuing. Submissions use the main LetMallow site. Your draft won’t be sent automatically.</p><div><a class="btn primary" target="_top" href="${canonical}${e(path)}">Continue to LetMallow</a></div></div>`
    );
  const draft = draftState[type];
  const restored = takeDraft(type);
  if (restored) {
    draft.ad = restored;
    draft.step = 2;
  }
  return (
    intro +
    advertEditor(type, draft.ad, draft.step, {
      signedIn: state.session.signedIn,
      signInUrl: '/signin-with-chatgpt?return_to=' + encodeURIComponent(path),
      pending: sessionNotice(),
    })
  );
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
  delete fields.authority;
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
main.addEventListener('click', (event) => {
  if (event.target.closest('[data-resume]') && !rememberDraft(mode(), draftState[mode()].ad)) {
    event.preventDefault();
    modal(
      'Save your draft first',
      '<p>This browser can’t keep your draft while you sign in. Copy your text first or enable session storage.</p>' +
        signIn('account')
    );
  }
});

async function loadAccount(view, id) {
  try {
    const out = await api(view === 'review' ? 'queue' : 'account');
    if (id !== renderID) return;
    if (view === 'review') {
      if (!state.session.reviewer || !Array.isArray(out.ads)) throw Error('Review access unavailable.');
      main.innerHTML =
        heading(
          'Review adverts',
          'Check evidence of authority and material terms before making a decision.'
        ) + reviewPage(out.ads);
      main.querySelectorAll('[data-row]').forEach((row) =>
        row.addEventListener('toggle', () => {
          if (!row.open) {
            row.querySelector('[data-advice]').replaceChildren();
            queueRevision++;
          }
        })
      );
      return;
    }
    const message = (m, canReply) =>
      '<div class="box stack"><h3>' +
      e(m.title) +
      '</h3><p>' +
      e(m.question) +
      '</p><b>' +
      e(m.answer || 'Awaiting a reply') +
      '</b>' +
      (m.contact
        ? canReply
          ? '<small>You shared your email with the person who sent this enquiry.</small>'
          : '<p>Contact the advertiser at <a href="mailto:' +
            e(encodeURIComponent(m.contact)) +
            '">' +
            e(m.contact) +
            '</a>.</p>'
        : '') +
      (canReply
        ? `<button class="btn outline" data-answer="${e(m.id)}" ${m.question === contactQuestions[3] ? 'data-wanted-reply' : ''}>Reply</button>`
        : '') +
      '</div>';
    const messages =
      '<h2 class="results-head">' +
      icon('message') +
      ' Received enquiries</h2><div class="rows">' +
      (out.inbox.map((m) => message(m, true)).join('') || '<p class="empty">No enquiries yet.</p>') +
      '</div><h2 class="results-head">' +
      icon('send') +
      ' Sent enquiries</h2><div class="rows">' +
      (out.sent.map((m) => message(m, false)).join('') ||
        '<p class="empty">You haven’t sent any enquiries yet.</p>') +
      '</div>';
    if (view === 'messages') {
      main.innerHTML = heading('Messages', 'Read and reply to enquiries about adverts.') + messages;
      return;
    }
    main.innerHTML =
      heading('Your account', 'Manage your adverts and see the enquiries you’ve sent and received.') +
      '<div class="actions"><button class="btn primary" data-nav="post">Post an advert</button>' +
      (out.reviewer ? '<button class="btn outline" data-nav="review">Review adverts</button>' : '') +
      '<a class="link-button" target="_top" href="/signout-with-chatgpt?return_to=%2F">' +
      icon('logOut', 16) +
      ' Sign out</a></div><h2 class="results-head">' +
      icon('home') +
      ' Your adverts</h2><div class="rows">' +
      (out.ads
        .map(
          (a) =>
            '<div class="item"><div><small class="badge">' +
            e(advertStates[a.expires <= Date.now() / 1000 ? 'expired' : a.status] || 'Status unavailable') +
            '</small><h3>' +
            e(a.title) +
            '</h3><p>' +
            icon('calendar', 16) +
            ' Expires ' +
            dateMarkup(a.expires) +
            ' · ' +
            e(a.area) +
            '</p></div>' +
            buttons(a.id, 'data-withdraw', 'Withdraw') +
            '</div>'
        )
        .join('') || '<p class="empty">Adverts you submit will appear here.</p>') +
      '</div>' +
      messages +
      (out.passes.length
        ? '<h2 class="results-head">' +
          icon('ticket') +
          ' Stripe test passes</h2>' +
          out.passes
            .map((p) => '<p>' + e(plans[p.product]?.name) + ' · Expires ' + dateMarkup(p.expires) + '</p>')
            .join('')
        : '') +
      '<button class="link-button danger" data-erase>Delete my LetMallow records</button>';
  } catch (err) {
    if (id === renderID)
      main.innerHTML =
        heading(accountTitles[view]) +
        '<div class="empty" role="alert">' +
        e(err.message) +
        ' <button class="link-button" data-refresh>Try again</button></div>';
  }
}
function details(id) {
  if (state.adsLoading)
    return heading('Opening advert') + '<p class="empty" role="status">Loading the advert…</p>';
  if (state.loadError) return heading('We couldn’t load the advert') + adRows([]);
  const a = state.ads.find((x) => x.id === id);
  if (!a)
    return (
      heading('Advert unavailable', 'This advert may have expired or been withdrawn.') +
      '<button class="btn outline" data-nav="community">Browse community adverts</button>'
    );
  const dest = mirror
    ? canonical + urlFor('advert', { id: a.id })
    : '/signin-with-chatgpt?return_to=' + encodeURIComponent(urlFor('advert', { id: a.id }));
  const fromResults = browseViews.includes(history.state?.from);
  return (
    hero({
      title: a.title,
      description: a.area + ' · ' + a.nation,
      action: fromResults
        ? { label: 'Back to results', view: 'return' }
        : { label: 'Community adverts', view: 'community' },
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
     <p class="muted">${icon('shield', 16)} Reviewed by LetMallow</p>
     <div class="actions">${state.session.signedIn ? buttons(a.id, 'data-enquire', 'Send a free enquiry', 'primary') : `<a class="btn primary" target="_top" href="${e(dest)}">Sign in to enquire for free</a>`}
     ${external(feedback, 'Report this advert')}</div>
   </aside>
 </div>`
  );
}
let enabled = agentEnabled,
  assistant,
  loadingAgent,
  queueRevision = 0;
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
async function staffCheck(button) {
  if (mirror || !enabled || !state.session.reviewer || state.view !== 'review') return;
  const revision = ++queueRevision;
  const row = button.closest('[data-row]');
  const target = row?.querySelector('[data-advice]') || main.querySelector('#source-health');
  target.textContent = 'Rechecking access…';
  try {
    const [out, agent, { reviewProjection }, { cards }] = await Promise.all([
      api('queue'),
      assistance(),
      import('./agent/tools.mjs'),
      import('./agent/cards.mjs'),
    ]);
    if (!agent || !enabled || revision !== queueRevision || !target.isConnected || (row && !row.open)) return;
    const context = { surface: 'review', authorised: true };
    if (row) {
      const record = out.ads.find((a) => a.id === row.dataset.row);
      if (!record || record.status !== (row.querySelector('[data-approve]') ? 'pending' : 'live')) {
        render();
        return;
      }
      const result = agent.controller.call(
        'review',
        { selection: 'active-review-row' },
        { ...context, row: reviewProjection(record) }
      );
      target.innerHTML = checklist(result);
    } else target.innerHTML = health(agent.controller.call('sources', {}, context), cards, lastRead);
  } catch {
    if (revision === queueRevision) clearPrivate();
  }
}
function clearPrivate() {
  queueRevision++;
  renderID++;
  assistant?.reset();
  leave();
  panel.replaceChildren();
  state.session = { signedIn: false, reviewer: false, stripe: false };
  sessionRequest = null;
  state.paidPasses = [];
  for (const type of ['offer', 'wanted']) draftState[type] = { ad: {}, step: 0 };
  if (sessionViews.includes(state.view))
    main.innerHTML =
      '<p class="empty">Recheck access to continue. <button class="link-button" data-refresh>Check account</button></p>';
}
function moderateDialog(title, desc, data) {
  if (mirror || !state.session.reviewer || state.view !== 'review') return;
  const id = renderID;
  modal(
    title,
    `<form id="decision" class="form"><p>${e(desc)}</p>
    <label class="check"><input required type="checkbox" name="checked"> I’ve checked this advert and confirm this decision.</label>
    <div class="actions"><button type="button" class="btn outline" data-close>Cancel</button>
    <button type="submit" class="btn primary">Confirm</button></div></form>`
  );
  const form = panel.querySelector('#decision');
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    const submit = form.querySelector('[type=submit]');
    if (submit.disabled || !form.elements.checked.checked) return;
    submit.disabled = true;
    let sent = false;
    try {
      const { ads } = await api('queue');
      if (!form.isConnected || !dialog.open || id !== renderID) return;
      if (
        !ads.some(
          (a) => a.id === data.id && a.status === (data.decision === 'unpublish' ? 'live' : 'pending')
        )
      ) {
        leave();
        render();
        say('Advert changed. Queue refreshed.');
        return;
      }
      sent = true;
      await api('moderate', data);
      feed = null;
      adsRequest = null;
      state.ads = [];
      if (id === renderID) {
        leave();
        render();
        say('Your decision was saved.');
      }
    } catch (err) {
      if (id !== renderID) return;
      if (err.status === 401 || err.status === 403 || !sent) {
        clearPrivate();
        return;
      }
      leave();
      render();
      say(
        err.status === 409
          ? 'Advert changed. Queue refreshed.'
          : 'We couldn’t confirm that change. Check the queue before trying again.'
      );
    }
  };
}
function formAction(title, desc, op, data) {
  if (op === 'moderate') return moderateDialog(title, desc, data);
  const destructive =
    op === 'erase' || op === 'withdraw' || (op === 'moderate' && data.decision !== 'approve');
  modal(
    title,
    '<p>' +
      e(desc) +
      '</p><div class="actions dialog-actions"><button class="btn outline" data-close>Cancel</button><button class="btn ' +
      (destructive ? 'danger' : 'primary') +
      '" id="confirm-action">Confirm</button></div>'
  );
  document.querySelector('#confirm-action').onclick = async (ev) => {
    ev.currentTarget.disabled = true;
    try {
      await api(op, data);
      leave();
      await loadAds();
      go(op === 'moderate' ? 'review' : 'account');
      say('Your change is saved.');
    } catch (err) {
      panel.querySelector('.error').textContent = err.message;
      document.querySelector('#confirm-action').disabled = false;
    }
  };
}
function simulation(key) {
  const s = safePlanState(state.role),
    l = state.role === 'landlord',
    m = limits(state.role, s.plus);
  let msg = '';
  if (key === 'reset') {
    store.write('sim-' + state.role, {});
    render();
    say('Simulation reset.');
    return;
  }
  if (key === 'plus' || key === 'free') {
    s.plus = key === 'plus';
    msg = 'Test plan selected.';
  }
  if (key === 'extra') {
    s.extra = 1;
    msg = 'You can now post one more test advert.';
  }
  if (key === 'wanted') {
    if (s.wanted >= m.wanted) {
      say('You’ve used all the wanted adverts on this test plan.');
      return;
    }
    s.wanted++;
    msg = 'Test wanted advert added for 30 days.';
  }
  if (key === 'use' || key === 'early') {
    if (key === 'early' && !m.early) {
      say('Choose the Renter Plus test plan to try early access.');
      return;
    }
    if (s.used >= (l ? m.ads + s.extra : m.responses)) {
      say('You’ve reached the limit for this test plan. Reset it or try a different plan.');
      return;
    }
    s.used++;
    msg = l ? 'Test advert added.' : 'Test response recorded.';
  }
  store.write('sim-' + state.role, s);
  render();
  say(msg);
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
  if (ev.target.closest('a[href^="/signout"]')) clearPrivate();
  const b = ev.target.closest('button,[data-nav]');
  if (!b) return;
  const d = b.dataset;
  if ('disable' in d) {
    disable();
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
  if ('queue' in d) {
    render();
    return;
  }
  if ('check' in d || 'sources' in d) {
    void staffCheck(b);
    return;
  }
  if ('dismiss' in d) {
    b.closest('[data-advice]').replaceChildren();
    return;
  }
  if ('leaveRow' in d) {
    b.closest('details').open = false;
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
  if ('saveSearch' in d || 'removeSearch' in d) {
    const key = 'saveSearch' in d ? searchKey() : searches[Number(d.removeSearch)];
    const on = searches.includes(key);
    searches = on ? searches.filter((k) => k !== key) : [key, ...searches];
    const persisted = store.write('searches', searches);
    if (state.view === 'saved') render();
    else {
      b.setAttribute('aria-pressed', String(!on));
      b.querySelector('span').textContent = on ? 'Save search' : 'Saved';
    }
    say(
      (on ? 'Search removed.' : 'Search saved.') +
        (persisted ? '' : ' This change lasts until you close the page.')
    );
    return;
  }
  if ('openSearch' in d) {
    const query = searches[Number(d.openSearch)].split('?')[1];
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
  if (d.save) {
    const on = saved.includes(d.save);
    saved = on ? saved.filter((x) => x !== d.save) : [...saved, d.save];
    const persisted = store.write('places', saved);
    if (state.view === 'saved') render();
    else reflectSaved();
    say(
      (on ? 'Area removed.' : 'Area saved.') +
        (persisted ? '' : ' This change lasts until you close the page.')
    );
    return;
  }
  if (d.role) {
    assistant?.reset();
    state.role = d.role;
    render();
    main.querySelector('[data-role][aria-pressed=true]').focus({ preventScroll: true });
    return;
  }
  if (d.sim) {
    simulation(d.sim);
    return;
  }

  if ('refresh' in d) {
    if (browseViews.includes(state.view)) {
      adsRequest = loadAds().then(refreshResults);
      refreshResults();
      return;
    }
    adsRequest = loadAds();
    sessionRequest = loadSession();
    render();
    await Promise.all([adsRequest, sessionRequest]);
    render();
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
    modal(
      answer ? 'Reply to enquiry' : 'Send a free enquiry',
      '<p>The other person will see this message in their LetMallow inbox.</p><form class="form" id="msg-form" data-mode="' +
        (answer ? 'answer' : 'enquire') +
        '" data-id="' +
        e(d.answer || d.enquire) +
        '"><label>Message<select name="message">' +
        opts(
          answer
            ? 'wantedReply' in d
              ? contactReplies.slice(4)
              : contactReplies.slice(0, 4)
            : state.ads.find((a) => a.id === d.enquire)?.kind === 'wanted'
              ? contactQuestions.slice(3)
              : contactQuestions.slice(0, 3)
        ) +
        '</select></label>' +
        (answer
          ? '<label class="check"><input type="checkbox" name="shareContact">Share my sign-in email with the person who sent this enquiry so we can arrange a viewing.</label>'
          : '') +
        '<button class="btn primary">Send message</button></form>'
    );
    return;
  }
  if (d.withdraw) {
    formAction('Withdraw this advert?', 'It will be removed along with its enquiries.', 'withdraw', {
      id: d.withdraw,
    });
    return;
  }
  if (d.approve) {
    formAction(
      'Approve this advert?',
      'Check that the advertiser has permission, the location and fixed rent are correct, and the advert includes the key terms. For homes in Wales, check registration and licensing or an applicable exemption. Approving makes the advert public.',
      'moderate',
      { id: d.approve, decision: 'approve', checked: true }
    );
    return;
  }
  if (d.reject || d.unpublish) {
    formAction(
      'Remove from publication?',
      'People will no longer see this advert in public search.',
      'moderate',
      { id: d.reject || d.unpublish, decision: d.reject ? 'reject' : 'unpublish' }
    );
    return;
  }
  if ('erase' in d) {
    formAction(
      'Delete your LetMallow records?',
      'This will delete your adverts, enquiries and test orders. You can’t undo it.',
      'erase',
      { confirm: true }
    );
    return;
  }
  if (d.pay) {
    if (!state.session.signedIn) {
      modal('Sign in for Stripe test checkout', signIn('plans'));
      return;
    }
    b.disabled = true;
    try {
      state.coupon ??= {};
      const requestId = (state.coupon[d.pay] ??= crypto.randomUUID());
      const data = await api('checkout', { product: d.pay, requestId });
      location.assign(data.url);
    } catch (err) {
      say(err.message);
      b.disabled = false;
    }
    return;
  }
});
document.addEventListener('submit', async (ev) => {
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
      if (/[\w.+-]+@[\w.-]+\.[a-z]{2,}|https?:\/\/|(?:\+44|\b0)\s*\d[\d\s()-]{8,}\d/i.test(ad[name]))
        return problem(name, 'Remove contact details and links from your public advert.');
    }
    if (draft.step === 1 && ad.proof) {
      let u;
      try {
        u = new URL(ad.proof);
      } catch {
        return problem('proof', 'Enter a full web address.');
      }
      if (
        u.protocol !== 'https:' ||
        u.port ||
        u.username ||
        u.password ||
        u.pathname.length < 2 ||
        !/^(www\.)?(spareroom\.co\.uk|openrent\.co\.uk|rightmove\.co\.uk|zoopla\.co\.uk|onthemarket\.com)$/.test(
          u.hostname
        )
      )
        return problem('proof', 'Enter an https advert link from one of the listed websites.');
    }
    if (draft.step < 2) {
      changeStep(draft.step + 1);
      return;
    }
    if (!state.session.signedIn || !f.elements.authority?.checked) return;
  }
  const button = f.querySelector('button[type=submit],button.primary');
  button.disabled = true;
  try {
    if (f.id === 'ad-form') {
      const type = mode();
      f.querySelector('[data-step-back]').disabled = true;
      await api('submit', { ...draftState[type].ad, authority: true });
      draftState[type] = { ad: {}, step: 0 };
      if (f.isConnected) go('account');
      say('Your advert is waiting for review.');
    } else {
      await api(f.dataset.mode, {
        id: f.dataset.id,
        shareContact: !!f.elements.shareContact?.checked,
        [f.dataset.mode === 'answer' ? 'answer' : 'question']: data.message,
      });
      if (f.isConnected) {
        go('messages');
        say('Message sent.');
      }
    }
  } catch (err) {
    if (f.id === 'ad-form') f.querySelector('[data-step-back]').disabled = false;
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
// Prevent a second framework navigation from replacing a restored list with
// the server's empty shell. Leave unrelated browser history alone.
window.addEventListener(
  'popstate',
  (event) => {
    if (!event.state?.letmallow || location.pathname !== '/') return;
    event.stopImmediatePropagation();
    leave();
    dropdown.open = false;
    prefersMap = !!event.state.map;
    render();
    main.focus({ preventScroll: true });
    window.scrollTo(0, event.state.y || 0);
  },
  { capture: true }
);
window.addEventListener('pagehide', clearPrivate);
window.addEventListener('pageshow', (ev) => {
  if (ev.persisted) render();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.view === 'review') clearPrivate();
  if (!document.hidden) {
    if (state.view === 'review' && !sessionRequest) render();
    if (feed) {
      expireRows();
      if (browseViews.includes(state.view)) refreshResults();
    }
  }
});
dialog.addEventListener('click', (ev) => {
  if (ev.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) leave();
  }
});
render();
