// "Buzzer" bot account: posts full-time scores and a daily fixtures list to the feed, once each.
const User = require('../models/User'), Post = require('../models/Post'), Match = require('../models/Match');
const BOT_EMAIL = 'buzzer-bot@buzzer.internal';
async function bot() {
  let u = await User.findOne({ email: BOT_EMAIL });
  if (u) return u;
  const passwordHash = await require('bcryptjs').hash(require('crypto').randomBytes(32).toString('hex'), 10);
  for (const username of ['buzzer_live', 'buzzer_live_' + require('crypto').randomBytes(2).toString('hex')]) {
    try { return await User.create({ username, displayName: 'Buzzer Live', email: BOT_EMAIL, passwordHash, isVerified: true, emailVerified: true, bio: 'Automatic scores and fixtures.' }); }
    catch (e) { if (e.code !== 11000) throw e; u = await User.findOne({ email: BOT_EMAIL }); if (u) return u; }
  }
  return u;
}
async function postOnce(key, text) {
  const a = await bot(); if (!a) return null;
  try { return await Post.create({ author: a._id, text, autoKey: key }); }
  catch (e) { if (e.code === 11000) return null; throw e; }       // already posted
}
async function fullTime(m) {
  if (m.homeScore == null || m.awayScore == null) return;
  const win = m.homeScore === m.awayScore ? 'Draw' : (m.homeScore > m.awayScore ? m.home : m.away) + ' win';
  await postOnce('ft-' + m._id, `Full time ⚽\n${m.home} ${m.homeScore}–${m.awayScore} ${m.away}\n${m.league ? m.league + ' · ' : ''}${win}. Your predictions are being settled and points added.\n#football #fulltime`);
}
async function dailyFixtures() {
  const now = new Date(), day = now.toISOString().slice(0, 10);
  if (now.getUTCHours() < 7) return;
  const start = new Date(day + 'T00:00:00Z'), end = new Date(start.getTime() + 864e5);
  const list = await Match.find({ status: 'upcoming', kickoff: { $gte: now, $lt: end } }).sort({ kickoff: 1 }).limit(8);
  if (!list.length) return;
  const hm = d => d.toISOString().slice(11, 16);
  await postOnce('fx-' + day, `Today's fixtures 📅 (kick-off times in UTC)\n${list.map(m => `${hm(m.kickoff)}  ${m.home} vs ${m.away}`).join('\n')}\nPredict the score in Sports and earn points.\n#football #fixtures`);
}
module.exports = { fullTime, dailyFixtures, BOT_EMAIL };
