(() => {
  'use strict';

  // Both static tables remain readable when scripting is unavailable.
  const scenarios = document.querySelector('.fin-switch');
  if (scenarios) {
    const update = () => {
      const selected = scenarios.querySelector('input:checked').value;
      document.querySelectorAll('[data-scenario]').forEach(panel => {
        panel.hidden = panel.dataset.scenario !== selected;
      });
      document.getElementById('fin-status').textContent = selected === 'plan'
        ? 'Tydzień 4 kończy się saldem 20 000 zł. Wpłata 40 000 zł dociera zgodnie z planem.'
        : 'Ujemne saldo przez dwa tygodnie. W 4. tygodniu brakuje 20 000 zł, w 5. tygodniu 10 000 zł. Po wpłacie 40 000 zł w 6. tygodniu oba warianty kończą tydzień z 55 000 zł.';
    };
    scenarios.addEventListener('change', update);
    window.addEventListener('pageshow', update);
    update();
    scenarios.hidden = false;
  }

  // Propagate only fields already accepted by the homepage, while consent lasts.
  const keys = ['utm_source','utm_medium','utm_campaign','utm_term','utm_content','gclid','fbclid'];
  const params = new URLSearchParams(location.search);
  if (!document.currentScript.hasAttribute('data-actions-only') && keys.some(key => params.has(key))) {
    const links = new Map();
    document.querySelectorAll('main a[href], header a[href]').forEach(link => {
      const raw = link.getAttribute('href');
      if (!raw || raw.startsWith('#') || link.origin !== location.origin ||
          link.target === '_blank' || link.hasAttribute('download')) return;
      links.set(link, raw);
    });
    function syncCampaign() {
      let allowed = false;
      try { allowed = localStorage.getItem('cookieConsent') === 'all'; } catch { /* Deny. */ }
      links.forEach((raw, link) => {
        const url = new URL(raw, location.href);
        for (const key of keys) {
          if (allowed && params.get(key) && !url.searchParams.has(key)) url.searchParams.set(key, params.get(key));
        }
        link.setAttribute('href', allowed ? url.pathname + url.search + url.hash : raw);
      });
    }
    for (const event of ['storage','pageshow','focus']) window.addEventListener(event, syncCampaign);
    document.addEventListener('click', event => {
      if (event.target.closest('#cookie-banner, #cookie-settings')) syncCampaign();
    });
    syncCampaign();
  }

  // Only the launcher's CSS variable changes. The open dialog remains interactive.
  const chat = document.querySelector('script[data-bottom][src*="lead-chat"]');
  if (!chat) return;
  const offset = parseFloat(chat.dataset.bottom);
  const actions = document.querySelectorAll(
    '.quote-result-card, [data-contact-quote], #quote-cit, ' +
    'main a, main button, main summary, main label, main input, main select, main textarea, ' +
    '.hero .lead, .hero__scope, .hero .availability, .hero h1, .hero-card p, .hero .proof__item, ' +
    '#raporty p, #raporty h2, #raporty h3, #zewnetrzny-dzial-finansowy p, #porownanie .head, ' +
    '.hp-contact-card h3, .hp-contact-card p, #proces .head, #proces .fin-steps li, .hero-card li, .hero-card h2, ' +
    '#zewnetrzny-dzial-finansowy h2, #raporty .eyebrow, .hero .eyebrow, .hero .badge, .fin-decision, ' +
    'main h1, main h2, main h3, .quick-card li, #dane-do-rozmowy + p, #dane-do-rozmowy + p + ul li, ' +
    '#wdrozenie > p, #interpretacja p, #interpretacja li, .article-byline-eeat, .article-kicker, ' +
    '.offer-alternatives, .article-hero .lead, #obsluga-miesieczna, .offer-jumps, ' +
    '.fin-options, .fin-block p, .hp-contact__intro, .hp-hero__cta, .hp-form-card, .fin-table, .fin-figure, .pr-sample__panel, footer a, #cookie-banner button'
  );
  function updateLauncher() {
    const bottom = innerHeight - offset;
    const overlap = Array.prototype.some.call(actions, element => {
      const box = element.getBoundingClientRect();
      const nearLauncher = box.left < 248 && box.right > 8;
      return nearLauncher && box.width && box.height && box.top < bottom + 8 && box.bottom > bottom - 45 - 8;
    });
    document.documentElement.classList.toggle('hp-clear-actions', overlap);
  }
  window.addEventListener('scroll', updateLauncher, {passive: true});
  window.addEventListener('resize', updateLauncher);
  window.addEventListener('pageshow', updateLauncher);
  document.addEventListener('toggle', updateLauncher, true);
  document.addEventListener('click', () => requestAnimationFrame(updateLauncher));
  if (window.ResizeObserver) new ResizeObserver(updateLauncher).observe(document.body);
  updateLauncher();
})();
