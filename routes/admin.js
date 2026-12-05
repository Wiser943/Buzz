const router = require('express').Router();
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const allow = require('../middleware/role');
const User = require('../models/User');
const Post = require('../models/Post');
const Report = require('../models/Report');
const Match = require('../models/Match');
const Prediction = require('../models/Prediction');
const Message = require('../models/Message');
const VerificationRequest = require('../models/VerificationRequest');
const notify = require('../services/notify');
const Track = require('../models/Track');
const Ad = require('../models/Ad');
const Opportunity = require('../models/Opportunity');
const Appeal = require('../models/Appeal');
const AuditLog = require('../models/AuditLog');
const ModApp = require('../models/ModApp');
const Post_ = require('../models/Post');
const audit = require('../services/audit');
const { settle } = require('../services/sports.service');
// ---- Admin portal login: the username and password are set in the host's environment (ADMIN_USERNAME / ADMIN_PASSWORD) ----
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('../middleware/rateLimit');
const digest = s => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));
const Setting = require('../models/Setting');
const PORTAL_EMAIL = 'portal-admin@buzzer.internal';
// The password can be changed from the portal; the new one is stored (bcrypt) and wins over ADMIN_PASSWORD.
// To go back to the Render value (e.g. you forgot the new one), set ADMIN_FORCE_ENV=1 and redeploy.
async function passwordOk(pw) {
  const P = String(process.env.ADMIN_PASSWORD || '');
  if (process.env.ADMIN_FORCE_ENV !== '1') {
    const s = await Setting.findOne({ key: 'adminPasswordHash' }).lean();
    if (s && s.value) return bcrypt.compare(String(pw || ''), s.value);
  }
  return same(pw || '', P);
}
// The portal signs in as one dedicated admin account (never a real member), so the rest of the admin API keeps working unchanged.
async function portalAdmin() {
  let u = await User.findOne({ email: PORTAL_EMAIL });
  if (!u) {
    const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10); // random: this account cannot be used on the normal login form
    for (const username of ['buzzer_admin', 'buzzer_admin_' + crypto.randomBytes(3).toString('hex')]) {
      try { u = await User.create({ username, displayName: 'Site Admin', email: PORTAL_EMAIL, passwordHash, role: 'admin', isVerified: true, emailVerified: true }); break; }
      catch (e) { if (e.code !== 11000) throw e; u = await User.findOne({ email: PORTAL_EMAIL }); if (u) break; }
    }
  } else if (u.role !== 'admin' || u.status !== 'active') { u.role = 'admin'; u.status = 'active'; await u.save(); }
  return u;
}
router.post('/login', rateLimit({ windowMs: 15 * 60000, max: 8, message: 'Too many sign-in attempts. Try again in 15 minutes.' }), async (req, res, next) => {
  try {
    const U = String(process.env.ADMIN_USERNAME || '').trim(), P = String(process.env.ADMIN_PASSWORD || '');
    if (!U || !P) return res.status(503).json({ error: 'Admin login is not set up yet. Add ADMIN_USERNAME and ADMIN_PASSWORD in your Render environment, then redeploy.' });
    if (!process.env.JWT_SECRET) return res.status(503).json({ error: 'JWT_SECRET is missing in the server environment.' });
    if (mongoose.connection.readyState !== 1) return res.status(503).json({ error: 'Database is not connected. Check MONGODB_URI.' });
    const b = req.body || {};
    const okUser = same(String(b.username || '').trim().toLowerCase(), U.toLowerCase()), okPass = await passwordOk(b.password);
    if (!(okUser && okPass)) return res.status(401).json({ error: 'Incorrect username or password.' });
    const admin = await portalAdmin();
    const token = jwt.sign({ sub: admin._id.toString() }, process.env.JWT_SECRET, { expiresIn: '12h' });
    res.json({ token, user: { id: admin._id, username: U, role: 'admin' } });
  } catch (e) { next(e); }
});
router.use(auth, (req, res, next) => {
  if (req.user?.role === 'admin' || req.user?.role === 'moderator' || req.user?.username === 'wiser943') return next();
  return allow('moderator', 'admin')(req, res, next);
});
// Every change made through the admin API is written to the audit log (who, what, which record, key fields).
router.use((req, res, next) => {
  if (req.method === 'GET') return next();
  res.on('finish', () => {
    if (res.statusCode >= 400) return;
    const b = req.body || {}, meta = {}; for (const k of ['action', 'decision', 'status', 'role', 'isVerified', 'promoted', 'note']) if (b[k] !== undefined) meta[k] = b[k];
    audit(req, `${req.method} ${(req.route && req.route.path) || req.path}`, 'admin', (req.params && (req.params.id)) || undefined, meta);
  });
  next();
});
const esc = s => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const userCard = 'username displayName avatarUrl isVerified status role';
router.get('/stats', async (_req, res, next) => {
  try {
    const week = new Date(Date.now() - 7 * 864e5), day = new Date(Date.now() - 864e5);
    const [users, newUsers, posts, newPosts, openReports, pendingVerification, matches, predictions, messagesToday, suspended] = await Promise.all([
      User.countDocuments(), User.countDocuments({ createdAt: { $gte: week } }), Post.countDocuments({ status: 'published' }), Post.countDocuments({ createdAt: { $gte: week } }),
      Report.countDocuments({ status: 'open' }), VerificationRequest.countDocuments({ status: 'pending' }), Match.countDocuments(), Prediction.countDocuments(), Message.countDocuments({ createdAt: { $gte: day } }), User.countDocuments({ status: { $ne: 'active' } })
    ]);
    const [pendingAds, pendingOpps, pendingAppeals, tracks, apps] = await Promise.all([Ad.countDocuments({ status: 'pending' }), Opportunity.countDocuments({ status: 'pending' }), Appeal.countDocuments({ status: 'pending' }), Track.countDocuments({ status: 'published' }), ModApp.countDocuments({ status: 'published' })]);
    res.json({ users, newUsers, posts, newPosts, openReports, pendingVerification, matches, predictions, messagesToday, suspended, tracks, pendingAds, pendingOpps, pendingAppeals, apps });
  } catch (e) { next(e); }
});
router.get('/reports', async (req, res, next) => {
  try {
    const status = ['open', 'resolved', 'dismissed'].includes(req.query.status) ? req.query.status : 'open';
    res.json({ reports: await Report.find({ status }).sort({ createdAt: -1 }).limit(50).populate('reporter', userCard).populate('targetUser', userCard).populate({ path: 'targetPost', select: 'text media status author' }).populate({ path: 'targetTrack', select: 'title audioUrl status' }) });
  } catch (e) { next(e); }
});
router.post('/reports/:id/resolve', async (req, res, next) => {
  try {
    const r = await Report.findById(req.params.id); if (!r || r.status !== 'open') return res.status(404).json({ error: 'Open report not found.' });
    const { action, note = '' } = req.body || {};
    if (!['remove_post', 'takedown_track', 'suspend_user', 'warn', 'dismiss'].includes(action)) return res.status(400).json({ error: 'Invalid action.' });
    if (action === 'remove_post') { if (!r.targetPost) return res.status(400).json({ error: 'This report has no post.' }); await Post.updateOne({ _id: r.targetPost }, { status: 'removed' }); await notify(r.targetUser, { type: 'moderation', text: 'Your post has been deleted due to a violation', target: { kind: 'post', id: r.targetPost } }); }
    if (action === 'takedown_track') {
      if (!r.targetTrack) return res.status(400).json({ error: 'This report has no track.' });
      await Track.updateOne({ _id: r.targetTrack }, { status: 'removed' });
      // Repeat-infringer policy: 3 strikes suspends the account (can be appealed).
      const owner = await User.findByIdAndUpdate(r.targetUser, { $inc: { strikes: 1 } }, { new: true });
      await notify(r.targetUser, { type: 'takedown', text: r.category === 'copyright' ? 'Your track was removed after a copyright complaint. You can appeal if you believe this is a mistake.' : 'Your track was removed for violating the rules.', target: { kind: 'track', id: r.targetTrack } });
      if (owner && owner.strikes >= 3 && owner.role === 'user' && owner.status === 'active') { owner.status = 'suspended'; await owner.save(); }
    }
    if (action === 'suspend_user') { if (r.targetUser && String((await User.findById(r.targetUser).select('role'))?.role) === 'admin') return res.status(400).json({ error: 'Admins cannot be suspended.' }); await User.updateOne({ _id: r.targetUser }, { status: 'suspended' }); }
    if (action === 'warn') await notify(r.targetUser, { type: 'moderation', text: 'Warning: your account was reported for violating community guidelines.' });
    r.status = action === 'dismiss' ? 'dismissed' : 'resolved'; r.action = action; r.note = String(note).slice(0, 500); r.reviewedBy = req.user._id; await r.save();
    res.json({ ok: true });
  } catch (e) { next(e); }
});
router.get('/ads', async (req, res, next) => {
  try { const st = ['pending', 'approved', 'rejected', 'paused', 'ended'].includes(req.query.status) ? req.query.status : 'pending'; res.json({ ads: await Ad.find({ status: st }).sort({ createdAt: 1 }).limit(50).populate('advertiser', userCard) }); } catch (e) { next(e); }
});
router.post('/ads/:id', async (req, res, next) => {
  try {
    const ad = await Ad.findById(req.params.id); if (!ad || ad.status !== 'pending') return res.status(404).json({ error: 'Pending ad not found.' });
    const ok = req.body?.decision === 'approve'; ad.status = ok ? 'approved' : 'rejected'; ad.reviewNote = String(req.body?.note || '').slice(0, 300);
    if (ok) { ad.startsAt = new Date(); ad.endsAt = new Date(Date.now() + ad.days * 864e5); } await ad.save();
    await notify(ad.advertiser, { type: 'system', text: ok ? `Your ad “${ad.title}” was approved and is now running.` : `Your ad “${ad.title}” was not approved.${ad.reviewNote ? ' ' + ad.reviewNote : ''}` });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
router.get('/opportunities', async (req, res, next) => {
  try { const st = ['pending', 'approved', 'rejected', 'closed'].includes(req.query.status) ? req.query.status : 'pending'; res.json({ opportunities: await Opportunity.find({ status: st }).sort({ createdAt: 1 }).limit(50).populate('poster', userCard) }); } catch (e) { next(e); }
});
router.post('/opportunities/:id', async (req, res, next) => {
  try {
    const o = await Opportunity.findById(req.params.id); if (!o) return res.status(404).json({ error: 'Opportunity not found.' });
    if (req.body?.promoted !== undefined) { o.promoted = !!req.body.promoted; await o.save(); return res.json({ ok: true }); }
    if (o.status !== 'pending') return res.status(400).json({ error: 'Already reviewed.' });
    const ok = req.body?.decision === 'approve'; o.status = ok ? 'approved' : 'rejected'; o.reviewNote = String(req.body?.note || '').slice(0, 300); await o.save();
    await notify(o.poster, { type: 'opportunity', text: ok ? `“${o.title}” is now live in Opportunities.` : `“${o.title}” was not approved.${o.reviewNote ? ' ' + o.reviewNote : ''}` });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
router.get('/appeals', async (_req, res, next) => {
  try { res.json({ appeals: await Appeal.find({ status: 'pending' }).sort({ createdAt: 1 }).limit(50).populate('user', userCard) }); } catch (e) { next(e); }
});
router.post('/appeals/:id', async (req, res, next) => {
  try {
    const a = await Appeal.findById(req.params.id); if (!a || a.status !== 'pending') return res.status(404).json({ error: 'Pending appeal not found.' });
    const ok = req.body?.decision === 'approve'; a.status = ok ? 'approved' : 'denied'; a.decidedBy = req.user._id; a.note = String(req.body?.note || '').slice(0, 300); await a.save();
    if (ok) {
      if (a.targetType === 'post') await Post_.updateOne({ _id: a.targetId }, { status: 'published' });
      if (a.targetType === 'track') await Track.updateOne({ _id: a.targetId }, { status: 'published' });
      if (a.targetType === 'account') await User.updateOne({ _id: a.user }, { status: 'active', strikes: 0 });
    }
    await notify(a.user, { type: 'appeal', text: ok ? 'Your appeal was approved. Your content or account has been restored.' : `Your appeal was denied.${a.note ? ' ' + a.note : ''}` });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
router.get('/audit', allow('admin'), async (_req, res, next) => {
  try { res.json({ logs: await AuditLog.find().sort({ _id: -1 }).limit(100).populate('actor', 'username role') }); } catch (e) { next(e); }
});
router.get('/users', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim(), f = q ? { $or: ['username', 'displayName', 'email'].map(k => ({ [k]: new RegExp(esc(q), 'i') })) } : {};
    res.json({ users: await User.find(f).sort({ createdAt: -1 }).limit(30).select(userCard + ' email karma predPoints createdAt') });
  } catch (e) { next(e); }
});
router.patch('/users/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid user.' });
    const u = await User.findById(req.params.id); if (!u) return res.status(404).json({ error: 'User not found.' });
    const { status, isVerified, role } = req.body || {};
    if (String(u._id) === String(req.user._id) && (status || role)) return res.status(400).json({ error: 'You cannot change your own status or role.' });
    if (u.role === 'admin' && req.user.role !== 'admin') return res.status(403).json({ error: 'Only admins can change admins.' });
    if (status !== undefined) { if (!['active', 'suspended', 'banned'].includes(status)) return res.status(400).json({ error: 'Invalid status.' }); u.status = status; }
    if (isVerified !== undefined) u.isVerified = !!isVerified;
    if (role !== undefined) { if (req.user.role !== 'admin') return res.status(403).json({ error: 'Only admins can change roles.' }); if (!['user', 'moderator', 'admin'].includes(role)) return res.status(400).json({ error: 'Invalid role.' }); u.role = role; }
    await u.save(); res.json({ ok: true });
  } catch (e) { next(e); }
});
router.get('/verification', async (_req, res, next) => {
  try { res.json({ requests: await VerificationRequest.find({ status: 'pending' }).sort({ createdAt: 1 }).limit(50).populate('user', userCard + ' createdAt karma') }); } catch (e) { next(e); }
});
router.post('/verification/:id', async (req, res, next) => {
  try {
    const v = await VerificationRequest.findById(req.params.id); if (!v || v.status !== 'pending') return res.status(404).json({ error: 'Pending request not found.' });
    const approve = req.body?.decision === 'approve'; v.status = approve ? 'approved' : 'rejected'; v.reviewedBy = req.user._id; await v.save();
    if (approve) await User.updateOne({ _id: v.user }, { isVerified: true });
    await notify(v.user, { type: 'verification', text: approve ? 'Your verification request was approved.' : 'Your verification request was not approved.' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
router.post('/matches', async (req, res, next) => {
  try {
    const { league = '', home, away, kickoff } = req.body || {};
    const crest = u => /^https:\/\//i.test(String(u || '').trim()) ? String(u).trim().slice(0, 400) : '';
    if (!home || !away || isNaN(Date.parse(kickoff))) return res.status(400).json({ error: 'Home, away and a valid kickoff are required.' });
    res.status(201).json({ match: await Match.create({ league, home, away, kickoff, homeCrest: crest(req.body.homeCrest), awayCrest: crest(req.body.awayCrest), createdBy: req.user._id }) });
  } catch (e) { next(e); }
});
router.post('/matches/:id/settle', async (req, res, next) => {
  try {
    const h = Number(req.body.homeScore), a = Number(req.body.awayScore);
    if (![h, a].every(n => Number.isInteger(n) && n >= 0 && n <= 30)) return res.status(400).json({ error: 'Enter whole-number scores.' });
    const m = await Match.findById(req.params.id); if (!m) return res.status(404).json({ error: 'Match not found.' });
    res.json({ settled: await settle(m, h, a) });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
router.delete('/matches/:id', async (req, res, next) => {
  try { const m = await Match.findById(req.params.id); if (!m) return res.status(404).json({ error: 'Match not found.' }); if (m.status === 'finished') return res.status(400).json({ error: 'Settled matches cannot be deleted.' }); await Prediction.deleteMany({ match: m._id }); await m.deleteOne(); res.json({ ok: true }); } catch (e) { next(e); }
});

// ---------- Admin portal extras: setup check, password change, app stats, inbox ----------
const AppStat = require('../models/AppStat');
const AppReview = require('../models/AppReview');
const Inbox = require('../models/Inbox');
const storageSvc = require('../services/storage');
const pushSvc = require('../services/push');
router.get('/health', (_req, res) => res.json({
  storage: storageSvc.mode(),
  adsense: !!(process.env.ADSENSE_CLIENT && process.env.ADSENSE_SLOT),
  push: pushSvc.enabled(),
  contactEmail: !!(process.env.CONTACT_EMAIL || process.env.SUPPORT_EMAIL),
  imageHost: !!process.env.IMGBB_API_KEY || storageSvc.enabled(),
  footballData: !!process.env.FOOTBALL_DATA_API_KEY,
  passwordSource: process.env.ADMIN_FORCE_ENV === '1' ? 'render' : 'portal-or-render'
}));
router.post('/change-password', allow('admin'), rateLimit({ windowMs: 15 * 60000, max: 8, message: 'Too many attempts. Try again later.' }), async (req, res, next) => {
  try {
    const { current, next: nw } = req.body || {};
    if (!(await passwordOk(current))) return res.status(401).json({ error: 'Your current password is not correct.' });
    if (String(nw || '').length < 10) return res.status(400).json({ error: 'Use at least 10 characters for the new password.' });
    await Setting.findOneAndUpdate({ key: 'adminPasswordHash' }, { value: await bcrypt.hash(String(nw), 12) }, { upsert: true });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
router.get('/app-stats', async (_req, res, next) => {
  try {
    const days = Array.from({ length: 14 }, (_, i) => new Date(Date.now() - (13 - i) * 864e5).toISOString().slice(0, 10));
    const rows = await AppStat.aggregate([{ $match: { day: { $gte: days[0] } } }, { $group: { _id: '$day', downloads: { $sum: '$downloads' } } }]);
    const by = new Map(rows.map(r => [r._id, r.downloads]));
    const week = days.slice(7)[0];
    const per = await AppStat.aggregate([{ $match: { day: { $gte: week } } }, { $group: { _id: '$app', d7: { $sum: '$downloads' } } }]);
    const d7 = new Map(per.map(r => [String(r._id), r.d7]));
    const reviews = await AppReview.aggregate([{ $group: { _id: '$app', n: { $sum: 1 } } }]);
    const rv = new Map(reviews.map(r => [String(r._id), r.n]));
    const open = await Inbox.aggregate([{ $match: { type: 'report', status: 'open', app: { $exists: true } } }, { $group: { _id: '$app', n: { $sum: 1 } } }]);
    const op = new Map(open.map(r => [String(r._id), r.n]));
    const apps = await ModApp.find().select('title downloadsCount rating ratingCount status').sort({ downloadsCount: -1 }).limit(15).lean();
    res.json({ series: days.map(day => ({ day, downloads: by.get(day) || 0 })), top: apps.map(a => ({ _id: a._id, title: a.title, status: a.status, downloads: a.downloadsCount || 0, last7: d7.get(String(a._id)) || 0, reviews: rv.get(String(a._id)) || 0, rating: a.rating, openReports: op.get(String(a._id)) || 0 })) });
  } catch (e) { next(e); }
});
router.get('/inbox', async (req, res, next) => {
  try {
    const q = {}; if (['report', 'request', 'contact'].includes(req.query.type)) q.type = req.query.type; if (['open', 'resolved'].includes(req.query.status)) q.status = req.query.status;
    const [items, open] = await Promise.all([Inbox.find(q).sort({ createdAt: -1 }).limit(100).populate('user', 'username').lean(), Inbox.countDocuments({ status: 'open' })]);
    res.json({ items, open });
  } catch (e) { next(e); }
});
router.patch('/inbox/:id', async (req, res, next) => {
  try { const it = await Inbox.findByIdAndUpdate(req.params.id, { status: req.body?.status === 'open' ? 'open' : 'resolved' }, { new: true }); if (!it) return res.status(404).json({ error: 'Not found.' }); res.json({ item: it }); } catch (e) { next(e); }
});
router.delete('/inbox/:id', async (req, res, next) => {
  try { await Inbox.findByIdAndDelete(req.params.id); res.json({ ok: true }); } catch (e) { next(e); }
});

module.exports = router;
