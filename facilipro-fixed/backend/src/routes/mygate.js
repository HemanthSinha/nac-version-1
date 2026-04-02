/**
 * src/routes/mygate.js
 *
 * /api/mygate/*   — admin MyGate management
 * /api/employees/:id/link-mygate — employee ↔ MyGate mapping
 */
const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/mygateController');

const router = express.Router();
router.use(authenticate);

// ── Employee mapping ──────────────────────────────────────────────────────────
router.post(  '/employees/:id/link-mygate',   authorize('admin', 'hr'),  ctrl.linkEmployee);
router.delete('/employees/:id/link-mygate',   authorize('admin'),        ctrl.unlinkEmployee);

// ── Event log ─────────────────────────────────────────────────────────────────
// NOTE: /unprocessed must come before /:event_id to avoid route conflict
router.get('/events/unprocessed',             authorize('admin'),        ctrl.listUnprocessed);
router.get('/events',                         authorize('admin'),        ctrl.listEvents);
router.post('/events/:event_id/reprocess',    authorize('admin'),        ctrl.reprocessEvent);

// ── Unmapped users & health ───────────────────────────────────────────────────
router.get('/unmapped',                       authorize('admin', 'hr'),  ctrl.listUnmapped);
router.get('/health',                         authorize('admin'),        ctrl.health);

// ── Manual orphan backfill (spec B4 Case 2) ───────────────────────────────────
router.post('/sessions/:id/backfill-checkin', authorize('admin', 'manager'), ctrl.backfillCheckIn);

module.exports = router;
