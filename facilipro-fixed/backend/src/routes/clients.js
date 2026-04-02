const express = require("express");
const { body } = require("express-validator");
const pool = require("../db/pool");
const { authenticate, authorize } = require("../middleware/auth");
const { validate } = require("../middleware/error");

const router = express.Router();
router.use(authenticate);

// ─── GET /api/clients?search=&status= ────────────────────────────────────
router.get("/", async (req, res, next) => {
  try {
    const { search = "", status = "", page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const conditions = [];
    const params = [];
    let p = 1;

    if (search) {
      conditions.push(`(LOWER(name) LIKE $${p} OR LOWER(contact_person) LIKE $${p})`);
      params.push(`%${search.toLowerCase()}%`);
      p++;
    }
    if (status) {
      conditions.push(`status = $${p}`);
      params.push(status);
      p++;
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const { rows } = await pool.query(
      `SELECT *, COUNT(*) OVER() AS total_count
       FROM clients ${where}
       ORDER BY name
       LIMIT $${p} OFFSET $${p + 1}`,
      [...params, parseInt(limit), offset]
    );

    const total = rows.length > 0 ? parseInt(rows[0].total_count) : 0;
    res.json({ data: rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/clients/stats ───────────────────────────────────────────────
router.get("/stats", async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        COUNT(*) AS total,
        COUNT(*) FILTER (WHERE status = 'Active')  AS active,
        COUNT(*) FILTER (WHERE status = 'Inactive') AS inactive,
        COUNT(*) FILTER (WHERE status = 'Pending')  AS pending
      FROM clients
    `);
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/clients/:id ─────────────────────────────────────────────────
router.get("/:id", async (req, res, next) => {
  try {
    const { rows } = await pool.query("SELECT * FROM clients WHERE id = $1", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "Client not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/clients ────────────────────────────────────────────────────
router.post(
  "/",
  authorize("admin", "manager"),
  [
    body("id").notEmpty().withMessage("Client ID required"),
    body("name").notEmpty().withMessage("Client name required"),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { id, name, contact_person, email, phone, location, services, contract_start, contract_end, status = "Active" } = req.body;
      const { rows } = await pool.query(
        `INSERT INTO clients (id, name, contact_person, email, phone, location, services, contract_start, contract_end, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        [id, name, contact_person || null, email || null, phone || null, location || null,
         services || [], contract_start || null, contract_end || null, status]
      );
      res.status(201).json(rows[0]);
    } catch (err) {
      next(err);
    }
  }
);

// ─── PUT /api/clients/:id ─────────────────────────────────────────────────
router.put("/:id", authorize("admin", "manager"), async (req, res, next) => {
  try {
    const { name, contact_person, email, phone, location, services, contract_start, contract_end, status } = req.body;
    const { rows } = await pool.query(
      `UPDATE clients SET
         name           = COALESCE($1, name),
         contact_person = COALESCE($2, contact_person),
         email          = COALESCE($3, email),
         phone          = COALESCE($4, phone),
         location       = COALESCE($5, location),
         services       = COALESCE($6, services),
         contract_start = COALESCE($7, contract_start),
         contract_end   = COALESCE($8, contract_end),
         status         = COALESCE($9, status)
       WHERE id = $10 RETURNING *`,
      [name, contact_person, email, phone, location, services, contract_start, contract_end, status, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Client not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── DELETE /api/clients/:id ──────────────────────────────────────────────
router.delete("/:id", authorize("admin"), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query("DELETE FROM clients WHERE id = $1", [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: "Client not found" });
    res.json({ message: "Client deleted" });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
