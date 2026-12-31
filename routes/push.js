// Web push subscriptions. Alerts are sent by services/push.js.
const router = require('express').Router();
const mongoose = require('mongoose');
const optionalAuth = require('../middleware/optionalAuth');
const rateLimit = require('../middleware/rateLimit');
const PushSub = require('../models/PushSub');
const push = require('../services/push');
router.get('/key', (_req, res) => res.json({ key: push.enabled() ? process.env.VAPID_PUBLIC_KEY : null, topics: push.TOPICS }));
router.post('/subscribe', optionalAuth, rateLimit({ windowMs: 3600e3, max: 30 }), async (req, res, next) => {
  try {
    if (!push.enabled()) return res.status(503).json({ error: 'Alerts are not set up on this server yet.' });
    if (mongoose.connection.readyState !== 1) return res.status(503).json({ error: 'Database is not connected.' });
    const s = req.body?.subscription || {}, topics = [...new Set((Array.isArray(req.body?.topics) ? req.body.topics : []).filter(t => push.TOPICS.includes(t)))];
    if (typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || s.endpoint.length > 700 || !s.keys?.p256dh || !s.keys?.auth) return res.status(400).json({ error: 'Invalid subscription.' });
    if (!topics.length) { await PushSub.deleteOne({ endpoint: s.endpoint }); return res.json({ ok: true, topics: [] }); }
    await PushSub.findOneAndUpdate({ endpoint: s.endpoint }, { endpoint: s.endpoint, keys: { p256dh: String(s.keys.p256dh), auth: String(s.keys.auth) }, topics, ...(req.user ? { user: req.user._id } : {}) }, { upsert: true, setDefaultsOnInsert: true });
    res.json({ ok: true, topics });
  } catch (e) { next(e); }
});
router.post('/unsubscribe', async (req, res, next) => {
  try { if (typeof req.body?.endpoint === 'string' && mongoose.connection.readyState === 1) await PushSub.deleteOne({ endpoint: req.body.endpoint }); res.json({ ok: true }); } catch (e) { next(e); }
});
module.exports = router;
