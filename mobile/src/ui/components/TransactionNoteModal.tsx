import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ExpenseTransaction } from '../../data/model/types';
import { AppColors } from '../theme/tokens';

type Props = {
  visible: boolean;
  transaction: ExpenseTransaction | null;
  colors: AppColors;
  onClose: () => void;
  onSave: (note: string | null) => Promise<void>;
};

export function TransactionNoteModal({
  visible,
  transaction,
  colors,
  onClose,
  onSave,
}: Props) {
  const [note, setNote] = useState('');

  useEffect(() => {
    setNote(transaction?.userNote ?? '');
  }, [transaction]);

  if (!transaction) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.title, { color: colors.ink }]}>Note</Text>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Add a note"
            placeholderTextColor={colors.inkFaint}
            multiline
            style={[
              styles.input,
              {
                color: colors.ink,
                borderColor: colors.border,
                backgroundColor: colors.background,
              },
            ]}
          />
          <View style={styles.row}>
            <Pressable onPress={onClose} style={styles.btnGhost}>
              <Text style={{ color: colors.inkMuted, fontWeight: '700' }}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={async () => {
                await onSave(note.trim() || null);
                onClose();
              }}
              style={[styles.btn, { backgroundColor: colors.primary }]}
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
    minHeight: 88,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    textAlignVertical: 'top',
  },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12 },
  btnGhost: { paddingVertical: 10, paddingHorizontal: 12 },
  btn: { borderRadius: 10, paddingVertical: 10, paddingHorizontal: 16 },
  btnText: { color: '#fff', fontWeight: '700' },
});
