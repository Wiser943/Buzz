/* Stage 9: sports, notifications, direct messages, moderation, admin. Loaded after screens.js. */
async function api(url, method = 'GET', body) {
  const r = await fetch(url, { method, headers: headers(body !== undefined), body: body !== undefined ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Request failed');
  return d;
}
const needLogin = () => token() || (authOpen('login'), false);
const when = d => new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const errBox = (el, e) => { el.innerHTML = `<div class="feed-empty">${esc(e.message)}</div>`; };
const isStaff = () => ['admin', 'moderator'].includes(meUser?.role) || meUser?.username === 'wiser943';

/* unread badges */
function syncRole() {}
const _loadMe = loadMe; loadMe = async function () { const d = await _loadMe(); syncRole(); return d; };
function setBadge(sel, n) { document.querySelectorAll(sel).forEach(el => { el.dataset.badge = n; }); }
async function updateBadges() {
  if (!token()) { setBadge('[data-badge]', 0); return; }
  try { const d = await api('/api/notifications/unread-count'); setBadge('.tab-item[data-view=notifications],.nav-item[data-view=notifications],#bellTop', d.notifications); setBadge('#msgBtn,.nav-item[data-view=messages]', d.messages); }
  catch (e) { if (/suspended/i.test(e.message)) notify(e.message); }
}
setInterval(updateBadges, 25000);
$('#msgBtn')?.addEventListener('click', () => render('messages'));

/* reporting + blocking */
function reportSheet(type, username, postId) {
  if (!needLogin()) return;
  sheet(`<h3 class="sh-title">${type === 'post' ? 'Report post' : type === 'profile_picture' ? 'Report profile picture' : 'Report user'}</h3><textarea id="rpReason" class="sh-text" maxlength="500" placeholder="What's wrong? (optional)"></textarea><button class="purchase" id="rpGo">Submit report</button>`);
  $('#rpGo').onclick = async () => { try { await api('/api/safety/reports', 'POST', { targetType: type, username, postId, reason: $('#rpReason').value.trim() }); closeSheets(); notify('Report sent. Thank you.'); } catch (e) { notify(e.message); } };
}
async function blockUser(username) {
  if (!needLogin()) return;
  if (!await bzConfirm("They won't be able to message you and their posts will be hidden.", { title: `Block @${username}?`, okText: 'Block', danger: true })) return;
  try { await api('/api/safety/block/' + encodeURIComponent(username), 'POST'); closeSheets(); notify('User blocked'); render('home'); } catch (e) { notify(e.message); }
}
document.addEventListener('click', e => {
  const b = e.target.closest('.more-btn[data-post]'); if (!b) return;
  e.stopPropagation(); window.__plain = true; window.__anchor = { r: b.getBoundingClientRect(), t: Date.now() }; if (b.dataset.author === myName()) return ownPostSheet(b.dataset.post);
  const art = b.closest('article'), fl = art?.querySelector('.follow-link'), following = !!fl && /Following/i.test(fl.textContent), text = (art?.querySelector('.post-text')?.textContent || '').trim(), url = location.origin + '/post/' + b.dataset.post;
  window.__anchor = { r: b.getBoundingClientRect(), t: Date.now() };
  const copy = (t, m) => { closeSheets(); (navigator.clipboard?.writeText(t) || Promise.reject()).then(() => notify(m), () => notify('Could not copy')); };
  sheet(`<div class="sh-group">${item('mpCopy', 'link', 'Copy link')}${text ? item('mpCopyT', 'copy', 'Copy text') : ''}${text ? item('mpTr', 'languages', 'Translate Description') : ''}</div><div class="sh-group">${item('mpRep', 'flag', 'Report Post', 1)}${item('mpBlk', 'user-round-x', 'Block User', 1)}${item('mpRepU', 'flag', 'Report User', 1)}</div>`);
  $('#mpCopy').onclick = () => copy(url, 'Link copied'); $('#mpCopyT')?.addEventListener('click', () => copy(text, 'Text copied'));
  $('#mpTr')?.addEventListener('click', () => { closeSheets(); window.open('https://translate.google.com/?sl=auto&tl=en&op=translate&text=' + encodeURIComponent(text.slice(0, 1500)), '_blank', 'noopener'); });
  $('#mpRep').onclick = () => reportSheet('post', b.dataset.author, b.dataset.post); $('#mpBlk').onclick = () => blockUser(b.dataset.author); $('#mpRepU').onclick = () => reportSheet('user', b.dataset.author);
}, true);


/* own-post menu: share, story, reactions, comments, pin, translate, delete */
async function ownPostSheet(id) {
  let post; try { post = (await api('/api/posts/' + id)).post; } catch (e) { return notify(e.message); }
  const tiles = [post.isRepost ? '' : `<button id="opEdit" class="sh-tile">${ico('pencil')}<small>Edit post</small></button>`, `<button id="opStory" class="sh-tile">${ico('circle-fading-plus')}<small>Add to your story</small></button>`].filter(Boolean);
  sheet(`<div class="sh-pair ${tiles.length === 1 ? 'one' : ''}">${tiles.join('')}</div><div class="sh-group">${item('opLikes', 'heart', 'View Reactions')}${item('opPin', 'pin', post.pinned ? 'Unpin from main grid' : 'Pin to main grid')}${item('opTr', 'languages', 'Translate Description')}</div><div class="sh-group">${item('opDel', 'trash-2', 'Delete Post', 1)}</div>`);
  $('#opEdit')?.addEventListener('click', () => {
    sheet(`<h3 class="sh-title">Edit post</h3><textarea id="epText" class="sh-text" maxlength="5000">${esc(post.text || '')}</textarea><button class="purchase" id="epSave">Save changes</button>`);
    $('#epSave').onclick = async () => { try { const d = await api('/api/posts/' + id, 'PATCH', { text: $('#epText').value }); closeSheets(); notify('Post updated'); document.querySelectorAll(`[data-post="${id}"]`).forEach(b => { const a = b.closest('article'); if (!a) return; let p = a.querySelector('.post-text'); if (!p && d.post.text) { p = document.createElement('p'); p.className = 'post-text'; p.dataset.open = id; a.querySelector('.post-head')?.after(p); } if (p) { d.post.text ? p.innerHTML = rich(d.post.text) : p.remove(); } const sm = a.querySelector('.post-head small'); if (sm && !sm.textContent.includes('edited')) sm.textContent += ' · edited'; }); } catch (e) { notify(e.message); } };
  });
  $('#opStory').onclick = async () => {
    if (!post.media?.length || !['image', 'video'].includes(post.mediaType)) return notify('Only posts with a photo or video can be added to your story');
    try { await api('/api/stories', 'POST', { mediaUrl: post.media[0], mediaType: post.mediaType, text: (post.text || '').slice(0, 200) }); closeSheets(); notify('Added to your story for 24 hours'); } catch (e) { notify(e.message); }
  };
  $('#opLikes').onclick = async () => {
    try {
      const { users, total } = await api(`/api/posts/${id}/likes`);
      sheet(`<h3 class="sh-title">Reactions · ${total}</h3>${users.length ? users.map(u => `<button class="ct" data-u="${esc(u.username)}">${userAv(u, 'sm')}<span><b>${esc(u.displayName || u.username)}</b><small>@${esc(u.username)}</small></span></button>`).join('') : '<p class="muted pad2">No reactions yet.</p>'}`);
      document.querySelectorAll('.ct[data-u]').forEach(c => c.onclick = () => render('user', c.dataset.u));
    } catch (e) { notify(e.message); }
  };
  $('#opPin').onclick = async () => { try { const d = await api(`/api/posts/${id}/pin`, 'POST'); closeSheets(); notify(d.pinned ? 'Pinned to your profile' : 'Unpinned'); document.querySelectorAll(`[data-post="${id}"]`).forEach(x => { const art = x.closest('article'), sm = art?.querySelector('.ph-name small'); if (sm) { sm.querySelector('.pin-ic')?.remove(); if (d.pinned) sm.insertAdjacentHTML('afterbegin', `<span class="pin-ic">${ico('pin')}</span>`); } art?.querySelectorAll('.tx-chip.pin').forEach(c => c.remove()); if (d.pinned && art?.querySelector('.tx-chips')) art.querySelector('.tx-chips').insertAdjacentHTML('beforeend', `<span class="tx-chip pin">${ico('pin')}</span>`); }); refreshIcons(); } catch (e) { notify(e.message); } };
  $('#opTr').onclick = () => { if (!(post.text || '').trim()) return notify('This post has no description to translate'); closeSheets(); window.open('https://translate.google.com/?sl=auto&tl=en&op=translate&text=' + encodeURIComponent(post.text.slice(0, 1500)), '_blank', 'noopener'); };
  $('#opDel').onclick = async () => {
    if (!await bzConfirm('This cannot be undone.', { title: 'Delete this post?', okText: 'Delete', danger: true })) return;
    try { await api('/api/posts/' + id, 'DELETE'); closeSheets(); notify('Post deleted'); if (currentView === 'post') return render('profile'); document.querySelectorAll(`[data-post="${id}"]`).forEach(x => x.closest('article')?.remove()); } catch (e) { notify(e.message); }
  };
}

/* ---------- Sports ---------- */
screens.sports = {
  html() { return `<div class="x-head"><h1>Sports</h1></div><div class="seg wide"><button class="on" data-t="fx">Fixtures</button><button data-t="lb">Leaderboard</button><button data-t="nw">News</button></div><div id="spBody"><div class="feed-loading">Loading…</div></div>`; },
  wire() {
    const body = $('#spBody'); let tab = 'fx', flt = 'all';
    const isNG = m => /nigeria|super eagles|npfl|afcon|africa cup/i.test([m.home, m.away, m.league].join(' '));
    // team crest (image from the fixtures provider) with an initials badge when it is missing or fails to load
    const team = (name, url) => {
      const ini = esc(String(name || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase());
      const img = url && /^https:\/\//i.test(url) ? `<img class="crest" src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.outerHTML='<span class=&quot;crest crest-fb&quot;>${ini}</span>'">` : `<span class="crest crest-fb">${ini}</span>`;
      return `<span class="mc-team">${img}<b>${esc(name)}</b></span>`;
    };
    const card = (m, pts) => {
      const mp = m.myPrediction, fin = m.status === 'finished';
      const mid = fin ? `<span class="score">${m.homeScore} – ${m.awayScore}</span>` : m.locked ? (m.live ? `<span class="score live">${m.liveHome ?? 0} – ${m.liveAway ?? 0}</span>` : '<span class="score">vs</span>') : `<span class="pick"><input class="pi" type="number" inputmode="numeric" min="0" max="30" data-s="home" value="${mp ? mp.home : ''}"><i>–</i><input class="pi" type="number" inputmode="numeric" min="0" max="30" data-s="away" value="${mp ? mp.away : ''}"></span>`;
      const foot = !m.locked ? `<button class="predict" data-id="${m._id}">${mp ? 'Update pick' : 'Predict'}</button>` : mp ? `<small class="muted">Your pick ${mp.home}–${mp.away}${fin ? ` · ${mp.points ? '+' + mp.points + ' pts' : '0 pts'}` : ''}</small>` : '<small class="muted">No pick</small>';
      return `<div class="mc" data-m="${m._id}"><small class="muted">${esc(m.league)}${m.league ? ' · ' : ''}${when(m.kickoff)}</small>${m.live && !fin ? `<b class="live-badge">● LIVE${m.liveMinute ? ' ' + m.liveMinute + "'" : ''}</b>` : ''}<div class="mc-row">${team(m.home, m.homeCrest)}${mid}${team(m.away, m.awayCrest)}</div>${foot}<button class="mc-chat" data-chat="${m._id}">💬 Match chat</button></div>`;
    };
    async function fixtures() {
      try {
        const d0 = await api('/api/sports/matches'), leagues = [...new Set(d0.matches.map(m => m.league).filter(Boolean))], hasNG = d0.matches.some(isNG);
        const d = { ...d0, matches: d0.matches.filter(m => flt === 'all' || (flt === 'ng' ? isNG(m) : m.league === flt)) };
        const chips = `<div class="sp-chips"><button class="sp-chip ${flt === 'all' ? 'on' : ''}" data-flt="all">All</button>${hasNG ? `<button class="sp-chip ${flt === 'ng' ? 'on' : ''}" data-flt="ng">🇳🇬 Nigeria</button>` : ''}${leagues.map(l => `<button class="sp-chip ${flt === l ? 'on' : ''}" data-flt="${esc(l)}">${esc(l)}</button>`).join('')}</div>`;
        const up = d.matches.filter(m => m.status === 'upcoming').reverse(), done = d.matches.filter(m => m.status === 'finished');
        body.innerHTML = `${chips}<p class="muted pad2">Predict the score before kickoff. Exact score = ${d.points.exact} pts, correct result = ${d.points.outcome} pts. Points also add to your Karma.</p>${up.length ? up.map(m => card(m)).join('') : '<div class="feed-empty">No upcoming matches yet.</div>'}${done.length ? `<h3 class="sec-title">Results</h3>${done.map(m => card(m)).join('')}` : ''}`;
        body.querySelectorAll('[data-flt]').forEach(c => c.onclick = () => { flt = c.dataset.flt; fixtures(); });
        body.querySelectorAll('.predict').forEach(b => b.onclick = async () => {
          if (!needLogin()) return; const c = b.closest('.mc'), h = c.querySelector('[data-s=home]').value, a = c.querySelector('[data-s=away]').value;
          if (h === '' || a === '') return notify('Enter both scores');
          try { await api(`/api/sports/matches/${b.dataset.id}/predict`, 'POST', { home: +h, away: +a }); b.textContent = 'Update pick'; notify('Prediction saved'); } catch (e) { notify(e.message); }
        });
      } catch (e) { errBox(body, e); }
    }
    async function news() {
      try {
        const d = await api('/api/news');
        body.innerHTML = d.items.length ? `<p class="muted pad2">Headlines from public sports feeds. Tap to read the full story on the publisher's site.</p>${d.items.map(n => `<a class="news-item" href="${esc(n.link)}" target="_blank" rel="noopener noreferrer"><b>${esc(n.title)}</b><small>${esc(n.source)}${n.date ? ' · ' + ago(n.date) : ''}</small>${n.snippet ? `<p>${esc(n.snippet)}</p>` : ''}</a>`).join('')}` : '<div class="feed-empty">No headlines right now. Check back soon.</div>';
      } catch (e) { errBox(body, e); }
    }
    async function board() {
      try {
        const d = await api('/api/sports/leaderboard');
        body.innerHTML = `${d.me ? `<div class="lb-me">Your rank <b>#${d.me.rank}</b> · ${d.me.points} pts</div>` : ''}${d.leaders.length ? d.leaders.map((u, i) => `<div class="lb-row" data-user="${esc(u.username)}"><span class="rk">${i + 1}</span>${userAv(u, 'sm')}<b>${esc(u.displayName)}${vb(u)}</b><span class="pts">${u.predPoints} pts</span></div>`).join('') : '<div class="feed-empty">No scores yet. Make a prediction!</div>'}`;
        body.querySelectorAll('[data-user]').forEach(e => e.onclick = () => render('user', e.dataset.user)); refreshIcons();
      } catch (e) { errBox(body, e); }
    }
    document.querySelectorAll('.seg.wide button').forEach(b => b.onclick = () => { tab = b.dataset.t; document.querySelectorAll('.seg.wide button').forEach(x => x.classList.toggle('on', x === b)); body.innerHTML = '<div class="feed-loading">Loading…</div>'; tab === 'fx' ? fixtures() : tab === 'nw' ? news() : board(); });
    fixtures();
  }
};

/* ---------- Notifications ---------- */
const NT = { mention: 'mentioned you', like: 'liked your post', comment: 'commented on your post', follow: 'started following you', repost: 'reposted your post' };
const SYS_TYPES = ['moderation', 'takedown', 'appeal', 'system', 'verification', 'payment', 'opportunity'];
const SYS_ICON = { moderation: 'triangle-alert', takedown: 'triangle-alert', verification: 'badge-check', payment: 'badge-check', appeal: 'scale', opportunity: 'briefcase', system: 'bell' };
screens.notifications = {
  html() { return `<div class="notif-title">Notifications</div><div id="ntBody"><div class="feed-loading">Loading…</div></div>`; },
  async wire() {
    const body = $('#ntBody'); if (!token()) { body.innerHTML = '<div class="notif-empty">Log in to see your notifications.</div>'; return; }
    try {
      const { notifications } = await api('/api/notifications');
      const row = n => { const sys = !n.actor || SYS_TYPES.includes(n.type); return `<div class="nt ${n.read ? '' : 'new'}" data-post="${n.post || ''}" data-user="${n.actor && !sys ? esc(n.actor.username) : ''}">${sys ? `<div class="nt-ico ${['moderation', 'takedown'].includes(n.type) ? 'red' : ''}">${ico(SYS_ICON[n.type] || 'bell')}</div>` : userAv(n.actor)}<div class="nt-txt">${sys ? esc(n.text) : `<b>${esc(n.actor.username)}</b> ${NT[n.type] || ''}${n.type === 'comment' && n.text ? `: “${esc(n.text)}”` : ''}`}<small>${ago(n.createdAt)}</small>${n.target?.id && ['moderation', 'takedown'].includes(n.type) ? `<button class="ap-btn" data-k="${n.target.kind}" data-id="${n.target.id}">Appeal</button>` : ''}</div></div>`; };
      const fresh = notifications.filter(n => !n.read), old = notifications.filter(n => n.read);
      body.innerHTML = notifications.length ? `${fresh.length ? `<div class="notif-label">New</div>${fresh.map(row).join('')}` : ''}${old.length ? `<div class="notif-label">Earlier</div>${old.map(row).join('')}` : ''}` : '<div class="notif-empty">No notifications yet. Likes, follows and updates will show up here.</div>';
      body.querySelectorAll('.ap-btn').forEach(b => b.onclick = e => { e.stopPropagation(); appealSheet(b.dataset.k, b.dataset.id); });
      body.querySelectorAll('.nt').forEach(e => e.onclick = () => e.dataset.post ? render('post', e.dataset.post) : e.dataset.user && render('user', e.dataset.user));
      refreshIcons(); if (fresh.length) api('/api/notifications/read-all', 'POST').then(updateBadges).catch(() => {});
    } catch (e) { errBox(body, e); }
  }
};

/* ---------- Messages ---------- */
screens.messages = {
  html() { return `<div class="sub-head"><button class="round bare" id="back">${ico('arrow-left')}</button><b>Messages</b><button class="round bare" id="newChat" aria-label="New chat">${ico('square-pen')}</button></div><p class="muted pad2">You can only message users who follow you and whom you follow.</p><div id="mList"><div class="feed-loading">Loading…</div></div>`; },
  async wire() {
    $('#back').onclick = back;
    $('#newChat').onclick = async () => {
      sheet(`<h3 class="sh-title">New message</h3><div id="ctList"><div class="feed-loading">Loading…</div></div>`);
      try { const { users } = await api('/api/messages/contacts'); $('#ctList').innerHTML = users.length ? users.map(u => `<button class="ct" data-u="${esc(u.username)}">${userAv(u, 'sm')}<span><b>${esc(u.displayName)}</b><small>@${esc(u.username)}</small></span></button>`).join('') : '<div class="feed-empty">No contacts yet. You and another user must follow each other first.</div>'; document.querySelectorAll('.ct').forEach(b => b.onclick = () => { closeSheets(); render('chat', b.dataset.u); }); }
      catch (e) { errBox($('#ctList'), e); }
    };
    const list = $('#mList');
    try {
      const { conversations } = await api('/api/messages/conversations');
      list.innerHTML = conversations.length ? conversations.map(c => `<div class="cv" data-u="${esc(c.user.username)}">${userAv(c.user, 'md')}<div class="cv-t"><b>${esc(c.user.displayName)}${vb(c.user)}</b><small class="${c.unread ? 'strong' : ''}">${esc(c.lastMessage)}</small></div><div class="cv-r"><small>${ago(c.lastAt)}</small>${c.unread ? `<i class="dot">${c.unread}</i>` : ''}</div></div>`).join('') : '<div class="notif-empty">No conversations yet. Tap the pencil to start one.</div>';
      list.querySelectorAll('.cv').forEach(e => e.onclick = () => render('chat', e.dataset.u));
    } catch (e) { errBox(list, e); }
  }
};
screens.chat = {
  html() { return `<div class="sub-head" id="chHead"><button class="round bare" id="back">${ico('arrow-left')}</button></div><div class="pin-banner" id="pinBanner" hidden></div><div class="chat-log" id="chLog"></div><div class="chat-bar" id="chBar"></div>`; },
  async wire(u) {
    window.__chat = u; $('#back').onclick = back;
    const log = $('#chLog'), me = localStorage.getItem('buzzerId') || (await loadMe())?.user?._id; let last = null, timer, otherName = u, composer = null;
    const jump = id => { const el = log.querySelector(`.bub[data-mid="${id}"]`); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1200); } else notify('Scroll up to find that message'); };
    const ctx = { isGroup: false, me, otherName: u, log, get composer() { return composer; }, onPinChange: msg => bzSetPinBanner($('#pinBanner'), msg, jump) };
    const bub = m => bzBubble(m, me);
    bzWireChatLog(log, ctx);
    async function pull(first) {
      const d = await api('/api/messages/with/' + encodeURIComponent(u) + (last ? '?after=' + encodeURIComponent(last) : ''));
      if (window.__chat !== u) return;
      if (first) {
        otherName = d.user.displayName || d.user.username; ctx.otherName = otherName;
        $('#chHead').innerHTML = `<button class="round bare" id="back">${ico('arrow-left')}</button><div class="ph-av" data-user="${esc(d.user.username)}">${userAv(d.user, 'sm')}</div><div class="ph-name"><b>${esc(d.user.displayName)}${vb(d.user)}</b><small>@${esc(d.user.username)}</small></div>`; $('#back').onclick = back; $('#chHead [data-user]').onclick = () => render('user', u);
        composer = bzComposer($('#chBar'), {
          canMessage: d.canMessage,
          onSend: async (text, replyTo) => { await api('/api/messages/with/' + encodeURIComponent(u), 'POST', { text, replyTo }); await pull(); },
          onSendImage: async (imageUrl, replyTo, text) => { await api('/api/messages/with/' + encodeURIComponent(u), 'POST', { kind: 'image', imageUrl, replyTo, text }); await pull(); },
          onSendAudio: async (audioUrl, duration, replyTo) => { await api('/api/messages/with/' + encodeURIComponent(u), 'POST', { kind: 'audio', audioUrl, duration, replyTo }); await pull(); }
        });
        bzSetPinBanner($('#pinBanner'), d.pinnedMessage, jump);
      }
      if (d.messages.length) {
        bzRemember(d.messages);
        log.insertAdjacentHTML('beforeend', d.messages.map(bub).join(''));
        bzWireAudios(log);
        last = d.messages[d.messages.length - 1].createdAt; window.scrollTo(0, document.body.scrollHeight);
      } else if (first) log.innerHTML = '<div class="notif-empty">Say hello 👋</div>';
      if (first && d.messages.length) log.firstChild?.classList?.contains('notif-empty') && log.firstChild.remove();
    }
    try { await pull(true); } catch (e) { errBox(log, e); return; }
    window.__chatPull = () => pull().catch(() => {});
    timer = setInterval(() => { if (window.__chat !== u || currentView !== 'chat') { clearInterval(timer); return; } pull().catch(() => {}); updateBadges(); }, 4000);
  }
};

/* start the router (screens.js no longer starts it so every screen exists first) */
/* boot() runs from stage13.js once every screen exists */
