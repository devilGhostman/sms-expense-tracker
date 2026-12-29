import React, { useMemo } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import {
  ExpenseTransaction,
  displayTitle,
} from '../../data/model/types';
import { StoredCategory } from '../../data/repository/expenseRepository';
import { AppColors } from '../theme/tokens';

type Props = {
  visible: boolean;
  transaction: ExpenseTransaction | null;
  categories: StoredCategory[];
  colors: AppColors;
  onClose: () => void;
  onSelect: (categoryLabel: string | null) => void;
};

export function AssignCategoryModal({
  visible,
  transaction,
  categories,
  colors,
  onClose,
  onSelect,
}: Props) {
  const insets = useSafeAreaInsets();
  const current = transaction ? displayTitle(transaction) : '';

  const sorted = useMemo(
    () =>
      [...categories].sort((a, b) => {
        if (a.isBuiltin !== b.isBuiltin) return a.isBuiltin ? -1 : 1;
        return a.label.localeCompare(b.label);
      }),
    [categories],
  );

  if (!transaction) return null;

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.ink }]}>
              Set category
            </Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <X color={colors.ink} size={22} />
            </Pressable>
          </View>
          <Text style={[styles.subtitle, { color: colors.inkMuted }]} numberOfLines={2}>
            {displayTitle(transaction)}
          </Text>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {sorted.map(cat => {
              const active = current === cat.label;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => onSelect(cat.label)}
                  style={[
                    styles.row,
                    {
                      borderColor: active ? cat.color : colors.border,
                      backgroundColor: active ? cat.color + '18' : colors.background,
                    },
                  ]}
                >
                  <View style={[styles.dot, { backgroundColor: cat.color }]}>
                    <Text style={styles.letter}>{cat.letter}</Text>
                  </View>
                  <Text style={[styles.label, { color: colors.ink }]}>
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => onSelect(null)}
              style={[styles.row, { borderColor: colors.border }]}
            >
              <Text style={{ color: colors.inkMuted, fontWeight: '600' }}>
                Clear to payment method
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '70%',
    paddingTop: 16,
    paddingHorizontal: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  title: { fontSize: 18, fontWeight: '800' },
  subtitle: { fontSize: 13, marginBottom: 12 },
  list: { flexGrow: 0 },
  listContent: { gap: 8, paddingBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: { color: '#fff', fontWeight: '800', fontSize: 12 },
  label: { fontSize: 15, fontWeight: '700', flex: 1 },
});
