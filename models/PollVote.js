const mongoose = require('mongoose');
const S = new mongoose.Schema({ post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', required: true }, user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, option: { type: Number, required: true } });
S.index({ post: 1, user: 1 }, { unique: true });
module.exports = mongoose.model('PollVote', S);
