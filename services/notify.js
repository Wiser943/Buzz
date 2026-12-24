const Notification = require('../models/Notification');
const User = require('../models/User');
const stream = require('./stream');
const PREF = { like: 'likes', comment: 'comments', follow: 'follows', repost: 'reposts', mention: 'mentions' };
// Never throws: a failed notification must not break the action that caused it.
module.exports = async function notify(user, { type, actor, post, text = '', target }) {
  try {
    if (actor && String(actor) === String(user)) return;
    if (PREF[type]) { const u = await User.findById(user).select('settings.notif'); if (u?.settings?.notif?.[PREF[type]] === false) return; }
    await Notification.create({ user, type, actor, post, text, target }); stream.push(user, 'notification', { type, text });
    // also show it in the phone's notification panel (needs VAPID keys + the person's opt-in)
    const push = require('./push');
    if (push.enabled()) {
      const a = actor ? await User.findById(actor).select('username displayName avatarUrl').lean() : null, who = a ? (a.displayName || a.username) : 'Buzzer';
      const T = { like: [`${who} liked your post`, ''], comment: [`${who} commented on your post`, text], reply: [`${who} replied to you`, text], follow: [`${who} started following you`, ''], repost: [`${who} reposted your post`, ''], mention: [`${who} mentioned you`, text] }[type] || ['Buzzer', text];
      push.notifyUser(user, { title: T[0], body: String(T[1] || (type === 'like' || type === 'comment' || type === 'repost' || type === 'mention' ? '' : text) || '').slice(0, 140), icon: a?.avatarUrl || '/icon-192.png', badge: '/icon-192.png', tag: `${type}-${post || (a && a.username) || 'x'}`, url: post ? '/post/' + post : type === 'follow' && a ? '/u/' + a.username : '/notifications' }).catch(() => {});
    }
  } catch (e) { console.error('notify failed:', e.message); }
};
