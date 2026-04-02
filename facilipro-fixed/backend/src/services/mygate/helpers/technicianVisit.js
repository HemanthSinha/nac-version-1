/**
 * src/services/mygate/helpers/technicianVisit.js
 *
 * Called at the end of handleCheckOut to create a gate-verified technician_site_visit.
 * Links the closed attendance session to the most relevant active work order.
 *
 * Matching priority (spec Section 8.1):
 *   1. Work order linked to this employee + active on the same date
 *   2. Most recently updated work order if multiple active ones exist
 *   3. work_order_id = NULL if no active work order found (manager links later)
 *
 * A visit record is always created regardless of work order match.
 * Duplicate guard: checks attendance_session_id to prevent double-creation.
 *
 * RULE (A2): Receives dbClient — never calls pool.query() internally.
 */

/**
 * @param {object} dbClient    - Active pg client (inside transaction)
 * @param {string} employee_id - Employee VARCHAR ID
 * @param {number} session_id  - attendance_sessions.id of the just-closed session
 * @param {Date}   checkOutTs  - JS Date of the checkout event
 * @param {string} dateStr     - 'YYYY-MM-DD' string (UTC)
 */
async function maybeCreateTechnicianVisit(dbClient, employee_id, session_id, checkOutTs, dateStr) {
  // Retrieve the session's check_in and gate info
  const { rows: sessionRows } = await dbClient.query(
    `SELECT check_in, gate_id, gate_name
     FROM attendance_sessions
     WHERE id = $1`,
    [session_id]
  );

  // Skip if session not found or is an orphan (check_in IS NULL)
  if (!sessionRows.length || !sessionRows[0].check_in) return;

  const { check_in, gate_id, gate_name } = sessionRows[0];

  // Get employee's designated client
  const { rows: empRows } = await dbClient.query(
    `SELECT designated_client_id FROM employees WHERE id = $1`,
    [employee_id]
  );
  const client_id = empRows[0]?.designated_client_id || null;

  // Find most recently updated active work order for this employee today
  const { rows: woRows } = await dbClient.query(
    `SELECT id FROM work_orders
     WHERE technician_id = $1
       AND status IN ('Assigned', 'In Progress')
       AND (start_date IS NULL OR start_date <= $2)
       AND (completion_date IS NULL OR completion_date >= $2)
     ORDER BY updated_at DESC
     LIMIT 1`,
    [employee_id, dateStr]
  );
  const work_order_id = woRows.length ? woRows[0].id : null;

  // Get society_id from the client record
  const { rows: cltRows } = await dbClient.query(
    `SELECT COALESCE(mygate_society_id, id::TEXT) AS society_id
     FROM clients WHERE id = $1`,
    [client_id]
  );
  const society_id = cltRows[0]?.society_id || 'UNKNOWN';

  // Idempotency: skip if a visit for this session already exists
  const { rows: dupCheck } = await dbClient.query(
    `SELECT id FROM technician_site_visits WHERE attendance_session_id = $1`,
    [session_id]
  );
  if (dupCheck.length) return;

  await dbClient.query(
    `INSERT INTO technician_site_visits
       (employee_id, attendance_session_id, work_order_id, client_id,
        society_id, gate_id, gate_name, arrived_at, departed_at, visit_source)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'attendance')`,
    [
      employee_id, session_id, work_order_id, client_id,
      society_id, gate_id, gate_name || null, check_in, checkOutTs,
    ]
  );
}

module.exports = { maybeCreateTechnicianVisit };
