import type { DB } from '@op-engineering/op-sqlite';
import { BUILTIN_CATEGORIES } from './schema';

export function seedBuiltinCategories(db: DB): void {
  const now = Date.now();
  for (const cat of BUILTIN_CATEGORIES) {
    db.executeSync(
      `INSERT OR IGNORE INTO categories (id, label, color, letter, is_builtin, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`,
      [cat.id, cat.label, cat.color, cat.letter, now],
    );
  }
}
