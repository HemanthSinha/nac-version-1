/**
 * src/controllers/technicianVisitController.js
 *
 * Technician site visit endpoints (spec Section 9.4 + 9.5):
 *
 *   GET /api/technician-visits          — all gate-verified visits with filters
 *   GET /api/technician-visits/:id      — single visit detail
 *   GET /api/work-orders/:id/gate-timeline — all visits for a work order
 *
 * Report endpoints (spec Section 9.5):
 *   GET /api/reports/work-duration
 *   GET /api/reports/gate-traffic
 *   GET /api/reports/technician-utilization
 *   GET /api/reports/unmapped-events
 */
const pool = require('../db/pool');

// ─── GET /api/technician-visits ───────────────────────────────────────────────
async function listVisits(req, res, next) {
  try {
    const {
      employee_id, client_id, work_order_id,
      date_from, date_to,
      page = 1, limit = 50,
    } = req.query;

    const conditions = [];
    const params     = [];
    let   p          = 1;

    if (employee_id)  { conditions.push(`tsv.employee_id = $${p}`);   params.push(employee_id);  p++; }
    if (client_id)    { conditions.push(`tsv.client_id = $${p}`);     params.push(client_id);    p++; }
    if (work_order_id){ conditions.push(`tsv.work_order_id = $${p}`); params.push(work_order_id);p++; }
    if (date_from)    { conditions.push(`tsv.arrived_at >= $${p}`);   params.push(date_from);    p++; }
    if (date_to)      { conditions.push(`tsv.arrived_at <= $${p}`);   params.push(date_to);      p++; }

    const where  = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const { rows } = await pool.query(
      `SELECT
         tsv.id, tsv.employee_id, tsv.work_order_id, tsv.client_id,
         tsv.gate_id, tsv.gate_name, tsv.arrived_at, tsv.departed_at,
         tsv.duration_minutes, tsv.visit_source,
         e.name AS employee_name, e.department,
         c.name AS client_name,
         COUNT(*) OVER() AS total_count
       FROM technician_site_visits tsv
       JOIN employees e ON e.id = tsv.employee_id
       LEFT JOIN clients c ON c.id = tsv.client_id
       ${where}
       ORDER BY tsv.arrived_at DESC
       LIMIT $${p} OFFSET $${p + 1}`,
      [...params, parseInt(limit), offset]
    );

    const total = rows.length > 0 ? parseInt(rows[0].total_count) : 0;
    res.json({ data: rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) { next(err); }
}

// ─── GET /api/technician-visits/:id ──────────────────────────────────────────
async function getVisit(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT
         tsv.*,
         e.name AS employee_name, e.department, e.phone AS employee_phone,
         c.name AS client_name,
         wo.service_type AS work_order_service, wo.status AS work_order_status
       FROM technician_site_visits tsv
       JOIN employees e   ON e.id  = tsv.employee_id
       LEFT JOIN clients c     ON c.id  = tsv.client_id
       LEFT JOIN work_orders wo ON wo.id = tsv.work_order_id
       WHERE tsv.id = $1`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Visit not found' });
    res.json(rows[0]);
  } catch (err) { next(err); }
}

// ─── GET /api/work-orders/:id/gate-timeline ───────────────────────────────────
async function gateTimeline(req, res, next) {
  try {
    const { id: work_order_id } = req.params;

    const { rows: woRows } = await pool.query(
      `SELECT wo.*, c.name AS client_name
       FROM work_orders wo
       LEFT JOIN clients c ON c.id = wo.client_id
       WHERE wo.id = $1`,
      [work_order_id]
    );
    if (!woRows.length) return res.status(404).json({ error: 'Work order not found' });

    const { rows: visits } = await pool.query(
      `SELECT
         tsv.id AS visit_id,
         e.name AS technician_name,
         tsv.arrived_at, tsv.departed_at,
         tsv.duration_minutes, tsv.gate_name
       FROM technician_site_visits tsv
       JOIN employees e ON e.id = tsv.employee_id
       WHERE tsv.work_order_id = $1
       ORDER BY tsv.arrived_at ASC`,
      [work_order_id]
    );

    const total_gate_minutes = visits.reduce((sum, v) => sum + (v.duration_minutes || 0), 0);

    res.json({
      work_order_id,
      client_name:          woRows[0].client_name,
      estimated_start:      woRows[0].start_date,
      estimated_completion: woRows[0].completion_date,
      gate_visits:          visits,
      total_gate_minutes,
    });
  } catch (err) { next(err); }
}

// ─── GET /api/reports/work-duration ──────────────────────────────────────────
async function reportWorkDuration(req, res, next) {
  try {
    const { client_id, month } = req.query;
    if (!month) return res.status(400).json({ error: 'month parameter required (YYYY-MM)' });

    const conditions = [`DATE_TRUNC('month', wo.start_date) = DATE_TRUNC('month', $1::date)`];
    const params     = [`${month}-01`];
    let   p          = 2;

    if (client_id) { conditions.push(`wo.client_id = $${p}`); params.push(client_id); p++; }

    const { rows } = await pool.query(
      `SELECT
         wo.id              AS work_order_id,
         wo.service_type,
         e.name             AS technician_name,
         c.name             AS client_name,
         COALESCE(wo.completion_date - wo.start_date + 1, 0)    AS estimated_days,
         COALESCE(SUM(tsv.duration_minutes), 0)                  AS gate_verified_minutes,
         ROUND(COALESCE(SUM(tsv.duration_minutes), 0) / 60.0, 1) AS gate_verified_hours,
         COUNT(tsv.id)                                            AS visit_count
       FROM work_orders wo
       LEFT JOIN employees e              ON e.id  = wo.technician_id
       LEFT JOIN clients c                ON c.id  = wo.client_id
       LEFT JOIN technician_site_visits tsv ON tsv.work_order_id = wo.id
       WHERE ${conditions.join(' AND ')}
       GROUP BY wo.id, wo.service_type, e.name, c.name, wo.completion_date, wo.start_date
       ORDER BY wo.id`,
      params
    );

    res.json({
      client_id: client_id || null,
      month,
      work_orders: rows,
    });
  } catch (err) { next(err); }
}

// ─── GET /api/reports/gate-traffic ───────────────────────────────────────────
async function reportGateTraffic(req, res, next) {
  try {
    const { society_id, date_from, date_to } = req.query;

    const conditions = [];
    const params     = [];
    let   p          = 1;

    if (society_id) { conditions.push(`society_id = $${p}`); params.push(society_id); p++; }
    if (date_from)  { conditions.push(`occurred_at >= $${p}`); params.push(date_from); p++; }
    if (date_to)    { conditions.push(`occurred_at <= $${p}`); params.push(date_to);   p++; }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const { rows } = await pool.query(
      `SELECT
         gate_id, gate_name,
         DATE(occurred_at) AS date,
         EXTRACT(HOUR FROM occurred_at)::INT AS hour,
         COUNT(*) FILTER (WHERE event_type IN ('CHECK_IN','VISITOR_ENTRY'))  AS entries,
         COUNT(*) FILTER (WHERE event_type IN ('CHECK_OUT','VISITOR_EXIT'))  AS exits,
         COUNT(*) AS total_events
       FROM mygate_events
       ${where}
       GROUP BY gate_id, gate_name, DATE(occurred_at), EXTRACT(HOUR FROM occurred_at)
       ORDER BY date DESC, gate_id, hour`,
      params
    );

    res.json({ data: rows, total: rows.length });
  } catch (err) { next(err); }
}

// ─── GET /api/reports/technician-utilization ─────────────────────────────────
async function reportTechnicianUtilization(req, res, next) {
  try {
    const { month } = req.query;
    if (!month) return res.status(400).json({ error: 'month parameter required (YYYY-MM)' });

    const { rows } = await pool.query(
      `SELECT
         e.id              AS employee_id,
         e.name            AS employee_name,
         e.department,
         COALESCE(SUM(a.total_minutes), 0)               AS total_attendance_minutes,
         COALESCE(SUM(tsv.duration_minutes), 0)           AS total_onsite_minutes,
         ROUND(COALESCE(SUM(tsv.duration_minutes), 0) / 60.0, 1) AS total_onsite_hours,
         COUNT(DISTINCT tsv.work_order_id)                AS work_orders_visited
       FROM employees e
       LEFT JOIN attendance a
         ON a.employee_id = e.id
         AND DATE_TRUNC('month', a.date) = DATE_TRUNC('month', $1::date)
       LEFT JOIN technician_site_visits tsv
         ON tsv.employee_id = e.id
         AND DATE_TRUNC('month', tsv.arrived_at) = DATE_TRUNC('month', $1::date)
       WHERE e.status = 'Active'
       GROUP BY e.id, e.name, e.department
       ORDER BY total_onsite_minutes DESC`,
      [`${month}-01`]
    );

    res.json({ month, data: rows });
  } catch (err) { next(err); }
}

// ─── GET /api/reports/unmapped-events ────────────────────────────────────────
async function reportUnmappedEvents(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT
         raw_payload->>'mygate_user_id' AS mygate_user_id,
         COUNT(*)                        AS event_count,
         MIN(occurred_at)                AS first_seen,
         MAX(occurred_at)                AS last_seen,
         ARRAY_AGG(DISTINCT event_type)  AS event_types,
         ARRAY_AGG(DISTINCT gate_name)   AS gates
       FROM mygate_events
       WHERE unmapped = TRUE
       GROUP BY raw_payload->>'mygate_user_id'
       ORDER BY event_count DESC`
    );
    res.json({ data: rows, total: rows.length });
  } catch (err) { next(err); }
}

module.exports = {
  listVisits,
  getVisit,
  gateTimeline,
  reportWorkDuration,
  reportGateTraffic,
  reportTechnicianUtilization,
  reportUnmappedEvents,
};
