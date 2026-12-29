import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import { AppColors } from '../theme/tokens';

type Props = {
  colors: AppColors;
  onRequestPermission: () => void;
  loading?: boolean;
};

export function PermissionPrompt({
  colors,
  onRequestPermission,
  loading,
}: Props) {
  return (
    <View
      style={[
        styles.root,
        { backgroundColor: colors.primarySoft, borderColor: colors.border },
      ]}
    >
      <ShieldCheck color={colors.primary} size={24} strokeWidth={2} />
      <View style={styles.body}>
        <Text style={[styles.title, { color: colors.ink }]}>Import bank SMS</Text>
        <Text style={[styles.copy, { color: colors.inkMuted }]}>
          Grant access to parse bank alerts locally. You can continue using
          manual tracking without it.
        </Text>
        <Pressable
          disabled={loading}
          onPress={onRequestPermission}
          style={({ pressed }) => [
            styles.cta,
            {
              backgroundColor: colors.primary,
              opacity: pressed || loading ? 0.8 : 1,
            },
          ]}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.ctaText}>Grant permission</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
  },
  body: { flex: 1 },
  title: {
    fontSize: 15,
    fontWeight: '800',
  },
  copy: {
    marginTop: 4,
    fontSize: 13,
    lineHeight: 18,
  },
  cta: {
    alignSelf: 'flex-start',
    marginTop: 12,
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
});
