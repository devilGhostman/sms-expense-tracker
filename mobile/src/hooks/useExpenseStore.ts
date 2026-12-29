import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, PermissionsAndroid, Platform } from 'react-native';
import {
  CategoryBudget,
  ExpenseSummary,
  ExpenseTransaction,
  IgnoreRule,
  LendingWithRepayments,
  NewLending,
  NewRepayment,
  NewTransaction,
  PaymentMethod,
  SpendStatus,
} from '../data/model/types';
import {
  StoredCategory,
  addCategory,
  addCustomLending,
  addLendingRepayment,
  addManualTransaction,
  bootstrapExpenseStore,
  clearCategoryBudget,
  createIgnoreRule,
  editCategory,
  emptySummary,
  exportFullBackupJson,
  exportMonthCsv,
  fixLowConfidenceTransaction,
  getCachedSnapshotSync,
  getCategories,
  getCategoryBudgets,
  getExpenseSnapshot,
  getIgnoreRules,
  getLendings,
  isSmsReadingSupported,
  listLowConfidenceSms,
  loadInsightTransactions,
  markTransactionAsLent,
  prefetchAdjacentMonths,
  refreshFromSms,
  removeCategory,
  removeIgnoreRule,
  removeLending,
  removeLendingRepayment,
  removeManualTransaction,
  restoreFromBackupJson,
  setCategoryBudget,
  setTransactionCategory,
  setTransactionSpendStatus,
  setTransactionUserNote,
} from '../data/repository/expenseRepository';
import {
  canGoNextMonth,
  currentYearMonth,
  shiftMonth,
} from '../domain/expenseSummarizer';
import { detectRecurring } from '../domain/recurringDetector';
import {
  detectUnusualSpend,
  monthOverMonthChange,
  topMerchants,
} from '../domain/spendInsights';
import { displayTitle } from '../data/model/types';
import { shareTextFile, downloadTextFile } from '../utils/shareTextFile';
import { pickBackupJsonContents } from '../utils/pickBackupFile';

export type TransactionFilters = {
  query: string;
  method: PaymentMethod | null;
  category: string | null;
  spendStatus: SpendStatus | null;
  accountTag: string | null;
};

export type ExpenseUiState = {
  hasSmsPermission: boolean;
  smsSupported: boolean;
  isBootstrapping: boolean;
  isRefreshing: boolean;
  isMutating: boolean;
  isDemo: boolean;
  isLoading: boolean;
  errorMessage: string | null;
  transactions: ExpenseTransaction[];
  filteredTransactions: ExpenseTransaction[];
  filters: TransactionFilters;
  selectedMonth: string;
  summary: ExpenseSummary;
  dataRevision: number;
  categories: StoredCategory[];
  categoryBudgets: CategoryBudget[];
  ignoreRules: IgnoreRule[];
  lowConfidenceCount: number;
  lendings: LendingWithRepayments[];
  lentTransactionIds: Set<number>;
};

const EMPTY_FILTERS: TransactionFilters = {
  query: '',
  method: null,
  category: null,
  spendStatus: null,
  accountTag: null,
};

async function checkSmsPermission(): Promise<boolean> {
  if (Platform.OS !== 'android' || !isSmsReadingSupported()) return false;
  return PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_SMS);
}

async function requestSmsPermission(): Promise<boolean> {
  if (Platform.OS !== 'android' || !isSmsReadingSupported()) return false;
  const result = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.READ_SMS,
    PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
  ]);
  return (
    result[PermissionsAndroid.PERMISSIONS.READ_SMS] ===
    PermissionsAndroid.RESULTS.GRANTED
  );
}

function applyFilters(
  transactions: ExpenseTransaction[],
  filters: TransactionFilters,
): ExpenseTransaction[] {
  const q = filters.query.trim().toLowerCase();
  return transactions.filter(txn => {
    if (filters.method && txn.method !== filters.method) return false;
    if (filters.spendStatus && (txn.spendStatus ?? 'count') !== filters.spendStatus) {
      return false;
    }
    if (filters.accountTag && txn.accountTag !== filters.accountTag) return false;
    if (filters.category) {
      if (displayTitle(txn) !== filters.category) return false;
    }
    if (!q) return true;
    const haystack = [
      displayTitle(txn),
      txn.body,
      txn.summary ?? '',
      txn.userNote ?? '',
      txn.accountTag ?? '',
      String(txn.amount),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function useExpenseStore() {
  const [hasSmsPermission, setHasSmsPermission] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState(currentYearMonth());
  const [summary, setSummary] = useState<ExpenseSummary>(() => {
    const month = currentYearMonth();
    return getCachedSnapshotSync(month) ?? emptySummary(month);
  });
  const [dataRevision, setDataRevision] = useState(0);
  const [categories, setCategories] = useState<StoredCategory[]>([]);
  const [categoryBudgets, setCategoryBudgets] = useState<CategoryBudget[]>([]);
  const [ignoreRules, setIgnoreRules] = useState<IgnoreRule[]>([]);
  const [lendings, setLendings] = useState<LendingWithRepayments[]>([]);
  const [lowConfidenceCount, setLowConfidenceCount] = useState(0);
  const [filters, setFilters] = useState<TransactionFilters>(EMPTY_FILTERS);
  const smsSupported = isSmsReadingSupported();
  const monthRequestId = useRef(0);
  const selectedMonthRef = useRef(selectedMonth);
  selectedMonthRef.current = selectedMonth;

  const filteredTransactions = useMemo(
    () => applyFilters(summary.selectedMonthTransactions, filters),
    [filters, summary.selectedMonthTransactions],
  );
  const lentTransactionIds = useMemo(() => {
    const ids = new Set<number>();
    for (const lending of lendings) {
      if (lending.transactionId != null) ids.add(lending.transactionId);
    }
    return ids;
  }, [lendings]);

  const applySnapshot = useCallback(
    (
      snapshot: Awaited<ReturnType<typeof getExpenseSnapshot>>,
      requestId?: number,
    ) => {
      if (requestId != null && requestId !== monthRequestId.current) return;
      setSummary(snapshot.summary);
      setIsDemo(snapshot.isDemo);
      setDataRevision(value => value + 1);
    },
    [],
  );

  const reloadMeta = useCallback(async () => {
    const [cats, budgets, rules, low, nextLendings] = await Promise.all([
      getCategories(),
      getCategoryBudgets(),
      getIgnoreRules(),
      listLowConfidenceSms(),
      getLendings(),
    ]);
    setCategories(cats);
    setCategoryBudgets(budgets);
    setIgnoreRules(rules);
    setLowConfidenceCount(low.length);
    setLendings(nextLendings);
  }, []);

  const loadMonth = useCallback(
    async (yearMonth: string, options?: { showCached?: boolean }) => {
      const requestId = ++monthRequestId.current;
      if (options?.showCached) {
        const cached = getCachedSnapshotSync(yearMonth);
        if (cached) {
          setSummary(prev => ({
            ...cached,
            currentMonthTotal: prev.currentMonthTotal,
            currentYearTotal: prev.currentYearTotal,
            overallTotal: prev.overallTotal,
            monthlySpends: prev.monthlySpends,
          }));
        }
      }
      try {
        const snapshot = await getExpenseSnapshot(yearMonth);
        applySnapshot(snapshot, requestId);
        prefetchAdjacentMonths(yearMonth);
      } catch (e) {
        if (requestId === monthRequestId.current) {
          setErrorMessage(
            e instanceof Error ? e.message : 'Could not load month',
          );
        }
      }
    },
    [applySnapshot],
  );

  const bootstrap = useCallback(async () => {
    setIsBootstrapping(true);
    setErrorMessage(null);
    let permitted = false;
    let storedEmpty = false;
    try {
      permitted = await checkSmsPermission();
      if (!permitted && smsSupported) {
        permitted = await requestSmsPermission();
      }
      setHasSmsPermission(permitted);
      const initialMonth = selectedMonthRef.current;
      const stored = await bootstrapExpenseStore(initialMonth);
      storedEmpty =
        stored.summary.monthlySpends.length === 0 &&
        stored.summary.selectedMonthTransactions.length === 0;
      await reloadMeta();
      applySnapshot(stored);

      if (smsSupported && !permitted) {
        setErrorMessage(
          'SMS permission was not granted. Manual tracking remains available.',
        );
      }
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setIsBootstrapping(false);
    }

    try {
      if (permitted) {
        setIsRefreshing(true);
        const refreshed = await refreshFromSms({
          selectedMonth: selectedMonthRef.current,
        });
        applySnapshot(refreshed);
        await reloadMeta();
      } else if (!smsSupported && storedEmpty) {
        const demo = await refreshFromSms({
          useDemoIfUnavailable: true,
          selectedMonth: selectedMonthRef.current,
        });
        applySnapshot(demo);
      }
      prefetchAdjacentMonths(selectedMonthRef.current);
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Could not read SMS inbox');
    } finally {
      setIsRefreshing(false);
    }
  }, [applySnapshot, reloadMeta, smsSupported]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const onRequestPermission = useCallback(async () => {
    setErrorMessage(null);
    const granted = await requestSmsPermission();
    setHasSmsPermission(granted);
    if (!granted) {
      setErrorMessage(
        'SMS permission was not granted. Manual tracking remains available.',
      );
      return;
    }
    setIsRefreshing(true);
    try {
      const refreshed = await refreshFromSms({
        selectedMonth: selectedMonthRef.current,
      });
      applySnapshot(refreshed);
      await reloadMeta();
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : 'Refresh failed');
    } finally {
      setIsRefreshing(false);
    }
  }, [applySnapshot, reloadMeta]);

  const refresh = useCallback(
    async (fullRescan: boolean) => {
      if (smsSupported && !hasSmsPermission) {
        setErrorMessage('Grant SMS permission to import bank transactions.');
        return;
      }
      setIsRefreshing(true);
      setErrorMessage(null);
      try {
        const refreshed = await refreshFromSms({
          useDemoIfUnavailable: !smsSupported || Platform.OS !== 'android',
          fullRescan,
          selectedMonth: selectedMonthRef.current,
        });
        applySnapshot(refreshed);
        await reloadMeta();
      } catch (e) {
        setErrorMessage(e instanceof Error ? e.message : 'Refresh failed');
      } finally {
        setIsRefreshing(false);
      }
    },
    [applySnapshot, hasSmsPermission, reloadMeta, smsSupported],
  );

  const onRefresh = useCallback(() => refresh(false), [refresh]);
  const onFullRescan = useCallback(() => refresh(true), [refresh]);

  const onSelectMonth = useCallback(
    (yearMonth: string) => {
      const now = currentYearMonth();
      if (yearMonth > now) return;
      setSelectedMonth(yearMonth);
      void loadMonth(yearMonth, { showCached: true });
    },
    [loadMonth],
  );

  const onPrevMonth = useCallback(() => {
    setSelectedMonth(m => {
      const next = shiftMonth(m, -1);
      void loadMonth(next, { showCached: true });
      return next;
    });
  }, [loadMonth]);

  const onNextMonth = useCallback(() => {
    setSelectedMonth(m => {
      if (!canGoNextMonth(m)) return m;
      const next = shiftMonth(m, 1);
      void loadMonth(next, { showCached: true });
      return next;
    });
  }, [loadMonth]);

  const onAddTransaction = useCallback(
    async (input: NewTransaction) => {
      setIsMutating(true);
      setErrorMessage(null);
      try {
        const snapshot = await addManualTransaction(
          input,
          selectedMonthRef.current,
        );
        applySnapshot(snapshot);
        return true;
      } catch (e) {
        setErrorMessage(
          e instanceof Error ? e.message : 'Could not add transaction',
        );
        return false;
      } finally {
        setIsMutating(false);
      }
    },
    [applySnapshot],
  );

  const onDeleteManualTransaction = useCallback(
    async (id: number) => {
      setIsMutating(true);
      setErrorMessage(null);
      try {
        const snapshot = await removeManualTransaction(
          id,
          selectedMonthRef.current,
        );
        applySnapshot(snapshot);
        await reloadMeta();
      } catch (e) {
        setErrorMessage(
          e instanceof Error ? e.message : 'Could not delete transaction',
        );
      } finally {
        setIsMutating(false);
      }
    },
    [applySnapshot, reloadMeta],
  );

  const onAssignCategory = useCallback(
    async (transactionId: number, categoryLabel: string | null) => {
      setIsMutating(true);
      setErrorMessage(null);
      try {
        const snapshot = await setTransactionCategory(
          transactionId,
          categoryLabel,
          selectedMonthRef.current,
        );
        applySnapshot(snapshot);
      } catch (e) {
        setErrorMessage(
          e instanceof Error ? e.message : 'Could not update category',
        );
      } finally {
        setIsMutating(false);
      }
    },
    [applySnapshot],
  );

  const onSetUserNote = useCallback(
    async (transactionId: number, userNote: string | null) => {
      setIsMutating(true);
      try {
        const snapshot = await setTransactionUserNote(
          transactionId,
          userNote,
          selectedMonthRef.current,
        );
        applySnapshot(snapshot);
      } finally {
        setIsMutating(false);
      }
    },
    [applySnapshot],
  );

  const onSetSpendStatus = useCallback(
    async (transactionId: number, spendStatus: SpendStatus) => {
      setIsMutating(true);
      try {
        const snapshot = await setTransactionSpendStatus(
          transactionId,
          spendStatus,
          selectedMonthRef.current,
        );
        applySnapshot(snapshot);
      } finally {
        setIsMutating(false);
      }
    },
    [applySnapshot],
  );

  const onFixLowConfidence = useCallback(
    async (input: {
      transactionId: number;
      amount: number;
      title: string;
      categoryLabel?: string | null;
    }) => {
      setIsMutating(true);
      try {
        const snapshot = await fixLowConfidenceTransaction(
          input,
          selectedMonthRef.current,
        );
        applySnapshot(snapshot);
        await reloadMeta();
      } finally {
        setIsMutating(false);
      }
    },
    [applySnapshot, reloadMeta],
  );

  const onCreateCategory = useCallback(
    async (label: string, color: string) => {
      const next = await addCategory({ label, color });
      setCategories(next);
    },
    [],
  );

  const onRenameCategory = useCallback(
    async (id: string, label: string) => {
      const next = await editCategory(id, label);
      setCategories(next);
      await loadMonth(selectedMonthRef.current);
    },
    [loadMonth],
  );

  const onDeleteCategory = useCallback(async (id: string) => {
    const next = await removeCategory(id);
    setCategories(next);
  }, []);

  const onSetCategoryBudget = useCallback(
    async (label: string, amount: number) => {
      const next = await setCategoryBudget(label, amount);
      setCategoryBudgets(next);
    },
    [],
  );

  const onClearCategoryBudget = useCallback(async (label: string) => {
    const next = await clearCategoryBudget(label);
    setCategoryBudgets(next);
  }, []);

  const onAddIgnoreRule = useCallback(
    async (kind: IgnoreRule['kind'], value: string) => {
      const next = await createIgnoreRule(kind, value);
      setIgnoreRules(next);
      await loadMonth(selectedMonthRef.current);
      await reloadMeta();
    },
    [loadMonth, reloadMeta],
  );

  const onRemoveIgnoreRule = useCallback(async (id: number) => {
    const next = await removeIgnoreRule(id);
    setIgnoreRules(next);
  }, []);

  const onExportMonthCsv = useCallback(async () => {
    try {
      const month = selectedMonthRef.current;
      const csv = await exportMonthCsv(month);
      await shareTextFile({
        filename: `ledger-${month}.csv`,
        contents: csv,
        mimeType: 'text/csv',
        title: `Ledger ${month}`,
      });
    } catch (e) {
      Alert.alert(
        'Export failed',
        e instanceof Error ? e.message : 'Could not open share dialog',
      );
    }
  }, []);

  const onExportBackup = useCallback(async () => {
    try {
      const json = await exportFullBackupJson();
      const stamp = new Date().toISOString().slice(0, 10);
      await shareTextFile({
        filename: `ledger-backup-${stamp}.json`,
        contents: json,
        mimeType: 'application/json',
        title: 'Ledger backup',
      });
    } catch (e) {
      Alert.alert(
        'Share failed',
        e instanceof Error ? e.message : 'Could not open share dialog',
      );
    }
  }, []);

  const onDownloadBackup = useCallback(async () => {
    try {
      const json = await exportFullBackupJson();
      const stamp = new Date().toISOString().slice(0, 10);
      const filename = `ledger-backup-${stamp}.json`;
      const path = await downloadTextFile({
        filename,
        contents: json,
        mimeType: 'application/json',
        title: 'Ledger backup',
      });
      Alert.alert(
        'Backup saved',
        Platform.OS === 'android'
          ? `Saved to Downloads as ${filename}`
          : `Saved as ${filename}\n\n${path}`,
      );
    } catch (e) {
      Alert.alert(
        'Download failed',
        e instanceof Error ? e.message : 'Could not save backup file',
      );
    }
  }, []);

  const onRestoreBackup = useCallback(
    async (raw: string) => {
      setIsMutating(true);
      try {
        const snapshot = await restoreFromBackupJson(
          raw,
          selectedMonthRef.current,
        );
        applySnapshot(snapshot);
        await reloadMeta();
        return true;
      } catch (e) {
        setErrorMessage(
          e instanceof Error ? e.message : 'Could not restore backup',
        );
        return false;
      } finally {
        setIsMutating(false);
      }
    },
    [applySnapshot, reloadMeta],
  );

  const onRestoreBackupFromFile = useCallback(async () => {
    try {
      const raw = await pickBackupJsonContents();
      if (raw == null) return false;
      const ok = await onRestoreBackup(raw);
      if (ok) {
        Alert.alert('Restore complete', 'Backup data has been restored.');
      } else {
        Alert.alert(
          'Restore failed',
          'The selected file is not a valid Ledger backup.',
        );
      }
      return ok;
    } catch (e) {
      Alert.alert(
        'Restore failed',
        e instanceof Error ? e.message : 'Could not open backup file',
      );
      return false;
    }
  }, [onRestoreBackup]);

  const onUpdateFilters = useCallback(
    (update: Partial<TransactionFilters>) => {
      setFilters(prev => ({ ...prev, ...update }));
    },
    [],
  );

  const onClearFilters = useCallback(() => {
    setFilters(EMPTY_FILTERS);
  }, []);

  const onMarkAsLent = useCallback(
    async (
      txn: ExpenseTransaction,
      personName: string,
      note: string | null,
    ) => {
      setIsMutating(true);
      setErrorMessage(null);
      try {
        const snapshot = await markTransactionAsLent(
          txn,
          personName,
          note,
          selectedMonthRef.current,
        );
        applySnapshot(snapshot);
        await reloadMeta();
        return true;
      } catch (e) {
        setErrorMessage(
          e instanceof Error ? e.message : 'Could not mark transaction as lent',
        );
        return false;
      } finally {
        setIsMutating(false);
      }
    },
    [applySnapshot, reloadMeta],
  );

  const onAddCustomLending = useCallback(
    async (input: NewLending) => {
      setIsMutating(true);
      setErrorMessage(null);
      try {
        const next = await addCustomLending(input);
        setLendings(next);
        return true;
      } catch (e) {
        setErrorMessage(
          e instanceof Error ? e.message : 'Could not add lending',
        );
        return false;
      } finally {
        setIsMutating(false);
      }
    },
    [],
  );

  const onDeleteLending = useCallback(
    async (id: number) => {
      setIsMutating(true);
      setErrorMessage(null);
      try {
        const snapshot = await removeLending(id, selectedMonthRef.current);
        if (snapshot) applySnapshot(snapshot);
        await reloadMeta();
      } catch (e) {
        setErrorMessage(
          e instanceof Error ? e.message : 'Could not delete lending',
        );
      } finally {
        setIsMutating(false);
      }
    },
    [applySnapshot, reloadMeta],
  );

  const onAddRepayment = useCallback(async (input: NewRepayment) => {
    setIsMutating(true);
    setErrorMessage(null);
    try {
      const next = await addLendingRepayment(input);
      setLendings(next);
      return true;
    } catch (e) {
      setErrorMessage(
        e instanceof Error ? e.message : 'Could not add repayment',
      );
      return false;
    } finally {
      setIsMutating(false);
    }
  }, []);

  const onDeleteRepayment = useCallback(async (id: number) => {
    setIsMutating(true);
    setErrorMessage(null);
    try {
      const next = await removeLendingRepayment(id);
      setLendings(next);
    } catch (e) {
      setErrorMessage(
        e instanceof Error ? e.message : 'Could not delete repayment',
      );
    } finally {
      setIsMutating(false);
    }
  }, []);

  const loadInsights = useCallback(async () => {
    const rangeTxns = await loadInsightTransactions(120);
    const recurring = detectRecurring(rangeTxns);
    const merchants = topMerchants(summary.selectedMonthTransactions);
    const mom = monthOverMonthChange(
      summary.monthlySpends,
      summary.selectedMonth,
    );
    const unusual = detectUnusualSpend(
      summary.selectedMonthDays.map(day => ({
        date: day.date,
        expense: day.expense,
      })),
    );
    return { recurring, merchants, mom, unusual, rangeTxns };
  }, [summary]);

  const isLoading = isBootstrapping || isRefreshing;
  const state: ExpenseUiState = {
    hasSmsPermission,
    smsSupported,
    isBootstrapping,
    isRefreshing,
    isMutating,
    isDemo,
    isLoading,
    errorMessage,
    transactions: summary.selectedMonthTransactions,
    filteredTransactions,
    filters,
    selectedMonth,
    summary,
    dataRevision,
    categories,
    categoryBudgets,
    ignoreRules,
    lowConfidenceCount,
    lendings,
    lentTransactionIds,
  };

  return {
    state,
    onRequestPermission,
    onRefresh,
    onFullRescan,
    onSelectMonth,
    onPrevMonth,
    onNextMonth,
    onAddTransaction,
    onDeleteManualTransaction,
    onAssignCategory,
    onSetUserNote,
    onSetSpendStatus,
    onFixLowConfidence,
    onCreateCategory,
    onRenameCategory,
    onDeleteCategory,
    onSetCategoryBudget,
    onClearCategoryBudget,
    onAddIgnoreRule,
    onRemoveIgnoreRule,
    onExportMonthCsv,
    onExportBackup,
    onDownloadBackup,
    onRestoreBackup,
    onRestoreBackupFromFile,
    onUpdateFilters,
    onClearFilters,
    onMarkAsLent,
    onAddCustomLending,
    onDeleteLending,
    onAddRepayment,
    onDeleteRepayment,
    loadInsights,
    listLowConfidenceSms,
  };
}
