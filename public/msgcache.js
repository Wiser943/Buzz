// Show chats instantly from memory when you come back, then refresh quietly
(() => {
  const cache = new Map(), real = api, show = render;
  let navAt = 0;
  render = window.render = (...a) => { navAt = Date.now(); return show(...a); };
  addEventListener('popstate', () => { navAt = Date.now(); }, true);
  api = window.api = async (url, method = 'GET', body) => {
    const isChat = /^\/api\/messages\/(conversations|with\/|groups\/)/.test(url);
    if (method !== 'GET') { const d = await real(url, method, body); if (url.startsWith('/api/messages') || url.startsWith('/api/chat/')) cache.clear(); return d; }
    if (!isChat) return real(url, method, body);
    const key = token() + url, hit = cache.get(key);
    const load = async () => { const d = await real(url); cache.set(key, d); return d; };
    if (!hit || Date.now() - navAt > 800) return load();
    navAt = 0;
    const view = currentView, path = location.pathname, old = JSON.stringify(hit);
    load().then(d => {
      const box = document.querySelector('#chBar textarea, #chBar input[type=text], #chInput');
      if (JSON.stringify(d) !== old && currentView === view && location.pathname === path && !box?.value) show(view, view === 'chat' ? window.__chat : undefined, false);
    }).catch(() => {});
    return structuredClone(hit);
  };
})();
