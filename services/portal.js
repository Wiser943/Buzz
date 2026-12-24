// The admin portal signs in as a dedicated internal account ("Site Admin"). It is never a real member,
// so it is kept out of public feeds, trending, suggested people and search.
const User = require('../models/User');
const EMAIL = 'portal-admin@buzzer.internal';
let cache = { id: null, at: 0 };
async function portalId() {
  if (Date.now() - cache.at < 60000) return cache.id;
  const u = await User.findOne({ email: EMAIL }).select('_id').lean();
  cache = { id: u ? u._id : null, at: Date.now() };
  return cache.id;
}
// Returns the given ids plus the portal account (when it exists).
async function withPortal(ids = []) { const p = await portalId(); return p ? [...ids, p] : ids; }
module.exports = { portalId, withPortal, PORTAL_EMAIL: EMAIL };
