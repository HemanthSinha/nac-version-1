/**
 * Manager Portal Routes  /api/manager/*
 * Manager sees only their assigned clients & employees.
 */
const express = require("express");
const pool = require("../db/pool");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate, authorize("manager", "admin"));

// ── GET /api/manager/overview ──────────────────────────────────────────────
router.get("/overview", async (req, res, next) => {
  try {
    const mid = req.user.id;
    const { rows: clients } = await pool.query(
      `SELECT c.id, c.name, c.building_type, c.status, c.total_units
       FROM clients c
       JOIN manager_client_assignments a ON a.client_id = c.id
       WHERE a.manager_user_id = $1`, [mid]
    );
    const clientIds = clients.map(c => c.id);
    if (!clientIds.length) return res.json({ clients: [], employees: [], pendingAttendance: 0, pendingSalaries: 0 });

    const { rows: employees } = await pool.query(
      `SELECT e.id, e.name, e.department, e.role, e.status, e.employee_type,
              e.designated_client_id, c.name AS client_name
       FROM employees e
       LEFT JOIN clients c ON c.id = e.designated_client_id
       WHERE e.manager_user_id = $1`, [mid]
    );

    const { rows: attStats } = await pool.query(
      `SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE validated_by IS NULL) AS unvalidated
       FROM attendance
       WHERE employee_id = ANY($1::varchar[]) AND date = CURRENT_DATE`,
      [employees.map(e => e.id)]
    );

    const { rows: salaryStats } = await pool.query(
      `SELECT COUNT(*) AS pending FROM salary
       WHERE employee_id = ANY($1::varchar[]) AND status = 'Pending' AND manager_approved = FALSE`,
      [employees.map(e => e.id)]
    );

    const { rows: reqs } = await pool.query(
      `SELECT id, service_type, status, priority, requested_date, client_id
       FROM service_requests WHERE client_id = ANY($1::varchar[])
       ORDER BY requested_date DESC LIMIT 10`,
      [clientIds]
    );

    res.json({
      clients, employees,
      pendingAttendance: parseInt(attStats[0]?.unvalidated || 0),
      pendingSalaries: parseInt(salaryStats[0]?.pending || 0),
      recentRequests: reqs,
    });
  } catch (err) { next(err); }
});

// ── GET /api/manager/employees ─────────────────────────────────────────────
router.get("/employees", async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT e.*, c.name AS client_name
       FROM employees e
       LEFT JOIN clients c ON c.id = e.designated_client_id
       WHERE e.manager_user_id = $1
       ORDER BY e.name`, [req.user.id]
    );
    res.json(rows);
  } catch (err) { next(err); }
});

// ── GET /api/manager/attendance?date= ─────────────────────────────────────
router.get("/attendance", async (req, res, next) => {
  try {
    const mid = req.user.id;
    const date = req.query.date || new Date().toISOString().split("T")[0];

    const { rows: empIds } = await pool.query(
      `SELECT id FROM employees WHERE manager_user_id = $1`, [mid]
    );
    if (!empIds.length) return res.json([]);

    const ids = empIds.map(e => e.id);
    const { rows } = await pool.query(
      `SELECT a.*, e.name AS employee_name, e.department, e.employee_type,
              COALESCE(a.total_duration_minutes, 0) AS total_duration_minutes,
              a.validated_by IS NOT NULL AS is_validated,
              u.name AS validated_by_name
       FROM attendance a
       JOIN employees e ON e.id = a.employee_id
       LEFT JOIN users u ON u.id = a.validated_by
       WHERE a.employee_id = ANY($1::varchar[]) AND a.date = $2
       ORDER BY e.name`,
      [ids, date]
    );
    res.json(rows);
  } catch (err) { next(err); }
});

// ── POST /api/manager/attendance/:id/validate ─────────────────────────────
router.post("/attendance/:id/validate", async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `UPDATE attendance SET validated_by = $1, validated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [req.user.id, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Record not found" });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ── GET /api/manager/salary?month= ────────────────────────────────────────
router.get("/salary", async (req, res, next) => {
  try {
    const month = req.query.month || new Date().toISOString().slice(0, 7);
    const { rows: empIds } = await pool.query(
      `SELECT id FROM employees WHERE manager_user_id = $1`, [req.user.id]
    );
    if (!empIds.length) return res.json([]);
    const ids = empIds.map(e => e.id);

    const { rows } = await pool.query(
      `SELECT s.*, e.name AS employee_name, e.department,
              s.manager_approved, u.name AS approved_by_name
       FROM salary s
       JOIN employees e ON e.id = s.employee_id
       LEFT JOIN users u ON u.id = s.manager_approved_by
       WHERE s.employee_id = ANY($1::varchar[])
         AND s.month ILIKE $2
       ORDER BY e.name`,
      [ids, `%${month}%`]
    );
    res.json(rows);
  } catch (err) { next(err); }
});

// ── POST /api/manager/salary/:id/approve ──────────────────────────────────
router.post("/salary/:id/approve", async (req, res, next) => {
  try {
    const { notes } = req.body;
    const { rows } = await pool.query(
      `UPDATE salary SET
         manager_approved = TRUE,
         manager_approved_by = $1,
         manager_approved_at = NOW(),
         manager_notes = $2
       WHERE id = $3 RETURNING *`,
      [req.user.id, notes || null, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Salary record not found" });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ── GET /api/manager/service-requests ─────────────────────────────────────
router.get("/service-requests", async (req, res, next) => {
  try {
    const { rows: clients } = await pool.query(
      `SELECT client_id FROM manager_client_assignments WHERE manager_user_id = $1`, [req.user.id]
    );
    if (!clients.length) return res.json([]);
    const ids = clients.map(c => c.client_id);

    const { rows } = await pool.query(
      `SELECT sr.*, c.name AS client_name
       FROM service_requests sr
       JOIN clients c ON c.id = sr.client_id
       WHERE sr.client_id = ANY($1::varchar[])
       ORDER BY sr.created_at DESC LIMIT 50`,
      [ids]
    );
    res.json(rows);
  } catch (err) { next(err); }
});

// ── GET /api/manager/clients ───────────────────────────────────────────────
router.get("/clients", async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT c.*, a.is_primary
       FROM clients c
       JOIN manager_client_assignments a ON a.client_id = c.id
       WHERE a.manager_user_id = $1
       ORDER BY c.name`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) { next(err); }
});

module.exports = router;
