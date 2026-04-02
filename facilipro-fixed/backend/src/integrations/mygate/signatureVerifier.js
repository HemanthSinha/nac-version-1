/**
 * src/integrations/mygate/signatureVerifier.js
 *
 * Verifies the X-MyGate-Signature header using HMAC-SHA256.
 * Uses crypto.timingSafeEqual to prevent timing attacks.
 *
 * Signature format: "sha256=<hex>" (same as GitHub webhooks)
 * or bare "<hex>" — both are handled.
 *
 * IMPORTANT: req.body must still be a raw Buffer at this point.
 * This middleware must run BEFORE JSON.parse().
 */
const crypto = require('crypto');
const logger = require('../../logger');

function verifySignature(req, res, next) {
  const signature = req.headers['x-mygate-signature'];

  if (!signature) {
    logger.warn({ ip: req.ip }, 'HMAC mismatch — missing X-MyGate-Signature header');
    return res.status(401).json({ error: 'Missing X-MyGate-Signature header' });
  }

  const secret = process.env.MYGATE_WEBHOOK_SECRET;
  if (!secret) {
    logger.error('MYGATE_WEBHOOK_SECRET is not set — cannot verify webhook');
    return res.status(500).json({ error: 'Webhook secret not configured on server' });
  }

  // req.body is a raw Buffer here (express.raw() was used upstream)
  const computed = crypto
    .createHmac('sha256', secret)
    .update(req.body)       // raw Buffer — no JSON.parse yet
    .digest('hex');

  // Strip "sha256=" prefix if present
  const expected = signature.startsWith('sha256=')
    ? signature.slice(7)
    : signature;

  // Timing-safe comparison
  let valid = false;
  try {
    const computedBuf = Buffer.from(computed, 'hex');
    const expectedBuf = Buffer.from(expected, 'hex');
    valid = computedBuf.length === expectedBuf.length &&
            crypto.timingSafeEqual(computedBuf, expectedBuf);
  } catch {
    valid = false;
  }

  if (!valid) {
    logger.warn({ ip: req.ip }, 'HMAC mismatch — signature verification failed');
    return res.status(401).json({ error: 'Signature mismatch' });
  }

  next();
}

module.exports = { verifySignature };
