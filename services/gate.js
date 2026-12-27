// Mod Apps switch. Off unless an admin turns it on. While on, Google ads are switched off.
const fs = require('fs'), path = require('path');
const Setting = require('../models/Setting');
let enabled = false, checked = 0;
async function refresh(force) {
  if (!force && Date.now() - checked < 15000) return enabled;
  checked = Date.now();
  try { enabled = (await Setting.findOne({ key: 'modApps' }).lean())?.value === true; } catch {}
  return enabled;
}
const clean = s => s
  .replace(/<button class="chip" data-r="apps">.*?<\/button>/g, '')
  .replace(/\['apps', 'smartphone', 'Mod Apps'\],\s*/g, '')
  .replace(/<button data-t="apps">Mod Apps<\/button>/g, '')
  .replace(/, lessons and mod apps/g, ' and lessons')
  .replace(/[ \t]*<button[^>]*data-view="apps"[^>]*>.*?<\/button>/g, '')
  .replace(/<h2>Mod Apps<\/h2>\s*<p>.*?<\/p>/gs, '')
  .replace(/<li><b>Mod Apps:<\/b>.*?<\/li>/g, '')
  .replace(/<p>The Mod Apps section.*?<\/p>/g, '')
  .replace(/<url>(?:(?!<\/url>).)*?\/apps(?:(?!<\/url>).)*<\/url>/gs, '')
  .replace(/t === 'apps' \? 'New mod apps' : /g, '')
  .replace(/'Mod Apps', /g, '')
  .split('(Mod Apps|Modded Apps|Mod Apps & Games)').join('(?!)')
  .replace(/\/\*(?:(?!\*\/).)*?Mod Apps.*?\*\//gs, '')
  .replace(/^\s*\/\/.*mod apps.*$/gim, '');
const noAds = s => s.replace(/<script[^>]*adsbygoogle[^>]*><\/script>/g, '').replace(/<meta[^>]*google-adsense-account[^>]*>/g, '');
const STRIP = ['/screens.js', '/extras.js', '/learn-labs.js', '/index.html'];

async function middleware(req, res, next) {
  const on = await refresh();
  const send = res.send.bind(res);
  res.send = body => send(typeof body === 'string' ? (on ? noAds(body) : clean(body)) : body);
  if (on) return req.path === '/api/ads/config' ? res.json({ adsense: null }) : next();
  if (/^\/(api\/apps|apps)(\/|$)/.test(req.path)) return res.status(404).send('Not found');
  if (req.path === '/apps.js') return res.type('js').send('');
  if (STRIP.includes(req.path)) {
    res.set('Cache-Control', 'no-cache');
    return res.type(path.extname(req.path)).send(fs.readFileSync(path.join(__dirname, '..', 'public', req.path), 'utf8'));
  }
  next();
}
module.exports = { middleware, refresh, clean };
