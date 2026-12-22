// Welcome email and the weekly "what you missed" digest (sent through services/mailer.js: Brevo or Resend).
const crypto = require('crypto');
const mongoose = require('mongoose');
const mailer = require('./mailer');
const User = require('../models/User');
const Post = require('../models/Post');
const ModApp = require('../models/ModApp');
const Match = require('../models/Match');
const Setting = require('../models/Setting');
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const site = () => process.env.SITE_NAME || 'Buzzer';
const origin = () => (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '');
const tok = id => crypto.createHmac('sha256', process.env.JWT_SECRET || 'x').update('unsub:' + id).digest('hex').slice(0, 24);
const unsubUrl = id => `${origin()}/unsubscribe?u=${id}&t=${tok(id)}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shell = (inner, foot) => `<div style="font-family:Arial,sans-serif;background:#0b0b0b;padding:20px"><div style="max-width:520px;margin:auto;background:#141414;border-radius:14px;padding:22px;color:#eee"><h2 style="margin:0 0 14px;color:#12d979">${esc(site())}</h2>${inner}<p style="color:#888;font-size:12px;margin:22px 0 0">${foot}</p></div></div>`;
const btn = (url, t) => `<a href="${esc(url)}" style="display:inline-block;background:#12d979;color:#000;font-weight:bold;text-decoration:none;padding:11px 18px;border-radius:10px;margin-top:8px">${esc(t)}</a>`;

async function welcome(user) {
  if (!user || !user.email) return;
  const o = origin();
  await mailer.send({ to: user.email, subject: `Welcome to ${site()}!`, html: shell(`<p>Hi ${esc(user.displayName || user.username)}, your email is confirmed. Here is where to start:</p><ul style="padding-left:18px;line-height:1.7"><li>Check in daily for karma</li><li>Predict match scores and join a league with friends</li><li>Follow people and post your first update</li></ul>${btn(o + '/', 'Open ' + site())}`, `You get a short weekly digest. <a href="${esc(unsubUrl(user._id))}" style="color:#888">Unsubscribe</a>`), text: `Welcome to ${site()}! ${o}/\nUnsubscribe from the weekly digest: ${unsubUrl(user._id)}` });
}
async function content() {
  const since = new Date(Date.now() - 7 * 864e5), o = origin();
  const posts = await Post.aggregate([{ $match: { status: 'published', visibility: 'public', createdAt: { $gte: since }, text: { $nin: ['', null] } } }, { $addFields: { n: { $size: { $ifNull: ['$likes', []] } } } }, { $sort: { n: -1, createdAt: -1 } }, { $limit: 5 }, { $lookup: { from: 'users', localField: 'author', foreignField: '_id', as: 'a' } }, { $project: { text: 1, n: 1, a: { $arrayElemAt: ['$a.username', 0] } } }]);
  const mods = await ModApp.find({ status: 'published', createdAt: { $gte: since } }).sort({ createdAt: -1 }).limit(3).select('title slug').lean();
  const matches = await Match.find({ status: 'upcoming', kickoff: { $gte: new Date(), $lte: new Date(Date.now() + 7 * 864e5) } }).sort({ kickoff: 1 }).limit(5).select('home away league kickoff').lean();
  return { posts, mods, matches, o };
}
function digestParts(c, userId) {
  const { posts, mods, matches, o } = c;
  if (!posts.length && !mods.length && !matches.length) return null;
  const sec = (t, rows) => rows.length ? `<h3 style="margin:18px 0 6px;font-size:15px">${t}</h3>${rows.join('')}` : '';
  const html = shell(`<p style="margin:0 0 4px">Here is what happened on ${esc(site())} this week.</p>${sec('🔥 Top posts', posts.map(p => `<p style="margin:6px 0;color:#ccc">“${esc(String(p.text).slice(0, 110))}” <span style="color:#888">· @${esc(p.a || 'member')}</span></p>`))}${sec('📱 New mods', mods.map(m => `<p style="margin:6px 0"><a href="${esc(o + '/apps/' + m.slug)}" style="color:#12d979">${esc(m.title)}</a></p>`))}${sec('⚽ Predict this week', matches.map(m => `<p style="margin:6px 0;color:#ccc">${esc(m.home)} vs ${esc(m.away)} <span style="color:#888">· ${new Date(m.kickoff).toUTCString().slice(0, 16)}</span></p>`))}<p>${btn(o + '/', 'Open ' + site())}</p>`, `You are getting this because you have a confirmed account. <a href="${esc(unsubUrl(userId))}" style="color:#888">Unsubscribe</a>`);
  const text = `This week on ${site()}\n\n${posts.map(p => '- ' + String(p.text).slice(0, 110)).join('\n')}\n\n${o}/\nUnsubscribe: ${unsubUrl(userId)}`;
  return { html, text };
}
const weekKey = () => { const d = new Date(), j = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)); return d.getUTCFullYear() + '-W' + Math.ceil(((d - j) / 864e5 + j.getUTCDay() + 1) / 7); };
async function sendWeekly({ force = false } = {}) {
  if (mongoose.connection.readyState !== 1) return { skipped: 'db' };
  const key = weekKey();
  if (!force) { const s = await Setting.findOne({ key: 'lastDigestWeek' }).lean(); if (s && s.value === key) return { skipped: 'already sent' }; await Setting.findOneAndUpdate({ key: 'lastDigestWeek' }, { value: key }, { upsert: true }); }
  const c = await content(); let sent = 0;
  for await (const u of User.find({ emailVerified: true, emailDigest: { $ne: false }, status: 'active' }).select('email').limit(2000).cursor()) {
    const p = digestParts(c, u._id); if (!p) return { skipped: 'nothing to say' };
    if (await mailer.send({ to: u.email, subject: `Your week on ${site()}`, html: p.html, text: p.text })) sent++;
    await sleep(600);
  }
  return { sent };
}
async function sendTest(to) { const c = await content(), p = digestParts(c, new mongoose.Types.ObjectId()) || { html: shell('<p>Nothing new this week yet, but email sending works.</p>', ''), text: 'Email sending works.' }; return mailer.send({ to, subject: `[Test] Your week on ${site()}`, html: p.html, text: p.text }); }
module.exports = { welcome, sendWeekly, sendTest, tok, unsubUrl };
