/* Core network pipeline, URL sanitizer, feature-flag UI toggle, and offline draft outbox.
   Keeps the existing UI intact while removing stacked window.fetch monkey-patches and server-side regex rewriting. */
(function () {
  'use strict';

  /* ---- Safe URL sanitizer (blocks javascript:, data:, vbscript:) ---- */
  window.safeUrl = function safeUrl(u, allowBlob) {
    const s = String(u == null ? '' : u).trim();
    if (!s) return '';
    if (s.startsWith('/') && !s.startsWith('//')) return s;
    if (allowBlob && s.startsWith('blob:')) return s;
    try {
      const parsed = new URL(s, location.origin);
      return (parsed.protocol === 'https:' || parsed.protocol === 'http:') ? parsed.href : '';
    } catch (_) {
      return '';
    }
  };

  /* ---- Single consolidated fetch interceptor pipeline ---- */
  const nativeFetch = window.fetch.bind(window);
  const hooks = [];
  window.bzFetchHook = function bzFetchHook(hook) {
    if (hook && (typeof hook.before === 'function' || typeof hook.after === 'function')) hooks.push(hook);
  };
  window.fetch = async function patchedFetch(input, init) {
    let url = input, opts = init;
    for (const h of hooks) {
      if (typeof h.before === 'function') {
        try {
          const next = h.before(url, opts);
          if (next) { if (next.url !== undefined) url = next.url; if (next.opts !== undefined) opts = next.opts; }
        } catch (_) {}
      }
    }
    const res = await nativeFetch(url, opts);
    for (const h of hooks) {
      if (typeof h.after === 'function') {
        try { h.after(url, opts, res); } catch (_) {}
      }
    }
    return res;
  };

  /* ---- Feature flags (replaces regex-stripping in services/gate.js) ---- */
  const style = document.createElement('style');
  style.id = 'bz-feature-flags';
  style.textContent = 'html.no-mod-apps [data-view="apps"],html.no-mod-apps [data-go="apps"],html.no-mod-apps [data-r="apps"],html.no-mod-apps [data-t="apps"],html.no-mod-apps a[href="/apps"]{display:none!important}';
  document.head.appendChild(style);
  document.documentElement.classList.add('no-mod-apps'); // default off until /api/features confirms enabled
  window.bzFeatures = { modApps: false };
  nativeFetch('/api/features')
    .then(r => r.ok ? r.json() : null)
    .then(f => {
      if (!f) return;
      window.bzFeatures = f;
      document.documentElement.classList.toggle('no-mod-apps', !f.modApps);
    })
    .catch(() => {});

  /* ---- Lightweight IndexedDB offline outbox for posts & comments ---- */
  const DB_NAME = 'buzzer-outbox', STORE = 'queue';
  function openDb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('No IndexedDB'));
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true }); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function enqueue(url, method, body) {
    try {
      const db = await openDb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).add({ url, method, body, at: Date.now() });
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      if (typeof window.notify === 'function') window.notify('Saved offline — will send when back online');
      return true;
    } catch (_) { return false; }
  }
  async function flushOutbox() {
    const t = localStorage.getItem('buzzerToken');
    if (!t || !navigator.onLine) return;
    let db;
    try { db = await openDb(); } catch (_) { return; }
    const items = await new Promise(resolve => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });
    if (!items.length) return;
    let sent = 0;
    for (const item of items) {
      try {
        const r = await nativeFetch(item.url, {
          method: item.method || 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t },
          body: typeof item.body === 'string' ? item.body : JSON.stringify(item.body)
        });
        if (r.ok || (r.status >= 400 && r.status < 500)) {
          await new Promise(resolve => {
            const tx = db.transaction(STORE, 'readwrite');
            tx.objectStore(STORE).delete(item.id);
            tx.oncomplete = resolve;
            tx.onerror = resolve;
          });
          if (r.ok) sent++;
        }
      } catch (_) { break; }
    }
    if (sent && typeof window.notify === 'function') window.notify(`Synced ${sent} offline draft${sent === 1 ? '' : 's'}`);
  }
  window.bzOutbox = { enqueue, flush: flushOutbox };
  addEventListener('online', () => { flushOutbox().catch(() => {}); });
  setTimeout(() => { flushOutbox().catch(() => {}); }, 5000);
})();
