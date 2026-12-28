// Football headlines from public RSS feeds (headline + link + short snippet, always credited and linked to the source).
const router = require('express').Router();
const FEEDS = () => (process.env.NEWS_FEEDS || 'https://feeds.bbci.co.uk/sport/africa/rss.xml,https://feeds.bbci.co.uk/sport/football/rss.xml').split(',').map(s => s.trim()).filter(u => /^https:\/\//.test(u)).slice(0, 5);
const clean = s => String(s || '').replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
const tag = (x, t) => { const m = x.match(new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>', 'i')); return m ? clean(m[1]) : ''; };
let cache = { t: 0, items: [] };
async function load() {
  const out = [];
  await Promise.all(FEEDS().map(async url => {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'BuzzerNews/1.0' }, signal: AbortSignal.timeout(8000) }); if (!r.ok) return;
      const xml = await r.text(), source = tag(xml.split('<item')[0], 'title') || new URL(url).hostname;
      (xml.match(/<item[\s\S]*?<\/item>/gi) || []).slice(0, 15).forEach(it => {
        const link = tag(it, 'link') || tag(it, 'guid'); if (!/^https?:\/\//.test(link)) return;
        const title = tag(it, 'title'); if (!title) return;
        const d = new Date(tag(it, 'pubDate')), blob = title + ' ' + tag(it, 'description');
        out.push({ title: title.slice(0, 160), link, source: source.slice(0, 40), snippet: tag(it, 'description').slice(0, 150), date: isNaN(d) ? null : d.toISOString(), ng: /nigeria|super eagles|npfl|afcon|africa/i.test(blob) });
      });
    } catch (_) {}
  }));
  const seen = new Set();
  return out.filter(i => !seen.has(i.link) && seen.add(i.link)).sort((a, b) => (b.ng - a.ng) || (new Date(b.date || 0) - new Date(a.date || 0))).slice(0, 30);
}
router.get('/', async (_req, res) => {
  try { if (Date.now() - cache.t > 15 * 60e3) cache = { t: Date.now(), items: await load() }; res.json({ items: cache.items }); }
  catch (_) { res.json({ items: cache.items }); }
});
module.exports = router;
