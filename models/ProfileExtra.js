const m = require('mongoose');
const id = { type: m.Schema.Types.ObjectId, ref: 'User' };
module.exports = m.model('ProfileExtra', new m.Schema({ user: { ...id, required: true, unique: true }, teams: [String], words: [String], endorse: [String], role: String, info: { type: Object, default: {} }, statusAt: Date, alerts: [{ ...id, index: true }] }));
