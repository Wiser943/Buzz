// Public site pages (privacy, terms, ...), robots.txt, sitemap.xml and the contact form.
const router = require('express').Router();
const mongoose = require('mongoose');
const crypto = require('crypto');
const rateLimit = require('../middleware/rateLimit');
const pages = require('../services/pages');
const Inbox = require('../models/Inbox');
const ModApp = require('../models/ModApp');
const origin = req => (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
const x = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const ipHash = req => crypto.createHash('sha256').update(String(req.ip) + (process.env.JWT_SECRET || '')).digest('hex').slice(0, 16);

pages.SLUGS.forEach(s => router.get('/' + s, (req, res) => res.type('html').send(pages.render(req, s))));

router.get('/robots.txt', (req, res) => res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${origin(req)}/sitemap.xml\n`));

router.get('/sitemap.xml', async (req, res) => {
  const modAppsOn = await require('../services/gate').refresh();
  const o = origin(req), paths = ['/', '/sports', '/learn', '/labs', ...(modAppsOn ? ['/apps'] : []), ...pages.SLUGS.map(s => '/' + s)];
  const urls = paths.map(p => ({ loc: o + p }));
  try {
    if (modAppsOn && mongoose.connection.readyState === 1) {
      const apps = await ModApp.find({ status: 'published' }).select('slug updatedAt').sort({ updatedAt: -1 }).limit(2000).lean();
      apps.forEach(a => urls.push({ loc: `${o}/apps/${encodeURIComponent(a.slug)}`, last: a.updatedAt }));
    }
  } catch (_) {}
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${x(u.loc)}</loc>${u.last ? `<lastmod>${new Date(u.last).toISOString().slice(0, 10)}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>`);
});

router.post('/api/site/contact', require('../services/turnstile').human, rateLimit({ windowMs: 3600e3, max: 5, message: 'Too many messages. Please try again later.' }), async (req, res, next) => {
  try {
    const b = req.body || {};
    if (b.website) return res.json({ ok: true });                           // honeypot: bots fill this in
    const message = String(b.message || '').trim().slice(0, 1500), email = String(b.email || '').trim().slice(0, 120);
    if (message.length < 10) return res.status(400).json({ error: 'Please write a little more (at least 10 characters).' });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'That email address does not look right.' });
    if (mongoose.connection.readyState !== 1) return res.status(503).json({ error: 'Messages are unavailable right now.' });
    await Inbox.create({ type: 'contact', name: String(b.name || '').trim().slice(0, 80), email, message, ipHash: ipHash(req) });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
router.get('/api/site/config', (_req, res) => res.json({ turnstile: require('../services/turnstile').enabled() ? process.env.TURNSTILE_SITE_KEY : null }));
// anonymous page-view counter (no cookies; see the Privacy page)
router.post('/api/site/hit', rateLimit({ windowMs: 60e3, max: 60 }), (req, res) => { require('../services/analytics').hit(req.body && req.body.path, req.ip, req.get('user-agent') || '').catch(() => {}); res.status(204).end(); });
// weekly digest unsubscribe link
router.get('/unsubscribe', async (req, res) => {
  const { u, t } = req.query, dg = require('../services/digest');
  let ok = false;
  try { if (mongoose.isValidObjectId(u) && t === dg.tok(String(u))) { await require('../models/User').updateOne({ _id: u }, { emailDigest: false }); ok = true; } } catch (_) {}
  res.status(ok ? 200 : 400).type('html').send(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;background:#000;color:#eee;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;padding:20px"><div><h2>${ok ? 'You are unsubscribed' : 'This link is not valid'}</h2><p style="color:#9da5a2">${ok ? 'You will no longer get the weekly digest.' : 'Please use the link from your email.'}</p><a style="color:#12d979" href="/">Back to the app</a></div>`);
});
// Android app (Trusted Web Activity) ownership file
router.get('/.well-known/assetlinks.json', (_req, res) => {
  const pkg = process.env.ANDROID_PACKAGE, sha = (process.env.ANDROID_SHA256 || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!pkg || !sha.length) return res.status(404).json({ error: 'Set ANDROID_PACKAGE and ANDROID_SHA256.' });
  res.json([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: sha } }]);
});

module.exports = router;
