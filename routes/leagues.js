// Private prediction leagues for friends, plus live match chat.
const router = require('express').Router();
const mongoose = require('mongoose');
const crypto = require('crypto');
const auth = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const League = require('../models/League');
const Prediction = require('../models/Prediction');
const User = require('../models/User');
router.use(auth);
const newCode = () => crypto.randomBytes(4).toString('base64url').replace(/[^A-Za-z0-9]/g, 'x').slice(0, 6).toUpperCase();
router.get('/', async (req, res, next) => {
  try { const l = await League.find({ members: req.user._id }).sort({ createdAt: -1 }).limit(20).lean(); res.json({ leagues: l.map(x => ({ _id: x._id, name: x.name, code: x.code, members: x.members.length, mine: String(x.owner) === String(req.user._id) })) }); } catch (e) { next(e); }
});
router.post('/', rateLimit({ windowMs: 3600e3, max: 10, by: 'user' }), async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (name.length < 3 || name.length > 30) return res.status(400).json({ error: 'League name must be 3 to 30 characters.' });
    if ((await League.countDocuments({ owner: req.user._id })) >= 5) return res.status(400).json({ error: 'You can own up to 5 leagues.' });
    for (let i = 0; i < 5; i++) { try { const l = await League.create({ name, code: newCode(), owner: req.user._id, members: [req.user._id] }); return res.status(201).json({ league: { _id: l._id, name: l.name, code: l.code } }); } catch (e) { if (e.code !== 11000) throw e; } }
    res.status(500).json({ error: 'Could not create the league. Try again.' });
  } catch (e) { next(e); }
});
router.post('/join', rateLimit({ windowMs: 600e3, max: 20, by: 'user' }), async (req, res, next) => {
  try {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const l = await League.findOne({ code }); if (!l) return res.status(404).json({ error: 'No league with that code.' });
    if (l.members.some(m => String(m) === String(req.user._id))) return res.json({ league: { _id: l._id, name: l.name }, already: true });
    if (l.members.length >= 50) return res.status(400).json({ error: 'This league is full (50 members).' });
    if ((await League.countDocuments({ members: req.user._id })) >= 10) return res.status(400).json({ error: 'You can be in up to 10 leagues.' });
    await League.updateOne({ _id: l._id }, { $addToSet: { members: req.user._id } });
    res.json({ league: { _id: l._id, name: l.name } });
  } catch (e) { next(e); }
});
router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'League not found.' });
    const l = await League.findById(req.params.id).lean();
    if (!l || !l.members.some(m => String(m) === String(req.user._id))) return res.status(404).json({ error: 'League not found.' });
    const agg = await Prediction.aggregate([{ $match: { user: { $in: l.members } } }, { $group: { _id: '$user', pts: { $sum: '$points' }, picks: { $sum: 1 } } }]);
    const by = new Map(agg.map(a => [String(a._id), a]));
    const users = await User.find({ _id: { $in: l.members } }).select('username displayName avatarUrl').lean();
    const board = users.map(u => ({ username: u.username, displayName: u.displayName, avatarUrl: u.avatarUrl, points: by.get(String(u._id))?.pts || 0, picks: by.get(String(u._id))?.picks || 0, me: String(u._id) === String(req.user._id) })).sort((a, b) => b.points - a.points || b.picks - a.picks);
    res.json({ league: { _id: l._id, name: l.name, code: l.code, owner: String(l.owner) === String(req.user._id) }, board });
  } catch (e) { next(e); }
});
router.delete('/:id/leave', async (req, res, next) => {
  try { await League.updateOne({ _id: req.params.id }, { $pull: { members: req.user._id } }); const l = await League.findById(req.params.id).select('members'); if (l && !l.members.length) await League.deleteOne({ _id: l._id }); res.json({ ok: true }); } catch (e) { next(e); }
});
module.exports = router;
