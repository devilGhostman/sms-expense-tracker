import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Bell, MoreHorizontal, Tag } from 'lucide-react-native';
import { AppColors } from '../theme/tokens';

type Props = {
  colors: AppColors;
  showRemind?: boolean;
  onRemind: () => void;
  onCategorize: () => void;
  onOpenMore: () => void;
};

export function TransactionRowActions({
  colors,
  showRemind = false,
  onRemind,
  onCategorize,
  onOpenMore,
}: Props) {
  return (
    <View style={styles.row}>
      {showRemind ? (
        <Pressable onPress={onRemind} hitSlop={8}>
          <Bell color={colors.primary} size={16} />
        </Pressable>
      ) : null}
      <Pressable onPress={onCategorize} hitSlop={8}>
        <Tag color={colors.primary} size={16} />
      </Pressable>
      <Pressable onPress={onOpenMore} hitSlop={8}>
        <MoreHorizontal color={colors.inkMuted} size={16} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
