/* Tasks: do things in the app, claim karma. The list comes from the admin (Admin > Tasks), nothing is hard-coded here. */
(function () {
  const PERIODS = [['daily', 'Daily', 'sun'], ['weekly', 'Weekly', 'calendar-days'], ['once', 'One-time', 'sparkles']];
  const GO = {   // where "Go" takes the user for each kind of task
    post: () => (window.openCreateSheet ? openCreateSheet() : render('create')),
    comment: () => { render('home'); notify('Open any post and leave a comment'); },
    follow: () => render('explore'),
    invite: () => render('invite'),
    profile: () => render('profileEdit'),
    email: () => render('settings'),
    checkin: () => render('home')
  };
  const hint = t => ({ post: 'post', comment: 'comment', follow: 'follow', invite: 'invite', checkin: 'day' }[t.type] || '');
  const when = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return s; };

  screens.tasks = {
    html() {
      return `<div class="tk"><div class="tk-top"><button class="round bare" id="back" aria-label="Back">${ico('arrow-left')}</button><b>Earn karma</b><span></span></div>
        <div class="tk-hero"><div><small>Your karma</small><b id="tkKarma">…</b></div><div class="tk-hero-r"><span id="tkLevel"></span><small id="tkDone"></small></div></div>
        <div class="tk-tabs" id="tkTabs" hidden></div><div id="tkBody"><div class="feed-loading">Loading tasks…</div></div></div>`;
    },
    async wire() {
      $('#back').onclick = back;
      let data, tab = null, timers = [];
      const body = $('#tkBody');
      const stop = () => { timers.forEach(clearInterval); timers = []; };
      async function load() {
        try { data = await api('/api/tasks'); } catch (e) { body.innerHTML = `<div class="feed-empty">${esc(e.message || 'Could not load tasks.')}</div>`; return; }
        if (currentView !== 'tasks') return;
        $('#tkKarma').textContent = fmt(data.karma); $('#tkLevel').textContent = window.karmaLevelName ? karmaLevelName(data.karma) : '';
        const done = data.tasks.filter(t => t.claimed).length; $('#tkDone').textContent = data.tasks.length ? `${done} of ${data.tasks.length} done` : '';
        const groups = PERIODS.map(([k, n, i]) => [k, n, i, data.tasks.filter(t => t.period === k)]).filter(g => g[3].length);
        if (!groups.length) { $('#tkTabs').hidden = true; body.innerHTML = `<div class="tk-empty">${ico('list-checks')}<h3>No tasks right now</h3><p>New ways to earn karma are added regularly. Check back soon.</p></div>`; refreshIcons(); return; }
        if (!tab || !groups.find(g => g[0] === tab)) tab = (groups.find(g => g[3].some(t => !t.claimed)) || groups[0])[0];
        const tabs = $('#tkTabs'); tabs.hidden = groups.length < 2;
        tabs.innerHTML = groups.map(([k, n, i, l]) => { const open = l.filter(t => !t.claimed).length; return `<button data-k="${k}" class="${k === tab ? 'on' : ''}">${n}${open ? `<i>${open}</i>` : ''}</button>`; }).join('');
        tabs.querySelectorAll('button').forEach(b => b.onclick = () => { tab = b.dataset.k; draw(); });
        draw();
      }
      function draw() {
        stop();
        document.querySelectorAll('#tkTabs button').forEach(b => b.classList.toggle('on', b.dataset.k === tab));
        const list = data.tasks.filter(t => t.period === tab).sort((a, b) => (a.claimed - b.claimed) || (b.claimable - a.claimable));
        body.innerHTML = list.map(card).join(''); refreshIcons();
        body.querySelectorAll('[data-go]').forEach(b => b.onclick = () => act(b.dataset.go, 'go'));
        body.querySelectorAll('[data-claim]').forEach(b => b.onclick = () => act(b.dataset.claim, 'claim'));
        list.filter(t => t.type === 'link' && t.startedAt && !t.claimed && !t.claimable).forEach(t => countdown(t));
      }
      const card = t => {
        const pct = Math.round(t.progress / t.target * 100), counted = !['profile', 'email', 'link'].includes(t.type);
        const btn = t.claimed ? `<button class="tk-btn done" disabled>${ico('check')}Claimed</button>`
          : t.soldOut ? `<button class="tk-btn" disabled>Fully claimed</button>`
          : t.claimable ? `<button class="tk-btn claim" data-claim="${t.id}">Claim +${t.reward}</button>`
          : t.type === 'link' && t.startedAt ? `<button class="tk-btn" id="tkW${t.id}" disabled>Wait…</button>`
          : `<button class="tk-btn go" data-go="${t.id}">${t.type === 'link' ? 'Open' : 'Go'}${ico('arrow-right')}</button>`;
        return `<div class="tk-card ${t.claimed ? 'is-done' : ''}" id="tk${t.id}"><div class="tk-ico">${ico(t.icon || 'star')}</div>
          <div class="tk-main"><div class="tk-row"><b>${esc(t.title)}</b><span class="tk-rew">+${t.reward}</span></div>${t.description ? `<p>${esc(t.description)}</p>` : ''}
          ${counted && !t.claimed ? `<div class="tk-bar"><i style="width:${pct}%"></i></div><small class="tk-cnt">${t.progress} / ${t.target}${hint(t) ? ' ' + hint(t) + (t.target > 1 ? 's' : '') : ''}</small>` : ''}</div>
          <div class="tk-act">${btn}</div></div>`;
      };
      function countdown(t) {
        const el = () => $('#tkW' + t.id), end = new Date(t.startedAt).getTime() + t.minSeconds * 1000;
        const tick = () => { const b = el(); if (!b) return; const left = when(end - Date.now()); if (left <= 0) { clearInterval(iv); t.claimable = true; t.progress = t.target; const c = $('#tk' + t.id); if (c) { c.querySelector('.tk-act').innerHTML = `<button class="tk-btn claim" data-claim="${t.id}">Claim +${t.reward}</button>`; c.querySelector('[data-claim]').onclick = () => act(t.id, 'claim'); } } else b.textContent = `Claim in ${left}s`; };
        const iv = setInterval(tick, 500); timers.push(iv); tick();
      }
      async function act(id, what) {
        const t = data.tasks.find(x => x.id === id); if (!t) return;
        try {
          if (what === 'go') {
            if (t.type === 'link') { window.open(t.url, '_blank', 'noopener,noreferrer'); const r = await api(`/api/tasks/${id}/visit`, 'POST'); t.startedAt = r.startedAt || new Date().toISOString(); t.minSeconds = r.minSeconds || t.minSeconds; draw(); }
            else (GO[t.type] || (() => {}))();
          } else {
            const b = document.querySelector(`[data-claim="${id}"]`); if (b) b.disabled = true;
            const r = await api(`/api/tasks/${id}/claim`, 'POST', t.type === 'link' ? { proof: await pickProof() } : undefined); if (r.pending) return notify(r.message); notify(`+${r.reward} karma!`); if (typeof meUser !== 'undefined' && meUser) meUser.karma = r.karma; await load();
          }
        } catch (e) { notify(e.message); await load(); }
      }
      load();
    }
  };
  ROUTES.tasks = '/tasks'; if (typeof PROTECTED !== 'undefined') PROTECTED.push('tasks');
  if (typeof NOCACHE !== 'undefined') NOCACHE.add('tasks');
})();

/* screenshot proof, shrunk so it stays under the upload limit */
function pickProof() {
  return new Promise(done => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*';
    i.onchange = async () => {
      const img = await createImageBitmap(i.files[0]), c = document.createElement('canvas');
      let w = Math.min(800, img.width), url;
      do { c.width = w; c.height = img.height * w / img.width; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); url = c.toDataURL('image/jpeg', .6); w *= .8; } while (url.length > 90000);
      done(url);
    };
    i.click();
  });
}
