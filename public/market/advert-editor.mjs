import {e,icon} from './shell.mjs';
import {money,billsText} from './domain.mjs';

const homeTypes = {room:'Room',flat:'Flat',house:'House',wanted:'Home wanted'};
const choices = (items,current) => Object.entries(items).map(([value,text])=>
  `<option value="${e(value)}"${value===current?' selected':''}>${e(text)}</option>`).join('');

export function chooseAdvert() {
  return `<div class="post-choices">
    ${[['offer','garden-double','I have a place to let','Advertise a room, flat or house and receive enquiries from renters.','List a property'],
       ['wanted','olive-lounge','I’m looking for a home','Tell landlords what you need, where you want to live and your budget.','Post a wanted advert']]
      .map(([mode,image,title,copy,action])=>`<article class="box">
        <img src="/market/photos/${image}.webp" width="1280" height="853" alt="">
        <div><h2>${title}</h2><p>${copy}</p><button class="btn primary" data-nav="post" data-mode="${mode}">${action}</button></div>
      </article>`).join('')}
  </div>
  <p class="post-note">${icon('shield')} We review every advert before it goes live. You’ll need to sign in to submit yours.</p>`;
}

export function previewAdvert(ad) {
  return `<article class="preview-ad stack">
    <span class="eyebrow">${e(homeTypes[ad.kind])} · ${e(ad.area)}, ${e(ad.nation)}</span>
    <h3>${e(ad.title)}</h3>
    <p class="ad-price">${ad.kind==='wanted'?'Budget of ':''}<strong>${money(ad.rent)}</strong> a month · ${e(billsText[ad.bills])}</p>
    <p class="adtext">${e(ad.body)}</p>
  </article>`;
}

export function advertEditor(mode,ad,step,{signedIn,signInUrl,pending}) {
  const wanted=mode==='wanted';
  const steps=['Details','Description','Preview'];
  const price=wanted?'Maximum monthly budget':'Monthly rent';
  const details=`
    <h2>${wanted?'Where would you like to live?':'Tell us about the property'}</h2>
    ${wanted?'<input type="hidden" name="kind" value="wanted">':`<label>Property type<select name="kind">${choices({room:'Room',flat:'Flat',house:'House'},ad.kind)}</select></label>`}
    <div class="split">
      <label>Country<select name="nation">${choices({England:'England',Wales:'Wales'},ad.nation)}</select></label>
      <label>Town, neighbourhood or island<input required name="area" minlength="2" maxlength="80" value="${e(ad.area)}" placeholder="e.g. Clifton, Bristol"></label>
    </div>
    <div class="split">
      <label>${price} (£)<input type="number" min="1" max="100000" required name="rent" inputmode="numeric" value="${e(ad.rent)}" placeholder="e.g. 900"></label>
      <label>Bills<select name="bills">${choices(billsText,ad.bills||'To confirm')}</select></label>
    </div>
    <p class="muted">Give the general area. Leave out your full address and contact details.</p>`;
  const description=`
    <h2>${wanted?'Describe your ideal home':'What should renters know?'}</h2>
    <label>Advert title<input required name="title" minlength="5" maxlength="90" placeholder="${wanted?'e.g. Looking for a flat in Cardiff':'e.g. Double room in central Cardiff'}" value="${e(ad.title)}"></label>
    <label>Description<textarea required name="body" minlength="25" maxlength="1200" rows="6" placeholder="${wanted?'Include your preferred move-in date, length of stay and what you need.':'Include the move-in date, deposit, furnishings and which bills are included.'}">${e(ad.body)}</textarea></label>
    <div class="description-tools"><button class="link-button" type="button" data-draft>${icon('spark',18)} Draft a description</button><small id="char-count">${ad.body?.length||0} / 1,200</small></div>
    <p class="muted">Use at least 25 characters. Leave out email addresses, phone numbers and links.</p>
    ${wanted?'':`<label>Existing advert link (optional)<input type="url" name="proof" value="${e(ad.proof)}" maxlength="690" placeholder="https://">
    <span class="muted">Only reviewers see this link. You can use SpareRoom, OpenRent, Rightmove, Zoopla or OnTheMarket.</span></label>`}`;
  const preview=step===2?`
    <h2>Check your advert</h2>
    <p>This is what people will see once we approve it.</p>
    ${previewAdvert(ad)}
    ${ad.proof?'<p class="muted">Your supporting link is only visible to reviewers.</p>':''}
    ${signedIn?`<label class="check"><input required type="checkbox" name="authority"><span>I agree to publication and confirm the information is accurate. ${wanted?'I’m looking for this home.':'I own this property or have permission to advertise it.'}</span></label>`:
      pending||'<p>Sign in with ChatGPT to continue. We’ll keep this draft in this tab while you sign in. You can check it again before submitting.</p>'}`:'';
  return `<div class="editor-layout">
    <div>
      <ol class="steps" aria-label="Advert progress">${steps.map((label,i)=>`<li ${i===step?'aria-current="step"':''} class="${i<=step?'reached':''}">${i<step?icon('check',17):''} ${label}</li>`).join('')}</ol>
      <form class="form box entry" id="ad-form">
        ${[details,description,preview][step]}
        <p class="error" role="alert"></p>
        <div class="step-actions">
          <button class="btn outline" type="button" data-step-back>Back</button>
          ${step<2?`<button class="btn primary" type="submit">${step===0?'Continue':'Preview advert'}</button>`:
          signedIn?'<button class="btn primary" type="submit">Submit for review</button>':
          pending?'':`<a class="btn primary" data-resume href="${e(signInUrl)}" target="_top">Sign in to continue</a>`}
        </div>
      </form>
    </div>
    <aside class="editor-help stack">
      <h3>${icon('shield')} Before you submit</h3>
      <p>You can have one free property advert and one free wanted advert at a time.</p>
      <p>We’ll review the details first. Your advert expires 30 days after submission.</p>
      ${wanted?'':'<p>We may ask for proof that you can let the property. In Wales, we also check registration and licensing or any relevant exemption.</p>'}
      <button class="link-button" data-nav="privacy">Privacy and safety</button>
    </aside>
  </div>`;
}

export function draftText(ad) {
  const title=ad.title.trim().replace(/[.!?]+$/, '');
  const price=money(ad.rent)+' a month';
  return `${title}. ${ad.kind==='wanted'?'I’m looking for a home in '+ad.area.trim()+'. My budget is '+price:'The '+homeTypes[ad.kind].toLowerCase()+' is in '+ad.area.trim()+'. Rent is '+price}. ${billsText[ad.bills]||'Bills to confirm'}.`;
}

// Keep a draft in memory. Persist it for one short sign-in round trip only.
const key=mode=>'lm-resume-'+mode;
export function rememberDraft(mode,ad) {
  try { sessionStorage.setItem(key(mode),JSON.stringify({ad,until:Date.now()+1800000})); return true; }
  catch { return false; }
}
export function takeDraft(mode) {
  try {
    const raw=sessionStorage.getItem(key(mode));
    sessionStorage.removeItem(key(mode));
    const data=JSON.parse(raw);
    if(data?.until>Date.now() && Object.hasOwn(homeTypes,data.ad.kind) && (data.ad.kind==='wanted')===(mode==='wanted')) return data.ad;
  } catch { /* Storage may be disabled. */ }
}
