import {
  Lending,
  LendingRepayment,
} from '../src/data/model/types';
import {
  buildBackupPayload,
  parseBackupPayload,
} from '../src/data/backup/ledgerBackup';
import { yearMonthFromTimestamp } from '../src/data/storage/rowMappers';
import {
  DEFAULT_LENDING_QUERY,
  applyLendingQuery,
  deriveLendingWithRepayments,
  lendingMonths,
} from '../src/domain/lendingTotals';
import { LendingWithRepayments } from '../src/data/model/types';

const lending: Lending = {
  id: 1,
  personName: 'Asha',
  amount: 1000,
  lentAt: Date.UTC(2026, 9, 1),
  note: 'Cash',
  transactionId: 42,
  createdAt: Date.UTC(2026, 9, 1),
};

function repayment(
  id: number,
  amount: number,
  receivedAt = Date.UTC(2026, 9, 2),
): LendingRepayment {
  return {
    id,
    lendingId: lending.id,
    amount,
    receivedAt,
    createdAt: receivedAt,
  };
}

describe('deriveLendingWithRepayments', () => {
  it('starts open with zero received and full outstanding', () => {
    const derived = deriveLendingWithRepayments(lending, []);
    expect(derived.receivedTotal).toBe(0);
    expect(derived.outstanding).toBe(1000);
    expect(derived.status).toBe('open');
    expect(derived.repayments).toEqual([]);
  });

  it('marks partial when some money is received', () => {
    const derived = deriveLendingWithRepayments(lending, [repayment(1, 250)]);
    expect(derived.receivedTotal).toBe(250);
    expect(derived.outstanding).toBe(750);
    expect(derived.status).toBe('partial');
  });

  it('marks settled and never goes below zero outstanding', () => {
    const derived = deriveLendingWithRepayments(lending, [
      repayment(1, 600),
      repayment(2, 500),
    ]);
    expect(derived.receivedTotal).toBe(1100);
    expect(derived.outstanding).toBe(0);
    expect(derived.status).toBe('settled');
  });

  it('sorts repayments by received date descending', () => {
    const derived = deriveLendingWithRepayments(lending, [
      repayment(1, 100, Date.UTC(2026, 9, 2)),
      repayment(2, 200, Date.UTC(2026, 9, 5)),
    ]);
    expect(derived.repayments.map(item => item.id)).toEqual([2, 1]);
  });
});

describe('ledger backup lending fields', () => {
  it('parses old backups without lending arrays as empty', () => {
    const raw = JSON.stringify({
      version: 1,
      exportedAt: 1,
      transactions: [],
      categories: [],
      categoryRules: [],
      categoryBudgets: [],
      ignoreRules: [],
    });
    const parsed = parseBackupPayload(raw);
    expect(parsed.lendings).toEqual([]);
    expect(parsed.lendingRepayments).toEqual([]);
  });

  it('round-trips lendings and repayments', () => {
    const payload = buildBackupPayload({
      transactions: [],
      categories: [],
      categoryRules: [],
      categoryBudgets: [],
      ignoreRules: [],
      lendings: [lending],
      lendingRepayments: [repayment(9, 100)],
    });
    const parsed = parseBackupPayload(JSON.stringify(payload));
    expect(parsed.lendings).toHaveLength(1);
    expect(parsed.lendings[0].personName).toBe('Asha');
    expect(parsed.lendingRepayments).toHaveLength(1);
    expect(parsed.lendingRepayments[0].amount).toBe(100);
  });
});

describe('applyLendingQuery', () => {
  const sept = new Date(2026, 8, 10).getTime();
  const octEarly = new Date(2026, 9, 2).getTime();
  const octLate = new Date(2026, 9, 20).getTime();
  const septMonth = yearMonthFromTimestamp(sept);
  const octMonth = yearMonthFromTimestamp(octEarly);

  const ashaOpen = deriveLendingWithRepayments(
    {
      ...lending,
      id: 1,
      personName: 'Asha',
      amount: 1000,
      lentAt: octLate,
    },
    [],
  );
  const raviPartial = deriveLendingWithRepayments(
    {
      ...lending,
      id: 2,
      personName: 'Ravi Kumar',
      amount: 400,
      lentAt: octEarly,
      transactionId: null,
    },
    [repayment(1, 150, octLate)],
  );
  const meeraSettled = deriveLendingWithRepayments(
    {
      ...lending,
      id: 3,
      personName: 'Meera',
      amount: 250,
      lentAt: sept,
      transactionId: null,
    },
    [repayment(2, 250, sept)],
  );
  const items: LendingWithRepayments[] = [ashaOpen, raviPartial, meeraSettled];

  it('filters by person name case-insensitively', () => {
    const result = applyLendingQuery(items, {
      ...DEFAULT_LENDING_QUERY,
      status: 'all',
      search: 'rAvI',
    });
    expect(result.map(item => item.personName)).toEqual(['Ravi Kumar']);
  });

  it('filters by the month money was lent', () => {
    const result = applyLendingQuery(items, {
      ...DEFAULT_LENDING_QUERY,
      status: 'all',
      month: septMonth,
    });
    expect(result.map(item => item.id)).toEqual([3]);
  });

  it('combines month and status filters', () => {
    const result = applyLendingQuery(items, {
      ...DEFAULT_LENDING_QUERY,
      status: 'open',
      month: octMonth,
    });
    expect(result.map(item => item.id).sort()).toEqual([1, 2]);
  });

  it('sorts by lent amount in both directions', () => {
    const desc = applyLendingQuery(items, {
      ...DEFAULT_LENDING_QUERY,
      status: 'all',
      sortKey: 'lent',
      direction: 'desc',
    });
    expect(desc.map(item => item.id)).toEqual([1, 2, 3]);

    const asc = applyLendingQuery(items, {
      ...DEFAULT_LENDING_QUERY,
      status: 'all',
      sortKey: 'lent',
      direction: 'asc',
    });
    expect(asc.map(item => item.id)).toEqual([3, 2, 1]);
  });

  it('sorts by outstanding amount in both directions', () => {
    const desc = applyLendingQuery(items, {
      ...DEFAULT_LENDING_QUERY,
      status: 'all',
      sortKey: 'outstanding',
      direction: 'desc',
    });
    expect(desc.map(item => item.outstanding)).toEqual([1000, 250, 0]);

    const asc = applyLendingQuery(items, {
      ...DEFAULT_LENDING_QUERY,
      status: 'all',
      sortKey: 'outstanding',
      direction: 'asc',
    });
    expect(asc.map(item => item.outstanding)).toEqual([0, 250, 1000]);
  });

  it('returns distinct months newest first', () => {
    expect(lendingMonths(items)).toEqual([octMonth, septMonth]);
  });
});
