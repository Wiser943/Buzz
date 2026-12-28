// Community owners earn points (karma) when their community grows AND stays active.
// A tier unlocks when it has enough members and enough posts; each tier pays once.
const Community = require('../models/Community'), Post = require('../models/Post'), User = require('../models/User');
const TIERS = [
  { members: 25, posts: 5, bonus: 50 },
  { members: 100, posts: 25, bonus: 200 },
  { members: 500, posts: 100, bonus: 1000 },
  { members: 1000, posts: 250, bonus: 2500 },
  { members: 5000, posts: 1000, bonus: 10000 }
];
const postsOf = id => Post.countDocuments({ community: id, status: 'published', threadRoot: null });
async function progress(c) {
  const posts = await postsOf(c._id), tier = c.rewardTier || 0, next = TIERS[tier] || null;
  return { tier, tiers: TIERS.length, members: c.membersCount || 0, posts, next };
}
async function check(communityId) {
  try {
    const c = await Community.findById(communityId); if (!c) return;
    const posts = await postsOf(c._id); let tier = c.rewardTier || 0, gain = 0;
    while (TIERS[tier] && c.membersCount >= TIERS[tier].members && posts >= TIERS[tier].posts) { gain += TIERS[tier].bonus; tier++; }
    if (tier === (c.rewardTier || 0)) return;
    const r = await Community.updateOne({ _id: c._id, rewardTier: c.rewardTier || 0 }, { $set: { rewardTier: tier } });
    if (!r.modifiedCount) return;
    await User.updateOne({ _id: c.owner }, { $inc: { karma: gain } });
    await require('./notify')(c.owner, { type: 'system', text: `${c.name} reached a new milestone! You earned +${gain} points.` });
  } catch (e) { console.error('[community-rewards]', e.message); }
}
async function sweep() {
  const list = await Community.find({ membersCount: { $gte: TIERS[0].members }, $or: [{ rewardTier: { $lt: TIERS.length } }, { rewardTier: null }] }).select('_id').limit(300);
  for (const c of list) await check(c._id);
}
module.exports = { TIERS, progress, check, sweep };
