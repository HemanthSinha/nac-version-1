/**
 * src/routes/visitors.js
 *
 * /api/visitors/*
 */
const express = require('express');
const { authenticate, authorize } = require('../middleware/auth');
const ctrl = require('../controllers/visitorController');

const router = express.Router();
router.use(authenticate);

// NOTE: /live must come before /:id to avoid Express matching "live" as an id param
router.get('/',                    authorize('admin', 'manager', 'hr'), ctrl.listVisitors);
router.get('/live',                authorize('admin', 'manager', 'hr'), ctrl.liveVisitors);
router.get('/:id',                 authorize('admin', 'manager'),       ctrl.getVisitor);
router.patch('/:id/link-work-order', authorize('admin', 'manager'),    ctrl.linkWorkOrder);

module.exports = router;
