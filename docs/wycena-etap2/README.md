# Kalkulator księgowości i indywidualna wycena e-commerce

> Raport historyczny etapu 2 / PR #28. Aktualną rewizję jednostronicowego interfejsu i zmianę jednostki bankowej na pojedyncze operacje opisuje [raport UX 2027](../kalkulator-ux-2027/README.md).

Zmiana przygotowana do akceptacji właściciela. Nie stanowi zgody na publikację. Bazowy main `da2e9c3b6aaeec9e28184082c8bed99542784d0d`, gałąź `codex/kalkulator-wyceny-etap2`.

## Architektura

- Kalkulator jest sekcją `ksiegowosc-spolka-z-oo.html#kalkulator-wyceny`. Nie powstał nowy landing ani nowy URL indeksowany w sitemapie.
- `assets/js/quote-config.mjs` zawiera zatwierdzone publiczne ceny, zakresy, opcje i jawnie niezatwierdzone parametry.
- Reguła `automaticQuoteLegalForms` dopuszcza do wyceny pakietowej wyłącznie `zoo`. SA, PSA, spółka komandytowa, jawna i inne formy przechodzą do indywidualnej konsultacji bez kwot pakietowych w wyniku i wiadomości. E-commerce nadal korzysta z osobnej ścieżki indywidualnej wyceny, niezależnie od formy prawnej.
- `assets/js/quote-engine.mjs` zawiera czyste funkcje walidacji, kwalifikowania do ścieżki, obliczeń i podsumowania. Można je testować bez przeglądarki.
- `assets/js/quote-ui.mjs` prowadzi przez pięć kroków, pokazuje wynik i na żądanie klienta przenosi podsumowanie do istniejącego pola wiadomości. Wcześniejszy tekst pozostaje zachowany. Ponowne przekazanie nie powiela podsumowania.
- `assets/css/quote-calculator.css` zawiera style ograniczone do nowych sekcji, w istniejących barwach marki.
- Kalkulator nie wysyła żądań, nie przechowuje danych w storage, nie dopisuje ich do URL ani do zdarzeń analitycznych. Dopiero świadome wysłanie istniejącego formularza kontaktowego używa obecnej integracji Web3Forms.
- Bez JavaScript widoczny jest odnośnik do formularza. Interaktywny formularz wyceny pozostaje ukryty i nieaktywny, żeby nie wysłać danych przypadkowo.

## Reguły wyceny

| Element | Reguła |
|---|---|
| Automatyczna wycena pakietów | Wyłącznie dla spółek z o.o.; SA, PSA, komandytowa, jawna i inne formy wymagają indywidualnej konsultacji i wyceny |
| Start / Rozwój / Strategia | Baza 900 / 1400 / 2500 zł netto miesięcznie dla sp. z o.o. |
| Klasyczny CIT 9% i 19% w sp. z o.o. | Dostępne wszystkie pakiety |
| Bieżący estoński CIT | Minimum Rozwój, bez dodatkowej opłaty |
| Planowane przejście | Orientacyjny bieżący zakres, analiza i wdrożenie do indywidualnej wyceny; po przejściu minimum Rozwój |
| Nieznane opodatkowanie | Konsultacja, bez automatycznej ceny |
| E-commerce, w tym model mieszany | Indywidualna ścieżka, bez wyniku cenowego |
| Kadry | 75 zł netto miesięcznie za osobę objętą obsługą, niezależnie od rodzaju umowy; liczba osób odpowiada czynnościom kadrowo-płacowym w typowym miesiącu |
| VAT OSS | Standardowy uzgodniony zakres w Rozwoju i Strategii; w Start indywidualna wycena lub zmiana pakietu |
| Opłata roczna | Jedna opłata według bazowego pakietu w grudniu, 900 / 1400 / 2500 zł netto |
| Podstawa rocznej opłaty | Wyłącznie pakiet; bez e-commerce, kadr, przelewów, nadwyżek dokumentów i usług zmiennych |
| Zakres opłaty rocznej | Standardowe zamknięcie, przygotowanie SF oraz CIT-8 lub CIT-8E |
| Złożenie SF w KRS | Osobno płatne, cena do uzgodnienia |

Przy obecnym stanie zatwierdzeń `monthlyTotal` pozostaje `null`. Wynik pokazuje bazę, wycenione dodatki i **sumę wycenionych składników**, a następnie wskazuje brakujące elementy. Ta suma nie jest pełną ofertą ani gwarantowaną ceną. Nawet przy zerowej liczbie dokumentów nie zakładamy niezatwierdzonego limitu pakietu. Rentowność konkretnej obsługi musi zostać sprawdzona przy indywidualnej ofercie.

## Parametry niezatwierdzone

W konfiguracji jako `null` pozostają limity dokumentów i stawki nadwyżek każdego pakietu oraz parametry obsługi wyciągów/rachunków bankowych, realizacji przelewów, KRS, dodatkowych rozliczeń zagranicznych, raportów, wdrożenia estońskiego CIT, VAT OSS poza zakresem pakietu i innych usług. Samo ustawienie cen w przyszłości wymaga także świadomej zmiany reguł i testów; kod obecnie zawsze kieruje te pozycje do wyceny.

Liczba rachunków jest informacją o skali. Nie tworzy automatycznej opłaty za rachunek. Liczymy całe wyciągi jako dane wejściowe; nie pytamy o każdą pozycję bankową. Wewnętrzny sposób przeliczania, historyczne parametry e-commerce, metodologia progresywna i zasady unikania podwójnego liczenia pozostają w oddzielnej dokumentacji właściciela poza repozytorium i artefaktem strony.

## E-commerce

`ksiegowosc-ecommerce.html#indywidualna-wycena` prowadzi do istniejącego formularza. Siedem rozwijanych grup obejmuje charakter działalności i CIT, rynki/OSS/IOSS/fulfillment, platformy, systemy i eksporty, wolumen, płatności/uzgadnianie wypłat oraz dodatkowy zakres. Informacja o fakturach B2B zapobiega traktowaniu faktury do zamówienia jako drugiej transakcji.

Osobny blok wymienia pięć próbek raportów. Prosimy o anonimizację i późniejsze przekazanie uzgodnionym bezpiecznym kanałem. Nie ma uploadu, żądania haseł, tokenów, danych kart ani dostępów do systemów. Nie ma publicznych stawek za zamówienie, wzoru transakcyjnego ani automatycznego rabatu wolumenowego. Dotychczasowe artykuły i linki do nich zachowano.

## Spójność pakietów i SEO

Usunięto sprawozdanie z miesięcznego zakresu Start, opisano osobną opłatę roczną i KRS. Rozwój jednoznacznie obejmuje miesięczny KPI; Strategia miesięczny raport, controlling i comiesięczne spotkanie. Zaktualizowano stawki kadr, zakres estońskiego CIT i odnośniki do nowych sekcji. Odpowiedzi FAQ i JSON-LD dodano w tej samej treści. Poprawiono też wzmianki na stronach usług B2B, zewnętrznego działu finansowego, w dwóch powiązanych artykułach i `llms.txt`.

Adresy URL, canonicale, title, H1, opisy meta, robots i sitemap pozostają bez zmian. Zachowano komunikat, że przejęcie bieżącej obsługi od stycznia 2027 nie obejmuje SF/CIT-8 za 2026.

Istniejące skrypty wykonawcze, pola i endpointy formularzy, GA4/GTM/Ads, Bookings, GrowthOS oraz CRM nie są zmieniane. Zmienione teksty etykiety, podpowiedzi i opisu formularza e-commerce nie zmieniają jego kontraktu przesyłania danych.

## Testy reguł cenowych

Wynik wykonanej weryfikacji — 55/55 testów logiki i spójności stawek, oba widoki przeglądarkowe (390 i 1440 px), brak błędów konsoli aplikacji, brak naruszeń axe A/AA w nowych sekcjach, działający wariant bez JS. Kontrola statyczna ośmiu zmienionych stron HTML przeszła, bez niedziałających lokalnych linków i kotwic, również między katalogami. `git diff --check` bez błędów. W teście błędu formularza oczekiwana odpowiedź HTTP 400 jest lokalną symulacją.

`node --test tests/quote-engine.test.mjs` — 55 testów. Klasyczny CIT i trzy pakiety, estoński CIT i blokada Start, przejście, konsultacja, e-commerce/mieszany model, kadry, wyciągi, nieznane stawki, OSS, zagranica, roczna opłata i zmiana pakietu w grudniu, KRS, nieprawidłowe wejście i przepełnienie liczb.

## Testy form prawnych i potwierdzonej stawki kadrowej

Wszystkie sześć form prawnych sprawdzane jest z każdym pakietem i każdą opcją CIT. Jedynie sp. z o.o. otrzymuje kwoty pakietowe, z zachowaniem wcześniejszych reguł estońskiego CIT i konsultacji przy nieznanym opodatkowaniu. Pozostałe formy nie otrzymują ceny bazowej, sumy ani opłaty rocznej nawet przy przekazaniu wcześniej wybranego pakietu bezpośrednio do modułu obliczeń. Osobna macierz sprawdza indywidualną ścieżkę e-commerce dla każdej formy.

Test spójności potwierdza jedną stawkę 75 zł netto za osobę, jeden wspólny licznik osób objętych obsługą w typowym miesiącu oraz spójność konfiguracji, kalkulatora, opisu usług, FAQ i JSON-LD. Ceny i pozostałe reguły kalkulatora pozostają bez zmian.

## Testy mobile i desktop

`node tests/quote-browser.cjs` wymaga Playwright i `@axe-core/playwright` dostępnych dla Node. Weryfikacja wykorzystuje rzeczywisty silnik Chromium/Chrome. Pliki strony są dostarczane z lokalnego katalogu przez przechwytywanie żądań. Nie wymaga publikacji ani uruchamiania serwera. Dostępne zmienne środowiskowe `QUOTE_BROWSER_CHANNEL` (np. `chrome`) i `QUOTE_TEST_OUTPUT` (katalog zrzutów i raportu).

Test obejmuje 390 i 1440 px, każdy krok i wynik, brak poziomego przewijania, WCAG A/AA nowych sekcji przez axe, błędne liczby, wybór pakietów, przejście na estoński CIT, konsultację, e-commerce, przekazanie podsumowania, zachowanie wcześniejszej wiadomości i brak duplikatów. Sprawdza wszystkie sześć form prawnych, pomijanie kroków cenowych dla form innych niż sp. z o.o., powrót do wyceny po wyborze sp. z o.o. oraz usunięcie starych kwot z podsumowania i wiadomości po zmianie formy prawnej. Sprawdza też wariant bez JS.

## Testy formularzy i integracji

Test przeglądarkowy przechwytuje wszystkie zewnętrzne żądania. Web3Forms odpowiada lokalną atrapą sukcesu lub błędu. Sprawdzane są wymagane pola, zgoda, treść przesyłanej wiadomości, źródło zapytania, potwierdzenie i zachowanie danych po błędzie. Nie wysłano rzeczywistych zapytań i nie wykonano rezerwacji. Test nie jest potwierdzeniem dostarczania maili ani działania zewnętrznych usług na produkcji.

## Testy SEO i linków

`python tests/quote-static.py` porównuje diff z bazowym commitem, sprawdza poprawność JSON-LD i nowych/zmienionych odpowiedzi FAQ, unikalność ID, lokalne linki i kotwice, niezmienione metadane oraz kontrakty skryptów i formularzy. Potwierdza brak ujawnienia wewnętrznych stawek w publicznym kodzie. Zewnętrzne adresy istniejących integracji pozostają identyczne; nie wykonuje testowej wysyłki do produkcji.

## Pliki zmienione

Nowe moduły i style

- `assets/js/quote-config.mjs`
- `assets/js/quote-engine.mjs`
- `assets/js/quote-ui.mjs`
- `assets/css/quote-calculator.css`

Treści

- `oferta.html`
- `ksiegowosc-spolka-z-oo.html`
- `ksiegowosc-ecommerce.html`
- `ksiegowosc-cit-estonski-online.html`
- `ksiegowosc-firm-uslugowych.html`
- `zewnetrzny-dzial-finansowy.html`
- `blog/ile-kosztuje-ksiegowosc-spolki-z-oo.html`
- `blog/marza-cash-flow-ecommerce.html`
- `llms.txt`

Testy i dokumentacja

- `tests/quote-engine.test.mjs`
- `tests/quote-browser.cjs`
- `tests/quote-static.py`
- `docs/wycena-etap2/README.md`

## Przed publikacją

1. Właściciel akceptuje zakresy, podsumowanie, komunikat o brakujących elementach ceny i obsługę zapytań e-commerce.
2. Jeżeli mają pojawić się pełne automatyczne ceny, zatwierdza limity, stawki i warunki opłacalności. Do tego czasu pozostaje indywidualna wycena.
3. Pracownia ustala konkretny bezpieczny kanał przekazywania próbek po pierwszym kontakcie i zakres miesięcznego KPI dla klienta.
4. Lokalny stary generator ofert wymaga osobnej migracji przed ponownym użyciem. Nie jest źródłem obecnego kalkulatora i nie został zmieniony.
5. Publikacja i merge wymagają osobnej decyzji właściciela. GitHub Pages jest skonfigurowane z `main` i katalogu `/`; ta gałąź nie jest źródłem publikacji.
