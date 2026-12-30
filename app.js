/* Desktop app: the potato as the app icon, and an "Install as app" button in Claude Desktop */
{
const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 84 84" width="256" height="256">
  <defs>
    <radialGradient id="bg" cx="50%" cy="30%" r="80%">
      <stop offset="0" stop-color="#2f4270"/><stop offset=".6" stop-color="#16203a"/><stop offset="1" stop-color="#0b1020"/>
    </radialGradient>
    <clipPath id="tile"><rect x="6" y="6" width="72" height="72" rx="16"/></clipPath>
  </defs>
  <g clip-path="url(#tile)">
    <rect x="6" y="6" width="72" height="72" fill="url(#bg)"/>
    <g transform="translate(-7.5 -16) scale(1.18)">
      <path d="M12 88 C10 64 20 42 41 41 C63 40 74 60 72 88 Z" fill="#c9944f" stroke="#8a5a24" stroke-width="1.4"/>
      <ellipse cx="32" cy="52" rx="9" ry="5" fill="#e9bd80" opacity=".55"/>
      <g fill="#8a5a24" opacity=".7"><circle cx="22" cy="74" r="1.3"/><circle cx="62" cy="71" r="1.2"/><circle cx="57" cy="50" r="1"/><circle cx="25" cy="60" r=".9"/></g>
      <ellipse cx="27" cy="69" rx="4.4" ry="2.6" fill="#ff8a7a" opacity=".5"/><ellipse cx="57" cy="69" rx="4.4" ry="2.6" fill="#ff8a7a" opacity=".5"/>
      <g fill="none" stroke="#6b4019" stroke-width="1.8" stroke-linecap="round"><path d="M30 51.5 Q34 49.5 38 51"/><path d="M46 51 Q50 49.5 54 51.5"/></g>
      <ellipse cx="34.5" cy="59" rx="5" ry="5.8" fill="#fff"/><ellipse cx="49.5" cy="59" rx="5" ry="5.8" fill="#fff"/>
      <circle cx="34.5" cy="59.6" r="2.7" fill="#1b1410"/><circle cx="35.5" cy="58.4" r=".9" fill="#fff"/>
      <circle cx="49.5" cy="59.6" r="2.7" fill="#1b1410"/><circle cx="50.5" cy="58.4" r=".9" fill="#fff"/>
      <path d="M37 69.5 Q42 74 47 69.5" fill="none" stroke="#4a2c12" stroke-width="1.9" stroke-linecap="round"/>
    </g>
  </g>
  <rect x="6.5" y="6.5" width="71" height="71" rx="15.5" fill="none" stroke="rgba(255,255,255,.14)"/>
</svg>`;

function drawIcon() {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      c.getContext('2d').drawImage(img, 0, 0, 256, 256);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = reject;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(ICON_SVG);
  });
}

function installButton(desktop) {
  const bar = document.querySelector('.td-main-tabs');
  if (!bar || !desktop || !desktop.install) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'td-install';
  const show = (state) => {
    if (state === 'opened' || state === 'cancelled') return;            // keep the button as it is
    const canOpen = state === 'installed' && desktop.install.open;
    if (canOpen || state === 'available') {
      btn.textContent = canOpen ? 'Open app' : 'Install as app';
      if (!btn.isConnected) bar.append(btn);
    } else btn.remove();
  };
  btn.onclick = () => {
    const open = btn.textContent === 'Open app';
    desktop.install[open ? 'open' : 'request']().then(show, (e) => console.error(e));
  };
  desktop.install.state().then(show, () => {});
}

if (window.claude && claude.use) {
  claude.use('desktop').then((desktop) => {
    if (!desktop) return;
    if (desktop.app && desktop.app.dock) {
      // inside the installed app: give it the potato icon
      drawIcon().then((png) => desktop.app.dock.setIcon(png)).catch((e) => console.error(e));
    } else {
      installButton(desktop);
    }
  }).catch(() => {});
}
}
