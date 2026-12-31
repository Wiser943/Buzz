// "For you" ranking: recency, popularity, and what this viewer follows and engages with
const Post = require('../models/Post');
const Follow = require('../models/Follow');
const Comment = require('../models/Comment');

const tags = t => [...new Set((String(t || '').toLowerCase().match(/#\w+/g) || []))];
const bump = (map, k, n = 1) => k && map.set(String(k), (map.get(String(k)) || 0) + n);

const PostView = require('../models/PostView');

async function taste(userId, since) {
  const t = { follows: new Set(), authors: new Map(), tags: new Map(), communities: new Map(), seen: new Set(), skips: new Map() };
  if (!userId) return t;
  const [follows, liked, comments] = await Promise.all([
    Follow.find({ follower: userId }).select('following').lean(),
    Post.find({ likes: userId }).sort({ _id: -1 }).limit(150).select('author text community').lean(),
    Comment.find({ author: userId }).sort({ _id: -1 }).limit(100).select('post').lean()
  ]);
  const talked = await Post.find({ _id: { $in: comments.map(c => c.post) } }).select('author text community').lean();
  follows.forEach(f => t.follows.add(String(f.following)));
  for (const p of [...liked, ...talked]) { bump(t.authors, p.author); bump(t.communities, p.community); tags(p.text).forEach(x => bump(t.tags, x)); }
  // Watch time: long views raise interest, repeated quick scroll-pasts lower it
  const views = await PostView.find({ user: userId, createdAt: { $lt: new Date(since) } }).sort({ updatedAt: -1 }).limit(500).lean();
  const watched = new Map((await Post.find({ _id: { $in: views.map(v => v.post) } }).select('author text community').lean()).map(p => [String(p._id), p]));
  for (const v of views) {
    const p = watched.get(String(v.post)); if (!p) continue;
    if (v.ms >= 1500) t.seen.add(String(v.post)); else { bump(t.skips, p.author); continue; }
    if (v.ms < 5000) continue;
    const w = Math.min(v.ms / 15000, 1);
    bump(t.authors, p.author, w); bump(t.communities, p.community, w); tags(p.text).forEach(x => bump(t.tags, x, w));
  }
  return t;
}

function score(p, t, userId, now) {
  const author = String(p.author);
  const hours = Math.max(0, (now - p.createdAt) / 36e5);
  const popular = Math.log1p((p.likes?.length || 0) + 2 * (p.commentsCount || 0) + 3 * (p.repostsCount || 0));
  let interest = (t.follows.has(author) ? 3 : 0)
    + Math.min(3, (t.authors.get(author) || 0) * 0.5)
    + Math.min(2, (t.communities.get(String(p.community)) || 0) * 0.3)
    + Math.min(3, tags(p.text).reduce((n, x) => n + (t.tags.get(x) || 0) * 0.4, 0));
  let s = (1 + popular + interest) / Math.pow(hours + 2, 0.8);
  if (userId && p.likes?.some(id => String(id) === String(userId))) s *= 0.3; // already enjoyed
  if (t.seen.has(String(p._id))) s *= 0.35;
  s /= 1 + Math.min(1, (t.skips.get(author) || 0) * 0.1);
  if (userId && author === String(userId) && hours > 2) s *= 0.4;
  return s;
}

// Returns ranked post ids from the newest 300 matches of the query
async function rank(query, userId, anchor, since = Date.now()) {
  const q = anchor ? { ...query, _id: { $lte: anchor } } : query;
  const [t, list] = await Promise.all([taste(userId, since), Post.find(q).sort({ _id: -1 }).limit(300).select('author text likes commentsCount repostsCount community createdAt').lean()]);
  const now = Date.now();
  const left = list.map(p => ({ p, s: score(p, t, userId, now) })).sort((a, b) => b.s - a.s);
  const out = [];
  while (left.length) { // avoid three posts in a row from one person
    const last = out.slice(-2).map(p => String(p.author));
    let i = left.findIndex(x => !(last.length === 2 && last.every(a => a === String(x.p.author))));
    out.push(left.splice(Math.max(i, 0), 1)[0].p);
  }
  return { ids: out.map(p => p._id), anchor: list[0]?._id, oldest: list.length === 300 ? list[299]._id : null };
}
module.exports = { rank };
