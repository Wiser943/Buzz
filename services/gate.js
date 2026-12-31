// Mod Apps feature flag. Off unless an admin enables it in Settings (or MOD_APPS_ENABLED=true).
// Cleanly gates /api/apps, /apps, and AdSense config without regex-rewriting JS/HTML on every response.
const mongoose = require('mongoose');
const Setting = require('../models/Setting');
let enabled = process.env.MOD_APPS_ENABLED === 'true', checked = 0;

async function refresh(force) {
  if (process.env.MOD_APPS_ENABLED === 'false') { enabled = false; checked = Date.now(); return false; }
  if (!force && Date.now() - checked < 15000) return enabled;
  checked = Date.now();
  if (mongoose.connection.readyState !== 1) {
    enabled = process.env.MOD_APPS_ENABLED === 'true';
    return enabled;
  }
  try {
    const doc = await Setting.findOne({ key: 'modApps' }).lean();
    enabled = doc ? doc.value === true : process.env.MOD_APPS_ENABLED === 'true';
  } catch {
    // Keep last known state when DB is temporarily unavailable
  }
  return enabled;
}

function isEnabledSync() {
  return enabled;
}

function setForTest(val) {
  enabled = !!val;
  checked = Date.now();
}

async function middleware(req, res, next) {
  const on = await refresh();
  res.locals.modApps = on;
  if (on) {
    if (req.path === '/api/ads/config') return res.json({ adsense: null, mods: { mode: 'none', wait: 5, custom: null } });
    return next();
  }
  if (/^\/(api\/apps|apps)(\/|$)/.test(req.path)) return res.status(404).json({ error: 'Not found.' });
  if (req.path === '/apps.js') return res.type('application/javascript').send('/* Mod Apps disabled */');
  next();
}

module.exports = { middleware, refresh, isEnabledSync, setForTest };
