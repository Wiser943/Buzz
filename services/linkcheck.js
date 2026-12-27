// Checks that published mods still have a working download link. Runs daily and on demand from the admin portal.
const fs = require('fs');
const path = require('path');
const dns = require('dns').promises;
const net = require('net');
const ModApp = require('../models/ModApp');
const Inbox = require('../models/Inbox');
const root = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'public', 'uploads');
let running = false;
const priv = ip => /^(127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd|fe80)/i.test(ip);
async function publicHost(host) {
  const addrs = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map(a => a.address);
  return addrs.length > 0 && addrs.every(a => !priv(a));
}
async function req(url, method, headers) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
  try { return await fetch(url, { method, headers: { 'User-Agent': 'BuzzerLinkCheck/1.0', ...headers }, redirect: 'manual', signal: ctl.signal }); } finally { clearTimeout(t); }
}
// 'ok' | 'broken' | 'unknown' (unknown = could not tell, e.g. a temporary error or a blocked address)
async function check(url, opts = {}) {
  url = String(url || '').trim();
  if (!url) return 'broken';
  if (url.startsWith('/uploads/')) return fs.existsSync(path.join(root, path.basename(url))) ? 'ok' : 'broken';
  if (url.startsWith('/')) return 'ok';
  let u; try { u = new URL(url); } catch (_) { return 'broken'; }
  if (!/^https?:$/.test(u.protocol)) return 'unknown';
  try {
    if (!opts.allowPrivate && !(await publicHost(u.hostname))) return 'unknown';
    let r = await req(u.href, 'HEAD');
    if ([403, 405, 501].includes(r.status)) r = await req(u.href, 'GET', { Range: 'bytes=0-0' });
    if (r.status < 400) return 'ok';
    if (r.status === 404 || r.status === 410) return 'broken';
    return 'unknown';
  } catch (_) { return 'unknown'; }
}
async function checkAll() {
  if (running) return { skipped: true };
  running = true;
  try {
    const apps = await ModApp.find({ status: 'published' }).select('title downloadUrl linkStatus').limit(300);
    let ok = 0, broken = 0, unknown = 0;
    for (let i = 0; i < apps.length; i += 4) {
      await Promise.all(apps.slice(i, i + 4).map(async a => {
        const s = await check(a.downloadUrl);
        if (s === 'ok') ok++; else if (s === 'broken') broken++; else unknown++;
        await ModApp.updateOne({ _id: a._id }, { linkStatus: s, linkCheckedAt: new Date() });
        if (s === 'broken' && a.linkStatus !== 'broken' && !(await Inbox.exists({ app: a._id, ipHash: 'auto', status: 'open' })))
          await Inbox.create({ type: 'report', app: a._id, appTitle: a.title, reason: 'Link is broken', message: 'Automatic check: the download link returned "not found".', ipHash: 'auto' });
      }));
    }
    return { ok, broken, unknown };
  } finally { running = false; }
}
module.exports = { check, checkAll };
