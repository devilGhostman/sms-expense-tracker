import { ExpenseTransaction, PaymentMethod } from '../src/data/model/types';
import {
  buildMonthSummary,
  summarize,
} from '../src/domain/expenseSummarizer';

let nextId = 1;

function expenseOn(
  year: number,
  month: number,
  day: number,
  amount: number,
  method: PaymentMethod = 'UPI',
  overrides: Partial<ExpenseTransaction> = {},
): ExpenseTransaction {
  const title =
    method === 'CREDIT_CARD'
      ? 'Credit'
      : method === 'DEBIT_CARD'
        ? 'Debit'
        : method === 'UPI'
          ? 'UPI'
          : 'Other';
  return {
    id: nextId++,
    amount,
    body: 'test',
    timestampMillis: new Date(year, month - 1, day, 12).getTime(),
    method,
    type: 'EXPENSE',
    source: 'SMS',
    title,
    summary: 'test',
    ...overrides,
  };
}

describe('buildMonthSummary parity', () => {
  beforeEach(() => {
    nextId = 1;
  });

  it('matches full-history summarize for the selected month detail', () => {
    const all = [
      expenseOn(2026, 6, 10, 100),
      expenseOn(2026, 6, 12, 40),
      expenseOn(2026, 6, 20, 500, 'CREDIT_CARD'),
      expenseOn(2026, 7, 1, 200),
      expenseOn(2026, 6, 15, 80, 'UPI', {
        title: 'Bills - Electric',
        source: 'MANUAL',
      }),
      expenseOn(2026, 6, 16, 80, 'UPI', {
        title: 'Bills - Electric',
        source: 'MANUAL',
      }),
    ];

    const full = summarize(all, '2026-06', '2026-07');
    const monthOnly = buildMonthSummary(
      all.filter(t => {
        const d = new Date(t.timestampMillis);
        return d.getFullYear() === 2026 && d.getMonth() === 5;
      }),
      '2026-06',
    );

    expect(monthOnly.selectedMonthTotal).toBe(full.selectedMonthTotal);
    expect(monthOnly.selectedMonthExpense).toBe(full.selectedMonthExpense);
    expect(monthOnly.selectedMonthIncome).toBe(full.selectedMonthIncome);
    expect(monthOnly.selectedMonthMethodSpends).toEqual(
      full.selectedMonthMethodSpends,
    );
    expect(monthOnly.selectedMonthTransactions.map(t => t.id)).toEqual(
      full.selectedMonthTransactions.map(t => t.id),
    );
    expect(monthOnly.selectedMonthDays.map(d => d.date)).toEqual(
      full.selectedMonthDays.map(d => d.date),
    );
  });
});
