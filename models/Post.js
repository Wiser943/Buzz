const mongoose = require('mongoose');
const postSchema = new mongoose.Schema({
  author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, maxlength: 5000, default: '' },
  media: [{ type: String }],
  mediaType: { type: String, enum: ['none', 'image', 'video'], default: 'none' },
  visibility: { type: String, enum: ['public', 'followers'], default: 'public' },
  status: { type: String, enum: ['pending', 'published', 'removed'], default: 'published' },
  autoKey: { type: String, default: undefined, index: { unique: true, sparse: true } },
  likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  commentsCount: { type: Number, default: 0 },
  isRepost: { type: Boolean, default: false },
  repostOf: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', default: null },
  repostsCount: { type: Number, default: 0 },
  poll: { type: { options: [{ text: { type: String, maxlength: 60 }, votes: { type: Number, default: 0 }, _id: false }], endsAt: Date }, default: undefined },
  pinned: { type: Boolean, default: false },
  threadRoot: { type: mongoose.Schema.Types.ObjectId, ref: 'Post', default: null, index: true },
  threadCount: { type: Number, default: 0 },
  views: { type: Number, default: 0 },
  editedAt: { type: Date, default: null },
  community: { type: mongoose.Schema.Types.ObjectId, ref: 'Community', default: null, index: true }
}, { timestamps: true });
postSchema.pre('save', function () { this.$locals.fresh = this.isNew; });
postSchema.post('save', async function (p) {
  if (!p.$locals.fresh || p.status !== 'published' || p.visibility !== 'public' || p.threadRoot || p.isRepost) return;
  try {
    const x = await require('./ProfileExtra').findOne({ user: p.author }).lean();
    if (x?.alerts?.length) await require('./Notification').insertMany(x.alerts.slice(0, 500).map(user => ({ user, type: 'newpost', actor: p.author, post: p._id, text: 'shared a new post' })));
  } catch (e) { console.error('post alerts', e.message); }
});
module.exports = mongoose.model('Post', postSchema);
