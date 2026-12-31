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
  async function detach() {
    try { if (!supported()) return; const reg = await navigator.serviceWorker.ready, s = await reg.pushManager.getSubscription(); if (s) { await fetch('/api/push/unsubscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: s.endpoint }) }).catch(() => {}); await s.unsubscribe().catch(() => {}); } localStorage.setItem(KEY, '[]'); } catch (_) { }
  }
  window.buzzerPush = {
    supported, topics, detach,
    async enableActivity() { const cur = topics(); return setTopics(cur.includes('activity') ? cur : [...cur, 'activity']); },
    has: t => topics().includes(t) && supported() && Notification.permission === 'granted',
    async toggle(t) { const cur = topics(), next = cur.includes(t) ? cur.filter(x => x !== t) : [...cur, t]; await setTopics(next); return next.includes(t); }
  };

  /* ---------- More menu ---------- */
  const E = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const go = [['apps', 'smartphone', 'Mod Apps'], ['movies', 'film', 'Movies'], ['learn', 'book-open', 'Learn'], ['labs', 'flask-conical', 'Labs'], ['games', 'gamepad-2', 'Games'], ['sports', 'trophy', 'Sports'], ['music', 'music', 'Music'], ['communities', 'users', 'Communities']];
  const links = [['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/about', 'About'], ['/dmca', 'DMCA'], ['/contact', 'Contact']];
  const LANGS = [['en', 'English'], ['pcm', 'Naijá Pidgin']];
  function openMore() {
    const alerts = (localStorage.getItem('buzzerToken') ? ['activity'] : []).map(t => `<button class="more-alert" data-t="${t}"><span>${t === 'activity' ? 'Notifications on this phone' : t === 'apps' ? 'New mod apps' : 'Match alerts (kickoff & results)'}</span><i class="more-sw ${window.buzzerPush.has(t) ? 'on' : ''}"></i></button>`).join('');
    const saver = `<button class="more-alert" id="saverRow"><span>Data saver (smaller, lazy media)</span><i class="more-sw ${window.buzzerSaver.on() ? 'on' : ''}"></i></button>`;
    const lang = localStorage.getItem('buzzerLang') || 'en';
    sheet(`<h3 class="sh-title">More</h3><div class="more-grid">${go.map(([v, i, n]) => `<button class="more-item" data-go="${v}"><i data-lucide="${i}"></i><span>${n}</span></button>`).join('')}<button class="more-item" data-act="reels"><i data-lucide="clapperboard"></i><span>Reels</span></button><button class="more-item" data-act="leagues"><i data-lucide="swords"></i><span>Leagues</span></button><button class="more-item" data-act="invite"><i data-lucide="gift"></i><span>Invite &amp; earn</span></button><button class="more-item" data-go="tasks"><i data-lucide="list-checks"></i><span>Tasks</span></button></div><div class="more-sec">Alerts &amp; data</div>${alerts}${saver}<div class="more-sec">Language</div><div class="more-langs">${LANGS.map(([c, n]) => `<button class="more-lang ${c === lang ? 'on' : ''}" data-lang="${c}">${n}</button>`).join('')}</div><div class="more-links">${links.map(([h, n]) => `<a href="${h}">${n}</a>`).join('')}</div>`);
    document.querySelectorAll('.more-item[data-go]').forEach(b => b.onclick = () => { closeSheets(); render(b.dataset.go); });
    document.querySelectorAll('.more-item[data-act]').forEach(b => b.onclick = () => { b.dataset.act === 'invite' ? window.openInvite() : b.dataset.act === 'reels' ? (closeSheets(), window.openReels && window.openReels()) : window.openLeagues(); });
    document.querySelectorAll('.more-alert[data-t]').forEach(b => b.onclick = async () => {
      try { const on = await window.buzzerPush.toggle(b.dataset.t); b.querySelector('.more-sw').classList.toggle('on', on); notify(on ? 'Alerts turned on' : 'Alerts turned off'); }
      catch (e) { notify(e.message); }
    });
    if (localStorage.getItem('buzzerToken')) api('/api/engage/status').then(s => {
      const row = document.createElement('button'); row.className = 'more-alert'; row.innerHTML = `<span>Weekly email digest</span><i class="more-sw ${s.digest ? 'on' : ''}"></i>`;
      document.getElementById('saverRow').after(row);
      row.onclick = async () => { try { const d = await api('/api/engage/digest', 'POST', { on: !row.querySelector('.more-sw').classList.contains('on') }); row.querySelector('.more-sw').classList.toggle('on', d.digest); notify(d.digest ? 'Weekly digest on' : 'Weekly digest off'); } catch (e) { notify(e.message); } };
    }).catch(() => {});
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
  if (typeof window.bzFetchHook === 'function') {
    window.bzFetchHook({
      before: (u, o) => {
        if (typeof u === 'string' && u.indexOf('/api/auth/register') > -1 && o && typeof o.body === 'string') {
          const ref = localStorage.getItem('buzzerRef');
          if (ref) { const b = JSON.parse(o.body); b.ref = ref; return { opts: { ...o, body: JSON.stringify(b) } }; }
        }
      }
    });
  }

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
    const card = document.createElement('div'); card.id = 'checkinCard'; card.className = 'checkin'; card.hidden = true; const row = anchor.closest('.home-row') || anchor; row.parentNode.insertBefore(card, row);
    try {
      let s = await api('/api/engage/status');
      const done = () => { card.classList.add('ci-out'); setTimeout(() => card.remove(), 450); };
      const draw = () => {
        if (s.checkedInToday) return card.remove();            // already claimed today: nothing to show
        card.hidden = false;
        card.innerHTML = `<span class="ci-ico">🔥</span><div class="ci-txt"><b>Daily check-in</b><small>${s.streak ? s.streak + '-day streak · keep it going' : 'Start your streak today'}</small></div><button id="ciGo">Claim${s.nextReward ? ' +' + s.nextReward : ''}</button>`;
        $q('#ciGo', card)?.addEventListener('click', async e => {
          const btn = e.currentTarget; btn.disabled = true;
          try { const r = await api('/api/engage/checkin', 'POST', {}); notify(`+${r.reward} karma! 🔥 ${r.streak}-day streak`); card.innerHTML = `<span class="ci-ico">✅</span><div class="ci-txt"><b>+${r.reward} karma claimed</b><small>🔥 ${r.streak}-day streak</small></div>`; setTimeout(done, 1500); }
          catch (er) { notify(er.message); done(); }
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
      l.querySelector('#lgLeave').onclick = async () => { if (!await bzConfirm('You can join again later.', { title: 'Leave this league?', okText: 'Leave', danger: true })) return; try { await api('/api/leagues/' + id + '/leave', 'DELETE'); window.openLeagues(); } catch (e) { notify(e.message); } };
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
        $q('#mcHead').innerHTML = `<div class="mc-live-h"><span>${E(m.home)}</span><b class="${m.live ? 'live' : ''}">${score}</b><span>${E(m.away)}</span></div>${m.lineups && (m.lineups.home || m.lineups.away) ? `<div class="lineups"><div><b>${E(m.home)} XI</b><pre>${E(m.lineups.home)}</pre></div><div><b>${E(m.away)} XI</b><pre>${E(m.lineups.away)}</pre></div></div>` : ''}<small class="muted">${m.live ? '● LIVE' + (m.liveMinute ? ' ' + m.liveMinute + "'" : '') : m.status === 'finished' ? 'Full time' : E(m.league || '')}</small>`;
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

/* ===== Onboarding (topics, clubs, people to follow) and photo filters ===== */
(function () {
  const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CLUBS = ['Arsenal', 'Chelsea', 'Man United', 'Man City', 'Liverpool', 'Tottenham', 'Barcelona', 'Real Madrid', 'Super Eagles', 'Other'];
  window.openOnboarding = async function () {
    const done = async (topics, clubs) => { localStorage.setItem('buzzerOnb', '1'); try { await api('/api/engage/interests', 'POST', { topics, clubs }); } catch (_) {} closeSheets(); };
    const pickSet = new Set(), clubSet = new Set();
    const l = sheet(`<h3 class="sh-title">Welcome! Make Buzzer yours</h3><div class="bz-form"><p class="muted" style="margin:0">What are you into? Pick a few.</p><div class="ob-chips" id="obTopics">${['Football', 'Tech & AI', 'Music', 'Comedy', 'Education', 'Business', 'Gaming', 'Fashion', 'Mod Apps', 'News'].map(t => `<button type="button" class="ob-chip" data-v="${E(t)}">${E(t)}</button>`).join('')}</div><p class="muted" style="margin:6px 0 0">Favourite teams?</p><div class="ob-chips" id="obClubs">${CLUBS.map(t => `<button type="button" class="ob-chip" data-v="${E(t)}">${E(t)}</button>`).join('')}</div><button class="go" id="obNext">Next</button><button class="app-report-btn" id="obSkip">Skip for now</button></div>`);
    const toggle = (box, set) => box.querySelectorAll('.ob-chip').forEach(b => b.onclick = () => { set.has(b.dataset.v) ? set.delete(b.dataset.v) : set.add(b.dataset.v); b.classList.toggle('on', set.has(b.dataset.v)); });
    toggle(l.querySelector('#obTopics'), pickSet); toggle(l.querySelector('#obClubs'), clubSet);
    l.querySelector('#obSkip').onclick = () => done([], []);
    l.querySelector('#obNext').onclick = async () => {
      const topics = [...pickSet], clubs = [...clubSet];
      try { await api('/api/engage/interests', 'POST', { topics, clubs }); localStorage.setItem('buzzerOnb', '1'); } catch (_) {}
      let users = []; try { users = (await api('/api/engage/suggestions')).users; } catch (_) {}
      if (!users.length) return closeSheets();
      const l2 = sheet(`<h3 class="sh-title">People to follow</h3><div class="bz-form"><p class="muted" style="margin:0">Follow a few accounts to fill your feed.</p>${users.map(u => `<div class="rv-item"><div class="rv-head">${userAv(u, 'sm')}<span><b>${E(u.displayName || u.username)}</b><br><small class="muted">@${E(u.username)}</small></span><button class="ob-follow" data-u="${E(u.username)}" style="margin-left:auto">Follow</button></div></div>`).join('')}<button class="go" id="obDone">Done</button></div>`);
      l2.querySelectorAll('.ob-follow').forEach(b => b.onclick = async () => { try { await api('/api/profile/' + encodeURIComponent(b.dataset.u) + '/follow', 'POST', {}); b.textContent = 'Following'; b.disabled = true; b.classList.add('on'); } catch (e) { notify(e.message); } });
      l2.querySelector('#obDone').onclick = () => { closeSheets(); render('home'); };
    };
  };
  // run once for accounts that have not done it (checked on Home, together with the daily check-in)
  let asked = false;
  new MutationObserver(() => {
    if (asked || !localStorage.getItem('buzzerToken') || localStorage.getItem('buzzerOnb') || !document.querySelector('.home-quick')) return;
    asked = true;
    api('/api/engage/status').then(s => { if (s.onboarded) localStorage.setItem('buzzerOnb', '1'); else setTimeout(window.openOnboarding, 1200); }).catch(() => {});
  }).observe(document.body, { childList: true, subtree: true });

  /* ----- photo filters in the post composer ----- */
  const FILTERS = { none: '', warm: 'sepia(.25) saturate(1.3) hue-rotate(-10deg) brightness(1.05)', cool: 'saturate(1.1) hue-rotate(15deg) brightness(1.03) contrast(1.05)', bw: 'grayscale(1) contrast(1.1)', vivid: 'saturate(1.6) contrast(1.1)', fade: 'contrast(.85) brightness(1.1) saturate(.8)', sepia: 'sepia(.8)' };
  const canFilter = 'filter' in CanvasRenderingContext2D.prototype;
  async function process(file, filter, maxSide) {
    const bmp = await createImageBitmap(file), k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const x = c.getContext('2d'); if (filter && canFilter) x.filter = filter; x.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  }
  function wireFilters() {
    const pick = document.getElementById('cPick'); if (!pick || pick.dataset.flt) return; pick.dataset.flt = 1;
    const add = document.getElementById('cAdd');
    if (add && canFilter) { const s = document.createElement('select'); s.id = 'imgFilter'; s.className = 'flt-sel'; s.setAttribute('aria-label', 'Photo filter'); s.innerHTML = Object.keys(FILTERS).map(k => `<option value="${k}">${k === 'none' ? '🎨 No filter' : '🎨 ' + k[0].toUpperCase() + k.slice(1)}</option>`).join('').replace('Bw', 'B&amp;W'); add.parentNode.insertBefore(s, add.nextSibling); }
    pick.addEventListener('change', async e => {
      if (e.__done) return;
      const files = [...pick.files], imgs = files.some(f => /^image\/(jpeg|png|webp)$/.test(f.type)); if (!imgs) return;
      const f = FILTERS[(document.getElementById('imgFilter') || {}).value] || '', side = window.buzzerSaver && window.buzzerSaver.on() ? 1280 : 1920;
      e.stopImmediatePropagation();
      try {
        const out = await Promise.all(files.map(x => /^image\/(jpeg|png|webp)$/.test(x.type) ? process(x, f, side).catch(() => x) : x));
        const dt = new DataTransfer(); out.forEach(x => dt.items.add(x)); pick.files = dt.files;
      } catch (_) {}
      const ev = new Event('change', { bubbles: true }); ev.__done = true; pick.dispatchEvent(ev);
    }, true);
  }
  new MutationObserver(() => { clearTimeout(wireFilters.t); wireFilters.t = setTimeout(wireFilters, 150); }).observe(document.body, { childList: true, subtree: true });
})();

/* ===== Human check (Cloudflare Turnstile), anonymous page counter, Android in-app mode ===== */
(function () {
  const tok = () => localStorage.getItem('buzzerToken');
  /* --- Android app (Trusted Web Activity): hide Mod Apps so the app can be listed on Google Play --- */
  const inApp = /[?&]source=twa\b/.test(location.search) || (document.referrer || '').startsWith('android-app://') || localStorage.getItem('buzzerApp') === '1';
  if (inApp) {
    localStorage.setItem('buzzerApp', '1'); document.documentElement.classList.add('in-app');
    if (/^\/apps(\/|$)/.test(location.pathname)) location.replace('/');
    const r0 = window.render; if (typeof r0 === 'function') window.render = (v, ...a) => /^(apps|appDetail)$/.test(v) ? r0('home') : r0(v, ...a);
    const strip = () => document.querySelectorAll('button,a,.chip,.nav-item,.more-item').forEach(e => { if (/^\s*(Mod Apps|Modded Apps|Mod Apps & Games)\s*$/i.test(e.textContent)) e.remove(); });
    new MutationObserver(() => { clearTimeout(strip.t); strip.t = setTimeout(strip, 100); }).observe(document.documentElement, { childList: true, subtree: true });
  }
  /* --- anonymous page-view counter (no cookies) --- */
  if (navigator.doNotTrack !== '1') {
    let last = '', lastT = 0;
    const hit = () => { const p = location.pathname; if (p === last && Date.now() - lastT < 1500) return; last = p; lastT = Date.now(); try { navigator.sendBeacon('/api/site/hit', new Blob([JSON.stringify({ path: p })], { type: 'application/json' })); } catch (_) {} };
    ['pushState', 'replaceState'].forEach(k => { const o = history[k]; history[k] = function () { const r = o.apply(this, arguments); setTimeout(hit, 50); return r; }; });
    addEventListener('popstate', hit); hit();
  }
  /* --- Turnstile --- */
  let key = null, wid = null, loading = false;
  fetch('/api/site/config').then(r => r.json()).then(d => { key = d.turnstile; }).catch(() => {});
  function load(cb) {
    if (window.turnstile) return cb(); if (loading) return setTimeout(() => load(cb), 200); loading = true;
    const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; s.onload = cb; document.head.append(s);
  }
  function ensureWidget() {
    if (!key) return; const form = document.getElementById('authForm'); if (!form || form.querySelector('.cf-wrap')) return;
    if (!form.querySelector('input[name=username]') && form.querySelector('input[name=password]')) return;   // sign-in form: no check
    const box = document.createElement('div'); box.className = 'cf-wrap'; box.style.cssText = 'margin:10px 0;min-height:65px'; const btn = form.querySelector('button[type=submit],button:not([type])'); btn ? btn.parentNode.insertBefore(box, btn) : form.append(box);
    load(() => { window.__cfToken = ''; wid = window.turnstile.render(box, { sitekey: key, theme: 'dark', callback: t => { window.__cfToken = t; }, 'expired-callback': () => { window.__cfToken = ''; } }); });
  }
  if (typeof window.bzFetchHook === 'function') {
    window.bzFetchHook({
      before: (u, o) => {
        const isGate = typeof u === 'string' && /\/api\/auth\/(register|forgot)/.test(u);
        if (isGate && o && typeof o.body === 'string' && key) {
          const b = JSON.parse(o.body); b.cfToken = window.__cfToken || '';
          return { opts: { ...o, body: JSON.stringify(b) } };
        }
      },
      after: (u, _o, r) => {
        const isGate = typeof u === 'string' && /\/api\/auth\/(register|forgot)/.test(u);
        if (isGate && !r.ok && window.turnstile && wid != null) {
          try { window.turnstile.reset(wid); window.__cfToken = ''; } catch (_) {}
        }
      }
    });
  }
  new MutationObserver(() => { clearTimeout(ensureWidget.t); ensureWidget.t = setTimeout(ensureWidget, 150); }).observe(document.body, { childList: true, subtree: true });
})();

/* ===== Buttons show a spinner while their request runs (stops double taps) ===== */
(function () {
  let lastBtn = null, lastT = 0;
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button'); if (b) { lastBtn = b; lastT = Date.now(); } }, true);
  const a0 = window.api; if (typeof a0 !== 'function') return;
  window.api = async function (path, method, ...rest) {
    const m = String(method || 'GET').toUpperCase(); let b = null;
    if (m !== 'GET' && lastBtn && Date.now() - lastT < 900 && !lastBtn.disabled && document.body.contains(lastBtn)) { b = lastBtn; b.classList.add('is-busy'); b.disabled = true; }
    try { return await a0.call(this, path, method, ...rest); }
    catch (err) {
      if (m === 'POST' && !navigator.onLine && window.bzOutbox && /^\/api\/posts(?:\/[a-f0-9]{24}\/comments)?$/i.test(String(path))) {
        const queued = await window.bzOutbox.enqueue(String(path), m, rest[0]);
        if (queued) return { ok: true, queued: true };
      }
      throw err;
    }
    finally { if (b) { b.classList.remove('is-busy'); b.disabled = false; } }
  };

  /* ---------- phone notifications: ask once after sign-in, and keep this device linked to the signed-in account ---------- */
  setTimeout(async () => {
    try {
      if (!localStorage.getItem('buzzerToken') || !supported()) return;
      const k = await (await fetch('/api/push/key')).json(); if (!k.key) return;
      if (Notification.permission === 'granted' && topics().includes('activity')) { if (!sessionStorage.getItem('pushSynced')) { sessionStorage.setItem('pushSynced', '1'); window.buzzerPush.enableActivity().catch(() => {}); } return; }
      if (Notification.permission !== 'default' || localStorage.getItem('buzzerPushAsked')) return;
      localStorage.setItem('buzzerPushAsked', '1');
      sheet(`<h3 class="sh-title">Get notifications on your phone</h3><p class="muted pad2">Know right away when someone likes, comments, follows you or mentions you, even when Buzzer is closed.</p><button class="save-avatar" id="pnOn">Turn on notifications</button><button class="outline-btn wide" id="pnNo" style="margin-top:8px">Not now</button>`);
      document.getElementById('pnNo').onclick = () => closeSheets();
      document.getElementById('pnOn').onclick = async () => { try { await window.buzzerPush.enableActivity(); closeSheets(); notify('Notifications are on'); } catch (e) { closeSheets(); notify(e.message); } };
    } catch (_) { }
  }, 12000);
})();
