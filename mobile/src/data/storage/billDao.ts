import type { DB } from '@op-engineering/op-sqlite';
import {
  BILL_INTERVALS,
  Bill,
  BillFrequency,
  BillKind,
  BillPayment,
  BillSkip,
  MarkBillPaidInput,
  NewBill,
} from '../model/types';
import { getDatabase } from './sqliteDatabase';

const BILL_KINDS = new Set<BillKind>([
  'electricity',
  'gas',
  'rent',
  'credit_card',
  'custom',
]);

const BILL_COLUMNS = `id, title, kind, frequency, amount, due_day, due_date,
  interval_months, start_month, reminder_days_before, reminder_hour, note,
  active, created_at`;

const PAYMENT_COLUMNS = `id, bill_id, year_month, amount, paid_at,
  transaction_id, created_at`;

const YEAR_MONTH_RE = /^\d{4}-\d{2}$/;

function numberOrNull(value: unknown): number | null {
  if (value == null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function normalizeInterval(value: unknown): number {
  const parsed = Number(value);
  return (BILL_INTERVALS as readonly number[]).includes(parsed) ? parsed : 1;
}

function normalizeStartMonth(value: unknown): string | null {
  return typeof value === 'string' && YEAR_MONTH_RE.test(value) ? value : null;
}

function mapBill(row: Record<string, unknown>): Bill {
  const kind = BILL_KINDS.has(row.kind as BillKind)
    ? (row.kind as BillKind)
    : 'custom';
  return {
    id: Number(row.id),
    title: String(row.title),
    kind,
    frequency: (row.frequency === 'once' ? 'once' : 'monthly') as BillFrequency,
    amount: numberOrNull(row.amount),
    dueDay: numberOrNull(row.due_day),
    dueDate: numberOrNull(row.due_date),
    intervalMonths: normalizeInterval(row.interval_months),
    startMonth: normalizeStartMonth(row.start_month),
    reminderDaysBefore: Number(row.reminder_days_before ?? 2),
    reminderHour: Number(row.reminder_hour ?? 9),
    note: stringOrNull(row.note),
    active: Number(row.active) === 1,
    createdAt: Number(row.created_at),
  };
}

function mapPayment(row: Record<string, unknown>): BillPayment {
  return {
    id: Number(row.id),
    billId: Number(row.bill_id),
    yearMonth: String(row.year_month),
    amount: Number(row.amount),
    paidAt: Number(row.paid_at),
    transactionId: numberOrNull(row.transaction_id),
    createdAt: Number(row.created_at),
  };
}

function mapSkip(row: Record<string, unknown>): BillSkip {
  return {
    id: Number(row.id),
    billId: Number(row.bill_id),
    yearMonth: String(row.year_month),
    createdAt: Number(row.created_at),
  };
}

async function dbOrDefault(dbOverride?: DB): Promise<DB> {
  return dbOverride ?? (await getDatabase());
}

function validateBill(input: NewBill): void {
  if (!input.title.trim()) {
    throw new Error('Bill title is required');
  }
  if (input.frequency === 'monthly') {
    const day = Number(input.dueDay);
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      throw new Error('Choose a due day between 1 and 31');
    }
  } else if (input.dueDate == null || !Number.isFinite(input.dueDate)) {
    throw new Error('Choose a due date');
  }
  if (input.amount != null && !(input.amount >= 0)) {
    throw new Error('Amount must be 0 or more');
  }
  const hour = input.reminderHour ?? 9;
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw new Error('Choose a reminder hour between 0 and 23');
  }
}

/** Order must match the column lists in insertBill and updateBill. */
function billWriteValues(input: NewBill): Array<string | number | null> {
  const monthly = input.frequency === 'monthly';
  return [
    input.title.trim(),
    input.kind,
    input.frequency,
    input.amount ?? null,
    monthly ? Number(input.dueDay) : null,
    monthly ? null : Number(input.dueDate),
    monthly ? normalizeInterval(input.intervalMonths ?? 1) : 1,
    monthly ? normalizeStartMonth(input.startMonth) : null,
    Math.max(0, Math.round(input.reminderDaysBefore)),
    input.reminderHour ?? 9,
    input.note?.trim() || null,
    input.active === false ? 0 : 1,
  ];
}

export async function listBills(dbOverride?: DB): Promise<Bill[]> {
  const db = await dbOrDefault(dbOverride);
  const result = db.executeSync(
    `SELECT ${BILL_COLUMNS} FROM bills ORDER BY title COLLATE NOCASE ASC`,
  );
  return result.rows.map(row => mapBill(row as Record<string, unknown>));
}

export async function listBillPayments(
  dbOverride?: DB,
): Promise<BillPayment[]> {
  const db = await dbOrDefault(dbOverride);
  const result = db.executeSync(
    `SELECT ${PAYMENT_COLUMNS} FROM bill_payments
     ORDER BY year_month DESC, paid_at DESC`,
  );
  return result.rows.map(row => mapPayment(row as Record<string, unknown>));
}

export async function listBillSkips(dbOverride?: DB): Promise<BillSkip[]> {
  const db = await dbOrDefault(dbOverride);
  const result = db.executeSync(
    `SELECT id, bill_id, year_month, created_at FROM bill_skips
     ORDER BY year_month DESC`,
  );
  return result.rows.map(row => mapSkip(row as Record<string, unknown>));
}

export async function insertBill(input: NewBill): Promise<number> {
  validateBill(input);
  const db = await getDatabase();
  const result = db.executeSync(
    `INSERT INTO bills (
      title, kind, frequency, amount, due_day, due_date,
      interval_months, start_month, reminder_days_before, reminder_hour,
      note, active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [...billWriteValues(input), Date.now()],
  );
  return Number(result.insertId);
}

export async function updateBill(id: number, input: NewBill): Promise<void> {
  validateBill(input);
  const db = await getDatabase();
  db.executeSync(
    `UPDATE bills SET
      title = ?, kind = ?, frequency = ?, amount = ?, due_day = ?, due_date = ?,
      interval_months = ?, start_month = ?, reminder_days_before = ?,
      reminder_hour = ?, note = ?, active = ?
     WHERE id = ?`,
    [...billWriteValues(input), id],
  );
}

export async function setBillActive(id: number, active: boolean): Promise<void> {
  const db = await getDatabase();
  db.executeSync('UPDATE bills SET active = ? WHERE id = ?', [
    active ? 1 : 0,
    id,
  ]);
}

export async function deleteBill(id: number): Promise<void> {
  const db = await getDatabase();
  db.executeSync('DELETE FROM bill_payments WHERE bill_id = ?', [id]);
  db.executeSync('DELETE FROM bill_skips WHERE bill_id = ?', [id]);
  db.executeSync('DELETE FROM bills WHERE id = ?', [id]);
}

export async function upsertBillPayment(input: MarkBillPaidInput): Promise<void> {
  if (!(input.amount >= 0)) {
    throw new Error('Amount must be 0 or more');
  }
  const db = await getDatabase();
  if (input.transactionId != null) {
    const taken = db.executeSync(
      `SELECT 1 FROM bill_payments
       WHERE transaction_id = ? AND NOT (bill_id = ? AND year_month = ?)
       LIMIT 1`,
      [input.transactionId, input.billId, input.yearMonth],
    );
    if (taken.rows.length > 0) {
      throw new Error('That transaction is already linked to another bill');
    }
  }
  db.executeSync(
    `INSERT INTO bill_payments (
      bill_id, year_month, amount, paid_at, transaction_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(bill_id, year_month) DO UPDATE SET
      amount = excluded.amount,
      paid_at = excluded.paid_at,
      transaction_id = excluded.transaction_id`,
    [
      input.billId,
      input.yearMonth,
      input.amount,
      input.paidAt,
      input.transactionId ?? null,
      Date.now(),
    ],
  );
  db.executeSync(
    'DELETE FROM bill_skips WHERE bill_id = ? AND year_month = ?',
    [input.billId, input.yearMonth],
  );
}

export async function deleteBillPayment(
  billId: number,
  yearMonth: string,
): Promise<void> {
  const db = await getDatabase();
  db.executeSync(
    'DELETE FROM bill_payments WHERE bill_id = ? AND year_month = ?',
    [billId, yearMonth],
  );
}

export async function insertBillSkip(
  billId: number,
  yearMonth: string,
): Promise<void> {
  const db = await getDatabase();
  db.executeSync(
    `INSERT OR IGNORE INTO bill_skips (bill_id, year_month, created_at)
     VALUES (?, ?, ?)`,
    [billId, yearMonth, Date.now()],
  );
}

export async function deleteBillSkip(
  billId: number,
  yearMonth: string,
): Promise<void> {
  const db = await getDatabase();
  db.executeSync(
    'DELETE FROM bill_skips WHERE bill_id = ? AND year_month = ?',
    [billId, yearMonth],
  );
}

/** Unlink payments whose transaction no longer exists (deleted or rescanned away). */
export async function clearOrphanTransactionLinks(
  dbOverride?: DB,
): Promise<void> {
  const db = await dbOrDefault(dbOverride);
  db.executeSync(
    `UPDATE bill_payments SET transaction_id = NULL
     WHERE transaction_id IS NOT NULL
       AND transaction_id NOT IN (SELECT id FROM transactions)`,
  );
}

export async function replaceBillsAndPayments(
  bills: Bill[],
  payments: BillPayment[],
  skips: BillSkip[],
  dbOverride?: DB,
): Promise<void> {
  const db = await dbOrDefault(dbOverride);
  db.executeSync('DELETE FROM bill_skips');
  db.executeSync('DELETE FROM bill_payments');
  db.executeSync('DELETE FROM bills');
  for (const bill of bills) {
    db.executeSync(
      `INSERT INTO bills (
        id, title, kind, frequency, amount, due_day, due_date,
        interval_months, start_month, reminder_days_before, reminder_hour,
        note, active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        bill.id,
        bill.title,
        BILL_KINDS.has(bill.kind) ? bill.kind : 'custom',
        bill.frequency === 'once' ? 'once' : 'monthly',
        bill.amount ?? null,
        bill.dueDay ?? null,
        bill.dueDate ?? null,
        normalizeInterval(bill.intervalMonths ?? 1),
        normalizeStartMonth(bill.startMonth),
        bill.reminderDaysBefore ?? 2,
        bill.reminderHour ?? 9,
        bill.note ?? null,
        bill.active === false ? 0 : 1,
        bill.createdAt ?? Date.now(),
      ],
    );
  }
  for (const payment of payments) {
    db.executeSync(
      `INSERT INTO bill_payments (
        id, bill_id, year_month, amount, paid_at, transaction_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        payment.id,
        payment.billId,
        payment.yearMonth,
        payment.amount,
        payment.paidAt,
        payment.transactionId ?? null,
        payment.createdAt ?? Date.now(),
      ],
    );
  }
  for (const skip of skips) {
    db.executeSync(
      `INSERT OR IGNORE INTO bill_skips (id, bill_id, year_month, created_at)
       VALUES (?, ?, ?, ?)`,
      [skip.id, skip.billId, skip.yearMonth, skip.createdAt ?? Date.now()],
    );
  }
}
