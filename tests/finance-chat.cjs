// Local stand-in for the 45px mobile launcher described in #36.
// It consumes the same host variable, independently of its open dialog.
module.exports = function chatMock() {
  const script = document.currentScript;
  const host = document.createElement('div');
  host.id = 'mock-chat';
  const shadow = host.attachShadow({mode: 'open'});
  shadow.innerHTML = `<style>
    button { cursor:pointer; font: bold 15px system-ui; border:0; border-radius:30px; background:#0b674b; color:white; padding:10px 18px }
    #launcher { position:fixed; z-index:9999; bottom:${script.dataset.bottom}; left:16px; height:45px; width:220px; visibility:var(--growthos-launcher-visibility,visible) }
    [role=dialog] { position:fixed; bottom:20px; left:16px; z-index:10000; background:white; padding:20px; color:#13263a; box-shadow:0 6px 26px #0004; border-radius:14px; font:16px system-ui }
  </style><button id="launcher">Zapytaj o księgowość</button>
    <div role="dialog" aria-label="Czat lokalny" hidden><p>Podgląd bez połączenia z czatem.</p><button>Zamknij czat</button></div>`;
  const launcher = shadow.querySelector('#launcher');
  const dialog = shadow.querySelector('[role=dialog]');
  launcher.onclick = () => { launcher.hidden = true; dialog.hidden = false; dialog.querySelector('button').focus(); };
  dialog.querySelector('button').onclick = () => { dialog.hidden = true; launcher.hidden = false; };
  document.body.appendChild(host);
};
