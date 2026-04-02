const pool = require("./pool");
const bcrypt = require("bcryptjs");

async function seed() {
  const client = await pool.connect();
  try {
    console.log("🌱 Seeding database...");
    await client.query("BEGIN");

    // ─── USERS ────────────────────────────────────────────
    const passwordHash = await bcrypt.hash("FaciliPro@2026", 12);
    await client.query(`
      INSERT INTO users (name, email, password_hash, role) VALUES
        ('Admin User',       'admin@facilipro.ae',      $1, 'admin'),
        ('Sarah HR',         'hr@facilipro.ae',         $1, 'hr'),
        ('Accounts Team',    'accounts@facilipro.ae',   $1, 'accounts'),
        ('Ops Manager',      'manager@facilipro.ae',    $1, 'manager'),
        ('Ali Hassan',       'ali.hassan@facilipro.ae', $1, 'technician')
      ON CONFLICT (email) DO NOTHING
    `, [passwordHash]);

    // ─── EMPLOYEES ────────────────────────────────────────
    await client.query(`
      INSERT INTO employees (id, name, phone, department, role, joined_date, status) VALUES
        ('EMP-001','Ali Hassan',       '+971 50 111 2233','Electrical',    'Senior Technician',    '2021-01-12','Active'),
        ('EMP-002','Raj Patel',        '+971 55 234 5678','Plumbing',      'Lead Plumber',         '2020-03-03','Active'),
        ('EMP-003','Maria Santos',     '+971 50 345 6789','Housekeeping',  'Supervisor',           '2019-07-15','Active'),
        ('EMP-004','Khalid Mohammed',  '+971 56 456 7890','STP/WTP',       'Plant Operator',       '2021-11-22','Active'),
        ('EMP-005','James Kimani',     '+971 54 567 8901','Pool',          'Pool Technician',      '2022-02-08','Active'),
        ('EMP-006','Nour Al-Zahra',    '+971 52 678 9012','Administration','HR Officer',           '2020-09-01','Active'),
        ('EMP-007','John Fernandez',   '+971 55 789 0123','Electrical',    'Electrician',          '2022-04-14','Inactive'),
        ('EMP-008','Priya Sharma',     '+971 50 890 1234','Administration','Accounts Officer',     '2021-06-25','Active'),
        ('EMP-009','Omar Al-Rashid',   '+971 56 901 2345','Plumbing',      'Plumber',              '2022-10-17','Active'),
        ('EMP-010','Grace Okafor',     '+971 52 012 3456','Housekeeping',  'Cleaner',              '2023-01-05','On Leave'),
        ('EMP-011','Hassan Tariq',     '+971 54 123 4567','Electrical',    'Electrician',          '2023-03-19','Active'),
        ('EMP-012','Deepak Nair',      '+971 50 234 5678','STP/WTP',       'Maintenance Engineer', '2020-08-11','Active')
      ON CONFLICT (id) DO NOTHING
    `);

    // ─── CLIENTS ──────────────────────────────────────────
    await client.query(`
      INSERT INTO clients (id, name, contact_person, email, phone, location, services, contract_start, contract_end, status) VALUES
        ('CLT-001','Marina Heights',    'Ahmed Khalil',   'admin@marinaheights.ae',  '+971 4 111 2233','Dubai Marina',            ARRAY['Electrical','Plumbing','STP/WTP'],            '2025-01-01','2026-12-31','Active'),
        ('CLT-002','TechPark Hub',      'Rania Farouk',   'fm@techparkhub.ae',       '+971 4 222 3344','Silicon Oasis, Dubai',     ARRAY['Electrical','Plumbing'],                      '2025-03-01','2026-02-28','Active'),
        ('CLT-003','Grand Palace Hotel','James Anderson', 'ops@grandpalace.ae',      '+971 4 333 4455','Downtown Dubai',           ARRAY['Housekeeping','Pool'],                        '2024-07-01','2026-06-30','Active'),
        ('CLT-004','Azizi Residences',  'Lina Youssef',   'maintenance@azizi.ae',    '+971 4 444 5566','Al Furjan, Dubai',         ARRAY['Electrical','Plumbing','STP/WTP','Housekeeping'],'2025-01-01','2027-12-31','Active'),
        ('CLT-005','Bloom Living',      'Faisal Al-Noor', 'ops@bloomliving.ae',      '+971 4 555 6677','Jumeirah Village Circle',  ARRAY['STP/WTP'],                                    '2025-06-01','2026-05-31','Active'),
        ('CLT-006','City Walk Plaza',   'Dina Hassan',    'fm@citywalkplaza.ae',     '+971 4 666 7788','City Walk, Dubai',         ARRAY['Electrical'],                                 '2025-02-01','2026-01-31','Active'),
        ('CLT-007','Industrial Zone A', 'Tariq Al-Fahad', 'maintenance@indzone.ae',  '+971 6 777 8899','Sharjah Industrial Area',  ARRAY['Plumbing','STP/WTP'],                         '2025-04-01','2026-03-31','Active'),
        ('CLT-008','Green Valley Villas','Nina Popov',    'gm@gvvillas.ae',          '+971 4 888 9900','Al Barsha, Dubai',         ARRAY['Electrical','Plumbing','Housekeeping','Pool'],  '2024-01-01','2026-12-31','Active'),
        ('CLT-009','Nakheel Properties','Sarah Johnson',  'fm@nakheel.ae',           '+971 4 999 0011','Palm Jumeirah, Dubai',     ARRAY['STP/WTP'],                                    '2025-01-01','2026-12-31','Active'),
        ('CLT-010','Aldar Community',   'Maryam Al-Ali',  'maintenance@aldar.ae',    '+971 2 100 2020','Yas Island, Abu Dhabi',    ARRAY['Pool','Housekeeping'],                        '2025-05-01','2026-04-30','Active')
      ON CONFLICT (id) DO NOTHING
    `);

    // ─── SERVICE REQUESTS ─────────────────────────────────
    await client.query(`
      INSERT INTO service_requests (id, client_id, service_type, description, priority, status, requested_date) VALUES
        ('SR-2024','CLT-001','Electrical',           'Main distribution board inspection and repair',  'High',  'In Progress','2026-03-16 09:30:00'),
        ('SR-2023','CLT-002','Plumbing',             'Water leakage in basement parking level 2',      'Medium','Completed',  '2026-03-16 08:15:00'),
        ('SR-2022','CLT-003','Housekeeping',          'Deep clean of all common areas and lobby',       'Low',   'Pending',    '2026-03-15 14:00:00'),
        ('SR-2021','CLT-004','Pool Maintenance',     'Monthly pool chemical balancing and cleaning',   'Medium','Completed',  '2026-03-15 10:00:00'),
        ('SR-2020','CLT-005','STP Maintenance',      'STP plant monthly service and sludge disposal',  'High',  'In Progress','2026-03-14 11:00:00'),
        ('SR-2019','CLT-006','Electrical',           'Emergency lighting replacement in corridors',    'High',  'Assigned',   '2026-03-14 09:00:00'),
        ('SR-2018','CLT-001','Chemical Management',  'Pool area chemical restocking and treatment',    'Low',   'Completed',  '2026-03-13 13:00:00'),
        ('SR-2017','CLT-007','Plumbing',             'Industrial pipe replacement in production area', 'Medium','Assigned',   '2026-03-13 10:00:00'),
        ('SR-2016','CLT-008','Housekeeping',          'Weekly villa cleaning schedule',                 'Low',   'Pending',    '2026-03-12 09:00:00'),
        ('SR-2015','CLT-009','STP Maintenance',      'Quarterly STP plant performance audit',          'High',  'Completed',  '2026-03-12 08:00:00')
      ON CONFLICT (id) DO NOTHING
    `);

    // ─── WORK ORDERS ──────────────────────────────────────
    await client.query(`
      INSERT INTO work_orders (id, request_id, technician_id, client_id, service_type, start_date, completion_date, status, progress) VALUES
        ('WO-1024','SR-2024','EMP-001','CLT-001','Electrical',      '2026-03-16','2026-03-17','In Progress',60),
        ('WO-1023','SR-2023','EMP-002','CLT-002','Plumbing',        '2026-03-16','2026-03-16','Completed',  100),
        ('WO-1022','SR-2022',NULL,     'CLT-003','Housekeeping',    NULL,        NULL,        'Pending',    0),
        ('WO-1021','SR-2021','EMP-005','CLT-004','Pool Maintenance','2026-03-15','2026-03-15','Completed',  100),
        ('WO-1020','SR-2020','EMP-004','CLT-005','STP Maintenance', '2026-03-14','2026-03-18','In Progress',35),
        ('WO-1019','SR-2019','EMP-011','CLT-006','Electrical',      '2026-03-14','2026-03-15','Assigned',   10),
        ('WO-1018','SR-2018','EMP-012','CLT-001','Chemical Management','2026-03-13','2026-03-13','Completed',100),
        ('WO-1017','SR-2017','EMP-009','CLT-007','Plumbing',        '2026-03-13','2026-03-14','Assigned',   15),
        ('WO-1016','SR-2016',NULL,     'CLT-008','Housekeeping',    NULL,        NULL,        'Pending',    0),
        ('WO-1015','SR-2015','EMP-012','CLT-009','STP Maintenance', '2026-03-12','2026-03-12','Completed',  100)
      ON CONFLICT (id) DO NOTHING
    `);

    // ─── INVENTORY ────────────────────────────────────────
    await client.query(`
      INSERT INTO inventory (id, name, category, quantity, min_quantity, supplier, unit, last_updated) VALUES
        ('INV-001','Chlorine Tablets (50kg)',        'Pool Chemical', 12,  20,  'ChemSupply UAE',   'bags',  '2026-03-15'),
        ('INV-002','pH Minus Chemical (25L)',         'Pool Chemical', 5,   15,  'AquaChem LLC',     'drums', '2026-03-14'),
        ('INV-003','Electrical Cables 2.5mm (100m)', 'Electrical',    8,   25,  'ElectroTech UAE',  'rolls', '2026-03-13'),
        ('INV-004','PVC Pipes 4 inch (6m)',           'Plumbing',      0,   30,  'PipeMasters LLC',  'pcs',   '2026-03-12'),
        ('INV-005','Circuit Breakers (20A)',          'Electrical',    45,  20,  'ElectroTech UAE',  'pcs',   '2026-03-16'),
        ('INV-006','Floor Cleaning Solution (20L)',   'Housekeeping',  32,  15,  'CleanPro Supplies','cans',  '2026-03-15'),
        ('INV-007','Pipe Fittings (Set)',             'Plumbing',      0,   50,  'PipeMasters LLC',  'sets',  '2026-03-10'),
        ('INV-008','Diesel for Generator (200L)',     'Fuel',          150, 100, 'UAE Fuel Corp',    'L',     '2026-03-16'),
        ('INV-009','Microfiber Cloths (Pack 50)',     'Housekeeping',  18,  30,  'CleanPro Supplies','packs', '2026-03-14'),
        ('INV-010','Bleaching Powder (25kg)',         'Housekeeping',  40,  20,  'CleanPro Supplies','bags',  '2026-03-15'),
        ('INV-011','CCTV Cables (50m)',               'Electrical',    22,  15,  'ElectroTech UAE',  'rolls', '2026-03-13'),
        ('INV-012','Water Treatment Chemical (10L)',  'STP/WTP',       6,   20,  'AquaChem LLC',     'drums', '2026-03-11')
      ON CONFLICT (id) DO NOTHING
    `);

    // ─── INVOICES ─────────────────────────────────────────
    await client.query(`
      INSERT INTO invoices (id, client_id, service_description, amount, status, invoice_date, due_date) VALUES
        ('INV-5024','CLT-001','Full Facility Management – March',       18500.00,'Paid',   '2026-03-01','2026-03-15'),
        ('INV-5023','CLT-002','Electrical & Plumbing – March',          9200.00,'Paid',   '2026-03-01','2026-03-15'),
        ('INV-5022','CLT-003','Housekeeping & Pool – February',         12400.00,'Overdue','2026-02-01','2026-02-15'),
        ('INV-5021','CLT-004','Full Facility Management – March',       22000.00,'Pending','2026-03-01','2026-03-15'),
        ('INV-5020','CLT-005','STP/WTP Maintenance – March',            6800.00,'Paid',   '2026-03-01','2026-03-15'),
        ('INV-5019','CLT-006','Electrical – February',                   4500.00,'Overdue','2026-02-01','2026-02-15'),
        ('INV-5018','CLT-007','Plumbing & STP/WTP – March',            11000.00,'Pending','2026-03-01','2026-03-20'),
        ('INV-5017','CLT-008','Full Facility Management – March',       16500.00,'Paid',   '2026-03-01','2026-03-15'),
        ('INV-5016','CLT-009','STP/WTP Maintenance – February',          7200.00,'Paid',   '2026-02-01','2026-02-15'),
        ('INV-5015','CLT-010','Pool & Housekeeping – March',             8900.00,'Pending','2026-03-01','2026-03-20')
      ON CONFLICT (id) DO NOTHING
    `);

    // ─── SALARY ───────────────────────────────────────────
    await client.query(`
      INSERT INTO salary (employee_id, month, basic, allowances, overtime, deductions, pay_date, status) VALUES
        ('EMP-001','March 2026',4500,800,350,200,'2026-03-28','Pending'),
        ('EMP-002','March 2026',4200,700,200,150,'2026-03-28','Pending'),
        ('EMP-003','March 2026',3800,600,100,120,'2026-02-28','Paid'),
        ('EMP-004','March 2026',5000,900,400,250,'2026-02-28','Paid'),
        ('EMP-005','March 2026',3600,600,0,  100,'2026-03-28','Pending'),
        ('EMP-006','March 2026',6000,1200,0, 300,'2026-02-28','Paid'),
        ('EMP-007','March 2026',4000,700,150,180,'2026-02-28','Paid'),
        ('EMP-008','March 2026',5500,1000,0, 275,'2026-03-28','Pending'),
        ('EMP-009','March 2026',3900,650,250,160,'2026-02-28','Paid'),
        ('EMP-010','March 2026',3500,600,0,  100,'2026-02-28','Paid'),
        ('EMP-011','March 2026',4100,700,200,190,'2026-03-28','Pending'),
        ('EMP-012','March 2026',5200,950,300,220,'2026-02-28','Paid')
      ON CONFLICT (employee_id, month) DO NOTHING
    `);

    // ─── ATTENDANCE (sample for today) ────────────────────
    await client.query(`
      INSERT INTO attendance (employee_id, date, check_in, check_out, status) VALUES
        ('EMP-001','2026-03-16','07:52','17:10','Present'),
        ('EMP-002','2026-03-16','08:03','17:00','Present'),
        ('EMP-003','2026-03-16','07:45','16:45','Present'),
        ('EMP-004','2026-03-16',NULL,NULL,'Absent'),
        ('EMP-005','2026-03-16','08:15',NULL,'Present'),
        ('EMP-006','2026-03-16',NULL,NULL,'On Leave'),
        ('EMP-007','2026-03-16','07:58','17:05','Present'),
        ('EMP-008','2026-03-16','08:00',NULL,'Present'),
        ('EMP-009','2026-03-16',NULL,NULL,'Absent'),
        ('EMP-010','2026-03-16',NULL,NULL,'On Leave'),
        ('EMP-011','2026-03-16','07:50','17:00','Present'),
        ('EMP-012','2026-03-16','08:10','16:55','Present')
      ON CONFLICT (employee_id, date) DO NOTHING
    `);

    // ─── OFFER LETTERS ────────────────────────────────────
    await client.query(`
      INSERT INTO offer_letters (id, candidate_name, position, department, salary_offered, joining_date, issued_date, status, valid_till) VALUES
        ('OL-2026-001','Suresh Kumar',     'Electrical Engineer',     'Electrical',    5500,'2026-04-01','2026-03-10','Sent',    '2026-03-25'),
        ('OL-2026-002','Diana Prince',     'Housekeeping Supervisor', 'Housekeeping',  4000,'2026-04-15','2026-03-12','Accepted','2026-03-27'),
        ('OL-2026-003','Tom Nguyen',       'Plumbing Technician',     'Plumbing',      4200,'2026-05-01','2026-03-14','Drafted', '2026-03-28'),
        ('OL-2026-004','Aisha Al-Hashimi','HR Coordinator',           'Administration',5800,'2026-04-01','2026-03-05','Sent',    '2026-03-20'),
        ('OL-2026-005','Carlos Mendes',   'Pool Operator',            'Pool',          3800,'2026-04-20','2026-03-15','Rejected','2026-03-30')
      ON CONFLICT (id) DO NOTHING
    `);

    // ─── SUPPORT CONTACTS ─────────────────────────────────
    await client.query(`
      INSERT INTO support_contacts (name, role, department, phone, email, availability) VALUES
        ('Mohammed Al-Rashid','Operations Manager',  'Management',   '+971 50 100 2020','ops@facilipro.ae',    '24/7'),
        ('Sarah Chen',        'HR Lead',             'HR',           '+971 55 200 3030','hr@facilipro.ae',     'Mon-Fri 9-6'),
        ('Bilal Akhtar',      'Accounts Head',       'Accounts',     '+971 52 300 4040','accounts@facilipro.ae','Mon-Fri 8-5'),
        ('Rania Farouk',      'Client Relations',    'Management',   '+971 54 400 5050','clients@facilipro.ae','Mon-Sat 8-6'),
        ('Deepak Nair',       'Senior Engineer',     'Technical',    '+971 50 234 5678','deepak@facilipro.ae', '24/7 On-Call')
      ON CONFLICT DO NOTHING
    `);

    await client.query("COMMIT");
    console.log("✅ Database seeded successfully");
    console.log("");
    console.log("📋 Default login credentials:");
    console.log("   Admin:    admin@facilipro.ae     / FaciliPro@2026");
    console.log("   HR:       hr@facilipro.ae        / FaciliPro@2026");
    console.log("   Accounts: accounts@facilipro.ae  / FaciliPro@2026");
    console.log("   Manager:  manager@facilipro.ae   / FaciliPro@2026");
    console.log("   Tech:     ali.hassan@facilipro.ae/ FaciliPro@2026");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌ Seed error:", err.message);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
