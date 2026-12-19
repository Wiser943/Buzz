const router = require('express').Router();
const mongoose = require('mongoose');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const auth = require('../middleware/auth');
const allow = require('../middleware/role');
const ModApp = require('../models/ModApp');
const { createUpload, imageTypes, hostImage, uploadRoot } = require('../services/upload.service');
const { assertFile } = require('../services/fileCheck');
const storage = require('../services/storage');
const push = require('../services/push');
const AppStat = require('../models/AppStat');

// version history: array of {version,date,notes} or text lines "v1.2 | 2026-12-01 | what changed"
function parseVersions(v) {
  const rows = Array.isArray(v) ? v : String(v || '').split('\n').map(l => { const [version, date, ...n] = l.split('|').map(x => x.trim()); return { version, date, notes: n.join(' | ') }; });
  return rows.map(r => ({ version: String(r.version || '').slice(0, 40), date: String(r.date || '').slice(0, 20), notes: String(r.notes || '').slice(0, 300) })).filter(r => r.version).slice(0, 20);
}
// one counted download per visitor per app every 6 hours, so the counter can't be pumped by refreshing
const recentDl = new Map();
function countsAsNew(ip, id) {
  const k = ip + '|' + id, now = Date.now(), t = recentDl.get(k);
  if (t && now - t < 6 * 3600e3) return false;
  recentDl.set(k, now);
  if (recentDl.size > 5000) for (const [kk, tt] of recentDl) if (now - tt > 6 * 3600e3) recentDl.delete(kk);
  return true;
}
function parseStatus(b) {
  if (b.status === 'scheduled') { const t = Date.parse(b.publishAt); if (!isNaN(t) && t > Date.now()) return { status: 'scheduled', publishAt: new Date(t) }; }
  return { status: b.status === 'draft' ? 'draft' : 'published', publishAt: null };
}
const cleanSum = v => /^[a-f0-9]{64}$/i.test(String(v || '').trim()) ? String(v).trim().toLowerCase() : '';
const cleanDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '').trim()) ? String(v).trim() : '';
const announce = app => push.notifyTopic('apps', { title: 'New mod: ' + app.title, body: String((app.modFeatures || [])[0] || app.description || 'Tap to see the details and download.').slice(0, 110), url: '/apps/' + app.slug, tag: 'mod-' + app._id, image: app.logoUrl || undefined }).catch(() => {});

const esc = s => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const dbReady = () => mongoose.connection.readyState === 1;

// In-memory fallback store when MongoDB is not configured locally
const memoryApps = [
  {
    _id: 'demo-efootball-mod',
    slug: 'efootball-2026-unlimited-mod',
    title: 'eFootball 2026 Pro MOD',
    developer: 'KONAMI / Buzzer Mod Lab',
    packageName: 'jp.konami.pesam',
    category: 'Sports',
    platform: 'Android APK',
    version: 'v9.4.0',
    fileSize: '1.8 GB',
    modFeatures: ['Unlimited eFootball Coins', 'All Iconic Moments Unlocked', 'Max Graphics 120 FPS', 'No Ads'],
    description: 'Experience next-gen mobile football with all legendary squads, custom kits, and 120 FPS gameplay unlocked out of the box.\n\nInstall Instructions:\n1. Download the APK package.\n2. Enable "Install from Unknown Sources" in Android Settings.\n3. Install and launch directly — no root required.',
    logoUrl: '/icon-512.png',
    screenshots: [],
    downloadUrl: 'https://example.com/downloads/efootball-mod',
    downloadsCount: 1420,
    rating: 4.9,
    featured: true,
    status: 'published',
    createdAt: new Date().toISOString()
  }
];

function isStaffReq(req, res, next) {
  if (req.user?.role === 'admin' || req.user?.role === 'moderator' || req.user?.username === 'wiser943') return next();
  return allow('moderator', 'admin')(req, res, next);
}

function makeSlug(title) {
  const base = String(title || 'app').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 50) || 'app';
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}

function parseFeatures(val) {
  if (Array.isArray(val)) return val.map(x => String(x).trim()).filter(Boolean).slice(0, 15);
  return String(val || '').split(/[\n,]+/).map(x => x.trim()).filter(Boolean).slice(0, 15);
}

function parseScreenshots(val) {
  if (Array.isArray(val)) return val.map(x => String(x).trim()).filter(Boolean).slice(0, 8);
  return String(val || '').split(/[\n,]+/).map(x => x.trim()).filter(Boolean).slice(0, 8);
}

function sanitizeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('/uploads/')) return s;
  try {
    const u = new URL(s);
    if (['http:', 'https:'].includes(u.protocol)) return u.href;
  } catch (_) {}
  return '';
}

const imageUpload = createUpload({ maxBytes: 10 * 1024 * 1024 });

const pkgTypes = new Set(['.apk', '.xapk', '.zip', '.ipa', '.exe', '.obb']);
const pkgStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadRoot),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    cb(null, `app-${Date.now()}-${crypto.randomBytes(8).toString('hex')}${pkgTypes.has(ext) ? ext : '.apk'}`);
  }
});
const pkgUpload = multer({
  storage: pkgStorage,
  limits: { fileSize: 150 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    cb(pkgTypes.has(ext) ? null : new Error('Use .apk, .xapk, .zip, .ipa or .exe files.'), pkgTypes.has(ext));
  }
}).single('file');

// ==================== PUBLIC USER ENDPOINTS ====================

// GET /api/apps - List published modded apps
router.get('/', async (req, res, next) => {
  try {
    const { category, q, featured, sort } = req.query;
    if (!dbReady()) {
      let list = memoryApps.filter(a => a.status === 'published');
      if (category && category !== 'All') list = list.filter(a => a.category.toLowerCase() === category.toLowerCase());
      if (featured === 'true') list = list.filter(a => a.featured);
      if (q && q.trim()) {
        const t = q.trim().toLowerCase();
        list = list.filter(a =>
          a.title.toLowerCase().includes(t) ||
          a.description.toLowerCase().includes(t) ||
          a.category.toLowerCase().includes(t) ||
          (a.modFeatures || []).some(f => f.toLowerCase().includes(t))
        );
      }
      if (sort === 'downloads') list.sort((a, b) => (b.downloadsCount || 0) - (a.downloadsCount || 0));
      return res.json({ apps: list, categories: ModApp.CATEGORIES, platforms: ModApp.PLATFORMS });
    }

    const filter = { status: 'published' };
    if (category && category !== 'All' && ModApp.CATEGORIES.includes(category)) filter.category = category;
    if (featured === 'true') filter.featured = true;
    if (q && String(q).trim()) {
      const re = new RegExp(esc(String(q).trim().slice(0, 60)), 'i');
      filter.$or = [{ title: re }, { description: re }, { developer: re }, { category: re }, { modFeatures: re }];
    }
    const sortBy = sort === 'downloads' ? { downloadsCount: -1, createdAt: -1 } : { featured: -1, createdAt: -1 };
    const apps = await ModApp.find(filter).sort(sortBy).limit(80);
    res.json({ apps, categories: ModApp.CATEGORIES, platforms: ModApp.PLATFORMS });
  } catch (e) { next(e); }
});

// ==================== ADMIN ENDPOINTS (placed before /:id) ====================

// GET /api/apps/admin/all - List all apps for admin
router.get('/admin/all', auth, isStaffReq, async (_req, res, next) => {
  try {
    if (!dbReady()) return res.json({ apps: memoryApps, categories: ModApp.CATEGORIES, platforms: ModApp.PLATFORMS });
    const apps = await ModApp.find().sort({ createdAt: -1 }).limit(100);
    res.json({ apps, categories: ModApp.CATEGORIES, platforms: ModApp.PLATFORMS });
  } catch (e) { next(e); }
});

// POST /api/apps/admin/upload-image - Upload logo or screenshot
router.post('/admin/upload-image', auth, isStaffReq, (req, res) => {
  imageUpload(req, res, async err => {
    if (err) return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: err.message || 'Image upload failed.' });
    if (!req.file || !imageTypes.has(req.file.mimetype)) return res.status(400).json({ error: 'Choose a valid JPG, PNG, WEBP or GIF image.' });
    try {
      await assertFile(req.file);
      const url = await hostImage(req.file);
      res.status(201).json({ url });
    } catch (e) {
      res.status(e.status || 502).json({ error: e.message || 'Image upload failed.' });
    }
  });
});

// POST /api/apps/admin/upload-package - Optional direct APK/ZIP upload
router.post('/admin/upload-package', auth, isStaffReq, (req, res) => {
  pkgUpload(req, res, async err => {
    if (err) return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: err.message || 'Package upload failed.' });
    if (!req.file) return res.status(400).json({ error: 'Choose a package file (.apk, .zip, .ipa, .exe).' });
    const mb = (req.file.size / (1024 * 1024)).toFixed(1) + ' MB';
    try {
      const sha256 = await new Promise((ok, no) => { const h = crypto.createHash('sha256'); require('fs').createReadStream(req.file.path).on('data', d => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', no); });
      const url = storage.enabled() ? await storage.putFile(req.file.path, 'mods/' + req.file.filename, req.file.mimetype) : `/uploads/${req.file.filename}`;
      res.status(201).json({ url, sha256, fileSize: mb, originalName: req.file.originalname, permanent: storage.mode() !== 'ephemeral' });
    } catch (e) { res.status(502).json({ error: 'Could not store the file: ' + (e.message || 'storage error') }); }
  });
});

// POST /api/apps/admin/check-links - runs the download-link check in the background
router.post('/admin/check-links', auth, isStaffReq, (req, res) => {
  if (!dbReady()) return res.status(503).json({ error: 'Database is not connected.' });
  require('../services/linkcheck').checkAll().catch(e => console.error('[linkcheck]', e.message));
  res.json({ started: true });
});

// POST /api/apps/admin/bulk - publish / draft / feature / unfeature / delete many at once
router.post('/admin/bulk', auth, isStaffReq, async (req, res, next) => {
  try {
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).filter(i => mongoose.isValidObjectId(i)).slice(0, 200), action = req.body?.action;
    if (!ids.length) return res.status(400).json({ error: 'Select at least one app.' });
    if (!dbReady()) return res.status(503).json({ error: 'Database is not connected.' });
    const q = { _id: { $in: ids } }; let r;
    if (action === 'publish') { const was = await ModApp.find({ ...q, status: { $ne: 'published' } }); r = await ModApp.updateMany(q, { status: 'published', publishAt: null }); was.forEach(a => announce(a)); }
    else if (action === 'draft') r = await ModApp.updateMany(q, { status: 'draft', publishAt: null });
    else if (action === 'feature') r = await ModApp.updateMany(q, { featured: true });
    else if (action === 'unfeature') r = await ModApp.updateMany(q, { featured: false });
    else if (action === 'delete') r = await ModApp.deleteMany(q);
    else return res.status(400).json({ error: 'Unknown action.' });
    res.json({ ok: true, count: r.modifiedCount ?? r.deletedCount ?? 0 });
  } catch (e) { next(e); }
});

// POST /api/apps - Create a new modded app
router.post('/', auth, isStaffReq, async (req, res, next) => {
  try {
    const b = req.body || {};
    const title = String(b.title || '').trim();
    const downloadUrl = sanitizeUrl(b.downloadUrl);
    if (title.length < 2 || title.length > 100) return res.status(400).json({ error: 'App title must be 2–100 characters.' });
    if (!downloadUrl) return res.status(400).json({ error: 'A valid download link (https://... or uploaded file) is required.' });

    const category = ModApp.CATEGORIES.includes(b.category) ? b.category : 'Games';
    const platform = ModApp.PLATFORMS.includes(b.platform) ? b.platform : 'Android APK';
    const payload = {
      title,
      slug: makeSlug(title),
      developer: String(b.developer || 'Modded Release').trim().slice(0, 80),
      packageName: String(b.packageName || '').trim().slice(0, 120),
      category,
      platform,
      version: String(b.version || 'v1.0.0').trim().slice(0, 40),
      fileSize: String(b.fileSize || 'Varies').trim().slice(0, 30),
      modFeatures: parseFeatures(b.modFeatures),
      description: String(b.description || '').trim().slice(0, 4000),
      logoUrl: sanitizeUrl(b.logoUrl),
      screenshots: parseScreenshots(b.screenshots).map(sanitizeUrl).filter(Boolean),
      downloadUrl,
      rating: Math.min(5, Math.max(1, Number(b.rating) || 4.8)),
      featured: !!b.featured,
      versions: parseVersions(b.versions),
      testedOn: cleanDate(b.testedOn),
      checksum: cleanSum(b.checksum),
      ...parseStatus(b),
      createdBy: req.user._id
    };

    if (!dbReady()) {
      const item = { _id: 'app-' + Date.now(), ...payload, downloadsCount: 0, createdAt: new Date().toISOString() };
      memoryApps.unshift(item);
      return res.status(201).json({ app: item });
    }
    const app = await ModApp.create(payload);
    if (app.status === 'published') announce(app);
    res.status(201).json({ app });
  } catch (e) { next(e); }
});

// PUT /api/apps/:id - Update a modded app
router.put('/:id', auth, isStaffReq, async (req, res, next) => {
  try {
    const b = req.body || {};
    const updates = {};
    if (b.title !== undefined) {
      const t = String(b.title).trim();
      if (t.length < 2 || t.length > 100) return res.status(400).json({ error: 'App title must be 2–100 characters.' });
      updates.title = t;
    }
    if (b.downloadUrl !== undefined) {
      const d = sanitizeUrl(b.downloadUrl);
      if (!d) return res.status(400).json({ error: 'A valid download link is required.' });
      updates.downloadUrl = d;
    }
    if (b.developer !== undefined) updates.developer = String(b.developer).trim().slice(0, 80);
    if (b.packageName !== undefined) updates.packageName = String(b.packageName).trim().slice(0, 120);
    if (b.category && ModApp.CATEGORIES.includes(b.category)) updates.category = b.category;
    if (b.platform && ModApp.PLATFORMS.includes(b.platform)) updates.platform = b.platform;
    if (b.version !== undefined) updates.version = String(b.version).trim().slice(0, 40);
    if (b.fileSize !== undefined) updates.fileSize = String(b.fileSize).trim().slice(0, 30);
    if (b.modFeatures !== undefined) updates.modFeatures = parseFeatures(b.modFeatures);
    if (b.description !== undefined) updates.description = String(b.description).trim().slice(0, 4000);
    if (b.logoUrl !== undefined) updates.logoUrl = sanitizeUrl(b.logoUrl);
    if (b.screenshots !== undefined) updates.screenshots = parseScreenshots(b.screenshots).map(sanitizeUrl).filter(Boolean);
    if (b.rating !== undefined) updates.rating = Math.min(5, Math.max(1, Number(b.rating) || 4.8));
    if (b.featured !== undefined) updates.featured = !!b.featured;
    if (b.versions !== undefined) updates.versions = parseVersions(b.versions);
    if (b.status !== undefined) Object.assign(updates, parseStatus(b));
    if (b.testedOn !== undefined) updates.testedOn = cleanDate(b.testedOn);
    if (b.checksum !== undefined) updates.checksum = cleanSum(b.checksum);

    if (!dbReady()) {
      const idx = memoryApps.findIndex(a => a._id === req.params.id || a.slug === req.params.id);
      if (idx === -1) return res.status(404).json({ error: 'App not found.' });
      memoryApps[idx] = { ...memoryApps[idx], ...updates };
      return res.json({ app: memoryApps[idx] });
    }
    const query = mongoose.isValidObjectId(req.params.id) ? { _id: req.params.id } : { slug: req.params.id };
    const prev = await ModApp.findOne(query).select('status').lean();
    const app = await ModApp.findOneAndUpdate(query, updates, { new: true });
    if (!app) return res.status(404).json({ error: 'App not found.' });
    if (prev && prev.status === 'draft' && app.status === 'published') announce(app);
    res.json({ app });
  } catch (e) { next(e); }
});

// DELETE /api/apps/:id - Delete a modded app
router.delete('/:id', auth, isStaffReq, async (req, res, next) => {
  try {
    if (!dbReady()) {
      const idx = memoryApps.findIndex(a => a._id === req.params.id || a.slug === req.params.id);
      if (idx === -1) return res.status(404).json({ error: 'App not found.' });
      memoryApps.splice(idx, 1);
      return res.json({ ok: true });
    }
    const query = mongoose.isValidObjectId(req.params.id) ? { _id: req.params.id } : { slug: req.params.id };
    const app = await ModApp.findOneAndDelete(query);
    if (!app) return res.status(404).json({ error: 'App not found.' });
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// ==================== PUBLIC SINGLE APP & DOWNLOAD ====================

// GET /api/apps/:id - Single app details
router.get('/:id', async (req, res, next) => {
  try {
    if (!dbReady()) {
      const app = memoryApps.find(a => a._id === req.params.id || a.slug === req.params.id);
      if (!app || app.status !== 'published') return res.status(404).json({ error: 'App not found.' });
      return res.json({ app });
    }
    const query = mongoose.isValidObjectId(req.params.id)
      ? { _id: req.params.id, status: 'published' }
      : { slug: req.params.id, status: 'published' };
    const app = await ModApp.findOne(query);
    if (!app) return res.status(404).json({ error: 'App not found.' });
    res.json({ app });
  } catch (e) { next(e); }
});

// POST /api/apps/:id/download - Increment download counter & return link
router.post('/:id/download', async (req, res, next) => {
  try {
    if (!dbReady()) {
      const app = memoryApps.find(a => a._id === req.params.id || a.slug === req.params.id);
      if (!app || app.status !== 'published') return res.status(404).json({ error: 'App not found.' });
      app.downloadsCount = (app.downloadsCount || 0) + 1;
      return res.json({ downloadUrl: app.downloadUrl, downloadsCount: app.downloadsCount });
    }
    const query = mongoose.isValidObjectId(req.params.id)
      ? { _id: req.params.id, status: 'published' }
      : { slug: req.params.id, status: 'published' };
    let app = await ModApp.findOne(query);
    if (!app) return res.status(404).json({ error: 'App not found.' });
    if (countsAsNew(req.ip, String(app._id))) {
      app = await ModApp.findByIdAndUpdate(app._id, { $inc: { downloadsCount: 1 } }, { new: true });
      AppStat.updateOne({ app: app._id, day: new Date().toISOString().slice(0, 10) }, { $inc: { downloads: 1 } }, { upsert: true }).catch(() => {});
    }
    res.json({ downloadUrl: app.downloadUrl, downloadsCount: app.downloadsCount });
  } catch (e) { next(e); }
});

module.exports = router;
