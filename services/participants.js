/* "People connected with a post": the latest commenters, topped up with likers.
   Only computed for text posts because only those cards show them. Never throws. */
const Comment = require('../models/Comment');
const User = require('../models/User');

async function attachParticipants(docs) {
  const rows = docs.map(d => (d.toObject ? d.toObject() : d));
  try {
    const textRows = rows.filter(r => !r.media?.length && !r.isRepost);
    if (!textRows.length) return rows;
    const cs = await Comment.aggregate([
      { $match: { post: { $in: textRows.map(r => r._id) } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: { post: '$post', a: '$author' }, at: { $first: '$createdAt' } } },
      { $sort: { at: -1 } },
      { $group: { _id: '$_id.post', authors: { $push: '$_id.a' } } }
    ]);
    const byPost = new Map(cs.map(c => [String(c._id), c.authors.map(String)]));
    const pick = new Map(), all = new Set();
    for (const r of textRows) {
      const me = String(r.author?._id || r.author), ids = [];
      for (const id of [...(byPost.get(String(r._id)) || []), ...(r.likes || []).map(String).reverse()]) {
        if (id !== me && !ids.includes(id)) ids.push(id);
        if (ids.length === 3) break;
      }
      pick.set(String(r._id), ids); ids.forEach(i => all.add(i));
    }
    if (!all.size) return rows;
    const users = new Map((await User.find({ _id: { $in: [...all] }, status: 'active' }).select('username displayName avatarUrl').lean()).map(u => [String(u._id), u]));
    for (const r of textRows) r.participants = (pick.get(String(r._id)) || []).map(i => users.get(i)).filter(Boolean).map(u => ({ username: u.username, displayName: u.displayName, avatarUrl: u.avatarUrl || '' }));
  } catch { /* the feed must still load */ }
  return rows;
}
module.exports = { attachParticipants };
