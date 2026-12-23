// Mod Apps extras: ratings & reviews, broken-link reports and app requests.
const router = require('express').Router();
const mongoose = require('mongoose');
const crypto = require('crypto');
const auth = require('../middleware/auth');
const optionalAuth = require('../middleware/optionalAuth');
const rateLimit = require('../middleware/rateLimit');
const ModApp = require('../models/ModApp');
const AppReview = require('../models/AppReview');
const Inbox = require('../models/Inbox');
const dbReady = () => mongoose.connection.readyState === 1;
const needDb = (_req, res, next) => dbReady() ? next() : res.status(503).json({ error: 'This feature needs the database.' });
const idQuery = id => mongoose.isValidObjectId(id) ? { _id: id } : { slug: String(id).toLowerCase() };
const findApp = id => ModApp.findOne({ ...idQuery(id), status: 'published' });
const ipHash = req => crypto.createHash('sha256').update(String(req.ip) + (process.env.JWT_SECRET || '')).digest('hex').slice(0, 16);
const REASONS = ['Link is broken', 'Wrong or corrupted file', 'Virus / unsafe', 'Mod not working', 'Other'];

async function recompute(appId) {
  const [r] = await AppReview.aggregate([{ $match: { app: new mongoose.Types.ObjectId(String(appId)) } }, { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } }]);
  if (r) await ModApp.updateOne({ _id: appId }, { rating: Math.min(5, Math.max(1, Math.round(r.avg * 10) / 10)), ratingCount: r.n });
  else await ModApp.updateOne({ _id: appId }, { ratingCount: 0 });
}

router.get('/:id/reviews', needDb, optionalAuth, async (req, res, next) => {
  try {
    const app = await findApp(req.params.id); if (!app) return res.status(404).json({ error: 'App not found.' });
    const list = await AppReview.find({ app: app._id }).sort({ createdAt: -1 }).limit(40).populate('user', 'username displayName avatarUrl isVerified').lean();
    const me = req.user ? String(req.user._id) : '';
    res.json({ rating: app.rating, ratingCount: app.ratingCount || 0, reviews: list.map(r => ({ _id: r._id, rating: r.rating, text: r.text, createdAt: r.createdAt, mine: !!me && String(r.user?._id) === me, user: r.user ? { username: r.user.username, displayName: r.user.displayName, avatarUrl: r.user.avatarUrl, isVerified: r.user.isVerified } : null })) });
  } catch (e) { next(e); }
});

router.post('/:id/reviews', needDb, auth, rateLimit({ windowMs: 3600e3, max: 20, message: 'Too many reviews. Try again later.' }), async (req, res, next) => {
  try {
    const app = await findApp(req.params.id); if (!app) return res.status(404).json({ error: 'App not found.' });
    const rating = Math.round(Number(req.body?.rating)), text = String(req.body?.text || '').trim().slice(0, 500);
    if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'Choose a rating from 1 to 5 stars.' });
    await AppReview.findOneAndUpdate({ app: app._id, user: req.user._id }, { rating, text }, { upsert: true, new: true, setDefaultsOnInsert: true });
    await recompute(app._id);
    const fresh = await ModApp.findById(app._id).select('rating ratingCount').lean();
    res.status(201).json({ ok: true, rating: fresh.rating, ratingCount: fresh.ratingCount });
  } catch (e) { next(e); }
});

router.delete('/reviews/:rid', needDb, auth, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.rid)) return res.status(404).json({ error: 'Review not found.' });
    const r = await AppReview.findById(req.params.rid); if (!r) return res.status(404).json({ error: 'Review not found.' });
    const staff = ['admin', 'moderator'].includes(req.user.role);
    if (!staff && String(r.user) !== String(req.user._id)) return res.status(403).json({ error: 'Not allowed.' });
    await r.deleteOne(); await recompute(r.app);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.post('/:id/report', needDb, optionalAuth, rateLimit({ windowMs: 3600e3, max: 6, message: 'Too many reports. Try again later.' }), async (req, res, next) => {
  try {
    const app = await findApp(req.params.id); if (!app) return res.status(404).json({ error: 'App not found.' });
    const reason = REASONS.includes(req.body?.reason) ? req.body.reason : 'Other', message = String(req.body?.message || '').trim().slice(0, 400), h = ipHash(req);
    const dupe = await Inbox.findOne({ type: 'report', app: app._id, ipHash: h, reason, status: 'open', createdAt: { $gt: new Date(Date.now() - 864e5) } }).select('_id').lean();
    if (!dupe) await Inbox.create({ type: 'report', app: app._id, appTitle: app.title, reason, message, user: req.user?._id, ipHash: h });
    res.status(201).json({ ok: true });
  } catch (e) { next(e); }
});

router.post('/requests', needDb, optionalAuth, rateLimit({ windowMs: 3600e3, max: 6, message: 'Too many requests. Try again later.' }), async (req, res, next) => {
  try {
    const name = String(req.body?.appName || '').trim().slice(0, 100), details = String(req.body?.details || '').trim().slice(0, 500), email = String(req.body?.email || '').trim().slice(0, 120);
    if (name.length < 2) return res.status(400).json({ error: 'Tell us which app or game you want.' });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'That email address does not look right.' });
    await Inbox.create({ type: 'request', appTitle: name, message: details, email, user: req.user?._id, ipHash: ipHash(req) });
    res.status(201).json({ ok: true });
  } catch (e) { next(e); }
});
module.exports = router;
module.exports.REASONS = REASONS;
