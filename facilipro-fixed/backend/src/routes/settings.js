/**
 * Settings Routes  /api/settings
 * Key-value store for all configurable dropdown lists.
 * Admin only for writes; authenticated users can read.
 */
const express = require("express");
const pool = require("../db/pool");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate);

// Default factory — always returned if DB has no custom value
const DEFAULTS = {
  departments:          ["Electrical","Plumbing","Housekeeping","STP/WTP","Pool","Administration","Civil","Security"],
  service_types:        ["Electrical","Plumbing","Housekeeping","Pool Maintenance","STP Maintenance","Chemical Management","Civil Works","Painting","Carpentry","Other"],
  contract_types:       ["Full Facility Management","Electrical & Plumbing","Housekeeping & Pool","STP/WTP Maintenance","Electrical Only","Plumbing & STP/WTP","Pool & Housekeeping","Plumbing Only","Chemical Management"],
  inventory_categories: ["Electrical","Plumbing","Pool Chemical","Housekeeping","Fuel","STP/WTP","Civil","Tools","Safety"],
  building_types:       ["Residential","Commercial","Industrial","Hospitality","Mixed Use","Healthcare","Educational"],
  employee_roles:       ["Senior Technician","Lead Plumber","Technician","Electrician","Plumber","Supervisor","Plant Operator","Pool Technician","Maintenance Engineer","HR Officer","Accounts Officer","Cleaner","Security Guard"],
  priorities:           ["High","Medium","Low"],
  attendance_statuses:  ["Present","Absent","On Leave","Late"],
  work_order_statuses:  ["Pending","Assigned","In Progress","Completed","Cancelled"],
  client_statuses:      ["Active","Inactive","Pending","Expiring","Expired"],
  employee_statuses:    ["Active","Inactive","On Leave"],
};

// Ensure table exists
async function ensureTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key   VARCHAR(100) PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
}

// ── GET /api/settings ──────────────────────────────────────────────────────
router.get("/", async (req, res, next) => {
  try {
    await ensureTable();
    const { rows } = await pool.query("SELECT key, value FROM app_settings");
    const stored = Object.fromEntries(rows.map(r => [r.key, r.value]));
    // Merge: stored values override defaults, all keys present
    const result = Object.fromEntries(
      Object.entries(DEFAULTS).map(([k, def]) => [k, stored[k] ?? def])
    );
    res.json(result);
  } catch (err) { next(err); }
});

// ── PUT /api/settings ──────────────────────────────────────────────────────
// Body: { key: "departments", value: ["Electrical", "Plumbing", ...] }
router.put("/", authorize("admin"), async (req, res, next) => {
  try {
    await ensureTable();
    const { key, value } = req.body;
    if (!key || !DEFAULTS.hasOwnProperty(key)) {
      return res.status(400).json({ error: `Unknown settings key: ${key}` });
    }
    if (!Array.isArray(value)) {
      return res.status(400).json({ error: "value must be an array" });
    }
    // Must have at least 1 item
    if (value.length === 0) {
      return res.status(400).json({ error: "Must have at least one item" });
    }
    await pool.query(`
      INSERT INTO app_settings (key, value, updated_at)
      VALUES ($1, $2::jsonb, NOW())
      ON CONFLICT (key) DO UPDATE SET value = $2::jsonb, updated_at = NOW()
    `, [key, JSON.stringify(value)]);

    // Return full settings object
    const { rows } = await pool.query("SELECT key, value FROM app_settings");
    const stored = Object.fromEntries(rows.map(r => [r.key, r.value]));
    const result = Object.fromEntries(
      Object.entries(DEFAULTS).map(([k, def]) => [k, stored[k] ?? def])
    );
    res.json(result);
  } catch (err) { next(err); }
});

// ── POST /api/settings/reset/:key ─────────────────────────────────────────
router.post("/reset/:key", authorize("admin"), async (req, res, next) => {
  try {
    await ensureTable();
    const { key } = req.params;
    if (!DEFAULTS.hasOwnProperty(key)) {
      return res.status(400).json({ error: `Unknown key: ${key}` });
    }
    await pool.query("DELETE FROM app_settings WHERE key = $1", [key]);
    res.json({ [key]: DEFAULTS[key] });
  } catch (err) { next(err); }
});

module.exports = router;
