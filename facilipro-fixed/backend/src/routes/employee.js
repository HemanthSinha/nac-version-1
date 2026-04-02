/**
 * Employee Self-Service Routes
 * All routes here are scoped to the logged-in employee (req.user.id → employee record).
 *
 * Attendance enhancements:
 *  • Multiple check-in/check-out sessions per day stored in attendance_sessions
 *  • Geolocation captured on check-in and check-out
 *  • total_minutes aggregated in the parent attendance row
 */

const express = require("express");
const pool = require("../db/pool");
const { authenticate } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate);

// ─── Helper: resolve employees.id from users.id ───────────────────────────────
async function getEmployeeId(userId) {
  const { rows } = await pool.query(
    "SELECT id FROM employees WHERE user_id = $1 LIMIT 1",
    [userId]
  );
  if (!rows.length)
    throw Object.assign(
      new Error("Employee profile not linked to this user account"),
      { status: 404 }
    );
  return rows[0].id;
}

// ─── Helper: recompute total_minutes for an attendance row ────────────────────
async function recalcTotalMinutes(client, attendanceId) {
  await client.query(
    `UPDATE attendance SET
       total_minutes = (
         SELECT COALESCE(SUM(
           EXTRACT(EPOCH FROM (check_out - check_in)) / 60
         )::INTEGER, 0)
         FROM attendance_sessions
         WHERE attendance_id = $1 AND check_out IS NOT NULL
       )
     WHERE id = $1`,
    [attendanceId]
  );
}

// ─── GET /api/employee/me ─────────────────────────────────────────────────────
router.get("/me", async (req, res, next) => {
  try {
    const empId = await getEmployeeId(req.user.id);
    const { rows } = await pool.query(
      `SELECT e.id, e.name, e.email, e.phone, e.department, e.role,
              e.joined_date, e.status, u.email AS login_email
       FROM employees e
       JOIN users u ON u.id = e.user_id
       WHERE e.id = $1`,
      [empId]
    );
    if (!rows.length) return res.status(404).json({ error: "Employee not found" });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ─── GET /api/employee/attendance/today ───────────────────────────────────────
// Returns today's attendance record + all sessions
router.get("/attendance/today", async (req, res, next) => {
  try {
    const empId = await getEmployeeId(req.user.id);
    const { rows: attRows } = await pool.query(
      `SELECT a.id, a.date, a.status, a.notes, a.total_minutes
       FROM attendance a
       WHERE a.employee_id = $1 AND a.date = CURRENT_DATE`,
      [empId]
    );
    if (!attRows.length) return res.json(null);

    const att = attRows[0];
    const { rows: sessions } = await pool.query(
      `SELECT id, check_in, check_in_lat, check_in_lng,
              check_out, check_out_lat, check_out_lng
       FROM attendance_sessions
       WHERE attendance_id = $1
       ORDER BY check_in ASC`,
      [att.id]
    );
    res.json({ ...att, sessions });
  } catch (err) { next(err); }
});

// ─── POST /api/employee/attendance/checkin ────────────────────────────────────
// Body: { latitude?, longitude? }
router.post("/attendance/checkin", async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const empId = await getEmployeeId(req.user.id);
    const { latitude, longitude } = req.body;
    const today = new Date().toISOString().split("T")[0];

    // Upsert the parent attendance row (status = Present)
    const { rows: attRows } = await client.query(
      `INSERT INTO attendance (employee_id, date, status)
       VALUES ($1, $2, 'Present')
       ON CONFLICT (employee_id, date) DO UPDATE SET status = attendance.status
       RETURNING id, date, status, notes, total_minutes`,
      [empId, today]
    );
    const att = attRows[0];

    // Ensure there is no open session (check_out IS NULL) already
    const { rows: openSessions } = await client.query(
      `SELECT id FROM attendance_sessions
       WHERE attendance_id = $1 AND check_out IS NULL
       ORDER BY check_in DESC LIMIT 1`,
      [att.id]
    );
    if (openSessions.length) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "You already have an active check-in. Please check out first." });
    }

    // Create new session
    const { rows: sessionRows } = await client.query(
      `INSERT INTO attendance_sessions
         (attendance_id, employee_id, date, check_in, check_in_lat, check_in_lng)
       VALUES ($1, $2, $3, NOW(), $4, $5)
       RETURNING id, check_in, check_in_lat, check_in_lng, check_out`,
      [att.id, empId, today, latitude || null, longitude || null]
    );

    await client.query("COMMIT");

    // Fetch all sessions for today
    const { rows: allSessions } = await pool.query(
      `SELECT id, check_in, check_in_lat, check_in_lng,
              check_out, check_out_lat, check_out_lng
       FROM attendance_sessions WHERE attendance_id = $1 ORDER BY check_in ASC`,
      [att.id]
    );

    res.status(201).json({ attendance: att, session: sessionRows[0], sessions: allSessions });
  } catch (err) {
    await client.query("ROLLBACK");
    next(err);
  } finally { client.release(); }
});

// ─── POST /api/employee/attendance/checkout ───────────────────────────────────
// Body: { latitude?, longitude? }
router.post("/attendance/checkout", async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const empId = await getEmployeeId(req.user.id);
    const { latitude, longitude } = req.body;
    const today = new Date().toISOString().split("T")[0];

    // Find today's attendance
    const { rows: attRows } = await client.query(
      `SELECT id, status, notes, total_minutes FROM attendance
       WHERE employee_id = $1 AND date = $2`,
      [empId, today]
    );
    if (!attRows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "No check-in record found for today." });
    }
    const att = attRows[0];

    // Find the latest open session
    const { rows: openSessions } = await client.query(
      `SELECT id FROM attendance_sessions
       WHERE attendance_id = $1 AND check_out IS NULL
       ORDER BY check_in DESC LIMIT 1`,
      [att.id]
    );
    if (!openSessions.length) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "No active check-in found. Please check in first." });
    }

    await client.query(
      `UPDATE attendance_sessions
       SET check_out = NOW(), check_out_lat = $1, check_out_lng = $2
       WHERE id = $3`,
      [latitude || null, longitude || null, openSessions[0].id]
    );

    // Recompute total_minutes
    await recalcTotalMinutes(client, att.id);
    await client.query("COMMIT");

    // Return fresh data
    const { rows: updatedAtt } = await pool.query(
      `SELECT id, date, status, notes, total_minutes FROM attendance WHERE id = $1`,
      [att.id]
    );
    const { rows: allSessions } = await pool.query(
      `SELECT id, check_in, check_in_lat, check_in_lng,
              check_out, check_out_lat, check_out_lng
       FROM attendance_sessions WHERE attendance_id = $1 ORDER BY check_in ASC`,
      [att.id]
    );

    res.json({ attendance: updatedAtt[0], sessions: allSessions });
  } catch (err) {
    await client.query("ROLLBACK");
    next(err);
  } finally { client.release(); }
});

// ─── GET /api/employee/attendance ─────────────────────────────────────────────
// Query: ?month=YYYY-MM | ?from=YYYY-MM-DD&to=YYYY-MM-DD | ?limit=60
router.get("/attendance", async (req, res, next) => {
  try {
    const empId = await getEmployeeId(req.user.id);
    const { from, to, month, limit = 60 } = req.query;

    const conditions = ["a.employee_id = $1"];
    const params = [empId];
    let p = 2;

    if (from && to) {
      conditions.push(`a.date BETWEEN $${p} AND $${p + 1}`);
      params.push(from, to); p += 2;
    } else if (month) {
      conditions.push(`DATE_TRUNC('month', a.date) = DATE_TRUNC('month', $${p}::date)`);
      params.push(`${month}-01`); p++;
    } else {
      conditions.push(`a.date >= CURRENT_DATE - INTERVAL '60 days'`);
    }

    const { rows } = await pool.query(
      `SELECT a.id, a.date, a.status, a.notes, a.total_minutes,
              -- first check-in and last check-out of the day for display
              (SELECT MIN(s.check_in) FROM attendance_sessions s WHERE s.attendance_id = a.id)::TIME AS check_in,
              (SELECT MAX(s.check_out) FROM attendance_sessions s WHERE s.attendance_id = a.id)::TIME AS check_out
       FROM attendance a
       WHERE ${conditions.join(" AND ")}
       ORDER BY a.date DESC
       LIMIT $${p}`,
      [...params, parseInt(limit)]
    );

    const summary = {
      total: rows.length,
      present: rows.filter(r => r.status === "Present").length,
      late: rows.filter(r => r.status === "Late").length,
      absent: rows.filter(r => r.status === "Absent").length,
      on_leave: rows.filter(r => r.status === "On Leave").length,
    };

    res.json({ data: rows, summary });
  } catch (err) { next(err); }
});

// ─── GET /api/employee/work-orders ────────────────────────────────────────────
router.get("/work-orders", async (req, res, next) => {
  try {
    const empId = await getEmployeeId(req.user.id);
    const { status = "", limit = 50 } = req.query;

    const conditions = ["wo.technician_id = $1"];
    const params = [empId];
    let p = 2;

    if (status) { conditions.push(`wo.status = $${p}`); params.push(status); p++; }

    const { rows } = await pool.query(
      `SELECT wo.id, wo.request_id, wo.client_id, wo.service_type,
              wo.start_date, wo.completion_date, wo.status, wo.outcome,
              wo.progress, wo.notes, c.name AS client_name
       FROM work_orders wo
       LEFT JOIN clients c ON c.id = wo.client_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY wo.created_at DESC LIMIT $${p}`,
      [...params, parseInt(limit)]
    );

    const summary = {
      total: rows.length,
      pending: rows.filter(r => r.status === "Pending").length,
      assigned: rows.filter(r => r.status === "Assigned").length,
      in_progress: rows.filter(r => r.status === "In Progress").length,
      completed: rows.filter(r => r.status === "Completed").length,
      success: rows.filter(r => r.outcome === "Success").length,
    };

    res.json({ data: rows, summary });
  } catch (err) { next(err); }
});

// ─── GET /api/employee/work-orders/:id ────────────────────────────────────────
router.get("/work-orders/:id", async (req, res, next) => {
  try {
    const empId = await getEmployeeId(req.user.id);
    const { rows } = await pool.query(
      `SELECT wo.*, c.name AS client_name FROM work_orders wo
       LEFT JOIN clients c ON c.id = wo.client_id
       WHERE wo.id = $1 AND wo.technician_id = $2`,
      [req.params.id, empId]
    );
    if (!rows.length) return res.status(404).json({ error: "Work order not found or not assigned to you" });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ─── PATCH /api/employee/work-orders/:id/progress ─────────────────────────────
router.patch("/work-orders/:id/progress", async (req, res, next) => {
  try {
    const empId = await getEmployeeId(req.user.id);
    const { progress, notes, status } = req.body;

    const check = await pool.query(
      "SELECT id FROM work_orders WHERE id = $1 AND technician_id = $2",
      [req.params.id, empId]
    );
    if (!check.rows.length)
      return res.status(403).json({ error: "You are not assigned to this work order" });

    const allowedStatuses = ["In Progress", "Completed"];
    if (status && !allowedStatuses.includes(status))
      return res.status(400).json({ error: `Status must be one of: ${allowedStatuses.join(", ")}` });

    const { rows } = await pool.query(
      `UPDATE work_orders SET
         progress = COALESCE($1, progress),
         notes    = COALESCE($2, notes),
         status   = COALESCE($3, status)
       WHERE id = $4 RETURNING *`,
      [progress ?? null, notes ?? null, status ?? null, req.params.id]
    );
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ─── GET /api/employee/salary ──────────────────────────────────────────────────
router.get("/salary", async (req, res, next) => {
  try {
    const empId = await getEmployeeId(req.user.id);
    const { limit = 12 } = req.query;
    const { rows } = await pool.query(
      `SELECT s.id, s.month, s.basic, s.allowances, s.overtime,
              s.deductions, s.net, s.pay_date, s.status
       FROM salary s WHERE s.employee_id = $1 ORDER BY s.month DESC LIMIT $2`,
      [empId, parseInt(limit)]
    );
    const ytd = rows.filter(r => r.status === "Paid").reduce((s, r) => s + parseFloat(r.net || 0), 0);
    res.json({ data: rows, ytd_paid: ytd });
  } catch (err) { next(err); }
});

// ─── GET /api/employee/salary/:month ──────────────────────────────────────────
router.get("/salary/:month", async (req, res, next) => {
  try {
    const empId = await getEmployeeId(req.user.id);
    const { rows } = await pool.query(
      `SELECT s.*, e.name AS employee_name, e.department, e.role AS employee_role
       FROM salary s JOIN employees e ON e.id = s.employee_id
       WHERE s.employee_id = $1 AND s.month = $2`,
      [empId, decodeURIComponent(req.params.month)]
    );
    if (!rows.length) return res.status(404).json({ error: "Salary record not found" });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ─── GET /api/employee/support-contacts ───────────────────────────────────────
router.get("/support-contacts", async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, name, role, department, phone, email, availability, is_active
       FROM support_contacts ORDER BY is_active DESC, department, name`
    );
    res.json(rows);
  } catch (err) { next(err); }
});

module.exports = router;
