import React, { useCallback, useMemo, useState } from 'react';
import {
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
} from 'react-native';
import { LegendList } from '@legendapp/list/react-native';
import LinearGradient from 'react-native-linear-gradient';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
} from 'lucide-react-native';
import {
  ExpenseTransaction,
  PaymentMethod,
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
import { formatCurrency, formatDayLong, formatMonth } from '../formatters';
import { AppColors, methodColor } from '../theme/tokens';
import { TransactionMoreSheet } from '../components/TransactionMoreSheet';
import { TransactionRowActions } from '../components/TransactionRowActions';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type DayHeaderRow = {
  kind: 'dayHeader';
  id: string;
  date: string;
  expense: number;
};

type TxnListRow = {
  kind: 'transaction';
  id: string;
  txn: ExpenseTransaction;
};

type CalendarRow = DayHeaderRow | TxnListRow;

type Props = {
  state: ExpenseUiState;
  colors: AppColors;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onDeleteManualTransaction: (id: number) => void;
  onRemind: (transaction: ExpenseTransaction) => void;
  onCategorize: (transaction: ExpenseTransaction) => void;
  onEditNote: (transaction: ExpenseTransaction) => void;
  onSetSpendStatus: (id: number, status: SpendStatus) => void;
  onMarkAsLent: (transaction: ExpenseTransaction) => void;
  onUpdateFilters: (update: Partial<TransactionFilters>) => void;
  onClearFilters: () => void;
};

const METHOD_FILTERS: Array<{ id: PaymentMethod | null; label: string }> = [
  { id: null, label: 'All' },
  { id: 'UPI', label: 'UPI' },
  { id: 'DEBIT_CARD', label: 'Debit' },
  { id: 'CREDIT_CARD', label: 'Credit' },
  { id: 'OTHER', label: 'Other' },
];

export function CalendarScreen({
  state,
  colors,
  onPrevMonth,
  onNextMonth,
  onDeleteManualTransaction,
  onRemind,
  onCategorize,
  onEditNote,
  onSetSpendStatus,
  onMarkAsLent,
  onUpdateFilters,
  onClearFilters,
}: Props) {
  const [moreTransaction, setMoreTransaction] =
    useState<ExpenseTransaction | null>(null);
  const { summary, filters, filteredTransactions } = state;
  const canNext = canGoNextMonth(summary.selectedMonth);
  const net = summary.selectedMonthIncome - summary.selectedMonthExpense;
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());

  const hasActiveFilters =
    Boolean(filters.query.trim()) ||
    filters.method != null ||
    filters.category != null ||
    filters.spendStatus != null ||
    filters.accountTag != null;

  const accountTags = useMemo(() => {
    const tags = new Set<string>();
    for (const txn of summary.selectedMonthTransactions) {
      if (txn.accountTag) tags.add(txn.accountTag);
    }
    return [...tags].sort();
  }, [summary.selectedMonthTransactions]);

  const filteredIds = useMemo(
    () => new Set(filteredTransactions.map(txn => txn.id)),
    [filteredTransactions],
  );

  const rows = useMemo<CalendarRow[]>(() => {
    const next: CalendarRow[] = [];
    for (const day of summary.selectedMonthDays) {
      const dayTxns = hasActiveFilters
        ? day.transactions.filter(txn => filteredIds.has(txn.id))
        : day.transactions;
      if (dayTxns.length === 0) continue;
      const dayExpense = dayTxns
        .filter(
          txn =>
            txn.type === 'EXPENSE' &&
            !txn.ignored &&
            (txn.spendStatus ?? 'count') === 'count',
        )
        .reduce((sum, txn) => sum + txn.amount, 0);
      next.push({
        kind: 'dayHeader',
        id: `day-${day.date}`,
        date: day.date,
        expense: hasActiveFilters ? dayExpense : day.expense,
      });
      for (const txn of dayTxns) {
        next.push({
          kind: 'transaction',
          id: `txn-${txn.id}`,
          txn,
        });
      }
    }
    return next;
  }, [filteredIds, hasActiveFilters, summary.selectedMonthDays]);

  const toggleExpanded = useCallback((id: number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const ListHeader = useMemo(
    () => (
      <View>
        <View style={styles.nav}>
          <Pressable onPress={onPrevMonth} hitSlop={10}>
            <ChevronLeft color={colors.ink} size={26} />
          </Pressable>
          <Text style={[styles.monthTitle, { color: colors.ink }]}>
            {formatMonth(summary.selectedMonth)}
          </Text>
          <Pressable onPress={onNextMonth} hitSlop={10} disabled={!canNext}>
            <ChevronRight
              color={canNext ? colors.ink : colors.inkFaint}
              size={26}
            />
          </Pressable>
        </View>

        <LinearGradient
          colors={[colors.heroStart, colors.heroEnd]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <Text style={styles.heroEyebrow}>Total spent</Text>
          <Text style={styles.heroAmount}>
            {formatCurrency(summary.selectedMonthExpense)}
          </Text>
          <View style={styles.miniRow}>
            <MiniStat
              label="Income"
              value={formatCurrency(summary.selectedMonthIncome)}
            />
            <MiniStat label="Net" value={formatCurrency(net)} />
          </View>
        </LinearGradient>

        <View
          style={[
            styles.searchCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.searchTitle, { color: colors.ink }]}>Search</Text>
          <TextInput
            value={filters.query}
            onChangeText={query => onUpdateFilters({ query })}
            placeholder="Merchant, amount, note…"
            placeholderTextColor={colors.inkFaint}
            style={[
              styles.searchInput,
              {
                color: colors.ink,
                borderColor: colors.border,
                backgroundColor: colors.background,
              },
            ]}
          />
          <View style={styles.chipRow}>
            {METHOD_FILTERS.map(item => (
              <FilterChip
                key={item.label}
                label={item.label}
                selected={filters.method === item.id}
                colors={colors}
                onPress={() => onUpdateFilters({ method: item.id })}
              />
            ))}
          </View>
          <View style={styles.chipRow}>
            {(
              [
                { id: null, label: 'Any status' },
                { id: 'count' as SpendStatus, label: 'Counted' },
                { id: 'exclude' as SpendStatus, label: 'Excluded' },
                { id: 'reimbursed' as SpendStatus, label: 'Reimbursed' },
              ] as const
            ).map(item => (
              <FilterChip
                key={item.label}
                label={item.label}
                selected={filters.spendStatus === item.id}
                colors={colors}
                onPress={() => onUpdateFilters({ spendStatus: item.id })}
              />
            ))}
          </View>
          {accountTags.length > 0 ? (
            <View style={styles.chipRow}>
              <FilterChip
                label="All accounts"
                selected={filters.accountTag == null}
                colors={colors}
                onPress={() => onUpdateFilters({ accountTag: null })}
              />
              {accountTags.map(tag => (
                <FilterChip
                  key={tag}
                  label={tag}
                  selected={filters.accountTag === tag}
                  colors={colors}
                  onPress={() => onUpdateFilters({ accountTag: tag })}
                />
              ))}
            </View>
          ) : null}
          {hasActiveFilters ? (
            <Pressable onPress={onClearFilters}>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>
                Clear filters
              </Text>
            </Pressable>
          ) : null}
        </View>

        {rows.length === 0 ? (
          <View
            style={[
              styles.empty,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={{ color: colors.inkMuted, textAlign: 'center' }}>
              {hasActiveFilters
                ? 'No transactions match filters.'
                : 'No transactions this month. Tap + to add one.'}
            </Text>
          </View>
        ) : null}
      </View>
    ),
    [
      accountTags,
      canNext,
      colors,
      filters,
      hasActiveFilters,
      net,
      onClearFilters,
      onNextMonth,
      onPrevMonth,
      onUpdateFilters,
      rows.length,
      summary.selectedMonth,
      summary.selectedMonthExpense,
      summary.selectedMonthIncome,
    ],
  );

  const renderItem = useCallback(
    ({ item }: { item: CalendarRow }) => {
      if (item.kind === 'dayHeader') {
        return (
          <View
            style={[
              styles.dayHeaderCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.dayTitle, { color: colors.ink }]}>
              {formatDayLong(item.date)}
            </Text>
            <Text style={[styles.dayTotal, { color: colors.primary }]}>
              {formatCurrency(item.expense)}
            </Text>
          </View>
        );
      }

      const expanded = expandedIds.has(item.txn.id);
      return (
        <View
          style={[
            styles.txnCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <DayTxnRow
            txn={item.txn}
            colors={colors}
            expanded={expanded}
            onToggle={() => toggleExpanded(item.txn.id)}
            onRemind={onRemind}
            onCategorize={onCategorize}
            onOpenMore={setMoreTransaction}
            isLent={state.lentTransactionIds.has(item.txn.id)}
          />
        </View>
      );
    },
    [
      colors,
      expandedIds,
      onCategorize,
      onRemind,
      state.lentTransactionIds,
      toggleExpanded,
    ],
  );

  return (
    <View style={{ flex: 1 }}>
      <LegendList
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={styles.content}
        data={rows}
        keyExtractor={item => item.id}
        getItemType={item => item.kind}
        renderItem={renderItem}
        ListHeaderComponent={ListHeader}
        estimatedItemSize={64}
        recycleItems
        extraData={`${summary.selectedMonth}:${state.dataRevision}:${expandedIds.size}:${filters.query}:${filters.method}:${filters.spendStatus}:${filters.accountTag}:${state.lentTransactionIds.size}`}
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

function FilterChip({
  label,
  selected,
  colors,
  onPress,
}: {
  label: string;
  selected: boolean;
  colors: AppColors;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.filterChip,
        {
          borderColor: selected ? colors.primary : colors.border,
          backgroundColor: selected ? colors.primarySoft : colors.background,
        },
      ]}
    >
      <Text style={{ color: selected ? colors.primary : colors.inkMuted }}>
        {label}
      </Text>
    </Pressable>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.miniLabel}>{label}</Text>
      <Text style={styles.miniValue}>{value}</Text>
    </View>
  );
}

function DayTxnRow({
  txn,
  colors,
  expanded,
  onToggle,
  onRemind,
  onCategorize,
  onOpenMore,
  isLent,
}: {
  txn: ExpenseTransaction;
  colors: AppColors;
  expanded: boolean;
  onToggle: () => void;
  onRemind: (transaction: ExpenseTransaction) => void;
  onCategorize: (transaction: ExpenseTransaction) => void;
  onOpenMore: (transaction: ExpenseTransaction) => void;
  isLent: boolean;
}) {
  return (
    <Pressable onPress={onToggle} style={styles.txnRow}>
      <View style={[styles.dot, { backgroundColor: methodColor[txn.method] }]} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.inkMuted, fontWeight: '700', fontSize: 12 }}>
          {displayTitle(txn)}
        </Text>
        <Text
          style={{ color: colors.ink, marginTop: 2 }}
          numberOfLines={expanded ? undefined : 2}
        >
          {displaySummary(txn)}
        </Text>
        {isLent ? (
          <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700', marginTop: 4 }}>
            Lent
          </Text>
        ) : null}
        {expanded ? (
          <Text
            style={{
              marginTop: 8,
              color: txn.type === 'INCOME' ? colors.income : colors.primary,
              fontWeight: '800',
              fontSize: 16,
            }}
          >
            {formatCurrency(txn.amount)}
          </Text>
        ) : null}
      </View>
      <TransactionRowActions
        colors={colors}
        showRemind={canSetBillReminder(txn)}
        onRemind={() => onRemind(txn)}
        onCategorize={() => onCategorize(txn)}
        onOpenMore={() => onOpenMore(txn)}
      />
      {expanded ? (
        <ChevronUp color={colors.inkFaint} size={18} />
      ) : (
        <ChevronDown color={colors.inkFaint} size={18} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 140 },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  monthTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  hero: {
    borderRadius: 28,
    padding: 22,
    marginBottom: 16,
  },
  heroEyebrow: {
    color: 'rgba(240,253,250,0.75)',
    fontWeight: '600',
    fontSize: 13,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  heroAmount: {
    marginTop: 4,
    color: '#ECFEFF',
    fontSize: 38,
    fontWeight: '800',
    letterSpacing: -1,
  },
  miniRow: { flexDirection: 'row', gap: 24, marginTop: 18 },
  miniLabel: { color: 'rgba(240,253,250,0.7)', fontSize: 12, fontWeight: '600' },
  miniValue: { color: '#F0FDFA', marginTop: 4, fontSize: 16, fontWeight: '700' },
  searchCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
    gap: 4,
  },
  searchTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  searchInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 10,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  filterChip: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  empty: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 28,
  },
  dayHeaderCard: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dayTitle: { fontWeight: '800', fontSize: 15 },
  dayTotal: { fontWeight: '800', fontSize: 15 },
  txnCard: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    paddingHorizontal: 16,
  },
  txnRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    paddingVertical: 10,
  },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
});
