/**
 * src/services/mygate/rawStore.js
 *
 * Stage 3 of the pipeline: raw INSERT into mygate_events.
 *
 * v1.1 Correction (A1): Uses DO NOTHING + explicit rowCount === 0 check.
 * DO NOT use DO UPDATE here — it always returns rowCount=1 making
 * duplicate detection unreliable. DO NOTHING returns rowCount=0 on conflict.
 *
 * Layered idempotency defence:
 *   Layer 1 (this file)   — DB UNIQUE constraint + DO NOTHING
 *   Layer 2 (processor)   — mygate_event_id check before handler runs
 *   Layer 3 (each handler)— handler-level mygate_event_id guard
 *
 * RULE (A2): All DB access uses the passed dbClient — never pool.query().
 */
const logger = require('../../logger');

/**
 * @param {object} dbClient - Active pg client (inside BEGIN transaction)
 * @param {object} body     - Parsed webhook body
 * @returns {{ isDuplicate: boolean }}
 */
async function storeRawEvent(dbClient, body) {
  const { event_id, event_type, occurred_at, society_id, gate_id, gate_name } = body;

  // Step 1: INSERT with DO NOTHING — rowCount is 0 on duplicate, 1 on insert
  const { rowCount } = await dbClient.query(
    `INSERT INTO mygate_events
       (event_id, event_type, occurred_at, society_id, gate_id, gate_name, raw_payload)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (event_id) DO NOTHING`,
    [
      event_id,
      event_type,
      new Date(occurred_at).toISOString(),
      society_id,
      gate_id,
      gate_name ?? null,
      body,
    ]
  );

  if (rowCount === 0) {
    // Step 2: Increment duplicate counter — separate UPDATE after DO NOTHING
    // (cannot do this inside the DO NOTHING clause — it is ignored on conflict)
    await dbClient.query(
      `UPDATE mygate_events
       SET duplicate_count = duplicate_count + 1
       WHERE event_id = $1`,
      [event_id]
    );

    logger.info({ event_id, duplicate_count: '++' }, 'Duplicate event received');
    return { isDuplicate: true };
  }

  return { isDuplicate: false };
}

module.exports = { storeRawEvent };
