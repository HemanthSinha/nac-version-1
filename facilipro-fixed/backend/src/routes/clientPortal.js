/**
 * Client Portal Routes  /api/client/*
 * Clients can submit service requests, track them, view invoices.
 */
const express = require("express");
const pool = require("../db/pool");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate, authorize("client", "admin"));

// ── Helper: get client record for logged-in user ──
async function getClientId(userId) {
  const { rows } = await pool.query(
    `SELECT id FROM clients WHERE user_id = $1 LIMIT 1`, [userId]
  );
  if (!rows.length) throw Object.assign(new Error("Client profile not linked"), { status: 404 });
  return rows[0].id;
}

// ── GET /api/client/me ─────────────────────────────────────────────────────
router.get("/me", async (req, res, next) => {
  try {
    const cid = await getClientId(req.user.id);
    const { rows } = await pool.query(
      `SELECT c.*, u.name AS manager_name, u.email AS manager_email
       FROM clients c
       LEFT JOIN users u ON u.id = c.manager_user_id
       WHERE c.id = $1`, [cid]
    );
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ── GET /api/client/overview ───────────────────────────────────────────────
router.get("/overview", async (req, res, next) => {
  try {
    const cid = await getClientId(req.user.id);

    const [requests, invoices, employees] = await Promise.all([
      pool.query(
        `SELECT id, service_type, status, priority, requested_date, description,
                estimated_completion, submitted_by_client
         FROM service_requests WHERE client_id = $1
         ORDER BY requested_date DESC LIMIT 5`, [cid]
      ),
      pool.query(
        `SELECT id, amount, status, invoice_date, due_date, service_description
         FROM invoices WHERE client_id = $1
         ORDER BY invoice_date DESC LIMIT 5`, [cid]
      ),
      pool.query(
        `SELECT e.id, e.name, e.department, e.role, e.employee_type, e.status
         FROM employees e
         WHERE e.designated_client_id = $1 AND e.status = 'Active'`, [cid]
      ),
    ]);

    const { rows: stats } = await pool.query(
      `SELECT
         COUNT(*) AS total_requests,
         COUNT(*) FILTER (WHERE status IN ('Pending','Assigned','In Progress')) AS open_requests,
         COUNT(*) FILTER (WHERE status = 'Completed') AS completed_requests
       FROM service_requests WHERE client_id = $1`, [cid]
    );

    res.json({
      recentRequests: requests.rows,
      recentInvoices: invoices.rows,
      assignedEmployees: employees.rows,
      stats: stats[0],
    });
  } catch (err) { next(err); }
});

// ── GET /api/client/service-requests ──────────────────────────────────────
router.get("/service-requests", async (req, res, next) => {
  try {
    const cid = await getClientId(req.user.id);
    const { status = "" } = req.query;
    const conditions = ["sr.client_id = $1"];
    const params = [cid];
    if (status) { conditions.push(`sr.status = $2`); params.push(status); }

    const { rows } = await pool.query(
      `SELECT sr.*,
              wo.id AS work_order_id, wo.technician_id, wo.progress, wo.status AS wo_status,
              e.name AS technician_name
       FROM service_requests sr
       LEFT JOIN work_orders wo ON wo.request_id = sr.id
       LEFT JOIN employees e ON e.id = wo.technician_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY sr.created_at DESC`, params
    );
    res.json(rows);
  } catch (err) { next(err); }
});

// ── POST /api/client/service-requests ─────────────────────────────────────
router.post("/service-requests", async (req, res, next) => {
  try {
    const cid = await getClientId(req.user.id);
    const { service_type, description, priority = "Medium" } = req.body;
    if (!service_type || !description) {
      return res.status(400).json({ error: "service_type and description are required" });
    }

    const year = new Date().getFullYear();
    const { rows: last } = await pool.query(
      `SELECT id FROM service_requests ORDER BY created_at DESC LIMIT 1`
    );
    const lastNum = last.length ? parseInt(last[0].id.replace("SR-", "")) : 2000;
    const newId = `SR-${lastNum + 1}`;

    const { rows } = await pool.query(
      `INSERT INTO service_requests
         (id, client_id, service_type, description, priority, status, submitted_by_client)
       VALUES ($1,$2,$3,$4,$5,'Pending',TRUE) RETURNING *`,
      [newId, cid, service_type, description, priority]
    );
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
});

// ── POST /api/client/service-requests/:id/feedback ────────────────────────
router.post("/service-requests/:id/feedback", async (req, res, next) => {
  try {
    const cid = await getClientId(req.user.id);
    const { rating, feedback } = req.body;

    const { rows } = await pool.query(
      `UPDATE service_requests SET client_rating = $1, client_feedback = $2
       WHERE id = $3 AND client_id = $4 AND status = 'Completed'
       RETURNING *`,
      [rating, feedback, req.params.id, cid]
    );
    if (!rows.length) return res.status(404).json({ error: "Request not found or not completed" });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// ── GET /api/client/invoices ───────────────────────────────────────────────
router.get("/invoices", async (req, res, next) => {
  try {
    const cid = await getClientId(req.user.id);
    const { rows } = await pool.query(
      `SELECT * FROM invoices WHERE client_id = $1 ORDER BY invoice_date DESC`, [cid]
    );
    res.json(rows);
  } catch (err) { next(err); }
});

// ── GET /api/client/employees ──────────────────────────────────────────────
router.get("/employees", async (req, res, next) => {
  try {
    const cid = await getClientId(req.user.id);
    const { rows } = await pool.query(
      `SELECT id, name, department, role, employee_type, status, phone
       FROM employees
       WHERE designated_client_id = $1
       ORDER BY name`, [cid]
    );
    res.json(rows);
  } catch (err) { next(err); }
});

module.exports = router;
