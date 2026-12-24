// Makes the Android TWA behave like a native app:
//  - long-press menus are suppressed (except in text fields)
//  - leaving/returning to the app never reloads the page; it silently refreshes data instead
//  - scroll position and the active tab are saved (sessionStorage) and restored if Android unloads the tab
//  - listens to the service worker so a new deploy can be offered without a surprise reload
(() => {
  'use strict';
  const KEY = 'buzzerResume', EDITABLE = 'input, textarea, [contenteditable="true"]';
  const MAX_AGE = 24 * 3600e3, STALE_AFTER = 15e3, COLD_AFTER = 5 * 60e3;
  // the app's top-level variables (classic scripts share one global scope); read them defensively
  const view = () => { try { return currentView; } catch (_) { return ''; } };
  const feedTab = () => { try { return feedMode; } catch (_) { return ''; } };

  /* ---------- 1. no browser long-press menus / image dragging ---------- */
  addEventListener('contextmenu', e => { const t = e.target; if (t instanceof Element && t.closest(EDITABLE)) return; e.preventDefault(); });
  addEventListener('dragstart', e => { if (e.target instanceof Element && e.target.closest('img, a')) e.preventDefault(); });
  try { history.scrollRestoration = 'manual'; } catch (_) { }   // we restore scroll ourselves

  /* ---------- 2. save / restore position + tab ---------- */
  let restoring = false, tmr = 0;
  const read = () => { try { const s = JSON.parse(sessionStorage.getItem(KEY)); return s && Date.now() - s.t < MAX_AGE ? s : null; } catch (_) { return null; } };
  const save = () => {
    if (restoring) return;
    try { sessionStorage.setItem(KEY, JSON.stringify({ p: location.pathname + location.search, y: Math.round(window.scrollY), v: view() || '', f: feedTab() || '', t: Date.now() })); } catch (_) { }
  };
  const saveSoon = () => { clearTimeout(tmr); tmr = setTimeout(save, 250); };
  addEventListener('scroll', saveSoon, { passive: true });
  addEventListener('pagehide', save);
  document.addEventListener('freeze', save);

  function restore(s) {
    if (!s || s.p !== location.pathname + location.search) return;      // different page: start normally
    // the Following/For-you tab of the home feed
    if (s.v === 'home' && s.f && s.f !== feedTab() && view() === 'home' && (s.f !== 'following' || localStorage.getItem('buzzerToken'))) {
      try { document.querySelector(`#feedTabs button[data-m="${s.f}"]`)?.click(); } catch (_) { }
    }
    if (!(s.y > 8)) return;
    restoring = true; let n = 0, stop = false;
    const cancel = () => { stop = true; };
    ['touchstart', 'wheel', 'keydown', 'pointerdown'].forEach(ev => addEventListener(ev, cancel, { once: true, passive: true }));
    const iv = setInterval(() => {                                       // content (feed, images) arrives late, so retry for ~4s
      n++; const max = document.documentElement.scrollHeight - innerHeight;
      if (!stop && max >= s.y - 2) { scrollTo({ top: s.y, behavior: 'instant' }); if (Math.abs(scrollY - s.y) <= 2) n = 99; }
      else if (!stop && n >= 40) scrollTo({ top: Math.max(0, max), behavior: 'instant' });
      if (stop || n >= 40) { clearInterval(iv); restoring = false; save(); }
    }, 100);
  }
  restore(read());

  /* ---------- 3. wake-up: silent refresh, never location.reload() ---------- */
  const pill = (text, onTap) => {
    let b = document.getElementById('nvPill');
    if (!b) { b = document.createElement('button'); b.id = 'nvPill'; document.body.appendChild(b); }
    b.textContent = text; b.onclick = () => { b.classList.remove('show'); onTap && onTap(); };
    requestAnimationFrame(() => b.classList.add('show')); clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('show'), 12000);
  };
  async function checkNewPosts() {
    const feed = document.querySelector('#dynamicFeed'); if (!feed || view() !== 'home' || typeof api !== 'function') return;
    const shown = [...feed.querySelectorAll('.like-post[data-id]')].slice(0, 3).map(x => x.dataset.id); if (!shown.length) return;
    const d = await api('/api/posts?limit=1' + (feedTab() === 'following' ? '&feed=following' : '')), id = d && d.posts && d.posts[0] && d.posts[0]._id;
    if (id && !shown.includes(id)) pill('New posts ↑', () => render('home'));
  }
  let lastRun = 0;
  function resume(away) {
    if (!(away >= STALE_AFTER) || Date.now() - lastRun < 3000) return; lastRun = Date.now();
    const run = f => { try { Promise.resolve(f()).catch(() => { }); } catch (_) { } };
    run(() => { if (es && es.readyState === 2) esToken = null; connectStream(); });   // live-update stream may have been killed
    run(() => updateBadges());
    if (away >= COLD_AFTER) run(() => window.bustCache && window.bustCache());                         // other cached pages are stale; the visible one stays put
    const v = view();
    if (v === 'chat') run(() => window.__chatPull && window.__chatPull());
    else if (v === 'notifications' || v === 'messages') run(() => screens[v].wire());     // refreshed in place, scroll untouched
    else if (v === 'home') run(checkNewPosts);
    run(() => navigator.serviceWorker && navigator.serviceWorker.getRegistration().then(r => r && r.update()));
    document.dispatchEvent(new CustomEvent('buzzer:resume', { detail: { away } }));                    // other modules can hook in
  }
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); save(); }
    else if (hiddenAt) { const away = Date.now() - hiddenAt; hiddenAt = 0; resume(away); }
  });
  addEventListener('pageshow', e => { if (e.persisted) resume(Infinity); });       // restored from the back/forward cache
  addEventListener('online', () => resume(Infinity));

  /* ---------- 4. new deploy waiting in the service worker ---------- */
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => {
    if (e.data && e.data.type === 'shell-updated') pill('Update ready · tap to refresh', () => { save(); location.reload(); });
  });
})();
