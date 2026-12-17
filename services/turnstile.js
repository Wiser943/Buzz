// Cloudflare Turnstile (free bot check). Set TURNSTILE_SITE_KEY and TURNSTILE_SECRET. Without them everything works as before.
const enabled = () => !!(process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET);
async function verify(token, ip) {
  if (!enabled()) return true;
  if (!token) return false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET, response: String(token), remoteip: ip || '' }), signal: AbortSignal.timeout(8000) });
    return !!(await r.json()).success;
  } catch (e) { console.warn('[turnstile] could not reach Cloudflare, letting the request through:', e.message); return true; }
}
const human = async (req, res, next) => { if (!enabled() || (await verify(req.body && req.body.cfToken, req.ip))) return next(); res.status(400).json({ error: 'Please complete the human check and try again.' }); };
module.exports = { enabled, verify, human };
