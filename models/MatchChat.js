const mongoose = require('mongoose');
const S = new mongoose.Schema({ match: { type: mongoose.Schema.Types.ObjectId, ref: 'Match', required: true, index: true }, user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, text: { type: String, trim: true, maxlength: 200, required: true } }, { timestamps: true });
module.exports = mongoose.model('MatchChat', S);
