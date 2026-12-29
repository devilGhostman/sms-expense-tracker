import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Flame,
  History,
  Home,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  Receipt,
  SkipForward,
  Trash2,
  Undo2,
  Zap,
} from 'lucide-react-native';
import {
  BILL_KIND_LABEL,
  Bill,
  BillKind,
  BillOccurrence,
  BillStatus,
} from '../../data/model/types';
import { scheduleLabel, yearMonthKey } from '../../domain/billSchedule';
import { formatCurrency, formatMonth } from '../formatters';
import { AppColors } from '../theme/tokens';

type Props = {
  colors: AppColors;
  bills: Bill[];
  occurrences: BillOccurrence[];
  selectedMonth: string;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onCurrentMonth: () => void;
  onAddBill: () => void;
  onEditBill: (bill: Bill) => void;
  onDeleteBill: (id: number) => void;
  onTogglePause: (bill: Bill) => void;
  onMarkPaid: (occurrence: BillOccurrence) => void;
  onUnmarkPaid: (billId: number, yearMonth: string) => void;
  onSkipMonth: (billId: number, yearMonth: string) => void;
  onUnskipMonth: (billId: number, yearMonth: string) => void;
  onOpenHistory: (bill: Bill) => void;
};

type ActionTarget = {
  bill: Bill;
  occurrence: BillOccurrence | null;
};

export function billStatusColor(colors: AppColors, status: BillStatus): string {
  if (status === 'paid') return colors.income;
  if (status === 'overdue') return colors.danger;
  if (status === 'dueSoon') return '#D97706';
  if (status === 'skipped') return colors.inkFaint;
  return colors.inkMuted;
}

export function BillKindIcon({
  kind,
  color,
  size = 18,
}: {
  kind: BillKind;
  color: string;
  size?: number;
}) {
  if (kind === 'electricity') return <Zap color={color} size={size} />;
  if (kind === 'gas') return <Flame color={color} size={size} />;
  if (kind === 'rent') return <Home color={color} size={size} />;
  if (kind === 'credit_card') return <CreditCard color={color} size={size} />;
  return <Receipt color={color} size={size} />;
}

export function formatDueDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function BillsScreen({
  colors,
  bills,
  occurrences,
  selectedMonth,
  onPrevMonth,
  onNextMonth,
  onCurrentMonth,
  onAddBill,
  onEditBill,
  onDeleteBill,
  onTogglePause,
  onMarkPaid,
  onUnmarkPaid,
  onSkipMonth,
  onUnskipMonth,
  onOpenHistory,
}: Props) {
  const [actionTarget, setActionTarget] = useState<ActionTarget | null>(null);
  const actionBill = actionTarget?.bill ?? null;
  const actionOccurrence = actionTarget?.occurrence ?? null;
  const isCurrentMonth = selectedMonth === yearMonthKey(new Date());

  const totals = useMemo(() => {
    return occurrences.reduce(
      (acc, item) => {
        if (item.skipped) return acc;
        if (item.payment) {
          acc.paid += item.payment.amount;
          acc.due += item.payment.amount;
        } else {
          acc.remaining += item.bill.amount ?? 0;
          acc.due += item.bill.amount ?? 0;
        }
        return acc;
      },
      { due: 0, paid: 0, remaining: 0 },
    );
  }, [occurrences]);

  const pausedBills = useMemo(() => bills.filter(bill => !bill.active), [bills]);

  const onPressOccurrence = (occurrence: BillOccurrence) => {
    if (occurrence.skipped) {
      Alert.alert(
        'Unskip month',
        `Bring back ${occurrence.bill.title} for ${formatMonth(occurrence.yearMonth)}?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Unskip',
            onPress: () =>
              onUnskipMonth(occurrence.bill.id, occurrence.yearMonth),
          },
        ],
      );
      return;
    }
    if (!occurrence.payment) {
      onMarkPaid(occurrence);
      return;
    }
    Alert.alert(
      'Undo payment',
      `Mark ${occurrence.bill.title} for ${formatMonth(occurrence.yearMonth)} as unpaid?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark unpaid',
          style: 'destructive',
          onPress: () =>
            onUnmarkPaid(occurrence.bill.id, occurrence.yearMonth),
        },
      ],
    );
  };

  const confirmDelete = (bill: Bill) => {
    Alert.alert(
      'Delete bill',
      `Delete ${bill.title} and its payment history?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => onDeleteBill(bill.id),
        },
      ],
    );
  };

  const runAction = (action: (bill: Bill) => void) => {
    const bill = actionBill;
    setActionTarget(null);
    if (bill) action(bill);
  };

  const toggleSkip = () => {
    const occurrence = actionOccurrence;
    setActionTarget(null);
    if (!occurrence) return;
    if (occurrence.skipped) {
      onUnskipMonth(occurrence.bill.id, occurrence.yearMonth);
    } else {
      onSkipMonth(occurrence.bill.id, occurrence.yearMonth);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={styles.content}
      >
        <View style={styles.header}>
          <View>
            <Text style={[styles.heading, { color: colors.ink }]}>Bills</Text>
            <Text style={[styles.sub, { color: colors.inkMuted }]}>
              Recurring and upcoming payments
            </Text>
          </View>
          <Pressable
            onPress={onAddBill}
            style={[styles.addBtn, { backgroundColor: colors.primary }]}
          >
            <Plus color="#fff" size={18} />
            <Text style={styles.addBtnText}>Add</Text>
          </Pressable>
        </View>

        <View style={styles.monthRow}>
          <Pressable
            onPress={onPrevMonth}
            hitSlop={8}
            style={[
              styles.monthBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            accessibilityLabel="Previous month"
          >
            <ChevronLeft color={colors.ink} size={18} />
          </Pressable>
          <Pressable onPress={onCurrentMonth} style={styles.monthLabel}>
            <Text style={{ color: colors.ink, fontWeight: '800', fontSize: 16 }}>
              {formatMonth(selectedMonth)}
            </Text>
            {!isCurrentMonth ? (
              <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>
                Back to this month
              </Text>
            ) : null}
          </Pressable>
          <Pressable
            onPress={onNextMonth}
            hitSlop={8}
            style={[
              styles.monthBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            accessibilityLabel="Next month"
          >
            <ChevronRight color={colors.ink} size={18} />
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
              label="Due"
              value={formatCurrency(totals.due)}
              color={colors.ink}
              muted={colors.inkMuted}
            />
            <SummaryStat
              label="Paid"
              value={formatCurrency(totals.paid)}
              color={colors.income}
              muted={colors.inkMuted}
            />
            <SummaryStat
              label="Remaining"
              value={formatCurrency(totals.remaining)}
              color={colors.expense}
              muted={colors.inkMuted}
            />
          </View>
        </View>

        {occurrences.length === 0 ? (
          <Text style={{ color: colors.inkMuted, marginTop: 16 }}>
            {bills.length === 0
              ? 'No bills yet. Add electricity, rent, cards or a one-time payment.'
              : 'No bills due this month.'}
          </Text>
        ) : (
          occurrences.map(occurrence => (
            <Pressable
              key={`${occurrence.bill.id}-${occurrence.yearMonth}`}
              onPress={() => onPressOccurrence(occurrence)}
              onLongPress={() =>
                setActionTarget({ bill: occurrence.bill, occurrence })
              }
              style={[
                styles.card,
                styles.billCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: occurrence.skipped ? 0.6 : 1,
                },
              ]}
            >
              <View
                style={[styles.kindIcon, { backgroundColor: colors.primarySoft }]}
              >
                <BillKindIcon kind={occurrence.bill.kind} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{ color: colors.ink, fontWeight: '800', fontSize: 15 }}
                >
                  {occurrence.bill.title}
                </Text>
                <Text style={{ color: colors.inkMuted, fontSize: 12, marginTop: 2 }}>
                  {occurrence.payment
                    ? `Paid ${formatDueDate(occurrence.payment.paidAt)}`
                    : occurrence.skipped
                      ? `Skipped · was due ${formatDueDate(occurrence.dueAt)}`
                      : `Due ${formatDueDate(occurrence.dueAt)}`}
                  {occurrence.payment?.transactionId != null ? ' · Linked' : ''}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ color: colors.inkFaint, fontSize: 11, marginTop: 2 }}
                >
                  {scheduleLabel(occurrence.bill)}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <Text style={{ color: colors.ink, fontWeight: '800' }}>
                  {occurrence.payment
                    ? formatCurrency(occurrence.payment.amount)
                    : occurrence.bill.amount != null
                      ? formatCurrency(occurrence.bill.amount)
                      : '—'}
                </Text>
                <StatusChip colors={colors} status={occurrence.status} />
              </View>
              <Pressable
                onPress={() =>
                  setActionTarget({ bill: occurrence.bill, occurrence })
                }
                hitSlop={8}
                style={styles.moreBtn}
                accessibilityLabel="Bill options"
              >
                <MoreHorizontal color={colors.inkMuted} size={18} />
              </Pressable>
            </Pressable>
          ))
        )}

        {pausedBills.length > 0 ? (
          <View style={{ marginTop: 20 }}>
            <Text style={[styles.sectionTitle, { color: colors.inkMuted }]}>
              Paused
            </Text>
            {pausedBills.map(bill => (
              <Pressable
                key={bill.id}
                onPress={() => onOpenHistory(bill)}
                onLongPress={() => setActionTarget({ bill, occurrence: null })}
                style={[
                  styles.card,
                  styles.billCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    opacity: 0.7,
                  },
                ]}
              >
                <View
                  style={[styles.kindIcon, { backgroundColor: colors.ringTrack }]}
                >
                  <BillKindIcon kind={bill.kind} color={colors.inkMuted} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.ink, fontWeight: '700' }}>
                    {bill.title}
                  </Text>
                  <Text style={{ color: colors.inkMuted, fontSize: 12 }}>
                    {BILL_KIND_LABEL[bill.kind]} · Paused
                  </Text>
                </View>
                <Pressable
                  onPress={() => setActionTarget({ bill, occurrence: null })}
                  hitSlop={8}
                  accessibilityLabel="Bill options"
                >
                  <MoreHorizontal color={colors.inkMuted} size={18} />
                </Pressable>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <Modal
        visible={actionBill != null}
        transparent
        animationType="fade"
        onRequestClose={() => setActionTarget(null)}
      >
        <Pressable
          style={[styles.overlay, { backgroundColor: colors.overlay }]}
          onPress={() => setActionTarget(null)}
        >
          <Pressable
            style={[styles.sheet, { backgroundColor: colors.surface }]}
            onPress={() => undefined}
          >
            <Text style={[styles.sheetTitle, { color: colors.ink }]}>
              {actionBill?.title}
            </Text>
            <SheetOption
              colors={colors}
              icon={<Pencil color={colors.ink} size={18} />}
              label="Edit"
              onPress={() => runAction(onEditBill)}
            />
            <SheetOption
              colors={colors}
              icon={<History color={colors.ink} size={18} />}
              label="History"
              onPress={() => runAction(onOpenHistory)}
            />
            {actionOccurrence && !actionOccurrence.payment ? (
              <SheetOption
                colors={colors}
                icon={
                  actionOccurrence.skipped ? (
                    <Undo2 color={colors.ink} size={18} />
                  ) : (
                    <SkipForward color={colors.ink} size={18} />
                  )
                }
                label={
                  actionOccurrence.skipped
                    ? `Unskip ${formatMonth(actionOccurrence.yearMonth)}`
                    : `Skip ${formatMonth(actionOccurrence.yearMonth)}`
                }
                onPress={toggleSkip}
              />
            ) : null}
            <SheetOption
              colors={colors}
              icon={
                actionBill?.active ? (
                  <Pause color={colors.ink} size={18} />
                ) : (
                  <Play color={colors.ink} size={18} />
                )
              }
              label={actionBill?.active ? 'Pause reminders' : 'Resume'}
              onPress={() => runAction(onTogglePause)}
            />
            <SheetOption
              colors={colors}
              icon={<Trash2 color={colors.danger} size={18} />}
              label="Delete"
              danger
              onPress={() => runAction(confirmDelete)}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function SheetOption({
  colors,
  icon,
  label,
  danger,
  onPress,
}: {
  colors: AppColors;
  icon: React.ReactNode;
  label: string;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.sheetOption}>
      {icon}
      <Text
        style={{
          color: danger ? colors.danger : colors.ink,
          fontWeight: '700',
          fontSize: 15,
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

export const STATUS_LABEL: Record<BillStatus, string> = {
  paid: 'Paid',
  skipped: 'Skipped',
  overdue: 'Overdue',
  dueSoon: 'Due soon',
  upcoming: 'Upcoming',
};

export function StatusChip({
  colors,
  status,
}: {
  colors: AppColors;
  status: BillStatus;
}) {
  const color = billStatusColor(colors, status);
  return (
    <Text style={{ color, fontSize: 11, fontWeight: '700' }}>
      {STATUS_LABEL[status]}
    </Text>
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
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  monthBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: { flex: 1, alignItems: 'center' },
  card: { borderWidth: 1, borderRadius: 20, padding: 16 },
  statRow: { flexDirection: 'row', gap: 10 },
  billCard: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  kindIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreBtn: { paddingLeft: 4, paddingVertical: 4 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 32,
    gap: 4,
  },
  sheetTitle: { fontSize: 17, fontWeight: '800', marginBottom: 8 },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
  },
});
