import {quoteConfig as config} from './quote-config.mjs';

const owns = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
export const countText = value => new Intl.NumberFormat('pl-PL', {maximumFractionDigits: 2}).format(value);
export const money = value => countText(value) + ' zł';
export const conversionText = row => `${countText(row.count)} ${row.operator} ${row.divisorOrFactor} = ${countText(row.equivalents)}`;

// Optional empty fields mean zero. Malformed, negative or unsafe values never do.
export function parseCount(value) {
  if (value === '') return 0;
  if ((typeof value !== 'string' && typeof value !== 'number') || !/^\d+$/.test(String(value))) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) ? count : null;
}

export function routeFor(input) {
  if (input.industry === 'ecommerce' || ['ecommerce', 'mixed'].includes(input.model)) return 'ecommerce';
  if (input.tax === 'unknown' || !config.rules.automaticQuoteLegalForms.includes(input.legal)) return 'consultation';
  return 'standard';
}

function normalized(input) {
  return {decemberPackage:'same', payroll:true, oss:false, reports:false, foreignExtra:false, transfers:false, krs:false, other:'', ...input};
}

export function packageForTax(tax, selected) {
  return tax === 'estonian' && selected === 'start' ? config.rules.estonianMinimumPackage : selected;
}

export function validate(rawInput, stage = 'all') {
  const input = normalized(rawInput);
  const errors = {};
  if (stage === 1 || stage === 'all') {
    for (const [key, choices] of Object.entries(config.options)) {
      if (!['legal','tax'].includes(key) && input[key] === undefined) continue;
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

function volumeQuote(input) {
  const {categories, unitsPerDocument, tiers, overage} = config.volume;
  let units = 0;
  const breakdown = [];
  for (const [key, category] of Object.entries(categories)) {
    const count = parseCount(input[key]);
    const contribution = count * category.units;
    if (!Number.isSafeInteger(contribution) || !Number.isSafeInteger(units + contribution)) {
      return {errors: {[key]: 'Podana liczba jest zbyt duża do dokładnego obliczenia.'}};
    }
    units += contribution;
    breakdown.push({key, ...category, count, equivalents: contribution / unitsPerDocument});
  }
  const total = units / unitsPerDocument;
  const index = tiers.findIndex(tier => units <= tier.upTo * unitsPerDocument);
  const tier = index < 0 ? tiers.at(-1) : tiers[index];
  const lower = index <= 0 ? 0 : tiers[index - 1].upTo;
  const excessUnits = index < 0 ? units - tier.upTo * unitsPerDocument : 0;
  const rateCents = overage.rateCents[input.package];
  // Rates are divisible by four; all prices remain exact integer grosz.
  const excessCents = excessUnits * (rateCents / unitsPerDocument);
  const amountCents = tier.prices[input.package] * 100 + excessCents;
  if (!Number.isSafeInteger(amountCents)) {
    return {errors: Object.fromEntries(breakdown.filter(row => row.count).map(row => [row.key, 'Podane liczby są zbyt duże do dokładnej wyceny.']))};
  }
  return {
    total, breakdown, amountCents,
    tier: {
      lower: index < 0 ? tier.upTo : lower, upper: index < 0 ? null : tier.upTo,
      label: index < 0 ? `Powyżej ${tier.upTo}` : lower === 0 ? `0–${tier.upTo}` : `Powyżej ${lower} do ${tier.upTo}`
    },
    excess: excessUnits / unitsPerDocument,
    calculation: index < 0
      ? `${money(tier.prices[input.package])} + ${countText(excessUnits / unitsPerDocument)} × ${money(rateCents / 100)} = ${money(amountCents / 100)}`
      : `Cena dla wybranego progu: ${money(amountCents / 100)}`
  };
}

export function calculateQuote(rawInput) {
  const input = normalized(rawInput);
  const errors = validate(input);
  if (Object.keys(errors).length) return {status: 'invalid', errors};
  const route = routeFor(input);
  if (route !== 'standard') return {status: 'requires_manual_quote', route, monthlyTotal: null};
  const pkg = config.packages[input.package];
  const volume = volumeQuote(input);
  if (volume.errors) return {status: 'invalid', errors: volume.errors};
  const packageCost = volume.amountCents / 100;
  const lines = [{label: `Pakiet ${pkg.name} — wycena wolumenu`, amount: packageCost}];
  const manual = [];
  const included = [];
  if (input.payroll) {
    const count = parseCount(input.payrollPersons);
    const amount = count * config.payroll.person;
    if (!Number.isSafeInteger(amount * 100)) return {status: 'invalid', errors: {payrollPersons: 'Podana liczba jest zbyt duża.'}};
    if (count) lines.push({label: `Kadry i płace (${count} os.)`, amount});
    else included.push('Kadry i płace — wskazano 0 osób wymagających obsługi w typowym miesiącu.');
  } else included.push('Kadry i płace nie zostały wybrane do obsługi.');
  if (input.oss) {
    if (input.package === 'start') manual.push('VAT OSS poza pakietem Start — indywidualna wycena lub wybór pakietu Rozwój.');
    else included.push('VAT OSS w standardowym uzgodnionym zakresie pakietu, bez osobnej dopłaty.');
  }
  if (input.tax === 'estonian') included.push('Bieżąca obsługa estońskiego CIT jest w pakiecie, bez osobnej dopłaty.');
  if (input.tax === 'planned') manual.push('Analiza przejścia i wdrożenie estońskiego CIT — odrębna indywidualna wycena. Bieżąca obsługa po przejściu wymaga minimum pakietu Rozwój.');
  if ((input.foreign !== undefined && input.foreign !== 'no') || input.foreignExtra) manual.push('Zakres dodatkowych rozliczeń zagranicznych wymaga uzgodnienia i indywidualnej wyceny.');
  if (input.reports) manual.push('Dodatkowe raportowanie ponad zakres pakietu — indywidualna wycena.');
  if (input.transfers) manual.push('Realizacja przelewów — stawka wymaga indywidualnej wyceny.');
  if (input.other.trim()) manual.push('Inne wskazane potrzeby — indywidualna wycena.');
  const payrollCost = input.payroll ? parseCount(input.payrollPersons) * config.payroll.person : 0;
  const totalCents = volume.amountCents + payrollCost * 100;
  if (!Number.isSafeInteger(totalCents)) return {status: 'invalid', errors: {payrollPersons: 'Podane liczby są zbyt duże.'}};
  const knownMonthly = totalCents / 100;
  const decemberPackage = input.decemberPackage === 'same' ? input.package : input.decemberPackage;
  return {
    status: manual.length ? 'requires_manual_quote' : 'estimate', route, package: input.package, base: pkg.monthly,
    volume, packageCost, lines, included, manual, knownMonthly, monthlyTotal: manual.length ? null : knownMonthly,
    quantities: Object.fromEntries(Object.keys(config.quantities).map(key => [key, parseCount(input[key])])),
    payrollCost,
    annual: {package: decemberPackage, amount: annualFee(decemberPackage)},
    krs: {selected: input.krs, amount: config.manual.krsFiling, status: 'requires_manual_quote'}
  };
}

export function quoteSummary(rawInput, result) {
  const input = normalized(rawInput);
  const rows = ['Orientacyjne podsumowanie zapytania — pełna księgowość'];
  for (const [key, choices] of Object.entries(config.options)) {
    if (input[key] !== undefined) rows.push(`${key === 'tax' ? 'Opodatkowanie' : {legal:'Forma prawna', industry:'Branża', model:'Model działalności', foreign:'Sprzedaż zagraniczna'}[key]}: ${choices[input[key]]}`);
  }
  if (result.route !== 'standard') return rows.concat('Proszę o konsultację i indywidualną wycenę.').join('\n');
  for (const [key, label] of Object.entries(config.quantities)) rows.push(`${label}: ${result.quantities[key]}`);
  rows.push('Przeliczenie miesięcznego wolumenu (każda pozycja tylko raz):');
  rows.push(...result.volume.breakdown.map(row => `${row.label}: ${conversionText(row)}`));
  rows.push(`Łącznie: ${countText(result.volume.total)} dokumentów przeliczeniowych. Próg: ${result.volume.tier.label}.`);
  rows.push(result.volume.calculation);
  rows.push(...result.lines.map(line => `${line.label}: ${money(line.amount)} netto / mies.`));
  rows.push(`Orientacyjny koszt miesięczny wolumenu i kadr: ${money(result.knownMonthly)} netto. Dodatkowe usługi wyceniane osobno.`);
  rows.push(`Opłata roczna: ${money(result.annual.amount)} netto przy założeniu pakietu ${config.packages[result.annual.package].name} w grudniu. Osobno od wyceny miesięcznej; bez dopłat za wolumen, kadr i innych dodatków zmiennych.`);
  rows.push(config.volumeNotice);
  rows.push(...result.included, ...result.manual);
  rows.push('Złożenie SF w KRS jest osobną, dodatkowo płatną usługą wycenianą indywidualnie.');
  if (input.other.trim()) rows.push(`Inne potrzeby: ${input.other.trim()}`);
  rows.push('To orientacyjny szacunek, nie wiążąca oferta.');
  return rows.join('\n');
}
