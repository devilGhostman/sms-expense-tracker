import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { ExpenseTransaction, displayTitle } from '../../data/model/types';
import { AppColors } from '../theme/tokens';

type Props = {
  visible: boolean;
  transaction: ExpenseTransaction | null;
  colors: AppColors;
  canMarkAsLent: boolean;
  isLent: boolean;
  onClose: () => void;
  onAddNote: () => void;
  onExclude: () => void;
  onReimburse: () => void;
  onMarkAsLent: () => void;
  onDelete?: () => void;
};

export function TransactionMoreSheet({
  visible,
  transaction,
  colors,
  canMarkAsLent,
  isLent,
  onClose,
  onAddNote,
  onExclude,
  onReimburse,
  onMarkAsLent,
  onDelete,
}: Props) {
  if (!transaction) return null;

  const options = [
    { key: 'exclude', label: 'Exclude from spend', onPress: onExclude },
    { key: 'note', label: 'Add note', onPress: onAddNote },
    { key: 'reimburse', label: 'Mark as reimbursed', onPress: onReimburse },
    ...(canMarkAsLent && !isLent
      ? [{ key: 'lend', label: 'Mark as lent', onPress: onMarkAsLent }]
      : []),
    ...(onDelete
      ? [{ key: 'delete', label: 'Delete', onPress: onDelete }]
      : []),
  ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.overlay, { backgroundColor: colors.overlay }]}
        onPress={onClose}
      >
        <Pressable
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
          onPress={() => {}}
        >
          <Text style={[styles.title, { color: colors.ink }]}>
            {displayTitle(transaction)}
          </Text>
          <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
            Update this transaction
          </Text>
          {options.map(option => (
            <Pressable
              key={option.key}
              onPress={() => {
                onClose();
                option.onPress();
              }}
              style={[styles.row, { borderColor: colors.border }]}
            >
              <Text style={{ color: colors.ink, fontWeight: '700' }}>
                {option.label}
              </Text>
            </Pressable>
          ))}
          <Pressable onPress={onClose} style={styles.cancel}>
            <Text style={{ color: colors.inkMuted, fontWeight: '700' }}>
              Cancel
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 16,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  title: { fontSize: 17, fontWeight: '800' },
  subtitle: { marginTop: 4, marginBottom: 8, fontSize: 13 },
  row: {
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cancel: {
    paddingVertical: 14,
    alignItems: 'center',
  },
});
