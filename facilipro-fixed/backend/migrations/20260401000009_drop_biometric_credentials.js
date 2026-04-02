'use strict';

exports.up = (pgm) => {
  // Drop the biometric credentials table — MyGate manages identity verification.
  // biometric_credentials stored WebAuthn public keys; no longer needed.
  pgm.sql(`
    DROP TABLE IF EXISTS biometric_credentials CASCADE;
  `);
};

exports.down = (pgm) => {
  // Restore the table structure on rollback (data is permanently gone)
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS biometric_credentials (
      id             SERIAL PRIMARY KEY,
      employee_id    VARCHAR(20) UNIQUE REFERENCES employees(id) ON DELETE CASCADE,
      credential_id  TEXT NOT NULL,
      public_key_data JSONB,
      created_at     TIMESTAMPTZ DEFAULT NOW(),
      updated_at     TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_bio_creds_employee ON biometric_credentials(employee_id);
  `);
};
