import { e, dateMarkup } from './shell.mjs';
import { advertStates, billsText, money, feedback } from './domain.mjs';
import { backup } from './assistance.mjs';

const questions = {
  PRICE: 'Rent · Is there one fixed rent consistent with the text, without bidding?',
  TERMS: 'Terms · Check bills, fees and the type of tenancy or licence.',
  EXCLUSION: 'Wording · Is an exclusion being quoted or imposed? Check fair access.',
  CONTACT: 'Private detail masked · Check for contact details or a payment request.',
  CONTEXT: 'Country or expiry · Recheck the advert and jurisdiction.',
};
function item(a) {
  const id = e(a.id),
    pending = a.status === 'pending';
  return `<details class="box review-row" name="review-rows" data-row="${id}">
    <summary>${e(a.title)} · ${e(advertStates[a.status])} · ${dateMarkup(a.created)}</summary>
    <div class="stack">
      <p>${e(a.area)} · ${e(a.nation)} · ${money(a.rent)} pcm · ${e(billsText[a.bills])}</p>
      <p class="adtext">${e(a.body)}</p>
      <small>Reference ${id} · Expires ${dateMarkup(a.expires)}</small>
      ${a.proof ? `<a class="link-button" href="${e(a.proof)}" target="_blank" rel="noopener noreferrer">Open private evidence</a>` : '<p>Check authority separately.</p>'}
      <button class="btn outline" data-check="${id}">Check advert</button>
      <div role="status" data-advice></div>
      <div class="actions">${
        pending
          ? `<button class="btn primary" data-approve="${id}">Review for approval</button>
        <button class="btn outline" data-reject="${id}">Reject</button>`
          : `<button class="btn outline" data-unpublish="${id}">Unpublish</button>`
      }
        <button class="link-button" data-leave-row>${pending ? 'Leave pending' : 'Close'}</button></div>
    </div></details>`;
}
export function reviewPage(ads) {
  return `<div class="rows" id="staff-panel"><p>Up to 150 adverts in server order. ${ads.length === 150 ? 'Others may be waiting.' : ''}</p>
    <div class="actions"><button class="btn outline" data-queue>Refresh queue</button>
    <button class="btn outline" data-sources>Sources and health</button><button class="link-button" data-disable>Disable assistance</button></div>
    <div data-advice role="status" id="source-health"></div>
    ${ads.map(item).join('') || '<p>No adverts to review.</p>'}
    <p>Report a concern using <a href="${feedback}" rel="noreferrer" target="_blank">Tally</a> or <a href="${backup}">email support</a>. Include the reference yourself.</p></div>`;
}
export function checklist(result) {
  if (result.status !== 'ok') return 'Assistance unavailable. Review manually.';
  const wales = result.facts[0].value === 'wales-review';
  const flags = result.facts.filter((f) => f.field === 'issueCode');
  return `<div class="agent-column"><h3>Reviewer checks</h3>
    <p>Verify permission, fixed price, bills, deposit, particulars, licensing, evidence and exemptions. ${wales ? 'Check Welsh occupation contracts and Rent Smart Wales registration and licensing.' : 'Check the English tenancy rules that apply.'}</p>
    ${flags.map((f) => `<p>${questions[f.value]}</p>`).join('') || '<p>No automated flags. A full manual check is still required.</p>'}
    <button class="link-button" data-dismiss>Dismiss checks</button></div>`;
}
export function health(result, registry, last) {
  if (result.status !== 'ok') return 'Source check unavailable.';
  const day = (ms) => new Date(ms).toLocaleDateString('en-GB', { timeZone: 'UTC' });
  return `<section class="agent-column"><h3>Ask LetMallow · 1.0.0-alpha.1</h3>
    <p>Last public feed · ${last ? new Date(last).toLocaleString('en-GB', { timeZone: 'Europe/London' }) : 'No successful read in this tab'}</p>
    <p>All areas use official lookups only. No local rent estimates.</p>
    ${registry.map((c) => `<p>${e(c.topic || c.label)} v${c.version} · ${e(result.facts.find((f) => f.sourceId === 'card:' + c.id && f.field === 'sourceState').value)} · due ${day(c.due)} · expires ${day(c.expires)}</p>`).join('')}
    <button class="link-button" data-dismiss>Dismiss checks</button></section>`;
}
