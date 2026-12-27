/* Task progress and period helpers. Progress is always computed from real activity, never trusted from the client. */
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const Follow = require('../models/Follow');
const User = require('../models/User');

const dayStart = d => { const x = new Date(d); x.setUTCHours(0, 0, 0, 0); return x; };
const weekStart = d => { const x = dayStart(d), dow = (x.getUTCDay() + 6) % 7; x.setUTCDate(x.getUTCDate() - dow); return x; };   // Monday
const pad = n => String(n).padStart(2, '0');
function periodKey(period, now = new Date()) {
  if (period === 'daily') { const d = dayStart(now); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
  if (period === 'weekly') { const d = weekStart(now); return `W${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; }
  return 'once';
}
function since(task, now = new Date()) {
  if (task.period === 'daily') return dayStart(now);
  if (task.period === 'weekly') return weekStart(now);
  return task.startsAt || task.createdAt || new Date(0);
}
const isLive = (t, now = new Date()) => t.active && (!t.startsAt || t.startsAt <= now) && (!t.endsAt || t.endsAt >= now);

/* returns the number of things the user has done for this task in the current period */
async function progressOf(user, task, claim) {
  const from = since(task), uid = user._id;
  switch (task.type) {
    case 'post': return Post.countDocuments({ author: uid, status: 'published', isRepost: { $ne: true }, createdAt: { $gte: from } });
    case 'comment': return Comment.countDocuments({ author: uid, createdAt: { $gte: from } });
    case 'follow': return Follow.countDocuments({ follower: uid, createdAt: { $gte: from } });
    case 'invite': return User.countDocuments({ referredBy: uid, createdAt: { $gte: from } });
    case 'profile': return user.avatarUrl && String(user.bio || '').trim() ? 1 : 0;
    case 'email': return user.emailVerified ? 1 : 0;
    case 'checkin': return Math.min(task.target, Number(user.checkInStreak || 0));
    case 'link': return claim && (Date.now() - new Date(claim.startedAt).getTime()) / 1000 >= task.minSeconds ? 1 : 0;
    default: return 0;
  }
}
const targetOf = t => (['profile', 'email', 'link'].includes(t.type) ? 1 : t.target);
module.exports = { periodKey, since, isLive, progressOf, targetOf };
