/* Communities, Discord style: a rail of your communities, a panel with the banner and channels, and the channel itself.
   Phones: rail + panel, tap a channel to open it full screen. Desktop: all three panes side by side.
   Channels: #welcome (about), #posts (the feed), #members. Replaces the older list screens in stage13.js. */
(function () {
  const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const initials = n => String(n).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
  const tint = s => `--h:${hue(s)}`;
  const seenGet = () => { try { return JSON.parse(localStorage.getItem('cmSeen') || '{}'); } catch (_) { return {}; } };
  const seenSet = slug => { const s = seenGet(); s[slug] = Date.now(); try { localStorage.setItem('cmSeen', JSON.stringify(s)); } catch (_) {} };
  const unread = c => { const t = c.lastPostAt ? new Date(c.lastPostAt).getTime() : 0, s = seenGet()[c.slug] || 0; return t > s; };
  const wide = () => matchMedia('(min-width:901px)').matches;
  const CH = [['welcome', 'hand', 'welcome'], ['posts', 'message-square-text', 'posts'], ['members', 'users', 'members']];
  const ago2 = d => { const m = Math.floor((Date.now() - new Date(d)) / 60000); return m < 1 ? 'now' : m < 60 ? m + 'm' : m < 1440 ? Math.floor(m / 60) + 'h' : Math.floor(m / 1440) + 'd'; };

  function createCommunity() {
    if (!needLogin()) return;
    sheet(`<h3 class="sh-title">Create a community</h3><input id="ncName" class="sh-in" maxlength="40" placeholder="Name (e.g. Enyimba Fans)"><input id="ncSport" class="sh-in" maxlength="30" placeholder="Sport (e.g. Football)"><textarea id="ncDesc" class="sh-text" maxlength="300" placeholder="What is this community about?"></textarea><button class="purchase" id="ncGo">Create</button>`);
    $('#ncGo').onclick = async () => { try { const d = await api('/api/communities', 'POST', { name: $('#ncName').value, sport: $('#ncSport').value, description: $('#ncDesc').value }); closeSheets(); sessionStorage.setItem('cmSel', d.community.slug); window.__cmChannel = 'welcome'; render('communities'); } catch (e) { notify(e.message); } };
  }

  /* ---------- channel content (used by the full-screen channel page and the desktop pane) ---------- */
  async function renderChannel(host, slug, ch, info) {
    host.innerHTML = '<div class="feed-loading">Loading…</div>';
    const d = info || await api('/api/communities/' + encodeURIComponent(slug)); const c = d.community;
    if (ch === 'welcome') {
      host.innerHTML = `<div class="dcm-card"><div class="dcm-hash">${ico('hand')}</div><h2>Welcome to ${esc(c.name)}!</h2><p>${c.description ? esc(c.description) : 'This is the start of the community. Say hi and get the conversation going.'}</p></div>
        <div class="dcm-rows"><div>${ico('user-round')}<span>Owner</span><b data-user="${esc(c.owner?.username || '')}">@${esc(c.owner?.username || 'unknown')}</b></div>${c.sport ? `<div>${ico('trophy')}<span>Sport</span><b>${esc(c.sport)}</b></div>` : ''}<div>${ico('users')}<span>Members</span><b>${fmt(c.membersCount)}</b></div><div>${ico('calendar')}<span>Created</span><b>${new Date(c.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</b></div></div>
        <button class="dcm-go" data-ch="posts">${ico('message-square-text')}Open #posts</button>`;
      host.querySelectorAll('[data-user]').forEach(e => e.onclick = () => e.dataset.user && render('user', e.dataset.user));
      host.querySelector('[data-ch]').onclick = () => openChannel(slug, 'posts');
    } else if (ch === 'members') {
      const { members } = await api(`/api/communities/${slug}/members`);
      host.innerHTML = `<div class="dcm-sec">${ico('users')} Members <small>${fmt(c.membersCount)}</small></div>` + members.map(m => `<div class="dcm-mem" data-user="${esc(m.user.username)}">${userAv(m.user, 'sm')}<div><b>${esc(m.user.displayName || m.user.username)}${vb(m.user)}</b><small>@${esc(m.user.username)}</small></div>${m.role === 'owner' ? `<span class="dcm-role">${ico('crown')}Owner</span>` : d.role === 'owner' ? `<button class="dcm-mod" data-mu="${esc(m.user.username)}" aria-label="Manage member">${ico('ellipsis')}</button>` : ''}</div>`).join('');
      host.querySelectorAll('[data-user]').forEach(e => e.onclick = ev => { if (ev.target.closest('.dcm-mod')) return; render('user', e.dataset.user); });
      host.querySelectorAll('.dcm-mod').forEach(b => b.onclick = ev => { ev.stopPropagation(); const un = b.dataset.mu, row = b.closest('.dcm-mem'); sheet(`<div class="sh-group">${item('mbRm', 'user-minus', 'Remove from community', 1)}${item('mbBan', 'ban', 'Remove and ban', 1)}</div>`); const go = async ban => { closeSheets(); const html = row.outerHTML, nx = row.nextSibling; row.remove(); try { await api(`/api/communities/${slug}/members/${encodeURIComponent(un)}${ban ? '?ban=1' : ''}`, 'DELETE'); notify(ban ? 'Member banned' : 'Member removed'); } catch (er) { nx ? nx.before(Object.assign(document.createElement('div'), { innerHTML: html }).firstChild) : host.append(Object.assign(document.createElement('div'), { innerHTML: html }).firstChild); notify(er.message); } }; $('#mbRm').onclick = () => go(false); $('#mbBan').onclick = () => go(true); });
    } else {
      seenSet(slug);
      host.innerHTML = `<button class="dcm-compose" id="dcPost">${userAv(meUser || { username: myName() }, 'sm')}<span>Post in #posts…</span>${ico('square-pen')}</button><div class="dynamic-feed" id="dcFeed"><div class="feed-loading">Loading…</div></div>`;
      $('#dcPost').onclick = () => { if (!needLogin()) return; if (!d.isMember) return notify('Join the community to post'); window.__postCommunity = c._id; window.__postSlug = c.slug; render('create'); };
      try { const { posts } = await api(`/api/communities/${slug}/posts`); const f = $('#dcFeed'); f.innerHTML = posts.length ? posts.map(feedCard).join('') : empty('No posts yet. Start the conversation!'); wireFeed(f);
        if (d.role === 'owner') f.querySelectorAll('article').forEach(a => { const mb = a.querySelector('.more-btn'), pid = mb?.dataset.post; if (!pid || mb.dataset.author === myName()) return; const b = document.createElement('button'); b.type = 'button'; b.className = 'cm-rm-post'; b.innerHTML = `${ico('trash-2')}Remove post`; b.onclick = async ev => { ev.stopPropagation(); if (!await bzConfirm('It will disappear from the community.', { title: 'Remove this post?', okText: 'Remove', danger: true })) return; const nx = a.nextSibling; a.remove(); try { await api(`/api/communities/${slug}/posts/${pid}`, 'DELETE'); notify('Post removed'); } catch (er) { f.insertBefore(a, nx); notify(er.message); } }; a.append(b); }); refreshIcons(); } catch (e) { errBox($('#dcFeed'), e); }
    }
    refreshIcons();
  }
  function openChannel(slug, ch) {
    sessionStorage.setItem('cmSel', slug); window.__cmChannel = ch;
    if (wide() && $('#dcMain')) { document.querySelectorAll('.dc-ch').forEach(b => b.classList.toggle('on', b.dataset.ch === ch)); return renderChannel($('#dcMain'), slug, ch); }
    render('community', slug);
  }

  /* ---------- the Discord style home ---------- */
  screens.communities = {
    html() { return `<div class="dc"><aside class="dc-rail" id="dcRail"></aside><section class="dc-panel" id="dcPanel"><div class="feed-loading">Loading…</div></section><section class="dc-main" id="dcMain"></section></div>`; },
    async wire() {
      let mine = [], sel = sessionStorage.getItem('cmSel') || '__discover', detail = null;
      const rail = $('#dcRail'), panel = $('#dcPanel');
      async function loadMine() { try { mine = token() ? (await api('/api/communities?mine=1')).communities : []; } catch (_) { mine = []; } }
      function drawRail() {
        rail.innerHTML = `<button class="dc-srv dc-home ${sel === '__discover' ? 'on' : ''}" data-s="__discover" aria-label="Discover communities"><span class="dc-ic">${ico('compass')}</span></button><i class="dc-sep"></i>`
          + mine.map(c => `<button class="dc-srv ${sel === c.slug ? 'on' : ''} ${unread(c) && sel !== c.slug ? 'has-new' : ''}" data-s="${esc(c.slug)}" aria-label="${esc(c.name)}" style="${tint(c.slug)}"><span class="dc-ic">${c.imageUrl ? `<img src="${esc(c.imageUrl)}" alt="">` : esc(initials(c.name))}</span></button>`).join('')
          + `<button class="dc-srv dc-add" id="dcAdd" aria-label="Create a community"><span class="dc-ic">${ico('plus')}</span></button>`;
        rail.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { sel = b.dataset.s; sessionStorage.setItem('cmSel', sel); window.__cmChannel = 'welcome'; drawRail(); drawPanel(); });
        $('#dcAdd').onclick = createCommunity; refreshIcons();
      }
      async function discover() {
        panel.innerHTML = `<div class="dcp-disc"><h2>Discover</h2><p>Find teams, leagues and fan groups to join.</p><div class="dcp-search">${ico('search')}<input id="dcDq" placeholder="Search communities" autocomplete="off"></div><div id="dcDl"><div class="feed-loading">Loading…</div></div><button class="dcm-go" id="dcNew">${ico('plus')}Create your own</button></div>`;
        $('#dcNew').onclick = createCommunity; if (wide()) $('#dcMain').innerHTML = `<div class="dcm-empty">${ico('compass')}<h3>Find your people</h3><p>Pick a community on the left, or create one for your club or friends.</p></div>`;
        let timer; const list = async () => {
          const q = $('#dcDq')?.value.trim() || ''; const host = $('#dcDl'); if (!host) return;
          try { const { communities } = await api('/api/communities?' + (q ? 'q=' + encodeURIComponent(q) : '')); const mineSet = new Set(mine.map(m => m.slug));
            host.innerHTML = communities.length ? communities.map(c => `<div class="dcp-row" data-s="${esc(c.slug)}"><span class="dc-ic" style="${tint(c.slug)}">${c.imageUrl ? `<img src="${esc(c.imageUrl)}" alt="">` : esc(initials(c.name))}</span><div><b>${esc(c.name)}</b><small>${esc(c.sport)}${c.sport ? ' · ' : ''}${fmt(c.membersCount)} members</small></div>${mineSet.has(c.slug) ? `<span class="dcp-in">${ico('check')}</span>` : `<button class="dcp-join" data-j="${esc(c.slug)}">Join</button>`}</div>`).join('') : empty(q ? 'No communities match that.' : 'No communities yet. Create the first one!');
            host.querySelectorAll('[data-s]').forEach(e => e.onclick = ev => { if (ev.target.closest('[data-j]')) return; sel = e.dataset.s; sessionStorage.setItem('cmSel', sel); window.__cmChannel = 'welcome'; drawRail(); drawPanel(); });
            host.querySelectorAll('[data-j]').forEach(b => b.onclick = async () => { if (!needLogin()) return; b.disabled = true; try { await api(`/api/communities/${b.dataset.j}/join`, 'POST'); notify('Joined'); await loadMine(); drawRail(); list(); } catch (e) { notify(e.message); b.disabled = false; } });
            refreshIcons();
          } catch (e) { errBox(host, e); }
        };
        $('#dcDq').oninput = () => { clearTimeout(timer); timer = setTimeout(list, 300); }; list(); refreshIcons();
      }
      async function drawPanel() {
        if (sel === '__discover') return discover();
        panel.innerHTML = '<div class="feed-loading">Loading…</div>';
        let d; try { d = await api('/api/communities/' + encodeURIComponent(sel)); } catch (e) { sel = '__discover'; sessionStorage.removeItem('cmSel'); drawRail(); return discover(); }
        detail = d; const c = d.community, member = d.isMember, h = hue(c.slug), ch = window.__cmChannel || 'welcome';
        panel.innerHTML = `<div class="dcp-banner" style="${tint(c.slug)}">${c.imageUrl ? `<img src="${esc(c.imageUrl)}" alt="">` : `<span>${esc(initials(c.name))}</span>`}</div>
          <div class="dcp-head"><h2>${esc(c.name)}${c.owner && c.owner.username ? '' : ''}</h2><button class="dcp-info" id="dcInfo" aria-label="Community info">${ico('chevron-right')}</button></div>
          <div class="dcp-meta">${fmt(c.membersCount)} Members <i>•</i> ${esc(c.sport || 'Public')}</div>
          <div class="dcp-actions">${member ? `<button class="dcp-search" id="dcSearchBtn">${ico('search')}<span>Search</span></button><button class="dcp-sq" id="dcInvite" aria-label="Invite">${ico('user-plus')}</button>` : `<button class="dcp-joinbig" id="dcJoin">${ico('plus')}Join community</button>`}</div>
          <div class="dcp-find" id="dcFind" hidden><div class="dcp-search-in">${ico('search')}<input id="dcQ" placeholder="Search #posts" autocomplete="off"><button id="dcQx" aria-label="Close search">${ico('x')}</button></div><div id="dcQr"></div></div>
          <div id="dcChannels"><div class="dcp-rule"></div><button class="dcp-cat" id="dcCat">START HERE ${ico('chevron-down')}</button><div class="dcp-chs" id="dcChs">${CH.map(([k, i, n]) => `<button class="dc-ch ${wide() && ch === k ? 'on' : ''}" data-ch="${k}">${ico('hash')}<span>${n}</span>${k === 'posts' && unread(c) ? '<em></em>' : ''}${k === 'posts' ? `<small>${fmt(c.postsCount || 0)}</small>` : ''}</button>`).join('')}</div></div>`;
        panel.querySelectorAll('.dc-ch').forEach(b => b.onclick = () => openChannel(c.slug, b.dataset.ch));
        $('#dcCat').onclick = () => { $('#dcChs').hidden = !$('#dcChs').hidden; $('#dcCat').classList.toggle('shut', $('#dcChs').hidden); };
        $('#dcInfo').onclick = () => {
          sheet(`<div class="dcm-sheet"><span class="dc-ic big" style="${tint(c.slug)}">${c.imageUrl ? `<img src="${esc(c.imageUrl)}" alt="">` : esc(initials(c.name))}</span><h3>${esc(c.name)}</h3><p>${c.description ? esc(c.description) : 'No description yet.'}</p><div class="dcm-rows"><div>${ico('user-round')}<span>Owner</span><b>@${esc(c.owner?.username || 'unknown')}</b></div><div>${ico('users')}<span>Members</span><b>${fmt(c.membersCount)}</b></div></div>${d.earn ? (() => { const e = d.earn, n = e.next, pct = n ? Math.min(100, Math.round(Math.min(e.members / n.members, e.posts / n.posts) * 100)) : 100; return `<div class="dcm-earn">${ico('coins')}<div><b>Owner rewards</b><small>${n ? `Next: +${n.bonus} points at ${n.members} members and ${n.posts} posts` : 'You have unlocked every reward tier'}</small><div class="k-bar"><i style="width:${pct}%"></i></div><small>${fmt(e.members)} members · ${fmt(e.posts)} posts</small></div></div>`; })() : ''}${d.role === 'owner' ? `<button class="dcm-img" id="dcEdit">${ico('pencil')}Edit community</button><button class="dcm-img" id="dcImg">${ico('image-plus')}Change community image</button><input type="file" id="dcImgF" accept="image/*" hidden><button class="dcm-leave" id="dcDel">Delete community</button>` : ''}${member && d.role !== 'owner' ? `<button class="dcm-leave" id="dcLeave">Leave community</button>` : ''}</div>`); refreshIcons();
          $('#dcImg')?.addEventListener('click', () => $('#dcImgF').click());
          $('#dcEdit')?.addEventListener('click', () => {
            sheet(`<h3 class="sh-title">Edit community</h3><input id="ceN" class="sh-in" maxlength="40" value="${esc(c.name)}" placeholder="Community name"><input id="ceS" class="sh-in" maxlength="30" value="${esc(c.sport || '')}" placeholder="Sport (optional)"><textarea id="ceD" class="sh-text" maxlength="300" placeholder="What is this community about?">${esc(c.description || '')}</textarea><button class="purchase" id="ceSave">Save changes</button>`);
            $('#ceSave').onclick = async () => { const body = { name: $('#ceN').value, sport: $('#ceS').value, description: $('#ceD').value }; try { const r = await api('/api/communities/' + c.slug, 'PATCH', body); Object.assign(c, { name: r.community.name, sport: r.community.sport, description: r.community.description }); closeSheets(); notify('Community updated'); const h = $('.dcp-head h2'); if (h) h.textContent = c.name; const m = $('.dcp-meta'); if (m) m.innerHTML = `${fmt(c.membersCount)} Members <i>•</i> ${esc(c.sport || 'Public')}`; drawRail(); } catch (er) { notify(er.message); } };
          });
          $('#dcDel')?.addEventListener('click', async () => { if (!await bzConfirm('All its posts and members will be removed. This cannot be undone.', { title: `Delete ${c.name}?`, okText: 'Delete', danger: true })) return; try { await api('/api/communities/' + c.slug, 'DELETE'); closeSheets(); notify('Community deleted'); sel = '__discover'; sessionStorage.setItem('cmSel', sel); await loadMine(); drawRail(); drawPanel(); } catch (er) { notify(er.message); } });
          $('#dcImgF')?.addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; const fd = new FormData(); fd.append('file', f); notify('Uploading image…'); try { const r = await fetch('/api/uploads/community/' + encodeURIComponent(c.slug), { method: 'POST', headers: headers(false), body: fd }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `Upload failed (${r.status}). Try a smaller JPG or PNG.`); closeSheets(); notify('Community image updated'); await loadMine(); drawRail(); drawPanel(); } catch (er) { notify(er.message); } });
          $('#dcLeave')?.addEventListener('click', async () => { if (!await bzConfirm('You can join again any time.', { title: `Leave ${c.name}?`, okText: 'Leave', danger: true })) return; try { await api(`/api/communities/${c.slug}/leave`, 'DELETE'); closeSheets(); notify('You left'); sel = '__discover'; sessionStorage.setItem('cmSel', sel); await loadMine(); drawRail(); drawPanel(); } catch (er) { notify(er.message); } });
        };
        $('#dcJoin')?.addEventListener('click', async () => { if (!needLogin()) return; try { await api(`/api/communities/${c.slug}/join`, 'POST'); notify('Joined'); await loadMine(); drawRail(); drawPanel(); } catch (e) { notify(e.message); } });
        $('#dcInvite')?.addEventListener('click', () => { const url = location.origin + '/c/' + c.slug; if (navigator.share) navigator.share({ title: c.name, url }).catch(() => {}); else navigator.clipboard?.writeText(url).then(() => notify('Invite link copied')); });
        $('#dcSearchBtn')?.addEventListener('click', () => { $('#dcFind').hidden = false; $('#dcChannels').hidden = true; $('#dcQ').focus(); });
        const closeFind = () => { $('#dcFind').hidden = true; $('#dcChannels').hidden = false; $('#dcQ').value = ''; $('#dcQr').innerHTML = ''; };
        $('#dcQx').onclick = closeFind; let qt;
        $('#dcQ').oninput = () => { clearTimeout(qt); qt = setTimeout(async () => { const q = $('#dcQ').value.trim(), host = $('#dcQr'); if (!q) return host.innerHTML = ''; try { const { posts } = await api(`/api/communities/${c.slug}/posts?q=${encodeURIComponent(q)}`); host.innerHTML = posts.length ? posts.map(p => `<button class="dcp-hit" data-p="${p._id}"><b>${esc(p.author?.username || 'member')}</b><span>${esc((p.text || '').slice(0, 90))}</span><small>${ago2(p.createdAt)}</small></button>`).join('') : '<div class="dcp-nohit">Nothing found</div>'; host.querySelectorAll('[data-p]').forEach(b => b.onclick = () => render('post', b.dataset.p)); } catch (e) { host.innerHTML = `<div class="dcp-nohit">${esc(e.message)}</div>`; } }, 300); };
        if (wide()) renderChannel($('#dcMain'), c.slug, ch, d);
        refreshIcons();
      }
      await loadMine(); if (sel !== '__discover' && !mine.find(m => m.slug === sel) && !wide()) { /* viewing a community you have not joined is fine */ }
      if (!mine.length && !sessionStorage.getItem('cmSel')) sel = '__discover'; else if (sel === '__discover' && mine.length && !sessionStorage.getItem('cmSel')) { /* start on discover only if nothing was picked */ }
      drawRail(); drawPanel();
    }
  };

  /* ---------- a channel opened full screen (phones, and direct /c/slug links) ---------- */
  screens.community = {
    html() { return `<div class="dcc"><div class="dcc-top"><button class="round bare" id="back" aria-label="Back">${ico('arrow-left')}</button><div class="dcc-title"><b id="dccT">…</b><small id="dccS"></small></div><span></span></div><div id="dccBody" class="dcc-body"><div class="feed-loading">Loading…</div></div></div>`; },
    async wire(slug) {
      const ch = window.__cmChannel || 'posts'; window.__cmChannel = null;
      $('#back').onclick = () => { sessionStorage.setItem('cmSel', slug); window.__cmChannel = ch; if (history.length > 1) back(); else render('communities'); };
      let d; try { d = await api('/api/communities/' + encodeURIComponent(slug)); } catch (e) { return showNotFound(); }
      if (currentView !== 'community') return;
      $('#dccT').innerHTML = `${ico('hash')}${esc(ch)}`; $('#dccS').textContent = d.community.name; refreshIcons();
      if (!d.isMember && ch === 'posts') { const b = document.createElement('div'); b.className = 'dcm-joinbar'; b.innerHTML = `<span>You are not in this community yet</span><button id="dccJoin">Join</button>`; $('#dccBody').before(b); $('#dccJoin').onclick = async () => { if (!needLogin()) return; try { await api(`/api/communities/${slug}/join`, 'POST'); notify('Joined'); render('community', slug); } catch (e) { notify(e.message); } }; }
      await renderChannel($('#dccBody'), slug, ch, d);
    }
  };
})();
