/**
 * src/controllers/visitorController.js
 *
 * Visitor log endpoints (spec Section 9.3):
 *
 *   GET   /api/visitors                    — paginated log with filters
 *   GET   /api/visitors/live               — currently inside (exit_at IS NULL)
 *   GET   /api/visitors/:id                — single record with both events
 *   PATCH /api/visitors/:id/link-work-order — link to a work order
 */
const pool = require('../db/pool');

// ─── GET /api/visitors ────────────────────────────────────────────────────────
async function listVisitors(req, res, next) {
  try {
    const {
      client_id, visitor_type, status,
      date_from, date_to, search,
      page = 1, limit = 50,
    } = req.query;

    const offset     = (parseInt(page) - 1) * parseInt(limit);
    const conditions = [];
    const params     = [];
    let   p          = 1;

    if (client_id)    { conditions.push(`vl.client_id = $${p}`);       params.push(client_id);    p++; }
    if (visitor_type) { conditions.push(`vl.visitor_type = $${p}`);    params.push(visitor_type); p++; }
    if (status)       { conditions.push(`vl.status = $${p}`);          params.push(status);       p++; }
    if (date_from)    { conditions.push(`vl.entry_at >= $${p}`);       params.push(date_from);    p++; }
    if (date_to)      { conditions.push(`vl.entry_at <= $${p}`);       params.push(date_to);      p++; }
    if (search)       {
      conditions.push(`LOWER(vl.visitor_name) LIKE $${p}`);
      params.push(`%${search.toLowerCase()}%`); p++;
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const { rows } = await pool.query(
      `SELECT
         vl.id, vl.visitor_name, vl.visitor_phone, vl.visitor_type,
         vl.gate_name, vl.entry_at, vl.exit_at, vl.duration_minutes,
         vl.status, vl.purpose, vl.vehicle_number, vl.photo_url,
         vl.mygate_pass_id, vl.host_name, vl.host_flat_id,
         vl.work_order_id,
         c.name AS client_name,
         COUNT(*) OVER() AS total_count
       FROM visitor_logs vl
       LEFT JOIN clients c ON c.id = vl.client_id
       ${where}
       ORDER BY COALESCE(vl.entry_at, vl.exit_at) DESC
       LIMIT $${p} OFFSET $${p + 1}`,
      [...params, parseInt(limit), offset]
    );

    const total = rows.length > 0 ? parseInt(rows[0].total_count) : 0;
    res.json({ data: rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) { next(err); }
}

// ─── GET /api/visitors/live ───────────────────────────────────────────────────
async function liveVisitors(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT
         vl.id, vl.visitor_name, vl.visitor_type,
         vl.entry_at, vl.gate_name, vl.purpose,
         vl.host_name, vl.photo_url,
         EXTRACT(EPOCH FROM (NOW() - vl.entry_at))::INT / 60 AS duration_so_far_minutes,
         c.name AS client_name
       FROM visitor_logs vl
       LEFT JOIN clients c ON c.id = vl.client_id
       WHERE vl.exit_at IS NULL AND vl.entry_at IS NOT NULL
       ORDER BY vl.entry_at ASC`
    );
    res.json({ count: rows.length, visitors_inside: rows });
  } catch (err) { next(err); }
}

// ─── GET /api/visitors/:id ────────────────────────────────────────────────────
async function getVisitor(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT
         vl.*,
         c.name AS client_name,
         wo.service_type AS work_order_service
       FROM visitor_logs vl
       LEFT JOIN clients    c  ON c.id  = vl.client_id
       LEFT JOIN work_orders wo ON wo.id = vl.work_order_id
       WHERE vl.id = $1`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Visitor log not found' });
    res.json(rows[0]);
  } catch (err) { next(err); }
}

// ─── PATCH /api/visitors/:id/link-work-order ─────────────────────────────────
async function linkWorkOrder(req, res, next) {
  try {
    const { work_order_id } = req.body;
    if (!work_order_id) return res.status(400).json({ error: 'work_order_id is required' });

    const { rows } = await pool.query(
      `UPDATE visitor_logs SET work_order_id = $1
       WHERE id = $2
       RETURNING id, visitor_name, work_order_id`,
      [work_order_id, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Visitor log not found' });
    res.json(rows[0]);
  } catch (err) { next(err); }
}

module.exports = { listVisitors, liveVisitors, getVisitor, linkWorkOrder };
