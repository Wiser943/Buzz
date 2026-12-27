const mongoose = require('mongoose');
module.exports = mongoose.model('League', new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 3, maxlength: 30 },
  code: { type: String, required: true, unique: true, uppercase: true },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }]
}, { timestamps: true }));
