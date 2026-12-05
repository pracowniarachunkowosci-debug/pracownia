// Approved public parameters only. Internal costing must never be shipped here.
export const quoteConfig = {
  version: '2027-01',
  currency: 'PLN',
  packages: {
    start: {
      name: 'Start', label: 'Podstawowa księgowość', monthly: 900, documentLimit: null, documentOverage: null,
      scope: ['Pełna księgowość, VAT i JPK_V7', 'Bieżące rozliczenia klasycznego CIT', 'Ewidencja środków trwałych i kontrola terminów', 'Podstawowe informacje dla zarządu'],
      note: 'Bez estońskiego CIT i controllingu. Zamknięcie roku jest osobno płatne.'
    },
    rozwoj: {
      name: 'Rozwój', label: 'Księgowość + miesięczny raport KPI', monthly: 1400, documentLimit: null, documentOverage: null,
      scope: ['Wszystko z pakietu Start', 'Miesięczny raport KPI i podstawowe informacje o cash-flow', 'Analiza należności, kosztów i wybranych wskaźników rentowności', 'Bieżący estoński CIT i kontrola ryzyk, w tym ukrytych zysków i wydatków niezwiązanych z działalnością', 'VAT OSS w standardowym uzgodnionym zakresie', 'Wsparcie procesów księgowych i obsługa fundacji rodzinnych w uzgodnionym zakresie'],
      note: 'Zakres raportu ustalamy wspólnie. Nie obejmuje pełnego controllingu ani nieograniczonego doradztwa.'
    },
    strategia: {
      name: 'Strategia', label: 'Controlling + comiesięczne spotkanie zarządcze', monthly: 2500, documentLimit: null, documentOverage: null,
      scope: ['Wszystko z pakietu Rozwój', 'Rozbudowany miesięczny raport zarządczy', 'Analiza przychodów, kosztów, wyniku, marż i rentowności projektów', 'Należności, zobowiązania, monitoring płynności i cash-flow', 'Prognozy, analiza odchyleń i uzgodnione KPI', 'Comiesięczne spotkanie zarządcze online i rekomendacje'],
      note: 'Budżetowanie, modele finansowe i dodatkowe projekty wyceniamy osobno.'
    }
  },
  payroll: {person: 75},
  manual: {
    bankOperations: null, transfers: null, krsFiling: null,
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
    documents: 'Dokumenty księgowe / miesiąc', bankOperations: 'Operacje bankowe / miesiąc',
    payrollPersons: 'Osoby objęte obsługą kadrowo-płacową / typowy miesiąc'
  },
  // Slider scales are UI conveniences, never package limits or input ceilings.
  sliders: {
    documents: {min: 0, max: 500, step: 1, initial: 0, help: 'Dokumenty sprzedażowe i zakupowe, bez operacji bankowych.'},
    bankOperations: {min: 0, max: 1000, step: 1, initial: 0, help: 'Pojedyncze operacje bankowe, bez przeliczania na dokumenty.'},
    payrollPersons: {min: 0, max: 50, step: 1, initial: 0, help: '75 zł netto za osobę miesięcznie, niezależnie od rodzaju umowy.'}
  },
  ui: {taxChoices: ['classic', 'estonian'], initialTax: 'classic', initialPackage: 'start'},
  volumeNotice: 'Ostateczna cena obsługi dokumentów i operacji bankowych zależy od ich wolumenu i organizacji procesu. Potwierdzimy ją po analizie zakresu.',
  extras: {payroll: 'Kadry i płace', oss: 'VAT OSS', reports: 'Raportowanie ponad zakres pakietu', foreignExtra: 'Dodatkowe rozliczenia zagraniczne', transfers: 'Realizacja przelewów', krs: 'Złożenie sprawozdania finansowego w KRS'},
  contact: {ecommerce: 'ksiegowosc-ecommerce.html#indywidualna-wycena', standard: '#kontakt'}
};
