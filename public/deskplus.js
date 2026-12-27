(() => {
  const wide = () => matchMedia('(min-width: 1000px) and (hover: hover)').matches;
  let last = 0, rows = '';

  // Two-pane chat: conversation list on the left, open chat on the right
  async function pane() {
    const on = wide() && currentView === 'chat' && !!token(), main = document.querySelector('.main-content');
    let box = document.getElementById('cpList');
    document.body.classList.toggle('two-pane', on);
    if (!on || !main) return box?.remove();
    if (!box) { box = document.createElement('aside'); box.id = 'cpList'; document.body.append(box); last = 0; rows = ''; }
    const r = main.getBoundingClientRect();
    Object.assign(box.style, { left: r.left + 'px', top: Math.max(r.top, 0) + 'px' });
    box.querySelectorAll('[data-u]').forEach(b => b.classList.toggle('on', b.dataset.u === window.__chat));
    if (Date.now() - last < 15000) return;
    last = Date.now();
    try {
      const { conversations } = await api('/api/messages/conversations');
      const html = '<b>Chats</b>' + conversations.filter(c => c.user).map(c => `<button data-u="${esc(c.user.username)}">${userAv(c.user)}<span><b>${esc(c.user.displayName || c.user.username)}</b><small>${esc(c.lastMessage || '')}</small></span>${c.unread ? `<i>${c.unread}</i>` : ''}</button>`).join('');
      if (html === rows) return;
      rows = box.innerHTML = html;
      box.querySelectorAll('[data-u]').forEach(b => b.onclick = () => render('chat', b.dataset.u));
    } catch { }
  }
  setInterval(pane, 500);

  // Drag and drop, or paste, a picture into the open chat or composer
  const target = () => [...document.querySelectorAll('#chBar input[type=file], #main input[type=file]')].find(i => /image/.test(i.accept));
  function give(e, files) {
    const image = [...(files || [])].find(f => f.type.startsWith('image/')), input = target();
    if (!image || !input || document.querySelector('.cp.pe')) return false;
    e.preventDefault();
    const data = new DataTransfer(); data.items.add(image); input.files = data.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  addEventListener('paste', e => give(e, e.clipboardData?.files));
  addEventListener('dragover', e => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  addEventListener('drop', e => { if (e.dataTransfer?.files.length && !give(e, e.dataTransfer.files)) e.preventDefault(); });

  // Keyboard shortcuts
  const help = () => {
    const d = document.createElement('div'); d.className = 'cp sheet';
    d.innerHTML = '<div class="sh-box"><b>Keyboard shortcuts</b>' + [['/', 'Search'], ['N', 'New post'], ['J / K', 'Next / previous post'], ['Esc', 'Close window'], ['?', 'This list']].map(([k, t]) => `<div class="px-row">${t}<b>${k}</b></div>`).join('') + '</div>';
    d.onclick = e => { if (e.target === d) d.remove(); }; document.body.append(d);
  };
  addEventListener('keydown', e => {
    if (e.key === 'Escape') { const open = [...document.querySelectorAll('.cp:not(.call):not(.pe)')].pop(); if (open) open.remove(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || !wide() || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable || document.querySelector('.cp')) return;
    if (e.key === '/') { const s = [...document.querySelectorAll('input[type=search], input[placeholder^="Explore"], input[placeholder^="Search"]')].find(i => i.offsetParent); if (s) { e.preventDefault(); s.focus(); } }
    else if (e.key === 'n') document.querySelector('[data-view="create"]')?.click();
    else if (e.key === '?') help();
    else if (e.key === 'j' || e.key === 'k') {
      const posts = [...document.querySelectorAll('#main article.feed-post')], tops = posts.map(p => p.getBoundingClientRect().top - 80);
      const i = e.key === 'j' ? tops.findIndex(t => t > 5) : tops.findLastIndex(t => t < -5);
      if (i >= 0) scrollBy({ top: tops[i], behavior: 'smooth' });
    }
  });
})();
