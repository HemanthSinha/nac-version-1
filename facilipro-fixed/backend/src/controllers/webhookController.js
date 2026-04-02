/**
 * src/controllers/webhookController.js
 *
 * Handles POST /api/webhooks/mygate.
 *
 * Processing model: Option A (Inline with Async Safety Net) from spec Section C1.
 * - Responds 200 immediately before any DB work.
 * - Detaches processing via setImmediate to avoid blocking the HTTP response.
 *
 * v1.1 Corrections applied:
 *   A1: rawStore uses DO NOTHING + explicit rowCount check (not DO UPDATE)
 *   A2: On ROLLBACK, a fresh errClient is acquired for the error write
 *       (the rolled-back dbClient is in an aborted-tx state and unusable)
 *
 * Society whitelist: controlled via MYGATE_SOCIETY_WHITELIST env var (comma-separated).
 */
const pool           = require('../db/pool');
const { storeRawEvent } = require('../services/mygate/rawStore');
const eventProcessor = require('../services/mygate/eventProcessor');
const logger         = require('../logger');

/**
 * Main webhook entry point.
 * Responds 200 immediately, then processes asynchronously.
 */
async function handleMyGateEvent(req, res) {
  const { event_id, event_type, society_id } = req.body;

  // Optional society ID whitelist — reject unknown societies before 200 ACK
  const whitelist = (process.env.MYGATE_SOCIETY_WHITELIST || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

  if (whitelist.length && !whitelist.includes(society_id)) {
    logger.warn({ event_id, society_id }, 'Rejected — society_id not in whitelist');
    return res.status(403).json({ error: 'society_id not in whitelist' });
  }

  // ACK immediately — MyGate expects a fast 200
  res.status(200).json({ status: 'received', event_id });

  // Detach processing from HTTP response lifecycle
  setImmediate(() => processWebhookAsync(req.body).catch(err => {
    logger.error({ event_id, event_type, err: { message: err.message, stack: err.stack } },
      'Webhook processing failed (unhandled)');
  }));
}

/**
 * Runs the full 5-stage pipeline inside a transaction.
 * Exported so it can be called by the reprocess endpoint (spec C3).
 *
 * @param {object} body - Parsed webhook body
 */
async function processWebhookAsync(body) {
  const { event_id, event_type } = body;
  const start = Date.now();

  logger.info({ event_id, event_type, received_at: new Date().toISOString() }, 'Webhook received');

  const dbClient = await pool.connect();
  try {
    await dbClient.query('BEGIN');

    // Stage 3: Raw store — idempotency guard at DB level (v1.1 A1 corrected pattern)
    const { isDuplicate } = await storeRawEvent(dbClient, body);

    if (isDuplicate) {
      // Duplicate events get a silent 200 (already ACK'd above). No domain writes.
      await dbClient.query('COMMIT');
      return;
    }

    // Stages 4–5: Event processor dispatch + domain writes
    await eventProcessor.processEvent(body, dbClient);

    // Mark as processed
    await dbClient.query(
      `UPDATE mygate_events
       SET processed = TRUE, processed_at = NOW()
       WHERE event_id = $1`,
      [event_id]
    );

    await dbClient.query('COMMIT');

    logger.info(
      { event_id, event_type, duration_ms: Date.now() - start },
      'Event processed'
    );

  } catch (err) {
    await dbClient.query('ROLLBACK');

    logger.error(
      { event_id, event_type, err: { message: err.message, stack: err.stack } },
      'Processing failed'
    );

    // v1.1 A2: After ROLLBACK the dbClient is in an aborted-tx state.
    // Acquire a FRESH client for the error write — never reuse dbClient here.
    const errClient = await pool.connect();
    try {
      await errClient.query(
        `UPDATE mygate_events
         SET processing_error = $1, processed = FALSE
         WHERE event_id = $2`,
        [err.message.slice(0, 2000), event_id]
      );
    } finally {
      errClient.release();
    }

    throw err; // re-throw so the setImmediate catch can log it
  } finally {
    dbClient.release();
  }
}

module.exports = { handleMyGateEvent, processWebhookAsync };
