/* 404 page: shown for any address the app does not know. Font: Plus Jakarta Sans (loaded in index.html). */
(function () {
  const person = (x, skin, shirt, pants, lean) => `
    <g transform="translate(${x} 42)">
      <path d="M-15 142 L${-30 + lean} 100 M15 142 L${30 + lean} 100" stroke="${skin}" stroke-width="7" stroke-linecap="round" fill="none"/>
      <rect x="-17" y="158" width="14" height="70" rx="7" fill="${pants}" transform="rotate(${-6 + lean / 3} -10 160)"/>
      <rect x="3" y="158" width="14" height="70" rx="7" fill="${pants}" transform="rotate(${6 + lean / 3} 10 160)"/>
      <rect x="-22" y="118" width="44" height="58" rx="16" fill="${shirt}"/>
      <circle cx="${lean / 4}" cy="104" r="14" fill="${skin}"/>
      <path d="M${-14 + lean / 4} 100 q14 -18 28 0" fill="#1c1d1f"/>
    </g>`;
  const four = (dx, dy, rot) => `
    <g transform="translate(${dx} ${dy}) rotate(${rot} 50 60)">
      <path fill-rule="evenodd" fill="#075f38" transform="translate(7 9)" d="M58 0H82V72H100V94H82V120H58V94H0V76ZM58 28 22 72H58Z"/>
      <path fill-rule="evenodd" fill="url(#nfG)" d="M58 0H82V72H100V94H82V120H58V94H0V76ZM58 28 22 72H58Z"/>
    </g>`;
  const ball = (dx, dy, rot) => `
    <g transform="translate(${dx} ${dy}) rotate(${rot} 60 60)">
      <circle cx="66" cy="69" r="58" fill="#0a0b0c" opacity=".55"/>
      <circle cx="60" cy="60" r="58" fill="#f4f5f6"/>
      <polygon points="60,36 82,52 74,78 46,78 38,52" fill="#16181a"/>
      <path d="M60 36V6M82 52l28-10M74 78l18 24M46 78 28 102M38 52 10 42" stroke="#16181a" stroke-width="3" fill="none"/>
      <polygon points="60,2 78,10 74,26 46,26 42,10" fill="#16181a"/><polygon points="116,44 118,64 106,74 96,58 102,44" fill="#16181a"/><polygon points="4,44 18,44 24,58 14,74 2,64" fill="#16181a"/>
      <polygon points="96,104 84,116 66,118 70,104 86,96" fill="#16181a"/><polygon points="24,104 34,96 50,104 54,118 36,116" fill="#16181a"/>
    </g>`;
  const art = `<svg class="nf-art" viewBox="0 0 400 310" role="img" aria-label="404, the number four, a football and the number four carried by three people">
    <defs><linearGradient id="nfG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4dffa8"/><stop offset="1" stop-color="#12b866"/></linearGradient></defs>
    <ellipse cx="200" cy="302" rx="170" ry="7" fill="#fff" opacity=".06"/>
    ${four(8, 20, -9)}${ball(142, 14, 8)}${four(282, 22, 7)}
    ${person(62, '#8a5a3c', '#18d978', '#1b1d20', -2)}${person(200, '#c68a62', '#f2f3f4', '#2a2d31', 2)}${person(338, '#5f3b28', '#4c7dff', '#1b1d20', -3)}
  </svg>`;
  screens.notfound = {
    html() {
      return `<div class="nf"><div class="nf-mark" aria-hidden="true">Page not found</div>${art}
        <h1>Page not found.</h1>
        <p>Hi there, looks like you're a little lost. That's on us. Let's help you find your way back.</p>
        <div class="nf-actions"><button type="button" class="nf-btn main" id="nfHome">Go to Home</button><button type="button" class="nf-btn" id="nfExplore">Explore</button><button type="button" class="nf-btn" id="nfBack">Go back</button></div></div>`;
    },
    wire() {
      $('#nfHome').onclick = () => render('home');
      $('#nfExplore').onclick = () => render('explore');
      $('#nfBack').onclick = () => (history.length > 1 && document.referrer.startsWith(location.origin) ? history.back() : render('home'));
    }
  };
  window.showNotFound = () => { main.innerHTML = screens.notfound.html(); screens.notfound.wire(); refreshIcons(); window.scrollTo(0, 0); };
  if (typeof NOCACHE !== 'undefined') NOCACHE.add('notfound');
})();
