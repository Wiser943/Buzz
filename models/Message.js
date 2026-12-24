const mongoose = require('mongoose');
const S = new mongoose.Schema({
  conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  kind: { type: String, enum: ['text', 'audio', 'image'], default: 'text' },
  text: { type: String, trim: true, maxlength: 2000, default: '' },
  audioUrl: { type: String, default: '' },
  duration: { type: Number, default: 0 },
  imageUrl: { type: String, default: '' },
  replyTo: {
    _id: false,
    messageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' },
    name: String,
    text: String
  },
  edited: { type: Boolean, default: false },
  pinned: { type: Boolean, default: false },
  deletedForAll: { type: Boolean, default: false },
  deletedFor: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  reactions: [{ _id: false, user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, emoji: String }],
  read: { type: Boolean, default: false },
  readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
}, { timestamps: true });
S.pre('validate', function (next) {
  if (this.kind === 'audio') { if (!this.audioUrl) return next(new Error('Audio message is missing its audio.')); }
  else if (this.kind === 'image') { if (!this.imageUrl) return next(new Error('Photo message is missing its photo.')); }
  else if (!this.text) return next(new Error('Message text is required.'));
  next();
});
module.exports = mongoose.model('Message', S);
