const router = require('express').Router();
const Phase = require('../models/Phase');
/* Public: the roadmap phases the admin has set. Empty until the admin adds some. */
router.get('/phases', async (_req, res, next) => {
  try { res.json({ phases: await Phase.find().sort({ order: 1, date: 1, _id: 1 }).limit(20).lean() }); } catch (e) { next(e); }
});
module.exports = router;
