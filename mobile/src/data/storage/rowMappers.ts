import { format } from 'date-fns';
import {
  ExpenseTransaction,
  PaymentMethod,
  SpendStatus,
  TransactionSource,
  TransactionType,
} from '../model/types';

export type TransactionRow = {
  id: number;
  amount: number;
  body: string;
  timestamp_millis: number;
  method: string;
  type: string;
  source: string;
  note: string | null;
  title: string | null;
  summary: string | null;
  year_month: string;
  user_note: string | null;
  spend_status: string;
  account_tag: string | null;
  parse_confidence: number | null;
  ignored: number;
};

export function yearMonthFromTimestamp(timestampMillis: number): string {
  return format(new Date(timestampMillis), 'yyyy-MM');
}

function normalizeSpendStatus(value: unknown): SpendStatus {
  if (value === 'exclude' || value === 'reimbursed') return value;
  return 'count';
}

export function toTransactionRow(
  transaction: ExpenseTransaction,
): TransactionRow {
  return {
    id: transaction.id,
    amount: transaction.amount,
    body: transaction.body,
    timestamp_millis: transaction.timestampMillis,
    method: transaction.method,
    type: transaction.type,
    source: transaction.source,
    note: transaction.note ?? null,
    title: transaction.title ?? null,
    summary: transaction.summary ?? null,
    year_month: yearMonthFromTimestamp(transaction.timestampMillis),
    user_note: transaction.userNote ?? null,
    spend_status: transaction.spendStatus ?? 'count',
    account_tag: transaction.accountTag ?? null,
    parse_confidence:
      transaction.parseConfidence == null
        ? null
        : Number(transaction.parseConfidence),
    ignored: transaction.ignored ? 1 : 0,
  };
}

export function fromTransactionRow(row: TransactionRow): ExpenseTransaction {
  return {
    id: row.id,
    amount: row.amount,
    body: row.body,
    timestampMillis: row.timestamp_millis,
    method: row.method as PaymentMethod,
    type: row.type as TransactionType,
    source: row.source as TransactionSource,
    note: row.note,
    title: row.title,
    summary: row.summary,
    userNote: row.user_note ?? null,
    spendStatus: normalizeSpendStatus(row.spend_status),
    accountTag: row.account_tag ?? null,
    parseConfidence:
      row.parse_confidence == null ? null : Number(row.parse_confidence),
    ignored: Number(row.ignored) === 1,
  };
}

export const TRANSACTION_INSERT_COLUMNS = `
  id, amount, body, timestamp_millis, method, type, source,
  note, title, summary, year_month,
  user_note, spend_status, account_tag, parse_confidence, ignored
`;

export function transactionInsertValues(
  row: TransactionRow,
): Array<string | number | null> {
  return [
    row.id,
    row.amount,
    row.body,
    row.timestamp_millis,
    row.method,
    row.type,
    row.source,
    row.note,
    row.title,
    row.summary,
    row.year_month,
    row.user_note,
    row.spend_status,
    row.account_tag,
    row.parse_confidence,
    row.ignored,
  ];
}
