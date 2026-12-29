import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ExpenseTransaction,
  LOW_PARSE_CONFIDENCE,
  displayTitle,
} from '../../data/model/types';
import { StoredCategory } from '../../data/repository/expenseRepository';
import { formatCurrency } from '../formatters';
import { AppColors } from '../theme/tokens';

type Props = {
  visible: boolean;
  colors: AppColors;
  categories: StoredCategory[];
  loadItems: () => Promise<ExpenseTransaction[]>;
  onClose: () => void;
  onFix: (input: {
    transactionId: number;
    amount: number;
    title: string;
    categoryLabel?: string | null;
  }) => Promise<void>;
};

export function ConfidenceReviewModal({
  visible,
  colors,
  categories,
  loadItems,
  onClose,
  onFix,
}: Props) {
  const [items, setItems] = useState<ExpenseTransaction[]>([]);
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('');
  const [activeId, setActiveId] = useState<number | null>(null);

  useEffect(() => {
    if (!visible) return;
    loadItems().then(list => {
      setItems(
        list.filter(
          txn =>
            txn.parseConfidence != null &&
            txn.parseConfidence < LOW_PARSE_CONFIDENCE,
        ),
      );
    });
  }, [loadItems, visible]);

  const active = items.find(item => item.id === activeId) ?? items[0] ?? null;

  useEffect(() => {
    if (!active) return;
    setActiveId(active.id);
    setAmount(String(active.amount));
    setTitle(displayTitle(active));
  }, [active?.id]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.title, { color: colors.ink }]}>
            Review low-confidence SMS
          </Text>
          {items.length === 0 ? (
            <Text style={{ color: colors.inkMuted }}>Nothing to review.</Text>
          ) : (
            <ScrollView style={{ maxHeight: 420 }}>
              {items.map(item => (
                <Pressable
                  key={item.id}
                  onPress={() => setActiveId(item.id)}
                  style={[
                    styles.item,
                    {
                      borderColor:
                        item.id === active?.id
                          ? colors.primary
                          : colors.border,
                    },
                  ]}
                >
                  <Text style={{ color: colors.ink, fontWeight: '700' }}>
                    {displayTitle(item)} · {formatCurrency(item.amount)}
                  </Text>
                  <Text
                    style={{ color: colors.inkMuted, fontSize: 12 }}
                    numberOfLines={2}
                  >
                    {item.body}
                  </Text>
                </Pressable>
              ))}
              {active ? (
                <View style={{ gap: 8, marginTop: 8 }}>
                  <TextInput
                    value={amount}
                    onChangeText={setAmount}
                    keyboardType="decimal-pad"
                    placeholder="Amount"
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
                  <TextInput
                    value={title}
                    onChangeText={setTitle}
                    placeholder="Title"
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
                  <View style={styles.chips}>
                    {categories.map(cat => (
                      <Pressable
                        key={cat.id}
                        onPress={() => setTitle(cat.label)}
                        style={[
                          styles.chip,
                          {
                            borderColor: colors.border,
                            backgroundColor: colors.background,
                          },
                        ]}
                      >
                        <Text style={{ color: colors.inkMuted }}>{cat.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Pressable
                    onPress={async () => {
                      const value = Number(amount);
                      if (!Number.isFinite(value) || value <= 0 || !title.trim()) {
                        return;
                      }
                      await onFix({
                        transactionId: active.id,
                        amount: value,
                        title: title.trim(),
                        categoryLabel: title.trim(),
                      });
                      const next = await loadItems();
                      setItems(next);
                    }}
                    style={[styles.btn, { backgroundColor: colors.primary }]}
                  >
                    <Text style={styles.btnText}>Save fix</Text>
                  </Pressable>
                </View>
              ) : null}
            </ScrollView>
          )}
          <Pressable onPress={onClose} style={styles.close}>
            <Text style={{ color: colors.inkMuted, fontWeight: '700' }}>
              Close
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  card: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 12,
    maxHeight: '88%',
  },
  title: { fontSize: 18, fontWeight: '800' },
  item: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
    gap: 4,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  btn: {
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnText: { color: '#fff', fontWeight: '700' },
  close: { alignSelf: 'center', padding: 8 },
});
