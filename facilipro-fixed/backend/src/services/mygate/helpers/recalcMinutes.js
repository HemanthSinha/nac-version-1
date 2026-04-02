/**
 * src/services/mygate/helpers/recalcMinutes.js
 *
 * Recomputes total_minutes on the parent attendance row after any session change.
 * Calculation is done entirely in PostgreSQL to avoid JS timezone arithmetic errors.
 *
 * Only fully closed sessions contribute (check_in IS NOT NULL AND check_out IS NOT NULL).
 * Orphan rows (check_in IS NULL) and open sessions are excluded from the sum.
 *
 * RULE (A2): Receives dbClient — never calls pool.query() internally.
 */

/**
 * @param {object} dbClient     - Active pg client (inside transaction)
 * @param {number} attendance_id - PK of the attendance row to update
 */
async function recalcTotalMinutes(dbClient, attendance_id) {
  await dbClient.query(
    `UPDATE attendance SET
       total_minutes = (
         SELECT COALESCE(
           SUM(EXTRACT(EPOCH FROM (check_out - check_in)) / 60)::INTEGER,
           0
         )
         FROM attendance_sessions
         WHERE attendance_id = $1
           AND check_in  IS NOT NULL
           AND check_out IS NOT NULL
       )
     WHERE id = $1`,
    [attendance_id]
  );
}

module.exports = { recalcTotalMinutes };
