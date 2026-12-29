import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { X } from 'lucide-react-native';
import { ExpenseUiState } from '../../hooks/useExpenseStore';
import { RecurringCandidate } from '../../domain/recurringDetector';
import {
  MerchantSpend,
  UnusualSpend,
} from '../../domain/spendInsights';
import { formatCurrency, formatMonthChip } from '../formatters';
import { AppColors } from '../theme/tokens';

type InsightsPayload = {
  recurring: RecurringCandidate[];
  merchants: MerchantSpend[];
  mom: number | null;
  unusual: UnusualSpend;
};

type Props = {
  state: ExpenseUiState;
  colors: AppColors;
  loadInsights: () => Promise<InsightsPayload>;
  onClose?: () => void;
};

export function InsightsScreen({
  state,
  colors,
  loadInsights,
  onClose,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<InsightsPayload | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setData(await loadInsights());
    } finally {
      setLoading(false);
    }
  }, [loadInsights]);

  useEffect(() => {
    refresh();
  }, [refresh, state.dataRevision, state.selectedMonth]);

  const months = state.summary.monthlySpends.slice(0, 6);
  const maxMonth = Math.max(...months.map(item => item.total), 1);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.heading, { color: colors.ink }]}>Insights</Text>
          <Text style={[styles.sub, { color: colors.inkMuted }]}>
            Trends, merchants, and recurring spend
          </Text>
        </View>
        {onClose ? (
          <Pressable
            onPress={onClose}
            accessibilityLabel="Close insights"
            style={[
              styles.closeBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <X color={colors.ink} size={18} />
          </Pressable>
        ) : null}
      </View>

      {loading && !data ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
      ) : null}

      <Text style={[styles.section, { color: colors.inkMuted }]}>Trends</Text>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        {data?.mom != null ? (
          <Text style={{ color: colors.ink, fontWeight: '700', marginBottom: 10 }}>
            MoM {data.mom >= 0 ? '+' : ''}
            {data.mom.toFixed(0)}% vs prior month
          </Text>
        ) : (
          <Text style={{ color: colors.inkMuted, marginBottom: 10 }}>
            Need two months of data for MoM change.
          </Text>
        )}
        {months.length === 0 ? (
          <Text style={{ color: colors.inkMuted }}>No monthly history yet.</Text>
        ) : (
          [...months].reverse().map(month => (
            <View key={month.yearMonth} style={styles.barRow}>
              <Text style={[styles.barLabel, { color: colors.inkMuted }]}>
                {formatMonthChip(month.yearMonth)}
              </Text>
              <View
                style={[styles.barTrack, { backgroundColor: colors.ringTrack }]}
              >
                <View
                  style={[
                    styles.barFill,
                    {
                      backgroundColor: colors.primary,
                      width: `${(month.total / maxMonth) * 100}%`,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.barValue, { color: colors.ink }]}>
                {formatCurrency(month.total)}
              </Text>
            </View>
          ))
        )}
      </View>

      <Text style={[styles.section, { color: colors.inkMuted }]}>Unusual</Text>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        {data?.unusual ? (
          <>
            <Text style={{ color: colors.ink }}>
              Today {formatCurrency(data.unusual.todaySpend)}
              {data.unusual.todayUnusual ? ' · unusually high' : ''}
            </Text>
            <Text style={{ color: colors.inkMuted, marginTop: 6 }}>
              This week {formatCurrency(data.unusual.weekSpend)} (avg week{' '}
              {formatCurrency(data.unusual.averageWeekly)})
            </Text>
          </>
        ) : (
          <Text style={{ color: colors.inkMuted }}>No unusual signals.</Text>
        )}
      </View>

      <Text style={[styles.section, { color: colors.inkMuted }]}>
        Top merchants
      </Text>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        {(data?.merchants ?? []).length === 0 ? (
          <Text style={{ color: colors.inkMuted }}>
            No merchants for {formatMonthChip(state.selectedMonth)}.
          </Text>
        ) : (
          data?.merchants.map(item => (
            <View key={item.key} style={styles.merchantRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.ink, fontWeight: '700' }}>
                  {item.label}
                </Text>
                <Text style={{ color: colors.inkFaint, fontSize: 12 }}>
                  {item.transactionCount} tx · {item.percent.toFixed(0)}%
                </Text>
              </View>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>
                {formatCurrency(item.total)}
              </Text>
            </View>
          ))
        )}
      </View>

      <Text style={[styles.section, { color: colors.inkMuted }]}>
        Recurring
      </Text>
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        {(data?.recurring ?? []).length === 0 ? (
          <Text style={{ color: colors.inkMuted }}>
            No recurring merchants detected in the last 90 days.
          </Text>
        ) : (
          data?.recurring.map(item => (
            <View key={item.fingerprint} style={styles.merchantRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.ink, fontWeight: '700' }}>
                  {item.label}
                </Text>
                <Text style={{ color: colors.inkFaint, fontSize: 12 }}>
                  {item.hitCount} times · avg {formatCurrency(item.averageAmount)}
                </Text>
              </View>
              <Text style={{ color: colors.inkMuted, fontSize: 11 }}>
                last{' '}
                {new Date(item.lastTimestampMillis).toLocaleDateString('en-IN')}
              </Text>
            </View>
          ))
        )}
      </View>

      <Pressable onPress={refresh} style={{ alignSelf: 'center', padding: 12 }}>
        <Text style={{ color: colors.primary, fontWeight: '700' }}>Refresh</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 140 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  closeBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: { fontSize: 30, fontWeight: '800' },
  sub: { marginTop: 4, marginBottom: 16 },
  section: {
    marginTop: 12,
    marginBottom: 8,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  card: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 8 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  barLabel: { width: 52, fontSize: 11, fontWeight: '600' },
  barTrack: { flex: 1, height: 8, borderRadius: 99, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 99 },
  barValue: { width: 72, textAlign: 'right', fontSize: 11, fontWeight: '700' },
  merchantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
});
