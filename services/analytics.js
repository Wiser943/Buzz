const crypto = require('crypto');
const mongoose = require('mongoose');
const { DayStat, PageStat, Visitor, DayActive } = require('../models/Analytics');
const day = () => new Date().toISOString().slice(0, 10);
const ready = () => mongoose.connection.readyState === 1;
const seen = new Set();
// logged-in users: counted once per day
function active(userId) {
  if (!ready()) return;
  const k = day() + String(userId); if (seen.has(k)) return;
  if (seen.size > 20000) seen.clear();
  seen.add(k);
  DayActive.updateOne({ day: day(), user: userId }, {}, { upsert: true }).catch(() => {});
}
// page view beacon from the browser
async function hit(path, ip, ua) {
  if (!ready()) return;
  path = String(path || '/').split('?')[0].split('#')[0].replace(/\/[0-9a-f]{24}\b/gi, '/:id').slice(0, 60) || '/';
  const d = day(), hash = crypto.createHash('sha256').update(d + '|' + ip + '|' + ua + '|' + (process.env.JWT_SECRET || '')).digest('hex').slice(0, 16);
  let newVisitor = 0;
  try { await Visitor.create({ day: d, hash }); newVisitor = 1; } catch (_) {}
  await DayStat.updateOne({ day: d }, { $inc: { views: 1, visitors: newVisitor } }, { upsert: true });
  await PageStat.updateOne({ day: d, path }, { $inc: { views: 1 } }, { upsert: true });
}
module.exports = { active, hit, day };
