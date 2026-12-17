// Desktop layout helpers: folds the extra sidebar tabs into a "More" dropdown and adds a "Get App" button.
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const KEEP = ['home', 'explore', 'opportunities', 'news', 'games'];

  /* ---------- left sidebar: main tabs + "More" dropdown ---------- */
  const list = $('.sidebar .nav-list');
  if (list && !list.dataset.folded) {
    list.dataset.folded = '1';
    const more = document.createElement('div'); more.className = 'nav-more';
    more.innerHTML = '<button type="button" class="nav-item nav-more-btn" aria-expanded="false"><i data-lucide="layout-grid"></i><span>More</span><i data-lucide="chevron-down" class="nm-chev"></i></button><div class="nav-more-list"></div>';
    const box = more.querySelector('.nav-more-list'), btn = more.querySelector('button');
    [...list.querySelectorAll(':scope > .nav-item')].forEach(b => { if (!KEEP.includes(b.dataset.view)) box.appendChild(b); });  // same nodes, so their click handlers keep working
    list.appendChild(more);
    const setOpen = on => { more.classList.toggle('open', on); btn.setAttribute('aria-expanded', on); };
    btn.onclick = () => setOpen(!more.classList.contains('open'));
    // opening a folded page (e.g. Learn) keeps the dropdown open so its highlight is visible
    new MutationObserver(() => { if (box.querySelector('.nav-item.active:not([data-view=notifications]):not([data-view=messages])')) setOpen(true); }).observe(box, { attributes: true, subtree: true, attributeFilter: ['class'] });
    try { window.refreshIcons && refreshIcons(); } catch (_) { }
  }

  /* ---------- Get App (top bar) ---------- */
  const inApp = matchMedia('(display-mode: standalone)').matches || /[?&]source=twa\b/.test(location.search) || localStorage.getItem('buzzerApp') === '1' || (document.referrer || '').startsWith('android-app://');
  document.body.classList.toggle('in-app', inApp);
  const bar = $('.top-actions');
  if (bar && !$('#getAppBtn')) {
    const b = document.createElement('button'); b.type = 'button'; b.id = 'getAppBtn'; b.className = 'getapp-btn';
    b.innerHTML = '<i data-lucide="smartphone"></i><span>Get App</span>';
    bar.insertBefore(b, $('#createBtn') || bar.firstChild);
    let deferred = null;
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
    addEventListener('appinstalled', () => document.body.classList.add('in-app'));
    b.onclick = async () => {
      if (deferred) { deferred.prompt(); try { await deferred.userChoice; } catch (_) { } deferred = null; return; }
      if (window.notify) notify('To install: open your browser menu and choose “Install app” / “Add to Home screen”.');
    };
    try { window.refreshIcons && refreshIcons(); } catch (_) { }
  }
})();
