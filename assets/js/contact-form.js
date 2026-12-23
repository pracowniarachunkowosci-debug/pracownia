/* Shared contact form. Routing/key stay in HTML; no persistent attribution storage. */
(function () {
  function init() {
    // Explicit contracts preserve each DOM id while distinguishing pages in GTM.
    var contracts = {
      home: {id: 'leadForm', source: 'strona-glowna', label: 'home_form'},
      ecommerce: {id: 'ecommerceForm', source: 'ksiegowosc-ecommerce', label: 'landing_ecommerce_form'},
      spolka: {id: 'spolkaForm', source: 'ksiegowosc-spolka-z-oo', label: 'landing_spolka_z_oo_form'}
    };
    document.querySelectorAll('form[data-contact-form]').forEach(function (form) {
      var contract = Object.prototype.hasOwnProperty.call(contracts, form.dataset.contactForm) && contracts[form.dataset.contactForm];
      if (!contract || form.dataset.contactInitialized) return;
      form.dataset.contactInitialized = 'true';
      initForm(form, contract);
    });
  }

  function initForm(form, contract) {
    var service = form.dataset.contactForm === 'home' ? new URLSearchParams(window.location.search).get('service') : null;
    var contexts = {
      'zewnetrzny-dzial-finansowy': {
        source: 'zewnetrzny-dzial-finansowy',
        label: 'Zapytanie o zewnętrzny dział finansowy',
        topic: 'Zewnętrzny dział finansowy',
        subject: 'Zewnętrzny dział finansowy - nowe zapytanie',
        className: 'hp-contact--zdf',
        financial: true,
        heading: 'Jakiego wsparcia potrzebuje zarząd?',
        intro: 'Możesz zachować obecne biuro lub zapytać też o prowadzenie ksiąg.',
        placeholder: 'Np. Księgi prowadzi nasze biuro. Potrzebujemy co miesiąc porównać koszty oddziałów.',
        note: 'Napisz, kto prowadzi księgi i jakiej informacji brakuje do decyzji.'
      },
      'zmiana-biura-2027': {
        source: 'zmiana-biura-2027',
        label: 'Zmiana biura rachunkowego od stycznia 2027',
        topic: 'Zmiana biura rachunkowego',
        subject: 'Zmiana biura rachunkowego od stycznia 2027 - nowe zapytanie',
        className: 'hp-contact--transfer',
        note: 'Zgłoszenie na pełną księgowość od stycznia 2027. Opisz spółkę, skalę operacji i stan ksiąg. Termin i zakres potwierdzamy indywidualnie. Sprawozdanie i CIT-8 za 2026 spółka ustala z dotychczasową obsługą; Pracownia nie przejmuje tych zadań. Audyt, weryfikację ksiąg i korekty wyceniamy osobno.'
      },
      'uslugi-b2b': {
        label: 'Wycena księgowości firmy usługowej',
        topic: 'Księgowość firmy usługowej',
        subject: 'Księgowość firmy usługowej - nowe zapytanie',
        className: 'hp-contact--inquiry',
        note: 'Opisz usługi spółki, sposób rozliczania projektów lub abonamentów, liczbę dokumentów, waluty i zatrudnienie. Napisz, czy potrzebujesz raportów o rentowności oraz kiedy chcesz rozpocząć współpracę. Zakres, cenę i termin potwierdzimy po poznaniu sytuacji firmy.'
      },
      'produkcja': {
        label: 'Zapytanie o usługę – Księgowość firmy produkcyjnej',
        topic: 'Księgowość firmy produkcyjnej',
        subject: 'Księgowość firmy produkcyjnej - nowe zapytanie',
        className: 'hp-contact--inquiry',
        note: 'Opisz rodzaj produkcji, liczbę magazynów i zleceń, sposób rozliczania pracy w toku oraz dostępne eksporty. Podaj skalę dokumentów, operacji bankowych i zatrudnienia.'
      },
      'przeglad-ksiag': {
        label: 'Zapytanie o usługę – Przegląd ksiąg spółki',
        topic: 'Przegląd ksiąg spółki',
        subject: 'Przegląd ksiąg spółki - nowe zapytanie',
        className: 'hp-contact--inquiry',
        note: 'Co chcesz wyjaśnić i którego miesiąca dotyczy problem? Czy rozważasz zmianę biura? Napisz, czy masz dostęp do zestawienia obrotów i sald oraz rozrachunków. Nie przesyłaj dokumentów ani danych kontrahentów.'
      },
      'raport-zarzadu': {
        label: 'Zapytanie o usługę – Raport dla zarządu',
        topic: 'Raport dla zarządu',
        subject: 'Raport dla zarządu - nowe zapytanie',
        className: 'hp-contact--inquiry',
        financial: true,
        heading: 'Omówmy raport dla zarządu',
        intro: 'Ustalmy, co chcesz sprawdzać po zamknięciu każdego miesiąca.',
        placeholder: 'Np. Chcemy co miesiąc widzieć marże projektów i przyczyny odchyleń od planu.',
        note: 'Wskaż, czy porównujemy projekty, oddziały czy produkty. Podaj oczekiwaną częstotliwość.'
      },
      'analiza-finansowa': {
        label: 'Zapytanie o usługę – Jednorazowa analiza finansowa',
        topic: 'Jednorazowa analiza finansowa',
        subject: 'Jednorazowa analiza finansowa - nowe zapytanie',
        className: 'hp-contact--inquiry',
        financial: true,
        heading: 'Jakie pytanie ma rozstrzygnąć analiza?',
        intro: 'Skupimy się na jednej decyzji i wybranym okresie.',
        placeholder: 'Np. Które projekty w ostatnim kwartale pokryły koszty pracy zespołu?',
        note: 'Opisz, co chcesz porównać i za jaki okres. Bez nazw klientów i dokumentów.'
      },
      'plynnosc-finansowa': {
        label: 'Zapytanie o usługę – Prognoza płynności finansowej',
        topic: 'Prognoza płynności finansowej',
        subject: 'Prognoza płynności finansowej - nowe zapytanie',
        className: 'hp-contact--inquiry',
        financial: true,
        heading: 'Omówmy prognozę płynności Twojej spółki',
        intro: 'Sprawdźmy, w których tygodniach może zabraknąć gotówki na płatności.',
        placeholder: 'Np. Wypłaty przypadają przed wpływem z dużej faktury. Co jeśli przelew opóźni się o dwa tygodnie?',
        note: 'Wskaż najbliższe terminy dużych wydatków i niepewne wpływy. Nie przesyłaj wyciągów.'
      },
      'partner-finansowy': {
        label: 'Zapytanie o usługę – Partner finansowy dla zarządu',
        topic: 'Partner finansowy dla zarządu',
        subject: 'Partner finansowy dla zarządu - nowe zapytanie',
        className: 'hp-contact--inquiry',
        financial: true,
        heading: 'Jaką decyzję rozważa zarząd?',
        intro: 'Porównamy możliwe warianty i ich wpływ na budżet oraz rentowność.',
        placeholder: 'Np. Chcemy ustalić cenę na kolejny okres kontraktu po wzroście kosztów materiałów.',
        note: 'Opisz dostępne warianty, założenia budżetu i termin decyzji.'
      },
      'automatyzacja-finansow': {
        label: 'Zapytanie o usługę – Automatyzacja finansów i księgowości',
        topic: 'Automatyzacja finansów i księgowości',
        subject: 'Automatyzacja finansów i księgowości - nowe zapytanie',
        className: 'hp-contact--inquiry',
        financial: true,
        heading: 'Które uzgodnienie chcesz usprawnić?',
        intro: 'Zacznijmy od jednej powtarzalnej czynności w finansach lub księgowości.',
        placeholder: 'Np. Ręcznie łączymy wypłaty operatora z zamówieniami. Najwięcej czasu zajmują zwroty.',
        note: 'Opisz kroki, liczbę pozycji i typowe rozbieżności. Wystarczą nazwy rodzajów eksportów, bez plików.'
      },
      'estonski-cit': {
        label: 'Wycena księgowości na estońskim CIT',
        topic: 'Estoński CIT',
        subject: 'Estoński CIT - nowe zapytanie',
        heading: 'Wyceń księgowość na estońskim CIT',
        intro: 'Ustalmy, czy spółka potrzebuje bieżącej obsługi, czy dopiero planuje przejście.',
        placeholder: 'Np. Jesteśmy już na estońskim CIT. Chcemy co miesiąc uzgadniać wypłaty dla wspólników.',
        note: 'Opisz skalę działalności, planowany termin i rodzaje rozliczeń ze wspólnikami. Pomiń dane osobowe i dokumenty.'
      },
      'wycena-spolki': {
        label: 'Wstępna wycena księgowości spółki',
        topic: 'Wycena księgowości spółki',
        subject: 'Wycena księgowości spółki - nowe zapytanie',
        className: 'hp-contact--inquiry',
        note: 'Do wstępnej wyceny podaj branżę, liczbę dokumentów i rachunków bankowych, waluty, zatrudnienie oraz oczekiwany zakres raportowania. Przy zmianie biura opisz też stan ksiąg i planowany termin przejęcia. Jeśli nie znasz wszystkich liczb, podaj przybliżenia.'
      }
    };
    var context = Object.prototype.hasOwnProperty.call(contexts, service) ? contexts[service] : null;
    // New inquiry contexts change the email topic and instructions only; keep existing analytics sources.
    var source = context && context.source ? context.source : contract.source;
    if (form.elements.inquiry_source) form.elements.inquiry_source.value = source;
    var topic = form.elements.topic;
    var documents = form.elements.documents;
    var home = form.dataset.contactForm === 'home';
    var initialSubject = form.elements.subject.value;
    var topicChanged = false;

    function selectedContext() {
      if (!topic) return null;
      if (topic.value === 'Controlling i raporty zarządcze' || topic.value === 'Raporty zarządcze / controlling') {
        return contexts['raport-zarzadu'];
      }
      return Object.values(contexts).find(function (entry) { return entry.topic === topic.value; });
    }

    function updateTopic() {
      var details = selectedContext();
      var financial = !!(details && details.financial);
      if (documents) {
        documents.disabled = financial;
        documents.parentElement.hidden = financial;
        if (home) documents.parentElement.parentElement.classList.toggle('hp-topic-only', financial);
      }
      if (!home) return;
      var content = details && details.heading ? details : defaults;
      heading.textContent = content.heading;
      intro.textContent = content.intro;
      form.elements.message.placeholder = content.placeholder;
      note.textContent = details ? details.note : defaults.note;
      form.elements.subject.value = details ? details.subject : initialSubject;
      if (details) form.setAttribute('aria-label', details.label);
      else form.removeAttribute('aria-label');
    }

    function applyContext(details) {
      topic.value = details.topic;
      updateTopic();
    }

    if (topic) {
      form.elements.topic.addEventListener('change', function () {
        topicChanged = true;
        updateTopic();
      });
    }
    if (home) {
      var heading = document.querySelector('.hp-contact__intro h2');
      var intro = document.querySelector('.hp-contact__intro .hp-copy');
      var note = document.querySelector('.hp-form-note');
      var defaults = {heading: heading.textContent, intro: intro.textContent,
        placeholder: form.elements.message.placeholder, note: note.textContent};

      var choice = document.querySelector('.hp-topic-choice');
      var initialTopic = topic.value;
      var edited = false;
      form.addEventListener('input', function () { edited = true; });
      form.addEventListener('change', function () {
        edited = true;
        choice.hidden = true;
      });

      function applyQuoteTopic() {
        var wantsQuote = window.location.hash === '#wycena-spolki';
        choice.hidden = true;
        if (edited || topicChanged) {
          if (wantsQuote && topic.value !== contexts['wycena-spolki'].topic) {
            choice.querySelector('[data-current-topic]').textContent = topic.value;
            choice.hidden = false;
            choice.querySelector('[data-keep-topic]').focus({preventScroll: true});
          }
          return;
        }
        if (wantsQuote) applyContext(contexts['wycena-spolki']);
        else if (context) applyContext(context);
        else {
          topic.value = initialTopic;
          updateTopic();
        }
      }
      choice.addEventListener('click', function (event) {
        if (!event.target.closest('button')) return;
        if (event.target.closest('[data-use-quote]')) applyContext(contexts['wycena-spolki']);
        topicChanged = true;
        choice.hidden = true;
        note.focus({preventScroll:true});
      });
      // A repeated fragment click does not fire hashchange.
      document.querySelector('a[href="#wycena-spolki"]').addEventListener('click', function (event) {
        if (location.hash === '#wycena-spolki' && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
          requestAnimationFrame(applyQuoteTopic);
        }
      });
      function showContact() {
        if (location.hash !== '#kontakt' || form.contains(document.activeElement)) return;
        document.getElementById('kontakt').scrollIntoView({behavior: 'instant', block: 'start'});
        note.focus({preventScroll: true});
      }
      applyQuoteTopic();
      window.addEventListener('hashchange', function () { applyQuoteTopic(); showContact(); });
      window.addEventListener('load', showContact, {once:true});
    }
    updateTopic();
    window.addEventListener('pageshow', updateTopic);

    // Rebuild attribution for each actual submission, including a retry after revocation.
    // The formdata event covers both FormData(form) and native submission.
    form.addEventListener('formdata', function (event) {
      var data = event.formData;
      var selected = selectedContext();
      var financial = !!(selected && selected.financial);
      if (home) data.set('subject', selected ? selected.subject : initialSubject);
      if (financial || !data.get('documents')) data.delete('documents');
      var allowed = false;
      try { allowed = localStorage.getItem('cookieConsent') === 'all'; } catch (error) { /* Deny. */ }
      var params = new URLSearchParams(location.search);
      ['utm_source','utm_medium','utm_campaign','utm_term','utm_content','gclid','fbclid'].forEach(function (key) {
        data.delete(key);
        if (!financial && allowed && params.get(key)) data.set(key, params.get(key));
      });
    });
    // Without these APIs the unchanged action/method still submit directly to Web3Forms.
    if (!window.fetch || !window.FormData || !window.AbortController) return;
    var button = form.querySelector('button[type="submit"]');
    var status = form.querySelector('[data-form-status]');
    var next = form.querySelector('[data-form-next]');
    if (!button || !status) return;
    var buttonLabel = button.textContent;
    var pending = false;
    var completed = false;

    function setStatus(message, state) {
      status.textContent = message;
      status.dataset.state = state;
    }

    function measureSuccess() {
      // Only a fixed source label leaves the form; no fields, URL, email or telephone.
      var consent = false;
      try { consent = localStorage.getItem('cookieConsent') === 'all'; } catch (error) { /* Deny by default. */ }
      if (!consent) return;
      // Analytics failure must never turn an accepted request into a form error.
      try {
        // GTM owns delivery to GA4/Ads. One explicit success event avoids relying
        // on gtag's default destination group or firing conversions on submit.
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({
          event: 'web3forms_success',
          event_category: 'lead', event_label: contract.label,
          form_id: contract.id, inquiry_source: source
        });
      } catch (error) { /* The API acceptance remains authoritative. */ }
      try { if (typeof fbq === 'function') fbq('track', 'Lead'); } catch (error) { /* As above. */ }
    }

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      if (pending || completed || !form.reportValidity()) return;
      pending = true;
      button.disabled = true;
      button.textContent = 'Wysyłanie...';
      form.setAttribute('aria-busy', 'true');
      setStatus('Wysyłamy zapytanie. Poczekaj na potwierdzenie.', 'pending');
      var controller = new AbortController();
      var timeout = setTimeout(function () { controller.abort(); }, 30000);
      try {
        var payload = Object.fromEntries(new FormData(form));
        // Accept only our own known service identifier, never an arbitrary query value.
        payload.inquiry_source = source;
        var response = await fetch(form.action, {
          method: 'POST', headers: {'Content-Type': 'application/json', 'Accept': 'application/json'},
          body: JSON.stringify(payload), signal: controller.signal
        });
        var result = await response.json();
        if (!response.ok || !result || result.success !== true) {
          setStatus('System nie potwierdził przyjęcia zapytania. Dane pozostały w formularzu. Spróbuj później lub skontaktuj się z nami telefonicznie: +48 504 853 962.', 'error');
          return;
        }
        completed = true;
        setStatus('System przyjął Twoje zapytanie. Dziękujemy — skontaktujemy się w sprawie dalszych ustaleń.', 'success');
        if (next) next.hidden = false;
        form.reset();
        measureSuccess();
      } catch (error) {
        setStatus('Nie udało się potwierdzić przyjęcia zapytania. Dane pozostały w formularzu. Sprawdź połączenie. Przed ponowną wysyłką możesz potwierdzić odbiór telefonicznie: +48 504 853 962.', 'error');
      } finally {
        clearTimeout(timeout);
        pending = false;
        form.removeAttribute('aria-busy');
        button.disabled = completed;
        button.textContent = completed ? 'Zapytanie przyjęte' : buttonLabel;
        status.focus();
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
