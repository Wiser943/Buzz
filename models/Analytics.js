const mongoose = require('mongoose');
const S = mongoose.Schema;
// Privacy-friendly counters: no cookies, no raw IPs. Visitor hashes are deleted after 2 days.
const DayStat = mongoose.model('DayStat', new S({ day: { type: String, unique: true }, views: { type: Number, default: 0 }, visitors: { type: Number, default: 0 } }));
const PageStat = mongoose.model('PageStat', (() => { const s = new S({ day: String, path: String, views: { type: Number, default: 0 } }); s.index({ day: 1, path: 1 }, { unique: true }); return s; })());
const Visitor = mongoose.model('Visitor', (() => { const s = new S({ day: String, hash: String, createdAt: { type: Date, default: Date.now, expires: 172800 } }); s.index({ day: 1, hash: 1 }, { unique: true }); return s; })());
const DayActive = mongoose.model('DayActive', (() => { const s = new S({ day: String, user: { type: S.Types.ObjectId, ref: 'User' }, createdAt: { type: Date, default: Date.now, expires: 15552000 } }); s.index({ day: 1, user: 1 }, { unique: true }); return s; })());
module.exports = { DayStat, PageStat, Visitor, DayActive };
