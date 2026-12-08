/* Reels: full-screen vertical video feed (swipe up/down). Opened from the More menu or the Home chips. */
(function () {
  const E = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  window.openReels = function () {
    document.getElementById('reelsLayer')?.remove();
    const layer = document.createElement('div'); layer.id = 'reelsLayer';
    layer.innerHTML = '<div class="reel-top"><button id="reelClose" aria-label="Close">✕</button><button id="reelMute" aria-label="Sound">🔇</button></div><div class="reels-scroll" id="reelScroll"></div>';
    document.body.append(layer); document.body.style.overflow = 'hidden';
    const sc = layer.querySelector('#reelScroll'); let muted = true, cursor = null, busy = false, done = false, count = 0;
    const saver = () => window.buzzerSaver && window.buzzerSaver.on();
    const close = () => { io.disconnect(); layer.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', key); };
    const key = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', key);
    layer.querySelector('#reelClose').onclick = close;
    layer.querySelector('#reelMute').onclick = e => { muted = !muted; e.currentTarget.textContent = muted ? '🔇' : '🔊'; sc.querySelectorAll('video').forEach(v => { v.muted = muted; }); };
    const io = new IntersectionObserver(es => es.forEach(en => {
      const v = en.target.querySelector('video'); if (!v) return;
      if (en.isIntersecting) { v.preload = 'auto'; v.muted = muted; v.play().catch(() => {}); if (en.target === sc.lastElementChild) more(); } else v.pause();
    }), { root: sc, threshold: 0.7 });
    function card(p) {
      const d = document.createElement('section'); d.className = 'reel';
      const src = (p.media || [])[0] || '';
      d.innerHTML = `<video src="${E(src)}" loop playsinline muted preload="${count < 2 && !saver() ? 'metadata' : 'none'}"></video>
        <div class="reel-info"><b>@${E(p.author?.username || 'member')}</b><p>${E(p.text || '')}</p></div>
        <div class="reel-act"><button class="r-like ${p.liked ? 'on' : ''}" aria-label="Like">⚡</button><small>${p.likes || 0}</small><button class="r-cm" aria-label="Comments">💬</button><small>${p.comments || 0}</small><button class="r-sh" aria-label="Share">➤</button></div>`;
      const v = d.querySelector('video'); v.onclick = () => v.paused ? v.play().catch(() => {}) : v.pause();
      const lk = d.querySelector('.r-like'), n = lk.nextElementSibling;
      lk.onclick = async () => { if (!localStorage.getItem('buzzerToken')) { close(); return authOpen('login'); } try { const r = await api('/api/posts/' + p._id + '/like', 'POST', {}); const on = r && typeof r.liked === 'boolean' ? r.liked : !lk.classList.contains('on'); lk.classList.toggle('on', on); n.textContent = (typeof r.likes === 'number' ? r.likes : Math.max(0, (+n.textContent || 0) + (on ? 1 : -1))); } catch (e) { notify(e.message); } };
      d.querySelector('.r-cm').onclick = () => { close(); render('post', p._id); };
      d.querySelector('.r-sh').onclick = () => { const url = location.origin + '/post/' + p._id; navigator.share ? navigator.share({ title: 'Buzzer reel', url }).catch(() => {}) : navigator.clipboard?.writeText(url).then(() => notify('Link copied')); };
      count++; io.observe(d); return d;
    }
    async function more() {
      if (busy || done) return; busy = true;
      try {
        const r = await fetch('/api/posts/reels' + (cursor ? '?before=' + encodeURIComponent(cursor) : ''), { headers: localStorage.getItem('buzzerToken') ? { Authorization: 'Bearer ' + localStorage.getItem('buzzerToken') } : {} });
        const d = await r.json(); if (!r.ok) throw new Error(d.error || 'Could not load reels');
        d.reels.forEach(p => sc.append(card(p))); cursor = d.next; if (!d.next) done = true;
        if (!sc.children.length) sc.innerHTML = '<section class="reel"><div style="color:#9da5a2;text-align:center;padding:30px">No videos yet.<br>Post a video to start the feed!</div></section>';
      } catch (e) { if (!sc.children.length) sc.innerHTML = `<section class="reel"><div style="color:#9da5a2;padding:30px">${E(e.message)}</div></section>`; }
      busy = false;
    }
    more();
  };
})();
