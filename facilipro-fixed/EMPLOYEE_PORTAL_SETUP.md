# FaciliPro – Employee Self-Service Portal
## Backend & Database Setup Guide

This guide covers everything needed to connect the Employee Portal
to your existing FaciliPro backend and PostgreSQL database.

---

## What Was Added

### New Files
| File | Purpose |
|------|---------|
| `backend/src/routes/employee.js` | Employee self-service API routes (`/api/employee/*`) |
| `backend/src/db/migrate_employee_user_link.js` | Migration: links `employees.user_id → users.id` |
| `frontend/src/app/pages/employee/EmployeePortal.tsx` | Full employee portal UI (all 5 pages) |
| `frontend/src/services/employeeApi.ts` | TypeScript API types (append to `api.ts`) |

### Modified Files
| File | Change |
|------|--------|
| `backend/src/index.js` | Mounts `/api/employee` route |
| `frontend/src/app/App.tsx` | Adds `/employee` route (standalone, no sidebar) |
| `frontend/src/context/AuthContext.tsx` | Employees land on `/employee` after login |

---

## Step 1 – Run the Database Migration

The migration adds a `user_id` column to `employees` so each employee
can be linked to a login account.

```bash
cd backend
node src/db/migrate_employee_user_link.js
```

This is **idempotent** – safe to run multiple times.

**What it does:**
1. Adds `employees.user_id INT REFERENCES users(id)` (if missing)
2. Creates an index on `employees.user_id`
3. Upserts a technician user: `ali.hassan@facilipro.in` / `FaciliPro@2026`
4. Links that user to `EMP-001` so the portal works immediately

---

## Step 2 – Link Your Existing Employees to Users

For each real employee who needs portal access, run:

```sql
-- 1. Create a user account for the employee
INSERT INTO users (name, email, password_hash, role)
VALUES ('Employee Name', 'emp@email.com', '<bcrypt_hash>', 'technician');

-- 2. Link the user to the employee record
UPDATE employees SET user_id = <user_id> WHERE id = 'EMP-XXX';
```

Or use this helper script for bulk linking:

```js
// Link all employees that have a matching email in users table
UPDATE employees e
SET user_id = u.id
FROM users u
WHERE u.email = e.email AND e.user_id IS NULL;
```

---

## Step 3 – Backend: No Extra Install Needed

The `employee.js` route uses the same dependencies already in `package.json`:
- `express`, `pg`, `jsonwebtoken`, `bcryptjs`

The route is already mounted in `index.js`. Just restart your server:

```bash
cd backend
npm run dev    # development
npm start      # production
```

---

## Step 4 – Frontend: No Extra Install Needed

The `EmployeePortal.tsx` component uses only packages already in the
frontend (`react`, `lucide-react`). No new npm packages needed.

Restart your frontend dev server:

```bash
cd frontend
npm run dev
```

---

## API Endpoints Reference

All endpoints are under `/api/employee` and require a valid JWT token.
They are **scoped to the logged-in user** — employees can only see their own data.

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/employee/me` | My profile (name, department, role, joined date) |
| `GET` | `/api/employee/attendance` | My attendance log (last 60 days by default) |
| `GET` | `/api/employee/attendance/today` | Today's single record or `null` |
| `GET` | `/api/employee/work-orders` | My assigned work orders |
| `GET` | `/api/employee/work-orders/:id` | Single work order (must be assigned to me) |
| `PATCH` | `/api/employee/work-orders/:id/progress` | Update my WO progress/status |
| `GET` | `/api/employee/salary` | My salary history (last 12 months) |
| `GET` | `/api/employee/salary/:month` | Single month detail (e.g. `March%202026`) |
| `GET` | `/api/employee/support-contacts` | All support contacts |

### Query Parameters

**`/api/employee/attendance`**
- `?month=YYYY-MM` — filter to a specific month
- `?from=YYYY-MM-DD&to=YYYY-MM-DD` — custom date range
- `?limit=60` — max records (default 60)

**`/api/employee/work-orders`**
- `?status=In Progress` — filter by status
- `?limit=50` — max records

**`/api/employee/salary`**
- `?limit=12` — number of months (default 12)

---

## Employee Login Flow

```
Login page → email: ali.hassan@facilipro.in
             password: FaciliPro@2026
             (role selector: Employee)
          → JWT issued with role='technician'
          → AuthContext maps 'technician' → 'employee'
          → Redirects to /employee  (Employee Portal)
```

The portal's internal API calls use the JWT to identify the employee
and fetch only their data. No employee can access another employee's records.

---

## Employee Portal Pages

| Page | Data Source | Features |
|------|------------|---------|
| My Profile | `/api/employee/me` | Name, department, role, tenure, contact info |
| My Attendance | `/api/employee/attendance` + `/attendance/today` | 60-day log, today's status, attendance rate bar |
| My Work Orders | `/api/employee/work-orders` | All assigned WOs, active WO highlight, "Start" button |
| My Payslips | `/api/employee/salary` | Expandable salary breakdown, download/print payslip |
| Support Contacts | `/api/employee/support-contacts` | Contact cards with phone/email links |

---

## Troubleshooting

**"Employee profile not linked to this user account" (404)**
→ Run Step 2 above to link the employee record to the user.

**401 Unauthorized**
→ Token expired or missing. Log in again.

**403 Forbidden on work order update**
→ The work order is not assigned to this employee.

**Empty attendance / salary**
→ The employee has no records yet — run `db:seed` or insert test data.
