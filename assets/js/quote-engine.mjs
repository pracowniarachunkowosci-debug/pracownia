import {quoteConfig as config} from './quote-config.mjs';

export const countText = value => new Intl.NumberFormat('pl-PL', {maximumFractionDigits: 2}).format(value);
export const money = value => countText(value) + ' zł';
export const estimateText = result => `Szacunkowy koszt od ${money(result.monthlyTotal)} netto miesięcznie`;

// Optional empty fields mean zero. Malformed, negative or unsafe values never do.
export function parseCount(value) {
  if (value === '') return 0;
  if ((typeof value !== 'string' && typeof value !== 'number') || !/^\d+$/.test(String(value))) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) ? count : null;
}

export function calculateQuote(input) {
  const errors = {};
  const quantities = {};
  for (const key of Object.keys(config.fields)) {
    quantities[key] = parseCount(input[key]);
    if (quantities[key] === null) errors[key] = 'Podaj liczbę całkowitą od 0, bez ułamków.';
  }
  if (Object.keys(errors).length) return {status: 'invalid', errors};

  const {documents, bankOperations, employees} = quantities;
  // Half-document units and integer grosz keep odd bank counts exact.
  const unitsPerDocument = config.bankOperationsPerDocument;
  const units = documents * unitsPerDocument + bankOperations;
  if (!Number.isSafeInteger(units)) return {
    status: 'invalid', errors: {documents: 'Podane liczby są zbyt duże.', bankOperations: 'Podane liczby są zbyt duże.'}
  };
  const tier = config.startTiers.find(row => units <= row.upTo * unitsPerDocument) || config.startTiers.at(-1);
  const excessUnits = Math.max(0, units - tier.upTo * unitsPerDocument);
  const packageCents = tier.price * 100 + excessUnits * (config.excessRateCents / unitsPerDocument);
  if (!Number.isSafeInteger(packageCents)) return {
    status: 'invalid', errors: {documents: 'Wolumen jest zbyt duży do dokładnej wyceny.', bankOperations: 'Wolumen jest zbyt duży do dokładnej wyceny.'}
  };
  const payrollCents = employees * config.payrollPerPerson * 100;
  const totalCents = packageCents + payrollCents;
  if (!Number.isSafeInteger(payrollCents) || !Number.isSafeInteger(totalCents)) return {
    status: 'invalid', errors: {employees: 'Podana liczba jest zbyt duża do dokładnej wyceny.'}
  };
  return {status: 'estimate', quantities, equivalentDocuments: units / unitsPerDocument, monthlyTotal: totalCents / 100};
}

export function quoteSummary(result) {
  if (result.status !== 'estimate') return '';
  return [
    'Orientacyjne podsumowanie zapytania — pełna księgowość',
    ...Object.entries(config.fields).map(([key, field]) => `${field.label}: ${countText(result.quantities[key])}`),
    estimateText(result),
    config.annualNotice,
    'To wstępny szacunek według cennika Start, nie wiążąca oferta.'
  ].join('\n');
}
