/* Extras: push alert settings (window.buzzerPush) and the mobile "More" menu. */
(function () {
  const KEY = 'buzzerPushTopics';
  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const topics = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (_) { return []; } };
  const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map(c => c.charCodeAt(0))); };
  async function setTopics(list) {
    if (!supported()) throw new Error('Alerts are not supported on this browser. On iPhone, add Buzzer to your Home Screen first.');
    const k = await (await fetch('/api/push/key')).json();
    if (!k.key) throw new Error('Alerts are not switched on for this site yet.');
    const reg = await navigator.serviceWorker.ready; let s = await reg.pushManager.getSubscription();
    if (!list.length) {
      if (s) { await fetch('/api/push/unsubscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: s.endpoint }) }).catch(() => {}); await s.unsubscribe().catch(() => {}); }
      localStorage.setItem(KEY, '[]'); return [];
    }
    if (Notification.permission === 'default') await Notification.requestPermission();
    if (Notification.permission !== 'granted') throw new Error('Notifications are blocked. Allow them for this site in your browser settings.');
    if (!s) s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(k.key) });
    const h = { 'Content-Type': 'application/json' }; const t = localStorage.getItem('buzzerToken'); if (t) h.Authorization = 'Bearer ' + t;
    const r = await fetch('/api/push/subscribe', { method: 'POST', headers: h, body: JSON.stringify({ subscription: s.toJSON(), topics: list }) });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Could not turn on alerts.');
    localStorage.setItem(KEY, JSON.stringify(list)); return list;
  }
  window.buzzerPush = {
    supported, topics,
    has: t => topics().includes(t) && supported() && Notification.permission === 'granted',
    async toggle(t) { const cur = topics(), next = cur.includes(t) ? cur.filter(x => x !== t) : [...cur, t]; await setTopics(next); return next.includes(t); }
  };

  /* ---------- More menu ---------- */
  const E = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const go = [['apps', 'smartphone', 'Mod Apps'], ['learn', 'book-open', 'Learn'], ['labs', 'flask-conical', 'Labs'], ['games', 'gamepad-2', 'Games'], ['sports', 'trophy', 'Sports'], ['music', 'music', 'Music'], ['communities', 'users', 'Communities'], ['opportunities', 'briefcase', 'Opportunities'], ['settings', 'settings', 'Settings']];
  const links = [['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/about', 'About'], ['/dmca', 'DMCA'], ['/contact', 'Contact']];
  const LANGS = [['en', 'English'], ['pcm', 'Naijá Pidgin'], ['ha', 'Hausa'], ['yo', 'Yorùbá'], ['ig', 'Igbo']];
  function openMore() {
    const alerts = ['apps', 'matches'].map(t => `<button class="more-alert" data-t="${t}"><span>${t === 'apps' ? 'New mod apps' : 'Match alerts (kickoff & results)'}</span><i class="more-sw ${window.buzzerPush.has(t) ? 'on' : ''}"></i></button>`).join('');
    const saver = `<button class="more-alert" id="saverRow"><span>Data saver (smaller, lazy media)</span><i class="more-sw ${window.buzzerSaver.on() ? 'on' : ''}"></i></button>`;
    const lang = localStorage.getItem('buzzerLang') || 'en';
    sheet(`<h3 class="sh-title">More</h3><div class="more-grid">${go.map(([v, i, n]) => `<button class="more-item" data-go="${v}"><i data-lucide="${i}"></i><span>${n}</span></button>`).join('')}<button class="more-item" data-act="leagues"><i data-lucide="swords"></i><span>Leagues</span></button><button class="more-item" data-act="invite"><i data-lucide="gift"></i><span>Invite &amp; earn</span></button></div><div class="more-sec">Alerts &amp; data</div>${alerts}${saver}<div class="more-sec">Language</div><div class="more-langs">${LANGS.map(([c, n]) => `<button class="more-lang ${c === lang ? 'on' : ''}" data-lang="${c}">${n}</button>`).join('')}</div><div class="more-links">${links.map(([h, n]) => `<a href="${h}">${n}</a>`).join('')}</div>`);
    document.querySelectorAll('.more-item[data-go]').forEach(b => b.onclick = () => { closeSheets(); render(b.dataset.go); });
    document.querySelectorAll('.more-item[data-act]').forEach(b => b.onclick = () => { b.dataset.act === 'invite' ? window.openInvite() : window.openLeagues(); });
    document.querySelectorAll('.more-alert[data-t]').forEach(b => b.onclick = async () => {
      try { const on = await window.buzzerPush.toggle(b.dataset.t); b.querySelector('.more-sw').classList.toggle('on', on); notify(on ? 'Alerts turned on' : 'Alerts turned off'); }
      catch (e) { notify(e.message); }
    });
    document.getElementById('saverRow').onclick = e => { const on = window.buzzerSaver.toggle(); e.currentTarget.querySelector('.more-sw').classList.toggle('on', on); notify(on ? 'Data saver on' : 'Data saver off'); };
    document.querySelectorAll('.more-lang').forEach(b => b.onclick = () => { localStorage.setItem('buzzerLang', b.dataset.lang); location.reload(); });
  }
  function mount() {
    const bar = document.querySelector('.top-actions'); if (!bar || document.getElementById('moreBtn')) return;
    const b = document.createElement('button'); b.className = 'icon-btn m-only'; b.id = 'moreBtn'; b.title = 'More'; b.setAttribute('aria-label', 'More'); b.innerHTML = '<i data-lucide="layout-grid"></i>';
    b.onclick = openMore; bar.insertBefore(b, bar.firstChild);
    window.lucide?.createIcons?.();
  }
  window.openMore = openMore;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();

/* ===== Engagement: check-in, invites, leagues, match chat, polls, trending, data saver ===== */
(function () {
  const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tok = () => localStorage.getItem('buzzerToken');
  const $q = (s, r = document) => r.querySelector(s);

  /* referral code from an invite link, passed along when the person registers */
  try { const r = new URLSearchParams(location.search).get('ref'); if (r) localStorage.setItem('buzzerRef', r); } catch (_) {}
  const _fetch = window.fetch.bind(window);
  window.fetch = (u, o) => {
    try { if (typeof u === 'string' && u.indexOf('/api/auth/register') > -1 && o && typeof o.body === 'string') { const ref = localStorage.getItem('buzzerRef'); if (ref) { const b = JSON.parse(o.body); b.ref = ref; o = { ...o, body: JSON.stringify(b) }; } } } catch (_) {}
    return _fetch(u, o);
  };

  /* data saver: lazy images, no autoplay, videos load only when tapped */
  const saverKey = 'buzzerSaver';
  const saverAuto = () => !!(navigator.connection && (navigator.connection.saveData || /(^|-)2g$/.test(navigator.connection.effectiveType || '')));
  window.buzzerSaver = {
    on() { const v = localStorage.getItem(saverKey); return v === null ? saverAuto() : v === '1'; },
    toggle() { const n = !this.on(); localStorage.setItem(saverKey, n ? '1' : '0'); apply(); return n; }
  };
  function apply() {
    const on = window.buzzerSaver.on(); document.documentElement.classList.toggle('saver', on);
    if (!on) return;
    document.querySelectorAll('img:not([data-sv])').forEach(i => { i.dataset.sv = 1; i.loading = 'lazy'; i.decoding = 'async'; });
    document.querySelectorAll('video:not([data-sv])').forEach(v => { v.dataset.sv = 1; v.preload = 'none'; v.autoplay = false; v.removeAttribute('autoplay'); });
  }

  /* ----- daily check-in card on Home ----- */
  async function ensureCheckin() {
    const anchor = $q('.home-quick'); if (!anchor || !tok() || $q('#checkinCard')) return;
    const card = document.createElement('div'); card.id = 'checkinCard'; card.className = 'checkin'; card.hidden = true; anchor.parentNode.insertBefore(card, anchor);
    try {
      let s = await api('/api/engage/status');
      const draw = () => {
        card.hidden = false;
        card.innerHTML = s.checkedInToday ? `<span>✅ Checked in today · <b>🔥 ${s.streak}-day streak</b></span><small>Come back tomorrow</small>` : `<span><b>Daily check-in</b> · 🔥 ${s.streak ? s.streak + '-day streak' : 'start a streak'}</span><button id="ciGo">Check in +${s.nextReward}</button>`;
        $q('#ciGo', card)?.addEventListener('click', async e => {
          e.currentTarget.disabled = true;
          try { const r = await api('/api/engage/checkin', 'POST', {}); notify(`+${r.reward} karma! 🔥 ${r.streak}-day streak`); s = await api('/api/engage/status'); } catch (er) { notify(er.message); s.checkedInToday = true; }
          draw();
        });
      };
      draw();
    } catch (_) { card.remove(); }
  }

  /* ----- invite & earn ----- */
  window.openInvite = async function () {
    if (!tok()) { closeSheets(); return authOpen('login'); }
    try {
      const s = await api('/api/engage/status'), link = location.origin + '/?ref=' + s.code;
      const l = sheet(`<h3 class="sh-title">Invite friends, earn karma</h3><div class="bz-form"><p class="muted" style="margin:0">You get <b>+10 karma</b> and your friend gets <b>+5</b> when they join with your link (up to ${s.referralCap} friends). You have invited <b>${s.referrals}</b>.</p><label>Your link<input id="invLink" readonly value="${E(link)}"></label><button class="go" id="invShare">Share link</button><button class="more-alert" id="invCopy" style="width:100%;margin:0"><span>Copy link</span></button></div>`);
      l.querySelector('#invLink').onclick = e => e.target.select();
      l.querySelector('#invCopy').onclick = () => navigator.clipboard?.writeText(link).then(() => notify('Link copied'));
      l.querySelector('#invShare').onclick = () => navigator.share ? navigator.share({ title: 'Join me on Buzzer', text: 'Join me on Buzzer and get free karma!', url: link }).catch(() => {}) : navigator.clipboard?.writeText(link).then(() => notify('Link copied'));
    } catch (e) { notify(e.message); }
  };

  /* ----- prediction leagues ----- */
  window.openLeagues = async function () {
    if (!tok()) { closeSheets(); return authOpen('login'); }
    try {
      const { leagues } = await api('/api/leagues');
      const l = sheet(`<h3 class="sh-title">Prediction leagues</h3><div class="bz-form">
        ${leagues.length ? leagues.map(x => `<button class="more-alert lg-open" data-id="${x._id}" style="width:100%;margin:0"><span><b>${E(x.name)}</b><br><small class="muted">${x.members} member${x.members === 1 ? '' : 's'} · code ${E(x.code)}</small></span><span>›</span></button>`).join('') : '<p class="muted" style="margin:0">Create a league and share its code so friends can compete with you.</p>'}
        <label>Create a league<input id="lgName" maxlength="30" placeholder="e.g. Naija Boys FC"></label><button class="go" id="lgCreate">Create league</button>
        <label>Join with a code<input id="lgCode" maxlength="8" placeholder="e.g. 7KQ2XA" style="text-transform:uppercase"></label><button class="go" id="lgJoin" style="background:#2c3230;color:#fff">Join league</button></div>`);
      l.querySelectorAll('.lg-open').forEach(b => b.onclick = () => openLeague(b.dataset.id));
      l.querySelector('#lgCreate').onclick = async () => { try { const d = await api('/api/leagues', 'POST', { name: l.querySelector('#lgName').value }); notify('League created. Code: ' + d.league.code); openLeague(d.league._id); } catch (e) { notify(e.message); } };
      l.querySelector('#lgJoin').onclick = async () => { try { const d = await api('/api/leagues/join', 'POST', { code: l.querySelector('#lgCode').value }); notify('Joined ' + d.league.name); openLeague(d.league._id); } catch (e) { notify(e.message); } };
    } catch (e) { notify(e.message); }
  };
  async function openLeague(id) {
    try {
      const d = await api('/api/leagues/' + id);
      const l = sheet(`<h3 class="sh-title">${E(d.league.name)}</h3><div class="bz-form"><p class="muted" style="margin:0">Share this code with friends: <b style="letter-spacing:2px;color:#fff">${E(d.league.code)}</b></p>
        ${d.board.map((u, i) => `<div class="rv-item" style="${u.me ? 'background:#0f1a15;border-radius:10px;padding:8px' : ''}"><div class="rv-head"><b style="width:22px">${i + 1}</b>${userAv(u, 'sm')}<b>${E(u.displayName || u.username)}</b><span style="margin-left:auto"><b>${u.points}</b> pts</span></div></div>`).join('')}
        <button class="more-alert" id="lgBack" style="width:100%;margin:6px 0 0"><span>‹ All leagues</span></button><button class="app-report-btn" id="lgLeave">Leave this league</button></div>`);
      l.querySelector('#lgBack').onclick = window.openLeagues;
      l.querySelector('#lgLeave').onclick = async () => { if (!confirm('Leave this league?')) return; try { await api('/api/leagues/' + id + '/leave', 'DELETE'); window.openLeagues(); } catch (e) { notify(e.message); } };
    } catch (e) { notify(e.message); }
  }

  /* ----- match chat with live score ----- */
  async function openChat(id) {
    let timer = null, last = '';
    const paint = async first => {
      try {
        const r = await fetch('/api/sports/matches/' + id + '/chat'), d = await r.json(); if (!r.ok) throw new Error(d.error || 'Chat unavailable');
        const m = d.match, score = m.status === 'finished' ? `${m.homeScore} – ${m.awayScore}` : m.live ? `${m.liveHome ?? 0} – ${m.liveAway ?? 0}` : 'vs';
        const sig = JSON.stringify([score, d.messages.map(x => x._id)]); if (!first && sig === last) return; last = sig;
        const box = $q('#mcMsgs'), stick = !box || box.scrollHeight - box.scrollTop - box.clientHeight < 60;
        $q('#mcHead').innerHTML = `<div class="mc-live-h"><span>${E(m.home)}</span><b class="${m.live ? 'live' : ''}">${score}</b><span>${E(m.away)}</span></div><small class="muted">${m.live ? '● LIVE' + (m.liveMinute ? ' ' + m.liveMinute + "'" : '') : m.status === 'finished' ? 'Full time' : E(m.league || '')}</small>`;
        $q('#mcMsgs').innerHTML = d.messages.length ? d.messages.map(x => `<div class="rv-item"><div class="rv-head">${userAv(x.user, 'sm')}<b>${E(x.user?.displayName || x.user?.username || 'Member')}</b></div><div class="rv-text">${E(x.text)}</div></div>`).join('') : '<p class="muted" style="text-align:center;margin:20px 0">No messages yet. Start the conversation!</p>';
        if (stick || first) $q('#mcMsgs').scrollTop = 99999;
      } catch (e) { if (first) notify(e.message); }
    };
    const l = sheet(`<div id="mcHead" class="mc-head-box"></div><div id="mcMsgs" class="mc-msgs"><p class="muted" style="text-align:center">Loading…</p></div><div class="mc-send"><input id="mcIn" maxlength="200" placeholder="Say something about the match…"><button id="mcGo">Send</button></div>`);
    await paint(true); timer = setInterval(() => { if (!document.body.contains(l)) return clearInterval(timer); paint(false); }, 8000);
    const send = async () => { const i = $q('#mcIn', l), t = i.value.trim(); if (!t) return; if (!tok()) return authOpen('login'); i.value = ''; try { await api('/api/sports/matches/' + id + '/chat', 'POST', { text: t }); last = ''; paint(true); } catch (e) { notify(e.message); i.value = t; } };
    l.querySelector('#mcGo').onclick = send; l.querySelector('#mcIn').onkeydown = e => { if (e.key === 'Enter') send(); };
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-chat]'); if (b) openChat(b.dataset.chat); });

  /* ----- polls ----- */
  const votes = () => { try { return JSON.parse(localStorage.getItem('buzzerPollVotes') || '{}'); } catch (_) { return {}; } };
  window.pollHtml = p => {
    if (!p || !p.poll || !p.poll.options || !p.poll.options.length) return '';
    const mine = votes()[p._id], total = p.poll.options.reduce((s, o) => s + (o.votes || 0), 0), ended = p.poll.endsAt && new Date(p.poll.endsAt) < new Date(), show = mine != null || ended;
    return `<div class="poll" data-poll="${p._id}">${p.poll.options.map((o, i) => { const pc = total ? Math.round((o.votes || 0) / total * 100) : 0; return show ? `<div class="poll-row ${mine === i ? 'mine' : ''}"><i style="width:${pc}%"></i><span>${E(o.text)}${mine === i ? ' ✓' : ''}</span><b>${pc}%</b></div>` : `<button type="button" class="poll-opt" data-opt="${i}">${E(o.text)}</button>`; }).join('')}<small class="muted">${total} vote${total === 1 ? '' : 's'} · ${ended ? 'Poll ended' : p.poll.endsAt ? 'ends ' + new Date(p.poll.endsAt).toLocaleDateString() : ''}</small></div>`;
  };
  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('.poll-opt'); if (!b) return; e.stopPropagation();
    if (!tok()) return authOpen('login');
    const host = b.closest('.poll'), id = host.dataset.poll;
    try { const d = await api('/api/posts/' + id + '/vote', 'POST', { option: +b.dataset.opt }); const v = votes(); v[id] = d.mine; localStorage.setItem('buzzerPollVotes', JSON.stringify(v)); host.outerHTML = window.pollHtml({ _id: id, poll: d.poll }); }
    catch (er) { notify(er.message); }
  }, true);
  function ensurePollComposer() {
    const t = $q('#cText'); if (!t || $q('#pollToggle')) return;
    const wrap = document.createElement('div'); wrap.innerHTML = `<button type="button" id="pollToggle" class="poll-add">📊 Add a poll</button><div id="pollBox" hidden>${[1, 2, 3, 4].map(i => `<input class="poll-in" maxlength="60" placeholder="Option ${i}${i > 2 ? ' (optional)' : ''}">`).join('')}<select id="pollHours"><option value="24">Ends in 1 day</option><option value="72">Ends in 3 days</option><option value="168">Ends in 7 days</option></select></div>`;
    t.parentNode.insertBefore(wrap, t.nextSibling);
    $q('#pollToggle').onclick = () => { const box = $q('#pollBox'); box.hidden = !box.hidden; $q('#pollToggle').textContent = box.hidden ? '📊 Add a poll' : '✖ Remove poll'; };
    window.__getPoll = () => { const box = $q('#pollBox'); if (!box || box.hidden) return undefined; const options = [...box.querySelectorAll('.poll-in')].map(i => i.value.trim()).filter(Boolean); return options.length >= 2 ? { options, hours: +$q('#pollHours').value } : undefined; };
  }

  /* ----- trending hashtags on Explore ----- */
  async function ensureTrending() {
    const anchor = $q('.ex-sec, .chip-row, .search-pill'); if (!anchor || $q('#trendBox') || !$q('#main .explore-page, #main .ex-sec, #main .search-pill')) return;
    const box = document.createElement('div'); box.id = 'trendBox'; box.className = 'trend'; box.hidden = true; anchor.parentNode.insertBefore(box, anchor.nextSibling);
    try { const d = await (await fetch('/api/explore/trending-tags')).json(); if (!d.tags || !d.tags.length) return box.remove(); box.hidden = false; box.innerHTML = `<b>🔥 Trending</b><div class="trend-chips">${d.tags.map(t => `<span class="hl hl-tag" data-tag="${E(t.tag)}">${E(t.tag)} <small>${t.posts}</small></span>`).join('')}</div>`; } catch (_) { box.remove(); }
  }

  const mo = new MutationObserver(() => { clearTimeout(mo.t); mo.t = setTimeout(() => { ensureCheckin(); ensurePollComposer(); ensureTrending(); apply(); }, 120); });
  function start() { mo.observe(document.body, { childList: true, subtree: true }); apply(); ensureCheckin(); ensureTrending(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
