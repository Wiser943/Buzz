/* Invite a friend page: QR code, referral code, link and Share button.
   Uses /api/engage/status (code, referrals) and qr.js. Replaces the old invite sheet and the "Refer a Friend" shortcut. */
(function () {
  const pretty = c => (c && c.length > 4 ? c.slice(0, Math.ceil(c.length / 2)) + '-' + c.slice(Math.ceil(c.length / 2)) : c || '');
  screens.invite = {
    html() {
      return `<div class="inv"><div class="inv-top"><button class="round bare" id="back" aria-label="Back">${ico('arrow-left')}</button><b>Invite a friend</b><span></span></div><div class="feed-loading" id="invBody">Loading…</div></div>`;
    },
    async wire() {
      $('#back').onclick = back;
      let s; try { s = await api('/api/engage/status'); } catch (e) { $('#invBody').outerHTML = `<div class="feed-empty">${esc(e.message || 'Could not load your invite.')}</div>`; return; }
      if (currentView !== 'invite') return;
      const link = location.origin + '/?ref=' + encodeURIComponent(s.code), me = (typeof meUser !== 'undefined' && meUser) || {}, name = me.displayName || localStorage.getItem('buzzerName') || myName();
      let qr = ''; try { qr = qrSvg(link, { size: 240, quiet: 2, hole: 0.2 }); } catch (_) { qr = ''; }
      $('#invBody').outerHTML = `
        <div class="inv-card">
          <div class="inv-brand"><img src="/logo-mark.png" alt=""><span>Buzzer</span></div>
          <div class="inv-qr">${qr || '<div class="feed-empty">QR unavailable</div>'}<span class="inv-qr-logo"><img src="/logo-mark.png" alt=""></span></div>
          <h2>Join Buzzer!</h2><h3>The Future of Sports.</h3>
          <p>You got invited by <b>${esc(name)}</b></p>
        </div>
        <p class="inv-help">Share the link or show this code to your friend. You get <b>+10 karma</b> and they get <b>+5</b> when they join.</p>
        <div class="inv-box"><div><small>REFERRAL CODE</small><b class="inv-code">${esc(pretty(s.code))}</b></div><button class="inv-copy" id="invCopyCode" aria-label="Copy referral code">${ico('copy')}</button></div>
        <div class="inv-box"><div><small>COPY THIS LINK</small><span class="inv-link">${esc(link.replace(/^https?:\/\//, ''))}</span></div><button class="inv-copy" id="invCopyLink" aria-label="Copy invite link">${ico('copy')}</button></div>
        <p class="inv-stat">You have invited <b>${s.referrals || 0}</b> of ${s.referralCap || 20} friends.</p>
        <div class="inv-actions"><button class="inv-share" id="invShare">Share link</button><button class="inv-share alt" id="invImg">Share image</button></div>`;
      refreshIcons();
      const copy = (t, m) => navigator.clipboard?.writeText(t).then(() => notify(m), () => notify('Could not copy'));
      $('#invCopyCode').onclick = () => copy(s.code, 'Referral code copied');
      $('#invCopyLink').onclick = () => copy(link, 'Link copied');
      const loadImg = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
      const cardPng = async () => {                                   // a 1080x1350 picture of the invite card
        const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
        let g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#142a73'); g.addColorStop(.45, '#3a1f5c'); g.addColorStop(1, '#7a1d44'); x.fillStyle = g; x.fillRect(0, 0, W, H);
        const r1 = x.createRadialGradient(W, 0, 0, W, 0, 760); r1.addColorStop(0, 'rgba(244,163,27,.9)'); r1.addColorStop(1, 'rgba(244,163,27,0)'); x.fillStyle = r1; x.fillRect(0, 0, W, H);
        const r2 = x.createRadialGradient(W, H, 0, W, H, 780); r2.addColorStop(0, 'rgba(232,23,63,.85)'); r2.addColorStop(1, 'rgba(232,23,63,0)'); x.fillStyle = r2; x.fillRect(0, 0, W, H);
        const logo = await loadImg('/logo-mark.png'); x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = '800 64px "Plus Jakarta Sans", system-ui, sans-serif';
        if (logo) x.drawImage(logo, W / 2 - 190, 70, 84, 84); x.fillText('Buzzer', W / 2 + 30, 134);
        const m = qrMatrix(link), n = m.length, q = 2, cell = Math.floor(640 / (n + q * 2)), side = cell * (n + q * 2), ox = (W - side) / 2, oy = 210;
        x.fillStyle = '#fff'; x.beginPath(); x.roundRect(ox - 34, oy - 34, side + 68, side + 68, 48); x.fill(); x.fillStyle = '#000';
        const hole = Math.ceil(n * .2) | 1, h0 = Math.floor((n - hole) / 2);
        for (let r = 0; r < n; r++) for (let cc = 0; cc < n; cc++) if (m[r][cc] && !(r >= h0 && r < h0 + hole && cc >= h0 && cc < h0 + hole)) x.fillRect(ox + (cc + q) * cell, oy + (r + q) * cell, cell, cell);
        if (logo) { const ls = hole * cell * .86; x.drawImage(logo, ox + (n / 2 + q) * cell - ls / 2, oy + (n / 2 + q) * cell - ls / 2, ls, ls); }
        const ty = oy + side + 120; x.fillStyle = '#ffb21f'; x.font = '800 84px "Plus Jakarta Sans", system-ui, sans-serif'; x.fillText('Join Buzzer!', W / 2, ty);
        x.fillStyle = '#fff'; x.font = '800 72px "Plus Jakarta Sans", system-ui, sans-serif'; x.fillText('The Future of Sports.', W / 2, ty + 96);
        x.font = '500 44px "Plus Jakarta Sans", system-ui, sans-serif'; x.fillStyle = 'rgba(255,255,255,.9)'; x.fillText('You got invited by ' + name, W / 2, ty + 180);
        x.font = '700 50px "Plus Jakarta Sans", system-ui, sans-serif'; x.fillStyle = '#fff'; x.fillText('Code: ' + pretty(s.code), W / 2, ty + 270);
        return new Promise(ok => c.toBlob(ok, 'image/png'));
      };
      $('#invImg').onclick = async () => {
        const b = $('#invImg'); b.disabled = true;
        try {
          const blob = await cardPng(), file = new File([blob], 'buzzer-invite.png', { type: 'image/png' });
          if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: 'Join me on Buzzer', text: link }).catch(() => {});
          else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'buzzer-invite.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); notify('Invite image saved'); }
        } catch (_) { notify('Could not make the image'); } finally { b.disabled = false; }
      };
      $('#invShare').onclick = () => navigator.share ? navigator.share({ title: 'Join me on Buzzer', text: 'Join me on Buzzer, the future of sports, and get free karma!', url: link }).catch(() => {}) : copy(link, 'Link copied');
    }
  };
  ROUTES.invite = '/invite'; if (typeof PROTECTED !== 'undefined') PROTECTED.push('invite');
  window.openInvite = () => { closeSheets(); if (!token()) return authOpen('login'); render('invite'); };
})();
