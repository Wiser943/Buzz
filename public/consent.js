/* Cookie / ad-personalisation notice. "Accept" allows personalised ads; "Decline" asks Google for non-personalised ads only. */
(function () {
  var KEY = 'buzzerConsent', v = null;
  try { v = localStorage.getItem(KEY); } catch (e) {}
  window.adsbygoogle = window.adsbygoogle || [];
  window.adsbygoogle.requestNonPersonalizedAds = v === 'granted' ? 0 : 1;
  if (v) return;
  function show() {
    if (document.getElementById('cookieBar')) return;
    var d = document.createElement('div'); d.id = 'cookieBar'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Cookie notice');
    d.style.cssText = 'position:fixed;left:8px;right:8px;bottom:calc(8px + env(safe-area-inset-bottom,0px));z-index:2147483000;max-width:560px;margin:0 auto;background:#111514;color:#e8ecea;border:1px solid #2c3230;border-radius:14px;padding:12px 14px;box-shadow:0 12px 40px #000c;font:13px/1.45 system-ui,sans-serif';
    d.innerHTML = '<div style="margin-bottom:10px">We use cookies to keep you signed in and to show ads (Google AdSense). Decline = non-personalised ads only. <a href="/privacy" style="color:#12d979">Privacy</a></div><div style="display:flex;gap:8px"><button id="ckNo" style="flex:1;padding:9px;border-radius:10px;border:1px solid #2c3230;background:none;color:#e8ecea;font:inherit;font-weight:700;cursor:pointer">Decline</button><button id="ckYes" style="flex:1;padding:9px;border-radius:10px;border:0;background:#12d979;color:#000;font:inherit;font-weight:800;cursor:pointer">Accept</button></div>';
    document.body.appendChild(d);
    function pick(val) { try { localStorage.setItem(KEY, val); } catch (e) {} window.adsbygoogle.requestNonPersonalizedAds = val === 'granted' ? 0 : 1; d.remove(); }
    d.querySelector('#ckYes').onclick = function () { pick('granted'); };
    d.querySelector('#ckNo').onclick = function () { pick('denied'); };
  }
  if (document.body) show(); else document.addEventListener('DOMContentLoaded', show);
})();
