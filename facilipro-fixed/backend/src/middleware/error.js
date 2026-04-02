const { validationResult } = require("express-validator");

/**
 * Validates express-validator results and returns 422 if any errors exist.
 */
function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ errors: errors.array() });
  }
  next();
}

/**
 * Global error handler — place last in the middleware stack.
 */
function errorHandler(err, req, res, next) {
  console.error(`[${new Date().toISOString()}] ERROR:`, err.message);

  if (err.code === "23505") {
    // PostgreSQL unique violation
    return res.status(409).json({ error: "Record already exists (duplicate key)" });
  }
  if (err.code === "23503") {
    // PostgreSQL foreign key violation
    return res.status(400).json({ error: "Referenced record not found" });
  }

  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    error: process.env.NODE_ENV === "production" ? "Internal server error" : err.message,
  });
}

/**
 * 404 handler for unknown routes.
 */
function notFound(req, res) {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
}

module.exports = { validate, errorHandler, notFound };
