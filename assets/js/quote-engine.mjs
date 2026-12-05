import {quoteConfig as config} from './quote-config.mjs';

const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
export const money = value => new Intl.NumberFormat('pl-PL', {maximumFractionDigits: 0}).format(value) + ' zł';

// Strings from form controls are accepted only as whole, non-negative counts.
export function parseCount(value) {
  if ((typeof value !== 'string' && typeof value !== 'number') || !/^\d+$/.test(String(value))) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) ? count : null;
}

export function routeFor(input) {
  if (input.industry === 'ecommerce' || ['ecommerce', 'mixed'].includes(input.model)) return 'ecommerce';
  if (input.tax === 'unknown' || !config.rules.automaticQuoteLegalForms.includes(input.legal)) return 'consultation';
  return 'standard';
}

export function validate(input, stage = 'all') {
  const errors = {};
  if (stage === 1 || stage === 'all') {
    for (const [key, choices] of Object.entries(config.options)) {
      if (!owns(choices, input[key])) errors[key] = 'Wybierz odpowiedź.';
    }
  }
  if (routeFor(input) !== 'standard') return errors;
  if (stage === 2 || stage === 'all') {
    for (const key of Object.keys(config.quantities)) {
      if (parseCount(input[key]) === null) errors[key] = 'Podaj liczbę całkowitą od 0, bez ułamków.';
    }
  }
  if (stage === 3 || stage === 'all') {
    if (!owns(config.packages, input.package)) errors.package = 'Wybierz pakiet.';
    else if (input.tax === 'estonian' && input.package === 'start') errors.package = 'Estoński CIT wymaga co najmniej pakietu Rozwój.';
  }
  if (stage === 4 || stage === 'all') {
    if (input.decemberPackage !== 'same' && !owns(config.packages, input.decemberPackage)) errors.decemberPackage = 'Wybierz pakiet obowiązujący w grudniu.';
    if (input.tax === 'estonian' && input.decemberPackage === 'start') errors.decemberPackage = 'Dla estońskiego CIT także w grudniu minimalny pakiet to Rozwój.';
    for (const key of Object.keys(config.extras)) {
      if (typeof input[key] !== 'boolean') errors[key] = 'Potwierdź wybrane usługi.';
    }
    if (typeof input.other !== 'string' || input.other.length > 1000) errors.other = 'Opis może zawierać do 1000 znaków.';
  }
  return errors;
}

export function annualFee(decemberPackage) {
  if (!owns(config.packages, decemberPackage)) throw new RangeError('Nieprawidłowy pakiet grudniowy');
  return config.packages[decemberPackage].monthly;
}

export function calculateQuote(input) {
  const errors = validate(input);
  if (Object.keys(errors).length) return {status: 'invalid', errors};
  const route = routeFor(input);
  if (route !== 'standard') return {status: 'requires_manual_quote', route, monthlyTotal: null};
  const pkg = config.packages[input.package];
  const lines = [{label: `Pakiet ${pkg.name} — cena bazowa`, amount: pkg.monthly}];
  const manual = ['Zakres dokumentów zakupowych i wyciągów bankowych — limit pakietu i ewentualne nadwyżki wymagają indywidualnej wyceny.'];
  const included = [];
  if (input.payroll) {
    for (const key of ['civil', 'employment']) {
      const count = parseCount(input[key]);
      const amount = count * config.payroll[key];
      if (!Number.isSafeInteger(amount)) return {status: 'invalid', errors: {[key]: 'Podana liczba jest zbyt duża.'}};
      if (count) lines.push({label: `${key === 'civil' ? 'Kadry — umowy cywilnoprawne i powołanie' : 'Kadry — umowy o pracę'} (${count} os.)`, amount});
    }
    if (!parseCount(input.civil) && !parseCount(input.employment)) included.push('Kadry i płace — wskazano 0 osób, bez naliczenia obsługi pracowników.');
  } else included.push('Kadry i płace nie zostały wybrane do obsługi.');
  if (input.oss) {
    if (input.package === 'start') manual.push('VAT OSS poza pakietem Start — indywidualna wycena lub wybór pakietu Rozwój.');
    else included.push('VAT OSS w standardowym uzgodnionym zakresie pakietu, bez osobnej dopłaty.');
  }
  if (input.tax === 'estonian') included.push('Bieżąca obsługa estońskiego CIT jest w pakiecie, bez osobnej dopłaty.');
  if (input.tax === 'planned') manual.push('Analiza przejścia i wdrożenie estońskiego CIT — odrębna indywidualna wycena. Bieżąca obsługa po przejściu wymaga minimum pakietu Rozwój.');
  if (input.foreign !== 'no' || input.foreignExtra) manual.push('Zakres dodatkowych rozliczeń zagranicznych wymaga uzgodnienia i indywidualnej wyceny.');
  if (input.reports) manual.push('Dodatkowe raportowanie ponad zakres pakietu — indywidualna wycena.');
  if (input.transfers) manual.push('Realizacja przelewów — stawka wymaga indywidualnej wyceny.');
  if (input.other.trim()) manual.push('Inne wskazane potrzeby — indywidualna wycena.');
  const knownMonthly = lines.reduce((sum, line) => sum + line.amount, 0);
  if (!Number.isSafeInteger(knownMonthly)) return {status: 'invalid', errors: {civil: 'Podane liczby są zbyt duże.'}};
  const decemberPackage = input.decemberPackage === 'same' ? input.package : input.decemberPackage;
  return {
    status: 'requires_manual_quote', route, package: input.package, base: pkg.monthly,
    lines, included, manual, knownMonthly, monthlyTotal: null,
    annual: {package: decemberPackage, amount: annualFee(decemberPackage)},
    krs: {selected: input.krs, amount: config.manual.krsFiling, status: 'requires_manual_quote'}
  };
}

export function quoteSummary(input, result) {
  const rows = ['Orientacyjne podsumowanie zapytania — pełna księgowość'];
  for (const [key, choices] of Object.entries(config.options)) rows.push(`${key === 'tax' ? 'Opodatkowanie' : {legal:'Forma prawna', industry:'Branża', model:'Model działalności', foreign:'Sprzedaż zagraniczna'}[key]}: ${choices[input[key]]}`);
  if (result.route !== 'standard') return rows.concat('Proszę o konsultację i indywidualną wycenę.').join('\n');
  for (const [key, label] of Object.entries(config.quantities)) rows.push(`${label}: ${input[key]}`);
  rows.push(...result.lines.map(line => `${line.label}: ${money(line.amount)} netto / mies.`));
  rows.push(`Suma wycenionych składników: ${money(result.knownMonthly)} netto / mies. Pełny koszt wymaga indywidualnej wyceny.`);
  rows.push(`Opłata roczna: ${money(result.annual.amount)} netto przy pakiecie ${config.packages[result.annual.package].name} w grudniu. Bez dodatków zmiennych.`);
  rows.push(...result.included, ...result.manual);
  rows.push(`KRS: ${input.krs ? 'wybrano' : 'nie wybrano'} — dodatkowo płatny, indywidualna wycena.`);
  if (input.other.trim()) rows.push(`Inne potrzeby: ${input.other.trim()}`);
  rows.push('To szacunek zakresu i znanych składników, nie wiążąca oferta.');
  return rows.join('\n');
}
