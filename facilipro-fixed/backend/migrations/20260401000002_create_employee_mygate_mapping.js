'use strict';

exports.up = (pgm) => {
  pgm.createTable('employee_mygate_mapping', {
    id:             { type: 'serial', primaryKey: true },
    employee_id: {
      type: 'varchar(20)', notNull: true,
      references: '"employees"(id)', onDelete: 'CASCADE'
    },
    mygate_user_id: { type: 'varchar(100)', notNull: true },
    society_id:     { type: 'varchar(50)', notNull: true },
    linked_at:      { type: 'timestamptz', default: pgm.func('NOW()') },
    linked_by: {
      type: 'int',
      references: '"users"(id)', onDelete: 'SET NULL'
    },
    is_active: { type: 'boolean', default: true },
    notes:     { type: 'text' },
  });

  pgm.addConstraint('employee_mygate_mapping', 'uq_emp_mygate_employee',   'UNIQUE (employee_id)');
  pgm.addConstraint('employee_mygate_mapping', 'uq_emp_mygate_user_id',    'UNIQUE (mygate_user_id)');
  pgm.createIndex('employee_mygate_mapping', 'employee_id');
  pgm.createIndex('employee_mygate_mapping', 'mygate_user_id');
  pgm.createIndex('employee_mygate_mapping', 'society_id');
};

exports.down = (pgm) => {
  pgm.dropTable('employee_mygate_mapping', { cascade: true });
};
