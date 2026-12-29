import { CategoryOption } from '../model/types';
import { seedBuiltinCategories } from './categorySeed';
import { getDatabase } from './sqliteDatabase';

export type StoredCategory = CategoryOption & {
  isBuiltin: boolean;
  createdAt: number;
};

function mapCategory(row: Record<string, unknown>): StoredCategory {
  return {
    id: String(row.id),
    label: String(row.label),
    letter: String(row.letter),
    color: String(row.color),
    isBuiltin: Number(row.is_builtin) === 1,
    createdAt: Number(row.created_at) || 0,
  };
}

export async function listCategories(): Promise<StoredCategory[]> {
  const db = await getDatabase();
  seedBuiltinCategories(db);
  const result = db.executeSync(
    `SELECT id, label, color, letter, is_builtin, created_at
     FROM categories
     ORDER BY is_builtin DESC, label COLLATE NOCASE ASC`,
  );
  return result.rows.map(row => mapCategory(row as Record<string, unknown>));
}

export async function listCategoryLabels(): Promise<Set<string>> {
  const cats = await listCategories();
  return new Set(cats.map(cat => cat.label));
}

export async function createCategory(input: {
  label: string;
  color: string;
}): Promise<StoredCategory> {
  const label = input.label.trim();
  if (!label) throw new Error('Category name is required');
  const letter = label.charAt(0).toUpperCase();
  const id = `custom_${Date.now().toString(36)}_${Math.floor(Math.random() * 1000)}`;
  const createdAt = Date.now();
  const db = await getDatabase();
  db.executeSync(
    `INSERT INTO categories (id, label, color, letter, is_builtin, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`,
    [id, label, input.color, letter, createdAt],
  );
  return {
    id,
    label,
    color: input.color,
    letter,
    isBuiltin: false,
    createdAt,
  };
}

export async function renameCategory(
  id: string,
  label: string,
): Promise<StoredCategory> {
  const nextLabel = label.trim();
  if (!nextLabel) throw new Error('Category name is required');
  const db = await getDatabase();
  const existing = db.executeSync(
    'SELECT * FROM categories WHERE id = ? LIMIT 1',
    [id],
  );
  const row = existing.rows[0];
  if (!row) throw new Error('Category not found');
  if (Number(row.is_builtin) === 1) {
    throw new Error('Built-in categories cannot be renamed');
  }
  const oldLabel = String(row.label);
  const letter = nextLabel.charAt(0).toUpperCase();
  db.executeSync(
    'UPDATE categories SET label = ?, letter = ? WHERE id = ?',
    [nextLabel, letter, id],
  );
  db.executeSync(
    'UPDATE category_rules SET category_label = ? WHERE category_label = ?',
    [nextLabel, oldLabel],
  );
  return {
    id,
    label: nextLabel,
    letter,
    color: String(row.color),
    isBuiltin: false,
    createdAt: Number(row.created_at) || 0,
  };
}

export async function deleteCategory(id: string): Promise<void> {
  const db = await getDatabase();
  const existing = db.executeSync(
    'SELECT label, is_builtin FROM categories WHERE id = ? LIMIT 1',
    [id],
  );
  const row = existing.rows[0];
  if (!row) return;
  if (Number(row.is_builtin) === 1) {
    throw new Error('Built-in categories cannot be deleted');
  }
  const label = String(row.label);
  db.executeSync('DELETE FROM category_rules WHERE category_label = ?', [
    label,
  ]);
  db.executeSync('DELETE FROM categories WHERE id = ?', [id]);
}

export async function getCategoryByLabel(
  label: string,
): Promise<StoredCategory | null> {
  const db = await getDatabase();
  const result = db.executeSync(
    'SELECT * FROM categories WHERE label = ? LIMIT 1',
    [label],
  );
  const row = result.rows[0];
  return row ? mapCategory(row as Record<string, unknown>) : null;
}
