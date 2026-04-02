/**
 * FaciliPro — Combined Database Setup
 * ────────────────────────────────────
 * Runs ALL migrations and seeds in the correct order in a single command.
 *
 * Usage:
 *   node src/db/index.js           → migrate + seed (full fresh setup)
 *   node src/db/index.js --migrate → migrations only
 *   node src/db/index.js --seed    → seeds only (tables must already exist)
 *
 * Order:
 *   1. migrate    — base tables (users, employees, attendance, clients, …)
 *   2. migrate_v2 — 4-role system, manager-client assignments, session columns
 *   3. seed       — demo employees, clients, service requests, invoices, etc.
 *   4. seed_v2    — demo admin/manager/employee/client login accounts + links
 */

require("dotenv").config();
const pool    = require("./pool");
const bcrypt  = require("bcryptjs");

// ─────────────────────────────────────────────────────────────────────────────
// MIGRATION 1 — Base schema
// ─────────────────────────────────────────────────────────────────────────────
async function migrateBase(client) {
  console.log("  [1/2] Running base migration…");

  await client.query(`
    -- USERS
    CREATE TABLE IF NOT EXISTS users (
      id            SERIAL PRIMARY KEY,
      name          VARCHAR(150) NOT NULL,
      email         VARCHAR(255) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      role          VARCHAR(50)  NOT NULL CHECK (role IN ('admin','hr','accounts','manager','technician','client')),
      is_active     BOOLEAN DEFAULT TRUE,
      created_at    TIMESTAMPTZ DEFAULT NOW(),
      updated_at    TIMESTAMPTZ DEFAULT NOW()
    );

    -- EMPLOYEES
    CREATE TABLE IF NOT EXISTS employees (
      id           VARCHAR(20)  PRIMARY KEY,
      name         VARCHAR(150) NOT NULL,
      email        VARCHAR(255),
      phone        VARCHAR(50),
      department   VARCHAR(100) NOT NULL,
      role         VARCHAR(100) NOT NULL,
      joined_date  DATE,
      status       VARCHAR(30)  DEFAULT 'Active' CHECK (status IN ('Active','Inactive','On Leave')),
      user_id      INT REFERENCES users(id) ON DELETE SET NULL,
      created_at   TIMESTAMPTZ DEFAULT NOW(),
      updated_at   TIMESTAMPTZ DEFAULT NOW()
    );

    -- ATTENDANCE
    CREATE TABLE IF NOT EXISTS attendance (
      id          SERIAL PRIMARY KEY,
      employee_id VARCHAR(20) REFERENCES employees(id) ON DELETE CASCADE,
      date        DATE NOT NULL,
      check_in    TIME,
      check_out   TIME,
      status      VARCHAR(20) DEFAULT 'Present' CHECK (status IN ('Present','Absent','On Leave','Late')),
      notes       TEXT,
      created_at  TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(employee_id, date)
    );

    -- CLIENTS
    CREATE TABLE IF NOT EXISTS clients (
      id             VARCHAR(20)  PRIMARY KEY,
      name           VARCHAR(200) NOT NULL,
      contact_person VARCHAR(150),
      email          VARCHAR(255),
      phone          VARCHAR(50),
      location       VARCHAR(300),
      contract_type  VARCHAR(200),
      services       TEXT[],
      contract_start DATE,
      contract_end   DATE,
      status         VARCHAR(20) DEFAULT 'Active'
                       CHECK (status IN ('Active','Inactive','Pending','Expiring','Expired')),
      created_at     TIMESTAMPTZ DEFAULT NOW(),
      updated_at     TIMESTAMPTZ DEFAULT NOW()
    );

    -- SERVICE REQUESTS
    CREATE TABLE IF NOT EXISTS service_requests (
      id             VARCHAR(20) PRIMARY KEY,
      client_id      VARCHAR(20) REFERENCES clients(id) ON DELETE SET NULL,
      service_type   VARCHAR(100) NOT NULL,
      description    TEXT,
      priority       VARCHAR(20) DEFAULT 'Medium'
                       CHECK (priority IN ('High','Medium','Low')),
      status         VARCHAR(30) DEFAULT 'Pending'
                       CHECK (status IN ('Pending','Assigned','In Progress','Completed','Cancelled')),
      outcome        VARCHAR(20) CHECK (outcome IN ('Success','Failure')),
      requested_date TIMESTAMPTZ DEFAULT NOW(),
      created_at     TIMESTAMPTZ DEFAULT NOW(),
      updated_at     TIMESTAMPTZ DEFAULT NOW()
    );

    -- WORK ORDERS
    CREATE TABLE IF NOT EXISTS work_orders (
      id              VARCHAR(20) PRIMARY KEY,
      request_id      VARCHAR(20) REFERENCES service_requests(id) ON DELETE SET NULL,
      technician_id   VARCHAR(20) REFERENCES employees(id) ON DELETE SET NULL,
      client_id       VARCHAR(20) REFERENCES clients(id) ON DELETE SET NULL,
      service_type    VARCHAR(100),
      start_date      DATE,
      completion_date DATE,
      status          VARCHAR(30) DEFAULT 'Pending'
                        CHECK (status IN ('Pending','Assigned','In Progress','Completed','Cancelled')),
      outcome         VARCHAR(20) CHECK (outcome IN ('Success','Failure')),
      progress        INT DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
      notes           TEXT,
      created_at      TIMESTAMPTZ DEFAULT NOW(),
      updated_at      TIMESTAMPTZ DEFAULT NOW()
    );

    -- INVENTORY
    CREATE TABLE IF NOT EXISTS inventory (
      id           VARCHAR(20)  PRIMARY KEY,
      name         VARCHAR(200) NOT NULL,
      category     VARCHAR(100) NOT NULL,
      quantity     INT DEFAULT 0,
      min_quantity INT DEFAULT 0,
      supplier     VARCHAR(200),
      unit         VARCHAR(50) DEFAULT 'pcs',
      last_updated DATE DEFAULT CURRENT_DATE,
      created_at   TIMESTAMPTZ DEFAULT NOW(),
      updated_at   TIMESTAMPTZ DEFAULT NOW()
    );

    -- INVOICES
    CREATE TABLE IF NOT EXISTS invoices (
      id                  VARCHAR(20) PRIMARY KEY,
      client_id           VARCHAR(20) REFERENCES clients(id) ON DELETE SET NULL,
      service_description TEXT,
      amount              NUMERIC(12,2) NOT NULL,
      status              VARCHAR(20) DEFAULT 'Pending'
                            CHECK (status IN ('Paid','Pending','Overdue','Cancelled')),
      invoice_date        DATE DEFAULT CURRENT_DATE,
      due_date            DATE,
      paid_date           DATE,
      created_at          TIMESTAMPTZ DEFAULT NOW(),
      updated_at          TIMESTAMPTZ DEFAULT NOW()
    );

    -- SALARY
    CREATE TABLE IF NOT EXISTS salary (
      id          SERIAL PRIMARY KEY,
      employee_id VARCHAR(20) REFERENCES employees(id) ON DELETE CASCADE,
      month       VARCHAR(20) NOT NULL,
      basic       NUMERIC(10,2) DEFAULT 0,
      allowances  NUMERIC(10,2) DEFAULT 0,
      overtime    NUMERIC(10,2) DEFAULT 0,
      deductions  NUMERIC(10,2) DEFAULT 0,
      net         NUMERIC(10,2) GENERATED ALWAYS AS (basic + allowances + overtime - deductions) STORED,
      pay_date    DATE,
      status      VARCHAR(20) DEFAULT 'Pending' CHECK (status IN ('Paid','Pending')),
      created_at  TIMESTAMPTZ DEFAULT NOW(),
      updated_at  TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(employee_id, month)
    );

    -- OFFER LETTERS
    CREATE TABLE IF NOT EXISTS offer_letters (
      id             VARCHAR(20)  PRIMARY KEY,
      candidate_name VARCHAR(150) NOT NULL,
      position       VARCHAR(150) NOT NULL,
      department     VARCHAR(100),
      salary_offered NUMERIC(10,2),
      joining_date   DATE,
      issued_date    DATE DEFAULT CURRENT_DATE,
      status         VARCHAR(20) DEFAULT 'Drafted'
                       CHECK (status IN ('Drafted','Sent','Accepted','Rejected','Expired')),
      valid_till     DATE,
      notes          TEXT,
      issued_by      INT REFERENCES users(id) ON DELETE SET NULL,
      created_at     TIMESTAMPTZ DEFAULT NOW(),
      updated_at     TIMESTAMPTZ DEFAULT NOW()
    );

    -- SUPPORT CONTACTS
    CREATE TABLE IF NOT EXISTS support_contacts (
      id           SERIAL PRIMARY KEY,
      name         VARCHAR(150) NOT NULL,
      role         VARCHAR(100),
      department   VARCHAR(100),
      phone        VARCHAR(50),
      email        VARCHAR(255),
      availability VARCHAR(100),
      is_active    BOOLEAN DEFAULT TRUE,
      created_at   TIMESTAMPTZ DEFAULT NOW(),
      updated_at   TIMESTAMPTZ DEFAULT NOW()
    );

    -- CONTACT ENQUIRIES
    CREATE TABLE IF NOT EXISTS contact_enquiries (
      id         SERIAL PRIMARY KEY,
      name       VARCHAR(150) NOT NULL,
      phone      VARCHAR(50),
      email      VARCHAR(255),
      service    VARCHAR(150),
      message    TEXT,
      status     VARCHAR(20) DEFAULT 'New'
                   CHECK (status IN ('New','Read','Replied','Closed')),
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    -- updated_at trigger function
    CREATE OR REPLACE FUNCTION update_updated_at_column()
    RETURNS TRIGGER AS $func$
    BEGIN
      NEW.updated_at = NOW();
      RETURN NEW;
    END;
    $func$ language 'plpgsql';

    DO $do$
    DECLARE t TEXT;
    BEGIN
      FOREACH t IN ARRAY ARRAY[
        'users','employees','clients','service_requests','work_orders',
        'inventory','invoices','salary','offer_letters','support_contacts'
      ] LOOP
        EXECUTE format(
          'DROP TRIGGER IF EXISTS set_updated_at ON %I;
           CREATE TRIGGER set_updated_at BEFORE UPDATE ON %I
           FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();', t, t
        );
      END LOOP;
    END;
    $do$;
  `);

  console.log("  ✓ Base tables ready");
}

// ─────────────────────────────────────────────────────────────────────────────
// MIGRATION 2 — v2: 4-role system, sessions, manager links
// ─────────────────────────────────────────────────────────────────────────────
async function migrateV2(client) {
  console.log("  [2/2] Running v2 migration…");

  // Role constraint already includes 'client' in the base — safe to skip ALTER
  // but we do it defensively with DROP+ADD
  await client.query(`
    ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
    ALTER TABLE users ADD CONSTRAINT users_role_check
      CHECK (role IN ('admin','hr','accounts','manager','technician','client'));
  `);

  // Employee: extra columns for 4-role system
  await client.query(`
    ALTER TABLE employees
      ADD COLUMN IF NOT EXISTS employee_type VARCHAR(20) DEFAULT 'non-designated'
        CHECK (employee_type IN ('designated','non-designated')),
      ADD COLUMN IF NOT EXISTS designated_client_id VARCHAR(20)
        REFERENCES clients(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS manager_user_id INT
        REFERENCES users(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS contract_start DATE,
      ADD COLUMN IF NOT EXISTS contract_end   DATE;
  `);

  // Index for fast user lookup
  await client.query(`
    CREATE INDEX IF NOT EXISTS idx_employees_user_id ON employees(user_id);
  `);

  // Clients: user login + manager + site info
  await client.query(`
    ALTER TABLE clients
      ADD COLUMN IF NOT EXISTS user_id         INT REFERENCES users(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS manager_user_id INT REFERENCES users(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS site_address    TEXT,
      ADD COLUMN IF NOT EXISTS building_type   VARCHAR(100) DEFAULT 'Residential',
      ADD COLUMN IF NOT EXISTS total_units     INT DEFAULT 0;
  `);

  // Manager-client assignments table
  await client.query(`
    CREATE TABLE IF NOT EXISTS manager_client_assignments (
      manager_user_id INT         REFERENCES users(id)   ON DELETE CASCADE,
      client_id       VARCHAR(20) REFERENCES clients(id) ON DELETE CASCADE,
      assigned_date   DATE DEFAULT CURRENT_DATE,
      is_primary      BOOLEAN DEFAULT TRUE,
      PRIMARY KEY (manager_user_id, client_id)
    );
  `);

  // Service requests: client-submitted tracking
  await client.query(`
    ALTER TABLE service_requests
      ADD COLUMN IF NOT EXISTS submitted_by_client   BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS client_rating         INT CHECK (client_rating BETWEEN 1 AND 5),
      ADD COLUMN IF NOT EXISTS client_feedback       TEXT,
      ADD COLUMN IF NOT EXISTS estimated_completion  DATE,
      ADD COLUMN IF NOT EXISTS manager_validated_at  TIMESTAMPTZ;
  `);

  // Attendance: duration + validation
  await client.query(`
    ALTER TABLE attendance
      ADD COLUMN IF NOT EXISTS total_duration_minutes INT DEFAULT 0,
      ADD COLUMN IF NOT EXISTS total_minutes          INT DEFAULT 0,
      ADD COLUMN IF NOT EXISTS validated_by           INT REFERENCES users(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS validated_at           TIMESTAMPTZ;
  `);

  // Attendance sessions (multi-check-in/out per day with geolocation)
  await client.query(`
    CREATE TABLE IF NOT EXISTS attendance_sessions (
      id              SERIAL PRIMARY KEY,
      attendance_id   INT         REFERENCES attendance(id) ON DELETE CASCADE,
      employee_id     VARCHAR(20) REFERENCES employees(id) ON DELETE CASCADE,
      date            DATE NOT NULL,
      check_in        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      check_in_lat    DECIMAL(10,8),
      check_in_lng    DECIMAL(11,8),
      check_in_address TEXT,
      check_out       TIMESTAMPTZ,
      check_out_lat   DECIMAL(10,8),
      check_out_lng   DECIMAL(11,8),
      check_out_address TEXT,
      created_at      TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_att_sessions_emp_date
      ON attendance_sessions(employee_id, date);
  `);

  // Salary: manager approval flow
  await client.query(`
    ALTER TABLE salary
      ADD COLUMN IF NOT EXISTS manager_approved    BOOLEAN DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS manager_approved_by INT REFERENCES users(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS manager_approved_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS manager_notes       TEXT;
  `);

  // Biometric credentials table (WebAuthn public keys — no raw biometric data)
  await client.query(`
    CREATE TABLE IF NOT EXISTS biometric_credentials (
      id             SERIAL PRIMARY KEY,
      employee_id    VARCHAR(20) UNIQUE REFERENCES employees(id) ON DELETE CASCADE,
      credential_id  TEXT NOT NULL,
      public_key_data JSONB,
      created_at     TIMESTAMPTZ DEFAULT NOW(),
      updated_at     TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_bio_creds_employee ON biometric_credentials(employee_id);
  `);

  // Add method column to attendance_sessions
  await client.query(`
    ALTER TABLE attendance_sessions
      ADD COLUMN IF NOT EXISTS method VARCHAR(20) DEFAULT 'manual'
        CHECK (method IN ('manual','biometric','mock'));
  `);

  console.log("  ✓ v2 schema extensions ready");
}

// ─────────────────────────────────────────────────────────────────────────────
// SEED 1 — Core demo data
// ─────────────────────────────────────────────────────────────────────────────
async function seedBase(client) {
  console.log("  [1/2] Seeding core demo data…");

  const hash = await bcrypt.hash("FaciliPro@2026", 12);

  await client.query(`
    INSERT INTO users (name, email, password_hash, role) VALUES
      ('Admin User',    'admin@facilipro.ae',       $1, 'admin'),
      ('Sarah HR',      'hr@facilipro.ae',           $1, 'hr'),
      ('Accounts Team', 'accounts@facilipro.ae',     $1, 'accounts'),
      ('Ops Manager',   'manager@facilipro.ae',      $1, 'manager'),
      ('Ali Hassan',    'ali.hassan@facilipro.ae',   $1, 'technician')
    ON CONFLICT (email) DO NOTHING
  `, [hash]);

  // ── Link each technician user to their employee record by name ──────────────
  const { rows: techUsers } = await client.query(`
    SELECT id, name FROM users WHERE role = 'technician' AND email LIKE '%@facilipro.ae'
  `);
  for (const u of techUsers) {
    await client.query(
      `UPDATE employees SET user_id = $1 WHERE LOWER(name) = LOWER($2)`,
      [u.id, u.name]
    );
  }

  await client.query(`
    INSERT INTO employees (id, name, phone, department, role, joined_date, status) VALUES
      ('EMP-001','Ali Hassan',       '+971 50 111 2233','Electrical',    'Senior Technician','2021-01-12','Active'),
      ('EMP-002','Raj Patel',        '+971 55 234 5678','Plumbing',      'Lead Plumber',     '2020-03-03','Active'),
      ('EMP-003','Maria Santos',     '+971 50 345 6789','Housekeeping',  'Supervisor',       '2019-07-15','Active'),
      ('EMP-004','Khalid Mohammed',  '+971 56 456 7890','STP/WTP',       'Plant Operator',   '2021-11-22','Active'),
      ('EMP-005','James Kimani',     '+971 54 567 8901','Pool',          'Pool Technician',  '2022-02-08','Active'),
      ('EMP-006','Nour Al-Zahra',    '+971 52 678 9012','Administration','HR Officer',       '2020-09-01','Active'),
      ('EMP-007','Priya Sharma',     '+971 50 789 0123','Electrical',    'Electrician',      '2022-05-20','Active'),
      ('EMP-008','Yusuf Osman',      '+971 55 890 1234','Plumbing',      'Plumber',          '2021-08-11','Active'),
      ('EMP-009','Chen Wei',         '+971 56 901 2345','STP/WTP',       'Lab Analyst',      '2023-01-09','Active'),
      ('EMP-010','Fatima Al-Sayed',  '+971 52 012 3456','Administration','Accountant',       '2020-06-15','Active'),
      ('EMP-011','Daniel Okafor',    '+971 54 123 4567','Electrical',    'Technician',       '2022-11-01','Active'),
      ('EMP-012','Lena Petrova',     '+971 50 234 5679','Housekeeping',  'Cleaner',          '2021-03-22','Active')
    ON CONFLICT (id) DO NOTHING
  `);

  await client.query(`
    INSERT INTO clients (id, name, contact_person, email, phone, location, services, contract_start, contract_end, status) VALUES
      ('CLT-001','Marina Heights FM',   'Ahmed Al-Mansouri','ops@marinaheights.ae',   '+971 4 111 2233','Dubai Marina, Dubai',        ARRAY['Electrical','Plumbing','Housekeeping','Pool','STP/WTP'], '2024-01-01','2026-12-31','Active'),
      ('CLT-002','Jumeirah Living',     'Sarah Williams',   'fm@jumeirah.ae',          '+971 4 222 3344','Jumeirah Beach Road, Dubai',  ARRAY['Electrical','Plumbing'],                               '2023-06-01','2026-05-31','Active'),
      ('CLT-003','Al Barsha Towers',   'Khalid Hassan',    'maintenance@albarsha.ae', '+971 4 333 4455','Al Barsha, Dubai',            ARRAY['Housekeeping','Pool'],                                 '2024-03-01','2026-02-28','Active'),
      ('CLT-004','Palm Residences',    'Monica Ferreira',  'gm@palmres.ae',           '+971 4 444 5566','Palm Jumeirah, Dubai',        ARRAY['Electrical','Plumbing','Pool','Housekeeping'],         '2025-01-01','2027-12-31','Active'),
      ('CLT-005','Business Bay Plaza', 'Tariq Al-Farsi',   'bldg@bbplaza.ae',         '+971 4 555 6677','Business Bay, Dubai',         ARRAY['STP/WTP','Electrical'],                               '2023-09-01','2025-08-31','Active'),
      ('CLT-006','Downtown Views',     'Lena Popova',      'prop@dtviews.ae',         '+971 4 666 7788','Downtown Dubai, Dubai',       ARRAY['Electrical','Housekeeping'],                          '2024-06-01','2026-05-31','Active'),
      ('CLT-007','DIFC Offices',       'James Thornton',   'fm@difc-offices.ae',      '+971 4 777 8899','DIFC, Dubai',                 ARRAY['Plumbing','STP/WTP'],                                 '2025-02-01','2027-01-31','Active'),
      ('CLT-008','Green Valley Villas','Nina Popov',        'gm@gvvillas.ae',          '+971 4 888 9900','Al Barsha, Dubai',            ARRAY['Electrical','Plumbing','Housekeeping','Pool'],         '2024-01-01','2026-12-31','Active'),
      ('CLT-009','Nakheel Properties', 'Sarah Johnson',    'fm@nakheel.ae',           '+971 4 999 0011','Palm Jumeirah, Dubai',        ARRAY['STP/WTP'],                                            '2025-01-01','2026-12-31','Active'),
      ('CLT-010','Aldar Community',    'Maryam Al-Ali',    'maintenance@aldar.ae',    '+971 2 100 2020','Yas Island, Abu Dhabi',       ARRAY['Pool','Housekeeping'],                                '2025-05-01','2026-04-30','Active')
    ON CONFLICT (id) DO NOTHING
  `);

  await client.query(`
    INSERT INTO service_requests (id, client_id, service_type, description, priority, status, requested_date) VALUES
      ('SR-2024','CLT-001','Electrical',          'Main distribution board inspection and repair', 'High',  'In Progress','2026-03-16 09:30:00'),
      ('SR-2023','CLT-002','Plumbing',            'Water leakage in basement parking level 2',     'Medium','Completed',  '2026-03-16 08:15:00'),
      ('SR-2022','CLT-003','Housekeeping',         'Deep clean of all common areas and lobby',      'Low',   'Pending',   '2026-03-15 14:00:00'),
      ('SR-2021','CLT-004','Pool Maintenance',    'Monthly pool chemical balancing and cleaning',  'Medium','Completed',  '2026-03-15 10:00:00'),
      ('SR-2020','CLT-005','STP Maintenance',     'STP plant monthly service and sludge disposal', 'High',  'In Progress','2026-03-14 11:00:00'),
      ('SR-2019','CLT-006','Electrical',          'Emergency lighting replacement in corridors',   'High',  'Assigned',  '2026-03-14 09:00:00'),
      ('SR-2018','CLT-001','Chemical Management', 'Pool area chemical restocking and treatment',   'Low',   'Completed', '2026-03-13 13:00:00'),
      ('SR-2017','CLT-007','Plumbing',            'Industrial pipe replacement in production area','Medium','Assigned',  '2026-03-13 10:00:00'),
      ('SR-2016','CLT-008','Housekeeping',         'Weekly villa cleaning schedule',                'Low',   'Pending',   '2026-03-12 09:00:00'),
      ('SR-2015','CLT-009','STP Maintenance',     'Quarterly STP plant performance audit',         'High',  'Completed', '2026-03-12 08:00:00')
    ON CONFLICT (id) DO NOTHING
  `);

  await client.query(`
    INSERT INTO work_orders (id, request_id, technician_id, client_id, service_type, start_date, completion_date, status, progress) VALUES
      ('WO-1024','SR-2024','EMP-001','CLT-001','Electrical',       '2026-03-16','2026-03-17','In Progress',60),
      ('WO-1023','SR-2023','EMP-002','CLT-002','Plumbing',         '2026-03-16','2026-03-16','Completed',  100),
      ('WO-1022','SR-2022', NULL,    'CLT-003','Housekeeping',     NULL,        NULL,        'Pending',    0),
      ('WO-1021','SR-2021','EMP-005','CLT-004','Pool Maintenance', '2026-03-15','2026-03-15','Completed',  100),
      ('WO-1020','SR-2020','EMP-004','CLT-005','STP Maintenance',  '2026-03-14','2026-03-18','In Progress',35),
      ('WO-1019','SR-2019','EMP-011','CLT-006','Electrical',       '2026-03-14','2026-03-15','Assigned',   10),
      ('WO-1018','SR-2018','EMP-012','CLT-001','Chemical Management','2026-03-13','2026-03-13','Completed',100),
      ('WO-1017','SR-2017','EMP-009','CLT-007','Plumbing',         '2026-03-13','2026-03-14','Assigned',   15),
      ('WO-1016','SR-2016', NULL,    'CLT-008','Housekeeping',     NULL,        NULL,        'Pending',    0),
      ('WO-1015','SR-2015','EMP-012','CLT-009','STP Maintenance',  '2026-03-12','2026-03-12','Completed',  100)
    ON CONFLICT (id) DO NOTHING
  `);

  await client.query(`
    INSERT INTO inventory (id, name, category, quantity, min_quantity, supplier, unit, last_updated) VALUES
      ('INV-001','Chlorine Tablets (50kg)',        'Pool Chemical',12, 20, 'ChemSupply UAE',   'bags', '2026-03-15'),
      ('INV-002','pH Minus Chemical (25L)',         'Pool Chemical', 5, 15, 'AquaChem LLC',     'drums','2026-03-14'),
      ('INV-003','Electrical Cables 2.5mm (100m)', 'Electrical',    8, 25, 'ElectroTech UAE',  'rolls','2026-03-13'),
      ('INV-004','PVC Pipes 4 inch (6m)',           'Plumbing',      0, 30, 'PipeMasters LLC',  'pcs',  '2026-03-12'),
      ('INV-005','Circuit Breakers (20A)',          'Electrical',   45, 20, 'ElectroTech UAE',  'pcs',  '2026-03-16'),
      ('INV-006','Floor Cleaning Solution (20L)',   'Housekeeping', 32, 15, 'CleanPro Supplies','cans', '2026-03-15'),
      ('INV-007','Pipe Fittings (Set)',             'Plumbing',      0, 50, 'PipeMasters LLC',  'sets', '2026-03-10'),
      ('INV-008','Diesel for Generator (200L)',     'Fuel',        150,100, 'UAE Fuel Corp',    'L',    '2026-03-16'),
      ('INV-009','Microfiber Cloths (Pack 50)',     'Housekeeping', 18, 30, 'CleanPro Supplies','packs','2026-03-14'),
      ('INV-010','Bleaching Powder (25kg)',         'Housekeeping', 40, 20, 'CleanPro Supplies','bags', '2026-03-15'),
      ('INV-011','CCTV Cables (50m)',               'Electrical',   22, 15, 'ElectroTech UAE',  'rolls','2026-03-13'),
      ('INV-012','Water Treatment Chemical (10L)',  'STP/WTP',       6, 20, 'AquaChem LLC',     'drums','2026-03-11')
    ON CONFLICT (id) DO NOTHING
  `);

  await client.query(`
    INSERT INTO invoices (id, client_id, service_description, amount, status, invoice_date, due_date) VALUES
      ('INV-5024','CLT-001','Full Facility Management – March',  18500,'Paid',   '2026-03-01','2026-03-15'),
      ('INV-5023','CLT-002','Electrical & Plumbing – March',     9200,'Paid',   '2026-03-01','2026-03-15'),
      ('INV-5022','CLT-003','Housekeeping & Pool – February',   12400,'Overdue','2026-02-01','2026-02-15'),
      ('INV-5021','CLT-004','Full Facility Management – March', 22000,'Pending','2026-03-01','2026-03-15'),
      ('INV-5020','CLT-005','STP/WTP Maintenance – March',       6800,'Paid',   '2026-03-01','2026-03-15'),
      ('INV-5019','CLT-006','Electrical – February',             4500,'Overdue','2026-02-01','2026-02-15'),
      ('INV-5018','CLT-007','Plumbing & STP/WTP – March',       11000,'Pending','2026-03-01','2026-03-20'),
      ('INV-5017','CLT-008','Full Facility Management – March', 16500,'Paid',   '2026-03-01','2026-03-15'),
      ('INV-5016','CLT-009','STP/WTP Maintenance – February',    7200,'Paid',   '2026-02-01','2026-02-15'),
      ('INV-5015','CLT-010','Pool & Housekeeping – March',       8900,'Pending','2026-03-01','2026-03-20')
    ON CONFLICT (id) DO NOTHING
  `);

  await client.query(`
    INSERT INTO salary (employee_id, month, basic, allowances, overtime, deductions, pay_date, status) VALUES
      ('EMP-001','March 2026',4500,800,350,200,'2026-03-28','Pending'),
      ('EMP-002','March 2026',4200,700,200,150,'2026-03-28','Pending'),
      ('EMP-003','March 2026',3800,600,100,120,'2026-02-28','Paid'),
      ('EMP-004','March 2026',5000,900,400,250,'2026-02-28','Paid'),
      ('EMP-005','March 2026',3600,600,  0,100,'2026-03-28','Pending'),
      ('EMP-006','March 2026',6000,1200, 0,300,'2026-02-28','Paid'),
      ('EMP-007','March 2026',4000,700,150,180,'2026-02-28','Paid'),
      ('EMP-008','March 2026',5500,1000, 0,275,'2026-03-28','Pending'),
      ('EMP-009','March 2026',3900,650,250,160,'2026-02-28','Paid'),
      ('EMP-010','March 2026',3500,600,  0,100,'2026-02-28','Paid'),
      ('EMP-011','March 2026',4100,700,200,190,'2026-03-28','Pending'),
      ('EMP-012','March 2026',5200,950,300,220,'2026-02-28','Paid')
    ON CONFLICT (employee_id, month) DO NOTHING
  `);

  await client.query(`
    INSERT INTO attendance (employee_id, date, check_in, check_out, status) VALUES
      ('EMP-001','2026-03-16','07:52','17:10','Present'),
      ('EMP-002','2026-03-16','08:03','17:00','Present'),
      ('EMP-003','2026-03-16','07:45','16:45','Present'),
      ('EMP-004','2026-03-16', NULL,   NULL,  'Absent'),
      ('EMP-005','2026-03-16','08:15', NULL,  'Present'),
      ('EMP-006','2026-03-16', NULL,   NULL,  'On Leave'),
      ('EMP-007','2026-03-16','07:58','17:05','Present'),
      ('EMP-008','2026-03-16','08:00', NULL,  'Present'),
      ('EMP-009','2026-03-16', NULL,   NULL,  'Absent'),
      ('EMP-010','2026-03-16', NULL,   NULL,  'On Leave'),
      ('EMP-011','2026-03-16','07:50','17:00','Present'),
      ('EMP-012','2026-03-16','08:10','16:55','Present')
    ON CONFLICT (employee_id, date) DO NOTHING
  `);

  await client.query(`
    INSERT INTO offer_letters (id, candidate_name, position, department, salary_offered, joining_date, issued_date, status, valid_till) VALUES
      ('OL-2026-001','Suresh Kumar',     'Electrical Engineer',     'Electrical',    5500,'2026-04-01','2026-03-10','Sent',    '2026-03-25'),
      ('OL-2026-002','Diana Prince',     'Housekeeping Supervisor', 'Housekeeping',  4000,'2026-04-15','2026-03-12','Accepted','2026-03-27'),
      ('OL-2026-003','Tom Nguyen',       'Plumbing Technician',     'Plumbing',      4200,'2026-05-01','2026-03-14','Drafted', '2026-03-28'),
      ('OL-2026-004','Aisha Al-Hashimi','HR Coordinator',           'Administration',5800,'2026-04-01','2026-03-05','Sent',    '2026-03-20'),
      ('OL-2026-005','Carlos Mendes',   'Pool Operator',            'Pool',          3800,'2026-04-20','2026-03-15','Rejected','2026-03-30')
    ON CONFLICT (id) DO NOTHING
  `);

  await client.query(`
    INSERT INTO support_contacts (name, role, department, phone, email, availability) VALUES
      ('Mohammed Al-Rashid','Operations Manager','Management','+971 50 100 2020','ops@facilipro.ae',    '24/7'),
      ('Sarah Chen',        'HR Lead',           'HR',        '+971 55 200 3030','hr@facilipro.ae',     'Mon-Fri 9-6'),
      ('Bilal Akhtar',      'Accounts Head',     'Accounts',  '+971 52 300 4040','accounts@facilipro.ae','Mon-Fri 8-5'),
      ('Rania Farouk',      'Client Relations',  'Management','+971 54 400 5050','clients@facilipro.ae','Mon-Sat 8-6'),
      ('Deepak Nair',       'Senior Engineer',   'Technical', '+971 50 234 5678','deepak@facilipro.ae', '24/7 On-Call')
    ON CONFLICT DO NOTHING
  `);

  console.log("  ✓ Core demo data seeded");
}

// ─────────────────────────────────────────────────────────────────────────────
// SEED 2 — v2 role links
// ─────────────────────────────────────────────────────────────────────────────
async function seedV2(client) {
  console.log("  [2/2] Seeding v2 role accounts…");

  const hash = await bcrypt.hash("FaciliPro@2026", 12);

  await client.query(`
    INSERT INTO users (name, email, password_hash, role) VALUES
      ('Admin User',        'admin@facilipro.com',    $1, 'admin'),
      ('Ops Manager',       'manager@facilipro.com',  $1, 'manager'),
      ('Ali Hassan',        'employee@facilipro.com', $1, 'technician'),
      ('Marina Heights FM', 'client@facilipro.com',   $1, 'client')
    ON CONFLICT (email) DO UPDATE SET
      password_hash = EXCLUDED.password_hash,
      role          = EXCLUDED.role
  `, [hash]);

  const { rows: users } = await client.query(
    `SELECT id, email FROM users WHERE email = ANY($1)`,
    [['admin@facilipro.com','manager@facilipro.com','employee@facilipro.com','client@facilipro.com']]
  );
  const map = Object.fromEntries(users.map(u => [u.email, u.id]));

  const managerId   = map['manager@facilipro.com'];
  const empUserId   = map['employee@facilipro.com'];
  const clientUserId= map['client@facilipro.com'];

  if (clientUserId) {
    await client.query(`
      UPDATE clients SET
        user_id = $1, manager_user_id = $2,
        building_type = 'Residential', total_units = 240,
        site_address = 'Marina Walk, Dubai Marina, Dubai, UAE'
      WHERE id = 'CLT-001'
    `, [clientUserId, managerId]);
  }

  if (managerId) {
    await client.query(`
      INSERT INTO manager_client_assignments (manager_user_id, client_id, is_primary) VALUES
        ($1, 'CLT-001', true), ($1, 'CLT-002', false)
      ON CONFLICT DO NOTHING
    `, [managerId]);
  }

  if (empUserId && managerId) {
    await client.query(`
      UPDATE employees SET
        user_id = $1,
        employee_type = 'designated',
        designated_client_id = 'CLT-001',
        manager_user_id = $2
      WHERE id = 'EMP-001'
    `, [empUserId, managerId]);
    console.log(`  ✓ EMP-001 (Ali Hassan) linked to employee@facilipro.com`);
  }

  console.log("  ✓ v2 role accounts ready");
}

// ─────────────────────────────────────────────────────────────────────────────
// Main runner
// ─────────────────────────────────────────────────────────────────────────────
async function main() {
  const args        = process.argv.slice(2);
  const migrateOnly = args.includes("--migrate");
  const seedOnly    = args.includes("--seed");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    if (!seedOnly) {
      console.log("\n🔄  Running migrations…");
      await migrateBase(client);
      await migrateV2(client);
      console.log("✅  All migrations complete\n");
    }

    if (!migrateOnly) {
      console.log("🌱  Seeding demo data…");
      await seedBase(client);
      await seedV2(client);
      console.log("✅  All seeds complete\n");
    }

    await client.query("COMMIT");

    console.log("═══════════════════════════════════════");
    console.log("  FaciliPro database setup complete!");
    console.log("═══════════════════════════════════════");
    console.log("\n  Login credentials:");
    console.log("  ─────────────────────────────────────");
    console.log("  Admin    → admin@facilipro.ae       / FaciliPro@2026");
    console.log("  HR       → hr@facilipro.ae          / FaciliPro@2026");
    console.log("  Accounts → accounts@facilipro.ae    / FaciliPro@2026");
    console.log("  Manager  → manager@facilipro.ae     / FaciliPro@2026");
    console.log("  Tech     → ali.hassan@facilipro.ae  / FaciliPro@2026");
    console.log("  ─────────────────────────────────────");
    console.log("  Admin    → admin@facilipro.com      / FaciliPro@2026");
    console.log("  Manager  → manager@facilipro.com    / FaciliPro@2026");
    console.log("  Employee → employee@facilipro.com   / FaciliPro@2026");
    console.log("  Client   → client@facilipro.com     / FaciliPro@2026");
    console.log("═══════════════════════════════════════\n");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("\n❌  Setup failed:", err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main();
