# Kalkulator: pełna wycena wolumenu

## Aktualna wersja: trzy liczby — 7 grudnia 2026

Korekta po scaleniu PR #31, od `main` / `c71043fba39708a6422ffad7e3a95e9f7d3c7267`, na gałęzi `codex/kalkulator-trzy-pola`. Poniższe ustalenia zastępują wcześniejszy model sześciu pól i wyboru pakietu opisany w historycznej części raportu.

Kalkulator pyta wyłącznie o liczbę dokumentów miesięcznie, liczbę operacji bankowych miesięcznie i liczbę pracowników. Każda pozycja ma jedno pole liczbowe bez suwaka. Dokumenty krajowe i zagraniczne wpisuje się razem, bez operacji bankowych. Usunięto pytanie o CIT, wybór pakietu, dodatkowe kategorie, wzory i tabelę przeliczeń. Jest tylko jeden wynik: „Szacunkowy koszt od X zł netto miesięcznie”, a pod nim jedno zdanie o osobnej opłacie rocznej.

### Obliczenie

Do wyboru progu używamy `dokumenty + operacje bankowe / 2`, zachowując połówki bez zaokrąglania. Następnie stosujemy niezmieniony cennik Start: 900 / 1300 / 1700 / 2200 / 2700 / 3200 / 3700 / 4200 / 4700 zł dla kolejnych progów do 400, a powyżej 400: 4700 zł + 6,20 zł za każdy dokument przeliczeniowy nadwyżki. Do wyniku dodajemy `pracownicy × 75 zł`.

Przykład podglądu: 35 dokumentów łącznie, 40 operacji, 5 pracowników → **od 2075 zł netto miesięcznie**. Regresja 500 dokumentów + 1000 operacji → **od 8420 zł przed pracownikami**. Opłata roczna nie jest dodawana do wyniku miesięcznego; pozostaje według podstawowej ceny pakietu grudniowego.

Silnik i konfiguracja zostały uproszczone do tego modelu. Nie klasyfikujemy klienta jako rozliczającego konkretny CIT ani nie zapisujemy jego rzekomego wyboru pakietu. To szacunek „od” oparty na cenniku Start; zakres współpracy klient uzgadnia przez istniejący kontakt. Treści oferty i zasady usług poza kalkulatorem są bez zmian.

### Formularz i ograniczenie zakresu

Zachowano poprawkę `8296944`: jedna aktualna wycena jest dołączana do formularza osobno od edytowalnej wiadomości klienta. Zmiana dowolnej z trzech liczb odświeża dołączoną kwotę bez ponownego kliknięcia CTA. Nie ma podwójnych podsumowań. Błędne dane usuwają nieaktualną wycenę; odznaczenie dołączenia i reset formularza nadal działają. Bez automatycznej wysyłki.

HTML poza sekcją kalkulatora jest identyczny z bazą. Formularz kontaktowy, panel i ścieżka e-commerce, oferta, SEO, JSON-LD, Bookings, analityka i pozostałe integracje nie zostały zmienione. Generator autonomiczny pozostaje nietknięty. Puste pole = 0; ujemne, ułamkowe, nieprawidłowe i zbyt duże wartości blokują wynik oraz CTA.

### Wyniki końcowej weryfikacji

- `node --test tests/quote-engine.test.mjs`: **34/34 PASS** — porównanie cen do zatwierdzonego main, wszystkie granice i połówki, kadry 0/1/2/5/30, nadwyżka, walidacja, przepełnienia i podsumowanie bez wzorów.
- `node tests/quote-browser.cjs`: **PASS**, mobile **390 × 844** i desktop **1440 × 1000**. Na szerokość: dokładnie trzy pola, jedna cena, 27 sprawdzeń progów, 5 przypadków zatrudnienia, aktualizacja każdego pola i jego aktualnej kwoty w formularzu, brak przeładowania, zachowanie notatek i obu CTA. Osobno fallback bez JavaScript.
- **0 naruszeń axe** w czterech stanach kalkulatora i ścieżce e-commerce na obu szerokościach; obsługa klawiaturą działa. **0 błędów JS i nieoczekiwanych błędów konsoli**, brak poziomego przewijania. Podglądy obejrzano.
- Formularze testowane z lokalnie przechwyconą wysyłką; żadne dane testowe nie zostały dostarczone do usług zewnętrznych.
- `python tests/quote-static.py`: **PASS** — również pełne porównanie HTML poza kalkulatorem i niezmienności panelu e-commerce; **0 niedziałających lokalnych linków**.
- `git diff --check`: **PASS**.

Artefakty: `C:/materiały marketing/wycena-trzy-pola-qa/390-calculator.png`, `1440-calculator.png`, pełne sekcje `*-section.png` oraz `browser-report.json`. Audyt axe i klawiatury nie zastępuje pełnej oceny wszystkich czytników ekranu.

Zmiany obejmują tylko moduły i style kalkulatora, jego sekcję HTML, powiązane trzy pliki testów i ten raport — łącznie 9 plików. Przygotowano do przeglądu, bez merge i publikacji.

---

## Historyczny raport PR #31 — sześć pól

Weryfikacja: **7 grudnia 2026**. Baza: `main`, commit `174c1ec7abb05b63bc367bc10989e212b01b641b`. Gałąź: `codex/kalkulator-wolumen`. Zmiany tylko do przeglądu w draft PR, bez merge i publikacji. Ten dokument zastępuje opis wyceny ograniczonej do bazy i kadr z [raportu PR #29](../kalkulator-ux-2027/README.md).

## Wynik i zasady

Kalkulator na istniejącym adresie `ksiegowosc-spolka-z-oo.html#kalkulator-wyceny` liczy:

```text
dokumenty przeliczeniowe = krajowe + 2 × UE + 5 × poza UE + bank / 2 + różnice kursowe / 4
miesięcznie netto = cena pakietu dla ustalonego wolumenu + osoby kadrowe × 75 zł
```

Sześć niezależnych pól ma suwaki oraz możliwość dokładnego wpisania liczby. Pole krajowe obejmuje tylko krajowe dokumenty sprzedaży i zakupu. Dokumenty UE, import spoza UE, bank i różnice kursowe wpisuje się wyłącznie w ich własnych kategoriach. Interfejs wyjaśnia to przy polach. Wynik pokazuje wszystkie pięć przeliczeń, sumę dokumentów, próg, cenę pakietu, kadry i orientacyjną sumę miesięczną. Zmiana CIT, pakietu lub dowolnej liczby aktualizuje wynik od razu.

Każda kategoria trafia do sumy raz. W obliczeniach stosujemy całkowite ćwiartki dokumentu oraz całkowite grosze. Nie zaokrąglamy wolumenu przed wyborem progu. Stawki nadwyżki dają całkowite grosze także dla 0,25 dokumentu.

| Dokumenty przeliczeniowe / mies. | Start | Rozwój | Strategia |
|---|---:|---:|---:|
| 0–20 | 900 zł | 1400 zł | 2500 zł |
| Powyżej 20 do 50 | 1300 zł | 1900 zł | 2900 zł |
| Powyżej 50 do 100 | 1700 zł | 2400 zł | 3400 zł |
| Powyżej 100 do 150 | 2200 zł | 2900 zł | 3900 zł |
| Powyżej 150 do 200 | 2700 zł | 3400 zł | 4400 zł |
| Powyżej 200 do 250 | 3200 zł | 3900 zł | 4900 zł |
| Powyżej 250 do 300 | 3700 zł | 4400 zł | 5400 zł |
| Powyżej 300 do 350 | 4200 zł | 4900 zł | 5900 zł |
| Powyżej 350 do 400 | 4700 zł | 5400 zł | 6400 zł |
| Powyżej 400 | 4700 zł + 6,20 zł × nadwyżka | 5400 zł + 7,20 zł × nadwyżka | 6400 zł + 8,20 zł × nadwyżka |

Wszystkie kwoty netto. Przedziały opisano jako „powyżej… do…”, aby obejmowały także ułamki, np. 20,25 kwalifikuje się do drugiego progu. Nadwyżka to wyłącznie liczba dokumentów ponad 400. **Właściciel potwierdził 7 grudnia 2026: „Cena progu 351–400 + stawka za nadwyżkę ponad 400”.** Nie mnożymy całego wolumenu przez stawkę i nie dodajemy drugi raz ceny początkowej pakietu.

Przykłady zweryfikowane testami:

| Dane | Dokumenty przeliczeniowe | Pakiet i miesięczny wynik |
|---|---:|---|
| 20 krajowych + 10 UE + 5 poza UE + 40 operacji + 8 różnic | 87 | Start 1700 zł / Rozwój 2400 zł / Strategia 3400 zł |
| Jak wyżej, dodatkowo 5 osób kadrowych | 87 | Rozwój 2775 zł; osobno opłata roczna 1400 zł |
| 500 krajowych + 1000 operacji | 1000 | Start 8420 zł / Rozwój 9720 zł / Strategia 11320 zł, przed kadrami |
| 400 krajowych + 1 operacja + 1 różnica | 400,75 | Start 4704,65 zł |

Pozostałe reguły zachowane:

- Tylko spółka z o.o. otrzymuje automatyczną wycenę; SA, PSA, komandytowa, jawna i inne formy kierują do konsultacji. Interfejs nadal jasno określa zakres sp. z o.o. i udostępnia odnośnik do kontaktu dla pozostałych form; silnik odrzuca ich automatyczną wycenę również przy bezpośrednim wywołaniu.
- Estoński CIT automatycznie podnosi Start do Rozwój i blokuje Start; bez osobnej dopłaty. Planowane wdrożenie i nieznana forma opodatkowania zachowują dotychczasowe reguły konsultacji.
- E-commerce pozostaje w osobnym panelu i dotychczasowej ścieżce indywidualnej wyceny, bez kalkulacji transakcyjnej.
- Opłata roczna pozostaje **900 / 1400 / 2500 zł**, według podstawowej ceny pakietu obowiązującego w grudniu. UI zakłada zachowanie wybranego pakietu do grudnia; silnik testuje też zmianę pakietu grudniowego. Wolumen miesięczny, kadry i inne zmienne dodatki nie podnoszą tej opłaty. Nie dodajemy jej do miesięcznego wyniku.
- KRS osobno, indywidualnie. Nadal `null`: przelewy, KRS, dodatkowe rozliczenia zagraniczne, dodatkowe raporty, wdrożenie estońskiego CIT, OSS poza zakresem pakietu i inne usługi. Jeśli silnik otrzyma wybór dodatkowej niezatwierdzonej usługi miesięcznej, `monthlyTotal` pozostaje `null`, a znane kwoty są odrębne od pozycji do wyceny.
- Po kliknięciu „Poproś o indywidualną wycenę” formularz pokazuje pakiet i kwotę. Klient może rozwinąć szczegóły, odznaczyć wycenę i wpisać własne uwagi. Zmiana pakietu aktualizuje dołączoną wycenę. Przy wysyłce pole `message` łączy uwagi z jedną aktualną wyceną.

## Architektura i walidacja

- `assets/js/quote-config.mjs`: jedyne źródło publicznego cennika, przeliczników, etykiet, zakresów suwaków i niezatwierdzonych parametrów.
- `assets/js/quote-engine.mjs`: obliczenia bez DOM, wybór progu, nadwyżka, kadry, roczne zamknięcie, ograniczenia form prawnych/CIT i podsumowanie.
- `assets/js/quote-ui.mjs`: generowanie sześciu pól, wynik na żywo, czytelne równania, aria-live i przekazanie tekstu do kontaktu. Karty pakietów pokazują ceny **od**, dotyczące pierwszego progu; wybrana cena wolumenu znajduje się w wyniku.
- `ksiegowosc-spolka-z-oo.html` i `assets/css/quote-calculator.css`: rozbudowany wynik z osobną sekcją przeliczeń i opłatą roczną. Układ ciągle jednostronicowy; bez kroków i nowych integracji.

Zakresy suwaków: krajowe 0–500, UE 0–100, poza UE 0–100, bank 0–1000, różnice 0–200, osoby 0–50. To wygodne skale interfejsu, a nie limity ceny czy maksymalne wartości pól. Pola liczbowe nie mają `max`; liczby ponad skalą są zachowywane w obliczeniu i wiadomości.

Puste pole = 0. Ujemne, ułamkowe liczby wejściowe, zapis wykładniczy, niepełna/nieprawidłowa wartość i przepełnienie dokładnej arytmetyki blokują wynik oraz CTA, z komunikatem przy odpowiednim polu. Ułamki powstają wyłącznie z przeliczników banku i różnic kursowych. Nie są zaokrąglane do pełnych dokumentów.

## Testy i faktyczne wyniki

### Silnik

`node --test tests/quote-engine.test.mjs` — **105/105 PASS**.

Wszystkie dziewięć granic 20, 50, 100, 150, 200, 250, 300, 350, 400 dla trzech pakietów, każda z wartościami granica + 0 / 0,25 / 0,5 / 0,75 / 1 (135 sprawdzeń progów). Wszystkie przeliczniki osobno i razem, nadwyżka, brak podwójnego liczenia, kadry 0/1/2/5/30, roczne zamknięcie i zmiana pakietu grudniowego, KRS i niezatwierdzone usługi, legal forms, CIT, błędne wartości i przepełnienia. Regresja 500 krajowych + 1000 bankowych sprawdzona dla każdego pakietu, z kadrami i bez w testach przeglądarkowych.

### Przeglądarka, mobile i desktop

`node tests/quote-browser.cjs` — **PASS**, Chrome przez Playwright, **390 × 1000 i 1440 × 1000 px**.

Na każdej szerokości: 81 sprawdzeń progów (granica, +0,25, +1), 15 scenariuszy kadr, wszystkie kategorie, przykład 87 dokumentów, regresja 1000 dokumentów i cena ponad 400, oba CIT, sześć form prawnych, suwaki z klawiatury, liczby ponad skalą, puste i błędne wartości, aktualizacja bez przeładowania, podgląd przeliczeń i edytowalne uwagi oraz obydwa CTA. Osobno sprawdzono działanie bez JavaScript.

**0 błędów JavaScript, 0 nieoczekiwanych błędów konsoli, 0 automatycznych wysyłek.** Trzy jawnie testowane wysyłki formularzy na szerokość były przechwytywane lokalnie: spółka — sukces, e-commerce — kontrolowany błąd i ponowne powodzenie. Żadne dane testowe nie zostały wysłane do Web3Forms ani innych usług.

### Dostępność

**0 naruszeń axe** w pięciu stanach kalkulatora (początkowy, estoński CIT, ponad skalą, błędny, końcowy) oraz w ścieżce e-commerce, na każdej szerokości. Reguły WCAG 2 A/AA i 2.1 AA. Sprawdzone natywne kontrolki, widoczny fokus, etykiety, aria-invalid, aria-live, obsługa radia/suwaków klawiaturą i brak poziomego przewijania. Podglądy obu szerokości obejrzano. To audyt automatyczny i kontrole klawiatury, nie certyfikacja zgodności wszystkich stron i czytników ekranu.

### SEO, formularze i integracje

`python tests/quote-static.py` — **PASS**, porównanie do `174c1ec7`. Canonical, meta title/description/robots, H1, JSON-LD, skrypty wykonywalne, formularze kontaktowe, linki Bookings, strony ofertowa i e-commerce, sitemap, robots, główny JS, kontakt JS oraz wspólne style e-commerce — bez zmian. **0 niedziałających lokalnych linków**, brak wewnętrznych stawek e-commerce w publicznym kodzie. Istniejący kalkulator podatkowy nietknięty. GA4, GTM, Ads, Web3Forms, Bookings i GrowthOS nie zostały zmienione; testy zewnętrzne żądania izolują zamiast wykonywać je na produkcji.

`git diff --check` — **PASS**.

Artefakty lokalne: `C:/materiały marketing/wycena-wolumen-qa/browser-report.json`, `1440-calculator.png`, `390-calculator.png`, `390-live-viewport.png` oraz podglądy ścieżki e-commerce. Zrzuty przedstawiają Rozwój, 87 dokumentów przeliczeniowych i 5 osób: 2775 zł miesięcznie oraz osobno 1400 zł rocznie.

## Generator autonomiczny — tylko odczyt

Sprawdzono `C:/materiały marketing/ofertowanie/offerGenerator.js` oraz `generator-ofert.html`. Żadnego z nich nie uruchamiano ani nie modyfikowano. Sumy SHA-256 przed i po implementacji są identyczne:

```text
offerGenerator.js     569B2984084EDB6885B6D1D52FC7CBB6851AC1D14B3BFEA6B4C5B954E066402E
generator-ofert.html  A285009362102F7C09902AE8BE5CCC6099A029516C688412B5B05EB3C4692E45
```

| Obszar | Dostępny generator | Kalkulator WWW |
|---|---|---|
| Powyżej 400 | Stawki jako tekst; brak liczbowego wzoru. `computeSummary` w HTML odsyła do analizy wolumenu; JS drukuje tabelę. | Po wyjaśnieniu właściciela: cena ostatniego progu + stawka tylko za nadwyżkę. |
| Pierwszy próg | Rozwój 1900 zł, Strategia 2900 zł | Aktualne zatwierdzone 1400 / 2500 zł. Start 900 zł. |
| Pozostałe progi do 400 | Wartości zgodne z nową tabelą | Zastosowano podaną tabelę. |
| Kadry | Starsze 50 / 70 zł i podział zakresów | Jedna liczba osób × 75 zł. |
| Roczne rozliczenie | Najwyższy miesięczny wolumen, minimum 700 zł; osobna historyczna opłata kadrowa | Zachowana obecna reguła WWW: podstawowa cena pakietu grudniowego, bez wolumenu i kadr. |
| Zakres pakietów | Stary opis m.in. uwzględnia estoński CIT w Start i sprawozdania w opisie księgowości | Zachowano zatwierdzone reguły WWW: estoński CIT minimum Rozwój, roczne zamknięcie osobno. |

Rozbieżności udokumentowano; nie migrowano generatora ani historycznych rabatów do kalkulatora WWW. Brak niezatwierdzonych parametrów dotyczących samego wolumenu. Przed publikacją pozostaje przegląd i akceptacja właściciela; PR nie jest scalany ani wdrażany automatycznie.

## Zmienione pliki

1. `assets/js/quote-config.mjs`
2. `assets/js/quote-engine.mjs`
3. `assets/js/quote-ui.mjs`
4. `assets/css/quote-calculator.css`
5. `ksiegowosc-spolka-z-oo.html`
6. `tests/quote-engine.test.mjs`
7. `tests/quote-browser.cjs`
8. `tests/quote-static.py`
9. `docs/wycena-wolumen/README.md`
10. `docs/kalkulator-ux-2027/README.md` — odnośnik do aktualnego modelu; stary raport zachowany jako historia PR #29.
