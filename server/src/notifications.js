import { query } from './db.js';

const notificationColumns = [
  { name: 'type', ddl: "ADD COLUMN type VARCHAR(80) NOT NULL DEFAULT 'GENERAL'" },
  { name: 'referral_id', ddl: 'ADD COLUMN referral_id INT NULL' },
  { name: 'feedback_id', ddl: 'ADD COLUMN feedback_id INT NULL' },
  { name: 'organisation_id', ddl: 'ADD COLUMN organisation_id INT NULL' },
  { name: 'hospital_organisation_id', ddl: 'ADD COLUMN hospital_organisation_id INT NULL' }
];

export async function ensureNotificationMetadataColumns() {
  const columns = await query(
    `SELECT COLUMN_NAME
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = 'notifications'`
  );
  const existing = new Set(columns.map((column) => column.COLUMN_NAME));

  for (const column of notificationColumns) {
    if (!existing.has(column.name)) {
      try {
        await query(`ALTER TABLE notifications ${column.ddl}`);
      } catch (error) {
        if (error.code !== 'ER_DUP_FIELDNAME') {
          throw error;
        }
      }
    }
  }
}
