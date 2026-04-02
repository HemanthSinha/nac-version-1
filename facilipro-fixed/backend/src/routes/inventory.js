const express = require("express");
const { body } = require("express-validator");
const pool = require("../db/pool");
const { authenticate, authorize } = require("../middleware/auth");
const { validate } = require("../middleware/error");

const router = express.Router();
router.use(authenticate);

// ─── GET /api/inventory?search=&category=&status=&page=&limit= ───────────
router.get("/", async (req, res, next) => {
  try {
    const { search = "", category = "", status = "", page = 1, limit = 50 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const conditions = [];
    const params = [];
    let p = 1;

    if (search) {
      conditions.push(`(LOWER(name) LIKE $${p} OR LOWER(id) LIKE $${p})`);
      params.push(`%${search.toLowerCase()}%`);
      p++;
    }
    if (category) {
      conditions.push(`category = $${p}`);
      params.push(category);
      p++;
    }
    if (status === "In Stock") {
      conditions.push(`quantity >= min_quantity`);
    } else if (status === "Low Stock") {
      conditions.push(`quantity > 0 AND quantity < min_quantity`);
    } else if (status === "Out of Stock") {
      conditions.push(`quantity = 0`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const { rows } = await pool.query(
      `SELECT *,
         CASE
           WHEN quantity = 0               THEN 'Out of Stock'
           WHEN quantity < min_quantity    THEN 'Low Stock'
           ELSE 'In Stock'
         END AS status,
         COUNT(*) OVER() AS total_count
       FROM inventory ${where}
       ORDER BY id
       LIMIT $${p} OFFSET $${p + 1}`,
      [...params, parseInt(limit), offset]
    );

    const total = rows.length > 0 ? parseInt(rows[0].total_count) : 0;
    res.json({ data: rows, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/inventory/stats ─────────────────────────────────────────────
router.get("/stats", async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        COUNT(*) AS total_items,
        COUNT(*) FILTER (WHERE quantity >= min_quantity AND quantity > 0) AS in_stock,
        COUNT(*) FILTER (WHERE quantity > 0 AND quantity < min_quantity)  AS low_stock,
        COUNT(*) FILTER (WHERE quantity = 0)                              AS out_of_stock
      FROM inventory
    `);
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/inventory/low-stock-alerts ─────────────────────────────────
router.get("/low-stock-alerts", async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT *,
        CASE WHEN quantity = 0 THEN 'Out of Stock' ELSE 'Low Stock' END AS status
      FROM inventory
      WHERE quantity < min_quantity
      ORDER BY (quantity::float / NULLIF(min_quantity, 0)) ASC
    `);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/inventory/:id ───────────────────────────────────────────────
router.get("/:id", async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT *,
         CASE
           WHEN quantity = 0            THEN 'Out of Stock'
           WHEN quantity < min_quantity THEN 'Low Stock'
           ELSE 'In Stock'
         END AS status
       FROM inventory WHERE id = $1`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Inventory item not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/inventory ──────────────────────────────────────────────────
router.post(
  "/",
  authorize("admin", "manager"),
  [
    body("id").notEmpty().withMessage("Item ID required"),
    body("name").notEmpty().withMessage("Item name required"),
    body("category").notEmpty().withMessage("Category required"),
    body("quantity").isInt({ min: 0 }).withMessage("Quantity must be a non-negative integer"),
    body("min_quantity").isInt({ min: 0 }).withMessage("Min quantity must be a non-negative integer"),
  ],
  validate,
  async (req, res, next) => {
    try {
      const { id, name, category, quantity, min_quantity, supplier, unit = "pcs" } = req.body;
      const { rows } = await pool.query(
        `INSERT INTO inventory (id, name, category, quantity, min_quantity, supplier, unit, last_updated)
         VALUES ($1,$2,$3,$4,$5,$6,$7,CURRENT_DATE) RETURNING *`,
        [id, name, category, quantity, min_quantity, supplier || null, unit]
      );
      res.status(201).json(rows[0]);
    } catch (err) {
      next(err);
    }
  }
);

// ─── PUT /api/inventory/:id ───────────────────────────────────────────────
router.put("/:id", authorize("admin", "manager"), async (req, res, next) => {
  try {
    const { name, category, quantity, min_quantity, supplier, unit } = req.body;
    const { rows } = await pool.query(
      `UPDATE inventory SET
         name         = COALESCE($1, name),
         category     = COALESCE($2, category),
         quantity     = COALESCE($3, quantity),
         min_quantity = COALESCE($4, min_quantity),
         supplier     = COALESCE($5, supplier),
         unit         = COALESCE($6, unit),
         last_updated = CURRENT_DATE
       WHERE id = $7 RETURNING *`,
      [name, category, quantity, min_quantity, supplier, unit, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Inventory item not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── PATCH /api/inventory/:id/adjust ─────────────────────────────────────
// Increment or decrement quantity safely
router.patch("/:id/adjust", authorize("admin", "manager", "technician"), async (req, res, next) => {
  try {
    const { adjustment } = req.body; // positive = add, negative = consume
    if (typeof adjustment !== "number") {
      return res.status(422).json({ error: "adjustment must be a number" });
    }
    const { rows } = await pool.query(
      `UPDATE inventory SET
         quantity     = GREATEST(0, quantity + $1),
         last_updated = CURRENT_DATE
       WHERE id = $2 RETURNING *`,
      [adjustment, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: "Inventory item not found" });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── DELETE /api/inventory/:id ────────────────────────────────────────────
router.delete("/:id", authorize("admin"), async (req, res, next) => {
  try {
    const { rowCount } = await pool.query("DELETE FROM inventory WHERE id = $1", [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: "Inventory item not found" });
    res.json({ message: "Inventory item deleted" });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
