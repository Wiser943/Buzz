const mongoose = require('mongoose');
const { ObjectId } = mongoose.Schema.Types;

const GENRES = [
  'Action',
  'Sci-Fi',
  'Drama',
  'Comedy',
  'Animation',
  'Adventure',
  'Thriller',
  'Documentary',
  'Sports',
  'Fantasy'
];

const streamSourceSchema = new mongoose.Schema({
  quality: { type: String, trim: true, maxlength: 20, default: '720P' },
  format: { type: String, enum: ['MP4', 'HLS', 'DASH'], default: 'MP4' },
  url: { type: String, required: true, trim: true, maxlength: 1500 },
  downloadUrl: { type: String, trim: true, maxlength: 1500, default: '' },
  sizeBytes: { type: Number, default: 0, min: 0 },
  codec: { type: String, trim: true, maxlength: 20, default: 'h264' },
  vipLocked: { type: Boolean, default: false }
}, { _id: false });

const subtitleSchema = new mongoose.Schema({
  lan: { type: String, trim: true, maxlength: 16, default: 'en' },
  lanName: { type: String, trim: true, maxlength: 40, default: 'English' },
  url: { type: String, required: true, trim: true, maxlength: 1500 },
  format: { type: String, enum: ['srt', 'vtt'], default: 'srt' }
}, { _id: false });

const episodeSchema = new mongoose.Schema({
  season: { type: Number, default: 1, min: 1, max: 100 },
  episode: { type: Number, default: 1, min: 1, max: 1000 },
  title: { type: String, trim: true, maxlength: 140, default: '' },
  durationSec: { type: Number, default: 0, min: 0 },
  streams: { type: [streamSourceSchema], default: [] },
  subtitles: { type: [subtitleSchema], default: [] }
}, { _id: false });

const castSchema = new mongoose.Schema({
  name: { type: String, trim: true, maxlength: 80, required: true },
  role: { type: String, trim: true, maxlength: 80, default: '' },
  avatarUrl: { type: String, trim: true, maxlength: 1000, default: '' }
}, { _id: false });

const movieSchema = new mongoose.Schema({
  owner: { type: ObjectId, ref: 'User', index: true },
  title: { type: String, required: true, trim: true, maxlength: 140 },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  subjectType: { type: String, enum: ['movie', 'series'], default: 'movie', index: true },
  description: { type: String, trim: true, maxlength: 4000, default: '' },
  releaseDate: { type: String, trim: true, maxlength: 20, default: '' },
  year: { type: Number, default: () => new Date().getFullYear(), min: 1900, max: 2100 },
  durationSec: { type: Number, default: 0, min: 0 },
  country: { type: String, trim: true, maxlength: 60, default: '' },
  genres: { type: [String], default: ['Action'], index: true },
  rating: { type: Number, default: 8.0, min: 0, max: 10 },
  coverUrl: { type: String, trim: true, maxlength: 1500, default: '' },
  bannerUrl: { type: String, trim: true, maxlength: 1500, default: '' },
  trailerUrl: { type: String, trim: true, maxlength: 1500, default: '' },
  badge: { type: String, trim: true, maxlength: 30, default: '' },
  featured: { type: Boolean, default: false, index: true },
  streams: { type: [streamSourceSchema], default: [] },
  subtitles: { type: [subtitleSchema], default: [] },
  episodes: { type: [episodeSchema], default: [] },
  cast: { type: [castSchema], default: [] },
  views: { type: Number, default: 0, min: 0 },
  likes: [{ type: ObjectId, ref: 'User' }],
  rightsConfirmed: { type: Boolean, required: true, default: false },
  status: { type: String, enum: ['published', 'draft', 'removed'], default: 'published', index: true }
}, { timestamps: true });

movieSchema.index({ title: 'text', description: 'text', genres: 'text' });

module.exports = Object.assign(mongoose.model('Movie', movieSchema), { GENRES });
