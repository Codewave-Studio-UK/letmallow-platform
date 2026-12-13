import { e, dateMarkup, hero, icon } from './shell.mjs';
import { advertStates, billsText, money } from './domain.mjs';

const questions = {
  PRICE: 'Price · Does the amount match the description? Check for bidding.',
  TERMS: 'Terms · Check bills, fees and the type of tenancy or licence.',
  EXCLUSION: 'Wording · Is an exclusion being quoted or imposed? Check fair access.',
  CONTACT: 'Contact · Check for contact details or a payment request.',
  CONTEXT: 'Country or expiry · Recheck the advert and jurisdiction.',
};
const decisions = {
  approve: ['Approve', 'Publish this advert in demo search and allow simulated enquiries.'],
  reject: ['Reject', 'Keep this advert out of demo search and mark it as rejected.'],
  unpublish: ['Unpublish', 'Remove this advert from demo search, saved homes and sample enquiries.'],
};
const outcomes = {
  live: 'Approved. This advert is published in the demo.',
  rejected: 'Rejected. This advert stays out of demo search.',
  unpublished: 'Unpublished. This advert is no longer in demo search.',
  stale: 'This advert changed or expired. No decision was applied. Check the refreshed queue.',
};
const pageSize = 10;

export function reviewPage() {
  return hero({
    title: 'Simulated administrator',
    description: 'Review fictional adverts from both sample accounts. You decide what appears in this tab. Nothing goes public.',
    action: { label: 'Sample accounts', view: 'account' },
  }) + `<section id="staff-panel" aria-label="Advert review">
    <div class="review-tools">
      <div class="actions" role="group" aria-label="Advert status">
        <button class="btn outline" data-queue="pending">Pending <span></span></button>
        <button class="btn outline" data-queue="live">Published <span></span></button>
      </div>
      <form class="form" id="review-lookup" role="search" method="dialog">
        <label>Find by reference<input name="reference" maxlength="64" autocomplete="off" spellcheck="false" placeholder="e.g. garden" required></label>
        <button class="btn primary" type="submit">Find</button>
      </form>
    </div>
    <div id="review-result" role="status" tabindex="-1"></div>
    <div id="review-list"></div>
    <div class="actions review-options">
      <button class="link-button" data-nav="post">Post an advert</button>
      <button class="link-button" data-sources>Sources and checks</button>
      <button class="link-button" data-disable>Disable assistance</button>
      <small class="manual-note" tabindex="-1">Assistance is off. Review adverts manually.</small>
    </div>
    <div data-advice role="status" id="source-health"></div>
  </section>`;
}

function item(ad, open) {
  const pending = ad.status === 'pending';
  return `<details class="box review-row" name="review-rows" data-row="${e(ad.id)}" ${open ? 'open' : ''}>
    <summary><span><span class="badge">${advertStates[ad.status]}</span>
      <strong>${e(ad.title)}</strong>
      <small>${e(ad.area)} · ${ad.kind === 'wanted' ? 'Budget ' : ''}${money(ad.rent)} a month</small>
      <small>Reference ${e(ad.id)}</small></span>${icon('down', 20)}</summary>
    <div class="stack">
      <p><strong>${ad.kind === 'wanted' ? 'Home wanted' : 'Property to let · ' + e(ad.kind)}</strong> · ${e(ad.nation)} · ${e(billsText[ad.bills])}</p>
      <p class="adtext">${e(ad.body)}</p>
      <small>Submitted ${dateMarkup(ad.created)} · Expires ${dateMarkup(ad.expires)}</small>
      <div class="actions"><button class="btn outline" data-check>Check advert</button>
        <span class="muted">Check the price, terms and wording yourself before deciding.</span></div>
      <div role="status" data-advice></div>
      <div class="actions">${pending
        ? '<button class="btn primary" data-decision="approve">Approve</button><button class="btn outline" data-decision="reject">Reject</button>'
        : '<button class="btn outline" data-decision="unpublish">Unpublish</button>'}
        <button class="link-button" data-leave-row>${pending ? 'Leave pending' : 'Close advert'}</button>
      </div>
    </div></details>`;
}

function checklist(result) {
  if (result.status !== 'ok') return 'Assistance unavailable. Review manually.';
  const wales = result.facts[0].value === 'wales-review';
  const flags = result.facts.filter((f) => f.field === 'issueCode');
  return `<div class="agent-column"><h3>Suggested checks</h3>
    <p>This local check cannot verify permission, licensing or evidence. ${wales ? 'Check Welsh occupation contracts and Rent Smart Wales registration and licensing.' : 'Check the English tenancy rules that apply.'}</p>
    ${flags.map((f) => `<p>${questions[f.value]}</p>`).join('') || '<p>No automated flags. A full manual check is still required.</p>'}
    <button class="link-button" data-dismiss>Dismiss checks</button></div>`;
}

function health({ result, registry }) {
  if (result.status !== 'ok') return 'Source check unavailable.';
  const version = document.querySelector('meta[name="letmallow-version"]').content;
  const day = (ms) => new Date(ms).toLocaleDateString('en-GB', { timeZone: 'UTC' });
  return `<section class="agent-column"><h3>Ask LetMallow · ${e(version)}</h3>
    <p>Local checks only. Area information uses official lookups. No rent estimates.</p>
    ${registry.map((c) => `<p>${e(c.topic || c.label)} v${c.version} · ${e(result.facts.find((f) => f.sourceId === 'card:' + c.id && f.field === 'sourceState').value)} · due ${day(c.due)} · expires ${day(c.expires)}</p>`).join('')}
    <button class="link-button" data-dismiss>Dismiss checks</button></section>`;
}

export function mountReview(root, { demo, assistance, modal, panel, leave, changed, showSearch }) {
  const session = demo.session;
  const lookup = root.querySelector('#review-lookup');
  const result = root.querySelector('#review-result');
  const list = root.querySelector('#review-list');
  let status = 'pending', page = 0, visible = [];

  function draw(reference = '') {
    const queue = demo.reviewQueue();
    const selected = reference && queue.find((ad) => ad.id === reference);
    if (selected) status = selected.status;
    for (const button of root.querySelectorAll('[data-queue]')) {
      const key = button.dataset.queue;
      button.setAttribute('aria-pressed', String(key === status && !reference));
      button.querySelector('span').textContent = queue.filter((ad) => ad.status === key).length;
    }
    const rows = queue.filter((ad) => ad.status === status);
    page = Math.max(0, Math.min(page, Math.ceil(rows.length / pageSize) - 1));
    const start = page * pageSize;
    visible = reference ? (selected ? [selected] : []) : rows.slice(start, start + pageSize);
    result.replaceChildren();
    const title = reference ? 'Reference lookup' : status === 'pending' ? 'Pending review' : 'Published adverts';
    const range = !reference && rows.length > pageSize
      ? ` <small class="muted">${start + 1}–${start + visible.length} of ${rows.length}</small>` : '';
    const empty = reference ? 'No pending or published advert matches that reference. Check the full reference in Sample accounts.'
      : status === 'pending' ? 'No adverts are waiting. Submit a fictional advert to try a review.' : 'No published adverts.';
    list.innerHTML = `<h2 tabindex="-1">${title}${range}</h2>
      <div class="rows">${visible.map((ad) => item(ad, Boolean(reference))).join('') || `<p class="empty">${empty}</p>`}</div>
      <div class="actions">
        ${reference ? '<button class="btn outline" data-clear>Clear lookup</button>' : `
        ${page ? '<button class="btn outline" data-page="-1">Previous page</button>' : ''}
        ${start + pageSize < rows.length ? '<button class="btn outline" data-page="1">Next page</button>' : ''}`}
      </div>`;
  }

  function finish(outcome, ad) {
    lookup.reset();
    draw();
    result.textContent = outcomes[outcome];
    if (outcome === 'live' && demo.feed().ads.some((row) => row.id === ad.id)) {
      const link = document.createElement('button');
      link.className = 'link-button';
      link.textContent = 'View in search';
      link.onclick = () => showSearch(ad);
      result.append(link);
    } else if (outcome === 'live') {
      result.append(' Search shows only the latest 500 adverts.');
    }
    result.focus();
  }

  function confirmDecision(ad, action) {
    const [label, effect] = decisions[action];
    modal(label + ' this demo advert?', `
      <form method="dialog" class="form" id="review-decision">
        <strong>${e(ad.title)}</strong><small>Reference ${e(ad.id)} · ${advertStates[ad.status]}</small>
        <p>${effect} Only this tab changes.</p>
        <label class="check"><input type="checkbox" name="confirmed" required>I’ve reviewed this fictional advert and confirm my decision.</label>
        <div class="actions"><button type="button" class="btn outline" data-close>Cancel</button>
          <button type="submit" class="btn ${action === 'approve' ? 'primary' : 'danger'}">Confirm ${action}</button></div>
      </form>`);
    const form = panel.querySelector('#review-decision');
    form.onsubmit = (event) => {
      event.preventDefault();
      if (!root.isConnected || !form.closest('dialog[open]') || !form.elements.confirmed.checked) return;
      const outcome = demo.decide({ session, id: ad.id, status: ad.status, action, confirmed: true });
      leave();
      changed(ad.id);
      finish(outcome, ad);
    };
  }

  lookup.onsubmit = (event) => {
    event.preventDefault();
    const reference = lookup.elements.reference.value.trim();
    page = 0;
    draw(reference);
    list.querySelector('h2').focus();
  };
  root.onclick = async (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const d = button.dataset;
    const row = button.closest('[data-row]');
    const ad = visible.find((entry) => entry.id === row?.dataset.row);
    if (d.queue || d.page || 'clear' in d) {
      lookup.reset();
      if (d.queue) status = d.queue;
      page = d.page ? page + Number(d.page) : 0;
      draw();
      if (!d.queue) list.querySelector('h2').focus();
    } else if ('leaveRow' in d) {
      row.open = false;
      row.querySelector('summary').focus();
    } else if ('dismiss' in d) {
      button.closest('[data-advice]').replaceChildren();
      (row || root).querySelector(row ? '[data-check]' : '[data-sources]').focus();
    } else if ('check' in d || 'sources' in d) {
      const agent = await assistance();
      if (!agent || !button.isConnected || (row && !row.open)) return;
      if (row) {
        const current = demo.reviewQueue().find((entry) => entry.id === ad.id);
        if (current?.status !== ad.status) return finish('stale', ad);
        row.querySelector('[data-advice]').innerHTML = checklist(agent.checkAdvert(current));
      } else {
        root.querySelector('#source-health').innerHTML = health(agent.checkSources());
      }
    } else if (d.decision && ad) confirmDecision(ad, d.decision);
  };
  draw();
}
