// Daily check-in streaks and invite-a-friend karma.
const router = require('express').Router();
const crypto = require('crypto');
const auth = require('../middleware/auth');
const User = require('../models/User');
const day = t => new Date(t).toISOString().slice(0, 10);
const rewardFor = streak => 1 + Math.min(streak - 1, 4) + (streak % 7 === 0 ? 10 : 0);   // 1,2,3,4,5,5,15(day 7)...
async function codeFor(u) {
  if (u.referralCode) return u.referralCode;
  for (let i = 0; i < 5; i++) {
    const code = crypto.randomBytes(4).toString('hex').toUpperCase();
    try { const r = await User.findOneAndUpdate({ _id: u._id, referralCode: { $in: [null, ''] } }, { referralCode: code }, { new: true }); return (r && r.referralCode) || (await User.findById(u._id).select('referralCode')).referralCode; } catch (e) { if (e.code !== 11000) throw e; }
  }
  return '';
}
router.get('/status', auth, async (req, res, next) => {
  try {
    const u = await User.findById(req.user._id).select('lastCheckIn checkInStreak referralCode referralCount');
    const today = day(Date.now()), alive = u.lastCheckIn === today || u.lastCheckIn === day(Date.now() - 864e5);
    const streak = alive ? (u.checkInStreak || 0) : 0, doneToday = u.lastCheckIn === today;
    res.json({ checkedInToday: doneToday, streak, nextReward: rewardFor((doneToday ? streak : streak) + (doneToday ? 1 : 1)), code: await codeFor(u), referrals: u.referralCount || 0, referralCap: 20 });
  } catch (e) { next(e); }
});
router.post('/checkin', auth, async (req, res, next) => {
  try {
    const u = await User.findById(req.user._id).select('lastCheckIn checkInStreak');
    const today = day(Date.now());
    if (u.lastCheckIn === today) return res.status(409).json({ error: 'You already checked in today. Come back tomorrow!' });
    const streak = u.lastCheckIn === day(Date.now() - 864e5) ? (u.checkInStreak || 0) + 1 : 1, reward = rewardFor(streak);
    const r = await User.findOneAndUpdate({ _id: u._id, lastCheckIn: { $ne: today } }, { $set: { lastCheckIn: today, checkInStreak: streak }, $inc: { karma: reward } }, { new: true });
    if (!r) return res.status(409).json({ error: 'You already checked in today. Come back tomorrow!' });
    res.json({ ok: true, streak, reward, karma: r.karma });
  } catch (e) { next(e); }
});
// called after a new account is created with ?ref=CODE
async function applyReferral(newUserId, code) {
  code = String(code || '').trim().toUpperCase(); if (!/^[A-F0-9]{8}$/.test(code)) return;
  const ref = await User.findOne({ referralCode: code }).select('_id referralCount');
  if (!ref || String(ref._id) === String(newUserId) || (ref.referralCount || 0) >= 20) return;
  const set = await User.updateOne({ _id: newUserId, referredBy: null }, { $set: { referredBy: ref._id }, $inc: { karma: 5 } });
  if (set.modifiedCount) await User.updateOne({ _id: ref._id }, { $inc: { karma: 10, referralCount: 1 } });
}
module.exports = router;
module.exports.applyReferral = applyReferral;
