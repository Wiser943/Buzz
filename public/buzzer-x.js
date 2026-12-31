/* Desktop dropdowns for menus, notifications and messages; phone chat styling hooks. */
(() => {
  'use strict';
  const desk = () => innerWidth > 900;
  /* every button click becomes the anchor for the menu it opens */
  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b && !b.closest('.bz-layer')) window.__anchor = { r: b.getBoundingClientRect(), t: Date.now() };
  }, true);
  const baseSheet = sheet;
  sheet = function (html, cls = '') {           // only menus drop down; forms keep their panel
    if (!/sh-item|sh-tile/.test(html) || /<textarea|<input|<select/.test(html)) window.__anchor = null;
    return baseSheet(html, cls);
  };

  const close = () => document.querySelector('.xdrop')?.remove();
  function dropdown(btn, title, view) {
    const d = document.createElement('div'); d.className = 'xdrop'; d.dataset.for = view;
    d.innerHTML = `<h3>${title}</h3><div class="xbody"><p>Loading…</p></div><button class="xall">See all</button>`;
    document.body.append(d);
    const r = btn.getBoundingClientRect(), w = 340;
    const side = !!btn.closest('.sidebar');
    d.style.left = Math.max(8, Math.min(side ? r.right + 8 : r.right - w, innerWidth - w - 8)) + 'px';
    d.style.top = Math.max(8, Math.min(side ? r.top : r.bottom + 8, innerHeight - 440)) + 'px';
    d.querySelector('.xall').onclick = () => { close(); render(view); };
    return d.querySelector('.xbody');
  }
  const row = (html, fn) => { const b = document.createElement('button'); b.className = 'xrow'; b.innerHTML = html; b.onclick = () => { close(); fn(); }; return b; };
  const fill = (body, list, none) => { body.innerHTML = list.length ? '' : `<p>${none}</p>`; list.forEach(x => body.append(x)); refreshIcons(); };
  async function notifications(body) {
    const { notifications: all } = await api('/api/notifications');
    fill(body, all.slice(0, 10).map(n => {
      const sys = !n.actor || SYS_TYPES.includes(n.type);
      return row(`${sys ? ico(SYS_ICON[n.type] || 'bell') : userAv(n.actor, 'sm')}<span>${sys ? esc(n.text) : `<b>${esc(n.actor.username)}</b> ${NT[n.type] || ''}`}<small>${ago(n.createdAt)}</small></span>`,
        () => n.post ? render('post', n.post) : !sys ? render('user', n.actor.username) : render('notifications'));
    }), 'No notifications yet.');
    if (all.some(n => !n.read)) api('/api/notifications/read-all', 'POST').then(updateBadges).catch(() => {});
  }
  async function messages(body) {
    const { conversations } = await api('/api/messages/conversations');
    fill(body, conversations.slice(0, 10).map(c => row(
      `${c.isGroup ? groupAv('sm') : userAv(c.user, 'sm')}<span><b>${esc(c.isGroup ? c.name : c.user.displayName || c.user.username)}</b><small>${esc(c.lastMessage || '')}</small></span>${c.unread ? '<i class="xdot"></i>' : ''}`,
      () => c.isGroup ? render('groupChat', c.id) : render('chat', c.user.username))), 'No conversations yet.');
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('#bellTop,#msgBtn,.nav-item[data-view=notifications],.nav-item[data-view=messages]');
    if (!b || !desk() || !token()) { if (!e.target.closest('.xdrop')) close(); return; }
    e.preventDefault(); e.stopImmediatePropagation();
    const view = b.id === 'bellTop' || b.dataset.view === 'notifications' ? 'notifications' : 'messages';
    const open = document.querySelector('.xdrop'); const same = open && open.dataset.for === view; close(); if (same) return;
    const body = dropdown(b, view === 'messages' ? 'Messages' : 'Notifications', view);
    (view === 'messages' ? messages : notifications)(body).catch(err => { body.textContent = err.message; });
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); closeSheets(); } });
  addEventListener('resize', close);

  /* remember message times so day separators and Sent/Seen can be drawn */
  const seen = new Map(), baseApi = api;
  let peer = null;
  api = async function (url, ...rest) {
    const d = await baseApi(url, ...rest);
    if (/^\/api\/messages\/with\//.test(url) && d && d.user) peer = d;
    if (/^\/api\/messages\/(with|groups)\//.test(url) && d && d.messages) d.messages.forEach(m => seen.set(String(m._id), m));
    return d;
  };
  const stamp = d => { const x = new Date(d), t = x.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return (x.toDateString() === new Date().toDateString() ? 'Today' : x.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })) + ' ' + t; };
  const add = (cls, text) => { const n = document.createElement('div'); n.className = cls; n.textContent = text; return n; };

  function inbox() {
    const head = document.querySelector('#main .sub-head'), chips = document.querySelector('#ibChips');
    if (!head || !chips || head.querySelector('.xfilter')) return;
    const f = document.createElement('button'); f.className = 'xfilter'; f.textContent = 'All ▾';
    f.onclick = () => { chips.classList.toggle('xopen'); };
    head.querySelector('b').textContent = 'Chat'; head.insertBefore(f, head.querySelector('#newChat'));
    chips.addEventListener('click', e => { const c = e.target.closest('button[data-f]'); if (c) f.textContent = c.querySelector('span')?.textContent + ' ▾'; if (e.target.closest('button')) chips.classList.remove('xopen'); });
  }
  function chat(isDm) {
    const log = document.querySelector('#chLog'), name = document.querySelector('#main .ph-name b');
    if (!log || !name) return;
    const bubs = [...log.querySelectorAll('.bub[data-mid]')];
    if (!bubs.length) return;
    let prev = 0;
    bubs.forEach(b => {
      const m = seen.get(b.dataset.mid); if (!m) return;
      const t = +new Date(m.createdAt);
      if (t - prev > 36e5 && !b.previousElementSibling?.classList.contains('xday')) b.before(add('xday', stamp(t)));
      prev = t;
    });
    if (!isDm) return;
    const mine = bubs.filter(b => b.classList.contains('me')).pop(), old = log.querySelector('.xst');
    if (mine) {
      const text = seen.get(mine.dataset.mid)?.read ? 'Seen' : 'Sent';
      if (!old || old.previousElementSibling !== mine || old.textContent !== text) { old?.remove(); mine.after(add('xst', text)); }
    }
    if (!log.querySelector('.xintro')) {
      const i = add('xintro', ''), av = document.querySelector('#chHead .ph-av');
      if (!av) return;
      i.innerHTML = av.innerHTML + `<b>${name.innerHTML}</b>${peer?.user.createdAt ? `<small>Joined ${new Date(peer.user.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}<br>${Number(peer.followers || 0).toLocaleString()} Followers</small>` : ''}<button>View profile</button>`;
      i.querySelector('button').onclick = () => render('user', window.__chat);
      log.prepend(i); refreshIcons();
    }
  }
  const main = document.querySelector('#main');
  new MutationObserver(() => {
    const v = currentView || '';
    if (document.body.dataset.xv !== v) { document.body.dataset.xv = v; close(); }
    if (v === 'messages') inbox();
    if (v === 'chat' || v === 'groupChat') chat(v === 'chat');
  }).observe(main, { childList: true, subtree: true });
})();
