// Server-rendered public pages (Privacy, Terms, About, Contact, DMCA). They are plain HTML so search engines and
// Google AdSense reviewers can read them without running the app.
const { adsenseTags } = require('./shell');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SITE = () => process.env.SITE_NAME || 'Buzzer';
const MAIL = () => process.env.CONTACT_EMAIL || process.env.SUPPORT_EMAIL || '';
const UPDATED = 'December 5, 2026';
const mailLink = () => MAIL() ? `<a href="mailto:${esc(MAIL())}">${esc(MAIL())}</a>` : 'the contact form on our <a href="/contact">Contact page</a>';

const PAGES = {
  privacy: { title: 'Privacy Policy', body: () => `
<p>This Privacy Policy explains how ${esc(SITE())} (“we”, “us”) collects, uses and shares information when you use our website and web app. By using ${esc(SITE())} you agree to this policy.</p>
<h2>Information we collect</h2>
<ul>
<li><b>Account details:</b> username, display name, email address and a securely hashed password.</li>
<li><b>Content you add:</b> posts, comments, photos, videos, music, messages, community activity and sports predictions.</li>
<li><b>Usage and device data:</b> IP address, browser type, pages viewed and approximate location derived from the IP address.</li>
<li><b>Anonymous visit counts:</b> we count page views and roughly how many different visitors we get each day using a daily-changing anonymous code (no cookies, no stored IP address).</li>
<li><b>Cookies and local storage:</b> used to keep you signed in, remember preferences and measure how the service is used.</li>
<li><b>Payments:</b> if you buy a plan, our payment provider processes your payment. We do not store card numbers.</li>
<li><b>Messages to us:</b> reports, app requests and contact messages you send through the site.</li>
</ul>
<h2>How we use information</h2>
<p>To run and secure the service, show you content, personalise your feed, send service messages and alerts you opt in to, prevent abuse, respond to reports and improve the product.</p>
<h2>Advertising and cookies</h2>
<p>We use Google AdSense to show ads. Google and its partners use cookies and similar technologies to serve ads based on your visits to this and other websites, to measure ads and to prevent fraud. You can opt out of personalised advertising at <a href="https://adssettings.google.com" rel="noopener" target="_blank">Google Ads Settings</a> and learn more at <a href="https://policies.google.com/technologies/ads" rel="noopener" target="_blank">How Google uses data from sites that use its services</a>. If you decline cookies in our banner we ask Google to show non-personalised ads only. Third-party vendors, including Google, may place cookies on your browser; you can also visit <a href="https://www.aboutads.info" rel="noopener" target="_blank">aboutads.info</a> to opt out of some vendors.</p>
<h2>Who we share information with</h2>
<p>We do not sell your personal information. We share it with service providers who help us run ${esc(SITE())} (hosting and database, file and image storage, email, payments, sports data and advertising partners), when the law requires it, or to protect our users and service. Content you post publicly is visible to other people.</p>
<h2>Downloads from third parties</h2>
<p>The Mod Apps section links to files and pages provided by third parties. Their own privacy practices apply once you leave our site.</p>
<h2>Retention and your choices</h2>
<p>We keep your information while your account is active and as needed for legal or safety reasons. You can edit your profile in the app, ask us to access or delete your data, withdraw consent or object to certain processing by contacting us. Where laws such as the Nigeria Data Protection Act, the GDPR or the UK GDPR apply, you may have additional rights, including the right to complain to your data protection authority.</p>
<h2>Children</h2>
<p>${esc(SITE())} is not meant for children under 13, and we do not knowingly collect their information. If you believe a child has given us personal information, contact us and we will delete it.</p>
<h2>Security</h2>
<p>We use reasonable technical measures to protect your information, but no online service is completely secure.</p>
<h2>Changes</h2>
<p>We may update this policy and will change the date above when we do.</p>
<h2>Contact</h2>
<p>Questions about privacy? Reach us at ${mailLink()}.</p>` },

  terms: { title: 'Terms of Service', body: () => `
<p>By using ${esc(SITE())} you agree to these Terms. If you do not agree, please do not use the service.</p>
<h2>Eligibility and accounts</h2>
<p>You must be at least 13 years old. Keep your login details safe; you are responsible for activity on your account. Give accurate information and do not impersonate others.</p>
<h2>Your content and conduct</h2>
<p>You keep ownership of what you post but give us a licence to host, display and distribute it within the service. Do not post anything illegal, hateful, harassing, sexually explicit, misleading or that infringes someone else’s rights, and do not spam, scrape, attack or abuse the service. We may remove content and suspend accounts that break these rules.</p>
<h2>Mod Apps</h2>
<p>Files and links in the Mod Apps section are provided as-is by the site team or third parties. We are not affiliated with the original developers or publishers, and all names and trademarks belong to their owners. Modified apps can break, stop working, or violate the rules of the original app or game; they can also be unsafe. You download and install them entirely at your own risk and should scan files before opening them. If you see a problem, use the “Report” button on the app page.</p>
<h2>Games and predictions</h2>
<p>Sports predictions, quizzes and games on ${esc(SITE())} are for fun. Points have no cash value and are not gambling.</p>
<h2>Advertising</h2>
<p>The service shows ads, including ads served by Google. Please do not click ads for any reason other than genuine interest, and never ask others to.</p>
<h2>Copyright</h2>
<p>We respect intellectual property. See our <a href="/dmca">Copyright (DMCA) policy</a> to report infringing content.</p>
<h2>Paid features</h2>
<p>Paid plans and purchases are handled by our payment provider and are described at checkout. Unless the law says otherwise, payments are non-refundable once a feature has been delivered.</p>
<h2>Termination</h2>
<p>You can stop using the service at any time. We may suspend or end access if you break these Terms or put others at risk.</p>
<h2>Disclaimer and liability</h2>
<p>The service is provided “as is” without warranties of any kind. To the fullest extent allowed by law, ${esc(SITE())} is not liable for indirect or consequential losses, lost data, device damage, or anything that results from downloading or using third-party files.</p>
<h2>Changes and contact</h2>
<p>We may update these Terms; continued use means you accept the changes. Questions? Contact ${mailLink()}.</p>` },

  about: { title: 'About', body: () => `
<p>${esc(SITE())} is a community app where people share posts, follow each other, chat, listen to music, join communities and play along with football fixtures by predicting scores.</p>
<h2>What you can do here</h2>
<ul>
<li><b>Community:</b> post updates, photos and videos, follow people and join conversations.</li>
<li><b>Sports:</b> predict match scores before kickoff, climb the leaderboard and play quick football games.</li>
<li><b>Learn &amp; Labs:</b> short STEM and AI lessons with interactive practice labs.</li>
<li><b>Mod Apps:</b> browse modded apps and games with screenshots, feature lists and direct download links, plus ratings and reports from the community.</li>
</ul>
<p>We want ${esc(SITE())} to stay friendly and safe. Found a problem or have an idea? Visit the <a href="/contact">Contact page</a>.</p>` },

  dmca: { title: 'Copyright &amp; DMCA Policy', body: () => `
<p>${esc(SITE())} respects the rights of creators. If you believe content on our site infringes your copyright or other rights, send us a notice and we will review it promptly.</p>
<h2>How to send a takedown notice</h2>
<p>Email ${mailLink()} with: (1) your name and contact details; (2) a description of the work you say is infringed; (3) the exact address (URL) of the page or file on ${esc(SITE())}; (4) a statement that you have a good-faith belief the use is not authorised by the owner, its agent or the law; (5) a statement, under penalty of perjury, that the notice is accurate and that you are the owner or authorised to act for the owner; and (6) your physical or electronic signature.</p>
<h2>What we do</h2>
<p>When a valid notice arrives we remove or disable access to the material, and we may tell the person who posted it. We aim to act within a few business days.</p>
<h2>Counter-notice</h2>
<p>If you believe your content was removed by mistake, send us a counter-notice with your contact details, the location of the removed material and a statement under penalty of perjury that you believe it was removed by error.</p>
<h2>Repeat infringers</h2>
<p>We may suspend accounts of users who repeatedly infringe copyright.</p>` },

  contact: { title: 'Contact Us', body: () => `
<p>Questions, feedback, copyright requests or problems with a download? Send us a message${MAIL() ? ` or email ${mailLink()}` : ''}.</p>
<form id="cf" class="cf" autocomplete="on">
  <label>Your name<input name="name" maxlength="80" autocomplete="name"></label>
  <label>Email (so we can reply)<input name="email" type="email" maxlength="120" autocomplete="email"></label>
  <label>Message<textarea name="message" rows="6" maxlength="1500" required></textarea></label>
  <input name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
  <button type="submit">Send message</button>
  <p id="cfMsg" class="muted" role="status"></p>
</form>
<script>
var cfTok='',cfId=null;fetch('/api/site/config').then(function(r){return r.json()}).then(function(c){if(!c.turnstile)return;var d=document.createElement('div');d.id='cfBox';document.getElementById('cf').insertBefore(d,document.getElementById('cf').querySelector('button'));var s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';s.onload=function(){cfId=turnstile.render('#cfBox',{sitekey:c.turnstile,theme:'dark',callback:function(t){cfTok=t}})};document.head.appendChild(s)}).catch(function(){});
document.getElementById('cf').addEventListener('submit',async function(e){e.preventDefault();var f=e.target,m=document.getElementById('cfMsg'),b=f.querySelector('button');b.disabled=true;m.textContent='Sending…';
try{var r=await fetch('/api/site/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:f.name.value,email:f.email.value,message:f.message.value,website:f.website.value,cfToken:cfTok})});var d=await r.json();if(!r.ok)throw new Error(d.error||'Could not send.');f.reset();m.textContent='Thanks! Your message was sent.';}
catch(x){m.textContent=x.message;if(window.turnstile&&cfId!=null){turnstile.reset(cfId);cfTok=''}}b.disabled=false});
</script>` }
};

function render(req, slug) {
  const p = PAGES[slug]; if (!p) return null;
  const origin = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const title = p.title.replace(/&amp;/g, '&') + ' | ' + SITE();
  const nav = [['privacy', 'Privacy'], ['terms', 'Terms'], ['about', 'About'], ['dmca', 'DMCA'], ['contact', 'Contact']].map(([s, n]) => `<a href="/${s}"${s === slug ? ' aria-current="page"' : ''}>${n}</a>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(p.title.replace(/&amp;/g, '&'))} for ${esc(SITE())}."><link rel="canonical" href="${esc(origin + '/' + slug)}"><link rel="icon" href="/icon-192.png">
<script src="/consent.js"></script>${adsenseTags()}
<style>
:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;background:#000;color:#e8ecea;font:16px/1.65 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
header,footer{max-width:760px;margin:0 auto;padding:14px 16px;display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;justify-content:space-between}
header a.brand{display:flex;align-items:center;gap:8px;font-weight:800;font-size:20px;color:#fff;text-decoration:none}header a.brand img{width:30px;height:30px;border-radius:8px}
nav{display:flex;flex-wrap:wrap;gap:6px 14px}nav a,footer a{color:#9da5a2;text-decoration:none;font-size:14px}nav a[aria-current],nav a:hover,footer a:hover{color:#12d979}
main{max-width:760px;margin:0 auto;padding:8px 16px 40px}h1{font-size:28px;margin:12px 0 4px}h2{font-size:18px;margin:26px 0 6px;color:#fff}p,li{color:#c9d1ce}ul{padding-left:20px}a{color:#12d979}
.muted{color:#9da5a2;font-size:13px}.cf{display:grid;gap:12px;max-width:520px}.cf label{display:grid;gap:6px;font-size:14px;color:#9da5a2}
.cf input,.cf textarea{background:#0f1211;border:1px solid #2c3230;border-radius:10px;color:#fff;padding:11px 12px;font:inherit}.cf button{background:#12d979;color:#000;font-weight:800;border:0;border-radius:10px;padding:12px;font:inherit;font-weight:800;cursor:pointer}.cf button[disabled]{opacity:.6}
</style></head><body>
<header><a class="brand" href="/"><img src="/icon-192.png" alt="">${esc(SITE())}</a><nav>${nav}</nav></header>
<main><h1>${p.title}</h1>${slug === 'contact' || slug === 'about' ? '' : `<p class="muted">Last updated: ${UPDATED}</p>`}${p.body()}</main>
<footer><span class="muted">© ${new Date().getFullYear()} ${esc(SITE())}</span><nav>${nav}<a href="/">Open app</a></nav></footer>
</body></html>`;
}
module.exports = { render, SLUGS: Object.keys(PAGES) };
