(() => {
  const wide = () => matchMedia('(min-width: 1000px)').matches;
  let last = 0, rows = '';

  // Desktop chat like X: icon rail, chat list column, conversation or "Start Conversation"
  let term = '', onlyUnread = false, list = [];
  const newChat = () => render('newChat');
  function draw(box) {
    const html = list.filter(c => c.user && (!onlyUnread || c.unread) && (c.user.username + ' ' + (c.user.displayName || '')).toLowerCase().includes(term))
      .map(c => `<button data-u="${esc(c.user.username)}">${userAv(c.user)}<span><b>${esc(c.user.displayName || c.user.username)}</b><small>${c.mine ? 'You: ' : ''}${esc(c.lastMessage || '')}</small></span>${c.unread ? `<i>${c.unread}</i>` : ''}</button>`).join('') || '<p>No chats here yet.</p>';
    if (html === rows) return;
    rows = box.querySelector('.xl-rows').innerHTML = html;
    box.querySelectorAll('[data-u]').forEach(b => b.onclick = () => render('chat', b.dataset.u));
  }
  async function pane() {
    const on = wide() && ['chat', 'messages', 'groupChat', 'newChat'].includes(currentView) && !!token();
    let box = document.getElementById('cpList'), empty = document.getElementById('xEmpty');
    document.body.classList.toggle('x-chat', on);
    if (!on) { box?.remove(); empty?.remove(); return; }
    if (!box) {
      box = document.createElement('aside'); box.id = 'cpList';
      box.innerHTML = `<div class="xl-head"><button data-new aria-label="New chat">${ico('message-circle-plus')}</button><b>Chat</b><button data-lock aria-label="Chat lock">${ico('lock')}</button><button data-filter>All ▾</button></div><input type="search" placeholder="Search"><div class="xl-rows"></div>`;
      document.body.append(box); refreshIcons(); last = 0; rows = '';
      box.querySelector('[data-new]').onclick = newChat;
      box.querySelector('[data-lock]').onclick = setLock;
      box.querySelector('[data-filter]').onclick = e => { onlyUnread = !onlyUnread; e.target.textContent = onlyUnread ? 'Unread ▾' : 'All ▾'; draw(box); };
      box.querySelector('input').oninput = e => { term = e.target.value.toLowerCase(); draw(box); };
    }
    if (currentView === 'messages' && !empty) {
      empty = document.createElement('div'); empty.id = 'xEmpty';
      empty.innerHTML = `<div>${ico('message-circle')}</div><h2>Start Conversation</h2><p>Choose from your existing conversations,<br>or start a new one.</p><button>New chat</button>`;
      document.body.append(empty); refreshIcons(); empty.querySelector('button').onclick = newChat;
    } else if (currentView !== 'messages') empty?.remove();
    box.querySelectorAll('[data-u]').forEach(b => b.classList.toggle('on', currentView === 'chat' && b.dataset.u === window.__chat));
    if (Date.now() - last < 15000) return;
    last = Date.now();
    try { list = (await api('/api/messages/conversations')).conversations; draw(box); } catch { }
  }

  // Optional chat passcode: a screen lock for this device (messages are not end-to-end encrypted)
  const LOCK = () => 'bzLock:' + (localStorage.getItem('buzzerUsername') || '');
  const hash = async v => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))].map(x => x.toString(16).padStart(2, '0')).join('');
  let unlocked = false;
  async function setLock() {
    const v = prompt(localStorage.getItem(LOCK()) ? 'New 4-digit passcode (leave empty to turn the lock off)' : 'Choose a 4-digit passcode for your chats');
    if (v === null) return;
    if (!v) localStorage.removeItem(LOCK()); else if (/^\d{4}$/.test(v)) localStorage.setItem(LOCK(), await hash(v)); else return notify('Use exactly 4 digits');
    unlocked = true; notify(v ? 'Chat lock on' : 'Chat lock off');
  }
  function guard() {
    const inChat = ['chat', 'messages', 'groupChat'].includes(currentView) && !!token();
    let g = document.getElementById('xLock');
    if (!inChat) { unlocked = false; return g?.remove(); }
    if (unlocked || g || !localStorage.getItem(LOCK())) return;
    g = document.createElement('div'); g.id = 'xLock';
    g.innerHTML = `<div>${ico('lock')}</div><h2>Enter Passcode</h2><p>Enter your passcode to open your chats on this device.</p><input type="password" inputmode="numeric" maxlength="4" aria-label="Passcode"><button data-f>Forgot passcode</button><button data-b>Back to home</button>`;
    document.body.append(g); refreshIcons();
    const i = g.querySelector('input'); i.focus();
    i.oninput = async () => { if (i.value.length < 4) return; if (await hash(i.value) === localStorage.getItem(LOCK())) { unlocked = true; g.remove(); } else { i.value = ''; notify('Wrong passcode'); } };
    g.querySelector('[data-b]').onclick = () => { g.remove(); render('home'); };
    g.querySelector('[data-f]').onclick = () => { if (!confirm('This signs you out and removes the chat lock. Continue?')) return; localStorage.removeItem(LOCK()); localStorage.removeItem('buzzerToken'); location.href = '/'; };
  }
  setInterval(guard, 250);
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
