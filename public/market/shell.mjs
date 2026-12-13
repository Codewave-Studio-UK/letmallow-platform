import {places, label, date, money} from './domain.mjs';
import {icon} from './icons.mjs';

export {icon} from './icons.mjs';
export const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const logo = '<a class="brand" href="/" aria-label="LetMallow home"><img src="/favicon.svg?v=3" alt="" width="40" height="40">LetMallow</a>';
const alphaBadge = '<span class="alpha">Alpha</span>';
const navigation = [['home','Find a home'],['landlords','Find tenants'],['guide','How it works']];
export function navigationLinks({includeShortcuts = false} = {}) {
  const pages = [
    ['smart','Ask LetMallow'], ['account','Sample accounts'], ['post','Post an advert'],
    ['areas','All areas'], ['community','Demo adverts'], ['wanted','Wanted adverts'],
    ['review','Simulated administrator'], ['privacy','Privacy and safety'],
  ];
  if (includeShortcuts) pages.unshift(...navigation, ['saved', 'Saved'], ['messages', 'Messages']);
  return `<nav class="panel-menu" aria-label="Pages">
    ${pages.map(([view,title])=>`<button type="button" data-nav="${view}">${title}</button>`).join('')}
  </nav>`;
}

export function placePhoto(place, sizes, alt=place.alt) {
  const source='/market/places/'+place.image;
  return `<img src="${e(source)}" srcset="${e(source.replace('.webp','-480.webp'))} 480w, ${e(source)} 800w" sizes="${sizes}" alt="${e(alt)}" width="800" height="600" loading="lazy" decoding="async">`;
}
export function card(p, letting=false) {
  return `<article class="place-card">
    <button class="place-image" data-place="${p.id}" ${letting?'data-wanted':''} aria-label="Find ${letting?'tenants':'rentals'} in ${e(label(p))}">
      ${placePhoto(p,'(min-width: 1400px) 310px, (min-width: 1024px) 23vw, (min-width: 640px) 44vw, 82vw')}
      <span class="place-caption"><strong>${e(label(p))}</strong><small>${icon('pin',15)} ${p.nation}</small></span>
    </button>
    <button class="save-place" data-save="${p.id}" aria-label="Save ${e(label(p))}" aria-pressed="false">${icon('heart',20)}</button>
  </article>`;
}
export function locationField(id) {
  return `<label class="search-field location">${icon('pin',22)}<span><b>Location</b><input name="area" maxlength="80" placeholder="Town, city or postcode" list="${id}-towns" autocomplete="off"></span></label><datalist id="${id}-towns">${places.map(p=>`<option value="${e(label(p))}">`).join('')}<option value="Isles of Scilly"><option value="Swansea"><option value="Caerdydd"><option value="Ynys Môn"></datalist>`;
}
export function searchForm({id='search-form',inDialog=false,letting=false}={}) {
  const budgets=[400,500,600,650,700,750,800,850,900,950,1000,1100,1200,1250,1300,1400,1500,1750,2000,2500,3000,3500,4000,5000];
  const type = letting ? '<input type="hidden" name="kind" value="wanted">' :
    `<label class="search-field">${icon('home',22)}<span><b>Property type</b><select name="kind"><option value="any">${id==='community-filters'?'All adverts':'Any type'}</option><option value="room">Rooms</option><option value="flat">Flats</option><option value="house">Houses</option>${id==='community-filters'?'<option value="wanted">Wanted adverts</option>':''}</select></span>${icon('down',16)}</label>`;
  const price = letting?'Min. budget':'Max rent';
  return `<form class="${inDialog?'form filters-form':'search-form'}${letting?' tenant-search':''}" id="${id}" role="search" method="dialog">
    ${locationField(id)}${type}
    <label class="search-field">${icon('wallet',22)}<span><b>${price}<span class="per-month"> (pcm)</span></b>
      <select name="${letting?'min':'max'}"><option value="">Any budget</option>${budgets.map(n=>`<option value="${n}">${money(n)}</option>`).join('')}</select>
    </span>${icon('down',16)}</label>
    ${inDialog?`<label>Bills<select name="bills"><option value="any">Any bills</option><option>Included</option><option>Excluded</option><option>Part included</option><option>To confirm</option></select></label>
    <label>Country<select name="nation"><option value="">Either</option><option>England</option><option>Wales</option></select></label>`:''}
    <button type="submit" class="btn primary">${inDialog?'Apply filters':icon('search',21)+' Search'}</button>
    ${inDialog?'<button type="reset" class="link-button">Clear filters</button>':''}
  </form>`;
}
export function dateMarkup(seconds) {
  return `<time datetime="${new Date(seconds*1000).toISOString()}">${date(seconds)}</time>`;
}
export function hero({title,description,image,action}) {
  return `<section class="page-intro${image?' has-photo':''}">
    <div>${action?`<button class="breadcrumb" data-nav="${e(action.view)}">${icon('prev',16)} ${e(action.label)}</button>`:''}
      <h1>${e(title)}</h1>${description?`<p>${e(description)}</p>`:''}
    </div>
    ${image?`<img alt="" src="${e(image.src)}" width="${image.width}" height="${image.height}" style="object-position:${e(image.position)}">`:''}
  </section>`;
}

export function landing(letting=false) {
  const featured = ['london','bristol','manchester','cardiff','anglesey','isle-of-wight'];
  const photo=letting?'garden-double':'daylight-lounge';
  return `<section class="hero--landing" aria-labelledby="home-headline">
    <picture>
      <img class="hero-image" width="1280" height="853" alt="" src="/market/photos/${photo}.webp"
        srcset="/market/photos/${photo}-640.webp 640w, /market/photos/${photo}.webp 1280w"
        sizes="(max-width: 400px) 390px, (max-width: 700px) 100vw, (max-width: 1023px) 625px, (min-width: 2100px) 1280px, 61vw" fetchpriority="high">
    </picture>
    <div class="hero-copy">
      <h1 id="home-headline">Find your next <em>${letting?'tenant.':'home.'}</em></h1>
      <p>${letting?'Search wanted adverts by area and monthly budget.':'Rooms, flats and houses to rent across England and Wales.'}</p>
    </div>
    ${searchForm({letting})}
    ${letting?`<button class="hero-shortcut" data-nav="post" data-mode="offer">${icon('plus',19)} List a property</button>`:
      `<button class="hero-shortcut" data-nav="smart" aria-haspopup="dialog">${icon('spark',19)} Ask LetMallow</button>`}
  </section>
  <section class="explore" aria-labelledby="explore-title">
    <div class="section-head">
      <h2 id="explore-title">${letting?'Find tenants by area':'Explore by area'}</h2>
      <div class="area-controls">
        <button class="link-button" data-nav="areas"${letting?' data-mode="wanted"':''}>View all areas</button>
        <button class="circle" data-scroll="-1" aria-label="Previous areas" aria-controls="area-strip">${icon('prev')}</button>
        <button class="circle" data-scroll="1" aria-label="Next areas" aria-controls="area-strip">${icon('next')}</button>
      </div>
    </div>
    <div class="area-strip" id="area-strip">${featured.map(id=>card(places.find(p=>p.id===id),letting)).join('')}</div>
  </section>
  <section class="prompts" aria-label="Post an advert">
    ${(letting?['offer','wanted']:['wanted','offer']).map(route=>route==='wanted'?`
    <article><img src="/market/photos/olive-lounge-640.webp" width="640" height="427" alt="" loading="lazy">
      <div><h2>Looking for a home?</h2><p>Try a wanted advert with a fictional budget and location.</p><button class="btn outline" data-nav="post" data-mode="wanted">Post a wanted advert</button></div>
    </article>`:`
    <article><img src="/market/photos/${letting?'daylight-lounge':'garden-double'}-640.webp" width="640" height="426" alt="" loading="lazy">
      <div><h2>Got a place to let?</h2><p>Preview a property advert and try replying to sample enquiries.</p><button class="btn outline" data-nav="post" data-mode="offer">List a property</button></div>
    </article>`).join('')}
  </section>`;
}

export function shell({showLanding=true,letting=false}={}) {
  return `<a class="skip" href="#content">Skip to content</a>
  <header class="site-header">
    <nav class="nav-wrap" aria-label="Main navigation">
      <div class="nav-identity">${logo}${alphaBadge}</div>
      <div class="nav-links">${navigation.map(([view,title])=>`<button class="nav-link" data-nav="${view}">${title}</button>`).join('')}</div>
      <div class="nav-actions">
        <button class="nav-action saved" data-nav="saved" aria-label="Saved homes, areas and searches" title="Saved">${icon('heart',23)}</button>
        <button class="nav-action messages" data-nav="messages" aria-label="Messages" title="Messages">${icon('message',22)}</button>
        <button class="btn primary post-action" data-nav="post">${icon('plus',19)} <span>Post <span class="long-label">an advert</span><span class="short-label">ad</span></span></button>
        <button class="nav-action nav-desktop-menu" data-nav="menu" aria-label="Open account menu" aria-haspopup="dialog" aria-controls="panel">
          <span>${icon('user',21)}</span>${icon('down',16)}
        </button>
        <details class="nav-dropdown">
          <summary class="nav-action" aria-label="Navigation menu">${icon('menu',24)}</summary>
          <div class="nav-dropdown-panel">${navigationLinks({includeShortcuts:true})}</div>
        </details>
      </div>
    </nav>
  </header>
  <div class="demo-strip">
    <div><p><strong>Interactive demo</strong> · Fictional homes and profiles. Photos are examples. <span id="storage-note">Changes stay in this tab.</span></p>
      <button class="link-button" data-reset-demo>Reset demo</button>
    </div>
  </div>
  <main id="content" tabindex="-1">${showLanding?landing(letting):''}</main>
  <footer><div><div class="foot-brand">${logo}<span>A Codewave Studio alpha</span></div>
    <div class="foot-links">
      <button class="link-button" data-nav="community">Demo adverts</button>
      <button class="link-button" data-nav="account">Sample accounts</button>
      <button class="link-button" data-nav="review">Simulated administrator</button>
      <button class="link-button" data-nav="privacy">Privacy and safety</button>
      <button class="link-button" data-nav="smart">Ask LetMallow</button>
    </div></div>
  </footer>
  <dialog id="panel" aria-labelledby="dialog-title"><button class="circle close" aria-label="Close dialog" data-close>${icon('close',22)}</button><div id="panel-body"></div></dialog>
  <div id="notice" role="status" aria-live="polite"></div>`;
}
