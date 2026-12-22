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
        note: 'Zapytanie o zewnętrzny dział finansowy. Pełna księgowość: zgłoszenia na start od stycznia 2027, z terminem potwierdzanym po ocenie dokumentów. Raportowanie, controlling i audyt możemy omówić osobno.'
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
        note: 'Jaki przekrój Cię interesuje (np. projekt, oddział lub zlecenie)? Z jakich źródeł możesz przekazać dane? Podaj częstotliwość i oczekiwany termin raportu. Napisz, czy zachowujesz obecną księgowość.'
      },
      'analiza-finansowa': {
        label: 'Zapytanie o usługę – Jednorazowa analiza finansowa',
        topic: 'Jednorazowa analiza finansowa',
        subject: 'Jednorazowa analiza finansowa - nowe zapytanie',
        className: 'hp-contact--inquiry',
        note: 'Którą decyzję chcesz podjąć? Podaj okres i wybierz, co porównać — projekty, produkty lub grupy klientów.'
      },
      'plynnosc-finansowa': {
        label: 'Zapytanie o usługę – Prognoza płynności finansowej',
        topic: 'Prognoza płynności finansowej',
        subject: 'Prognoza płynności finansowej - nowe zapytanie',
        className: 'hp-contact--inquiry',
        note: 'Kiedy spodziewasz się spiętrzenia płatności? Opisz największe grupy wpływów i wydatków bez przesyłania wyciągów.'
      },
      'partner-finansowy': {
        label: 'Zapytanie o usługę – Partner finansowy dla zarządu',
        topic: 'Partner finansowy dla zarządu',
        subject: 'Partner finansowy dla zarządu - nowe zapytanie',
        className: 'hp-contact--inquiry',
        note: 'Jakie warianty rozważa zarząd? Napisz, czy masz budżet i jak często chcesz omawiać odchylenia od planu.'
      },
      'automatyzacja-finansow': {
        label: 'Zapytanie o usługę – Automatyzacja finansów i księgowości',
        topic: 'Automatyzacja finansów i księgowości',
        subject: 'Automatyzacja finansów i księgowości - nowe zapytanie',
        className: 'hp-contact--inquiry',
        note: 'Opisz ręczne uzgodnienie, liczbę pozycji i typowe wyjątki. Podaj rodzaje dostępnych eksportów bez załączania plików.'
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
    var note = document.querySelector('.hp-form-note');
    function applyContext(details) {
      form.setAttribute('aria-label', details.label);
      if (form.elements.topic) form.elements.topic.value = details.topic;
      if (form.elements.subject) form.elements.subject.value = details.subject;
      if (note) note.textContent = details.note;
    }

    if (form.dataset.contactForm === 'home' && form.elements.topic) {
      var initialNote = note && note.textContent;
      var initialSubject = form.elements.subject.value;
      var topicChanged = false;
      form.elements.topic.addEventListener('change', function () {
        topicChanged = true;
        var chosen = Object.values(contexts).find(function (item) {
          return item.topic === form.elements.topic.value;
        });
        if (chosen) applyContext(chosen);
        else {
          form.removeAttribute('aria-label');
          form.elements.subject.value = initialSubject;
          if (note) note.textContent = initialNote;
        }
      });
    }

    if (context) {
      applyContext(context);
      if (note) note.setAttribute('tabindex', '-1');
      function showContact() {
        // Avoid a long smooth scroll through the homepage; do not interrupt someone already using it.
        if (!note || window.location.hash !== '#kontakt' || document.activeElement !== document.body) return;
        var contactSection = document.getElementById('wycena-spolki');
        if (!contactSection) return;
        contactSection.scrollIntoView({behavior: 'instant', block: 'start'});
        note.focus({preventScroll: true});
      }
      if (document.readyState === 'complete') showContact();
      else window.addEventListener('load', showContact, {once: true});
      var contact = document.querySelector('.hp-contact');
      if (contact) contact.classList.add(context.className);
    } else if (form.dataset.contactForm === 'home' && form.elements.topic) {
      // Preserve a more specific service or a topic already selected by the visitor.
      function applyQuoteTopic() {
        if (window.location.hash === '#wycena-spolki' && !topicChanged) {
          applyContext(contexts['wycena-spolki']);
        }
      }
      applyQuoteTopic();
      window.addEventListener('hashchange', applyQuoteTopic);
    }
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
