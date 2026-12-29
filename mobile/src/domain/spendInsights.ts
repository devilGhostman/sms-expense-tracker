import {
  ExpenseTransaction,
  MonthlySpend,
  displayTitle,
} from '../data/model/types';
import { extractMerchantFingerprint } from './merchantFingerprint';

export type MerchantSpend = {
  key: string;
  label: string;
  total: number;
  transactionCount: number;
  percent: number;
};

export type UnusualSpend = {
  todaySpend: number;
  weekSpend: number;
  averageDaily: number;
  averageWeekly: number;
  todayUnusual: boolean;
  weekUnusual: boolean;
};

export const UNUSUAL_MULTIPLIER = 1.5;

export function topMerchants(
  transactions: ExpenseTransaction[],
  limit = 10,
): MerchantSpend[] {
  const expenses = transactions.filter(
    txn =>
      txn.type === 'EXPENSE' &&
      !txn.ignored &&
      (txn.spendStatus ?? 'count') === 'count',
  );
  const total = expenses.reduce((sum, txn) => sum + txn.amount, 0);
  const byKey = new Map<string, { label: string; total: number; count: number }>();

  for (const txn of expenses) {
    const fingerprint = extractMerchantFingerprint(txn.body);
    const key = fingerprint ?? `title:${displayTitle(txn).toLowerCase()}`;
    const label = fingerprint
      ? fingerprint.replace(/^(vpa|payee|token):/, '')
      : displayTitle(txn);
    const entry = byKey.get(key) ?? { label, total: 0, count: 0 };
    entry.total += txn.amount;
    entry.count += 1;
    byKey.set(key, entry);
  }

  return Array.from(byKey.entries())
    .map(([key, value]) => ({
      key,
      label: value.label,
      total: value.total,
      transactionCount: value.count,
      percent: total > 0 ? (value.total / total) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
}

export function monthOverMonthChange(
  monthlySpends: MonthlySpend[],
  selectedMonth: string,
): number | null {
  const sorted = [...monthlySpends].sort((a, b) =>
    a.yearMonth < b.yearMonth ? -1 : 1,
  );
  const index = sorted.findIndex(item => item.yearMonth === selectedMonth);
  if (index <= 0) return null;
  const current = sorted[index].total;
  const previous = sorted[index - 1].total;
  if (previous <= 0) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
}

export function detectUnusualSpend(
  daySpends: Array<{ date: string; expense: number }>,
  now = new Date(),
): UnusualSpend {
  const todayKey = formatLocalDate(now);
  const weekStart = startOfLocalWeek(now);

  let todaySpend = 0;
  let weekSpend = 0;
  const daily: number[] = [];

  for (const day of daySpends) {
    daily.push(day.expense);
    if (day.date === todayKey) todaySpend = day.expense;
    const dayDate = parseLocalDate(day.date);
    if (dayDate >= weekStart) weekSpend += day.expense;
  }

  // Prefer last 28 days of provided day spends for average.
  const recent = daily.slice(0, 28);
  const averageDaily =
    recent.length > 0
      ? recent.reduce((sum, value) => sum + value, 0) / recent.length
      : 0;
  const averageWeekly = averageDaily * 7;

  return {
    todaySpend,
    weekSpend,
    averageDaily,
    averageWeekly,
    todayUnusual:
      averageDaily > 0 && todaySpend >= averageDaily * UNUSUAL_MULTIPLIER,
    weekUnusual:
      averageWeekly > 0 && weekSpend >= averageWeekly * UNUSUAL_MULTIPLIER,
  };
}

function formatLocalDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function parseLocalDate(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function startOfLocalWeek(date: Date): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - start.getDay());
  return start;
}
