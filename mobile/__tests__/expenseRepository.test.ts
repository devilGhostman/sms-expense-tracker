jest.mock('../src/data/storage/transactionDao', () => ({
  deleteFailedOrDeclinedSms: jest.fn(),
  deleteManualById: jest.fn(),
  getGlobalTotals: jest.fn(),
  getMonthSpendTotal: jest.fn(),
  getTransactionsForMonth: jest.fn(),
  getTransactionsInRange: jest.fn(),
  insertTransaction: jest.fn(),
  upsertTransactions: jest.fn(),
}));

jest.mock('../src/data/storage/mmkvToSqliteMigration', () => ({
  migrateMmkvToSqliteIfNeeded: jest.fn(),
}));

jest.mock('../src/data/storage/sqliteDatabase', () => ({
  initializeDatabase: jest.fn(),
}));

jest.mock('../src/data/storage/smsWatermarkStore', () => ({
  getSmsLastScanMillis: jest.fn(),
  setSmsLastScanMillis: jest.fn(),
}));

jest.mock('../src/data/sms/smsInbox', () => ({
  isSmsReadingSupported: jest.fn(),
  parseDemoInbox: jest.fn(),
  readExpensesFromInbox: jest.fn(),
}));

jest.mock('../src/data/cache/monthSnapshotCache', () => ({
  clearMonthSnapshotCache: jest.fn(),
  createMonthSnapshot: jest.fn((_yearMonth, detail) => ({
    yearMonth: _yearMonth,
    rulesVersion: 1,
    detail,
    approximateTxnCount: detail.selectedMonthTransactions.length,
  })),
  getCachedMonthSnapshot: jest.fn(() => null),
  invalidateMonthSnapshots: jest.fn(),
  mergeSnapshotIntoSummary: jest.fn((detail, monthlySpends, nowMonth) => ({
    currentMonthTotal: 0,
    currentYearTotal: 0,
    overallTotal: 0,
    monthlySpends,
    ...detail,
    selectedMonth: detail.selectedMonth || nowMonth,
  })),
  setCachedMonthSnapshot: jest.fn(),
}));

import { refreshFromSms } from '../src/data/repository/expenseRepository';
import * as smsInbox from '../src/data/sms/smsInbox';
import * as smsWatermark from '../src/data/storage/smsWatermarkStore';
import * as transactionDao from '../src/data/storage/transactionDao';

const mockSms = smsInbox as jest.Mocked<typeof smsInbox>;
const mockDao = transactionDao as jest.Mocked<typeof transactionDao>;
const mockWatermark = smsWatermark as jest.Mocked<typeof smsWatermark>;

describe('refreshFromSms', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWatermark.getSmsLastScanMillis.mockReturnValue(0);
    mockDao.deleteFailedOrDeclinedSms.mockResolvedValue([]);
    mockDao.upsertTransactions.mockResolvedValue([]);
    mockDao.getTransactionsForMonth.mockResolvedValue([]);
    mockDao.getGlobalTotals.mockResolvedValue({
      currentMonthTotal: 0,
      currentYearTotal: 0,
      overallTotal: 0,
      monthlySpends: [],
    });
  });

  it('returns demo data without persisting it', async () => {
    const demo = [
      {
        id: 1,
        amount: 10,
        body: 'demo',
        timestampMillis: Date.now(),
        method: 'UPI' as const,
        type: 'EXPENSE' as const,
        source: 'SMS' as const,
        title: 'UPI',
      },
    ];
    mockSms.isSmsReadingSupported.mockReturnValue(false);
    mockSms.parseDemoInbox.mockReturnValue(demo);

    const result = await refreshFromSms({ useDemoIfUnavailable: true });
    expect(result.isDemo).toBe(true);
    expect(result.summary.selectedMonthTransactions).toHaveLength(1);
    expect(mockDao.upsertTransactions).not.toHaveBeenCalled();
    expect(mockWatermark.setSmsLastScanMillis).not.toHaveBeenCalled();
  });

  it('uses an overlap for incremental reads and advances the watermark', async () => {
    const transactions = [
      {
        id: 1,
        amount: 100,
        body: 'Rs. 100 paid via UPI',
        timestampMillis: 200_000,
        method: 'UPI' as const,
        type: 'EXPENSE' as const,
        source: 'SMS' as const,
        title: 'UPI',
      },
    ];
    mockSms.isSmsReadingSupported.mockReturnValue(true);
    mockWatermark.getSmsLastScanMillis.mockReturnValue(180_000);
    mockSms.readExpensesFromInbox.mockResolvedValue({
      transactions: [...transactions],
      latestTimestampMillis: 200_000,
    });
    mockDao.upsertTransactions.mockResolvedValue(['1970-01']);

    const result = await refreshFromSms();

    expect(mockSms.readExpensesFromInbox).toHaveBeenCalledWith({
      minDateMillis: 120_000,
    });
    expect(mockWatermark.setSmsLastScanMillis).toHaveBeenCalledWith(200_000);
    expect(result.isDemo).toBe(false);
  });

  it('starts a full rescan at the beginning of the inbox', async () => {
    mockSms.isSmsReadingSupported.mockReturnValue(true);
    mockWatermark.getSmsLastScanMillis.mockReturnValue(180_000);
    mockSms.readExpensesFromInbox.mockResolvedValue({
      transactions: [],
      latestTimestampMillis: 0,
    });

    await refreshFromSms({ fullRescan: true });

    expect(mockSms.readExpensesFromInbox).toHaveBeenCalledWith({
      minDateMillis: 0,
    });
  });
});
