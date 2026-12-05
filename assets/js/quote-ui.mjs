import {quoteConfig as config} from './quote-config.mjs';
import {calculateQuote, money, quoteSummary, routeFor, validate} from './quote-engine.mjs';

const root = document.querySelector('[data-quote-calculator]');
if (root) init(root);

function init(root) {
  const form = root.querySelector('form');
  const steps = [...form.querySelectorAll('[data-step]')];
  const result = root.querySelector('[data-result]');
  const status = root.querySelector('[data-status]');
  const back = root.querySelector('[data-back]');
  const next = root.querySelector('[data-next]');
  const progress = root.querySelector('[data-progress]');
  let step = 1;
  let latest = null;
  let previousSummary = '';

  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  function option(select, value, text) {
    const node = el('option', text);
    node.value = value;
    select.append(node);
  }
  for (const [key, choices] of Object.entries(config.options)) {
    for (const [value, label] of Object.entries(choices)) option(form.elements[key], value, label);
  }
  for (const [key, pkg] of Object.entries(config.packages)) {
    const label = el('label', undefined, 'quote-choice');
    const radio = el('input');
    radio.type = 'radio'; radio.name = 'package'; radio.value = key; radio.required = true;
    radio.id = `quote-package-${key}`;
    label.append(radio, el('strong', pkg.name), el('span', `od ${money(pkg.monthly)} netto / mies.`, 'quote-price'));
    const list = el('ul');
    pkg.scope.forEach(text => list.append(el('li', text)));
    label.append(list, el('small', pkg.note));
    root.querySelector('[data-packages]').append(label);
    option(form.elements.decemberPackage, key, pkg.name);
  }
  function input() {
    const values = Object.fromEntries(new FormData(form));
    for (const key of Object.keys(config.extras)) values[key] = form.elements[key].checked;
    return values;
  }
  function consultationMessage(values) {
    return values.legal && !config.rules.automaticQuoteLegalForms.includes(values.legal)
      ? 'Dla tej formy prawnej przygotujemy indywidualną wycenę po konsultacji. Omówimy sposób rozliczeń i potrzebny zakres obsługi.'
      : 'Potwierdzimy formę opodatkowania i zakres obsługi podczas konsultacji. Na tym etapie nie podajemy automatycznej ceny.';
  }
  function sync() {
    const estonian = form.elements.tax.value === 'estonian';
    const start = form.querySelector('[name="package"][value="start"]');
    start.disabled = estonian;
    start.closest('label').classList.toggle('is-disabled', estonian);
    if (estonian && start.checked) {
      start.checked = false;
      status.textContent = 'Zmieniono opodatkowanie. Wybierz Rozwój lub Strategię — Start nie obejmuje estońskiego CIT.';
    }
    const decemberStart = form.elements.decemberPackage.querySelector('[value="start"]');
    decemberStart.disabled = estonian;
    if (estonian && form.elements.decemberPackage.value === 'start') form.elements.decemberPackage.value = 'same';
    root.querySelector('[data-tax-note]').hidden = !estonian;
    root.querySelector('[data-planned-note]').hidden = form.elements.tax.value !== 'planned';
    const route = routeFor(input());
    root.querySelector('[data-route-note]').textContent = route === 'ecommerce'
      ? 'Dla sprzedaży internetowej przygotujemy indywidualną ofertę po analizie systemów, danych i rozliczeń. Przejdź dalej, aby poznać tę ścieżkę.'
      : route === 'consultation' && form.elements.legal.value ? consultationMessage(input()) : '';
    if (step === 1) next.textContent = route === 'standard' ? 'Dalej' : 'Zobacz następny krok';
  }
  function showStep(number) {
    step = number;
    steps.forEach(node => { node.hidden = Number(node.dataset.step) !== step; });
    result.hidden = step !== 5;
    back.hidden = step === 1;
    next.hidden = step === 5;
    next.textContent = step === 4 ? 'Pokaż podsumowanie' : 'Dalej';
    progress.textContent = step === 5 ? 'Twoje podsumowanie' : `Krok ${step} z 5`;
    root.querySelectorAll('[data-progress-step]').forEach((node, index) => {
      if (index + 1 === step) node.setAttribute('aria-current', 'step');
      else node.removeAttribute('aria-current');
    });
    status.textContent = '';
    sync();
    const title = step === 5 ? result.querySelector('h3') : steps[step - 1].querySelector('h3');
    title.focus({preventScroll: true});
    root.scrollIntoView({block: 'start', behavior: 'instant'});
  }
  function showErrors(errors) {
    form.querySelectorAll('[aria-invalid]').forEach(node => node.removeAttribute('aria-invalid'));
    const keys = Object.keys(errors);
    if (!keys.length) return false;
    status.textContent = Object.values(errors).filter((value, index, all) => all.indexOf(value) === index).join(' ');
    keys.forEach(key => form.querySelectorAll(`[name="${key}"]`).forEach(node => node.setAttribute('aria-invalid', 'true')));
    const first = form.querySelector(`[name="${keys[0]}"]:not(:disabled)`);
    first?.focus();
    return true;
  }
  function render(values, quote) {
    result.replaceChildren(el('h3', quote.route === 'standard' ? 'Twój zakres współpracy' : 'Zacznijmy od indywidualnej rozmowy'));
    result.querySelector('h3').tabIndex = -1;
    if (quote.route === 'ecommerce') {
      result.append(el('p', 'Dla sklepu internetowego lub marketplace przygotujemy indywidualną wycenę. Uwzględnimy skalę sprzedaży, systemy, płatności i możliwości automatyzacji.'));
      const link = el('a', 'Poproś o indywidualną wycenę e-commerce', 'quote-button');
      link.href = config.contact.ecommerce;
      result.append(link);
      return;
    }
    if (quote.route === 'standard') {
      const card = el('div', undefined, 'quote-total');
      card.append(el('p', `Pakiet ${config.packages[quote.package].name}`), el('strong', money(quote.knownMonthly) + ' netto / mies.'), el('p', 'Suma wycenionych składników. Pełny miesięczny koszt wymaga indywidualnej wyceny dokumentów, wyciągów i wskazanych dodatków.'));
      result.append(card);
      const list = el('dl', undefined, 'quote-breakdown');
      quote.lines.forEach(line => list.append(el('dt', line.label), el('dd', money(line.amount) + ' netto / mies.')));
      result.append(list);
      const included = el('ul');
      quote.included.forEach(text => included.append(el('li', text)));
      result.append(included, el('h4', 'Elementy wymagające indywidualnej wyceny'));
      const pending = el('ul'); quote.manual.forEach(text => pending.append(el('li', text)));
      result.append(pending, el('h4', 'Jedna dodatkowa opłata roczna'));
      result.append(el('p', `${money(quote.annual.amount)} netto przy pakiecie ${config.packages[quote.annual.package].name} w grudniu danego roku. Obejmuje standardowe zamknięcie ksiąg, przygotowanie sprawozdania finansowego oraz CIT-8 albo CIT-8E. Zmiana pakietu w grudniu zmienia tę opłatę.`));
      result.append(el('p', 'Do podstawy opłaty rocznej nie wliczamy e-commerce, kadr, przelewów, dodatkowych dokumentów ani innych zmiennych usług.'));
      result.append(el('p', `Złożenie SF w KRS — ${quote.krs.selected ? 'wybrano usługę' : 'nie wybrano usługi'}. To odrębna, dodatkowo płatna usługa wyceniana indywidualnie. Korekty lat ubiegłych, audyty i niestandardowe czynności wyceniamy osobno.`));
    } else result.append(el('p', consultationMessage(values)));
    result.append(el('p', 'Podsumowanie jest orientacyjne i nie stanowi wiążącej oferty. Zakres, cenę i termin rozpoczęcia potwierdzimy po poznaniu sytuacji spółki.', 'quote-notice'));
    const handoff = el('button', 'Przenieś podsumowanie do formularza', 'quote-button');
    handoff.type = 'button';
    handoff.addEventListener('click', () => {
      const field = document.querySelector('form[data-contact-form="spolka"] textarea[name="message"]');
      if (!field) { status.textContent = 'Skontaktuj się z nami przez formularz poniżej.'; return; }
      const summary = quoteSummary(values, quote);
      if (previousSummary && field.value.includes(previousSummary)) field.value = field.value.replace(previousSummary, summary);
      else field.value = [field.value.trim(), summary].filter(Boolean).join('\n\n');
      previousSummary = summary;
      field.dispatchEvent(new Event('input', {bubbles: true}));
      field.focus({preventScroll: true});
      document.getElementById('kontakt').scrollIntoView({block: 'start', behavior: 'instant'});
    });
    result.append(handoff, el('p', 'Możesz sprawdzić i uzupełnić wiadomość przed wysłaniem. Dane kalkulatora pozostają w tej karcie do chwili wysłania formularza.'));
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (step === 5) return;
    sync();
    const values = input();
    if (showErrors(validate(values, step))) return;
    if (step === 1 && routeFor(values) !== 'standard' || step === 4) {
      latest = calculateQuote(values);
      if (latest.status === 'invalid') {
        const key = Object.keys(latest.errors)[0];
        showStep(key in config.quantities ? 2 : key === 'package' ? 3 : 4);
        showErrors(latest.errors); return;
      }
      render(values, latest); showStep(5);
    } else showStep(step + 1);
  });
  back.addEventListener('click', () => showStep(step === 5 && latest?.route !== 'standard' ? 1 : step - 1));
  form.addEventListener('change', sync);
  form.querySelector('[data-enable]').disabled = false;
  root.querySelector('[data-loading]').hidden = true;
  form.hidden = false;
  sync();
}
