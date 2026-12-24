const router = require('express').Router(), mongoose = require('mongoose');
const auth = require('../middleware/auth'), allow = require('../middleware/role'), Ad = require('../models/Ad');
const Arena = mongoose.models.ArenaItem || mongoose.model('ArenaItem', new mongoose.Schema({
  title: { type: String, required: true }, category: String, body: String, mediaUrl: String,
  status: { type: String, default: 'approved' }, views: { type: Number, default: 0 } }, { timestamps: true }));
const M = { ads: Ad, arena: Arena, ailog: require('../services/aiMod').Log, posts: require('../models/Post') };
const ok = v => !v || /^https:\/\//.test(v);
router.get('/public', async (_q, res, next) => { try { const now = new Date(); res.json({
  ads: await Ad.find({ status: 'approved', startsAt: { $lte: now }, endsAt: { $gte: now } }).select('title text mediaUrl ctaUrl').limit(10),
  arena: await Arena.find({ status: 'approved' }).sort({ _id: -1 }).limit(10) }); } catch (e) { next(e); } });
const Setting = require('../models/Setting');
router.get('/app-link', async (_q, res, next) => { try { const s = await Setting.findOne({ key: 'appDownloadUrl' }); res.json({ url: s?.value || process.env.APP_DOWNLOAD_URL || '' }); } catch (e) { next(e); } });
router.post('/view/:id', async (req, res, next) => { try { await Arena.updateOne({ _id: req.params.id }, { $inc: { views: 1 } }); res.json({}); } catch (e) { next(e); } });
router.use(auth, allow('admin'));
router.post('/app-link', async (req, res, next) => { try {
  const url = String(req.body?.url || '').trim();
  if (url && !/^https:\/\/\S+$/.test(url)) return res.status(400).json({ error: 'The link must start with https://' });
  await Setting.findOneAndUpdate({ key: 'appDownloadUrl' }, { value: url }, { upsert: true }); res.json({ url });
} catch (e) { next(e); } });
router.get('/:kind', async (req, res, next) => { try { res.json({ items: await M[req.params.kind].find().sort({ _id: -1 }).limit(100) }); } catch (e) { next(e); } });
router.post('/:kind', async (req, res) => {
  try {
    const K = M[req.params.kind], b = req.body, d = {};
    for (const k of ['title', 'text', 'body', 'category', 'mediaUrl', 'ctaUrl', 'days', 'status']) if (b[k] !== undefined) d[k] = b[k];
    if (!ok(d.mediaUrl) || !ok(d.ctaUrl)) throw new Error('Links must start with https://');
    const x = b.id ? await K.findById(b.id) : new K({ advertiser: req.user._id, status: 'approved' });
    x.set(d);
    if (K === Ad && (!b.id || d.days || !x.startsAt)) { x.startsAt = x.startsAt || new Date(); x.endsAt = new Date(+x.startsAt + x.days * 864e5); }
    await x.save(); res.json({ item: x });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
router.delete('/:kind/:id', async (req, res, next) => { try { await M[req.params.kind].findByIdAndDelete(req.params.id); res.json({}); } catch (e) { next(e); } });
module.exports = router;
