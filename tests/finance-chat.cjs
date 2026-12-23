// Local stand-in for the two GrowthOS launchers (including the 520px breakpoint).
// It consumes the same host variable, independently of its open dialog.
module.exports = function chatMock(legacy = false) {
  const script = document.currentScript;
  const host = document.createElement('div');
  host.id = legacy ? 'growthos-lead-chat' : 'growthos-lead-chat-ai';
  const shadow = host.attachShadow({mode: 'open'});
  shadow.innerHTML = `<style>
    button { cursor:pointer; font: bold 15px system-ui; border:0; border-radius:30px; background:#0b674b; color:white; padding:10px 18px }
    #launcher { position:fixed; z-index:9999; bottom:${script.dataset.bottom}; right:18px; font:700 14px/1.2 Inter,Arial,sans-serif; padding:14px 18px; visibility:var(--growthos-launcher-visibility,visible) }
    @media(max-width:520px){#launcher{left:max(8px,env(safe-area-inset-left));right:auto}}
    [role=dialog] { position:fixed; bottom:20px; left:16px; z-index:10000; background:white; padding:20px; color:#13263a; box-shadow:0 6px 26px #0004; border-radius:14px; font:16px system-ui }
  </style><button id="launcher" class="bubble">Zapytaj o księgowość</button>
    <div role="dialog" aria-label="Czat lokalny" hidden><p>Podgląd bez połączenia z czatem.</p><button class="close">Zamknij czat</button></div>`;
  const launcher = shadow.querySelector('#launcher');
  const dialog = shadow.querySelector('[role=dialog]');
  launcher.onclick = () => { launcher.remove(); dialog.hidden = false; dialog.querySelector('button').focus(); };
  dialog.querySelector('button').onclick = () => { dialog.hidden = true; shadow.appendChild(launcher); };
  document.body.appendChild(host);
};
