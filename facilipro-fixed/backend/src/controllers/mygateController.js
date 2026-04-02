/**
 * src/controllers/mygateController.js
 *
 * Admin-facing MyGate management endpoints (spec Section 9.1):
 *
 *   POST   /api/employees/:id/link-mygate
 *   DELETE /api/employees/:id/link-mygate
 *   GET    /api/mygate/events
 *   GET    /api/mygate/events/unprocessed
 *   POST   /api/mygate/events/:event_id/reprocess    (spec C3)
 *   GET    /api/mygate/unmapped
 *   GET    /api/mygate/health
 *   POST   /api/mygate/sessions/:id/backfill-checkin  (spec B4 Case 2)
 */
const pool                    = require('../db/pool');
const { processWebhookAsync } = require('./webhookController');
const logger                  = require('../logger');

// ─── POST /api/employees/:id/link-mygate ─────────────────────────────────────
async function linkEmployee(req, res, next) {
  try {
    const { id: employee_id }   = req.params;
    const { mygate_user_id, society_id } = req.body;

    if (!mygate_user_id || !society_id)
      return res.status(400).json({ error: 'mygate_user_id and society_id are required' });

    // Check if mygate_user_id is already linked to a different employee
    const { rows: conflict } = await pool.query(
      `SELECT employee_id FROM employee_mygate_mapping
       WHERE mygate_user_id = $1 AND employee_id != $2`,
      [mygate_user_id, employee_id]
    );
    if (conflict.length) {
      return res.status(409).json({
        error: `mygate_user_id ${mygate_user_id} is already linked to employee ${conflict[0].employee_id}`
      });
    }

    const { rows } = await pool.query(
      `INSERT INTO employee_mygate_mapping
         (employee_id, mygate_user_id, society_id, linked_by, is_active)
       VALUES ($1, $2, $3, $4, TRUE)
       ON CONFLICT (employee_id) DO UPDATE
         SET mygate_user_id = EXCLUDED.mygate_user_id,
             society_id     = EXCLUDED.society_id,
             linked_by      = EXCLUDED.linked_by,
             is_active      = TRUE,
             linked_at      = NOW()
       RETURNING employee_id, mygate_user_id, society_id, linked_at`,
      [employee_id, mygate_user_id, society_id, req.user.id]
    );

    logger.info({ employee_id, mygate_user_id, linked_by: req.user.id }, 'Employee linked to MyGate');
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
}

// ─── DELETE /api/employees/:id/link-mygate ────────────────────────────────────
async function unlinkEmployee(req, res, next) {
  try {
    const { id: employee_id } = req.params;
    const { rowCount } = await pool.query(
      `UPDATE employee_mygate_mapping
       SET is_active = FALSE
       WHERE employee_id = $1 AND is_active = TRUE`,
      [employee_id]
    );
    if (!rowCount) return res.status(404).json({ error: 'No active MyGate link found for this employee' });

    logger.info({ employee_id, unlinked_by: req.user.id }, 'Employee unlinked from MyGate');
    res.json({ message: 'MyGate link deactivated', employee_id });
  } catch (err) { next(err); }
}

// ─── GET /api/mygate/events ───────────────────────────────────────────────────
async function listEvents(req, res, next) {
  try {
    const {
      event_type, from, to,
      processed, unmapped,
      orphan,
      page  = 1,
      limit = 50,
    } = req.query;

    const offset     = (parseInt(page) - 1) * parseInt(limit);
    const conditions = [];
    const params     = [];
    let   p          = 1;

    if (event_type) { conditions.push(`event_type = $${p}`);      params.push(event_type); p++; }
    if (from)       { conditions.push(`occurred_at >= $${p}`);     params.push(from);       p++; }
    if (to)         { conditions.push(`occurred_at <= $${p}`);     params.push(to);         p++; }
    if (processed !== undefined)
                    { conditions.push(`processed = $${p}`);        params.push(processed === 'true'); p++; }
    if (unmapped !== undefined)
                    { conditions.push(`unmapped = $${p}`);         params.push(unmapped === 'true');  p++; }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const { rows } = await pool.query(
      `SELECT id, event_id, event_type, occurred_at, society_id,
              gate_id, gate_name, processed, processed_at,
              processing_error, unmapped, duplicate_count, received_at,
              COUNT(*) OVER() AS total_count
       FROM mygate_events
       ${where}
       ORDER BY occurred_at DESC
       LIMIT $${p} OFFSET $${p + 1}`,
      [...params, parseInt(limit), offset]
    );

    const total = rows.length > 0 ? parseInt(rows[0].total_count) : 0;
    res.json({ data: rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) { next(err); }
}

// ─── GET /api/mygate/events/unprocessed ──────────────────────────────────────
async function listUnprocessed(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT id, event_id, event_type, occurred_at, society_id,
              gate_id, processing_error, unmapped, received_at
       FROM mygate_events
       WHERE processed = FALSE AND duplicate_count = 0
       ORDER BY occurred_at ASC`
    );
    res.json({ data: rows, total: rows.length });
  } catch (err) { next(err); }
}

// ─── POST /api/mygate/events/:event_id/reprocess ─────────────────────────────
async function reprocessEvent(req, res, next) {
  try {
    const { event_id } = req.params;

    const { rows } = await pool.query(
      `SELECT raw_payload FROM mygate_events
       WHERE event_id = $1 AND processed = FALSE`,
      [event_id]
    );
    if (!rows.length)
      return res.status(404).json({ error: 'Event not found or already processed' });

    // Re-run via the same async pipeline (idempotency guards protect against double-write)
    processWebhookAsync(rows[0].raw_payload).catch(err => {
      logger.error({ event_id, err: err.message }, 'Reprocess failed');
    });

    res.json({ status: 'reprocessing', event_id });
  } catch (err) { next(err); }
}

// ─── GET /api/mygate/unmapped ─────────────────────────────────────────────────
async function listUnmapped(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT
         raw_payload->>'mygate_user_id' AS mygate_user_id,
         COUNT(*)                        AS event_count,
         MIN(occurred_at)                AS first_seen,
         MAX(occurred_at)                AS last_seen,
         ARRAY_AGG(DISTINCT event_type)  AS event_types
       FROM mygate_events
       WHERE unmapped = TRUE
       GROUP BY raw_payload->>'mygate_user_id'
       ORDER BY event_count DESC`
    );
    res.json({ data: rows, total: rows.length });
  } catch (err) { next(err); }
}

// ─── GET /api/mygate/health ───────────────────────────────────────────────────
async function health(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT
         MAX(received_at)                                              AS last_event_received_at,
         COUNT(*) FILTER (WHERE received_at >= NOW() - INTERVAL '24h') AS events_last_24h,
         COUNT(*) FILTER (WHERE processed = FALSE AND duplicate_count = 0) AS unprocessed_count,
         COUNT(*) FILTER (WHERE unmapped = TRUE)                          AS unmapped_count
       FROM mygate_events`
    );
    res.json(rows[0]);
  } catch (err) { next(err); }
}

// ─── POST /api/mygate/sessions/:id/backfill-checkin ──────────────────────────
// Manual backfill for orphan CHECK_OUT rows that never received a CHECK_IN (spec B4 Case 2)
async function backfillCheckIn(req, res, next) {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { check_in } = req.body;

    if (!check_in || isNaN(new Date(check_in).getTime()))
      return res.status(400).json({ error: 'check_in must be a valid ISO-8601 timestamp' });

    await client.query('BEGIN');

    const { rows } = await client.query(
      `SELECT id, attendance_id FROM attendance_sessions
       WHERE id = $1 AND orphan_checkout = TRUE AND check_in IS NULL`,
      [id]
    );
    if (!rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Orphan session not found or already back-filled' });
    }

    const { attendance_id } = rows[0];
    const checkInTs = new Date(check_in).toISOString();

    await client.query(
      `UPDATE attendance_sessions
       SET check_in        = $1,
           orphan_checkout = FALSE
       WHERE id = $2`,
      [checkInTs, id]
    );

    // Recalc minutes now that check_in is set
    await client.query(
      `UPDATE attendance SET
         total_minutes = (
           SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (check_out - check_in)) / 60)::INTEGER, 0)
           FROM attendance_sessions
           WHERE attendance_id = $1 AND check_in IS NOT NULL AND check_out IS NOT NULL
         )
       WHERE id = $1`,
      [attendance_id]
    );

    await client.query('COMMIT');
    logger.info({ session_id: id, check_in: checkInTs, backfilled_by: req.user.id }, 'Orphan session back-filled manually');
    res.json({ message: 'Session back-filled', session_id: id, check_in: checkInTs });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
}

module.exports = {
  linkEmployee,
  unlinkEmployee,
  listEvents,
  listUnprocessed,
  reprocessEvent,
  listUnmapped,
  health,
  backfillCheckIn,
};
