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
  const o = origin(req), urls = ['/', '/apps', '/sports', '/learn', '/labs', ...pages.SLUGS.map(s => '/' + s)].map(p => ({ loc: o + p }));
  try {
    if (mongoose.connection.readyState === 1) {
      const apps = await ModApp.find({ status: 'published' }).select('slug updatedAt').sort({ updatedAt: -1 }).limit(2000).lean();
      apps.forEach(a => urls.push({ loc: `${o}/apps/${encodeURIComponent(a.slug)}`, last: a.updatedAt }));
    }
  } catch (_) {}
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${x(u.loc)}</loc>${u.last ? `<lastmod>${new Date(u.last).toISOString().slice(0, 10)}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>`);
});

router.post('/api/site/contact', rateLimit({ windowMs: 3600e3, max: 5, message: 'Too many messages. Please try again later.' }), async (req, res, next) => {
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
module.exports = router;
