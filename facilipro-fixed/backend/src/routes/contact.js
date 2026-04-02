const express = require("express");
const { body } = require("express-validator");
const pool = require("../db/pool");
const { authenticate, authorize } = require("../middleware/auth");
const { validate } = require("../middleware/error");

const router = express.Router();

// ─── POST /api/contact  (PUBLIC — no auth needed) ─────────────────────────
// Submitted from the public Contact page
router.post(
  "/",
  [
    body("name").notEmpty().withMessage("Name is required"),
    body("email").isEmail().withMessage("Valid email is required"),
    body("message").isLength({ min: 10 }).withMessage("Message must be at least 10 characters"),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { name, phone, email, service, message } = req.body;
      const { rows } = await pool.query(
        `INSERT INTO contact_enquiries (name, phone, email, service, message)
         VALUES ($1,$2,$3,$4,$5) RETURNING id, name, email, created_at`,
        [name, phone || null, email, service || null, message]
      );
      res.status(201).json({
        message: "Thank you! Your enquiry has been submitted. We will contact you shortly.",
        id: rows[0].id,
      });
    } catch (err) {
      next(err);
    }
  }
);

// ─── GET /api/contact  (ADMIN — list all enquiries) ───────────────────────
router.get("/", authenticate, authorize("admin", "manager"), async (req, res, next) => {
  try {
    const { status = "", page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const conditions = [];
    const params = [];
    let p = 1;

    if (status) {
      conditions.push(`status = $${p}`);
      params.push(status);
      p++;
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const { rows } = await pool.query(
      `SELECT *, COUNT(*) OVER() AS total_count
       FROM contact_enquiries ${where}
       ORDER BY created_at DESC
       LIMIT $${p} OFFSET $${p + 1}`,
      [...params, parseInt(limit), offset]
    );

    const total = rows.length > 0 ? parseInt(rows[0].total_count) : 0;
    res.json({ data: rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    next(err);
  }
});

// ─── PATCH /api/contact/:id/status ───────────────────────────────────────
router.patch(
  "/:id/status",
  authenticate,
  authorize("admin", "manager"),
  async (req, res, next) => {
    try {
      const { status } = req.body;
      const valid = ["New", "Read", "Replied", "Closed"];
      if (!valid.includes(status)) {
        return res.status(422).json({ error: `status must be one of: ${valid.join(", ")}` });
      }
      const { rows } = await pool.query(
        "UPDATE contact_enquiries SET status = $1 WHERE id = $2 RETURNING *",
        [status, req.params.id]
      );
      if (!rows.length) return res.status(404).json({ error: "Enquiry not found" });
      res.json(rows[0]);
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
