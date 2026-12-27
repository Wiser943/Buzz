const mongoose = require('mongoose');
/* Points roadmap phases shown on the Points tab. The admin decides what they are, nothing is hard-coded. */
const S = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 80 },
  body: { type: String, trim: true, maxlength: 300, default: '' },
  date: { type: Date, default: null },
  status: { type: String, enum: ['current', 'next', 'done'], default: 'next' },
  order: { type: Number, default: 0 }
}, { timestamps: true });
S.index({ status: 1, order: 1 });
module.exports = mongoose.model('Phase', S);
