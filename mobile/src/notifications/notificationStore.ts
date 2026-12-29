import { createMMKV } from 'react-native-mmkv';

const STORAGE_KEY = 'notification_state_v1';
const SCHEMA_VERSION = 1;

export type NotificationPreferences = {
  realTimeSmsEnabled: boolean;
  budgetEnabled: boolean;
  monthlyBudget: number;
  budget80Enabled: boolean;
  budget100Enabled: boolean;
  weeklyEnabled: boolean;
  weeklyDay: number;
  weeklyHour: number;
  weeklyMinute: number;
  dailyEnabled: boolean;
  dailyHour: number;
  dailyMinute: number;
  defaultReminderLeadMinutes: number;
};

export type BillReminder = {
  id: string;
  transactionId: number;
  title: string;
  amount: number;
  dueAt: number;
  fireAt: number;
};

export type NotificationState = {
  schemaVersion: typeof SCHEMA_VERSION;
  preferences: NotificationPreferences;
  reminders: BillReminder[];
  sentBudgetThresholds: string[];
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  realTimeSmsEnabled: false,
  budgetEnabled: false,
  monthlyBudget: 0,
  budget80Enabled: true,
  budget100Enabled: true,
  weeklyEnabled: false,
  weeklyDay: 1,
  weeklyHour: 18,
  weeklyMinute: 0,
  dailyEnabled: true,
  dailyHour: 9,
  dailyMinute: 0,
  defaultReminderLeadMinutes: 60,
};

const storage = createMMKV({ id: 'ledger-notifications' });

function defaultState(): NotificationState {
  return {
    schemaVersion: SCHEMA_VERSION,
    preferences: DEFAULT_NOTIFICATION_PREFERENCES,
    reminders: [],
    sentBudgetThresholds: [],
  };
}

function normalizeState(value: unknown): NotificationState {
  const fallback = defaultState();
  if (!value || typeof value !== 'object') return fallback;
  const raw = value as Partial<NotificationState>;
  const preferences =
    raw.preferences && typeof raw.preferences === 'object'
      ? raw.preferences
      : {};
  return {
    schemaVersion: SCHEMA_VERSION,
    preferences: {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      ...preferences,
    },
    reminders: Array.isArray(raw.reminders)
      ? raw.reminders.filter(
          reminder =>
            reminder &&
            typeof reminder.id === 'string' &&
            typeof reminder.transactionId === 'number' &&
            typeof reminder.fireAt === 'number',
        )
      : [],
    sentBudgetThresholds: Array.isArray(raw.sentBudgetThresholds)
      ? raw.sentBudgetThresholds.filter(
          (key): key is string => typeof key === 'string',
        )
      : [],
  };
}

export function loadNotificationState(): NotificationState {
  const raw = storage.getString(STORAGE_KEY);
  if (!raw) return defaultState();
  try {
    return normalizeState(JSON.parse(raw) as unknown);
  } catch {
    return defaultState();
  }
}

export function saveNotificationState(state: NotificationState): void {
  storage.set(STORAGE_KEY, JSON.stringify(normalizeState(state)));
}

export function updateNotificationPreferences(
  update: Partial<NotificationPreferences>,
): NotificationState {
  const state = loadNotificationState();
  const next = {
    ...state,
    preferences: { ...state.preferences, ...update },
  };
  saveNotificationState(next);
  return next;
}

export function saveBillReminder(reminder: BillReminder): NotificationState {
  const state = loadNotificationState();
  const reminders = state.reminders.filter(item => item.id !== reminder.id);
  reminders.push(reminder);
  const next = { ...state, reminders };
  saveNotificationState(next);
  return next;
}

export function removeBillReminder(id: string): NotificationState {
  const state = loadNotificationState();
  const next = {
    ...state,
    reminders: state.reminders.filter(item => item.id !== id),
  };
  saveNotificationState(next);
  return next;
}

export function removeRemindersForTransaction(
  transactionId: number,
): BillReminder[] {
  const state = loadNotificationState();
  const removed = state.reminders.filter(
    item => item.transactionId === transactionId,
  );
  saveNotificationState({
    ...state,
    reminders: state.reminders.filter(
      item => item.transactionId !== transactionId,
    ),
  });
  return removed;
}

export function markBudgetThresholdSent(key: string): void {
  const state = loadNotificationState();
  if (state.sentBudgetThresholds.includes(key)) return;
  saveNotificationState({
    ...state,
    sentBudgetThresholds: [...state.sentBudgetThresholds, key],
  });
}

export function pruneNotificationState(now = Date.now()): NotificationState {
  const state = loadNotificationState();
  const currentMonth = new Date(now).toISOString().slice(0, 7);
  const next = {
    ...state,
    reminders: state.reminders.filter(item => item.dueAt >= now),
    sentBudgetThresholds: state.sentBudgetThresholds.filter(
      key =>
        key.startsWith(`${currentMonth}:`) ||
        key.includes(`:${currentMonth}:`),
    ),
  };
  saveNotificationState(next);
  return next;
}
