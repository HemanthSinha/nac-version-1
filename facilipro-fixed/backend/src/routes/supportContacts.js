const express = require("express");
const { body } = require("express-validator");
const pool = require("../db/pool");
const { authenticate, authorize } = require("../middleware/auth");
const { validate } = require("../middleware/error");

const router = express.Router();

// ══════════════════════════════════════════════════════════════
//  SUPPORT CONTACTS  (internal directory — auth required)
// ══════════════════════════════════════════════════════════════

// GET /api/support-contacts?search=&department=
router.get("/", authenticate, async (req, res, next) => {
  try {
    const { search = "", department = "" } = req.query;
    const conditions = ["is_active = TRUE"];
    const params = [];
    let p = 1;

    if (search) {
      conditions.push(`(LOWER(name) LIKE $${p} OR LOWER(role) LIKE $${p})`);
      params.push(`%${search.toLowerCase()}%`);
      p++;
    }
    if (department) {
      conditions.push(`department = $${p}`);
      params.push(department);
      p++;
    }

    const { rows } = await pool.query(
      `SELECT * FROM support_contacts WHERE ${conditions.join(" AND ")} ORDER BY department, name`,
      params
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// POST /api/support-contacts
router.post(
  "/",
  authenticate,
  authorize("admin", "hr"),
  [
    body("name").notEmpty().withMessage("Name required"),
    body("phone").notEmpty().withMessage("Phone required"),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { name, role, department, phone, email, availability } = req.body;
      const { rows } = await pool.query(
        `INSERT INTO support_contacts (name, role, department, phone, email, availability)
         VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [name, role || null, department || null, phone, email || null, availability || null]
      );
      res.status(201).json(rows[0]);
    } catch (err) {
      next(err);
    }
  }
);

// PUT /api/support-contacts/:id
router.put("/:id", authenticate, authorize("admin", "hr"), async (req, res, next) => {
  try {
    const { name, role, department, phone, email, availability, is_active } = req.body;
    const { rows } = await pool.query(
      `UPDATE support_contacts SET
         name         = COALESCE($1, name),
         role         = COALESCE($2, role),
         department   = COALESCE($3, department),
         phone        = COALESCE($4, phone),
         email        = COALESCE($5, email),
         availability = COALESCE($6, availability),
         is_active    = COALESCE($7, is_active)
       WHERE id = $8 RETURNING *`,
      [name, role, department, phone, email, availability, is_active, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Support contact not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/support-contacts/:id
router.delete("/:id", authenticate, authorize("admin"), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query("DELETE FROM support_contacts WHERE id = $1", [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: "Support contact not found" });
    res.json({ message: "Support contact deleted" });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
