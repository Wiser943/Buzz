const mongoose = require('mongoose');
// One inbox for everything people send to the admin: broken-link reports, app requests and contact messages.
const S = new mongoose.Schema({
  type: { type: String, enum: ['report', 'request', 'contact'], required: true, index: true },
  status: { type: String, enum: ['open', 'resolved'], default: 'open', index: true },
  app: { type: mongoose.Schema.Types.ObjectId, ref: 'ModApp' },
  appTitle: { type: String, trim: true, maxlength: 120, default: '' },
  reason: { type: String, trim: true, maxlength: 60, default: '' },
  name: { type: String, trim: true, maxlength: 80, default: '' },
  email: { type: String, trim: true, maxlength: 120, default: '' },
  message: { type: String, trim: true, maxlength: 1500, default: '' },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  ipHash: { type: String, default: '' }
}, { timestamps: true });
module.exports = mongoose.model('Inbox', S);
