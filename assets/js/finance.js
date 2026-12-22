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
        : 'Tydzień 4 kończy się saldem −20 000 zł. Wpłata 40 000 zł dociera w tygodniu 6.';
    };
    scenarios.addEventListener('change', update);
    window.addEventListener('pageshow', update);
    update();
    scenarios.hidden = false;
  }

  // Propagate only fields already accepted by the homepage, while consent lasts.
  const keys = ['utm_source','utm_medium','utm_campaign','utm_term','utm_content','gclid','fbclid'];
  const params = new URLSearchParams(location.search);
  if (keys.some(key => params.has(key))) {
    // Keep finance attribution on this site, outside the third-party form payload.
    const finance = ['analiza-finansowa','plynnosc-finansowa','partner-finansowy',
      'automatyzacja-finansow','raport-zarzadu','zewnetrzny-dzial-finansowy'];
    const form = document.getElementById('leadForm');
    if (form && finance.includes(params.get('service'))) {
      for (const key of keys) {
        if (form.elements[key]) form.elements[key].disabled = true;
      }
    }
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
    document.addEventListener('click', syncCampaign);
    syncCampaign();
  }

  // Only the launcher's CSS variable changes. The open dialog remains interactive.
  const chat = document.querySelector('script[data-bottom][src*="lead-chat"]');
  if (!chat) return;
  const offset = parseFloat(chat.dataset.bottom);
  const mobile = matchMedia('(max-width: 820px)');
  const actions = document.querySelectorAll(
    'main a, main button, main summary, main label, main input, main select, main textarea, ' +
    '.hp-hero__cta, .hp-form-card, .fin-table, .fin-figure, .pr-sample__panel, footer a, #cookie-banner button'
  );
  function updateLauncher() {
    const bottom = innerHeight - offset;
    const overlap = Array.prototype.some.call(actions, element => {
      const box = element.getBoundingClientRect();
      const nearLauncher = mobile.matches || box.left < 180;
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
