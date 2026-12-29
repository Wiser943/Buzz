(() => {
  let busy = false;
  const line = p => esc((p.text || 'Photo or video post').slice(0, 90));
  function sheet(html) {
    const d = document.createElement('div'); d.className = 'cp sheet';
    d.innerHTML = `<div class="sh-box">${html}<button data-x>Close</button></div>`; document.body.append(d);
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-x]')) d.remove(); });
    return d;
  }
  function privacy(p) {
    const sel = (k, label, opts) => `<label class="px-row">${label}<select data-k="${k}">${opts.map(([v, t]) => `<option value="${v}" ${String(p[k]) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
    const d = sheet('<b>Privacy</b>' + sel('allowMessages', 'Who can message me', [['mutual', 'People I follow who follow me'], ['nobody', 'No one']]) + sel('allowCalls', 'Calls', [['everyone', 'People who can message me'], ['nobody', 'No one']]) + sel('showRecord', 'Record and badges', [['true', 'Everyone'], ['false', 'Only me']]));
    d.querySelectorAll('select').forEach(s => s.onchange = async () => {
      const v = s.dataset.k === 'showRecord' ? s.value === 'true' : s.value;
      try { await api('/api/pfx/privacy', 'POST', { [s.dataset.k]: v }); p[s.dataset.k] = v; notify('Saved'); } catch (e) { notify(e.message); }
    });
  }
  function pins(list) {
    const d = sheet('<b>Pin up to 3 posts</b>' + (list.map((p, i) => `<label class="px-row"><span>${line(p)}</span><input type="checkbox" data-i="${i}" ${p.pinned ? 'checked' : ''}></label>`).join('') || '<p>No posts yet.</p>'));
    d.querySelectorAll('input').forEach(c => c.onchange = async () => {
      const p = list[c.dataset.i];
      try { p.pinned = (await api(`/api/posts/${p._id}/pin`, 'POST')).pinned; } catch (e) { notify(e.message); }
      c.checked = !!p.pinned; document.querySelector('.px')?.remove();
    });
  }
  const extra = async v => { try { await api('/api/pfx/extras', 'POST', v); notify('Saved'); document.querySelector('.px')?.remove(); } catch (e) { notify(e.message); } };
  function editList(title, key, value) {
    const v = prompt(title + ' (separate with commas)', value.join(', '));
    if (v !== null) extra({ [key]: v.split(',') });
  }
  function qr(name) {
    sheet(`<b>@${esc(name)}</b><div style="background:#fff;border-radius:16px;padding:12px;margin:12px auto;width:240px">${qrSvg(location.origin + '/v/user/' + encodeURIComponent(name), { size: 216, quiet: 2 })}</div>`);
  }
  async function recap(name) {
    try { const d = await api('/api/pfx/recap/' + encodeURIComponent(name)); sheet(`<b>${d.year} recap</b>` + d.stats.map(([k, v]) => `<div class="px-row">${k}<b>${v}</b></div>`).join('')); }
    catch (e) { notify(e.message); }
  }
  const FIELDS = { status: 'Match-day status (24 hours)', rival: 'Rival team', goatPlayer: 'GOAT player', goatCoach: 'GOAT coach', goatMoment: 'GOAT moment', fanSince: 'Fan since', jersey: 'Favourite jersey', interests: 'Interests', askMe: 'Ask me about', dreamTeam: 'Dream team', countdown: 'Countdown to', countdownDate: 'Countdown date (YYYY-MM-DD)', frame: 'Avatar frame (gold, green or fire)', website: 'Website', link2: 'Second link', music: 'Profile music link', booking: 'Booking link', events: 'Events link', sponsor: 'Sponsor link', shop: 'Shop or affiliate link' };
  const isLink = k => ['music', 'booking', 'events', 'sponsor', 'shop', 'website', 'link2'].includes(k);
  const days = d => { const n = Math.ceil((new Date(d) - Date.now()) / 864e5); return isNaN(n) ? '' : n > 0 ? `${n} days` : n === 0 ? 'Today' : 'Done'; };
  const details = i => Object.entries(FIELDS).filter(([k]) => i[k] && !['countdownDate', 'frame'].includes(k)).map(([k, t]) => k === 'music' && /\.(mp3|m4a|ogg|wav)(\?|$)/i.test(i[k])
    ? `<audio controls preload="none" style="width:100%" src="${esc(i[k])}"></audio>`
    : k === 'countdown' ? `<div class="px-row">${esc(i[k])}<b>${days(i.countdownDate)}</b></div>` : isLink(k)
    ? `<a class="px-row" href="${esc(i[k])}" target="_blank" rel="noopener noreferrer">${t.replace(' link', '')}<b>Open</b></a>`
    : `<div class="px-row">${t.replace(' (24 hours)', '')}<b>${esc(i[k])}</b></div>`).join('');
  function editInfo(i) {
    const d = sheet('<b>Profile details</b>' + Object.entries(FIELDS).map(([k, t]) => `<label class="px-row">${t}<input data-k="${k}" maxlength="${isLink(k) ? 300 : 80}" value="${esc(i[k] || '').replace(/"/g, '&quot;')}"></label>`).join('') + '<button data-save>Save</button>');
    d.querySelector('[data-save]').onclick = async () => {
      const body = {}; d.querySelectorAll('[data-k]').forEach(x => { body[x.dataset.k] = x.value; });
      try { await api('/api/pfx/info', 'POST', body); d.remove(); document.querySelector('.px')?.remove(); notify('Saved'); } catch (e) { notify(e.message); }
    };
  }
  async function history() {
    try {
      const d = await api('/api/pfx/me/history');
      const cells = Array.from({ length: 70 }, (_, n) => { const day = new Date(Date.now() - (69 - n) * 864e5).toISOString().slice(0, 10), c = d.days[day] || 0; return `<i title="${day}: ${c}" style="opacity:${c ? Math.min(1, .35 + c * .2) : .08}"></i>`; }).join('');
      sheet(`<b>Activity, last 10 weeks</b><div class="px-cal">${cells}</div><b>On this day</b>` + (d.memories.map(p => `<div class="px-row">${line(p)}<small>${new Date(p.createdAt).getFullYear()}</small></div>`).join('') || '<p>No memories for today yet.</p>'));
    } catch (e) { notify(e.message); }
  }
  async function download() {
    try {
      const data = await api('/api/pfx/me/export'), a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })); a.download = 'my-buzzer-data.json'; a.click(); URL.revokeObjectURL(a.href);
    } catch (e) { notify(e.message); }
  }
  async function compare(them) {
    try {
      const [a, b] = await Promise.all([api('/api/pfx/' + encodeURIComponent(myName())), api('/api/pfx/' + encodeURIComponent(them))]);
      if (!b.record) return notify('Their record is private.');
      sheet(`<b>You vs @${esc(them)}</b>` + [['Predictions', 'total'], ['Correct', 'correct'], ['Streak', 'streak'], ['Points', 'points']].map(([t, k]) => `<div class="px-row"><b>${a.record?.[k] ?? 0}</b>${t}<b>${b.record[k]}</b></div>`).join(''));
    } catch (e) { notify(e.message); }
  }
  async function add() {
    const view = currentView, tabs = document.querySelector('#main .profile-pills');
    if (busy || !['user', 'profile'].includes(view) || !tabs || tabs.parentElement.querySelector('.px')) return;
    const path = location.pathname, name = view === 'profile' ? myName() : decodeURIComponent(path.split('/').pop());
    if (!name) return;
    busy = true;
    const box = document.createElement('section'); box.className = 'px';
    try {
      const d = await api('/api/pfx/' + encodeURIComponent(name));
      const r = d.record;
      box.innerHTML = (d.mutuals?.length ? `<p class="px-mut">Followed by ${d.mutuals.map(m => '@' + esc(m)).join(', ')}${d.more ? ` and ${d.more} more` : ''}</p>` : '')
        + (r ? `<div class="px-stats">${[['Predictions', r.total], ['Accuracy', r.total ? Math.round(r.correct / r.total * 100) + '%' : '–'], ['Streak', r.streak], ['Points', r.points]].map(([k, v]) => `<div><b>${v}</b><small>${k}</small></div>`).join('')}</div>` : '')
        + (d.badges?.length ? `<div class="px-badges">${d.badges.map(b => `<span>${ico('award')}${b}</span>`).join('')}</div>` : '')
        + (d.pinned || []).map(p => `<button class="px-pin" data-post="${p._id}">${ico('pin')}<span>${line(p)}</span></button>`).join('')
        + (d.teams?.length ? `<div class="px-badges">${d.teams.map(t => `<span>${ico('shield')}${esc(t)}</span>`).join('')}</div>` : '')
        + `<div class="px-own"><button data-qr>${ico('qr-code')}QR code</button><button data-recap>${ico('calendar')}Recap</button>${!d.own && token() ? `<button data-bell>${ico('bell')}<i>${d.alert ? 'Alerts on' : 'Notify me'}</i></button>` : ''}</div>`
        + (d.role ? `<div class="px-badges"><span>${ico('badge-check')}${esc(d.role)}</span></div>` : '')
        + (d.game ? `<div class="px-row">Game rank<b>#${d.game.rank} · ${d.game.points} pts</b></div><div class="px-badges">${d.game.trophies.map(t => `<span>${ico('trophy')}${t}</span>`).join('')}${!d.own && token() ? `<button data-duel>${ico('swords')}Challenge</button>` : ''}</div>` : '')
        + [['Fan clubs', d.clubs], ['Prediction leagues', d.leagues]].filter(x => x[1]?.length).map(([t, l]) => `<div class="px-row">${t}<b>${l.map(esc).join(', ')}</b></div>`).join('')
        + details(d.info || {})
        + `<div class="px-badges">${['Great analyst', 'Good sport', 'Top fan'].filter(t => !d.own || d.endorse?.[t]).map(t => `<button data-end="${t}">${ico('thumbs-up')}${t} ${d.endorse?.[t] || ''}</button>`).join('')}</div>`
        + (!d.own && token() ? `<div class="px-own"><button data-wave>${ico('hand')}Wave</button><button data-vs>${ico('swords')}Compare</button></div>` : '')
        + (d.own ? `<div class="px-own"><button data-info>${ico('pencil')}Details</button><button data-hist>${ico('calendar-days')}Activity</button><button data-dl>${ico('download')}My data</button></div>` : '')
        + (d.own ? `<div class="px-own"><button data-teams>${ico('shield')}Teams</button><button data-words>${ico('filter')}Filters</button></div>` : '')
        + (d.own ? `<div class="px-own"><button data-pins>${ico('pin')}Pin posts</button><button data-priv>${ico('lock')}Privacy</button></div>` : '');
      box.querySelectorAll('[data-post]').forEach(b => b.onclick = () => render('post', b.dataset.post));
      box.querySelector('[data-qr]').onclick = () => qr(name);
      box.querySelector('[data-recap]').onclick = () => recap(name);
      const bell = box.querySelector('[data-bell]');
      if (bell) bell.onclick = async () => { try { const { on } = await api('/api/pfx/alerts/' + encodeURIComponent(name), 'POST'); bell.querySelector('i').textContent = on ? 'Alerts on' : 'Notify me'; } catch (e) { notify(e.message); } };
      const act = (k, fn) => { const el = box.querySelector(`[data-${k}]`); if (el) el.onclick = fn; };
      act('wave', async () => { try { await api('/api/pfx/wave/' + encodeURIComponent(name), 'POST'); notify('Wave sent'); } catch (e) { notify(e.message); } });
      act('duel', async () => { try { await api('/api/pfx/wave/' + encodeURIComponent(name), 'POST', { challenge: true }); notify('Challenge sent'); } catch (e) { notify(e.message); } });
      const ring = tabs.parentElement.parentElement?.querySelector('.pf-ring');
      if (ring) ring.dataset.frame = String(d.info?.frame || '').toLowerCase();
      act('vs', () => compare(name)); act('info', () => editInfo(d.info || {})); act('hist', history); act('dl', download);
      box.querySelectorAll('[data-end]').forEach(b => b.onclick = async () => {
        if (d.own) return;
        if (!token()) return authOpen('login');
        try { await api('/api/pfx/endorse/' + encodeURIComponent(name), 'POST', { tag: b.dataset.end }); box.remove(); } catch (e) { notify(e.message); }
      });
      if (d.own) { box.querySelector('[data-teams]').onclick = () => editList('Up to 3 favourite teams', 'teams', d.teams); box.querySelector('[data-words]').onclick = () => editList('Words to block in comments on your posts', 'words', d.words); }
      if (d.own) { box.querySelector('[data-pins]').onclick = () => pins(d.recent); box.querySelector('[data-priv]').onclick = () => privacy(d.privacy); }
    } catch {}
    if (tabs.isConnected && location.pathname === path && !tabs.parentElement.querySelector('.px')) { tabs.before(box); refreshIcons(); }
    busy = false;
  }
  setInterval(add, 700);

  // Admin banners fill the first Arena card and take turns; tapping opens the link
  let banners = [], turn = 0;
  api('/api/pfx/banner/current').then(d => { banners = (d.banners || []).filter(x => x.image); }).catch(() => {});
  const show = card => {
    const x = banners[turn % banners.length];
    card.style.backgroundImage = `linear-gradient(transparent 40%, rgba(0,0,0,.8)), url("${x.image.replace(/["\\]/g, '')}")`;
    card.dataset.link = x.link || '';
  };
  setInterval(() => {
    const card = document.querySelector('#main .arena-row .arena-card');
    if (!banners.length || !card || card.classList.contains('has-banner')) return;
    card.classList.add('has-banner'); show(card);
    card.addEventListener('click', e => { if (!card.dataset.link) return; e.preventDefault(); e.stopPropagation(); window.open(card.dataset.link, '_blank', 'noopener'); }, true);
  }, 700);
  setInterval(() => { const card = document.querySelector('#main .arena-card.has-banner'); if (card && banners.length > 1) { turn++; show(card); } }, 5000);

  // Posts / Comments / Reels / Blogs filters on profiles
  document.addEventListener('click', async e => {
    const pill = e.target.closest('.profile-pills button'); if (!pill) return;
    const row = pill.parentElement, feed = document.getElementById('profileFeed'); if (!feed) return;
    const kind = [...row.children].indexOf(pill), path = location.pathname;
    const name = currentView === 'profile' ? myName() : decodeURIComponent(path.split('/').pop());
    row.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === pill));
    row.dataset.kind = kind;
    feed.innerHTML = '<div class="feed-loading">Loading…</div>';
    const current = () => feed.isConnected && row.dataset.kind === String(kind) && location.pathname === path;
    const label = (t, n) => { pill.textContent = `${t} - ${n}`; };
    try {
      if (kind === 1) {
        const { comments } = await api('/api/pfx/comments/' + encodeURIComponent(name));
        if (!current()) return;
        label('Comments', comments.length);
        feed.innerHTML = comments.map(c => `<button class="px-com" data-c="${c.post}">${esc(c.text)}</button>`).join('') || '<div class="feed-empty">No comments yet.</div>';
        feed.querySelectorAll('[data-c]').forEach(b => b.onclick = () => render('post', b.dataset.c));
        return;
      }
      const all = await postsOf(name);
      if (!current()) return;
      const list = kind === 2 ? all.filter(p => p.mediaType === 'video') : kind === 4 ? all.filter(p => p.isRepost) : kind === 3 ? all.filter(p => (p.text || '').length > 600) : all.sort((a, b) => !!b.pinned - !!a.pinned);
      const title = ['Posts', 'Comments', 'Reels', 'Blogs', 'Reposts'][kind];
      label(title, list.length);
      feed.innerHTML = list.map(feedCard).join('') || `<div class="feed-empty">No ${title.toLowerCase()} yet.</div>`;
      wireFeed(feed); refreshIcons();
    } catch (err) { if (current()) feed.innerHTML = '<div class="feed-empty">Could not load. Tap again.</div>'; }
  });
})();
