import { e } from './shell.mjs';

// The host shows original text. Only the five structured fields cross into
// the agent. Accepting one suggestion never accepts the other by implication.
export function reviewDraft({ form, ad, mode, modal, panel, leave, controller }) {
  const { kind, nation, area, bills, rent } = ad;
  const values = { kind, nation, area, bills, rent: Number(rent) };
  const suggest = () =>
    controller.call('draft', { selection: 'active-form', mode }, { surface: 'editor', mode, form: values });
  const result = suggest();
  if (result.status !== 'ok')
    return modal(
      'Check your details',
      '<p>Check the country, general area and monthly amount. Remove private details or shorten the area, then try again.</p>'
    );
  const original = { title: form.elements.title.value, body: form.elements.body.value };
  modal(
    'Review your draft',
    `<form method="dialog" id="draft-preview" class="form">
    ${result.facts
      .map(
        ({
          field,
          value,
        }) => `<section class="agent-column"><h3>${field === 'title' ? 'Title' : 'Description'}</h3>
      <small>Current</small><p>${e(original[field]) || 'Blank'}</p><small>Suggested</small><p>${e(value)}</p>
      <label class="check"><input type="checkbox" name="${field}"> Use this ${field === 'title' ? 'title' : 'description'}</label></section>`
      )
      .join('')}
    <div class="actions"><button class="btn outline" type="button" data-close>Cancel</button>
    <button class="btn primary">Apply selected changes</button></div></form>`,
    'agent-dialog'
  );
  panel.querySelector('form').onsubmit = (ev) => {
    ev.preventDefault();
    if (
      !form.isConnected ||
      !controller.current(result.turn) ||
      Object.keys(values).some((k) => String(values[k]) !== String(ad[k])) ||
      Object.keys(original).some((k) => form.elements[k].value !== original[k]) ||
      JSON.stringify(suggest().facts) !== JSON.stringify(result.facts)
    ) {
      leave();
      return;
    }
    const selected = result.facts.filter((f) => ev.target.elements[f.field].checked);
    if (!selected.length) {
      panel.querySelector('.error').textContent = 'Select a change or choose Cancel.';
      return;
    }
    for (const { field, value } of selected) {
      form.elements[field].value = value;
      form.elements[field].dispatchEvent(new Event('input', { bubbles: true }));
    }
    leave();
    form.elements[selected[0].field].focus();
  };
}
