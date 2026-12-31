// Baseline HTTP security headers (zero extra dependencies).
// Tuned so Buzzer's existing UI, Google Fonts, Turnstile, AdSense, S3/ImgBB media, and WebRTC continue working.
function buildCsp() {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "form-action 'self' https://checkout.paystack.com",
    "script-src 'self' 'unsafe-inline' https://pagead2.googlesyndication.com https://challenges.cloudflare.com https://partner.googleadservices.com https://www.googletagservices.com https://tpc.googlesyndication.com https://adservice.google.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https: http:",
    "media-src 'self' data: blob: https: http:",
    "connect-src 'self' https: wss: ws:",
    "frame-src 'self' https://challenges.cloudflare.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://www.google.com https://checkout.paystack.com https://archive.org",
    "worker-src 'self' blob:"
  ].join('; ');
}

const CSP = buildCsp();

module.exports = function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(), payment=(self)');
  if (process.env.CSP_MODE !== 'off') {
    const header = process.env.CSP_MODE === 'report-only' ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy';
    res.setHeader(header, CSP);
  }
  if (req.secure || req.get('x-forwarded-proto') === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
  next();
};
module.exports.buildCsp = buildCsp;
