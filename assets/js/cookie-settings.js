// On previously untagged pages, load the published container only after opt-in.
(function () {
  const panel = document.getElementById('cookie-settings');
  const status = panel.querySelector('[role="status"]');
  const existingContainer = typeof window.gtag === 'function';
  let loaded = existingContainer;

  window.dataLayer = window.dataLayer || [];
  function consent(action, allowed) {
    const value = allowed ? 'granted' : 'denied';
    function gtag() { window.dataLayer.push(arguments); }
    gtag('consent', action, {
      analytics_storage: value, ad_storage: value,
      ad_user_data: value, ad_personalization: value
    });
  }

  function apply(choice) {
    const allowed = choice === 'all';
    consent('update', allowed);
    if (allowed && !loaded) {
      loaded = true;
      window.dataLayer.push({'gtm.start': Date.now(), event: 'gtm.js'});
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-WC88L2GJ';
      document.head.appendChild(script);
    }
    status.textContent = allowed ? 'Zgoda na analitykę i marketing.' : 'Tylko niezbędne.';
  }

  if (!existingContainer) consent('default', false);
  let choice;
  try { choice = localStorage.getItem('cookieConsent'); } catch { /* Deny by default. */ }
  apply(choice);
  panel.hidden = false;
  panel.addEventListener('click', function (event) {
    const value = event.target.dataset.choice;
    if (value !== 'essential' && value !== 'all') return;
    apply(value);
    try {
      localStorage.setItem('cookieConsent', value);
      // Older article templates used separate preferences.
      localStorage.removeItem('cookie-consent');
      localStorage.removeItem('pr_cookie_consent');
      localStorage.removeItem('pr_cookie_consent_v1');
    } catch {
      status.textContent += ' Nie udało się zapisać ustawienia w przeglądarce.';
    }
  });
  window.addEventListener('storage', function (event) {
    if (event.key === 'cookieConsent' || event.key === null) apply(event.newValue);
  });
})();
