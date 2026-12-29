import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pencil, Trash2, X } from 'lucide-react-native';
import {
  Bill,
  BillPayment,
  BillSkip,
  ExpenseTransaction,
  displayTitle,
} from '../../data/model/types';
import { billHistory, scheduleLabel } from '../../domain/billSchedule';
import { formatCurrency, formatMonth } from '../formatters';
import { BillKindIcon } from '../screens/BillsScreen';
import { AppColors } from '../theme/tokens';

type Props = {
  visible: boolean;
  colors: AppColors;
  bill: Bill | null;
  payments: BillPayment[];
  skips: BillSkip[];
  loadTransactions: (ids: number[]) => Promise<ExpenseTransaction[]>;
  onClose: () => void;
  onEdit: (bill: Bill) => void;
  onDelete: (id: number) => void;
};

const MONTH_INITIAL = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const CHART_HEIGHT = 96;

export function BillDetailModal({
  visible,
  colors,
  bill,
  payments,
  skips,
  loadTransactions,
  onClose,
  onEdit,
  onDelete,
}: Props) {
  const insets = useSafeAreaInsets();
  const [linked, setLinked] = useState<Map<number, ExpenseTransaction>>(
    new Map(),
  );

  const ownPayments = useMemo(
    () =>
      bill
        ? payments
            .filter(payment => payment.billId === bill.id)
            .sort((a, b) => b.yearMonth.localeCompare(a.yearMonth))
        : [],
    [bill, payments],
  );

  const history = useMemo(
    () => (bill ? billHistory(bill, payments, skips) : null),
    [bill, payments, skips],
  );

  useEffect(() => {
    if (!visible) return;
    const ids = ownPayments
      .map(payment => payment.transactionId)
      .filter((id): id is number => id != null);
    if (ids.length === 0) {
      setLinked(new Map());
      return;
    }
    let active = true;
    loadTransactions(ids)
      .then(rows => {
        if (active) setLinked(new Map(rows.map(txn => [txn.id, txn])));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [loadTransactions, ownPayments, visible]);

  const maxAmount = Math.max(
    1,
    ...(history?.months.map(month => month.amount ?? 0) ?? []),
  );

  const confirmDelete = () => {
    if (!bill) return;
    Alert.alert('Delete bill', `Delete ${bill.title} and its payment history?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          onDelete(bill.id);
          onClose();
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.root,
          { backgroundColor: colors.background, paddingTop: insets.top },
        ]}
      >
        {bill && history ? (
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.header}>
              <View
                style={[styles.kindIcon, { backgroundColor: colors.primarySoft }]}
              >
                <BillKindIcon kind={bill.kind} color={colors.primary} size={22} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: colors.ink }]}>
                  {bill.title}
                </Text>
                <Text style={{ color: colors.inkMuted, marginTop: 2 }}>
                  {scheduleLabel(bill)}
                  {bill.active ? '' : ' · Paused'}
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                accessibilityLabel="Close history"
                style={[
                  styles.iconBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <X color={colors.ink} size={18} />
              </Pressable>
            </View>

            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.statRow}>
                <Stat
                  label="Avg (last 6)"
                  value={
                    history.averageLast6 != null
                      ? formatCurrency(Math.round(history.averageLast6))
                      : '—'
                  }
                  colors={colors}
                />
                <Stat
                  label="This year"
                  value={formatCurrency(history.yearTotal)}
                  colors={colors}
                />
                <Stat
                  label="Payments"
                  value={String(history.paymentCount)}
                  colors={colors}
                />
              </View>
            </View>

            <Text style={[styles.section, { color: colors.inkMuted }]}>
              Last 12 months
            </Text>
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.chart}>
                {history.months.map(month => {
                  const monthIndex = Number(month.yearMonth.slice(5, 7)) - 1;
                  const height =
                    month.amount != null
                      ? Math.max(4, (month.amount / maxAmount) * CHART_HEIGHT)
                      : 0;
                  return (
                    <View key={month.yearMonth} style={styles.chartCol}>
                      <View style={[styles.chartTrack, { height: CHART_HEIGHT }]}>
                        {month.skipped ? (
                          <Text style={[styles.skipMark, { color: colors.inkFaint }]}>
                            –
                          </Text>
                        ) : (
                          <View
                            style={{
                              height,
                              width: '100%',
                              borderRadius: 6,
                              backgroundColor: month.due
                                ? colors.primary
                                : colors.ringTrack,
                            }}
                          />
                        )}
                      </View>
                      <Text
                        style={[
                          styles.chartLabel,
                          { color: month.due ? colors.inkMuted : colors.inkFaint },
                        ]}
                      >
                        {MONTH_INITIAL[monthIndex]}
                      </Text>
                    </View>
                  );
                })}
              </View>
              <Text style={{ color: colors.inkFaint, fontSize: 11, marginTop: 8 }}>
                Empty bars are unpaid months. A dash means skipped.
              </Text>
            </View>

            <Text style={[styles.section, { color: colors.inkMuted }]}>
              Payments
            </Text>
            {ownPayments.length === 0 ? (
              <Text style={{ color: colors.inkMuted }}>No payments yet.</Text>
            ) : (
              ownPayments.map(payment => {
                const txn =
                  payment.transactionId != null
                    ? linked.get(payment.transactionId)
                    : undefined;
                return (
                  <View
                    key={payment.id}
                    style={[
                      styles.card,
                      styles.paymentRow,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.ink, fontWeight: '700' }}>
                        {formatMonth(payment.yearMonth)}
                      </Text>
                      <Text style={{ color: colors.inkMuted, fontSize: 12, marginTop: 2 }}>
                        Paid{' '}
                        {new Date(payment.paidAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </Text>
                      {txn ? (
                        <Text
                          numberOfLines={1}
                          style={{ color: colors.primary, fontSize: 12, marginTop: 2 }}
                        >
                          Linked: {displayTitle(txn)}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={{ color: colors.ink, fontWeight: '800' }}>
                      {formatCurrency(payment.amount)}
                    </Text>
                  </View>
                );
              })
            )}

            <View style={styles.actions}>
              <Pressable
                onPress={() => onEdit(bill)}
                style={[styles.actionBtn, { backgroundColor: colors.primarySoft }]}
              >
                <Pencil color={colors.primary} size={16} />
                <Text style={{ color: colors.primary, fontWeight: '700' }}>
                  Edit
                </Text>
              </Pressable>
              <Pressable
                onPress={confirmDelete}
                style={[styles.actionBtn, { borderColor: colors.border, borderWidth: 1 }]}
              >
                <Trash2 color={colors.danger} size={16} />
                <Text style={{ color: colors.danger, fontWeight: '700' }}>
                  Delete
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        ) : null}
      </View>
    </Modal>
  );
}

function Stat({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: AppColors;
}) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: colors.inkMuted, fontSize: 12, fontWeight: '600' }}>
        {label}
      </Text>
      <Text
        style={{ color: colors.ink, fontSize: 15, fontWeight: '800', marginTop: 4 }}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: 20, paddingBottom: 60 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  kindIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 24, fontWeight: '800' },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { borderWidth: 1, borderRadius: 20, padding: 16 },
  statRow: { flexDirection: 'row', gap: 10 },
  section: {
    marginTop: 20,
    marginBottom: 8,
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  chart: { flexDirection: 'row', gap: 6, alignItems: 'flex-end' },
  chartCol: { flex: 1, alignItems: 'center' },
  chartTrack: { width: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  chartLabel: { fontSize: 10, fontWeight: '700', marginTop: 6 },
  skipMark: { fontSize: 16, fontWeight: '800' },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  actions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
});
