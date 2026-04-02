/**
 * src/routes/technicianVisits.js
 *
 * /api/technician-visits/*
 * /api/reports/*
 */
const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/technicianVisitController');

const router = express.Router();
router.use(authenticate);

// ── Technician site visits ────────────────────────────────────────────────────
router.get('/technician-visits',      authorize('admin', 'manager', 'hr'), ctrl.listVisits);
router.get('/technician-visits/:id',  authorize('admin', 'manager'),       ctrl.getVisit);

// ── Reports ───────────────────────────────────────────────────────────────────
router.get('/reports/work-duration',            authorize('admin', 'manager'), ctrl.reportWorkDuration);
router.get('/reports/gate-traffic',             authorize('admin', 'manager'), ctrl.reportGateTraffic);
router.get('/reports/technician-utilization',   authorize('admin', 'manager'), ctrl.reportTechnicianUtilization);
router.get('/reports/unmapped-events',          authorize('admin'),            ctrl.reportUnmappedEvents);

module.exports = router;
