import type { DB } from '@op-engineering/op-sqlite';
import { format, getYear, parseISO } from 'date-fns';
import {
  ExpenseTransaction,
  MonthlySpend,
  SpendStatus,
} from '../model/types';
import { buildCountedMonthTotals } from '../../domain/expenseSummarizer';
import {
  extractMerchantFingerprint,
  fingerprintsMatch,
  resolveCategoryLabel,
} from '../../domain/merchantFingerprint';
import { isGeneratedBillReminderSms } from '../parser/smsExpenseParser';
import { loadAllCategoryRules } from './categoryRuleDao';
import {
  listIgnoreRules,
  matchesIgnoreRules,
} from './ignoreRuleDao';
import { FAILED_SMS_FILTER, SUMMARY_RULES_VERSION } from './schema';
import {
  fromTransactionRow,
  toTransactionRow,
  TRANSACTION_INSERT_COLUMNS,
  transactionInsertValues,
  TransactionRow,
  yearMonthFromTimestamp,
} from './rowMappers';
import { getDatabase, getMeta, setMeta } from './sqliteDatabase';
import { PAYMENT_METHOD_LABEL } from '../model/types';

export type MonthSummaryRow = {
  year_month: string;
  total: number;
  transaction_count: number;
  income_total: number;
  rules_version: number;
};

function mapRows(rows: Array<Record<string, unknown>>): ExpenseTransaction[] {
  return rows.map(row =>
    fromTransactionRow(row as unknown as TransactionRow),
  );
}

async function withDb<T>(fn: (db: DB) => Promise<T> | T): Promise<T> {
  const db = await getDatabase();
  return fn(db);
}

function isPaymentMethodDefaultTitle(
  title: string | null | undefined,
  method: ExpenseTransaction['method'],
): boolean {
  if (!title?.trim()) return true;
  const trimmed = title.trim();
  if (trimmed === PAYMENT_METHOD_LABEL[method]) return true;
  if (
    trimmed === 'UPI' ||
    trimmed === 'Debit' ||
    trimmed === 'Credit' ||
    trimmed === 'Debit Card' ||
    trimmed === 'Credit Card' ||
    trimmed === 'Other' ||
    trimmed === 'Investment'
  ) {
    return true;
  }
  if (trimmed === 'Bills' || trimmed.startsWith('Bills - ')) return true;
  return false;
}

function applyLearnedCategory(
  txn: ExpenseTransaction,
  rules: Map<string, string>,
): ExpenseTransaction {
  if (txn.source !== 'SMS') return txn;
  if (isGeneratedBillReminderSms(txn.body.toLowerCase())) return txn;
  const fingerprint = extractMerchantFingerprint(txn.body);
  const label = resolveCategoryLabel(fingerprint, rules);
  if (!label) return txn;
  return { ...txn, title: label };
}

function mergePreservingUserFields(
  incoming: ExpenseTransaction,
  existing: ExpenseTransaction | undefined,
): ExpenseTransaction {
  if (!existing) {
    return {
      ...incoming,
      spendStatus: incoming.spendStatus ?? 'count',
      ignored: incoming.ignored ?? false,
    };
  }

  // Keep a previously assigned category when the SMS re-scan would reset to a method default.
  const title =
    !isPaymentMethodDefaultTitle(incoming.title, incoming.method)
      ? incoming.title
      : !isPaymentMethodDefaultTitle(existing.title, existing.method)
        ? existing.title
        : incoming.title;

  return {
    ...incoming,
    title,
    userNote: existing.userNote ?? incoming.userNote ?? null,
    spendStatus:
      existing.spendStatus && existing.spendStatus !== 'count'
        ? existing.spendStatus
        : (incoming.spendStatus ?? 'count'),
    ignored: existing.ignored === true ? true : (incoming.ignored ?? false),
  };
}

export async function upsertTransactions(
  incoming: ExpenseTransaction[],
): Promise<string[]> {
  if (incoming.length === 0) return [];
  return withDb(async db => {
    const rules = await loadAllCategoryRules(db);
    const ignoreRules = await listIgnoreRules(db);
    const affected = new Set<string>();

    const ids = incoming.map(txn => txn.id);
    const existingById = new Map<number, ExpenseTransaction>();
    if (ids.length > 0) {
      const placeholders = ids.map(() => '?').join(',');
      const existing = db.executeSync(
        `SELECT * FROM transactions WHERE id IN (${placeholders})`,
        ids,
      );
      for (const row of mapRows(
        existing.rows as Array<Record<string, unknown>>,
      )) {
        existingById.set(row.id, row);
      }
    }

    await db.transaction(async tx => {
      for (const raw of incoming) {
        let txn = applyLearnedCategory(raw, rules);
        if (matchesIgnoreRules(txn.body, ignoreRules)) {
          txn = { ...txn, ignored: true };
        }
        txn = mergePreservingUserFields(txn, existingById.get(txn.id));
        const row = toTransactionRow(txn);
        affected.add(row.year_month);
        await tx.execute(
          `INSERT OR REPLACE INTO transactions (
            ${TRANSACTION_INSERT_COLUMNS}
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          transactionInsertValues(row),
        );
      }
    });
    await rebuildMonthSummaries([...affected], db);
    return [...affected];
  });
}

export async function insertTransaction(
  transaction: ExpenseTransaction,
): Promise<string[]> {
  return upsertTransactions([transaction]);
}

export async function deleteManualById(id: number): Promise<string[]> {
  return withDb(async db => {
    const existing = db.executeSync(
      'SELECT year_month FROM transactions WHERE id = ? AND source = ? LIMIT 1',
      [id, 'MANUAL'],
    );
    const yearMonth = existing.rows[0]?.year_month;
    if (typeof yearMonth !== 'string') return [];

    db.executeSync(
      'DELETE FROM transactions WHERE id = ? AND source = ?',
      [id, 'MANUAL'],
    );
    await rebuildMonthSummaries([yearMonth], db);
    return [yearMonth];
  });
}

export async function deleteFailedOrDeclinedSms(): Promise<string[]> {
  return withDb(async db => {
    const affectedResult = db.executeSync(
      `SELECT DISTINCT year_month FROM transactions
       WHERE source = 'SMS' AND (
         LOWER(body) LIKE '%failed%' OR
         LOWER(body) LIKE '%declin%'
       )`,
    );
    const affected = affectedResult.rows
      .map(row => row.year_month)
      .filter((value): value is string => typeof value === 'string');

    if (affected.length === 0) return [];

    db.executeSync(
      `DELETE FROM transactions WHERE source = 'SMS' AND (
         LOWER(body) LIKE '%failed%' OR
         LOWER(body) LIKE '%declin%'
       )`,
    );
    await rebuildMonthSummaries(affected, db);
    return affected;
  });
}

export async function getTransactionsForMonth(
  yearMonth: string,
): Promise<ExpenseTransaction[]> {
  return withDb(db => {
    const result = db.executeSync(
      `SELECT * FROM transactions
       WHERE year_month = ?
         AND COALESCE(ignored, 0) = 0
       ORDER BY timestamp_millis DESC`,
      [yearMonth],
    );
    return mapRows(result.rows as Array<Record<string, unknown>>);
  });
}

export async function getTransactionsInRange(
  startMillis: number,
  endMillis: number,
): Promise<ExpenseTransaction[]> {
  return withDb(db => {
    const result = db.executeSync(
      `SELECT * FROM transactions
       WHERE timestamp_millis >= ? AND timestamp_millis < ?
         AND COALESCE(ignored, 0) = 0
         AND (${FAILED_SMS_FILTER.trim()})
       ORDER BY timestamp_millis DESC`,
      [startMillis, endMillis],
    );
    return mapRows(result.rows as Array<Record<string, unknown>>);
  });
}

export async function getAllTransactions(): Promise<ExpenseTransaction[]> {
  return withDb(db => {
    const result = db.executeSync(
      `SELECT * FROM transactions ORDER BY timestamp_millis DESC`,
    );
    return mapRows(result.rows as Array<Record<string, unknown>>);
  });
}

export async function getLowConfidenceTransactions(
  maxConfidence = 0.6,
): Promise<ExpenseTransaction[]> {
  return withDb(db => {
    const result = db.executeSync(
      `SELECT * FROM transactions
       WHERE source = 'SMS'
         AND COALESCE(ignored, 0) = 0
         AND parse_confidence IS NOT NULL
         AND parse_confidence < ?
       ORDER BY timestamp_millis DESC
       LIMIT 100`,
      [maxConfidence],
    );
    return mapRows(result.rows as Array<Record<string, unknown>>);
  });
}

export async function countTransactions(): Promise<number> {
  return withDb(db => {
    const result = db.executeSync(
      'SELECT COUNT(*) AS count FROM transactions',
    );
    const count = result.rows[0]?.count;
    return typeof count === 'number' ? count : 0;
  });
}

export async function getAllMonthSummaries(): Promise<MonthlySpend[]> {
  return withDb(async db => {
    await ensureSummaryRulesVersion(db);
    const result = db.executeSync(
      `SELECT year_month, total, transaction_count
       FROM month_summaries
       WHERE transaction_count > 0
       ORDER BY year_month DESC`,
    );
    return result.rows.map(row => ({
      yearMonth: String(row.year_month),
      total: Number(row.total),
      transactionCount: Number(row.transaction_count),
    }));
  });
}

export async function getMonthSpendTotal(yearMonth: string): Promise<number> {
  const summaries = await getAllMonthSummaries();
  return summaries.find(item => item.yearMonth === yearMonth)?.total ?? 0;
}

export type GlobalTotals = {
  currentMonthTotal: number;
  currentYearTotal: number;
  overallTotal: number;
  monthlySpends: MonthlySpend[];
};

export async function getGlobalTotals(
  nowMonth: string = format(new Date(), 'yyyy-MM'),
): Promise<GlobalTotals> {
  const monthlySpends = await getAllMonthSummaries();
  const currentYear = getYear(parseISO(`${nowMonth}-01`));
  return {
    currentMonthTotal:
      monthlySpends.find(item => item.yearMonth === nowMonth)?.total ?? 0,
    currentYearTotal: monthlySpends
      .filter(
        item => getYear(parseISO(`${item.yearMonth}-01`)) === currentYear,
      )
      .reduce((acc, item) => acc + item.total, 0),
    overallTotal: monthlySpends.reduce((acc, item) => acc + item.total, 0),
    monthlySpends,
  };
}

export async function rebuildMonthSummaries(
  yearMonths: string[],
  dbOverride?: DB,
): Promise<void> {
  const db = dbOverride ?? (await getDatabase());
  const unique = [...new Set(yearMonths.filter(Boolean))];
  for (const yearMonth of unique) {
    const result = db.executeSync(
      `SELECT * FROM transactions WHERE year_month = ?`,
      [yearMonth],
    );
    const transactions = mapRows(
      result.rows as Array<Record<string, unknown>>,
    );
    const totals = buildCountedMonthTotals(transactions);
    if (totals.transactionCount === 0 && totals.incomeTotal === 0) {
      db.executeSync('DELETE FROM month_summaries WHERE year_month = ?', [
        yearMonth,
      ]);
      continue;
    }
    db.executeSync(
      `INSERT OR REPLACE INTO month_summaries (
        year_month, total, transaction_count, income_total, rules_version
      ) VALUES (?, ?, ?, ?, ?)`,
      [
        yearMonth,
        totals.total,
        totals.transactionCount,
        totals.incomeTotal,
        SUMMARY_RULES_VERSION,
      ],
    );
  }
}

export async function rebuildAllMonthSummaries(
  dbOverride?: DB,
): Promise<void> {
  const db = dbOverride ?? (await getDatabase());
  const months = db.executeSync(
    'SELECT DISTINCT year_month FROM transactions ORDER BY year_month',
  );
  const yearMonths = months.rows
    .map(row => row.year_month)
    .filter((value): value is string => typeof value === 'string');
  db.executeSync('DELETE FROM month_summaries');
  await rebuildMonthSummaries(yearMonths, db);
  setMeta(db, 'summary_rules_version', String(SUMMARY_RULES_VERSION));
}

async function ensureSummaryRulesVersion(db: DB): Promise<void> {
  const version = getMeta(db, 'summary_rules_version');
  if (version === String(SUMMARY_RULES_VERSION)) return;
  await rebuildAllMonthSummaries(db);
}

export async function updateTransactionTitle(
  id: number,
  title: string,
): Promise<string[]> {
  return withDb(async db => {
    const existing = db.executeSync(
      'SELECT year_month FROM transactions WHERE id = ? LIMIT 1',
      [id],
    );
    const yearMonth = existing.rows[0]?.year_month;
    if (typeof yearMonth !== 'string') return [];
    db.executeSync('UPDATE transactions SET title = ? WHERE id = ?', [
      title,
      id,
    ]);
    await rebuildMonthSummaries([yearMonth], db);
    return [yearMonth];
  });
}

export async function updateTransactionUserNote(
  id: number,
  userNote: string | null,
): Promise<string[]> {
  return withDb(async db => {
    const existing = db.executeSync(
      'SELECT year_month FROM transactions WHERE id = ? LIMIT 1',
      [id],
    );
    const yearMonth = existing.rows[0]?.year_month;
    if (typeof yearMonth !== 'string') return [];
    db.executeSync('UPDATE transactions SET user_note = ? WHERE id = ?', [
      userNote?.trim() || null,
      id,
    ]);
    return [yearMonth];
  });
}

export async function updateTransactionSpendStatus(
  id: number,
  spendStatus: SpendStatus,
): Promise<string[]> {
  return withDb(async db => {
    const existing = db.executeSync(
      'SELECT year_month FROM transactions WHERE id = ? LIMIT 1',
      [id],
    );
    const yearMonth = existing.rows[0]?.year_month;
    if (typeof yearMonth !== 'string') return [];
    db.executeSync(
      'UPDATE transactions SET spend_status = ? WHERE id = ?',
      [spendStatus, id],
    );
    await rebuildMonthSummaries([yearMonth], db);
    return [yearMonth];
  });
}

export async function updateTransactionAmountAndTitle(input: {
  id: number;
  amount: number;
  title: string;
}): Promise<string[]> {
  return withDb(async db => {
    const existing = db.executeSync(
      'SELECT year_month FROM transactions WHERE id = ? LIMIT 1',
      [input.id],
    );
    const yearMonth = existing.rows[0]?.year_month;
    if (typeof yearMonth !== 'string') return [];
    db.executeSync(
      `UPDATE transactions
       SET amount = ?, title = ?, parse_confidence = 1
       WHERE id = ?`,
      [input.amount, input.title, input.id],
    );
    await rebuildMonthSummaries([yearMonth], db);
    return [yearMonth];
  });
}

export async function markMatchingIgnoredByRules(): Promise<string[]> {
  return withDb(async db => {
    const rules = await listIgnoreRules(db);
    if (rules.length === 0) return [];
    const result = db.executeSync(
      `SELECT * FROM transactions WHERE COALESCE(ignored, 0) = 0`,
    );
    const rows = mapRows(result.rows as Array<Record<string, unknown>>);
    const affected = new Set<string>();
    for (const txn of rows) {
      if (!matchesIgnoreRules(txn.body, rules)) continue;
      db.executeSync('UPDATE transactions SET ignored = 1 WHERE id = ?', [
        txn.id,
      ]);
      affected.add(yearMonthFromTimestamp(txn.timestampMillis));
    }
    if (affected.size > 0) {
      await rebuildMonthSummaries([...affected], db);
    }
    return [...affected];
  });
}

/**
 * Apply a category title to every SMS with the same merchant fingerprint.
 * Skips generated bill-reminder SMS. When titleResolver is provided (clear),
 * each row gets its own method-default title.
 */
export async function applyCategoryToMatchingSms(input: {
  fingerprint: string;
  categoryLabel: string | null;
  titleForMethod: (method: ExpenseTransaction['method']) => string;
  /** Always force-update this transaction even if fingerprint extraction fails. */
  sourceTransactionId?: number;
}): Promise<string[]> {
  return withDb(async db => {
    const result = db.executeSync(
      `SELECT * FROM transactions WHERE source = 'SMS'`,
    );
    const rows = mapRows(result.rows as Array<Record<string, unknown>>);
    const affected = new Set<string>();

    for (const txn of rows) {
      if (isGeneratedBillReminderSms(txn.body.toLowerCase())) {
        // Still allow explicit source update below for non-generated; skip generated.
        if (txn.id !== input.sourceTransactionId) continue;
      }
      const fingerprint = extractMerchantFingerprint(txn.body);
      const isSource = txn.id === input.sourceTransactionId;
      const matches =
        isSource ||
        (fingerprint != null &&
          fingerprintsMatch(fingerprint, input.fingerprint));
      if (!matches) continue;

      const nextTitle =
        input.categoryLabel?.trim() || input.titleForMethod(txn.method);
      if (txn.title === nextTitle) {
        // Still mark month affected so UI refreshes for source.
        if (isSource) {
          affected.add(yearMonthFromTimestamp(txn.timestampMillis));
        }
        continue;
      }

      db.executeSync('UPDATE transactions SET title = ? WHERE id = ?', [
        nextTitle,
        txn.id,
      ]);
      affected.add(yearMonthFromTimestamp(txn.timestampMillis));
    }

    // If source is MANUAL or fingerprint-less SMS that wasn't in the SMS scan above.
    if (input.sourceTransactionId != null) {
      const source = await getTransactionById(input.sourceTransactionId);
      if (source) {
        const nextTitle =
          input.categoryLabel?.trim() || input.titleForMethod(source.method);
        if (source.title !== nextTitle) {
          db.executeSync('UPDATE transactions SET title = ? WHERE id = ?', [
            nextTitle,
            source.id,
          ]);
        }
        affected.add(yearMonthFromTimestamp(source.timestampMillis));
      }
    }

    if (affected.size > 0) {
      await rebuildMonthSummaries([...affected], db);
    }
    return [...affected];
  });
}

export async function getTransactionById(
  id: number,
): Promise<ExpenseTransaction | null> {
  return withDb(db => {
    const result = db.executeSync(
      'SELECT * FROM transactions WHERE id = ? LIMIT 1',
      [id],
    );
    const row = result.rows[0];
    if (!row) return null;
    return fromTransactionRow(row as unknown as TransactionRow);
  });
}

export async function getTransactionsByIds(
  ids: number[],
): Promise<ExpenseTransaction[]> {
  const unique = [...new Set(ids)].filter(id => Number.isFinite(id));
  if (unique.length === 0) return [];
  return withDb(db => {
    const placeholders = unique.map(() => '?').join(', ');
    const result = db.executeSync(
      `SELECT * FROM transactions WHERE id IN (${placeholders})`,
      unique,
    );
    return result.rows.map(row =>
      fromTransactionRow(row as unknown as TransactionRow),
    );
  });
}

export function yearMonthsForTransactions(
  transactions: ExpenseTransaction[],
): string[] {
  return [
    ...new Set(
      transactions.map(txn => yearMonthFromTimestamp(txn.timestampMillis)),
    ),
  ];
}

export async function clearAllTransactions(dbOverride?: DB): Promise<void> {
  const db = dbOverride ?? (await getDatabase());
  db.executeSync('DELETE FROM transactions');
  db.executeSync('DELETE FROM month_summaries');
}

export async function importTransactionsReplace(
  transactions: ExpenseTransaction[],
  dbOverride?: DB,
): Promise<void> {
  const db = dbOverride ?? (await getDatabase());
  await db.transaction(async tx => {
    for (const txn of transactions) {
      const row = toTransactionRow(txn);
      await tx.execute(
        `INSERT OR REPLACE INTO transactions (
          ${TRANSACTION_INSERT_COLUMNS}
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        transactionInsertValues(row),
      );
    }
  });
  await rebuildAllMonthSummaries(db);
}
