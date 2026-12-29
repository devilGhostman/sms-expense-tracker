import notifee, {
  AndroidImportance,
  AuthorizationStatus,
  RepeatFrequency,
  TimestampTrigger,
  TriggerType,
} from '@notifee/react-native';
import { Platform } from 'react-native';
import NativeSmsInbox from '../specs/NativeSmsInbox';
import { Bill, BillPayment, BillSkip } from '../data/model/types';
import {
  BillReminderSlot,
  nextReminder,
  recurringReminderId,
} from '../domain/billSchedule';
import {
  BillReminder,
  NotificationPreferences,
  loadNotificationState,
} from './notificationStore';

const REMINDER_CHANNEL = 'ledger_reminders';
const BUDGET_CHANNEL = 'ledger_budget';
const SUMMARY_CHANNEL = 'ledger_summaries';
const WEEKLY_NOTIFICATION_ID = 'weekly-summary';
const DAILY_NOTIFICATION_ID = 'daily-summary';

export async function initializeNotifications(): Promise<void> {
  if (Platform.OS === 'android') {
    await Promise.all([
      notifee.createChannel({
        id: REMINDER_CHANNEL,
        name: 'Bill reminders',
        importance: AndroidImportance.DEFAULT,
      }),
      notifee.createChannel({
        id: BUDGET_CHANNEL,
        name: 'Budget alerts',
        importance: AndroidImportance.DEFAULT,
      }),
      notifee.createChannel({
        id: SUMMARY_CHANNEL,
        name: 'Spending summaries',
        importance: AndroidImportance.DEFAULT,
      }),
    ]);
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  const settings = await notifee.requestPermission();
  return (
    settings.authorizationStatus === AuthorizationStatus.AUTHORIZED ||
    settings.authorizationStatus === AuthorizationStatus.PROVISIONAL
  );
}

export async function hasNotificationPermission(): Promise<boolean> {
  const settings = await notifee.getNotificationSettings();
  return (
    settings.authorizationStatus === AuthorizationStatus.AUTHORIZED ||
    settings.authorizationStatus === AuthorizationStatus.PROVISIONAL
  );
}

function privateNotificationBody(amount: number, title: string): string {
  return `${formatCurrency(amount)} · ${title}`;
}

export async function scheduleBillReminder(
  reminder: BillReminder,
): Promise<void> {
  if (reminder.fireAt <= Date.now()) return;
  await initializeNotifications();
  const trigger: TimestampTrigger = {
    type: TriggerType.TIMESTAMP,
    timestamp: reminder.fireAt,
  };
  await notifee.createTriggerNotification(
    {
      id: reminder.id,
      title: 'Upcoming bill',
      body: privateNotificationBody(reminder.amount, reminder.title),
      android: {
        channelId: REMINDER_CHANNEL,
        smallIcon: 'ic_notification_ledger',
        pressAction: { id: 'default' },
        visibility: 0,
      },
      ios: {
        foregroundPresentationOptions: {
          alert: true,
          badge: false,
          sound: true,
          banner: true,
          list: true,
        },
      },
    },
    trigger,
  );
}

export async function cancelBillReminder(id: string): Promise<void> {
  await notifee.cancelTriggerNotification(id);
}

export async function reconcileBillReminders(): Promise<void> {
  const state = loadNotificationState();
  const expected = new Set(
    state.reminders
      .filter(reminder => reminder.fireAt > Date.now())
      .map(reminder => reminder.id),
  );
  const scheduled = await notifee.getTriggerNotificationIds();
  await Promise.all(
    scheduled
      .filter(id => id.startsWith('bill-') && !expected.has(id))
      .map(cancelBillReminder),
  );
  await Promise.all(
    state.reminders
      .filter(reminder => reminder.fireAt > Date.now())
      .map(scheduleBillReminder),
  );
}

const RECURRING_PREFIX = 'recurring-';

function recurringReminderBody(bill: Bill, dueAt: number): string {
  const due = new Date(dueAt).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
  const amount = bill.amount != null ? ` · ${formatCurrency(bill.amount)}` : '';
  return `${bill.title} due ${due}${amount}`;
}

export async function scheduleRecurringBillReminder(
  bill: Bill,
  yearMonth: string,
  dueAt: number,
  fireAt: number,
): Promise<void> {
  if (fireAt <= Date.now()) return;
  await initializeNotifications();
  const trigger: TimestampTrigger = {
    type: TriggerType.TIMESTAMP,
    timestamp: fireAt,
  };
  await notifee.createTriggerNotification(
    {
      id: recurringReminderId(bill.id, yearMonth),
      title: 'Bill due',
      body: recurringReminderBody(bill, dueAt),
      android: {
        channelId: REMINDER_CHANNEL,
        smallIcon: 'ic_notification_ledger',
        pressAction: { id: 'default' },
        visibility: 0,
      },
      ios: {
        foregroundPresentationOptions: {
          alert: true,
          badge: false,
          sound: true,
          banner: true,
          list: true,
        },
      },
    },
    trigger,
  );
}

export async function reconcileRecurringBillReminders(
  bills: Bill[],
  payments: BillPayment[],
  skips: BillSkip[],
): Promise<void> {
  const now = Date.now();
  const slots = bills
    .map(bill => ({ bill, slot: nextReminder(bill, payments, now, skips) }))
    .filter(
      (entry): entry is { bill: Bill; slot: BillReminderSlot } =>
        entry.slot != null,
    );
  const expected = new Set(
    slots.map(({ bill, slot }) => recurringReminderId(bill.id, slot.yearMonth)),
  );
  const scheduled = await notifee.getTriggerNotificationIds();
  await Promise.all(
    scheduled
      .filter(id => id.startsWith(RECURRING_PREFIX) && !expected.has(id))
      .map(id => notifee.cancelTriggerNotification(id)),
  );
  await Promise.all(
    slots.map(({ bill, slot }) =>
      scheduleRecurringBillReminder(
        bill,
        slot.yearMonth,
        slot.dueAt,
        slot.fireAt,
      ),
    ),
  );
}

export async function displayBudgetAlert(
  threshold: number,
  spent: number,
): Promise<void> {
  await initializeNotifications();
  await notifee.displayNotification({
    id: `budget-${new Date().toISOString().slice(0, 7)}-${threshold}`,
    title: `Monthly budget ${threshold}%`,
    body: `${formatCurrency(spent)} spent this month`,
    android: {
      channelId: BUDGET_CHANNEL,
      smallIcon: 'ic_notification_ledger',
      pressAction: { id: 'default' },
      visibility: 0,
    },
  });
}

export function nextWeeklyTimestamp(
  weekday: number,
  hour: number,
  minute: number,
): number {
  const next = new Date();
  next.setHours(hour, minute, 0, 0);
  let dayDelta = (weekday - next.getDay() + 7) % 7;
  if (dayDelta === 0 && next.getTime() <= Date.now()) dayDelta = 7;
  next.setDate(next.getDate() + dayDelta);
  return next.getTime();
}

export function nextDailyTimestamp(hour: number, minute: number): number {
  const next = new Date();
  next.setHours(hour, minute, 0, 0);
  if (next.getTime() <= Date.now()) {
    next.setDate(next.getDate() + 1);
  }
  return next.getTime();
}

export async function scheduleWeeklySummary(
  preferences: NotificationPreferences,
  weekSpent: number,
): Promise<void> {
  await notifee.cancelTriggerNotification(WEEKLY_NOTIFICATION_ID);
  if (Platform.OS === 'android' || !preferences.weeklyEnabled) return;
  await initializeNotifications();
  const trigger: TimestampTrigger = {
    type: TriggerType.TIMESTAMP,
    timestamp: nextWeeklyTimestamp(
      preferences.weeklyDay,
      preferences.weeklyHour,
      preferences.weeklyMinute,
    ),
    repeatFrequency: RepeatFrequency.WEEKLY,
  };
  await notifee.createTriggerNotification(
    {
      id: WEEKLY_NOTIFICATION_ID,
      title: 'Your weekly spending',
      body: `${formatCurrency(weekSpent)} spent this week`,
      android: {
        channelId: SUMMARY_CHANNEL,
        smallIcon: 'ic_notification_ledger',
        pressAction: { id: 'default' },
        visibility: 0,
      },
    },
    trigger,
  );
}

export async function scheduleDailySummary(
  preferences: NotificationPreferences,
  previousDaySpent: number,
): Promise<void> {
  await notifee.cancelTriggerNotification(DAILY_NOTIFICATION_ID);
  if (Platform.OS === 'android' || !preferences.dailyEnabled) return;
  await initializeNotifications();
  const trigger: TimestampTrigger = {
    type: TriggerType.TIMESTAMP,
    timestamp: nextDailyTimestamp(
      preferences.dailyHour,
      preferences.dailyMinute,
    ),
    repeatFrequency: RepeatFrequency.DAILY,
  };
  await notifee.createTriggerNotification(
    {
      id: DAILY_NOTIFICATION_ID,
      title: 'Yesterday\'s spending',
      body: `${formatCurrency(previousDaySpent)} spent yesterday`,
      android: {
        channelId: SUMMARY_CHANNEL,
        smallIcon: 'ic_notification_ledger',
        pressAction: { id: 'default' },
        visibility: 0,
      },
    },
    trigger,
  );
}

export function syncNativeNotificationState(
  preferences: NotificationPreferences,
  monthSpent: number,
  monthKey: string,
  weekSpent: number,
  previousDaySpent: number,
  daySpent: number,
  dayKey: string,
): void {
  if (Platform.OS !== 'android') return;
  NativeSmsInbox?.syncNotificationState(
    preferences.realTimeSmsEnabled,
    preferences.budgetEnabled,
    preferences.monthlyBudget,
    preferences.budget80Enabled,
    preferences.budget100Enabled,
    monthSpent,
    monthKey,
    preferences.weeklyEnabled,
    weekSpent,
    preferences.weeklyDay,
    preferences.weeklyHour,
    preferences.weeklyMinute,
    preferences.dailyEnabled,
    previousDaySpent,
    daySpent,
    dayKey,
    preferences.dailyHour,
    preferences.dailyMinute,
  );
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}
