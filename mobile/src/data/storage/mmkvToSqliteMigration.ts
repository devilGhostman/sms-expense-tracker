import { ExpenseTransaction } from '../model/types';
import { migrateTransactionStore } from './migrations';
import {
  getMeta,
  getDatabase,
  setMeta,
} from './sqliteDatabase';
import {
  countTransactions,
  importTransactionsReplace,
} from './transactionDao';
import { getTransactionMmkv } from './smsWatermarkStore';

const STORAGE_KEY = 'transactions_v2';
const LEGACY_STORAGE_KEY = 'transactions_v1';
const BACKUP_KEY = 'transactions_v2_backup';
const MIGRATION_STATUS_KEY = 'mmkv_migration_status';
const MIGRATION_COUNT_KEY = 'mmkv_migration_count';

export type MigrationStatus = 'pending' | 'started' | 'committed' | 'cleaned';

function readMmkvTransactions(): ExpenseTransaction[] {
  const storage = getTransactionMmkv();
  const currentRaw = storage.getString(STORAGE_KEY);
  const legacyRaw = storage.getString(LEGACY_STORAGE_KEY);
  const raw = currentRaw ?? legacyRaw;
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as unknown;
    return migrateTransactionStore(parsed).transactions;
  } catch {
    return [];
  }
}

function backupMmkvPayload(): void {
  const storage = getTransactionMmkv();
  const currentRaw = storage.getString(STORAGE_KEY);
  const legacyRaw = storage.getString(LEGACY_STORAGE_KEY);
  const raw = currentRaw ?? legacyRaw;
  if (!raw) return;
  if (!storage.contains(BACKUP_KEY)) {
    storage.set(BACKUP_KEY, raw);
  }
}

export async function migrateMmkvToSqliteIfNeeded(): Promise<{
  status: MigrationStatus;
  importedCount: number;
}> {
  const db = await getDatabase();
  const status = (getMeta(db, MIGRATION_STATUS_KEY) as MigrationStatus | null) ??
    'pending';

  if (status === 'committed' || status === 'cleaned') {
    return {
      status,
      importedCount: Number(getMeta(db, MIGRATION_COUNT_KEY) ?? 0),
    };
  }

  const transactions = readMmkvTransactions();
  setMeta(db, MIGRATION_STATUS_KEY, 'started');
  backupMmkvPayload();

  if (transactions.length === 0) {
    setMeta(db, MIGRATION_STATUS_KEY, 'committed');
    setMeta(db, MIGRATION_COUNT_KEY, '0');
    return { status: 'committed', importedCount: 0 };
  }

  await importTransactionsReplace(transactions, db);
  const count = await countTransactions();
  if (count < transactions.length) {
    throw new Error(
      `MMKV→SQLite migration verification failed (expected >= ${transactions.length}, got ${count})`,
    );
  }

  setMeta(db, MIGRATION_STATUS_KEY, 'committed');
  setMeta(db, MIGRATION_COUNT_KEY, String(transactions.length));
  return { status: 'committed', importedCount: transactions.length };
}

/** Deferred cleanup after a successful release cycle. Safe to call anytime. */
export function cleanupMigratedMmkvTransactions(): void {
  const storage = getTransactionMmkv();
  storage.remove(STORAGE_KEY);
  storage.remove(LEGACY_STORAGE_KEY);
}

export async function markMigrationCleaned(): Promise<void> {
  const db = await getDatabase();
  const status = getMeta(db, MIGRATION_STATUS_KEY);
  if (status !== 'committed') return;
  cleanupMigratedMmkvTransactions();
  setMeta(db, MIGRATION_STATUS_KEY, 'cleaned');
}

export function __readMmkvTransactionsForTests(): ExpenseTransaction[] {
  return readMmkvTransactions();
}
