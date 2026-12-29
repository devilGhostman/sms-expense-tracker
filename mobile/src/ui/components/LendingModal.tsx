import DateTimePicker from '@react-native-community/datetimepicker';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { NewLending } from '../../data/model/types';
import { formatCurrency } from '../formatters';
import { AppColors } from '../theme/tokens';

type LockedSource = {
  amount: number;
  lentAt: number;
};

type Props = {
  visible: boolean;
  colors: AppColors;
  personNames: string[];
  lockedSource?: LockedSource | null;
  onClose: () => void;
  onSave: (input: NewLending) => Promise<boolean>;
  saving: boolean;
};

export function LendingModal({
  visible,
  colors,
  personNames,
  lockedSource,
  onClose,
  onSave,
  saving,
}: Props) {
  const [personName, setPersonName] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(new Date());
  const [showDate, setShowDate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setPersonName('');
    setNote('');
    setError(null);
    if (lockedSource) {
      setAmount(String(lockedSource.amount));
      setDate(new Date(lockedSource.lentAt));
    } else {
      setAmount('');
      setDate(new Date());
    }
  }, [lockedSource, visible]);

  const amountValue = Number(amount);
  const canSave =
    personName.trim().length > 0 &&
    Number.isFinite(amountValue) &&
    amountValue > 0 &&
    !saving;

  const filteredNames = useMemo(() => {
    const q = personName.trim().toLowerCase();
    return personNames.filter(name => {
      if (!q) return true;
      return name.toLowerCase().includes(q) && name.toLowerCase() !== q;
    });
  }, [personName, personNames]);

  const save = async () => {
    if (!canSave) return;
    const ok = await onSave({
      personName: personName.trim(),
      amount: amountValue,
      lentAt: date.getTime(),
      note: note.trim() || null,
    });
    if (!ok) {
      setError('Could not save lending');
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
          <Text style={[styles.title, { color: colors.ink }]}>
            {lockedSource ? 'Mark as lent' : 'Add lending'}
          </Text>
          {lockedSource ? (
            <Text style={{ color: colors.inkMuted }}>
              {formatCurrency(lockedSource.amount)} will be excluded from spend
            </Text>
          ) : null}

          <TextInput
            value={personName}
            onChangeText={setPersonName}
            placeholder="Person name"
            placeholderTextColor={colors.inkFaint}
            autoCapitalize="words"
            style={[
              styles.input,
              {
                color: colors.ink,
                borderColor: colors.border,
                backgroundColor: colors.background,
              },
            ]}
          />

          {filteredNames.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}
            >
              {filteredNames.map(name => (
                <Pressable
                  key={name}
                  onPress={() => setPersonName(name)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: colors.primarySoft,
                      borderColor: colors.primary,
                    },
                  ]}
                >
                  <Text style={{ color: colors.primary, fontWeight: '700' }}>
                    {name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}

          {lockedSource ? (
            <View
              style={[
                styles.locked,
                { borderColor: colors.border, backgroundColor: colors.background },
              ]}
            >
              <Text style={{ color: colors.ink, fontWeight: '700' }}>
                {formatCurrency(lockedSource.amount)}
              </Text>
              <Text style={{ color: colors.inkMuted, marginTop: 4 }}>
                {date.toLocaleDateString('en-IN', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </Text>
            </View>
          ) : (
            <>
              <TextInput
                value={amount}
                onChangeText={setAmount}
                placeholder="Amount"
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
            </>
          )}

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
  locked: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  chipRow: { gap: 8 },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
  btnGhost: { paddingVertical: 10, paddingHorizontal: 12 },
  btn: { borderRadius: 10, paddingVertical: 10, paddingHorizontal: 16 },
  btnText: { color: '#fff', fontWeight: '700' },
});
