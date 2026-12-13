import {e,icon} from './shell.mjs';
import {money,billsText} from './domain.mjs';

const homeTypes = {room:'Room',flat:'Flat',house:'House',wanted:'Home wanted'};
const choices = (items,current) => Object.entries(items).map(([value,text])=>
  `<option value="${e(value)}"${value===current?' selected':''}>${e(text)}</option>`).join('');

export function chooseAdvert() {
  return `<div class="post-choices">
    ${[['offer','garden-double','I have a place to let','Try a sample listing for a room, flat or house.','List a property'],
       ['wanted','olive-lounge','I’m looking for a home','Describe a fictional search, including the area and budget.','Post a wanted advert']]
      .map(([mode,image,title,copy,action])=>`<article class="box">
        <img src="/market/photos/${image}.webp" width="1280" height="853" alt="">
        <div><h2>${title}</h2><p>${copy}</p><button class="btn primary" data-nav="post" data-mode="${mode}">${action}</button></div>
      </article>`).join('')}
  </div>
  <p class="post-note">${icon('shield')} Use fictional details. Adverts stay in this tab for simulated review.</p>`;
}

export function previewAdvert(ad) {
  return `<article class="preview-ad stack">
    <span class="eyebrow">${e(homeTypes[ad.kind])} · ${e(ad.area)}, ${e(ad.nation)}</span>
    <h3>${e(ad.title)}</h3>
    <p class="ad-price">${ad.kind==='wanted'?'Budget of ':''}<strong>${money(ad.rent)}</strong> a month · ${e(billsText[ad.bills])}</p>
    <p class="adtext">${e(ad.body)}</p>
  </article>`;
}

export function advertEditor(mode,ad,step) {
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
    <p class="muted">Use a town, neighbourhood or island in England or Wales. Leave out addresses and contact details.</p>`;
  const description=`
    <h2>${wanted?'Describe your ideal home':'What should renters know?'}</h2>
    <label>Advert title<input required name="title" minlength="5" maxlength="90" placeholder="${wanted?'e.g. Looking for a flat in Cardiff':'e.g. Double room in central Cardiff'}" value="${e(ad.title)}"></label>
    <label>Description<textarea required name="body" minlength="25" maxlength="1200" rows="6" placeholder="${wanted?'Include your preferred move-in date, length of stay and what you need.':'Include the move-in date, deposit, furnishings and which bills are included.'}">${e(ad.body)}</textarea></label>
    <div class="description-tools"><button class="link-button" type="button" data-draft>${icon('spark',18)} Draft a description</button><small id="char-count">${ad.body?.length||0} / 1,200</small></div>
    <p class="muted">Use at least 25 characters. Leave out email addresses, phone numbers and links.</p>
    `;
  const preview=step===2?`
    <h2>Check your advert</h2>
    <p>Preview only. Submitting adds this advert to the demo queue in this tab.</p>
    ${previewAdvert(ad)}
    <label class="check"><input required type="checkbox" name="fictional"><span>I’ve used fictional details only.</span></label>`:'';
  return `<div class="editor-layout">
    <div>
      <ol class="steps" aria-label="Advert progress">${steps.map((label,i)=>`<li ${i===step?'aria-current="step"':''} class="${i<=step?'reached':''}">${i<step?icon('check',17):''} ${label}</li>`).join('')}</ol>
      <form class="form box entry" id="ad-form" method="dialog" autocomplete="off">
        ${[details,description,preview][step]}
        <p class="error" role="alert"></p>
        <div class="step-actions">
          <button class="btn outline" type="button" data-step-back>Back</button>
          ${step<2?`<button class="btn primary" type="submit">${step===0?'Continue':'Preview advert'}</button>`:
          '<button class="btn primary" type="submit">Submit for demo review</button>'}
        </div>
      </form>
    </div>
    <aside class="editor-help stack">
      <h3>${icon('shield')} Before you submit</h3>
      <p>Use a general area and fictional description. Leave out personal information and links.</p>
      <p>Unsubmitted drafts disappear on reload. Submitted adverts stay in this tab for up to 30 days or until you reset the demo.</p>
      <button class="link-button" data-nav="privacy">Privacy and safety</button>
    </aside>
  </div>`;
}
