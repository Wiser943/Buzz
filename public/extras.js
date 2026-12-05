/* Extras: push alert settings (window.buzzerPush) and the mobile "More" menu. */
(function () {
  const KEY = 'buzzerPushTopics';
  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const topics = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (_) { return []; } };
  const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map(c => c.charCodeAt(0))); };
  async function setTopics(list) {
    if (!supported()) throw new Error('Alerts are not supported on this browser. On iPhone, add Buzzer to your Home Screen first.');
    const k = await (await fetch('/api/push/key')).json();
    if (!k.key) throw new Error('Alerts are not switched on for this site yet.');
    const reg = await navigator.serviceWorker.ready; let s = await reg.pushManager.getSubscription();
    if (!list.length) {
      if (s) { await fetch('/api/push/unsubscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: s.endpoint }) }).catch(() => {}); await s.unsubscribe().catch(() => {}); }
      localStorage.setItem(KEY, '[]'); return [];
    }
    if (Notification.permission === 'default') await Notification.requestPermission();
    if (Notification.permission !== 'granted') throw new Error('Notifications are blocked. Allow them for this site in your browser settings.');
    if (!s) s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(k.key) });
    const h = { 'Content-Type': 'application/json' }; const t = localStorage.getItem('buzzerToken'); if (t) h.Authorization = 'Bearer ' + t;
    const r = await fetch('/api/push/subscribe', { method: 'POST', headers: h, body: JSON.stringify({ subscription: s.toJSON(), topics: list }) });
    const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Could not turn on alerts.');
    localStorage.setItem(KEY, JSON.stringify(list)); return list;
  }
  window.buzzerPush = {
    supported, topics,
    has: t => topics().includes(t) && supported() && Notification.permission === 'granted',
    async toggle(t) { const cur = topics(), next = cur.includes(t) ? cur.filter(x => x !== t) : [...cur, t]; await setTopics(next); return next.includes(t); }
  };

  /* ---------- More menu ---------- */
  const E = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const go = [['apps', 'smartphone', 'Mod Apps'], ['learn', 'book-open', 'Learn'], ['labs', 'flask-conical', 'Labs'], ['games', 'gamepad-2', 'Games'], ['sports', 'trophy', 'Sports'], ['music', 'music', 'Music'], ['communities', 'users', 'Communities'], ['opportunities', 'briefcase', 'Opportunities'], ['settings', 'settings', 'Settings']];
  const links = [['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/about', 'About'], ['/dmca', 'DMCA'], ['/contact', 'Contact']];
  function openMore() {
    const alerts = ['apps', 'matches'].map(t => `<button class="more-alert" data-t="${t}"><span>${t === 'apps' ? 'New mod apps' : 'Match alerts (kickoff & results)'}</span><i class="more-sw ${window.buzzerPush.has(t) ? 'on' : ''}"></i></button>`).join('');
    sheet(`<h3 class="sh-title">More</h3><div class="more-grid">${go.map(([v, i, n]) => `<button class="more-item" data-go="${v}"><i data-lucide="${i}"></i><span>${n}</span></button>`).join('')}</div><div class="more-sec">Alerts</div>${alerts}<div class="more-links">${links.map(([h, n]) => `<a href="${h}">${n}</a>`).join('')}</div>`);
    document.querySelectorAll('.more-item').forEach(b => b.onclick = () => { closeSheets(); render(b.dataset.go); });
    document.querySelectorAll('.more-alert').forEach(b => b.onclick = async () => {
      try { const on = await window.buzzerPush.toggle(b.dataset.t); b.querySelector('.more-sw').classList.toggle('on', on); notify(on ? 'Alerts turned on' : 'Alerts turned off'); }
      catch (e) { notify(e.message); }
    });
  }
  function mount() {
    const bar = document.querySelector('.top-actions'); if (!bar || document.getElementById('moreBtn')) return;
    const b = document.createElement('button'); b.className = 'icon-btn m-only'; b.id = 'moreBtn'; b.title = 'More'; b.setAttribute('aria-label', 'More'); b.innerHTML = '<i data-lucide="layout-grid"></i>';
    b.onclick = openMore; bar.insertBefore(b, bar.firstChild);
    window.lucide?.createIcons?.();
  }
  window.openMore = openMore;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
