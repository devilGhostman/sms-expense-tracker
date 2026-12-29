import type { DB } from '@op-engineering/op-sqlite';
import { getDatabase } from './sqliteDatabase';

export type CategoryRule = {
  id: number;
  fingerprint: string;
  categoryLabel: string;
  sourceTransactionId: number | null;
  updatedAt: number;
};

export async function listCategoryRules(
  dbOverride?: DB,
): Promise<
  Array<{
    fingerprint: string;
    categoryLabel: string;
    sourceTransactionId: number | null;
  }>
> {
  const db = dbOverride ?? (await getDatabase());
  const result = db.executeSync(
    `SELECT fingerprint, category_label, source_transaction_id
     FROM category_rules`,
  );
  return result.rows.map(row => ({
    fingerprint: String(row.fingerprint),
    categoryLabel: String(row.category_label),
    sourceTransactionId:
      row.source_transaction_id == null
        ? null
        : Number(row.source_transaction_id),
  }));
}

export async function upsertCategoryRule(input: {
  fingerprint: string;
  categoryLabel: string;
  sourceTransactionId?: number | null;
  db?: DB;
}): Promise<void> {
  const db = input.db ?? (await getDatabase());
  db.executeSync(
    `INSERT INTO category_rules (fingerprint, category_label, source_transaction_id, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(fingerprint) DO UPDATE SET
       category_label = excluded.category_label,
       source_transaction_id = excluded.source_transaction_id,
       updated_at = excluded.updated_at`,
    [
      input.fingerprint,
      input.categoryLabel,
      input.sourceTransactionId ?? null,
      Date.now(),
    ],
  );
}

export async function deleteCategoryRuleByFingerprint(
  fingerprint: string,
): Promise<void> {
  const db = await getDatabase();
  db.executeSync('DELETE FROM category_rules WHERE fingerprint = ?', [
    fingerprint,
  ]);
}

export async function findCategoryLabelForFingerprint(
  fingerprint: string,
  dbOverride?: DB,
): Promise<string | null> {
  const db = dbOverride ?? (await getDatabase());
  const result = db.executeSync(
    'SELECT category_label FROM category_rules WHERE fingerprint = ? LIMIT 1',
    [fingerprint],
  );
  const label = result.rows[0]?.category_label;
  return typeof label === 'string' ? label : null;
}

export async function loadAllCategoryRules(
  dbOverride?: DB,
): Promise<Map<string, string>> {
  const db = dbOverride ?? (await getDatabase());
  const result = db.executeSync(
    'SELECT fingerprint, category_label FROM category_rules',
  );
  const map = new Map<string, string>();
  for (const row of result.rows) {
    const fingerprint = row.fingerprint;
    const label = row.category_label;
    if (typeof fingerprint === 'string' && typeof label === 'string') {
      map.set(fingerprint, label);
    }
  }
  return map;
}
