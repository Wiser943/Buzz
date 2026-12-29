const router = require('express').Router();
const Phase = require('../models/Phase');
/* Public: the roadmap phases the admin has set. Empty until the admin adds some. */
router.get('/phases', async (_req, res, next) => {
  try {
    const rows = await Phase.find().sort({ order: 1, date: 1, _id: 1 }).limit(20).lean(), now = Date.now();
    // A dated phase moves on by itself: once its date arrives it is live, and it is ticked complete when the next dated phase begins.
    const reached = rows.filter(p => p.date && new Date(p.date).getTime() <= now).sort((a, b) => new Date(a.date) - new Date(b.date));
    const live = reached[reached.length - 1];
    res.json({ phases: rows.map(p => !p.date ? p : (p === live ? { ...p, status: 'current' } : reached.includes(p) ? { ...p, status: 'done' } : { ...p, status: 'next' })) });
  } catch (e) { next(e); }
});
module.exports = router;
