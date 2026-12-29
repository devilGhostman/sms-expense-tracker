import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BillOccurrence } from '../../data/model/types';
import { formatCurrency } from '../formatters';
import {
  BillKindIcon,
  StatusChip,
  formatDueDate,
} from '../screens/BillsScreen';
import { AppColors } from '../theme/tokens';

type Props = {
  colors: AppColors;
  occurrences: BillOccurrence[];
  onOpenBill: (occurrence: BillOccurrence) => void;
  onOpenBillsTab: () => void;
};

const MAX_ROWS = 3;

export function UpcomingBillsCard({
  colors,
  occurrences,
  onOpenBill,
  onOpenBillsTab,
}: Props) {
  if (occurrences.length === 0) return null;
  const unpaid = occurrences.filter(item => !item.payment && !item.skipped);
  const visible = unpaid.slice(0, MAX_ROWS);

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.ink }]}>Upcoming bills</Text>
        <Pressable onPress={onOpenBillsTab} hitSlop={8}>
          <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
            See all
          </Text>
        </Pressable>
      </View>

      {visible.length === 0 ? (
        <Text style={{ color: colors.income, fontWeight: '700', marginTop: 8 }}>
          All bills paid this month
        </Text>
      ) : (
        visible.map(occurrence => (
          <Pressable
            key={`${occurrence.bill.id}-${occurrence.yearMonth}`}
            onPress={() => onOpenBill(occurrence)}
            style={styles.row}
          >
            <View
              style={[styles.kindIcon, { backgroundColor: colors.primarySoft }]}
            >
              <BillKindIcon
                kind={occurrence.bill.kind}
                color={colors.primary}
                size={16}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                numberOfLines={1}
                style={{ color: colors.ink, fontWeight: '700' }}
              >
                {occurrence.bill.title}
              </Text>
              <Text style={{ color: colors.inkMuted, fontSize: 12 }}>
                Due {formatDueDate(occurrence.dueAt)}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 2 }}>
              <Text style={{ color: colors.ink, fontWeight: '800' }}>
                {occurrence.bill.amount != null
                  ? formatCurrency(occurrence.bill.amount)
                  : '—'}
              </Text>
              <StatusChip colors={colors} status={occurrence.status} />
            </View>
          </Pressable>
        ))
      )}
      {unpaid.length > MAX_ROWS ? (
        <Text style={{ color: colors.inkFaint, fontSize: 12, marginTop: 8 }}>
          +{unpaid.length - MAX_ROWS} more unpaid
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 22, padding: 16, marginBottom: 14 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  kindIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
