'use strict';

exports.up = (pgm) => {
  pgm.createTable('mygate_events', {
    id:               { type: 'serial', primaryKey: true },
    event_id:         { type: 'varchar(100)', notNull: true, unique: true },
    event_type: {
      type: 'varchar(30)', notNull: true,
      check: "event_type IN ('CHECK_IN','CHECK_OUT','VISITOR_ENTRY','VISITOR_EXIT')"
    },
    occurred_at:      { type: 'timestamptz', notNull: true },
    society_id:       { type: 'varchar(50)', notNull: true },
    gate_id:          { type: 'varchar(100)', notNull: true },
    gate_name:        { type: 'varchar(200)' },
    raw_payload:      { type: 'jsonb', notNull: true },
    processed:        { type: 'boolean', default: false },
    processed_at:     { type: 'timestamptz' },
    processing_error: { type: 'text' },
    unmapped:         { type: 'boolean', default: false },
    duplicate_count:  { type: 'int', default: 0 },
    received_at:      { type: 'timestamptz', default: pgm.func('NOW()') },
  });

  pgm.addConstraint('mygate_events', 'uq_mygate_event_id', 'UNIQUE (event_id)');
  pgm.createIndex('mygate_events', 'event_type');
  pgm.createIndex('mygate_events', 'occurred_at');
  pgm.createIndex('mygate_events', 'society_id');
  pgm.createIndex('mygate_events', ['processed'], { where: 'processed = FALSE' });
  pgm.createIndex('mygate_events', 'raw_payload', { method: 'gin' });
};

exports.down = (pgm) => {
  pgm.dropTable('mygate_events', { cascade: true });
};
