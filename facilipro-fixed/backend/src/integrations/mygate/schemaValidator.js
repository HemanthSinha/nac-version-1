/**
 * src/integrations/mygate/schemaValidator.js
 *
 * Validates the outer envelope fields present in every MyGate event.
 * Does NOT validate payload internals — that is the event processor's job.
 *
 * Returns 422 with structured errors array if any field is invalid.
 */
const logger = require('../../logger');

const ALLOWED_EVENT_TYPES = ['CHECK_IN', 'CHECK_OUT', 'VISITOR_ENTRY', 'VISITOR_EXIT'];

function validateEnvelope(req, res, next) {
  const { event_id, event_type, occurred_at, society_id, gate_id, payload } = req.body;
  const errors = [];

  if (!event_id || typeof event_id !== 'string' || event_id.trim() === '')
    errors.push({ field: 'event_id', message: 'Required non-empty string' });

  if (!ALLOWED_EVENT_TYPES.includes(event_type))
    errors.push({ field: 'event_type', message: `Must be one of: ${ALLOWED_EVENT_TYPES.join(', ')}` });

  if (!occurred_at || isNaN(new Date(occurred_at).getTime()))
    errors.push({ field: 'occurred_at', message: 'Must be a valid ISO-8601 timestamp' });

  if (!society_id || typeof society_id !== 'string' || society_id.trim() === '')
    errors.push({ field: 'society_id', message: 'Required non-empty string' });

  if (!gate_id || typeof gate_id !== 'string' || gate_id.trim() === '')
    errors.push({ field: 'gate_id', message: 'Required non-empty string' });

  if (!payload || typeof payload !== 'object' || Array.isArray(payload))
    errors.push({ field: 'payload', message: 'Must be a non-array object' });

  if (errors.length) {
    logger.warn({ event_id: req.body?.event_id, errors }, 'Invalid payload — schema validation failed');
    return res.status(422).json({ errors });
  }

  next();
}

module.exports = { validateEnvelope };
