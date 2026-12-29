import { Platform } from 'react-native';
import * as Keychain from 'react-native-keychain';
import { createMMKV } from 'react-native-mmkv';
import { sha256Hex } from './sha256';

const PREFS_KEY = 'app_lock_prefs_v1';
const PIN_SERVICE = 'com.localexpensetracker.app_lock_pin';
const GRACE_MS = 15_000;

export type AppLockPrefs = {
  lockEnabled: boolean;
  biometricEnabled: boolean;
  graceMs: number;
};

const DEFAULT_PREFS: AppLockPrefs = {
  lockEnabled: false,
  biometricEnabled: false,
  graceMs: GRACE_MS,
};

const storage = createMMKV({ id: 'ledger-app-lock' });

function randomSalt(): string {
  const bytes = new Uint8Array(16);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

export function isValidPin(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export function loadAppLockPrefs(): AppLockPrefs {
  const raw = storage.getString(PREFS_KEY);
  if (!raw) return { ...DEFAULT_PREFS };
  try {
    const parsed = JSON.parse(raw) as Partial<AppLockPrefs>;
    return {
      lockEnabled: Boolean(parsed.lockEnabled),
      biometricEnabled:
        Platform.OS === 'android' ? Boolean(parsed.biometricEnabled) : false,
      graceMs:
        typeof parsed.graceMs === 'number' && parsed.graceMs > 0
          ? parsed.graceMs
          : GRACE_MS,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function setAppLockPrefs(
  update: Partial<AppLockPrefs>,
): AppLockPrefs {
  const current = loadAppLockPrefs();
  const next: AppLockPrefs = {
    ...current,
    ...update,
    biometricEnabled:
      Platform.OS === 'android'
        ? update.biometricEnabled ?? current.biometricEnabled
        : false,
    graceMs: GRACE_MS,
  };
  storage.set(PREFS_KEY, JSON.stringify(next));
  return next;
}

export async function hasPin(): Promise<boolean> {
  const creds = await Keychain.getGenericPassword({ service: PIN_SERVICE });
  return Boolean(creds && creds.password);
}

async function hashPin(pin: string, salt: string): Promise<string> {
  return sha256Hex(`${salt}:${pin}`);
}

export async function setPin(pin: string): Promise<void> {
  if (!isValidPin(pin)) {
    throw new Error('PIN must be 4–6 digits');
  }
  const salt = randomSalt();
  const hash = await hashPin(pin, salt);
  await Keychain.setGenericPassword(salt, hash, {
    service: PIN_SERVICE,
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function verifyPin(pin: string): Promise<boolean> {
  if (!isValidPin(pin)) return false;
  const creds = await Keychain.getGenericPassword({ service: PIN_SERVICE });
  if (!creds || !creds.password) return false;
  const salt = creds.username;
  const expected = creds.password;
  const actual = await hashPin(pin, salt);
  return actual === expected;
}

export async function clearPin(): Promise<void> {
  await Keychain.resetGenericPassword({ service: PIN_SERVICE });
}

export async function enableLock(pin: string): Promise<AppLockPrefs> {
  await setPin(pin);
  return setAppLockPrefs({ lockEnabled: true });
}

export async function disableLock(currentPin: string): Promise<AppLockPrefs> {
  const ok = await verifyPin(currentPin);
  if (!ok) throw new Error('Incorrect PIN');
  await clearPin();
  return setAppLockPrefs({ lockEnabled: false, biometricEnabled: false });
}

export async function changePin(
  oldPin: string,
  nextPin: string,
): Promise<void> {
  const ok = await verifyPin(oldPin);
  if (!ok) throw new Error('Incorrect PIN');
  if (!isValidPin(nextPin)) {
    throw new Error('PIN must be 4–6 digits');
  }
  await setPin(nextPin);
}
