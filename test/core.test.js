const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const { MemoryStore } = require('../services/store');
const securityHeaders = require('../middleware/securityHeaders');
const rateLimit = require('../middleware/rateLimit');
const gate = require('../services/gate');
const validators = require('../utils/validators');
const { computeStats, extractTrendingTags } = require('../services/aiContext');
const paystack = require('../services/paystack.service');

function mockRes() {
  const headers = {};
  return {
    headers,
    locals: {},
    statusCode: 200,
    body: null,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    getHeader(k) { return headers[k.toLowerCase()]; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    send(b) { this.body = b; return this; },
    type() { return this; },
    end() { this.ended = true; return this; }
  };
}

test('MemoryStore: get/set/ttl/consume/incr', async () => {
  const s = new MemoryStore({ maxKeys: 100, sweepMs: 60000 });
  s.set('a', { ok: true }, 5000);
  assert.deepEqual(s.get('a'), { ok: true });
  assert.deepEqual(s.consume('a'), { ok: true });
  assert.equal(s.consume('a'), null);

  s.set('exp', 'soon', 15);
  await new Promise(r => setTimeout(r, 30));
  assert.equal(s.get('exp'), null);

  assert.equal(s.incr('k', 5000).count, 1);
  assert.equal(s.incr('k', 5000).count, 2);
});

test('securityHeaders: sets baseline headers and HSTS on https', () => {
  const req = { secure: true, get: () => 'https' };
  const res = mockRes();
  let called = false;
  securityHeaders(req, res, () => { called = true; });
  assert.equal(called, true);
  assert.equal(res.getHeader('x-content-type-options'), 'nosniff');
  assert.equal(res.getHeader('x-frame-options'), 'SAMEORIGIN');
  assert.equal(res.getHeader('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.ok(res.getHeader('content-security-policy').includes("default-src 'self'"));
  assert.ok(res.getHeader('strict-transport-security').includes('max-age='));
});

test('rateLimit: blocks requests exceeding max and sets Retry-After', () => {
  const lim = rateLimit({ windowMs: 60000, max: 2, message: 'Slow down' });
  const req = { ip: '1.2.3.4', baseUrl: '/api/test', path: '/x' };
  const r1 = mockRes(), r2 = mockRes(), r3 = mockRes();
  let nextCount = 0;
  lim(req, r1, () => nextCount++);
  lim(req, r2, () => nextCount++);
  lim(req, r3, () => nextCount++);
  assert.equal(nextCount, 2);
  assert.equal(r3.statusCode, 429);
  assert.ok(Number(r3.getHeader('retry-after')) >= 1);
  assert.equal(r3.body.error, 'Slow down');
});

test('gate: cleanly disables /api/apps and /apps when modApps flag is off', async () => {
  gate.setForTest(false);
  const req = { path: '/api/apps/list' };
  const res = mockRes();
  let nextCalled = false;
  await gate.middleware(req, res, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 404);

  const reqJs = { path: '/apps.js' };
  const resJs = mockRes();
  await gate.middleware(reqJs, resJs, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.ok(String(resJs.body).includes('disabled'));

  const reqHome = { path: '/' };
  const resHome = mockRes();
  const origSend = resHome.send;
  await gate.middleware(reqHome, resHome, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
  assert.equal(resHome.send, origSend);
});

test('validators: username and email rules', () => {
  assert.equal(validators.normalizeUsername('  Buzzer_Pro  '), 'buzzer_pro');
  assert.equal(validators.validUsername('buzzer_pro'), true);
  assert.equal(validators.validUsername('ab'), false);
  assert.equal(validators.validUsername('bad name'), false);
  assert.equal(validators.validEmail('fan@buzzer.app'), true);
  assert.equal(validators.validEmail('not-an-email'), false);
});

test('aiContext: computeStats and extractTrendingTags', () => {
  const stats = computeStats([
    { points: 5 },
    { points: 2 },
    { points: 0 },
    { points: 5 },
    { points: null }
  ]);
  assert.equal(stats.totalPredictions, 5);
  assert.equal(stats.settled, 4);
  assert.equal(stats.correct, 3);
  assert.equal(stats.exact, 2);
  assert.equal(stats.totalPoints, 12);
  assert.equal(stats.accuracy, 75);
  assert.equal(stats.streak, 2);

  const tags = extractTrendingTags([
    { text: 'Huge match! #EPL #Arsenal #Arsenal' },
    { text: 'What a goal #epl #SuperEagles' }
  ]);
  assert.equal(tags[0].tag, '#epl');
  assert.equal(tags[0].count, 2);
  assert.equal(tags.length, 3);
});

test('paystack: validSignature verifies HMAC-SHA512 accurately', () => {
  const oldKey = process.env.PAYSTACK_SECRET_KEY;
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_buzzer_secret';
  try {
    const raw = Buffer.from(JSON.stringify({ event: 'charge.success' }));
    const goodSig = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY).update(raw).digest('hex');
    assert.equal(paystack.validSignature(raw, goodSig), true);
    assert.equal(paystack.validSignature(raw, 'bad' + goodSig.slice(3)), false);
    assert.equal(paystack.validSignature(raw, ''), false);
  } finally {
    if (oldKey === undefined) delete process.env.PAYSTACK_SECRET_KEY;
    else process.env.PAYSTACK_SECRET_KEY = oldKey;
  }
});

test('No hardcoded personal admin username or default AdSense IDs remain', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const files = ['server.js', 'routes/admin.js', 'routes/apps.js', 'routes/labs.js', 'routes/learn.js', 'public/admin.js', 'public/stage9.js'];
  for (const rel of files) {
    const content = fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
    assert.equal(content.includes('wiser943'), false, `wiser943 still present in ${rel}`);
    assert.equal(content.includes('wisdomwise419@gmail.com'), false, `hardcoded email still present in ${rel}`);
    assert.equal(content.includes('ca-pub-5905167884273884'), false, `hardcoded AdSense client still present in ${rel}`);
  }
});
