import { ExpenseTransaction, PaymentMethod } from '../src/data/model/types';
import { summarize } from '../src/domain/expenseSummarizer';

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

describe('summarize', () => {
  beforeEach(() => {
    nextId = 1;
  });

  it('returns zero totals for an empty list', () => {
    const result = summarize([], '2026-07', '2026-07');
    expect(result.currentMonthTotal).toBe(0);
    expect(result.currentYearTotal).toBe(0);
    expect(result.overallTotal).toBe(0);
    expect(result.monthlySpends).toEqual([]);
  });

  it('groups months newest first and totals current year', () => {
    const result = summarize(
      [
        expenseOn(2026, 6, 10, 100),
        expenseOn(2026, 7, 1, 200.5),
        expenseOn(2026, 6, 25, 50),
        expenseOn(2025, 12, 20, 1000),
      ],
      '2026-07',
      '2026-07',
    );

    expect(result.monthlySpends.map(item => item.yearMonth)).toEqual([
      '2026-07',
      '2026-06',
      '2025-12',
    ]);
    expect(result.monthlySpends[1]).toMatchObject({
      total: 150,
      transactionCount: 2,
    });
    expect(result.currentMonthTotal).toBe(200.5);
    expect(result.currentYearTotal).toBe(350.5);
    expect(result.overallTotal).toBe(1350.5);
  });

  it('scopes selected month and groups payment methods', () => {
    const result = summarize(
      [
        expenseOn(2026, 6, 10, 100),
        expenseOn(2026, 6, 12, 40),
        expenseOn(2026, 6, 20, 500, 'CREDIT_CARD'),
        expenseOn(2026, 7, 1, 999, 'DEBIT_CARD'),
      ],
      '2026-06',
      '2026-07',
    );

    expect(result.selectedMonthTotal).toBe(640);
    expect(result.selectedMonthTransactions).toHaveLength(3);
    expect(result.selectedMonthMethodSpends[0]).toMatchObject({
      method: 'CREDIT_CARD',
      total: 500,
    });
  });

  it('deduplicates equal bills within a month and category', () => {
    const result = summarize(
      [
        expenseOn(2026, 6, 10, 1200, 'UPI', {
          title: 'Bills - Electricity',
        }),
        expenseOn(2026, 6, 11, 1200, 'UPI', {
          title: 'Bills - Electricity',
        }),
        expenseOn(2026, 6, 12, 1200, 'UPI', { title: 'Bills - Gas' }),
        expenseOn(2026, 6, 15, 5000, 'UPI', { title: 'Investment' }),
      ],
      '2026-06',
      '2026-06',
    );

    expect(result.selectedMonthTotal).toBe(2400);
    expect(result.selectedMonthTransactions).toHaveLength(3);
    expect(
      result.selectedMonthMethodSpends.map(item => item.label).sort(),
    ).toEqual(['Bills - Electricity', 'Bills - Gas']);
  });

  it('counts manual expense categories but not manual income', () => {
    const result = summarize(
      [
        expenseOn(2026, 7, 10, 500, 'OTHER', {
          source: 'MANUAL',
          title: 'Food & Drinks',
        }),
        expenseOn(2026, 7, 11, 800, 'OTHER', {
          source: 'MANUAL',
          type: 'INCOME',
          title: 'Salary',
        }),
      ],
      '2026-07',
      '2026-07',
    );

    expect(result.selectedMonthTotal).toBe(500);
    expect(result.selectedMonthIncome).toBe(800);
  });

  it('shows generated bill SMS for reminders but excludes them from spend', () => {
    const result = summarize(
      [
        expenseOn(2026, 6, 10, 1450, 'UPI', {
          title: 'Bills - Electricity',
          body: 'Electricity bill of Rs. 1450 has been generated',
        }),
        expenseOn(2026, 6, 12, 200, 'UPI'),
      ],
      '2026-06',
      '2026-06',
    );

    expect(result.selectedMonthTotal).toBe(200);
    expect(result.selectedMonthTransactions).toHaveLength(2);
    expect(
      result.selectedMonthTransactions.some(t =>
        t.body.toLowerCase().includes('generated'),
      ),
    ).toBe(true);
  });

  it('prefers paid bill over generated reminder when amounts match', () => {
    const result = summarize(
      [
        expenseOn(2026, 6, 10, 1450, 'UPI', {
          title: 'Bills - Electricity',
          body: 'Electricity bill of Rs. 1450 has been generated',
        }),
        expenseOn(2026, 6, 11, 1450, 'UPI', {
          title: 'Bills - Electricity',
          body: 'Rs. 1450 paid for electricity bill via UPI',
        }),
      ],
      '2026-06',
      '2026-06',
    );

    expect(result.selectedMonthTotal).toBe(1450);
    expect(result.selectedMonthTransactions).toHaveLength(1);
    expect(result.selectedMonthTransactions[0].body.toLowerCase()).toContain(
      'paid',
    );
  });
});
