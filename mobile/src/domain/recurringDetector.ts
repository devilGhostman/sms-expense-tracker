import { ExpenseTransaction, displayTitle } from '../data/model/types';
import { extractMerchantFingerprint } from './merchantFingerprint';

export type RecurringCandidate = {
  fingerprint: string;
  label: string;
  averageAmount: number;
  hitCount: number;
  lastTimestampMillis: number;
  amountMin: number;
  amountMax: number;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Same fingerprint, ≥3 hits in lookbackDays, amounts within ±tolerance of median.
 */
export function detectRecurring(
  transactions: ExpenseTransaction[],
  options?: {
    lookbackDays?: number;
    minHits?: number;
    amountTolerance?: number;
    now?: number;
  },
): RecurringCandidate[] {
  const lookbackDays = options?.lookbackDays ?? 90;
  const minHits = options?.minHits ?? 3;
  const tolerance = options?.amountTolerance ?? 0.1;
  const now = options?.now ?? Date.now();
  const cutoff = now - lookbackDays * DAY_MS;

  const expenses = transactions.filter(
    txn =>
      txn.type === 'EXPENSE' &&
      !txn.ignored &&
      (txn.spendStatus ?? 'count') === 'count' &&
      txn.timestampMillis >= cutoff,
  );

  const groups = new Map<string, ExpenseTransaction[]>();
  for (const txn of expenses) {
    const fingerprint = extractMerchantFingerprint(txn.body);
    if (!fingerprint) continue;
    const list = groups.get(fingerprint) ?? [];
    list.push(txn);
    groups.set(fingerprint, list);
  }

  const results: RecurringCandidate[] = [];
  for (const [fingerprint, list] of groups) {
    if (list.length < minHits) continue;
    const amounts = list.map(txn => txn.amount).sort((a, b) => a - b);
    const median = amounts[Math.floor(amounts.length / 2)];
    const inBand = list.filter(
      txn => Math.abs(txn.amount - median) <= median * tolerance,
    );
    if (inBand.length < minHits) continue;
    const bandAmounts = inBand.map(txn => txn.amount);
    const averageAmount =
      bandAmounts.reduce((sum, value) => sum + value, 0) / bandAmounts.length;
    const last = Math.max(...inBand.map(txn => txn.timestampMillis));
    results.push({
      fingerprint,
      label:
        displayTitle(inBand[0]).trim() ||
        fingerprint.replace(/^(vpa|payee|token):/, ''),
      averageAmount,
      hitCount: inBand.length,
      lastTimestampMillis: last,
      amountMin: Math.min(...bandAmounts),
      amountMax: Math.max(...bandAmounts),
    });
  }

  return results.sort((a, b) => b.hitCount - a.hitCount || b.averageAmount - a.averageAmount);
}
