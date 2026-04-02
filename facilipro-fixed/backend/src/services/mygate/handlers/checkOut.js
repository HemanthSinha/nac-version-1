/**
 * src/services/mygate/handlers/checkOut.js
 *
 * Handles CHECK_OUT events from MyGate.
 *
 * Steps:
 *   1. Resolve employee from mygate_user_id
 *   2. Handler-level idempotency check (Layer 3)
 *   3. Find most recent open session (check_out IS NULL)
 *   4a. If open session found → close it, recalc minutes, create technician visit
 *   4b. If no open session → create orphan row (check_in=NULL, orphan_checkout=TRUE)
 *
 * v1.1 B3: Second CHECK_OUT on the same day (different event_id) creates an orphan.
 *
 * RULE (A2): dbClient passed through — no pool.query() calls inside.
 */
const logger = require('../../../logger');
const { recalcTotalMinutes }        = require('../helpers/recalcMinutes');
const { maybeCreateTechnicianVisit } = require('../helpers/technicianVisit');

/**
 * @param {object} event    - Full parsed webhook body
 * @param {object} dbClient - Active pg client (inside BEGIN transaction)
 */
async function handleCheckOut(event, dbClient) {
  const { event_id, occurred_at, gate_id, gate_name, payload } = event;
  const {
    mygate_user_id,
    verification_type = 'unknown',
    verified = true,
    direction,
  } = payload;

  // Direction guard — spec requires 'exit' on CHECK_OUT
  if (direction && direction !== 'exit') {
    logger.warn({ event_id, direction }, 'CHECK_OUT received with direction != exit — skipping');
    return;
  }

  // Step 1: Resolve employee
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

  const employee_id  = mapping[0].employee_id;
  const checkOutTs   = new Date(occurred_at);
  const dateStr      = checkOutTs.toISOString().split('T')[0];

  // Step 2: Handler-level idempotency (Layer 3)
  // A CHECK_OUT is already processed if a session exists with this event_id AND check_out set
  const { rows: existing } = await dbClient.query(
    `SELECT id FROM attendance_sessions
     WHERE mygate_event_id = $1 AND check_out IS NOT NULL
     LIMIT 1`,
    [event_id]
  );
  if (existing.length) {
    logger.debug({ event_id }, 'CHECK_OUT already processed — skipping (handler idempotency check)');
    return;
  }

  // Step 3: Find the most recent OPEN session for this employee today
  const { rows: openSession } = await dbClient.query(
    `SELECT s.id, s.attendance_id
     FROM attendance_sessions s
     WHERE s.employee_id = $1
       AND s.date        = $2
       AND s.check_out IS NULL
     ORDER BY s.check_in DESC NULLS LAST
     LIMIT 1`,
    [employee_id, dateStr]
  );

  if (!openSession.length) {
    // Step 4b: No open session — create orphan checkout row (v1.1 B1, B3)
    const { rows: attRows } = await dbClient.query(
      `INSERT INTO attendance (employee_id, date, status, source)
       VALUES ($1, $2, 'Present', 'mygate')
       ON CONFLICT (employee_id, date) DO UPDATE
         SET status = attendance.status
       RETURNING id`,
      [employee_id, dateStr]
    );

    await dbClient.query(
      `INSERT INTO attendance_sessions
         (attendance_id, employee_id, date,
          check_in, check_out,
          gate_id, gate_name, verification_method, verified,
          source, mygate_event_id, orphan_checkout)
       VALUES ($1, $2, $3, NULL, $4, $5, $6, $7, $8, 'mygate', $9, TRUE)`,
      [
        attRows[0].id, employee_id, dateStr,
        checkOutTs,
        gate_id, gate_name || null,
        verification_type, verified,
        event_id,
      ]
    );

    // total_minutes not recalculated — check_in IS NULL, nothing to compute
    logger.warn({ event_id, employee_id, gate_id }, 'CHECK_OUT with no open session — orphan row created');
    return;
  }

  const session      = openSession[0];
  const attendance_id = session.attendance_id;

  // Step 4a: Close the open session
  await dbClient.query(
    `UPDATE attendance_sessions
     SET check_out           = $1,
         gate_id             = COALESCE(gate_id, $2),
         gate_name           = COALESCE(gate_name, $3),
         mygate_event_id     = CASE WHEN mygate_event_id IS NULL THEN $4 ELSE mygate_event_id END,
         verification_method = COALESCE(verification_method, $5),
         verified            = COALESCE(verified, $6)
     WHERE id = $7`,
    [checkOutTs, gate_id, gate_name || null, event_id, verification_type, verified, session.id]
  );

  // Step 5: Recompute total_minutes on the parent attendance row
  await recalcTotalMinutes(dbClient, attendance_id);

  // Step 6: Create gate-verified technician visit if employee has active work order
  await maybeCreateTechnicianVisit(dbClient, employee_id, session.id, checkOutTs, dateStr);

  logger.info({ event_id, employee_id, gate_id, occurred_at }, 'CHECK_OUT processed');
}

module.exports = { handleCheckOut };
