// One owner for both the banner and the optional settings panel on this page.
(function () {
  const options = document.currentScript.dataset;
  const panel = document.getElementById('cookie-settings');
  const status = panel?.querySelector('[role="status"]');
  const banner = document.getElementById('cookie-banner');
  const key = 'cookieConsent';
  let googleLoaded = typeof window.gtag === 'function';
  let current;
  let saveFailed = false;
  let answeredHere = false;

  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }

  function consent(action, allowed) {
    const value = allowed ? 'granted' : 'denied';
    gtag('consent', action, {
      analytics_storage: value, ad_storage: value,
      ad_user_data: value, ad_personalization: value
    });
  }

  function load(src) {
    const script = document.createElement('script');
    script.async = true;
    script.src = src;
    document.head.appendChild(script);
  }

  // Retain the opt-in-only loaders on pages without an existing Google tag.
  function loadGoogle() {
    if (googleLoaded) return;
    googleLoaded = true;
    if ('gaOnly' in options) {
      window.gtag = gtag;
      gtag('js', new Date());
      gtag('config', 'G-H210DZ34Y8', {anonymize_ip: true});
      load('https://www.googletagmanager.com/gtag/js?id=G-H210DZ34Y8');
    } else {
      window.dataLayer.push({'gtm.start': Date.now(), event: 'gtm.js'});
      load('https://www.googletagmanager.com/gtm.js?id=GTM-WC88L2GJ');
    }
  }

  function updatePixel(allowed) {
    if (typeof window.fbq === 'function') {
      window.fbq('consent', allowed ? 'grant' : 'revoke');
    } else if (allowed && 'meta' in options) {
      const fbq = window.fbq = window._fbq = function () {
        if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
        else fbq.queue.push(arguments);
      };
      fbq.push = fbq;
      fbq.loaded = true;
      fbq.version = '2.0';
      fbq.queue = [];
      load('https://connect.facebook.net/en_US/fbevents.js');
      fbq('init', '2249646038845826');
      fbq('track', 'PageView');
    }
  }

  function apply(choice) {
    const allowed = choice === 'all';
    if (banner) {
      const show = choice === null;
      banner.classList.toggle('is-visible', show);
      banner.style.display = show ? 'block' : 'none';
    }
    if (status) {
      status.textContent = allowed ? 'Zgoda na analitykę i marketing.' : 'Tylko niezbędne.';
      if (saveFailed) status.textContent += ' Nie udało się zapisać ustawienia w przeglądarce.';
    }

    // Missing and essential have the same tag state, but different banner visibility.
    if (current === allowed) return;
    // Keep the existing default denial and wait_for_update on a first visit.
    if (current === undefined && choice === null) {
      current = false;
      if (typeof window.fbq === 'function') updatePixel(false);
      return;
    }
    current = allowed;
    consent('update', allowed);
    if (allowed) loadGoogle();
    updatePixel(allowed);
    if (allowed && options.mailerlite && !window.ml) {
      window.ml = function () { (window.ml.q = window.ml.q || []).push(arguments); };
      load('https://assets.mailerlite.com/js/universal.js');
      window.ml('account', options.mailerlite);
    }
  }

  function sync() {
    let choice;
    let blocked = saveFailed;
    try { choice = localStorage.getItem(key); } catch { blocked = true; }
    // A blocked store may dismiss the banner for this document, never grant tracking.
    if (blocked) choice = answeredHere ? 'essential' : null;
    else if (choice !== 'all' && choice !== 'essential') choice = null;
    apply(choice);
  }

  function choose(choice) {
    answeredHere = choice !== null;
    try {
      if (choice === null) localStorage.removeItem(key);
      else localStorage.setItem(key, choice);
      saveFailed = false;
    } catch {
      saveFailed = true;
      try { localStorage.removeItem(key); } catch { /* Stay denied in this tab. */ }
    }
    sync(); // The writing window receives no storage event.
    try {
      for (const old of ['cookie-consent', 'pr_cookie_consent', 'pr_cookie_consent_v1']) {
        localStorage.removeItem(old);
      }
    } catch { /* Legacy keys are never read. */ }
  }

  // The link always navigates. Re-read consent even if another tab's
  // storage event is still queued. No replay on a later grant.
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href^="https://bookings.cloud.microsoft/book/"]');
    if (!link) return;
    sync();
    if (!current) return;
    const details = {
      event_category: 'engagement',
      event_label: options.bookingLabel === 'href' ? link.href : options.bookingLabel || location.pathname
    };
    if ('bookingLocation' in options) details.cta_location = link.dataset.ctaLocation || 'footer';
    gtag('event', 'click_calendly', details);
    if ('bookingMeta' in options && link.classList.contains('js-track-calendly') && typeof window.fbq === 'function') {
      window.fbq('track', 'Contact');
    }
  });

  if (!googleLoaded) consent('default', false);
  document.getElementById('acceptAll')?.addEventListener('click', () => choose('all'));
  document.getElementById('acceptEssential')?.addEventListener('click', () => choose('essential'));
  window.resetConsent = window.resetCookieConsent = () => choose(null);
  if (panel) {
    panel.hidden = false;
    panel.addEventListener('click', event => {
      const choice = event.target.dataset.choice;
      if (choice === 'essential' || choice === 'all') choose(choice);
    });
  }
  window.addEventListener('storage', event => {
    // Re-read the current value in case several writes were queued while hidden.
    if (event.key === key || event.key === null) sync();
  });
  window.addEventListener('pageshow', sync);
  window.addEventListener('focus', sync);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sync();
  });
  sync();
})();
