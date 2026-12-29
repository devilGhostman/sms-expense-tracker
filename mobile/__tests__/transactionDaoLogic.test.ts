import { ExpenseTransaction } from '../src/data/model/types';
import { buildCountedMonthTotals } from '../src/domain/expenseSummarizer';
import {
  fromTransactionRow,
  toTransactionRow,
  yearMonthFromTimestamp,
} from '../src/data/storage/rowMappers';

describe('rowMappers and counted totals', () => {
  const txn: ExpenseTransaction = {
    id: 42,
    amount: 125.5,
    body: 'UPI paid',
    timestampMillis: new Date(2026, 6, 15, 12).getTime(),
    method: 'UPI',
    type: 'EXPENSE',
    source: 'SMS',
    title: 'UPI',
    summary: 'UPI paid',
    note: null,
  };

  it('round-trips transaction rows and derives year_month', () => {
    expect(yearMonthFromTimestamp(txn.timestampMillis)).toBe('2026-07');
    const row = toTransactionRow(txn);
    expect(row.year_month).toBe('2026-07');
    expect(fromTransactionRow(row)).toEqual({
      ...txn,
      userNote: null,
      spendStatus: 'count',
      accountTag: null,
      parseConfidence: null,
      ignored: false,
    });
  });

  it('builds month summary totals used by month_summaries', () => {
    const totals = buildCountedMonthTotals([
      txn,
      {
        ...txn,
        id: 43,
        amount: 50,
        type: 'INCOME',
        title: 'Salary',
        source: 'MANUAL',
      },
      {
        ...txn,
        id: 44,
        amount: 10,
        title: 'Other',
        method: 'OTHER',
      },
    ]);
    expect(totals.total).toBe(125.5);
    expect(totals.transactionCount).toBe(1);
    expect(totals.incomeTotal).toBe(50);
  });
});
