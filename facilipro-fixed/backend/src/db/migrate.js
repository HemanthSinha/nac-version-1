const pool = require("./pool");

const migrations = `
-- USERS
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(50) NOT NULL CHECK (role IN ('admin','hr','accounts','manager','technician')),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- EMPLOYEES
CREATE TABLE IF NOT EXISTS employees (
  id VARCHAR(20) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(255),
  phone VARCHAR(50),
  department VARCHAR(100) NOT NULL,
  role VARCHAR(100) NOT NULL,
  joined_date DATE,
  status VARCHAR(30) DEFAULT 'Active' CHECK (status IN ('Active','Inactive','On Leave')),
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- ATTENDANCE
CREATE TABLE IF NOT EXISTS attendance (
  id SERIAL PRIMARY KEY,
  employee_id VARCHAR(20) REFERENCES employees(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  check_in TIME,
  check_out TIME,
  status VARCHAR(20) DEFAULT 'Present' CHECK (status IN ('Present','Absent','On Leave','Late')),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(employee_id, date)
);
-- CLIENTS
CREATE TABLE IF NOT EXISTS clients (
  id VARCHAR(20) PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  contact_person VARCHAR(150),
  email VARCHAR(255),
  phone VARCHAR(50),
  location VARCHAR(300),
  contract_type VARCHAR(200),
  services TEXT[],
  contract_start DATE,
  contract_end DATE,
  status VARCHAR(20) DEFAULT 'Active' CHECK (status IN ('Active','Inactive','Pending','Expiring','Expired')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- SERVICE REQUESTS
CREATE TABLE IF NOT EXISTS service_requests (
  id VARCHAR(20) PRIMARY KEY,
  client_id VARCHAR(20) REFERENCES clients(id) ON DELETE SET NULL,
  service_type VARCHAR(100) NOT NULL,
  description TEXT,
  priority VARCHAR(20) DEFAULT 'Medium' CHECK (priority IN ('High','Medium','Low')),
  status VARCHAR(30) DEFAULT 'Pending' CHECK (status IN ('Pending','Assigned','In Progress','Completed','Cancelled')),
  outcome VARCHAR(20) CHECK (outcome IN ('Success','Failure')),
  requested_date TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- WORK ORDERS
CREATE TABLE IF NOT EXISTS work_orders (
  id VARCHAR(20) PRIMARY KEY,
  request_id VARCHAR(20) REFERENCES service_requests(id) ON DELETE SET NULL,
  technician_id VARCHAR(20) REFERENCES employees(id) ON DELETE SET NULL,
  client_id VARCHAR(20) REFERENCES clients(id) ON DELETE SET NULL,
  service_type VARCHAR(100),
  start_date DATE,
  completion_date DATE,
  status VARCHAR(30) DEFAULT 'Pending' CHECK (status IN ('Pending','Assigned','In Progress','Completed','Cancelled')),
  outcome VARCHAR(20) CHECK (outcome IN ('Success','Failure')),
  progress INT DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- INVENTORY
CREATE TABLE IF NOT EXISTS inventory (
  id VARCHAR(20) PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  category VARCHAR(100) NOT NULL,
  quantity INT DEFAULT 0,
  min_quantity INT DEFAULT 0,
  supplier VARCHAR(200),
  unit VARCHAR(50) DEFAULT 'pcs',
  last_updated DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- INVOICES
CREATE TABLE IF NOT EXISTS invoices (
  id VARCHAR(20) PRIMARY KEY,
  client_id VARCHAR(20) REFERENCES clients(id) ON DELETE SET NULL,
  service_description TEXT,
  amount NUMERIC(12,2) NOT NULL,
  status VARCHAR(20) DEFAULT 'Pending' CHECK (status IN ('Paid','Pending','Overdue','Cancelled')),
  invoice_date DATE DEFAULT CURRENT_DATE,
  due_date DATE,
  paid_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- SALARY
CREATE TABLE IF NOT EXISTS salary (
  id SERIAL PRIMARY KEY,
  employee_id VARCHAR(20) REFERENCES employees(id) ON DELETE CASCADE,
  month VARCHAR(20) NOT NULL,
  basic NUMERIC(10,2) DEFAULT 0,
  allowances NUMERIC(10,2) DEFAULT 0,
  overtime NUMERIC(10,2) DEFAULT 0,
  deductions NUMERIC(10,2) DEFAULT 0,
  net NUMERIC(10,2) GENERATED ALWAYS AS (basic + allowances + overtime - deductions) STORED,
  pay_date DATE,
  status VARCHAR(20) DEFAULT 'Pending' CHECK (status IN ('Paid','Pending')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(employee_id, month)
);
-- OFFER LETTERS
CREATE TABLE IF NOT EXISTS offer_letters (
  id VARCHAR(20) PRIMARY KEY,
  candidate_name VARCHAR(150) NOT NULL,
  position VARCHAR(150) NOT NULL,
  department VARCHAR(100),
  salary_offered NUMERIC(10,2),
  joining_date DATE,
  issued_date DATE DEFAULT CURRENT_DATE,
  status VARCHAR(20) DEFAULT 'Drafted' CHECK (status IN ('Drafted','Sent','Accepted','Rejected','Expired')),
  valid_till DATE,
  notes TEXT,
  issued_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- SUPPORT CONTACTS
CREATE TABLE IF NOT EXISTS support_contacts (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  role VARCHAR(100),
  department VARCHAR(100),
  phone VARCHAR(50),
  email VARCHAR(255),
  availability VARCHAR(100),
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
-- CONTACT ENQUIRIES
CREATE TABLE IF NOT EXISTS contact_enquiries (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  phone VARCHAR(50),
  email VARCHAR(255),
  service VARCHAR(150),
  message TEXT,
  status VARCHAR(20) DEFAULT 'New' CHECK (status IN ('New','Read','Replied','Closed')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $func$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$func$ language 'plpgsql';
DO $do$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['users','employees','clients','service_requests','work_orders','inventory','invoices','salary','offer_letters','support_contacts']
  LOOP
    EXECUTE format('
      DROP TRIGGER IF EXISTS set_updated_at ON %I;
      CREATE TRIGGER set_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    ', t, t);
  END LOOP;
END;
$do$;
`;

async function migrate() {
  const client = await pool.connect();
  try {
    console.log("🔄 Running migrations...");
    await client.query(migrations);
    console.log("✅ Migrations completed successfully");
  } catch (err) {
    console.error("❌ Migration error:", err.message);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
