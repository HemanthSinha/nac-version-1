const express = require("express");
const { body } = require("express-validator");
const pool = require("../db/pool");
const { authenticate, authorize } = require("../middleware/auth");
const { validate } = require("../middleware/error");

const router = express.Router();
router.use(authenticate);

router.get("/", async (req, res, next) => {
  try {
    const { search = "", status = "", page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const conditions = [], params = [];
    let p = 1;
    if (search) { conditions.push(`(LOWER(wo.id) LIKE $${p} OR LOWER(c.name) LIKE $${p} OR LOWER(e.name) LIKE $${p})`); params.push(`%${search.toLowerCase()}%`); p++; }
    if (status) { conditions.push(`wo.status = $${p}`); params.push(status); p++; }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const { rows } = await pool.query(
      `SELECT wo.*, c.name AS client_name, e.name AS technician_name, COUNT(*) OVER() AS total_count
       FROM work_orders wo
       LEFT JOIN clients c ON c.id = wo.client_id
       LEFT JOIN employees e ON e.id = wo.technician_id
       ${where} ORDER BY wo.created_at DESC LIMIT $${p} OFFSET $${p + 1}`,
      [...params, parseInt(limit), offset]
    );
    const total = rows.length > 0 ? parseInt(rows[0].total_count) : 0;
    res.json({ data: rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) { next(err); }
});

router.get("/stats", async (req, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE status='Pending') AS pending, COUNT(*) FILTER (WHERE status='Assigned') AS assigned, COUNT(*) FILTER (WHERE status='In Progress') AS in_progress, COUNT(*) FILTER (WHERE status='Completed') AS completed FROM work_orders`);
    res.json(rows[0]);
  } catch (err) { next(err); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT wo.*, c.name AS client_name, e.name AS technician_name FROM work_orders wo LEFT JOIN clients c ON c.id=wo.client_id LEFT JOIN employees e ON e.id=wo.technician_id WHERE wo.id=$1`, [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Work order not found" });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

router.post("/", authorize("admin","manager"), [
  body("id").notEmpty().withMessage("ID required"),
  body("client_id").notEmpty().withMessage("Client ID required"),
  body("service_type").notEmpty().withMessage("Service type required"),
], validate, async (req, res, next) => {
  try {
    const { id, request_id, technician_id, client_id, service_type, start_date, completion_date, status = "Pending", progress = 0, notes } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO work_orders (id,request_id,technician_id,client_id,service_type,start_date,completion_date,status,progress,notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [id, request_id||null, technician_id||null, client_id, service_type, start_date||null, completion_date||null, status, progress, notes||null]
    );
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
});

router.put("/:id", authorize("admin","manager","technician"), async (req, res, next) => {
  try {
    const { technician_id, start_date, completion_date, status, outcome, progress, notes } = req.body;
    const { rows } = await pool.query(
      `UPDATE work_orders SET technician_id=COALESCE($1,technician_id), start_date=COALESCE($2,start_date), completion_date=COALESCE($3,completion_date), status=COALESCE($4,status), outcome=COALESCE($5,outcome), progress=COALESCE($6,progress), notes=COALESCE($7,notes) WHERE id=$8 RETURNING *`,
      [technician_id, start_date, completion_date, status, outcome||null, progress, notes, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Work order not found" });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

router.delete("/:id", authorize("admin"), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query("DELETE FROM work_orders WHERE id=$1", [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: "Not found" });
    res.json({ message: "Deleted" });
  } catch (err) { next(err); }
});

// ─── GET /api/work-orders/:id/gate-timeline ───────────────────────────────────
// Gate-verified visit timeline for a specific work order (spec Section 9.4)
router.get("/:id/gate-timeline", authorize("admin", "manager"), async (req, res, next) => {
  try {
    const { id: work_order_id } = req.params;

    const { rows: woRows } = await pool.query(
      `SELECT wo.*, c.name AS client_name
       FROM work_orders wo
       LEFT JOIN clients c ON c.id = wo.client_id
       WHERE wo.id = $1`,
      [work_order_id]
    );
    if (!woRows.length) return res.status(404).json({ error: "Work order not found" });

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
});

module.exports = router;
