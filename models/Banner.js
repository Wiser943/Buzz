const m = require('mongoose');
module.exports = m.model('Banner', new m.Schema({ image: String, link: String }, { timestamps: true }));
