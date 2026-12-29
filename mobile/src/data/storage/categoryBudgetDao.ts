import type { DB } from '@op-engineering/op-sqlite';
import { CategoryBudget } from '../model/types';
import { getDatabase } from './sqliteDatabase';

function mapRow(row: Record<string, unknown>): CategoryBudget {
  return {
    categoryLabel: String(row.category_label),
    amount: Number(row.amount),
    updatedAt: Number(row.updated_at),
  };
}

export async function listCategoryBudgets(
  dbOverride?: DB,
): Promise<CategoryBudget[]> {
  const db = dbOverride ?? (await getDatabase());
  const result = db.executeSync(
    `SELECT category_label, amount, updated_at
     FROM category_budgets
     ORDER BY category_label COLLATE NOCASE ASC`,
  );
  return result.rows.map(row => mapRow(row as Record<string, unknown>));
}

export async function upsertCategoryBudget(
  categoryLabel: string,
  amount: number,
): Promise<CategoryBudget[]> {
  const db = await getDatabase();
  const label = categoryLabel.trim();
  if (!label) return listCategoryBudgets(db);
  if (!(amount > 0)) {
    db.executeSync('DELETE FROM category_budgets WHERE category_label = ?', [
      label,
    ]);
    return listCategoryBudgets(db);
  }
  db.executeSync(
    `INSERT INTO category_budgets (category_label, amount, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(category_label) DO UPDATE SET
       amount = excluded.amount,
       updated_at = excluded.updated_at`,
    [label, amount, Date.now()],
  );
  return listCategoryBudgets(db);
}

export async function deleteCategoryBudget(
  categoryLabel: string,
): Promise<CategoryBudget[]> {
  const db = await getDatabase();
  db.executeSync('DELETE FROM category_budgets WHERE category_label = ?', [
    categoryLabel,
  ]);
  return listCategoryBudgets(db);
}
