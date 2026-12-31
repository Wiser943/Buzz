// Rate limiter backed by services/store (in-memory bounded store by default; swap for Redis when scaling horizontally).
const { MemoryStore } = require('../services/store');
module.exports = ({ windowMs = 60000, max = 30, by = 'ip', message = 'Too many requests. Slow down and try again shortly.' } = {}) => {
  const store = new MemoryStore({ sweepMs: Math.max(windowMs, 10000) });
  return (req, res, next) => {
    const key = (by === 'user' && req.user ? String(req.user._id) : req.ip) + ':' + req.baseUrl + (req.path || '');
    const now = Date.now();
    const { count, resetAt } = store.incr(key, windowMs);
    if (count > max) {
      res.setHeader('Retry-After', Math.max(1, Math.ceil((resetAt - now) / 1000)));
      return res.status(429).json({ error: message });
    }
    next();
  };
};

