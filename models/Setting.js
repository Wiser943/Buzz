const mongoose = require('mongoose');
// Small key/value store for settings that can be changed from the admin portal (e.g. the admin password override).
module.exports = mongoose.model('Setting', new mongoose.Schema({ key: { type: String, unique: true, required: true }, value: mongoose.Schema.Types.Mixed }, { timestamps: true }));
