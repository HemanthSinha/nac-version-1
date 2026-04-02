const express = require("express");
const { body } = require("express-validator");
const pool = require("../db/pool");
const { authenticate, authorize } = require("../middleware/auth");
const { validate } = require("../middleware/error");

const router = express.Router();
router.use(authenticate);

// ─── GET /api/invoices?search=&status=&page=&limit= ──────────────────────
router.get("/", async (req, res, next) => {
  try {
    const { search = "", status = "", page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const conditions = [];
    const params = [];
    let p = 1;

    if (search) {
      conditions.push(`(LOWER(inv.id) LIKE $${p} OR LOWER(c.name) LIKE $${p})`);
      params.push(`%${search.toLowerCase()}%`);
      p++;
    }
    if (status) {
      conditions.push(`inv.status = $${p}`);
      params.push(status);
      p++;
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const { rows } = await pool.query(
      `SELECT
         inv.*,
         c.name AS client_name,
         COUNT(*) OVER() AS total_count
       FROM invoices inv
       LEFT JOIN clients c ON c.id = inv.client_id
       ${where}
       ORDER BY inv.invoice_date DESC, inv.id DESC
       LIMIT $${p} OFFSET $${p + 1}`,
      [...params, parseInt(limit), offset]
    );

    const total = rows.length > 0 ? parseInt(rows[0].total_count) : 0;
    res.json({ data: rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/invoices/stats ──────────────────────────────────────────────
router.get("/stats", async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        COUNT(*)                                                        AS total_count,
        COALESCE(SUM(amount), 0)                                        AS total_revenue,
        COALESCE(SUM(amount) FILTER (WHERE status = 'Paid'), 0)         AS paid_revenue,
        COALESCE(SUM(amount) FILTER (WHERE status = 'Pending'), 0)      AS pending_revenue,
        COALESCE(SUM(amount) FILTER (WHERE status = 'Overdue'), 0)      AS overdue_revenue,
        COUNT(*) FILTER (WHERE status = 'Paid')                         AS paid_count,
        COUNT(*) FILTER (WHERE status = 'Pending')                      AS pending_count,
        COUNT(*) FILTER (WHERE status = 'Overdue')                      AS overdue_count
      FROM invoices
    `);
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/invoices/:id ────────────────────────────────────────────────
router.get("/:id", async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT inv.*, c.name AS client_name, c.email AS client_email, c.phone AS client_phone
       FROM invoices inv
       LEFT JOIN clients c ON c.id = inv.client_id
       WHERE inv.id = $1`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Invoice not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/invoices ───────────────────────────────────────────────────
router.post(
  "/",
  authorize("admin", "accounts"),
  [
    body("id").notEmpty().withMessage("Invoice ID required"),
    body("client_id").notEmpty().withMessage("Client ID required"),
    body("amount").isFloat({ min: 0 }).withMessage("Amount must be a positive number"),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { id, client_id, service_description, amount, status = "Pending", invoice_date, due_date } = req.body;
      const { rows } = await pool.query(
        `INSERT INTO invoices (id, client_id, service_description, amount, status, invoice_date, due_date)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [id, client_id, service_description || null, amount, status,
         invoice_date || null, due_date || null]
      );
      res.status(201).json(rows[0]);
    } catch (err) {
      next(err);
    }
  }
);

// ─── PUT /api/invoices/:id ────────────────────────────────────────────────
router.put("/:id", authorize("admin", "accounts"), async (req, res, next) => {
  try {
    const { service_description, amount, status, invoice_date, due_date, paid_date } = req.body;
    const { rows } = await pool.query(
      `UPDATE invoices SET
         service_description = COALESCE($1, service_description),
         amount              = COALESCE($2, amount),
         status              = COALESCE($3, status),
         invoice_date        = COALESCE($4, invoice_date),
         due_date            = COALESCE($5, due_date),
         paid_date           = COALESCE($6, paid_date)
       WHERE id = $7 RETURNING *`,
      [service_description, amount, status, invoice_date, due_date, paid_date, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Invoice not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── PATCH /api/invoices/:id/mark-paid ───────────────────────────────────
router.patch("/:id/mark-paid", authorize("admin", "accounts"), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `UPDATE invoices SET status = 'Paid', paid_date = CURRENT_DATE
       WHERE id = $1 RETURNING *`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Invoice not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── DELETE /api/invoices/:id ─────────────────────────────────────────────
router.delete("/:id", authorize("admin"), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query("DELETE FROM invoices WHERE id = $1", [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: "Invoice not found" });
    res.json({ message: "Invoice deleted" });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
