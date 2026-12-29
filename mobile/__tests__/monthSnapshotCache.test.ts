import { ExpenseTransaction } from '../src/data/model/types';
import {
  cachedMonthKeys,
  clearMonthSnapshotCache,
  createMonthSnapshot,
  getCachedMonthSnapshot,
  invalidateMonthSnapshots,
  setCachedMonthSnapshot,
} from '../src/data/cache/monthSnapshotCache';
import { buildMonthSummary } from '../src/domain/expenseSummarizer';

function txn(
  id: number,
  yearMonthDay: [number, number, number],
  amount: number,
): ExpenseTransaction {
  const [year, month, day] = yearMonthDay;
  return {
    id,
    amount,
    body: 'test',
    timestampMillis: new Date(year, month - 1, day, 12).getTime(),
    method: 'UPI',
    type: 'EXPENSE',
    source: 'SMS',
    title: 'UPI',
    summary: 'test',
  };
}

describe('monthSnapshotCache', () => {
  beforeEach(() => {
    clearMonthSnapshotCache();
  });

  it('returns null on miss and stores hits', () => {
    expect(getCachedMonthSnapshot('2026-07')).toBeNull();
    const detail = buildMonthSummary(
      [txn(1, [2026, 7, 1], 100)],
      '2026-07',
    );
    setCachedMonthSnapshot(createMonthSnapshot('2026-07', detail));
    expect(getCachedMonthSnapshot('2026-07')?.detail.selectedMonthTotal).toBe(
      100,
    );
  });

  it('evicts the least-recently-used month after six entries', () => {
    for (let month = 1; month <= 6; month++) {
      const key = `2026-${String(month).padStart(2, '0')}`;
      const detail = buildMonthSummary(
        [txn(month, [2026, month, 1], month * 10)],
        key,
      );
      setCachedMonthSnapshot(createMonthSnapshot(key, detail));
    }
    // Touch January so February is oldest.
    getCachedMonthSnapshot('2026-01');

    const detail = buildMonthSummary(
      [txn(7, [2026, 7, 1], 70)],
      '2026-07',
    );
    setCachedMonthSnapshot(createMonthSnapshot('2026-07', detail));

    expect(cachedMonthKeys().sort()).toEqual([
      '2026-01',
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
    ]);
    expect(getCachedMonthSnapshot('2026-02')).toBeNull();
  });

  it('invalidates only affected months', () => {
    for (const key of ['2026-06', '2026-07']) {
      const detail = buildMonthSummary([], key);
      setCachedMonthSnapshot(createMonthSnapshot(key, detail));
    }
    invalidateMonthSnapshots(['2026-07']);
    expect(getCachedMonthSnapshot('2026-06')).not.toBeNull();
    expect(getCachedMonthSnapshot('2026-07')).toBeNull();
  });
});
