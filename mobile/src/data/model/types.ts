export type PaymentMethod = 'UPI' | 'DEBIT_CARD' | 'CREDIT_CARD' | 'OTHER';
export type TransactionType = 'EXPENSE' | 'INCOME';
export type TransactionSource = 'SMS' | 'MANUAL';
export type SpendStatus = 'count' | 'exclude' | 'reimbursed';

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  UPI: 'UPI',
  DEBIT_CARD: 'Debit Card',
  CREDIT_CARD: 'Credit Card',
  OTHER: 'Other',
};

export interface ExpenseTransaction {
  id: number;
  amount: number;
  body: string;
  timestampMillis: number;
  method: PaymentMethod;
  type: TransactionType;
  source: TransactionSource;
  note?: string | null;
  title?: string | null;
  summary?: string | null;
  userNote?: string | null;
  spendStatus?: SpendStatus;
  accountTag?: string | null;
  parseConfidence?: number | null;
  ignored?: boolean;
}

export function displayTitle(txn: ExpenseTransaction): string {
  if (txn.title?.trim()) return txn.title.trim();
  if (txn.note?.trim()) return txn.note.trim();
  return PAYMENT_METHOD_LABEL[txn.method];
}

export function displaySummary(txn: ExpenseTransaction): string {
  if (txn.summary?.trim()) return txn.summary.trim();
  return txn.body;
}

/** Bills that are already paid/successful do not need a reminder. */
export function canSetBillReminder(txn: ExpenseTransaction): boolean {
  const title = displayTitle(txn);
  if (title !== 'Bills' && !title.startsWith('Bills - ')) return false;
  const body = txn.body.toLowerCase();
  if (/\bpaid\b/.test(body) || /\bsuccessful(?:ly)?\b/.test(body)) {
    return false;
  }
  return true;
}

export interface MonthlySpend {
  yearMonth: string;
  total: number;
  transactionCount: number;
}

export interface MethodSpend {
  method: PaymentMethod;
  label: string;
  total: number;
  transactionCount: number;
}

export interface DaySpend {
  date: string;
  income: number;
  expense: number;
  transactions: ExpenseTransaction[];
}

export interface ExpenseSummary {
  currentMonthTotal: number;
  currentYearTotal: number;
  overallTotal: number;
  monthlySpends: MonthlySpend[];
  selectedMonth: string;
  selectedMonthTotal: number;
  selectedMonthMethodSpends: MethodSpend[];
  selectedMonthTransactions: ExpenseTransaction[];
  selectedMonthIncome: number;
  selectedMonthExpense: number;
  selectedMonthDays: DaySpend[];
}

export interface NewTransaction {
  title: string;
  summary: string;
  amount: number;
  timestampMillis: number;
  method: PaymentMethod;
  type: TransactionType;
}

export interface CategoryOption {
  id: string;
  label: string;
  letter: string;
  color: string;
}

export interface CategoryBudget {
  categoryLabel: string;
  amount: number;
  updatedAt: number;
}

export interface IgnoreRule {
  id: number;
  kind: 'sender' | 'pattern' | 'fingerprint';
  value: string;
  createdAt: number;
}

export const LOW_PARSE_CONFIDENCE = 0.6;

export type LendingStatus = 'open' | 'partial' | 'settled';

export interface Lending {
  id: number;
  personName: string;
  amount: number;
  lentAt: number;
  note?: string | null;
  transactionId?: number | null;
  createdAt: number;
}

export interface LendingRepayment {
  id: number;
  lendingId: number;
  amount: number;
  receivedAt: number;
  note?: string | null;
  createdAt: number;
}

export interface NewLending {
  personName: string;
  amount: number;
  lentAt: number;
  note?: string | null;
  transactionId?: number | null;
}

export interface NewRepayment {
  lendingId: number;
  amount: number;
  receivedAt: number;
  note?: string | null;
}

export interface LendingWithRepayments extends Lending {
  repayments: LendingRepayment[];
  receivedTotal: number;
  outstanding: number;
  status: LendingStatus;
}

export type BillKind = 'electricity' | 'gas' | 'rent' | 'credit_card' | 'custom';
export type BillFrequency = 'monthly' | 'once';
export type BillStatus = 'paid' | 'skipped' | 'overdue' | 'dueSoon' | 'upcoming';
export const BILL_INTERVALS = [1, 3, 6, 12] as const;

export const BILL_KIND_LABEL: Record<BillKind, string> = {
  electricity: 'Electricity',
  gas: 'Gas',
  rent: 'Rent',
  credit_card: 'Credit card',
  custom: 'Custom',
};

export interface Bill {
  id: number;
  title: string;
  kind: BillKind;
  frequency: BillFrequency;
  amount?: number | null;
  dueDay?: number | null;
  dueDate?: number | null;
  /** Monthly bills repeat every N months (1, 3, 6 or 12). */
  intervalMonths: number;
  /** First due month (yyyy-MM); falls back to the created month. */
  startMonth?: string | null;
  reminderDaysBefore: number;
  reminderHour: number;
  note?: string | null;
  active: boolean;
  createdAt: number;
}

export interface NewBill {
  title: string;
  kind: BillKind;
  frequency: BillFrequency;
  amount?: number | null;
  dueDay?: number | null;
  dueDate?: number | null;
  intervalMonths?: number;
  startMonth?: string | null;
  reminderDaysBefore: number;
  reminderHour?: number;
  note?: string | null;
  active?: boolean;
}

export interface BillSkip {
  id: number;
  billId: number;
  yearMonth: string;
  createdAt: number;
}

export interface BillPayment {
  id: number;
  billId: number;
  yearMonth: string;
  amount: number;
  paidAt: number;
  transactionId?: number | null;
  createdAt: number;
}

export interface MarkBillPaidInput {
  billId: number;
  yearMonth: string;
  amount: number;
  paidAt: number;
  transactionId?: number | null;
}

export interface BillOccurrence {
  bill: Bill;
  yearMonth: string;
  dueAt: number;
  payment: BillPayment | null;
  skipped: boolean;
  status: BillStatus;
}
