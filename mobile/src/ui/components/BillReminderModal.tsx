import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ExpenseTransaction, displayTitle } from '../../data/model/types';
import { BillReminder } from '../../notifications/notificationStore';
import { AppColors } from '../theme/tokens';
import { formatCurrency } from '../formatters';

type Props = {
  visible: boolean;
  transaction: ExpenseTransaction | null;
  existing: BillReminder | null;
  defaultLeadMinutes: number;
  colors: AppColors;
  onClose: () => void;
  onSave: (reminder: BillReminder) => Promise<void>;
  onCancel: (id: string) => Promise<void>;
};

const LEAD_OPTIONS = [0, 60, 24 * 60, 3 * 24 * 60];

export function BillReminderModal({
  visible,
  transaction,
  existing,
  defaultLeadMinutes,
  colors,
  onClose,
  onSave,
  onCancel,
}: Props) {
  const initialDate = useMemo(() => {
    if (existing) return new Date(existing.dueAt);
    const next = new Date();
    next.setDate(next.getDate() + 1);
    next.setHours(9, 0, 0, 0);
    return next;
  }, [existing]);
  const [dueAt, setDueAt] = useState(initialDate);
  const [leadMinutes, setLeadMinutes] = useState(defaultLeadMinutes);
  const [showDate, setShowDate] = useState(false);
  const [showTime, setShowTime] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDueAt(initialDate);
    setLeadMinutes(defaultLeadMinutes);
    setError(null);
  }, [defaultLeadMinutes, initialDate, transaction]);

  if (!transaction) return null;

  const save = async () => {
    const fireAt = dueAt.getTime() - leadMinutes * 60_000;
    if (fireAt <= Date.now()) {
      setError('Choose a reminder time in the future.');
      return;
    }
    await onSave({
      id: `bill-${transaction.id}`,
      transactionId: transaction.id,
      title: displayTitle(transaction),
      amount: transaction.amount,
      dueAt: dueAt.getTime(),
      fireAt,
    });
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={[styles.title, { color: colors.ink }]}>Bill reminder</Text>
          <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
            {displayTitle(transaction)} · {formatCurrency(transaction.amount)}
          </Text>

          <View style={styles.row}>
            <Pressable
              onPress={() => setShowDate(true)}
              style={[styles.field, { borderColor: colors.border }]}
            >
              <Text style={{ color: colors.ink }}>
                {dueAt.toLocaleDateString()}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setShowTime(true)}
              style={[styles.field, { borderColor: colors.border }]}
            >
              <Text style={{ color: colors.ink }}>
                {dueAt.toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>
            </Pressable>
          </View>

          {showDate ? (
            <DateTimePicker
              value={dueAt}
              mode="date"
              onChange={(_, selected) => {
                setShowDate(Platform.OS === 'ios');
                if (selected) setDueAt(selected);
              }}
            />
          ) : null}
          {showTime ? (
            <DateTimePicker
              value={dueAt}
              mode="time"
              onChange={(_, selected) => {
                setShowTime(Platform.OS === 'ios');
                if (selected) setDueAt(selected);
              }}
            />
          ) : null}

          <Text style={[styles.label, { color: colors.inkMuted }]}>
            Remind me before
          </Text>
          <View style={styles.leads}>
            {LEAD_OPTIONS.map(minutes => (
              <Pressable
                key={minutes}
                onPress={() => setLeadMinutes(minutes)}
                style={[
                  styles.chip,
                  {
                    borderColor:
                      leadMinutes === minutes ? colors.primary : colors.border,
                    backgroundColor:
                      leadMinutes === minutes
                        ? colors.primarySoft
                        : colors.background,
                  },
                ]}
              >
                <Text style={{ color: colors.ink, fontWeight: '600' }}>
                  {leadLabel(minutes)}
                </Text>
              </Pressable>
            ))}
          </View>

          {error ? (
            <Text style={{ color: colors.danger, marginTop: 10 }}>{error}</Text>
          ) : null}

          <View style={styles.actions}>
            {existing ? (
              <Pressable
                onPress={async () => {
                  await onCancel(existing.id);
                  onClose();
                }}
              >
                <Text style={{ color: colors.danger, fontWeight: '700' }}>
                  Remove
                </Text>
              </Pressable>
            ) : (
              <View />
            )}
            <Pressable onPress={onClose}>
              <Text style={{ color: colors.inkMuted, fontWeight: '700' }}>
                Close
              </Text>
            </Pressable>
            <Pressable
              onPress={save}
              style={[styles.save, { backgroundColor: colors.primary }]}
            >
              <Text style={styles.saveText}>Schedule</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function leadLabel(minutes: number): string {
  if (minutes === 0) return 'At due time';
  if (minutes === 60) return '1 hour';
  if (minutes === 24 * 60) return '1 day';
  return '3 days';
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  card: { borderRadius: 22, padding: 20 },
  title: { fontSize: 21, fontWeight: '800' },
  subtitle: { marginTop: 5 },
  row: { flexDirection: 'row', gap: 10, marginTop: 20 },
  field: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  label: {
    marginTop: 18,
    marginBottom: 8,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  leads: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 12, padding: 9 },
  actions: {
    marginTop: 22,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 18,
  },
  save: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 11 },
  saveText: { color: '#fff', fontWeight: '800' },
});
