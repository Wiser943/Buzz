const mongoose = require('mongoose');
/* A task the admin creates. Users do it, then claim the karma reward. */
const S = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 240, default: '' },
  icon: { type: String, trim: true, maxlength: 40, default: 'star' },           // a lucide icon name
  type: { type: String, enum: ['post', 'comment', 'follow', 'invite', 'profile', 'email', 'checkin', 'link'], required: true },
  target: { type: Number, default: 1, min: 1, max: 1000 },                       // how many times (post/comment/follow/invite/checkin)
  reward: { type: Number, required: true, min: 1, max: 1000 },                   // karma given on claim
  period: { type: String, enum: ['once', 'daily', 'weekly'], default: 'once' },  // how often it can be claimed
  url: { type: String, trim: true, maxlength: 400, default: '' },                // for "link" tasks
  minSeconds: { type: Number, default: 8, min: 3, max: 120 },                    // for "link" tasks: seconds before the claim unlocks
  active: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
  startsAt: { type: Date, default: null },
  endsAt: { type: Date, default: null },
  maxClaims: { type: Number, default: 0, min: 0 },                               // 0 = unlimited
  claimsCount: { type: Number, default: 0 }
}, { timestamps: true });
S.index({ active: 1, order: 1 });
module.exports = mongoose.model('Task', S);
