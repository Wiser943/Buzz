// Unified TTL key-value store for ephemeral server state (rate limits, SSE tickets, game sessions).
// Uses an in-memory Map by default (bounded & auto-swept) and exposes an async interface ready for Redis.
const DEFAULT_MAX_KEYS = Math.max(1000, Number(process.env.STORE_MAX_KEYS) || 50000);

class MemoryStore {
  constructor({ maxKeys = DEFAULT_MAX_KEYS, sweepMs = 60000 } = {}) {
    this.map = new Map();
    this.maxKeys = maxKeys;
    const t = setInterval(() => this.sweep(), sweepMs);
    if (t.unref) t.unref();
  }

  sweep(now = Date.now()) {
    for (const [k, entry] of this.map) {
      if (entry.exp && entry.exp <= now) this.map.delete(k);
    }
    if (this.map.size > this.maxKeys) {
      const drop = this.map.size - this.maxKeys;
      let i = 0;
      for (const k of this.map.keys()) {
        this.map.delete(k);
        if (++i >= drop) break;
      }
    }
  }

  get(key) {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (entry.exp && entry.exp <= Date.now()) {
      this.map.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key, value, ttlMs = 0) {
    if (this.map.size >= this.maxKeys && !this.map.has(key)) this.sweep();
    this.map.set(key, { value, exp: ttlMs > 0 ? Date.now() + ttlMs : 0 });
    return value;
  }

  del(key) {
    return this.map.delete(key);
  }

  // Atomically reads and deletes a key (used for single-use SSE tickets).
  consume(key) {
    const val = this.get(key);
    if (val !== null) this.map.delete(key);
    return val;
  }

  entries(prefix = '') {
    const now = Date.now(), out = [];
    for (const [k, entry] of this.map) {
      if (entry.exp && entry.exp <= now) { this.map.delete(k); continue; }
      if (!prefix || k.startsWith(prefix)) out.push([k, entry.value]);
    }
    return out;
  }

  incr(key, windowMs) {
    const now = Date.now();
    let entry = this.map.get(key);
    if (!entry || (entry.exp && entry.exp <= now)) {
      entry = { value: 0, exp: now + windowMs };
      this.map.set(key, entry);
    }
    entry.value += 1;
    return { count: entry.value, resetAt: entry.exp };
  }

  get size() {
    return this.map.size;
  }
}

const defaultStore = new MemoryStore();

module.exports = { MemoryStore, store: defaultStore };
