const m = require('mongoose');
const id = ref => ({ type: m.Schema.Types.ObjectId, ref, required: true });
const S = new m.Schema({ user: id('User'), post: id('Post'), ms: { type: Number, default: 0 } }, { timestamps: true });
S.index({ user: 1, post: 1 }, { unique: true });
S.index({ updatedAt: 1 }, { expireAfterSeconds: 60 * 86400 }); // forget after 60 days
module.exports = m.model('PostView', S);
