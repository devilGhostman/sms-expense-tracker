import { createMMKV } from 'react-native-mmkv';
import { ExpenseTransaction } from '../model/types';
import {
  CURRENT_STORAGE_SCHEMA_VERSION,
  migrateTransactionStore,
  TransactionStoreEnvelope,
} from './migrations';

/**
 * @deprecated Transaction persistence moved to SQLite.
 * Kept only for reading legacy MMKV payloads during migration tests.
 */
const STORAGE_KEY = 'transactions_v2';
const LEGACY_STORAGE_KEY = 'transactions_v1';

const storage = createMMKV({
  id: 'sms-expense-tracker',
});

export function loadTransactions(): ExpenseTransaction[] {
  const currentRaw = storage.getString(STORAGE_KEY);
  const legacyRaw = storage.getString(LEGACY_STORAGE_KEY);
  const raw = currentRaw ?? legacyRaw;
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as unknown;
    const migrated = migrateTransactionStore(parsed);
    return migrated.transactions;
  } catch {
    return [];
  }
}

export function saveTransactions(transactions: ExpenseTransaction[]): void {
  const envelope: TransactionStoreEnvelope = {
    schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
    transactions,
  };
  storage.set(STORAGE_KEY, JSON.stringify(envelope));
}

export {
  getSmsLastScanMillis,
  setSmsLastScanMillis,
  resetSmsLastScan,
} from './smsWatermarkStore';
