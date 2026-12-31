const router = require('express').Router();
const auth = require('../middleware/auth'), optionalAuth = require('../middleware/optionalAuth');
const [User, Post, Follow, Block, Prediction] = ['User', 'Post', 'Follow', 'Block', 'Prediction'].map(n => require('../models/' + n));

router.post('/privacy', auth, async (req, res, next) => { try {
  const set = {}, { allowMessages, allowCalls, showRecord } = req.body;
  if (['mutual', 'nobody'].includes(allowMessages)) set['settings.privacy.allowMessages'] = allowMessages;
  if (['everyone', 'nobody'].includes(allowCalls)) set['settings.privacy.allowCalls'] = allowCalls;
  if (typeof showRecord === 'boolean') set['settings.privacy.showRecord'] = showRecord;
  await User.updateOne({ _id: req.user._id }, { $set: set }); res.json({ ok: true });
} catch (e) { next(e); } });

const Extra = require('../models/ProfileExtra'), Banner = require('../models/Banner'), Comment = require('../models/Comment');
const list = (v, n) => (Array.isArray(v) ? v : []).map(x => String(x).trim().slice(0, 30)).filter(Boolean).slice(0, n);
const byName = n => User.findOne({ username: String(n).toLowerCase() }).select('_id settings.privacy');

router.get('/banner/current', async (_q, res, next) => { try { res.json({ banners: await Banner.find().sort({ createdAt: -1 }).limit(10).lean() }); } catch (e) { next(e); } });
router.post('/extras', auth, async (req, res, next) => { try {
  const set = {};
  if (req.body.teams) set.teams = list(req.body.teams, 3);
  if (req.body.words) set.words = list(req.body.words, 50).map(w => w.toLowerCase());
  await Extra.updateOne({ user: req.user._id }, { $set: set }, { upsert: true }); res.json({ ok: true });
} catch (e) { next(e); } });
router.post('/alerts/:username', auth, async (req, res, next) => { try {
  const u = await byName(req.params.username); if (!u) return res.status(404).json({ error: 'Profile not found.' });
  const on = !(await Extra.exists({ user: u._id, alerts: req.user._id }));
  await Extra.updateOne({ user: u._id }, on ? { $addToSet: { alerts: req.user._id } } : { $pull: { alerts: req.user._id } }, { upsert: true });
  res.json({ on });
} catch (e) { next(e); } });
router.get('/recap/:username', optionalAuth, async (req, res, next) => { try {
  const u = await byName(req.params.username);
  if (!u || (u.settings?.privacy?.showRecord === false && String(req.user?._id) !== String(u._id))) return res.status(404).json({ error: 'This recap is private.' });
  const year = new Date().getFullYear(), createdAt = { $gte: new Date(Date.UTC(year, 0, 1)) };
  const [posts, comments, preds] = await Promise.all([
    Post.find({ author: u._id, status: 'published', createdAt }).select('likes').lean(),
    Comment.countDocuments({ author: u._id, createdAt }),
    Prediction.find({ user: u._id, createdAt }).select('points').lean()
  ]);
  res.json({ year, stats: [['Posts', posts.length], ['Likes received', posts.reduce((n, p) => n + (p.likes?.length || 0), 0)], ['Comments', comments], ['Predictions', preds.length], ['Correct calls', preds.filter(p => p.points > 0).length]] });
} catch (e) { next(e); } });

const TEXT = ['status', 'rival', 'goatPlayer', 'goatCoach', 'goatMoment', 'fanSince', 'jersey', 'interests', 'askMe', 'dreamTeam', 'countdown', 'countdownDate', 'frame'];
const LINKS = ['music', 'booking', 'events', 'sponsor', 'shop', 'website', 'link2'];
router.post('/info', auth, async (req, res, next) => { try {
  const info = {};
  for (const k of TEXT) info[k] = String(req.body[k] || '').trim().slice(0, k === 'dreamTeam' ? 300 : 80);
  for (const k of LINKS) { const v = String(req.body[k] || '').trim(); if (v && !/^https:\/\/[^\s"'<>]{1,300}$/.test(v)) return res.status(400).json({ error: 'Links must start with https://' }); info[k] = v; }
  const old = await Extra.findOne({ user: req.user._id }).lean();
  await Extra.updateOne({ user: req.user._id }, { $set: { info, statusAt: info.status === old?.info?.status ? old?.statusAt : new Date() } }, { upsert: true });
  res.json({ ok: true });
} catch (e) { next(e); } });
router.post('/wave/:username', auth, async (req, res, next) => { try {
  const u = await byName(req.params.username); if (!u || String(u._id) === String(req.user._id)) return res.status(404).json({ error: 'Profile not found.' });
  if (await Block.exists({ $or: [{ blocker: req.user._id, blocked: u._id }, { blocker: u._id, blocked: req.user._id }] })) return res.status(403).json({ error: 'You cannot wave at this person.' });
  const N = require('../models/Notification');
  if (await N.exists({ user: u._id, actor: req.user._id, type: 'wave', createdAt: { $gt: new Date(Date.now() - 864e5) } })) return res.status(429).json({ error: 'You already waved today.' });
  await N.create({ user: u._id, actor: req.user._id, type: 'wave', text: req.body?.challenge ? 'challenged you to beat their game score' : 'waved at you' }); res.json({ ok: true });
} catch (e) { next(e); } });
router.get('/me/history', auth, async (req, res, next) => { try {
  const posts = await Post.find({ author: req.user._id, status: 'published' }).sort({ _id: -1 }).limit(2000).select('text createdAt').lean();
  const now = new Date(), days = {};
  posts.forEach(p => { const d = p.createdAt.toISOString().slice(0, 10); days[d] = (days[d] || 0) + 1; });
  res.json({ days, memories: posts.filter(p => p.createdAt.getUTCMonth() === now.getUTCMonth() && p.createdAt.getUTCDate() === now.getUTCDate() && p.createdAt.getUTCFullYear() < now.getUTCFullYear()).slice(0, 5) });
} catch (e) { next(e); } });
router.get('/me/export', auth, async (req, res, next) => { try {
  const id = req.user._id;
  const [user, posts, comments, predictions, extra] = await Promise.all([
    User.findById(id).select('username displayName bio email createdAt').lean(), Post.find({ author: id }).select('text media createdAt').lean(),
    Comment.find({ author: id }).select('text createdAt').lean(), Prediction.find({ user: id }).lean(), Extra.findOne({ user: id }).select('teams words info').lean()]);
  res.json({ user, posts, comments, predictions, extra });
} catch (e) { next(e); } });

router.get('/comments/:username', optionalAuth, async (req, res, next) => { try {
  const u = await byName(req.params.username); if (!u) return res.json({ comments: [] });
  if (req.user && await Block.exists({ $or: [{ blocker: req.user._id, blocked: u._id }, { blocker: u._id, blocked: req.user._id }] })) return res.json({ comments: [] });
  const all = await Comment.find({ author: u._id }).sort({ _id: -1 }).limit(50).populate({ path: 'post', select: 'status visibility' }).lean();
  res.json({ comments: all.filter(c => c.post?.status === 'published' && c.post.visibility === 'public').map(c => ({ text: c.text, post: c.post._id })) });
} catch (e) { next(e); } });

router.post('/endorse/:username', auth, async (req, res, next) => { try {
  const u = await byName(req.params.username), tag = String(req.body.tag);
  if (!u || String(u._id) === String(req.user._id) || !['Great analyst', 'Good sport', 'Top fan'].includes(tag)) return res.status(400).json({ error: 'You cannot endorse that.' });
  if (await Block.exists({ $or: [{ blocker: req.user._id, blocked: u._id }, { blocker: u._id, blocked: req.user._id }] })) return res.status(403).json({ error: 'You cannot endorse this person.' });
  const key = tag + ':' + req.user._id, has = await Extra.exists({ user: u._id, endorse: key });
  await Extra.updateOne({ user: u._id }, has ? { $pull: { endorse: key } } : { $addToSet: { endorse: key } }, { upsert: true });
  res.json({ on: !has });
} catch (e) { next(e); } });

// Structured Athlete CV & Scout Discovery
const escRe = s => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
router.post('/athlete', auth, async (req, res, next) => {
  try {
    const b = req.body || {};
    const highlightUrl = String(b.highlightUrl || '').trim();
    if (highlightUrl && !/^https:\/\/[^\s"'<>]{1,300}$/.test(highlightUrl)) {
      return res.status(400).json({ error: 'Highlight link must start with https://' });
    }
    const heightCm = b.heightCm ? Math.min(Math.max(Number(b.heightCm), 100), 250) : null;
    const birthYear = b.birthYear ? Math.min(Math.max(Number(b.birthYear), 1960), new Date().getFullYear() - 8) : null;
    const preferredFoot = ['left', 'right', 'both'].includes(b.preferredFoot) ? b.preferredFoot : '';
    const athlete = {
      sport: String(b.sport || '').trim().slice(0, 40),
      position: String(b.position || '').trim().slice(0, 40),
      heightCm: Number.isFinite(heightCm) ? Math.round(heightCm) : null,
      preferredFoot,
      club: String(b.club || '').trim().slice(0, 80),
      location: String(b.location || '').trim().slice(0, 80),
      birthYear: Number.isFinite(birthYear) ? Math.round(birthYear) : null,
      highlightUrl,
      availableForTrials: b.availableForTrials === true
    };
    await Extra.updateOne({ user: req.user._id }, { $set: { athlete } }, { upsert: true });
    res.json({ ok: true, athlete });
  } catch (e) { next(e); }
});

router.get('/athletes', optionalAuth, async (req, res, next) => {
  try {
    const q = { 'athlete.sport': { $exists: true, $ne: '' } };
    if (req.query.sport) q['athlete.sport'] = new RegExp(`^${escRe(String(req.query.sport).slice(0, 40))}$`, 'i');
    if (req.query.position) q['athlete.position'] = new RegExp(escRe(String(req.query.position).slice(0, 40)), 'i');
    if (req.query.location) q['athlete.location'] = new RegExp(escRe(String(req.query.location).slice(0, 60)), 'i');
    if (req.query.available === '1' || req.query.available === 'true') q['athlete.availableForTrials'] = true;
    if (req.user?._id) {
      const blocks = await Block.find({ $or: [{ blocker: req.user._id }, { blocked: req.user._id }] }).lean();
      const exclude = blocks.map(b => String(b.blocker) === String(req.user._id) ? b.blocked : b.blocker);
      if (exclude.length) q.user = { $nin: exclude };
    }
    const rows = await Extra.find(q).limit(60).populate('user', 'username displayName avatarUrl isVerified status').lean();
    const athletes = rows.filter(r => r.user && (r.user.status || 'active') === 'active').map(r => ({
      user: { username: r.user.username, displayName: r.user.displayName, avatarUrl: r.user.avatarUrl, isVerified: !!r.user.isVerified },
      athlete: r.athlete,
      endorsements: (r.endorse || []).length
    }));
    res.json({ athletes });
  } catch (e) { next(e); }
});

router.get('/:username', optionalAuth, async (req, res, next) => { try {
  const u = await User.findOne({ username: String(req.params.username).toLowerCase() }).select('settings.privacy createdAt');
  if (!u) return res.status(404).json({ error: 'Profile not found.' });
  const me = req.user?._id, own = !!me && String(me) === String(u._id);
  if (me && !own && await Block.exists({ $or: [{ blocker: me, blocked: u._id }, { blocker: u._id, blocked: me }] })) return res.json({});
  const privacy = u.settings?.privacy || {};
  const [preds, followers, posts, pinned] = await Promise.all([
    Prediction.find({ user: u._id, points: { $ne: null } }).sort({ updatedAt: -1 }).select('points').lean(),
    Follow.countDocuments({ following: u._id }),
    Post.countDocuments({ author: u._id, status: 'published' }),
    Post.find({ author: u._id, pinned: true, status: 'published', visibility: 'public' }).select('text').limit(3).lean()
  ]);
  const correct = preds.filter(p => p.points > 0).length;
  const miss = preds.findIndex(p => p.points <= 0), streak = miss < 0 ? preds.length : miss;
  const badges = [[posts >= 1, 'First post'], [posts >= 50, '50 posts'], [followers >= 10, '10 followers'], [followers >= 100, '100 followers'],
    [preds.length >= 10, '10 predictions'], [correct >= 25, '25 correct calls'], [streak >= 3, 'On a hot streak'], [Date.now() - u.createdAt > 365 * 864e5, 'One year on Buzzer']].filter(b => b[0]).map(b => b[1]);
  let mutuals = [], more = 0;
  if (me && !own) {
    const mine = (await Follow.find({ follower: me }).select('following').lean()).map(f => f.following);
    const q = { following: u._id, follower: { $in: mine } };
    const some = await Follow.find(q).limit(3).populate('follower', 'username').lean();
    mutuals = some.map(f => f.follower?.username).filter(Boolean); more = Math.max(0, await Follow.countDocuments(q) - mutuals.length);
  }
  const x = await Extra.findOne({ user: u._id }).lean();
  const out = { own, pinned, mutuals, more, teams: x?.teams || [], alert: !!me && !!x?.alerts?.some(i => String(i) === String(me)), words: own ? x?.words || [] : undefined };
  const info = { ...(x?.info || {}) };
  if (!own && Date.now() - (x?.statusAt || 0) > 864e5) delete info.status;
  out.info = info;
  out.role = x?.role || '';
  const League = require('../models/League'), Membership = require('../models/Membership');
  const [full, leagues, clubs] = await Promise.all([
    User.findById(u._id).select('gamePoints').lean(),
    League.find({ members: u._id }).select('name').limit(5).lean(),
    Membership.find({ user: u._id }).populate('community', 'name').limit(8).lean()
  ]);
  const points = full?.gamePoints || 0;
  out.game = points ? { points, rank: 1 + await User.countDocuments({ gamePoints: { $gt: points } }), trophies: [[100, 'Bronze'], [500, 'Silver'], [2000, 'Gold']].filter(t => points >= t[0]).map(t => t[1] + ' trophy') } : null;
  out.leagues = own ? leagues.map(l => l.name) : [];
  out.clubs = clubs.map(c => c.community?.name).filter(Boolean);
  out.endorse = (x?.endorse || []).reduce((n, k) => { const t = k.split(':')[0]; n[t] = (n[t] || 0) + 1; return n; }, {});
  if (own || privacy.showRecord !== false) Object.assign(out, { badges, record: { total: preds.length, correct, streak, points: preds.reduce((n, p) => n + p.points, 0) } });
  if (own) {
    out.privacy = { allowMessages: privacy.allowMessages || 'mutual', allowCalls: privacy.allowCalls || 'everyone', showRecord: privacy.showRecord !== false };
    out.recent = await Post.find({ author: u._id, status: 'published', threadRoot: null }).sort({ _id: -1 }).limit(20).select('text pinned').lean();
  }
  res.json(out);
} catch (e) { next(e); } });
module.exports = router;
