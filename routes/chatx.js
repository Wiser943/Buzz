const router = require('express').Router();
const auth = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const stream = require('../services/stream');
const { canMessage } = require('./messages');
router.use(auth);
const TTL = [0, 86400, 604800, 7776000];
const load = async (req, res) => {
  const other = await User.findOne({ username: String(req.params.username).toLowerCase() }).select('_id');
  if (!other || !(await canMessage(req.user._id, other._id))) { res.status(403).json({ error: 'You cannot do that with this user.' }); return null; }
  const key = [String(req.user._id), String(other._id)].sort().join(':');
  return { other, key: (await Conversation.findOne({ participants: { $all: [req.user._id, other._id] }, isGroup: { $ne: true } }))?.key || key };
};
router.get('/settings/:username', async (req, res, next) => { try {
  const x = await load(req, res); if (!x) return;
  const c = await Conversation.findOne({ key: x.key });
  res.json({ ttl: c?.ttl || 0, muted: !!c?.mutedBy?.some(id => String(id) === String(req.user._id)) });
} catch (e) { next(e); } });
router.post('/settings/:username', async (req, res, next) => { try {
  const x = await load(req, res); if (!x) return;
  const c = await Conversation.findOne({ key: x.key });
  if (!c) return res.status(400).json({ error: 'Send a message first.' });
  if (TTL.includes(req.body.ttl)) c.ttl = req.body.ttl;
  if (typeof req.body.muted === 'boolean') { c.mutedBy.pull(req.user._id); if (req.body.muted) c.mutedBy.push(req.user._id); }
  await c.save(); res.json({ ok: true });
} catch (e) { next(e); } });
router.get('/ice', (_req, res) => {
  const ice = [{ urls: 'stun:stun.l.google.com:19302' }];
  if (process.env.TURN_URL) ice.push({ urls: process.env.TURN_URL, username: process.env.TURN_USER, credential: process.env.TURN_PASS });
  res.json({ ice });
});
router.post('/call/:username', rateLimit({ windowMs: 60000, max: 30, by: 'user', message: 'Too many calls. Wait a minute.' }), async (req, res, next) => { try {
  const x = await load(req, res); if (!x) return;
  const { type, sdp, video, id } = req.body;
  if (!['offer', 'answer', 'end'].includes(type) || String(sdp || '').length > 60000) return res.status(400).json({ error: 'Invalid call.' });
  if (type === 'offer' && (await User.findById(x.other._id).select('settings.privacy.allowCalls'))?.settings?.privacy?.allowCalls === 'nobody') return res.status(403).json({ error: 'This person is not accepting calls.' });
  stream.push(x.other._id, 'call', { from: req.user.username, name: req.user.displayName || req.user.username, type, sdp, video: !!video, id: String(id).slice(0, 40) });
  res.json({ ok: true });
} catch (e) { next(e); } });
module.exports = router;
