// Karma levels. Reaching a level at or above "Icon" pays a one-time bonus (in karma, which is the points balance).
// Must match the LEVELS list in public/stage17.js.
const User = require('../models/User');
const LEVELS = [
  { min: 0, bonus: 0 }, { min: 100, bonus: 0 }, { min: 300, bonus: 0 }, { min: 800, bonus: 0 }, { min: 1500, bonus: 0 }, { min: 3000, bonus: 0 }, { min: 6000, bonus: 0 },
  { min: 10000, bonus: 100, name: 'Icon' }, { min: 15000, bonus: 150, name: 'Champion' }, { min: 25000, bonus: 250, name: 'Hall of Famer' }, { min: 40000, bonus: 400, name: 'Superstar' }, { min: 75000, bonus: 1000, name: 'G.O.A.T' }
];
const levelOf = k => LEVELS.reduce((a, l, i) => k >= l.min ? i : a, 0);
// Pays the bonus for each newly reached level exactly once (atomic on levelReached), then re-checks because the bonus itself can lift the user further.
async function award(userId) {
  try {
    for (let n = 0; n < 8; n++) {
      const u = await User.findById(userId).select('karma levelReached');
      if (!u) return null;
      const lvl = levelOf(u.karma || 0), had = u.levelReached || 0;
      if (lvl <= had) return u;
      const bonus = LEVELS.slice(had + 1, lvl + 1).reduce((s, l) => s + l.bonus, 0);
      const r = await User.updateOne({ _id: userId, levelReached: { $in: [had, null] } }, { $set: { levelReached: lvl }, $inc: { karma: bonus } });
      if (r.modifiedCount && bonus > 0) await require('./notify')(userId, { type: 'system', text: `New level: ${LEVELS[lvl].name}! You earned +${bonus} bonus points.` }).catch(() => {});
    }
  } catch (_) { /* never block the request */ }
  return null;
}
async function sweep() {
  const list = await User.find({ karma: { $gte: LEVELS[7].min }, $or: [{ levelReached: { $lt: 11 } }, { levelReached: null }] }).select('_id').limit(300);
  for (const u of list) await award(u._id);
}
module.exports = { LEVELS, levelOf, award, sweep };
