import {quoteConfig as config} from './quote-config.mjs';
import {calculateQuote, countText, money, packageForTax, parseCount, quoteSummary} from './quote-engine.mjs';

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
  function radio(name, value, checked) {
    const node = el('input');
    node.type = 'radio'; node.name = name; node.value = value; node.checked = checked;
    return node;
  }
  for (const key of config.ui.taxChoices) {
    const label = el('label', undefined, 'quote-tax-choice');
    label.append(radio('tax', key, key === config.ui.initialTax), el('span', config.options.tax[key]));
    root.querySelector('[data-tax-options]').append(label);
  }
  for (const [key, pkg] of Object.entries(config.packages)) {
    const label = el('label', undefined, 'quote-choice');
    const text = el('span', undefined, 'quote-choice-copy');
    text.append(el('strong', pkg.label), el('small', pkg.name));
    label.append(radio('package', key, key === config.ui.initialPackage), text, el('span', 'od ' + money(pkg.monthly), 'quote-choice-price'));
    root.querySelector('[data-packages]').append(label);
  }
  for (const [key, category] of Object.entries(config.volume.categories)) {
    const calculation = el('dd');
    calculation.dataset.conversion = key;
    const count = el('span'); count.dataset.value = key;
    const equivalents = el('strong'); equivalents.dataset.equivalents = key;
    calculation.append(count, ` ${category.operator} ${category.divisorOrFactor} = `, equivalents);
    root.querySelector('[data-conversions]').append(el('dt', category.label), calculation);
  }
  for (const [key, scale] of Object.entries(config.sliders)) {
    const group = el('div', undefined, 'quote-slider');
    const heading = el('div', undefined, 'quote-slider-heading');
    const label = el('label', config.quantities[key]);
    label.htmlFor = `quote-${key}`;
    const number = el('input');
    number.type = 'number'; number.name = key; number.id = `quote-${key}`;
    number.min = scale.min; number.step = scale.step; number.value = scale.initial;
    number.inputMode = 'numeric'; number.placeholder = '0';
    // No max attribute: the slider must never cap the precisely entered count.
    number.setAttribute('aria-describedby', `quote-help-${key} quote-error-${key}`);
    heading.append(label, number);
    const range = el('input');
    range.type = 'range'; range.min = scale.min; range.max = scale.max; range.step = scale.step;
    range.value = scale.initial; range.dataset.range = key;
    range.setAttribute('aria-label', config.quantities[key] + ' — suwak');
    range.setAttribute('aria-describedby', `quote-help-${key} quote-over-${key}`);
    const endpoints = el('div', undefined, 'quote-scale');
    endpoints.setAttribute('aria-hidden', 'true');
    endpoints.append(el('span', String(scale.min)), el('span', String(scale.max)));
    const help = el('p', scale.help, 'quote-help'); help.id = `quote-help-${key}`;
    const over = el('p', 'Wpisano więcej niż skala suwaka. W wycenie zachowujemy wpisaną liczbę.', 'quote-help');
    over.id = `quote-over-${key}`; over.hidden = true;
    const error = el('p', undefined, 'quote-error'); error.id = `quote-error-${key}`; error.hidden = true;
    group.append(heading, range, endpoints, help, over, error);
    root.querySelector('[data-sliders]').append(group);
    controls.set(key, {number, range, scale, over, error});
    range.addEventListener('input', () => { number.value = range.value; refresh(); });
    number.addEventListener('input', refresh);
    number.addEventListener('blur', () => {
      if (number.value === '' && !number.validity.badInput) number.value = '0';
      refresh();
    });
  }
  function values() {
    const data = Object.fromEntries(new FormData(form));
    // The visible scope is sp. z o.o.; no industry or business model is invented.
    data.legal = 'zoo';
    for (const [key, {number}] of controls) {
      if (number.validity.badInput) data[key] = null;
    }
    return data;
  }
  function refresh() {
    const current = form.elements.package.value;
    const tax = form.elements.tax.value;
    const selected = packageForTax(tax, current);
    const start = form.querySelector('[name="package"][value="start"]');
    start.disabled = tax === 'estonian';
    start.closest('label').classList.toggle('is-disabled', start.disabled);
    if (selected !== current) form.elements.package.value = selected;
    root.querySelector('[data-tax-note]').hidden = tax !== 'estonian';
    const input = values();
    latest = calculateQuote(input);
    for (const [key, {number, range, scale, over, error}] of controls) {
      const count = parseCount(input[key]);
      const message = latest.errors?.[key];
      error.textContent = message || '';
      error.hidden = !message;
      if (message) number.setAttribute('aria-invalid', 'true');
      else number.removeAttribute('aria-invalid');
      over.hidden = count === null || count <= scale.max;
      if (count !== null) {
        range.value = Math.min(count, scale.max);
        range.setAttribute('aria-valuetext', count > scale.max ? `${scale.max}, koniec skali suwaka. Wpisana liczba ${count} pozostaje w wycenie.` : String(count));
      }
    }
    const valid = latest.status !== 'invalid' && latest.route === 'standard';
    handoff.disabled = !valid;
    result.hidden = !valid;
    root.querySelector('[data-result-error]').hidden = valid;
    if (!valid) {
      clearAttachment();
      root.querySelector('[data-mobile-total]').textContent = 'Sprawdź dane';
      root.querySelector('[data-live-status]').textContent = 'Popraw nieprawidłowe wartości, aby zobaczyć wycenę.';
      return;
    }
    const pkg = config.packages[latest.package];
    if (!attachment.hidden) {
      attachment.querySelector('[data-quote-caption]').textContent = `Pakiet ${pkg.name} · ${money(latest.knownMonthly)} netto miesięcznie — szczegóły`;
      preview.textContent = quoteSummary(input, latest);
    }
    const put = (key, text) => { root.querySelector(`[data-value="${key}"]`).textContent = text; };
    put('package', pkg.name);
    put('base', money(latest.base));
    put('package-cost', money(latest.packageCost));
    put('tier', latest.volume.tier.label);
    put('equivalents', countText(latest.volume.total));
    put('price-calculation', latest.volume.calculation);
    put('total', money(latest.knownMonthly));
    for (const [key, count] of Object.entries(latest.quantities)) put(key, countText(count));
    for (const row of latest.volume.breakdown) root.querySelector(`[data-equivalents="${row.key}"]`).textContent = countText(row.equivalents);
    put('payroll', `${latest.quantities.payrollPersons} × ${money(config.payroll.person)} = ${money(latest.payrollCost)}`);
    put('annual', money(latest.annual.amount));
    put('annual-package', pkg.name);
    root.querySelector('[data-mobile-total]').textContent = money(latest.knownMonthly) + ' netto';
    root.querySelector('[data-live-status]').textContent = `Pakiet ${pkg.name}. Dokumenty przeliczeniowe: ${countText(latest.volume.total)}. Próg: ${latest.volume.tier.label}. Orientacyjnie ${money(latest.knownMonthly)} netto miesięcznie. Kadry ${money(latest.payrollCost)}. Osobna opłata roczna ${money(latest.annual.amount)} netto przy tym samym pakiecie w grudniu.`;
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
  root.querySelector('[data-volume-notice]').textContent = config.volumeNotice;
  form.querySelector('[data-enable]').disabled = false;
  root.querySelector('[data-loading]').hidden = true;
  root.querySelector('[data-interactive]').hidden = false;
  refresh();
}
