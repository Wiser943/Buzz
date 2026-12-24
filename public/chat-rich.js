/* ===== Rich chat UI shared by DM (stage9.js) and group chat (stage18.js) =====
   Bubbles, long-press / right-click action sheet, voice notes, replies, pin, edit, delete, forward, select mode. */
(() => {
  'use strict';
  const REACTS = ['👍', '🎉', '🔥', '🤠', '💯', '🤔', '😭', '❤️', '😂', '👎', '😢'];
  const MORE = ['😮', '🙏', '👏', '😍', '🤣', '😡', '👀', '✅'];
  const fmtDur = s => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const randBars = n => Array.from({ length: n }, () => 5 + Math.round(Math.random() * 18));
  const waveCache = new Map();
  const bars = (id, n) => { if (!waveCache.has(id)) waveCache.set(id, randBars(n)); return waveCache.get(id); };
  window.bzMsgCache = window.bzMsgCache || new Map();
  const remember = m => { if (m && m._id) window.bzMsgCache.set(String(m._id), m); return m; };
  window.bzRemember = list => (list || []).forEach(remember);

  /* ---------- bubble markup ---------- */
  function waveHTML(heights, playedTo) {
    return heights.map((h, i) => `<i style="height:${h}px" class="${playedTo != null && i < playedTo ? 'on' : ''}"></i>`).join('');
  }
  function bzBubble(m, me, opts = {}) {
    remember(m);
    const mine = String(m.sender?._id ?? m.sender) === String(me);
    const removed = !!m.deletedForAll;
    const senderLabel = opts.group && !mine ? `<span class="bub-n" data-u="${esc(m.sender?.username || '')}">${esc(m.sender?.displayName || m.sender?.username || 'Member')}</span>` : '';
    const pin = m.pinned ? `<i class="bub-pin" aria-label="Pinned">${ico('pin')}</i>` : '';
    const reply = !removed && m.replyTo ? `<div class="bub-reply"><b>${esc(m.replyTo.name || 'Message')}</b><span>${esc((m.replyTo.text || 'Message').slice(0, 80))}</span></div>` : '';
    const grouped = Object.entries((m.reactions || []).reduce((a, x) => { a[x.emoji] = (a[x.emoji] || 0) + 1; return a; }, {}));
    const reacts = grouped.length ? `<div class="bub-reacts">${grouped.map(([e, c]) => `<span>${e}${c > 1 ? c : ''}</span>`).join('')}</div>` : '';
    const edited = !removed && m.edited ? `<i class="bub-edited">edited</i>` : '';
    let body;
    if (removed) body = `<i class="bub-removed">${ico('ban')}${mine ? 'You deleted this message' : 'This message was deleted'}</i>`;
    else if (m.kind === 'audio') {
      const h = bars(String(m._id), 26);
      body = `<div class="bub-audio" data-dur="${m.duration || 0}" data-heights="${h.join(',')}"><button class="bub-play" aria-label="Play voice message">${ico('play')}</button><div class="bub-wave">${waveHTML(h)}</div><small class="bub-time">${fmtDur(m.duration)}</small><audio preload="none" src="${esc(m.audioUrl)}"></audio></div>`;
    } else if (m.kind === 'image') body = `<a class="bub-photo" href="${esc(m.imageUrl)}" target="_blank" rel="noopener noreferrer"><img src="${esc(m.imageUrl)}" alt="Photo" loading="lazy" draggable="false"></a>${m.text ? `<span class="bub-text bub-cap">${esc(m.text)}</span>` : ''}`;
    else body = `<span class="bub-text">${esc(m.text)}</span>`;
    const time = new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `<div data-mid="${m._id}" data-kind="${m.kind || 'text'}" class="bub ${mine ? 'me' : ''}${removed ? ' removed' : ''}${m.pinned ? ' pinned' : ''}">${pin}${senderLabel}${reply}${body}${edited}${reacts}<small>${time}</small></div>`;
  }
  window.bzBubble = bzBubble;

  function bzWireAudios(root) {
    root.querySelectorAll('.bub-audio:not([data-wired])').forEach(w => {
      w.dataset.wired = '1';
      const audio = w.querySelector('audio'), btn = w.querySelector('.bub-play'), wave = [...w.querySelectorAll('.bub-wave i')], dur = w.querySelector('.bub-time'), total = +w.dataset.dur || 0;
      const reset = () => { btn.innerHTML = ico('play'); refreshIcons(); wave.forEach(x => x.classList.remove('on')); dur.textContent = fmtDur(total); };
      btn.onclick = () => {
        document.querySelectorAll('audio').forEach(a => { if (a !== audio) a.pause(); });
        if (audio.paused) audio.play().catch(() => notify('Could not play this voice message')); else audio.pause();
      };
      audio.onplay = () => { btn.innerHTML = ico('pause'); refreshIcons(); };
      audio.onpause = reset; audio.onended = () => { audio.currentTime = 0; reset(); };
      audio.ontimeupdate = () => { if (!audio.duration) return; const cut = Math.round((audio.currentTime / audio.duration) * wave.length); wave.forEach((x, i) => x.classList.toggle('on', i < cut)); dur.textContent = fmtDur(audio.currentTime); };
    });
  }
  window.bzWireAudios = bzWireAudios;

  /* ---------- pinned-message banner ---------- */
  function bzSetPinBanner(el, msg, onJump) {
    if (!el) return;
    if (!msg || msg.deletedForAll) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = `${ico('pin')}<span>${esc(msg.kind === 'audio' ? '🎤 Voice message' : msg.kind === 'image' ? '📷 Photo' : (msg.text || '').slice(0, 70))}</span>`;
    refreshIcons();
    el.onclick = () => onJump && onJump(msg._id);
  }
  window.bzSetPinBanner = bzSetPinBanner;

  /* ---------- forward ---------- */
  async function bzForwardSheet(m) {
    closeSheets();
    sheet(`<h3 class="sh-title">Forward message</h3><div id="fwdList"><div class="feed-loading">Loading…</div></div>`);
    try {
      const { conversations } = await api('/api/messages/conversations');
      const list = conversations.filter(c => true);
      $('#fwdList').innerHTML = list.length ? list.map(c => `<button class="ct" data-k="${c.isGroup ? 'g' : 'u'}" data-id="${c.isGroup ? c.id : esc(c.user.username)}">${c.isGroup ? (window.groupAv ? window.groupAv('sm') : ico('users')) : userAv(c.user, 'sm')}<span><b>${esc(c.isGroup ? c.name : (c.user.displayName || c.user.username))}</b></span></button>`).join('') : '<div class="feed-empty">No conversations yet.</div>';
      document.querySelectorAll('#fwdList .ct').forEach(b => b.onclick = async () => {
        closeSheets();
        const body = m.kind === 'audio' ? { kind: 'audio', audioUrl: m.audioUrl, duration: m.duration } : m.kind === 'image' ? { kind: 'image', imageUrl: m.imageUrl } : { text: m.text };
        try {
          if (b.dataset.k === 'g') await api(`/api/messages/groups/${b.dataset.id}/messages`, 'POST', body);
          else await api(`/api/messages/with/${encodeURIComponent(b.dataset.id)}`, 'POST', body);
          notify('Forwarded');
        } catch (e) { notify(e.message); }
      });
    } catch (e) { errBox($('#fwdList'), e); }
  }

  /* ---------- select mode ---------- */
  function bzEnterSelect(log, startId) {
    log.classList.add('selecting');
    const sel = new Set([startId]);
    const paint = () => log.querySelectorAll('.bub[data-mid]').forEach(b => { if (!b.querySelector('.bub-check')) b.insertAdjacentHTML('afterbegin', ico('check', 'bub-check')); b.classList.toggle('picked', sel.has(b.dataset.mid)); });
    paint(); refreshIcons();
    let bar = document.querySelector('#selBar');
    if (!bar) { bar = document.createElement('div'); bar.id = 'selBar'; bar.className = 'sel-bar'; document.body.append(bar); }
    const exit = () => { log.classList.remove('selecting'); log.querySelectorAll('.bub-check').forEach(c => c.remove()); log.querySelectorAll('.bub.picked').forEach(b => b.classList.remove('picked')); bar.remove(); log.removeEventListener('click', tap, true); };
    const draw = () => { bar.innerHTML = `<button id="selX" aria-label="Cancel">${ico('x')}</button><b>${sel.size} selected</b><button id="selDel" aria-label="Delete for me">${ico('trash-2')}</button>`; refreshIcons(); $('#selX').onclick = exit; $('#selDel').onclick = delSel; };
    const delSel = async () => {
      if (!await bzConfirm(`Delete ${sel.size} message${sel.size > 1 ? 's' : ''} for you? The other side will still see ${sel.size > 1 ? 'them' : 'it'}.`, { title: 'Delete for me?', okText: 'Delete', danger: true })) return;
      for (const id of [...sel]) { try { await api('/api/messages/message/' + id, 'DELETE'); document.querySelector(`.bub[data-mid="${id}"]`)?.remove(); } catch (_) { } }
      exit();
    };
    const tap = e => {
      if (!log.classList.contains('selecting')) return;
      const b = e.target.closest('.bub[data-mid]'); if (!b) return;
      e.stopPropagation(); e.preventDefault();
      const id = b.dataset.mid;
      sel.has(id) ? sel.delete(id) : sel.add(id); b.classList.toggle('picked');
      if (!sel.size) return exit();
      draw();
    };
    log.addEventListener('click', tap, true);
    draw();
  }

  /* ---------- long-press / right-click action sheet ---------- */
  function bzMessageMenu(bub, m, ctx) {
    window.__anchor = { r: bub.getBoundingClientRect(), t: Date.now() };
    const removed = !!m.deletedForAll, mine = String(m.sender?._id ?? m.sender) === String(ctx.me);
    const canEdit = mine && (m.kind || 'text') === 'text' && !removed;
    const canCopy = (m.kind || 'text') === 'text' && !removed;
    const reactsRow = !removed ? `<div class="react-row">${REACTS.map(e => `<button class="react-pick" data-e="${e}">${e}</button>`).join('')}<button class="react-more" aria-label="More reactions">${ico('plus')}</button>${MORE.map(e => `<button class="react-pick xtra" data-e="${e}">${e}</button>`).join('')}</div>` : '';
    const mid = [
      !removed ? item('rmReply', 'reply', 'Reply') : '',
      !removed ? item('rmFwd', 'forward', 'Forward') : '',
      !removed ? item('rmPin', 'pin', m.pinned ? 'Unpin' : 'Pin') : '',
      canEdit ? item('rmEdit', 'pencil', 'Edit message') : '',
      canCopy ? item('rmCopy', 'copy', 'Copy') : '',
      item('rmInfo', 'info', 'Info'),
      item('rmSelect', 'check-square', 'Select')
    ].filter(Boolean).join('');
    const danger = [
      item('rmDelMe', 'trash-2', 'Delete for me', 1),
      mine && !removed ? item('rmDelAll', 'trash-2', 'Delete for all', 1) : ''
    ].filter(Boolean).join('');
    sheet(`<div class="msgm">${reactsRow}<div class="sh-group">${mid}${danger}</div></div>`);
    $('.react-more')?.addEventListener('click', e => { e.target.closest('.react-row').classList.add('all'); });
    refreshIcons();
    const patch = nm => {
      remember(nm);
      const wrap = document.createElement('div'); wrap.innerHTML = bzBubble(nm, ctx.me, { group: ctx.isGroup });
      const el = wrap.firstElementChild; bub.replaceWith(el); bzWireAudios(el); refreshIcons();
      return el;
    };
    document.querySelectorAll('.react-pick').forEach(b => b.onclick = async () => {
      closeSheets();
      try { const d = await api('/api/messages/react/' + m._id, 'POST', { emoji: b.dataset.e }); patch({ ...m, reactions: d.reactions }); } catch (e) { notify(e.message); }
    });
    $('#rmReply')?.addEventListener('click', () => {
      closeSheets();
      ctx.composer?.setReply({ id: m._id, name: mine ? (localStorage.getItem('buzzerName') || myName()) : (m.sender?.displayName || m.sender?.username || ctx.otherName || 'Member'), text: m.kind === 'audio' ? 'Voice message' : m.kind === 'image' ? 'Photo' : m.text });
    });
    $('#rmFwd')?.addEventListener('click', () => bzForwardSheet(m));
    $('#rmPin')?.addEventListener('click', async () => {
      closeSheets();
      try {
        const d = await api('/api/messages/pin/' + m._id, 'POST');
        if (d.pinned) ctx.log?.querySelectorAll('.bub.pinned').forEach(other => { other.classList.remove('pinned'); other.querySelector('.bub-pin')?.remove(); });
        patch(d.message);
        ctx.onPinChange && ctx.onPinChange(d.pinned ? d.message : null);
      } catch (e) { notify(e.message); }
    });
    $('#rmEdit')?.addEventListener('click', () => {
      closeSheets();
      ctx.composer?.setEdit(m.text, async t => { const d = await api('/api/messages/message/' + m._id, 'PATCH', { text: t }); patch(d.message); });
    });
    $('#rmCopy')?.addEventListener('click', () => { closeSheets(); (navigator.clipboard?.writeText(m.text) || Promise.reject()).then(() => notify('Text copied'), () => notify('Could not copy')); });
    $('#rmInfo')?.addEventListener('click', () => {
      const when = new Date(m.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
      const status = ctx.isGroup ? `Seen by ${(m.readBy || []).length} ${((m.readBy || []).length === 1 ? 'person' : 'people')}` : (m.read ? 'Seen' : 'Delivered');
      sheet(`<h3 class="sh-title">Message info</h3><p class="muted pad2">Sent ${esc(when)}${m.edited ? ' · edited' : ''}</p>${mine ? `<p class="muted pad2">${esc(status)}</p>` : ''}`);
    });
    $('#rmSelect')?.addEventListener('click', () => { closeSheets(); bzEnterSelect(ctx.log, String(m._id)); });
    $('#rmDelMe')?.addEventListener('click', async () => {
      closeSheets();
      try { await api('/api/messages/message/' + m._id, 'DELETE'); bub.remove(); } catch (e) { notify(e.message); }
    });
    $('#rmDelAll')?.addEventListener('click', async () => {
      if (!await bzConfirm('This removes it for everyone in the chat.', { title: 'Delete for everyone?', okText: 'Delete', danger: true })) return;
      try {
        const d = await api('/api/messages/message/' + m._id + '?all=1', 'DELETE');
        closeSheets(); patch(d.message);
        if (m.pinned) ctx.onPinChange && ctx.onPinChange(null);
      } catch (e) { notify(e.message); }
    });
  }
  window.bzMessageMenu = bzMessageMenu;

  function bzWireChatLog(log, ctx) {
    if (log._bzWired) return; log._bzWired = true;
    let timer = null, target = null, startX = 0, startY = 0, downAt = 0;
    log.addEventListener('pointerdown', () => { downAt = Date.now(); });
    log.addEventListener('click', e => { if (e.target.closest('.bub-photo') && Date.now() - downAt > 400) e.preventDefault(); });
    const clear = () => { clearTimeout(timer); timer = null; target = null; };
    log.addEventListener('pointerdown', e => {
      if (log.classList.contains('selecting')) return;
      const b = e.target.closest('.bub[data-mid]'); if (!b || e.target.closest('.bub-play,[data-u]') || e.button === 2) return;
      target = b; startX = e.clientX; startY = e.clientY;
      timer = setTimeout(() => { if (target === b) { const m = window.bzMsgCache.get(b.dataset.mid); if (m) bzMessageMenu(b, m, ctx); } }, 420);
    });
    /* swipe right on a message = reply; press and hold = menu */
    let sw = null, sx = 0, sy = 0, dx = 0;
    const drop = () => { if (sw) { sw.style.transform = ''; sw = null; } dx = 0; };
    log.addEventListener('pointerdown', e => {
      drop(); if (log.classList.contains('selecting') || e.button !== 0 || e.target.closest('.bub-play,[data-u]')) return;
      sw = e.target.closest('.bub[data-mid]:not(.removed)'); sx = e.clientX; sy = e.clientY;
    });
    log.addEventListener('pointermove', e => {
      if (target && (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10)) clear();
      if (!sw) return;
      const x = e.clientX - sx;
      if (Math.abs(e.clientY - sy) > 30) return drop();
      dx = Math.max(0, Math.min(x, 80)); sw.style.transform = dx > 8 ? `translateX(${dx}px)` : '';
    });
    log.addEventListener('pointerup', () => {
      if (sw && dx > 50) {
        const m = window.bzMsgCache.get(sw.dataset.mid);
        if (m) ctx.composer?.setReply({ id: m._id, name: String(m.sender?._id ?? m.sender) === String(ctx.me) ? (localStorage.getItem('buzzerName') || myName()) : (m.sender?.displayName || m.sender?.username || ctx.otherName || 'Member'), text: m.kind === 'audio' ? 'Voice message' : m.kind === 'image' ? 'Photo' : m.text });
      }
      drop();
    });
    log.addEventListener('pointercancel', drop);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => log.addEventListener(ev, clear));
    log.addEventListener('contextmenu', e => {
      const b = e.target.closest('.bub[data-mid]'); if (!b) return;
      e.preventDefault(); if (log.classList.contains('selecting')) return;
      const m = window.bzMsgCache.get(b.dataset.mid); if (m) bzMessageMenu(b, m, ctx);
    });
  }
  window.bzWireChatLog = bzWireChatLog;

  /* ---------- composer: text + voice notes + reply preview ---------- */
  function bzComposer(bar, { canMessage = true, isGroup = false, onSend, onSendAudio, onSendImage }) {
    if (!canMessage) { bar.innerHTML = '<span class="muted">You can only message users who follow you and whom you follow.</span>'; return null; }
    bar.innerHTML = `
      <div class="chat-bar-row" id="chRow">
        <button class="chat-plus" id="chPlus" aria-label="Attach">${ico('plus')}</button>
        <div class="chat-box" id="chBox">
          <div class="reply-bar" id="replyBar" hidden><span class="rp-ico">${ico('reply')}</span><div class="reply-bar-in"><b id="replyBarName"></b><span id="replyBarText"></span></div><button id="replyBarX" aria-label="Cancel reply">${ico('x')}</button></div>
          <div class="edit-bar" id="editBar" hidden>${ico('pencil')}<span>Edit message</span><button id="editX" aria-label="Cancel edit">${ico('x')}</button></div>
          <div class="chat-input-wrap"><textarea id="chIn" rows="1" maxlength="2000" placeholder="Message" autocomplete="off"></textarea>
            <button class="chat-mic" id="chMic" aria-label="Hold to record a voice message">${ico('mic')}</button>
            <button class="chat-send" id="chSend" hidden aria-label="Send">${ico('arrow-up')}</button>
          </div>
        </div>
      </div>
      <div class="rec-bar" id="recBar" hidden>
        <button class="rec-trash" id="recTrash" aria-label="Delete recording">${ico('trash-2')}</button>
        <div class="rec-pill"><button class="rec-play" id="recPlay" hidden aria-label="Play recording">${ico('play')}</button><div class="rec-wave" id="recWave"></div><small class="rec-time" id="recTime">0:00</small></div>
        <button class="rec-send" id="recSend" hidden aria-label="Send voice message">${ico('arrow-up')}</button>
      </div>`;
    refreshIcons();
    let replyTo = null;
    const replyBar = $('#replyBar');
    const setReply = info => { endEdit(); replyTo = info; $('#replyBarName').textContent = 'Replying to ' + info.name; $('#replyBarText').textContent = (info.text || '').slice(0, 90); replyBar.hidden = false; $('#chIn').focus(); };
    const clearReply = () => { replyTo = null; replyBar.hidden = true; };
    const wire = rt => rt ? { messageId: rt.id, name: rt.name, text: rt.text } : undefined;   // the field names the server expects
    $('#replyBarX').onclick = clearReply;

    const chIn = $('#chIn'), chMic = $('#chMic'), chSend = $('#chSend'), editBar = $('#editBar');
    let save = null;
    const endEdit = () => { if (!save) return; save = null; editBar.hidden = true; chIn.value = ''; syncButtons(); };
    const setEdit = (text, fn) => { clearReply(); save = fn; editBar.hidden = false; chIn.value = text; syncButtons(); chIn.focus(); };
    $('#editX').onclick = endEdit;
    const syncButtons = () => { const has = !!save || chIn.value.trim().length > 0; chMic.hidden = has; chSend.hidden = !has; chIn.style.height = 'auto'; chIn.style.height = Math.min(150, chIn.scrollHeight || 24) + 'px'; };
    chIn.oninput = syncButtons; syncButtons();
    const doSend = async () => {
      const t = chIn.value.trim(); if (!t) return;
      if (save) { try { await save(t); endEdit(); } catch (e) { notify(e.message); } return; }
      const rt = replyTo; chIn.value = ''; clearReply(); syncButtons();
      try { await onSend(t, wire(rt)); } catch (e) { notify(e.message); chIn.value = t; if (rt) setReply(rt); syncButtons(); }
    };
    chSend.onclick = doSend;
    chIn.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); doSend(); } };
    const chPlus = $('#chPlus'), pick = document.createElement('input');
    pick.type = 'file'; pick.accept = 'image/jpeg,image/png,image/webp,image/gif'; pick.hidden = true; bar.append(pick);
    chPlus.setAttribute('aria-label', 'Send a photo'); chPlus.onclick = () => pick.click();
    pick.onchange = async () => {
      const f = pick.files[0]; pick.value = ''; if (!f) return;
      if (!/^image\/(jpeg|png|webp|gif)$/.test(f.type) || f.size > 8 * 1024 * 1024) return notify('Choose a JPG, PNG, WebP or GIF under 8 MB');
      const shot = await bzPhotoEditor(f); if (!shot) return;
      chPlus.disabled = true; notify('Sending photo…');
      try { const { url } = await xhrUpload('/api/uploads/post-media', shot.file, () => {}); const rt = replyTo; await onSendImage(url, wire(rt), shot.caption); clearReply(); }
      catch (e) { notify(e.message); } finally { chPlus.disabled = false; }
    };

    /* ---- voice notes ---- */
    const recBar = $('#recBar'), recWave = $('#recWave'), recTime = $('#recTime'), recPlay = $('#recPlay'), recSend = $('#recSend'), chRow = $('#chRow');
    let mediaRecorder = null, stream = null, chunks = [], recStart = 0, recordedSecs = 0, recTick = null, levels = [], blob = null, previewAudio = null, holdTimer = null, holding = false;
    const paintWave = () => { recWave.innerHTML = levels.map(h => `<i style="height:${h}px"></i>`).join(''); };
    const resetRecorder = () => {
      clearInterval(recTick); recTick = null; levels = []; blob = null;
      if (previewAudio) { previewAudio.pause(); previewAudio = null; }
      recBar.hidden = true; chRow.hidden = false; recPlay.hidden = true; recSend.hidden = true; recSend.disabled = false; recTrash.hidden = false;
      recPlay.innerHTML = ico('play'); refreshIcons();
    };
    const recTrash = $('#recTrash');
    const startRecording = async () => {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return notify('Voice messages need microphone access, which this browser does not support.');
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch (_) { return notify('Microphone access is needed to record a voice message.'); }
      chunks = []; levels = []; recStart = Date.now();
      try { mediaRecorder = new MediaRecorder(stream); } catch (_) { stream.getTracks().forEach(t => t.stop()); return notify('Recording is not supported in this browser.'); }
      mediaRecorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      mediaRecorder.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        recordedSecs = (Date.now() - recStart) / 1000;
        blob = new Blob(chunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        recPlay.hidden = false; recSend.hidden = false; recTrash.hidden = false;
      };
      mediaRecorder.start();
      recBar.hidden = false; chRow.hidden = true; recPlay.hidden = true; recSend.hidden = true;
      recTime.textContent = '0:00'; paintWave();
      recTick = setInterval(() => {
        const secs = (Date.now() - recStart) / 1000;
        recTime.textContent = fmtDur(secs);
        levels.push(6 + Math.round(Math.random() * 20)); if (levels.length > 60) levels.shift();
        paintWave();
        if (secs >= 120) stopRecording();
      }, 150);
    };
    const stopRecording = () => { if (mediaRecorder && mediaRecorder.state !== 'inactive') { mediaRecorder.stop(); clearInterval(recTick); recTick = null; } };
    recTrash.onclick = () => { if (mediaRecorder && mediaRecorder.state !== 'inactive') { mediaRecorder.onstop = () => stream.getTracks().forEach(t => t.stop()); mediaRecorder.stop(); } resetRecorder(); };
    recPlay.onclick = () => {
      if (!blob) return;
      if (!previewAudio) { previewAudio = new Audio(URL.createObjectURL(blob)); previewAudio.onended = () => { recPlay.innerHTML = ico('play'); refreshIcons(); }; }
      if (previewAudio.paused) { previewAudio.play(); recPlay.innerHTML = ico('pause'); } else { previewAudio.pause(); recPlay.innerHTML = ico('play'); }
      refreshIcons();
    };
    recSend.onclick = async () => {
      if (!blob) return;
      const dur = recordedSecs, rt = replyTo;
      recSend.disabled = true;
      try {
        const form = new FormData(); form.append('file', blob, 'voice.' + (blob.type.includes('mp4') ? 'm4a' : 'webm'));
        const r = await fetch('/api/uploads/audio', { method: 'POST', headers: headers(false), body: form }); const d = await r.json();
        if (!r.ok) throw new Error(d.error || 'Upload failed');
        clearReply(); resetRecorder();
        await onSendAudio(d.url, dur, wire(rt));
      } catch (e) { notify(e.message); recSend.disabled = false; }
    };
    let released = true;
    const holdEnd = () => {
      removeEventListener('pointerup', holdEnd); removeEventListener('pointercancel', holdEnd);
      released = true; clearTimeout(holdTimer);
      if (holding) { holding = false; stopRecording(); }
      else if (recBar.hidden) notify('Long press to record');
    };
    const holdStart = e => {
      if (e.button === 2) return;
      holding = false; released = false; clearTimeout(holdTimer);
      addEventListener('pointerup', holdEnd); addEventListener('pointercancel', holdEnd);
      holdTimer = setTimeout(async () => { holding = true; await startRecording(); if (released) stopRecording(); }, 300);
    };
    chMic.addEventListener('pointerdown', holdStart);
    chMic.addEventListener('contextmenu', e => e.preventDefault());

    const ctl = { setReply, clearReply, setEdit };
    bar._chatRich = ctl;
    return ctl;
  }
  window.bzComposer = bzComposer;
})();
