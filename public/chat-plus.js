(() => {
  const $1 = s => document.querySelector(s), phone = () => matchMedia('(max-width: 899px)').matches;
  const key = () => 'bzChat:' + (localStorage.getItem('buzzerId') || '');
  const all = () => { try { return JSON.parse(localStorage.getItem(key())) || {}; } catch { return {}; } };
  const get = u => all()[u] || {};
  const set = (u, v) => { try { const a = all(); a[u] = { ...a[u], ...v }; localStorage.setItem(key(), JSON.stringify(a)); } catch {} };
  const open = (html, low) => { const d = document.createElement('div'); d.className = 'cp' + (low ? ' low' : ''); d.innerHTML = html; document.body.append(d); return d; };
  const closeAll = () => document.querySelectorAll('.cp:not(.call)').forEach(e => e.remove());
  addEventListener('popstate', closeAll);

  // Crop (drag a box on the photo) and caption before sending
  window.bzPhotoEditor = file => new Promise(done => {
    const src = URL.createObjectURL(file), img = new Image();
    img.onerror = () => { notify('That photo could not be opened'); done(null); };
    img.onload = () => {
      const d = open(`<div class="cp-row"><button data-x>Cancel</button><button data-r>Reset crop</button></div><div class="cp-mid"><canvas></canvas></div><div class="cp-row"><input maxlength="1000" placeholder="Add a caption…"><button data-s style="flex:0">Send</button></div>`);
      const c = d.querySelector('canvas'), g = c.getContext('2d'), k = Math.min(1, 1600 / Math.max(img.width, img.height));
      c.width = img.width * k; c.height = img.height * k;
      let box = null, from = null;
      const draw = () => { g.drawImage(img, 0, 0, c.width, c.height); if (!box) return; g.strokeStyle = '#fff'; g.lineWidth = c.width / 150; g.strokeRect(...box); };
      const at = e => { const r = c.getBoundingClientRect(), f = (n, m) => Math.max(0, Math.min(m, n)); return [f((e.clientX - r.left) * c.width / r.width, c.width), f((e.clientY - r.top) * c.height / r.height, c.height)]; };
      if (file.type !== 'image/gif') {
        c.onpointerdown = e => { from = at(e); c.setPointerCapture(e.pointerId); };
        c.onpointermove = e => { if (!from) return; const [x, y] = at(e); box = [Math.min(x, from[0]), Math.min(y, from[1]), Math.abs(x - from[0]), Math.abs(y - from[1])]; draw(); };
        c.onpointerup = c.onpointercancel = () => { from = null; };
      }
      draw();
      const end = v => { d.remove(); URL.revokeObjectURL(src); done(v); };
      d.querySelector('[data-x]').onclick = () => end(null);
      d.querySelector('[data-r]').onclick = () => { box = null; draw(); };
      d.querySelector('[data-s]').onclick = () => {
        const caption = d.querySelector('input').value.trim();
        if (!box || box[2] < 20 || box[3] < 20) return end({ file, caption });
        const o = document.createElement('canvas'); o.width = box[2] / k; o.height = box[3] / k;
        o.getContext('2d').drawImage(img, box[0] / k, box[1] / k, o.width, o.height, 0, 0, o.width, o.height);
        o.toBlob(b => end({ file: new File([b], 'photo.jpg', { type: 'image/jpeg' }), caption }), 'image/jpeg', .9);
      };
    };
    img.src = src;
  });

  // Tap a photo to preview it
  document.addEventListener('click', e => {
    const a = e.target.closest('.bub-photo'); if (!a) return;
    e.preventDefault(); e.stopPropagation();
    const d = open('<div><button>Close</button></div><div class="cp-mid"><img alt="Photo"></div>');
    d.querySelector('img').src = a.href; d.querySelector('button').onclick = () => d.remove();
  }, true);

  function menu(items) {
    const d = open(items.map((x, i) => `<button data-i="${i}">${x[0]}</button>`).join('') + '<button data-i="-1">Close</button>', true);
    d.onclick = e => { const b = e.target.closest('button'); if (!b) return; d.remove(); items[b.dataset.i]?.[1](); };
  }

  async function backgrounds(u) {
    let items; try { ({ items } = await api('/api/messages/backgrounds')); } catch (e) { return notify(e.message); }
    let pick = get(u).bg || '';
    const d = open(`<b>Background</b><div class="cp-grid">${[{ name: 'None', url: '' }, ...items].map((b, i) => `<button data-i="${i}">${esc(b.name)}</button>`).join('')}</div><div class="cp-row"><button data-p>Preview</button><button data-a>Apply</button><button data-x>Close</button></div>`, true);
    const list = [{ url: '' }, ...items];
    d.querySelectorAll('[data-i]').forEach(b => { const url = list[b.dataset.i].url; if (url) b.style.backgroundImage = `url("${url}")`; b.classList.toggle('on', url === pick); b.onclick = () => { pick = url; d.querySelectorAll('[data-i]').forEach(x => x.classList.toggle('on', x === b)); }; });
    d.querySelector('[data-p]').onclick = () => { const v = open('<div class="cp-mid"></div><button>Back</button>'); if (pick) v.style.background = `url("${pick}") center/cover`; v.querySelector('button').onclick = () => v.remove(); };
    d.querySelector('[data-a]').onclick = () => { set(u, { bg: pick }); d.remove(); notify('Background applied'); };
    d.querySelector('[data-x]').onclick = () => d.remove();
  }

  async function media(u) {
    try {
      const { messages } = await api('/api/messages/with/' + encodeURIComponent(u));
      const pics = messages.filter(m => m.kind === 'image'), links = messages.flatMap(m => (m.text || '').match(/https?:\/\/\S+/g) || []);
      const d = open(`<button>Close</button><div class="cp-grid">${pics.map(m => `<a class="bub-photo" href="${esc(m.imageUrl)}"><img src="${esc(m.imageUrl)}" style="width:100%;aspect-ratio:1;object-fit:cover"></a>`).join('')}</div>${links.map(l => `<a href="${esc(l)}" target="_blank" rel="noopener noreferrer">${esc(l)}</a>`).join('')}${pics.length || links.length ? '' : '<p>No photos or links yet.</p>'}`, true);
      d.querySelector('button').onclick = () => d.remove();
    } catch (e) { notify(e.message); }
  }

  function search() {
    const h = $1('#chHead'); if (!h || h.querySelector('input')) return;
    const i = document.createElement('input'); i.placeholder = 'Search this chat'; h.append(i); i.focus();
    i.oninput = () => document.querySelectorAll('#chLog .bub').forEach(b => { b.style.display = b.textContent.toLowerCase().includes(i.value.toLowerCase()) ? '' : 'none'; });
  }

  async function options(u) {
    const s = get(u);
    let st; try { st = await api('/api/chat/settings/' + encodeURIComponent(u)); } catch (e) { st = null; }
    const save = async v => { try { await api('/api/chat/settings/' + encodeURIComponent(u), 'POST', v); notify('Saved'); } catch (e) { notify(e.message); } };
    const timers = [['Off', 0], ['24 hours', 86400], ['7 days', 604800], ['90 days', 7776000]];
    menu([
      ...(st ? [
        ['Voice call', () => bzCall(u, false)],
        ['Video call', () => bzCall(u, true)],
        [st.muted ? 'Unmute notifications' : 'Mute notifications', () => save({ muted: !st.muted })],
        ['Disappearing messages: ' + (timers.find(t => t[1] === st.ttl) || timers[0])[0], () => menu(timers.map(t => [t[0], () => save({ ttl: t[1] })]))]
      ] : []),
      ['View profile (block or report)', () => render('user', u)],
      ['Media and links', () => media(u)],
      ['Background', () => backgrounds(u)],
      ['Set nickname', () => { const n = prompt('Nickname (leave empty to remove)', s.nick || ''); if (n !== null) { set(u, { nick: n.trim().slice(0, 30) }); render('chat', u); } }],
      ['Search', search],
      [s.archived ? 'Unarchive' : 'Archive', () => { set(u, { archived: !s.archived }); render('messages'); }],
      ['Clear conversation', () => { if (confirm('Clear this chat on this phone?')) { set(u, { cleared: Date.now() }); render('chat', u); } }]
    ]);
  }

  function chat() {
    const u = window.__chat, h = $1('#chHead'), log = $1('#chLog'); if (!u || !h || !log) return;
    const s = get(u), name = h.querySelector('.ph-name b');
    if (name && s.nick && name.dataset.nick !== s.nick) { name.dataset.nick = s.nick; name.textContent = s.nick; }
    if (name && !h.querySelector('#cpMore')) { const b = document.createElement('button'); b.id = 'cpMore'; b.className = 'round bare'; b.textContent = '⋯'; b.setAttribute('aria-label', 'Chat options'); b.onclick = () => options(u); h.append(b); }
    const bg = s.bg ? `url("${s.bg}") center / cover fixed` : '';
    if (log.dataset.bg !== bg) { log.dataset.bg = bg; log.style.background = bg; log.style.minHeight = bg ? '80dvh' : ''; }
    if (s.cleared) log.querySelectorAll('.bub[data-mid]').forEach(b => { if (parseInt(b.dataset.mid.slice(0, 8), 16) * 1000 < s.cleared) b.remove(); });
  }

  // Chat list: swipe left to delete, right to mark unread
  let showArchived = false;
  function inbox() {
    const list = $1('#mList'); if (!list) return;
    let archived = 0;
    list.querySelectorAll('.cv').forEach(row => {
      const u = row.dataset.id || row.dataset.u, s = get(u), last = row.querySelector('.cv-t small'), sig = last?.textContent || '';
      if (s.archived) archived++;
      const hide = (s.deleted !== undefined && s.deleted === sig) || !!s.archived !== showArchived;
      row.style.display = hide ? 'none' : '';
      const title = row.querySelector('.cv-t b'); if (s.nick && title && title.textContent !== s.nick) title.textContent = s.nick;
      if (last) last.style.fontWeight = s.unread ? '800' : '';
      if (row.dataset.cp) return; row.dataset.cp = 1;
      let x = null, y = 0, dx = 0;
      row.addEventListener('touchstart', e => { x = e.touches[0].clientX; y = e.touches[0].clientY; dx = 0; }, { passive: true });
      row.addEventListener('touchmove', e => { const mx = e.touches[0].clientX - x; if (Math.abs(mx) < Math.abs(e.touches[0].clientY - y)) return; dx = Math.max(-100, Math.min(100, mx)); row.style.transform = `translateX(${dx}px)`; }, { passive: true });
      row.addEventListener('touchend', () => {
        row.style.transform = '';
        if (dx < -70 && confirm('Delete this chat from your list on this phone?')) { set(u, { deleted: sig }); inbox(); }
        else if (dx > 70) { set(u, { unread: !get(u).unread }); inbox(); }
      });
      row.addEventListener('click', () => set(u, { unread: false }));
    });
    let t = list.querySelector('#cpArch');
    if (!archived && !showArchived) return t?.remove();
    if (!t) { t = document.createElement('button'); t.id = 'cpArch'; t.className = 'ct'; t.onclick = () => { showArchived = !showArchived; inbox(); }; list.prepend(t); }
    const label = showArchived ? '← Back to chats' : `Archived (${archived})`; if (t.textContent !== label) t.textContent = label;
  }

  let queued = false;
  new MutationObserver(() => { if (queued || !phone()) return; queued = true; requestAnimationFrame(() => { queued = false; if (currentView === 'chat') chat(); if (currentView === 'messages') inbox(); }); })
    .observe(document.getElementById('main') || document.body, { childList: true, subtree: true });

  // All screens are registered now, so restore the page the address bar points to
  if (/^\/(messages|inbox|v)(\/|$)/.test(location.pathname)) fromLocation();
})();
