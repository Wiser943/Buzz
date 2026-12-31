const mongoose = require('mongoose');

const QuizQuestionSchema = new mongoose.Schema({
  question: { type: String, required: true, trim: true, maxlength: 500 },
  options: [{ type: String, trim: true, maxlength: 200 }],
  answer: { type: Number, default: 0 },
  explanation: { type: String, default: '', maxlength: 600 }
}, { _id: false });

const LessonSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true, index: true },
  slug: { type: String, required: true, unique: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  category: { type: String, required: true, trim: true, maxlength: 80, index: true },
  level: { type: String, default: 'All Levels', maxlength: 60 },
  readTime: { type: String, default: '5 min read', maxlength: 40 },
  summary: { type: String, default: '', maxlength: 600 },
  content: { type: String, required: true },
  quiz: { type: [QuizQuestionSchema], default: [] },
  labId: { type: String, default: '', maxlength: 100 }
}, { timestamps: true });

module.exports = mongoose.model('Lesson', LessonSchema);
