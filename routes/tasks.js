const router = require('express').Router();
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const Task = require('../models/Task');
const TaskClaim = require('../models/TaskClaim');
const User = require('../models/User');
const { periodKey, isLive, progressOf, targetOf } = require('../services/tasks');

router.use(auth);

router.get('/', async (req, res, next) => {
  try {
    const now = new Date(), tasks = (await Task.find({ active: true }).sort({ order: 1, _id: 1 }).limit(100)).filter(t => isLive(t, now));
    const keys = tasks.map(t => periodKey(t.period, now));
    const claims = await TaskClaim.find({ user: req.user._id, task: { $in: tasks.map(t => t._id) } });
    const byTask = new Map(claims.map(c => [`${c.task}:${c.periodKey}`, c]));
    const out = [];
    for (let i = 0; i < tasks.length; i++) {
      const t = tasks[i], claim = byTask.get(`${t._id}:${keys[i]}`), target = targetOf(t), claimed = claim?.status === 'claimed';
      const progress = claimed ? target : Math.min(target, await progressOf(req.user, t, claim));
      const soldOut = !claimed && t.maxClaims > 0 && t.claimsCount >= t.maxClaims;
      out.push({ id: t._id, title: t.title, description: t.description, icon: t.icon, type: t.type, period: t.period, reward: t.reward, target, progress, claimed, soldOut,
        claimable: !claimed && !soldOut && progress >= target, url: t.type === 'link' ? t.url : '', minSeconds: t.minSeconds,
        startedAt: t.type === 'link' && claim && !claimed ? claim.startedAt : null, endsAt: t.endsAt });
    }
    res.json({ tasks: out, karma: req.user.karma || 0 });
  } catch (e) { next(e); }
});

/* "link" tasks: remember when the user opened the link; the claim unlocks after minSeconds */
router.post('/:id/visit', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid task.' });
    const t = await Task.findById(req.params.id);
    if (!t || t.type !== 'link' || !isLive(t)) return res.status(404).json({ error: 'Task not available.' });
    const key = periodKey(t.period);
    const claim = await TaskClaim.findOneAndUpdate({ user: req.user._id, task: t._id, periodKey: key }, { $setOnInsert: { status: 'started', startedAt: new Date() } }, { upsert: true, new: true });
    res.json({ startedAt: claim.startedAt, minSeconds: t.minSeconds, claimed: claim.status === 'claimed' });
  } catch (e) { if (e.code === 11000) return res.json({ ok: true }); next(e); }
});

router.post('/:id/claim', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid task.' });
    const t = await Task.findById(req.params.id);
    if (!t || !isLive(t)) return res.status(404).json({ error: 'This task is no longer available.' });
    const key = periodKey(t.period), existing = await TaskClaim.findOne({ user: req.user._id, task: t._id, periodKey: key });
    if (existing?.status === 'claimed') return res.status(409).json({ error: 'You already claimed this one.' });
    if ((await progressOf(req.user, t, existing)) < targetOf(t)) return res.status(400).json({ error: t.type === 'link' ? 'Open the link and give it a few seconds first.' : 'Finish the task first.' });
    let claim;
    try { claim = await TaskClaim.findOneAndUpdate({ user: req.user._id, task: t._id, periodKey: key, status: { $ne: 'claimed' } }, { $set: { status: 'claimed', claimedAt: new Date(), reward: t.reward }, $setOnInsert: { startedAt: new Date() } }, { upsert: true, new: true }); }
    catch (e) { if (e.code === 11000) return res.status(409).json({ error: 'You already claimed this one.' }); throw e; }
    if (t.maxClaims > 0) {                                                  // shared cap: first come, first served
      const ok = await Task.updateOne({ _id: t._id, claimsCount: { $lt: t.maxClaims } }, { $inc: { claimsCount: 1 } });
      if (!ok.modifiedCount) { await TaskClaim.deleteOne({ _id: claim._id }); return res.status(410).json({ error: 'Sorry, all rewards for this task have been taken.' }); }
    } else await Task.updateOne({ _id: t._id }, { $inc: { claimsCount: 1 } });
    const u = await User.findByIdAndUpdate(req.user._id, { $inc: { karma: t.reward } }, { new: true }).select('karma');
    res.json({ ok: true, reward: t.reward, karma: u.karma });
  } catch (e) { next(e); }
});
module.exports = router;
