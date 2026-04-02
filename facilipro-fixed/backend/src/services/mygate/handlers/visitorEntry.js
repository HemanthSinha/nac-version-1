/**
 * src/services/mygate/handlers/visitorEntry.js
 *
 * Handles VISITOR_ENTRY events.
 * Creates a visitor_logs row with entry_at set, exit_at NULL, status='inside'.
 *
 * client_id is resolved from clients.mygate_society_id → society_id mapping.
 * If no client maps to this society_id, client_id is stored as NULL.
 *
 * RULE (A2): dbClient passed through — no pool.query() calls inside.
 */
const logger = require('../../../logger');

/**
 * @param {object} event    - Full parsed webhook body
 * @param {object} dbClient - Active pg client (inside BEGIN transaction)
 */
async function handleVisitorEntry(event, dbClient) {
  const { event_id, occurred_at, gate_id, gate_name, society_id, payload } = event;
  const {
    visitor_name, visitor_phone, visitor_type,
    host_flat_id, host_name, purpose, vehicle_number,
    photo_url, mygate_pass_id, approved_by,
  } = payload;

  // Idempotency: check if a row for this entry_event_id already exists
  const { rows: dup } = await dbClient.query(
    `SELECT id FROM visitor_logs WHERE entry_event_id = $1 LIMIT 1`,
    [event_id]
  );
  if (dup.length) {
    logger.debug({ event_id }, 'VISITOR_ENTRY already processed — skipping');
    return;
  }

  // Resolve client_id from society_id via clients.mygate_society_id
  const { rows: clientRows } = await dbClient.query(
    `SELECT id FROM clients WHERE mygate_society_id = $1 LIMIT 1`,
    [society_id]
  );
  const client_id = clientRows.length ? clientRows[0].id : null;

  await dbClient.query(
    `INSERT INTO visitor_logs
       (entry_event_id, client_id,
        visitor_name, visitor_phone, visitor_type,
        society_id, gate_id, gate_name,
        host_flat_id, host_name, purpose,
        vehicle_number, photo_url, mygate_pass_id, approved_by,
        entry_at, status)
     VALUES
       ($1,  $2,
        $3,  $4,  $5,
        $6,  $7,  $8,
        $9,  $10, $11,
        $12, $13, $14, $15,
        $16, 'inside')`,
    [
      event_id, client_id,
      visitor_name, visitor_phone || null, visitor_type,
      society_id, gate_id, gate_name || null,
      host_flat_id || null, host_name || null, purpose || null,
      vehicle_number || null, photo_url || null,
      mygate_pass_id || null, approved_by || null,
      new Date(occurred_at).toISOString(),
    ]
  );

  logger.info({ event_id, visitor_name, visitor_type, gate_id }, 'VISITOR_ENTRY processed');
}

module.exports = { handleVisitorEntry };
