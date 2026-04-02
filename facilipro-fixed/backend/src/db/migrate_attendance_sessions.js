/**
 * Migration: attendance_sessions
 * Adds support for multiple check-in/check-out pairs per day with geolocation.
 * Run: node src/db/migrate_attendance_sessions.js
 */

const pool = require("./pool");

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // ── attendance_sessions ───────────────────────────────────────────────────
    await client.query(`
      CREATE TABLE IF NOT EXISTS attendance_sessions (
        id            SERIAL PRIMARY KEY,
        attendance_id INTEGER REFERENCES attendance(id) ON DELETE CASCADE,
        employee_id   VARCHAR(20) REFERENCES employees(id) ON DELETE CASCADE,
        date          DATE NOT NULL,
        check_in      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        check_in_lat  DECIMAL(10,8),
        check_in_lng  DECIMAL(11,8),
        check_out     TIMESTAMPTZ,
        check_out_lat DECIMAL(10,8),
        check_out_lng DECIMAL(11,8),
        created_at    TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_att_sessions_employee_date
        ON attendance_sessions(employee_id, date);
    `);

    // Add total_minutes column to attendance if it doesn't exist
    await client.query(`
      ALTER TABLE attendance ADD COLUMN IF NOT EXISTS total_minutes INTEGER DEFAULT 0;
    `);

    await client.query("COMMIT");
    console.log("✅  attendance_sessions migration complete.");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Migration failed:", err.message);
    process.exit(1);
  } finally {
    client.release();
    pool.end();
  }
}

migrate();
