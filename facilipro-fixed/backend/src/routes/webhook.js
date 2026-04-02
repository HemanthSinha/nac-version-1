/**
 * src/routes/webhook.js
 *
 * POST /api/webhooks/mygate
 *
 * CRITICAL: This route uses express.raw() — it must be mounted in index.js
 * BEFORE the global express.json() middleware. The raw Buffer body is
 * required for HMAC-SHA256 signature verification.
 *
 * Pipeline:
 *   express.raw()     → req.body is Buffer
 *   verifySignature   → HMAC-SHA256 check (reads raw Buffer)
 *   JSON.parse        → req.body becomes object
 *   validateEnvelope  → checks event_id, event_type, occurred_at, etc.
 *   handleMyGateEvent → ACKs 200, detaches async processing
 */
const express             = require('express');
const { verifySignature } = require('../integrations/mygate/signatureVerifier');
const { validateEnvelope }= require('../integrations/mygate/schemaValidator');
const { handleMyGateEvent }= require('../controllers/webhookController');

const router = express.Router();

router.post(
  '/mygate',

  // Step 1: Capture raw body as Buffer for HMAC verification
  express.raw({ type: 'application/json' }),

  // Step 2: Verify HMAC-SHA256 signature against raw Buffer
  verifySignature,

  // Step 3: Parse the now-verified Buffer into JSON
  (req, res, next) => {
    try {
      req.body = JSON.parse(req.body.toString('utf8'));
    } catch {
      return res.status(400).json({ error: 'Invalid JSON body' });
    }
    next();
  },

  // Step 4: Validate envelope fields
  validateEnvelope,

  // Step 5: ACK immediately + async processing
  handleMyGateEvent
);

module.exports = router;
