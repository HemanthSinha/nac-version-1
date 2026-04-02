const express = require("express");
const { body, param, query } = require("express-validator");
const pool = require("../db/pool");
const { authenticate, authorize } = require("../middleware/auth");
const { validate } = require("../middleware/error");

const router = express.Router();
router.use(authenticate);

// ─── GET /api/employees ───────────────────────────────────────────────────
// Query params: ?search=&department=&status=&page=&limit=
router.get("/", async (req, res, next) => {
  try {
    const { search = "", department = "", status = "", page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const conditions = [];
    const params = [];
    let p = 1;

    if (search) {
      conditions.push(`(LOWER(e.name) LIKE $${p} OR LOWER(e.id) LIKE $${p})`);
      params.push(`%${search.toLowerCase()}%`);
      p++;
    }
    if (department) {
      conditions.push(`e.department = $${p}`);
      params.push(department);
      p++;
    }
    if (status) {
      conditions.push(`e.status = $${p}`);
      params.push(status);
      p++;
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const { rows } = await pool.query(
      `SELECT e.*, COUNT(*) OVER() AS total_count
       FROM employees e ${where}
       ORDER BY e.id
       LIMIT $${p} OFFSET $${p + 1}`,
      [...params, parseInt(limit), offset]
    );

    const total = rows.length > 0 ? parseInt(rows[0].total_count) : 0;
    res.json({ data: rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/employees/stats ─────────────────────────────────────────────
router.get("/stats", async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE status = 'Active')   AS active,
        COUNT(*) FILTER (WHERE status = 'Inactive') AS inactive,
        COUNT(*) FILTER (WHERE status = 'On Leave') AS on_leave,
        COUNT(DISTINCT department)                  AS departments
      FROM employees
    `);
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/employees/:id ───────────────────────────────────────────────
router.get("/:id", async (req, res, next) => {
  try {
    const { rows } = await pool.query("SELECT * FROM employees WHERE id = $1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Employee not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/employees ──────────────────────────────────────────────────
router.post(
  "/",
  authorize("admin", "hr"),
  [
    body("id").notEmpty().withMessage("Employee ID required"),
    body("name").notEmpty().withMessage("Name required"),
    body("department").notEmpty().withMessage("Department required"),
    body("role").notEmpty().withMessage("Role required"),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { id, name, email, phone, department, role, joined_date, status = "Active" } = req.body;
      const { rows } = await pool.query(
        `INSERT INTO employees (id, name, email, phone, department, role, joined_date, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [id, name, email || null, phone || null, department, role, joined_date || null, status]
      );
      res.status(201).json(rows[0]);
    } catch (err) {
      next(err);
    }
  }
);

// ─── PUT /api/employees/:id ───────────────────────────────────────────────
router.put("/:id", authorize("admin", "hr"), async (req, res, next) => {
  try {
    const { name, email, phone, department, role, joined_date, status } = req.body;
    const { rows } = await pool.query(
      `UPDATE employees SET
         name = COALESCE($1, name),
         email = COALESCE($2, email),
         phone = COALESCE($3, phone),
         department = COALESCE($4, department),
         role = COALESCE($5, role),
         joined_date = COALESCE($6, joined_date),
         status = COALESCE($7, status)
       WHERE id = $8 RETURNING *`,
      [name, email, phone, department, role, joined_date, status, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Employee not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── DELETE /api/employees/:id ────────────────────────────────────────────
router.delete("/:id", authorize("admin"), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query("DELETE FROM employees WHERE id = $1", [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: "Employee not found" });
    res.json({ message: "Employee deleted" });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
