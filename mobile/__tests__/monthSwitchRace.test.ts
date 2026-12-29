import {
  clearMonthSnapshotCache,
  createMonthSnapshot,
  getCachedMonthSnapshot,
  setCachedMonthSnapshot,
} from '../src/data/cache/monthSnapshotCache';
import { buildMonthSummary } from '../src/domain/expenseSummarizer';

/**
 * Mirrors the request-generation guard used by useExpenseStore.loadMonth.
 */
async function loadWithGeneration(
  requestIdRef: { current: number },
  yearMonth: string,
  loader: (yearMonth: string) => Promise<string>,
): Promise<string | null> {
  const requestId = ++requestIdRef.current;
  const value = await loader(yearMonth);
  if (requestId !== requestIdRef.current) return null;
  return value;
}

describe('month switch race guard', () => {
  beforeEach(() => {
    clearMonthSnapshotCache();
  });

  it('ignores stale async responses when a newer month is requested', async () => {
    const requestIdRef = { current: 0 };
    let resolveSlow: (value: string) => void = () => undefined;
    const slow = new Promise<string>(resolve => {
      resolveSlow = resolve;
    });

    const first = loadWithGeneration(requestIdRef, '2026-01', async () => slow);
    const second = loadWithGeneration(requestIdRef, '2026-02', async () => 'feb');

    const secondResult = await second;
    resolveSlow('jan');
    const firstResult = await first;

    expect(secondResult).toBe('feb');
    expect(firstResult).toBeNull();
  });

  it('serves a cached month synchronously before async refresh', () => {
    const detail = buildMonthSummary([], '2026-03');
    setCachedMonthSnapshot(createMonthSnapshot('2026-03', detail));
    expect(getCachedMonthSnapshot('2026-03')?.yearMonth).toBe('2026-03');
  });
});
