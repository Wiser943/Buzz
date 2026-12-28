const router = require('express').Router();
const auth = require('../middleware/auth');
const User = require('../models/User');
const Follow = require('../models/Follow');
const Block = require('../models/Block');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const stream = require('../services/stream');
const rateLimit = require('../middleware/rateLimit');
const { scan } = require('../services/moderation.service');
const mongoose = require('mongoose');
router.use(auth);
router.get('/backgrounds', async (_q, res, next) => { try { res.json({ items: await require('../models/ChatBg').find().sort({ createdAt: 1 }).lean() }); } catch (e) { next(e); } });
const card = 'username displayName avatarUrl isVerified';
const keyOf = (a, b) => [String(a), String(b)].sort().join(':');
const REACTS = ['👍', '🎉', '🔥', '🤠', '💯', '🤔', '😭', '❤️', '😂', '👎', '😢', '😮', '🙏', '👏', '😍', '🤣', '😡', '👀', '✅'];
// Strip a deleted-for-all message down to a placeholder, and drop anything deleted-for-me for this viewer.
function visible(messages, me) {
  return messages.filter(m => !m.deletedFor?.some(id => String(id) === String(me))).map(m => {
    if (!m.deletedForAll) return m;
    const o = m.toObject ? m.toObject() : m;
    return { ...o, text: '', audioUrl: '', imageUrl: '', reactions: [], replyTo: undefined };
  });
}
async function findPinned(conversationId) { return Message.findOne({ conversation: conversationId, pinned: true }); }
// Only people who follow you AND whom you follow can be messaged (matches the app's rule).
async function canMessage(me, other) {
  const [a, b, blocked, o] = await Promise.all([
    Follow.exists({ follower: me, following: other }), Follow.exists({ follower: other, following: me }),
    Block.exists({ $or: [{ blocker: me, blocked: other }, { blocker: other, blocked: me }] }),
    User.findById(other).select('settings.privacy.allowMessages')
  ]);
  return !!(a && b && !blocked && o?.settings?.privacy?.allowMessages !== 'nobody');
}
// People the current user can message or add to a group: mutual follows, not blocked, accepting messages.
async function contactIds(meId) {
  const [mine, theirs, blocks] = await Promise.all([Follow.find({ follower: meId }).select('following'), Follow.find({ following: meId }).select('follower'), Block.find({ $or: [{ blocker: meId }, { blocked: meId }] })]);
  const back = new Set(theirs.map(f => String(f.follower))), blocked = new Set(blocks.map(b => String(b.blocker) === String(meId) ? String(b.blocked) : String(b.blocker)));
  return mine.map(f => f.following).filter(id => back.has(String(id)) && !blocked.has(String(id)));
}
router.post('/react/:id', async (req, res, next) => {
  try {
    const emoji = String(req.body.emoji || '');
    if (!REACTS.includes(emoji)) return res.status(400).json({ error: 'Unknown reaction.' });
    const m = await Message.findById(req.params.id);
    if (!m || !(await Conversation.exists({ _id: m.conversation, participants: req.user._id }))) return res.status(404).json({ error: 'Message not found.' });
    const mine = x => String(x.user) === String(req.user._id), had = m.reactions.some(x => mine(x) && x.emoji === emoji);
    m.reactions = m.reactions.filter(x => !mine(x));
    if (!had) m.reactions.push({ user: req.user._id, emoji });
    await m.save(); res.json({ reactions: m.reactions });
  } catch (e) { next(e); }
});
// ----- Edit / delete / pin a single message (works for both DMs and group chats) -----
router.patch('/message/:id', async (req, res, next) => {
  try {
    const m = await Message.findById(req.params.id);
    if (!m || !(await Conversation.exists({ _id: m.conversation, participants: req.user._id }))) return res.status(404).json({ error: 'Message not found.' });
    if (String(m.sender) !== String(req.user._id)) return res.status(403).json({ error: 'You can only edit your own messages.' });
    if (m.kind !== 'text' && m.kind || m.deletedForAll) return res.status(400).json({ error: 'This message cannot be edited.' });
    const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
    if (!text || text.length > 2000) return res.status(400).json({ error: 'Message must be 1–2000 characters.' });
    if (scan(text).reject) return res.status(400).json({ error: 'Your message contains disallowed words.' });
    m.text = text; m.edited = true; await m.save();
    res.json({ message: m });
  } catch (e) { next(e); }
});
router.delete('/message/:id', async (req, res, next) => {
  try {
    const m = await Message.findById(req.params.id);
    if (!m || !(await Conversation.exists({ _id: m.conversation, participants: req.user._id }))) return res.status(404).json({ error: 'Message not found.' });
    const all = req.query.all === '1';
    if (all) {
      if (String(m.sender) !== String(req.user._id)) return res.status(403).json({ error: 'You can only delete your own messages for everyone.' });
      m.deletedForAll = true; m.pinned = false; await m.save();
      const conv = await Conversation.findById(m.conversation);
      if (conv && String(conv.lastMessageId) === String(m._id)) { conv.lastMessage = 'This message was deleted'; await conv.save(); }
      return res.json({ ok: true, deletedForAll: true, message: m });
    }
    if (!m.deletedFor.some(id => String(id) === String(req.user._id))) { m.deletedFor.push(req.user._id); await m.save(); }
    res.json({ ok: true, deletedForAll: false });
  } catch (e) { next(e); }
});
router.post('/pin/:id', async (req, res, next) => {
  try {
    const m = await Message.findById(req.params.id);
    if (!m || !(await Conversation.exists({ _id: m.conversation, participants: req.user._id }))) return res.status(404).json({ error: 'Message not found.' });
    if (m.deletedForAll) return res.status(400).json({ error: 'This message was deleted.' });
    const pin = !m.pinned;
    if (pin) await Message.updateMany({ conversation: m.conversation, pinned: true }, { pinned: false });
    m.pinned = pin; await m.save();
    res.json({ pinned: pin, message: m });
  } catch (e) { next(e); }
});
// Mark every message across every conversation the user is in as read.
router.post('/read-all', async (req, res, next) => {
  try {
    const convs = await Conversation.find({ participants: req.user._id }).select('_id isGroup');
    const dmIds = convs.filter(c => !c.isGroup).map(c => c._id), groupIds = convs.filter(c => c.isGroup).map(c => c._id);
    await Promise.all([
      dmIds.length ? Message.updateMany({ conversation: { $in: dmIds }, sender: { $ne: req.user._id }, read: false }, { read: true }) : null,
      groupIds.length ? Message.updateMany({ conversation: { $in: groupIds }, sender: { $ne: req.user._id }, readBy: { $ne: req.user._id } }, { $addToSet: { readBy: req.user._id } }) : null
    ]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});
router.get('/contacts', async (req, res, next) => {
  try { res.json({ users: await User.find({ _id: { $in: await contactIds(req.user._id) }, status: 'active', 'settings.privacy.allowMessages': { $ne: 'nobody' } }).select(card).sort({ displayName: 1 }).limit(200) }); } catch (e) { next(e); }
});
router.get('/conversations', async (req, res, next) => {
  try {
    const me = req.user._id, convs = await Conversation.find({ participants: me }).sort({ lastAt: -1 }).limit(60).lean();
    const otherIds = convs.filter(c => !c.isGroup).map(c => c.participants.find(p => String(p) !== String(me))).filter(Boolean);
    const users = new Map((await User.find({ _id: { $in: otherIds } }).select(card)).map(u => [String(u._id), u]));
    const out = await Promise.all(convs.map(async c => {
      if (c.isGroup) return { id: c._id, isGroup: true, name: c.name, members: c.participants.length, lastMessage: c.lastMessage, lastSenderName: c.lastSenderName, mine: String(c.lastSender) === String(me), lastAt: c.lastAt, unread: await Message.countDocuments({ conversation: c._id, sender: { $ne: me }, readBy: { $ne: me } }) };
      const other = users.get(String(c.participants.find(p => String(p) !== String(me))));
      return other ? { id: c._id, user: other, lastMessage: c.ttl && Date.now() - c.lastAt > c.ttl * 1000 ? '' : c.lastMessage, mine: String(c.lastSender) === String(me), lastAt: c.lastAt, unread: await Message.countDocuments({ conversation: c._id, sender: { $ne: me }, read: false }) } : null;
    }));
    res.json({ conversations: out.filter(Boolean) });
  } catch (e) { next(e); }
});
router.get('/with/:username', async (req, res, next) => {
  try {
    const other = await User.findOne({ username: String(req.params.username).toLowerCase() }).select(card + ' createdAt');
    if (!other) return res.status(404).json({ error: 'User not found.' });
    const conv = await Conversation.findOne({ key: keyOf(req.user._id, other._id) });
    const q = { conversation: conv?._id };
    if (req.query.after && !isNaN(Date.parse(req.query.after))) q.createdAt = { $gt: new Date(req.query.after) };
    const messages = conv ? await Message.find(q).sort({ createdAt: 1 }).limit(200) : [];
    if (conv) await Message.updateMany({ conversation: conv._id, sender: other._id, read: false }, { read: true });
    res.json({ user: other, followers: await Follow.countDocuments({ following: other._id }), messages: visible(messages, req.user._id), pinnedMessage: conv ? await findPinned(conv._id) : null, canMessage: await canMessage(req.user._id, other._id) });
  } catch (e) { next(e); }
});
// A text message needs text; a voice note needs an uploaded audioUrl (from POST /api/uploads/audio) and its duration in seconds.
function readBody(req) {
  const kind = ['audio', 'image'].includes(req.body.kind) ? req.body.kind : 'text';
  const img = kind === 'image' && typeof req.body.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
  const imageUrl = img.length <= 2048 && /^(https:\/\/|\/uploads\/)/.test(img) ? img : '';
  const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
  const audioUrl = kind === 'audio' && typeof req.body.audioUrl === 'string' ? req.body.audioUrl.trim() : '';
  const duration = kind === 'audio' ? Math.max(0, Math.min(600, Number(req.body.duration) || 0)) : 0;
  const rt = req.body.replyTo;
  const replyTo = rt && mongoose.isValidObjectId(rt.messageId) ? { messageId: rt.messageId, name: String(rt.name || '').slice(0, 60), text: String(rt.text || '').slice(0, 140) } : undefined;
  return { kind, text, audioUrl, duration, imageUrl, replyTo };
}
router.post('/with/:username', rateLimit({ windowMs: 60000, max: 40, by: 'user', message: 'You are sending messages too fast.' }), async (req, res, next) => {
  try {
    const { kind, text, audioUrl, duration, imageUrl, replyTo } = readBody(req);
    if (kind === 'text' && (!text || text.length > 2000)) return res.status(400).json({ error: 'Message must be 1–2000 characters.' });
    if (kind === 'audio' && !audioUrl) return res.status(400).json({ error: 'Upload the recording first.' });
    if (kind === 'image' && !imageUrl) return res.status(400).json({ error: 'Upload the photo first.' });
    const other = await User.findOne({ username: String(req.params.username).toLowerCase() }).select('_id');
    if (!other) return res.status(404).json({ error: 'User not found.' });
    if (!(await canMessage(req.user._id, other._id))) return res.status(403).json({ error: 'You can only message users who follow you and whom you follow.' });
    const key = keyOf(req.user._id, other._id);
    const conv = await Conversation.findOneAndUpdate({ key }, { $setOnInsert: { key, participants: [req.user._id, other._id] } }, { upsert: true, new: true });
    if (text && scan(text).reject) return res.status(400).json({ error: 'Your message contains disallowed words.' });
    const message = await Message.create({ conversation: conv._id, sender: req.user._id, kind, text, audioUrl, duration, imageUrl, replyTo });
    const preview = kind === 'audio' ? '🎤 Voice message' : kind === 'image' ? '📷 Photo' : text.slice(0, 120);
    stream.push(other._id, 'message', { muted: !!conv.mutedBy?.some(id => String(id) === String(other._id)), from: req.user.username, text: kind === 'audio' ? 'Voice message' : kind === 'image' ? 'Photo' : text.slice(0, 80) });
    conv.lastMessage = preview; conv.lastMessageId = message._id; conv.lastSender = req.user._id; conv.lastAt = message.createdAt; await conv.save();
    res.status(201).json({ message });
  } catch (e) { next(e); }
});
// ----- Group chats (up to 200 people; members must be your mutual follows) -----
const groupFor = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) { res.status(400).json({ error: 'Invalid group.' }); return null; }
  const g = await Conversation.findOne({ _id: req.params.id, isGroup: true, participants: req.user._id });
  if (!g) res.status(404).json({ error: 'Group not found or you are not a member.' });
  return g;
};
async function mutualsFrom(req, usernames) {
  const names = [...new Set((Array.isArray(usernames) ? usernames : []).map(x => String(x).toLowerCase()))].slice(0, 199);
  const allowed = new Set((await contactIds(req.user._id)).map(String));
  const users = await User.find({ username: { $in: names }, status: 'active', 'settings.privacy.allowMessages': { $ne: 'nobody' } }).select('_id');
  return users.map(u => u._id).filter(id => allowed.has(String(id)));
}
router.post('/groups', rateLimit({ windowMs: 3600e3, max: 10, by: 'user', message: 'You are creating groups too fast.' }), async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (name.length < 2 || name.length > 50) return res.status(400).json({ error: 'Group name must be 2–50 characters.' });
    if (scan(name).reject) return res.status(400).json({ error: 'That group name contains disallowed words.' });
    const ids = await mutualsFrom(req, req.body?.usernames);
    if (!ids.length) return res.status(400).json({ error: 'Add at least one person you follow and who follows you back.' });
    const g = await Conversation.create({ key: 'group:' + new mongoose.Types.ObjectId(), isGroup: true, name, owner: req.user._id, participants: [req.user._id, ...ids], lastMessage: 'Group created', lastAt: new Date() });
    res.status(201).json({ id: g._id });
  } catch (e) { next(e); }
});
router.get('/groups/:id', async (req, res, next) => {
  try {
    const g = await groupFor(req, res); if (!g) return;
    const q = { conversation: g._id };
    if (req.query.after && !isNaN(Date.parse(req.query.after))) q.createdAt = { $gt: new Date(req.query.after) };
    const [messages, members] = await Promise.all([Message.find(q).sort({ createdAt: 1 }).limit(200).populate('sender', card), req.query.after ? [] : User.find({ _id: { $in: g.participants } }).select(card)]);
    await Message.updateMany({ conversation: g._id, sender: { $ne: req.user._id }, readBy: { $ne: req.user._id } }, { $addToSet: { readBy: req.user._id } });
    res.json({ group: { id: g._id, name: g.name, owner: g.owner, count: g.participants.length }, members, messages: visible(messages, req.user._id), pinnedMessage: await findPinned(g._id) });
  } catch (e) { next(e); }
});
router.post('/groups/:id/messages', rateLimit({ windowMs: 60000, max: 40, by: 'user', message: 'You are sending messages too fast.' }), async (req, res, next) => {
  try {
    const g = await groupFor(req, res); if (!g) return;
    const { kind, text, audioUrl, duration, imageUrl, replyTo } = readBody(req);
    if (kind === 'text' && (!text || text.length > 2000)) return res.status(400).json({ error: 'Message must be 1–2000 characters.' });
    if (kind === 'audio' && !audioUrl) return res.status(400).json({ error: 'Upload the recording first.' });
    if (kind === 'image' && !imageUrl) return res.status(400).json({ error: 'Upload the photo first.' });
    if (text && scan(text).reject) return res.status(400).json({ error: 'Your message contains disallowed words.' });
    const message = await Message.create({ conversation: g._id, sender: req.user._id, kind, text, audioUrl, duration, imageUrl, replyTo, readBy: [req.user._id] });
    const preview = kind === 'audio' ? '🎤 Voice message' : kind === 'image' ? '📷 Photo' : text.slice(0, 120);
    g.lastMessage = preview; g.lastMessageId = message._id; g.lastSender = req.user._id; g.lastSenderName = req.user.displayName || req.user.username; g.lastAt = message.createdAt; await g.save();
    g.participants.forEach(p => { if (String(p) !== String(req.user._id)) stream.push(p, 'message', { from: req.user.username, text: kind === 'audio' ? 'Voice message' : kind === 'image' ? 'Photo' : text.slice(0, 80), group: g.name }); });
    res.status(201).json({ message });
  } catch (e) { next(e); }
});
router.post('/groups/:id/members', async (req, res, next) => {
  try {
    const g = await groupFor(req, res); if (!g) return;
    if (String(g.owner) !== String(req.user._id)) return res.status(403).json({ error: 'Only the group owner can add people.' });
    const ids = (await mutualsFrom(req, req.body?.usernames)).filter(id => !g.participants.some(p => String(p) === String(id)));
    if (g.participants.length + ids.length > 200) return res.status(400).json({ error: 'A group can have up to 200 people.' });
    if (!ids.length) return res.status(400).json({ error: 'Nobody new to add.' });
    g.participants.push(...ids); await g.save(); res.json({ added: ids.length });
  } catch (e) { next(e); }
});
router.post('/groups/:id/remove', async (req, res, next) => {
  try {
    const g = await groupFor(req, res); if (!g) return;
    if (String(g.owner) !== String(req.user._id)) return res.status(403).json({ error: 'Only the group owner can remove people.' });
    const u = await User.findOne({ username: String(req.body?.username || '').toLowerCase() }).select('_id');
    if (!u || String(u._id) === String(g.owner)) return res.status(400).json({ error: 'Cannot remove that member.' });
    g.participants = g.participants.filter(p => String(p) !== String(u._id)); await g.save(); res.json({ ok: true });
  } catch (e) { next(e); }
});
router.post('/groups/:id/leave', async (req, res, next) => {
  try {
    const g = await groupFor(req, res); if (!g) return;
    g.participants = g.participants.filter(p => String(p) !== String(req.user._id));
    if (!g.participants.length) { await Message.deleteMany({ conversation: g._id }); await g.deleteOne(); return res.json({ ok: true }); }
    if (String(g.owner) === String(req.user._id)) g.owner = g.participants[0];
    await g.save(); res.json({ ok: true });
  } catch (e) { next(e); }
});
router.canMessage = canMessage;
module.exports = router;

