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
        <button class="inv-share" id="invShare">Share</button>`;
      refreshIcons();
      const copy = (t, m) => navigator.clipboard?.writeText(t).then(() => notify(m), () => notify('Could not copy'));
      $('#invCopyCode').onclick = () => copy(s.code, 'Referral code copied');
      $('#invCopyLink').onclick = () => copy(link, 'Link copied');
      $('#invShare').onclick = () => navigator.share ? navigator.share({ title: 'Join me on Buzzer', text: 'Join me on Buzzer, the future of sports, and get free karma!', url: link }).catch(() => {}) : copy(link, 'Link copied');
    }
  };
  ROUTES.invite = '/invite'; if (typeof PROTECTED !== 'undefined') PROTECTED.push('invite');
  window.openInvite = () => { closeSheets(); if (!token()) return authOpen('login'); render('invite'); };
})();
