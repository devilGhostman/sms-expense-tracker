const mockValues = new Map<string, string>();

jest.mock('react-native-mmkv', () => ({
  createMMKV: () => ({
    getString: (key: string) => mockValues.get(key),
    set: (key: string, value: string) => mockValues.set(key, value),
  }),
}));

import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  loadNotificationState,
  markBudgetThresholdSent,
  pruneNotificationState,
  saveBillReminder,
  updateNotificationPreferences,
} from '../src/notifications/notificationStore';

describe('notificationStore', () => {
  beforeEach(() => {
    mockValues.clear();
  });

  it('uses safe opt-in defaults', () => {
    expect(loadNotificationState().preferences).toEqual(
      DEFAULT_NOTIFICATION_PREFERENCES,
    );
    expect(loadNotificationState().preferences.realTimeSmsEnabled).toBe(false);
  });

  it('persists preferences and reminders', () => {
    updateNotificationPreferences({
      budgetEnabled: true,
      monthlyBudget: 10_000,
    });
    saveBillReminder({
      id: 'bill-1',
      transactionId: 1,
      title: 'Bills - Electricity',
      amount: 1200,
      dueAt: Date.now() + 100_000,
      fireAt: Date.now() + 50_000,
    });

    const state = loadNotificationState();
    expect(state.preferences.monthlyBudget).toBe(10_000);
    expect(state.reminders).toHaveLength(1);
  });

  it('prunes expired reminders and old monthly threshold keys', () => {
    const now = new Date(2026, 8, 23, 12).getTime();
    saveBillReminder({
      id: 'bill-old',
      transactionId: 1,
      title: 'Bills',
      amount: 100,
      dueAt: now - 1,
      fireAt: now - 2,
    });
    markBudgetThresholdSent('2026-08:80');
    markBudgetThresholdSent('2026-09:100');

    const state = pruneNotificationState(now);
    expect(state.reminders).toEqual([]);
    expect(state.sentBudgetThresholds).toEqual(['2026-09:100']);
  });
});
