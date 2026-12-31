const mongoose = require('mongoose');

const LabSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  slug: { type: String, required: true, unique: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  category: { type: String, required: true, trim: true, maxlength: 80, index: true },
  icon: { type: String, default: 'flask-conical', maxlength: 60 },
  tag: { type: String, default: 'Interactive Lab', maxlength: 80 },
  difficulty: { type: String, default: 'All Levels', maxlength: 60 },
  description: { type: String, required: true, maxlength: 1000 },
  concepts: { type: [String], default: [] },
  defaultParams: { type: mongoose.Schema.Types.Mixed, default: {} }
}, { timestamps: true });

module.exports = mongoose.model('Lab', LabSchema);
