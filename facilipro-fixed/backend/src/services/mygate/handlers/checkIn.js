/**
 * src/services/mygate/handlers/checkIn.js
 *
 * Handles CHECK_IN events from MyGate.
 *
 * Steps:
 *   1. Resolve employee from mygate_user_id mapping
 *   2. Handler-level idempotency check (Layer 3 of 3)
 *   3. Orphan back-fill (v1.1 B1) — CHECK_OUT arrived before CHECK_IN
 *   4. Upsert parent attendance row
 *   5. Insert new attendance_sessions row
 *   6. Apply late detection
 *
 * RULE (A2): dbClient passed through — no pool.query() calls inside.
 */
const logger = require('../../../logger');
const { recalcTotalMinutes } = require('../helpers/recalcMinutes');
const { applyLateStatus }    = require('../helpers/lateDetection');

/**
 * @param {object} event    - Full parsed webhook body
 * @param {object} dbClient - Active pg client (inside BEGIN transaction)
 */
async function handleCheckIn(event, dbClient) {
  const { event_id, occurred_at, gate_id, gate_name, payload } = event;
  const {
    mygate_user_id,
    verification_type = 'unknown',
    verified = true,
    direction,
  } = payload;

  // Direction guard — spec requires 'entry' on CHECK_IN
  if (direction && direction !== 'entry') {
    logger.warn({ event_id, direction }, 'CHECK_IN received with direction != entry — skipping');
    return;
  }

  // Step 1: Resolve employee from MyGate user ID
  const { rows: mapping } = await dbClient.query(
    `SELECT employee_id FROM employee_mygate_mapping
     WHERE mygate_user_id = $1 AND is_active = TRUE`,
    [mygate_user_id]
  );

  if (!mapping.length) {
    await dbClient.query(
      `UPDATE mygate_events SET unmapped = TRUE WHERE event_id = $1`,
      [event_id]
    );
    logger.warn({ event_id, mygate_user_id }, 'Unmapped user — no employee mapping found');
    return;
  }

  const employee_id = mapping[0].employee_id;
  const checkInTs   = new Date(occurred_at);
  const dateStr     = checkInTs.toISOString().split('T')[0]; // YYYY-MM-DD in UTC

  // Step 2: Handler-level idempotency (Layer 3) — check for existing session with this event_id
  const { rows: existing } = await dbClient.query(
    `SELECT id FROM attendance_sessions WHERE mygate_event_id = $1 LIMIT 1`,
    [event_id]
  );
  if (existing.length) {
    logger.debug({ event_id }, 'CHECK_IN already processed — skipping (handler idempotency check)');
    return;
  }

  // Step 3: Orphan back-fill (v1.1 B1)
  // If a CHECK_OUT arrived before this CHECK_IN, an orphan row exists with check_in=NULL.
  const { rows: orphan } = await dbClient.query(
    `SELECT id, attendance_id FROM attendance_sessions
     WHERE employee_id = $1
       AND date = $2
       AND check_in IS NULL
       AND orphan_checkout = TRUE
     ORDER BY check_out ASC
     LIMIT 1`,
    [employee_id, dateStr]
  );

  if (orphan.length) {
    // Back-fill: set check_in on the orphan row and clear the flag
    await dbClient.query(
      `UPDATE attendance_sessions
       SET check_in        = $1,
           orphan_checkout = FALSE,
           mygate_event_id = CASE WHEN mygate_event_id IS NULL THEN $2 ELSE mygate_event_id END
       WHERE id = $3`,
      [checkInTs, event_id, orphan[0].id]
    );
    await recalcTotalMinutes(dbClient, orphan[0].attendance_id);
    await applyLateStatus(dbClient, orphan[0].attendance_id, employee_id, checkInTs);
    logger.info({ event_id, employee_id, session_id: orphan[0].id }, 'Orphan CHECK_OUT back-filled with CHECK_IN');
    return; // Do NOT create a duplicate session
  }

  // Step 4: Upsert parent attendance row for this date
  const { rows: attRows } = await dbClient.query(
    `INSERT INTO attendance (employee_id, date, status, source, first_mygate_event_id)
     VALUES ($1, $2, 'Present', 'mygate', $3)
     ON CONFLICT (employee_id, date) DO UPDATE
       SET status             = CASE WHEN attendance.status = 'Absent' THEN 'Present' ELSE attendance.status END,
           source             = COALESCE(attendance.source, 'mygate'),
           first_mygate_event_id = COALESCE(attendance.first_mygate_event_id, EXCLUDED.first_mygate_event_id)
     RETURNING id`,
    [employee_id, dateStr, event_id]
  );
  const attendance_id = attRows[0].id;

  // Step 5: Create new attendance session
  await dbClient.query(
    `INSERT INTO attendance_sessions
       (attendance_id, employee_id, date, check_in,
        gate_id, gate_name, verification_method, verified,
        source, mygate_event_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'mygate', $9)`,
    [
      attendance_id, employee_id, dateStr, checkInTs,
      gate_id, gate_name || null,
      verification_type, verified,
      event_id,
    ]
  );

  // Step 6: Late detection — update attendance status if after shift start
  await applyLateStatus(dbClient, attendance_id, employee_id, checkInTs);

  logger.info({ event_id, employee_id, gate_id, occurred_at }, 'CHECK_IN processed');
}

module.exports = { handleCheckIn };
