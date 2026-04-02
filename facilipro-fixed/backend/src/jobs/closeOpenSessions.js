/**
 * src/jobs/closeOpenSessions.js
 *
 * Nightly job — runs at 23:55 site-local-time (via cron or external scheduler).
 *
 * Closes every open attendance_sessions row from TODAY where:
 *   - check_out IS NULL
 *   - check_in IS NOT NULL   (orphan rows — check_in IS NULL — are skipped per spec B4 Case 2)
 *   - date = CURRENT_DATE
 *
 * Sets check_out to the site's shift_end_time (from clients table).
 * Defaults: shift_end_time = 18:00, site_timezone = Asia/Dubai.
 * Updates attendance.notes to "Auto-closed: no CHECK_OUT from MyGate".
 * Recalculates total_minutes after each close.
 *
 * Usage:
 *   node src/jobs/closeOpenSessions.js
 *
 * Cron (example):
 *   55 23 * * * node /app/src/jobs/closeOpenSessions.js
 */
require('dotenv').config();

const pool   = require('../db/pool');
const logger = require('../logger');

async function run() {
  const client = await pool.connect();
  let closed = 0;
  let skipped = 0;

  try {
    await client.query('BEGIN');

    // Fetch all open sessions from today — join clients for shift config
    // Only sessions with check_in IS NOT NULL (orphan rows skipped per B4 Case 2)
    const { rows: openSessions } = await client.query(
      `SELECT
         s.id           AS session_id,
         s.attendance_id,
         s.employee_id,
         s.check_in,
         COALESCE(c.site_timezone,  'Asia/Dubai') AS tz,
         COALESCE(c.shift_end_time, '18:00:00')   AS shift_end
       FROM attendance_sessions s
       JOIN attendance a   ON a.id = s.attendance_id
       JOIN employees e    ON e.id = s.employee_id
       LEFT JOIN clients c ON c.id = e.designated_client_id
       WHERE s.check_out IS NULL
         AND s.check_in  IS NOT NULL
         AND s.date = CURRENT_DATE`
    );

    for (const sess of openSessions) {
      // Build the auto-close timestamp: today's shift_end in the site's timezone
      await client.query(
        `UPDATE attendance_sessions
         SET check_out = (CURRENT_DATE || ' ' || $1)::TIMESTAMPTZ AT TIME ZONE $2,
             gate_name = COALESCE(gate_name, 'Auto-closed')
         WHERE id = $3`,
        [sess.shift_end, sess.tz, sess.session_id]
      );

      // Recompute total_minutes on the parent attendance row
      await client.query(
        `UPDATE attendance SET
           total_minutes = (
             SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (check_out - check_in)) / 60)::INTEGER, 0)
             FROM attendance_sessions
             WHERE attendance_id = $1
               AND check_in  IS NOT NULL
               AND check_out IS NOT NULL
           ),
           notes = 'Auto-closed: no CHECK_OUT from MyGate'
         WHERE id = $1`,
        [sess.attendance_id]
      );

      closed++;
    }

    await client.query('COMMIT');

    logger.info(
      { closed, skipped, job: 'closeOpenSessions' },
      `Job complete — ${closed} sessions auto-closed, ${skipped} orphan rows skipped`
    );
    console.log(`[Job] closeOpenSessions: closed=${closed}, skipped=${skipped}`);

  } catch (err) {
    await client.query('ROLLBACK');
    logger.error({ err: { message: err.message, stack: err.stack }, job: 'closeOpenSessions' },
      'closeOpenSessions job failed');
    console.error('[Job] closeOpenSessions failed:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

// Allow direct invocation AND module export for testing
if (require.main === module) {
  run();
}

module.exports = { run };
