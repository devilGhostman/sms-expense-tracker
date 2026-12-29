import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Check, Delete, X } from 'lucide-react-native';
import {
  NewTransaction,
  PaymentMethod,
  TransactionType,
} from '../../data/model/types';
import { StoredCategory } from '../../data/repository/expenseRepository';
import { AppColors, billSubcategories, categories as builtinCategories } from '../theme/tokens';

type Props = {
  visible: boolean;
  colors: AppColors;
  categories: StoredCategory[];
  onClose: () => void;
  onSave: (txn: NewTransaction) => Promise<boolean>;
  saving: boolean;
};

const METHODS: PaymentMethod[] = ['UPI', 'DEBIT_CARD', 'CREDIT_CARD', 'OTHER'];
const METHOD_LABEL: Record<PaymentMethod, string> = {
  UPI: 'UPI',
  DEBIT_CARD: 'Debit',
  CREDIT_CARD: 'Credit',
  OTHER: 'Other',
};

function appendDigit(current: string, digit: string): string {
  const decimalIndex = current.indexOf('.');
  if (decimalIndex >= 0 && current.length - decimalIndex > 2) return current;
  if (current === '0') return digit;
  if (current.length >= 12) return current;
  return current + digit;
}

function appendDecimal(current: string): string {
  if (current.includes('.')) return current;
  if (!current) return '0.';
  return `${current}.`;
}

export function AddTransactionModal({
  visible,
  colors,
  categories: storedCategories,
  onClose,
  onSave,
  saving,
}: Props) {
  const insets = useSafeAreaInsets();
  const categoryOptions = useMemo(() => {
    if (storedCategories.length > 0) {
      return storedCategories.map(cat => ({
        id: cat.id,
        label: cat.label,
        letter: cat.letter,
        color: cat.color,
      }));
    }
    return builtinCategories.map(cat => ({
      id: cat.id,
      label: cat.label,
      letter: cat.letter,
      color: cat.color,
    }));
  }, [storedCategories]);
  const [type, setType] = useState<TransactionType>('EXPENSE');
  const [method, setMethod] = useState<PaymentMethod>('UPI');
  const [amount, setAmount] = useState('0');
  const [note, setNote] = useState('');
  const [categoryLabel, setCategoryLabel] = useState('Food & Drinks');
  const [billSub, setBillSub] = useState<string | null>(null);
  const [date, setDate] = useState(new Date());
  const [showDate, setShowDate] = useState(false);

  const canSave = useMemo(() => {
    const value = Number(amount);
    return Number.isFinite(value) && value > 0;
  }, [amount]);

  const reset = () => {
    setType('EXPENSE');
    setMethod('UPI');
    setAmount('0');
    setNote('');
    setCategoryLabel('Food & Drinks');
    setBillSub(null);
    setDate(new Date());
  };

  const handleSave = async () => {
    if (!canSave || saving) return;
    const title =
      categoryLabel === 'Bills' && billSub
        ? `Bills - ${billSub}`
        : categoryLabel;
    const saved = await onSave({
      title,
      summary: note.trim() || title,
      amount: Number(amount),
      timestampMillis: date.getTime(),
      method,
      type,
    });
    if (!saved) return;
    reset();
    onClose();
  };

  const keys = [
    ['7', '8', '9'],
    ['4', '5', '6'],
    ['1', '2', '3'],
    ['C', '0', '.'],
  ];

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet">
      <View
        style={[
          styles.root,
          {
            backgroundColor: colors.background,
            paddingTop: insets.top,
            paddingBottom: insets.bottom,
          },
        ]}
      >
        <View style={styles.topBar}>
          <Pressable onPress={onClose} hitSlop={12}>
            <X color={colors.ink} size={24} />
          </Pressable>
          <Text style={[styles.heading, { color: colors.ink }]}>Add</Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.typeRow}>
            {(['EXPENSE', 'INCOME'] as TransactionType[]).map(t => {
              const active = type === t;
              return (
                <Pressable
                  key={t}
                  onPress={() => setType(t)}
                  style={[
                    styles.typeChip,
                    {
                      backgroundColor: active ? colors.primary : colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? '#fff' : colors.inkMuted,
                      fontWeight: '700',
                    }}
                  >
                    {t === 'EXPENSE' ? 'Expense' : 'Income'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={() => setShowDate(true)}
            style={[styles.datePill, { backgroundColor: colors.surface, borderColor: colors.border }]}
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

          <View style={styles.methodRow}>
            {METHODS.map(m => {
              const active = method === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => setMethod(m)}
                  style={[
                    styles.methodChip,
                    {
                      backgroundColor: active ? colors.primarySoft : colors.surface,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? colors.primary : colors.inkMuted,
                      fontWeight: '700',
                      fontSize: 12,
                    }}
                  >
                    {METHOD_LABEL[m]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.amount, { color: colors.ink }]}>₹{amount}</Text>

          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Note (optional)"
            placeholderTextColor={colors.inkFaint}
            style={[
              styles.note,
              {
                color: colors.ink,
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          />

          <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>
            Category
          </Text>
          <View style={styles.catWrap}>
            {categoryOptions.map(cat => {
              const active = categoryLabel === cat.label;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => {
                    setCategoryLabel(cat.label);
                    if (cat.id !== 'bills' && cat.label !== 'Bills') {
                      setBillSub(null);
                    }
                  }}
                  style={[
                    styles.catChip,
                    {
                      backgroundColor: active ? cat.color + '22' : colors.surface,
                      borderColor: active ? cat.color : colors.border,
                    },
                  ]}
                >
                  <View style={[styles.catDot, { backgroundColor: cat.color }]}>
                    <Text style={styles.catLetter}>{cat.letter}</Text>
                  </View>
                  <Text style={{ color: colors.ink, fontWeight: '600', fontSize: 13 }}>
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {categoryLabel === 'Bills' ? (
            <View style={styles.billRow}>
              {billSubcategories.map(sub => {
                const active = billSub === sub;
                return (
                  <Pressable
                    key={sub}
                    onPress={() => setBillSub(sub)}
                    style={[
                      styles.billChip,
                      {
                        backgroundColor: active ? colors.primary : colors.surface,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? '#fff' : colors.inkMuted,
                        fontWeight: '600',
                        fontSize: 12,
                      }}
                    >
                      {sub}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </ScrollView>

        <View style={[styles.keypad, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
          {keys.map((row, rowIndex) => (
            <View key={row.join('-')} style={styles.keyRow}>
              {row.map(key => (
                <Pressable
                  key={key}
                  onPress={() => {
                    if (key === 'C') setAmount('0');
                    else if (key === '.') setAmount(a => appendDecimal(a));
                    else setAmount(a => appendDigit(a, key));
                  }}
                  style={styles.key}
                >
                  <Text style={[styles.keyText, { color: colors.ink }]}>{key}</Text>
                </Pressable>
              ))}
              <Pressable
                disabled={saving || (rowIndex === 3 && !canSave)}
                onPress={() => {
                  if (rowIndex === 0) {
                    setAmount(a => (a.length <= 1 ? '0' : a.slice(0, -1)));
                  } else if (rowIndex === 3) {
                    handleSave();
                  }
                }}
                style={[
                  styles.key,
                  rowIndex === 3 && canSave
                    ? { backgroundColor: colors.primary, borderRadius: 14 }
                    : null,
                ]}
              >
                {rowIndex === 0 ? (
                  <Delete color={colors.ink} size={22} />
                ) : rowIndex === 3 ? (
                  saving ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Check color={canSave ? '#fff' : colors.inkFaint} size={24} />
                  )
                ) : (
                  <View />
                )}
              </Pressable>
            </View>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heading: { fontSize: 18, fontWeight: '700' },
  scroll: { paddingHorizontal: 20, paddingBottom: 16 },
  typeRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  typeChip: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  datePill: {
    marginTop: 14,
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  methodRow: { flexDirection: 'row', gap: 8, marginTop: 16, flexWrap: 'wrap' },
  methodChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  amount: {
    marginTop: 20,
    fontSize: 44,
    fontWeight: '800',
    letterSpacing: -1,
    textAlign: 'center',
  },
  note: {
    marginTop: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  sectionLabel: {
    marginTop: 18,
    marginBottom: 8,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  catWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  catDot: {
    width: 24,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catLetter: { color: '#fff', fontWeight: '800', fontSize: 12 },
  billRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  billChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  keypad: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: 8,
    paddingBottom: 8,
  },
  keyRow: { flexDirection: 'row' },
  key: {
    flex: 1,
    aspectRatio: 1.55,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyText: { fontSize: 24, fontWeight: '600' },
});
