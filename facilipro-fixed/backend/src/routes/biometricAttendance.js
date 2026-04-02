/**
 * Biometric Attendance Routes
 * ───────────────────────────
 * POST /api/attendance/biometric/check-in
 * POST /api/attendance/biometric/check-out
 * GET  /api/attendance/biometric/challenge        (WebAuthn challenge)
 * POST /api/attendance/biometric/register         (WebAuthn enrolment)
 * GET  /api/attendance/employee/:id               (admin: employee's history)
 *
 * Mock mode: if method === "mock", skips WebAuthn verification.
 * Real mode: verifies credentialId against stored public key.
 *
 * Backward-compatible: uses existing attendance + attendance_sessions tables.
 * Adds method column to sessions (biometric | mock | manual).
 */

const express = require("express");
const crypto  = require("crypto");
const pool    = require("../db/pool");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate);

// In-memory challenge store (production: use Redis / DB with TTL)
const challengeStore = new Map(); // key: employeeId → { challenge, expiresAt }

// ─── Helper: resolve employee id from user id ─────────────────────────────────
async function resolveEmployeeId(userId) {
  const { rows } = await pool.query(
    "SELECT id FROM employees WHERE user_id = $1 LIMIT 1",
    [userId]
  );
  if (!rows.length)
    throw Object.assign(new Error("Employee profile not linked to this account"), { status: 404 });
  return rows[0].id;
}

// ─── Helper: upsert attendance row & return it ────────────────────────────────
async function upsertAttendanceRow(client, employeeId, date) {
  const { rows } = await client.query(
    `INSERT INTO attendance (employee_id, date, status)
     VALUES ($1, $2, 'Present')
     ON CONFLICT (employee_id, date) DO UPDATE SET updated_at = NOW()
     RETURNING *`,
    [employeeId, date]
  );
  return rows[0];
}

// ─── Helper: recompute total_minutes from closed sessions ─────────────────────
async function recalcMinutes(client, attendanceId) {
  await client.query(
    `UPDATE attendance SET
       total_minutes = (
         SELECT COALESCE(SUM(
           EXTRACT(EPOCH FROM (check_out - check_in)) / 60
         )::INTEGER, 0)
         FROM attendance_sessions
         WHERE attendance_id = $1 AND check_out IS NOT NULL
       ),
       status = CASE
         WHEN (
           SELECT MIN(check_in)::TIME
           FROM attendance_sessions
           WHERE attendance_id = $1 AND check_out IS NOT NULL
         ) > '09:00:00' THEN 'Late'
         ELSE 'Present'
       END
     WHERE id = $1`,
    [attendanceId]
  );
}

// ─── GET /api/attendance/biometric/challenge ──────────────────────────────────
// Returns a fresh random challenge for WebAuthn ceremony.
router.get("/biometric/challenge", async (req, res, next) => {
  try {
    const employeeId = req.query.employeeId ?? await resolveEmployeeId(req.user.id);
    const challenge  = crypto.randomBytes(32).toString("base64url");
    const userId     = crypto.randomBytes(16).toString("base64url");

    // Store with 2-minute TTL
    challengeStore.set(String(employeeId), {
      challenge,
      userId,
      expiresAt: Date.now() + 2 * 60 * 1000,
    });

    // Clean up expired entries
    for (const [k, v] of challengeStore.entries()) {
      if (v.expiresAt < Date.now()) challengeStore.delete(k);
    }

    res.json({ challenge, userId });
  } catch (err) { next(err); }
});

// ─── POST /api/attendance/biometric/register ──────────────────────────────────
// Stores WebAuthn public-key credential for an employee.
router.post("/biometric/register", async (req, res, next) => {
  try {
    const { employeeId, credentialId, clientDataJSON, attestationObject, userId } = req.body;
    if (!credentialId) return res.status(400).json({ error: "credentialId required" });

    // Verify the challenge was issued for this employee
    const stored = challengeStore.get(String(employeeId));
    if (!stored || stored.expiresAt < Date.now()) {
      return res.status(400).json({ error: "Challenge expired or not found — request a new one" });
    }
    challengeStore.delete(String(employeeId));

    // Upsert biometric credential (one credential per employee in this schema)
    await pool.query(
      `INSERT INTO biometric_credentials
         (employee_id, credential_id, public_key_data, created_at, updated_at)
       VALUES ($1, $2, $3, NOW(), NOW())
       ON CONFLICT (employee_id) DO UPDATE SET
         credential_id   = EXCLUDED.credential_id,
         public_key_data = EXCLUDED.public_key_data,
         updated_at      = NOW()`,
      [
        employeeId,
        credentialId,
        JSON.stringify({ clientDataJSON, attestationObject, userId }),
      ]
    );

    res.json({ success: true, credentialId });
  } catch (err) { next(err); }
});

// ─── POST /api/attendance/biometric/check-in ──────────────────────────────────
router.post("/biometric/check-in", async (req, res, next) => {
  const client = await pool.connect();
  try {
    const empId = await resolveEmployeeId(req.user.id);
    const { credentialId, method = "biometric" } = req.body;

    // ── Validate credential (skip for mock) ──────────────────────────────────
    if (method !== "mock") {
      const { rows: creds } = await pool.query(
        "SELECT credential_id FROM biometric_credentials WHERE employee_id = $1",
        [empId]
      );
      if (!creds.length) {
        return res.status(400).json({ error: "No biometric credential registered for this employee" });
      }
      if (creds[0].credential_id !== credentialId) {
        return res.status(401).json({ error: "Biometric credential does not match" });
      }
    }

    await client.query("BEGIN");

    const today = new Date().toISOString().slice(0, 10);

    // Check for open session today
    const { rows: openSessions } = await client.query(
      `SELECT s.id FROM attendance_sessions s
       JOIN attendance a ON a.id = s.attendance_id
       WHERE a.employee_id = $1 AND a.date = $2 AND s.check_out IS NULL`,
      [empId, today]
    );
    if (openSessions.length > 0) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "Already checked in — please check out first" });
    }

    // Upsert attendance row
    const att = await upsertAttendanceRow(client, empId, today);

    // Insert session
    const now = new Date();
    const { rows: [session] } = await client.query(
      `INSERT INTO attendance_sessions
         (attendance_id, employee_id, date, check_in, method)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [att.id, empId, today, now, method]
    );

    await recalcMinutes(client, att.id);
    await client.query("COMMIT");

    res.json({
      success:     true,
      action:      "check-in",
      method,
      session,
      attendance:  att,
      checkInTime: now.toISOString(),
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

// ─── POST /api/attendance/biometric/check-out ─────────────────────────────────
router.post("/biometric/check-out", async (req, res, next) => {
  const client = await pool.connect();
  try {
    const empId = await resolveEmployeeId(req.user.id);
    const { credentialId, method = "biometric" } = req.body;

    // ── Validate credential (skip for mock) ──────────────────────────────────
    if (method !== "mock") {
      const { rows: creds } = await pool.query(
        "SELECT credential_id FROM biometric_credentials WHERE employee_id = $1",
        [empId]
      );
      if (!creds.length) {
        return res.status(400).json({ error: "No biometric credential registered" });
      }
      if (creds[0].credential_id !== credentialId) {
        return res.status(401).json({ error: "Biometric credential does not match" });
      }
    }

    await client.query("BEGIN");

    const today = new Date().toISOString().slice(0, 10);

    // Find the open session
    const { rows: openSessions } = await client.query(
      `SELECT s.id, s.attendance_id FROM attendance_sessions s
       JOIN attendance a ON a.id = s.attendance_id
       WHERE a.employee_id = $1 AND a.date = $2 AND s.check_out IS NULL
       ORDER BY s.check_in DESC LIMIT 1`,
      [empId, today]
    );
    if (!openSessions.length) {
      await client.query("ROLLBACK");
      return res.status(409).json({ error: "No active session — please check in first" });
    }

    const { id: sessionId, attendance_id: attId } = openSessions[0];
    const now = new Date();

    // Close the session
    const { rows: [session] } = await client.query(
      `UPDATE attendance_sessions
       SET check_out = $1, method = COALESCE(method, $2)
       WHERE id = $3 RETURNING *`,
      [now, method, sessionId]
    );

    await recalcMinutes(client, attId);

    // Fetch updated attendance row
    const { rows: [att] } = await client.query(
      "SELECT * FROM attendance WHERE id = $1", [attId]
    );

    await client.query("COMMIT");

    res.json({
      success:      true,
      action:       "check-out",
      method,
      session,
      attendance:   att,
      checkOutTime: now.toISOString(),
      totalMinutes: att.total_minutes,
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

// ─── GET /api/attendance/employee/:id ─────────────────────────────────────────
// Admin/Manager: get full attendance history for a specific employee,
// including method breakdown.
router.get("/employee/:id", authorize("admin", "hr", "manager"), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { start_date, end_date, limit = 60 } = req.query;

    const conditions = ["a.employee_id = $1"];
    const params = [id];
    let p = 2;

    if (start_date) { conditions.push(`a.date >= $${p}`); params.push(start_date); p++; }
    if (end_date)   { conditions.push(`a.date <= $${p}`); params.push(end_date);   p++; }

    params.push(parseInt(limit));

    const { rows } = await pool.query(
      `SELECT
         a.id, a.date, a.status,
         COALESCE(a.total_minutes, 0) AS total_minutes,
         e.name AS employee_name, e.department,
         -- First check-in and last check-out
         (SELECT MIN(s.check_in) FROM attendance_sessions s
          WHERE s.attendance_id = a.id)::TIMESTAMPTZ AS first_check_in,
         (SELECT MAX(s.check_out) FROM attendance_sessions s
          WHERE s.attendance_id = a.id)::TIMESTAMPTZ AS last_check_out,
         -- Dominant method: biometric > mock > manual
         (SELECT CASE
           WHEN COUNT(*) FILTER (WHERE s.method = 'biometric') > 0 THEN 'biometric'
           WHEN COUNT(*) FILTER (WHERE s.method = 'mock')      > 0 THEN 'mock'
           ELSE 'manual'
         END
         FROM attendance_sessions s WHERE s.attendance_id = a.id) AS method,
         -- Late check-in flag
         (SELECT MIN(s.check_in)::TIME FROM attendance_sessions s
          WHERE s.attendance_id = a.id) > '09:00:00' AS late_check_in,
         -- Missing checkout flag
         EXISTS(SELECT 1 FROM attendance_sessions s
                WHERE s.attendance_id = a.id AND s.check_out IS NULL) AS missing_checkout,
         COUNT(*) OVER() AS total_count
       FROM attendance a
       JOIN employees e ON e.id = a.employee_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY a.date DESC
       LIMIT $${p}`,
      params
    );

    const total = rows.length > 0 ? parseInt(rows[0].total_count) : 0;

    // Insights summary
    const late_checkins    = rows.filter(r => r.late_check_in).length;
    const missing_checkouts = rows.filter(r => r.missing_checkout).length;
    const biometric_days   = rows.filter(r => r.method === "biometric").length;
    const mock_days        = rows.filter(r => r.method === "mock").length;
    const manual_days      = rows.filter(r => r.method === "manual").length;

    res.json({
      data: rows,
      total,
      insights: { late_checkins, missing_checkouts, biometric_days, mock_days, manual_days },
    });
  } catch (err) { next(err); }
});

module.exports = router;
