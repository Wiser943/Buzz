const mongoose = require('mongoose');
const { ObjectId } = mongoose.Schema.Types;

const CATEGORIES = ['Games', 'Sports', 'Action', 'Arcade', 'Racing', 'Entertainment', 'Tools', 'Productivity', 'Education', 'Other'];
const PLATFORMS = ['Android APK', 'iOS IPA', 'Windows', 'Web / Mod'];

const modAppSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 100 },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  developer: { type: String, trim: true, maxlength: 80, default: 'Modded Release' },
  packageName: { type: String, trim: true, maxlength: 120, default: '' },
  category: { type: String, enum: CATEGORIES, default: 'Games', index: true },
  platform: { type: String, enum: PLATFORMS, default: 'Android APK' },
  version: { type: String, trim: true, maxlength: 40, default: 'v1.0.0' },
  fileSize: { type: String, trim: true, maxlength: 30, default: 'Varies' },
  modFeatures: { type: [String], default: [] },
  description: { type: String, trim: true, maxlength: 4000, default: '' },
  logoUrl: { type: String, trim: true, maxlength: 600, default: '' },
  screenshots: { type: [String], default: [] },
  downloadUrl: { type: String, required: true, trim: true, maxlength: 1000 },
  downloadsCount: { type: Number, default: 0, min: 0 },
  rating: { type: Number, default: 4.8, min: 1, max: 5 },
  ratingCount: { type: Number, default: 0, min: 0 },
  versions: { type: [{ version: { type: String, trim: true, maxlength: 40 }, date: { type: String, trim: true, maxlength: 20 }, notes: { type: String, trim: true, maxlength: 300 }, _id: false }], default: [] },
  featured: { type: Boolean, default: false, index: true },
  status: { type: String, enum: ['published', 'draft', 'scheduled'], default: 'published', index: true },
  publishAt: { type: Date, default: null },
  linkStatus: { type: String, enum: ['unknown', 'ok', 'broken'], default: 'unknown' },
  linkCheckedAt: { type: Date, default: null },
  testedOn: { type: String, trim: true, maxlength: 20, default: '' },
  checksum: { type: String, trim: true, lowercase: true, maxlength: 64, default: '' },
  createdBy: { type: ObjectId, ref: 'User' }
}, { timestamps: true });

modAppSchema.index({ title: 'text', description: 'text', modFeatures: 'text' });

module.exports = Object.assign(mongoose.model('ModApp', modAppSchema), { CATEGORIES, PLATFORMS });
