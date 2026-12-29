import type { DB } from '@op-engineering/op-sqlite';
import { IgnoreRule } from '../model/types';
import { extractMerchantFingerprint } from '../../domain/merchantFingerprint';
import { getDatabase } from './sqliteDatabase';

function mapRow(row: Record<string, unknown>): IgnoreRule {
  return {
    id: Number(row.id),
    kind: row.kind as IgnoreRule['kind'],
    value: String(row.value),
    createdAt: Number(row.created_at),
  };
}

export async function listIgnoreRules(dbOverride?: DB): Promise<IgnoreRule[]> {
  const db = dbOverride ?? (await getDatabase());
  const result = db.executeSync(
    `SELECT id, kind, value, created_at
     FROM ignore_rules
     ORDER BY created_at DESC`,
  );
  return result.rows.map(row => mapRow(row as Record<string, unknown>));
}

export async function addIgnoreRule(
  kind: IgnoreRule['kind'],
  value: string,
): Promise<IgnoreRule[]> {
  const db = await getDatabase();
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return listIgnoreRules(db);
  db.executeSync(
    `INSERT OR IGNORE INTO ignore_rules (kind, value, created_at)
     VALUES (?, ?, ?)`,
    [kind, trimmed, Date.now()],
  );
  return listIgnoreRules(db);
}

export async function deleteIgnoreRule(id: number): Promise<IgnoreRule[]> {
  const db = await getDatabase();
  db.executeSync('DELETE FROM ignore_rules WHERE id = ?', [id]);
  return listIgnoreRules(db);
}

export function matchesIgnoreRules(
  body: string,
  rules: IgnoreRule[],
): boolean {
  if (rules.length === 0) return false;
  const normalized = body.toLowerCase();
  const fingerprint = extractMerchantFingerprint(body)?.toLowerCase() ?? null;

  for (const rule of rules) {
    const value = rule.value.toLowerCase();
    if (rule.kind === 'pattern' && normalized.includes(value)) return true;
    if (rule.kind === 'sender' && normalized.includes(value)) return true;
    if (rule.kind === 'fingerprint' && fingerprint === value) return true;
  }
  return false;
}
