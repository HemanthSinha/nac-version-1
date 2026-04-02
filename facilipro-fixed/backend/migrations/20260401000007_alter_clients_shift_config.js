'use strict';

exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE clients
      ADD COLUMN IF NOT EXISTS shift_start_time   TIME    DEFAULT '09:00:00',
      ADD COLUMN IF NOT EXISTS shift_end_time     TIME    DEFAULT '18:00:00',
      ADD COLUMN IF NOT EXISTS site_timezone      VARCHAR(60) DEFAULT 'Asia/Dubai',
      ADD COLUMN IF NOT EXISTS mygate_society_id  VARCHAR(50);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_clients_society_id
      ON clients(mygate_society_id)
      WHERE mygate_society_id IS NOT NULL;
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP INDEX IF EXISTS idx_clients_society_id;
    ALTER TABLE clients
      DROP COLUMN IF EXISTS shift_start_time,
      DROP COLUMN IF EXISTS shift_end_time,
      DROP COLUMN IF EXISTS site_timezone,
      DROP COLUMN IF EXISTS mygate_society_id;
  `);
};
