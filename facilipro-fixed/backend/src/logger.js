/**
 * src/logger.js
 * Structured JSON logger using pino.
 * All log entries are NDJSON — compatible with Datadog, CloudWatch, Loki.
 *
 * Sensitive fields are redacted automatically:
 *   - Authorization header (JWT tokens)
 *   - X-MyGate-Signature header (HMAC secret)
 *   - Any field named password or token
 */
const pino = require('pino');

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  base: {
    service: 'facilipro-backend',
    env:     process.env.NODE_ENV || 'development',
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: [
    'req.headers.authorization',
    'req.headers["x-mygate-signature"]',
    '*.password',
    '*.token',
  ],
});

module.exports = logger;
