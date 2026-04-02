const express = require("express");
const pool = require("../db/pool");
const { authenticate } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate);

// ─── GET /api/dashboard/summary ───────────────────────────────────────────
// Single endpoint that returns all key stats for the main dashboard
router.get("/summary", async (req, res, next) => {
  try {
    const [
      employeesRes,
      serviceRes,
      workOrderRes,
      inventoryRes,
      invoiceRes,
      revenueRes,
      serviceBreakdownRes,
      workOrderStatusRes,
    ] = await Promise.all([
      // Employee stats
      pool.query(`
        SELECT
          COUNT(*) AS total,
          COUNT(*) FILTER (WHERE status = 'Active') AS active
        FROM employees
      `),

      // Service request stats
      pool.query(`
        SELECT
          COUNT(*) AS total,
          COUNT(*) FILTER (WHERE status = 'Pending')     AS pending,
          COUNT(*) FILTER (WHERE status = 'In Progress') AS in_progress,
          COUNT(*) FILTER (WHERE status = 'Completed')   AS completed
        FROM service_requests
      `),

      // Work order stats
      pool.query(`
        SELECT COUNT(*) AS total FROM work_orders
      `),

      // Inventory low-stock alerts
      pool.query(`
        SELECT COUNT(*) AS alerts FROM inventory WHERE quantity < min_quantity
      `),

      // Invoice/revenue stats
      pool.query(`
        SELECT
          COALESCE(SUM(amount) FILTER (WHERE status = 'Paid'),    0) AS paid_revenue,
          COALESCE(SUM(amount) FILTER (WHERE status = 'Pending'), 0) AS pending_revenue,
          COALESCE(SUM(amount) FILTER (WHERE status = 'Overdue'), 0) AS overdue_revenue
        FROM invoices
      `),

      // Monthly revenue trend (last 6 months)
      pool.query(`
        SELECT
          TO_CHAR(invoice_date, 'Mon') AS month,
          COALESCE(SUM(amount) FILTER (WHERE status = 'Paid'), 0) AS revenue
        FROM invoices
        WHERE invoice_date >= NOW() - INTERVAL '6 months'
        GROUP BY DATE_TRUNC('month', invoice_date), TO_CHAR(invoice_date, 'Mon')
        ORDER BY DATE_TRUNC('month', invoice_date)
      `),

      // Service requests by type
      pool.query(`
        SELECT service_type, COUNT(*) AS count
        FROM service_requests
        GROUP BY service_type
        ORDER BY count DESC
      `),

      // Work orders by status (for pie chart)
      pool.query(`
        SELECT status, COUNT(*) AS value
        FROM work_orders
        GROUP BY status
      `),
    ]);

    res.json({
      employees: employeesRes.rows[0],
      serviceRequests: serviceRes.rows[0],
      workOrders: workOrderRes.rows[0],
      inventoryAlerts: inventoryRes.rows[0],
      revenue: invoiceRes.rows[0],
      revenueTrend: revenueRes.rows,
      serviceBreakdown: serviceBreakdownRes.rows,
      workOrderStatus: workOrderStatusRes.rows,
    });
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/dashboard/recent-requests ───────────────────────────────────
// Recent service requests with client + technician info
router.get("/recent-requests", async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        sr.id,
        sr.service_type AS service,
        sr.priority,
        sr.status,
        sr.requested_date AS date,
        c.name AS client,
        e.name AS technician
      FROM service_requests sr
      LEFT JOIN clients c ON c.id = sr.client_id
      LEFT JOIN work_orders wo ON wo.request_id = sr.id
      LEFT JOIN employees e ON e.id = wo.technician_id
      ORDER BY sr.requested_date DESC
      LIMIT 10
    `);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/dashboard/inventory-alerts ─────────────────────────────────
router.get("/inventory-alerts", async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT id, name, quantity AS stock, min_quantity AS min, unit,
        CASE WHEN quantity = 0 THEN 'Out of Stock' ELSE 'Low Stock' END AS status
      FROM inventory
      WHERE quantity < min_quantity
      ORDER BY (quantity::float / NULLIF(min_quantity, 0)) ASC
      LIMIT 5
    `);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
