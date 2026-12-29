import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LegendList } from '@legendapp/list/react-native';
import LinearGradient from 'react-native-linear-gradient';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from 'lucide-react-native';
import {
  BillOccurrence,
  ExpenseTransaction,
  MethodSpend,
  MonthlySpend,
  SpendStatus,
  canSetBillReminder,
  displaySummary,
  displayTitle,
} from '../../data/model/types';
import {
  ExpenseUiState,
  TransactionFilters,
} from '../../hooks/useExpenseStore';
import { canGoNextMonth } from '../../domain/expenseSummarizer';
import {
  formatCurrency,
  formatMonth,
  formatMonthChip,
} from '../formatters';
import { AppColors, methodColor, spendColor } from '../theme/tokens';
import { MethodRing } from '../components/MethodRing';
import { PermissionPrompt } from '../components/PermissionPrompt';
import { TransactionMoreSheet } from '../components/TransactionMoreSheet';
import { TransactionRowActions } from '../components/TransactionRowActions';
import { UpcomingBillsCard } from '../components/UpcomingBillsCard';

type Props = {
  state: ExpenseUiState;
  colors: AppColors;
  onRequestPermission: () => void;
  onRefresh: () => void;
  onFullRescan: () => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onSelectMonth: (yearMonth: string) => void;
  onDeleteManualTransaction: (id: number) => void;
  onRemind: (transaction: ExpenseTransaction) => void;
  onCategorize: (transaction: ExpenseTransaction) => void;
  onEditNote: (transaction: ExpenseTransaction) => void;
  onSetSpendStatus: (id: number, status: SpendStatus) => void;
  onMarkAsLent: (transaction: ExpenseTransaction) => void;
  onOpenConfidenceReview: () => void;
  onOpenInsights: () => void;
  upcomingBills: BillOccurrence[];
  onOpenBill: (occurrence: BillOccurrence) => void;
  onOpenBillsTab: () => void;
  onUpdateFilters: (update: Partial<TransactionFilters>) => void;
};

export function OverviewScreen({
  state,
  colors,
  onRequestPermission,
  onRefresh,
  onFullRescan,
  onPrevMonth,
  onNextMonth,
  onSelectMonth,
  onDeleteManualTransaction,
  onRemind,
  onCategorize,
  onEditNote,
  onSetSpendStatus,
  onMarkAsLent,
  onOpenConfidenceReview,
  onOpenInsights,
  upcomingBills,
  onOpenBill,
  onOpenBillsTab,
  onUpdateFilters,
}: Props) {
  const [moreTransaction, setMoreTransaction] =
    useState<ExpenseTransaction | null>(null);
  const { summary, isRefreshing, isBootstrapping, errorMessage, filters } =
    state;
  const canNext = canGoNextMonth(summary.selectedMonth);
  const methodItems = summary.selectedMonthMethodSpends;
  const methodTotal = methodItems.reduce((total, item) => total + item.total, 0);
  const selectedCategory = filters.category;
  const transactions = selectedCategory
    ? state.filteredTransactions
    : summary.selectedMonthTransactions;

  const toggleCategory = useCallback(
    (label: string) => {
      onUpdateFilters({
        category: selectedCategory === label ? null : label,
      });
    },
    [onUpdateFilters, selectedCategory],
  );
  const showPermissionPrompt =
    !isBootstrapping && state.smsSupported && !state.hasSmsPermission;

  const categoryBudgetRows = useMemo(() => {
    return state.categoryBudgets
      .map(budget => {
        const spent = methodItems
          .filter(item => item.label === budget.categoryLabel)
          .reduce((sum, item) => sum + item.total, 0);
        return { ...budget, spent };
      })
      .filter(row => row.amount > 0);
  }, [methodItems, state.categoryBudgets]);

  const ListHeader = useMemo(
    () => (
      <View>
        <View style={styles.header}>
          <View>
            <Text style={[styles.brand, { color: colors.ink }]}>Ledger</Text>
            <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
              From your SMS, on your device
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={onOpenInsights}
              accessibilityLabel="Open insights"
              style={[
                styles.refreshBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <BarChart3 color={colors.ink} size={18} />
            </Pressable>
            <Pressable
              onPress={onRefresh}
              style={[
                styles.refreshBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {isRefreshing ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <RefreshCw color={colors.ink} size={18} />
              )}
            </Pressable>
          </View>
        </View>

        {errorMessage && !isBootstrapping ? (
          <Text style={[styles.error, { color: colors.danger }]}>
            {errorMessage}
          </Text>
        ) : null}

        {showPermissionPrompt ? (
          <View style={styles.notice}>
            <PermissionPrompt
              colors={colors}
              onRequestPermission={onRequestPermission}
              loading={isRefreshing}
            />
          </View>
        ) : null}

        {state.isDemo && !isBootstrapping ? (
          <View
            style={[
              styles.dataBadge,
              {
                backgroundColor: colors.primarySoft,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={{ color: colors.primary, fontWeight: '700' }}>
              Demo data — it is not saved
            </Text>
          </View>
        ) : null}

        {state.smsSupported && state.hasSmsPermission && !isBootstrapping ? (
          <Pressable onPress={onFullRescan} disabled={isRefreshing}>
            <Text style={[styles.fullRescan, { color: colors.primary }]}>
              Full SMS rescan
            </Text>
          </Pressable>
        ) : null}

        <LinearGradient
          colors={[colors.heroStart, colors.heroEnd]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <View style={styles.heroNav}>
            <Pressable onPress={onPrevMonth} hitSlop={10} disabled={isBootstrapping}>
              <ChevronLeft color="#ECFEFF" size={26} />
            </Pressable>
            <Text style={styles.heroMonth}>
              {formatMonth(summary.selectedMonth)}
            </Text>
            <Pressable
              onPress={onNextMonth}
              hitSlop={10}
              disabled={!canNext || isBootstrapping}
            >
              <ChevronRight
                color={canNext ? '#ECFEFF' : 'rgba(236,254,255,0.35)'}
                size={26}
              />
            </Pressable>
          </View>
          <Text style={styles.heroLabel}>Total spent</Text>
          {isBootstrapping ? (
            <ActivityIndicator
              color="#ECFEFF"
              style={{ alignSelf: 'flex-start', marginTop: 8 }}
            />
          ) : (
            <Text style={styles.heroAmount}>
              {formatCurrency(summary.selectedMonthTotal)}
            </Text>
          )}
        </LinearGradient>

        <View style={styles.statRow}>
          <StatCard
            colors={colors}
            label="This year"
            value={
              isBootstrapping ? '…' : formatCurrency(summary.currentYearTotal)
            }
          />
          <StatCard
            colors={colors}
            label="All time"
            value={
              isBootstrapping ? '…' : formatCurrency(summary.overallTotal)
            }
          />
        </View>

        <UpcomingBillsCard
          colors={colors}
          occurrences={upcomingBills}
          onOpenBill={onOpenBill}
          onOpenBillsTab={onOpenBillsTab}
        />

        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.ink }]}>
            Spending breakdown
          </Text>
          {isBootstrapping ? (
            <ActivityIndicator
              color={colors.primary}
              style={{ marginTop: 16, marginBottom: 8 }}
            />
          ) : methodItems.length === 0 ? (
            <Text style={{ color: colors.inkMuted, marginTop: 8 }}>
              No spends this month yet.
            </Text>
          ) : (
            <View style={styles.methodLayout}>
              <MethodRing items={methodItems} colors={colors} size={210} />
              <View style={styles.methodList}>
                {methodItems.map(item => (
                  <MethodRow
                    key={item.label}
                    item={item}
                    total={methodTotal}
                    colors={colors}
                    selected={selectedCategory === item.label}
                    onPress={() => toggleCategory(item.label)}
                  />
                ))}
              </View>
            </View>
          )}
          {selectedCategory ? (
            <Pressable
              onPress={() => onUpdateFilters({ category: null })}
              hitSlop={8}
              style={{ marginTop: 10 }}
            >
              <Text style={{ color: colors.primary, fontWeight: '700' }}>
                Show all categories
              </Text>
            </Pressable>
          ) : null}
        </View>

        {state.lowConfidenceCount > 0 ? (
          <Pressable
            onPress={onOpenConfidenceReview}
            style={[
              styles.dataBadge,
              { borderColor: colors.primary, backgroundColor: colors.primarySoft },
            ]}
          >
            <Text style={{ color: colors.primary, fontWeight: '700' }}>
              {state.lowConfidenceCount} SMS need review
            </Text>
          </Pressable>
        ) : null}

        {categoryBudgetRows.length > 0 ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.cardTitle, { color: colors.ink }]}>
              Category budgets
            </Text>
            {categoryBudgetRows.map(row => {
              const pct = Math.min(100, (row.spent / row.amount) * 100);
              return (
                <View key={row.categoryLabel} style={{ marginTop: 10 }}>
                  <View style={styles.methodRowHeader}>
                    <Text style={{ color: colors.ink, fontWeight: '700', flex: 1 }}>
                      {row.categoryLabel}
                    </Text>
                    <Text style={{ color: colors.inkMuted, fontSize: 12 }}>
                      {formatCurrency(row.spent)} / {formatCurrency(row.amount)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.methodTrack,
                      { backgroundColor: colors.ringTrack },
                    ]}
                  >
                    <View
                      style={[
                        styles.methodProgress,
                        {
                          backgroundColor:
                            pct >= 100 ? colors.danger : colors.primary,
                          width: `${pct}%`,
                        },
                      ]}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.ink }]}>Months</Text>
          {summary.monthlySpends.length === 0 ? (
            <Text style={{ color: colors.inkMuted, marginTop: 8 }}>
              Pull to refresh once SMS permission is granted.
            </Text>
          ) : (
            summary.monthlySpends.slice(0, 8).map(month => (
              <MonthRow
                key={month.yearMonth}
                item={month}
                selected={month.yearMonth === summary.selectedMonth}
                colors={colors}
                onPress={() => onSelectMonth(month.yearMonth)}
              />
            ))
          )}
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              marginBottom: 0,
            },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.ink }]}>
            Recent in {formatMonthChip(summary.selectedMonth)}
            {selectedCategory ? ` · ${selectedCategory}` : ''}
          </Text>
          {isBootstrapping ? (
            <ActivityIndicator
              color={colors.primary}
              style={{ marginTop: 16, marginBottom: 8 }}
            />
          ) : transactions.length === 0 ? (
            <Text style={{ color: colors.inkMuted, marginTop: 8 }}>
              {selectedCategory
                ? `No ${selectedCategory} transactions this month.`
                : 'No transactions this month.'}
            </Text>
          ) : null}
        </View>
      </View>
    ),
    [
      canNext,
      categoryBudgetRows,
      colors,
      errorMessage,
      isBootstrapping,
      isRefreshing,
      methodItems,
      methodTotal,
      onFullRescan,
      onNextMonth,
      onOpenBill,
      onOpenBillsTab,
      onOpenConfidenceReview,
      onOpenInsights,
      onPrevMonth,
      onRefresh,
      onRequestPermission,
      onSelectMonth,
      onUpdateFilters,
      selectedCategory,
      showPermissionPrompt,
      toggleCategory,
      state.hasSmsPermission,
      state.isDemo,
      state.lowConfidenceCount,
      state.smsSupported,
      summary.currentYearTotal,
      summary.monthlySpends,
      summary.overallTotal,
      summary.selectedMonth,
      summary.selectedMonthTotal,
      transactions.length,
      upcomingBills,
    ],
  );

  const renderItem = useCallback(
    ({ item }: { item: ExpenseTransaction }) => (
      <View
        style={[
          styles.txnCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <TxnRow
          txn={item}
          colors={colors}
          onRemind={onRemind}
          onCategorize={onCategorize}
          onOpenMore={setMoreTransaction}
          isLent={state.lentTransactionIds.has(item.id)}
        />
      </View>
    ),
    [colors, onCategorize, onRemind, state.lentTransactionIds],
  );

  return (
    <View style={{ flex: 1 }}>
      <LegendList
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={styles.content}
        data={isBootstrapping ? [] : transactions}
        keyExtractor={item => String(item.id)}
        renderItem={renderItem}
        ListHeaderComponent={ListHeader}
        estimatedItemSize={72}
        recycleItems
        extraData={`${summary.selectedMonth}:${state.dataRevision}:${isBootstrapping}:${state.lentTransactionIds.size}:${selectedCategory ?? ''}`}
      />
      <TransactionMoreSheet
        visible={moreTransaction != null}
        transaction={moreTransaction}
        colors={colors}
        canMarkAsLent={
          !state.isDemo && moreTransaction?.type === 'EXPENSE'
        }
        isLent={
          moreTransaction != null &&
          state.lentTransactionIds.has(moreTransaction.id)
        }
        onClose={() => setMoreTransaction(null)}
        onAddNote={() => {
          if (moreTransaction) onEditNote(moreTransaction);
        }}
        onExclude={() => {
          if (moreTransaction) onSetSpendStatus(moreTransaction.id, 'exclude');
        }}
        onReimburse={() => {
          if (moreTransaction) {
            onSetSpendStatus(moreTransaction.id, 'reimbursed');
          }
        }}
        onMarkAsLent={() => {
          if (moreTransaction) onMarkAsLent(moreTransaction);
        }}
        onDelete={
          moreTransaction?.source === 'MANUAL'
            ? () => onDeleteManualTransaction(moreTransaction.id)
            : undefined
        }
      />
    </View>
  );
}

function StatCard({
  colors,
  label,
  value,
}: {
  colors: AppColors;
  label: string;
  value: string;
}) {
  return (
    <View
      style={[
        styles.statCard,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.statLabel, { color: colors.inkMuted }]}>{label}</Text>
      <Text style={[styles.statValue, { color: colors.ink }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function MethodRow({
  item,
  total,
  colors,
  selected,
  onPress,
}: {
  item: MethodSpend;
  total: number;
  colors: AppColors;
  selected: boolean;
  onPress: () => void;
}) {
  const percentage = total > 0 ? (item.total / total) * 100 : 0;
  const color = spendColor(item.label, item.method);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`Filter by ${item.label}`}
      style={[
        styles.methodRow,
        selected && {
          backgroundColor: colors.primarySoft,
          borderRadius: 12,
          paddingHorizontal: 8,
          marginHorizontal: -8,
        },
      ]}
    >
      <View style={styles.methodRowHeader}>
        <View style={[styles.methodDot, { backgroundColor: color }]} />
        <View style={styles.methodName}>
          <Text style={[styles.methodLabel, { color: colors.ink }]}>
            {item.label}
          </Text>
          <Text style={[styles.methodCount, { color: colors.inkFaint }]}>
            {item.transactionCount}{' '}
            {item.transactionCount === 1 ? 'transaction' : 'transactions'}
          </Text>
        </View>
        <Text style={[styles.methodAmount, { color: colors.ink }]}>
          {formatCurrency(item.total)}
        </Text>
      </View>
      <View style={[styles.methodTrack, { backgroundColor: colors.ringTrack }]}>
        <View
          style={[
            styles.methodProgress,
            {
              backgroundColor: color,
              width: `${percentage}%`,
            },
          ]}
        />
      </View>
    </Pressable>
  );
}

function MonthRow({
  item,
  selected,
  colors,
  onPress,
}: {
  item: MonthlySpend;
  selected: boolean;
  colors: AppColors;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.monthRow,
        selected && { backgroundColor: colors.primarySoft, borderRadius: 12 },
      ]}
    >
      <Text style={{ color: colors.ink, fontWeight: selected ? '700' : '500' }}>
        {formatMonthChip(item.yearMonth)}
      </Text>
      <Text style={{ color: colors.primary, fontWeight: '700' }}>
        {formatCurrency(item.total)}
      </Text>
    </Pressable>
  );
}

function TxnRow({
  txn,
  colors,
  onRemind,
  onCategorize,
  onOpenMore,
  isLent,
}: {
  txn: ExpenseTransaction;
  colors: AppColors;
  onRemind: (transaction: ExpenseTransaction) => void;
  onCategorize: (transaction: ExpenseTransaction) => void;
  onOpenMore: (transaction: ExpenseTransaction) => void;
  isLent: boolean;
}) {
  const status = txn.spendStatus ?? 'count';

  return (
    <View style={styles.txnRow}>
      <View style={[styles.dot, { backgroundColor: methodColor[txn.method] }]} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.ink, fontWeight: '700' }}>
          {displayTitle(txn)}
        </Text>
        <Text style={{ color: colors.inkMuted, fontSize: 12 }} numberOfLines={2}>
          {displaySummary(txn)}
        </Text>
        <View style={styles.badgeRow}>
          {txn.accountTag ? (
            <Text style={[styles.badge, { color: colors.inkFaint }]}>
              {txn.accountTag}
            </Text>
          ) : null}
          {status === 'exclude' ? (
            <Text style={[styles.badge, { color: colors.danger }]}>Excluded</Text>
          ) : null}
          {status === 'reimbursed' ? (
            <Text style={[styles.badge, { color: colors.income }]}>
              Reimbursed
            </Text>
          ) : null}
          {isLent ? (
            <Text style={[styles.badge, { color: colors.primary }]}>Lent</Text>
          ) : null}
          {txn.userNote ? (
            <Text style={[styles.badge, { color: colors.primary }]} numberOfLines={1}>
              Note: {txn.userNote}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        <Text
          style={{
            color: txn.type === 'INCOME' ? colors.income : colors.expense,
            fontWeight: '700',
          }}
        >
          {txn.type === 'INCOME' ? '+' : '-'}
          {formatCurrency(txn.amount)}
        </Text>
        <TransactionRowActions
          colors={colors}
          showRemind={canSetBillReminder(txn)}
          onRemind={() => onRemind(txn)}
          onCategorize={() => onCategorize(txn)}
          onOpenMore={() => onOpenMore(txn)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 120 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  brand: { fontSize: 32, fontWeight: '800', letterSpacing: -0.8 },
  subtitle: { marginTop: 2, fontSize: 13, fontWeight: '500' },
  headerActions: { flexDirection: 'row', gap: 8 },
  refreshBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: { marginBottom: 12, fontWeight: '600' },
  notice: { marginBottom: 14 },
  dataBadge: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 10,
  },
  fullRescan: {
    alignSelf: 'flex-end',
    marginBottom: 10,
    fontSize: 12,
    fontWeight: '700',
  },
  hero: {
    borderRadius: 28,
    padding: 22,
    marginBottom: 14,
  },
  heroNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroMonth: {
    color: '#F0FDFA',
    fontSize: 16,
    fontWeight: '700',
  },
  heroLabel: {
    marginTop: 22,
    color: 'rgba(240,253,250,0.75)',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  heroAmount: {
    marginTop: 4,
    color: '#ECFEFF',
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: -1,
  },
  statRow: { flexDirection: 'row', gap: 12, marginBottom: 14 },
  statCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  statLabel: { fontSize: 12, fontWeight: '600' },
  statValue: { marginTop: 6, fontSize: 16, fontWeight: '800' },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  cardTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  methodLayout: {
    marginTop: 14,
    alignItems: 'center',
    gap: 16,
  },
  methodList: { width: '100%', gap: 14 },
  methodRow: { width: '100%' },
  methodRowHeader: { flexDirection: 'row', alignItems: 'center' },
  methodDot: { width: 9, height: 9, borderRadius: 5, marginRight: 10 },
  methodName: { flex: 1 },
  methodLabel: { fontSize: 14, fontWeight: '700' },
  methodCount: { marginTop: 2, fontSize: 11 },
  methodAmount: { fontSize: 14, fontWeight: '800' },
  methodTrack: {
    height: 5,
    borderRadius: 3,
    marginTop: 7,
    overflow: 'hidden',
  },
  methodProgress: { height: 5, borderRadius: 3 },
  monthRow: {
    marginTop: 8,
    paddingVertical: 10,
    paddingHorizontal: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  txnCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 4,
    marginTop: 10,
  },
  txnRow: {
    marginTop: 8,
    marginBottom: 8,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  badge: { fontSize: 11, fontWeight: '700' },
});
