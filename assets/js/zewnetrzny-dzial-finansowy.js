    document.addEventListener('DOMContentLoaded', function () {
      var year = document.getElementById('year');
      if (year) year.textContent = new Date().getFullYear();

      var menu = document.getElementById('mainMenu');
      var burger = document.querySelector('.burger');

      if (menu && burger) {
        function setMenu(open) {
          menu.classList.toggle('is-open', open);
          burger.classList.toggle('is-active', open);
          burger.setAttribute('aria-expanded', open ? 'true' : 'false');
          burger.setAttribute('aria-label', open ? 'Zamknij menu' : 'Otwórz menu');
        }

        burger.addEventListener('click', function () {
          setMenu(!menu.classList.contains('is-open'));
        });

        menu.querySelectorAll('a').forEach(function (link) {
          link.addEventListener('click', function () { setMenu(false); });
        });

        document.addEventListener('keydown', function (event) {
          if (event.key === 'Escape' && menu.classList.contains('is-open')) {
            setMenu(false);
            burger.focus();
          }
        });
      }

      function hasAnalyticsConsent() {
        try { return localStorage.getItem('cookieConsent') === 'all'; } catch (error) { return false; }
      }

      document.querySelectorAll('.js-track-calendly').forEach(function (link) {
        link.addEventListener('click', function () {
          if (typeof gtag === 'function' && hasAnalyticsConsent()) {
            gtag('event', 'click_calendly', {
              event_category: 'engagement',
              event_label: 'zewnetrzny_dzial_finansowy_calendly',
              cta_location: link.dataset.ctaLocation || 'footer'
            });
          }
        });
      });

      document.querySelectorAll('.js-track-contact').forEach(function (link) {
        link.addEventListener('click', function () {
          if (typeof gtag === 'function' && hasAnalyticsConsent()) {
            gtag('event', 'click_contact', {
              event_category: 'engagement',
              event_label: 'zewnetrzny_dzial_finansowy_form',
              cta_location: link.dataset.ctaLocation
            });
          }
        });
      });
    });
