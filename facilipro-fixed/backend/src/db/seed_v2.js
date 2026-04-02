/**
 * Seed v2 — Demo credentials for all 4 roles
 * Run: node src/db/seed_v2.js
 *
 * DEMO CREDENTIALS:
 *   Admin    → admin@facilipro.com     / Admin@2026
 *   Manager  → manager@facilipro.com   / Manager@2026
 *   Employee → employee@facilipro.com  / Employee@2026
 *   Client   → client@facilipro.com    / Client@2026
 */
require("dotenv").config();
const pool = require("./pool");
const bcrypt = require("bcryptjs");

async function seed() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const hash = await bcrypt.hash("FaciliPro@2026", 12);

    // ── Demo admin ──
    await client.query(`
      INSERT INTO users (name, email, password_hash, role) VALUES
        ('Admin User',        'admin@facilipro.com',    $1, 'admin'),
        ('Ops Manager',       'manager@facilipro.com',  $1, 'manager'),
        ('Ali Hassan',        'employee@facilipro.com', $1, 'technician'),
        ('Marina Heights FM', 'client@facilipro.com',   $1, 'client')
      ON CONFLICT (email) DO UPDATE SET
        password_hash = EXCLUDED.password_hash,
        role = EXCLUDED.role
    `, [hash]);

    // Get user IDs
    const { rows: users } = await client.query(
      `SELECT id, email, role FROM users WHERE email IN ($1,$2,$3,$4)`,
      ['admin@facilipro.com','manager@facilipro.com','employee@facilipro.com','client@facilipro.com']
    );
    const userMap = Object.fromEntries(users.map(u => [u.email, u.id]));

    const managerId = userMap['manager@facilipro.com'];
    const empUserId = userMap['employee@facilipro.com'];
    const clientUserId = userMap['client@facilipro.com'];

    // ── Link client user to CLT-001 (Marina Heights) ──
    await client.query(`
      UPDATE clients SET
        user_id = $1,
        manager_user_id = $2,
        building_type = 'Residential',
        total_units = 240,
        site_address = 'Marina Walk, Dubai Marina, Dubai, UAE'
      WHERE id = 'CLT-001'
    `, [clientUserId, managerId]);

    // Assign manager to CLT-001 and CLT-002
    await client.query(`
      INSERT INTO manager_client_assignments (manager_user_id, client_id, is_primary) VALUES
        ($1, 'CLT-001', true),
        ($1, 'CLT-002', false)
      ON CONFLICT DO NOTHING
    `, [managerId]);

    // ── Link employee user to EMP-001 as designated ──
    await client.query(`
      UPDATE employees SET
        user_id = $1,
        employee_type = 'designated',
        designated_client_id = 'CLT-001',
        manager_user_id = $2
      WHERE id = 'EMP-001'
    `, [empUserId, managerId]);

    await client.query("COMMIT");
    console.log("✅  seed_v2 complete");
    console.log("");
    console.log("DEMO CREDENTIALS:");
    console.log("  Admin    → admin@facilipro.com     / FaciliPro@2026");
    console.log("  Manager  → manager@facilipro.com   / FaciliPro@2026");
    console.log("  Employee → employee@facilipro.com  / FaciliPro@2026");
    console.log("  Client   → client@facilipro.com    / FaciliPro@2026");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Seed failed:", err.message);
    process.exit(1);
  } finally {
    client.release();
    pool.end();
  }
}

seed();
