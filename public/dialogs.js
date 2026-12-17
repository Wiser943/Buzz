/* Buzzer dialogs: custom replacements for the browser's confirm() and prompt().
   const ok = await bzConfirm('This cannot be undone.', { title: 'Delete this post?', okText: 'Delete', danger: true });
   const v  = await bzPrompt('Home line-up', 'Messi, Alvarez', { title: 'Edit line-up' });   // string, or null if cancelled */
(function () {
  if (window.bzConfirm) return;
  const css = `
  .bzd-back{position:fixed;inset:0;z-index:9000;display:grid;place-items:center;padding:20px;background:rgba(0,0,0,.62);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:bzdFade .15s ease-out}
  .bzd{width:min(360px,100%);padding:22px 20px 16px;border-radius:24px;background:#17181a;border:1px solid #2a2d31;color:#f2f4f5;box-shadow:0 24px 60px rgba(0,0,0,.6);animation:bzdPop .18s cubic-bezier(.2,.9,.3,1.2);font-family:inherit}
  .bzd-ico{display:grid;place-items:center;width:46px;height:46px;margin:0 auto 12px;border-radius:50%;background:rgba(247,25,72,.14);color:#ff4d6d}
  .bzd-ico.info{background:rgba(24,217,120,.14);color:#18d978}
  .bzd-ico svg{width:24px;height:24px}
  .bzd h3{margin:0;text-align:center;font-size:18px;font-weight:800;line-height:1.3}
  .bzd p{margin:8px 4px 0;text-align:center;font-size:14.5px;line-height:1.5;color:#a7adb1;overflow-wrap:anywhere;white-space:pre-line}
  .bzd input,.bzd textarea{width:100%;margin-top:14px;padding:12px 14px;border-radius:12px;border:1px solid #2f3337;background:#0c0d0e;color:#fff;font:inherit;outline:0}
  .bzd input:focus,.bzd textarea:focus{border-color:#5b6167}
  .bzd-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:20px}
  .bzd-actions button{height:46px;border-radius:23px;font:inherit;font-weight:700;font-size:15px;cursor:pointer;border:0}
  .bzd-cancel{background:#26292d;color:#e8eaeb}.bzd-cancel:active{background:#30343a}
  .bzd-ok{background:#fff;color:#000}.bzd-ok.danger{background:#f71948;color:#fff}.bzd-ok:active{opacity:.85}
  .bzd-actions button:focus-visible{outline:2px solid #18d978;outline-offset:2px}
  @keyframes bzdFade{from{opacity:0}to{opacity:1}}@keyframes bzdPop{from{opacity:0;transform:scale(.94) translateY(6px)}to{opacity:1;transform:none}}
  @media(prefers-reduced-motion:reduce){.bzd-back,.bzd{animation:none}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const WARN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>';
  const ASK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4.5M12 17.5h.01"/></svg>';
  let seq = 0;
  function dialog({ title, message, okText, cancelText, danger, input, value }) {
    return new Promise(resolve => {
      const id = 'bzd' + (++seq), prev = document.activeElement, back = document.createElement('div');
      back.className = 'bzd-back';
      back.innerHTML = `<div class="bzd" role="${input ? 'dialog' : 'alertdialog'}" aria-modal="true" aria-labelledby="${id}t" ${message ? `aria-describedby="${id}m"` : ''}>
        <div class="bzd-ico ${danger ? '' : 'info'}">${danger ? WARN : ASK}</div><h3 id="${id}t">${esc(title)}</h3>${message ? `<p id="${id}m">${esc(message)}</p>` : ''}
        ${input ? `<input id="${id}i" value="${esc(value || '')}" autocomplete="off" aria-label="${esc(title)}">` : ''}
        <div class="bzd-actions"><button type="button" class="bzd-cancel">${esc(cancelText || 'Cancel')}</button><button type="button" class="bzd-ok ${danger ? 'danger' : ''}">${esc(okText || 'OK')}</button></div></div>`;
      document.body.appendChild(back);
      const ok = back.querySelector('.bzd-ok'), cancel = back.querySelector('.bzd-cancel'), field = back.querySelector('input');
      const done = v => { document.removeEventListener('keydown', key, true); back.remove(); try { prev && prev.focus && prev.focus(); } catch (_) {} resolve(v); };
      const key = e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(input ? null : false); }
        else if (e.key === 'Enter' && (field ? e.target === field : e.target !== cancel)) { e.preventDefault(); done(input ? field.value : true); }
        else if (e.key === 'Tab') { const f = [field, cancel, ok].filter(Boolean), i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus(); }
      };
      document.addEventListener('keydown', key, true);
      ok.onclick = () => done(input ? field.value : true); cancel.onclick = () => done(input ? null : false);
      back.addEventListener('mousedown', e => { if (e.target === back) done(input ? null : false); });
      (field || (danger ? cancel : ok)).focus(); if (field) field.select();
    });
  }
  window.bzConfirm = (message, o = {}) => dialog({ title: o.title || 'Are you sure?', message, okText: o.okText, cancelText: o.cancelText, danger: !!o.danger });
  window.bzPrompt = (message, value = '', o = {}) => dialog({ title: o.title || message, message: o.title ? message : '', okText: o.okText || 'Save', cancelText: o.cancelText, input: true, value });
})();
