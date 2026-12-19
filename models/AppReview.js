const mongoose = require('mongoose');
const S = new mongoose.Schema({
  app: { type: mongoose.Schema.Types.ObjectId, ref: 'ModApp', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  rating: { type: Number, min: 1, max: 5, required: true },
  text: { type: String, trim: true, maxlength: 500, default: '' }
}, { timestamps: true });
S.index({ app: 1, user: 1 }, { unique: true });
module.exports = mongoose.model('AppReview', S);
