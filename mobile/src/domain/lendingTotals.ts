import {
  Lending,
  LendingRepayment,
  LendingStatus,
  LendingWithRepayments,
} from '../data/model/types';
import { yearMonthFromTimestamp } from '../data/storage/rowMappers';

export type LendingSortKey = 'date' | 'lent' | 'outstanding';
export type SortDirection = 'desc' | 'asc';
export type LendingStatusFilter = 'open' | 'settled' | 'all';

export type LendingQuery = {
  search: string;
  month: string | null;
  status: LendingStatusFilter;
  sortKey: LendingSortKey;
  direction: SortDirection;
};

export const DEFAULT_LENDING_QUERY: LendingQuery = {
  search: '',
  month: null,
  status: 'open',
  sortKey: 'date',
  direction: 'desc',
};

export function lendingMonths(lendings: Lending[]): string[] {
  const months = new Set<string>();
  for (const lending of lendings) {
    months.add(yearMonthFromTimestamp(lending.lentAt));
  }
  return [...months].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
}

export function applyLendingQuery(
  lendings: LendingWithRepayments[],
  query: LendingQuery,
): LendingWithRepayments[] {
  const search = query.search.trim().toLowerCase();
  const filtered = lendings.filter(item => {
    if (search && !item.personName.toLowerCase().includes(search)) {
      return false;
    }
    if (
      query.month &&
      yearMonthFromTimestamp(item.lentAt) !== query.month
    ) {
      return false;
    }
    if (query.status === 'settled') return item.status === 'settled';
    if (query.status === 'open') return item.status !== 'settled';
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (query.sortKey === 'date') {
      return b.lentAt - a.lentAt;
    }
    const left = query.sortKey === 'lent' ? a.amount : a.outstanding;
    const right = query.sortKey === 'lent' ? b.amount : b.outstanding;
    const delta = query.direction === 'asc' ? left - right : right - left;
    if (delta !== 0) return delta;
    return b.lentAt - a.lentAt;
  });
}

export function deriveLendingWithRepayments(
  lending: Lending,
  repayments: LendingRepayment[],
): LendingWithRepayments {
  const receivedTotal = repayments.reduce(
    (sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0),
    0,
  );
  const outstanding = Math.max(0, lending.amount - receivedTotal);
  let status: LendingStatus = 'open';
  if (outstanding <= 0 && lending.amount > 0) {
    status = 'settled';
  } else if (receivedTotal > 0) {
    status = 'partial';
  }

  return {
    ...lending,
    repayments: [...repayments].sort((a, b) => b.receivedAt - a.receivedAt),
    receivedTotal,
    outstanding,
    status,
  };
}
