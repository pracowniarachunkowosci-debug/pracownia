// Approved public parameters only. Internal costing must never be shipped here.
export const quoteConfig = {
  version: '2027-02-volume',
  currency: 'PLN',
  packages: {
    start: {
      name: 'Start', label: 'Podstawowa księgowość', monthly: 900,
      scope: ['Pełna księgowość, VAT i JPK_V7', 'Bieżące rozliczenia klasycznego CIT', 'Ewidencja środków trwałych i kontrola terminów', 'Podstawowe informacje dla zarządu'],
      note: 'Bez estońskiego CIT i controllingu. Zamknięcie roku jest osobno płatne.'
    },
    rozwoj: {
      name: 'Rozwój', label: 'Księgowość + miesięczny raport KPI', monthly: 1400,
      scope: ['Wszystko z pakietu Start', 'Miesięczny raport KPI i podstawowe informacje o cash-flow', 'Analiza należności, kosztów i wybranych wskaźników rentowności', 'Bieżący estoński CIT i kontrola ryzyk, w tym ukrytych zysków i wydatków niezwiązanych z działalnością', 'VAT OSS w standardowym uzgodnionym zakresie', 'Wsparcie procesów księgowych i obsługa fundacji rodzinnych w uzgodnionym zakresie'],
      note: 'Zakres raportu ustalamy wspólnie. Nie obejmuje pełnego controllingu ani nieograniczonego doradztwa.'
    },
    strategia: {
      name: 'Strategia', label: 'Controlling + comiesięczne spotkanie zarządcze', monthly: 2500,
      scope: ['Wszystko z pakietu Rozwój', 'Rozbudowany miesięczny raport zarządczy', 'Analiza przychodów, kosztów, wyniku, marż i rentowności projektów', 'Należności, zobowiązania, monitoring płynności i cash-flow', 'Prognozy, analiza odchyleń i uzgodnione KPI', 'Comiesięczne spotkanie zarządcze online i rekomendacje'],
      note: 'Budżetowanie, modele finansowe i dodatkowe projekty wyceniamy osobno.'
    }
  },
  payroll: {person: 75},
  volume: {
    // Quarter-document units preserve every bank/FX fraction exactly.
    unitsPerDocument: 4,
    categories: {
      domesticDocuments: {label: 'Dokumenty krajowe', units: 4, operator: '×', divisorOrFactor: 1},
      euDocuments: {label: 'WNT, WDT i import usług z UE', units: 8, operator: '×', divisorOrFactor: 2},
      nonEuDocuments: {label: 'Import usług i towarów spoza UE', units: 20, operator: '×', divisorOrFactor: 5},
      bankOperations: {label: 'Operacje bankowe', units: 2, operator: '/', divisorOrFactor: 2},
      exchangeDifferences: {label: 'Różnice kursowe', units: 1, operator: '/', divisorOrFactor: 4}
    },
    // Each upper bound is inclusive; fractions above it enter the next tier.
    tiers: [
      {upTo: 20, prices: {start: 900, rozwoj: 1400, strategia: 2500}},
      {upTo: 50, prices: {start: 1300, rozwoj: 1900, strategia: 2900}},
      {upTo: 100, prices: {start: 1700, rozwoj: 2400, strategia: 3400}},
      {upTo: 150, prices: {start: 2200, rozwoj: 2900, strategia: 3900}},
      {upTo: 200, prices: {start: 2700, rozwoj: 3400, strategia: 4400}},
      {upTo: 250, prices: {start: 3200, rozwoj: 3900, strategia: 4900}},
      {upTo: 300, prices: {start: 3700, rozwoj: 4400, strategia: 5400}},
      {upTo: 350, prices: {start: 4200, rozwoj: 4900, strategia: 5900}},
      {upTo: 400, prices: {start: 4700, rozwoj: 5400, strategia: 6400}}
    ],
    // Owner confirmed 2026-12-07: last tier + rate on the excess only.
    overage: {method: 'last_tier_plus_excess', rateCents: {start: 620, rozwoj: 720, strategia: 820}}
  },
  manual: {
    transfers: null, krsFiling: null,
    foreignSettlements: null, extraReports: null, estonianImplementation: null,
    ossOutsidePackage: null, otherServices: null
  },
  rules: {automaticQuoteLegalForms: ['zoo'], estonianMinimumPackage: 'rozwoj', annualBasis: 'december_package_only'},
  options: {
    legal: {zoo: 'Spółka z o.o.', sa: 'Spółka akcyjna', psa: 'Prosta spółka akcyjna', komandytowa: 'Spółka komandytowa', jawna: 'Spółka jawna prowadząca pełne księgi', other: 'Inna spółka prowadząca pełne księgi'},
    tax: {classic: 'Klasyczny CIT', cit9: 'Klasyczny CIT 9%', cit19: 'Klasyczny CIT 19%', estonian: 'Estoński CIT', planned: 'Planuję przejście na estoński CIT', unknown: 'Nie wiem — potrzebuję konsultacji'},
    industry: {services: 'Usługi B2B', it: 'IT / oprogramowanie', production: 'Produkcja', trade: 'Handel', ecommerce: 'E-commerce', other: 'Inna branża'},
    model: {services: 'Usługi / projekty', subscription: 'Abonamenty / subskrypcje bez sklepu internetowego', trade: 'Handel poza internetem', production: 'Produkcja', ecommerce: 'Sklep internetowy / marketplace', mixed: 'Model mieszany ze sprzedażą internetową', other: 'Inny model'},
    foreign: {no: 'Nie', eu: 'Tak, w Unii Europejskiej', worldwide: 'Tak, poza UE lub na wielu rynkach', planned: 'Planujemy'}
  },
  quantities: {
    domesticDocuments: 'Dokumenty krajowe / miesiąc',
    euDocuments: 'WNT, WDT i import usług z UE / miesiąc',
    nonEuDocuments: 'Import usług i towarów spoza UE / miesiąc',
    bankOperations: 'Operacje bankowe / miesiąc',
    exchangeDifferences: 'Różnice kursowe / miesiąc',
    payrollPersons: 'Osoby objęte obsługą kadrowo-płacową / typowy miesiąc'
  },
  // Slider scales are UI conveniences, never package limits or input ceilings.
  sliders: {
    domesticDocuments: {min: 0, max: 500, step: 1, initial: 0, help: 'Krajowe dokumenty sprzedaży i zakupu × 1. Bez dokumentów z pozostałych kategorii, operacji bankowych i różnic kursowych.'},
    euDocuments: {min: 0, max: 100, step: 1, initial: 0, help: 'Zakupy i dostawy wewnątrz UE oraz import usług z UE × 2. Wpisz je tylko tutaj.'},
    nonEuDocuments: {min: 0, max: 100, step: 1, initial: 0, help: 'Import usług i towarów spoza UE × 5. Wpisz je tylko tutaj.'},
    bankOperations: {min: 0, max: 1000, step: 1, initial: 0, help: 'Liczba pojedynczych operacji, nie wyciągów. 2 operacje = 1 dokument przeliczeniowy.'},
    exchangeDifferences: {min: 0, max: 200, step: 1, initial: 0, help: '4 różnice kursowe = 1 dokument przeliczeniowy. Nie dodawaj ich do dokumentów krajowych.'},
    payrollPersons: {min: 0, max: 50, step: 1, initial: 0, help: '75 zł netto za osobę miesięcznie, niezależnie od rodzaju umowy.'}
  },
  ui: {taxChoices: ['classic', 'estonian'], initialTax: 'classic', initialPackage: 'start'},
  volumeNotice: 'Szacunek obejmuje podany wolumen i kadry. Dodatkowe usługi, m.in. realizację przelewów i analizy poza pakietem, wyceniamy indywidualnie. Zakres i ostateczne warunki potwierdzimy przed rozpoczęciem współpracy.',
  extras: {payroll: 'Kadry i płace', oss: 'VAT OSS', reports: 'Raportowanie ponad zakres pakietu', foreignExtra: 'Dodatkowe rozliczenia zagraniczne', transfers: 'Realizacja przelewów', krs: 'Złożenie sprawozdania finansowego w KRS'},
  contact: {ecommerce: 'ksiegowosc-ecommerce.html#indywidualna-wycena', standard: '#kontakt'}
};
