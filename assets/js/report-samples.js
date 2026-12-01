(function () {
  'use strict';

  document.querySelectorAll('[data-report-sample]').forEach(function (sample) {
    if (sample.dataset.reportReady === 'true') return;

    var tabList = sample.querySelector('[data-report-tabs]');
    if (!tabList) return;

    var tabs = Array.from(tabList.querySelectorAll('button[aria-controls]'));
    var panels = tabs.map(function (tab) {
      return document.getElementById(tab.getAttribute('aria-controls'));
    });

    if (!tabs.length || panels.some(function (panel) {
      return !panel || !sample.contains(panel);
    })) return;

    function selectTab(index, moveFocus) {
      tabs.forEach(function (tab, position) {
        var selected = position === index;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        panels[position].hidden = !selected;
      });
      if (moveFocus) tabs[index].focus();
    }

    tabList.setAttribute('role', 'tablist');
    tabList.setAttribute('aria-orientation', 'horizontal');

    tabs.forEach(function (tab, index) {
      tab.setAttribute('role', 'tab');
      panels[index].setAttribute('role', 'tabpanel');
      panels[index].setAttribute('aria-labelledby', tab.id);
      panels[index].tabIndex = 0;

      tab.addEventListener('click', function () {
        selectTab(index, false);
      });

      tab.addEventListener('keydown', function (event) {
        if (event.altKey || event.ctrlKey || event.metaKey) return;

        var next = index;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = tabs.length - 1;
        else return;

        event.preventDefault();
        selectTab(next, true);
      });
    });

    selectTab(0, false);
    sample.dataset.reportReady = 'true';
    tabList.hidden = false;
  });
})();
