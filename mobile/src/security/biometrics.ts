import { Platform } from 'react-native';
import ReactNativeBiometrics from 'react-native-biometrics';

const rnBiometrics = new ReactNativeBiometrics({
  allowDeviceCredentials: false,
});

/** Biometrics are Android-only per product decision; iOS is always PIN-only. */
export async function isBiometricAvailable(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const result = await rnBiometrics.isSensorAvailable();
    return Boolean(result.available);
  } catch {
    return false;
  }
}

export type BiometricAuthResult = 'success' | 'cancel' | 'fail';

export async function authenticateWithBiometrics(
  promptMessage = 'Unlock Ledger',
): Promise<BiometricAuthResult> {
  if (Platform.OS !== 'android') return 'fail';
  try {
    const result = await rnBiometrics.simplePrompt({
      promptMessage,
      cancelButtonText: 'Use PIN',
    });
    if (result.success) return 'success';
    return 'cancel';
  } catch {
    return 'fail';
  }
}
