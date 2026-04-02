const express = require("express");
const { body } = require("express-validator");
const pool = require("../db/pool");
const { authenticate, authorize } = require("../middleware/auth");
const { validate } = require("../middleware/error");

const router = express.Router();
router.use(authenticate);

// ─── GET /api/offer-letters?search=&status=&page=&limit= ─────────────────
router.get("/", async (req, res, next) => {
  try {
    const { search = "", status = "", page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const conditions = [];
    const params = [];
    let p = 1;

    if (search) {
      conditions.push(`(LOWER(ol.candidate_name) LIKE $${p} OR LOWER(ol.position) LIKE $${p})`);
      params.push(`%${search.toLowerCase()}%`);
      p++;
    }
    if (status) {
      conditions.push(`ol.status = $${p}`);
      params.push(status);
      p++;
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const { rows } = await pool.query(
      `SELECT
         ol.*,
         u.name AS issued_by_name,
         COUNT(*) OVER() AS total_count
       FROM offer_letters ol
       LEFT JOIN users u ON u.id = ol.issued_by
       ${where}
       ORDER BY ol.issued_date DESC
       LIMIT $${p} OFFSET $${p + 1}`,
      [...params, parseInt(limit), offset]
    );

    const total = rows.length > 0 ? parseInt(rows[0].total_count) : 0;
    res.json({ data: rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/offer-letters/stats ─────────────────────────────────────────
router.get("/stats", async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE status = 'Drafted')  AS drafted,
        COUNT(*) FILTER (WHERE status = 'Sent')     AS sent,
        COUNT(*) FILTER (WHERE status = 'Accepted') AS accepted,
        COUNT(*) FILTER (WHERE status = 'Rejected') AS rejected,
        COUNT(*) FILTER (WHERE status = 'Expired')  AS expired
      FROM offer_letters
    `);
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/offer-letters/:id ───────────────────────────────────────────
router.get("/:id", async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT ol.*, u.name AS issued_by_name
       FROM offer_letters ol
       LEFT JOIN users u ON u.id = ol.issued_by
       WHERE ol.id = $1`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Offer letter not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/offer-letters ──────────────────────────────────────────────
router.post(
  "/",
  authorize("admin", "hr"),
  [
    body("id").notEmpty().withMessage("Offer letter ID required"),
    body("candidate_name").notEmpty().withMessage("Candidate name required"),
    body("position").notEmpty().withMessage("Position required"),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { id, candidate_name, position, department, salary_offered, joining_date, issued_date, status = "Drafted", valid_till } = req.body;
      const { rows } = await pool.query(
        `INSERT INTO offer_letters (id, candidate_name, position, department, salary_offered, joining_date, issued_date, status, valid_till, issued_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        [id, candidate_name, position, department || null, salary_offered || null,
         joining_date || null, issued_date || null, status, valid_till || null, req.user.id]
      );
      res.status(201).json(rows[0]);
    } catch (err) {
      next(err);
    }
  }
);

// ─── PUT /api/offer-letters/:id ───────────────────────────────────────────
router.put("/:id", authorize("admin", "hr"), async (req, res, next) => {
  try {
    const { candidate_name, position, department, salary_offered, joining_date, status, valid_till } = req.body;
    const { rows } = await pool.query(
      `UPDATE offer_letters SET
         candidate_name  = COALESCE($1, candidate_name),
         position        = COALESCE($2, position),
         department      = COALESCE($3, department),
         salary_offered  = COALESCE($4, salary_offered),
         joining_date    = COALESCE($5, joining_date),
         status          = COALESCE($6, status),
         valid_till      = COALESCE($7, valid_till)
       WHERE id = $8 RETURNING *`,
      [candidate_name, position, department, salary_offered, joining_date, status, valid_till, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Offer letter not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── DELETE /api/offer-letters/:id ────────────────────────────────────────
router.delete("/:id", authorize("admin", "hr"), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query("DELETE FROM offer_letters WHERE id = $1", [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: "Offer letter not found" });
    res.json({ message: "Offer letter deleted" });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
