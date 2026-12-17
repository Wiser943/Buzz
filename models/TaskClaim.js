const mongoose = require('mongoose');
const { ObjectId } = mongoose.Schema.Types;
/* One row per user, task and period (so a daily task can be claimed once a day). */
const S = new mongoose.Schema({
  user: { type: ObjectId, ref: 'User', required: true },
  task: { type: ObjectId, ref: 'Task', required: true },
  periodKey: { type: String, required: true },
  status: { type: String, enum: ['started', 'claimed'], default: 'started' },
  startedAt: { type: Date, default: Date.now },
  claimedAt: { type: Date, default: null },
  reward: { type: Number, default: 0 }
}, { timestamps: true });
S.index({ user: 1, task: 1, periodKey: 1 }, { unique: true });
module.exports = mongoose.model('TaskClaim', S);
