import {
  Bill,
  BillKind,
  BillOccurrence,
  BillPayment,
  BillSkip,
  BillStatus,
  ExpenseTransaction,
  displayTitle,
} from '../data/model/types';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_LOOKAHEAD_MONTHS = 24;

export function yearMonthKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}`;
}

export function shiftYearMonth(yearMonth: string, delta: number): string {
  const [year, month] = yearMonth.split('-').map(Number);
  return yearMonthKey(new Date(year, month - 1 + delta, 1));
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function monthsBetween(from: string, to: string): number {
  const [fromYear, fromMonth] = from.split('-').map(Number);
  const [toYear, toMonth] = to.split('-').map(Number);
  return (toYear - fromYear) * 12 + (toMonth - fromMonth);
}

export function billStartMonth(bill: Bill): string {
  return bill.startMonth ?? yearMonthKey(new Date(bill.createdAt));
}

/** Local midnight of the due day, or null when the bill has no occurrence that month. */
export function dueDateForMonth(bill: Bill, yearMonth: string): number | null {
  const [year, month] = yearMonth.split('-').map(Number);
  if (!year || !month) return null;
  const monthIndex = month - 1;

  if (bill.frequency === 'once') {
    if (bill.dueDate == null) return null;
    const due = new Date(bill.dueDate);
    if (due.getFullYear() !== year || due.getMonth() !== monthIndex) {
      return null;
    }
    return new Date(year, monthIndex, due.getDate()).getTime();
  }

  if (bill.dueDay == null) return null;
  const diff = monthsBetween(billStartMonth(bill), yearMonth);
  const interval = Math.max(1, bill.intervalMonths ?? 1);
  if (diff < 0 || diff % interval !== 0) return null;
  const day = Math.min(
    Math.max(1, Math.round(bill.dueDay)),
    daysInMonth(year, monthIndex),
  );
  return new Date(year, monthIndex, day).getTime();
}

function reminderWindowStart(bill: Bill, dueAt: number): number {
  const start = new Date(dueAt);
  start.setDate(start.getDate() - Math.max(0, bill.reminderDaysBefore));
  return start.getTime();
}

export function billStatus(
  bill: Bill,
  dueAt: number,
  payment: BillPayment | null,
  now: number,
  skipped = false,
): BillStatus {
  if (payment) return 'paid';
  if (skipped) return 'skipped';
  if (now >= dueAt + DAY_MS) return 'overdue';
  if (now >= reminderWindowStart(bill, dueAt)) return 'dueSoon';
  return 'upcoming';
}

const STATUS_ORDER: Record<BillStatus, number> = {
  overdue: 0,
  dueSoon: 1,
  upcoming: 2,
  paid: 3,
  skipped: 4,
};

export function billOccurrencesForMonth(
  bills: Bill[],
  payments: BillPayment[],
  skips: BillSkip[],
  yearMonth: string,
  now = Date.now(),
): BillOccurrence[] {
  const paymentByBill = new Map<number, BillPayment>();
  for (const payment of payments) {
    if (payment.yearMonth === yearMonth) {
      paymentByBill.set(payment.billId, payment);
    }
  }
  const skippedBills = new Set(
    skips.filter(skip => skip.yearMonth === yearMonth).map(skip => skip.billId),
  );

  const occurrences: BillOccurrence[] = [];
  for (const bill of bills) {
    const dueAt = dueDateForMonth(bill, yearMonth);
    if (dueAt == null) continue;
    const payment = paymentByBill.get(bill.id) ?? null;
    const skipped = !payment && skippedBills.has(bill.id);
    if (!bill.active && !payment && !skipped) continue;
    occurrences.push({
      bill,
      yearMonth,
      dueAt,
      payment,
      skipped,
      status: billStatus(bill, dueAt, payment, now, skipped),
    });
  }

  return occurrences.sort((a, b) => {
    const statusDelta = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (statusDelta !== 0) return statusDelta;
    return a.dueAt - b.dueAt;
  });
}

export type BillReminderSlot = {
  yearMonth: string;
  dueAt: number;
  fireAt: number;
};

export function nextReminder(
  bill: Bill,
  payments: BillPayment[],
  now = Date.now(),
  skips: BillSkip[] = [],
): BillReminderSlot | null {
  if (!bill.active) return null;
  const paidMonths = new Set(
    [...payments, ...skips]
      .filter(entry => entry.billId === bill.id)
      .map(entry => entry.yearMonth),
  );

  const startMonth = yearMonthKey(new Date(now));
  for (let offset = 0; offset < MAX_LOOKAHEAD_MONTHS; offset++) {
    const yearMonth = shiftYearMonth(startMonth, offset);
    const dueAt = dueDateForMonth(bill, yearMonth);
    if (dueAt == null) continue;
    if (paidMonths.has(yearMonth)) continue;
    const dueEnd = dueAt + DAY_MS;
    if (dueEnd <= now) continue;

    const fire = new Date(reminderWindowStart(bill, dueAt));
    fire.setHours(bill.reminderHour, 0, 0, 0);
    let fireAt = fire.getTime();
    if (fireAt <= now) {
      fireAt = now + 60_000;
    }
    return { yearMonth, dueAt, fireAt };
  }
  return null;
}

export type BillHistoryMonth = {
  yearMonth: string;
  due: boolean;
  amount: number | null;
  skipped: boolean;
};

export type BillHistory = {
  months: BillHistoryMonth[];
  averageLast6: number | null;
  yearTotal: number;
  paymentCount: number;
};

export function billHistory(
  bill: Bill,
  payments: BillPayment[],
  skips: BillSkip[] = [],
  monthCount = 12,
  now = Date.now(),
): BillHistory {
  const own = payments
    .filter(payment => payment.billId === bill.id)
    .sort((a, b) => b.yearMonth.localeCompare(a.yearMonth));
  const amountByMonth = new Map(own.map(p => [p.yearMonth, p.amount]));
  const skippedMonths = new Set(
    skips.filter(skip => skip.billId === bill.id).map(skip => skip.yearMonth),
  );

  const currentMonth = yearMonthKey(new Date(now));
  const months: BillHistoryMonth[] = [];
  for (let offset = monthCount - 1; offset >= 0; offset--) {
    const yearMonth = shiftYearMonth(currentMonth, -offset);
    const amount = amountByMonth.get(yearMonth) ?? null;
    months.push({
      yearMonth,
      due: dueDateForMonth(bill, yearMonth) != null || amount != null,
      amount,
      skipped: amount == null && skippedMonths.has(yearMonth),
    });
  }

  const recent = own.slice(0, 6);
  const currentYear = currentMonth.slice(0, 4);
  return {
    months,
    averageLast6:
      recent.length > 0
        ? recent.reduce((sum, p) => sum + p.amount, 0) / recent.length
        : null,
    yearTotal: own
      .filter(p => p.yearMonth.startsWith(currentYear))
      .reduce((sum, p) => sum + p.amount, 0),
    paymentCount: own.length,
  };
}

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function ordinal(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  const suffix = ['th', 'st', 'nd', 'rd'][day % 10] ?? 'th';
  return `${day}${suffix}`;
}

function monthLabel(yearMonth: string): string {
  const [year, month] = yearMonth.split('-').map(Number);
  return `${MONTH_SHORT[month - 1]} ${year}`;
}

export function scheduleLabel(bill: Bill): string {
  if (bill.frequency === 'once') {
    if (bill.dueDate == null) return 'One-time';
    const due = new Date(bill.dueDate);
    return `One-time, ${due.getDate()} ${MONTH_SHORT[due.getMonth()]} ${due.getFullYear()}`;
  }
  const day = bill.dueDay ?? 1;
  const interval = bill.intervalMonths ?? 1;
  const start = billStartMonth(bill);
  if (interval === 12) {
    const month = Number(start.split('-')[1]);
    return `Yearly on ${day} ${MONTH_SHORT[month - 1]}`;
  }
  if (interval > 1) {
    return `Every ${interval} months on ${ordinal(day)}, from ${monthLabel(start)}`;
  }
  return `Every month on ${ordinal(day)}`;
}

const KIND_KEYWORDS: Record<BillKind, string[]> = {
  electricity: ['electricity', 'electric', 'power', 'bescom', 'msedcl', 'tneb'],
  gas: ['gas', 'lpg', 'indane', 'bharat gas', 'hp gas'],
  rent: ['rent', 'housing'],
  credit_card: ['credit card', 'card bill', 'cc bill'],
  custom: [],
};

function matchesBill(txn: ExpenseTransaction, bill: Bill): boolean {
  const haystack = `${displayTitle(txn)} ${txn.userNote ?? ''}`.toLowerCase();
  const keywords = [...KIND_KEYWORDS[bill.kind], bill.title.toLowerCase()];
  return keywords.some(word => word.length > 0 && haystack.includes(word));
}

/** Expenses for linking, kind/title matches first, then closest amount. */
export function rankTransactionsForBill(
  transactions: ExpenseTransaction[],
  bill: Bill,
  expectedAmount: number | null,
  search = '',
): ExpenseTransaction[] {
  const q = search.trim().toLowerCase();
  return transactions
    .filter(txn => txn.type === 'EXPENSE' && !txn.ignored)
    .filter(txn => {
      if (!q) return true;
      return (
        displayTitle(txn).toLowerCase().includes(q) ||
        String(txn.amount).includes(q) ||
        (txn.userNote ?? '').toLowerCase().includes(q)
      );
    })
    .map(txn => ({
      txn,
      match: matchesBill(txn, bill) ? 0 : 1,
      distance:
        expectedAmount != null && expectedAmount > 0
          ? Math.abs(txn.amount - expectedAmount)
          : 0,
    }))
    .sort(
      (a, b) =>
        a.match - b.match ||
        a.distance - b.distance ||
        b.txn.timestampMillis - a.txn.timestampMillis,
    )
    .map(entry => entry.txn);
}

export function recurringReminderId(billId: number, yearMonth: string): string {
  return `recurring-${billId}-${yearMonth}`;
}
