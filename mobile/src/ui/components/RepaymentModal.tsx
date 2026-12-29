import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LendingWithRepayments, NewRepayment } from '../../data/model/types';
import { formatCurrency } from '../formatters';
import { AppColors } from '../theme/tokens';

type Props = {
  visible: boolean;
  colors: AppColors;
  lending: LendingWithRepayments | null;
  onClose: () => void;
  onSave: (input: NewRepayment) => Promise<boolean>;
  saving: boolean;
};

export function RepaymentModal({
  visible,
  colors,
  lending,
  onClose,
  onSave,
  saving,
}: Props) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(new Date());
  const [showDate, setShowDate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !lending) return;
    setAmount(
      lending.outstanding > 0 ? String(roundMoney(lending.outstanding)) : '',
    );
    setNote('');
    setDate(new Date());
    setError(null);
  }, [lending, visible]);

  if (!lending) return null;

  const amountValue = Number(amount);
  const exceeds =
    Number.isFinite(amountValue) &&
    amountValue > 0 &&
    amountValue > lending.outstanding + 0.0001;
  const canSave =
    Number.isFinite(amountValue) && amountValue > 0 && !saving;

  const save = async () => {
    if (!canSave) return;
    const ok = await onSave({
      lendingId: lending.id,
      amount: amountValue,
      receivedAt: date.getTime(),
      note: note.trim() || null,
    });
    if (!ok) {
      setError('Could not save repayment');
      return;
    }
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.title, { color: colors.ink }]}>Add repayment</Text>
          <Text style={{ color: colors.inkMuted }}>
            {lending.personName} · outstanding {formatCurrency(lending.outstanding)}
          </Text>

          <TextInput
            value={amount}
            onChangeText={setAmount}
            placeholder="Amount received"
            placeholderTextColor={colors.inkFaint}
            keyboardType="decimal-pad"
            style={[
              styles.input,
              {
                color: colors.ink,
                borderColor: colors.border,
                backgroundColor: colors.background,
              },
            ]}
          />

          <Pressable
            onPress={() => setShowDate(true)}
            style={[
              styles.input,
              {
                borderColor: colors.border,
                backgroundColor: colors.background,
                justifyContent: 'center',
              },
            ]}
          >
            <Text style={{ color: colors.ink, fontWeight: '600' }}>
              {date.toLocaleDateString('en-IN', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </Text>
          </Pressable>
          {showDate ? (
            <DateTimePicker
              value={date}
              mode="date"
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={(_, selected) => {
                setShowDate(Platform.OS === 'ios');
                if (selected) setDate(selected);
              }}
            />
          ) : null}

          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Note (optional)"
            placeholderTextColor={colors.inkFaint}
            style={[
              styles.input,
              {
                color: colors.ink,
                borderColor: colors.border,
                backgroundColor: colors.background,
              },
            ]}
          />

          {exceeds ? (
            <Text style={{ color: colors.danger, fontWeight: '600' }}>
              This is more than the outstanding balance.
            </Text>
          ) : null}
          {error ? (
            <Text style={{ color: colors.danger, fontWeight: '600' }}>{error}</Text>
          ) : null}

          <View style={styles.row}>
            <Pressable onPress={onClose} style={styles.btnGhost}>
              <Text style={{ color: colors.inkMuted, fontWeight: '700' }}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              disabled={!canSave}
              onPress={save}
              style={[
                styles.btn,
                {
                  backgroundColor: canSave ? colors.primary : colors.border,
                },
              ]}
            >
              <Text style={styles.btnText}>Save</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  title: { fontSize: 18, fontWeight: '800' },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
  btnGhost: { paddingVertical: 10, paddingHorizontal: 12 },
  btn: { borderRadius: 10, paddingVertical: 10, paddingHorizontal: 16 },
  btnText: { color: '#fff', fontWeight: '700' },
});
