const m = require('mongoose');
module.exports = m.model('ChatBg', new m.Schema({ name: { type: String, maxlength: 30 }, url: { type: String, required: true, maxlength: 600 } }, { timestamps: true }));
