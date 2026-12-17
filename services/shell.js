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
// Native-app feel inside the Android TWA: pinch-zoom locked, black background before any CSS loads (no white flash).
const VIEWPORT = '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />';
const BOOT = '<meta name="mobile-web-app-capable" content="yes"><style id="boot-bg">html,body{background:#000}html{overscroll-behavior-y:none}</style>';
function indexHtml() {
  let html = fs.readFileSync(FILE, 'utf8');
  html = /<meta[^>]+name=["']viewport["'][^>]*>/i.test(html) ? html.replace(/<meta[^>]+name=["']viewport["'][^>]*>/i, VIEWPORT) : html.replace('</head>', VIEWPORT + '</head>');
  const tags = BOOT + adsenseTags();
  return html.replace('</head>', tags + '</head>');
}
module.exports = { indexHtml, adsenseClient: client, adsenseTags };
