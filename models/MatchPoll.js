const mongoose = require('mongoose');
const { ObjectId } = mongoose.Schema.Types;

const MatchPollSchema = new mongoose.Schema({
  match: { type: ObjectId, ref: 'Match', required: true, index: true },
  creator: { type: ObjectId, ref: 'User', required: true },
  question: { type: String, required: true, trim: true, maxlength: 140 },
  options: [{
    label: { type: String, required: true, trim: true, maxlength: 60 },
    votes: [{ type: ObjectId, ref: 'User' }]
  }],
  closesAt: { type: Date, default: null }
}, { timestamps: true });

const MatchSentimentSchema = new mongoose.Schema({
  match: { type: ObjectId, ref: 'Match', required: true, index: true },
  user: { type: ObjectId, ref: 'User', required: true },
  pick: { type: String, enum: ['home', 'draw', 'away'], required: true }
}, { timestamps: true });

MatchSentimentSchema.index({ match: 1, user: 1 }, { unique: true });

module.exports = {
  MatchPoll: mongoose.model('MatchPoll', MatchPollSchema),
  MatchSentiment: mongoose.model('MatchSentiment', MatchSentimentSchema)
};
