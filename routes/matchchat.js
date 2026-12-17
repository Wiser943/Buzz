// Chat under each match: GET is public, POST needs a login.
const router = require('express').Router();
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const Match = require('../models/Match');
const MatchChat = require('../models/MatchChat');
const { scan } = require('../services/moderation.service');
router.get('/matches/:id/chat', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Match not found.' });
    const m = await Match.findById(req.params.id).lean(); if (!m) return res.status(404).json({ error: 'Match not found.' });
    const list = await MatchChat.find({ match: m._id }).sort({ createdAt: -1 }).limit(60).populate('user', 'username displayName avatarUrl').lean();
    res.json({ match: { _id: m._id, home: m.home, away: m.away, league: m.league, kickoff: m.kickoff, status: m.status, live: !!m.live, liveHome: m.liveHome, liveAway: m.liveAway, liveMinute: m.liveMinute, homeScore: m.homeScore, awayScore: m.awayScore, homeCrest: m.homeCrest, awayCrest: m.awayCrest, lineups: m.lineups }, messages: list.reverse().map(x => ({ _id: x._id, text: x.text, createdAt: x.createdAt, user: x.user ? { username: x.user.username, displayName: x.user.displayName, avatarUrl: x.user.avatarUrl } : null })) });
  } catch (e) { next(e); }
});
router.post('/matches/:id/chat', auth, rateLimit({ windowMs: 600e3, max: 25, by: 'user', message: 'Slow down a little.' }), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !(await Match.exists({ _id: req.params.id }))) return res.status(404).json({ error: 'Match not found.' });
    const text = String(req.body?.text || '').trim().slice(0, 200);
    if (text.length < 1) return res.status(400).json({ error: 'Write a message first.' });
    if (scan(text).reject) return res.status(400).json({ error: 'That message contains disallowed words.' });
    const m = await MatchChat.create({ match: req.params.id, user: req.user._id, text });
    res.status(201).json({ message: { _id: m._id, text, createdAt: m.createdAt, user: { username: req.user.username, displayName: req.user.displayName, avatarUrl: req.user.avatarUrl } } });
  } catch (e) { next(e); }
});
module.exports = router;
