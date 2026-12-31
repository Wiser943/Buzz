(() => {
  let call = null, bound = null;
  const signal = (c, type, data = {}) => api('/api/chat/call/' + encodeURIComponent(c.peer), 'POST', { type, video: c.video, id: c.id, ...data });
  function end(tell = true, msg) {
    const c = call; if (!c) return; call = null; clearTimeout(c.timer); clearInterval(c.clock); c.shared?.stop();
    c.media?.getTracks().forEach(t => t.stop()); c.pc?.close(); c.ui.remove();
    if (tell) signal(c, 'end').catch(() => {});
    if (msg) notify(msg);
  }
  const btn = (k, i, label, cls = '') => `<button data-${k} class="${cls}" aria-label="${label}">${ico(i)}<span>${label}</span></button>`;
  function screen(c, title, ringing) {
    c.ui = document.createElement('div'); c.ui.className = 'cp call' + (c.video ? ' vid' : '');
    const share = c.video && navigator.mediaDevices?.getDisplayMedia && matchMedia('(min-width: 901px)').matches;
    const flip = c.video && matchMedia('(pointer: coarse)').matches;
    c.ui.innerHTML = `<div class="call-top"><button data-min aria-label="Minimise">${ico('minimize-2')}</button><div><b></b><small>${ringing ? 'Incoming call' : 'Connecting…'}</small></div><button data-full aria-label="Full screen">${ico('maximize')}</button></div><div class="cp-mid"><video data-them autoplay playsinline></video></div><video data-me autoplay playsinline muted></video><div class="call-bar">${ringing ? btn('yes', 'phone', 'Answer', 'go') + btn('no', 'phone-off', 'Decline', 'stop') : btn('mute', 'mic', 'Mute') + (c.video ? btn('cam', 'video', 'Camera') : '') + (flip ? btn('flip', 'switch-camera', 'Flip') : '') + (share ? btn('share', 'screen-share', 'Share') : '') + btn('no', 'phone-off', 'End', 'stop')}</div>`;
    c.ui.querySelector('b').textContent = title.replace(/^(Video calling|Calling) @/, '').replace(/ is (video )?calling$/, '');
    if (!ringing) c.ui.querySelector('small').textContent = 'Calling…';
    const face = document.createElement('div'); face.className = 'call-face'; face.textContent = c.peer[0].toUpperCase();
    c.ui.querySelector('.cp-mid').prepend(face);
    api('/api/profile/' + encodeURIComponent(c.peer)).then(d => {
      const u = d.user || {}, src = u.avatarUrl || u.avatar;
      if (u.displayName) c.ui.querySelector('b').textContent = u.displayName;
      if (src && /^https?:\/\//i.test(src)) { const i = new Image(); i.alt = ''; i.onload = () => face.replaceChildren(i); i.src = src; }
    }).catch(() => {});
    document.body.append(c.ui); refreshIcons();
    const on = (k, fn) => { const el = c.ui.querySelector(`[data-${k}]`); if (el) el.onclick = e => { e.stopPropagation(); Promise.resolve(fn(el)).catch(err => notify(err.message)); }; };
    const toggle = (el, tracks) => tracks?.forEach(t => { t.enabled = !t.enabled; el.classList.toggle('off', !t.enabled); });
    on('no', () => end());
    on('mute', el => toggle(el, c.media?.getAudioTracks()));
    on('cam', el => toggle(el, c.media?.getVideoTracks()));
    on('min', () => c.ui.classList.add('mini'));
    on('full', () => document.fullscreenElement ? document.exitFullscreen() : c.ui.requestFullscreen?.());
    c.ui.onclick = () => c.ui.classList.remove('mini');
    const sender = () => c.pc?.getSenders().find(x => x.track?.kind === 'video');
    on('flip', async () => {
      const out = sender(); if (!out) return;
      const next = c.facing === 'environment' ? 'user' : 'environment';
      c.media.getVideoTracks().forEach(t => { t.stop(); c.media.removeTrack(t); });
      const t = (await navigator.mediaDevices.getUserMedia({ video: { facingMode: next } })).getVideoTracks()[0];
      if (call !== c) return t.stop();
      c.facing = next; c.media.addTrack(t); await out.replaceTrack(t);
    });
    on('share', async el => {
      const out = sender(); if (!out) return;
      if (c.shared) return c.stopShare();
      const t = (await navigator.mediaDevices.getDisplayMedia({ video: true })).getVideoTracks()[0];
      if (call !== c) return t.stop();
      c.shared = t; el.classList.add('off'); await out.replaceTrack(t);
      c.stopShare = () => { t.stop(); c.shared = null; el.classList.remove('off'); return out.replaceTrack(c.media.getVideoTracks()[0]); };
      t.onended = c.stopShare;
    });
  }
  async function flushCandidates(c) {
    if (!c.pc?.remoteDescription || !c.pendingIce?.length) return;
    while (c.pendingIce.length) {
      const cand = c.pendingIce.shift();
      try { await c.pc.addIceCandidate(cand); } catch (_) {}
    }
  }
  async function connect(c) {
    const { ice, turnConfigured } = await api('/api/chat/ice');
    c.turnConfigured = !!turnConfigured;
    c.pendingIce = c.pendingIce || [];
    const media = await navigator.mediaDevices.getUserMedia({ audio: true, video: c.video });
    if (call !== c) { media.getTracks().forEach(t => t.stop()); throw new Error('Call ended'); }
    c.media = media; c.ui.querySelector('[data-me]').srcObject = media;
    c.pc = new RTCPeerConnection({ iceServers: ice });
    media.getTracks().forEach(t => c.pc.addTrack(t, media));
    c.pc.ontrack = e => { c.ui.querySelector('[data-them]').srcObject = e.streams[0]; };
    c.pc.onicecandidate = e => {
      if (e.candidate && call === c) signal(c, 'candidate', { candidate: e.candidate.toJSON ? e.candidate.toJSON() : { candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex } }).catch(() => {});
    };
    c.pc.onconnectionstatechange = () => {
      if (c.pc.connectionState === 'connected') {
        clearTimeout(c.timer); c.ui.classList.add('live'); if (c.clock) return;
        const from = Date.now(), tick = () => { const n = Math.floor((Date.now() - from) / 1000); c.ui.querySelector('small').textContent = Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0'); };
        tick(); c.clock = setInterval(tick, 1000);
      }
      if (c.pc.connectionState === 'failed' && call === c) {
        end(true, c.turnConfigured ? 'Call could not connect on this network' : 'Call blocked by mobile network NAT (TURN relay not configured)');
      }
    };
  }
  window.bzCall = async (peer, video) => {
    if (call) return;
    const c = call = { peer, video, id: String(Date.now()), pendingIce: [] };
    screen(c, (video ? 'Video calling @' : 'Calling @') + peer);
    c.timer = setTimeout(() => end(true, 'No answer'), 45000);
    try {
      await connect(c);
      const offer = await c.pc.createOffer();
      await c.pc.setLocalDescription(offer);
      if (call === c) await signal(c, 'offer', { sdp: c.pc.localDescription.sdp });
    } catch (e) { if (call === c) end(false, e.message); }
  };
  async function incoming(d) {
    if (d.type === 'offer') {
      if (call) return signal({ peer: d.from, id: d.id, video: d.video }, 'end').catch(() => {});
      const c = call = { peer: d.from, video: d.video, id: d.id, pendingIce: [] };
      screen(c, `${d.name} is ${d.video ? 'video ' : ''}calling`, true);
      c.timer = setTimeout(() => end(false), 45000);
      c.ui.querySelector('[data-yes]').onclick = async () => {
        clearTimeout(c.timer); c.ui.remove(); screen(c, d.name);
        try {
          await connect(c);
          await c.pc.setRemoteDescription({ type: 'offer', sdp: d.sdp });
          await flushCandidates(c);
          const answer = await c.pc.createAnswer();
          await c.pc.setLocalDescription(answer);
          await signal(c, 'answer', { sdp: c.pc.localDescription.sdp });
        } catch (e) { if (call === c) end(true, e.message); }
      };
      return;
    }
    if (!call || call.id !== d.id || call.peer !== d.from) return;
    if (d.type === 'end') return end(false, 'Call ended');
    if (d.type === 'candidate' && d.candidate) {
      call.pendingIce = call.pendingIce || [];
      if (call.pc?.remoteDescription) { call.pc.addIceCandidate(d.candidate).catch(() => {}); }
      else call.pendingIce.push(d.candidate);
      return;
    }
    if (call.pc && d.type === 'answer' && d.sdp) {
      call.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }).then(() => flushCandidates(call)).catch(e => end(true, e.message));
    }
  }
  setInterval(() => { if (typeof es !== 'undefined' && es && es !== bound) { bound = es; es.addEventListener('call', e => incoming(JSON.parse(e.data))); } }, 1000);
})();

// Extras: ringing sound and vibration, desktop notification, drag, keyboard shortcuts
(() => {
  let audio, ring = null, was = null;
  addEventListener('pointerdown', () => { try { audio = audio || new AudioContext(); audio.resume(); } catch {} });
  const beep = () => {
    navigator.vibrate?.(400);
    if (!audio || audio.state !== 'running') return;
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = 520; g.gain.value = .08; o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + .6);
  };
  new MutationObserver(() => {
    const ui = document.querySelector('.cp.call'), incoming = !!ui?.querySelector('[data-yes]');
    if (incoming && !ring) {
      beep(); ring = setInterval(beep, 2000);
      if (document.hidden && window.Notification?.permission === 'granted') try { new Notification(ui.querySelector('b').textContent); } catch {}
    }
    if (!incoming && ring) { clearInterval(ring); ring = null; }
    if (ui && ui !== was) drag(ui);
    was = ui;
  }).observe(document.body, { childList: true });

  function drag(ui) {
    const top = ui.querySelector('.call-top');
    top.onpointerdown = e => {
      if (e.target.closest('button') || !matchMedia('(min-width: 901px)').matches) return;
      const r = ui.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      top.setPointerCapture(e.pointerId);
      top.onpointermove = m => Object.assign(ui.style, { left: Math.max(0, Math.min(innerWidth - r.width, m.clientX - dx)) + 'px', top: Math.max(0, Math.min(innerHeight - r.height, m.clientY - dy)) + 'px', right: 'auto', bottom: 'auto' });
      top.onpointerup = () => { top.onpointermove = null; };
    };
  }

  // M = mute, V = camera, F = full screen
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || /INPUT|TEXTAREA/.test(e.target.tagName) || e.target.isContentEditable) return;
    const k = { m: 'mute', v: 'cam', f: 'full' }[e.key.toLowerCase()];
    if (k) document.querySelector(`.cp.call [data-${k}]`)?.click();
  });
})();
