import {
  DaySpend,
  ExpenseSummary,
  ExpenseTransaction,
  MethodSpend,
  MonthlySpend,
  displayTitle,
} from '../data/model/types';
import { isGeneratedBillReminderSms } from '../data/parser/smsExpenseParser';
import { BUILTIN_CATEGORIES } from '../data/storage/schema';
import { format, getYear, parseISO, startOfMonth } from 'date-fns';

function yearMonthKey(timestampMillis: number): string {
  return format(new Date(timestampMillis), 'yyyy-MM');
}

function dateKey(timestampMillis: number): string {
  return format(new Date(timestampMillis), 'yyyy-MM-dd');
}

function currentYearMonth(): string {
  return format(new Date(), 'yyyy-MM');
}

function isBillCategory(title: string): boolean {
  return title === 'Bills' || title.startsWith('Bills - ');
}

/** Labels that count as spend when assigned (builtins + custom). */
let knownCategoryLabels: Set<string> = new Set(
  BUILTIN_CATEGORIES.map(cat => cat.label),
);

export function setKnownCategoryLabels(labels: Iterable<string>): void {
  knownCategoryLabels = new Set(labels);
}

export function getKnownCategoryLabels(): Set<string> {
  return knownCategoryLabels;
}

/** Generated bill SMS stay in the list for reminders but never count as spend. */
function isReminderOnlySms(transaction: ExpenseTransaction): boolean {
  return (
    transaction.source === 'SMS' &&
    isGeneratedBillReminderSms(transaction.body.toLowerCase())
  );
}

function isCountedSpendCategory(transaction: ExpenseTransaction): boolean {
  if (transaction.ignored) return false;
  if (transaction.spendStatus && transaction.spendStatus !== 'count') {
    return false;
  }
  if (isReminderOnlySms(transaction)) return false;
  if (transaction.source === 'MANUAL') return transaction.type === 'EXPENSE';
  const title = displayTitle(transaction);
  if (
    isBillCategory(title) ||
    title === 'UPI' ||
    title === 'Debit' ||
    title === 'Credit' ||
    title === 'Debit Card' ||
    title === 'Credit Card'
  ) {
    return true;
  }
  // Assigned builtin/custom categories count; keep Investment/Other as non-spend SMS defaults.
  if (title === 'Investment' || title === 'Other') return false;
  return knownCategoryLabels.has(title);
}

function normalizedAmount(amount: number): string {
  return String(Number(amount));
}

function sumAmount(txns: ExpenseTransaction[]): number {
  return txns.reduce((acc, t) => acc + t.amount, 0);
}

function expenses(txns: ExpenseTransaction[]): ExpenseTransaction[] {
  return txns.filter(t => t.type === 'EXPENSE');
}

function income(txns: ExpenseTransaction[]): ExpenseTransaction[] {
  return txns.filter(t => t.type === 'INCOME');
}

function countedSpendExpenses(
  txns: ExpenseTransaction[],
): ExpenseTransaction[] {
  return txns.filter(isCountedSpendCategory);
}

/** Prefer real payments over generated reminder SMS when bill amounts collide. */
function preferPaymentOverReminder(
  txns: ExpenseTransaction[],
): ExpenseTransaction[] {
  return [...txns].sort((a, b) => {
    const aReminder = isReminderOnlySms(a) ? 1 : 0;
    const bReminder = isReminderOnlySms(b) ? 1 : 0;
    if (aReminder !== bReminder) return aReminder - bReminder;
    return b.timestampMillis - a.timestampMillis;
  });
}

function dedupeBillDuplicates(
  txns: ExpenseTransaction[],
): ExpenseTransaction[] {
  const seen = new Set<string>();
  return preferPaymentOverReminder(txns).filter(transaction => {
    if (isReminderOnlySms(transaction)) return false;
    const title = displayTitle(transaction);
    if (!isBillCategory(title)) return true;
    const key = `${title}|${normalizedAmount(transaction.amount)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function dedupeBillDuplicateExpenses(
  txns: ExpenseTransaction[],
): ExpenseTransaction[] {
  const seen = new Set<string>();
  return preferPaymentOverReminder(txns).filter(transaction => {
    if (
      transaction.type !== 'EXPENSE' ||
      !isBillCategory(displayTitle(transaction))
    ) {
      return true;
    }
    const key = `${displayTitle(transaction)}|${normalizedAmount(transaction.amount)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export type MonthDetail = {
  selectedMonth: string;
  selectedMonthTotal: number;
  selectedMonthMethodSpends: MethodSpend[];
  selectedMonthTransactions: ExpenseTransaction[];
  selectedMonthIncome: number;
  selectedMonthExpense: number;
  selectedMonthDays: DaySpend[];
};

export function buildCountedMonthTotals(monthTxns: ExpenseTransaction[]): {
  total: number;
  transactionCount: number;
  incomeTotal: number;
} {
  const monthExpenses = countedSpendExpenses(
    dedupeBillDuplicates(expenses(monthTxns)),
  );
  return {
    total: sumAmount(monthExpenses),
    transactionCount: monthExpenses.length,
    incomeTotal: sumAmount(income(monthTxns)),
  };
}

export function buildMonthSummary(
  monthTransactions: ExpenseTransaction[],
  selectedMonth: string,
): MonthDetail {
  const selectedTransactions = dedupeBillDuplicateExpenses(
    monthTransactions,
  ).sort((a, b) => b.timestampMillis - a.timestampMillis);

  const selectedExpenses = expenses(selectedTransactions);
  const selectedCounted = countedSpendExpenses(selectedExpenses);

  const methodSpendsMap = new Map<string, ExpenseTransaction[]>();
  for (const txn of selectedCounted) {
    const label = displayTitle(txn);
    const list = methodSpendsMap.get(label) ?? [];
    list.push(txn);
    methodSpendsMap.set(label, list);
  }

  const methodSpends: MethodSpend[] = Array.from(methodSpendsMap.entries())
    .map(([label, txns]) => ({
      method: txns[0].method,
      label,
      total: sumAmount(txns),
      transactionCount: txns.length,
    }))
    .sort((a, b) => b.total - a.total);

  const byDay = new Map<string, ExpenseTransaction[]>();
  for (const txn of selectedTransactions) {
    const key = dateKey(txn.timestampMillis);
    const list = byDay.get(key) ?? [];
    list.push(txn);
    byDay.set(key, list);
  }

  const days: DaySpend[] = Array.from(byDay.entries())
    .map(([date, dayTxns]) => ({
      date,
      income: sumAmount(income(dayTxns)),
      expense: sumAmount(countedSpendExpenses(expenses(dayTxns))),
      transactions: [...dayTxns].sort(
        (a, b) => b.timestampMillis - a.timestampMillis,
      ),
    }))
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  return {
    selectedMonth,
    selectedMonthTotal: sumAmount(selectedCounted),
    selectedMonthMethodSpends: methodSpends,
    selectedMonthTransactions: selectedTransactions,
    selectedMonthIncome: sumAmount(income(selectedTransactions)),
    selectedMonthExpense: sumAmount(selectedCounted),
    selectedMonthDays: days,
  };
}

export function summarize(
  all: ExpenseTransaction[],
  selectedMonth: string,
  nowMonth: string = currentYearMonth(),
): ExpenseSummary {
  const byMonth = new Map<string, ExpenseTransaction[]>();
  for (const txn of all) {
    const key = yearMonthKey(txn.timestampMillis);
    const list = byMonth.get(key) ?? [];
    list.push(txn);
    byMonth.set(key, list);
  }

  const monthlySpends: MonthlySpend[] = Array.from(byMonth.entries())
    .map(([yearMonth, monthTxns]) => {
      const totals = buildCountedMonthTotals(monthTxns);
      return {
        yearMonth,
        total: totals.total,
        transactionCount: totals.transactionCount,
      };
    })
    .filter(m => m.transactionCount > 0)
    .sort((a, b) => (a.yearMonth < b.yearMonth ? 1 : -1));

  const detail = buildMonthSummary(
    byMonth.get(selectedMonth) ?? [],
    selectedMonth,
  );

  const currentYear = getYear(parseISO(`${nowMonth}-01`));

  return {
    currentMonthTotal:
      monthlySpends.find(m => m.yearMonth === nowMonth)?.total ?? 0,
    currentYearTotal: monthlySpends
      .filter(m => getYear(parseISO(`${m.yearMonth}-01`)) === currentYear)
      .reduce((acc, m) => acc + m.total, 0),
    overallTotal: monthlySpends.reduce((acc, m) => acc + m.total, 0),
    monthlySpends,
    ...detail,
  };
}

export function shiftMonth(yearMonth: string, delta: number): string {
  const date = startOfMonth(parseISO(`${yearMonth}-01`));
  date.setMonth(date.getMonth() + delta);
  return format(date, 'yyyy-MM');
}

export function canGoNextMonth(selectedMonth: string): boolean {
  return selectedMonth < currentYearMonth();
}

export { currentYearMonth };
