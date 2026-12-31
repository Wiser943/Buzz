const crypto = require('crypto');
const router = require('express').Router();
const jwt = require('jsonwebtoken');
const auth = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const User = require('../models/User');
const stream = require('../services/stream');
const { store } = require('../services/store');

const TICKET_TTL_MS = 60 * 1000;
const TICKET_PREFIX = 'sse-ticket:';

// Exchange a Bearer JWT for a short-lived, single-use SSE ticket so long-lived JWTs never appear in query strings/logs.
router.post('/ticket', auth, rateLimit({ windowMs: 60000, max: 30, by: 'user', message: 'Too many stream ticket requests.' }), (req, res) => {
  const ticket = crypto.randomBytes(24).toString('base64url');
  store.set(TICKET_PREFIX + ticket, { userId: String(req.user._id) }, TICKET_TTL_MS);
  res.json({ ticket, expiresIn: Math.floor(TICKET_TTL_MS / 1000) });
});

router.get('/', async (req, res) => {
  try {
    let userId = null;
    const ticket = String(req.query.ticket || '');
    if (ticket) {
      const entry = store.consume(TICKET_PREFIX + ticket);
      if (!entry || !entry.userId) return res.status(401).end();
      userId = entry.userId;
    } else if (process.env.ALLOW_SSE_QUERY_TOKEN === '1' && req.query.token) {
      const payload = jwt.verify(String(req.query.token || ''), process.env.JWT_SECRET);
      userId = payload.sub;
    } else {
      return res.status(401).end();
    }
    const user = await User.findById(userId).select('status');
    if (!user || (user.status || 'active') !== 'active') return res.status(403).end();
    res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    res.write('retry: 4000\n\n');
    stream.add(user._id, res);
  } catch (_) {
    res.status(401).end();
  }
});

module.exports = router;
module.exports.TICKET_PREFIX = TICKET_PREFIX;
module.exports.TICKET_TTL_MS = TICKET_TTL_MS;
