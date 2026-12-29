jest.mock('../src/data/storage/smsWatermarkStore', () => {
  const store = new Map<string, string | number>();
  const mmkv = {
    getString: (key: string) =>
      typeof store.get(key) === 'string' ? (store.get(key) as string) : undefined,
    set: (key: string, value: string | number) => {
      store.set(key, value);
    },
    remove: (key: string) => {
      store.delete(key);
    },
    contains: (key: string) => store.has(key),
    __store: store,
  };
  return {
    getSmsLastScanMillis: jest.fn(
      () => (store.get('sms_last_scan_millis') as number) ?? 0,
    ),
    setSmsLastScanMillis: jest.fn((value: number) => {
      store.set('sms_last_scan_millis', value);
    }),
    resetSmsLastScan: jest.fn(() => {
      store.delete('sms_last_scan_millis');
    }),
    getTransactionMmkv: () => mmkv,
  };
});

jest.mock('../src/data/storage/sqliteDatabase', () => {
  const meta = new Map<string, string>();
  const db = {
    executeSync: jest.fn(),
    transaction: jest.fn(async (fn: (tx: unknown) => Promise<void>) => {
      await fn({
        execute: jest.fn(async () => ({ rows: [], rowsAffected: 0 })),
      });
    }),
  };
  return {
    getDatabase: jest.fn(async () => db),
    getMeta: jest.fn((_: unknown, key: string) => meta.get(key) ?? null),
    setMeta: jest.fn((_: unknown, key: string, value: string) => {
      meta.set(key, value);
    }),
    __meta: meta,
    __db: db,
  };
});

jest.mock('../src/data/storage/transactionDao', () => ({
  countTransactions: jest.fn(),
  importTransactionsReplace: jest.fn(),
}));

import { migrateMmkvToSqliteIfNeeded } from '../src/data/storage/mmkvToSqliteMigration';
import * as sqliteDatabase from '../src/data/storage/sqliteDatabase';
import * as transactionDao from '../src/data/storage/transactionDao';
import { getTransactionMmkv } from '../src/data/storage/smsWatermarkStore';

type MockMmkv = {
  getString: (key: string) => string | undefined;
  set: (key: string, value: string | number) => void;
  remove: (key: string) => void;
  contains: (key: string) => boolean;
  __store: Map<string, string | number>;
};

const mockDao = transactionDao as jest.Mocked<typeof transactionDao>;
const mockDb = sqliteDatabase as typeof sqliteDatabase & {
  __meta: Map<string, string>;
};

describe('migrateMmkvToSqliteIfNeeded', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDb.__meta.clear();
    const mmkv = getTransactionMmkv() as unknown as MockMmkv;
    mmkv.__store.clear();
    mockDao.countTransactions.mockResolvedValue(0);
    mockDao.importTransactionsReplace.mockResolvedValue(undefined);
  });

  it('commits with zero imports when MMKV is empty', async () => {
    const result = await migrateMmkvToSqliteIfNeeded();
    expect(result).toEqual({ status: 'committed', importedCount: 0 });
    expect(mockDao.importTransactionsReplace).not.toHaveBeenCalled();
    expect(mockDb.__meta.get('mmkv_migration_status')).toBe('committed');
  });

  it('imports normalized MMKV rows and verifies counts', async () => {
    const mmkv = getTransactionMmkv() as unknown as MockMmkv;
    mmkv.set(
      'transactions_v2',
      JSON.stringify({
        schemaVersion: 2,
        transactions: [
          {
            id: 1,
            amount: 40,
            body: 'paid',
            timestampMillis: 1_700_000_000_000,
            method: 'UPI',
            type: 'EXPENSE',
            source: 'SMS',
          },
        ],
      }),
    );
    mockDao.countTransactions.mockResolvedValue(1);

    const result = await migrateMmkvToSqliteIfNeeded();

    expect(mockDao.importTransactionsReplace).toHaveBeenCalled();
    expect(result.importedCount).toBe(1);
    expect(result.status).toBe('committed');
    expect(mmkv.contains('transactions_v2_backup')).toBe(true);
  });

  it('is idempotent after commit', async () => {
    mockDb.__meta.set('mmkv_migration_status', 'committed');
    mockDb.__meta.set('mmkv_migration_count', '3');
    const result = await migrateMmkvToSqliteIfNeeded();
    expect(result).toEqual({ status: 'committed', importedCount: 3 });
    expect(mockDao.importTransactionsReplace).not.toHaveBeenCalled();
  });

  it('preserves the SMS watermark key while migrating', async () => {
    const mmkv = getTransactionMmkv() as unknown as MockMmkv;
    mmkv.set('sms_last_scan_millis', 12345);
    await migrateMmkvToSqliteIfNeeded();
    expect(mmkv.__store.get('sms_last_scan_millis')).toBe(12345);
  });
});
