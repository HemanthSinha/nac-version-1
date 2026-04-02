/**
 * src/services/mygate/eventProcessor.js
 *
 * Stage 4 of the pipeline: dispatches parsed webhook bodies to the correct handler.
 *
 * All handlers receive:
 *   - event: the full parsed webhook body
 *   - dbClient: the active pg client (already inside a BEGIN transaction)
 *
 * RULE (A2): dbClient is threaded through — handlers must NOT call pool.query().
 */
const logger = require('../../logger');
const { handleCheckIn }      = require('./handlers/checkIn');
const { handleCheckOut }     = require('./handlers/checkOut');
const { handleVisitorEntry } = require('./handlers/visitorEntry');
const { handleVisitorExit }  = require('./handlers/visitorExit');

/**
 * @param {object} event    - Full parsed webhook body
 * @param {object} dbClient - Active pg client (inside BEGIN transaction)
 */
async function processEvent(event, dbClient) {
  const { event_type, event_id } = event;

  logger.debug({ event_id, event_type }, 'Processing event');

  switch (event_type) {
    case 'CHECK_IN':
      return handleCheckIn(event, dbClient);
    case 'CHECK_OUT':
      return handleCheckOut(event, dbClient);
    case 'VISITOR_ENTRY':
      return handleVisitorEntry(event, dbClient);
    case 'VISITOR_EXIT':
      return handleVisitorExit(event, dbClient);
    default:
      // Should never reach here — schemaValidator guards this
      throw new Error(`Unknown event_type: ${event_type}`);
  }
}

module.exports = { processEvent };
