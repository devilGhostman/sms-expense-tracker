import React, { useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Delete, Fingerprint } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppColors } from '../theme/tokens';

type Props = {
  colors: AppColors;
  biometricEnabled: boolean;
  onUnlockWithPin: (pin: string) => Promise<boolean>;
  onUnlockWithBiometric: () => Promise<boolean>;
};

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

export function LockScreen({
  colors,
  biometricEnabled,
  onUnlockWithPin,
  onUnlockWithBiometric,
}: Props) {
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const prompted = useRef(false);

  useEffect(() => {
    if (Platform.OS !== 'android' || !biometricEnabled || prompted.current) {
      return;
    }
    prompted.current = true;
    onUnlockWithBiometric().catch(() => undefined);
  }, [biometricEnabled, onUnlockWithBiometric]);

  const tryUnlock = async (nextPin: string) => {
    if (busy || nextPin.length < 4) return;
    setBusy(true);
    setError(null);
    try {
      const ok = await onUnlockWithPin(nextPin);
      if (!ok) {
        setError('Incorrect PIN');
        setPin('');
      }
    } finally {
      setBusy(false);
    }
  };

  const onKey = (key: string) => {
    if (busy) return;
    if (key === 'del') {
      setPin(prev => prev.slice(0, -1));
      setError(null);
      return;
    }
    if (!/^\d$/.test(key)) return;
    setPin(prev => {
      if (prev.length >= 6) return prev;
      return prev + key;
    });
  };

  const dotCount = Math.max(4, Math.min(6, pin.length || 4));

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top + 24,
          paddingBottom: insets.bottom + 24,
        },
      ]}
    >
      <Text style={[styles.brand, { color: colors.primary }]}>Ledger</Text>
      <Text style={[styles.title, { color: colors.ink }]}>Enter PIN</Text>
      <Text style={[styles.copy, { color: colors.inkMuted }]}>
        Unlock to view your spending
      </Text>

      <View style={styles.dots}>
        {Array.from({ length: dotCount }, (_, i) => (
          <View
            key={i}
            style={[
              styles.dot,
              {
                borderColor: colors.border,
                backgroundColor:
                  i < pin.length ? colors.primary : 'transparent',
              },
            ]}
          />
        ))}
      </View>

      {error ? (
        <Text style={[styles.error, { color: colors.danger }]}>{error}</Text>
      ) : (
        <Text style={styles.errorPlaceholder}> </Text>
      )}

      <View style={styles.pad}>
        {KEYS.map((key, index) => {
          if (key === '') {
            if (Platform.OS === 'android' && biometricEnabled) {
              return (
                <Pressable
                  key={`bio-${index}`}
                  onPress={() => onUnlockWithBiometric()}
                  style={styles.key}
                >
                  <Fingerprint color={colors.primary} size={28} />
                </Pressable>
              );
            }
            return <View key={`empty-${index}`} style={styles.key} />;
          }
          if (key === 'del') {
            return (
              <Pressable
                key="del"
                onPress={() => onKey('del')}
                style={styles.key}
              >
                <Delete color={colors.inkMuted} size={26} />
              </Pressable>
            );
          }
          return (
            <Pressable
              key={key}
              onPress={() => onKey(key)}
              style={[
                styles.key,
                styles.keyDigit,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.keyText, { color: colors.ink }]}>{key}</Text>
            </Pressable>
          );
        })}
      </View>

      {pin.length >= 4 ? (
        <Pressable
          onPress={() => tryUnlock(pin)}
          disabled={busy}
          style={[styles.unlockBtn, { backgroundColor: colors.primary }]}
        >
          <Text style={styles.unlockText}>Unlock</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
    elevation: 1000,
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  brand: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 28,
  },
  title: { fontSize: 28, fontWeight: '800' },
  copy: { fontSize: 14, marginTop: 8, marginBottom: 28 },
  dots: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 8,
    minHeight: 16,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
  },
  error: { fontSize: 13, fontWeight: '600', marginBottom: 12 },
  errorPlaceholder: { fontSize: 13, marginBottom: 12 },
  pad: {
    width: '100%',
    maxWidth: 320,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
  },
  key: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyDigit: {
    borderWidth: 1,
  },
  keyText: { fontSize: 26, fontWeight: '700' },
  unlockBtn: {
    marginTop: 20,
    borderRadius: 14,
    paddingHorizontal: 28,
    paddingVertical: 14,
  },
  unlockText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});
