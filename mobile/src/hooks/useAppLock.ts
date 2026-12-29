import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import {
  AppLockPrefs,
  changePin,
  disableLock,
  enableLock,
  hasPin,
  loadAppLockPrefs,
  setAppLockPrefs,
  verifyPin,
} from '../security/appLockStore';
import {
  authenticateWithBiometrics,
  isBiometricAvailable,
} from '../security/biometrics';

export function useAppLock() {
  const [prefs, setPrefs] = useState<AppLockPrefs>(loadAppLockPrefs);
  // Lock immediately from sync prefs so the home UI never flashes first.
  const [locked, setLocked] = useState(
    () => loadAppLockPrefs().lockEnabled,
  );
  const [ready, setReady] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const backgroundedAt = useRef<number | null>(null);
  const appState = useRef<AppStateStatus>(
    (AppState.currentState as AppStateStatus | null) ?? 'active',
  );

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      const nextPrefs = loadAppLockPrefs();
      const pinExists = await hasPin();
      const bio =
        Platform.OS === 'android' ? await isBiometricAvailable() : false;
      if (!active) return;
      setPrefs(nextPrefs);
      setBiometricAvailable(bio);
      setLocked(Boolean(nextPrefs.lockEnabled && pinExists));
      setReady(true);
    };
    bootstrap().catch(() => {
      if (!active) return;
      // Keep locked if prefs say so — don't briefly expose the app on error.
      const nextPrefs = loadAppLockPrefs();
      setPrefs(nextPrefs);
      setLocked(nextPrefs.lockEnabled);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onChange = (next: AppStateStatus) => {
      const prev = appState.current;
      appState.current = next;

      if (
        (next === 'background' || next === 'inactive') &&
        prev === 'active'
      ) {
        backgroundedAt.current = Date.now();
        return;
      }

      if (next === 'active' && prev !== 'active') {
        const current = loadAppLockPrefs();
        if (!current.lockEnabled) {
          setLocked(false);
          return;
        }
        const started = backgroundedAt.current;
        backgroundedAt.current = null;
        if (started == null) return;
        if (Date.now() - started >= current.graceMs) {
          setLocked(true);
        }
      }
    };

    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, []);

  const unlockWithPin = useCallback(async (pin: string) => {
    const ok = await verifyPin(pin);
    if (ok) setLocked(false);
    return ok;
  }, []);

  const unlockWithBiometric = useCallback(async () => {
    if (Platform.OS !== 'android') return false;
    const current = loadAppLockPrefs();
    if (!current.biometricEnabled) return false;
    const result = await authenticateWithBiometrics();
    if (result === 'success') {
      setLocked(false);
      return true;
    }
    return false;
  }, []);

  const enableAppLock = useCallback(async (pin: string) => {
    const next = await enableLock(pin);
    setPrefs(next);
    setLocked(false);
    return next;
  }, []);

  const disableAppLock = useCallback(async (currentPin: string) => {
    const next = await disableLock(currentPin);
    setPrefs(next);
    setLocked(false);
    return next;
  }, []);

  const updateBiometric = useCallback(
    async (enabled: boolean) => {
      if (Platform.OS !== 'android') return prefs;
      if (enabled) {
        const available = await isBiometricAvailable();
        if (!available) return prefs;
        const auth = await authenticateWithBiometrics(
          'Confirm fingerprint to enable unlock',
        );
        if (auth !== 'success') return prefs;
      }
      const next = setAppLockPrefs({ biometricEnabled: enabled });
      setPrefs(next);
      return next;
    },
    [prefs],
  );

  const updatePin = useCallback(async (oldPin: string, nextPin: string) => {
    await changePin(oldPin, nextPin);
  }, []);

  const biometricEnabled =
    Platform.OS === 'android' && prefs.biometricEnabled && biometricAvailable;

  return {
    ready,
    locked: prefs.lockEnabled ? locked : false,
    prefs,
    biometricAvailable,
    biometricEnabled,
    unlockWithPin,
    unlockWithBiometric,
    enableAppLock,
    disableAppLock,
    updateBiometric,
    updatePin,
  };
}
