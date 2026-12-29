import {
  CURRENT_STORAGE_SCHEMA_VERSION,
  migrateTransactionStore,
} from '../src/data/storage/migrations';

describe('transaction storage migrations', () => {
  it('migrates the legacy array and applies safe defaults', () => {
    const result = migrateTransactionStore([
      {
        id: 1,
        amount: 99,
        body: 'legacy',
        timestampMillis: 123,
        method: 'UPI',
      },
    ]);

    expect(result.schemaVersion).toBe(CURRENT_STORAGE_SCHEMA_VERSION);
    expect(result.transactions[0]).toMatchObject({
      id: 1,
      type: 'EXPENSE',
      source: 'SMS',
      title: null,
      summary: null,
    });
  });

  it('drops malformed rows instead of corrupting the store', () => {
    const result = migrateTransactionStore({
      schemaVersion: 1,
      transactions: [{ id: 'bad' }, null],
    });
    expect(result.transactions).toEqual([]);
  });
});
