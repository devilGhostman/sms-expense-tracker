import {
  ExpenseTransaction,
  PaymentMethod,
  TransactionSource,
  TransactionType,
} from '../model/types';

export const CURRENT_STORAGE_SCHEMA_VERSION = 2;

export type TransactionStoreEnvelope = {
  schemaVersion: typeof CURRENT_STORAGE_SCHEMA_VERSION;
  transactions: ExpenseTransaction[];
};

const PAYMENT_METHODS = new Set<PaymentMethod>([
  'UPI',
  'DEBIT_CARD',
  'CREDIT_CARD',
  'OTHER',
]);
const TRANSACTION_TYPES = new Set<TransactionType>(['EXPENSE', 'INCOME']);
const TRANSACTION_SOURCES = new Set<TransactionSource>(['SMS', 'MANUAL']);

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function normalizeTransaction(value: unknown): ExpenseTransaction | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (
    typeof raw.id !== 'number' ||
    !Number.isFinite(raw.id) ||
    typeof raw.amount !== 'number' ||
    !Number.isFinite(raw.amount) ||
    typeof raw.timestampMillis !== 'number' ||
    !Number.isFinite(raw.timestampMillis)
  ) {
    return null;
  }

  const method = PAYMENT_METHODS.has(raw.method as PaymentMethod)
    ? (raw.method as PaymentMethod)
    : 'OTHER';
  const type = TRANSACTION_TYPES.has(raw.type as TransactionType)
    ? (raw.type as TransactionType)
    : 'EXPENSE';
  const source = TRANSACTION_SOURCES.has(raw.source as TransactionSource)
    ? (raw.source as TransactionSource)
    : 'SMS';

  return {
    id: raw.id,
    amount: raw.amount,
    body: typeof raw.body === 'string' ? raw.body : '',
    timestampMillis: raw.timestampMillis,
    method,
    type,
    source,
    note: stringOrNull(raw.note),
    title: stringOrNull(raw.title),
    summary: stringOrNull(raw.summary),
  };
}

function normalizeTransactions(value: unknown): ExpenseTransaction[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(normalizeTransaction)
    .filter((item): item is ExpenseTransaction => item != null)
    .sort((a, b) => b.timestampMillis - a.timestampMillis);
}

export function migrateTransactionStore(
  value: unknown,
): TransactionStoreEnvelope {
  if (Array.isArray(value)) {
    return {
      schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
      transactions: normalizeTransactions(value),
    };
  }

  if (value && typeof value === 'object') {
    const envelope = value as Record<string, unknown>;
    return {
      schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
      transactions: normalizeTransactions(envelope.transactions),
    };
  }

  return {
    schemaVersion: CURRENT_STORAGE_SCHEMA_VERSION,
    transactions: [],
  };
}
