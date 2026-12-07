import {quoteConfig as config} from './quote-config.mjs';
import {calculateQuote, estimateText, money, quoteSummary} from './quote-engine.mjs';

const root = document.querySelector('[data-quote-calculator]');
if (root) init(root);

function init(root) {
  const form = root.querySelector('form');
  const result = root.querySelector('[data-result]');
  const handoff = root.querySelector('[data-handoff]');
  const contact = document.querySelector('form[data-contact-form="spolka"]');
  const attachment = document.querySelector('[data-contact-quote]');
  const includeQuote = attachment.querySelector('[data-include-quote]');
  const preview = attachment.querySelector('[data-quote-text]');
  const controls = new Map();
  let latest;
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  for (const [key, field] of Object.entries(config.fields)) {
    const group = el('div', undefined, 'quote-field');
    const label = el('label', field.label);
    label.htmlFor = `quote-${key}`;
    const number = el('input');
    number.type = 'number'; number.name = key; number.id = `quote-${key}`;
    number.min = '0'; number.step = '1'; number.value = '0';
    number.inputMode = 'numeric'; number.placeholder = '0';
    number.setAttribute('aria-describedby', `${field.help ? `quote-help-${key} ` : ''}quote-error-${key}`);
    group.append(label, number);
    if (field.help) {
      const help = el('p', field.help, 'quote-help'); help.id = `quote-help-${key}`;
      group.append(help);
    }
    const error = el('p', undefined, 'quote-error'); error.id = `quote-error-${key}`; error.hidden = true;
    group.append(error);
    root.querySelector('[data-fields]').append(group);
    controls.set(key, {number, error});
    number.addEventListener('input', refresh);
    number.addEventListener('blur', () => {
      if (number.value === '' && !number.validity.badInput) number.value = '0';
      refresh();
    });
  }
  function refresh() {
    const input = Object.fromEntries([...controls].map(([key, {number}]) => [key, number.validity.badInput ? null : number.value]));
    latest = calculateQuote(input);
    for (const [key, {number, error}] of controls) {
      const message = latest.errors?.[key];
      error.textContent = message || '';
      error.hidden = !message;
      if (message) number.setAttribute('aria-invalid', 'true');
      else number.removeAttribute('aria-invalid');
    }
    const valid = latest.status === 'estimate';
    handoff.disabled = !valid;
    result.hidden = !valid;
    root.querySelector('[data-result-error]').hidden = valid;
    if (!valid) {
      clearAttachment();
      root.querySelector('[data-live-status]').textContent = 'Popraw nieprawidłowe wartości, aby zobaczyć wycenę.';
      return;
    }
    root.querySelector('[data-value="total"]').textContent = money(latest.monthlyTotal);
    root.querySelector('[data-live-status]').textContent = estimateText(latest);
    if (!attachment.hidden) {
      attachment.querySelector('[data-quote-caption]').textContent = estimateText(latest);
      preview.textContent = quoteSummary(latest);
    }
  }
  function clearAttachment() {
    attachment.hidden = true;
    includeQuote.checked = false;
    attachment.querySelector('details').open = false;
    preview.textContent = '';
  }
  contact.addEventListener('reset', clearAttachment);
  contact.addEventListener('formdata', ({formData}) => {
    if (!includeQuote.checked || attachment.hidden) return;
    const notes = formData.get('message');
    formData.set('message', notes ? notes + '\n\n' + preview.textContent : preview.textContent);
  });
  handoff.addEventListener('click', () => {
    attachment.hidden = false;
    includeQuote.checked = true;
    refresh();
    if (handoff.disabled) return;
    contact.elements.message.focus({preventScroll:true});
    document.getElementById('kontakt').scrollIntoView({block:'start',behavior:'instant'});
  });
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('change', refresh);
  root.querySelector('[data-annual-notice]').textContent = config.annualNotice;
  form.querySelector('[data-enable]').disabled = false;
  root.querySelector('[data-loading]').hidden = true;
  root.querySelector('[data-interactive]').hidden = false;
  refresh();
}
