(() => {
  'use strict';

  const bootEl = document.getElementById('adminBoot');
  const appEl = document.getElementById('adminApp');
  const toastEl = document.getElementById('admToast');
  let me = null;
  let activeTab = 'apps';
  let cachedApps = [];
  let cachedLessons = [];

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ico = (n, cls = '') => `<i data-lucide="${n}" class="${cls}"></i>`;
  const refreshIcons = () => window.lucide?.createIcons?.();
  const TOKEN_KEY = 'buzzerAdminToken'; // separate from the user site's login
  const token = () => localStorage.getItem(TOKEN_KEY) || '';
  const ago = d => {
    const s = Math.max(1, (Date.now() - new Date(d)) / 1000);
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    return Math.floor(s / 86400) + 'd ago';
  };

  function notify(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(notify._t);
    notify._t = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }

  async function api(url, method = 'GET', body) {
    const headers = {};
    if (token()) headers.Authorization = 'Bearer ' + token();
    let payload;
    if (body instanceof FormData) {
      payload = body;
    } else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const r = await fetch(url, { method, headers, body: payload });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || `Request failed (${r.status})`);
    return d;
  }

  const isStaff = u => !!u && (['admin', 'moderator'].includes(u.role) || u.username === 'wiser943');

  async function init() {
    if (token()) {
      try {
        const d = await api('/api/auth/me');
        if (isStaff(d.user)) {
          me = d.user;
          return renderPortal();
        }
        renderLogin('Signed in as @' + esc(d.user?.username || 'user') + ', which does not have Admin permissions.');
        return;
      } catch (_) {
        localStorage.removeItem(TOKEN_KEY);
      }
    }
    renderLogin();
  }

  function renderLogin(errMsg = '') {
    bootEl.hidden = true;
    appEl.hidden = false;
    appEl.innerHTML = `
      <div class="adm-login-wrap">
        <div class="adm-login-card">
          <div class="adm-login-brand">
            <img src="/logo-mark.png" alt="">
            <img src="/logo-word.png" alt="Buzzer">
            <span class="adm-badge">Admin Portal</span>
          </div>
          <h1>Admin Sign In</h1>
          <p>Separate administrative portal for Modded Apps, STEM Lessons, and Buzzer moderation.</p>
          <form id="admLoginForm">
            <div class="adm-field">
              <label>Admin Username</label>
              <input name="username" type="text" required placeholder="Admin username" autocomplete="username" autocapitalize="none" spellcheck="false">
            </div>
            <div class="adm-field">
              <label>Password</label>
              <input name="password" type="password" required placeholder="••••••••" autocomplete="current-password">
            </div>
            <div class="adm-field" id="admCodeWrap" hidden>
              <label>2-Step Code (from your authenticator app)</label>
              <input name="code" id="admCode" inputmode="numeric" maxlength="7" placeholder="123456" autocomplete="one-time-code">
            </div>
            <div class="adm-err" id="admLoginErr">${errMsg}</div>
            <button class="btn-primary full" id="admLoginBtn" type="submit">${ico('shield-check')} Sign In to Admin</button>
          </form>
          <div style="margin-top:14px;text-align:center">
            <a href="/" class="btn-outline full">${ico('arrow-left')} Back to Buzzer User App</a>
          </div>
        </div>
      </div>
    `;
    refreshIcons();
    document.getElementById('admLoginForm').onsubmit = async e => {
      e.preventDefault();
      const btn = document.getElementById('admLoginBtn');
      const err = document.getElementById('admLoginErr');
      err.textContent = '';
      btn.disabled = true;
      try {
        const fd = Object.fromEntries(new FormData(e.target).entries());
        const d = await api('/api/admin/login', 'POST', fd);
        if (d.need2fa) { document.getElementById('admCodeWrap').hidden = false; document.getElementById('admCode').focus(); err.textContent = 'Enter the 6-digit code from your authenticator app.'; btn.disabled = false; return; }
        localStorage.setItem(TOKEN_KEY, d.token);
        me = d.user;
        renderPortal();
      } catch (ex) {
        err.textContent = ex.message;
        btn.disabled = false;
      }
    };
  }

  function renderPortal() {
    bootEl.hidden = true;
    appEl.hidden = false;
    appEl.innerHTML = `
      <div class="adm-shell">
        <aside class="adm-side" id="admSide">
          <div class="adm-side-head">
            <div class="adm-side-brand">
              <img src="/logo-mark.png" alt="">
              <span>BUZZER</span>
              <span class="adm-badge">ADMIN</span>
            </div>
          </div>
          <div class="adm-nav-group">Content &amp; Store</div>
          <button class="adm-nav active" data-tab="apps">${ico('smartphone')} Modded Apps</button>
          <button class="adm-nav" data-tab="movies">${ico('film')} Movies</button>
          <button class="adm-nav" data-tab="lessons">${ico('book-open')} STEM Lessons</button>
          <button class="adm-nav" data-tab="overview">${ico('layout-dashboard')} Overview</button>
          <button class="adm-nav" data-tab="inbox">${ico('inbox')} Inbox <span class="adm-badge" id="inboxCount" hidden></span></button>
          <button class="adm-nav" data-tab="chatbg">${ico('image')} Appearance</button>
          <button class="adm-nav" data-tab="growth">${ico('trending-up')} Growth</button>
          <button class="adm-nav" data-tab="settings">${ico('settings')} Setup &amp; Security</button>
          <div class="adm-nav-group">Community &amp; Safety</div>
          <button class="adm-nav" data-tab="reports">${ico('flag')} Reports</button>
          <button class="adm-nav" data-tab="users">${ico('users')} Users</button>
          <button class="adm-nav" data-tab="verify">${ico('badge-check')} Verifications</button>
          <button class="adm-nav" data-tab="ads">${ico('megaphone')} Ads</button>
          <button class="adm-nav" data-tab="opps">${ico('target')} Opportunities</button>
          <button class="adm-nav" data-tab="matches">${ico('trophy')} Sports Matches</button>
          <button class="adm-nav" data-tab="tasks">${ico('list-checks')} Tasks</button>
          <button class="adm-nav" data-tab="phases">${ico('milestone')} Points Phases</button>
          <button class="adm-nav" data-tab="appeals">${ico('scale')} Appeals</button>
          <button class="adm-nav" data-tab="audit">${ico('scroll-text')} Audit Log</button>

          <div class="adm-side-foot">
            <div class="adm-user-pill">
              <span>@${esc(me?.username || 'admin')}</span>
              <span class="pill green">${esc(me?.role || 'admin')}</span>
            </div>
            <a href="/" class="btn-outline btn-sm full">${ico('external-link')} Open User Site</a>
            <button id="admLogoutBtn" class="btn-danger btn-sm full">${ico('log-out')} Sign Out</button>
          </div>
        </aside>

        <main class="adm-main">
          <header class="adm-topbar">
            <div class="adm-topbar-left">
              <button class="adm-menu-btn" id="admMenuToggle" aria-label="Menu">${ico('menu')}</button>
              <h2 id="admPageTitle">Modded Apps Manager</h2>
            </div>
            <div style="display:flex;gap:8px">
              <button class="btn-primary btn-sm" id="topAddApp">${ico('plus')} Upload App</button>
            </div>
          </header>
          <div class="adm-content" id="admBody"></div>
        </main>
      </div>
    `;

    document.getElementById('admMenuToggle').onclick = () => document.getElementById('admSide').classList.toggle('open');
    document.getElementById('topAddApp').onclick = () => openAppModal();
    document.getElementById('admLogoutBtn').onclick = () => {
      localStorage.removeItem(TOKEN_KEY);
      me = null;
      renderLogin('Signed out.');
    };

    document.querySelectorAll('.adm-nav[data-tab]').forEach(btn => {
      btn.onclick = () => {
        document.getElementById('admSide').classList.remove('open');
        switchTab(btn.dataset.tab);
      };
    });

    const path = location.pathname.replace(/\/+$/, '');
    if (path === '/admin/lessons') switchTab('lessons');
    else if (path === '/admin/overview') switchTab('overview');
    else if (path === '/admin/inbox') switchTab('inbox');
    else if (path === '/admin/settings') switchTab('settings');
    else switchTab('apps');
    refreshInboxCount();
  }

  const TITLES = {
    apps: 'Modded Apps Manager',
    movies: 'Movies & Streaming',
    lessons: 'STEM Curriculum & Blog',
    overview: 'Platform Overview',
    reports: 'Moderation Reports',
    users: 'User Management',
    verify: 'Verification Requests',
    ads: 'Ad Approvals',
    opps: 'Opportunities Review',
    tasks: 'Tasks: earn karma',
    phases: 'Points Phases',
    inbox: 'Inbox: reports, requests & messages',
    growth: 'Growth & Analytics',
    settings: 'Setup & Security',
    matches: 'Sports Matches',
    appeals: 'User Appeals',
    audit: 'Admin Audit Log'
  };

  function switchTab(tab) {
    activeTab = tab;
    document.querySelectorAll('.adm-nav').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    document.getElementById('admPageTitle').textContent = TITLES[tab] || 'Admin';
    document.getElementById('topAddApp').style.display = tab === 'apps' ? 'inline-flex' : 'none';
    const body = document.getElementById('admBody');
    body.innerHTML = `<div class="adm-boot" style="min-height:240px"><div class="adm-spinner"></div><span>Loading…</span></div>`;
    if (tab === 'chatbg') paintBg(); else loaders[tab]?.();
    refreshIcons();
  }

  async function paintBg() {
    const body = document.getElementById('admBody');
    try {
      const [{ items }, { banners }, mod] = await Promise.all([api('/api/messages/backgrounds'), api('/api/pfx/banner/current'), api('/api/admin/mod-apps')]);
      const tile = (img, title, attr) => `<figure>${img ? `<img src="${esc(img)}" alt="">` : '<div></div>'}<figcaption>${esc(title)}</figcaption><button ${attr}>Remove</button></figure>`;
      const card = (title, help, form, extra = '') => `<section class="adm-card ap"><h3>${title}</h3><p>${help}</p><div class="ap-form">${form}</div>${extra}</section>`;
      body.innerHTML = '<div class="ap-wrap">'
        + card('Arena banners', 'Shown in the first Arena card. Several banners take turns. A wide image (2:1) fits best.',
          '<input id="arImg" placeholder="Image link (https://…)"><input id="arLink" placeholder="Click-through link (optional)"><button id="arSave">Add banner</button>',
          `<div class="ap-grid wide">${(banners || []).map(x => tile(x.image, x.link || 'No link', `data-ban="${x._id}"`)).join('')}</div>`)
        + card('Chat backgrounds', 'Users choose one of these inside a chat.',
          '<input id="bgName" placeholder="Name" maxlength="30"><input id="bgUrl" placeholder="Image link (https://…)"><button id="bgAdd">Add background</button>',
          `<div class="ap-grid">${items.map(x => tile(x.url, x.name, `data-bg="${x._id}"`)).join('')}</div>`)
        + card('Role labels', 'Give a user a verified role on their profile.',
          '<input id="rlUser" placeholder="Username"><select id="rlRole"><option value="">No label</option><option>Verified coach</option><option>Verified scout</option><option>Verified journalist</option></select><button id="rlSave">Save label</button>')
        + card('Mod Apps section', mod.on ? 'It is ON, so Google ads are turned off.' : 'It is OFF and hidden from the site.', `<button id="modSw">Turn ${mod.on ? 'off' : 'on'}</button>`)
        + '</div>';
      const val = id => body.querySelector('#' + id).value;
      const run = async f => { try { await f(); paintBg(); } catch (e) { alert(e.message); } };
      const on = (id, f) => { body.querySelector('#' + id).onclick = () => run(f); };
      on('arSave', () => api('/api/admin/arena-banner', 'POST', { image: val('arImg'), link: val('arLink') }));
      on('bgAdd', () => api('/api/admin/chat-backgrounds', 'POST', { name: val('bgName'), url: val('bgUrl') }));
      on('rlSave', () => api('/api/admin/role-label', 'POST', { username: val('rlUser'), role: val('rlRole') }));
      on('modSw', () => api('/api/admin/mod-apps', 'POST', { on: !mod.on }));
      body.querySelectorAll('[data-ban]').forEach(x => x.onclick = () => run(() => api('/api/admin/arena-banner/' + x.dataset.ban, 'DELETE')));
      body.querySelectorAll('[data-bg]').forEach(x => x.onclick = () => run(() => api('/api/admin/chat-backgrounds/' + x.dataset.bg, 'DELETE')));
    } catch (e) { body.textContent = e.message; }
  }

  function setInboxCount(n) { const b = document.getElementById('inboxCount'); if (!b) return; b.textContent = n; b.hidden = !n; }
  async function refreshInboxCount() { try { const d = await api('/api/admin/inbox?status=open'); setInboxCount(d.open); } catch (_) {} }
  async function paintAppStats() {
    const host = document.getElementById('appStats'); if (!host) return;
    try {
      const s = await api('/api/admin/app-stats');
      const max = Math.max(1, ...s.series.map(x => x.downloads)), total = s.series.reduce((a, x) => a + x.downloads, 0);
      host.innerHTML = `<div class="adm-card"><h3>${ico('bar-chart-3')} Downloads, last 14 days <span style="color:var(--muted);font-weight:500;font-size:13px">· ${total.toLocaleString()} total</span></h3>
        <div style="display:flex;align-items:flex-end;gap:4px;height:90px;margin:14px 0 4px">${s.series.map(x => `<div title="${x.day}: ${x.downloads}" style="flex:1;background:var(--green);border-radius:4px 4px 0 0;min-height:2px;height:${Math.max(2, Math.round(x.downloads / max * 100))}%;opacity:${x.downloads ? 1 : .25}"></div>`).join('')}</div>
        <div style="display:flex;justify-content:space-between;color:var(--muted);font-size:11px"><span>${s.series[0].day.slice(5)}</span><span>${s.series[13].day.slice(5)}</span></div>
        ${s.top.length ? `<div style="margin-top:14px">${s.top.slice(0, 8).map(a => `<div class="adm-list-item" style="gap:8px"><div style="min-width:0"><b style="overflow-wrap:anywhere">${esc(a.title)}</b><br><small style="color:var(--muted)">${a.last7} this week · ${a.downloads.toLocaleString()} all time · ★ ${Number(a.rating).toFixed(1)} (${a.reviews})</small></div>${a.openReports ? `<span class="pill red">${a.openReports} report${a.openReports > 1 ? 's' : ''}</span>` : ''}</div>`).join('')}</div>` : ''}
        <p style="color:var(--muted);font-size:12px;margin:10px 0 0">Ad impressions and earnings are in your AdSense dashboard.</p></div>`;
      refreshIcons();
    } catch (_) { host.innerHTML = ''; }
  }

  const loaders = {
    async apps() {
      const body = document.getElementById('admBody');
      try {
        const d = await api('/api/apps/admin/all');
        cachedApps = d.apps || [];
        const totalDownloads = cachedApps.reduce((s, a) => s + (a.downloadsCount || 0), 0);
        const featuredCount = cachedApps.filter(a => a.featured).length;
        body.innerHTML = `
          <div class="stat-grid">
            <div class="stat-box accent"><small>Total Modded Apps</small><strong>${cachedApps.length}</strong></div>
            <div class="stat-box"><small>Published</small><strong>${cachedApps.filter(a => a.status === 'published').length}</strong></div>
            <div class="stat-box"><small>Featured</small><strong>${featuredCount}</strong></div>
            <div class="stat-box"><small>Total Downloads</small><strong>${totalDownloads.toLocaleString()}</strong></div>
          </div>

          <div id="appStats"></div>

          <div class="adm-card">
            <div class="adm-card-head">
              <h3>${ico('smartphone')} Uploaded Modded Apps &amp; Games</h3>
              <button class="btn-primary btn-sm" id="cardAddApp">${ico('plus')} Upload New Mod App</button>
              <button class="btn-outline btn-sm" id="chkLinks" style="margin-left:8px">${ico('link')} Check download links</button>
            </div>
            ${cachedApps.length ? `
              <div id="bulkBar" class="row-actions" hidden style="margin:0 0 10px;align-items:center"><b id="bkCount" style="font-size:13px"></b>
                <button class="btn-primary btn-sm" data-bulk="publish">Publish</button><button class="btn-outline btn-sm" data-bulk="draft">Hide (draft)</button><button class="btn-outline btn-sm" data-bulk="feature">Feature</button><button class="btn-outline btn-sm" data-bulk="unfeature">Unfeature</button><button class="btn-danger btn-sm" data-bulk="delete">Delete</button></div>
              <div class="table-wrap">
                <table class="adm-table">
                  <thead>
                    <tr>
                      <th style="width:28px"><input type="checkbox" id="bkAll" aria-label="Select all"></th><th>App / Game</th>
                      <th>Category &amp; Platform</th>
                      <th>Version &amp; Size</th>
                      <th>Downloads</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${cachedApps.map(a => `
                      <tr>
                        <td data-label=""><input type="checkbox" class="bkSel" value="${a._id}" aria-label="Select"></td>
                        <td>
                          <div class="app-cell">
                            <img class="app-thumb" src="${esc(a.logoUrl || '/icon-192.png')}" alt="" onerror="this.src='/icon-192.png'">
                            <div>
                              <b>${esc(a.title)} ${a.featured ? '<span class="pill gold">★ Featured</span>' : ''}</b>
                              <small>${esc(a.developer || 'Modded')} · ${(a.screenshots || []).length} screenshots</small>
                            </div>
                          </div>
                        </td>
                        <td data-label="Category / platform">
                          <span class="pill green">${esc(a.category)}</span>
                          <div style="margin-top:4px;font-size:11px;color:var(--muted)">${esc(a.platform || 'Android APK')}</div>
                        </td>
                        <td data-label="Version / size">
                          <b>${esc(a.version)}</b>
                          <div style="font-size:11px;color:var(--muted)">${esc(a.fileSize)}</div>
                        </td>
                        <td data-label="Downloads"><b>${(a.downloadsCount || 0).toLocaleString()}</b></td>
                        <td data-label="Status"><span class="pill ${a.status === 'published' ? 'green' : ''}">${esc(a.status)}</span>${a.status === 'published' ? `<br><span class="pill ${a.linkStatus === 'broken' ? 'red' : a.linkStatus === 'ok' ? 'green' : ''}" title="${a.linkCheckedAt ? 'Checked ' + new Date(a.linkCheckedAt).toLocaleString() : 'Not checked yet'}" style="margin-top:4px">link: ${esc(a.linkStatus || 'unchecked')}</span>` : ''}</td>
                        <td>
                          <div class="row-actions">
                            <button class="btn-outline btn-sm" data-edit-app="${a._id}">${ico('edit-3')} Edit</button>
                            <button class="btn-danger btn-sm" data-del-app="${a._id}">${ico('trash-2')}</button>
                          </div>
                        </td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : `<div class="adm-empty">No modded apps uploaded yet. Click <b>Upload New Mod App</b> to add your first game or app!</div>`}
          </div>
        `;
        document.getElementById('cardAddApp').onclick = () => openAppModal();
        document.getElementById('chkLinks').onclick = async () => { try { await api('/api/apps/admin/check-links', 'POST', {}); notify('Checking links. Reload this tab in a minute.'); } catch (e) { notify(e.message); } };
        {
          const bar = document.getElementById('bulkBar'), sels = () => [...document.querySelectorAll('.bkSel')], picked = () => sels().filter(x => x.checked).map(x => x.value);
          const sync = () => { if (!bar) return; const n = picked().length; bar.hidden = !n; document.getElementById('bkCount').textContent = n + ' selected'; };
          sels().forEach(x => x.onchange = sync);
          const all = document.getElementById('bkAll'); if (all) all.onchange = () => { sels().forEach(x => x.checked = all.checked); sync(); };
          document.querySelectorAll('[data-bulk]').forEach(b => b.onclick = async () => {
            const ids = picked(), action = b.dataset.bulk;
            if (action === 'delete' && !(await bzConfirm('This cannot be undone.', { title: 'Delete ' + ids.length + ' app(s)?', okText: 'Delete', danger: true }))) return;
            try { const r = await api('/api/apps/admin/bulk', 'POST', { ids, action }); notify(r.count + ' updated'); loaders.apps(); } catch (e) { notify(e.message); }
          });
        }
        paintAppStats();
        body.querySelectorAll('[data-edit-app]').forEach(b => {
          b.onclick = () => {
            const app = cachedApps.find(x => x._id === b.dataset.editApp);
            if (app) openAppModal(app);
          };
        });
        body.querySelectorAll('[data-del-app]').forEach(b => {
          b.onclick = async () => {
            if (!await bzConfirm('It will be removed permanently.', { title: 'Delete this modded app?', okText: 'Delete', danger: true })) return;
            try {
              await api('/api/apps/' + b.dataset.delApp, 'DELETE');
              notify('App deleted');
              loaders.apps();
            } catch (e) { notify(e.message); }
          };
        });
        refreshIcons();
      } catch (e) {
        body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`;
      }
    },

    async movies() {
      const body = document.getElementById('admBody');
      try {
        const d = await api('/api/movies?limit=80');
        const list = d.movies || [];
        body.innerHTML = `
          <div class="adm-card">
            <div class="adm-card-head">
              <h3>${ico('film')} Movies &amp; Series (${list.length}) ${d.usingDemo ? '<span class="pill gold">Demo Catalog</span>' : ''}</h3>
              <button class="btn-primary btn-sm" id="addMovieBtn">${ico('plus')} Add Movie</button>
            </div>
            <div class="table-wrap">
              <table class="adm-table">
                <thead><tr><th>Title</th><th>Type</th><th>Year</th><th>Views</th><th>Actions</th></tr></thead>
                <tbody>
                  ${list.map(m => `
                    <tr>
                      <td><b>${esc(m.title)}</b>${m.featured ? ' <span class="pill green">Featured</span>' : ''}</td>
                      <td>${esc(m.subjectType || 'movie')}</td>
                      <td>${esc(m.year || '')}</td>
                      <td>${Number(m.views || 0).toLocaleString()}</td>
                      <td>
                        <div class="row-actions">
                          <a class="btn-outline btn-sm" href="/movies/${encodeURIComponent(m.slug || m._id)}" target="_blank">${ico('eye')} Watch</a>
                          ${m.isDemo ? '' : `<button class="btn-danger btn-sm" data-del-movie="${esc(m._id)}">${ico('trash-2')}</button>`}
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `;
        document.getElementById('addMovieBtn').onclick = () => openMovieModal();
        body.querySelectorAll('[data-del-movie]').forEach(b => {
          b.onclick = async () => {
            if (!await bzConfirm('Viewers will no longer be able to watch it.', { title: 'Remove this movie?', okText: 'Remove', danger: true })) return;
            try {
              await api('/api/movies/' + encodeURIComponent(b.dataset.delMovie), 'DELETE');
              notify('Movie removed');
              loaders.movies();
            } catch (e) { notify(e.message); }
          };
        });
        refreshIcons();
      } catch (e) {
        body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`;
      }
    },

    async lessons() {
      const body = document.getElementById('admBody');
      try {
        const d = await api('/api/learn');
        cachedLessons = d.lessons || [];
        body.innerHTML = `
          <div class="adm-card">
            <div class="adm-card-head">
              <h3>${ico('book-open')} STEM &amp; AI Lessons (${cachedLessons.length})</h3>
              <button class="btn-primary btn-sm" id="addLessonBtn">${ico('plus')} Create Lesson</button>
            </div>
            <div class="table-wrap">
              <table class="adm-table">
                <thead><tr><th>Title</th><th>Category</th><th>Level</th><th>Read Time</th><th>Actions</th></tr></thead>
                <tbody>
                  ${cachedLessons.map(l => `
                    <tr>
                      <td><b>${esc(l.title)}</b></td>
                      <td><span class="pill green">${esc(l.category)}</span></td>
                      <td><span class="pill gold">${esc(l.level)}</span></td>
                      <td>${esc(l.readTime)}</td>
                      <td>
                        <div class="row-actions">
                          <a class="btn-outline btn-sm" href="/learn/${encodeURIComponent(l.id)}" target="_blank">${ico('eye')} View</a>
                          <button class="btn-danger btn-sm" data-del-lesson="${esc(l.id)}">${ico('trash-2')}</button>
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `;
        document.getElementById('addLessonBtn').onclick = () => openLessonModal();
        body.querySelectorAll('[data-del-lesson]').forEach(b => {
          b.onclick = async () => {
            if (!await bzConfirm('This cannot be undone.', { title: 'Delete this lesson?', okText: 'Delete', danger: true })) return;
            try {
              await api('/api/learn/' + encodeURIComponent(b.dataset.delLesson), 'DELETE');
              notify('Lesson deleted');
              loaders.lessons();
            } catch (e) { notify(e.message); }
          };
        });
        refreshIcons();
      } catch (e) {
        body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`;
      }
    },

    async overview() {
      const body = document.getElementById('admBody');
      try {
        const s = await api('/api/admin/stats');
        const box = (val, label, acc = '') => `<div class="stat-box ${acc}"><small>${label}</small><strong>${val ?? 0}</strong></div>`;
        body.innerHTML = `
          <div class="stat-grid">
            ${box(s.apps, 'Modded Apps', 'accent')}
            ${box(s.users, 'Total Users')}
            ${box(s.newUsers, 'New Users (7d)')}
            ${box(s.posts, 'Published Posts')}
            ${box(s.openReports, 'Open Reports')}
            ${box(s.pendingVerification, 'Verify Requests')}
            ${box(s.pendingAds, 'Ads to Review')}
            ${box(s.pendingOpps, 'Opps to Review')}
            ${box(s.pendingAppeals, 'Appeals')}
            ${box(s.tracks, 'Music Tracks')}
            ${box(s.matches, 'Sports Matches')}
            ${box(s.messagesToday, 'Messages (24h)')}
          </div>
        `;
      } catch (e) {
        body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`;
      }
    },

    async reports() {
      const body = document.getElementById('admBody');
      try {
        const { reports } = await api('/api/admin/reports');
        body.innerHTML = reports.length ? reports.map(r => `
          <div class="adm-list-item">
            <div>
              <b>@${esc(r.targetUser?.username || '—')}</b> · <small style="color:var(--muted)">${esc(r.targetType)} · ${ago(r.createdAt)}</small>
              <div style="margin-top:4px;color:#ccc">${esc(r.reason || r.targetPost?.text || 'No details')}</div>
            </div>
            <div class="row-actions">
              ${r.targetPost ? `<button class="btn-outline btn-sm" data-ra="remove_post" data-id="${r._id}">Remove Post</button>` : ''}
              <button class="btn-danger btn-sm" data-ra="suspend_user" data-id="${r._id}">Suspend</button>
              <button class="btn-outline btn-sm" data-ra="dismiss" data-id="${r._id}">Dismiss</button>
            </div>
          </div>
        `).join('') : `<div class="adm-empty">No open moderation reports.</div>`;
        body.querySelectorAll('[data-ra]').forEach(b => {
          b.onclick = async () => {
            try {
              await api(`/api/admin/reports/${b.dataset.id}/resolve`, 'POST', { action: b.dataset.ra });
              notify('Report updated');
              loaders.reports();
            } catch (e) { notify(e.message); }
          };
        });
      } catch (e) { body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`; }
    },

    async users(q = '') {
      const body = document.getElementById('admBody');
      try {
        const { users } = await api('/api/admin/users?q=' + encodeURIComponent(q));
        body.innerHTML = `
          <div class="adm-card">
            <div class="adm-field" style="margin-bottom:14px">
              <input id="usrSearch" value="${esc(q)}" placeholder="Search username, name, or email (press Enter)…">
            </div>
            ${users.map(u => `
              <div class="adm-list-item">
                <div>
                  <b>@${esc(u.username)}</b> <span class="pill ${u.role === 'admin' ? 'green' : ''}">${esc(u.role)}</span> <span class="pill">${esc(u.status)}</span>
                  <div style="font-size:12px;color:var(--muted);margin-top:3px">${esc(u.email)} · Karma: ${u.karma || 0}</div>
                </div>
                <div class="row-actions">
                  ${u.status === 'active'
                    ? `<button class="btn-danger btn-sm" data-up='{"status":"suspended"}' data-id="${u._id}">Suspend</button>`
                    : `<button class="btn-outline btn-sm" data-up='{"status":"active"}' data-id="${u._id}">Reinstate</button>`}
                  <button class="btn-outline btn-sm" data-up='{"isVerified":${!u.isVerified}}' data-id="${u._id}">${u.isVerified ? 'Unverify' : 'Verify'}</button>
                  <button class="btn-outline btn-sm" data-up='{"role":"${u.role === 'moderator' ? 'user' : 'moderator'}"}' data-id="${u._id}">${u.role === 'moderator' ? 'Remove Mod' : 'Make Mod'}</button>
                </div>
              </div>
            `).join('') || `<div class="adm-empty">No users found.</div>`}
          </div>
        `;
        document.getElementById('usrSearch').onkeydown = e => { if (e.key === 'Enter') loaders.users(e.target.value.trim()); };
        body.querySelectorAll('[data-up]').forEach(b => {
          b.onclick = async () => {
            try {
              await api('/api/admin/users/' + b.dataset.id, 'PATCH', JSON.parse(b.dataset.up));
              notify('User updated');
              loaders.users(q);
            } catch (e) { notify(e.message); }
          };
        });
      } catch (e) { body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`; }
    },

    async verify() {
      const body = document.getElementById('admBody');
      try {
        const { requests } = await api('/api/admin/verification');
        body.innerHTML = requests.length ? requests.map(v => `
          <div class="adm-list-item">
            <div><b>@${esc(v.user?.username)}</b> · <span class="pill gold">${esc(v.plan)}</span> · ${ago(v.createdAt)}</div>
            <div class="row-actions">
              <button class="btn-primary btn-sm" data-vd="approve" data-id="${v._id}">Approve</button>
              <button class="btn-danger btn-sm" data-vd="reject" data-id="${v._id}">Reject</button>
            </div>
          </div>
        `).join('') : `<div class="adm-empty">No pending verification requests.</div>`;
        body.querySelectorAll('[data-vd]').forEach(b => {
          b.onclick = async () => {
            try { await api('/api/admin/verification/' + b.dataset.id, 'POST', { decision: b.dataset.vd }); notify('Done'); loaders.verify(); }
            catch (e) { notify(e.message); }
          };
        });
      } catch (e) { body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`; }
    },

    async ads() {
      const body = document.getElementById('admBody');
      const F = { ads: ['title', 'text', 'mediaUrl', 'ctaUrl', 'days'], arena: ['title', 'category', 'mediaUrl', 'body'] };
      const L = { title: 'Title', text: 'Ad text', mediaUrl: 'Image link (https)', ctaUrl: 'Opens link (https)', days: 'Days to run (1-30)', category: 'Sport', body: 'Story' };
      try {
        const data = {};
        for (const k in F) data[k] = (await api('/api/manage/' + k)).items;
        body.innerHTML = Object.keys(F).map(k => `<h3>${k === 'ads' ? 'Ads' : 'Arena TV'}</h3>
          <form data-kind="${k}" style="display:grid;gap:8px;margin-bottom:12px"><input type="hidden" name="id">${F[k].map(f => f === 'body' ? `<textarea name="${f}" rows="5" placeholder="${L[f]}"></textarea>` : `<input name="${f}" placeholder="${L[f]}" ${f === 'title' || f === 'ctaUrl' ? 'required' : ''}>`).join('')}<button class="btn-primary btn-sm">Save</button></form>
          ${data[k].map(a => `<div class="adm-list-item"><div><b>${esc(a.title)}</b><div style="font-size:12px;color:var(--muted)">${a.status === 'approved' && a.endsAt && new Date(a.endsAt) < new Date() ? 'ended' : esc(a.status)}${k === 'ads' ? ` · ${a.impressions} views · ${a.clicks} clicks` : ''}</div></div><div class="row-actions">${['edit', a.status === 'approved' ? 'pause' : 'approve', 'delete'].map(x => `<button class="btn-outline btn-sm" data-act="${x}" data-k="${k}" data-id="${a._id}">${x}</button>`).join('')}</div></div>`).join('')}`).join('');
        const rv = (await api('/api/tasks/reviews')).items;
        body.insertAdjacentHTML('afterbegin', `<h3>Task proofs to review (${rv.length})</h3>` + rv.map(x => `<div class="adm-list-item"><div><b>${esc(x.task?.title || '')}</b> · @${esc(x.user?.username || '')}<div>${esc(x.reason || '')}</div><img src="${esc(x.proof)}" alt="proof" style="max-width:220px"></div><div class="row-actions">${[1, 0].map(n => `<button class="btn-outline btn-sm" data-rv="${x._id}" data-ok="${n}">${n ? 'approve' : 'reject'}</button>`).join('')}</div></div>`).join(''));
        body.querySelectorAll('[data-rv]').forEach(b => b.onclick = async () => { try { await api('/api/tasks/reviews/' + b.dataset.rv, 'POST', { ok: b.dataset.ok === '1' }); loaders.ads(); } catch (er) { notify(er.message); } });
        const log = (await api('/api/manage/ailog')).items;
        body.insertAdjacentHTML('beforeend', `<h3>AI decisions</h3>` + log.map(x => `<div class="adm-list-item"><div><b>${esc(x.kind)}: ${esc(x.verdict)}</b><div>${esc(x.reason || '')}</div></div>${x.post ? `<button class="btn-outline btn-sm" data-undo="${x.post}">restore post</button>` : ''}</div>`).join(''));
        body.querySelectorAll('[data-undo]').forEach(b => b.onclick = async () => { try { await api('/api/manage/posts', 'POST', { id: b.dataset.undo, status: 'published' }); notify('Post restored'); } catch (er) { notify(er.message); } });
        body.querySelectorAll('form').forEach(f => f.onsubmit = async e => {
          e.preventDefault();
          const v = Object.fromEntries([...new FormData(f)].filter(([n, x]) => x || n !== 'days'));
          try { await api('/api/manage/' + f.dataset.kind, 'POST', v); notify('Saved'); loaders.ads(); } catch (er) { notify(er.message); }
        });
        body.querySelectorAll('[data-act]').forEach(btn => btn.onclick = async () => {
          const { act, k, id } = btn.dataset, url = '/api/manage/' + k;
          try {
            if (act === 'edit') { const f = body.querySelector(`form[data-kind="${k}"]`), a = data[k].find(x => x._id === id); f.elements.id.value = id; F[k].forEach(n => f.elements[n].value = a[n] ?? ''); f.scrollIntoView(); return; }
            if (act === 'delete') { if (!confirm('Delete this item?')) return; await api(url + '/' + id, 'DELETE'); }
            else await api(url, 'POST', { id, status: act === 'pause' ? 'paused' : 'approved' });
            loaders.ads();
          } catch (er) { notify(er.message); }
        });
      } catch (e) { body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`; }
    },

    async opps() {
      const body = document.getElementById('admBody');
      try {
        const { opportunities } = await api('/api/admin/opportunities');
        body.innerHTML = opportunities.length ? opportunities.map(o => `
          <div class="adm-list-item">
            <div><b>${esc(o.title)}</b> · <span class="pill">${esc(o.type)}</span><div style="font-size:12px;color:var(--muted)">${esc((o.description || '').slice(0, 140))}</div></div>
            <div class="row-actions">
              <button class="btn-primary btn-sm" data-op="approve" data-id="${o._id}">Approve</button>
              <button class="btn-danger btn-sm" data-op="reject" data-id="${o._id}">Reject</button>
            </div>
          </div>
        `).join('') : `<div class="adm-empty">No pending opportunities.</div>`;
        body.querySelectorAll('[data-op]').forEach(b => {
          b.onclick = async () => {
            try { await api('/api/admin/opportunities/' + b.dataset.id, 'POST', { decision: b.dataset.op }); notify('Done'); loaders.opps(); }
            catch (e) { notify(e.message); }
          };
        });
      } catch (e) { body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`; }
    },

    async tasks() {
      const body = document.getElementById('admBody');
      const TYPES = [['post', 'Make posts'], ['comment', 'Write comments'], ['follow', 'Follow people'], ['invite', 'Invite friends'], ['profile', 'Complete profile (photo + bio)'], ['email', 'Verify email'], ['checkin', 'Check-in streak (days)'], ['link', 'Open a link']];
      const PERIOD = { once: 'One-time', daily: 'Daily', weekly: 'Weekly' };
      let list = [], editing = null;
      const dt = v => v ? new Date(new Date(v).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
      const draw = () => {
        const t = editing || { type: 'post', period: 'daily', target: 1, reward: 5, icon: 'star', minSeconds: 8, active: true, order: 0, maxClaims: 0 };
        body.innerHTML = `
          <div class="adm-card"><h3>${ico('plus-circle')} ${editing ? 'Edit task' : 'New task'}</h3>
            <p style="color:var(--muted);font-size:13px;margin:4px 0 14px">Users see active tasks on their Tasks page, do them, then claim the karma. Progress is checked on the server.</p>
            <form id="tkForm">
              <div class="adm-grid-2">
                <div class="adm-field"><label>Title</label><input name="title" maxlength="80" required value="${esc(t.title || '')}" placeholder="e.g. Share your thoughts"></div>
                <div class="adm-field"><label>Icon (lucide name)</label><input name="icon" maxlength="40" value="${esc(t.icon || 'star')}" placeholder="star, message-circle, user-plus…"></div>
              </div>
              <div class="adm-field"><label>Description</label><input name="description" maxlength="240" value="${esc(t.description || '')}" placeholder="Short instructions for the user"></div>
              <div class="adm-grid-2">
                <div class="adm-field"><label>What must the user do?</label><select name="type" id="tkType">${TYPES.map(([v, n]) => `<option value="${v}" ${t.type === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
                <div class="adm-field" id="tkTargetF"><label>How many times</label><input name="target" type="number" min="1" max="1000" value="${t.target || 1}"></div>
              </div>
              <div class="adm-grid-2">
                <div class="adm-field"><label>Reward (karma)</label><input name="reward" type="number" min="1" max="1000" required value="${t.reward || 5}"></div>
                <div class="adm-field"><label>How often can it be claimed?</label><select name="period">${Object.entries(PERIOD).map(([v, n]) => `<option value="${v}" ${t.period === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
              </div>
              <div class="adm-grid-2" id="tkLinkF">
                <div class="adm-field"><label>Link (https://)</label><input name="url" value="${esc(t.url || '')}" placeholder="https://…"></div>
                <div class="adm-field"><label>Seconds before claim unlocks</label><input name="minSeconds" type="number" min="3" max="120" value="${t.minSeconds || 8}"></div>
              </div>
              <div class="adm-grid-2">
                <div class="adm-field"><label>Starts (optional)</label><input name="startsAt" type="datetime-local" value="${dt(t.startsAt)}"></div>
                <div class="adm-field"><label>Ends (optional)</label><input name="endsAt" type="datetime-local" value="${dt(t.endsAt)}"></div>
              </div>
              <div class="adm-grid-2">
                <div class="adm-field"><label>Max total claims (0 = unlimited)</label><input name="maxClaims" type="number" min="0" value="${t.maxClaims || 0}"></div>
                <div class="adm-field"><label>Order (lower shows first)</label><input name="order" type="number" value="${t.order || 0}"></div>
              </div>
              <label style="display:flex;gap:8px;align-items:center;margin:0 0 14px"><input type="checkbox" name="active" ${t.active !== false ? 'checked' : ''}> Active (visible to users)</label>
              <div class="row-actions"><button class="btn-primary" type="submit">${editing ? 'Save changes' : 'Create task'}</button>${editing ? '<button class="btn-outline" type="button" id="tkCancel">Cancel</button>' : ''}</div>
            </form></div>
          <h3 style="margin:22px 0 10px">All tasks (${list.length})</h3>
          ${list.length ? list.map(x => `<div class="adm-list-item"><div style="min-width:0"><b>${esc(x.title)}</b> <span class="pill">${esc(x.type)}${['profile', 'email', 'link'].includes(x.type) ? '' : ' ×' + x.target}</span> <span class="pill">${PERIOD[x.period]}</span> <span class="pill">+${x.reward} karma</span>${x.active ? '' : ' <span class="pill">hidden</span>'}<div style="font-size:12px;color:var(--muted);overflow-wrap:anywhere">${esc(x.description || '')} · ${x.claimsCount || 0} claimed${x.maxClaims ? ' of ' + x.maxClaims : ''}</div></div>
            <div class="row-actions"><button class="btn-outline btn-sm" data-edit="${x._id}">Edit</button><button class="btn-danger btn-sm" data-del="${x._id}">Delete</button></div></div>`).join('') : '<div class="adm-empty">No tasks yet. Create the first one above.</div>'}`;
        const sync = () => { const ty = $q('#tkType').value; $q('#tkTargetF').style.display = ['profile', 'email', 'link'].includes(ty) ? 'none' : ''; $q('#tkLinkF').style.display = ty === 'link' ? '' : 'none'; };
        $q('#tkType').onchange = sync; sync();
        $q('#tkCancel')?.addEventListener('click', () => { editing = null; draw(); });
        $q('#tkForm').onsubmit = async ev => {
          ev.preventDefault(); const f = new FormData(ev.target), b = Object.fromEntries(f.entries()); b.active = f.has('active');
          try { await api('/api/admin/tasks' + (editing ? '/' + editing._id : ''), editing ? 'PATCH' : 'POST', b); notify(editing ? 'Task saved' : 'Task created'); editing = null; await load(); } catch (e) { notify(e.message); }
        };
        body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { editing = list.find(x => x._id === b.dataset.edit); draw(); window.scrollTo(0, 0); });
        body.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
          if (!await bzConfirm('Users keep the karma they already earned.', { title: 'Delete this task?', okText: 'Delete', danger: true })) return;
          try { await api('/api/admin/tasks/' + b.dataset.del, 'DELETE'); notify('Deleted'); await load(); } catch (e) { notify(e.message); }
        });
        refreshIcons();
      };
      const $q = s => body.querySelector(s);
      async function load() { try { list = (await api('/api/admin/tasks')).tasks; draw(); } catch (e) { body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`; } }
      load();
    },

    async phases() {
      const body = document.getElementById('admBody');
      const STATUS = { current: 'Current phase', next: 'Coming next', done: 'Completed' };
      let list = [], editing = null;
      const $q = s => body.querySelector(s);
      const d10 = v => v ? new Date(v).toISOString().slice(0, 10) : '';
      const draw = () => {
        const p = editing || { status: 'next', order: list.length };
        body.innerHTML = `
          <div class="adm-card"><h3>${ico('milestone')} ${editing ? 'Edit phase' : 'New phase'}</h3>
            <p style="color:var(--muted);font-size:13px;margin:4px 0 14px">These appear on every user's Points tab. Mark one phase as <b>Current</b>; the others show under "Next phases". Nothing is fixed in the app.</p>
            <form id="phForm">
              <div class="adm-field"><label>Title</label><input name="title" maxlength="80" required value="${esc(p.title || '')}" placeholder="e.g. Phase 3: App-Crypto Wallet"></div>
              <div class="adm-field"><label>Details</label><textarea name="body" maxlength="300" rows="3" placeholder="What happens in this phase?">${esc(p.body || '')}</textarea></div>
              <div class="adm-grid-2">
                <div class="adm-field"><label>Date (optional)</label><input name="date" type="date" value="${d10(p.date)}"></div>
                <div class="adm-field"><label>Status</label><select name="status">${Object.entries(STATUS).map(([v, n]) => `<option value="${v}" ${p.status === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
              </div>
              <div class="adm-field"><label>Order (lower shows first)</label><input name="order" type="number" value="${p.order || 0}"></div>
              <div class="row-actions"><button class="btn-primary" type="submit">${editing ? 'Save changes' : 'Add phase'}</button>${editing ? '<button class="btn-outline" type="button" id="phCancel">Cancel</button>' : ''}</div>
            </form></div>
          <h3 style="margin:22px 0 10px">Phases (${list.length})</h3>
          ${list.length ? list.map(x => `<div class="adm-list-item"><div style="min-width:0"><b>${esc(x.title)}</b> <span class="pill">${STATUS[x.status]}</span>${x.date ? ` <span class="pill">${d10(x.date)}</span>` : ''}<div style="font-size:12px;color:var(--muted);overflow-wrap:anywhere">${esc(x.body || '')}</div></div>
            <div class="row-actions"><button class="btn-outline btn-sm" data-edit="${x._id}">Edit</button><button class="btn-danger btn-sm" data-del="${x._id}">Delete</button></div></div>`).join('') : '<div class="adm-empty">No phases yet. Users see nothing on the Points tab until you add one.</div>'}`;
        $q('#phCancel')?.addEventListener('click', () => { editing = null; draw(); });
        $q('#phForm').onsubmit = async ev => {
          ev.preventDefault(); const b = Object.fromEntries(new FormData(ev.target).entries());
          try { await api('/api/admin/phases' + (editing ? '/' + editing._id : ''), editing ? 'PATCH' : 'POST', b); notify(editing ? 'Phase saved' : 'Phase added'); editing = null; await load(); } catch (e) { notify(e.message); }
        };
        body.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { editing = list.find(x => x._id === b.dataset.edit); draw(); window.scrollTo(0, 0); });
        body.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
          if (!await bzConfirm('It will disappear from every user\'s Points tab.', { title: 'Delete this phase?', okText: 'Delete', danger: true })) return;
          try { await api('/api/admin/phases/' + b.dataset.del, 'DELETE'); notify('Deleted'); await load(); } catch (e) { notify(e.message); }
        });
        refreshIcons();
      };
      async function load() { try { list = (await api('/api/admin/phases')).phases; draw(); } catch (e) { body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`; } }
      load();
    },

    async growth() {
      const body = document.getElementById('admBody');
      try {
        const g = await api('/api/admin/growth?days=30');
        const chart = (title, arr, color) => { const max = Math.max(1, ...arr), tot = arr.reduce((a, b) => a + b, 0); return `<div class="adm-card"><h3>${title} <span style="color:var(--muted);font-weight:500;font-size:13px">· ${tot.toLocaleString()} in 30 days</span></h3><div style="display:flex;align-items:flex-end;gap:3px;height:80px;margin:12px 0 4px">${arr.map((v, i) => `<div title="${g.days[i]}: ${v}" style="flex:1;background:${color};border-radius:3px 3px 0 0;min-height:2px;height:${Math.max(2, Math.round(v / max * 100))}%;opacity:${v ? 1 : .25}"></div>`).join('')}</div><div style="display:flex;justify-content:space-between;color:var(--muted);font-size:11px"><span>${g.days[0].slice(5)}</span><span>${g.days[g.days.length - 1].slice(5)}</span></div></div>`; };
        body.innerHTML = `<div class="adm-grid-3" style="margin-bottom:12px">
            <div class="adm-stat"><small>Total members</small><b>${g.totals.users.toLocaleString()}</b></div>
            <div class="adm-stat"><small>Active this week</small><b>${g.totals.active7.toLocaleString()}</b></div>
            <div class="adm-stat"><small>Published posts</small><b>${g.totals.posts.toLocaleString()}</b></div></div>
          ${chart('New sign-ups', g.signups, 'var(--green)')}${chart('Active members per day', g.active, '#4da3ff')}${chart('Visitors per day', g.visitors, '#f7b943')}${chart('Page views per day', g.views, '#b06bff')}
          <div class="adm-card"><h3>Top pages this week</h3>${g.topPages.length ? g.topPages.map(p => `<div class="adm-list-item"><b style="overflow-wrap:anywhere">${esc(p.path)}</b><span>${p.views.toLocaleString()}</span></div>`).join('') : '<p style="color:var(--muted)">No visits recorded yet. Counting starts after this update is live.</p>'}</div>`;
      } catch (e) { body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`; }
    },

    async inbox() {
      const body = document.getElementById('admBody');
      let type = '', status = 'open';
      const LBL = { report: 'Report', request: 'Request', contact: 'Message' };
      async function draw() {
        try {
          const d = await api('/api/admin/inbox?status=' + status + (type ? '&type=' + type : ''));
          setInboxCount(d.open);
          const chip = (k, v, label, cur) => `<button class="btn-outline btn-sm ${cur === v ? 'active' : ''}" style="${cur === v ? 'border-color:var(--green);color:var(--green)' : ''}" data-${k}="${v}">${label}</button>`;
          body.innerHTML = `
            <div class="adm-card"><div style="display:flex;flex-wrap:wrap;gap:8px">
              ${chip('type', '', 'All', type)}${chip('type', 'report', 'Reports', type)}${chip('type', 'request', 'Requests', type)}${chip('type', 'contact', 'Messages', type)}
              <span style="flex:1"></span>${chip('status', 'open', 'Open', status)}${chip('status', 'resolved', 'Resolved', status)}
            </div></div>
            ${d.items.length ? d.items.map(i => `
              <div class="adm-card" data-id="${i._id}">
                <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:6px">
                  <span class="pill ${i.type === 'report' ? 'red' : 'green'}">${LBL[i.type]}</span>
                  ${i.appTitle ? `<b>${esc(i.appTitle)}</b>` : ''}${i.reason ? `<span class="pill">${esc(i.reason)}</span>` : ''}
                  <small style="color:var(--muted);margin-left:auto">${new Date(i.createdAt).toLocaleString()}</small>
                </div>
                ${i.message ? `<p style="margin:4px 0 8px;white-space:pre-wrap;overflow-wrap:anywhere">${esc(i.message)}</p>` : ''}
                <small style="color:var(--muted)">${i.name ? esc(i.name) + ' · ' : ''}${i.email ? `<a href="mailto:${esc(i.email)}" style="color:var(--green)">${esc(i.email)}</a> · ` : ''}${i.user ? '@' + esc(i.user.username) : 'guest'}</small>
                <div class="row-actions" style="margin-top:10px">
                  <button class="btn-primary btn-sm" data-res="${i._id}" data-to="${i.status === 'open' ? 'resolved' : 'open'}">${i.status === 'open' ? 'Mark resolved' : 'Reopen'}</button>
                  <button class="btn-danger btn-sm" data-delin="${i._id}">Delete</button>
                </div>
              </div>`).join('') : '<div class="adm-empty">Nothing here. 🎉</div>'}`;
          body.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { type = b.dataset.type; draw(); });
          body.querySelectorAll('[data-status]').forEach(b => b.onclick = () => { status = b.dataset.status; draw(); });
          body.querySelectorAll('[data-res]').forEach(b => b.onclick = async () => { try { await api('/api/admin/inbox/' + b.dataset.res, 'PATCH', { status: b.dataset.to }); draw(); } catch (e) { notify(e.message); } });
          body.querySelectorAll('[data-delin]').forEach(b => b.onclick = async () => { if (!await bzConfirm('This cannot be undone.', { title: 'Delete this item?', okText: 'Delete', danger: true })) return; try { await api('/api/admin/inbox/' + b.dataset.delin, 'DELETE'); draw(); } catch (e) { notify(e.message); } });
        } catch (e) { body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`; }
      }
      draw();
    },

    async settings() {
      const body = document.getElementById('admBody');
      try {
        const h = await api('/api/admin/health');
        const row = (ok, title, fix) => `<div class="adm-list-item"><div><b>${ok ? '✅' : '⚠️'} ${title}</b>${ok ? '' : `<br><small style="color:var(--muted)">${fix}</small>`}</div></div>`;
        body.innerHTML = `
          <div class="adm-card"><h3>${ico('smartphone')} App download link</h3>
            <p style="color:var(--muted);font-size:13px;margin:6px 0 12px">The Install App button on the site opens this link in a new tab.</p>
            <div class="adm-field"><input id="appLink" type="url" placeholder="https://…"></div><button class="btn-primary btn-sm" id="appLinkSave">Save link</button></div>
          <div class="adm-card"><h3>${ico('list-checks')} Setup check</h3>
            ${row(h.storage !== 'ephemeral', 'Permanent file storage' + (h.storage === 's3' ? ' (bucket)' : h.storage === 'disk' ? ' (disk)' : ''), 'Uploaded images and APKs are lost on every redeploy. Set S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_PUBLIC_URL (and S3_ENDPOINT for Cloudflare R2 / Backblaze), or mount a Render disk and set UPLOAD_DIR.')}
            ${row(h.adsense, 'Google AdSense', 'Set ADSENSE_CLIENT (ca-pub-…) and ADSENSE_SLOT in Render.')}
            ${row(h.contactEmail, 'Contact email on the legal pages', 'Set CONTACT_EMAIL in Render (shown on Privacy, Terms, DMCA and Contact pages).')}
            ${row(h.push, 'Push alerts', 'Run  npx web-push generate-vapid-keys  and set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT (mailto:you@example.com).')}
            ${row(h.imageHost, 'Image hosting', 'Set IMGBB_API_KEY, or use the S3 storage above.')}
            ${row(h.footballData, 'Fixtures feed', 'Set FOOTBALL_DATA_API_KEY to load matches and team logos automatically.')}
            ${row(h.email, 'Email sending (welcome, password reset, weekly digest)', 'Set EMAIL_FROM_ADDRESS and either BREVO_API_KEY or RESEND_API_KEY.')}
            ${row(h.turnstile, 'Human check on sign-up (Cloudflare Turnstile)', 'Create a free Turnstile widget at dash.cloudflare.com, then set TURNSTILE_SITE_KEY and TURNSTILE_SECRET.')}
            ${row(h.android, 'Android app ownership file', 'After building the app, set ANDROID_PACKAGE and ANDROID_SHA256 (see the android folder).')}
          </div>
          <div class="adm-card" id="tfaCard"><h3>${ico('shield-check')} 2-step login</h3><div id="tfaBody" style="margin-top:8px">Loading…</div></div>
          <div class="adm-card"><h3>${ico('mail')} Test email</h3>
            <p style="color:var(--muted);font-size:13px;margin:6px 0 12px">Sends a sample of the weekly digest to an address you choose. The real digest goes out every Sunday morning (UTC) to members with a confirmed email.</p>
            <div class="adm-field"><input id="dgTo" type="email" placeholder="you@example.com"></div><button class="btn-primary btn-sm" id="dgGo">Send test</button></div>
          <div class="adm-card"><h3>${ico('download')} Backup</h3>
            <p style="color:var(--muted);font-size:13px;margin:6px 0 12px">Download your users, posts, mod apps, matches and more as one JSON file (password hashes are never included). Do this regularly and keep the file somewhere safe.</p>
            <button class="btn-primary btn-sm" id="bkGo">${ico('download')} Download backup</button>
          </div>
          <div class="adm-card"><h3>${ico('key-round')} Change admin password</h3>
            <p style="color:var(--muted);font-size:13px;margin:6px 0 12px">The username stays the one in Render (ADMIN_USERNAME). A password changed here is saved in the database and replaces ADMIN_PASSWORD. If you ever forget it, set ADMIN_FORCE_ENV=1 in Render and redeploy to go back to the Render password.</p>
            <div class="adm-grid-2">
              <div class="adm-field"><label>Current password</label><input id="pwCur" type="password" autocomplete="current-password"></div>
              <div class="adm-field"><label>New password (10+ characters)</label><input id="pwNew" type="password" autocomplete="new-password"></div>
              <div class="adm-field"><label>Repeat new password</label><input id="pwNew2" type="password" autocomplete="new-password"></div>
            </div>
            <button class="btn-primary btn-sm" id="pwGo">Change password</button>
          </div>`;
        api('/api/manage/app-link').then(d => { document.getElementById('appLink').value = d.url; }).catch(() => {});
        document.getElementById('appLinkSave').onclick = async () => { try { await api('/api/manage/app-link', 'POST', { url: document.getElementById('appLink').value }); notify('Saved'); } catch (e) { notify(e.message); } };
        document.getElementById('dgGo').onclick = async () => { try { const r = await api('/api/admin/digest-test', 'POST', { to: document.getElementById('dgTo').value }); notify(r.message); } catch (e) { notify(e.message); } };
        document.getElementById('bkGo').onclick = async () => {
          const b = document.getElementById('bkGo'); b.disabled = true;
          try {
            const r = await fetch('/api/admin/export', { headers: { Authorization: 'Bearer ' + token() } });
            if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Backup failed');
            const url = URL.createObjectURL(await r.blob()), a = document.createElement('a'); a.href = url; a.download = 'buzzer-backup-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
          } catch (e) { notify(e.message); }
          b.disabled = false;
        };
        (async function tfa() {
          const box = document.getElementById('tfaBody');
          try {
            const s = await api('/api/admin/2fa');
            if (s.enabled) {
              box.innerHTML = `<p style="margin:0 0 10px">✅ 2-step login is <b>on</b>${s.source === 'env' ? ' (set in Render)' : ''}.</p>${s.source === 'env' ? '' : `<div class="adm-grid-2"><div class="adm-field"><label>Password</label><input id="tfOffPw" type="password"></div><div class="adm-field"><label>Current code</label><input id="tfOffCode" inputmode="numeric" maxlength="7"></div></div><button class="btn-danger btn-sm" id="tfOff">Turn off</button>`}`;
              document.getElementById('tfOff')?.addEventListener('click', async () => { try { await api('/api/admin/2fa/disable', 'POST', { password: document.getElementById('tfOffPw').value, code: document.getElementById('tfOffCode').value }); notify('2-step login turned off'); loaders.settings(); } catch (e) { notify(e.message); } });
            } else {
              box.innerHTML = `<p style="color:var(--muted);font-size:13px;margin:0 0 10px">Adds a 6-digit code from Google Authenticator, Authy or Microsoft Authenticator to every admin sign-in. If you ever lose your phone, set ADMIN_DISABLE_2FA=1 in Render and redeploy.</p><button class="btn-primary btn-sm" id="tfOn">Set up 2-step login</button>`;
              document.getElementById('tfOn').onclick = async () => {
                try {
                  const d = await api('/api/admin/2fa/start', 'POST', {});
                  box.innerHTML = `<p style="margin:0 0 8px">1. In your authenticator app choose <b>Add account → Enter a setup key</b>.</p><p style="margin:0 0 8px">2. Account: <b>Buzzer Admin</b> · Key:</p><div style="padding:10px;border:1px dashed var(--line);border-radius:10px;font-family:monospace;letter-spacing:2px;word-break:break-all;user-select:all">${esc(d.secret)}</div><p style="margin:10px 0 8px">3. Type the 6-digit code the app shows:</p><div class="adm-field"><input id="tfCode" inputmode="numeric" maxlength="7" placeholder="123456"></div><button class="btn-primary btn-sm" id="tfOk">Turn on</button>`;
                  document.getElementById('tfOk').onclick = async () => { try { await api('/api/admin/2fa/confirm', 'POST', { code: document.getElementById('tfCode').value }); notify('2-step login is on'); loaders.settings(); } catch (e) { notify(e.message); } };
                } catch (e) { notify(e.message); }
              };
            }
          } catch (e) { box.textContent = e.message; }
        })();
        document.getElementById('pwGo').onclick = async () => {
          const cur = document.getElementById('pwCur').value, n1 = document.getElementById('pwNew').value, n2 = document.getElementById('pwNew2').value;
          if (n1 !== n2) return notify('The new passwords do not match');
          try { await api('/api/admin/change-password', 'POST', { current: cur, next: n1 }); notify('Password changed'); ['pwCur', 'pwNew', 'pwNew2'].forEach(i => document.getElementById(i).value = ''); }
          catch (e) { notify(e.message); }
        };
      } catch (e) { body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`; }
    },

    async matches() {
      const body = document.getElementById('admBody');
      try {
        const { matches } = await api('/api/sports/matches');
        body.innerHTML = `
          <div class="adm-card">
            <h3>Add Match</h3>
            <div class="adm-grid-2" style="margin-top:12px">
              <div class="adm-field"><label>League</label><input id="mLg" placeholder="NPFL / UCL"></div>
              <div class="adm-field"><label>Kickoff</label><input id="mK" type="datetime-local"></div>
              <div class="adm-field"><label>Home Team</label><input id="mH" placeholder="Home"></div>
              <div class="adm-field"><label>Away Team</label><input id="mA" placeholder="Away"></div>
              <div class="adm-field"><label>Home logo URL (optional, https)</label><input id="mHC" placeholder="https://..."></div>
              <div class="adm-field"><label>Away logo URL (optional, https)</label><input id="mAC" placeholder="https://..."></div>
              <div class="adm-field"><label>Home line-up (optional, one player per line)</label><textarea id="mLH" rows="3"></textarea></div>
              <div class="adm-field"><label>Away line-up (optional)</label><textarea id="mLA" rows="3"></textarea></div>
            </div>
            <button class="btn-primary btn-sm" id="mAddBtn">Add Match</button>
          </div>
          ${(matches || []).map(m => `
            <div class="adm-list-item">
              <div><b>${esc(m.home)} vs ${esc(m.away)}</b> <small style="color:var(--muted)">(${esc(m.league)} · ${esc(m.status)})</small></div>
              <button class="btn-outline btn-sm" data-lineup="${m._id}" data-lh="${esc(m.lineups?.home || '')}" data-la="${esc(m.lineups?.away || '')}">Line-ups</button>
              ${m.status === 'upcoming' ? `<button class="btn-danger btn-sm" data-delm="${m._id}">Delete</button>` : ''}
            </div>
          `).join('')}
        `;
        document.getElementById('mAddBtn').onclick = async () => {
          try {
            const k = document.getElementById('mK').value;
            await api('/api/admin/matches', 'POST', { league: document.getElementById('mLg').value, home: document.getElementById('mH').value, away: document.getElementById('mA').value, homeCrest: document.getElementById('mHC').value, awayCrest: document.getElementById('mAC').value, lineupHome: document.getElementById('mLH').value, lineupAway: document.getElementById('mLA').value, kickoff: k ? new Date(k).toISOString() : '' });
            notify('Match added'); loaders.matches();
          } catch (e) { notify(e.message); }
        };
        body.querySelectorAll('[data-lineup]').forEach(b => b.onclick = async () => {
          const h = await bzPrompt('Separate players with commas or new lines.', b.dataset.lh, { title: 'Home line-up' }); if (h === null) return;
          const a = await bzPrompt('Separate players with commas or new lines.', b.dataset.la, { title: 'Away line-up' }); if (a === null) return;
          try { await api('/api/admin/matches/' + b.dataset.lineup, 'PATCH', { lineupHome: h, lineupAway: a }); notify('Line-ups saved'); loaders.matches(); } catch (e) { notify(e.message); }
        });
        body.querySelectorAll('[data-delm]').forEach(b => {
          b.onclick = async () => {
            try { await api('/api/admin/matches/' + b.dataset.delm, 'DELETE'); notify('Deleted'); loaders.matches(); }
            catch (e) { notify(e.message); }
          };
        });
      } catch (e) { body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`; }
    },

    async appeals() {
      const body = document.getElementById('admBody');
      try {
        const { appeals } = await api('/api/admin/appeals');
        body.innerHTML = appeals.length ? appeals.map(a => `
          <div class="adm-list-item">
            <div><b>@${esc(a.user?.username)}</b> (${esc(a.targetType)})<div style="font-size:12px;color:var(--muted)">${esc(a.reason)}</div></div>
            <div class="row-actions">
              <button class="btn-primary btn-sm" data-ap="approve" data-id="${a._id}">Restore</button>
              <button class="btn-danger btn-sm" data-ap="deny" data-id="${a._id}">Deny</button>
            </div>
          </div>
        `).join('') : `<div class="adm-empty">No pending appeals.</div>`;
        body.querySelectorAll('[data-ap]').forEach(b => {
          b.onclick = async () => {
            try { await api('/api/admin/appeals/' + b.dataset.id, 'POST', { decision: b.dataset.ap }); notify('Done'); loaders.appeals(); }
            catch (e) { notify(e.message); }
          };
        });
      } catch (e) { body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`; }
    },

    async audit() {
      const body = document.getElementById('admBody');
      try {
        const { logs } = await api('/api/admin/audit');
        body.innerHTML = logs.length ? logs.map(l => `
          <div class="adm-list-item">
            <div><b>${esc(l.action)}</b> <small style="color:var(--muted)">by @${esc(l.actor?.username || 'system')} · ${ago(l.createdAt)}</small></div>
            <small style="color:var(--muted)">${esc(JSON.stringify(l.meta || {}))}</small>
          </div>
        `).join('') : `<div class="adm-empty">No audit logs yet.</div>`;
      } catch (e) { body.innerHTML = `<div class="adm-empty">${esc(e.message)}</div>`; }
    }
  };

  /* ==================== MODDED APP UPLOAD / EDIT MODAL ==================== */
  function openAppModal(existing = null) {
    document.getElementById('admAppModal')?.remove();
    let logoUrl = existing?.logoUrl || '';
    let screenshots = [...(existing?.screenshots || [])];

    const back = document.createElement('div');
    back.className = 'adm-modal-back';
    back.id = 'admAppModal';
    back.innerHTML = `
      <div class="adm-modal">
        <button class="adm-modal-close" id="closeAppModal">×</button>
        <h2 style="margin:0 0 4px">${existing ? 'Edit Modded App' : 'Upload New Modded App / Game'}</h2>
        <p style="margin:0 0 18px;color:var(--muted);font-size:12.5px">Upload the app logo, game screenshots, mod features, and download link or APK file.</p>

        <form id="modAppForm">
          <div class="adm-grid-2">
            <div class="adm-field">
              <label>App / Game Name *</label>
              <input name="title" required value="${esc(existing?.title || '')}" placeholder="e.g. GTA San Andreas MOD">
            </div>
            <div class="adm-field">
              <label>Developer / Modder</label>
              <input name="developer" value="${esc(existing?.developer || '')}" placeholder="e.g. Rockstar / Buzzer Mods">
            </div>
          </div>

          <div class="adm-grid-3">
            <div class="adm-field">
              <label>Category</label>
              <select name="category">
                ${['Games', 'Sports', 'Action', 'Arcade', 'Racing', 'Entertainment', 'Tools', 'Productivity', 'Education', 'Other'].map(c =>
                  `<option value="${c}" ${existing?.category === c ? 'selected' : ''}>${c}</option>`
                ).join('')}
              </select>
            </div>
            <div class="adm-field">
              <label>Platform</label>
              <select name="platform">
                ${['Android APK', 'iOS IPA', 'Windows', 'Web / Mod'].map(p =>
                  `<option value="${p}" ${existing?.platform === p ? 'selected' : ''}>${p}</option>`
                ).join('')}
              </select>
            </div>
            <div class="adm-field">
              <label>Version</label>
              <input name="version" value="${esc(existing?.version || 'v1.0.0')}" placeholder="v2.11.0">
            </div>
          </div>

          <div class="adm-grid-3">
            <div class="adm-field">
              <label>File Size</label>
              <input name="fileSize" id="appSizeInput" value="${esc(existing?.fileSize || '')}" placeholder="e.g. 145 MB">
            </div>
            <div class="adm-field">
              <label>Package Name (Optional)</label>
              <input name="packageName" value="${esc(existing?.packageName || '')}" placeholder="com.game.mod">
            </div>
            <div class="adm-field">
              <label>Status</label>
              <select name="status">
                <option value="published" ${existing?.status !== 'draft' ? 'selected' : ''}>Published (Live)</option>
                <option value="draft" ${existing?.status === 'draft' ? 'selected' : ''}>Draft (Hidden)</option>
                <option value="scheduled" ${existing?.status === 'scheduled' ? 'selected' : ''}>Scheduled (goes live automatically)</option>
              </select>
            </div>
            <div class="adm-field">
              <label>Publish at (used when Scheduled)</label>
              <input name="publishAt" type="datetime-local" value="${existing?.publishAt ? new Date(new Date(existing.publishAt) - new Date(existing.publishAt).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''}">
            </div>
          </div>

          <!-- LOGO UPLOAD -->
          <div class="adm-field">
            <label>App Logo Image</label>
            <div class="upload-box">
              <div class="upload-row">
                <div class="logo-preview" id="logoPreview">${logoUrl ? `<img src="${esc(logoUrl)}" alt="">` : ico('image')}</div>
                <div style="flex:1;min-width:180px">
                  <input type="file" id="logoFile" accept="image/jpeg,image/png,image/webp,image/gif" hidden>
                  <button type="button" class="btn-outline btn-sm" id="pickLogoBtn">${ico('upload')} Upload Logo Image</button>
                  <div style="margin-top:8px">
                    <input id="logoUrlInput" value="${esc(logoUrl)}" placeholder="Or paste Logo image URL (https://...)">
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- GAME IMAGES / SCREENSHOTS UPLOAD -->
          <div class="adm-field">
            <label>Game Images / Screenshots (up to 8)</label>
            <div class="upload-box">
              <div class="upload-row">
                <input type="file" id="ssFiles" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden>
                <button type="button" class="btn-outline btn-sm" id="pickSsBtn">${ico('images')} Upload Game Screenshots</button>
                <span id="ssStatus" style="font-size:12px;color:var(--muted)">Select one or multiple images</span>
              </div>
              <div class="ss-grid" id="ssGrid"></div>
              <input id="ssUrlAdd" placeholder="Optional: paste screenshot URL and press Enter">
            </div>
          </div>

          <!-- DOWNLOAD LINK OR APK UPLOAD -->
          <div class="adm-field">
            <label>Download Link (Download Line) *</label>
            <div class="upload-box">
              <input name="downloadUrl" id="downloadUrlInput" required value="${esc(existing?.downloadUrl || '')}" placeholder="https://mediafire.com/... or direct download URL">
              <div class="upload-row">
                <input type="file" id="pkgFile" accept=".apk,.xapk,.zip,.ipa,.exe,.obb" hidden>
                <button type="button" class="btn-outline btn-sm" id="pickPkgBtn">${ico('hard-drive-upload')} Or Upload APK / ZIP File</button>
                <span id="pkgStatus" style="font-size:12px;color:var(--muted)">Max 150 MB (or paste any external download link above)</span>
              </div>
            </div>
          </div>

          <div class="adm-field">
            <label>Mod Features (comma separated)</label>
            <input name="modFeatures" value="${esc((existing?.modFeatures || []).join(', '))}" placeholder="Unlimited Coins, All Skins Unlocked, Ad-Free, Anti-Ban">
          </div>

          <div class="adm-field">
            <label>Description &amp; Install Guide</label>
            <textarea name="description" rows="4" placeholder="Describe the mod features and how users should install it...">${esc(existing?.description || '')}</textarea>
          </div>

          <div class="adm-grid-2">
            <div class="adm-field"><label>Tested on (date, optional)</label><input name="testedOn" type="date" value="${esc(existing?.testedOn || '')}"></div>
            <div class="adm-field"><label>SHA-256 checksum (auto-filled on APK upload)</label><input name="checksum" id="appSumInput" maxlength="64" value="${esc(existing?.checksum || '')}" placeholder="64 hex characters"></div>
          </div>

          <div class="adm-field">
            <label>Version history (one per line: version | date | what changed)</label>
            <textarea name="versions" rows="3" placeholder="v9.4.0 | 2026-12-01 | Added new squads&#10;v9.3.2 | 2026-11-10 | Fixed crash on start">${esc((existing?.versions || []).map(v => [v.version, v.date, v.notes].join(' | ')).join('\n'))}</textarea>
          </div>

          <label class="check-line" style="margin-bottom:16px">
            <input type="checkbox" name="featured" ${existing?.featured ? 'checked' : ''}>
            <span>Feature this app at the top of the Mod Apps store</span>
          </label>

          <div style="display:flex;justify-content:flex-end;gap:10px;border-top:1px solid var(--line);padding-top:16px">
            <button type="button" class="btn-outline" id="cancelAppModal">Cancel</button>
            <button type="submit" class="btn-primary" id="saveAppBtn">${ico('check')} ${existing ? 'Update Mod App' : 'Publish Mod App'}</button>
          </div>
        </form>
      </div>
    `;
    document.body.append(back);
    refreshIcons();

    const close = () => back.remove();
    back.querySelector('#closeAppModal').onclick = close;
    back.querySelector('#cancelAppModal').onclick = close;
    back.onclick = e => { if (e.target === back) close(); };

    const logoInput = back.querySelector('#logoUrlInput');
    const logoPreview = back.querySelector('#logoPreview');
    const paintLogo = () => {
      logoUrl = logoInput.value.trim();
      logoPreview.innerHTML = logoUrl ? `<img src="${esc(logoUrl)}" alt="" onerror="this.parentElement.textContent='?'">` : ico('image');
      refreshIcons();
    };
    logoInput.oninput = paintLogo;

    back.querySelector('#pickLogoBtn').onclick = () => back.querySelector('#logoFile').click();
    back.querySelector('#logoFile').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      const btn = back.querySelector('#pickLogoBtn');
      btn.disabled = true; btn.textContent = 'Uploading…';
      try {
        const fd = new FormData(); fd.append('file', f);
        const res = await api('/api/apps/admin/upload-image', 'POST', fd);
        logoInput.value = res.url;
        paintLogo();
        notify('Logo uploaded!');
      } catch (ex) { notify(ex.message); }
      finally { btn.disabled = false; btn.innerHTML = `${ico('upload')} Upload Logo Image`; refreshIcons(); e.target.value = ''; }
    };

    const ssGrid = back.querySelector('#ssGrid');
    const paintScreenshots = () => {
      ssGrid.innerHTML = screenshots.map((u, i) => `
        <div class="ss-item">
          <img src="${esc(u)}" alt="">
          <button type="button" data-rm-ss="${i}" title="Remove">×</button>
        </div>
      `).join('');
      ssGrid.querySelectorAll('[data-rm-ss]').forEach(b => {
        b.onclick = () => { screenshots.splice(Number(b.dataset.rmSs), 1); paintScreenshots(); };
      });
    };
    paintScreenshots();

    back.querySelector('#pickSsBtn').onclick = () => back.querySelector('#ssFiles').click();
    back.querySelector('#ssFiles').onchange = async e => {
      const files = [...e.target.files].slice(0, 8 - screenshots.length);
      if (!files.length) return;
      const st = back.querySelector('#ssStatus');
      st.textContent = `Uploading ${files.length} image(s)…`;
      try {
        for (const f of files) {
          const fd = new FormData(); fd.append('file', f);
          const res = await api('/api/apps/admin/upload-image', 'POST', fd);
          screenshots.push(res.url);
          paintScreenshots();
        }
        st.textContent = `${screenshots.length}/8 screenshots attached`;
        notify('Screenshots uploaded!');
      } catch (ex) { st.textContent = ex.message; notify(ex.message); }
      finally { e.target.value = ''; }
    };

    back.querySelector('#ssUrlAdd').onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const u = e.target.value.trim();
        if (u && screenshots.length < 8) {
          screenshots.push(u);
          e.target.value = '';
          paintScreenshots();
        }
      }
    };

    back.querySelector('#pickPkgBtn').onclick = () => back.querySelector('#pkgFile').click();
    back.querySelector('#pkgFile').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      const st = back.querySelector('#pkgStatus');
      st.textContent = 'Uploading file…';
      try {
        const fd = new FormData(); fd.append('file', f);
        const res = await api('/api/apps/admin/upload-package', 'POST', fd);
        back.querySelector('#downloadUrlInput').value = res.url;
        if (!back.querySelector('#appSizeInput').value) back.querySelector('#appSizeInput').value = res.fileSize;
        if (res.sha256) back.querySelector('#appSumInput').value = res.sha256;
        st.textContent = `Uploaded ${res.originalName} (${res.fileSize})`;
        notify('Package uploaded!');
      } catch (ex) { st.textContent = ex.message; notify(ex.message); }
      finally { e.target.value = ''; }
    };

    back.querySelector('#modAppForm').onsubmit = async e => {
      e.preventDefault();
      const btn = back.querySelector('#saveAppBtn');
      btn.disabled = true;
      const fd = new FormData(e.target);
      const payload = {
        title: fd.get('title'),
        developer: fd.get('developer'),
        category: fd.get('category'),
        platform: fd.get('platform'),
        version: fd.get('version'),
        fileSize: fd.get('fileSize') || 'Varies',
        packageName: fd.get('packageName'),
        status: fd.get('status'),
        logoUrl: logoInput.value.trim(),
        screenshots,
        downloadUrl: fd.get('downloadUrl'),
        modFeatures: fd.get('modFeatures'),
        description: fd.get('description'),
        versions: fd.get('versions'),
        testedOn: fd.get('testedOn') || '',
        checksum: fd.get('checksum') || '',
        publishAt: fd.get('publishAt') ? new Date(fd.get('publishAt')).toISOString() : '',
        featured: fd.get('featured') === 'on'
      };
      try {
        if (existing) await api('/api/apps/' + existing._id, 'PUT', payload);
        else await api('/api/apps', 'POST', payload);
        notify(existing ? 'Modded app updated!' : 'Modded app published!');
        close();
        loaders.apps();
      } catch (ex) {
        notify(ex.message);
        btn.disabled = false;
      }
    };
  }

  /* ==================== STEM LESSON MODAL ==================== */
  function openLessonModal() {
    document.getElementById('admLessonModal')?.remove();
    const back = document.createElement('div');
    back.className = 'adm-modal-back';
    back.id = 'admLessonModal';
    back.innerHTML = `
      <div class="adm-modal">
        <button class="adm-modal-close" id="closeLessonModal">×</button>
        <h2 style="margin:0 0 14px">Create STEM Lesson</h2>
        <form id="admLessonForm">
          <div class="adm-field"><label>Title *</label><input name="title" required></div>
          <div class="adm-grid-2">
            <div class="adm-field"><label>Category</label><select name="category"><option>AI &amp; Computing</option><option>Biology</option><option>Physics</option><option>Chemistry</option><option>Mathematics</option></select></div>
            <div class="adm-field"><label>Level</label><select name="level"><option>Beginner</option><option>High School</option><option>Intermediate</option></select></div>
          </div>
          <div class="adm-field"><label>Summary *</label><input name="summary" required></div>
          <div class="adm-field"><label>Content *</label><textarea name="content" rows="7" required></textarea></div>
          <div style="display:flex;justify-content:flex-end;gap:10px">
            <button type="button" class="btn-outline" id="cancelLessonModal">Cancel</button>
            <button type="submit" class="btn-primary">Publish Lesson</button>
          </div>
        </form>
      </div>
    `;
    document.body.append(back);
    const close = () => back.remove();
    back.querySelector('#closeLessonModal').onclick = close;
    back.querySelector('#cancelLessonModal').onclick = close;
    back.querySelector('#admLessonForm').onsubmit = async e => {
      e.preventDefault();
      try {
        const payload = Object.fromEntries(new FormData(e.target).entries());
        await api('/api/learn', 'POST', payload);
        notify('Lesson published!');
        close();
        loaders.lessons();
      } catch (ex) { notify(ex.message); }
    };
  }

  function openMovieModal() {
    document.getElementById('admMovieModal')?.remove();
    const back = document.createElement('div');
    back.className = 'adm-modal-back';
    back.id = 'admMovieModal';
    back.innerHTML = `
      <div class="adm-modal">
        <button class="adm-modal-close" id="closeMovieModal">×</button>
        <h2 style="margin:0 0 14px">Publish Movie / Video</h2>
        <form id="admMovieForm">
          <div class="adm-field"><label>Title *</label><input name="title" required placeholder="Movie title"></div>
          <div class="adm-grid-2">
            <div class="adm-field"><label>Type</label><select name="subjectType"><option value="movie">Movie</option><option value="series">TV Series</option></select></div>
            <div class="adm-field"><label>Year</label><input name="year" type="number" value="${new Date().getFullYear()}"></div>
          </div>
          <div class="adm-grid-2">
            <div class="adm-field"><label>Genres</label><input name="genres" value="Action, Sci-Fi"></div>
            <div class="adm-field"><label>Badge</label><input name="badge" placeholder="Limited Free / HD"></div>
          </div>
          <div class="adm-field"><label>Poster Cover URL (https://...)</label><input name="coverUrl" placeholder="https://cdn.example.com/poster.jpg"></div>
          <div class="adm-field"><label>Direct Stream URL * (MP4 or .m3u8 on CDN/R2/S3)</label><input name="videoUrl" required placeholder="https://cdn.example.com/movie-720p.mp4"></div>
          <div class="adm-grid-2">
            <div class="adm-field"><label>Quality</label><select name="quality"><option>720P</option><option>1080P</option><option>480P</option><option>360P</option></select></div>
            <div class="adm-field"><label>Format</label><select name="format"><option>MP4</option><option>HLS</option></select></div>
          </div>
          <div class="adm-field"><label>Subtitle URL (.srt or .vtt, optional)</label><input name="subUrl" placeholder="https://cdn.example.com/subs/en.srt"></div>
          <div class="adm-field"><label>Description</label><textarea name="description" rows="4"></textarea></div>
          <div class="adm-field"><label><input type="checkbox" name="featured" checked> Feature in Hero Banner</label></div>
          <div class="adm-field"><label><input type="checkbox" name="rightsConfirmed" required checked> Confirm distribution rights</label></div>
          <div style="display:flex;justify-content:flex-end;gap:10px">
            <button type="button" class="btn-outline" id="cancelMovieModal">Cancel</button>
            <button type="submit" class="btn-primary">Publish Movie</button>
          </div>
        </form>
      </div>
    `;
    document.body.append(back);
    const close = () => back.remove();
    back.querySelector('#closeMovieModal').onclick = close;
    back.querySelector('#cancelMovieModal').onclick = close;
    back.querySelector('#admMovieForm').onsubmit = async e => {
      e.preventDefault();
      try {
        const f = e.target;
        const subUrl = f.subUrl.value.trim();
        await api('/api/movies', 'POST', {
          title: f.title.value.trim(),
          subjectType: f.subjectType.value,
          year: Number(f.year.value) || new Date().getFullYear(),
          genres: f.genres.value,
          badge: f.badge.value.trim(),
          coverUrl: f.coverUrl.value.trim(),
          description: f.description.value.trim(),
          featured: f.featured.checked,
          rightsConfirmed: f.rightsConfirmed.checked,
          streams: [{ quality: f.quality.value, format: f.format.value, url: f.videoUrl.value.trim(), downloadUrl: f.videoUrl.value.trim() }],
          subtitles: subUrl ? [{ lan: 'en', lanName: 'English', url: subUrl, format: /\.vtt/i.test(subUrl) ? 'vtt' : 'srt' }] : []
        });
        notify('Movie published!');
        close();
        loaders.movies();
      } catch (ex) { notify(ex.message); }
    };
  }

  init();
})();
