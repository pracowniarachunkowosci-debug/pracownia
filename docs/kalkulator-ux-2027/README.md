# Jednostronicowy kalkulator — UX revision 2027

> Raport historyczny PR #29. Aktualny model uwzględniający przeliczniki i pełną wycenę wolumenu opisuje [raport z 7 grudnia 2026](../wycena-wolumen/README.md).

Weryfikacja: 5 grudnia 2026. Baza: aktualny `main` po scaleniu PR #28, commit `0959ea9e81b4899e093b65e8ab836adb18abbeb0`. Gałąź: `codex/kalkulator-jeden-widok-2027`. Zmiana przygotowana wyłącznie do przeglądu w draft PR; bez merge i publikacji.

## Zakres i obsługa

Pięć kroków zastępuje jeden ciągły widok: dwa warianty CIT, trzy poziomy raportowania oraz trzy suwaki z polami liczbowymi. Każda zmiana od razu aktualizuje wynik. Nie ma przycisków Dalej/Wstecz, paska postępu ani pól kwalifikacyjnych. Puste pole liczby oznacza zero; błędna wartość blokuje wynik i przekazanie podsumowania.

Na desktopie pola i wynik są obok siebie. Na telefonie widok przewija się pionowo, a suma znanych składników pozostaje przyklejona pod nawigacją. Wszystkie ustawienia są na tej samej stronie; nie ma kolejnych ekranów kreatora.

Zakres kalkulatora jest jawnie ograniczony do spółek z o.o. Inne formy prawne, pytania o opodatkowanie i planowane przejście na estoński CIT kierujemy do obecnego kontaktu. E-commerce ma osobny, kremowy panel z wyraźnym CTA do dotychczasowej ścieżki. Silnik nadal odrzuca automatyczną wycenę innych form prawnych oraz nie wycenia e-commerce, jeżeli otrzyma taki kontekst.

## Dopracowanie panelu e-commerce i nagłówka — PR #29

Korekta UX na tej samej gałęzi, względem `59d569f85a9fbc2b16f020149f9129b3fa5152e0`. Zwykły link zastąpiono kompaktowym panelem nad polami kalkulatora: kremowe tło, żółty akcent, nagłówek i treść dostarczone przez właściciela oraz granatowy CTA „Poproś o indywidualną wycenę e-commerce”. Panel znajduje się wewnątrz istniejącej kotwicy `#kalkulator-wyceny`, więc jest widoczny także po wejściu przez dotychczasowy odnośnik do kalkulatora. Działa również bez JavaScript.

Na desktopie tekst jest po lewej, a przycisk po prawej. Na telefonie przycisk znajduje się pod tekstem i wypełnia szerokość panelu. Wyrażenie „e-commerce” nie rozdziela się między wierszami. Nowy nagłówek pakietów: „Jaki zakres współpracy Cię interesuje?”. Ceny i opisy pakietów pozostają takie same.

### Widoczność panelu i oba CTA

`node tests/quote-browser.cjs` — **PASS, 390 i 1440 px** po końcowej korekcie tekstu przycisku. Dodano sprawdzenie widoczności panelu, nagłówka i CTA, położenia nad polami kalkulatora, układu desktop/mobile, pełnej szerokości przycisku mobilnego i jego dostępności z klawiatury. Sprawdzono dokładny `href` oraz rzeczywiste przejście do `ksiegowosc-ecommerce.html#indywidualna-wycena`, także bez JavaScript. CTA kalkulatora nadal przekazuje edytowalne podsumowanie bez automatycznej wysyłki. Pozostałe scenariusze przeglądarkowe przeszły; **0 naruszeń axe, 0 błędów JavaScript i 0 nieoczekiwanych błędów konsoli**.

Pomiar geometrii testu wykonuje się w jednej klatce, aby przewijanie do kotwicy nie powodowało fałszywego porównania pozycji elementów z różnych chwil.

### Niezmienność cen, SEO i integracji

`node --test tests/quote-engine.test.mjs` — **65/65 PASS**. Porównanie z `59d569f` potwierdza brak jakichkolwiek zmian w `quote-config.mjs`, `quote-engine.mjs` i `quote-ui.mjs`. `python tests/quote-static.py` — **PASS**: formularze, SEO, JSON-LD, skrypty integracji, strona docelowa e-commerce i jej style zachowane; **0 niedziałających lokalnych linków**. `git diff --check` — **PASS**.

Korekta obejmuje tylko 4 pliki: `ksiegowosc-spolka-z-oo.html`, `assets/css/quote-calculator.css`, `tests/quote-browser.cjs` i ten raport. Podglądy oraz `browser-report.json` zapisano w lokalnym katalogu `wycena-ux2027-panel-qa`; pełne widoki to `1440-calculator.png` i `390-calculator.png`, dodatkowo oba zbliżenia `*-ecommerce-panel.png`. Bez merge i publikacji.

## Architektura i reguły

- `quote-config.mjs`: centralne ceny, etykiety, minimum Rozwój dla estońskiego CIT, niezatwierdzone stawki, zakresy suwaków i komunikat o indywidualnej wycenie wolumenu.
- `quote-engine.mjs`: walidacja, obliczenia bez DOM, roczna opłata i tekst podsumowania. `monthlyTotal` pozostaje `null`, ponieważ znana jest tylko część kosztu.
- `quote-ui.mjs`: natywne radio, range i number; aktualizacja przez `input`/`change`, komunikat dla czytników ekranu, bezpieczne renderowanie tekstu i przekazanie do istniejącego edytowalnego pola wiadomości.
- `quote-calculator.css`: responsywny układ w granacie, bieli i żółci. Style wspólnej ścieżki e-commerce zachowane.
- `ksiegowosc-spolka-z-oo.html#kalkulator-wyceny`: ten sam URL i punkt wejścia, jeden główny przycisk „Poproś o indywidualną wycenę”.

| Składnik | Reguła |
|---|---|
| Start / Rozwój / Strategia | 900 / 1400 / 2500 zł netto miesięcznie |
| Klasyczny CIT | Wszystkie trzy pakiety |
| Estoński CIT | Start niedostępny; wybór estońskiego CIT przy Start automatycznie ustawia Rozwój; bez dopłaty |
| Kadry | Jedna liczba osób × 75 zł netto; bez podziału umów i dodatkowego checkboxa |
| Dokumenty | Razem sprzedażowe i zakupowe, bez operacji bankowych; bez automatycznej dopłaty |
| Bank | Pojedyncze operacje; bez liczby wyciągów/rachunków i bez przelicznika na dokumenty |
| Suma znanych składników | Wyłącznie baza pakietu + kadry; nigdy pełna cena księgowości |
| Opłata roczna | Baza wybranego pakietu, przy założeniu utrzymania go w grudniu; bez kadr i dodatków zmiennych |
| KRS | Osobno płatne, indywidualna wycena |

Skale suwaków: dokumenty 0–500, operacje 0–1000, osoby 0–50, krok 1. To wyłącznie zakres wygodnego przesuwania, a nie limit pakietu ani maksymalny wolumen klienta. Pola liczbowe nie mają `max`; większa liczba pozostaje w wyniku i wiadomości, a suwak zatrzymuje się na końcu skali. Zachowana jest ochrona przed ułamkami, liczbami ujemnymi, nieprawidłowym zapisem i przepełnieniem obliczeń.

Niezatwierdzone wartości nadal są `null`: limity i nadwyżki dokumentów każdego pakietu, obsługa operacji bankowych, przelewy, KRS, dodatkowe rozliczenia zagraniczne i raporty, wdrożenie estońskiego CIT, OSS poza zakresem pakietu oraz inne usługi. Nie są zamieniane na zero. Usunięcie pytań o dodatki z interfejsu nie zmienia wcześniejszych zasad ich indywidualnej wyceny.

Stały komunikat wyniku:

> Ostateczna cena obsługi dokumentów i operacji bankowych zależy od ich wolumenu i organizacji procesu. Potwierdzimy ją po analizie zakresu.

## Testy obliczeń

`node --test tests/quote-engine.test.mjs` — **65/65 PASS**, 0 pominiętych, 0 błędów.

Obejmuje oba warianty CIT, wszystkie pakiety, blokadę Start także przy ominięciu interfejsu, 6 form prawnych, e-commerce, brakujące stawki, puste pola, nieprawidłowe dane, wartości ponad skalą i ochronę arytmetyki. Zachowane testy reguł dodatkowych usług i zmiany pakietu grudniowego.

Rzeczywiste sumy znanych składników, netto / miesiąc; identyczne wyniki potwierdzone w przeglądarce przy obu szerokościach:

| Osoby | Kadry | Start | Rozwój | Strategia |
|---:|---:|---:|---:|---:|
| 0 | 0 zł | 900 zł | 1400 zł | 2500 zł |
| 1 | 75 zł | 975 zł | 1475 zł | 2575 zł |
| 2 | 150 zł | 1050 zł | 1550 zł | 2650 zł |
| 5 | 375 zł | 1275 zł | 1775 zł | 2875 zł |
| 30 | 2250 zł | 3150 zł | 3650 zł | 4750 zł |

Roczna opłata pozostaje odpowiednio 900 / 1400 / 2500 zł niezależnie od kadr i wolumenu.

## Testy mobile 390 px i desktop 1440 px

`node tests/quote-browser.cjs` — **PASS dla obu szerokości**, Chrome headless, wysokość viewportu 1000 px; przy 390 px włączona emulacja mobilna i dotyku.

- 3 suwaki + 3 pola liczbowe, jedna liczba osób; wynik aktualizuje się po wpisaniu, bez zatwierdzania kroku lub opuszczania pola.
- 15 kombinacji pakiet/osoby na każdej szerokości; przełączanie CIT i pakietów, zmiana opłaty rocznej i brak podwójnego naliczenia.
- Dokumenty/operacje: 0/0, 1/2, 120/300, 500/1000 i 5001/10001; brak dopłat lub przeliczania operacji na dokumenty.
- Dla wszystkich suwaków: Home/End/strzałka, edycja ponad maksimum skali, zachowanie liczby, pusty wpis jako zero, blokada wartości ujemnych, ułamków, zapisu wykładniczego, niedokończonego wpisu i przekroczenia bezpiecznej arytmetyki.
- Klawiatura przełącza radio i suwaki; wynik ogłaszany przez `role=status`; etykiety i komunikaty błędów połączone z kontrolkami.
- Axe: **0 naruszeń** dla tagów WCAG 2 A/AA i 2.1 AA w 5 stanach kalkulatora na obu szerokościach oraz w ścieżce e-commerce. To automatyczny audyt z testem klawiatury, nie pełna certyfikacja dostępności.
- **0 poziomego przepełnienia**, **0 błędów JavaScript** i **0 nieoczekiwanych błędów konsoli**. Oczekiwany lokalnie symulowany HTTP 400 formularza został odróżniony od błędów aplikacji.
- Widoczny mobilny subtotal pozostaje poniżej istniejącego nagłówka, bez zasłaniania przez nawigację. Bez JavaScript dostępny jest link do kontaktu, a nieaktywny kalkulator pozostaje ukryty.

Podglądy generowane przez test: `1440-calculator.png`, `390-calculator.png`, `390-live-viewport.png` oraz oba widoki e-commerce. Zrzuty całej sekcji chowają wyłącznie nawigację strony na czas fotografowania; zrzut mobilnego viewportu pokazuje rzeczywistą nawigację. Artefakty lokalne i JSON z wynikami: katalog `QUOTE_TEST_OUTPUT`.

## Test przekazania do kontaktu

Podsumowanie przenosi się dopiero po kliknięciu CTA. Wiadomość pozostaje edytowalna. Test potwierdza zachowanie wcześniej wpisanego tekstu, brak duplikatu przy ponownym kliknięciu i zastąpienie niezmienionego podsumowania po zmianie pakietu. Tekst użytkownika nie jest interpretowany jako HTML.

**0 automatycznych wysyłek.** Dotychczasowy formularz wymaga zgody, wysyła właściwe pola po świadomym zatwierdzeniu i zachowuje treść przy błędzie. Po 3 żądania Web3Forms na szerokość (spółka sukces, e-commerce błąd/sukces) przechwycono i zasymulowano lokalnie. Nie wysłano prawdziwych zgłoszeń i nie zweryfikowano dostarczenia wiadomości przez usługę produkcyjną.

## SEO, integracje i e-commerce

`python tests/quote-static.py` — **PASS** wobec `0959ea9`. Bez zmian: title/H1, meta description/robots, canonical, cały JSON-LD, skrypty osadzone w stronie, kontrakt formularza kontaktowego i odnośniki Bookings. **0 niedziałających lokalnych linków** na zmienionej stronie.

Niezmienione pliki `oferta.html`, `ksiegowosc-ecommerce.html`, `ksiegowosc-cit-estonski-online.html`, `index.html`, skrypty kontaktu i głównej strony, sitemap, robots, CNAME oraz katalog `kalkulator`. Nie zmieniano GA4, GTM, Ads, Web3Forms, Bookings ani GrowthOS; żadnych nowych integracji. Test porównuje kod i lokalne zachowanie formularzy, nie zdalne konfiguracje kont.

E-commerce nadal ma 7 sekcji informacji (platformy, płatności, rynki, integracje, wolumen, rozliczenia i pozostałe dane), prośbę o zanonimizowane próbki oraz osobny kontakt. Brak uploadu, kalkulatora transakcji i ujawnionych stawek wewnętrznych. Istniejące treści i style e-commerce pozostały bez zmian.

## Odtworzenie testów

Wymagane Node.js, Python 3, Playwright, `@axe-core/playwright` i Chromium/Chrome. W użytym lokalnym środowisku PowerShell:

```powershell
node --test tests/quote-engine.test.mjs
$env:NODE_PATH='C:\materiały marketing\strona backup\zdf-qa\node_modules'
$env:QUOTE_BROWSER_CHANNEL='chrome'
$env:QUOTE_TEST_OUTPUT='C:\materiały marketing\wycena-ux2027-qa'
node tests/quote-browser.cjs
python tests/quote-static.py
git diff --check
```

Test przeglądarkowy serwuje pliki przez przechwycenie lokalnych URL; nie wymaga uruchamiania serwera ani dostępu do produkcji. Wszystkie zewnętrzne żądania są izolowane. `git diff --check` — PASS.

## Pliki i przegląd przed publikacją

1. `assets/css/quote-calculator.css`
2. `assets/js/quote-config.mjs`
3. `assets/js/quote-engine.mjs`
4. `assets/js/quote-ui.mjs`
5. `ksiegowosc-spolka-z-oo.html`
6. `tests/quote-engine.test.mjs`
7. `tests/quote-browser.cjs`
8. `tests/quote-static.py`
9. `docs/kalkulator-ux-2027/README.md`
10. `docs/wycena-etap2/README.md` — oznaczenie raportu jako historycznego, link do aktualnej rewizji.

Do akceptacji właściciela pozostają układ i komunikacja. Zatwierdzenie stawek dokumentów/banku nie jest wymagane do działania tego wariantu: dopóki ich brak, wynik jawnie pokazuje tylko znane składniki. Przed ewentualną publikacją warto wykonać kontrolę na fizycznym telefonie z Safari; wykonane testy obejmują Chrome z emulacją mobilną. GitHub Pages odczytano jako `legacy`, źródło `main` i `/`; gałąź draft nie jest źródłem publikacji.
