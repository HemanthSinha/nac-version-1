const express = require("express");
const { body } = require("express-validator");
const pool = require("../db/pool");
const { authenticate, authorize } = require("../middleware/auth");
const { validate } = require("../middleware/error");

const router = express.Router();
router.use(authenticate);

// ─── GET /api/attendance?date=&department=&search=&page=&limit= ───────────────
router.get("/", async (req, res, next) => {
  try {
    const { date, department = "", search = "", page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const conditions = [];
    const params = [];
    let p = 1;

    if (date) { conditions.push(`a.date = $${p}`); params.push(date); p++; }
    if (department) { conditions.push(`e.department = $${p}`); params.push(department); p++; }
    if (search) { conditions.push(`LOWER(e.name) LIKE $${p}`); params.push(`%${search.toLowerCase()}%`); p++; }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const { rows } = await pool.query(
      `SELECT
         a.id, a.employee_id, a.date, a.status, a.notes,
         COALESCE(a.total_minutes, 0) AS total_minutes,
         e.name AS employee_name,
         e.department,
         -- first session check_in and last session check_out for display
         (SELECT MIN(s.check_in) FROM attendance_sessions s WHERE s.attendance_id = a.id)::TIME AS check_in,
         (SELECT MAX(s.check_out) FROM attendance_sessions s WHERE s.attendance_id = a.id)::TIME AS check_out,
         COUNT(*) OVER() AS total_count
       FROM attendance a
       JOIN employees e ON e.id = a.employee_id
       ${where}
       ORDER BY a.date DESC, e.name
       LIMIT $${p} OFFSET $${p + 1}`,
      [...params, parseInt(limit), offset]
    );

    const total = rows.length > 0 ? parseInt(rows[0].total_count) : 0;
    res.json({ data: rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) { next(err); }
});

// ─── GET /api/attendance/stats?date= ─────────────────────────────────────────
router.get("/stats", async (req, res, next) => {
  try {
    const { date } = req.query;
    const filter = date ? "WHERE a.date = $1" : "";
    const params = date ? [date] : [];

    const { rows } = await pool.query(`
      SELECT
        COUNT(*) AS total_marked,
        COUNT(*) FILTER (WHERE a.status = 'Present')  AS present,
        COUNT(*) FILTER (WHERE a.status = 'Absent')   AS absent,
        COUNT(*) FILTER (WHERE a.status = 'On Leave') AS on_leave,
        COUNT(*) FILTER (WHERE a.status = 'Late')     AS late,
        (SELECT COUNT(*) FROM employees WHERE status = 'Active') AS total_employees
      FROM attendance a ${filter}
    `, params);

    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ─── GET /api/attendance/monthly-summary?month=YYYY-MM&employee_id= ───────────
// Returns per-employee breakdown: days present, absent, on_leave for a month
router.get("/monthly-summary", async (req, res, next) => {
  try {
    const { month, department = "", search = "" } = req.query;
    if (!month) return res.status(400).json({ error: "month parameter required (YYYY-MM)" });

    const conditions = [];
    const params = [`${month}-01`];
    let p = 2;

    if (department) { conditions.push(`e.department = $${p}`); params.push(department); p++; }
    if (search) { conditions.push(`LOWER(e.name) LIKE $${p}`); params.push(`%${search.toLowerCase()}%`); p++; }

    const extraWhere = conditions.length ? `AND ${conditions.join(" AND ")}` : "";

    const { rows } = await pool.query(
      `SELECT
         e.id AS employee_id,
         e.name AS employee_name,
         e.department,
         COUNT(a.id) AS total_marked,
         COUNT(a.id) FILTER (WHERE a.status IN ('Present','Late')) AS present_days,
         COUNT(a.id) FILTER (WHERE a.status = 'Absent') AS absent_days,
         COUNT(a.id) FILTER (WHERE a.status = 'On Leave') AS leave_days,
         COUNT(a.id) FILTER (WHERE a.status = 'Late') AS late_days,
         COALESCE(SUM(a.total_minutes), 0) AS total_minutes
       FROM employees e
       LEFT JOIN attendance a
         ON a.employee_id = e.id
         AND DATE_TRUNC('month', a.date) = DATE_TRUNC('month', $1::date)
       WHERE e.status = 'Active' ${extraWhere}
       GROUP BY e.id, e.name, e.department
       ORDER BY e.name`,
      params
    );

    // Also get how many working days in the month (Mon-Fri)
    const { rows: wdRows } = await pool.query(
      `SELECT COUNT(*) AS working_days
       FROM generate_series(
         DATE_TRUNC('month', $1::date),
         DATE_TRUNC('month', $1::date) + INTERVAL '1 month' - INTERVAL '1 day',
         '1 day'::interval
       ) d(day)
       WHERE EXTRACT(DOW FROM d.day) NOT IN (0,6)`,
      [`${month}-01`]
    );

    res.json({
      month,
      working_days: parseInt(wdRows[0].working_days),
      employees: rows,
    });
  } catch (err) { next(err); }
});

// ─── GET /api/attendance/sessions?employee_id=&date= ─────────────────────────
// Returns all check-in/out sessions for an employee on a specific date
router.get("/sessions", async (req, res, next) => {
  try {
    const { employee_id, date } = req.query;
    if (!employee_id || !date) return res.status(400).json({ error: "employee_id and date required" });

    const { rows } = await pool.query(
      `SELECT s.id, s.check_in, s.check_in_lat, s.check_in_lng,
              s.check_out, s.check_out_lat, s.check_out_lng
       FROM attendance_sessions s
       JOIN attendance a ON a.id = s.attendance_id
       WHERE a.employee_id = $1 AND a.date = $2
       ORDER BY s.check_in ASC`,
      [employee_id, date]
    );
    res.json(rows);
  } catch (err) { next(err); }
});

// ─── POST /api/attendance ─────────────────────────────────────────────────────
router.post(
  "/",
  authorize("admin", "hr", "manager"),
  [
    body("employee_id").notEmpty().withMessage("Employee ID required"),
    body("date").isDate().withMessage("Valid date required"),
    body("status").isIn(["Present", "Absent", "On Leave", "Late"]).withMessage("Invalid status"),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { employee_id, date, check_in, check_out, status, notes } = req.body;
      const { rows } = await pool.query(
        `INSERT INTO attendance (employee_id, date, check_in, check_out, status, notes)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (employee_id, date) DO UPDATE SET
           check_in  = EXCLUDED.check_in,
           check_out = EXCLUDED.check_out,
           status    = EXCLUDED.status,
           notes     = EXCLUDED.notes
         RETURNING *`,
        [employee_id, date, check_in || null, check_out || null, status, notes || null]
      );
      res.status(201).json(rows[0]);
    } catch (err) { next(err); }
  }
);

// ─── PUT /api/attendance/:id ──────────────────────────────────────────────────
router.put("/:id", authorize("admin", "hr", "manager"), async (req, res, next) => {
  try {
    const { check_in, check_out, status, notes } = req.body;
    const { rows } = await pool.query(
      `UPDATE attendance SET
         check_in  = COALESCE($1, check_in),
         check_out = COALESCE($2, check_out),
         status    = COALESCE($3, status),
         notes     = COALESCE($4, notes)
       WHERE id = $5 RETURNING *`,
      [check_in, check_out, status, notes, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Attendance record not found" });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// MyGate-sourced live attendance endpoints (spec Section 9.2)
// Added as part of MyGate integration — existing routes above are unchanged.
// ─────────────────────────────────────────────────────────────────────────────

// ─── GET /api/attendance/live ─────────────────────────────────────────────────
// Who is currently on-site across all sites (open sessions, check_out IS NULL)
router.get("/live", authorize("admin", "manager", "hr"), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT
         s.id                AS session_id,
         s.employee_id,
         s.check_in          AS checked_in_at,
         s.gate_name,
         s.gate_id,
         e.name              AS employee_name,
         e.department,
         c.name              AS designated_client,
         EXTRACT(EPOCH FROM (NOW() - s.check_in))::INT / 60 AS duration_so_far_minutes
       FROM attendance_sessions s
       JOIN attendance a   ON a.id  = s.attendance_id
       JOIN employees e    ON e.id  = s.employee_id
       LEFT JOIN clients c ON c.id  = e.designated_client_id
       WHERE s.check_out IS NULL
         AND s.check_in IS NOT NULL
         AND s.orphan_checkout IS NOT TRUE
       ORDER BY s.check_in ASC`
    );
    res.json({ count: rows.length, employees_on_site: rows });
  } catch (err) { next(err); }
});

// ─── GET /api/attendance/live/:client_id ──────────────────────────────────────
// Who is on-site at a specific client site
router.get("/live/:client_id", authorize("admin", "manager"), async (req, res, next) => {
  try {
    const { client_id } = req.params;
    const { rows } = await pool.query(
      `SELECT
         s.id                AS session_id,
         s.employee_id,
         s.check_in          AS checked_in_at,
         s.gate_name,
         s.gate_id,
         e.name              AS employee_name,
         e.department,
         EXTRACT(EPOCH FROM (NOW() - s.check_in))::INT / 60 AS duration_so_far_minutes
       FROM attendance_sessions s
       JOIN attendance a   ON a.id  = s.attendance_id
       JOIN employees e    ON e.id  = s.employee_id
       WHERE s.check_out IS NULL
         AND s.check_in IS NOT NULL
         AND s.orphan_checkout IS NOT TRUE
         AND e.designated_client_id = $1
       ORDER BY s.check_in ASC`,
      [client_id]
    );
    res.json({ client_id, count: rows.length, employees_on_site: rows });
  } catch (err) { next(err); }
});

// ─── PATCH /api/attendance/sessions/:id/close ────────────────────────────────
// Manually close an open session (admin/manager override)
router.patch("/sessions/:id/close", authorize("admin", "manager"), async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { check_out } = req.body; // optional — defaults to NOW()

    const closeTs = check_out ? new Date(check_out) : new Date();
    if (isNaN(closeTs.getTime()))
      return res.status(400).json({ error: "check_out must be a valid ISO-8601 timestamp" });

    await client.query("BEGIN");

    const { rows } = await client.query(
      `UPDATE attendance_sessions
       SET check_out = $1
       WHERE id = $2 AND check_out IS NULL
       RETURNING id, attendance_id`,
      [closeTs.toISOString(), id]
    );

    if (!rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Session not found or already closed" });
    }

    // Recompute total_minutes on the parent attendance row
    await client.query(
      `UPDATE attendance SET
         total_minutes = (
           SELECT COALESCE(SUM(EXTRACT(EPOCH FROM (check_out - check_in)) / 60)::INTEGER, 0)
           FROM attendance_sessions
           WHERE attendance_id = $1
             AND check_in  IS NOT NULL
             AND check_out IS NOT NULL
         )
       WHERE id = $1`,
      [rows[0].attendance_id]
    );

    await client.query("COMMIT");
    res.json({ message: "Session closed", session_id: id, check_out: closeTs.toISOString() });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

module.exports = router;
