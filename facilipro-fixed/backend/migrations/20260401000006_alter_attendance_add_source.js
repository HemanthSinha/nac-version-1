'use strict';

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE attendance
      ADD COLUMN IF NOT EXISTS source VARCHAR(20) DEFAULT 'manual'
        CHECK (source IN ('mygate','manual')),
      ADD COLUMN IF NOT EXISTS first_mygate_event_id VARCHAR(100)
        REFERENCES mygate_events(event_id) ON DELETE SET NULL;

    CREATE INDEX IF NOT EXISTS idx_att_source ON attendance(source);
    CREATE INDEX IF NOT EXISTS idx_att_date   ON attendance(date);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP INDEX IF EXISTS idx_att_source;
    ALTER TABLE attendance
      DROP COLUMN IF EXISTS source,
      DROP COLUMN IF EXISTS first_mygate_event_id;
  `);
};
