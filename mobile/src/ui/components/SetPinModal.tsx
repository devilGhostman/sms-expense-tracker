import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { isValidPin } from '../../security/appLockStore';
import { AppColors } from '../theme/tokens';

export type SetPinMode = 'enable' | 'change' | 'disable';

type Props = {
  visible: boolean;
  mode: SetPinMode;
  colors: AppColors;
  onClose: () => void;
  onEnable: (pin: string) => Promise<void>;
  onChange: (oldPin: string, nextPin: string) => Promise<void>;
  onDisable: (currentPin: string) => Promise<void>;
};

export function SetPinModal({
  visible,
  mode,
  colors,
  onClose,
  onEnable,
  onChange,
  onDisable,
}: Props) {
  const [currentPin, setCurrentPin] = useState('');
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setCurrentPin('');
    setPin('');
    setConfirm('');
    setError(null);
    setBusy(false);
  }, [visible, mode]);

  const title =
    mode === 'enable'
      ? 'Set app lock PIN'
      : mode === 'change'
        ? 'Change PIN'
        : 'Disable app lock';

  const submit = async () => {
    setError(null);
    setBusy(true);
    try {
      if (mode === 'disable') {
        if (!isValidPin(currentPin)) {
          setError('Enter your current PIN');
          return;
        }
        await onDisable(currentPin);
        onClose();
        return;
      }

      if (mode === 'change') {
        if (!isValidPin(currentPin)) {
          setError('Enter your current PIN');
          return;
        }
      }

      if (!isValidPin(pin)) {
        setError('PIN must be 4–6 digits');
        return;
      }
      if (pin !== confirm) {
        setError('PINs do not match');
        return;
      }

      if (mode === 'enable') {
        await onEnable(pin);
      } else {
        await onChange(currentPin, pin);
      }
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
          <Text style={[styles.copy, { color: colors.inkMuted }]}>
            Local PIN only. This does not encrypt your database.
          </Text>

          {mode !== 'enable' ? (
            <TextInput
              value={currentPin}
              onChangeText={text =>
                setCurrentPin(text.replace(/\D/g, '').slice(0, 6))
              }
              keyboardType="number-pad"
              secureTextEntry
              maxLength={6}
              placeholder="Current PIN"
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
          ) : null}

          {mode !== 'disable' ? (
            <>
              <TextInput
                value={pin}
                onChangeText={text =>
                  setPin(text.replace(/\D/g, '').slice(0, 6))
                }
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                placeholder="New PIN (4–6 digits)"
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
                value={confirm}
                onChangeText={text =>
                  setConfirm(text.replace(/\D/g, '').slice(0, 6))
                }
                keyboardType="number-pad"
                secureTextEntry
                maxLength={6}
                placeholder="Confirm PIN"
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
            </>
          ) : null}

          {error ? (
            <Text style={[styles.error, { color: colors.danger }]}>{error}</Text>
          ) : null}

          <View style={styles.actions}>
            <Pressable onPress={onClose} style={styles.secondary}>
              <Text style={{ color: colors.inkMuted, fontWeight: '700' }}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={submit}
              disabled={busy}
              style={[
                styles.primary,
                {
                  backgroundColor:
                    mode === 'disable' ? colors.danger : colors.primary,
                },
              ]}
            >
              <Text style={styles.primaryText}>
                {mode === 'disable' ? 'Disable' : 'Save'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 18, 32, 0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  title: { fontSize: 20, fontWeight: '800' },
  copy: { fontSize: 13, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
    letterSpacing: 4,
  },
  error: { fontSize: 13, fontWeight: '600' },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 8,
  },
  secondary: { paddingHorizontal: 12, paddingVertical: 10 },
  primary: {
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  primaryText: { color: '#fff', fontWeight: '800' },
});
