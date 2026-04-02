/**
 * Migration: Biometric Attendance
 * ─────────────────────────────────
 * Adds:
 *  1. biometric_credentials table  — stores WebAuthn public-key data per employee
 *  2. attendance_sessions.method   — tracks how each session was recorded
 *
 * Safe to run multiple times (idempotent).
 * Run: node src/db/migrate_biometric.js
 */

require("dotenv").config();
const pool = require("./pool");

async function migrate() {
  const client = await pool.connect();
  try {
    console.log("🔄  Running biometric migration…");
    await client.query("BEGIN");

    // ── biometric_credentials ──────────────────────────────────────────────────
    // Stores one WebAuthn public-key credential per employee.
    // Raw biometric data is NEVER stored — only the credential ID and public key.
    await client.query(`
      CREATE TABLE IF NOT EXISTS biometric_credentials (
        id              SERIAL PRIMARY KEY,
        employee_id     VARCHAR(20) UNIQUE REFERENCES employees(id) ON DELETE CASCADE,
        credential_id   TEXT NOT NULL,
        public_key_data JSONB,
        created_at      TIMESTAMPTZ DEFAULT NOW(),
        updated_at      TIMESTAMPTZ DEFAULT NOW()
      );
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_bio_creds_employee
        ON biometric_credentials(employee_id);
    `);
    console.log("   ✓ biometric_credentials table ready");

    // ── attendance_sessions.method ─────────────────────────────────────────────
    await client.query(`
      ALTER TABLE attendance_sessions
        ADD COLUMN IF NOT EXISTS method VARCHAR(20) DEFAULT 'manual'
          CHECK (method IN ('manual', 'biometric', 'mock'));
    `);
    console.log("   ✓ attendance_sessions.method column ready");

    await client.query("COMMIT");
    console.log("✅  Biometric migration complete");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌  Migration failed:", err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
