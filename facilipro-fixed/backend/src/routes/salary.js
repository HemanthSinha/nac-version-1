const express = require("express");
const { body } = require("express-validator");
const pool = require("../db/pool");
const { authenticate, authorize } = require("../middleware/auth");
const { validate } = require("../middleware/error");

const router = express.Router();
router.use(authenticate);

// ─── GET /api/salary?month=&department=&search=&status= ──────────────────
router.get("/", async (req, res, next) => {
  try {
    const { month = "", department = "", search = "", status = "", page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const conditions = [];
    const params = [];
    let p = 1;

    if (month) {
      conditions.push(`s.month = $${p}`);
      params.push(month);
      p++;
    }
    if (department) {
      conditions.push(`e.department = $${p}`);
      params.push(department);
      p++;
    }
    if (search) {
      conditions.push(`LOWER(e.name) LIKE $${p}`);
      params.push(`%${search.toLowerCase()}%`);
      p++;
    }
    if (status) {
      conditions.push(`s.status = $${p}`);
      params.push(status);
      p++;
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const { rows } = await pool.query(
      `SELECT
         s.*,
         e.name       AS employee_name,
         e.department,
         e.role       AS employee_role,
         COUNT(*) OVER() AS total_count
       FROM salary s
       JOIN employees e ON e.id = s.employee_id
       ${where}
       ORDER BY e.department, e.name
       LIMIT $${p} OFFSET $${p + 1}`,
      [...params, parseInt(limit), offset]
    );

    const total = rows.length > 0 ? parseInt(rows[0].total_count) : 0;
    res.json({ data: rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/salary/stats?month= ────────────────────────────────────────
router.get("/stats", async (req, res, next) => {
  try {
    const { month } = req.query;
    const filter = month ? "WHERE s.month = $1" : "";
    const params = month ? [month] : [];

    const { rows } = await pool.query(`
      SELECT
        COALESCE(SUM(s.net), 0)                               AS total_payroll,
        COUNT(*)                                              AS total_employees,
        COUNT(*) FILTER (WHERE s.status = 'Paid')            AS paid_count,
        COUNT(*) FILTER (WHERE s.status = 'Pending')         AS pending_count,
        COALESCE(SUM(s.net) FILTER (WHERE s.status = 'Paid'), 0) AS paid_amount
      FROM salary s ${filter}
    `, params);
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/salary/:employeeId/:month ───────────────────────────────────
router.get("/:employeeId/:month", async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT s.*, e.name AS employee_name, e.department, e.role AS employee_role
       FROM salary s
       JOIN employees e ON e.id = s.employee_id
       WHERE s.employee_id = $1 AND s.month = $2`,
      [req.params.employeeId, decodeURIComponent(req.params.month)]
    );
    if (!rows.length) return res.status(404).json({ error: "Salary record not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/salary ─────────────────────────────────────────────────────
router.post(
  "/",
  authorize("admin", "accounts", "hr"),
  [
    body("employee_id").notEmpty().withMessage("Employee ID required"),
    body("month").notEmpty().withMessage("Month required"),
    body("basic").isFloat({ min: 0 }).withMessage("Basic salary required"),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { employee_id, month, basic, allowances = 0, overtime = 0, deductions = 0, pay_date, status = "Pending" } = req.body;
      const { rows } = await pool.query(
        `INSERT INTO salary (employee_id, month, basic, allowances, overtime, deductions, pay_date, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (employee_id, month) DO UPDATE SET
           basic      = EXCLUDED.basic,
           allowances = EXCLUDED.allowances,
           overtime   = EXCLUDED.overtime,
           deductions = EXCLUDED.deductions,
           pay_date   = EXCLUDED.pay_date,
           status     = EXCLUDED.status
         RETURNING *`,
        [employee_id, month, basic, allowances, overtime, deductions, pay_date || null, status]
      );
      res.status(201).json(rows[0]);
    } catch (err) {
      next(err);
    }
  }
);

// ─── PUT /api/salary/:id ──────────────────────────────────────────────────
router.put("/:id", authorize("admin", "accounts", "hr"), async (req, res, next) => {
  try {
    const { basic, allowances, overtime, deductions, pay_date, status } = req.body;
    const { rows } = await pool.query(
      `UPDATE salary SET
         basic      = COALESCE($1, basic),
         allowances = COALESCE($2, allowances),
         overtime   = COALESCE($3, overtime),
         deductions = COALESCE($4, deductions),
         pay_date   = COALESCE($5, pay_date),
         status     = COALESCE($6, status)
       WHERE id = $7 RETURNING *`,
      [basic, allowances, overtime, deductions, pay_date, status, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Salary record not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── PATCH /api/salary/:id/mark-paid ─────────────────────────────────────
router.patch("/:id/mark-paid", authorize("admin", "accounts"), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `UPDATE salary SET status = 'Paid', pay_date = CURRENT_DATE
       WHERE id = $1 RETURNING *`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Salary record not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
