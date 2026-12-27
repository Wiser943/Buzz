// Counts how long each feed post is on screen, to personalise the feed
(() => {
  const time = new Map(), STEP = 500;
  let sending = false;
  function sample() {
    if (document.hidden || !token() || currentView !== 'home' || document.querySelector('.cp')) return;
    document.querySelectorAll('article.feed-post').forEach(a => {
      const id = a.querySelector('[data-open]')?.dataset.open; if (!id) return;
      const r = a.getBoundingClientRect(), seen = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
      if (r.height && seen >= Math.min(r.height, innerHeight) * 0.5) time.set(id, (time.get(id) || 0) + STEP);
    });
  }
  async function flush() {
    if (sending || !time.size || !token()) return;
    const items = [...time].slice(0, 40).map(([id, ms]) => ({ id, ms }));
    items.forEach(x => time.delete(x.id)); sending = true;
    try { await api('/api/posts/views', 'POST', { items }); } catch {} finally { sending = false; }
  }
  setInterval(sample, STEP);
  setInterval(flush, 8000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
})();
