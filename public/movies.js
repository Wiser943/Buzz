/* ===== Buzzer Movies Tab — MovieBoxHD-styled UI + Zero-Proxy Direct-CDN Player ===== */
(() => {
  'use strict';

  const S = screens;

  let activeType = 'all';
  let activeGenre = 'All';
  let searchQuery = '';
  let heroTimer = null;
  let activeBlobUrls = [];

  const revokeBlobs = () => {
    while (activeBlobUrls.length) {
      try { URL.revokeObjectURL(activeBlobUrls.pop()); } catch (_) {}
    }
  };

  const fmtSize = bytes => {
    const b = Number(bytes || 0);
    if (!b) return '';
    if (b >= 1e9) return (b / 1e9).toFixed(2) + ' GB';
    if (b >= 1e6) return (b / 1e6).toFixed(1) + ' MB';
    return Math.round(b / 1024) + ' KB';
  };

  const mbFmtT = t => { t = Math.max(0, Math.floor(t || 0)); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), x = String(t % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
  function mbInitPlayer(video) {
    const root = document.getElementById('mbp'); if (!root) return;
    const $r = sel => root.querySelector(sel), seek = $r('#mbpSeek'), prog = $r('.mbp-prog'), buf = $r('.mbp-buf'), cur = $r('#mbpCur'), dur = $r('#mbpDur'), spin = $r('#mbpSpin'), setBtn = $r('#mbpSet');
    let hideT = 0, scrubbing = false;
    const toggle = () => { if (video.paused) video.play().catch(() => {}); else video.pause(); };
    const menuOpen = () => root.classList.contains('menu-open');
    const poke = () => { root.classList.add('ui'); clearTimeout(hideT); if (!video.paused && !menuOpen()) hideT = setTimeout(() => root.classList.remove('ui'), 2800); };
    const paint = () => { const d = video.duration || 0, t = scrubbing ? seek.value / 1000 * d : video.currentTime; const pct = d ? Math.min(100, t / d * 100) : 0; prog.style.width = pct + '%'; if (!scrubbing) seek.value = d ? Math.round(t / d * 1000) : 0; cur.textContent = mbFmtT(t); };
    const setMenu = open => { root.classList.toggle('menu-open', open); setBtn.setAttribute('aria-expanded', open); poke(); };
    ['#mbpPlay', '#mbpBig'].forEach(id => $r(id).onclick = e => { e.stopPropagation(); toggle(); poke(); });
    $r('#mbpBack').onclick = e => { e.stopPropagation(); video.currentTime = Math.max(0, video.currentTime - 10); poke(); };
    $r('#mbpFwd').onclick = e => { e.stopPropagation(); video.currentTime = Math.min(video.duration || 1e9, video.currentTime + 10); poke(); };
    $r('#mbpMute').onclick = e => { e.stopPropagation(); video.muted = !video.muted; root.classList.toggle('muted', video.muted); poke(); };
    setBtn.onclick = e => { e.stopPropagation(); setMenu(!menuOpen()); }; $r('#mbpX').onclick = e => { e.stopPropagation(); setMenu(false); };
    $r('#mbpFs').onclick = e => { e.stopPropagation(); if (document.fullscreenElement) document.exitFullscreen?.(); else if (root.requestFullscreen) root.requestFullscreen().then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); else video.webkitEnterFullscreen?.(); };
    document.addEventListener('fullscreenchange', () => root.classList.toggle('fs', document.fullscreenElement === root));
    $r('#mbpTap').onclick = () => { if (menuOpen()) return setMenu(false); if (root.classList.contains('ui') && !video.paused) toggle(); else { if (video.paused) toggle(); poke(); } };
    root.addEventListener('mousemove', poke); root.addEventListener('focusin', poke);
    seek.addEventListener('input', () => { scrubbing = true; clearTimeout(hideT); paint(); });
    seek.addEventListener('change', () => { if (video.duration) video.currentTime = seek.value / 1000 * video.duration; scrubbing = false; poke(); });
    video.addEventListener('timeupdate', paint); video.addEventListener('durationchange', () => { dur.textContent = mbFmtT(video.duration); paint(); }); video.addEventListener('loadedmetadata', () => { dur.textContent = mbFmtT(video.duration); });
    video.addEventListener('progress', () => { try { const b = video.buffered; if (b.length && video.duration) buf.style.width = Math.min(100, b.end(b.length - 1) / video.duration * 100) + '%'; } catch (_) {} });
    video.addEventListener('play', () => { root.classList.add('playing'); poke(); }); video.addEventListener('pause', () => { root.classList.remove('playing'); root.classList.add('ui'); clearTimeout(hideT); });
    video.addEventListener('ended', () => { root.classList.remove('playing'); root.classList.add('ui'); });
    ['waiting', 'seeking', 'loadstart'].forEach(ev => video.addEventListener(ev, () => { spin.hidden = false; })); ['playing', 'canplay', 'seeked', 'error'].forEach(ev => video.addEventListener(ev, () => { spin.hidden = true; }));
    root.addEventListener('keydown', e => { if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT' && e.target !== seek) return; const k = e.key; if (k === ' ' || k === 'k') { e.preventDefault(); toggle(); } else if (k === 'ArrowLeft') { video.currentTime -= 5; } else if (k === 'ArrowRight') { video.currentTime += 5; } else if (k === 'm') { $r('#mbpMute').click(); } else if (k === 'f') { $r('#mbpFs').click(); } else if (k === 'Escape' && menuOpen()) setMenu(false); poke(); });
    document.addEventListener('click', e => { if (menuOpen() && !root.contains(e.target)) setMenu(false); });
  }
  const starsHtml = r => { const v = Math.max(0, Math.min(5, Math.round((Number(r) || 0) / 2))); return '<span class="mb-stars">' + '★'.repeat(v) + '<i>' + '★'.repeat(5 - v) + '</i></span>'; };
  const fmtDur = sec => {
    const s = Math.max(0, Math.floor(Number(sec || 0)));
    if (!s) return '';
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? `${h} h ${m} m` : `${m} m`;
  };

  // Client-side SRT -> WebVTT converter (matches mzfi.me blob track architecture, zero server proxy)
  function srtToVtt(srtText) {
    const clean = String(srtText || '')
      .replace(/^\uFEFF/, '')
      .replace(/\r\n?/g, '\n')
      .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
    return clean.trimStart().startsWith('WEBVTT') ? clean : 'WEBVTT\n\n' + clean;
  }

  async function loadSubtitleTrack(videoEl, sub) {
    revokeBlobs();
    videoEl.querySelectorAll('track').forEach(t => t.remove());
    if (!sub || !sub.url) return;

    const addTrack = (srcUrl, label, srclang) => {
      const tr = document.createElement('track');
      tr.kind = 'subtitles';
      tr.label = label || 'Subtitles';
      tr.srclang = srclang || 'en';
      tr.src = srcUrl;
      tr.default = true;
      videoEl.appendChild(tr);
      if (videoEl.textTracks && videoEl.textTracks[0]) {
        videoEl.textTracks[0].mode = 'showing';
      }
    };

    try {
      const isSrt = sub.format === 'srt' || /\.srt(\?|$)/i.test(sub.url);
      if (isSrt) {
        const res = await fetch(sub.url);
        if (!res.ok) throw new Error('Subtitle fetch failed');
        const vtt = srtToVtt(await res.text());
        const blobUrl = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
        activeBlobUrls.push(blobUrl);
        addTrack(blobUrl, sub.lanName || sub.lan, sub.lan);
      } else {
        addTrack(sub.url, sub.lanName || sub.lan, sub.lan);
      }
    } catch (e) {
      notify('Could not load subtitle track (check CORS on subtitle URL)');
    }
  }

  function ensureHlsJs() {
    if (window.Hls) return Promise.resolve(window.Hls);
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js';
      s.onload = () => resolve(window.Hls);
      s.onerror = () => reject(new Error('Failed to load HLS engine'));
      document.head.appendChild(s);
    });
  }

  function posterCardHtml(m) {
    const cover = m.coverUrl ? `<img src="${esc(m.coverUrl)}" alt="${esc(m.title)}" loading="lazy">` : `<div class="mb-poster-ph">${ico('film')}</div>`;
    const badge = m.badge ? `<span class="mb-badge">${esc(m.badge)}</span>` : (m.subjectType === 'series' ? '<span class="mb-badge">Series</span>' : '');
    const rating = m.rating ? `<span class="mb-rate">★ ${Number(m.rating).toFixed(1)}</span>` : '';
    return `
      <article class="mb-card" data-movie="${esc(m.slug || m._id)}">
        <div class="mb-poster">
          ${cover}
          ${badge}
          ${rating}
          <div class="mb-play-hover">${ico('play')}</div>
        </div>
        <p class="mb-card-title">${esc(m.title)}</p>
        <small class="mb-card-sub">${esc(m.year || '')}${m.genres?.[0] ? ' · ' + esc(m.genres[0]) : ''}</small>
      </article>
    `;
  }

  function openAddMovieModal(onCreated) {
    if (!token()) {
      notify('Log in to publish a movie');
      return authOpen('login');
    }
    sheet(`
      <h3 class="sh-title">Add Movie / Video</h3>
      <p class="muted" style="margin:-6px 0 12px;font-size:12px">Host video on Cloudflare R2 / S3 / CDN and paste the direct MP4 or HLS URL. Zero server bandwidth used.</p>
      <input id="mvTitle" class="sh-in" maxlength="140" placeholder="Movie or Series title *">
      <div class="sh-row">
        <select id="mvType" class="sh-in"><option value="movie">Movie</option><option value="series">TV Series</option></select>
        <input id="mvYear" class="sh-in" type="number" min="1900" max="2100" value="${new Date().getFullYear()}" placeholder="Year">
      </div>
      <div class="sh-row">
        <input id="mvGenres" class="sh-in" placeholder="Genres (e.g. Action, Sci-Fi)" value="Action, Sci-Fi">
        <input id="mvRating" class="sh-in" type="number" step="0.1" min="0" max="10" value="8.0" placeholder="Rating (0-10)">
      </div>
      <input id="mvCover" class="sh-in" placeholder="Poster / Cover image URL (https://...)">
      <input id="mvVideo" class="sh-in" placeholder="Direct MP4 or HLS (.m3u8) stream URL *">
      <div class="sh-row">
        <select id="mvQual" class="sh-in"><option value="720P">720P</option><option value="1080P">1080P</option><option value="480P">480P</option><option value="360P">360P</option></select>
        <select id="mvFmt" class="sh-in"><option value="MP4">MP4</option><option value="HLS">HLS (.m3u8)</option></select>
      </div>
      <input id="mvSub" class="sh-in" placeholder="Subtitle URL (.srt or .vtt, optional)">
      <textarea id="mvDesc" class="sh-text" maxlength="4000" placeholder="Synopsis / description"></textarea>
      <label class="mb-check"><input type="checkbox" id="mvRights"> <span>I own the rights or have permission to stream/share this video.</span></label>
      <button class="purchase" id="mvSaveBtn" style="margin-top:12px">Publish to Movies</button>
    `, 'tall');

    $('#mvSaveBtn').onclick = async () => {
      const btn = $('#mvSaveBtn');
      const title = $('#mvTitle').value.trim();
      const videoUrl = $('#mvVideo').value.trim();
      const rightsConfirmed = $('#mvRights').checked;
      if (!title || !videoUrl) return notify('Title and Video URL are required');
      if (!rightsConfirmed) return notify('Please confirm rights permission');
      btn.disabled = true;
      btn.textContent = 'Publishing…';
      try {
        const subUrl = $('#mvSub').value.trim();
        await api('/api/movies', 'POST', {
          title,
          subjectType: $('#mvType').value,
          year: Number($('#mvYear').value) || new Date().getFullYear(),
          genres: $('#mvGenres').value,
          rating: Number($('#mvRating').value) || 8.0,
          coverUrl: $('#mvCover').value.trim(),
          description: $('#mvDesc').value.trim(),
          streams: [{
            quality: $('#mvQual').value,
            format: $('#mvFmt').value,
            url: videoUrl,
            downloadUrl: videoUrl
          }],
          subtitles: subUrl ? [{ lan: 'en', lanName: 'English', url: subUrl, format: /\.vtt/i.test(subUrl) ? 'vtt' : 'srt' }] : [],
          rightsConfirmed: true
        });
        closeSheets();
        notify('Published to Movies!');
        onCreated && onCreated();
      } catch (e) {
        notify(e.message);
        btn.disabled = false;
        btn.textContent = 'Publish to Movies';
      }
    };
  }

  /* ---------- Movies Home Tab (MovieBoxHD Style) ---------- */
  S.movies = {
    html() {
      return `
        <div class="mb-shell">
          <div class="mb-header">
            <div class="mb-brand-row">
              <div class="mb-logo">${ico('film')}<span>MovieBox</span><em>HD</em></div>
              <div class="mb-head-actions">
                <button class="mb-add-btn" id="mbAddBtn">${ico('plus')}<span>Add Movie</span></button>
              </div>
            </div>
            <div class="mb-search-row">
              <div class="mb-search-box">
                ${ico('search')}
                <input id="mbSearch" type="search" placeholder="Search movies / TV Shows" value="${esc(searchQuery)}" autocomplete="off">
                ${searchQuery ? `<button id="mbClearQ" aria-label="Clear">${ico('x')}</button>` : ''}
              </div>
              <div class="mb-type-tabs" id="mbTypeTabs">
                <button class="${activeType === 'all' ? 'on' : ''}" data-t="all">Home</button>
                <button class="${activeType === 'series' ? 'on' : ''}" data-t="series">TV show</button>
                <button class="${activeType === 'movie' ? 'on' : ''}" data-t="movie">Movie</button>
              </div>
            </div>
            <div class="mb-genre-pills" id="mbGenres"></div>
          </div>
          <div id="mbBody"><div class="feed-loading">Loading cinema catalog…</div></div>
        </div>
      `;
    },
    async wire() {
      clearInterval(heroTimer);
      const body = $('#mbBody');
      let searchTimer = null;

      const hookCards = () => {
        body.querySelectorAll('[data-movie]').forEach(el => {
          el.onclick = () => render('movieWatch', el.dataset.movie);
        });
        body.querySelectorAll('[data-scroll-dir]').forEach(btn => {
          btn.onclick = () => {
            const track = btn.closest('.mb-row-wrap')?.querySelector('.mb-row');
            if (track) track.scrollBy({ left: Number(btn.dataset.scrollDir) * 340, behavior: 'smooth' });
          };
        });
        body.querySelectorAll('[data-see-genre]').forEach(btn => {
          btn.onclick = () => {
            activeGenre = btn.dataset.seeGenre || 'All';
            render('movies');
          };
        });
        refreshIcons();
      };

      const renderHome = async () => {
        body.innerHTML = '<div class="feed-loading">Loading cinema catalog…</div>';
        try {
          if (searchQuery || activeType !== 'all' || activeGenre !== 'All') {
            const qs = new URLSearchParams();
            if (searchQuery) qs.set('q', searchQuery);
            if (activeType !== 'all') qs.set('type', activeType);
            if (activeGenre !== 'All') qs.set('genre', activeGenre);
            const d = await api('/api/movies?' + qs.toString());
            const list = d.movies || [];
            body.innerHTML = `
              ${d.usingDemo ? '<div class="mb-demo-note">Showing open-license demo films. Use <b>+ Add Movie</b> or Admin Portal to publish your own CDN-hosted catalog.</div>' : ''}
              <div class="mb-sec-head"><h3>${esc(searchQuery ? `Results for "${searchQuery}"` : (activeGenre !== 'All' ? activeGenre : activeType === 'series' ? 'TV Shows' : 'Movies'))}</h3><span>${list.length} titles</span></div>
              ${list.length ? `<div class="mb-grid">${list.map(posterCardHtml).join('')}</div>` : '<div class="feed-empty">No matching titles found.</div>'}
            `;
            return hookCards();
          }

          const d = await api('/api/movies/home');
          const genres = ['All', ...(d.genres || [])];
          $('#mbGenres').innerHTML = genres.map(g => `<button class="mb-gpill ${activeGenre === g ? 'on' : ''}" data-g="${esc(g)}">${esc(g)}</button>`).join('');
          document.querySelectorAll('#mbGenres .mb-gpill').forEach(b => b.onclick = () => {
            activeGenre = b.dataset.g;
            renderHome();
          });

          const banners = d.banners || [];
          let slideIdx = 0;
          const heroHtml = banners.length ? `
            <section class="mb-hero" id="mbHero">
              <div class="mb-hero-track">
                ${banners.map((b, idx) => `
                  <div class="mb-hero-slide ${idx === 0 ? 'active' : ''}" data-idx="${idx}" style="background-image:url('${esc(b.bannerUrl || b.coverUrl)}')">
                    <div class="mb-hero-scrim"></div>
                    <span class="mb-pop">${esc(b.badge || 'Popular')}<small>Daily update</small></span>
                    <div class="mb-hero-info">
                      <div class="mb-hero-tags">
                        ${b.badge ? `<span class="mb-badge-inline">${esc(b.badge)}</span>` : ''}
                        <span>${esc(b.year || '')}</span>
                        <span>${esc((b.genres || []).join(', '))}</span>
                        ${b.rating ? `<span>★ ${Number(b.rating).toFixed(1)}</span>` : ''}
                      </div>
                      <h1>${esc(b.title)}</h1>
                      <div class="mb-m-rate">${starsHtml(b.rating)}<span>${b.rating ? Number(b.rating).toFixed(1) : ''}</span></div>
                      <div class="mb-m-chips">${(b.genres || []).slice(0, 3).map(g => `<span>${esc(g)}</span>`).join('')}</div>
                      <p>${esc((b.description || '').slice(0, 150))}${(b.description || '').length > 150 ? '…' : ''}</p>
                      <div class="mb-hero-btns">
                        <button class="mb-watch-btn" data-movie="${esc(b.slug || b._id)}"><span class="mb-pl-dot">${ico('play')}</span><span class="mb-w-lbl">Watch Online</span><span class="mb-w-lbl-m">Play video</span></button>
                      </div>
                      ${b.description ? `<div class="mb-story"><b>STORYLINE</b><p>${esc(b.description.slice(0, 170))}${b.description.length > 170 ? '…' : ''}</p></div>` : ''}
                    </div>
                  </div>
                `).join('')}
              </div>
              ${banners.length > 1 ? `
                <button class="mb-hero-nav prev" id="mbHeroPrev" aria-label="Previous">${ico('chevron-left')}</button>
                <button class="mb-hero-nav next" id="mbHeroNext" aria-label="Next">${ico('chevron-right')}</button>
                <div class="mb-hero-dots">${banners.map((_, i) => `<button class="${i === 0 ? 'on' : ''}" data-dot="${i}" aria-label="Slide ${i + 1}"></button>`).join('')}</div>
              ` : ''}
            </section>
          ` : '';

          const sectionsHtml = (d.sections || []).map(sec => `
            <section class="mb-sec">
              <div class="mb-sec-head">
                <h3>${esc(sec.title)}</h3>
                <button class="mb-more" data-see-genre="${esc(sec.genre || 'All')}">More ${ico('chevron-right')}</button>
              </div>
              <div class="mb-row-wrap">
                <button class="mb-row-arrow left" data-scroll-dir="-1" aria-label="Scroll left">${ico('chevron-left')}</button>
                <div class="mb-row">${sec.items.map(posterCardHtml).join('')}</div>
                <button class="mb-row-arrow right" data-scroll-dir="1" aria-label="Scroll right">${ico('chevron-right')}</button>
              </div>
            </section>
          `).join('');

          body.innerHTML = `
            ${d.usingDemo ? '<div class="mb-demo-note">Showing open-license fallback films. Publish your own CDN-hosted movies with <b>+ Add Movie</b> or the Admin Portal.</div>' : ''}
            ${heroHtml}
            ${sectionsHtml || '<div class="feed-empty">No movies published yet.</div>'}
          `;

          if (banners.length > 1) {
            const setSlide = n => {
              slideIdx = (n + banners.length) % banners.length;
              body.querySelectorAll('.mb-hero-slide').forEach((s, i) => s.classList.toggle('active', i === slideIdx));
              body.querySelectorAll('.mb-hero-dots button').forEach((dot, i) => dot.classList.toggle('on', i === slideIdx));
            };
            $('#mbHeroPrev')?.addEventListener('click', () => setSlide(slideIdx - 1));
            $('#mbHeroNext')?.addEventListener('click', () => setSlide(slideIdx + 1));
            body.querySelectorAll('.mb-hero-dots button').forEach(dot => dot.onclick = () => setSlide(Number(dot.dataset.dot)));
            heroTimer = setInterval(() => {
              if (currentView !== 'movies') return clearInterval(heroTimer);
              setSlide(slideIdx + 1);
            }, 6000);
          }

          hookCards();
        } catch (e) {
          errBox(body, e);
        }
      };

      $('#mbAddBtn').onclick = () => openAddMovieModal(() => { bustCache('movies'); renderHome(); });
      $('#mbSearch').oninput = e => {
        searchQuery = e.target.value.trim();
        clearTimeout(searchTimer);
        searchTimer = setTimeout(renderHome, 280);
      };
      $('#mbClearQ')?.addEventListener('click', () => {
        searchQuery = '';
        $('#mbSearch').value = '';
        renderHome();
      });
      document.querySelectorAll('#mbTypeTabs button').forEach(b => b.onclick = () => {
        activeType = b.dataset.t;
        document.querySelectorAll('#mbTypeTabs button').forEach(x => x.classList.toggle('on', x === b));
        renderHome();
      });

      // Populate genre pills initially even before filter
      $('#mbGenres').innerHTML = ['All', 'Action', 'Sci-Fi', 'Animation', 'Comedy', 'Drama', 'Sports', 'Documentary']
        .map(g => `<button class="mb-gpill ${activeGenre === g ? 'on' : ''}" data-g="${esc(g)}">${esc(g)}</button>`).join('');
      document.querySelectorAll('#mbGenres .mb-gpill').forEach(b => b.onclick = () => {
        activeGenre = b.dataset.g;
        document.querySelectorAll('#mbGenres .mb-gpill').forEach(x => x.classList.toggle('on', x === b));
        renderHome();
      });

      renderHome();
    }
  };

  /* ---------- Movie Detail + Direct-CDN Player Screen (mzfi.me Style) ---------- */
  S.movieWatch = {
    html() {
      return `
        <div class="mb-watch-wrap">
          <div class="mb-watch-top">
            <button class="round bare" id="mbBack" aria-label="Back">${ico('arrow-left')}</button>
            <div class="mb-watch-crumb" id="mbCrumb">Movies › Player</div>
          </div>
          <div id="mbWatchBody"><div class="feed-loading">Loading player…</div></div>
        </div>
      `;
    },
    async wire(idOrSlug) {
      revokeBlobs();
      $('#mbBack').onclick = () => render('movies');
      const body = $('#mbWatchBody');
      let hlsInstance = null;

      try {
        const detail = await api(`/api/movies/${encodeURIComponent(idOrSlug)}`);
        const m = detail.movie;
        const related = detail.moreLikeThis || [];
        $('#mbCrumb').textContent = `Movies › ${m.title}`;

        const episodes = Array.isArray(m.episodes) ? m.episodes : [];
        let curSe = episodes[0]?.season || 1;
        let curEp = episodes[0]?.episode || 1;
        let playData = await api(`/api/movies/${encodeURIComponent(m.slug || m._id)}/play?se=${curSe}&ep=${curEp}`);

        // Fire-and-forget deduped view count
        api(`/api/movies/${encodeURIComponent(m.slug || m._id)}/view`, 'POST').catch(() => {});

        const mountPlayer = () => {
          const streams = playData.streams || [];
          const captions = playData.captions || [];
          const unlocked = streams.filter(s => s.url && !s.vipLocked);
          let activeStream = unlocked[0] || streams[0] || null;
          const resumeKey = `mbResume:${m._id}:${curSe}:${curEp}`;

          body.innerHTML = `
            <div class="mb-player-box">
              <div class="mbp ui" id="mbp" tabindex="0" aria-label="Video player">
              <video id="mbVideo" class="mb-video" playsinline preload="metadata" poster="${esc(m.bannerUrl || m.coverUrl)}"></video>
              <div class="mbp-tap" id="mbpTap"></div>
              <div class="mbp-spin" id="mbpSpin" hidden></div>
              <div class="mbp-center mbp-ui">
                <button type="button" class="mbp-skip" id="mbpBack" aria-label="Back 10 seconds">${ico('rotate-ccw')}<small>10</small></button>
                <button type="button" class="mbp-big" id="mbpBig" aria-label="Play or pause"><span class="i-play">${ico('play')}</span><span class="i-pause">${ico('pause')}</span></button>
                <button type="button" class="mbp-skip" id="mbpFwd" aria-label="Forward 10 seconds">${ico('rotate-cw')}<small>10</small></button>
              </div>
              <div class="mbp-bar mbp-ui">
                <div class="mbp-seek"><div class="mbp-buf"></div><div class="mbp-prog"></div><input type="range" id="mbpSeek" min="0" max="1000" step="1" value="0" aria-label="Seek"></div>
                <div class="mbp-row">
                  <button type="button" id="mbpPlay" aria-label="Play or pause"><span class="i-play">${ico('play')}</span><span class="i-pause">${ico('pause')}</span></button>
                  <span class="mbp-time"><b id="mbpCur">0:00</b><i>/</i><span id="mbpDur">0:00</span></span>
                  <span class="mbp-gap"></span>
                  <button type="button" id="mbpMute" aria-label="Mute"><span class="i-vol">${ico('volume-2')}</span><span class="i-muted">${ico('volume-x')}</span></button>
                  <button type="button" id="mbpSet" aria-label="Settings" aria-expanded="false">${ico('sliders-horizontal')}</button>
                  <button type="button" id="mbpFs" aria-label="Fullscreen"><span class="i-fs">${ico('maximize')}</span><span class="i-exit">${ico('minimize')}</span></button>
                </div>
              </div>
              <div class="mb-player-controls mbp-menu" id="mbpMenu">
                <button type="button" class="mbp-x" id="mbpX" aria-label="Close settings">${ico('x')}</button>
                <div class="mb-ctrl-group">
                  <span class="mb-ctrl-lbl">Quality</span>
                  <div class="mb-q-pills" id="mbQuals">
                    ${streams.map((s, idx) => `<button class="mb-qbtn ${s === activeStream ? 'on' : ''} ${s.vipLocked ? 'locked' : ''}" data-qidx="${idx}">${esc(s.quality)}${s.vipLocked ? ' 🔒' : ''}</button>`).join('')}
                  </div>
                </div>
                <div class="mb-ctrl-group">
                  <span class="mb-ctrl-lbl">Subtitles</span>
                  <select id="mbSubSelect" class="mb-select">
                    <option value="">Off</option>
                    ${captions.map((c, idx) => `<option value="${idx}">${esc(c.lanName || c.lan)}</option>`).join('')}
                  </select>
                  <span class="mb-ctrl-lbl">Speed</span>
                  <select id="mbSpeedSelect" class="mb-select">
                    <option value="0.75">0.75x</option>
                    <option value="1" selected>1.0x</option>
                    <option value="1.25">1.25x</option>
                    <option value="1.5">1.5x</option>
                    <option value="2">2.0x</option>
                  </select>
                </div>
              </div>
              </div>
            </div>

            <section class="mb-m-detail">
              <div class="mb-m-head">
                ${m.coverUrl ? `<img class="mb-m-poster" src="${esc(m.coverUrl)}" alt="">` : `<div class="mb-m-poster ph">${ico('film')}</div>`}
                <div class="mb-m-info">
                  <small>Title :</small><h2>${esc(m.title)}</h2>
                  ${m.durationSec ? `<small>Running Time:</small><b>${fmtDur(m.durationSec)}</b>` : ''}
                  ${m.releaseDate || m.year ? `<small>Release Date:</small><b>${esc(m.releaseDate || m.year)}</b>` : ''}
                  ${m.rating ? `<div class="mb-m-rate">${starsHtml(m.rating)}<span>${Number(m.rating).toFixed(1)}</span></div>` : ''}
                  <button class="mb-play-pill" id="mbPlayPill"><span class="mb-pl-dot">${ico('play')}</span>Play video</button>
                </div>
              </div>
              <div class="mb-m-sheet">
                <h3>STORYLINE</h3>
                <p>${esc(m.description || 'No description provided.')}</p>
                ${(m.cast || []).length ? `<div class="mb-m-casthead"><h3>FULL CAST &amp; CREW</h3></div><div class="mb-m-cast">${m.cast.map(c => `<div class="mb-m-cc"><div class="mb-m-av">${c.avatarUrl ? `<img src="${esc(c.avatarUrl)}" alt="">` : esc(c.name[0]?.toUpperCase() || 'C')}</div><b>${esc(c.name)}</b><small>${esc(c.role || '')}</small></div>`).join('')}</div>` : ''}
              </div>
            </section>
            <div class="mb-info-bar">
              <div class="mb-info-main">
                <h1>${esc(m.title)}${playData.episodeTitle ? ` <small>· ${esc(playData.episodeTitle)}</small>` : ''}</h1>
                <div class="mb-meta-line">
                  ${m.releaseDate || m.year ? `<span>${esc(m.releaseDate || m.year)}</span>` : ''}
                  ${m.durationSec ? `<span>${fmtDur(m.durationSec)}</span>` : ''}
                  ${m.country ? `<span>${esc(m.country)}</span>` : ''}
                  ${m.rating ? `<span class="mb-star">★ ${Number(m.rating).toFixed(1)}</span>` : ''}
                  <span>${(m.genres || []).map(esc).join(' / ')}</span>
                </div>
                <p class="mb-synopsis">${esc(m.description || 'No description provided.')}</p>
              </div>
              <div class="mb-action-btns">
                <button class="mb-act-btn primary" id="mbDlBtn">${ico('download')} Download</button>
                <button class="mb-act-btn ${m.liked ? 'liked' : ''}" id="mbLikeBtn">${ico('heart')} <span>${m.likesCount || 0}</span></button>
                <button class="mb-act-btn" id="mbShareBtn">${ico('share-2')} Share</button>
              </div>
            </div>

            ${episodes.length ? `
              <section class="mb-sec">
                <div class="mb-sec-head"><h3>Episodes (${episodes.length})</h3></div>
                <div class="mb-ep-grid">
                  ${episodes.map(ep => `<button class="mb-ep-btn ${ep.season === curSe && ep.episode === curEp ? 'on' : ''}" data-se="${ep.season}" data-ep="${ep.episode}">S${ep.season} · E${ep.episode}${ep.title ? ` — ${esc(ep.title)}` : ''}</button>`).join('')}
                </div>
              </section>
            ` : ''}

            ${(m.cast || []).length ? `
              <section class="mb-sec">
                <div class="mb-sec-head"><h3>Cast</h3></div>
                <div class="mb-cast-row">
                  ${m.cast.map(c => `<div class="mb-cast-card"><div class="mb-cast-av">${c.avatarUrl ? `<img src="${esc(c.avatarUrl)}" alt="">` : esc(c.name[0]?.toUpperCase() || 'C')}</div><b>${esc(c.name)}</b><small>${esc(c.role || '')}</small></div>`).join('')}
                </div>
              </section>
            ` : ''}

            ${related.length ? `
              <section class="mb-sec">
                <div class="mb-sec-head"><h3>More Like This</h3></div>
                <div class="mb-grid">${related.map(posterCardHtml).join('')}</div>
              </section>
            ` : ''}
          `;

          const video = $('#mbVideo'); mbInitPlayer(video);
          const loadStream = async (streamObj, preserveTime = false) => {
            if (!streamObj || !streamObj.url) {
              return notify(streamObj?.vipLocked ? 'Sign in with Premium/Verified to unlock 1080P' : 'No stream URL available');
            }
            const t = preserveTime ? video.currentTime : Number(localStorage.getItem(resumeKey) || 0);
            if (hlsInstance) { try { hlsInstance.destroy(); } catch (_) {} hlsInstance = null; }

            const isHls = streamObj.format === 'HLS' || /\.m3u8(\?|$)/i.test(streamObj.url);
            if (isHls && !video.canPlayType('application/vnd.apple.mpegurl')) {
              try {
                const Hls = await ensureHlsJs();
                if (Hls && Hls.isSupported()) {
                  hlsInstance = new Hls();
                  hlsInstance.loadSource(streamObj.url);
                  hlsInstance.attachMedia(video);
                } else {
                  video.src = streamObj.url;
                }
              } catch (_) {
                video.src = streamObj.url;
              }
            } else {
              video.src = streamObj.url;
            }

            if (t > 3) {
              video.addEventListener('loadedmetadata', () => {
                if (t < (video.duration || Infinity) - 5) video.currentTime = t;
              }, { once: true });
            }
          };

          loadStream(activeStream, false);

          let lastSave = 0;
          video.ontimeupdate = () => {
            const now = Date.now();
            if (now - lastSave > 4000 && video.currentTime > 2) {
              lastSave = now;
              try { localStorage.setItem(resumeKey, String(Math.floor(video.currentTime))); } catch (_) {}
            }
          };

          document.querySelectorAll('#mbQuals .mb-qbtn').forEach(b => {
            b.onclick = () => {
              const s = streams[Number(b.dataset.qidx)];
              if (!s) return;
              if (s.vipLocked || !s.url) return notify('Upgrade to Premium/Verified to unlock this quality');
              activeStream = s;
              document.querySelectorAll('#mbQuals .mb-qbtn').forEach(x => x.classList.toggle('on', x === b));
              loadStream(s, true).then(() => video.play().catch(() => {}));
            };
          });

          $('#mbSubSelect').onchange = e => {
            const idx = e.target.value;
            loadSubtitleTrack(video, idx === '' ? null : captions[Number(idx)]);
          };

          $('#mbSpeedSelect').onchange = e => {
            video.playbackRate = Number(e.target.value) || 1;
          };

          $('#mbDlBtn').onclick = () => {
            const dlList = streams.filter(s => !s.vipLocked && (s.downloadUrl || s.url));
            if (!dlList.length) return notify('No downloadable files available');
            sheet(`
              <h3 class="sh-title">Download ${esc(m.title)}</h3>
              <p class="muted" style="margin:-6px 0 12px;font-size:12px">Downloads stream directly from the media CDN to your device with zero server overhead.</p>
              <div class="mb-dl-list">
                ${dlList.map(s => {
                  const href = s.downloadUrl || s.url;
                  const fname = `${m.title.replace(/[^\w.-]+/g, '_')}-${s.quality}.${s.format === 'HLS' ? 'm3u8' : 'mp4'}`;
                  return `<a class="mb-dl-item" href="${esc(href)}" download="${esc(fname)}" target="_blank" rel="noopener noreferrer"><div><b>${esc(s.quality)} · ${esc(s.format)}</b><small>${fmtSize(s.sizeBytes) || 'Direct CDN stream'}</small></div><span>${ico('download')}</span></a>`;
                }).join('')}
              </div>
            `);
            refreshIcons();
          };

          $('#mbPlayPill')?.addEventListener('click', () => { const v = $('#mbVideo'); if (!v) return; v.scrollIntoView({ behavior: 'smooth', block: 'center' }); v.play?.().catch(() => {}); });
          $('#mbLikeBtn').onclick = async () => {
            if (!token()) return authOpen('login');
            if (m.isDemo) return notify('Publish to MongoDB to persist likes');
            try {
              const r = await api(`/api/movies/${encodeURIComponent(m.slug || m._id)}/like`, 'POST');
              $('#mbLikeBtn').classList.toggle('liked', r.liked);
              $('#mbLikeBtn span').textContent = r.likesCount;
            } catch (e) { notify(e.message); }
          };

          $('#mbShareBtn').onclick = () => {
            const url = location.origin + '/movies/' + encodeURIComponent(m.slug || m._id);
            if (navigator.share) navigator.share({ title: m.title, url }).catch(() => {});
            else navigator.clipboard?.writeText(url).then(() => notify('Movie link copied'));
          };

          body.querySelectorAll('.mb-ep-btn').forEach(btn => {
            btn.onclick = async () => {
              curSe = Number(btn.dataset.se);
              curEp = Number(btn.dataset.ep);
              playData = await api(`/api/movies/${encodeURIComponent(m.slug || m._id)}/play?se=${curSe}&ep=${curEp}`);
              mountPlayer();
            };
          });

          body.querySelectorAll('[data-movie]').forEach(el => {
            el.onclick = () => render('movieWatch', el.dataset.movie);
          });

          refreshIcons();
        };

        mountPlayer();
      } catch (e) {
        errBox(body, e);
      }
    }
  };

  // Ensure direct page load / refresh renders the Movie view once S.movies / S.movieWatch are registered
  const p = location.pathname.replace(/\/+$/, '');
  if (/^\/movies(\/|$)/.test(p) && typeof fromLocation === 'function') {
    fromLocation();
  }
})();
