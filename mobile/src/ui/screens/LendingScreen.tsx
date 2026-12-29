import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import {
  LendingWithRepayments,
  LendingStatus,
} from '../../data/model/types';
import {
  DEFAULT_LENDING_QUERY,
  LendingQuery,
  LendingSortKey,
  LendingStatusFilter,
  applyLendingQuery,
} from '../../domain/lendingTotals';
import { formatCurrency } from '../formatters';
import { AppColors } from '../theme/tokens';

type Props = {
  colors: AppColors;
  lendings: LendingWithRepayments[];
  onAddCustom: () => void;
  onDeleteLending: (id: number) => void;
  onAddRepayment: (lending: LendingWithRepayments) => void;
  onDeleteRepayment: (id: number) => void;
};

export function LendingScreen({
  colors,
  lendings,
  onAddCustom,
  onDeleteLending,
  onAddRepayment,
  onDeleteRepayment,
}: Props) {
  const [query, setQuery] = useState<LendingQuery>(DEFAULT_LENDING_QUERY);
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const totals = useMemo(() => {
    return lendings.reduce(
      (acc, item) => {
        acc.lent += item.amount;
        acc.received += item.receivedTotal;
        acc.outstanding += item.outstanding;
        return acc;
      },
      { lent: 0, received: 0, outstanding: 0 },
    );
  }, [lendings]);

  const visible = useMemo(
    () => applyLendingQuery(lendings, query),
    [lendings, query],
  );
  const filtersActive = query.search.trim().length > 0 || query.month != null;

  const updateQuery = (patch: Partial<LendingQuery>) => {
    setQuery(prev => ({ ...prev, ...patch }));
  };

  const confirmDelete = (lending: LendingWithRepayments) => {
    Alert.alert(
      'Delete lending',
      `Remove ${lending.personName}'s lending of ${formatCurrency(lending.amount)}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => onDeleteLending(lending.id),
        },
      ],
    );
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      <View style={styles.header}>
        <View>
          <Text style={[styles.heading, { color: colors.ink }]}>Lending</Text>
          <Text style={[styles.sub, { color: colors.inkMuted }]}>
            Money lent and repayments received
          </Text>
        </View>
        <Pressable
          onPress={onAddCustom}
          style={[styles.addBtn, { backgroundColor: colors.primary }]}
        >
          <Plus color="#fff" size={18} />
          <Text style={styles.addBtnText}>Add</Text>
        </Pressable>
      </View>

      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={styles.statRow}>
          <SummaryStat
            label="Lent"
            value={formatCurrency(totals.lent)}
            color={colors.ink}
            muted={colors.inkMuted}
          />
          <SummaryStat
            label="Received"
            value={formatCurrency(totals.received)}
            color={colors.income}
            muted={colors.inkMuted}
          />
          <SummaryStat
            label="Outstanding"
            value={formatCurrency(totals.outstanding)}
            color={colors.expense}
            muted={colors.inkMuted}
          />
        </View>
        {filtersActive ? (
          <Text style={[styles.showing, { color: colors.inkMuted }]}>
            Showing {visible.length} of {lendings.length}
          </Text>
        ) : null}
      </View>

      <View
        style={[
          styles.searchBox,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <Search color={colors.inkFaint} size={16} />
        <TextInput
          value={query.search}
          onChangeText={search => updateQuery({ search })}
          placeholder="Search by name"
          placeholderTextColor={colors.inkFaint}
          autoCapitalize="words"
          autoCorrect={false}
          style={[styles.searchInput, { color: colors.ink }]}
        />
        {query.search.length > 0 ? (
          <Pressable onPress={() => updateQuery({ search: '' })} hitSlop={8}>
            <X color={colors.inkMuted} size={16} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.sortRow}>
        {([
          { id: 'date' as const, label: 'Newest' },
          { id: 'lent' as const, label: 'Lent' },
          { id: 'outstanding' as const, label: 'Outstanding' },
        ] satisfies Array<{ id: LendingSortKey; label: string }>).map(item => (
          <Chip
            key={item.id}
            label={item.label}
            active={query.sortKey === item.id}
            colors={colors}
            onPress={() => updateQuery({ sortKey: item.id })}
          />
        ))}
        {query.sortKey !== 'date' ? (
          <Pressable
            onPress={() =>
              updateQuery({
                direction: query.direction === 'desc' ? 'asc' : 'desc',
              })
            }
            style={[
              styles.sortToggle,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            accessibilityLabel={
              query.direction === 'desc'
                ? 'Sort high to low'
                : 'Sort low to high'
            }
          >
            {query.direction === 'desc' ? (
              <ArrowDownWideNarrow color={colors.ink} size={16} />
            ) : (
              <ArrowUpNarrowWide color={colors.ink} size={16} />
            )}
          </Pressable>
        ) : null}
      </View>

      <View style={styles.filterRow}>
        {([
          { id: 'open' as const, label: 'Open' },
          { id: 'settled' as const, label: 'Settled' },
          { id: 'all' as const, label: 'All' },
        ] satisfies Array<{ id: LendingStatusFilter; label: string }>).map(
          item => (
            <Chip
              key={item.id}
              label={item.label}
              active={query.status === item.id}
              colors={colors}
              onPress={() => updateQuery({ status: item.id })}
            />
          ),
        )}
      </View>

      {visible.length === 0 ? (
        <Text style={{ color: colors.inkMuted, marginTop: 16 }}>
          {lendings.length === 0
            ? 'No lendings yet. Mark a transaction as lent or add one here.'
            : filtersActive
              ? 'No lendings match your search.'
              : 'No lendings in this filter.'}
        </Text>
      ) : (
        visible.map(lending => {
          const expanded = expandedId === lending.id;
          const progress =
            lending.amount > 0
              ? Math.min(1, lending.receivedTotal / lending.amount)
              : 0;
          return (
            <Pressable
              key={lending.id}
              onPress={() => setExpandedId(expanded ? null : lending.id)}
              onLongPress={() => confirmDelete(lending)}
              style={[
                styles.card,
                styles.lendingCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.lendingHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.ink, fontWeight: '800', fontSize: 16 }}>
                    {lending.personName}
                  </Text>
                  <Text style={{ color: colors.inkMuted, fontSize: 12, marginTop: 2 }}>
                    {new Date(lending.lentAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                    {lending.transactionId != null ? ' · From transaction' : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <Text style={{ color: colors.ink, fontWeight: '800' }}>
                    {formatCurrency(lending.amount)}
                  </Text>
                  <StatusBadge colors={colors} status={lending.status} />
                </View>
              </View>

              <View
                style={[styles.track, { backgroundColor: colors.ringTrack }]}
              >
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${progress * 100}%`,
                      backgroundColor:
                        lending.status === 'settled'
                          ? colors.income
                          : colors.primary,
                    },
                  ]}
                />
              </View>
              <Text style={{ color: colors.inkMuted, fontSize: 12, marginTop: 6 }}>
                Received {formatCurrency(lending.receivedTotal)} · Outstanding{' '}
                {formatCurrency(lending.outstanding)}
              </Text>
              {lending.note ? (
                <Text style={{ color: colors.inkFaint, fontSize: 12, marginTop: 4 }}>
                  {lending.note}
                </Text>
              ) : null}

              {expanded ? (
                <View style={styles.expanded}>
                  {lending.repayments.length === 0 ? (
                    <Text style={{ color: colors.inkMuted, fontSize: 13 }}>
                      No repayments yet.
                    </Text>
                  ) : (
                    lending.repayments.map(repayment => (
                      <View key={repayment.id} style={styles.repayRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.ink, fontWeight: '700' }}>
                            {formatCurrency(repayment.amount)}
                          </Text>
                          <Text style={{ color: colors.inkMuted, fontSize: 12 }}>
                            {new Date(repayment.receivedAt).toLocaleDateString(
                              'en-IN',
                              {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              },
                            )}
                            {repayment.note ? ` · ${repayment.note}` : ''}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => onDeleteRepayment(repayment.id)}
                          hitSlop={8}
                        >
                          <Trash2 color={colors.danger} size={16} />
                        </Pressable>
                      </View>
                    ))
                  )}
                  <View style={styles.expandedActions}>
                    <Pressable
                      onPress={() => onAddRepayment(lending)}
                      style={[
                        styles.actionBtn,
                        { backgroundColor: colors.primarySoft },
                      ]}
                    >
                      <Text style={{ color: colors.primary, fontWeight: '700' }}>
                        Add repayment
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => confirmDelete(lending)}
                      style={styles.iconBtn}
                    >
                      <Trash2 color={colors.danger} size={16} />
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

function Chip({
  label,
  active,
  colors,
  onPress,
}: {
  label: string;
  active: boolean;
  colors: AppColors;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.filterChip,
        {
          backgroundColor: active ? colors.primary : colors.surface,
          borderColor: active ? colors.primary : colors.border,
        },
      ]}
    >
      <Text
        style={{
          color: active ? '#fff' : colors.inkMuted,
          fontWeight: '700',
          fontSize: 12,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function SummaryStat({
  label,
  value,
  color,
  muted,
}: {
  label: string;
  value: string;
  color: string;
  muted: string;
}) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: muted, fontSize: 12, fontWeight: '600' }}>
        {label}
      </Text>
      <Text style={{ color, fontSize: 15, fontWeight: '800', marginTop: 4 }}>
        {value}
      </Text>
    </View>
  );
}

function StatusBadge({
  colors,
  status,
}: {
  colors: AppColors;
  status: LendingStatus;
}) {
  const label =
    status === 'settled' ? 'Settled' : status === 'partial' ? 'Partial' : 'Open';
  const color =
    status === 'settled'
      ? colors.income
      : status === 'partial'
        ? colors.primary
        : colors.inkMuted;
  return (
    <Text style={{ color, fontSize: 11, fontWeight: '700' }}>{label}</Text>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 140 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  heading: { fontSize: 30, fontWeight: '800' },
  sub: { marginTop: 4 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  addBtnText: { color: '#fff', fontWeight: '700' },
  card: { borderWidth: 1, borderRadius: 20, padding: 16 },
  lendingCard: { marginTop: 12 },
  statRow: { flexDirection: 'row', gap: 10 },
  showing: { marginTop: 10, fontSize: 12, fontWeight: '600' },
  searchBox: {
    marginTop: 14,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 8 },
  sortRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  sortToggle: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  lendingHeader: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  track: {
    height: 6,
    borderRadius: 99,
    overflow: 'hidden',
    marginTop: 12,
  },
  fill: { height: '100%', borderRadius: 99 },
  expanded: { marginTop: 14, gap: 10 },
  repayRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  expandedActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  actionBtn: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  iconBtn: { padding: 8 },
});
