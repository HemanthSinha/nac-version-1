/**
 * FaciliPro — Fix Employee ↔ User Links
 * ────────────────────────────────────────
 * Run this ONCE after db:init or after the old individual migrations
 * to repair the broken user_id links in the employees table.
 *
 * Problem: seed.js creates users at @facilipro.ae but
 * migrate_employee_user_link.js created a DUPLICATE user at @facilipro.in
 * and linked EMP-001 to that. When you log in as ali.hassan@facilipro.ae
 * the employee lookup fails because that user's id != the stored user_id.
 *
 * This script:
 *  1. Links each .ae user to their matching employee by name
 *  2. Links seed_v2 .com users (employee@, manager@, client@) correctly
 *  3. Removes orphan .in duplicate user
 *  4. Prints a final verification table
 *
 * Run: node src/db/fix_user_links.js
 */

require("dotenv").config();
const pool = require("./pool");

async function fix() {
  const client = await pool.connect();
  try {
    console.log("🔧  Fixing employee ↔ user links…\n");
    await client.query("BEGIN");

    // ── Step 1: Map every .ae technician user to the employee with the same name ──
    const { rows: techUsers } = await client.query(`
      SELECT id, name, email FROM users
      WHERE role = 'technician' AND email LIKE '%@facilipro.ae'
    `);

    for (const u of techUsers) {
      const { rows: emps } = await client.query(`
        SELECT id FROM employees WHERE LOWER(name) = LOWER($1) LIMIT 1
      `, [u.name]);

      if (emps.length) {
        await client.query(
          `UPDATE employees SET user_id = $1 WHERE id = $2`,
          [u.id, emps[0].id]
        );
        console.log(`  ✓ Linked user ${u.email} (id=${u.id}) → employee ${emps[0].id}`);
      } else {
        console.log(`  ⚠ No employee found for user ${u.email} — skipped`);
      }
    }

    // ── Step 2: Link the .ae manager user to manager employee role ────────────
    const { rows: mgrUsers } = await client.query(`
      SELECT id, name, email FROM users
      WHERE role IN ('manager','hr','accounts') AND email LIKE '%@facilipro.ae'
    `);
    for (const u of mgrUsers) {
      const { rows: emps } = await client.query(`
        SELECT id FROM employees WHERE LOWER(name) = LOWER($1) LIMIT 1
      `, [u.name]);
      if (emps.length) {
        await client.query(`UPDATE employees SET user_id = $1 WHERE id = $2`, [u.id, emps[0].id]);
        console.log(`  ✓ Linked user ${u.email} (id=${u.id}) → employee ${emps[0].id}`);
      }
    }

    // ── Step 3: Link seed_v2 .com users ──────────────────────────────────────
    // employee@facilipro.com → EMP-001 (Ali Hassan)
    const { rows: empComUser } = await client.query(`
      SELECT id FROM users WHERE email = 'employee@facilipro.com' LIMIT 1
    `);
    if (empComUser.length) {
      await client.query(`UPDATE employees SET user_id = $1 WHERE id = 'EMP-001'`, [empComUser[0].id]);
      console.log(`  ✓ Linked employee@facilipro.com (id=${empComUser[0].id}) → EMP-001`);
    }

    // manager@facilipro.com → no employee row needed (manager accesses via manager portal)
    // client@facilipro.com  → clients.user_id already set by seed_v2

    // ── Step 4: Remove orphan .in duplicate user ──────────────────────────────
    const { rows: inUsers } = await client.query(`
      SELECT id, email FROM users WHERE email LIKE '%@facilipro.in'
    `);
    for (const u of inUsers) {
      // Unlink from employees first to avoid FK constraint
      await client.query(`UPDATE employees SET user_id = NULL WHERE user_id = $1`, [u.id]);
      await client.query(`DELETE FROM users WHERE id = $1`, [u.id]);
      console.log(`  🗑  Removed orphan user ${u.email} (id=${u.id})`);
    }

    await client.query("COMMIT");

    // ── Step 5: Verification report ──────────────────────────────────────────
    console.log("\n📋  Verification — Employee ↔ User link status:\n");
    const { rows: report } = await pool.query(`
      SELECT
        e.id          AS employee_id,
        e.name        AS employee_name,
        e.user_id,
        u.email       AS login_email,
        u.role        AS user_role,
        CASE WHEN e.user_id IS NULL THEN '❌ NOT LINKED' ELSE '✅ linked' END AS status
      FROM employees e
      LEFT JOIN users u ON u.id = e.user_id
      ORDER BY e.id
    `);

    const col = (s, w) => String(s ?? "—").padEnd(w);
    console.log(
      col("EMP ID", 10) + col("NAME", 22) +
      col("USER ID", 10) + col("EMAIL", 32) + "STATUS"
    );
    console.log("─".repeat(90));
    for (const r of report) {
      console.log(
        col(r.employee_id, 10) + col(r.employee_name, 22) +
        col(r.user_id, 10)     + col(r.login_email, 32) + r.status
      );
    }

    const unlinked = report.filter(r => !r.user_id).length;
    console.log("\n" + "─".repeat(90));
    console.log(`  Total: ${report.length} employees · ${unlinked} unlinked\n`);

    if (unlinked > 0) {
      console.log("  ⚠  Some employees have no user account. They cannot log into the Employee Portal.");
      console.log("     Create a user for them via the Admin panel or add them to the seed.\n");
    }

    console.log("═".repeat(60));
    console.log("  Working login credentials for Employee Portal:");
    console.log("─".repeat(60));

    const { rows: loginUsers } = await pool.query(`
      SELECT u.email, u.role, e.id AS emp_id, e.name AS emp_name
      FROM users u
      LEFT JOIN employees e ON e.user_id = u.id
      WHERE u.role = 'technician'
      ORDER BY u.email
    `);
    for (const r of loginUsers) {
      console.log(`  ${r.email.padEnd(35)} → ${r.emp_id ?? "NO EMPLOYEE"} ${r.emp_name ?? ""}`);
    }
    console.log("  Password for all: FaciliPro@2026");
    console.log("═".repeat(60) + "\n");

  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌  Fix failed:", err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

fix();
