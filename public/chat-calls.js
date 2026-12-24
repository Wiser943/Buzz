(() => {
  let call = null, bound = null;
  const signal = (c, type, sdp) => api('/api/chat/call/' + encodeURIComponent(c.peer), 'POST', { type, sdp, video: c.video, id: c.id });
  function end(tell = true, msg) {
    const c = call; if (!c) return; call = null; clearTimeout(c.timer);
    c.media?.getTracks().forEach(t => t.stop()); c.pc?.close(); c.ui.remove();
    if (tell) signal(c, 'end').catch(() => {});
    if (msg) notify(msg);
  }
  function screen(c, title, ringing) {
    c.ui = document.createElement('div'); c.ui.className = 'cp call';
    c.ui.innerHTML = `<b></b><div class="cp-mid"><video data-them autoplay playsinline></video></div><video data-me autoplay playsinline muted style="width:96px;align-self:flex-end"></video><div class="cp-row">${ringing ? '<button data-yes>Answer</button>' : '<button data-mute>Mute</button>'}<button data-no style="background:#e0245e">End</button></div>`;
    c.ui.querySelector('b').textContent = title; document.body.append(c.ui);
    c.ui.querySelector('[data-no]').onclick = () => end();
    const m = c.ui.querySelector('[data-mute]');
    if (m) m.onclick = () => c.media?.getAudioTracks().forEach(t => { t.enabled = !t.enabled; m.textContent = t.enabled ? 'Mute' : 'Unmute'; });
  }
  async function connect(c) {
    const { ice } = await api('/api/chat/ice');
    const media = await navigator.mediaDevices.getUserMedia({ audio: true, video: c.video });
    if (call !== c) { media.getTracks().forEach(t => t.stop()); throw new Error('Call ended'); }
    c.media = media; c.ui.querySelector('[data-me]').srcObject = media;
    c.pc = new RTCPeerConnection({ iceServers: ice });
    media.getTracks().forEach(t => c.pc.addTrack(t, media));
    c.pc.ontrack = e => { c.ui.querySelector('[data-them]').srcObject = e.streams[0]; };
    c.pc.onconnectionstatechange = () => { if (c.pc.connectionState === 'connected') clearTimeout(c.timer); if (c.pc.connectionState === 'failed' && call === c) end(true, 'Call could not connect on this network'); };
  }
  // Wait for network addresses so each side only has to send one message
  async function describe(pc, d) {
    await pc.setLocalDescription(d);
    await new Promise(r => { if (pc.iceGatheringState === 'complete') return r(); pc.onicegatheringstatechange = () => pc.iceGatheringState === 'complete' && r(); setTimeout(r, 3000); });
    return pc.localDescription.sdp;
  }
  window.bzCall = async (peer, video) => {
    if (call) return;
    const c = call = { peer, video, id: String(Date.now()) };
    screen(c, (video ? 'Video calling @' : 'Calling @') + peer);
    c.timer = setTimeout(() => end(true, 'No answer'), 45000);
    try { await connect(c); const sdp = await describe(c.pc, await c.pc.createOffer()); if (call === c) await signal(c, 'offer', sdp); }
    catch (e) { if (call === c) end(false, e.message); }
  };
  async function incoming(d) {
    if (d.type === 'offer') {
      if (call) return signal({ peer: d.from, id: d.id, video: d.video }, 'end').catch(() => {});
      const c = call = { peer: d.from, video: d.video, id: d.id };
      screen(c, `${d.name} is ${d.video ? 'video ' : ''}calling`, true);
      c.timer = setTimeout(() => end(false), 45000);
      c.ui.querySelector('[data-yes]').onclick = async () => {
        clearTimeout(c.timer); c.ui.remove(); screen(c, d.name);
        try { await connect(c); await c.pc.setRemoteDescription({ type: 'offer', sdp: d.sdp }); await signal(c, 'answer', await describe(c.pc, await c.pc.createAnswer())); }
        catch (e) { if (call === c) end(true, e.message); }
      };
      return;
    }
    if (!call || call.id !== d.id || call.peer !== d.from) return;
    if (d.type === 'end') end(false, 'Call ended');
    else if (call.pc) call.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }).catch(e => end(true, e.message));
  }
  setInterval(() => { if (typeof es !== 'undefined' && es && es !== bound) { bound = es; es.addEventListener('call', e => incoming(JSON.parse(e.data))); } }, 1000);
})();
