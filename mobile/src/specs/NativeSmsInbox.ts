import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export type SmsInboxMessage = {
  id: string;
  body: string;
  date: number;
};

export interface Spec extends TurboModule {
  listInbox(
    maxCount: number,
    minDateMillis: number,
  ): Promise<ReadonlyArray<SmsInboxMessage>>;
  syncNotificationState(
    realTimeEnabled: boolean,
    budgetEnabled: boolean,
    budgetAmount: number,
    budget80Enabled: boolean,
    budget100Enabled: boolean,
    monthSpent: number,
    monthKey: string,
    weeklyEnabled: boolean,
    weekSpent: number,
    weeklyDay: number,
    weeklyHour: number,
    weeklyMinute: number,
    dailyEnabled: boolean,
    previousDaySpent: number,
    daySpent: number,
    dayKey: string,
    dailyHour: number,
    dailyMinute: number,
  ): void;
  getSentBudgetThresholds(monthKey: string): Promise<ReadonlyArray<number>>;
}

export default TurboModuleRegistry.get<Spec>('NativeSmsInbox');
