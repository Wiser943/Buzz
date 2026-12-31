const mongoose = require('mongoose');
const S = new mongoose.Schema({
  league: { type: String, trim: true, maxlength: 80, default: '' },
  home: { type: String, required: true, trim: true, maxlength: 60 },
  away: { type: String, required: true, trim: true, maxlength: 60 },
  kickoff: { type: Date, required: true, index: true },
  status: { type: String, enum: ['upcoming', 'finished'], default: 'upcoming' },
  homeScore: { type: Number, default: null },
  awayScore: { type: Number, default: null },
  lineups: { home: { type: String, maxlength: 600, default: '' }, away: { type: String, maxlength: 600, default: '' } },
  live: { type: Boolean, default: false },
  liveHome: { type: Number, default: null },
  liveAway: { type: Number, default: null },
  liveMinute: { type: Number, default: null },
  kickoffNotified: { type: Boolean, default: false },
  homeCrest: { type: String, default: '', maxlength: 400 },
  awayCrest: { type: String, default: '', maxlength: 400 },
  externalId: { type: String, index: true, unique: true, sparse: true },
  source: { type: String, default: 'manual' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });
module.exports = mongoose.model('Match', S);
