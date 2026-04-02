/**
 * src/index.js — FaciliPro API
 *
 * CRITICAL MOUNT ORDER (MyGate spec Section 5.2 + v1.1 D2):
 *   1. Rate limiters BEFORE all routes
 *   2. Webhook route BEFORE express.json() — needs raw Buffer for HMAC
 *   3. express.json() AFTER webhook route
 *   4. All remaining routes follow
 *
 * Biometric routes removed per spec Section 11.3.
 */
require('dotenv').config();
const express = require('express');
const cors    = require('cors');

// ── Startup guards ────────────────────────────────────────────────────────────
if (!process.env.MYGATE_WEBHOOK_SECRET) {
  console.error('❌  FATAL: MYGATE_WEBHOOK_SECRET is not set. Refusing to start.');
  process.exit(1);
}
if (!process.env.JWT_SECRET) {
  console.error('❌  FATAL: JWT_SECRET is not set. Refusing to start.');
  process.exit(1);
}

// ── Existing routes (unchanged) ───────────────────────────────────────────────
const authRoutes           = require('./routes/auth');
const employeeRoutes       = require('./routes/employees');
const attendanceRoutes     = require('./routes/attendance');
const clientRoutes         = require('./routes/clients');
const serviceRequestRoutes = require('./routes/serviceRequests');
const workOrderRoutes      = require('./routes/workOrders');
const inventoryRoutes      = require('./routes/inventory');
const invoiceRoutes        = require('./routes/invoices');
const salaryRoutes         = require('./routes/salary');
const offerLetterRoutes    = require('./routes/offerLetters');
const supportContactRoutes = require('./routes/supportContacts');
const contactRoutes        = require('./routes/contact');
const dashboardRoutes      = require('./routes/dashboard');
const employeeSelfRoutes   = require('./routes/employee');
const managerRoutes        = require('./routes/manager');
const clientPortalRoutes   = require('./routes/clientPortal');
const settingsRoutes       = require('./routes/settings');
// biometricAttendanceRoutes REMOVED — spec Section 11.3 (MyGate is sole gate source)

// ── New MyGate routes ─────────────────────────────────────────────────────────
const webhookRoutes         = require('./routes/webhook');
const mygateRoutes          = require('./routes/mygate');
const visitorRoutes         = require('./routes/visitors');
const technicianVisitRoutes = require('./routes/technicianVisits');

// ── Middleware ────────────────────────────────────────────────────────────────
const { errorHandler, notFound }                  = require('./middleware/error');
const { webhookLimiter, authLimiter, apiLimiter } = require('./middleware/rateLimiter');
const logger = require('./logger');

const app = express();

// ── CORS ──────────────────────────────────────────────────────────────────────
app.use(cors({
  origin:      process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));

// ── Rate limiters — BEFORE all routes (spec D2) ───────────────────────────────
app.use('/api/webhooks/mygate', webhookLimiter); // 1000/min per IP
app.use('/api/auth',            authLimiter);    // 20/15min per IP
app.use('/api',                 apiLimiter);     // 300/min per IP

// ── WEBHOOK — BEFORE express.json() (spec Section 5.2) ───────────────────────
// Uses express.raw() internally; must receive the raw Buffer for HMAC-SHA256.
app.use('/api/webhooks', webhookRoutes);

// ── Body parsers — AFTER webhook route ───────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Dev request logger ────────────────────────────────────────────────────────
if (process.env.NODE_ENV !== 'production') {
  app.use((req, _res, next) => {
    logger.debug({ method: req.method, path: req.path }, 'Request');
    next();
  });
}

// ── Health check ──────────────────────────────────────────────────────────────
app.get('/health', (_req, res) =>
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
);

// ── Existing API routes ───────────────────────────────────────────────────────
app.use('/api/auth',             authRoutes);
app.use('/api/dashboard',        dashboardRoutes);
app.use('/api/employees',        employeeRoutes);
app.use('/api/attendance',       attendanceRoutes);
app.use('/api/clients',          clientRoutes);
app.use('/api/service-requests', serviceRequestRoutes);
app.use('/api/work-orders',      workOrderRoutes);
app.use('/api/inventory',        inventoryRoutes);
app.use('/api/invoices',         invoiceRoutes);
app.use('/api/salary',           salaryRoutes);
app.use('/api/offer-letters',    offerLetterRoutes);
app.use('/api/support-contacts', supportContactRoutes);
app.use('/api/contact',          contactRoutes);
app.use('/api/employee',         employeeSelfRoutes);
app.use('/api/manager',          managerRoutes);
app.use('/api/client',           clientPortalRoutes);
app.use('/api/settings',         settingsRoutes);

// ── New MyGate API routes ──────────────────────────────────────────────────────
// /api/mygate/events, health, unmapped, sessions backfill
app.use('/api/mygate',  mygateRoutes);
// /api/employees/:id/link-mygate (spec Section 9.1 — overlaps /api prefix)
app.use('/api',         mygateRoutes);
// /api/visitors/*
app.use('/api/visitors', visitorRoutes);
// /api/technician-visits/* and /api/reports/*
app.use('/api',          technicianVisitRoutes);

// ── Error handlers ────────────────────────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

// ── Start ─────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  logger.info({ port: PORT, env: process.env.NODE_ENV || 'development' }, '🚀 FaciliPro API started');
  console.log(`🚀 FaciliPro API on http://localhost:${PORT}`);
});

module.exports = app;
