/* Buzzer screens + SPA routing (loaded after app.js; wraps its globals). */
const MIN_KARMA_TO_COMMENT = 0, POINT_USD = 0.0817;
const $ = s => document.querySelector(s);
const ico = (n, c = '') => `<i data-lucide="${n}" class="${c}"></i>`;
const ago = d => { const s = (Date.now() - new Date(d)) / 1000, u = (n, w) => n + ' ' + w + (n === 1 ? '' : 's') + ' ago'; if (s < 3600) return Math.max(1, Math.floor(s / 60)) + ' min ago'; if (s < 86400) return u(Math.floor(s / 3600), 'hour'); if (s < 2592000) return u(Math.floor(s / 86400), 'day'); if (s < 31536000) return u(Math.floor(s / 2592000), 'month'); return u(Math.floor(s / 31536000), 'year'); };
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : String(n);
const userAv = (u, c = '') => u?.avatarUrl ? `<img class="av ${c}" src="${esc(u.avatarUrl)}" alt="">` : `<div class="av ${c}">${esc((u?.displayName || u?.username || 'B')[0].toUpperCase())}</div>`;
const rich = t => esc(t).split(/(https?:\/\/[^\s<]+)/g).map((p, i) => i % 2 ? `<a class="hl" href="${p}" target="_blank" rel="noopener noreferrer">${p}</a>` : p.replace(/(^|[^\w@])@([A-Za-z0-9_]{4,24})\b/g, '$1<span class="hl hl-mention" data-mention="$2">@$2</span>').replace(/(^|\s)(#\w+)/g, '$1<span class="hl hl-tag" data-tag="$2">$2</span>')).join('');
const vb = u => u?.isVerified ? ico('badge-check', 'vbadge') : '';
const myName = () => localStorage.getItem('buzzerUsername') || '';
const back = () => history.length > 1 ? history.back() : render('home');
let meUser = null, meStats = { followers: 0, following: 0 };
async function loadMe() { if (!token()) return null; try { const r = await fetch('/api/profile/me', { headers: headers(false) }); if (!r.ok) return null; const d = await r.json(); meUser = d.user; meStats = d.stats; return d; } catch { return null; } }
async function postsOf(username) { try { const d = await api('/api/posts?limit=50&author=' + encodeURIComponent(username)); return (d.posts || []).filter(p => p.author?.username === username); } catch { return []; } }

/* ---------- sheets ---------- */
function closeSheets() { document.querySelectorAll('.bz-layer').forEach(e => e.remove()); }
function sheet(html, cls = '') {
  closeSheets(); const l = document.createElement('div'); l.className = 'bz-layer';
  l.innerHTML = `<div class="bz-back"></div><div class="bz-sheet ${cls}"><div class="sheet-handle"></div>${html}</div>`;
  document.body.append(l); l.querySelector('.bz-back').onclick = closeSheets; refreshIcons();
  const A = window.__anchor; window.__anchor = null;
  if (A && innerWidth > 900 && Date.now() - A.t < 2500 && !cls) {            // desktop: open next to the button that was clicked
    const sh = l.querySelector('.bz-sheet'); l.classList.add('has-pop'); sh.classList.add('pop');
    const w = 280, left = Math.max(8, Math.min(A.r.right - w, innerWidth - w - 8)), h = sh.offsetHeight || 320;
    sh.style.left = left + 'px'; sh.style.width = w + 'px';
    if (A.r.bottom + 6 + h > innerHeight && A.r.top - 6 - h > 0) { sh.style.top = 'auto'; sh.style.bottom = (innerHeight - A.r.top + 6) + 'px'; } else { sh.style.top = Math.max(8, Math.min(A.r.bottom + 6, innerHeight - h - 8)) + 'px'; sh.style.bottom = 'auto'; }
  }
  if (window.__plain) { l.classList.add('plain'); window.__plain = false; }
  if (l.matches('.plain,.has-pop')) ['wheel', 'touchmove'].forEach(ev => l.addEventListener(ev, e => { const s = e.target.closest('.bz-sheet'); if (!s || s.scrollHeight <= s.clientHeight) e.preventDefault(); }, { passive: false }));   // page stays still behind a menu
  requestAnimationFrame(() => l.classList.add('open')); return l;
}
const item = (id, icon, label, red) => `<button class="sh-item${red ? ' red' : ''}" id="${id}">${ico(icon)}<span>${label}</span></button>`;
function shareProfile(u = myName()) { const url = location.origin + '/u/' + u; navigator.share ? navigator.share({ title: 'Buzzer profile', url }).catch(() => {}) : navigator.clipboard?.writeText(url).then(() => notify('Profile link copied')); }
function ownMenu() {
  sheet(`<div class="sh-pair"><button id="mShare" class="sh-tile">${ico('share')}<small>Share Profile</small></button><button id="mRefer" class="sh-tile gold">${ico('hand-coins')}<small>Refer a Friend</small></button></div><div class="sh-group">${item('mSet', 'settings', 'Settings')}</div><div class="sh-group">${item('mOut', 'log-out', 'Log Out', 1)}</div>`);
  $('#mShare').onclick = () => { closeSheets(); shareProfile(); };
  $('#mRefer').onclick = () => { closeSheets(); render('invite'); };
  $('#mSet').onclick = () => render('settings');
  $('#mOut').onclick = () => { ['buzzerToken', 'buzzerUsername', 'buzzerId', 'buzzerName'].forEach(k => localStorage.removeItem(k)); meUser = null; notify('Signed out'); render('home'); };
}

/* ---------- verification badges (purchase sheet) ---------- */
const PLANS = [
  { n: 'Creator Badge', c: 'green', tag: 'Grow your audience and earn through your content.', price: '₦7780.00/month', secs: [['Verified Creator Profile', ['Official Creator Badge', 'Increased profile credibility', 'Higher posting limits', 'Extended reels of up to three minutes']], ['Creator Earnings', ['Access to the Buzzer referral program', 'Earn rewards based on eligible content views', 'Create and monetize blog content', 'Access selected creator campaigns']]] },
  { n: 'Athlete Badge', c: 'blue', tag: 'Unlock opportunities and build your sports career.', price: '₦14500.00/month', secs: [['Verified Athlete Identity', ['Authentic Athlete Badge', 'Buzzer-approved profile', 'Digital Professional Sports CV', 'Credibility with scouts, clubs, and fans']], ['Opportunities', ['Apply for tryouts, showcases and tournaments', 'Access sports jobs, education and development programs', 'Receive priority access to selected Buzzer opportunities']]] }
];
function openPurchase(start = 0) {
  const planHtml = p => `<section class="plan ${p.c}"><h3>${p.n}</h3><p>${p.tag}</p><div class="price">From ${p.price}</div>${p.secs.map(([h, xs]) => `<h4>${h}</h4>${xs.map(x => `<div class="perk">${ico('check')}<span>${x}</span></div>`).join('')}`).join('')}</section>`;
  sheet(`<div class="wordmark">Buzzer</div><div class="pur-av">${userAv(meUser || { username: myName() }, 'lg')}</div><b class="pur-name">${esc(meUser?.displayName || localStorage.getItem('buzzerName') || myName())} ${ico('badge-check', 'vbadge')}</b><div class="plans" id="plans">${PLANS.map(planHtml).join('')}</div><div class="dots" id="dots">${PLANS.map(() => '<i></i>').join('')}</div><button class="purchase" id="purBtn">${ico('badge-check')}Purchase</button>`, 'tall');
  const pl = $('#plans'), dots = [...document.querySelectorAll('#dots i')], btn = $('#purBtn');
  const sync = () => { const i = Math.round(pl.scrollLeft / pl.clientWidth); dots.forEach((d, k) => d.classList.toggle('on', k === i)); btn.className = 'purchase ' + PLANS[i].c; };
  pl.onscroll = sync; pl.scrollLeft = start * pl.clientWidth; sync();
  btn.onclick = async () => { if (!token()) return authOpen('login'); const plan = PLANS[Math.round(pl.scrollLeft / pl.clientWidth)].c === 'green' ? 'creator' : 'athlete'; btn.disabled = true; try { const d = await api('/api/payments/checkout', 'POST', { plan }); location.href = d.url; } catch (e) { btn.disabled = false; if (/not configured/i.test(e.message)) { try { await api('/api/safety/verification-request', 'POST', { plan }); closeSheets(); notify('Payments are not live yet. Your request was sent for review.'); } catch (x) { notify(x.message); } } else notify(e.message); } };
}

/* ---------- feed card ---------- */
const cardBody = (p, pills, v2) => {
  const a = p.author || {}, mine = myName(), liked = (p.likes || []).includes(localStorage.getItem('buzzerId'));
  const many = p.media?.length > 1 && p.mediaType !== 'video';
  const media = p.media?.length ? `<div class="media-wrap"><div class="post-media-grid${many ? ' carousel' : ''}" data-open="${p._id}">${p.media.map(s => p.mediaType === 'video' ? `<video src="${esc(s)}" controls preload="metadata"></video>` : `<img src="${esc(s)}" alt="" loading="lazy">`).join('')}</div>${many ? `<span class="mc-count">1/${p.media.length}</span>` : ''}</div>` : '';
  const row = pills ? `<div class="pill-row"><button class="pill like-post ${liked ? 'liked' : ''}" data-id="${p._id}">${ico('zap')}<span>${p.likes?.length || 0}</span></button><button class="pill cmt-btn" data-id="${p._id}">${ico('message-circle')}${p.commentsCount ? `<span>${p.commentsCount}</span>` : ''}</button><span class="grow"></span>${a.username === mine ? '' : `<button class="pill repost" data-id="${p._id}">${ico('repeat-2')}<span>${p.repostsCount || ''}</span></button>`}<button class="pill share-post" data-id="${p._id}">${ico('send')}</button></div>` : '';
  const txt = String(p.text || ''), tagList = [...new Set((txt.match(/(^|\s)#\w+/g) || []).map(t => t.trim()))].slice(0, 8), onlyTags = !!txt && !txt.replace(/(^|\s)#\w+/g, '').trim();
  const desc = txt ? `<p class="post-text${onlyTags ? ' only-tags' : ''}" data-open="${p._id}">${v2 && p.media?.length ? `<b class="cap-u">${esc(a.username || 'member')}</b> ` : ''}${rich(txt)}</p>` : '';
  const tags = tagList.length ? `<div class="post-tags">${tagList.map(t => `<span class="hl hl-tag" data-tag="${esc(t)}">${esc(t)}</span>`).join('')}</div>` : '';
  const thread = p.threadCount ? `<button class="thread-pill" data-open="${p._id}">${ico('messages-square')}Thread · ${p.threadCount + 1} posts</button>` : '';
  const head = `<div class="post-head"><div class="ph-av" data-user="${esc(a.username || '')}">${userAv(a)}</div><div class="ph-name"><b data-user="${esc(a.username || '')}">${esc(a.username || 'member')}${vb(a)}${a.username && a.username !== mine ? ` <button class="follow-link" data-follow="${esc(a.username)}">· Follow</button>` : ''}</b><small>${p.pinned ? `<span class="pin-ic" aria-label="Pinned">${ico('pin')}</span>` : ''}${ago(p.createdAt)}${p.editedAt ? ' · edited' : ''}</small></div><button class="more-btn" aria-label="More" data-post="${p._id}" data-author="${esc(a.username || '')}">${ico('ellipsis')}</button></div>`;
  const poll = window.pollHtml ? window.pollHtml(p) : '';
  /* text posts: title + chips + description + the people connected with the post */
  const splitTitle = t => { const lines = t.split(/\n+/).map(x => x.trim()).filter(Boolean); if (lines.length > 1) return [lines[0], lines.slice(1).join('\n')]; const one = lines[0] || ''; if (one.length <= 90) return [one, '']; const m = one.match(/^(.{8,90}?[.!?])\s+([\s\S]+)$/); return m ? [m[1], m[2]] : ['', one]; };
  const textCard = () => {
    const [tt, dd] = splitTitle(txt || ''), days = Math.floor((Date.now() - new Date(p.createdAt)) / 864e5), chips = [`<span class="tx-chip${days < 1 ? ' warm' : ''}">${days < 1 ? 'Today' : days < 2 ? 'Yesterday' : days + 'd ago'}</span>`];
    if (p.threadCount) chips.push(`<span class="tx-chip blue">Thread · ${p.threadCount + 1} posts</span>`); else if (poll) chips.push('<span class="tx-chip blue">Poll</span>');
    if (p.pinned) chips.push(`<span class="tx-chip pin" aria-label="Pinned">${ico('pin')}</span>`); if (p.commentsCount) chips.push(`<span class="tx-chip green">${p.commentsCount} ${p.commentsCount === 1 ? 'reply' : 'replies'}</span>`);
    const ppl = [a, ...(p.participants || [])].slice(0, 4), names = (p.participants || []).map(u => `<b>${esc(u.username)}</b>`).join(', ');
    const stack = ppl.map((u, i) => `<span class="tx-av" data-user="${esc(u.username || '')}" style="z-index:${9 - i}">${userAv(u, 'sm')}</span>`).join('');
    return `<div class="tx-card"><div class="tx-top"><div class="tx-title" ${tt ? `data-open="${p._id}"` : ''}>${tt ? rich(tt) : ''}</div><button class="more-btn" aria-label="More" data-post="${p._id}" data-author="${esc(a.username || '')}">${ico('ellipsis')}</button></div><div class="tx-chips">${chips.slice(0, 4).join('')}</div>${dd ? `<p class="post-text tx-desc" data-open="${p._id}">${rich(dd)}</p>` : (!tt && txt ? desc : '')}${poll}${tags}<div class="tx-with"><span class="tx-stack">${stack}</span><span class="tx-who"><b>${esc(a.username || 'member')}</b>${vb(a)}${names ? ' · with ' + names : ' · no replies yet'}</span></div>${row}</div>`;
  };
  if (v2) return p.media?.length ? `<div class="fp-stage">${head}${media}</div>${desc}${row}${poll}${tags}${thread}` : textCard();
  return head + desc + poll + media + tags + thread + row;
};
const mkCard = v2 => function (p) {
  const cls = 'feed-post dynamic-post' + (v2 ? ' fp2' : '');
  if (p.isRepost) { const o = p.repostOf; if (!o || o.status !== 'published') return ''; return `<article class="${cls}"><div class="repost-by" data-user="${esc(p.author?.username || '')}">${ico('repeat-2')}<span>${esc(p.author?.username || 'member')} reposted</span></div>${cardBody(o, true, v2)}</article>`; }
  return `<article class="${cls}">${cardBody(p, true, v2)}</article>`;
};
feedCard = mkCard(true);                 // feed cards: photo with the author on top (new style)
const feedCardClassic = mkCard(false);   // post page still uses the classic layout
const promo = () => `<div class="promo"><button class="promo-x" aria-label="Close">${ico('x')}</button><h3>STAND OUT AS AN ATHLETE</h3><p>Showcase your profile and get highlighted with special badge for athletes.</p><button class="promo-btn">${ico('person-standing')}AthletePro</button></div>`;
async function toggleFollow(u, btn, paint) {
  if (!token()) return authOpen('login');
  const following = btn.dataset.on === '1';
  if (paint) paint(!following);
  try { const r = await fetch(`/api/profile/${encodeURIComponent(u)}/follow`, { method: following ? 'DELETE' : 'POST', headers: headers(false) }), d = await r.json(); if (!r.ok) throw new Error(d.error); btn.dataset.on = following ? '' : '1'; return !following; }
  catch (e) { notify(e.message); if (paint) paint(following); return following; }
}
wireFeed = function (t) {
  t.querySelectorAll('.like-post').forEach(b => b.onclick = async e => { e.stopPropagation(); if (!token()) return authOpen('login'); const sp = b.querySelector('span'), was = b.classList.contains('liked'), n0 = +sp.textContent || 0; b.classList.toggle('liked', !was); sp.textContent = Math.max(0, n0 + (was ? -1 : 1)); b.classList.add('pop'); setTimeout(() => b.classList.remove('pop'), 250); try { const r = await fetch(`/api/posts/${b.dataset.id}/like`, { method: 'POST', headers: headers(false) }), d = await r.json(); if (!r.ok) throw new Error(d.error); sp.textContent = d.likesCount; b.classList.toggle('liked', d.liked); } catch (x) { b.classList.toggle('liked', was); sp.textContent = n0; notify(x.message); } });
  t.querySelectorAll('.cmt-btn').forEach(b => b.onclick = () => render('post', b.dataset.id));
  t.querySelectorAll('.share-post').forEach(b => b.onclick = () => { const u = location.origin + '/post/' + b.dataset.id; navigator.share ? navigator.share({ url: u }).catch(() => {}) : navigator.clipboard?.writeText(u).then(() => notify('Link copied')); });
  t.querySelectorAll('.repost').forEach(b => b.onclick = async e => { e.stopPropagation(); if (!needLogin()) return; const sp = b.querySelector('span'), was = b.classList.contains('liked'), n0 = +sp.textContent || 0; b.classList.toggle('liked', !was); sp.textContent = Math.max(0, n0 + (was ? -1 : 1)) || ''; notify(was ? 'Repost removed' : 'Reposted to your profile'); try { const d = await api(`/api/posts/${b.dataset.id}/repost`, 'POST'); b.classList.toggle('liked', d.reposted); sp.textContent = d.repostsCount || ''; } catch (x) { b.classList.toggle('liked', was); sp.textContent = n0 || ''; notify(x.message); } });
  t.querySelectorAll('[data-open]').forEach(e => e.onclick = ev => { if (ev.target.tagName !== 'VIDEO' && ev.target.tagName !== 'A') render('post', e.dataset.open); });
  t.querySelectorAll('[data-user]').forEach(e => e.onclick = () => e.dataset.user && render('user', e.dataset.user));
  t.querySelectorAll('[data-follow]').forEach(b => b.onclick = async e => { e.stopPropagation(); const lbl = on => { t.querySelectorAll(`[data-follow="${b.dataset.follow}"]`).forEach(x => x.textContent = on ? '· Following' : '· Follow'); }; await toggleFollow(b.dataset.follow, b, lbl); });
  t.querySelectorAll('.promo-x').forEach(b => b.onclick = () => b.closest('.promo').remove());
  t.querySelectorAll('.promo-btn').forEach(b => b.onclick = () => openPurchase(1));
};
let feedMode = 'all', feedCursor = null, feedObs = null, feedLoading = false;
// One pill: shows the current feed, tap to switch. data-m is the feed a tap switches to.
const feedTabsHtml = () => { const on = feedMode === 'following', label = on ? 'Following' : 'For you'; return `<div class="feed-tabs" id="feedTabs"><button type="button" class="on" data-m="${on ? 'all' : 'following'}" aria-label="${label} feed. Tap to switch to ${on ? 'For you' : 'Following'}">${label}${ico('arrow-left-right')}</button></div>`; };
const feedEmpty = () => feedMode === 'following' ? `<div class="feed-empty">Nothing here yet.<br>Follow people to see their posts in this tab.<br><button class="outline-btn" id="feedGoExplore" style="margin-top:12px">${ico('compass')}Find people to follow</button></div>` : '<div class="feed-empty">No posts yet. Be the first to share.</div>';
async function feedMore(t) {
  if (feedLoading || !feedCursor) return; feedLoading = true; const mine = feedMode;
  try {
    const d = await api(`/api/posts?limit=20&before=${feedCursor}${mine === 'following' ? '&feed=following' : '&rank=1'}`); if (mine !== feedMode || !t.isConnected) return;
    $('#feedMore')?.remove(); const w = document.createElement('div'); w.className = 'feed-page'; w.innerHTML = (d.posts || []).map(p => feedCard(p)).join(''); t.append(w); wireFeed(w); refreshIcons();
    feedCursor = d.nextCursor; if (feedCursor) feedSentinel(t); else t.insertAdjacentHTML('beforeend', '<div class="feed-end">You are all caught up</div>');
  } catch (e) { $('#feedMore') && ($('#feedMore').textContent = 'Could not load more. Tap to retry.', $('#feedMore').onclick = () => { feedLoading = false; feedMore(t); }); }
  finally { feedLoading = false; }
}
function feedSentinel(t) {
  const s = document.createElement('div'); s.id = 'feedMore'; s.className = 'feed-more'; s.textContent = 'Loading more…'; t.append(s);
  feedObs?.disconnect(); if ('IntersectionObserver' in window) { feedObs = new IntersectionObserver(es => { if (es[0].isIntersecting) feedMore(t); }, { rootMargin: '600px' }); feedObs.observe(s); } else s.onclick = () => feedMore(t);
}
views.home = views.home.replace('<div id="dynamicFeed"', '<div class="chip-row home-quick"><button class="chip" data-r="apps"><i data-lucide="smartphone"></i>Mod Apps</button><button class="chip" data-r="learn"><i data-lucide="book-open"></i>Learn</button><button class="chip" data-r="labs"><i data-lucide="flask-conical"></i>Labs</button><button class="chip" data-r="reels"><i data-lucide="clapperboard"></i>Reels</button><button class="chip" data-r="sports"><i data-lucide="trophy"></i>Sports</button></div><div id="feedTabsHost"></div><div id="dynamicFeed"');
loadFeed = async function () {
  const t = $('#dynamicFeed'); if (!t) return;
  if (feedMode === 'following' && !token()) feedMode = 'all';
  // polish.js moves the pill into the chip row, so redraw it wherever it now lives (never a second copy)
  const host = $('#feedTabsHost'), old = $('#feedTabs');
  if (old) old.outerHTML = feedTabsHtml(); else if (host) host.innerHTML = feedTabsHtml();
  const sw = $('#feedTabs button');
  if (sw) sw.onclick = () => { if (sw.dataset.m === 'following' && !token()) return authOpen('login'); feedMode = sw.dataset.m; loadFeed(); };
  refreshIcons();
  feedObs?.disconnect(); feedCursor = null; feedLoading = false; const mode = feedMode;
  try {
    const d = await api(`/api/posts?limit=20${mode === 'following' ? '&feed=following' : '&rank=1'}`); if (mode !== feedMode || !t.isConnected) return;
    const ps = d.posts || []; t.innerHTML = ps.length ? ps.map((p, i) => feedCard(p) + (i === 1 && mode === 'all' ? promo() : '')).join('') : feedEmpty();
    wireFeed(t); $('#feedGoExplore')?.addEventListener('click', () => render('explore')); refreshIcons(); window.injectAds && injectAds(t);
    feedCursor = d.nextCursor; if (feedCursor) feedSentinel(t);
  } catch (e) { t.innerHTML = `<div class="feed-empty">${esc(e.message || 'Feed unavailable.')}</div>`; }
};
loadProfileFeed = async function () { const t = $('#profileFeed'); if (!t) return; const ps = (await postsOf(myName())).sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)); t.innerHTML = ps.length ? ps.map(feedCard).join('') : '<div class="feed-empty">No posts yet.</div>'; wireFeed(t); refreshIcons(); const c = $('#pillPosts'); if (c) c.textContent = 'Posts - ' + ps.length; const u = $('#stUp'); if (u) u.textContent = ps.length; };

/* ---------- screens ---------- */
const screens = {};
const pills = (a = 0, c = 0, r = 0, b = 0) => `<div class="profile-pills"><button class="on" id="pillPosts">Posts - ${a}</button><button>Comments - ${c}</button><button>Reels - ${r}</button><button>Blogs - ${b}</button><button>Reposts</button></div>`;
const topline = tab => `<div class="profile-topline"><div class="seg"><button data-go="profile" class="${tab === 'p' ? 'on' : ''}">Profile</button><button data-go="points" class="${tab === 'q' ? 'on' : ''}">Points</button></div><button class="gopro" id="goPro">${ico('badge-check')}GoPro</button><button class="round" id="tMenu">${ico('menu')}</button></div>`;
function wireTop() { document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => render(b.dataset.go)); $('#goPro').onclick = () => openPurchase(0); $('#tMenu').onclick = ownMenu; }
const composerRow = () => `<div class="mini-composer" id="miniComposer">${userAv(meUser || { username: myName() }, 'sm')}<div>What's on your mind?</div></div>`;

const paintStreak = st => { const el = $('#streakChip'); if (!el) return; if (!st || !st.count) { el.hidden = false; el.classList.add('cold'); el.innerHTML = `${ico('flame')}<span>Post or comment today to start a streak</span>`; } else { el.hidden = false; el.classList.remove('cold'); el.innerHTML = `${ico('flame')}<span><b>${st.count}-day streak</b>${st.today ? '' : ' · post today to keep it'}${st.best > st.count ? ` · best ${st.best}` : ''}</span>`; } refreshIcons(); };
screens.profile = {
  html() { const un = myName(), nm = localStorage.getItem('buzzerName') || un; return `<div class="pf-top">${topline('p')}${pfHero({ username: un, displayName: nm, avatarUrl: meUser?.avatarUrl, isVerified: meUser?.isVerified, badgePlan: meUser?.badgePlan, role: meUser?.role, karma: meUser?.karma, bio: meUser?.bio }, true)}</div><input type="file" id="avFile" accept="image/jpeg,image/png,image/webp,image/gif" hidden>${pills()}<div id="profileFeed" class="dynamic-feed"></div>`; },
  async wire() {
    wireTop();
    const ownCtx = () => ({ user: meUser || { username: myName(), displayName: localStorage.getItem('buzzerName') || myName() }, stats: meStats, own: true, menu: ownMenu }); pfBindHero(ownCtx);
    loadProfileFeed();
    const d = await loadMe(); if (!d || currentView !== 'profile') return;
    $('#pfHero').outerHTML = pfHero(d.user, true); refreshIcons(); pfBindHero(ownCtx);
    localStorage.setItem('buzzerName', d.user.displayName);
    $('#addAv').onclick = () => render('profileEdit'); pfOpenDetail(ownCtx());
    $('#avFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; const fd = new FormData(); fd.append('file', f); notify('Uploading photo…'); try { const r = await fetch('/api/uploads/avatar', { method: 'POST', headers: headers(false), body: fd }), j = await r.json(); if (!r.ok) throw new Error(j.error); notify('Photo updated'); render('profile'); } catch (x) { notify(x.message); } };
  }
};
screens.profileEdit = {
  html() { return `<div class="sub-head"><button class="round bare" id="back">${ico('arrow-left')}</button><b>Edit Profile</b><span></span></div><div class="ep"><div class="ep-photo"><div class="av-wrap" id="eAv">${userAv(meUser || { username: myName() }, 'xl')}</div><button type="button" class="ep-cam" id="chPhoto" aria-label="Change photo">${ico('camera')}</button></div><button type="button" class="ep-link" id="chPhoto2">Change photo</button><input type="file" id="avFile" accept="image/jpeg,image/png,image/webp,image/gif" hidden><section class="ep-card"><label for="eName">Display name</label><input id="eName" maxlength="60" value="${esc(meUser?.displayName || localStorage.getItem('buzzerName') || '')}"><label for="eBio">Bio</label><textarea id="eBio" maxlength="300" rows="4" placeholder="Tell people about yourself">${esc(meUser?.bio || '')}</textarea></section><section class="ep-card"><h4>Social links</h4><p class="ed-hint">Shown as buttons on your profile card. Type your handle or paste your link.</p>${PF_SOCIALS.map(s => `<div class="ed-soc"><span class="ed-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${s.svg}</svg></span><input id="eSo_${s.k}" maxlength="120" placeholder="${s.label} @handle" aria-label="${s.label}" autocapitalize="none" autocomplete="off" value="${esc((meUser?.socials || {})[s.k] ? '@' + meUser.socials[s.k] : '')}"></div>`).join('')}</section><button class="ep-save" id="eSave">Save changes</button></div>`; },
  wire() {
    $('#back').onclick = back; $('#chPhoto').onclick = $('#chPhoto2').onclick = () => $('#avFile').click();
    $('#avFile').onchange = async e => { const f = e.target.files[0]; if (!f) return; const fd = new FormData(); fd.append('file', f); notify('Uploading photo…'); try { const r = await fetch('/api/uploads/avatar', { method: 'POST', headers: headers(false), body: fd }), j = await r.json(); if (!r.ok) throw new Error(j.error); if (meUser) meUser.avatarUrl = j.url; $('#eAv').innerHTML = userAv({ avatarUrl: j.url }, 'xl'); notify('Photo updated'); } catch (x) { notify(x.message); } };
    $('#eSave').onclick = async () => { try { const r = await fetch('/api/profile/me', { method: 'PATCH', headers: headers(), body: JSON.stringify({ displayName: $('#eName').value.trim(), bio: $('#eBio').value.trim(), socials: Object.fromEntries(['instagram', 'x', 'youtube', 'tiktok'].map(k => [k, $('#eSo_' + k).value.trim()])) }) }), j = await r.json(); if (!r.ok) throw new Error(j.error); meUser = { ...meUser, ...j.user }; localStorage.setItem('buzzerName', j.user.displayName); notify('Profile saved'); render('profile'); } catch (x) { notify(x.message); } };
    if (!meUser) loadMe().then(() => currentView === 'profileEdit' && render('profileEdit'));
  }
};
screens.points = {
  html() {
    const bal = Number(localStorage.getItem('buzzerPoints') || 0);
    return `${topline('q')}<div class="pt-user">${userAv(meUser || { username: myName() }, 'md')}<div><b>${esc(myName())}</b><small>ID: <span id="ptId">…</span> <button class="copy" id="ptCopy">${ico('copy')}</button></small></div></div><div id="ptExtras">${(sessionStorage.getItem('vbX') || meUser?.isVerified) ? '' : `<div class="vbanner" id="vBanner"><button class="vx" id="vX">${ico('x')}</button>${ico('badge-check', 'big')}<h3>Sports Verified, get verified badge</h3><p>Help followers feel more confident messaging you from your ads.</p><button id="vUp">Upgrade Now</button></div>`}<div class="pt-duo"><div class="opp-card" id="oppCard" role="button"><div><b>Opportunities</b><small>Explore. Join. Grow.</small></div>${ico('goal')}</div><div class="pro-card"><div><b>Professional Dashboard</b><small>Turn your passion into rewards</small></div><button id="activatePro">Activate</button></div></div></div><div class="pt-balance"><small class="cap">TOTAL BALANCE</small><div class="num"><span id="ptBal">${bal.toFixed(2)}</span> <small>Points</small></div><small>≈ <span id="ptUsd">${(bal * POINT_USD).toFixed(2)}</span> USD</small></div><div class="pt-actions"><button id="ptSend">${ico('upload')}<span>Send</span></button><button id="ptEarn">${ico('coins')}<span>Earn</span></button></div><div class="pt-note">${ico('info')}<p>Buzzer Points are part of the evolving ecosystem and will gain more value over time. They are currently not withdrawable or available for sale.</p></div><div id="ptPhases"></div>`;
  },
  async wire() {
    wireTop(); $('#ptSend').onclick = () => notify('Coming soon'); $('#ptEarn').onclick = () => render('tasks');
    api('/api/points/phases').then(({ phases }) => { const host = $('#ptPhases'); if (!host || currentView !== 'points') return; const dt = v => v ? new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '', cur = phases.filter(p => p.status === 'current'), nxt = phases.filter(p => p.status === 'next'), done = phases.filter(p => p.status === 'done'); host.innerHTML = cur.map(p => `<div class="pt-phase"><small class="cap">CURRENT PHASE:</small><b>📌 ${esc(p.title)}</b>${p.body ? `<p>${esc(p.body)}</p>` : ''}${p.date ? `<button type="button" class="pt-date pt-cal" data-ph="${p._id}" aria-label="Add to calendar">${ico('calendar')} ${dt(p.date)}</button>` : ''}</div>`).join('') + (nxt.length ? `<small class="cap pad">NEXT PHASES:</small>${nxt.map(p => `<div class="pt-next"><div><b>${esc(p.title)}</b>${p.body ? `<small>${esc(p.body)}</small>` : ''}${p.date ? `<em class="pt-when">${dt(p.date)}</em>` : ''}</div>${p.date ? `<button type="button" class="pt-cal pt-ico" data-ph="${p._id}" aria-label="Add ${esc(dt(p.date))} to calendar">${ico('calendar-plus')}</button>` : ''}</div>`).join('')}` : '') + (done.length ? `<small class="cap pad">COMPLETED:</small>${done.map(p => `<div class="pt-next done"><div><b>${esc(p.title)}</b>${p.body ? `<small>${esc(p.body)}</small>` : ''}</div>${ico('check-circle')}</div>`).join('')}` : ''); host.querySelectorAll('.pt-cal').forEach(b => b.onclick = () => addToCalendar(phases.find(p => p._id === b.dataset.ph))); refreshIcons(); }).catch(() => {});
    $('#vX')?.addEventListener('click', () => { sessionStorage.setItem('vbX', '1'); $('#vBanner').remove(); }); $('#vUp')?.addEventListener('click', () => openPurchase(0));
    $('#activatePro').onclick = () => render('dashboard'); $('#oppCard').onclick = () => render('opportunities');
    const d = await loadMe(); if (d && currentView === 'points') { if (d.user.isVerified) { $('#vBanner')?.remove(); $('#mailBanner')?.remove(); } else profileExtras(d.user); }
    const id = (d?.user?._id || d?.user?.id || localStorage.getItem('buzzerId') || '').toString().toUpperCase().padEnd(16, '0').slice(-16).match(/.{4}/g)?.join('-') || '';
    if ($('#ptId')) $('#ptId').textContent = id; $('#ptCopy').onclick = () => navigator.clipboard?.writeText(id).then(() => notify('ID copied'));
  }
};
screens.explore = {
  html() {
    const sec = (id, icon, title, go) => `<section class="ex-sec" id="ex-${id}" hidden><div class="sec-head">${ico(icon)}<b>${title}</b>${go ? `<button class="see-all" data-goto="${go}">See All ${ico('chevron-right')}</button>` : ''}</div><div class="ex-body"></div></section>`;
    return `<div class="x-head"><h1>Explore</h1><button class="ads-btn" id="adsBtn">${ico('megaphone')}Ads</button></div><div class="search-pill">${ico('search')}<input id="exploreSearch" placeholder="Search people, posts, music…"></div><div class="chip-row"><button class="chip" data-r="apps">${ico('smartphone')}Mod Apps</button><button class="chip" data-r="learn">${ico('book-open')}Learn</button><button class="chip" data-r="labs">${ico('flask-conical')}Labs</button><button class="chip" data-r="sports">${ico('trophy')}Sports</button><button class="chip" data-r="music">${ico('music')}Music</button><button class="chip" data-r="communities">${ico('users')}Communities</button><button class="chip" data-r="opportunities">${ico('briefcase')}Opportunities</button><button class="chip" data-r="messages">${ico('message-circle')}Messages</button></div><div id="exLoading" class="feed-loading">Loading…</div>${sec('trend', 'flame', 'Trending now')}${sec('people', 'user-plus', 'People to follow')}${sec('match', 'trophy', 'Predict the score', 'sports')}${sec('music', 'music', 'Top music', 'music')}${sec('comm', 'users', 'Communities', 'communities')}${sec('opp', 'briefcase', 'Opportunities', 'opportunities')}<div id="exEmpty" class="feed-empty" hidden>Nothing to explore yet. Posts, people and music will show up here as the community grows.</div>`;
  },
  async wire() {
    document.querySelectorAll('.chip[data-r]').forEach(b => b.onclick = () => render(b.dataset.r)); $('#adsBtn').onclick = () => render('ads');
    $('#exploreSearch').onkeydown = e => { if (e.key === 'Enter' && e.target.value.trim()) render('search', e.target.value.trim()); };
    document.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => render(b.dataset.goto));
    const get = u => api(u).catch(() => null);
    const [tr, pe, ma, mu, co, op] = await Promise.all([get('/api/explore/trending'), get('/api/explore/people'), get('/api/sports/matches'), get('/api/music/charts'), get('/api/communities'), get('/api/opportunities')]);
    if (currentView !== 'explore') return;
    $('#exLoading')?.remove();
    const put = (id, html) => { const s = $('#ex-' + id); if (!s || !html) return null; const body = s.querySelector('.ex-body'); body.innerHTML = html; s.hidden = false; return body; };
    const trCard = p => `<article class="tr-card" data-open="${p._id}">${p.media?.[0] && p.mediaType === 'image' ? `<img src="${esc(p.media[0])}" alt="" loading="lazy">` : `<div class="tr-txt">${p.mediaType === 'video' ? ico('play') : ''}${esc((p.text || 'Video').slice(0, 110))}</div>`}<div class="tr-meta"><b>@${esc(p.author?.username || 'member')}</b><span>${ico('zap')}${p.likes?.length || 0}</span></div></article>`;
    if (tr?.posts?.length) { const b = put('trend', `<div class="hscroll">${tr.posts.map(trCard).join('')}</div>`); wireFeed(b); }
    if (pe?.users?.length) {
      const b = put('people', `<div class="hscroll">${pe.users.map(u => `<div class="pp-card" data-user="${esc(u.username)}">${userAv(u, 'md')}<b>${esc(u.displayName || u.username)}${vb(u)}</b><small>@${esc(u.username)}</small><button class="pp-follow" data-u="${esc(u.username)}">Follow</button></div>`).join('')}</div>`);
      wireFeed(b); b.querySelectorAll('.pp-follow').forEach(f => f.onclick = async e => { e.stopPropagation(); await toggleFollow(f.dataset.u, f, on => { f.textContent = on ? 'Following' : 'Follow'; f.classList.toggle('on', on); }); });
    }
    const open = (ma?.matches || []).filter(m => !m.locked).sort((x, y) => new Date(x.kickoff) - new Date(y.kickoff)).slice(0, 3);
    if (open.length) { const b = put('match', open.map(m => `<div class="ex-match"><div><b>${esc(m.home)}</b> vs <b>${esc(m.away)}</b><small>${esc(m.league || 'Match')} · ${when(m.kickoff)}${m.myPrediction ? ` · You: ${m.myPrediction.home}–${m.myPrediction.away}` : ''}</small></div>${ico('chevron-right')}</div>`).join('')); b.querySelectorAll('.ex-match').forEach(x => x.onclick = () => render('sports')); }
    if (mu?.tracks?.length) { const tracks = mu.tracks.slice(0, 5), b = put('music', tracks.map((t, i) => trackRow(t, tracks, i)).join('')); hydrate(b, tracks); wireTracks(b); }
    if (co?.communities?.length) { const b = put('comm', `<div class="hscroll">${co.communities.slice(0, 8).map(c => `<div class="ex-card" data-c="${esc(c.slug)}">${ico('users')}<b>${esc(c.name)}</b><small>${esc(c.sport || 'Community')} · ${c.membersCount || 0} members</small></div>`).join('')}</div>`); b.querySelectorAll('[data-c]').forEach(x => x.onclick = () => render('community', x.dataset.c)); }
    if (op?.opportunities?.length) { const b = put('opp', `<div class="hscroll">${op.opportunities.slice(0, 6).map(o => `<div class="ex-card" data-o="${o._id}"><small class="ex-tag">${esc(o.type)}</small><b>${esc(o.title)}</b><small>${esc(o.location || 'Anywhere')}</small></div>`).join('')}</div>`); b.querySelectorAll('[data-o]').forEach(x => x.onclick = () => render('opportunity', x.dataset.o)); }
    if (document.querySelectorAll('.ex-sec:not([hidden])').length === 0) $('#exEmpty').hidden = false;
    refreshIcons(); Player.sync?.();
  }
};

screens.create = {
  html() { return `<div class="sub-head"><button class="round bare" id="cClose">${ico('x')}</button><b id="cTitle">Create Post</b><button class="next" id="cNext">Post</button></div><div class="create-wrap" id="cWrap" data-kind="post"><div class="c-user">${userAv(meUser || { username: myName() }, 'md')}<b>${esc(myName())}</b></div><textarea id="cText" maxlength="5000" placeholder="What's on your mind?"></textarea><div id="cParts"></div><button class="thread-add" id="cAddPart" type="button">${ico('plus')}Add to thread</button><div class="c-grid" id="cGrid"></div><input type="file" id="cPick" multiple hidden><button class="outline-btn" id="cAdd">${ico('image-plus')}<span id="cAddLbl">Choose photos or video</span></button><small class="muted" id="cHint">Photos: up to 4 · Video: Premium or Verified</small></div><div class="c-tabs"><button class="on" data-k="post">Post</button><button data-k="story">Story</button><button data-k="reel">Reel</button><button data-k="music">Music</button></div>`; },
  wire() {
    const KINDS = {
      post:   { title: 'New Post',   ph: "What's on your mind?",      add: 'Add photos or video',  acc: 'any', hint: 'Photos: up to 4 · Video: Premium or Verified', next: 'Post',  thread: true,  poll: true,  drop: false, tab: 'post' },
      photo:  { title: 'New Photo',  ph: 'Write a caption…',          add: 'Add photos',           acc: 'img', hint: 'Up to 4 photos',                              next: 'Post',  thread: false, poll: false, drop: true,  tab: 'post' },
      video:  { title: 'New Video',  ph: 'Describe your video…',      add: 'Add a video',          acc: 'vid', hint: 'One video · Premium or Verified',             next: 'Post',  thread: false, poll: false, drop: true,  tab: 'post' },
      reel:   { title: 'New Reel',   ph: 'Write a caption…',          add: 'Add a video',          acc: 'vid', hint: 'One video · vertical works best',             next: 'Share', thread: false, poll: false, drop: true,  tab: 'reel' },
      story:  { title: 'New Story',  ph: 'Add text (optional)',       add: 'Add a photo or video', acc: 'any', hint: 'Disappears after 24 hours',                   next: 'Share', thread: false, poll: false, drop: true,  tab: 'story' },
      poll:   { title: 'New Poll',   ph: 'Ask a question…',           add: 'Add a photo',          acc: 'img', hint: 'Give people 2 to 4 options to vote on',       next: 'Post',  thread: false, poll: true,  drop: false, tab: 'post' },
      thread: { title: 'New Thread', ph: 'Start your thread…',        add: 'Add photos or video',  acc: 'any', hint: 'Add up to 9 more posts to your thread',       next: 'Post',  thread: true,  poll: false, drop: false, tab: 'post' }
    };
    const ACCEPT = { img: 'image/jpeg,image/png,image/webp,image/gif', vid: 'video/mp4,video/webm,video/quicktime', any: 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime' };
    let files = [], kind = window.__startKind || (window.__startMode === 'story' ? 'story' : window.__startMode === 'reel' ? 'reel' : 'post'); window.__startKind = window.__startMode = null; if (!KINDS[kind]) kind = 'post';
    let mode = 'post'; const pick = $('#cPick');
    const paint = () => { $('#cGrid').innerHTML = files.map((f, i) => `<div class="c-tile">${f.type.startsWith('video/') ? `<video src="${URL.createObjectURL(f)}" muted></video>` : `<img src="${URL.createObjectURL(f)}" alt="">`}<button data-i="${i}">${ico('x')}</button></div>`).join(''); document.querySelectorAll('#cGrid button').forEach(b => b.onclick = () => { files.splice(+b.dataset.i, 1); paint(); }); refreshIcons(); };
    const syncThreadBtn = () => { $('#cAddPart').style.display = KINDS[kind].thread && document.querySelectorAll('.c-part').length < 9 ? '' : 'none'; };
    $('#cAddPart').onclick = () => { const w = document.createElement('div'); w.className = 'c-part-wrap'; w.innerHTML = `<span class="tp-n">${document.querySelectorAll('.c-part').length + 2}</span><textarea class="c-part" maxlength="5000" placeholder="Continue your thread…"></textarea><button type="button" class="c-part-x" aria-label="Remove">${ico('x')}</button>`; $('#cParts').append(w); refreshIcons(); w.querySelector('textarea').focus(); w.querySelector('.c-part-x').onclick = () => { w.remove(); document.querySelectorAll('.c-part-wrap .tp-n').forEach((n, i) => n.textContent = i + 2); syncThreadBtn(); }; syncThreadBtn(); };
    $('#cClose').onclick = back; $('#cAdd').onclick = () => { pick.accept = ACCEPT[KINDS[kind].acc]; pick.click(); };
    pick.onchange = () => { const inc = [...pick.files], vid = inc.some(f => f.type.startsWith('video/')); if (vid && (inc.length > 1 || files.length)) notify('Choose one video at a time, without photos'); else if (!vid && files.some(f => f.type.startsWith('video/'))) notify('Remove the video before adding photos'); else files = [...files, ...inc].slice(0, 4); pick.value = ''; paint(); };
    document.querySelectorAll('.c-tabs button').forEach(b => b.onclick = () => { if (b.dataset.k === 'music') return render('musicUpload'); kind = b.dataset.k; applyKind(); });
    $('#cNext').onclick = async () => {
      const text = $('#cText').value.trim(); if (!text && !files.length && !(window.__getPoll && window.__getPoll())) return notify('Write something, add a poll or attach media'); const btn = $('#cNext'); btn.disabled = true; btn.textContent = '…';
      try { const media = []; let mediaType = 'none'; for (const f of files) { const fd = new FormData(); fd.append('file', f); const r = await fetch('/api/uploads/post-media', { method: 'POST', headers: headers(false), body: fd }), d = await r.json(); if (!r.ok) throw new Error(d.error || 'Upload failed'); media.push(d.url); mediaType = d.mediaType; }
        if (mode === 'story') { if (media.length !== 1) throw new Error('A story needs exactly one photo or video.'); await api('/api/stories', 'POST', { mediaUrl: media[0], mediaType, text }); notify('Story shared for 24 hours'); return render('home'); }
        const slug = window.__postSlug, r = await fetch('/api/posts', { method: 'POST', headers: headers(), body: JSON.stringify({ text, media, mediaType, communityId: window.__postCommunity || undefined, poll: window.__getPoll ? window.__getPoll() : undefined }) }), d = await r.json(); if (!r.ok) throw new Error(d.error || 'Post failed');
        const parts = [...document.querySelectorAll('.c-part')].map(x => x.value.trim()).filter(Boolean); let failed = '';
        for (const [i, t] of parts.entries()) { try { await api('/api/posts', 'POST', { text: t, threadOf: d.post._id }); } catch (e) { failed = `Post ${i + 2} of your thread failed: ${e.message}`; break; } }
        notify(failed || (parts.length ? 'Thread published' : 'Published')); window.__postCommunity = window.__postSlug = null; render(slug ? 'community' : 'home', slug); }
      catch (e) { notify(e.message); btn.disabled = false; btn.textContent = KINDS[kind].next; }
    };
    /* every entry (Post, Photo, Video, Story, Reel, Thread, Poll) shapes the page differently */
    const whenEl = (sel, cb, tries = 20) => { const el = $(sel); if (el) return cb(el); if (tries > 0) setTimeout(() => whenEl(sel, cb, tries - 1), 60); };
    function applyKind() {
      const c = KINDS[kind]; mode = kind === 'story' ? 'story' : kind === 'reel' ? 'reel' : 'post';
      $('#cWrap').dataset.kind = kind; $('#cWrap').dataset.drop = c.drop ? '1' : ''; $('#cTitle').textContent = c.title; $('#cText').placeholder = c.ph; $('#cAddLbl').textContent = c.add; $('#cHint').textContent = c.hint; $('#cNext').textContent = c.next;
      document.querySelectorAll('.c-tabs button').forEach(x => x.classList.toggle('on', x.dataset.k === c.tab));
      if (!c.thread) { document.querySelectorAll('.c-part-wrap').forEach(w => w.remove()); }
      if (!c.poll) whenEl('#pollBox', box => { if (!box.hidden) $('#pollToggle')?.click(); }, 3);
      if (kind === 'story' && files.length > 1) { files = files.slice(0, 1); paint(); }
      syncThreadBtn();
    }
    applyKind();
    const startKind = kind;
    setTimeout(() => {
      if (startKind === 'thread') $('#cAddPart')?.click();
      if (startKind === 'poll') whenEl('#pollToggle', () => { if ($('#pollBox')?.hidden) $('#pollToggle').click(); $('#cText')?.focus(); });
      if (['photo', 'video', 'reel', 'story'].includes(startKind)) { pick.accept = ACCEPT[KINDS[startKind].acc]; pick.click(); }
      else if (startKind === 'post') $('#cText')?.focus();
    }, 140);
    loadMe();
  }
};
screens.user = {
  html() { return `<div id="uBody"><div class="feed-loading">Loading…</div></div>`; },
  async wire(u) {
    let d; try { const r = await fetch('/api/profile/' + encodeURIComponent(u), { headers: headers(false) }); d = await r.json(); if (!r.ok || !d.user) throw 0; } catch { showNotFound(); return; }
    const us = d.user; let following = d.isFollowing, followers = d.stats.followers;
    $('#uBody').innerHTML = `${pfHero(us, false, true)}${pills()}<div id="profileFeed" class="dynamic-feed"></div>`;
    $('#pfBack').onclick = back;
    /* Follow state lives on a detached button so toggleFollow() can keep working; the buttons people tap are in the detail view */
    const fb = document.createElement('button'); fb.dataset.on = following ? '1' : '';
    fb.onclick = async () => { const on = await toggleFollow(us.username, fb); followers += on === following ? 0 : on ? 1 : -1; following = on; };
    const openMenu = () => { sheet(`<div class="sh-group">${item('xShare', 'share', 'Share Profile')}${item('xFollow', following ? 'user-check' : 'user-plus', following ? 'Unfollow User' : 'Follow User')}</div><div class="sh-group">${item('xRep', 'user-x', 'Report User', 1)}${item('xRepP', 'user-x', 'Report Profile Picture', 1)}${item('xBlock', 'user-round-x', 'Block User', 1)}</div>`); $('#xShare').onclick = () => { closeSheets(); shareProfile(us.username); }; $('#xFollow').onclick = async () => { closeSheets(); await fb.onclick(); const b = $('#pdMain'); if (b) { b.innerHTML = `${ico(following ? 'user-check' : 'user-plus')}${following ? 'Following' : 'Follow'}`; $('#pdFo').textContent = fmt(followers); refreshIcons(); } }; $('#xRep').onclick = () => reportSheet('user', us.username); $('#xRepP').onclick = () => reportSheet('profile_picture', us.username); $('#xBlock').onclick = () => blockUser(us.username); };
    const ctx = () => ({ user: us, stats: { followers, following: d.stats.following }, own: false, menu: openMenu, isFollowing: () => following, followers: () => followers, toggleFollow: async () => { await fb.onclick(); return following; } });
    pfBindHero(ctx); pfOpenDetail(ctx());              // the card with followers / Follow / Messages shows first
    const ps = await postsOf(us.username); if (currentView !== 'user') return; const t = $('#profileFeed'); if (!t) return; t.innerHTML = ps.length ? ps.map(feedCard).join('') : '<div class="feed-empty">No posts yet.</div>'; $('#pillPosts').textContent = 'Posts - ' + ps.length; wireFeed(t); refreshIcons();
  }
};
function openLightbox(src) {
  const l = document.createElement('div'); l.className = 'lightbox';
  l.innerHTML = `<button class="lb-x" aria-label="Close">${ico('x')}</button><img src="${esc(src)}" alt="">`;
  document.body.append(l); document.body.classList.add('no-scroll'); refreshIcons();
  const close = () => { l.remove(); document.body.classList.remove('no-scroll'); document.removeEventListener('keydown', k); };
  const k = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', k); l.onclick = close;
}
screens.post = {
  html() { return `<div class="sub-head post-top" id="pHead"><button class="round bare" id="back">${ico('arrow-left')}</button></div><div id="pBody"><div class="feed-loading">Loading…</div></div>`; },
  async wire(id) {
    $('#back').onclick = back; let post; try { const r = await fetch('/api/posts/' + id + '?view=1', { headers: headers(false) }); post = (await r.json()).post; if (!r.ok || !post) throw 0; } catch { showNotFound(); return; }
    const a = post.author || {}, mine = myName();
    $('#pHead').innerHTML = `<button class="round bare" id="back">${ico('arrow-left')}</button><div class="ph-av" data-user="${esc(a.username)}">${userAv(a, 'md')}</div><div class="ph-name"><b>${esc(a.username)}${vb(a)}${a.username !== mine ? ` <button class="follow-link" id="pFollow">· Follow</button>` : ''}</b><small>${ago(post.createdAt)}</small></div><button class="round bare">${ico('ellipsis')}</button>`;
    $('#back').onclick = back; $('#pHead [data-user]').onclick = () => render('user', a.username); $('#pFollow')?.addEventListener('click', async e => { const btn = e.target; await toggleFollow(a.username, btn, on => { btn.textContent = on ? '· Following' : '· Follow'; }); });
    const [more, cm, me] = await Promise.all([postsOf(a.username), fetch(`/api/posts/${id}/comments`).then(r => r.json()).catch(() => ({ comments: [] })), loadMe()]);
    if (currentView !== 'post') return;
    const karma = me?.user?.karma || 0, canComment = !!token(), others = more.filter(p => p._id !== id).slice(0, 5);
    const body = feedCardClassic(post).replace(/<div class="post-head">.*?<\/small><\/div><button class="more-btn"[^>]*>.*?<\/button><\/div>/s, '').replace(/(<div class="post-media-grid[^"]*") data-open="[^"]*"/, '$1');
    let order = 'top', replyTo = null; const kids = new Map(); (cm.comments || []).forEach(c => { const k = c.parent || ''; if (!kids.has(k)) kids.set(k, []); kids.get(k).push(c); });
    const roots = () => { const r = [...(kids.get('') || [])]; r.sort(order === 'latest' ? (x, y) => new Date(y.createdAt) - new Date(x.createdAt) : (x, y) => (y.score || 0) - (x.score || 0) || new Date(y.createdAt) - new Date(x.createdAt)); return r; };
    const one = c => { const rs = kids.get(c._id) || [], u = c.author?.username || 'member', long = (c.text || '').length > 170; return `<div class="cm2" id="c_${c._id}"><div class="cm2-av" data-user="${esc(u)}">${userAv(c.author, 'sm')}</div><div class="cm2-main"><div class="cm2-top"><span class="cm2-who" data-user="${esc(u)}">@${esc(u)}${vb(c.author)}</span><small>· ${ago(c.createdAt)}</small><button class="cm2-more" data-c="${c._id}" aria-label="More">${ico('ellipsis')}</button></div><p class="cm2-text${long ? ' clamp' : ''}">${rich(c.text)}</p>${long ? '<button class="cm2-rm">Read more</button>' : ''}<div class="cm2-acts"><button class="vt up ${c.myVote === 1 ? 'on' : ''}" data-c="${c._id}" data-d="1" aria-label="Like">${ico('thumbs-up')}<span>${c.score > 0 ? c.score : ''}</span></button><button class="vt dn ${c.myVote === -1 ? 'on' : ''}" data-c="${c._id}" data-d="-1" aria-label="Dislike">${ico('thumbs-down')}</button><button class="cm2-reply" data-c="${c._id}" data-u="${esc(u)}" aria-label="Reply">${ico('message-square-text')}</button></div>${rs.length ? `<div class="cm2-kids">${rs.map(one).join('')}</div>` : ''}</div></div>`; };
    const list = () => (cm.comments || []).length ? roots().map(one).join('') : '<div class="feed-empty">No comments yet. Be the first.</div>';
    let threadHtml = '';
    if (post.threadCount || post.threadRoot) { try { const th = await api(`/api/posts/${id}/thread`), all = [th.root, ...th.parts]; threadHtml = `<div class="thread-box"><div class="thread-title">${ico('messages-square')}Thread · ${all.length} posts</div>${all.map((t, i) => `<div class="thread-part ${t._id === id ? 'cur' : ''}" ${t._id === id ? '' : `data-open="${t._id}"`}><span class="tp-n">${i + 1}</span><p>${rich((t.text || '').slice(0, 280)) || 'Photo'}</p></div>`).join('')}</div>`; } catch { } }
    $('#pBody').innerHTML = `<div class="post-detail">${body}</div>${threadHtml}${others.length ? `<div class="sec-head"><b>More from this author</b><button class="see-all" id="viewAll">View All ${ico('chevron-right')}</button></div><div class="hscroll">${others.map(p => `<article class="news-card" data-open="${p._id}"><div class="nc-img">${p.media?.[0] && p.mediaType !== 'video' ? `<img src="${esc(p.media[0])}" alt="">` : ico('newspaper')}</div><div class="nc-body"><small>GENERAL</small><b>${esc((p.text || 'Post').slice(0, 70))}</b></div></article>`).join('')}</div>` : ''}<section class="cm2-sec"><div class="cm2-head"><h3>Comments <small>${(cm.comments || []).length}</small></h3><div class="cm2-chips"><button class="on" data-o="top">Top</button><button data-o="latest">Newest</button></div></div><div id="cmList">${list()}</div></section><div class="cm2-bar">${canComment ? `<div class="cm2-chip" id="rpChip" hidden></div><div class="cm2-input"><span class="cm2-me">${userAv(me?.user || { username: mine }, 'sm')}</span><input id="cmInput" placeholder="Add a comment…" maxlength="1200" autocomplete="off"><button id="cmSend" aria-label="Send" hidden>${ico('send-horizontal')}</button></div>` : `<button class="cm2-login" id="loginToComment">Log in to comment</button>`}</div>`;
    $('#loginToComment')?.addEventListener('click', () => authOpen('login'));
    const layoutLines = () => document.querySelectorAll('#cmList .cm2').forEach(c => { const k = c.querySelector(':scope>.cm2-main>.cm2-kids'); if (!k) { c.classList.remove('has-kids'); return; } const av = c.querySelector(':scope>.cm2-av').getBoundingClientRect(), f = k.firstElementChild.getBoundingClientRect(); c.classList.add('has-kids'); c.style.setProperty('--ln', Math.max(0, f.top - 14 - (av.bottom + 6)) + 'px'); });
    window.addEventListener('resize', layoutLines);
    const wireVotes = () => { const L = $('#cmList'); if (!L) return; setTimeout(layoutLines, 0);
      L.querySelectorAll('.vt').forEach(b => b.onclick = async () => { if (!needLogin()) return; const row = b.closest('.cm2-acts'), c = cm.comments.find(x => x._id === b.dataset.c); if (!c || String(c._id).startsWith('tmp_')) return; const prev = { v: c.myVote || 0, s: c.score || 0 }, dir = b.classList.contains('on') ? 0 : +b.dataset.d, paint = (v, s) => { row.querySelectorAll('.vt').forEach(x => x.classList.toggle('on', +x.dataset.d === v)); row.querySelector('.vt.up span').textContent = s > 0 ? s : ''; c.score = s; c.myVote = v; }; paint(dir, prev.s - prev.v + dir); try { const r = await api(`/api/posts/${id}/comments/${b.dataset.c}/vote`, 'POST', { dir }); paint(r.myVote, r.score); } catch (e) { paint(prev.v, prev.s); notify(e.message); } });
      L.querySelectorAll('[data-user]').forEach(e => e.onclick = () => render('user', e.dataset.user));
      L.querySelectorAll('.cm2-rm').forEach(b => b.onclick = () => { const p = b.previousElementSibling; const open = p.classList.toggle('clamp'); b.textContent = open ? 'Read more' : 'Show less'; layoutLines(); });
      L.querySelectorAll('.cm2-reply').forEach(b => b.onclick = () => { if (!needLogin()) return; replyTo = { id: b.dataset.c, u: b.dataset.u }; const ch = $('#rpChip'); ch.hidden = false; ch.innerHTML = `Replying to <b>@${esc(b.dataset.u)}</b><button aria-label="Cancel reply">${ico('x')}</button>`; ch.querySelector('button').onclick = () => { replyTo = null; ch.hidden = true; $('#cmInput').placeholder = 'Add a comment…'; }; $('#cmInput').placeholder = 'Reply to @' + b.dataset.u + '…'; $('#cmInput').focus(); refreshIcons(); });
      L.querySelectorAll('.cm2-more').forEach(b => b.onclick = () => { const c = cm.comments.find(x => x._id === b.dataset.c); if (!c) return; const canDel = c.author?.username === mine || a.username === mine; sheet(`<div class="sh-group">${item('cmCopy', 'copy', 'Copy text')}</div><div class="sh-group">${canDel ? item('cmDel', 'trash-2', 'Delete comment', 1) : ''}${item('cmRep', 'flag', 'Report User', 1)}</div>`); $('#cmDel')?.addEventListener('click', async () => { closeSheets(); if (!await bzConfirm((kids.get(c._id) || []).length ? 'Its replies will be removed too.' : 'This cannot be undone.', { title: 'Delete this comment?', okText: 'Delete', danger: true })) return; const gone = [c, ...(function all(x) { return (kids.get(x._id) || []).flatMap(y => [y, ...all(y)]); })(c)], el = document.getElementById('c_' + c._id), snap = $('#cmList').innerHTML; el?.remove(); cm.comments = cm.comments.filter(x => !gone.includes(x)); kids.forEach((v, kk) => kids.set(kk, v.filter(x => !gone.includes(x)))); bump(-gone.length); if (!cm.comments.length) $('#cmList').innerHTML = list(); layoutLines(); try { await api(`/api/posts/${id}/comments/${c._id}`, 'DELETE'); notify('Comment deleted'); } catch (e) { render('post', id); notify(e.message); } }); $('#cmCopy').onclick = () => { closeSheets(); navigator.clipboard?.writeText(c.text).then(() => notify('Text copied'), () => notify('Could not copy')); }; $('#cmRep').onclick = () => reportSheet('user', c.author?.username, id); }); };
    wireVotes(); wireFeed($('#pBody')); document.querySelectorAll('.post-detail .post-media-grid img').forEach(im => im.onclick = () => openLightbox(im.src)); $('#viewAll')?.addEventListener('click', () => render('user', a.username)); refreshIcons();
    document.querySelectorAll('.cm2-chips [data-o]').forEach(b => b.onclick = () => { order = b.dataset.o; document.querySelectorAll('.cm2-chips [data-o]').forEach(x => x.classList.toggle('on', x === b)); $('#cmList').innerHTML = list(); refreshIcons(); wireVotes(); });
    $('#cmInput')?.addEventListener('input', e => { $('#cmSend').hidden = !e.target.value.trim(); });
    const countEl = () => document.querySelector('.cm2-head h3 small');
    const bump = d => { const el = countEl(); if (el) el.textContent = Math.max(0, (+el.textContent || 0) + d); };
    const sendComment = () => {
      const inp = $('#cmInput'), text = inp.value.trim(); if (!text) return;
      const parent = replyTo?.id, tmpId = 'tmp_' + Date.now(), self = me?.user || { username: mine, displayName: mine };
      const c = { _id: tmpId, author: { username: self.username || mine, displayName: self.displayName, avatarUrl: self.avatarUrl, isVerified: self.isVerified }, text, createdAt: new Date().toISOString(), score: 0, myVote: 0, parent: parent || undefined };
      (cm.comments = cm.comments || []).push(c); const k = parent || ''; if (!kids.has(k)) kids.set(k, []); kids.get(k).push(c);
      // show it right away (slightly faded while it saves), no page redraw
      const L = $('#cmList'); L.querySelector('.feed-empty')?.remove();
      const html = one(c); let el;
      if (parent && L.querySelector('#c_' + parent)) { const pm = L.querySelector('#c_' + parent + ' > .cm2-main'); let kc = pm.querySelector(':scope > .cm2-kids'); if (!kc) { kc = document.createElement('div'); kc.className = 'cm2-kids'; pm.append(kc); } kc.insertAdjacentHTML('beforeend', html); el = kc.lastElementChild; }
      else { L.insertAdjacentHTML(order === 'latest' ? 'afterbegin' : 'afterbegin', html); el = L.firstElementChild; }
      el.classList.add('cm-pending'); bump(1); refreshIcons(); wireVotes();
      inp.value = ''; $('#cmSend').hidden = true; const sentReply = replyTo; replyTo = null; const ch = $('#rpChip'); if (ch) ch.hidden = true; inp.placeholder = 'Add a comment…';
      fetch(`/api/posts/${id}/comments`, { method: 'POST', headers: headers(), body: JSON.stringify({ text, parent }) }).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Could not post your comment.'); return j; }).then(j => {
        const real = j.comment; el.id = 'c_' + real._id; el.querySelectorAll('[data-c]').forEach(x => x.dataset.c = real._id); el.classList.remove('cm-pending');
        Object.assign(c, real); wireVotes();
      }).catch(e => {
        el.remove(); cm.comments = cm.comments.filter(x => x !== c); kids.set(k, (kids.get(k) || []).filter(x => x !== c)); bump(-1);
        if (!cm.comments.length) L.innerHTML = list(); layoutLines(); inp.value = text; $('#cmSend').hidden = false; if (sentReply) replyTo = sentReply; notify(e.message);
      });
    };
    $('#cmSend')?.addEventListener('click', sendComment); $('#cmInput')?.addEventListener('keydown', e => { if (e.key === 'Enter') sendComment(); });
  }
};

/* ---------- router ---------- */
const ROUTES = { home: '/', explore: '/explore', notifications: '/notifications', profile: '/profile', points: '/profile/points', profileEdit: '/profile/edit', settings: '/settings', create: '/create', sports: '/sports', messages: '/messages', learn: '/learn', labs: '/labs', apps: '/apps', movies: '/movies', search: '/search' };
const PROTECTED = ['profile', 'points', 'profileEdit', 'create', 'messages', 'chat'];
// Dynamic routes: [pattern, view, buildPath(arg), parseArg(match)]. Other scripts can push more entries.
const DYN = [
  [/^\/u\/([^/]+)$/, 'user', a => '/u/' + encodeURIComponent(a)],
  [/^\/post\/([a-f0-9]{24})$/i, 'post', a => '/post/' + a],
  [/^\/messages\/([^/]+)$/, 'chat', a => '/messages/' + encodeURIComponent(a)],
  [/^\/movies\/([^/]+)$/, 'movieWatch', a => '/movies/' + encodeURIComponent(a)]
];
const pathFor = (view, arg) => { const d = DYN.find(x => x[1] === view); return d ? d[2](arg) : (ROUTES[view] || (view === 'notfound' ? location.pathname : '/v/' + view + (typeof arg === 'string' && arg ? '/' + encodeURIComponent(arg) : ''))); };
const _render = render; let popping = false;
/* ---- view cache: a page loads once and stays exactly as it was until the browser is refreshed ---- */
const viewCache = new Map(); let curKey = null, cacheToken = null;
const NOCACHE = new Set(['create', 'chat', 'groupChat', 'assistant', 'penalty', 'quiz', 'profileEdit', 'resetPassword', 'verifyEmail', 'admin', 'appeal', 'search']);
const LIVE = new Set(['notifications', 'messages']);                 // shown instantly from cache, then refreshed in place
const keyOf = (v, a) => v + (a != null && a !== '' ? ':' + a : '');
function stashView() {
  if (!curKey) return; const v = curKey.split(':')[0];
  main.querySelectorAll('video,audio').forEach(m => { try { m.pause(); } catch (_) { } });
  if (!NOCACHE.has(v) && main.childNodes.length) { viewCache.delete(curKey); viewCache.set(curKey, { nodes: [...main.childNodes], scroll: window.scrollY }); while (viewCache.size > 14) viewCache.delete(viewCache.keys().next().value); }
}
window.bustCache = (...views) => { for (const k of [...viewCache.keys()]) if (!views.length || views.includes(k.split(':')[0])) viewCache.delete(k); };
const bustFor = (u, m) => {
  const p = u.split('?')[0];
  if (/^\/api\/auth\/(login|register)$/.test(p) || (p === '/api/account' && m === 'DELETE')) return bustCache();
  if (/^\/api\/posts(\/[a-f0-9]{24}(\/(repost|pin))?)?$/.test(p)) return bustCache('home', 'profile', 'user', 'explore', 'post');
  if (p.startsWith('/api/stories')) return bustCache('home');
  if (p === '/api/profile/me' || /^\/api\/uploads\/(avatar|cover)/.test(p)) return bustCache('profile', 'user', 'home');
  if (/follow/i.test(p)) return bustCache('profile', 'user', 'home', 'explore');
  if (p.startsWith('/api/messages')) return bustCache('messages');
  if (p.startsWith('/api/sports')) return bustCache('sports', 'explore');
  if (p.startsWith('/api/opportunities')) return bustCache('opportunities', 'opportunity', 'explore');
  if (p.startsWith('/api/music')) return bustCache('music', 'track', 'playlist', 'explore');
  if (p.startsWith('/api/movies')) return bustCache('movies', 'movieWatch');
  if (p.startsWith('/api/communities')) return bustCache('communities', 'community', 'explore');
  if (p.startsWith('/api/account/pro')) return bustCache('dashboard', 'profile');
  if (p.startsWith('/api/ads') || p.startsWith('/api/payments')) bustCache('ads', 'profile', 'points');
};
const _nativeFetch = window.fetch.bind(window);
window.fetch = (u, o) => { try { const m = String(o?.method || 'GET').toUpperCase(); if (m !== 'GET') bustFor(String(u), m); } catch (_) { } return _nativeFetch(u, o); };
const markNav = view => document.querySelectorAll('.nav-item,.tab-item').forEach(b => b.classList.toggle('active', b.dataset.view === (view === 'points' || view === 'profileEdit' ? 'profile' : view)));
render = function (view, arg) {
  closeSheets();
  if (PROTECTED.includes(view) && !token()) { authOpen('login'); if (!popping) return; view = 'home'; history.replaceState({}, '', '/'); }
  if (view === 'user' && arg && arg.toLowerCase() === myName()) view = 'profile';
  if (token() !== cacheToken) { viewCache.clear(); cacheToken = token(); }          // different account: never show someone else's pages
  const key = keyOf(view, arg), refresh = key === curKey;                           // tapping the page you are already on reloads it
  stashView(); if (refresh) viewCache.delete(key);
  const hit = viewCache.get(key), S = screens[view]; curKey = key;
  if (hit) {
    viewCache.delete(key); currentView = view; syncAuth(); main.replaceChildren(...hit.nodes); markNav(view); refreshIcons(); window.scrollTo(0, hit.scroll);
    if (LIVE.has(view) && S?.wire) S.wire(arg);
  } else if (S) { currentView = view; syncAuth(); window.scrollTo(0, 0); main.innerHTML = S.html(arg); markNav(view); refreshIcons(); S.wire && S.wire(arg); }
  else { main.innerHTML = ''; _render(view); }
  document.body.dataset.view = view;
  const path = pathFor(view, arg);
  if (!popping) (location.pathname + location.search === path ? history.replaceState : history.pushState).call(history, {}, '', path);
};
function fromLocation() {
  const p = location.pathname.replace(/\/+$/, '') || '/'; popping = true;
  try {
    for (const [re, view, , parse] of DYN) { const m = p.match(re); if (m) return render(view, parse ? parse(m) : decodeURIComponent(m[1])); }
    const g = p.match(/^\/v\/(\w+)(?:\/([^/]+))?$/); if (g && screens[g[1]]) return render(g[1], g[2] && decodeURIComponent(g[2]));
    const v = Object.keys(ROUTES).find(k => ROUTES[k] === p); render(v || 'notfound');   // unknown address: show the 404 page and keep the URL
  } finally { popping = false; }
}
addEventListener('popstate', fromLocation);
document.querySelector('a.brand')?.addEventListener('click', e => { e.preventDefault(); render('home'); });

/* Roadmap dates: tapping one saves the phase to the phone's calendar (an .ics file that opens in the Calendar app) with reminders. */
function addToCalendar(p) {
  if (!p || !p.date) return;
  const d = new Date(p.date), pad = n => String(n).padStart(2, '0'), ymd = x => `${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}`, nx = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  const t = v => String(v || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, m => '\\' + m);
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Buzzer//Roadmap//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', `UID:${p._id}@buzzer`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, `DTSTART;VALUE=DATE:${ymd(d)}`, `DTEND;VALUE=DATE:${ymd(nx)}`, `SUMMARY:${t('Buzzer: ' + p.title)}`, `DESCRIPTION:${t(p.body)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Buzzer roadmap', 'TRIGGER:-P1D', 'END:VALARM', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Buzzer roadmap', 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'buzzer-' + ymd(d) + '.ics'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  notify('Opening your calendar…');
}
