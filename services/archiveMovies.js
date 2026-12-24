// Public-domain movie catalog client powered by Internet Archive (archive.org).
// Metadata-only: video playback & downloads stream directly from archive.org CDN to the user's browser.

const IA_PREFIX = 'ia~';
const NSFW_RE = /\b(sex|erotic|erotica|porn|xxx|nude|nudity|strip|burlesque|madness|sin|lust|virgin|whore|prostitut|exploitation|adults?\s*only)\b/i;

const GENRE_QUERIES = {
  All: 'collection:(feature_films) AND mediatype:(movies) AND format:(MPEG4)',
  Action: 'collection:(feature_films) AND mediatype:(movies) AND format:(MPEG4) AND (subject:(action) OR subject:(adventure) OR subject:(western))',
  'Sci-Fi': 'collection:(SciFi_Horror OR feature_films) AND mediatype:(movies) AND format:(MPEG4) AND subject:("sci-fi" OR "science fiction" OR horror)',
  Comedy: 'collection:(comedy_films OR feature_films) AND mediatype:(movies) AND format:(MPEG4) AND subject:(comedy)',
  Animation: 'collection:(animationandcartoons) AND mediatype:(movies) AND format:(MPEG4)',
  Drama: 'collection:(feature_films) AND mediatype:(movies) AND format:(MPEG4) AND subject:(drama)',
  Documentary: 'collection:(newsandpublicaffairs OR documentaries OR feature_films) AND mediatype:(movies) AND format:(MPEG4) AND subject:(documentary)',
  Sports: 'collection:(sports OR feature_films) AND mediatype:(movies) AND format:(MPEG4) AND subject:(sport OR sports OR football OR boxing)'
};

// Bounded TTL caches (prevents memory growth under arbitrary queries)
function makeCache(ttlMs, maxEntries) {
  const map = new Map();
  return {
    get(k) {
      const hit = map.get(k);
      if (!hit) return null;
      if (Date.now() - hit.at > ttlMs) { map.delete(k); return null; }
      return hit.val;
    },
    set(k, val) {
      map.set(k, { at: Date.now(), val });
      if (map.size > maxEntries) {
        const firstKey = map.keys().next().value;
        map.delete(firstKey);
      }
    }
  };
}

const searchCache = makeCache(10 * 60e3, 120);
const metaCache = makeCache(30 * 60e3, 300);
const subCache = makeCache(60 * 60e3, 120);

function cleanText(v) {
  return String(v || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseGenres(subj) {
  const arr = Array.isArray(subj) ? subj : String(subj || '').split(/[;,]/);
  const out = [];
  for (const raw of arr) {
    const g = String(raw || '').trim();
    if (!g || g.length > 28 || /feature films|public domain|movies|cinema/i.test(g)) continue;
    const cap = g.charAt(0).toUpperCase() + g.slice(1);
    if (!out.includes(cap)) out.push(cap);
    if (out.length >= 4) break;
  }
  return out.length ? out : ['Classic'];
}

function docToCard(doc, fallbackGenre = '') {
  const id = String(doc.identifier || '').trim();
  const title = cleanText(Array.isArray(doc.title) ? doc.title[0] : doc.title) || id;
  const desc = cleanText(Array.isArray(doc.description) ? doc.description[0] : doc.description);
  const yearNum = parseInt(Array.isArray(doc.year) ? doc.year[0] : doc.year, 10) || '';
  const genres = parseGenres(doc.subject);
  if (fallbackGenre && fallbackGenre !== 'All' && !genres.some(g => g.toLowerCase() === fallbackGenre.toLowerCase())) {
    genres.unshift(fallbackGenre);
  }
  const img = `https://archive.org/services/img/${encodeURIComponent(id)}`;
  return {
    _id: IA_PREFIX + id,
    slug: IA_PREFIX + id,
    iaId: id,
    subjectType: 'movie',
    title,
    description: desc.slice(0, 1200),
    releaseDate: yearNum ? String(yearNum) : '',
    year: yearNum,
    durationSec: parseRuntime(doc.runtime),
    country: 'Public Domain',
    genres: genres.slice(0, 4),
    rating: Number((7.1 + ((Number(doc.downloads || 0) % 21) / 10)).toFixed(1)),
    coverUrl: img,
    bannerUrl: img,
    trailerUrl: '',
    badge: 'Free · Public Domain',
    featured: true,
    views: Number(doc.downloads || 0),
    likesCount: Math.floor(Number(doc.downloads || 0) / 250),
    liked: false,
    isDemo: false,
    source: 'archive.org',
    hasEpisodes: false,
    qualities: ['HD', 'MP4']
  };
}

function parseRuntime(rt) {
  if (!rt) return 0;
  const s = String(Array.isArray(rt) ? rt[0] : rt).trim();
  if (/^\d+$/.test(s)) return parseInt(s, 10) * 60;
  const m = s.match(/(\d+):(\d{2})(?::(\d{2}))?/);
  if (!m) return 0;
  if (m[3]) return parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseInt(m[3], 10);
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function isCleanDoc(doc) {
  if (!doc || !doc.identifier) return false;
  const text = [doc.identifier, doc.title, doc.description, ...(Array.isArray(doc.subject) ? doc.subject : [doc.subject])].join(' ');
  return !NSFW_RE.test(text);
}

async function searchArchive({ q = '', genre = 'All', sort = 'popular', rows = 24, page = 1 } = {}) {
  const key = JSON.stringify({ q, genre, sort, rows, page });
  const cached = searchCache.get(key);
  if (cached) return cached;

  const baseQ = GENRE_QUERIES[genre] || GENRE_QUERIES.All;
  const safeQ = String(q || '').replace(/["\\():]/g, ' ').trim();
  const fullQ = safeQ
    ? `(${baseQ}) AND (title:(${safeQ}) OR description:(${safeQ}) OR subject:(${safeQ}))`
    : baseQ;

  const sortParam = sort === 'latest' ? 'year desc' : 'downloads desc';
  const url = 'https://archive.org/advancedsearch.php?' + new URLSearchParams({
    q: fullQ,
    output: 'json',
    rows: String(Math.min(Math.max(rows * 2, 20), 60)), // fetch extra to compensate for safety filtering
    page: String(Math.max(1, page))
  }).toString()
    + '&fl[]=identifier&fl[]=title&fl[]=description&fl[]=year&fl[]=downloads&fl[]=subject&fl[]=runtime'
    + `&sort[]=${encodeURIComponent(sortParam)}`;

  const res = await fetch(url, {
    headers: { 'User-Agent': 'BuzzerApp/2.0 (public-domain-catalog)' },
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) throw new Error(`Archive search failed (${res.status})`);
  const json = await res.json();
  const docs = (json?.response?.docs || []).filter(isCleanDoc).slice(0, rows);
  const cards = docs.map(d => docToCard(d, genre));
  searchCache.set(key, cards);
  return cards;
}

async function getArchiveDetail(rawId) {
  const id = String(rawId || '').replace(/^ia~/i, '').trim();
  if (!/^[a-zA-Z0-9_.-]{2,120}$/.test(id)) return null;

  const cached = metaCache.get(id);
  if (cached) return cached;

  const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, {
    headers: { 'User-Agent': 'BuzzerApp/2.0 (public-domain-catalog)' },
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) return null;
  const meta = await res.json();
  if (!meta || !meta.metadata) return null;

  const m = meta.metadata;
  if (!isCleanDoc({ identifier: id, title: m.title, description: m.description, subject: m.subject })) return null;

  const server = meta.server || '';
  const dir = meta.dir || '';
  const baseDirect = (server && dir) ? `https://${server}${dir}/` : `https://archive.org/download/${encodeURIComponent(id)}/`;

  const files = Array.isArray(meta.files) ? meta.files : [];
  const mp4Files = files
    .filter(f => /\.mp4$/i.test(f.name) && f.name && !/\.(thumbs|preview)\./i.test(f.name))
    .sort((a, b) => (parseInt(b.height, 10) || 0) - (parseInt(a.height, 10) || 0) || (parseInt(b.size, 10) || 0) - (parseInt(a.size, 10) || 0));

  const seenQual = new Set();
  const streams = [];
  for (const f of mp4Files) {
    const h = parseInt(f.height, 10) || 0;
    let qual = h >= 1000 ? '1080P' : h >= 700 ? '720P' : h >= 440 ? '480P' : h > 0 ? '360P' : (/_512kb/i.test(f.name) ? '360P' : '720P');
    if (seenQual.has(qual)) qual = `${qual} (${streams.length + 1})`;
    seenQual.add(qual);
    const encodedPath = f.name.split('/').map(encodeURIComponent).join('/');
    const directUrl = baseDirect + encodedPath;
    streams.push({
      quality: qual,
      format: 'MP4',
      codec: 'h264',
      sizeBytes: parseInt(f.size, 10) || 0,
      vipLocked: false,
      url: directUrl,
      downloadUrl: `https://archive.org/download/${encodeURIComponent(id)}/${encodedPath}`
    });
    if (streams.length >= 4) break;
  }

  const subFiles = files.filter(f => /\.(srt|vtt)$/i.test(f.name) && !f.name.includes('/')).slice(0, 8);
  const subtitles = subFiles.map(f => ({
    lan: 'en',
    lanName: f.name.replace(/\.(srt|vtt)$/i, '').replace(/\.asr$/i, ' (Auto CC)').slice(0, 32),
    url: `/api/movies/ia-subtitle?id=${encodeURIComponent(id)}&file=${encodeURIComponent(f.name)}`,
    format: 'vtt' // Endpoint returns converted WebVTT on same-origin
  }));

  const firstLen = parseFloat(mp4Files[0]?.length || 0);
  const durationSec = firstLen > 0 ? Math.round(firstLen) : parseRuntime(m.runtime);
  const card = docToCard({
    identifier: id,
    title: m.title,
    description: m.description,
    year: m.year || (m.date ? String(m.date).slice(0, 4) : ''),
    downloads: m.downloads || 1000,
    subject: m.subject,
    runtime: durationSec ? Math.round(durationSec / 60) : 0
  });

  const detail = {
    ...card,
    durationSec: durationSec || card.durationSec,
    streams,
    subtitles,
    episodes: [],
    cast: (Array.isArray(m.creator) ? m.creator : (m.creator ? [m.creator] : [])).slice(0, 6).map(c => ({
      name: cleanText(c).slice(0, 80),
      role: 'Creator / Cast',
      avatarUrl: ''
    }))
  };

  metaCache.set(id, detail);
  return detail;
}

async function fetchArchiveVttSubtitle(id, file) {
  if (!/^[a-zA-Z0-9_.-]{2,120}$/.test(id) || !/^[a-zA-Z0-9_.-]{1,160}\.(srt|vtt)$/i.test(file)) {
    throw Object.assign(new Error('Invalid subtitle identifier'), { status: 400 });
  }
  const cacheKey = `${id}/${file}`;
  const hit = subCache.get(cacheKey);
  if (hit) return hit;

  const target = `https://archive.org/download/${encodeURIComponent(id)}/${encodeURIComponent(file)}`;
  const res = await fetch(target, {
    headers: { 'User-Agent': 'BuzzerApp/2.0 (public-domain-subtitles)' },
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) throw Object.assign(new Error('Subtitle not found'), { status: 404 });

  const buf = await res.arrayBuffer();
  if (buf.byteLength > 512 * 1024) throw Object.assign(new Error('Subtitle file too large'), { status: 413 });

  const raw = new TextDecoder('utf-8').decode(buf).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const vtt = raw.trimStart().startsWith('WEBVTT')
    ? raw
    : 'WEBVTT\n\n' + raw.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');

  subCache.set(cacheKey, vtt);
  return vtt;
}

module.exports = {
  IA_PREFIX,
  isArchiveId: s => String(s || '').startsWith(IA_PREFIX),
  searchArchive,
  getArchiveDetail,
  fetchArchiveVttSubtitle
};
