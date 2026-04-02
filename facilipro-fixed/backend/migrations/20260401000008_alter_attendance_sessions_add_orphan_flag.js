'use strict';

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE attendance_sessions
      ADD COLUMN IF NOT EXISTS orphan_checkout BOOLEAN DEFAULT FALSE;

    CREATE INDEX IF NOT EXISTS idx_att_sess_orphan
      ON attendance_sessions(orphan_checkout)
      WHERE orphan_checkout = TRUE;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP INDEX IF EXISTS idx_att_sess_orphan;
    ALTER TABLE attendance_sessions DROP COLUMN IF EXISTS orphan_checkout;
  `);
};
