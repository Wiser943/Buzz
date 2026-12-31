const m = require('mongoose');
const id = { type: m.Schema.Types.ObjectId, ref: 'User' };
const AthleteSchema = new m.Schema({
  sport: { type: String, trim: true, maxlength: 40, default: '' },
  position: { type: String, trim: true, maxlength: 40, default: '' },
  heightCm: { type: Number, default: null },
  preferredFoot: { type: String, enum: ['', 'left', 'right', 'both'], default: '' },
  club: { type: String, trim: true, maxlength: 80, default: '' },
  location: { type: String, trim: true, maxlength: 80, default: '' },
  birthYear: { type: Number, default: null },
  highlightUrl: { type: String, trim: true, maxlength: 300, default: '' },
  availableForTrials: { type: Boolean, default: false }
}, { _id: false });
module.exports = m.model('ProfileExtra', new m.Schema({
  user: { ...id, required: true, unique: true },
  teams: [String],
  words: [String],
  endorse: [String],
  role: String,
  info: { type: Object, default: {} },
  athlete: { type: AthleteSchema, default: () => ({}) },
  statusAt: Date,
  alerts: [{ ...id, index: true }]
}));
