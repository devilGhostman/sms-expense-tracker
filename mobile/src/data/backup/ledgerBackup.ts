import {
  Bill,
  BillPayment,
  BillSkip,
  CategoryBudget,
  ExpenseTransaction,
  IgnoreRule,
  Lending,
  LendingRepayment,
  displayTitle,
} from '../model/types';
import { StoredCategory } from '../storage/categoryDao';

export type LedgerBackupV1 = {
  version: 1;
  exportedAt: number;
  transactions: ExpenseTransaction[];
  categories: StoredCategory[];
  categoryRules: Array<{
    fingerprint: string;
    categoryLabel: string;
    sourceTransactionId?: number | null;
  }>;
  categoryBudgets: CategoryBudget[];
  ignoreRules: IgnoreRule[];
  lendings: Lending[];
  lendingRepayments: LendingRepayment[];
  bills: Bill[];
  billPayments: BillPayment[];
  billSkips: BillSkip[];
};

export function transactionsToCsv(
  transactions: ExpenseTransaction[],
): string {
  const header = [
    'id',
    'date',
    'amount',
    'type',
    'method',
    'title',
    'account_tag',
    'spend_status',
    'user_note',
    'source',
    'body',
  ];
  const lines = [header.join(',')];
  for (const txn of transactions) {
    const date = new Date(txn.timestampMillis).toISOString();
    lines.push(
      [
        txn.id,
        date,
        txn.amount,
        txn.type,
        txn.method,
        csvEscape(displayTitle(txn)),
        csvEscape(txn.accountTag ?? ''),
        txn.spendStatus ?? 'count',
        csvEscape(txn.userNote ?? ''),
        txn.source,
        csvEscape(txn.body),
      ].join(','),
    );
  }
  return lines.join('\n');
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildBackupPayload(input: {
  transactions: ExpenseTransaction[];
  categories: StoredCategory[];
  categoryRules: Array<{
    fingerprint: string;
    categoryLabel: string;
    sourceTransactionId?: number | null;
  }>;
  categoryBudgets: CategoryBudget[];
  ignoreRules: IgnoreRule[];
  lendings?: Lending[];
  lendingRepayments?: LendingRepayment[];
  bills?: Bill[];
  billPayments?: BillPayment[];
  billSkips?: BillSkip[];
}): LedgerBackupV1 {
  return {
    version: 1,
    exportedAt: Date.now(),
    ...input,
    lendings: input.lendings ?? [],
    lendingRepayments: input.lendingRepayments ?? [],
    bills: input.bills ?? [],
    billPayments: input.billPayments ?? [],
    billSkips: input.billSkips ?? [],
  };
}

export function parseBackupPayload(raw: string): LedgerBackupV1 {
  const parsed = JSON.parse(raw) as Partial<LedgerBackupV1>;
  if (parsed.version !== 1 || !Array.isArray(parsed.transactions)) {
    throw new Error('Invalid Ledger backup file');
  }
  return {
    version: 1,
    exportedAt: Number(parsed.exportedAt) || Date.now(),
    transactions: parsed.transactions as ExpenseTransaction[],
    categories: Array.isArray(parsed.categories)
      ? (parsed.categories as StoredCategory[])
      : [],
    categoryRules: Array.isArray(parsed.categoryRules)
      ? parsed.categoryRules
      : [],
    categoryBudgets: Array.isArray(parsed.categoryBudgets)
      ? (parsed.categoryBudgets as CategoryBudget[])
      : [],
    ignoreRules: Array.isArray(parsed.ignoreRules)
      ? (parsed.ignoreRules as IgnoreRule[])
      : [],
    lendings: Array.isArray(parsed.lendings)
      ? (parsed.lendings as Lending[])
      : [],
    lendingRepayments: Array.isArray(parsed.lendingRepayments)
      ? (parsed.lendingRepayments as LendingRepayment[])
      : [],
    bills: Array.isArray(parsed.bills) ? (parsed.bills as Bill[]) : [],
    billPayments: Array.isArray(parsed.billPayments)
      ? (parsed.billPayments as BillPayment[])
      : [],
    billSkips: Array.isArray(parsed.billSkips)
      ? (parsed.billSkips as BillSkip[])
      : [],
  };
}
