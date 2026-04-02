/**
 * src/services/mygate/helpers/lateDetection.js
 *
 * Compares the employee's check-in time against the client site's shift start time.
 * Comparison is done in PostgreSQL using AT TIME ZONE — no JS timezone math.
 *
 * Shift start and timezone are read from the employee's designated_client_id.
 * If no client is designated, defaults apply: 09:00 Asia/Dubai.
 *
 * RULE (A2): Receives dbClient — never calls pool.query() internally.
 */

/**
 * @param {object}   dbClient      - Active pg client
 * @param {number}   attendance_id - Parent attendance row PK
 * @param {string}   employee_id   - Employee ID (VARCHAR)
 * @param {Date}     checkInTs     - JS Date of the check-in event
 */
async function applyLateStatus(dbClient, attendance_id, employee_id, checkInTs) {
  // Fetch client shift config via the employee's designated_client_id
  const { rows } = await dbClient.query(
    `SELECT
       COALESCE(c.shift_start_time, '09:00:00') AS shift_start_time,
       COALESCE(c.site_timezone,    'Asia/Dubai') AS site_timezone
     FROM employees e
     LEFT JOIN clients c ON c.id = e.designated_client_id
     WHERE e.id = $1`,
    [employee_id]
  );

  const shiftStart = rows[0]?.shift_start_time || '09:00:00';
  const tz         = rows[0]?.site_timezone    || 'Asia/Dubai';

  // Compare check_in time in site's timezone against shift start
  const { rows: lateCheck } = await dbClient.query(
    `SELECT ($1::TIMESTAMPTZ AT TIME ZONE $2)::TIME > $3::TIME AS is_late`,
    [checkInTs.toISOString(), tz, shiftStart]
  );

  if (lateCheck[0]?.is_late) {
    // Only mark Late if currently Present (do not overwrite Absent/On Leave)
    await dbClient.query(
      `UPDATE attendance SET status = 'Late'
       WHERE id = $1 AND status = 'Present'`,
      [attendance_id]
    );
  }
}

module.exports = { applyLateStatus };
