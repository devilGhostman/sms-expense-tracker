import { useCallback, useEffect, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import {
  getCurrentMonthSpendTotal,
  getCurrentWeekSpendTotal,
  getPreviousDaySpendTotal,
  getTodaySpendTotal,
} from '../data/repository/expenseRepository';
import { currentYearMonth } from '../domain/expenseSummarizer';
import {
  cancelBillReminder,
  displayBudgetAlert,
  hasNotificationPermission,
  initializeNotifications,
  reconcileBillReminders,
  requestNotificationPermission,
  scheduleBillReminder,
  scheduleDailySummary,
  scheduleWeeklySummary,
  syncNativeNotificationState,
} from '../notifications/notificationService';
import {
  BillReminder,
  NotificationPreferences,
  loadNotificationState,
  markBudgetThresholdSent,
  pruneNotificationState,
  removeBillReminder,
  removeRemindersForTransaction,
  saveBillReminder,
  updateNotificationPreferences,
} from '../notifications/notificationStore';
import NativeSmsInbox from '../specs/NativeSmsInbox';

function localDayKey(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * @param revision Bump when expense data changes so week/month totals re-query.
 * @param categoryBudgets Optional category caps for threshold alerts.
 * @param methodSpends Selected-month category spends for budget checks.
 */
export function useNotifications(
  revision: number,
  categoryBudgets: Array<{ categoryLabel: string; amount: number }> = [],
  methodSpends: Array<{ label: string; total: number }> = [],
) {
  const [notificationState, setNotificationState] = useState(
    loadNotificationState,
  );
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [monthSpent, setMonthSpent] = useState(0);
  const [currentWeekSpent, setCurrentWeekSpent] = useState(0);
  const [previousDaySpent, setPreviousDaySpent] = useState(0);
  const [daySpent, setDaySpent] = useState(0);
  const monthKey = currentYearMonth();
  const dayKey = localDayKey();

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      await initializeNotifications();
      await reconcileBillReminders();
      const granted = await hasNotificationPermission();
      if (active) setPermissionGranted(granted);
    };
    bootstrap().catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadTotals = async () => {
      const [monthTotal, weekTotal, yesterdayTotal, todayTotal] =
        await Promise.all([
          getCurrentMonthSpendTotal(),
          getCurrentWeekSpendTotal(),
          getPreviousDaySpendTotal(),
          getTodaySpendTotal(),
        ]);
      if (!active) return;
      setMonthSpent(monthTotal);
      setCurrentWeekSpent(weekTotal);
      setPreviousDaySpent(yesterdayTotal);
      setDaySpent(todayTotal);
    };
    loadTotals().catch(() => undefined);
    return () => {
      active = false;
    };
  }, [revision]);

  useEffect(() => {
    let active = true;
    const reconcile = async () => {
      const next = pruneNotificationState();
      if (!active) return;
      setNotificationState(next);
      syncNativeNotificationState(
        next.preferences,
        monthSpent,
        monthKey,
        currentWeekSpent,
        previousDaySpent,
        daySpent,
        dayKey,
      );
      await scheduleWeeklySummary(next.preferences, currentWeekSpent);
      await scheduleDailySummary(next.preferences, previousDaySpent);

      if (Platform.OS === 'android' && NativeSmsInbox) {
        const nativeThresholds =
          await NativeSmsInbox.getSentBudgetThresholds(monthKey);
        nativeThresholds.forEach(threshold =>
          markBudgetThresholdSent(`${monthKey}:${threshold}`),
        );
      }

      if (permissionGranted && next.preferences.budgetEnabled) {
        if (next.preferences.monthlyBudget > 0) {
          const percent = (monthSpent / next.preferences.monthlyBudget) * 100;
          for (const threshold of [80, 100]) {
            const enabled =
              threshold === 80
                ? next.preferences.budget80Enabled
                : next.preferences.budget100Enabled;
            const key = `${monthKey}:${threshold}`;
            if (
              enabled &&
              percent >= threshold &&
              !loadNotificationState().sentBudgetThresholds.includes(key)
            ) {
              await displayBudgetAlert(threshold, monthSpent);
              markBudgetThresholdSent(key);
            }
          }
        }

        for (const budget of categoryBudgets) {
          if (!(budget.amount > 0)) continue;
          const spent =
            methodSpends.find(item => item.label === budget.categoryLabel)
              ?.total ?? 0;
          const percent = (spent / budget.amount) * 100;
          for (const threshold of [80, 100]) {
            const enabled =
              threshold === 80
                ? next.preferences.budget80Enabled
                : next.preferences.budget100Enabled;
            const key = `categoryBudget:${monthKey}:${budget.categoryLabel}:${threshold}`;
            if (
              enabled &&
              percent >= threshold &&
              !loadNotificationState().sentBudgetThresholds.includes(key)
            ) {
              await displayBudgetAlert(threshold, spent);
              markBudgetThresholdSent(key);
            }
          }
        }
      }
    };
    reconcile().catch(() => undefined);
    return () => {
      active = false;
    };
  }, [
    categoryBudgets,
    currentWeekSpent,
    dayKey,
    daySpent,
    methodSpends,
    monthKey,
    monthSpent,
    permissionGranted,
    previousDaySpent,
  ]);

  const requestPermission = useCallback(async () => {
    const granted = await requestNotificationPermission();
    setPermissionGranted(granted);
    return granted;
  }, []);

  /** Ask only after SMS bootstrap is done — Android can show one permission dialog at a time. */
  const ensurePermission = useCallback(async () => {
    if (await hasNotificationPermission()) {
      setPermissionGranted(true);
      return true;
    }
    return requestPermission();
  }, [requestPermission]);

  const updatePreferences = useCallback(
    async (update: Partial<NotificationPreferences>) => {
      if (Platform.OS === 'android' && update.realTimeSmsEnabled === true) {
        const result = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECEIVE_SMS,
        );
        if (result !== PermissionsAndroid.RESULTS.GRANTED) return;
      }
      const next = updateNotificationPreferences(update);
      setNotificationState(next);
      syncNativeNotificationState(
        next.preferences,
        monthSpent,
        monthKey,
        currentWeekSpent,
        previousDaySpent,
        daySpent,
        dayKey,
      );
      await scheduleWeeklySummary(next.preferences, currentWeekSpent);
      await scheduleDailySummary(next.preferences, previousDaySpent);
    },
    [currentWeekSpent, dayKey, daySpent, monthKey, monthSpent, previousDaySpent],
  );

  const addReminder = useCallback(async (reminder: BillReminder) => {
    const next = saveBillReminder(reminder);
    setNotificationState(next);
    await scheduleBillReminder(reminder);
  }, []);

  const cancelReminder = useCallback(async (id: string) => {
    const next = removeBillReminder(id);
    setNotificationState(next);
    await cancelBillReminder(id);
  }, []);

  const cancelTransactionReminders = useCallback(
    async (transactionId: number) => {
      const removed = removeRemindersForTransaction(transactionId);
      setNotificationState(loadNotificationState());
      await Promise.all(
        removed.map(reminder => cancelBillReminder(reminder.id)),
      );
    },
    [],
  );

  return {
    state: notificationState,
    permissionGranted,
    requestPermission,
    ensurePermission,
    updatePreferences,
    addReminder,
    cancelReminder,
    cancelTransactionReminders,
  };
}
