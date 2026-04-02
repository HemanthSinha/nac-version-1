/**
 * src/middleware/rateLimiter.js
 * Three-tier rate limiting per spec Section D.
 *
 * Tiers:
 *   webhookLimiter  — /api/webhooks/mygate   → 1000 req/min/IP
 *   authLimiter     — /api/auth/*            → 20 req/15min/IP
 *   apiLimiter      — /api/* (all others)    → 300 req/min/IP
 */
const rateLimit = require('express-rate-limit');

// ── Webhook endpoint: MyGate may burst on reconnect ──────────────────────────
const webhookLimiter = rateLimit({
  windowMs: 60 * 1000,          // 1 minute
  max:      1000,                // per IP
  standardHeaders: true,
  legacyHeaders:   false,
  message: { error: 'Too many requests — webhook rate limit exceeded' },
});

// ── Auth endpoints: brute-force protection ────────────────────────────────────
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,     // 15 minutes
  max:      20,
  standardHeaders: true,
  legacyHeaders:   false,
  message: { error: 'Too many authentication attempts. Try again in 15 minutes.' },
});

// ── General API: sane default for dashboard + report polling ─────────────────
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,          // 1 minute
  max:      300,
  standardHeaders: true,
  legacyHeaders:   false,
  message: { error: 'Too many requests. Please slow down.' },
});

module.exports = { webhookLimiter, authLimiter, apiLimiter };
