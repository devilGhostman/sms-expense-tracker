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
import { Check, Search, X } from 'lucide-react-native';
import {
  BillOccurrence,
  ExpenseTransaction,
  MarkBillPaidInput,
  displayTitle,
} from '../../data/model/types';
import { rankTransactionsForBill, yearMonthKey } from '../../domain/billSchedule';
import { formatCurrency, formatMonth } from '../formatters';
import { AppColors } from '../theme/tokens';

type Props = {
  visible: boolean;
  colors: AppColors;
  occurrence: BillOccurrence | null;
  loadTransactions: (yearMonth: string) => Promise<ExpenseTransaction[]>;
  onClose: () => void;
  onSave: (input: MarkBillPaidInput) => Promise<boolean>;
  saving: boolean;
  /** Transaction id to the title of the other bill it is already linked to. */
  linkedElsewhere?: Map<number, string>;
};

const NO_LINKS = new Map<number, string>();

const MAX_LINK_ROWS = 30;

function defaultPaidDate(occurrence: BillOccurrence): Date {
  const now = new Date();
  if (yearMonthKey(now) === occurrence.yearMonth) return now;
  return new Date(occurrence.dueAt);
}

export function MarkBillPaidModal({
  visible,
  colors,
  occurrence,
  loadTransactions,
  onClose,
  onSave,
  saving,
  linkedElsewhere = NO_LINKS,
}: Props) {
  const [amount, setAmount] = useState('');
  const [paidAt, setPaidAt] = useState(new Date());
  const [showDate, setShowDate] = useState(false);
  const [transactions, setTransactions] = useState<ExpenseTransaction[]>([]);
  const [linkedId, setLinkedId] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !occurrence) return;
    setAmount(
      occurrence.bill.amount != null ? String(occurrence.bill.amount) : '',
    );
    setPaidAt(defaultPaidDate(occurrence));
    setShowDate(false);
    setLinkedId(null);
    setSearch('');
    setError(null);
    setTransactions([]);
    let active = true;
    loadTransactions(occurrence.yearMonth)
      .then(rows => {
        if (active) setTransactions(rows);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [loadTransactions, occurrence, visible]);

  const ranked = useMemo(() => {
    if (!occurrence) return [];
    const rows = rankTransactionsForBill(
      transactions,
      occurrence.bill,
      occurrence.bill.amount ?? null,
      search,
    );
    const free = rows.filter(txn => !linkedElsewhere.has(txn.id));
    const taken = rows.filter(txn => linkedElsewhere.has(txn.id));
    return [...free, ...taken].slice(0, MAX_LINK_ROWS);
  }, [linkedElsewhere, occurrence, search, transactions]);

  const toggleLink = (txn: ExpenseTransaction) => {
    if (linkedElsewhere.has(txn.id)) return;
    if (linkedId === txn.id) {
      setLinkedId(null);
      return;
    }
    setLinkedId(txn.id);
    setAmount(String(txn.amount));
    setPaidAt(new Date(txn.timestampMillis));
  };

  const amountValue = Number(amount);
  const canSave =
    occurrence != null &&
    amount.trim().length > 0 &&
    Number.isFinite(amountValue) &&
    amountValue >= 0 &&
    !saving;

  const save = async () => {
    if (!canSave || !occurrence) return;
    const ok = await onSave({
      billId: occurrence.bill.id,
      yearMonth: occurrence.yearMonth,
      amount: amountValue,
      paidAt: paidAt.getTime(),
      transactionId: linkedId,
    });
    if (!ok) {
      setError('Could not mark bill paid');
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
          <View style={styles.body}>
            <Text style={[styles.title, { color: colors.ink }]}>Mark paid</Text>
            {occurrence ? (
              <Text style={{ color: colors.inkMuted }}>
                {occurrence.bill.title} · {formatMonth(occurrence.yearMonth)}
              </Text>
            ) : null}

            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="Amount paid"
              placeholderTextColor={colors.inkFaint}
              keyboardType="decimal-pad"
              style={inputStyle}
            />
            <Pressable
              onPress={() => setShowDate(true)}
              style={[...inputStyle, { justifyContent: 'center' }]}
            >
              <Text style={{ color: colors.ink, fontWeight: '600' }}>
                Paid{' '}
                {paidAt.toLocaleDateString('en-IN', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </Text>
            </Pressable>
            {showDate ? (
              <DateTimePicker
                value={paidAt}
                mode="date"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={(_, selected) => {
                  setShowDate(Platform.OS === 'ios');
                  if (selected) setPaidAt(selected);
                }}
              />
            ) : null}

            <Text style={[styles.label, { color: colors.inkMuted }]}>
              Link a transaction (optional)
            </Text>
            <View
              style={[
                styles.searchBox,
                { backgroundColor: colors.background, borderColor: colors.border },
              ]}
            >
              <Search color={colors.inkFaint} size={16} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search this month's expenses"
                placeholderTextColor={colors.inkFaint}
                autoCorrect={false}
                style={[styles.searchInput, { color: colors.ink }]}
              />
              {search.length > 0 ? (
                <Pressable onPress={() => setSearch('')} hitSlop={8}>
                  <X color={colors.inkMuted} size={16} />
                </Pressable>
              ) : null}
            </View>

            {ranked.length === 0 ? (
              <Text style={{ color: colors.inkFaint, fontSize: 12 }}>
                No matching expenses this month.
              </Text>
            ) : (
              <ScrollView
                style={styles.listScroll}
                contentContainerStyle={styles.list}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
              >
                {ranked.map(txn => {
                  const selected = linkedId === txn.id;
                  const linkedTo = linkedElsewhere.get(txn.id);
                  return (
                    <Pressable
                      key={txn.id}
                      onPress={() => toggleLink(txn)}
                      disabled={linkedTo != null}
                      style={[
                        styles.txnRow,
                        {
                          borderColor: selected ? colors.primary : colors.border,
                          backgroundColor: selected
                            ? colors.primarySoft
                            : colors.background,
                          opacity: linkedTo != null ? 0.45 : 1,
                        },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          numberOfLines={1}
                          style={{ color: colors.ink, fontWeight: '700' }}
                        >
                          {displayTitle(txn)}
                        </Text>
                        <Text style={{ color: colors.inkMuted, fontSize: 12 }}>
                          {new Date(txn.timestampMillis).toLocaleDateString(
                            'en-IN',
                            { day: 'numeric', month: 'short' },
                          )}
                          {linkedTo != null ? ` · Linked to ${linkedTo}` : ''}
                        </Text>
                      </View>
                      <Text style={{ color: colors.ink, fontWeight: '800' }}>
                        {formatCurrency(txn.amount)}
                      </Text>
                      {selected ? (
                        <Check color={colors.primary} size={16} />
                      ) : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {error ? (
              <Text style={{ color: colors.danger, fontWeight: '600' }}>
                {error}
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
                <Text style={styles.btnText}>Mark paid</Text>
              </Pressable>
            </View>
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
    maxHeight: '90%',
  },
  body: { padding: 18, gap: 12, flexShrink: 1 },
  title: { fontSize: 18, fontWeight: '800' },
  label: { fontSize: 12, fontWeight: '700' },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  searchBox: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 8 },
  listScroll: { maxHeight: 280, flexShrink: 1 },
  list: { gap: 8 },
  txnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
  },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
  btnGhost: { paddingVertical: 10, paddingHorizontal: 12 },
  btn: { borderRadius: 10, paddingVertical: 10, paddingHorizontal: 16 },
  btnText: { color: '#fff', fontWeight: '700' },
});
