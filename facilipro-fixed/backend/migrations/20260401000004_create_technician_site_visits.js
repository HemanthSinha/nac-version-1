'use strict';

exports.up = (pgm) => {
  pgm.createTable('technician_site_visits', {
    id: { type: 'serial', primaryKey: true },
    employee_id: {
      type: 'varchar(20)',
      references: '"employees"(id)', onDelete: 'CASCADE'
    },
    visitor_log_id: {
      type: 'int',
      references: '"visitor_logs"(id)', onDelete: 'SET NULL'
    },
    attendance_session_id: {
      type: 'int',
      references: '"attendance_sessions"(id)', onDelete: 'SET NULL'
    },
    work_order_id: {
      type: 'varchar(20)',
      references: '"work_orders"(id)', onDelete: 'SET NULL'
    },
    client_id: {
      type: 'varchar(20)',
      references: '"clients"(id)', onDelete: 'SET NULL'
    },
    society_id:  { type: 'varchar(50)', notNull: true },
    gate_id:     { type: 'varchar(100)', notNull: true },
    gate_name:   { type: 'varchar(200)' },
    arrived_at:  { type: 'timestamptz', notNull: true },
    departed_at: { type: 'timestamptz' },
    visit_source: {
      type: 'varchar(20)', notNull: true,
      check: "visit_source IN ('attendance','visitor_log')"
    },
    created_at: { type: 'timestamptz', default: pgm.func('NOW()') },
    updated_at: { type: 'timestamptz', default: pgm.func('NOW()') },
  });

  // Generated duration_minutes column
  pgm.sql(`
    ALTER TABLE technician_site_visits
    ADD COLUMN IF NOT EXISTS duration_minutes INT
    GENERATED ALWAYS AS (
      CASE WHEN departed_at IS NOT NULL
        THEN EXTRACT(EPOCH FROM (departed_at - arrived_at))::INT / 60
        ELSE NULL END
    ) STORED;
  `);

  pgm.createIndex('technician_site_visits', 'employee_id');
  pgm.createIndex('technician_site_visits', 'work_order_id');
  pgm.createIndex('technician_site_visits', 'client_id');
  pgm.createIndex('technician_site_visits', 'arrived_at');

  pgm.sql(`
    DROP TRIGGER IF EXISTS set_updated_at ON technician_site_visits;
    CREATE TRIGGER set_updated_at BEFORE UPDATE ON technician_site_visits
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
  `);
};

exports.down = (pgm) => {
  pgm.dropTable('technician_site_visits', { cascade: true });
};
