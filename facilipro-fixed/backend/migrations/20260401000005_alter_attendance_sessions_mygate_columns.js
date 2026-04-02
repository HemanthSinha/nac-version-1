'use strict';

exports.up = (pgm) => {
  // Migrate existing 'method' data to 'source' before altering
  pgm.sql(`
    -- Ensure source column exists first so we can migrate data
    ALTER TABLE attendance_sessions
      ADD COLUMN IF NOT EXISTS source VARCHAR(20) DEFAULT 'mygate'
        CHECK (source IN ('mygate','manual'));

    -- Migrate method → source where method column exists
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'attendance_sessions' AND column_name = 'method'
      ) THEN
        UPDATE attendance_sessions SET source = 'manual' WHERE method = 'manual';
        UPDATE attendance_sessions SET source = 'mygate' WHERE method IN ('biometric','mock');
        ALTER TABLE attendance_sessions DROP COLUMN IF EXISTS method;
      END IF;
    END $$;

    -- Add MyGate-specific columns
    ALTER TABLE attendance_sessions
      ADD COLUMN IF NOT EXISTS mygate_event_id VARCHAR(100)
        REFERENCES mygate_events(event_id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS gate_id VARCHAR(100),
      ADD COLUMN IF NOT EXISTS gate_name VARCHAR(200),
      ADD COLUMN IF NOT EXISTS verification_method VARCHAR(30)
        CHECK (verification_method IN ('face','fingerprint','card','qr','manual','unknown')),
      ADD COLUMN IF NOT EXISTS verified BOOLEAN DEFAULT TRUE;

    -- Indexes for new columns
    CREATE INDEX IF NOT EXISTS idx_att_sessions_mygate_event
      ON attendance_sessions(mygate_event_id);
    CREATE INDEX IF NOT EXISTS idx_att_sessions_gate_id
      ON attendance_sessions(gate_id);
    CREATE INDEX IF NOT EXISTS idx_att_sessions_source
      ON attendance_sessions(source);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE attendance_sessions
      DROP COLUMN IF EXISTS mygate_event_id,
      DROP COLUMN IF EXISTS gate_id,
      DROP COLUMN IF EXISTS gate_name,
      DROP COLUMN IF EXISTS verification_method,
      DROP COLUMN IF EXISTS verified,
      DROP COLUMN IF EXISTS source;

    -- Restore method column on rollback
    ALTER TABLE attendance_sessions
      ADD COLUMN IF NOT EXISTS method VARCHAR(20) DEFAULT 'manual'
        CHECK (method IN ('manual','biometric','mock'));
  `);
};
