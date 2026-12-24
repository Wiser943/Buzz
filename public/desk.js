(() => {
  const desk = () => matchMedia('(min-width: 901px) and (hover: hover)').matches;
  let card, show, hide, target, seq = 0;
  const close = () => { seq++; clearTimeout(show); clearTimeout(hide); card?.remove(); card = target = null; };
  const later = () => { clearTimeout(show); clearTimeout(hide); hide = setTimeout(close, 250); };

  async function open(el) {
    const n = ++seq, name = el.dataset.user;
    let d; try { d = await api('/api/profile/' + encodeURIComponent(name)); } catch { return; }
    if (n !== seq || !el.isConnected) return;
    card?.remove();
    const u = d.user, st = d.stats || {}, own = name.toLowerCase() === String(myName()).toLowerCase() && !!token();
    let on = !!d.isFollowing;
    card = document.createElement('div'); card.className = 'hc';
    card.innerHTML = `<div class="pf-d-head"><div class="pf-d-row"><div class="pf-stat"><b data-f>${fmt(st.followers || 0)}</b><small>followers</small></div><button class="pf-ring" data-view>${userAv(u)}</button><div class="pf-stat"><b>${fmt(st.following || 0)}</b><small>following</small></div></div><h3 class="pf-d-name">${esc(u.displayName || u.username)}${vb(u)}</h3><p class="pf-d-tag">${esc((u.bio || '@' + u.username).slice(0, 90))}</p><div class="pf-d-actions"><button class="pf-btn" data-main>${own ? 'Edit profile' : on ? 'Following' : 'Follow'}</button><button class="pf-btn" data-msg>Messages</button></div></div>`;
    document.body.append(card); refreshIcons();
    // Open towards the centre: names near the right edge grow the card leftwards
    const r = el.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight, vw = document.documentElement.clientWidth;
    const x = r.left + w > vw - 12 ? r.right - w : r.left;
    const y = r.bottom + h + 8 > innerHeight && r.top > h + 8 ? r.top - h - 6 : r.bottom + 6;
    card.style.left = Math.max(12, Math.min(x, vw - w - 12)) + scrollX + 'px';
    card.style.top = y + scrollY + 'px';
    card.onmouseenter = () => clearTimeout(hide); card.onmouseleave = later;
    card.querySelector('[data-view]').onclick = () => { close(); render('user', name); };
    card.querySelector('[data-msg]').onclick = () => { if (!token()) return authOpen('login'); close(); own ? render('messages') : render('chat', u.username); };
    const main = card.querySelector('[data-main]');
    main.onclick = async () => {
      if (own) { close(); return render('profileEdit'); }
      if (!token()) return authOpen('login');
      main.disabled = true;
      try { await api(`/api/profile/${encodeURIComponent(name)}/follow`, on ? 'DELETE' : 'POST'); on = !on; main.textContent = on ? 'Following' : 'Follow'; bustCache('user', 'profile'); }
      catch (e) { notify(e.message); } finally { main.disabled = false; }
    };
  }
  document.addEventListener('mouseover', e => {
    const el = e.target.closest?.('[data-user]');
    if (!desk() || !el || !el.dataset.user || el === target) return;
    clearTimeout(show); clearTimeout(hide); target = el; show = setTimeout(() => open(el), 450);
  });
  document.addEventListener('mouseout', e => { if (target && target.contains(e.target) && !target.contains(e.relatedTarget)) { later(); target = null; } });
  addEventListener('scroll', close, { passive: true }); addEventListener('popstate', close);
  document.addEventListener('click', e => { if (card && !card.contains(e.target)) close(); }, true);

  // Related posts in the right sidebar while a post is open: shared hashtags or same author first
  let shown = '', busy = false;
  const tags = t => (String(t || '').toLowerCase().match(/#\w+/g) || []);
  async function related() {
    const id = document.body.dataset.view === 'post' && location.pathname.split('/')[2], bar = document.getElementById('rightbar');
    if (!bar) return;
    if (!id || !desk()) { bar.querySelector('.rel')?.remove(); shown = ''; return; }
    if (busy || (shown === id && bar.querySelector('.rel'))) return;
    busy = true;
    try {
      const [{ post }, { posts }] = await Promise.all([api('/api/posts/' + id), api('/api/posts?limit=50')]);
      const text = p => [p.title, p.body, p.text, p.content].filter(Boolean).join(' ');
      const mine = new Set(tags(text(post)));
      const score = p => tags(text(p)).filter(t => mine.has(t)).length * 2 + (p.author?.username === post.author?.username ? 1 : 0);
      const top = posts.filter(p => p._id !== id && text(p)).sort((a, b) => score(b) - score(a)).slice(0, 4);
      bar.querySelector('.rel')?.remove();
      const box = document.createElement('div'); box.className = 'rel';
      box.innerHTML = `<b>${top.some(score) ? 'Related posts' : 'More posts'}</b>` + top.map(p => `<button data-p="${p._id}"><small>@${esc(p.author?.username || '')}</small>${esc(text(p).slice(0, 80))}</button>`).join('');
      box.querySelectorAll('[data-p]').forEach(b => b.onclick = () => render('post', b.dataset.p));
      if (top.length && location.pathname.endsWith(id)) { bar.prepend(box); shown = id; }
      else shown = '';
    } catch { } finally { busy = false; }
  }
  setInterval(related, 1000);
})();
