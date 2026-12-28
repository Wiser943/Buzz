const mongoose = require('mongoose');
const S = new mongoose.Schema({
  endpoint: { type: String, required: true, unique: true, maxlength: 700 },
  keys: { p256dh: { type: String, required: true }, auth: { type: String, required: true } },
  topics: { type: [String], default: [], index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });
module.exports = mongoose.model('PushSub', S);
