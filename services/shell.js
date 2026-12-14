// Serves public/index.html and, when ADSENSE_CLIENT is set, adds the Google AdSense tags to <head>
// (AdSense needs the script on every page and the account meta tag for site verification).
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'public', 'index.html');
const client = () => { const c = String(process.env.ADSENSE_CLIENT || '').trim(); return /^ca-pub-\d+$/.test(c) ? c : ''; };
function adsenseTags() {
  const c = client();
  return c ? `<meta name="google-adsense-account" content="${c}"><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${c}" crossorigin="anonymous"></script>` : '';
}
function indexHtml() {
  const html = fs.readFileSync(FILE, 'utf8'), tags = adsenseTags();
  return tags ? html.replace('</head>', tags + '</head>') : html;
}
module.exports = { indexHtml, adsenseClient: client, adsenseTags };
