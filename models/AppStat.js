const mongoose = require('mongoose');
// Downloads per app per day (UTC) for the admin stats panel.
const S = new mongoose.Schema({ app: { type: mongoose.Schema.Types.ObjectId, ref: 'ModApp', required: true }, day: { type: String, required: true }, downloads: { type: Number, default: 0 } });
S.index({ app: 1, day: 1 }, { unique: true });
module.exports = mongoose.model('AppStat', S);
