/**
 * src/services/mygate/handlers/visitorExit.js
 *
 * Handles VISITOR_EXIT events.
 *
 * Matching logic (spec Section 6.4 + v1.1 B5):
 *   1. Match by mygate_pass_id if present (most reliable)
 *   2. Fall back to visitor_name + visitor_phone + same calendar day
 *   3. If no open entry found → create orphan exit row (entry_at=NULL)
 *
 * v1.1 B5: VISITOR_EXIT before VISITOR_ENTRY creates two separate visitor_log
 * rows — no automatic reconciliation without a pass ID.
 *
 * RULE (A2): dbClient passed through — no pool.query() calls inside.
 */
const logger = require('../../../logger');

/**
 * @param {object} event    - Full parsed webhook body
 * @param {object} dbClient - Active pg client (inside BEGIN transaction)
 */
async function handleVisitorExit(event, dbClient) {
  const { event_id, occurred_at, gate_id, gate_name, society_id, payload } = event;
  const { visitor_name, visitor_phone, visitor_type, mygate_pass_id } = payload;

  const exitTs = new Date(occurred_at).toISOString();

  // Idempotency: check by exit_event_id
  const { rows: dup } = await dbClient.query(
    `SELECT id FROM visitor_logs WHERE exit_event_id = $1 LIMIT 1`,
    [event_id]
  );
  if (dup.length) {
    logger.debug({ event_id }, 'VISITOR_EXIT already processed — skipping');
    return;
  }

  // Find the most recent open visitor_log to close
  let matchQuery, matchParams;

  if (mygate_pass_id) {
    // Prefer pass-ID match (reliable, works across days)
    matchQuery  = `SELECT id FROM visitor_logs
                   WHERE mygate_pass_id = $1
                     AND exit_at IS NULL
                   ORDER BY entry_at DESC NULLS LAST
                   LIMIT 1`;
    matchParams = [mygate_pass_id];
  } else {
    // Fall back to name + phone + same UTC date
    matchQuery  = `SELECT id FROM visitor_logs
                   WHERE visitor_name  = $1
                     AND (visitor_phone = $2 OR visitor_phone IS NULL)
                     AND exit_at IS NULL
                     AND entry_at::date = $3::date
                   ORDER BY entry_at DESC
                   LIMIT 1`;
    matchParams = [visitor_name, visitor_phone || null, exitTs];
  }

  const { rows: logRows } = await dbClient.query(matchQuery, matchParams);

  if (logRows.length) {
    // Close the open visitor_log
    await dbClient.query(
      `UPDATE visitor_logs
       SET exit_at       = $1,
           exit_event_id = $2,
           status        = 'exited'
       WHERE id = $3`,
      [exitTs, event_id, logRows[0].id]
    );
    logger.info({ event_id, visitor_name, gate_id }, 'VISITOR_EXIT processed — matched to entry');
  } else {
    // No matching open entry — create orphan exit record (v1.1 B5)
    await dbClient.query(
      `INSERT INTO visitor_logs
         (exit_event_id,
          visitor_name, visitor_phone, visitor_type,
          society_id, gate_id, gate_name,
          mygate_pass_id,
          exit_at, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'exited')`,
      [
        event_id,
        visitor_name, visitor_phone || null, visitor_type,
        society_id, gate_id, gate_name || null,
        mygate_pass_id || null,
        exitTs,
      ]
    );
    logger.warn({ event_id, visitor_name, gate_id }, 'VISITOR_EXIT orphan — no matching entry found');
  }
}

module.exports = { handleVisitorExit };
