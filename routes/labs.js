const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
const allow = require('../middleware/role');
const Lab = require('../models/Lab');
const isStaffReq = allow('moderator', 'admin');
const escRe = s => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const dbReady = () => mongoose.connection.readyState === 1;

const LABS = [
  {
    id: 'neural-classifier',
    slug: 'neural-classifier',
    title: 'AI & Neural Network Classifier Lab',
    category: 'AI & Computing',
    icon: 'brain-circuit',
    tag: 'Interactive Canvas Simulation',
    difficulty: 'All Levels',
    description: 'Place positive and negative data points on a 2D plane. Watch an artificial neural network learn the decision boundary in real-time!',
    concepts: ['Perceptron', 'Decision Boundary', 'Weights & Biases', 'Epochs', 'Loss Function'],
    defaultParams: { lr: 0.1, epochs: 100 }
  },
  {
    id: 'ohms-law-lab',
    slug: 'ohms-law-lab',
    title: "Ohm's Law & Circuit Simulator",
    category: 'Physics',
    icon: 'zap',
    tag: 'Live Circuit Hardware Lab',
    difficulty: 'High School',
    description: 'Adjust battery voltage and resistor resistance. Watch animated electron current flow and observe light bulb brightness change according to V = I × R.',
    concepts: ['Voltage (V)', 'Current (I)', 'Resistance (R)', 'Electrical Power (W)', 'Electron Drift'],
    defaultParams: { voltage: 9, resistance: 10 }
  },
  {
    id: 'optics-refraction',
    slug: 'optics-refraction',
    title: 'Optics & Light Refraction (Snell’s Law)',
    category: 'Physics',
    icon: 'sun',
    tag: 'Optical Ray Tracer',
    difficulty: 'High School',
    description: 'Shoot laser rays across media interfaces (Air, Water, Glass, Diamond). Observe the critical angle and total internal reflection live.',
    concepts: ["Snell's Law", 'Refraction Index', 'Total Internal Reflection', 'Critical Angle'],
    defaultParams: { angle: 45, medium: 'water' }
  },
  {
    id: 'osmosis-simulator',
    slug: 'osmosis-simulator',
    title: 'Cell Osmosis & Turgor Pressure Simulator',
    category: 'Biology',
    icon: 'droplets',
    tag: 'Microscopic Cell Lab',
    difficulty: 'High School',
    description: 'Place plant or animal cells into hypotonic, isotonic, or hypertonic solutions. Observe water diffusion and cell wall turgor pressure changes.',
    concepts: ['Osmotic Gradient', 'Tonicity', 'Turgidity & Plasmolysis', 'Cell Membrane'],
    defaultParams: { tonicity: 'hypotonic', cellType: 'plant' }
  },
  {
    id: 'logic-gates-lab',
    slug: 'logic-gates-lab',
    title: 'Logic Gates & Binary Circuit Builder',
    category: 'AI & Computing',
    icon: 'cpu',
    tag: 'Digital Logic Workbench',
    difficulty: 'Beginner',
    description: 'Toggle inputs A and B to test AND, OR, NOT, NAND, NOR, and XOR gates with live output LEDs and automated truth tables.',
    concepts: ['Boolean Algebra', 'Logic Gates', 'Truth Tables', 'Transistors', 'Binary Logic'],
    defaultParams: { gate: 'AND', inputA: 1, inputB: 0 }
  },
  {
    id: 'python-sandbox',
    slug: 'python-sandbox',
    title: 'In-Browser Python / AI Code Sandbox',
    category: 'Programming',
    icon: 'code-2',
    tag: 'Live Code Environment',
    difficulty: 'All Levels',
    description: 'Write and run real Python and STEM algorithms directly in your browser. Includes presets for linear regression, Ohm’s law, and statistics.',
    concepts: ['Python Execution', 'NumPy Arrays', 'Machine Learning Math', 'Algorithms'],
    defaultParams: { preset: 'linear-regression' }
  }
];

async function seed() {
  if (!dbReady()) return 0;
  let inserted = 0;
  for (const item of LABS) {
    const r = await Lab.updateOne({ id: item.id }, { $setOnInsert: item }, { upsert: true });
    if (r.upsertedCount) inserted++;
  }
  return inserted;
}

// GET /api/labs - list all labs
router.get('/', async (req, res, next) => {
  try {
    const { category, q } = req.query;
    if (dbReady()) {
      const filter = {};
      if (category && category !== 'All') filter.category = new RegExp(`^${escRe(category)}$`, 'i');
      if (q && String(q).trim()) {
        const re = new RegExp(escRe(String(q).trim().slice(0, 80)), 'i');
        filter.$or = [{ title: re }, { description: re }, { concepts: re }];
      }
      const docs = await Lab.find(filter).sort({ createdAt: 1 }).lean();
      if (docs.length || (await Lab.estimatedDocumentCount()) > 0) {
        return res.json({ total: docs.length, labs: docs });
      }
    }
    let results = [...LABS];
    if (category && category !== 'All') results = results.filter(l => l.category.toLowerCase() === String(category).toLowerCase());
    if (q && String(q).trim()) {
      const term = String(q).trim().toLowerCase();
      results = results.filter(l => l.title.toLowerCase().includes(term) || l.description.toLowerCase().includes(term) || l.concepts.some(c => c.toLowerCase().includes(term)));
    }
    res.json({ total: results.length, labs: results });
  } catch (e) { next(e); }
});

// GET /api/labs/:id - single lab
router.get('/:id', async (req, res, next) => {
  try {
    const key = String(req.params.id);
    if (dbReady()) {
      const doc = await Lab.findOne({ $or: [{ id: key }, { slug: key }] }).lean();
      if (doc) return res.json({ lab: doc });
      if ((await Lab.estimatedDocumentCount()) > 0) return res.status(404).json({ error: 'Lab not found' });
    }
    const lab = LABS.find(l => l.id === key || l.slug === key);
    if (!lab) return res.status(404).json({ error: 'Lab not found' });
    res.json({ lab });
  } catch (e) { next(e); }
});

// POST /api/labs - add new lab
router.post('/', auth, isStaffReq, async (req, res, next) => {
  try {
    const { title, category, description, concepts, difficulty, tag } = req.body || {};
    if (!title || !description) return res.status(400).json({ error: 'Title and description required' });
    const id = 'lab-' + Date.now();
    const newLab = {
      id,
      slug: id,
      title: String(title).trim().slice(0, 200),
      category: String(category || 'General Science').trim().slice(0, 80),
      icon: 'flask-conical',
      tag: String(tag || 'Interactive Lab').trim().slice(0, 80),
      difficulty: String(difficulty || 'All Levels').trim().slice(0, 60),
      description: String(description).trim().slice(0, 1000),
      concepts: Array.isArray(concepts) ? concepts.map(s => String(s).trim()).filter(Boolean) : (concepts ? String(concepts).split(',').map(s => s.trim()).filter(Boolean) : [])
    };
    if (dbReady()) {
      const doc = await Lab.create(newLab);
      return res.status(201).json({ success: true, lab: doc });
    }
    LABS.push(newLab);
    res.status(201).json({ success: true, lab: newLab, ephemeral: true });
  } catch (e) { next(e); }
});

// PATCH /api/labs/:id - update lab
router.patch('/:id', auth, isStaffReq, async (req, res, next) => {
  try {
    const key = String(req.params.id);
    const b = req.body || {};
    const patch = {
      ...(b.title && { title: String(b.title).trim().slice(0, 200) }),
      ...(b.category && { category: String(b.category).trim().slice(0, 80) }),
      ...(b.description && { description: String(b.description).trim().slice(0, 1000) }),
      ...(b.difficulty && { difficulty: String(b.difficulty).trim().slice(0, 60) }),
      ...(b.concepts && { concepts: Array.isArray(b.concepts) ? b.concepts.map(s => String(s).trim()).filter(Boolean) : String(b.concepts).split(',').map(s => s.trim()).filter(Boolean) })
    };
    if (dbReady()) {
      const doc = await Lab.findOneAndUpdate({ $or: [{ id: key }, { slug: key }] }, { $set: patch }, { new: true }).lean();
      if (!doc) return res.status(404).json({ error: 'Lab not found' });
      return res.json({ success: true, lab: doc });
    }
    const idx = LABS.findIndex(l => l.id === key || l.slug === key);
    if (idx === -1) return res.status(404).json({ error: 'Lab not found' });
    LABS[idx] = { ...LABS[idx], ...patch };
    res.json({ success: true, lab: LABS[idx], ephemeral: true });
  } catch (e) { next(e); }
});

// DELETE /api/labs/:id - remove lab
router.delete('/:id', auth, isStaffReq, async (req, res, next) => {
  try {
    const key = String(req.params.id);
    if (dbReady()) {
      const doc = await Lab.findOneAndDelete({ $or: [{ id: key }, { slug: key }] }).lean();
      if (!doc) return res.status(404).json({ error: 'Lab not found' });
      return res.json({ success: true, deleted: doc.id });
    }
    const idx = LABS.findIndex(l => l.id === key || l.slug === key);
    if (idx === -1) return res.status(404).json({ error: 'Lab not found' });
    const removed = LABS.splice(idx, 1);
    res.json({ success: true, deleted: removed[0].id, ephemeral: true });
  } catch (e) { next(e); }
});

module.exports = router;
module.exports.LABS = LABS;
module.exports.seed = seed;
