import {
  ExpenseTransaction,
  displayTitle,
} from '../src/data/model/types';
import { detectRecurring } from '../src/domain/recurringDetector';
import {
  buildMonthSummary,
  setKnownCategoryLabels,
} from '../src/domain/expenseSummarizer';
import {
  detectUnusualSpend,
  topMerchants,
} from '../src/domain/spendInsights';
import {
  buildBackupPayload,
  parseBackupPayload,
  transactionsToCsv,
} from '../src/data/backup/ledgerBackup';

describe('feature domain helpers', () => {
  beforeEach(() => {
    setKnownCategoryLabels(['Shopping', 'Grocery', 'Food & Drinks']);
  });

  const base: ExpenseTransaction = {
    id: 1,
    amount: 100,
    body: 'INR 100 spent at AMAZON via UPI',
    timestampMillis: new Date(2026, 8, 10).getTime(),
    method: 'UPI',
    type: 'EXPENSE',
    source: 'SMS',
    title: 'Shopping',
    spendStatus: 'count',
    ignored: false,
  };

  it('excludes reimbursed and ignored from month spend totals', () => {
    const month = '2026-09';
    const detail = buildMonthSummary(
      [
        base,
        { ...base, id: 2, amount: 50, spendStatus: 'exclude' },
        { ...base, id: 3, amount: 75, spendStatus: 'reimbursed' },
        { ...base, id: 4, amount: 20, ignored: true },
      ],
      month,
    );
    expect(detail.selectedMonthTotal).toBe(100);
    expect(detail.selectedMonthTransactions).toHaveLength(4);
  });

  it('ranks top merchants', () => {
    const txns: ExpenseTransaction[] = [
      { ...base, id: 1, amount: 200, body: 'paid to Starbucks Rs 200' },
      { ...base, id: 2, amount: 50, body: 'paid to Starbucks Rs 50' },
      { ...base, id: 3, amount: 300, body: 'paid to BigBasket Rs 300' },
    ];
    const top = topMerchants(txns, 5);
    expect(top[0].total).toBeGreaterThanOrEqual(top[1]?.total ?? 0);
  });

  it('detects recurring merchants', () => {
    const now = Date.UTC(2026, 8, 24);
    const txns: ExpenseTransaction[] = [1, 2, 3].map((n, index) => ({
      ...base,
      id: n,
      amount: 499,
      body: 'Rs 499 paid to Netflix India via UPI',
      timestampMillis: now - index * 30 * 24 * 60 * 60 * 1000,
    }));
    const recurring = detectRecurring(txns, { now, minHits: 3 });
    expect(recurring.length).toBeGreaterThan(0);
    expect(recurring[0].hitCount).toBeGreaterThanOrEqual(3);
  });

  it('flags unusual daily spend', () => {
    const days = Array.from({ length: 14 }, (_, i) => ({
      date: `2026-09-${String(i + 1).padStart(2, '0')}`,
      expense: 100,
    }));
    days[days.length - 1] = { date: '2026-09-14', expense: 400 };
    const unusual = detectUnusualSpend(days, new Date(2026, 8, 14));
    expect(unusual.todayUnusual).toBe(true);
  });

  it('serializes csv and backup json', () => {
    const csv = transactionsToCsv([base]);
    expect(csv.split('\n')[0]).toContain('amount');
    expect(csv).toContain('Shopping');
    const raw = JSON.stringify(
      buildBackupPayload({
        transactions: [base],
        categories: [],
        categoryRules: [],
        categoryBudgets: [],
        ignoreRules: [],
      }),
    );
    const parsed = parseBackupPayload(raw);
    expect(parsed.transactions).toHaveLength(1);
    expect(displayTitle(parsed.transactions[0])).toBe('Shopping');
    expect(parsed.lendings).toEqual([]);
    expect(parsed.lendingRepayments).toEqual([]);
  });
});
