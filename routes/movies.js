const router = require('express').Router();
const mongoose = require('mongoose');
const crypto = require('crypto');
const auth = require('../middleware/auth');
const optionalAuth = require('../middleware/optionalAuth');
const rateLimit = require('../middleware/rateLimit');
const Movie = require('../models/Movie');
const { scan, autoReport } = require('../services/moderation.service');
const archive = require('../services/archiveMovies');

const dbReady = () => mongoose.connection.readyState === 1;
const escRe = s => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isSafeUrl = u => typeof u === 'string' && (/^https?:\/\/\S{4,1490}$/i.test(u.trim()) || /^\/uploads\/[\w.-]+$/i.test(u.trim()));

// Dedupe view counts per viewer per title every 30 minutes (bounded map to prevent memory growth)
const viewCache = new Map();
function countView(key) {
  const now = Date.now(), prev = viewCache.get(key);
  if (prev && now - prev < 18e5) return false;
  viewCache.set(key, now);
  if (viewCache.size > 5000) {
    for (const [k, t] of viewCache) if (now - t > 18e5) viewCache.delete(k);
  }
  return true;
}

// 10-minute cache for /home so repeated home loads do zero upstream API calls
let homeCache = { at: 0, payload: null };
const bustHome = () => { homeCache = { at: 0, payload: null }; };

const DEMO_MOVIES = [
  {
    _id: 'demo-tears-of-steel',
    slug: 'tears-of-steel-2012',
    subjectType: 'movie',
    title: 'Tears of Steel',
    description: 'In a futuristic Amsterdam, a group of warriors and scientists gather at the Oude Kerk to stage a crucial event from the past in a desperate attempt to rescue the world from destructive robots.',
    releaseDate: '2012-09-26',
    year: 2012,
    durationSec: 734,
    country: 'Netherlands',
    genres: ['Sci-Fi', 'Action', 'Fantasy'],
    rating: 7.4,
    coverUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/TearsOfSteel.jpg',
    bannerUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/images/TearsOfSteel.jpg',
    badge: 'HD · Free',
    featured: true,
    views: 18420,
    likesCount: 940,
    isDemo: true,
    streams: [
      { quality: '720P', format: 'MP4', url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4', sizeBytes: 185000000, codec: 'h264', vipLocked: false }
    ],
    subtitles: [],
    cast: []
  }
];

function presentCard(m, meId) {
  const o = m.toObject ? m.toObject() : { ...m };
  const likesArr = Array.isArray(o.likes) ? o.likes : [];
  return {
    _id: String(o._id),
    slug: o.slug,
    subjectType: o.subjectType || 'movie',
    title: o.title,
    description: o.description || '',
    releaseDate: o.releaseDate || '',
    year: o.year || '',
    durationSec: o.durationSec || 0,
    country: o.country || '',
    genres: o.genres || [],
    rating: o.rating ?? 8.0,
    coverUrl: o.coverUrl || '',
    bannerUrl: o.bannerUrl || o.coverUrl || '',
    trailerUrl: o.trailerUrl || '',
    badge: o.badge || '',
    featured: !!o.featured,
    views: o.views || 0,
    likesCount: o.likesCount != null ? o.likesCount : likesArr.length,
    liked: !!meId && likesArr.some(id => String(id) === String(meId)),
    isDemo: !!o.isDemo,
    source: o.source || 'local',
    hasEpisodes: Array.isArray(o.episodes) && o.episodes.length > 0,
    qualities: o.qualities || [...new Set((o.streams || []).map(s => s.quality).filter(Boolean))]
  };
}

function presentFull(m, meId) {
  const o = m.toObject ? m.toObject() : { ...m };
  return {
    ...presentCard(o, meId),
    streams: o.streams || [],
    subtitles: o.subtitles || [],
    episodes: o.episodes || [],
    cast: o.cast || []
  };
}

async function getDbMovies() {
  if (!dbReady()) return [];
  return Movie.find({ status: 'published' }).sort({ featured: -1, views: -1, _id: -1 }).limit(120).lean();
}

async function findOneMovie(idOrSlug) {
  const key = String(idOrSlug || '').trim();
  if (!key) return null;
  if (archive.isArchiveId(key)) {
    return archive.getArchiveDetail(key);
  }
  if (dbReady()) {
    const q = mongoose.isValidObjectId(key) ? { _id: key, status: 'published' } : { slug: key.toLowerCase(), status: 'published' };
    const doc = await Movie.findOne(q);
    if (doc) return doc;
  }
  return DEMO_MOVIES.find(m => m._id === key || m.slug === key.toLowerCase()) || null;
}

function slugify(title) {
  const base = String(title || 'movie').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'movie';
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}

// GET /api/movies/ia-subtitle — strict allowlisted SRT->VTT converter for archive.org captions (zero SSRF)
router.get('/ia-subtitle', async (req, res, next) => {
  try {
    const vtt = await archive.fetchArchiveVttSubtitle(String(req.query.id || ''), String(req.query.file || ''));
    res.set({
      'Content-Type': 'text/vtt; charset=utf-8',
      'Cache-Control': 'public, max-age=86400'
    });
    res.send(vtt);
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message });
    next(e);
  }
});

// GET /api/movies/home — MovieBoxHD-style sectioned home combining own DB catalog + Internet Archive public-domain library
router.get('/home', async (_req, res, next) => {
  try {
    if (homeCache.payload && Date.now() - homeCache.at < 10 * 60e3) {
      return res.json(homeCache.payload);
    }

    const dbItems = (await getDbMovies()).map(m => presentCard(m));
    const [popularIa, scifiIa, animIa, comedyIa, sportsIa] = await Promise.all([
      archive.searchArchive({ genre: 'All', rows: 16 }).catch(() => []),
      archive.searchArchive({ genre: 'Sci-Fi', rows: 14 }).catch(() => []),
      archive.searchArchive({ genre: 'Animation', rows: 14 }).catch(() => []),
      archive.searchArchive({ genre: 'Comedy', rows: 14 }).catch(() => []),
      archive.searchArchive({ genre: 'Sports', rows: 12 }).catch(() => [])
    ]);

    const combined = [...dbItems, ...popularIa];
    const banners = (dbItems.filter(m => m.featured).length ? dbItems.filter(m => m.featured) : combined).slice(0, 6);
    const sections = [];

    if (dbItems.length) {
      sections.push({ id: 'featured-local', title: 'Featured on Buzzer', genre: 'All', items: dbItems.slice(0, 20) });
    }
    if (popularIa.length) {
      sections.push({ id: 'popular-classics', title: 'Popular Public-Domain Films', genre: 'All', items: popularIa });
    }
    if (scifiIa.length) {
      sections.push({ id: 'genre-scifi', title: 'Sci-Fi & Thrillers', genre: 'Sci-Fi', items: scifiIa });
    }
    if (animIa.length) {
      sections.push({ id: 'genre-animation', title: 'Animation', genre: 'Animation', items: animIa });
    }
    if (comedyIa.length) {
      sections.push({ id: 'genre-comedy', title: 'Comedy', genre: 'Comedy', items: comedyIa });
    }
    if (sportsIa.length) {
      sections.push({ id: 'genre-sports', title: 'Sports & Documentaries', genre: 'Sports', items: sportsIa });
    }

    const usingDemo = !dbItems.length && !popularIa.length;
    if (usingDemo) {
      sections.push({ id: 'demo-fallback', title: 'Open-License Showcase', genre: 'All', items: DEMO_MOVIES.map(m => presentCard(m)) });
    }

    const payload = {
      banners: banners.length ? banners : DEMO_MOVIES.map(m => presentCard(m)),
      sections,
      genres: Movie.GENRES,
      total: combined.length || DEMO_MOVIES.length,
      usingDemo,
      catalogSource: popularIa.length ? 'archive.org' : 'local'
    };

    homeCache = { at: Date.now(), payload };
    res.json(payload);
  } catch (e) { next(e); }
});

// GET /api/movies — search & filter across own DB + Internet Archive
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const qText = String(req.query.q || '').trim();
    const genre = String(req.query.genre || 'All').trim();
    const type = String(req.query.type || '').trim();
    const sort = String(req.query.sort || 'popular');
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 24, 1), 60);

    const dbItems = (await getDbMovies()).map(m => presentCard(m, req.user?._id));
    let localMatches = dbItems;
    if (qText) {
      const rx = new RegExp(escRe(qText), 'i');
      localMatches = localMatches.filter(m => rx.test(m.title) || rx.test(m.description) || (m.genres || []).some(g => rx.test(g)));
    }
    if (genre && genre.toLowerCase() !== 'all') {
      const gl = genre.toLowerCase();
      localMatches = localMatches.filter(m => (m.genres || []).some(g => g.toLowerCase() === gl));
    }
    if (type === 'movie' || type === 'series') {
      localMatches = localMatches.filter(m => (m.subjectType || 'movie') === type);
    }

    let iaMatches = [];
    if (type !== 'series') {
      iaMatches = await archive.searchArchive({ q: qText, genre, sort, rows: limit, page }).catch(() => []);
    }

    const merged = [...localMatches, ...iaMatches];
    const finalList = merged.length ? merged : (!qText && !type && genre === 'All' ? DEMO_MOVIES.map(m => presentCard(m, req.user?._id)) : []);

    res.json({
      movies: finalList.slice(0, limit),
      total: finalList.length,
      usingDemo: !dbItems.length && !iaMatches.length,
      catalogSource: iaMatches.length ? 'archive.org' : 'local'
    });
  } catch (e) { next(e); }
});

// GET /api/movies/:idOrSlug — detail + recommendations
router.get('/:idOrSlug', optionalAuth, async (req, res, next) => {
  try {
    const m = await findOneMovie(req.params.idOrSlug);
    if (!m) return res.status(404).json({ error: 'Movie not found.' });

    const primaryGenre = (m.genres && m.genres[0]) || 'All';
    const [dbItems, iaRecs] = await Promise.all([
      getDbMovies(),
      archive.searchArchive({ genre: Movie.GENRES.includes(primaryGenre) ? primaryGenre : 'All', rows: 10 }).catch(() => [])
    ]);
    const pool = [...dbItems.map(x => presentCard(x, req.user?._id)), ...iaRecs];
    const related = pool.filter(x => String(x._id) !== String(m._id)).slice(0, 8);

    res.json({ movie: presentFull(m, req.user?._id), moreLikeThis: related });
  } catch (e) { next(e); }
});

// GET /api/movies/:idOrSlug/play — lightweight metadata-only stream descriptor
router.get('/:idOrSlug/play', optionalAuth, async (req, res, next) => {
  try {
    const m = await findOneMovie(req.params.idOrSlug);
    if (!m) return res.status(404).json({ error: 'Movie not found.' });
    const se = parseInt(req.query.se, 10) || 1;
    const ep = parseInt(req.query.ep, 10) || 1;

    let streams = m.streams || [];
    let captions = m.subtitles || [];
    let episodeTitle = '';
    let durationSec = m.durationSec || 0;

    if (m.subjectType === 'series' && Array.isArray(m.episodes) && m.episodes.length) {
      const match = m.episodes.find(e => e.season === se && e.episode === ep) || m.episodes[0];
      if (match) {
        if (Array.isArray(match.streams) && match.streams.length) streams = match.streams;
        if (Array.isArray(match.subtitles) && match.subtitles.length) captions = match.subtitles;
        episodeTitle = match.title || `S${match.season} E${match.episode}`;
        if (match.durationSec) durationSec = match.durationSec;
      }
    }

    const canAccessVip = !!(req.user && (req.user.isPremium || req.user.isVerified || req.user.role === 'admin'));
    const safeStreams = streams.map(s => {
      const o = s.toObject ? s.toObject() : { ...s };
      const locked = !!o.vipLocked && !canAccessVip;
      return {
        quality: o.quality || '720P',
        format: o.format || 'MP4',
        codec: o.codec || 'h264',
        sizeBytes: o.sizeBytes || 0,
        vipLocked: locked,
        url: locked ? '' : o.url,
        downloadUrl: locked ? '' : (o.downloadUrl || o.url)
      };
    });

    res.json({
      subjectId: String(m._id),
      slug: m.slug,
      title: m.title,
      episodeTitle,
      season: se,
      episode: ep,
      durationSec,
      streams: safeStreams,
      captions,
      playConfig: {
        directCdn: true,
        maxResolution: canAccessVip ? 1080 : 720
      }
    });
  } catch (e) { next(e); }
});

// POST /api/movies/:idOrSlug/view — deduped view counter
router.post('/:idOrSlug/view', optionalAuth, async (req, res, next) => {
  try {
    if (archive.isArchiveId(req.params.idOrSlug)) return res.json({ ok: true });
    const m = await findOneMovie(req.params.idOrSlug);
    if (!m) return res.status(404).json({ error: 'Movie not found.' });
    const who = req.user ? `u:${req.user._id}` : `ip:${req.ip}`;
    if (!m.isDemo && dbReady() && countView(`${who}:${m._id}`)) {
      await Movie.updateOne({ _id: m._id }, { $inc: { views: 1 } });
      bustHome();
    }
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// POST /api/movies/:idOrSlug/like — authenticated like toggle (local DB movies)
router.post('/:idOrSlug/like', auth, async (req, res, next) => {
  try {
    if (!dbReady()) return res.status(503).json({ error: 'Connect MongoDB to save likes.' });
    if (archive.isArchiveId(req.params.idOrSlug)) return res.status(400).json({ error: 'Likes are supported on Buzzer-hosted titles.' });
    const m = await findOneMovie(req.params.idOrSlug);
    if (!m || m.isDemo) return res.status(404).json({ error: 'Movie not found in database.' });
    const liked = m.likes.some(i => i.equals(req.user._id));
    liked ? m.likes.pull(req.user._id) : m.likes.addToSet(req.user._id);
    await m.save();
    res.json({ liked: !liked, likesCount: m.likes.length });
  } catch (e) { next(e); }
});

// POST /api/movies — publish a movie/series with direct CDN or uploaded URLs
router.post('/', auth, rateLimit({ windowMs: 3600e3, max: 20, by: 'user', message: 'Movie upload limit reached. Try again later.' }), async (req, res, next) => {
  try {
    if (!dbReady()) return res.status(503).json({ error: 'MongoDB is not connected.' });
    const b = req.body || {};
    const title = String(b.title || '').trim();
    const description = String(b.description || '').trim();
    if (title.length < 1 || title.length > 140) return res.status(400).json({ error: 'Title must be 1–140 characters.' });
    if (b.rightsConfirmed !== true) return res.status(400).json({ error: 'Confirm that you own the rights or have permission to host/stream this video.' });

    const streamsInput = Array.isArray(b.streams) && b.streams.length
      ? b.streams
      : (b.videoUrl ? [{ quality: b.quality || '720P', format: b.format || 'MP4', url: b.videoUrl, downloadUrl: b.downloadUrl || b.videoUrl, sizeBytes: Number(b.sizeBytes) || 0, codec: b.codec || 'h264', vipLocked: !!b.vipLocked }] : []);

    const episodesInput = Array.isArray(b.episodes) ? b.episodes.slice(0, 200).map((ep, idx) => ({
      season: Math.max(1, parseInt(ep.season, 10) || 1),
      episode: Math.max(1, parseInt(ep.episode, 10) || (idx + 1)),
      title: String(ep.title || '').trim().slice(0, 140),
      durationSec: Math.max(0, Number(ep.durationSec) || 0),
      streams: (Array.isArray(ep.streams) ? ep.streams : []).filter(s => isSafeUrl(s?.url)).map(s => ({
        quality: String(s.quality || '720P').slice(0, 20),
        format: ['MP4', 'HLS', 'DASH'].includes(s.format) ? s.format : 'MP4',
        url: s.url.trim(),
        downloadUrl: isSafeUrl(s.downloadUrl) ? s.downloadUrl.trim() : s.url.trim(),
        sizeBytes: Math.max(0, Number(s.sizeBytes) || 0),
        codec: String(s.codec || 'h264').slice(0, 20),
        vipLocked: !!s.vipLocked
      })),
      subtitles: (Array.isArray(ep.subtitles) ? ep.subtitles : []).filter(s => isSafeUrl(s?.url)).map(s => ({
        lan: String(s.lan || 'en').slice(0, 16),
        lanName: String(s.lanName || 'English').slice(0, 40),
        url: s.url.trim(),
        format: s.format === 'vtt' ? 'vtt' : 'srt'
      }))
    })).filter(ep => ep.streams.length) : [];

    const validStreams = streamsInput.filter(s => isSafeUrl(s?.url)).map(s => ({
      quality: String(s.quality || '720P').slice(0, 20),
      format: ['MP4', 'HLS', 'DASH'].includes(s.format) ? s.format : 'MP4',
      url: s.url.trim(),
      downloadUrl: isSafeUrl(s.downloadUrl) ? s.downloadUrl.trim() : s.url.trim(),
      sizeBytes: Math.max(0, Number(s.sizeBytes) || 0),
      codec: String(s.codec || 'h264').slice(0, 20),
      vipLocked: !!s.vipLocked
    }));

    if (!validStreams.length && !episodesInput.length) {
      return res.status(400).json({ error: 'Provide at least one valid video stream URL (https://... or /uploads/...).' });
    }

    const validSubs = (Array.isArray(b.subtitles) ? b.subtitles : []).filter(s => isSafeUrl(s?.url)).slice(0, 20).map(s => ({
      lan: String(s.lan || 'en').slice(0, 16),
      lanName: String(s.lanName || 'English').slice(0, 40),
      url: s.url.trim(),
      format: s.format === 'vtt' ? 'vtt' : 'srt'
    }));

    const genres = Array.isArray(b.genres)
      ? b.genres.map(g => String(g).trim()).filter(Boolean).slice(0, 6)
      : String(b.genres || 'Action').split(',').map(g => g.trim()).filter(Boolean).slice(0, 6);

    const mod = scan(title, description, genres.join(' '));
    if (mod.reject) return res.status(400).json({ error: 'Title or description contains disallowed words.' });

    const movie = await Movie.create({
      owner: req.user._id,
      title,
      slug: slugify(title),
      subjectType: b.subjectType === 'series' ? 'series' : 'movie',
      description: description.slice(0, 4000),
      releaseDate: String(b.releaseDate || '').trim().slice(0, 20),
      year: Math.min(Math.max(parseInt(b.year, 10) || new Date().getFullYear(), 1900), 2100),
      durationSec: Math.max(0, Number(b.durationSec) || 0),
      country: String(b.country || '').trim().slice(0, 60),
      genres: genres.length ? genres : ['Action'],
      rating: Math.min(Math.max(Number(b.rating) || 8.0, 0), 10),
      coverUrl: isSafeUrl(b.coverUrl) ? b.coverUrl.trim() : '',
      bannerUrl: isSafeUrl(b.bannerUrl) ? b.bannerUrl.trim() : (isSafeUrl(b.coverUrl) ? b.coverUrl.trim() : ''),
      trailerUrl: isSafeUrl(b.trailerUrl) ? b.trailerUrl.trim() : '',
      badge: String(b.badge || '').trim().slice(0, 30),
      featured: req.user.role === 'admin' ? !!b.featured : false,
      streams: validStreams,
      subtitles: validSubs,
      episodes: episodesInput,
      cast: Array.isArray(b.cast) ? b.cast.slice(0, 20).filter(c => c?.name).map(c => ({
        name: String(c.name).trim().slice(0, 80),
        role: String(c.role || '').trim().slice(0, 80),
        avatarUrl: isSafeUrl(c.avatarUrl) ? c.avatarUrl.trim() : ''
      })) : [],
      rightsConfirmed: true,
      status: 'published'
    });

    await autoReport({ targetType: 'movie', targetUser: req.user._id, flags: mod.flags }).catch(() => {});
    bustHome();
    res.status(201).json({ movie: presentFull(movie, req.user._id) });
  } catch (e) { next(e); }
});

// DELETE /api/movies/:idOrSlug — owner or admin soft-delete
router.delete('/:idOrSlug', auth, async (req, res, next) => {
  try {
    if (!dbReady()) return res.status(503).json({ error: 'MongoDB is not connected.' });
    const m = await findOneMovie(req.params.idOrSlug);
    if (!m || m.isDemo || archive.isArchiveId(m._id)) return res.status(404).json({ error: 'Movie not found in database.' });
    if (String(m.owner) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only remove your own movies.' });
    }
    m.status = 'removed';
    await m.save();
    bustHome();
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
