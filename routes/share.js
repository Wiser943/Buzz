// Serves the app shell with Open Graph tags so links shared on WhatsApp, X, Telegram etc. show a title, text and image.
const router = require('express').Router();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Post = require('../models/Post');
const User = require('../models/User');
const { indexHtml } = require('../services/shell');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const origin = req => (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
const abs = (req, u) => !u ? '' : /^https?:/i.test(u) ? u : origin(req) + (u.startsWith('/') ? u : '/' + u);
function page(req, { title, desc, image, type = 'website', extra = '', noscript = '' }) {
  let html = indexHtml();
  const url = origin(req) + req.originalUrl.split('?')[0], img = abs(req, image) || origin(req) + '/icon-512.png';
  const tags = `<meta property="og:site_name" content="Buzzer"><meta property="og:type" content="${type}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${esc(img)}"><meta name="description" content="${esc(desc)}">`;
  html = /<title>[\s\S]*?<\/title>/i.test(html) ? html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(title)}</title>`) : html.replace('</head>', `<title>${esc(title)}</title></head>`);
  html = html.replace('</head>', tags + `<link rel="canonical" href="${esc(url)}">` + extra + '</head>');
  return noscript ? html.replace(/<body[^>]*>/i, m => m + `<noscript>${noscript}</noscript>`) : html;
}
router.get('/post/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return next();
    const p = await Post.findById(req.params.id).populate('author', 'username displayName avatarUrl');
    if (!p || p.status !== 'published') return next();
    const by = p.author?.displayName || p.author?.username || 'Buzzer member';
    const image = p.mediaType === 'image' && p.media?.[0] ? p.media[0] : p.author?.avatarUrl;
    res.type('html').send(page(req, { title: `${by} on Buzzer`, desc: (p.text || 'Check out this post on Buzzer.').slice(0, 200), image, type: 'article' }));
  } catch (e) { next(); }
});
router.get('/u/:username', async (req, res, next) => {
  try {
    const u = await User.findOne({ username: String(req.params.username).toLowerCase(), status: 'active' }).select('username displayName avatarUrl bio');
    if (!u) return next();
    res.type('html').send(page(req, { title: `${u.displayName} (@${u.username}) on Buzzer`, desc: u.bio || `Follow ${u.displayName} on Buzzer.`, image: u.avatarUrl, type: 'profile' }));
  } catch (e) { next(); }
});
const ModApp = require('../models/ModApp');
// /apps/<slug>: each mod gets its own title, description, preview image and structured data for Google and link previews
router.get('/apps/:slug', async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) return next();
    const a = await ModApp.findOne({ slug: String(req.params.slug).toLowerCase(), status: 'published' }).lean();
    if (!a) return next();
    const feats = (a.modFeatures || []).slice(0, 4).join(', ');
    const desc = (`${a.title} ${a.version || ''} for ${a.platform}.${feats ? ' Mod features: ' + feats + '.' : ''} ${a.description || ''}`).replace(/\s+/g, ' ').trim().slice(0, 200);
    const ld = { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: a.title, operatingSystem: a.platform, applicationCategory: ['Games', 'Sports', 'Action', 'Arcade', 'Racing'].includes(a.category) ? 'GameApplication' : 'MultimediaApplication', softwareVersion: a.version, image: abs(req, a.logoUrl || (a.screenshots || [])[0] || ''), description: desc, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } };
    if (a.ratingCount > 0) ld.aggregateRating = { '@type': 'AggregateRating', ratingValue: a.rating, ratingCount: a.ratingCount };
    const noscript = `<h1>${esc(a.title)}</h1><p>${esc(desc)}</p>${feats ? `<ul>${(a.modFeatures || []).map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}<p><a href="/apps">All mod apps</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>`;
    res.type('html').send(page(req, { title: `${a.title} ${a.version || ''} MOD – Download | Buzzer`.replace(/\s+/g, ' '), desc, image: a.logoUrl || (a.screenshots || [])[0], extra: `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`, noscript }));
  } catch (e) { next(); }
});
module.exports = router;
