import { createMMKV } from 'react-native-mmkv';

const SMS_LAST_SCAN_KEY = 'sms_last_scan_millis';

const storage = createMMKV({
  id: 'sms-expense-tracker',
});

export function getSmsLastScanMillis(): number {
  return storage.getNumber(SMS_LAST_SCAN_KEY) ?? 0;
}

export function setSmsLastScanMillis(timestampMillis: number): void {
  if (timestampMillis > 0) {
    storage.set(SMS_LAST_SCAN_KEY, timestampMillis);
  }
}

export function resetSmsLastScan(): void {
  storage.remove(SMS_LAST_SCAN_KEY);
}

/** Exposed for migration only — same MMKV instance as watermark. */
export function getTransactionMmkv() {
  return storage;
}
