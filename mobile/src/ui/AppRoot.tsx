import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  StatusBar,
  StyleSheet,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  NavigationContainer,
  DarkTheme,
  DefaultTheme,
} from '@react-navigation/native';
import {
  BottomTabBar,
  BottomTabBarProps,
  createBottomTabNavigator,
} from '@react-navigation/bottom-tabs';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import {
  CalendarDays,
  HandCoins,
  Home,
  Plus,
  Receipt,
  Settings,
} from 'lucide-react-native';
import { useExpenseStore } from '../hooks/useExpenseStore';
import { useNotifications } from '../hooks/useNotifications';
import { useAppLock } from '../hooks/useAppLock';
import { useBills } from '../hooks/useBills';
import {
  Bill,
  BillOccurrence,
  ExpenseTransaction,
  LendingWithRepayments,
  NewBill,
} from '../data/model/types';
import {
  getTransactionsByIds,
  getTransactionsForMonthList,
} from '../data/repository/expenseRepository';
import { getColors } from './theme/tokens';
import { OverviewScreen } from './screens/OverviewScreen';
import { CalendarScreen } from './screens/CalendarScreen';
import { InsightsScreen } from './screens/InsightsScreen';
import { LendingScreen } from './screens/LendingScreen';
import { BillsScreen } from './screens/BillsScreen';
import { BillFormModal } from './components/BillFormModal';
import { MarkBillPaidModal } from './components/MarkBillPaidModal';
import { BillDetailModal } from './components/BillDetailModal';
import { SettingsScreen } from './screens/SettingsScreen';
import { LockScreen } from './screens/LockScreen';
import { AddTransactionModal } from './components/AddTransactionModal';
import { AssignCategoryModal } from './components/AssignCategoryModal';
import { BillReminderModal } from './components/BillReminderModal';
import { TransactionNoteModal } from './components/TransactionNoteModal';
import { ConfidenceReviewModal } from './components/ConfidenceReviewModal';
import { LendingModal } from './components/LendingModal';
import { RepaymentModal } from './components/RepaymentModal';

const Tab = createBottomTabNavigator();

function RootTabs() {
  const scheme = useColorScheme();
  const colors = getColors(scheme);
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const tabBarWidth = Math.min(windowWidth * 0.9, 380);
  const tabBarBottom = Math.max(insets.bottom, 12);
  const [showAdd, setShowAdd] = useState(false);
  const [showConfidence, setShowConfidence] = useState(false);
  const [reminderTransaction, setReminderTransaction] =
    useState<ExpenseTransaction | null>(null);
  const [categoryTransaction, setCategoryTransaction] =
    useState<ExpenseTransaction | null>(null);
  const [noteTransaction, setNoteTransaction] =
    useState<ExpenseTransaction | null>(null);
  const [lendTransaction, setLendTransaction] =
    useState<ExpenseTransaction | null>(null);
  const [showCustomLending, setShowCustomLending] = useState(false);
  const [repaymentLending, setRepaymentLending] =
    useState<LendingWithRepayments | null>(null);
  const [showInsights, setShowInsights] = useState(false);
  const [billForm, setBillForm] = useState<{ bill: Bill | null } | null>(
    null,
  );
  const [payOccurrence, setPayOccurrence] = useState<BillOccurrence | null>(
    null,
  );
  const [historyBillId, setHistoryBillId] = useState<number | null>(null);
  const store = useExpenseStore();
  const {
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
  } = store;
  const notifications = useNotifications(
    state.dataRevision,
    state.categoryBudgets,
    state.summary.selectedMonthMethodSpends,
  );
  const askedNotificationPermission = useRef(false);
  useEffect(() => {
    if (state.isBootstrapping || askedNotificationPermission.current) return;
    askedNotificationPermission.current = true;
    notifications.ensurePermission().catch(() => undefined);
  }, [notifications.ensurePermission, state.isBootstrapping]);
  const appLock = useAppLock();
  const billsStore = useBills(state.dataRevision);
  const deleteManualTransaction = async (id: number) => {
    await notifications.cancelTransactionReminders(id);
    await onDeleteManualTransaction(id);
  };
  const historyBill =
    historyBillId != null
      ? billsStore.bills.find(bill => bill.id === historyBillId) ?? null
      : null;

  const linkedElsewhere = useMemo(() => {
    const titles = new Map(billsStore.bills.map(bill => [bill.id, bill.title]));
    const map = new Map<number, string>();
    for (const payment of billsStore.payments) {
      if (payment.transactionId == null) continue;
      if (
        payOccurrence &&
        payment.billId === payOccurrence.bill.id &&
        payment.yearMonth === payOccurrence.yearMonth
      ) {
        continue;
      }
      map.set(payment.transactionId, titles.get(payment.billId) ?? 'another bill');
    }
    return map;
  }, [billsStore.bills, billsStore.payments, payOccurrence]);

  const saveBill = async (input: NewBill) => {
    if (billForm?.bill) {
      return billsStore.onEditBill(billForm.bill.id, input);
    }
    const result = await billsStore.onAddBill(input);
    const overdue = result.overdue;
    if (result.ok && overdue) {
      setTimeout(() => {
        Alert.alert(
          'Already paid this month?',
          `${overdue.bill.title} was due ${new Date(overdue.dueAt).toLocaleDateString(
            'en-IN',
            { day: 'numeric', month: 'short' },
          )}.`,
          [
            { text: 'Not yet', style: 'cancel' },
            {
              text: 'Yes, mark paid',
              onPress: () => setPayOccurrence(overdue),
            },
          ],
        );
      }, 350);
    }
    return result.ok;
  };

  const personNames = useMemo(() => {
    const names = new Set<string>();
    for (const lending of state.lendings) {
      const name = lending.personName.trim();
      if (name) names.add(name);
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [state.lendings]);

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
        },
      ]}
    >
      <StatusBar
        barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'}
      />
      <Tab.Navigator
        tabBar={(props: BottomTabBarProps) => (
          <View
            pointerEvents="box-none"
            style={[styles.tabBarDock, { paddingBottom: tabBarBottom }]}
          >
            <View
              style={[
                styles.tabBarShell,
                {
                  width: tabBarWidth,
                  backgroundColor:
                    scheme === 'dark' ? colors.surfaceElevated : '#FFFFFF',
                  borderColor:
                    scheme === 'dark' ? colors.primaryMuted : colors.primary,
                },
              ]}
            >
              <BottomTabBar {...props} />
            </View>
          </View>
        )}
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarStyle: {
            height: 64,
            backgroundColor: 'transparent',
            borderTopWidth: 0,
            borderWidth: 0,
            elevation: 0,
            shadowOpacity: 0,
            paddingBottom: 8,
            paddingTop: 8,
          },
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.inkFaint,
          tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
          tabBarIcon: ({ color, size }) => {
            if (route.name === 'Overview') return <Home color={color} size={size} />;
            if (route.name === 'Calendar') {
              return <CalendarDays color={color} size={size} />;
            }
            if (route.name === 'Bills') {
              return <Receipt color={color} size={size} />;
            }
            if (route.name === 'Lending') {
              return <HandCoins color={color} size={size} />;
            }
            return <Settings color={color} size={size} />;
          },
        })}
      >
        <Tab.Screen name="Overview">
          {({ navigation }) => (
            <OverviewScreen
              state={state}
              colors={colors}
              onRequestPermission={onRequestPermission}
              onRefresh={onRefresh}
              onFullRescan={onFullRescan}
              onPrevMonth={onPrevMonth}
              onNextMonth={onNextMonth}
              onSelectMonth={onSelectMonth}
              onDeleteManualTransaction={deleteManualTransaction}
              onRemind={setReminderTransaction}
              onCategorize={setCategoryTransaction}
              onEditNote={setNoteTransaction}
              onSetSpendStatus={onSetSpendStatus}
              onMarkAsLent={setLendTransaction}
              onOpenConfidenceReview={() => setShowConfidence(true)}
              onOpenInsights={() => setShowInsights(true)}
              upcomingBills={billsStore.currentMonthOccurrences}
              onOpenBill={setPayOccurrence}
              onOpenBillsTab={() => navigation.navigate('Bills')}
              onUpdateFilters={onUpdateFilters}
            />
          )}
        </Tab.Screen>
        <Tab.Screen name="Calendar">
          {() => (
            <CalendarScreen
              state={state}
              colors={colors}
              onPrevMonth={onPrevMonth}
              onNextMonth={onNextMonth}
              onDeleteManualTransaction={deleteManualTransaction}
              onRemind={setReminderTransaction}
              onCategorize={setCategoryTransaction}
              onEditNote={setNoteTransaction}
              onSetSpendStatus={onSetSpendStatus}
              onMarkAsLent={setLendTransaction}
              onUpdateFilters={onUpdateFilters}
              onClearFilters={onClearFilters}
            />
          )}
        </Tab.Screen>
        <Tab.Screen name="Bills">
          {() => (
            <BillsScreen
              colors={colors}
              bills={billsStore.bills}
              occurrences={billsStore.occurrences}
              selectedMonth={billsStore.selectedMonth}
              onPrevMonth={billsStore.onPrevMonth}
              onNextMonth={billsStore.onNextMonth}
              onCurrentMonth={billsStore.onCurrentMonth}
              onAddBill={() => setBillForm({ bill: null })}
              onEditBill={bill => setBillForm({ bill })}
              onDeleteBill={billsStore.onDeleteBill}
              onTogglePause={billsStore.onTogglePause}
              onMarkPaid={setPayOccurrence}
              onUnmarkPaid={billsStore.onUnmarkPaid}
              onSkipMonth={billsStore.onSkipMonth}
              onUnskipMonth={billsStore.onUnskipMonth}
              onOpenHistory={bill => setHistoryBillId(bill.id)}
            />
          )}
        </Tab.Screen>
        <Tab.Screen name="Lending">
          {() => (
            <LendingScreen
              colors={colors}
              lendings={state.lendings}
              onAddCustom={() => setShowCustomLending(true)}
              onDeleteLending={onDeleteLending}
              onAddRepayment={setRepaymentLending}
              onDeleteRepayment={onDeleteRepayment}
            />
          )}
        </Tab.Screen>
        <Tab.Screen name="Settings">
          {() => (
            <SettingsScreen
              state={notifications.state}
              permissionGranted={notifications.permissionGranted}
              colors={colors}
              categories={state.categories}
              categoryBudgets={state.categoryBudgets}
              ignoreRules={state.ignoreRules}
              lockEnabled={appLock.prefs.lockEnabled}
              biometricAvailable={appLock.biometricAvailable}
              biometricEnabled={appLock.prefs.biometricEnabled}
              onRequestPermission={notifications.requestPermission}
              onUpdate={notifications.updatePreferences}
              onCancelReminder={notifications.cancelReminder}
              onCreateCategory={onCreateCategory}
              onRenameCategory={onRenameCategory}
              onDeleteCategory={onDeleteCategory}
              onSetCategoryBudget={onSetCategoryBudget}
              onClearCategoryBudget={onClearCategoryBudget}
              onAddIgnoreRule={onAddIgnoreRule}
              onRemoveIgnoreRule={onRemoveIgnoreRule}
              onExportMonthCsv={onExportMonthCsv}
              onExportBackup={onExportBackup}
              onDownloadBackup={onDownloadBackup}
              onRestoreBackup={onRestoreBackup}
              onRestoreBackupFromFile={onRestoreBackupFromFile}
              onEnableAppLock={async pin => {
                await appLock.enableAppLock(pin);
              }}
              onDisableAppLock={async pin => {
                await appLock.disableAppLock(pin);
              }}
              onChangeAppLockPin={async (oldPin, nextPin) => {
                await appLock.updatePin(oldPin, nextPin);
              }}
              onToggleBiometric={async enabled => {
                await appLock.updateBiometric(enabled);
              }}
            />
          )}
        </Tab.Screen>
      </Tab.Navigator>

      <Pressable
        onPress={() => setShowAdd(true)}
        style={[
          styles.fab,
          {
            backgroundColor: colors.primary,
            bottom: Math.max(insets.bottom, 12) + 76,
          },
        ]}
      >
        <Plus color="#fff" size={26} strokeWidth={2.5} />
      </Pressable>

      <AddTransactionModal
        visible={showAdd}
        colors={colors}
        categories={state.categories}
        onClose={() => setShowAdd(false)}
        onSave={onAddTransaction}
        saving={state.isMutating}
      />
      <AssignCategoryModal
        visible={categoryTransaction != null}
        transaction={categoryTransaction}
        categories={state.categories}
        colors={colors}
        onClose={() => setCategoryTransaction(null)}
        onSelect={async label => {
          if (!categoryTransaction) return;
          await onAssignCategory(categoryTransaction.id, label);
          setCategoryTransaction(null);
        }}
      />
      <TransactionNoteModal
        visible={noteTransaction != null}
        transaction={noteTransaction}
        colors={colors}
        onClose={() => setNoteTransaction(null)}
        onSave={async note => {
          if (!noteTransaction) return;
          await onSetUserNote(noteTransaction.id, note);
        }}
      />
      <ConfidenceReviewModal
        visible={showConfidence}
        colors={colors}
        categories={state.categories}
        loadItems={listLowConfidenceSms}
        onClose={() => setShowConfidence(false)}
        onFix={onFixLowConfidence}
      />
      <LendingModal
        visible={lendTransaction != null}
        colors={colors}
        personNames={personNames}
        lockedSource={
          lendTransaction
            ? {
                amount: lendTransaction.amount,
                lentAt: lendTransaction.timestampMillis,
              }
            : null
        }
        onClose={() => setLendTransaction(null)}
        onSave={async input => {
          if (!lendTransaction) return false;
          const ok = await onMarkAsLent(
            lendTransaction,
            input.personName,
            input.note ?? null,
          );
          if (ok) setLendTransaction(null);
          return ok;
        }}
        saving={state.isMutating}
      />
      <LendingModal
        visible={showCustomLending}
        colors={colors}
        personNames={personNames}
        onClose={() => setShowCustomLending(false)}
        onSave={onAddCustomLending}
        saving={state.isMutating}
      />
      <RepaymentModal
        visible={repaymentLending != null}
        colors={colors}
        lending={repaymentLending}
        onClose={() => setRepaymentLending(null)}
        onSave={onAddRepayment}
        saving={state.isMutating}
      />
      <BillFormModal
        visible={billForm != null}
        colors={colors}
        bill={billForm?.bill ?? null}
        onClose={() => setBillForm(null)}
        onSave={saveBill}
        saving={billsStore.isMutating}
        errorMessage={billsStore.errorMessage}
      />
      <MarkBillPaidModal
        visible={payOccurrence != null}
        colors={colors}
        occurrence={payOccurrence}
        loadTransactions={getTransactionsForMonthList}
        onClose={() => setPayOccurrence(null)}
        onSave={billsStore.onMarkPaid}
        saving={billsStore.isMutating}
        linkedElsewhere={linkedElsewhere}
      />
      <BillDetailModal
        visible={historyBill != null}
        colors={colors}
        bill={historyBill}
        payments={billsStore.payments}
        skips={billsStore.skips}
        loadTransactions={getTransactionsByIds}
        onClose={() => setHistoryBillId(null)}
        onEdit={bill => {
          setHistoryBillId(null);
          setTimeout(() => setBillForm({ bill }), 350);
        }}
        onDelete={billsStore.onDeleteBill}
      />
      <Modal
        visible={showInsights}
        animationType="slide"
        onRequestClose={() => setShowInsights(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: colors.background,
            paddingTop: insets.top,
          }}
        >
          <InsightsScreen
            state={state}
            colors={colors}
            loadInsights={loadInsights}
            onClose={() => setShowInsights(false)}
          />
        </View>
      </Modal>
      <BillReminderModal
        visible={reminderTransaction != null}
        transaction={reminderTransaction}
        existing={
          reminderTransaction
            ? notifications.state.reminders.find(
                item => item.transactionId === reminderTransaction.id,
              ) ?? null
            : null
        }
        defaultLeadMinutes={
          notifications.state.preferences.defaultReminderLeadMinutes
        }
        colors={colors}
        onClose={() => setReminderTransaction(null)}
        onSave={notifications.addReminder}
        onCancel={notifications.cancelReminder}
      />

      {appLock.locked ? (
        <LockScreen
          colors={colors}
          biometricEnabled={appLock.biometricEnabled}
          onUnlockWithPin={appLock.unlockWithPin}
          onUnlockWithBiometric={appLock.unlockWithBiometric}
        />
      ) : null}
    </View>
  );
}

export function AppRoot() {
  const scheme = useColorScheme();
  const colors = getColors(scheme);
  const navTheme = {
    ...(scheme === 'dark' ? DarkTheme : DefaultTheme),
    colors: {
      ...(scheme === 'dark' ? DarkTheme.colors : DefaultTheme.colors),
      background: colors.background,
      card: colors.surface,
      text: colors.ink,
      border: colors.border,
      primary: colors.primary,
    },
  };

  return (
    <SafeAreaProvider>
      <NavigationContainer theme={navTheme}>
        <RootTabs />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  tabBarDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
  tabBarShell: {
    borderRadius: 22,
    borderWidth: 1.5,
    elevation: 10,
    shadowColor: '#0B1220',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  fab: {
    position: 'absolute',
    right: 22,
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#0F766E',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
});
