/* ===== Buzzer Modded Apps & Games Storefront ===== */
(() => {
  'use strict';

  let allApps = [];
  let activeCat = 'All';
  let searchQuery = '';
  let sortMode = 'newest';
  const REASONS = ['Link is broken', 'Wrong or corrupted file', 'Virus / unsafe', 'Mod not working', 'Other'];
  const legalLinks = () => '<div class="legal-links"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/about">About</a><a href="/dmca">DMCA</a><a href="/contact">Contact</a></div>';

  const fmtDownloads = n => {
    const num = Number(n || 0);
    if (num >= 1e6) return (num / 1e6).toFixed(1) + 'M';
    if (num >= 1e3) return (num / 1e3).toFixed(1) + 'K';
    return String(num);
  };

  /* ---------- Google AdSense (units + download page) ---------- */
  let adCfg = null;
  async function getAdCfg() {
    if (adCfg) return adCfg;
    try { adCfg = await (await fetch('/api/ads/config')).json(); } catch (_) { adCfg = { adsense: null }; }
    return adCfg;
  }
  function ensureAdScript(client) {
    if (document.querySelector('script[src*="adsbygoogle.js"]')) return;
    const s = document.createElement('script'); s.async = true; s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(client);
    document.head.append(s);
  }
  const modsMode = () => (adCfg && adCfg.mods && adCfg.mods.mode) || 'adsense';
  const hasModAds = () => { const m = modsMode(); return m !== 'none' && ((m !== 'custom' && !!(adCfg && adCfg.adsense)) || (m !== 'adsense' && !!(adCfg && adCfg.mods && adCfg.mods.custom))); };
  function adUnit(slot, cls = '') {
    if (!adCfg) return '';
    const m = modsMode(), c = adCfg.adsense, cu = adCfg.mods && adCfg.mods.custom;
    let out = '';
    if ((m === 'adsense' || m === 'both') && c && slot) out += `<div class="gads app-ad ${cls}"><small class="muted">Advertisement</small><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(c.client)}" data-ad-slot="${esc(slot)}" data-ad-format="auto" data-full-width-responsive="true"></ins></div>`;
    // another ad network: its banner code runs inside a sandboxed frame so it cannot touch the rest of the page
    if ((m === 'custom' || m === 'both') && cu) out += `<div class="gads app-ad ${cls}"><small class="muted">Advertisement</small><iframe class="custom-ad" title="Advertisement" loading="lazy" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox" style="width:100%;height:${cu.height}px;border:0;background:transparent" srcdoc="${esc('<!doctype html><html><body style=&quot;margin:0;display:flex;justify-content:center&quot;>' + cu.html + '</body></html>')}"></iframe></div>`;
    return out;
  }
  function pushAds(root) {
    const c = adCfg && adCfg.adsense; if (!c || !root) return;
    ensureAdScript(c.client);
    root.querySelectorAll('ins.adsbygoogle:not([data-ad-pushed])').forEach(el => {
      el.dataset.adPushed = '1';
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (_) {}
    });
  }

  // Clicking Download opens a short "getting ready" page with an ad, then the real link is revealed.
  // Without AdSense configured the download starts immediately, as before.
  async function triggerAppDownload(appId, btnEl, countEl) {
    const cfg = await getAdCfg();
    if (!hasModAds()) return startAppDownload(appId, btnEl, countEl);
    const app = allApps.find(a => a._id === appId || a.slug === appId) || (window.__currentApp && (window.__currentApp._id === appId ? window.__currentApp : null)) || { _id: appId, title: 'Your download' };
    openDownloadGate(app, countEl);
  }

  function openDownloadGate(app, countEl) {
    document.getElementById('dlGate')?.remove();
    const c = adCfg.adsense || {}, total = (adCfg.mods && adCfg.mods.wait) || c.downloadWait || 5;
    const back = document.createElement('div');
    back.className = 'dl-gate-back'; back.id = 'dlGate';
    back.innerHTML = `
      <div class="dl-gate" role="dialog" aria-modal="true" aria-label="Preparing download">
        <button type="button" class="dl-gate-x" id="dlGateClose" aria-label="Close">×</button>
        <div class="dl-gate-head">
          <img src="${esc(app.logoUrl || '/icon-192.png')}" alt="" onerror="this.src='/icon-192.png'">
          <div><b>${esc(app.title)}</b><small>${esc([app.version, app.platform, app.fileSize].filter(Boolean).join(' · '))}</small></div>
        </div>
        <p class="dl-gate-msg" id="dlGateMsg">Your download is getting ready…</p>
        <div class="dl-gate-bar"><i id="dlGateFill"></i></div>
        ${adUnit(c.downloadSlot, 'in-gate')}
        <button type="button" class="stem-btn-glow full-w" id="dlGateGo" disabled>Please wait ${total}s</button>
        <small class="dl-gate-note">Ads help keep Buzzer free.</small>
      </div>`;
    document.body.append(back);
    pushAds(back);
    const close = () => { clearInterval(timer); back.remove(); };
    back.querySelector('#dlGateClose').onclick = close;
    back.onclick = e => { if (e.target === back) close(); };
    const go = back.querySelector('#dlGateGo'), fill = back.querySelector('#dlGateFill'), msg = back.querySelector('#dlGateMsg');
    let left = total;
    fill.style.transition = `width ${total}s linear`; requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = '100%'; }));
    const timer = setInterval(() => {
      left -= 1;
      if (left > 0) { go.textContent = `Please wait ${left}s`; return; }
      clearInterval(timer);
      msg.textContent = 'Your download is ready.';
      go.disabled = false; go.innerHTML = `${ico('download')} Download now`; refreshIcons();
    }, 1000);
    go.onclick = async () => {
      go.disabled = true;
      await startAppDownload(app._id, go, countEl);
      close();
    };
  }

  async function startAppDownload(appId, btnEl, countEl) {
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.dataset.orig = btnEl.innerHTML;
      btnEl.innerHTML = `${ico('loader-2', 'spin')} Starting…`;
      refreshIcons();
    }
    try {
      const res = await fetch(`/api/apps/${encodeURIComponent(appId)}/download`, { method: 'POST' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Download failed');
      if (countEl) countEl.textContent = fmtDownloads(d.downloadsCount);
      const item = allApps.find(a => a._id === appId || a.slug === appId);
      if (item) item.downloadsCount = d.downloadsCount;

      const url = d.downloadUrl;
      if (url.startsWith('/uploads/')) {
        const a = document.createElement('a');
        a.href = url;
        a.download = '';
        document.body.appendChild(a);
        a.click();
        a.remove();
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      notify('Download started!');
    } catch (e) {
      notify(e.message || 'Could not start download');
    } finally {
      if (btnEl && btnEl.dataset.orig) {
        btnEl.disabled = false;
        btnEl.innerHTML = btnEl.dataset.orig;
        refreshIcons();
      }
    }
  }

  function renderAppCard(app) {
    const features = (app.modFeatures || []).slice(0, 3);
    const idOrSlug = app.slug || app._id;
    return `
      <article class="app-card" data-app-open="${esc(idOrSlug)}">
        <div class="app-card-top">
          <img class="app-logo" src="${esc(app.logoUrl || '/icon-192.png')}" alt="${esc(app.title)}" loading="lazy" onerror="this.src='/icon-192.png'">
          <div class="app-head-meta">
            <div class="app-title-row">
              <h3>${esc(app.title)}</h3>
              <span class="mod-badge">MOD</span>
            </div>
            <div class="app-sub-row">
              <span>${esc(app.developer || 'Modded Release')}</span>
              <span>•</span>
              <span class="app-cat-text">${esc(app.category)}</span>
            </div>
            <div class="app-stats-pills">
              <span>${ico('tag')} ${esc(app.version || 'v1.0')}</span>
              <span>${ico('hard-drive')} ${esc(app.fileSize || 'Varies')}</span>
              <span>${ico('download')} <em data-dl-count="${esc(app._id)}">${fmtDownloads(app.downloadsCount)}</em></span>
            </div>
          </div>
        </div>

        ${features.length ? `
          <div class="app-features-chips">
            ${features.map(f => `<span>${ico('check')} ${esc(f)}</span>`).join('')}
          </div>
        ` : `<p class="app-short-desc">${esc((app.description || '').slice(0, 110))}</p>`}

        <div class="app-card-actions">
          <button type="button" class="outline-btn app-btn-details" data-app-open="${esc(idOrSlug)}">${ico('info')} Details</button>
          <button type="button" class="stem-btn-primary app-btn-dl" data-app-dl="${esc(app._id)}">${ico('download')} Download</button>
        </div>
      </article>
    `;
  }

  function renderFeaturedBanner(featuredApps) {
    if (!featuredApps.length) return '';
    const app = featuredApps[0];
    const idOrSlug = app.slug || app._id;
    return `
      <div class="apps-featured-banner" data-app-open="${esc(idOrSlug)}">
        <div class="afb-left">
          <span class="stem-pill-badge green-pill">${ico('sparkles')} Featured Mod</span>
          <div class="afb-head">
            <img class="afb-logo" src="${esc(app.logoUrl || '/icon-192.png')}" alt="${esc(app.title)}" onerror="this.src='/icon-192.png'">
            <div>
              <h2>${esc(app.title)}</h2>
              <p>${esc(app.category)} · ${esc(app.platform || 'Android APK')} · ${esc(app.version)} · ${esc(app.fileSize)}</p>
            </div>
          </div>
          ${(app.modFeatures || []).length ? `
            <div class="app-features-chips">
              ${app.modFeatures.slice(0, 4).map(f => `<span>${ico('check')} ${esc(f)}</span>`).join('')}
            </div>
          ` : ''}
          <div class="afb-actions">
            <button type="button" class="stem-btn-glow" data-app-dl="${esc(app._id)}">${ico('download')} Download MOD (${esc(app.fileSize)})</button>
            <button type="button" class="outline-btn" data-app-open="${esc(idOrSlug)}">View Screenshots</button>
          </div>
        </div>
        ${(app.screenshots || []).length ? `
          <div class="afb-shots">
            ${app.screenshots.slice(0, 2).map(s => `<img src="${esc(s)}" alt="Screenshot" loading="lazy">`).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  window.__renderAppCard = renderAppCard;

  /* ---------- request an app / report a problem / reviews ---------- */
  function openRequestSheet(prefill = '') {
    const l = sheet(`<h3 class="sh-title">Request an app or game</h3><div class="bz-form">
      <label>App or game name<input id="rqName" maxlength="100" placeholder="e.g. GTA San Andreas" value="${esc(prefill)}"></label>
      <label>Details (version, what mod you want)<textarea id="rqDet" rows="3" maxlength="500"></textarea></label>
      <label>Email (optional, so we can tell you when it is added)<input id="rqMail" type="email" maxlength="120"></label>
      <button class="go" id="rqGo">Send request</button></div>`);
    l.querySelector('#rqGo').onclick = async () => {
      try { await api('/api/apps/requests', 'POST', { appName: l.querySelector('#rqName').value, details: l.querySelector('#rqDet').value, email: l.querySelector('#rqMail').value }); closeSheets(); notify('Request sent. Thank you!'); }
      catch (e) { notify(e.message); }
    };
  }
  function openReportSheet(app) {
    const l = sheet(`<h3 class="sh-title">Report a problem</h3><div class="bz-form">
      <label>What is wrong?<select id="rpWhy">${REASONS.map(r => `<option>${esc(r)}</option>`).join('')}</select></label>
      <label>More details (optional)<textarea id="rpMsg" rows="3" maxlength="400"></textarea></label>
      <button class="go" id="rpGo">Send report</button></div>`);
    l.querySelector('#rpGo').onclick = async () => {
      try { await api('/api/apps/' + encodeURIComponent(app._id) + '/report', 'POST', { reason: l.querySelector('#rpWhy').value, message: l.querySelector('#rpMsg').value }); closeSheets(); notify('Thanks, we will check it.'); }
      catch (e) { notify(e.message); }
    };
  }
  const starsText = n => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n));
  async function loadReviews(app) {
    const host = $('#appReviews'); if (!host) return;
    try {
      const d = await api('/api/apps/' + encodeURIComponent(app._id) + '/reviews');
      const mine = d.reviews.find(r => r.mine);
      let pick = mine ? mine.rating : 0;
      host.innerHTML = `<h3>${ico('star')} Ratings &amp; reviews <span class="rv-sum">${d.ratingCount ? `${Number(d.rating).toFixed(1)} · ${d.ratingCount} rating${d.ratingCount === 1 ? '' : 's'}` : 'No ratings yet'}</span></h3>
        ${token() ? `<div class="bz-form" style="padding:6px 0 10px"><div class="stars" id="rvStars">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-s="${i}" class="${i <= pick ? 'on' : ''}" aria-label="${i} star${i > 1 ? 's' : ''}">★</button>`).join('')}</div>
          <textarea id="rvText" rows="2" maxlength="500" placeholder="Did the mod work? Share a tip (optional)">${esc(mine ? mine.text : '')}</textarea>
          <button class="go" id="rvGo">${mine ? 'Update my review' : 'Post review'}</button></div>`
        : `<button class="stem-btn-glow" id="rvLogin" style="margin:6px 0 10px">Log in to rate this app</button>`}
        <div id="rvList">${d.reviews.length ? d.reviews.map(r => `<div class="rv-item"><div class="rv-head">${userAv(r.user, 'sm')}<b>${esc(r.user?.displayName || r.user?.username || 'Member')}</b><span class="rv-stars">${starsText(r.rating)}</span>${r.mine ? `<button class="rv-del" data-del="${r._id}">Delete</button>` : ''}</div>${r.text ? `<div class="rv-text">${esc(r.text)}</div>` : ''}</div>`).join('') : '<p class="muted">Be the first to review.</p>'}</div>`;
      host.querySelectorAll('#rvStars button').forEach(b => b.onclick = () => { pick = +b.dataset.s; host.querySelectorAll('#rvStars button').forEach(x => x.classList.toggle('on', +x.dataset.s <= pick)); });
      host.querySelector('#rvLogin')?.addEventListener('click', () => authOpen('login'));
      host.querySelector('#rvGo')?.addEventListener('click', async () => {
        if (!pick) return notify('Tap a star to rate first');
        try { await api('/api/apps/' + encodeURIComponent(app._id) + '/reviews', 'POST', { rating: pick, text: host.querySelector('#rvText').value }); notify('Thanks for your review!'); loadReviews(app); } catch (e) { notify(e.message); }
      });
      host.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { try { await api('/api/apps/reviews/' + b.dataset.del, 'DELETE'); loadReviews(app); } catch (e) { notify(e.message); } });
    } catch (e) { host.innerHTML = `<h3>${ico('star')} Ratings &amp; reviews</h3><p class="muted">Reviews are unavailable right now.</p>`; }
    refreshIcons();
  }

  screens.apps = {
    html() {
      const cats = ['All', 'Games', 'Sports', 'Action', 'Arcade', 'Racing', 'Entertainment', 'Tools', 'Productivity', 'Education'];
      return `
        <div class="apps-page">
          <div class="stem-hero-header">
            <div class="stem-badge-row">
              <span class="stem-pill-badge">${ico('smartphone')} Modded Apps Hub</span>
              <span class="stem-pill-badge muted-pill">Direct Downloads</span>
            </div>
            <h1 class="stem-main-title">Modded Apps &amp; Games</h1>
            <p class="stem-lead">Browse curated modded games, unlocked utilities, and ad-free apps with screenshots, mod changelogs, and direct download links.</p>

            <div class="apps-search-wrap">
              ${ico('search')}
              <input id="appsSearchInput" value="${esc(searchQuery)}" placeholder="Search games, modded apps, or features…" autocomplete="off">
            </div>

            <div class="stem-filter-chips" id="appsCatBar">
              ${cats.map(c => `<button class="stem-chip ${activeCat === c ? 'active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('')}
            </div>
          </div>

          <div class="apps-tools">
            <select id="appsSort" aria-label="Sort apps"><option value="newest">Newest</option><option value="downloads">Most downloaded</option><option value="rating">Top rated</option></select>
            <button class="chip" id="appsRequest">${ico('plus-circle')} Request an app</button>
            <button class="chip" id="appsAlerts">${ico('bell')} <span>Get alerts</span></button>
          </div>
          <div id="appsFeaturedHost"></div>
          <div id="appsGrid" class="apps-grid">
            <div class="feed-loading">Loading modded apps…</div>
          </div>
          ${legalLinks()}
        </div>
      `;
    },
    async wire() {
      const grid = $('#appsGrid');
      const featHost = $('#appsFeaturedHost');
      const searchIn = $('#appsSearchInput');
      $('#appsSort').value = sortMode;
      $('#appsSort').onchange = e => { sortMode = e.target.value; paint(); };
      $('#appsRequest').onclick = openRequestSheet;
      const alertBtn = $('#appsAlerts'), alertLabel = () => { alertBtn.querySelector('span').textContent = window.buzzerPush?.has('apps') ? 'Alerts on' : 'Get alerts'; };
      alertLabel();
      alertBtn.onclick = async () => { try { const on = await window.buzzerPush.toggle('apps'); notify(on ? 'You will be told about new mods' : 'Alerts turned off'); alertLabel(); } catch (e) { notify(e.message); } };

      function paint() {
        const q = searchQuery.trim().toLowerCase();
        const filtered = allApps.filter(a => {
          const catOk = activeCat === 'All' || (a.category || '').toLowerCase() === activeCat.toLowerCase();
          if (!catOk) return false;
          if (!q) return true;
          return (
            (a.title || '').toLowerCase().includes(q) ||
            (a.description || '').toLowerCase().includes(q) ||
            (a.developer || '').toLowerCase().includes(q) ||
            (a.modFeatures || []).some(f => f.toLowerCase().includes(q))
          );
        });

        const sorter = sortMode === 'downloads' ? (a, b) => (b.downloadsCount || 0) - (a.downloadsCount || 0) : sortMode === 'rating' ? (a, b) => (b.rating || 0) - (a.rating || 0) : (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        filtered.sort(sorter);
        const showFeat = !q && activeCat === 'All' ? allApps.filter(a => a.featured) : [];
        featHost.innerHTML = renderFeaturedBanner(showFeat);

        grid.innerHTML = filtered.length
          ? filtered.map((a, i) => renderAppCard(a) + (!q && (i + 1) % 6 === 0 && hasModAds() ? adUnit(adCfg.adsense && adCfg.adsense.appsSlot, 'in-grid') : '')).join('')
          : q
            ? `<div class="app-none" style="grid-column:1/-1"><h3>We don't have “${esc(q)}” yet</h3><p class="muted">Nothing on this site matches your search. You can ask us to add it, or get the official version from Google Play.</p><button class="stem-btn-glow full-w" id="noneRequest">${ico('plus-circle')} Request this app</button><a class="app-none-play" href="https://play.google.com/store/search?q=${encodeURIComponent(q.replace(/\b(modded|mod|apk|hack(ed)?|cracked|premium|unlocked|unlimited)\b/gi, ' ').replace(/\s+/g, ' ').trim() || q)}&c=apps" target="_blank" rel="noopener noreferrer">${ico('external-link')} Search “${esc(q)}” on Google Play <small>(official app, not a mod)</small></a></div>`
            : `<div class="feed-empty" style="grid-column:1/-1">No modded apps match your filter yet. Check back soon!</div>`;

        $('#noneRequest')?.addEventListener('click', () => openRequestSheet(q));
        wireAppInteractions(document.querySelector('.apps-page'));
        pushAds(grid);
        refreshIcons();
      }

      document.querySelectorAll('#appsCatBar .stem-chip').forEach(btn => {
        btn.onclick = () => {
          activeCat = btn.dataset.cat;
          document.querySelectorAll('#appsCatBar .stem-chip').forEach(b => b.classList.toggle('active', b === btn));
          paint();
        };
      });

      searchIn.oninput = () => {
        searchQuery = searchIn.value;
        paint();
      };

      try {
        const [res] = await Promise.all([fetch('/api/apps'), getAdCfg()]);
        const d = await res.json();
        if (!res.ok) throw new Error(d.error || 'Failed to load apps');
        allApps = d.apps || [];
        paint();
      } catch (e) {
        grid.innerHTML = `<div class="feed-empty" style="grid-column:1/-1">${esc(e.message)}</div>`;
      }
    }
  };

  function wireAppInteractions(container) {
    if (!container) return;
    container.querySelectorAll('[data-app-dl]').forEach(btn => {
      btn.onclick = e => {
        e.stopPropagation();
        const id = btn.dataset.appDl;
        const countEl = container.querySelector(`[data-dl-count="${id}"]`);
        triggerAppDownload(id, btn, countEl);
      };
    });
    container.querySelectorAll('[data-app-open]').forEach(el => {
      el.onclick = e => {
        if (e.target.closest('[data-app-dl]')) return;
        render('appDetail', el.dataset.appOpen);
      };
    });
  }

  screens.appDetail = {
    html() {
      return `
        <div class="sub-head">
          <button class="round bare" id="backApps">${ico('arrow-left')}</button>
          <span class="sub-title-truncate" id="appDetailHeadTitle">Mod App Details</span>
          <button class="round bare" id="shareAppBtn">${ico('share-2')}</button>
        </div>
        <div id="appDetailBody"><div class="feed-loading">Loading app details…</div></div>
      `;
    },
    async wire(idOrSlug) {
      $('#backApps').onclick = () => render('apps');
      const body = $('#appDetailBody');
      try {
        const res = await fetch('/api/apps/' + encodeURIComponent(idOrSlug));
        const d = await res.json();
        if (!res.ok || !d.app) throw new Error(d.error || 'App not found');
        const app = d.app; window.__currentApp = app;
        await getAdCfg();
        $('#appDetailHeadTitle').textContent = app.title;

        $('#shareAppBtn').onclick = () => {
          const url = location.origin + '/apps/' + encodeURIComponent(app.slug || app._id);
          if (navigator.share) navigator.share({ title: app.title, url }).catch(() => {});
          else navigator.clipboard?.writeText(url).then(() => notify('App link copied!'));
        };

        const related = allApps.filter(a => a._id !== app._id && a.category === app.category).slice(0, 4);

        body.innerHTML = `
          <div class="app-detail-wrap">
            <div class="app-detail-hero">
              <img class="app-detail-logo" src="${esc(app.logoUrl || '/icon-192.png')}" alt="${esc(app.title)}" onerror="this.src='/icon-192.png'">
              <div class="app-detail-info">
                <div class="app-title-row">
                  <h1>${esc(app.title)}</h1>
                  <span class="mod-badge">MOD</span>
                </div>
                <p class="app-dev-line">${esc(app.developer || 'Modded Release')}${app.packageName ? ` · <code>${esc(app.packageName)}</code>` : ''}</p>
                <div class="app-meta-grid">
                  <div><small>Version</small><b>${esc(app.version || 'v1.0')}</b></div>
                  <div><small>Size</small><b>${esc(app.fileSize || 'Varies')}</b></div>
                  <div><small>Platform</small><b>${esc(app.platform || 'Android APK')}</b></div>
                  <div><small>Downloads</small><b id="detailDlCount">${fmtDownloads(app.downloadsCount)}</b></div>
                  <div><small>Rating</small><b>★ ${Number(app.rating || 4.8).toFixed(1)}${app.ratingCount ? ` <small>(${app.ratingCount})</small>` : ''}</b></div>
                </div>
              </div>
              <div class="app-detail-cta">
                <button class="stem-btn-glow full-w" id="detailDownloadBtn">${ico('download')} Download ${esc(app.platform || 'APK')} (${esc(app.fileSize || 'MOD')})</button>
              </div>
            </div>

            ${adUnit(adCfg && adCfg.adsense && adCfg.adsense.appsSlot, 'in-detail')}

            ${app.linkStatus === 'broken' ? `<div class="app-warn">⚠️ Our last automatic check could not open this download link. It may be down. Please use “Report a problem” if it fails.</div>` : ''}

            ${(app.testedOn || app.checksum) ? `
              <section class="app-detail-card trust-card">
                <h3>${ico('shield-check')} Trust &amp; safety</h3>
                ${app.testedOn ? `<div class="trust-row">✅ Tested on <b>${esc(app.testedOn)}</b></div>` : ''}
                <div class="trust-row">📦 File size: <b>${esc(app.fileSize || 'Varies')}</b></div>
                ${app.checksum ? `<div class="trust-row">🔐 SHA-256 <button class="app-report-btn" id="copySum" style="margin-left:6px">Copy</button><br><code class="sum">${esc(app.checksum)}</code></div>` : ''}
                <small class="muted">After downloading, compare the file's checksum with the one above to be sure it was not changed.</small>
              </section>` : ''}

            ${(app.modFeatures || []).length ? `
              <section class="app-detail-card">
                <h3>${ico('sparkles')} Mod Features</h3>
                <ul class="app-mod-list">
                  ${app.modFeatures.map(f => `<li>${ico('check-circle-2')} <span>${esc(f)}</span></li>`).join('')}
                </ul>
              </section>
            ` : ''}

            ${(app.screenshots || []).length ? `
              <section class="app-detail-card">
                <h3>${ico('images')} Game Screenshots</h3>
                <div class="app-screenshots-strip">
                  ${app.screenshots.map(src => `<img class="app-shot-img" src="${esc(src)}" alt="Screenshot" loading="lazy">`).join('')}
                </div>
              </section>
            ` : ''}

            <section class="app-detail-card">
              <h3>${ico('file-text')} About &amp; Install Guide</h3>
              <div class="app-desc-body">${esc(app.description || 'Verified modded release ready for download.')}</div>
            </section>

            ${(app.versions || []).length ? `
              <section class="app-detail-card">
                <h3>${ico('history')} Version history</h3>
                ${app.versions.map(v => `<div class="ver-row"><b>${esc(v.version)}</b><span>${esc(v.notes || 'Updated')}${v.date ? ` <small>· ${esc(v.date)}</small>` : ''}</span></div>`).join('')}
              </section>` : ''}

            <section class="app-detail-card" id="appReviews"><h3>${ico('star')} Ratings &amp; reviews</h3><div class="feed-loading">Loading…</div></section>

            <div style="text-align:center"><button class="app-report-btn" id="appReportBtn">Report a problem with this download</button></div>

            ${adUnit(adCfg && adCfg.adsense && adCfg.adsense.appsSlot, 'in-detail')}

            ${related.length ? `
              <section class="app-detail-related">
                <div class="sec-head"><b>More in ${esc(app.category)}</b></div>
                <div class="apps-grid">${related.map(renderAppCard).join('')}</div>
              </section>
            ` : ''}
            ${legalLinks()}
          </div>
        `;

        $('#appReportBtn').onclick = () => openReportSheet(app);
        $('#copySum')?.addEventListener('click', () => navigator.clipboard?.writeText(app.checksum).then(() => notify('Checksum copied')));
        loadReviews(app);
        $('#detailDownloadBtn').onclick = () => {
          triggerAppDownload(app._id, $('#detailDownloadBtn'), $('#detailDlCount'));
        };
        body.querySelectorAll('.app-shot-img').forEach(img => {
          img.onclick = () => openLightbox(img.src);
        });
        wireAppInteractions(body);
        pushAds(body);
        refreshIcons();
      } catch (e) {
        body.innerHTML = `<div class="feed-empty">${esc(e.message)}</div>`;
      }
    }
  };

  // Register routes
  if (typeof ROUTES !== 'undefined') {
    ROUTES.apps = '/apps';
  }
  if (typeof DYN !== 'undefined') {
    DYN.push([/^\/apps\/([^/]+)$/, 'appDetail', a => '/apps/' + encodeURIComponent(a)]);
  }

  // Ensure direct page loads/refreshes to /apps, /learn, /labs work immediately after all scripts register
  const p = location.pathname.replace(/\/+$/, '');
  if (/^\/(apps|learn|labs)(\/|$)/.test(p) && typeof fromLocation === 'function') {
    fromLocation();
  }
})();

// Home quick links (Mod Apps, Learn, Labs, Games, Sports)
document.addEventListener('click', e => {
  const c = e.target.closest && e.target.closest('.home-quick [data-r]');
  if (c) c.dataset.r === 'reels' ? window.openReels && window.openReels() : typeof render === 'function' && render(c.dataset.r);
});
