require('dotenv').config();
const express = require('express');
const path = require('path');
const { connectDatabase } = require('./config/database');
const securityHeaders = require('./middleware/securityHeaders');
const app = express();
const PORT = process.env.PORT || 3000;
app.disable('x-powered-by');
app.set('trust proxy', 1); // Render sits behind a proxy; needed for correct client IPs in rate limits
app.use(securityHeaders);
const payments = require('./routes/payments');
app.post('/api/payments/webhook', payments.webhook); // raw body, must come before express.json()
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
// no-cache on html/js/css so a redeploy is picked up immediately (browsers revalidate with ETag)
if (process.env.UPLOAD_DIR) app.use('/uploads', express.static(process.env.UPLOAD_DIR));
// icons are served from our own server (the old unpkg CDN link made /admin hang when the CDN was slow or blocked)
app.use('/', require('./routes/site'));
const gate = require('./services/gate');
app.get('/api/features', async (_req, res) => {
  const modApps = await gate.refresh();
  res.json({ modApps, ai: !!process.env.GEMINI_API_KEY, payments: !!process.env.PAYSTACK_SECRET_KEY, liveSports: !!process.env.FOOTBALL_DATA_API_KEY, turnstile: !!process.env.TURNSTILE_SITE_KEY });
});
app.use(gate.middleware);
app.use('/vendor', express.static(path.join(__dirname, 'node_modules', 'lucide', 'dist', 'umd'), { maxAge: '7d' }));
app.get('/ads.txt', (_req, res) => {
  const c = require('./services/shell').adsenseClient();
  if (!c) return res.status(404).type('text/plain').send('ads.txt is not set up. Set ADSENSE_CLIENT in the environment.');
  res.type('text/plain').send(`google.com, ${c.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0\n`);
});
app.use(express.static(path.join(__dirname, 'public'), { index: false, setHeaders: (res, file) => { if (/\.(html|js|css)$/.test(file)) res.setHeader('Cache-Control', 'no-cache'); } }));
app.get('/api/health', (_req, res) => {
  const mongoose = require('mongoose');
  res.json({ app: 'Buzzer', status: 'running', database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' });
});
const rateLimit = require('./middleware/rateLimit');
app.use('/', require('./routes/share'));
app.use('/api/account', require('./routes/account'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/points', require('./routes/points'));
app.use('/api/games', require('./routes/games'));
app.post(['/api/auth/register', '/api/auth/forgot'], require('./services/turnstile').human);
app.use('/api/auth', rateLimit({ windowMs: 15 * 60000, max: 40, message: 'Too many attempts. Try again in a few minutes.' }), require('./routes/auth'));
app.use('/api/stream', require('./routes/stream'));
app.use('/api/search', rateLimit({ max: 60 }), require('./routes/search'));
app.use('/api/stories', require('./routes/stories'));
app.use('/api/music', require('./routes/music'));
app.use('/api/movies', require('./routes/movies'));
app.use('/api/communities', require('./routes/communities'));
app.use('/api/opportunities', require('./routes/opportunities'));
app.use('/api/payments', payments.router);
app.use('/api/appeals', require('./routes/appeals'));
app.use('/api/profile', require('./routes/profile'));
if (!process.env.IMGBB_API_KEY) console.warn('[uploads] IMGBB_API_KEY is not set: images are saved on local disk and will be lost on redeploy.');
app.use('/api/posts', require('./routes/posts'));
app.use('/api/explore', require('./routes/explore'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/messages', require('./routes/messages'));
app.use('/api/sports', require('./routes/matchchat'));
app.use('/api/sports', require('./routes/sports'));
app.use('/api/safety', require('./routes/safety'));
app.use('/api/manage', require('./routes/manage'));
app.use('/api/pfx', require('./routes/pfx'));
app.use('/api/chat', require('./routes/chatx'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/ads', require('./routes/ads'));
app.use('/api/uploads', require('./routes/uploads'));
app.use('/api/learn', require('./routes/learn'));
app.use('/api/labs', require('./routes/labs'));
app.use('/api/push', require('./routes/push'));
app.use('/api/news', require('./routes/news'));
app.use('/api/engage', require('./routes/engage'));
app.use('/api/leagues', require('./routes/leagues'));
app.use('/api/apps', require('./routes/appsx'));
app.use('/api/apps', require('./routes/apps'));
process.on('unhandledRejection', e => console.error('[unhandledRejection]', e));
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: 'Unexpected server error.' });
});
app.get(['/admn', '/admn/*'], (req, res) => res.redirect(302, req.path.replace(/^\/admn/, '/admin')));
app.get(['/admin', '/admin/*'], (_req, res) => { res.setHeader('Cache-Control', 'no-store'); res.sendFile(path.join(__dirname, 'public', 'admin.html')); });
app.get('/api/*', (_req, res) => res.status(404).json({ error: 'Not found.' }));
// Anything that looks like a file (old image, wp-login.php, ...) is a real 404; the app shows its friendly 404 page.
// App pages are client-side routes, so they keep a normal 200 and the app decides when a page does not exist.
app.get('*', (req, res) => res.status(/\.[a-z0-9]{2,5}$/i.test(req.path) ? 404 : 200).type('html').send(require('./services/shell').indexHtml()));
if (process.env.MONGODB_URI) {
  connectDatabase().then(async () => {
    const emails = (process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map(x => x.trim()).filter(Boolean);
    if (emails.length) {
      await require('./models/User').updateMany({ email: { $in: emails } }, { role: 'admin', isVerified: true });
    }
    await Promise.all([
      require('./routes/learn').seed?.().catch(e => console.error('[learn seed]', e.message)),
      require('./routes/labs').seed?.().catch(e => console.error('[labs seed]', e.message))
    ]);
    const ps = require('./services/paystack.service');
    setInterval(() => { require('./services/bot').dailyFixtures().catch(e => console.error('[bot]', e.message)); require('./services/levels').sweep().catch(() => {}); require('./services/communityRewards').sweep().catch(() => {}); }, 30 * 60e3).unref();
    const fx = require('./services/fixtures'); setTimeout(() => fx.sync(true), 8000).unref(); setInterval(() => fx.sync(), 30 * 60e3).unref();
    // push alerts: 30-minute kickoff reminder
    const push = require('./services/push'), Match = require('./models/Match');
    if (push.enabled()) setInterval(async () => {
      try {
        const list = await Match.find({ status: 'upcoming', kickoffNotified: { $ne: true }, kickoff: { $gt: new Date(), $lte: new Date(Date.now() + 30 * 60e3) } }).limit(20);
        for (const m of list) {
          const r = await Match.updateOne({ _id: m._id, kickoffNotified: { $ne: true } }, { kickoffNotified: true });
          if (r.modifiedCount) push.notifyTopic('matches', { title: 'Kickoff soon', body: `${m.home} vs ${m.away} starts in about 30 minutes. Predict the score now!`, url: '/sports', tag: 'ko-' + m._id }).catch(() => {});
        }
      } catch (e) { console.error('[push] kickoff job:', e.message); }
    }, 60e3).unref();
    // live scores every 2 minutes; scheduled mod apps go public when their time comes
    setInterval(() => fx.syncLive().catch(() => {}), 2 * 60e3).unref();
    const ModApp = require('./models/ModApp');
    setInterval(async () => {
      try {
        const due = await ModApp.find({ status: 'scheduled', publishAt: { $lte: new Date() } }).limit(20);
        for (const a of due) {
          const r = await ModApp.updateOne({ _id: a._id, status: 'scheduled' }, { status: 'published' });
          if (r.modifiedCount && await require('./services/gate').refresh()) push.notifyTopic('apps', { title: 'New mod: ' + a.title, body: String((a.modFeatures || [])[0] || a.description || 'Tap to see the details and download.').slice(0, 110), url: '/apps/' + a.slug, tag: 'mod-' + a._id, image: a.logoUrl || undefined }).catch(() => {});
        }
      } catch (e) { console.error('[apps] scheduler:', e.message); }
    }, 60e3).unref();
    // download-link health check: 2 minutes after start, then daily
    const lc = require('./services/linkcheck');
    setTimeout(() => lc.checkAll().catch(() => {}), 120e3).unref();
    setInterval(() => lc.checkAll().catch(() => {}), 24 * 3600e3).unref();
    // weekly digest: Sundays 08:00 UTC (once per week, guarded in the database)
    setInterval(() => { const n = new Date(); if (n.getUTCDay() === 0 && n.getUTCHours() === 8) require('./services/digest').sendWeekly().catch(e => console.error('[digest]', e.message)); }, 30 * 60e3).unref();
    await ps.expireBadges(); setInterval(() => ps.expireBadges().catch(e => console.error(e.message)), 3600e3).unref();
  }).catch(err => { console.error('MongoDB connection failed:', err.message); process.exitCode = 1; });
} else {
  console.warn('MONGODB_URI is missing. MongoDB-backed endpoints will not work until configured.');
}
{ const m = require('./services/storage').mode(); if (m === 'ephemeral') console.warn('[storage] Uploads are saved on this server\'s disk and will be LOST on every redeploy. Set S3_* variables (Cloudflare R2 / Backblaze) or mount a disk and set UPLOAD_DIR.'); else console.log('[storage] uploads mode: ' + m); }
app.listen(PORT, () => console.log(`Buzzer is running at http://localhost:${PORT}`));
