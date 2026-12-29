import {
  Bill,
  BillPayment,
  BillSkip,
  ExpenseTransaction,
  ExpenseSummary,
  LendingWithRepayments,
  MarkBillPaidInput,
  NewBill,
  NewLending,
  NewRepayment,
  NewTransaction,
  SpendStatus,
  PAYMENT_METHOD_LABEL,
} from '../model/types';
import {
  clearMonthSnapshotCache,
  createMonthSnapshot,
  getCachedMonthSnapshot,
  invalidateMonthSnapshots,
  mergeSnapshotIntoSummary,
  setCachedMonthSnapshot,
} from '../cache/monthSnapshotCache';
import {
  buildMonthSummary,
  currentYearMonth,
  setKnownCategoryLabels,
  shiftMonth,
  summarize,
} from '../../domain/expenseSummarizer';
import {
  extractMerchantFingerprint,
  fingerprintsMatch,
} from '../../domain/merchantFingerprint';
import { migrateMmkvToSqliteIfNeeded } from '../storage/mmkvToSqliteMigration';
import { initializeDatabase } from '../storage/sqliteDatabase';
import {
  createCategory,
  deleteCategory,
  listCategories,
  renameCategory,
  StoredCategory,
} from '../storage/categoryDao';
import {
  deleteCategoryRuleByFingerprint,
  listCategoryRules,
  upsertCategoryRule,
} from '../storage/categoryRuleDao';
import {
  deleteCategoryBudget,
  listCategoryBudgets,
  upsertCategoryBudget,
} from '../storage/categoryBudgetDao';
import {
  addIgnoreRule,
  deleteIgnoreRule,
  listIgnoreRules,
} from '../storage/ignoreRuleDao';
import {
  deleteLending,
  deleteLendingByTransactionId,
  deleteRepayment,
  getLendingById,
  getLendingByTransactionId,
  insertLending,
  insertRepayment,
  listLendings,
  listLendingsWithRepayments,
  listPersonNames,
  listRepayments,
  replaceLendingsAndRepayments,
} from '../storage/lendingDao';
import {
  clearOrphanTransactionLinks,
  deleteBill,
  deleteBillPayment,
  deleteBillSkip,
  insertBill,
  insertBillSkip,
  listBillPayments,
  listBillSkips,
  listBills,
  replaceBillsAndPayments,
  setBillActive,
  updateBill,
  upsertBillPayment,
} from '../storage/billDao';
import {
  getSmsLastScanMillis,
  setSmsLastScanMillis,
} from '../storage/smsWatermarkStore';
import {
  applyCategoryToMatchingSms,
  clearAllTransactions,
  deleteFailedOrDeclinedSms,
  deleteManualById,
  getAllTransactions,
  getGlobalTotals,
  getLowConfidenceTransactions,
  getMonthSpendTotal,
  getTransactionById,
  getTransactionsByIds as getTransactionsByIdsFromDb,
  getTransactionsForMonth,
  getTransactionsInRange,
  importTransactionsReplace,
  insertTransaction,
  markMatchingIgnoredByRules,
  updateTransactionAmountAndTitle,
  updateTransactionSpendStatus,
  updateTransactionTitle,
  updateTransactionUserNote,
  upsertTransactions,
} from '../storage/transactionDao';
import { isGeneratedBillReminderSms } from '../parser/smsExpenseParser';
import {
  buildBackupPayload,
  parseBackupPayload,
  transactionsToCsv,
} from '../backup/ledgerBackup';
import {
  isSmsReadingSupported,
  parseDemoInbox,
  readExpensesFromInbox,
} from '../sms/smsInbox';
import { getDatabase } from '../storage/sqliteDatabase';

const SMS_SCAN_OVERLAP_MILLIS = 60_000;

export type ExpenseSnapshot = {
  summary: ExpenseSummary;
  isDemo: boolean;
  /** Present only for in-memory demo mode (not persisted). */
  demoTransactions?: ExpenseTransaction[];
};

let demoTransactions: ExpenseTransaction[] | null = null;

function emptySummary(selectedMonth: string): ExpenseSummary {
  return {
    currentMonthTotal: 0,
    currentYearTotal: 0,
    overallTotal: 0,
    monthlySpends: [],
    selectedMonth,
    selectedMonthTotal: 0,
    selectedMonthMethodSpends: [],
    selectedMonthTransactions: [],
    selectedMonthIncome: 0,
    selectedMonthExpense: 0,
    selectedMonthDays: [],
  };
}

async function loadMonthDetail(yearMonth: string) {
  const cached = getCachedMonthSnapshot(yearMonth);
  if (cached) return cached.detail;

  const transactions = await getTransactionsForMonth(yearMonth);
  const detail = buildMonthSummary(transactions, yearMonth);
  setCachedMonthSnapshot(createMonthSnapshot(yearMonth, detail));
  return detail;
}

async function buildPersistedSnapshot(
  selectedMonth: string,
): Promise<ExpenseSnapshot> {
  const [detail, globals] = await Promise.all([
    loadMonthDetail(selectedMonth),
    getGlobalTotals(currentYearMonth()),
  ]);
  return {
    summary: mergeSnapshotIntoSummary(
      detail,
      globals.monthlySpends,
      currentYearMonth(),
    ),
    isDemo: false,
  };
}

function buildDemoSnapshot(selectedMonth: string): ExpenseSnapshot {
  const all = demoTransactions ?? [];
  return {
    summary: summarize(all, selectedMonth),
    isDemo: true,
    demoTransactions: all,
  };
}

async function refreshKnownCategoryLabels(): Promise<StoredCategory[]> {
  const categories = await listCategories();
  setKnownCategoryLabels(categories.map(cat => cat.label));
  return categories;
}

export async function bootstrapExpenseStore(
  selectedMonth: string = currentYearMonth(),
): Promise<ExpenseSnapshot> {
  await initializeDatabase();
  await migrateMmkvToSqliteIfNeeded();
  await refreshKnownCategoryLabels();
  demoTransactions = null;
  clearMonthSnapshotCache();
  return buildPersistedSnapshot(selectedMonth);
}

export async function getExpenseSnapshot(
  selectedMonth: string,
): Promise<ExpenseSnapshot> {
  if (demoTransactions) {
    return buildDemoSnapshot(selectedMonth);
  }
  return buildPersistedSnapshot(selectedMonth);
}

/** Prefetch adjacent months into the LRU without blocking UI. */
export function prefetchAdjacentMonths(selectedMonth: string): void {
  if (demoTransactions) return;
  const neighbors = [shiftMonth(selectedMonth, -1), shiftMonth(selectedMonth, 1)];
  const now = currentYearMonth();
  for (const yearMonth of neighbors) {
    if (yearMonth > now) continue;
    if (getCachedMonthSnapshot(yearMonth)) continue;
    void getTransactionsForMonth(yearMonth)
      .then(transactions => {
        const detail = buildMonthSummary(transactions, yearMonth);
        setCachedMonthSnapshot(createMonthSnapshot(yearMonth, detail));
      })
      .catch(() => undefined);
  }
}

export async function refreshFromSms(options?: {
  useDemoIfUnavailable?: boolean;
  fullRescan?: boolean;
  selectedMonth?: string;
}): Promise<ExpenseSnapshot> {
  const selectedMonth = options?.selectedMonth ?? currentYearMonth();

  if (isSmsReadingSupported()) {
    try {
      const lastScanMillis = options?.fullRescan ? 0 : getSmsLastScanMillis();
      const minDateMillis =
        lastScanMillis > 0
          ? Math.max(0, lastScanMillis - SMS_SCAN_OVERLAP_MILLIS)
          : 0;
      const inbox = await readExpensesFromInbox({ minDateMillis });
      const purgedMonths = await deleteFailedOrDeclinedSms();
      let affectedMonths = purgedMonths;
      if (inbox.transactions.length > 0) {
        affectedMonths = [
          ...new Set([
            ...affectedMonths,
            ...(await upsertTransactions(inbox.transactions)),
          ]),
        ];
      }
      setSmsLastScanMillis(inbox.latestTimestampMillis);
      invalidateMonthSnapshots(affectedMonths);
      demoTransactions = null;
      return buildPersistedSnapshot(selectedMonth);
    } catch {
      if (options?.useDemoIfUnavailable) {
        demoTransactions = parseDemoInbox();
        clearMonthSnapshotCache();
        return buildDemoSnapshot(selectedMonth);
      }
      throw new Error('Could not read SMS inbox');
    }
  }

  if (options?.useDemoIfUnavailable) {
    demoTransactions = parseDemoInbox();
    clearMonthSnapshotCache();
    return buildDemoSnapshot(selectedMonth);
  }

  demoTransactions = null;
  return buildPersistedSnapshot(selectedMonth);
}

export async function addManualTransaction(
  input: NewTransaction,
  selectedMonth: string,
): Promise<ExpenseSnapshot> {
  if (demoTransactions) {
    const transaction: ExpenseTransaction = {
      id: Date.now() * 1000 + Math.floor(Math.random() * 1000),
      amount: input.amount,
      body: input.summary,
      timestampMillis: input.timestampMillis,
      method: input.method,
      type: input.type,
      source: 'MANUAL',
      title: input.title,
      summary: input.summary,
    };
    demoTransactions = [transaction, ...demoTransactions].sort(
      (a, b) => b.timestampMillis - a.timestampMillis,
    );
    return buildDemoSnapshot(selectedMonth);
  }

  const transaction: ExpenseTransaction = {
    id: Date.now() * 1000 + Math.floor(Math.random() * 1000),
    amount: input.amount,
    body: input.summary,
    timestampMillis: input.timestampMillis,
    method: input.method,
    type: input.type,
    source: 'MANUAL',
    title: input.title,
    summary: input.summary,
  };
  const affected = await insertTransaction(transaction);
  invalidateMonthSnapshots(affected);
  return buildPersistedSnapshot(selectedMonth);
}

export async function removeManualTransaction(
  id: number,
  selectedMonth: string,
): Promise<ExpenseSnapshot> {
  if (demoTransactions) {
    demoTransactions = demoTransactions.filter(
      t => !(t.id === id && t.source === 'MANUAL'),
    );
    return buildDemoSnapshot(selectedMonth);
  }

  await deleteLendingByTransactionId(id);
  const affected = await deleteManualById(id);
  invalidateMonthSnapshots(affected);
  return buildPersistedSnapshot(selectedMonth);
}

export async function getCurrentMonthSpendTotal(): Promise<number> {
  if (demoTransactions) {
    return summarize(demoTransactions, currentYearMonth()).selectedMonthTotal;
  }
  return getMonthSpendTotal(currentYearMonth());
}

export async function getCurrentWeekSpendTotal(): Promise<number> {
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - start.getDay());
  const startMillis = start.getTime();
  const endMillis = now.getTime() + 1;

  if (demoTransactions) {
    const detail = buildMonthSummary(
      demoTransactions.filter(
        t =>
          t.timestampMillis >= startMillis && t.timestampMillis < endMillis,
      ),
      currentYearMonth(),
    );
    return detail.selectedMonthDays.reduce((sum, day) => sum + day.expense, 0);
  }

  const transactions = await getTransactionsInRange(startMillis, endMillis);
  const byMonth = new Map<string, ExpenseTransaction[]>();
  for (const txn of transactions) {
    const key = formatYearMonth(txn.timestampMillis);
    const list = byMonth.get(key) ?? [];
    list.push(txn);
    byMonth.set(key, list);
  }

  let total = 0;
  for (const [yearMonth, monthTxns] of byMonth) {
    const detail = buildMonthSummary(monthTxns, yearMonth);
    total += detail.selectedMonthDays
      .filter(
        day => new Date(`${day.date}T00:00:00`).getTime() >= startMillis,
      )
      .reduce((sum, day) => sum + day.expense, 0);
  }
  return total;
}

export async function getTodaySpendTotal(): Promise<number> {
  return getLocalDaySpendTotal(new Date());
}

export async function getPreviousDaySpendTotal(): Promise<number> {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return getLocalDaySpendTotal(yesterday);
}

async function getLocalDaySpendTotal(day: Date): Promise<number> {
  const start = new Date(day);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const startMillis = start.getTime();
  const endMillis = end.getTime();
  const dayKey = formatLocalDateKey(start);
  const yearMonth = formatYearMonth(startMillis);

  if (demoTransactions) {
    const detail = buildMonthSummary(
      demoTransactions.filter(
        t =>
          t.timestampMillis >= startMillis && t.timestampMillis < endMillis,
      ),
      yearMonth,
    );
    return (
      detail.selectedMonthDays.find(item => item.date === dayKey)?.expense ?? 0
    );
  }

  const transactions = await getTransactionsInRange(startMillis, endMillis);
  const detail = buildMonthSummary(transactions, yearMonth);
  return (
    detail.selectedMonthDays.find(item => item.date === dayKey)?.expense ?? 0
  );
}

function formatLocalDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function formatYearMonth(timestampMillis: number): string {
  const date = new Date(timestampMillis);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}`;
}

export function getCachedSnapshotSync(
  selectedMonth: string,
): ExpenseSummary | null {
  if (demoTransactions) {
    return summarize(demoTransactions, selectedMonth);
  }
  const cached = getCachedMonthSnapshot(selectedMonth);
  if (!cached) return null;
  // Global totals may be slightly stale until async refresh; month detail is fresh.
  return {
    ...emptySummary(selectedMonth),
    ...cached.detail,
  };
}

export async function getCategories(): Promise<StoredCategory[]> {
  return refreshKnownCategoryLabels();
}

export async function addCategory(input: {
  label: string;
  color: string;
}): Promise<StoredCategory[]> {
  await createCategory(input);
  return refreshKnownCategoryLabels();
}

export async function editCategory(
  id: string,
  label: string,
): Promise<StoredCategory[]> {
  await renameCategory(id, label);
  clearMonthSnapshotCache();
  return refreshKnownCategoryLabels();
}

export async function removeCategory(id: string): Promise<StoredCategory[]> {
  await deleteCategory(id);
  return refreshKnownCategoryLabels();
}

export async function setTransactionCategory(
  transactionId: number,
  categoryLabel: string | null,
  selectedMonth: string,
): Promise<ExpenseSnapshot> {
  if (demoTransactions) {
    const source = demoTransactions.find(txn => txn.id === transactionId);
    const fingerprint = source
      ? extractMerchantFingerprint(source.body)
      : null;
    demoTransactions = demoTransactions.map(txn => {
      if (txn.id === transactionId) {
        if (categoryLabel) return { ...txn, title: categoryLabel };
        return { ...txn, title: PAYMENT_METHOD_LABEL[txn.method] };
      }
      if (txn.source === 'SMS' && fingerprint) {
        if (isGeneratedBillReminderSms(txn.body.toLowerCase())) return txn;
        const other = extractMerchantFingerprint(txn.body);
        if (!other || !fingerprintsMatch(other, fingerprint)) return txn;
        if (categoryLabel) return { ...txn, title: categoryLabel };
        return { ...txn, title: PAYMENT_METHOD_LABEL[txn.method] };
      }
      return txn;
    });
    return buildDemoSnapshot(selectedMonth);
  }

  const existing = await getTransactionById(transactionId);
  if (!existing) {
    return buildPersistedSnapshot(selectedMonth);
  }

  const nextTitle =
    categoryLabel?.trim() || PAYMENT_METHOD_LABEL[existing.method];

  let affected: string[] = [];
  if (existing.source === 'SMS') {
    const fingerprint = extractMerchantFingerprint(existing.body);
    if (fingerprint) {
      if (categoryLabel?.trim()) {
        await upsertCategoryRule({
          fingerprint,
          categoryLabel: categoryLabel.trim(),
          sourceTransactionId: transactionId,
        });
      } else {
        await deleteCategoryRuleByFingerprint(fingerprint);
      }
      affected = await applyCategoryToMatchingSms({
        fingerprint,
        categoryLabel: categoryLabel?.trim() || null,
        titleForMethod: method => PAYMENT_METHOD_LABEL[method],
        sourceTransactionId: transactionId,
      });
    } else {
      affected = await updateTransactionTitle(transactionId, nextTitle);
    }
  } else {
    affected = await updateTransactionTitle(transactionId, nextTitle);
  }

  if (!affected.includes(selectedMonth)) {
    affected = [...affected, selectedMonth];
  }

  invalidateMonthSnapshots(affected);
  clearMonthSnapshotCache();
  return buildPersistedSnapshot(selectedMonth);
}

export async function setTransactionUserNote(
  transactionId: number,
  userNote: string | null,
  selectedMonth: string,
): Promise<ExpenseSnapshot> {
  if (demoTransactions) {
    demoTransactions = demoTransactions.map(txn =>
      txn.id === transactionId ? { ...txn, userNote } : txn,
    );
    return buildDemoSnapshot(selectedMonth);
  }
  const affected = await updateTransactionUserNote(transactionId, userNote);
  invalidateMonthSnapshots(affected);
  return buildPersistedSnapshot(selectedMonth);
}

export async function setTransactionSpendStatus(
  transactionId: number,
  spendStatus: SpendStatus,
  selectedMonth: string,
): Promise<ExpenseSnapshot> {
  if (demoTransactions) {
    demoTransactions = demoTransactions.map(txn =>
      txn.id === transactionId ? { ...txn, spendStatus } : txn,
    );
    return buildDemoSnapshot(selectedMonth);
  }
  const affected = await updateTransactionSpendStatus(
    transactionId,
    spendStatus,
  );
  invalidateMonthSnapshots(affected);
  clearMonthSnapshotCache();
  return buildPersistedSnapshot(selectedMonth);
}

export async function fixLowConfidenceTransaction(
  input: {
    transactionId: number;
    amount: number;
    title: string;
    categoryLabel?: string | null;
  },
  selectedMonth: string,
): Promise<ExpenseSnapshot> {
  if (demoTransactions) {
    demoTransactions = demoTransactions.map(txn =>
      txn.id === input.transactionId
        ? {
            ...txn,
            amount: input.amount,
            title: input.title,
            parseConfidence: 1,
          }
        : txn,
    );
    if (input.categoryLabel !== undefined) {
      return setTransactionCategory(
        input.transactionId,
        input.categoryLabel,
        selectedMonth,
      );
    }
    return buildDemoSnapshot(selectedMonth);
  }

  const affected = await updateTransactionAmountAndTitle({
    id: input.transactionId,
    amount: input.amount,
    title: input.title,
  });
  invalidateMonthSnapshots(affected);
  if (input.categoryLabel !== undefined) {
    return setTransactionCategory(
      input.transactionId,
      input.categoryLabel,
      selectedMonth,
    );
  }
  clearMonthSnapshotCache();
  return buildPersistedSnapshot(selectedMonth);
}

export async function getCategoryBudgets() {
  return listCategoryBudgets();
}

export async function setCategoryBudget(label: string, amount: number) {
  return upsertCategoryBudget(label, amount);
}

export async function clearCategoryBudget(label: string) {
  return deleteCategoryBudget(label);
}

export async function getIgnoreRules() {
  return listIgnoreRules();
}

export async function createIgnoreRule(
  kind: 'sender' | 'pattern' | 'fingerprint',
  value: string,
) {
  const rules = await addIgnoreRule(kind, value);
  const affected = await markMatchingIgnoredByRules();
  invalidateMonthSnapshots(affected);
  clearMonthSnapshotCache();
  return rules;
}

export async function removeIgnoreRule(id: number) {
  return deleteIgnoreRule(id);
}

export async function listLowConfidenceSms() {
  if (demoTransactions) {
    return demoTransactions.filter(
      txn =>
        txn.source === 'SMS' &&
        txn.parseConfidence != null &&
        txn.parseConfidence < 0.6,
    );
  }
  return getLowConfidenceTransactions(0.6);
}

export async function exportMonthCsv(yearMonth: string): Promise<string> {
  if (demoTransactions) {
    const monthTxns = demoTransactions.filter(txn => {
      const d = new Date(txn.timestampMillis);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      return key === yearMonth;
    });
    return transactionsToCsv(monthTxns);
  }
  const txns = await getTransactionsForMonth(yearMonth);
  return transactionsToCsv(txns);
}

export async function getLendings(): Promise<LendingWithRepayments[]> {
  return listLendingsWithRepayments();
}

export async function getLendingPersonNames(): Promise<string[]> {
  return listPersonNames();
}

export async function addCustomLending(
  input: NewLending,
): Promise<LendingWithRepayments[]> {
  await insertLending({
    ...input,
    transactionId: null,
  });
  return listLendingsWithRepayments();
}

export async function markTransactionAsLent(
  txn: ExpenseTransaction,
  personName: string,
  note: string | null,
  selectedMonth: string,
): Promise<ExpenseSnapshot> {
  if (demoTransactions) {
    throw new Error('Mark as lent is unavailable in demo mode');
  }
  const existing = await getLendingByTransactionId(txn.id);
  if (existing) {
    throw new Error('This transaction is already marked as lent');
  }
  await insertLending({
    personName,
    amount: txn.amount,
    lentAt: txn.timestampMillis,
    note,
    transactionId: txn.id,
  });
  return setTransactionSpendStatus(txn.id, 'exclude', selectedMonth);
}

export async function removeLending(
  id: number,
  selectedMonth: string,
): Promise<ExpenseSnapshot | null> {
  const existing = await getLendingById(id);
  if (!existing) {
    return null;
  }
  const transactionId = existing.transactionId ?? null;
  await deleteLending(id);
  if (transactionId != null && !demoTransactions) {
    return setTransactionSpendStatus(transactionId, 'count', selectedMonth);
  }
  return null;
}

export async function addLendingRepayment(
  input: NewRepayment,
): Promise<LendingWithRepayments[]> {
  await insertRepayment(input);
  return listLendingsWithRepayments();
}

export async function removeLendingRepayment(
  id: number,
): Promise<LendingWithRepayments[]> {
  await deleteRepayment(id);
  return listLendingsWithRepayments();
}

export type BillsSnapshot = {
  bills: Bill[];
  payments: BillPayment[];
  skips: BillSkip[];
};

export async function getBills(): Promise<BillsSnapshot> {
  if (!demoTransactions) {
    await clearOrphanTransactionLinks();
  }
  const [bills, payments, skips] = await Promise.all([
    listBills(),
    listBillPayments(),
    listBillSkips(),
  ]);
  return { bills, payments, skips };
}

export async function addBill(
  input: NewBill,
): Promise<{ snapshot: BillsSnapshot; billId: number }> {
  const billId = await insertBill(input);
  return { snapshot: await getBills(), billId };
}

export async function skipBillMonth(
  billId: number,
  yearMonth: string,
): Promise<BillsSnapshot> {
  await insertBillSkip(billId, yearMonth);
  return getBills();
}

export async function unskipBillMonth(
  billId: number,
  yearMonth: string,
): Promise<BillsSnapshot> {
  await deleteBillSkip(billId, yearMonth);
  return getBills();
}

export async function getTransactionsByIds(
  ids: number[],
): Promise<ExpenseTransaction[]> {
  if (demoTransactions) {
    const wanted = new Set(ids);
    return demoTransactions.filter(txn => wanted.has(txn.id));
  }
  return getTransactionsByIdsFromDb(ids);
}

export async function editBill(
  id: number,
  input: NewBill,
): Promise<BillsSnapshot> {
  await updateBill(id, input);
  return getBills();
}

export async function setBillPaused(
  id: number,
  paused: boolean,
): Promise<BillsSnapshot> {
  await setBillActive(id, !paused);
  return getBills();
}

export async function removeBill(id: number): Promise<BillsSnapshot> {
  await deleteBill(id);
  return getBills();
}

export async function markBillPaid(
  input: MarkBillPaidInput,
): Promise<BillsSnapshot> {
  await upsertBillPayment(input);
  return getBills();
}

export async function unmarkBillPaid(
  billId: number,
  yearMonth: string,
): Promise<BillsSnapshot> {
  await deleteBillPayment(billId, yearMonth);
  return getBills();
}

export async function getTransactionsForMonthList(
  yearMonth: string,
): Promise<ExpenseTransaction[]> {
  if (demoTransactions) {
    return summarize(demoTransactions, yearMonth).selectedMonthTransactions;
  }
  return getTransactionsForMonth(yearMonth);
}

export async function exportFullBackupJson(): Promise<string> {
  const [
    transactions,
    categories,
    categoryRules,
    categoryBudgets,
    ignoreRules,
    lendings,
    lendingRepayments,
    bills,
    billPayments,
    billSkips,
  ] = await Promise.all([
    demoTransactions ? Promise.resolve(demoTransactions) : getAllTransactions(),
    listCategories(),
    listCategoryRules(),
    listCategoryBudgets(),
    listIgnoreRules(),
    listLendings(),
    listRepayments(),
    listBills(),
    listBillPayments(),
    listBillSkips(),
  ]);
  return JSON.stringify(
    buildBackupPayload({
      transactions,
      categories,
      categoryRules: categoryRules.map(rule => ({
        fingerprint: rule.fingerprint,
        categoryLabel: rule.categoryLabel,
        sourceTransactionId: rule.sourceTransactionId,
      })),
      categoryBudgets,
      ignoreRules,
      lendings,
      lendingRepayments,
      bills,
      billPayments,
      billSkips,
    }),
    null,
    2,
  );
}

export async function restoreFromBackupJson(
  raw: string,
  selectedMonth: string,
): Promise<ExpenseSnapshot> {
  const backup = parseBackupPayload(raw);
  demoTransactions = null;
  await initializeDatabase();
  const db = await getDatabase();
  await clearAllTransactions(db);
  db.executeSync('DELETE FROM category_rules');
  db.executeSync('DELETE FROM category_budgets');
  db.executeSync('DELETE FROM ignore_rules');
  // Keep builtin categories; re-add customs from backup.
  for (const cat of backup.categories) {
    if (cat.isBuiltin) continue;
    try {
      await createCategory({ label: cat.label, color: cat.color });
    } catch {
      // ignore duplicates
    }
  }
  for (const rule of backup.categoryRules) {
    await upsertCategoryRule({
      fingerprint: rule.fingerprint,
      categoryLabel: rule.categoryLabel,
      sourceTransactionId: rule.sourceTransactionId,
    });
  }
  for (const budget of backup.categoryBudgets) {
    await upsertCategoryBudget(budget.categoryLabel, budget.amount);
  }
  for (const rule of backup.ignoreRules) {
    await addIgnoreRule(rule.kind, rule.value);
  }
  await importTransactionsReplace(backup.transactions, db);
  await replaceLendingsAndRepayments(
    backup.lendings,
    backup.lendingRepayments,
    db,
  );
  await replaceBillsAndPayments(
    backup.bills,
    backup.billPayments,
    backup.billSkips,
    db,
  );
  clearMonthSnapshotCache();
  await refreshKnownCategoryLabels();
  return buildPersistedSnapshot(selectedMonth);
}

export async function loadInsightTransactions(days = 120) {
  const end = Date.now() + 1;
  const start = end - days * 24 * 60 * 60 * 1000;
  if (demoTransactions) {
    return demoTransactions.filter(
      txn => txn.timestampMillis >= start && txn.timestampMillis < end,
    );
  }
  return getTransactionsInRange(start, end);
}

export { isSmsReadingSupported, emptySummary };
export type { StoredCategory };
