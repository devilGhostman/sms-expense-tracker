import type { DB } from '@op-engineering/op-sqlite';

/** Add v3 columns to existing installs (CREATE TABLE IF NOT EXISTS won't alter). */
export function migrateTransactionsToV3(db: DB): void {
  const info = db.executeSync('PRAGMA table_info(transactions)');
  const columns = new Set(
    info.rows
      .map(row => row.name)
      .filter((name): name is string => typeof name === 'string'),
  );

  const addColumn = (name: string, ddl: string) => {
    if (columns.has(name)) return;
    db.executeSync(`ALTER TABLE transactions ADD COLUMN ${ddl}`);
  };

  addColumn('user_note', 'user_note TEXT');
  addColumn(
    'spend_status',
    "spend_status TEXT NOT NULL DEFAULT 'count'",
  );
  addColumn('account_tag', 'account_tag TEXT');
  addColumn('parse_confidence', 'parse_confidence REAL');
  addColumn('ignored', 'ignored INTEGER NOT NULL DEFAULT 0');
}

/** Add repeat-interval columns to bills tables created before they existed. */
export function migrateBillsColumns(db: DB): void {
  const info = db.executeSync('PRAGMA table_info(bills)');
  const columns = new Set(
    info.rows
      .map(row => row.name)
      .filter((name): name is string => typeof name === 'string'),
  );

  const addColumn = (name: string, ddl: string) => {
    if (columns.has(name)) return;
    db.executeSync(`ALTER TABLE bills ADD COLUMN ${ddl}`);
  };

  addColumn('interval_months', 'interval_months INTEGER NOT NULL DEFAULT 1');
  addColumn('start_month', 'start_month TEXT');
}
