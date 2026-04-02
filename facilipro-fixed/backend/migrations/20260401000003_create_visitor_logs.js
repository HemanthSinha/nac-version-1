'use strict';

exports.up = (pgm) => {
  pgm.createTable('visitor_logs', {
    id: { type: 'serial', primaryKey: true },
    entry_event_id: {
      type: 'varchar(100)',
      references: '"mygate_events"(event_id)', onDelete: 'SET NULL'
    },
    exit_event_id: {
      type: 'varchar(100)',
      references: '"mygate_events"(event_id)', onDelete: 'SET NULL'
    },
    client_id: {
      type: 'varchar(20)',
      references: '"clients"(id)', onDelete: 'SET NULL'
    },
    work_order_id: {
      type: 'varchar(20)',
      references: '"work_orders"(id)', onDelete: 'SET NULL'
    },
    visitor_name:   { type: 'varchar(200)', notNull: true },
    visitor_phone:  { type: 'varchar(50)' },
    visitor_type: {
      type: 'varchar(30)', notNull: true,
      check: "visitor_type IN ('visitor','vendor','technician','delivery','contractor')"
    },
    society_id:     { type: 'varchar(50)', notNull: true },
    gate_id:        { type: 'varchar(100)', notNull: true },
    gate_name:      { type: 'varchar(200)' },
    host_flat_id:   { type: 'varchar(100)' },
    host_name:      { type: 'varchar(200)' },
    purpose:        { type: 'text' },
    vehicle_number: { type: 'varchar(30)' },
    photo_url:      { type: 'text' },
    mygate_pass_id: { type: 'varchar(100)' },
    approved_by:    { type: 'varchar(100)' },
    entry_at:       { type: 'timestamptz' },
    exit_at:        { type: 'timestamptz' },
    // duration_minutes is a generated column — use SQL directly
    status: {
      type: 'varchar(20)', default: "'inside'",
      check: "status IN ('inside','exited','overstay')"
    },
    created_at: { type: 'timestamptz', default: pgm.func('NOW()') },
    updated_at: { type: 'timestamptz', default: pgm.func('NOW()') },
  });

  // Add generated column via raw SQL (node-pg-migrate doesn't support GENERATED ALWAYS AS STORED natively)
  pgm.sql(`
    ALTER TABLE visitor_logs
    ADD COLUMN IF NOT EXISTS duration_minutes INT
    GENERATED ALWAYS AS (
      CASE WHEN exit_at IS NOT NULL AND entry_at IS NOT NULL
        THEN EXTRACT(EPOCH FROM (exit_at - entry_at))::INT / 60
        ELSE NULL END
    ) STORED;
  `);

  pgm.createIndex('visitor_logs', 'client_id');
  pgm.createIndex('visitor_logs', 'entry_at');
  pgm.createIndex('visitor_logs', 'visitor_type');
  pgm.createIndex('visitor_logs', 'status');
  pgm.createIndex('visitor_logs', 'mygate_pass_id',  { where: 'mygate_pass_id IS NOT NULL' });
  pgm.createIndex('visitor_logs', 'work_order_id',   { where: 'work_order_id IS NOT NULL' });

  // updated_at trigger
  pgm.sql(`
    DROP TRIGGER IF EXISTS set_updated_at ON visitor_logs;
    CREATE TRIGGER set_updated_at BEFORE UPDATE ON visitor_logs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  `);
};

exports.down = (pgm) => {
  pgm.dropTable('visitor_logs', { cascade: true });
};
