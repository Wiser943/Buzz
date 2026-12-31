/* Buzzer profile UI
   1) Hero card   – big photo, role chip, name (comes first on every profile)
   2) Detail view – opened by the small round Subscribe button on the hero
                    (stats, Follow / Messages, content tiles, plan card, social dock)
   3) Plan sheet  – Yearly / Weekly picker (mock: nothing is charged yet)
   Loaded after screens.js. Uses its globals: $, ico, esc, fmt, vb, userAv, sheet, closeSheets, render, token, authOpen, notify. */

/* ---------- social links ----------
   MOCK for now: every profile shows the four buttons and tapping one only shows a toast.
   When users can save their own links, set PF_SOCIALS_MOCK = false and send
   user.socials = { instagram: 'handle', x: 'handle', youtube: 'handle', tiktok: 'handle' }
   from /api/profile. Only the platforms a user filled in will show, and they open in a new tab. */
const PF_SOCIALS_MOCK = false;
const PF_SOCIALS = [
  { k: 'instagram', label: 'Instagram', base: 'https://instagram.com/', svg: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1.1" fill="currentColor" stroke="none"/>' },
  { k: 'x', label: 'X', base: 'https://x.com/', svg: '<path d="M4.5 4.5l15 15M19.5 4.5l-15 15"/>' },
  { k: 'youtube', label: 'YouTube', base: 'https://youtube.com/@', svg: '<rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10 9.4v5.2l4.5-2.6z" fill="currentColor" stroke="none"/>' },
  { k: 'tiktok', label: 'TikTok', base: 'https://tiktok.com/@', svg: '<path d="M14 4v10.2a3.6 3.6 0 1 1-3.6-3.6"/><path d="M14 4c.3 2.3 1.8 3.8 4.2 4.1"/>' }
];
const pfSocialList = u => PF_SOCIALS
  .map(s => ({ ...s, handle: PF_SOCIALS_MOCK ? u.username : String(u.socials?.[s.k] || '').replace(/^@/, '').trim() }))
  .filter(s => s.handle);
const pfDock = (u, own) => {
  const list = pfSocialList(u);
  if (!list.length) return own ? `<nav class="pf-dock pf-dock-empty" aria-label="Social links"><button type="button" class="pf-addsoc" data-addsoc>${ico('plus')}Add your social links</button></nav>` : '';
  return `<nav class="pf-dock" aria-label="Social links">${list.map(s => `<button type="button" class="pf-soc" data-soc="${s.k}" aria-label="${s.label}: @${esc(s.handle)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${s.svg}</svg></button>`).join('')}</nav>`;
};
const pfWireDock = (root, u) => root.querySelectorAll('[data-soc]').forEach(b => b.onclick = () => {
  const s = pfSocialList(u).find(x => x.k === b.dataset.soc); if (!s) return;
  if (PF_SOCIALS_MOCK) return notify(`${s.label} link goes here (preview)`);
  window.open(s.base + encodeURIComponent(s.handle), '_blank', 'noopener,noreferrer');
});

/* ---------- hero (the first thing on every profile) ---------- */
const pfRole = u => [window.karmaLevelName ? karmaLevelName(u.karma || 0) : 'Newbie', 'shield-half'];
function pfHero(u, own, withBack) {
  const nm = u.displayName || u.username || 'Buzzer member', [role, icon] = pfRole(u), bio = (u.bio || '').trim();
  const photo = u.avatarUrl ? `<img src="${esc(u.avatarUrl)}" alt="">` : `<div class="pf-ph">${esc(nm[0].toUpperCase())}</div>`;
  const chip = own ? `<button type="button" class="pf-chip pf-chip-btn" id="pfKarma" aria-label="Open karma and achievements">${ico(icon)}${role}${ico('chevron-right')}</button>` : `<span class="pf-chip">${ico(icon)}${role}</span>`;
  const bioBtn = bio || own ? `<button type="button" class="pf-bio-btn" id="pfBioBtn" aria-expanded="false" aria-controls="pfBio" aria-label="Show bio">${ico('chevron-down')}</button>` : '';
  const bioBox = bio || own ? `<div class="pf-bio" id="pfBio" hidden>${bio ? esc(bio) : 'No bio yet. <button type="button" class="pf-bio-add" id="pfBioAdd">Add one</button>'}</div>` : '';
  return `<section class="pf-hero${withBack ? ' pf-full' : ''}${own ? ' pf-own' : ''}" id="pfHero"><div class="pf-photo">${photo}</div><button type="button" class="pf-wheel" id="pfSub" aria-label="Profile card">${ico('sparkles')}</button>${withBack ? `<button type="button" class="pf-back" id="pfBack" aria-label="Back">${ico('arrow-left')}</button>` : ''}${own ? `<button type="button" class="pf-cam" id="addAv" aria-label="Edit profile">${ico('pencil')}</button>` : ''}<div class="pf-info">${chip}<h2>${esc(nm)}${vb(u)}</h2><p class="pf-handle"><span>@${esc(u.username || '')}</span>${bioBtn}</p>${bioBox}</div></section>`;
}
/* getCtx() is called when the button is tapped, so the detail view always shows fresh numbers */
function pfBindHero(getCtx) {
  const b = $('#pfSub'); if (b) b.onclick = () => pfOpenDetail(getCtx());
  $('#pfKarma')?.addEventListener('click', () => render('karma'));
  const t = $('#pfBioBtn'), box = $('#pfBio');
  if (t && box) t.onclick = () => { const open = box.hidden; box.hidden = !open; t.setAttribute('aria-expanded', open); t.classList.toggle('open', open); t.setAttribute('aria-label', open ? 'Hide bio' : 'Show bio'); };
  $('#pfBioAdd')?.addEventListener('click', () => render('profileEdit'));
}

/* ---------- detail view (opened by the Subscribe wheel) ---------- */
function pfCloseDetail() {
  document.getElementById('pfDetail')?.remove(); document.body.classList.remove('pf-open', 'no-scroll');
  document.removeEventListener('keydown', pfKey);
}
const pfKey = e => { if (e.key === 'Escape' && !document.querySelector('.bz-layer')) pfCloseDetail(); };

function pfOpenDetail(c) {
  pfCloseDetail();
  const u = c.user || {}, st = c.stats || { followers: 0, following: 0 }, own = !!c.own;
  const nm = u.displayName || u.username || 'Buzzer member';
  const tag = u.bio ? (u.bio.length > 90 ? u.bio.slice(0, 87) + '…' : u.bio) : `Joined ${u.createdAt ? new Date(u.createdAt).getFullYear() : new Date().getFullYear()} · ${u.karma || 0} Karma`;
  const following = !own && c.isFollowing && c.isFollowing();
  const l = document.createElement('div'); l.className = 'pf-detail'; l.id = 'pfDetail'; l.setAttribute('role', 'dialog'); l.setAttribute('aria-modal', 'true'); l.setAttribute('aria-label', nm + ' – profile card');
  l.innerHTML = `
  <div class="pf-d-head">
    <div class="pf-d-top"><button type="button" class="pf-round" id="pdMenu" aria-label="Menu">${ico('menu')}</button><button type="button" class="pf-round pf-lit" id="pdClose" aria-label="Close">${ico('x')}</button></div>
    <div class="pf-d-row">
      <div class="pf-stat"><b id="pdFo">${fmt(st.followers)}</b><small>followers</small></div>
      <button type="button" class="pf-ring" id="pdRing" aria-label="View profile">${userAv(u)}</button>
      <div class="pf-stat"><b>${fmt(st.following)}</b><small>following</small></div>
    </div>
    <h3 class="pf-d-name">${esc(nm)}${vb(u)}</h3>
    <p class="pf-d-tag">${esc(tag)}</p>
    <div class="pf-d-actions">
      ${own ? `<button type="button" class="pf-btn" id="pdMain">${ico('square-pen')}Edit profile</button>` : `<button type="button" class="pf-btn" id="pdMain">${ico(following ? 'user-check' : 'user-plus')}${following ? 'Following' : 'Follow'}</button>`}
      <button type="button" class="pf-btn" id="pdMsg">${ico('message-circle')}Messages</button>
    </div>
  </div>
  ${pfDock(u, own)}`;
  document.body.append(l); document.body.classList.add('pf-open', 'no-scroll'); refreshIcons();
  document.addEventListener('keydown', pfKey);
  const q = id => l.querySelector(id);
  q('#pdClose').onclick = q('#pdRing').onclick = pfCloseDetail;
  q('#pdMenu').onclick = () => c.menu && c.menu();
  q('.pf-d-head').addEventListener('click', e => { if (!e.target.closest('button,a')) pfCloseDetail(); });   // tapping the card itself opens the full profile
  q('#pdMsg').onclick = () => { if (!token()) return authOpen('login'); pfCloseDetail(); own ? render('messages') : render('chat', u.username); };
  q('#pdMain').onclick = async () => {
    if (own) { pfCloseDetail(); return render('profileEdit'); }
    const b0 = q('#pdMain'); if (b0 && c.isFollowing) { const want = !c.isFollowing(); b0.innerHTML = `${ico(want ? 'user-check' : 'user-plus')}${want ? 'Following' : 'Follow'}`; refreshIcons(); const fo0 = c.followers && c.followers(); if (fo0 != null) q('#pdFo').textContent = fmt(fo0 + (want ? 1 : -1)); }
    const on = await c.toggleFollow(); const b = q('#pdMain'); if (!b) return;
    b.innerHTML = `${ico(on ? 'user-check' : 'user-plus')}${on ? 'Following' : 'Follow'}`; refreshIcons();
    const fo = c.followers && c.followers(); if (fo != null) q('#pdFo').textContent = fmt(fo);
  };
  l.addEventListener('click', e => { if (e.target === l) pfCloseDetail(); });   // tap the empty area to close
  pfWireDock(l, u); l.querySelector('[data-addsoc]')?.addEventListener('click', () => { pfCloseDetail(); render('profileEdit'); });
}

/* any navigation closes the detail view */
{ const _r = render; render = function (...a) { pfCloseDetail(); return _r.apply(this, a); }; }
/* kept for safety: tapping a nav button closes it too */
document.addEventListener('click', e => { if (e.target.closest?.('.nav-item,.tab-item') && document.getElementById('pfDetail')) pfCloseDetail(); });
