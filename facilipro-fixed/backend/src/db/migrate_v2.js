/**
 * Migration v2 — 4-role system
 * Run: node src/db/migrate_v2.js
 */
require("dotenv").config();
const pool = require("./pool");

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // ── Update users role constraint to include 'client' ──
    await client.query(`ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check`);
    await client.query(`
      ALTER TABLE users ADD CONSTRAINT users_role_check
        CHECK (role IN ('admin','hr','accounts','manager','technician','client'))
    `);

    // ── Employee: add type, designated client, manager link ──
    await client.query(`
      ALTER TABLE employees
        ADD COLUMN IF NOT EXISTS employee_type VARCHAR(20) DEFAULT 'non-designated'
          CHECK (employee_type IN ('designated','non-designated')),
        ADD COLUMN IF NOT EXISTS designated_client_id VARCHAR(20)
          REFERENCES clients(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS manager_user_id INT
          REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS contract_start DATE,
        ADD COLUMN IF NOT EXISTS contract_end DATE
    `);

    // ── Clients: add user login, manager link, site info ──
    await client.query(`
      ALTER TABLE clients
        ADD COLUMN IF NOT EXISTS user_id INT REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS manager_user_id INT REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS site_address TEXT,
        ADD COLUMN IF NOT EXISTS building_type VARCHAR(100) DEFAULT 'Residential',
        ADD COLUMN IF NOT EXISTS total_units INT DEFAULT 0
    `);

    // ── Manager-Client assignments ──
    await client.query(`
      CREATE TABLE IF NOT EXISTS manager_client_assignments (
        manager_user_id INT REFERENCES users(id) ON DELETE CASCADE,
        client_id VARCHAR(20) REFERENCES clients(id) ON DELETE CASCADE,
        assigned_date DATE DEFAULT CURRENT_DATE,
        is_primary BOOLEAN DEFAULT TRUE,
        PRIMARY KEY (manager_user_id, client_id)
      )
    `);

    // ── Service requests: add client-submitted flag & tracking ──
    await client.query(`
      ALTER TABLE service_requests
        ADD COLUMN IF NOT EXISTS submitted_by_client BOOLEAN DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS client_rating INT CHECK (client_rating BETWEEN 1 AND 5),
        ADD COLUMN IF NOT EXISTS client_feedback TEXT,
        ADD COLUMN IF NOT EXISTS estimated_completion DATE,
        ADD COLUMN IF NOT EXISTS manager_validated_at TIMESTAMPTZ
    `);

    // ── Attendance: manager validation ──
    await client.query(`
      ALTER TABLE attendance
        ADD COLUMN IF NOT EXISTS total_duration_minutes INT DEFAULT 0,
        ADD COLUMN IF NOT EXISTS validated_by INT REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS validated_at TIMESTAMPTZ
    `);

    // ── attendance_sessions (from prior migration, idempotent) ──
    await client.query(`
      CREATE TABLE IF NOT EXISTS attendance_sessions (
        id SERIAL PRIMARY KEY,
        attendance_id INT REFERENCES attendance(id) ON DELETE CASCADE,
        employee_id VARCHAR(20) REFERENCES employees(id) ON DELETE CASCADE,
        date DATE NOT NULL,
        check_in TIMESTAMPTZ,
        check_out TIMESTAMPTZ,
        check_in_lat DECIMAL(10,8),
        check_in_lng DECIMAL(11,8),
        check_in_address TEXT,
        check_out_lat DECIMAL(10,8),
        check_out_lng DECIMAL(11,8),
        check_out_address TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_att_sessions_emp_date
        ON attendance_sessions(employee_id, date)
    `);

    // ── Salary: manager approval flow ──
    await client.query(`
      ALTER TABLE salary
        ADD COLUMN IF NOT EXISTS manager_approved BOOLEAN DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS manager_approved_by INT REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS manager_approved_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS manager_notes TEXT
    `);

    await client.query("COMMIT");
    console.log("✅  migrate_v2 complete");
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
