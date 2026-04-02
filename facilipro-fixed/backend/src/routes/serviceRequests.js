const express = require("express");
const { body } = require("express-validator");
const pool = require("../db/pool");
const { authenticate, authorize } = require("../middleware/auth");
const { validate } = require("../middleware/error");

const router = express.Router();
router.use(authenticate);

router.get("/", async (req, res, next) => {
  try {
    const { search = "", service_type = "", status = "", priority = "", page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    const conditions = [], params = [];
    let p = 1;
    if (search) { conditions.push(`(LOWER(sr.id) LIKE $${p} OR LOWER(c.name) LIKE $${p})`); params.push(`%${search.toLowerCase()}%`); p++; }
    if (service_type) { conditions.push(`sr.service_type = $${p}`); params.push(service_type); p++; }
    if (status) { conditions.push(`sr.status = $${p}`); params.push(status); p++; }
    if (priority) { conditions.push(`sr.priority = $${p}`); params.push(priority); p++; }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const { rows } = await pool.query(
      `SELECT sr.*, c.name AS client_name, wo.technician_id, e.name AS technician_name, COUNT(*) OVER() AS total_count
       FROM service_requests sr
       LEFT JOIN clients c ON c.id = sr.client_id
       LEFT JOIN work_orders wo ON wo.request_id = sr.id
       LEFT JOIN employees e ON e.id = wo.technician_id
       ${where} ORDER BY sr.requested_date DESC LIMIT $${p} OFFSET $${p + 1}`,
      [...params, parseInt(limit), offset]
    );
    const total = rows.length > 0 ? parseInt(rows[0].total_count) : 0;
    res.json({ data: rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) { next(err); }
});

router.get("/stats", async (req, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE status='Pending') AS pending, COUNT(*) FILTER (WHERE status='Assigned') AS assigned, COUNT(*) FILTER (WHERE status='In Progress') AS in_progress, COUNT(*) FILTER (WHERE status='Completed') AS completed FROM service_requests`);
    res.json(rows[0]);
  } catch (err) { next(err); }
});

router.get("/:id", async (req, res, next) => {
  try {
    const { rows } = await pool.query(`SELECT sr.*, c.name AS client_name FROM service_requests sr LEFT JOIN clients c ON c.id = sr.client_id WHERE sr.id = $1`, [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Service request not found" });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

router.post("/", authorize("admin","manager"), [
  body("id").notEmpty().withMessage("ID required"),
  body("client_id").notEmpty().withMessage("Client ID required"),
  body("service_type").notEmpty().withMessage("Service type required"),
], validate, async (req, res, next) => {
  try {
    const { id, client_id, service_type, description, priority = "Medium", status = "Pending" } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO service_requests (id, client_id, service_type, description, priority, status) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [id, client_id, service_type, description || null, priority, status]
    );
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
});

router.put("/:id", authorize("admin","manager"), async (req, res, next) => {
  try {
    const { service_type, description, priority, status, outcome } = req.body;
    const { rows } = await pool.query(
      `UPDATE service_requests SET service_type=COALESCE($1,service_type), description=COALESCE($2,description), priority=COALESCE($3,priority), status=COALESCE($4,status), outcome=COALESCE($5,outcome) WHERE id=$6 RETURNING *`,
      [service_type, description, priority, status, outcome || null, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Service request not found" });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

router.delete("/:id", authorize("admin"), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query("DELETE FROM service_requests WHERE id=$1", [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: "Not found" });
    res.json({ message: "Deleted" });
  } catch (err) { next(err); }
});

module.exports = router;
