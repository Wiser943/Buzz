const router = require('express').Router();
const auth = require('../middleware/auth');
const optionalAuth = require('../middleware/optionalAuth');
const Community = require('../models/Community');
const Membership = require('../models/Membership');
const Post = require('../models/Post');
const { scan } = require('../services/moderation.service');
const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const slugify = s => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const q = {}; if (req.query.q) q.$or = [{ name: new RegExp(esc(req.query.q), 'i') }, { sport: new RegExp(esc(req.query.q), 'i') }];
    let list;
    if (req.query.mine && req.user) { const ms = await Membership.find({ user: req.user._id }).select('community'); list = await Community.find({ _id: { $in: ms.map(m => m.community) } }).sort({ updatedAt: -1 }).limit(50); }
    else list = await Community.find(q).sort({ membersCount: -1, _id: -1 }).limit(50);
    const stats = await Post.aggregate([{ $match: { community: { $in: list.map(c => c._id) }, status: 'published', threadRoot: null } }, { $group: { _id: '$community', at: { $max: '$createdAt' }, n: { $sum: 1 } } }]);
    const by = new Map(stats.map(s => [String(s._id), s]));
    res.json({ communities: list.map(c => ({ ...c.toObject(), banned: undefined, lastPostAt: by.get(String(c._id))?.at || null, postsCount: by.get(String(c._id))?.n || 0 })) });
  } catch (e) { next(e); }
});
router.post('/', auth, async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim(), sport = String(req.body?.sport || '').trim().slice(0, 30), description = String(req.body?.description || '').trim().slice(0, 300);
    if (name.length < 3 || name.length > 40) return res.status(400).json({ error: 'Name must be 3–40 characters.' });
    const s = scan(name, description, sport); if (s.reject) return res.status(400).json({ error: 'Your text contains disallowed words.' });
    if (await Community.countDocuments({ owner: req.user._id }) >= 3) return res.status(400).json({ error: 'You can own up to 3 communities.' });
    const slug = slugify(name); if (slug.length < 3) return res.status(400).json({ error: 'Choose a name with letters or numbers.' });
    if (await Community.exists({ slug })) return res.status(409).json({ error: 'A community with that name already exists.' });
    const c = await Community.create({ name, slug, sport, description, owner: req.user._id });
    await Membership.create({ community: c._id, user: req.user._id, role: 'owner' });
    res.status(201).json({ community: c });
  } catch (e) { next(e); }
});
router.get('/:slug', optionalAuth, async (req, res, next) => {
  try {
    const c = await Community.findOne({ slug: String(req.params.slug).toLowerCase() }).populate('owner', 'username displayName'); if (!c) return res.status(404).json({ error: 'Community not found.' });
    const mem = req.user ? await Membership.findOne({ community: c._id, user: req.user._id }).select('role') : null;
    const { banned, ...pub } = c.toObject();
    res.json({ community: { ...pub, postsCount: await Post.countDocuments({ community: c._id, status: 'published', threadRoot: null }) }, isMember: !!mem, role: mem?.role || null, earn: mem?.role === 'owner' ? await require('../services/communityRewards').progress(c) : undefined });
  } catch (e) { next(e); }
});
router.get('/:slug/posts', async (req, res, next) => {
  try {
    const c = await Community.findOne({ slug: String(req.params.slug).toLowerCase() }); if (!c) return res.status(404).json({ error: 'Community not found.' });
    const filter = { community: c._id, status: 'published', threadRoot: null }; if (req.query.q) filter.text = new RegExp(esc(String(req.query.q).slice(0, 60)), 'i');
    res.json({ posts: await Post.find(filter).sort({ _id: -1 }).limit(30).populate('author', 'username displayName avatarUrl isVerified') });
  } catch (e) { next(e); }
});
router.get('/:slug/members', async (req, res, next) => {
  try {
    const c = await Community.findOne({ slug: String(req.params.slug).toLowerCase() }); if (!c) return res.status(404).json({ error: 'Community not found.' });
    const ms = await Membership.find({ community: c._id }).sort({ role: -1, createdAt: 1 }).limit(100).populate('user', 'username displayName avatarUrl isVerified');
    res.json({ members: ms.filter(m => m.user).map(m => ({ user: m.user, role: m.role, joinedAt: m.createdAt })), total: c.membersCount });
  } catch (e) { next(e); }
});
router.post('/:slug/join', auth, async (req, res, next) => {
  try {
    const c = await Community.findOne({ slug: String(req.params.slug).toLowerCase() }); if (!c) return res.status(404).json({ error: 'Community not found.' });
    if ((c.banned || []).some(b => String(b) === String(req.user._id))) return res.status(403).json({ error: 'You cannot join this community.' });
    const r = await Membership.updateOne({ community: c._id, user: req.user._id }, { $setOnInsert: { role: 'member' } }, { upsert: true });
    if (r.upsertedCount) await Community.updateOne({ _id: c._id }, { $inc: { membersCount: 1 } }); if (r.upsertedCount) require('../services/communityRewards').check(c._id).catch(() => {});
    res.json({ ok: true });
  } catch (e) { next(e); }
});
router.delete('/:slug/leave', auth, async (req, res, next) => {
  try {
    const c = await Community.findOne({ slug: String(req.params.slug).toLowerCase() }); if (!c) return res.status(404).json({ error: 'Community not found.' });
    if (String(c.owner) === String(req.user._id)) return res.status(400).json({ error: 'Owners cannot leave their community.' });
    const r = await Membership.deleteOne({ community: c._id, user: req.user._id }); if (r.deletedCount) await Community.updateOne({ _id: c._id }, { $inc: { membersCount: -1 } });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ---- owner tools: edit, remove/ban members, remove posts, delete ----
async function ownedBy(req, res) {
  const c = await Community.findOne({ slug: String(req.params.slug).toLowerCase() });
  if (!c) { res.status(404).json({ error: 'Community not found.' }); return null; }
  if (String(c.owner) !== String(req.user._id)) { res.status(403).json({ error: 'Only the community owner can do that.' }); return null; }
  return c;
}
router.patch('/:slug', auth, async (req, res, next) => {
  try {
    const c = await ownedBy(req, res); if (!c) return;
    const name = String(req.body?.name ?? c.name).trim(), sport = String(req.body?.sport ?? c.sport).trim().slice(0, 30), description = String(req.body?.description ?? c.description).trim().slice(0, 300);
    if (name.length < 3 || name.length > 40) return res.status(400).json({ error: 'Name must be 3–40 characters.' });
    if (scan(name, description, sport).reject) return res.status(400).json({ error: 'Your text contains disallowed words.' });
    if (name !== c.name) { const s = slugify(name); if (s.length < 3) return res.status(400).json({ error: 'Choose a name with letters or numbers.' }); if (s !== c.slug && await Community.exists({ slug: s })) return res.status(409).json({ error: 'A community with that name already exists.' }); }
    c.name = name; c.sport = sport; c.description = description; await c.save();
    res.json({ community: c });
  } catch (e) { next(e); }
});
router.delete('/:slug/members/:username', auth, async (req, res, next) => {
  try {
    const c = await ownedBy(req, res); if (!c) return;
    const u = await require('../models/User').findOne({ username: String(req.params.username).toLowerCase() }).select('_id');
    if (!u) return res.status(404).json({ error: 'Member not found.' });
    if (String(u._id) === String(c.owner)) return res.status(400).json({ error: 'The owner cannot be removed.' });
    const r = await Membership.deleteOne({ community: c._id, user: u._id });
    if (r.deletedCount) await Community.updateOne({ _id: c._id, membersCount: { $gt: 1 } }, { $inc: { membersCount: -1 } });
    if (req.query.ban === '1') await Community.updateOne({ _id: c._id }, { $addToSet: { banned: u._id } });
    res.json({ ok: true, banned: req.query.ban === '1' });
  } catch (e) { next(e); }
});
router.delete('/:slug/posts/:postId', auth, async (req, res, next) => {
  try {
    const c = await ownedBy(req, res); if (!c) return;
    if (!require('mongoose').isValidObjectId(req.params.postId)) return res.status(400).json({ error: 'Invalid post id.' });
    const r = await Post.updateOne({ _id: req.params.postId, community: c._id, status: 'published' }, { $set: { status: 'removed', pinned: false } });
    if (!r.modifiedCount) return res.status(404).json({ error: 'Post not found.' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
router.delete('/:slug', auth, async (req, res, next) => {
  try {
    const c = await ownedBy(req, res); if (!c) return;
    await Post.updateMany({ community: c._id, status: 'published' }, { $set: { status: 'removed' } });
    await Membership.deleteMany({ community: c._id }); await Community.deleteOne({ _id: c._id });
    res.json({ ok: true });
  } catch (e) { next(e); }
});
module.exports = router;
