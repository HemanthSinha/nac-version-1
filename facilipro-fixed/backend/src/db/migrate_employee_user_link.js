/**
 * Migration: Link employees to users via user_id
 *
 * Run with:
 *   node src/db/migrate_employee_user_link.js
 *
 * This migration:
 *  1. Adds user_id column to employees (if not already present)
 *  2. Creates a seed technician user (ali.hassan@facilipro.in / FaciliPro@2026)
 *     and links it to EMP-001 so the Employee Portal works out of the box.
 *
 * Safe to run multiple times (idempotent).
 */

require("dotenv").config();
const pool = require("./pool");
const bcrypt = require("bcryptjs");

async function migrate() {
  const client = await pool.connect();
  try {
    console.log("🔄  Running employee ↔ user link migration...");
    await client.query("BEGIN");

    // 1. Add user_id column if missing
    await client.query(`
      ALTER TABLE employees
        ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE SET NULL;
    `);
    console.log("   ✓ employees.user_id column ready");

    // 2. Add index for fast lookup
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_employees_user_id ON employees(user_id);
    `);
    console.log("   ✓ index on employees.user_id ready");

    // 3. Ensure a technician user exists for testing
    const passwordHash = await bcrypt.hash("FaciliPro@2026", 12);

    const userResult = await client.query(`
      INSERT INTO users (name, email, password_hash, role)
      VALUES ('Ali Hassan', 'ali.hassan@facilipro.in', $1, 'technician')
      ON CONFLICT (email) DO UPDATE SET role = 'technician'
      RETURNING id
    `, [passwordHash]);

    const userId = userResult.rows[0].id;
    console.log(`   ✓ technician user ready (id=${userId})`);

    // 4. Link EMP-001 to that user
    await client.query(`
      UPDATE employees SET user_id = $1 WHERE id = 'EMP-001'
    `, [userId]);
    console.log("   ✓ EMP-001 linked to user_id=" + userId);

    await client.query("COMMIT");
    console.log("✅  Migration completed successfully");
    console.log("");
    console.log("   Employee Portal test credentials:");
    console.log("   Email   : ali.hassan@facilipro.in");
    console.log("   Password: FaciliPro@2026");
    console.log("   Role    : technician → maps to 'employee' in the frontend");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌  Migration failed:", err.message);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
