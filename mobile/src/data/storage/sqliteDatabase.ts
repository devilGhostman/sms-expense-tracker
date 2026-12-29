import { open, type DB } from '@op-engineering/op-sqlite';
import { seedBuiltinCategories } from './categorySeed';
import {
  DATABASE_NAME,
  DDL,
  SQLITE_SCHEMA_VERSION,
  SUMMARY_RULES_VERSION,
} from './schema';
import {
  migrateBillsColumns,
  migrateTransactionsToV3,
} from './schemaMigrations';

let database: DB | null = null;
let initPromise: Promise<DB> | null = null;

function setMeta(db: DB, key: string, value: string): void {
  db.executeSync(
    'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)',
    [key, value],
  );
}

function getMeta(db: DB, key: string): string | null {
  const result = db.executeSync(
    'SELECT value FROM app_meta WHERE key = ? LIMIT 1',
    [key],
  );
  const value = result.rows[0]?.value;
  return typeof value === 'string' ? value : null;
}

export function applySchema(db: DB): void {
  db.executeSync('PRAGMA journal_mode = WAL');
  db.executeSync('PRAGMA foreign_keys = ON');
  for (const statement of DDL.split(';')
    .map(part => part.trim())
    .filter(Boolean)) {
    db.executeSync(statement);
  }

  migrateTransactionsToV3(db);
  migrateBillsColumns(db);
  seedBuiltinCategories(db);

  const previousVersion = getMeta(db, 'schema_version');
  if (previousVersion !== String(SQLITE_SCHEMA_VERSION)) {
    setMeta(db, 'schema_version', String(SQLITE_SCHEMA_VERSION));
    // Force month summary rebuild on next read (rules + new spend columns).
    setMeta(db, 'summary_rules_version', 'pending');
  }

  const rulesVersion = getMeta(db, 'summary_rules_version');
  if (rulesVersion !== String(SUMMARY_RULES_VERSION)) {
    setMeta(db, 'summary_rules_version', 'pending');
  }
}

export async function getDatabase(): Promise<DB> {
  if (database) return database;
  if (!initPromise) {
    initPromise = (async () => {
      const db = open({ name: DATABASE_NAME });
      applySchema(db);
      database = db;
      return db;
    })();
  }
  return initPromise;
}

export function getDatabaseSync(): DB {
  if (!database) {
    throw new Error('SQLite database has not been initialized');
  }
  return database;
}

export async function initializeDatabase(): Promise<DB> {
  return getDatabase();
}

/** Test helper — inject or reset the shared DB handle. */
export function __setDatabaseForTests(db: DB | null): void {
  database = db;
  initPromise = db ? Promise.resolve(db) : null;
}

export { getMeta, setMeta };
