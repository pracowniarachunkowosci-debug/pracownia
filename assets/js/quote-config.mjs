// Public starting estimate: unchanged Start prices, all documents counted together.
export const quoteConfig = {
  version: '2027-03-simple',
  currency: 'PLN',
  fields: {
    documents: {label: 'Liczba dokumentów miesięcznie', help: 'Dokumenty krajowe i zagraniczne razem, bez operacji bankowych.'},
    bankOperations: {label: 'Liczba operacji bankowych miesięcznie'},
    employees: {label: 'Liczba pracowników'}
  },
  payrollPerPerson: 75,
  bankOperationsPerDocument: 2,
  // Upper bounds are inclusive. Fractional volume is never rounded up or down.
  startTiers: [
    {upTo: 20, price: 900},
    {upTo: 50, price: 1300},
    {upTo: 100, price: 1700},
    {upTo: 150, price: 2200},
    {upTo: 200, price: 2700},
    {upTo: 250, price: 3200},
    {upTo: 300, price: 3700},
    {upTo: 350, price: 4200},
    {upTo: 400, price: 4700}
  ],
  // Last tier price plus 6.20 PLN for each equivalent document above 400.
  excessRateCents: 620,
  annualNotice: 'Osobna opłata roczna odpowiada cenie podstawowej pakietu obowiązującego w grudniu.'
};
