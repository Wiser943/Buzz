const router = require('express').Router();
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const optionalAuth = require('../middleware/optionalAuth');
const rateLimit = require('../middleware/rateLimit');
const User = require('../models/User');
const Match = require('../models/Match');
const Prediction = require('../models/Prediction');
const { MatchPoll, MatchSentiment } = require('../models/MatchPoll');
const { POINTS } = require('../services/sports.service');
const { scan } = require('../services/moderation.service');

router.get('/matches', optionalAuth, async (req, res, next) => {
  try {
    require('../services/fixtures').sync().catch(() => {});
    const matches = await Match.find().sort({ kickoff: -1 }).limit(60).lean();
    const mine = req.user ? await Prediction.find({ user: req.user._id, match: { $in: matches.map(m => m._id) } }).lean() : [];
    const by = new Map(mine.map(p => [String(p.match), p]));
    const now = Date.now();
    res.json({ points: POINTS, matches: matches.map(m => ({ ...m, locked: m.status !== 'upcoming' || new Date(m.kickoff) <= now, myPrediction: by.get(String(m._id)) || null })) });
  } catch (e) { next(e); }
});

router.post('/matches/:id/predict', auth, async (req, res, next) => {
  try {
    const home = Number(req.body.home), away = Number(req.body.away);
    if (![home, away].every(n => Number.isInteger(n) && n >= 0 && n <= 30)) return res.status(400).json({ error: 'Enter whole-number scores between 0 and 30.' });
    const m = await Match.findById(req.params.id);
    if (!m) return res.status(404).json({ error: 'Match not found.' });
    if (m.status !== 'upcoming' || m.kickoff <= new Date()) return res.status(400).json({ error: 'Predictions are closed for this match.' });
    const prediction = await Prediction.findOneAndUpdate({ user: req.user._id, match: m._id }, { home, away }, { upsert: true, new: true, setDefaultsOnInsert: true });
    res.json({ prediction });
  } catch (e) { next(e); }
});

router.get('/leaderboard', optionalAuth, async (req, res, next) => {
  try {
    const top = await User.find({ predPoints: { $gt: 0 }, status: 'active' }).sort({ predPoints: -1, createdAt: 1 }).limit(50).select('username displayName avatarUrl isVerified predPoints');
    let me = null;
    if (req.user) me = { points: req.user.predPoints || 0, rank: (await User.countDocuments({ predPoints: { $gt: req.user.predPoints || 0 }, status: 'active' })) + 1 };
    res.json({ leaders: top, me });
  } catch (e) { next(e); }
});

// Prediction analytics: per-league accuracy, exact-score rate, form guide, and streak
router.get('/analytics', auth, async (req, res, next) => {
  try {
    const preds = await Prediction.find({ user: req.user._id }).sort({ updatedAt: -1 }).limit(500).populate('match', 'league home away homeScore awayScore status kickoff').lean();
    const settled = preds.filter(p => p.points !== null && p.points !== undefined);
    const byLeague = {};
    for (const p of settled) {
      const league = p.match?.league || 'Other';
      const entry = byLeague[league] || { league, total: 0, correct: 0, exact: 0, points: 0 };
      entry.total++;
      if (p.points > 0) entry.correct++;
      if (p.points >= POINTS.exact) entry.exact++;
      entry.points += p.points;
      byLeague[league] = entry;
    }
    const leagues = Object.values(byLeague).map(l => ({ ...l, accuracy: l.total ? Math.round((l.correct / l.total) * 100) : 0 })).sort((a, b) => b.points - a.points);
    const correct = settled.filter(p => p.points > 0).length;
    const exact = settled.filter(p => p.points >= POINTS.exact).length;
    let streak = 0;
    for (const p of settled) { if (p.points > 0) streak++; else break; }
    const form = settled.slice(0, 5).map(p => p.points >= POINTS.exact ? 'E' : p.points > 0 ? 'W' : 'L');
    res.json({
      total: preds.length,
      settled: settled.length,
      correct,
      exact,
      accuracy: settled.length ? Math.round((correct / settled.length) * 100) : 0,
      exactRate: settled.length ? Math.round((exact / settled.length) * 100) : 0,
      streak,
      form,
      points: settled.reduce((n, p) => n + p.points, 0),
      byLeague: leagues
    });
  } catch (e) { next(e); }
});

// Head-to-head rivalry stats against another member
router.get('/head-to-head/:username', auth, async (req, res, next) => {
  try {
    const rival = await User.findOne({ username: String(req.params.username).toLowerCase() }).select('_id username displayName avatarUrl predPoints').lean();
    if (!rival) return res.status(404).json({ error: 'Member not found.' });
    const [mine, theirs] = await Promise.all([
      Prediction.find({ user: req.user._id, points: { $ne: null } }).select('match points').lean(),
      Prediction.find({ user: rival._id, points: { $ne: null } }).select('match points').lean()
    ]);
    const myMap = new Map(mine.map(p => [String(p.match), p.points]));
    let shared = 0, myWins = 0, theirWins = 0, draws = 0, mySharedPts = 0, theirSharedPts = 0;
    for (const tp of theirs) {
      const mp = myMap.get(String(tp.match));
      if (mp === undefined) continue;
      shared++;
      mySharedPts += mp;
      theirSharedPts += tp.points;
      if (mp > tp.points) myWins++;
      else if (tp.points > mp) theirWins++;
      else draws++;
    }
    res.json({
      rival: { username: rival.username, displayName: rival.displayName, avatarUrl: rival.avatarUrl, totalPoints: rival.predPoints || 0 },
      me: { username: req.user.username, totalPoints: req.user.predPoints || 0 },
      sharedMatches: shared,
      myWins,
      theirWins,
      draws,
      mySharedPoints: mySharedPts,
      theirSharedPoints: theirSharedPts
    });
  } catch (e) { next(e); }
});

// Crowd sentiment meter for a live or upcoming match (home / draw / away)
router.get('/matches/:id/sentiment', optionalAuth, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid match id.' });
    const rows = await MatchSentiment.find({ match: req.params.id }).select('user pick').lean();
    const counts = { home: 0, draw: 0, away: 0 };
    let myPick = null;
    for (const r of rows) {
      counts[r.pick] = (counts[r.pick] || 0) + 1;
      if (req.user && String(r.user) === String(req.user._id)) myPick = r.pick;
    }
    const total = counts.home + counts.draw + counts.away;
    const pct = k => total ? Math.round((counts[k] / total) * 100) : 0;
    res.json({ total, counts, percentages: { home: pct('home'), draw: pct('draw'), away: pct('away') }, myPick });
  } catch (e) { next(e); }
});

router.post('/matches/:id/sentiment', auth, rateLimit({ windowMs: 60000, max: 30, by: 'user' }), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid match id.' });
    const pick = String(req.body?.pick || '');
    if (!['home', 'draw', 'away'].includes(pick)) return res.status(400).json({ error: 'Pick home, draw, or away.' });
    if (!(await Match.exists({ _id: req.params.id }))) return res.status(404).json({ error: 'Match not found.' });
    await MatchSentiment.findOneAndUpdate({ match: req.params.id, user: req.user._id }, { pick }, { upsert: true, new: true });
    const rows = await MatchSentiment.find({ match: req.params.id }).select('pick').lean();
    const counts = { home: 0, draw: 0, away: 0 };
    rows.forEach(r => { counts[r.pick] = (counts[r.pick] || 0) + 1; });
    const total = counts.home + counts.draw + counts.away;
    const pct = k => total ? Math.round((counts[k] / total) * 100) : 0;
    res.json({ ok: true, total, counts, percentages: { home: pct('home'), draw: pct('draw'), away: pct('away') }, myPick: pick });
  } catch (e) { next(e); }
});

// Live Watch-Room micro-polls
router.get('/matches/:id/polls', optionalAuth, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid match id.' });
    const polls = await MatchPoll.find({ match: req.params.id }).sort({ createdAt: -1 }).limit(15).lean();
    const me = req.user ? String(req.user._id) : null;
    res.json({
      polls: polls.map(p => {
        const totalVotes = p.options.reduce((n, o) => n + (o.votes?.length || 0), 0);
        let myOption = null;
        const options = p.options.map((o, i) => {
          const votes = o.votes?.length || 0;
          if (me && o.votes?.some(id => String(id) === me)) myOption = i;
          return { label: o.label, votes, pct: totalVotes ? Math.round((votes / totalVotes) * 100) : 0 };
        });
        return { id: p._id, question: p.question, options, totalVotes, myOption, closed: !!(p.closesAt && new Date(p.closesAt) <= new Date()), createdAt: p.createdAt };
      })
    });
  } catch (e) { next(e); }
});

router.post('/matches/:id/polls', auth, rateLimit({ windowMs: 600000, max: 5, by: 'user' }), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid match id.' });
    if (!(await Match.exists({ _id: req.params.id }))) return res.status(404).json({ error: 'Match not found.' });
    const question = String(req.body?.question || '').trim().slice(0, 140);
    const rawOpts = Array.isArray(req.body?.options) ? req.body.options.map(o => String(o || '').trim().slice(0, 60)).filter(Boolean) : [];
    const options = [...new Set(rawOpts)].slice(0, 4);
    if (question.length < 5) return res.status(400).json({ error: 'Poll question must be at least 5 characters.' });
    if (options.length < 2) return res.status(400).json({ error: 'Provide at least 2 unique options.' });
    if (scan(question, ...options).reject) return res.status(400).json({ error: 'Poll contains disallowed words.' });
    const minutes = Math.min(Math.max(Number(req.body?.durationMinutes) || 30, 5), 180);
    const poll = await MatchPoll.create({ match: req.params.id, creator: req.user._id, question, options: options.map(label => ({ label, votes: [] })), closesAt: new Date(Date.now() + minutes * 60e3) });
    res.status(201).json({ poll: { id: poll._id, question: poll.question, options: poll.options.map(o => ({ label: o.label, votes: 0, pct: 0 })), totalVotes: 0, myOption: null, closed: false, closesAt: poll.closesAt } });
  } catch (e) { next(e); }
});

router.post('/matches/:id/polls/:pollId/vote', auth, rateLimit({ windowMs: 60000, max: 40, by: 'user' }), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.pollId)) return res.status(400).json({ error: 'Invalid poll id.' });
    const idx = Number(req.body?.optionIndex);
    const poll = await MatchPoll.findOne({ _id: req.params.pollId, match: req.params.id });
    if (!poll) return res.status(404).json({ error: 'Poll not found.' });
    if (poll.closesAt && poll.closesAt <= new Date()) return res.status(400).json({ error: 'This poll is closed.' });
    if (!Number.isInteger(idx) || idx < 0 || idx >= poll.options.length) return res.status(400).json({ error: 'Invalid option.' });
    poll.options.forEach(o => { o.votes = o.votes.filter(id => String(id) !== String(req.user._id)); });
    poll.options[idx].votes.push(req.user._id);
    await poll.save();
    const totalVotes = poll.options.reduce((n, o) => n + o.votes.length, 0);
    res.json({
      ok: true,
      myOption: idx,
      totalVotes,
      options: poll.options.map(o => ({ label: o.label, votes: o.votes.length, pct: totalVotes ? Math.round((o.votes.length / totalVotes) * 100) : 0 }))
    });
  } catch (e) { next(e); }
});

module.exports = router;
