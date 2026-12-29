import {
  DaySpend,
  ExpenseSummary,
  ExpenseTransaction,
  MethodSpend,
  MonthlySpend,
} from '../model/types';
import { SUMMARY_RULES_VERSION } from '../storage/schema';

export type MonthSnapshot = {
  yearMonth: string;
  rulesVersion: number;
  detail: {
    selectedMonth: string;
    selectedMonthTotal: number;
    selectedMonthMethodSpends: MethodSpend[];
    selectedMonthTransactions: ExpenseTransaction[];
    selectedMonthIncome: number;
    selectedMonthExpense: number;
    selectedMonthDays: DaySpend[];
  };
  approximateTxnCount: number;
};

const MAX_ENTRIES = 6;
const MAX_APPROX_TXNS = 2_500;

type CacheEntry = {
  key: string;
  snapshot: MonthSnapshot;
  lastUsed: number;
};

let clock = 0;
const entries = new Map<string, CacheEntry>();

function touch(entry: CacheEntry): MonthSnapshot {
  entry.lastUsed = ++clock;
  return entry.snapshot;
}

function evictIfNeeded(): void {
  while (entries.size > MAX_ENTRIES) {
    let oldestKey: string | null = null;
    let oldestUsed = Number.POSITIVE_INFINITY;
    for (const [key, entry] of entries) {
      if (entry.lastUsed < oldestUsed) {
        oldestUsed = entry.lastUsed;
        oldestKey = key;
      }
    }
    if (oldestKey) entries.delete(oldestKey);
    else break;
  }

  let totalTxns = 0;
  for (const entry of entries.values()) {
    totalTxns += entry.snapshot.approximateTxnCount;
  }
  if (totalTxns <= MAX_APPROX_TXNS) return;

  const ordered = [...entries.entries()].sort(
    (a, b) => a[1].lastUsed - b[1].lastUsed,
  );
  for (const [key] of ordered) {
    if (totalTxns <= MAX_APPROX_TXNS) break;
    const removed = entries.get(key);
    if (!removed) continue;
    totalTxns -= removed.snapshot.approximateTxnCount;
    entries.delete(key);
  }
}

export function getCachedMonthSnapshot(
  yearMonth: string,
): MonthSnapshot | null {
  const entry = entries.get(yearMonth);
  if (!entry) return null;
  if (entry.snapshot.rulesVersion !== SUMMARY_RULES_VERSION) {
    entries.delete(yearMonth);
    return null;
  }
  return touch(entry);
}

export function setCachedMonthSnapshot(snapshot: MonthSnapshot): void {
  if (snapshot.rulesVersion !== SUMMARY_RULES_VERSION) return;
  entries.set(snapshot.yearMonth, {
    key: snapshot.yearMonth,
    snapshot,
    lastUsed: ++clock,
  });
  evictIfNeeded();
}

export function invalidateMonthSnapshots(yearMonths: string[]): void {
  for (const yearMonth of yearMonths) {
    entries.delete(yearMonth);
  }
}

export function clearMonthSnapshotCache(): void {
  entries.clear();
  clock = 0;
}

export function cachedMonthKeys(): string[] {
  return [...entries.keys()];
}

export function createMonthSnapshot(
  yearMonth: string,
  detail: MonthSnapshot['detail'],
): MonthSnapshot {
  return {
    yearMonth,
    rulesVersion: SUMMARY_RULES_VERSION,
    detail,
    approximateTxnCount: detail.selectedMonthTransactions.length,
  };
}

export function mergeSnapshotIntoSummary(
  detail: MonthSnapshot['detail'],
  monthlySpends: MonthlySpend[],
  nowMonth: string,
): ExpenseSummary {
  const currentYear = Number(nowMonth.slice(0, 4));
  return {
    currentMonthTotal:
      monthlySpends.find(item => item.yearMonth === nowMonth)?.total ?? 0,
    currentYearTotal: monthlySpends
      .filter(item => Number(item.yearMonth.slice(0, 4)) === currentYear)
      .reduce((acc, item) => acc + item.total, 0),
    overallTotal: monthlySpends.reduce((acc, item) => acc + item.total, 0),
    monthlySpends,
    selectedMonth: detail.selectedMonth,
    selectedMonthTotal: detail.selectedMonthTotal,
    selectedMonthMethodSpends: detail.selectedMonthMethodSpends,
    selectedMonthTransactions: detail.selectedMonthTransactions,
    selectedMonthIncome: detail.selectedMonthIncome,
    selectedMonthExpense: detail.selectedMonthExpense,
    selectedMonthDays: detail.selectedMonthDays,
  };
}
