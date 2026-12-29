import {
  Bill,
  BillPayment,
  BillSkip,
  ExpenseTransaction,
} from '../src/data/model/types';
import {
  buildBackupPayload,
  parseBackupPayload,
} from '../src/data/backup/ledgerBackup';
import {
  billHistory,
  billOccurrencesForMonth,
  dueDateForMonth,
  nextReminder,
  rankTransactionsForBill,
  recurringReminderId,
  scheduleLabel,
  shiftYearMonth,
} from '../src/domain/billSchedule';

function skip(billId: number, yearMonth: string): BillSkip {
  return { id: 1, billId, yearMonth, createdAt: CREATED };
}

const CREATED = new Date(2025, 0, 1).getTime();

function bill(overrides: Partial<Bill> = {}): Bill {
  return {
    id: 1,
    title: 'Electricity',
    kind: 'electricity',
    frequency: 'monthly',
    amount: 1200,
    dueDay: 5,
    dueDate: null,
    intervalMonths: 1,
    startMonth: null,
    reminderDaysBefore: 2,
    reminderHour: 9,
    note: null,
    active: true,
    createdAt: CREATED,
    ...overrides,
  };
}

function payment(
  billId: number,
  yearMonth: string,
  overrides: Partial<BillPayment> = {},
): BillPayment {
  return {
    id: 1,
    billId,
    yearMonth,
    amount: 1200,
    paidAt: CREATED,
    transactionId: null,
    createdAt: CREATED,
    ...overrides,
  };
}

function txn(
  id: number,
  amount: number,
  title: string,
  overrides: Partial<ExpenseTransaction> = {},
): ExpenseTransaction {
  return {
    id,
    amount,
    body: '',
    timestampMillis: new Date(2026, 10, id).getTime(),
    method: 'UPI',
    type: 'EXPENSE',
    source: 'SMS',
    title,
    ...overrides,
  };
}

describe('dueDateForMonth', () => {
  it('uses the due day in a normal month', () => {
    expect(dueDateForMonth(bill(), '2026-11')).toBe(
      new Date(2026, 10, 5).getTime(),
    );
  });

  it('clamps day 31 to the end of February and 30-day months', () => {
    const b = bill({ dueDay: 31 });
    expect(dueDateForMonth(b, '2026-02')).toBe(new Date(2026, 1, 28).getTime());
    expect(dueDateForMonth(b, '2028-02')).toBe(new Date(2028, 1, 29).getTime());
    expect(dueDateForMonth(b, '2026-04')).toBe(new Date(2026, 3, 30).getTime());
  });

  it('skips months before the bill was created', () => {
    const b = bill({ createdAt: new Date(2026, 5, 10).getTime() });
    expect(dueDateForMonth(b, '2026-05')).toBeNull();
    expect(dueDateForMonth(b, '2026-06')).not.toBeNull();
  });

  it('returns a one-time bill only in its own month', () => {
    const b = bill({
      frequency: 'once',
      dueDay: null,
      dueDate: new Date(2026, 11, 20, 15, 30).getTime(),
    });
    expect(dueDateForMonth(b, '2026-12')).toBe(
      new Date(2026, 11, 20).getTime(),
    );
    expect(dueDateForMonth(b, '2026-11')).toBeNull();
    expect(dueDateForMonth(b, '2027-12')).toBeNull();
  });
});

describe('billOccurrencesForMonth', () => {
  const bills = [
    bill({ id: 1, title: 'Electricity', dueDay: 5 }),
    bill({ id: 2, title: 'Rent', kind: 'rent', dueDay: 1 }),
    bill({ id: 3, title: 'Gas', kind: 'gas', dueDay: 12 }),
    bill({ id: 4, title: 'Card', kind: 'credit_card', dueDay: 25 }),
    bill({ id: 5, title: 'Paused', dueDay: 3, active: false }),
  ];
  const now = new Date(2026, 10, 10, 12).getTime();

  it('classifies paid, overdue, due soon and upcoming and sorts unpaid first', () => {
    const result = billOccurrencesForMonth(
      bills,
      [payment(2, '2026-11')],
      [],
      '2026-11',
      now,
    );
    expect(result.map(item => [item.bill.id, item.status])).toEqual([
      [1, 'overdue'],
      [3, 'dueSoon'],
      [4, 'upcoming'],
      [2, 'paid'],
    ]);
  });

  it('treats the due day itself as not yet overdue', () => {
    const onDueDay = new Date(2026, 10, 5, 20).getTime();
    const [occurrence] = billOccurrencesForMonth(
      [bills[0]],
      [],
      [],
      '2026-11',
      onDueDay,
    );
    expect(occurrence.status).toBe('dueSoon');
  });

  it('keeps paid history for paused bills', () => {
    const result = billOccurrencesForMonth(
      bills,
      [payment(5, '2026-11')],
      [],
      '2026-11',
      now,
    );
    expect(result.find(item => item.bill.id === 5)?.status).toBe('paid');
  });

  it('marks skipped months and sorts them last', () => {
    const result = billOccurrencesForMonth(
      bills,
      [payment(2, '2026-11')],
      [skip(1, '2026-11')],
      '2026-11',
      now,
    );
    expect(result[result.length - 1]).toMatchObject({
      skipped: true,
      status: 'skipped',
    });
    expect(result[result.length - 1].bill.id).toBe(1);
  });

  it('prefers paid over skipped for the same month', () => {
    const [occurrence] = billOccurrencesForMonth(
      [bills[0]],
      [payment(1, '2026-11')],
      [skip(1, '2026-11')],
      '2026-11',
      now,
    );
    expect(occurrence.status).toBe('paid');
    expect(occurrence.skipped).toBe(false);
  });
});

describe('repeat intervals', () => {
  it('places a 3-month bill every third month from startMonth', () => {
    const quarterly = bill({ intervalMonths: 3, startMonth: '2026-11' });
    expect(dueDateForMonth(quarterly, '2026-10')).toBeNull();
    expect(dueDateForMonth(quarterly, '2026-11')).not.toBeNull();
    expect(dueDateForMonth(quarterly, '2026-12')).toBeNull();
    expect(dueDateForMonth(quarterly, '2027-01')).toBeNull();
    expect(dueDateForMonth(quarterly, '2027-02')).not.toBeNull();
  });

  it('places a yearly bill once a year', () => {
    const yearly = bill({ intervalMonths: 12, startMonth: '2027-03' });
    expect(dueDateForMonth(yearly, '2027-03')).toBe(
      new Date(2027, 2, 5).getTime(),
    );
    expect(dueDateForMonth(yearly, '2027-09')).toBeNull();
    expect(dueDateForMonth(yearly, '2028-03')).not.toBeNull();
  });

  it('falls back to the created month when startMonth is missing', () => {
    const halfYearly = bill({
      intervalMonths: 6,
      createdAt: new Date(2026, 1, 10).getTime(),
    });
    expect(dueDateForMonth(halfYearly, '2026-02')).not.toBeNull();
    expect(dueDateForMonth(halfYearly, '2026-08')).not.toBeNull();
    expect(dueDateForMonth(halfYearly, '2026-05')).toBeNull();
  });

  it('schedules the next yearly reminder in the right month', () => {
    const yearly = bill({ intervalMonths: 12, startMonth: '2027-03' });
    const now = new Date(2026, 10, 1).getTime();
    expect(nextReminder(yearly, [], now)?.yearMonth).toBe('2027-03');
  });
});

describe('nextReminder', () => {
  it('fires reminderDaysBefore at the reminder hour', () => {
    const now = new Date(2026, 10, 1, 8).getTime();
    expect(nextReminder(bill(), [], now)).toEqual({
      yearMonth: '2026-11',
      dueAt: new Date(2026, 10, 5).getTime(),
      fireAt: new Date(2026, 10, 3, 9).getTime(),
    });
  });

  it('skips a paid month and moves to the next one', () => {
    const now = new Date(2026, 10, 1, 8).getTime();
    const slot = nextReminder(bill(), [payment(1, '2026-11')], now);
    expect(slot?.yearMonth).toBe('2026-12');
    expect(slot?.fireAt).toBe(new Date(2026, 11, 3, 9).getTime());
  });

  it('skips a skipped month the same as a paid one', () => {
    const now = new Date(2026, 10, 1, 8).getTime();
    const slot = nextReminder(bill(), [], now, [skip(1, '2026-11')]);
    expect(slot?.yearMonth).toBe('2026-12');
  });

  it('honours a custom reminder hour', () => {
    const now = new Date(2026, 10, 1, 8).getTime();
    const slot = nextReminder(bill({ reminderHour: 20 }), [], now);
    expect(slot?.fireAt).toBe(new Date(2026, 10, 3, 20).getTime());
  });

  it('fires soon when the reminder window already started', () => {
    const now = new Date(2026, 10, 4, 18).getTime();
    const slot = nextReminder(bill(), [], now);
    expect(slot?.yearMonth).toBe('2026-11');
    expect(slot?.fireAt).toBe(now + 60_000);
  });

  it('moves past an overdue month', () => {
    const now = new Date(2026, 10, 8).getTime();
    expect(nextReminder(bill(), [], now)?.yearMonth).toBe('2026-12');
  });

  it('returns null for inactive or past one-time bills', () => {
    const now = new Date(2026, 10, 8).getTime();
    expect(nextReminder(bill({ active: false }), [], now)).toBeNull();
    expect(
      nextReminder(
        bill({
          frequency: 'once',
          dueDay: null,
          dueDate: new Date(2026, 9, 1).getTime(),
        }),
        [],
        now,
      ),
    ).toBeNull();
  });

  it('builds stable reminder ids', () => {
    expect(recurringReminderId(7, '2026-11')).toBe('recurring-7-2026-11');
    expect(shiftYearMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftYearMonth('2026-01', -1)).toBe('2025-12');
  });
});

describe('rankTransactionsForBill', () => {
  it('ranks kind matches first, then closest amount, and filters income', () => {
    const rows = [
      txn(1, 1190, 'Swiggy'),
      txn(2, 900, 'Bills - Electricity'),
      txn(3, 1210, 'Bills - Electricity'),
      txn(4, 5000, 'Salary', { type: 'INCOME' }),
    ];
    expect(
      rankTransactionsForBill(rows, bill(), 1200).map(item => item.id),
    ).toEqual([3, 2, 1]);
  });

  it('applies the search box', () => {
    const rows = [txn(1, 1190, 'Swiggy'), txn(2, 900, 'Bills - Electricity')];
    expect(
      rankTransactionsForBill(rows, bill(), 1200, 'swig').map(item => item.id),
    ).toEqual([1]);
  });
});

describe('backup with bills', () => {
  const base = {
    transactions: [],
    categories: [],
    categoryRules: [],
    categoryBudgets: [],
    ignoreRules: [],
  };

  it('round-trips bills, payments and skips', () => {
    const payload = buildBackupPayload({
      ...base,
      bills: [bill({ intervalMonths: 3, startMonth: '2026-11' })],
      billPayments: [payment(1, '2026-11', { transactionId: 9 })],
      billSkips: [skip(1, '2027-02')],
    });
    const parsed = parseBackupPayload(JSON.stringify(payload));
    expect(parsed.bills).toHaveLength(1);
    expect(parsed.bills[0]).toMatchObject({
      title: 'Electricity',
      intervalMonths: 3,
      startMonth: '2026-11',
    });
    expect(parsed.billPayments[0].transactionId).toBe(9);
    expect(parsed.billSkips).toEqual([skip(1, '2027-02')]);
  });

  it('defaults bills to empty for older backups', () => {
    const legacy = JSON.stringify({ version: 1, transactions: [] });
    const parsed = parseBackupPayload(legacy);
    expect(parsed.bills).toEqual([]);
    expect(parsed.billPayments).toEqual([]);
    expect(parsed.billSkips).toEqual([]);
  });
});

describe('billHistory', () => {
  const now = new Date(2026, 10, 15).getTime();

  it('builds 12 months with amounts, skips and stats', () => {
    const payments = [
      payment(1, '2026-11', { amount: 1000 }),
      payment(1, '2026-10', { amount: 1200 }),
      payment(1, '2026-09', { amount: 800 }),
      payment(1, '2025-12', { amount: 500 }),
      payment(2, '2026-11', { amount: 9999 }),
    ];
    const history = billHistory(bill(), payments, [skip(1, '2026-08')], 12, now);
    expect(history.months).toHaveLength(12);
    expect(history.months[0].yearMonth).toBe('2025-12');
    expect(history.months[11]).toMatchObject({
      yearMonth: '2026-11',
      amount: 1000,
      due: true,
    });
    expect(
      history.months.find(month => month.yearMonth === '2026-08')?.skipped,
    ).toBe(true);
    expect(history.paymentCount).toBe(4);
    expect(history.yearTotal).toBe(3000);
    expect(history.averageLast6).toBe(875);
  });

  it('averages only the latest six payments', () => {
    const payments = ['05', '06', '07', '08', '09', '10', '11'].map(month =>
      payment(1, `2026-${month}`, { amount: month === '05' ? 7000 : 600 }),
    );
    expect(billHistory(bill(), payments, [], 12, now).averageLast6).toBe(600);
  });

  it('returns no average without payments', () => {
    expect(billHistory(bill(), [], [], 12, now).averageLast6).toBeNull();
  });
});

describe('scheduleLabel', () => {
  it('describes each repeat style', () => {
    expect(scheduleLabel(bill())).toBe('Every month on 5th');
    expect(scheduleLabel(bill({ dueDay: 1 }))).toBe('Every month on 1st');
    expect(scheduleLabel(bill({ dueDay: 22 }))).toBe('Every month on 22nd');
    expect(scheduleLabel(bill({ dueDay: 13 }))).toBe('Every month on 13th');
    expect(
      scheduleLabel(bill({ intervalMonths: 3, startMonth: '2026-11' })),
    ).toBe('Every 3 months on 5th, from Nov 2026');
    expect(
      scheduleLabel(bill({ intervalMonths: 12, startMonth: '2027-03' })),
    ).toBe('Yearly on 5 Mar');
    expect(
      scheduleLabel(
        bill({
          frequency: 'once',
          dueDay: null,
          dueDate: new Date(2026, 11, 20).getTime(),
        }),
      ),
    ).toBe('One-time, 20 Dec 2026');
  });
});
