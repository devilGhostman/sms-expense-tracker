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
import {
  BILL_KIND_LABEL,
  Bill,
  BillFrequency,
  BillKind,
  NewBill,
} from '../../data/model/types';
import {
  billStartMonth,
  shiftYearMonth,
  yearMonthKey,
} from '../../domain/billSchedule';
import { formatMonthChip } from '../formatters';
import { AppColors } from '../theme/tokens';

type Props = {
  visible: boolean;
  colors: AppColors;
  bill?: Bill | null;
  onClose: () => void;
  onSave: (input: NewBill) => Promise<boolean>;
  saving: boolean;
  errorMessage?: string | null;
};

const KINDS: BillKind[] = ['electricity', 'gas', 'rent', 'credit_card', 'custom'];
const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);
const REMIND_OPTIONS = [0, 1, 2, 3];
const HOURS = Array.from({ length: 17 }, (_, index) => index + 6);

type RepeatOption = 1 | 3 | 6 | 12 | 'once';

const REPEAT_OPTIONS: Array<{ id: RepeatOption; label: string }> = [
  { id: 1, label: 'Every month' },
  { id: 3, label: 'Every 3 months' },
  { id: 6, label: 'Every 6 months' },
  { id: 12, label: 'Yearly' },
  { id: 'once', label: 'One-time' },
];

function hourLabel(hour: number): string {
  const suffix = hour < 12 ? 'AM' : 'PM';
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display} ${suffix}`;
}

function nextMonthDate(): Date {
  const date = new Date();
  date.setMonth(date.getMonth() + 1, 1);
  date.setHours(0, 0, 0, 0);
  return date;
}

export function BillFormModal({
  visible,
  colors,
  bill,
  onClose,
  onSave,
  saving,
  errorMessage,
}: Props) {
  const [kind, setKind] = useState<BillKind>('electricity');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [repeat, setRepeat] = useState<RepeatOption>(1);
  const [startMonth, setStartMonth] = useState(() => yearMonthKey(new Date()));
  const [dueDay, setDueDay] = useState(5);
  const [dueDate, setDueDate] = useState(nextMonthDate);
  const [showDate, setShowDate] = useState(false);
  const [remindDays, setRemindDays] = useState(2);
  const [remindHour, setRemindHour] = useState(9);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const frequency: BillFrequency = repeat === 'once' ? 'once' : 'monthly';

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setShowDate(false);
    if (bill) {
      setKind(bill.kind);
      setTitle(bill.title);
      setAmount(bill.amount != null ? String(bill.amount) : '');
      setRepeat(
        bill.frequency === 'once'
          ? 'once'
          : ((bill.intervalMonths ?? 1) as RepeatOption),
      );
      setStartMonth(billStartMonth(bill));
      setDueDay(bill.dueDay ?? 5);
      setDueDate(bill.dueDate != null ? new Date(bill.dueDate) : nextMonthDate());
      setRemindDays(bill.reminderDaysBefore);
      setRemindHour(bill.reminderHour);
      setNote(bill.note ?? '');
    } else {
      setKind('electricity');
      setTitle(BILL_KIND_LABEL.electricity);
      setAmount('');
      setRepeat(1);
      setStartMonth(yearMonthKey(new Date()));
      setDueDay(5);
      setDueDate(nextMonthDate());
      setRemindDays(2);
      setRemindHour(9);
      setNote('');
    }
  }, [bill, visible]);

  const monthOptions = useMemo(() => {
    const current = yearMonthKey(new Date());
    const options = Array.from({ length: 12 }, (_, index) =>
      shiftYearMonth(current, index),
    );
    return options.includes(startMonth) ? options : [startMonth, ...options];
  }, [startMonth]);

  const selectKind = (next: BillKind) => {
    const prevLabel = BILL_KIND_LABEL[kind];
    if (!title.trim() || title === prevLabel) {
      setTitle(next === 'custom' ? '' : BILL_KIND_LABEL[next]);
    }
    setKind(next);
  };

  const amountValue = amount.trim() ? Number(amount) : null;
  const amountValid =
    amountValue == null || (Number.isFinite(amountValue) && amountValue >= 0);
  const canSave = title.trim().length > 0 && amountValid && !saving;

  const save = async () => {
    if (!canSave) return;
    const ok = await onSave({
      title: title.trim(),
      kind,
      frequency,
      amount: amountValue,
      dueDay: frequency === 'monthly' ? dueDay : null,
      dueDate: frequency === 'once' ? dueDate.getTime() : null,
      intervalMonths: repeat === 'once' ? 1 : repeat,
      startMonth:
        repeat === 'once'
          ? null
          : repeat > 1
            ? startMonth
            : bill?.startMonth ?? null,
      reminderDaysBefore: remindDays,
      reminderHour: remindHour,
      note: note.trim() || null,
      active: bill?.active ?? true,
    });
    if (!ok) {
      setError('Could not save bill');
      return;
    }
    onClose();
  };

  const inputStyle = [
    styles.input,
    {
      color: colors.ink,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
  ];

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
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={[styles.title, { color: colors.ink }]}>
              {bill ? 'Edit bill' : 'Add bill'}
            </Text>

            <View style={styles.wrapRow}>
              {KINDS.map(item => (
                <Chip
                  key={item}
                  label={BILL_KIND_LABEL[item]}
                  active={kind === item}
                  colors={colors}
                  onPress={() => selectKind(item)}
                />
              ))}
            </View>

            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Title"
              placeholderTextColor={colors.inkFaint}
              autoCapitalize="words"
              style={inputStyle}
            />
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="Amount (optional)"
              placeholderTextColor={colors.inkFaint}
              keyboardType="decimal-pad"
              style={inputStyle}
            />

            <View style={styles.wrapRow}>
              {REPEAT_OPTIONS.map(option => (
                <Chip
                  key={String(option.id)}
                  label={option.label}
                  active={repeat === option.id}
                  colors={colors}
                  onPress={() => setRepeat(option.id)}
                />
              ))}
            </View>

            {repeat !== 'once' && repeat > 1 ? (
              <View>
                <Text style={[styles.label, { color: colors.inkMuted }]}>
                  First due
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.dayRow}
                >
                  {monthOptions.map(month => (
                    <Chip
                      key={month}
                      label={formatMonthChip(month)}
                      active={startMonth === month}
                      colors={colors}
                      onPress={() => setStartMonth(month)}
                    />
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {frequency === 'monthly' ? (
              <View>
                <Text style={[styles.label, { color: colors.inkMuted }]}>
                  Due on day
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.dayRow}
                >
                  {DAYS.map(day => (
                    <Pressable
                      key={day}
                      onPress={() => setDueDay(day)}
                      style={[
                        styles.dayChip,
                        {
                          backgroundColor:
                            dueDay === day ? colors.primary : colors.background,
                          borderColor:
                            dueDay === day ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: dueDay === day ? '#fff' : colors.ink,
                          fontWeight: '700',
                        }}
                      >
                        {day}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
                {dueDay > 28 ? (
                  <Text style={[styles.hint, { color: colors.inkFaint }]}>
                    Shorter months use their last day.
                  </Text>
                ) : null}
              </View>
            ) : (
              <>
                <Pressable
                  onPress={() => setShowDate(true)}
                  style={[...inputStyle, { justifyContent: 'center' }]}
                >
                  <Text style={{ color: colors.ink, fontWeight: '600' }}>
                    Due{' '}
                    {dueDate.toLocaleDateString('en-IN', {
                      weekday: 'short',
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </Text>
                </Pressable>
                {showDate ? (
                  <DateTimePicker
                    value={dueDate}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    onChange={(_, selected) => {
                      setShowDate(Platform.OS === 'ios');
                      if (selected) {
                        const day = new Date(selected);
                        day.setHours(0, 0, 0, 0);
                        setDueDate(day);
                      }
                    }}
                  />
                ) : null}
              </>
            )}

            <View>
              <Text style={[styles.label, { color: colors.inkMuted }]}>
                Remind me
              </Text>
              <View style={styles.wrapRow}>
                {REMIND_OPTIONS.map(days => (
                  <Chip
                    key={days}
                    label={
                      days === 0
                        ? 'On due day'
                        : `${days} day${days > 1 ? 's' : ''} before`
                    }
                    active={remindDays === days}
                    colors={colors}
                    onPress={() => setRemindDays(days)}
                  />
                ))}
              </View>
            </View>

            <View>
              <Text style={[styles.label, { color: colors.inkMuted }]}>
                Remind at
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.dayRow}
              >
                {HOURS.map(hour => (
                  <Chip
                    key={hour}
                    label={hourLabel(hour)}
                    active={remindHour === hour}
                    colors={colors}
                    onPress={() => setRemindHour(hour)}
                  />
                ))}
              </ScrollView>
            </View>

            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder="Note (optional)"
              placeholderTextColor={colors.inkFaint}
              style={inputStyle}
            />

            {error ? (
              <Text style={{ color: colors.danger, fontWeight: '600' }}>
                {errorMessage ?? error}
              </Text>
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
                  { backgroundColor: canSave ? colors.primary : colors.border },
                ]}
              >
                <Text style={styles.btnText}>Save</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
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
        styles.chip,
        {
          backgroundColor: active ? colors.primary : colors.background,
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

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    maxHeight: '90%',
  },
  body: { padding: 18, gap: 12 },
  title: { fontSize: 18, fontWeight: '800' },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 8 },
  hint: { fontSize: 11, marginTop: 6 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  dayRow: { gap: 6 },
  dayChip: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
  btnGhost: { paddingVertical: 10, paddingHorizontal: 12 },
  btn: { borderRadius: 10, paddingVertical: 10, paddingHorizontal: 16 },
  btnText: { color: '#fff', fontWeight: '700' },
});
