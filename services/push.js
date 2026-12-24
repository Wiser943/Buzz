// Web push alerts. Needs VAPID keys:  npx web-push generate-vapid-keys   then set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:you@example.com)
const mongoose = require('mongoose');
const PushSub = require('../models/PushSub');
const TOPICS = ['apps', 'matches', 'activity'];
let wp = null;
const enabled = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
function lib() {
  if (wp) return wp;
  wp = require('web-push');
  wp.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:' + (process.env.CONTACT_EMAIL || process.env.SUPPORT_EMAIL || 'admin@example.com'), process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  return wp;
}
async function notifyTopic(topic, payload) {
  if (!enabled() || mongoose.connection.readyState !== 1 || !TOPICS.includes(topic)) return { sent: 0 };
  const w = lib(), body = JSON.stringify(payload);
  const subs = await PushSub.find({ topics: topic }).limit(5000).lean();
  let sent = 0;
  for (let i = 0; i < subs.length; i += 50) {
    await Promise.all(subs.slice(i, i + 50).map(async s => {
      try { await w.sendNotification({ endpoint: s.endpoint, keys: s.keys }, body, { TTL: 3600 }); sent++; }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await PushSub.deleteOne({ _id: s._id }).catch(() => {}); }
    }));
  }
  return { sent };
}
// One person's phone(s): likes, comments, follows and the like. Only devices that signed in as that user and switched 'activity' on.
async function notifyUser(userId, payload) {
  if (!enabled() || mongoose.connection.readyState !== 1) return { sent: 0 };
  const w = lib(), body = JSON.stringify(payload), subs = await PushSub.find({ user: userId, topics: 'activity' }).limit(10).lean();
  let sent = 0;
  await Promise.all(subs.map(async s => {
    try { await w.sendNotification({ endpoint: s.endpoint, keys: s.keys }, body, { TTL: 86400 }); sent++; }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await PushSub.deleteOne({ _id: s._id }).catch(() => {}); }
  }));
  return { sent };
}
module.exports = { enabled, notifyTopic, notifyUser, TOPICS };
