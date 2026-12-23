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

  /* ---------- Create button gets the square-plus icon ---------- */
  const cb = $('#createBtn'); if (cb && !cb.dataset.ico) { cb.dataset.ico = '1'; cb.innerHTML = '<i data-lucide="square-plus"></i><span>Create</span>'; try { window.refreshIcons && refreshIcons(); } catch (_) { } }

  /* ---------- composer: tools appear once the box is focused or has content ---------- */
  document.addEventListener('focusin', e => { const c = e.target.closest && e.target.closest('.post-composer'); if (c) c.classList.add('open'); });
  document.addEventListener('click', e => { document.querySelectorAll('.post-composer.open').forEach(c => { if (c.contains(e.target)) return; const t = c.querySelector('#postText'), pv = c.querySelector('#mediaPreview'); if (!(t && t.value.trim()) && !(pv && pv.children.length)) c.classList.remove('open'); }); });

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

/* ===== Authenticated desktop extras: karma pill, Latest News (sidebar), Settings & more ===== */
(() => {
  'use strict';
  const $ = s => document.querySelector(s), isDesk = () => matchMedia('(min-width:901px)').matches;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const authed = () => document.body.classList.contains('authed');

  /* "Settings & more" lives in the More dropdown now that the grid icon is hidden on desktop */
  const box = $('.nav-more-list');
  if (box && !$('#navSettingsMore')) {
    const b = document.createElement('button'); b.type = 'button'; b.id = 'navSettingsMore'; b.className = 'nav-item';
    b.innerHTML = '<i data-lucide="settings"></i><span>Settings &amp; more</span>';
    b.onclick = () => { const m = $('#moreBtn'); m ? m.click() : (typeof render === 'function' && render('settings')); };
    box.appendChild(b); try { refreshIcons(); } catch (_) { }
  }

  /* Latest News replaces "Trending now" in the desktop sidebar */
  const old = $('#sideTrend') && $('#sideTrend').closest('.sidebar-section');
  if (old && !$('#sideNews')) {
    old.classList.add('trend-old');
    const sec = document.createElement('div'); sec.className = 'sidebar-section news-new';
    sec.innerHTML = '<div class="section-label" id="sideNewsHead">LATEST NEWS <span>⌃</span></div><div id="sideNews"><small class="muted">Loading…</small></div>';
    old.parentNode.insertBefore(sec, old);
    const body = sec.querySelector('#sideNews'); let closed = false;
    sec.querySelector('#sideNewsHead').onclick = () => { closed = !closed; body.style.display = closed ? 'none' : ''; sec.classList.toggle('closed', closed); };
    const COLORS = ['#18d978', '#18d978', '#9da5a2'];
    const load = async () => {
      try {
        const d = await api('/api/news'), items = (d.items || []).slice(0, 3);
        body.innerHTML = items.length ? items.map((n, i) => `<a class="side-news-i" href="${esc(n.link)}" target="_blank" rel="noopener noreferrer"><small style="color:${COLORS[i % 3]}"><span>${esc((n.source || 'News').toUpperCase())}</span><i data-lucide="newspaper" class="sn-badge"></i></small><strong>${esc(n.title)}</strong></a>`).join('') : '<small class="muted">No headlines right now.</small>'; try { refreshIcons(); } catch (_) { }
      } catch (_) { body.innerHTML = '<small class="muted">News unavailable.</small>'; }
    };
    load(); setInterval(() => { if (document.visibilityState === 'visible') load(); }, 15 * 60e3);
  }

  /* karma balance pill next to the logo (signed-in, desktop) */
  const bar = $('.topbar'), search = $('.top-search');
  if (bar && search && !$('#karmaPill')) {
    const p = document.createElement('button'); p.type = 'button'; p.id = 'karmaPill'; p.className = 'karma-pill'; p.hidden = true;
    p.innerHTML = '<i data-lucide="zap"></i><b id="karmaVal">0</b><span>Karma</span>';
    p.onclick = () => render('points'); bar.insertBefore(p, search);
    let last = '';
    const sync = async force => {
      const t = typeof token === 'function' ? token() : '';
      p.hidden = !t || !isDesk(); if (!t) { last = ''; return; }
      if (t === last && !force) return; last = t;
      try { const d = await api('/api/auth/me'); $('#karmaVal').textContent = Number(d.user && d.user.karma || 0).toLocaleString(); } catch (_) { }
      try { refreshIcons(); } catch (_) { }
    };
    setInterval(() => sync(false), 1500); sync(true);
    document.addEventListener('buzzer:resume', () => sync(true));
    addEventListener('resize', () => { const t = typeof token === 'function' ? token() : ''; p.hidden = !t || !isDesk(); });
  }
})();
