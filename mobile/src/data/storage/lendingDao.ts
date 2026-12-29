import type { DB } from '@op-engineering/op-sqlite';
import {
  Lending,
  LendingRepayment,
  LendingWithRepayments,
  NewLending,
  NewRepayment,
} from '../model/types';
import { deriveLendingWithRepayments } from '../../domain/lendingTotals';
import { getDatabase } from './sqliteDatabase';

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function mapLending(row: Record<string, unknown>): Lending {
  const transactionId = row.transaction_id;
  return {
    id: Number(row.id),
    personName: String(row.person_name),
    amount: Number(row.amount),
    lentAt: Number(row.lent_at),
    note: stringOrNull(row.note),
    transactionId:
      transactionId == null || transactionId === ''
        ? null
        : Number(transactionId),
    createdAt: Number(row.created_at),
  };
}

function mapRepayment(row: Record<string, unknown>): LendingRepayment {
  return {
    id: Number(row.id),
    lendingId: Number(row.lending_id),
    amount: Number(row.amount),
    receivedAt: Number(row.received_at),
    note: stringOrNull(row.note),
    createdAt: Number(row.created_at),
  };
}

async function dbOrDefault(dbOverride?: DB): Promise<DB> {
  return dbOverride ?? (await getDatabase());
}

export async function listLendings(dbOverride?: DB): Promise<Lending[]> {
  const db = await dbOrDefault(dbOverride);
  const result = db.executeSync(
    `SELECT id, person_name, amount, lent_at, note, transaction_id, created_at
     FROM lendings
     ORDER BY lent_at DESC, id DESC`,
  );
  return result.rows.map(row => mapLending(row as Record<string, unknown>));
}

export async function listRepayments(
  dbOverride?: DB,
): Promise<LendingRepayment[]> {
  const db = await dbOrDefault(dbOverride);
  const result = db.executeSync(
    `SELECT id, lending_id, amount, received_at, note, created_at
     FROM lending_repayments
     ORDER BY received_at DESC, id DESC`,
  );
  return result.rows.map(row => mapRepayment(row as Record<string, unknown>));
}

export async function listLendingsWithRepayments(
  dbOverride?: DB,
): Promise<LendingWithRepayments[]> {
  const db = await dbOrDefault(dbOverride);
  const [lendings, repayments] = await Promise.all([
    listLendings(db),
    listRepayments(db),
  ]);
  const byLending = new Map<number, LendingRepayment[]>();
  for (const repayment of repayments) {
    const list = byLending.get(repayment.lendingId) ?? [];
    list.push(repayment);
    byLending.set(repayment.lendingId, list);
  }
  return lendings.map(lending =>
    deriveLendingWithRepayments(lending, byLending.get(lending.id) ?? []),
  );
}

export async function getLendingById(
  id: number,
  dbOverride?: DB,
): Promise<Lending | null> {
  const db = await dbOrDefault(dbOverride);
  const result = db.executeSync(
    `SELECT id, person_name, amount, lent_at, note, transaction_id, created_at
     FROM lendings
     WHERE id = ?
     LIMIT 1`,
    [id],
  );
  const row = result.rows[0];
  return row ? mapLending(row as Record<string, unknown>) : null;
}

export async function getLendingByTransactionId(
  transactionId: number,
  dbOverride?: DB,
): Promise<Lending | null> {
  const db = await dbOrDefault(dbOverride);
  const result = db.executeSync(
    `SELECT id, person_name, amount, lent_at, note, transaction_id, created_at
     FROM lendings
     WHERE transaction_id = ?
     LIMIT 1`,
    [transactionId],
  );
  const row = result.rows[0];
  return row ? mapLending(row as Record<string, unknown>) : null;
}

export async function listPersonNames(dbOverride?: DB): Promise<string[]> {
  const db = await dbOrDefault(dbOverride);
  const result = db.executeSync(
    `SELECT DISTINCT person_name
     FROM lendings
     ORDER BY person_name COLLATE NOCASE ASC`,
  );
  return result.rows
    .map(row => String((row as Record<string, unknown>).person_name ?? '').trim())
    .filter(Boolean);
}

export async function insertLending(input: NewLending): Promise<Lending> {
  const db = await getDatabase();
  const personName = input.personName.trim();
  if (!personName) {
    throw new Error('Person name is required');
  }
  if (!(input.amount > 0)) {
    throw new Error('Amount must be greater than 0');
  }
  if (input.transactionId != null) {
    const existing = await getLendingByTransactionId(input.transactionId, db);
    if (existing) {
      throw new Error('This transaction is already marked as lent');
    }
  }
  const createdAt = Date.now();
  const result = db.executeSync(
    `INSERT INTO lendings (
      person_name, amount, lent_at, note, transaction_id, created_at
    ) VALUES (?, ?, ?, ?, ?, ?)`,
    [
      personName,
      input.amount,
      input.lentAt,
      input.note?.trim() || null,
      input.transactionId ?? null,
      createdAt,
    ],
  );
  const id = Number(result.insertId);
  const created = await getLendingById(id, db);
  if (!created) {
    throw new Error('Could not save lending');
  }
  return created;
}

export async function updateLending(
  id: number,
  patch: { personName?: string; note?: string | null },
): Promise<Lending | null> {
  const db = await getDatabase();
  const existing = await getLendingById(id, db);
  if (!existing) return null;
  const personName =
    patch.personName != null ? patch.personName.trim() : existing.personName;
  if (!personName) {
    throw new Error('Person name is required');
  }
  const note =
    patch.note === undefined ? existing.note ?? null : patch.note?.trim() || null;
  db.executeSync(
    `UPDATE lendings SET person_name = ?, note = ? WHERE id = ?`,
    [personName, note, id],
  );
  return getLendingById(id, db);
}

export async function deleteLending(id: number): Promise<void> {
  const db = await getDatabase();
  db.executeSync('DELETE FROM lendings WHERE id = ?', [id]);
}

export async function deleteLendingByTransactionId(
  transactionId: number,
): Promise<void> {
  const db = await getDatabase();
  db.executeSync('DELETE FROM lendings WHERE transaction_id = ?', [
    transactionId,
  ]);
}

export async function insertRepayment(
  input: NewRepayment,
): Promise<LendingRepayment> {
  const db = await getDatabase();
  if (!(input.amount > 0)) {
    throw new Error('Amount must be greater than 0');
  }
  const lending = await getLendingById(input.lendingId, db);
  if (!lending) {
    throw new Error('Lending not found');
  }
  const createdAt = Date.now();
  const result = db.executeSync(
    `INSERT INTO lending_repayments (
      lending_id, amount, received_at, note, created_at
    ) VALUES (?, ?, ?, ?, ?)`,
    [
      input.lendingId,
      input.amount,
      input.receivedAt,
      input.note?.trim() || null,
      createdAt,
    ],
  );
  const id = Number(result.insertId);
  const rows = db.executeSync(
    `SELECT id, lending_id, amount, received_at, note, created_at
     FROM lending_repayments
     WHERE id = ?
     LIMIT 1`,
    [id],
  );
  const row = rows.rows[0];
  if (!row) {
    throw new Error('Could not save repayment');
  }
  return mapRepayment(row as Record<string, unknown>);
}

export async function deleteRepayment(id: number): Promise<void> {
  const db = await getDatabase();
  db.executeSync('DELETE FROM lending_repayments WHERE id = ?', [id]);
}

export async function replaceLendingsAndRepayments(
  lendings: Lending[],
  repayments: LendingRepayment[],
  dbOverride?: DB,
): Promise<void> {
  const db = await dbOrDefault(dbOverride);
  db.executeSync('DELETE FROM lending_repayments');
  db.executeSync('DELETE FROM lendings');
  for (const lending of lendings) {
    db.executeSync(
      `INSERT INTO lendings (
        id, person_name, amount, lent_at, note, transaction_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        lending.id,
        lending.personName.trim(),
        lending.amount,
        lending.lentAt,
        lending.note?.trim() || null,
        lending.transactionId ?? null,
        lending.createdAt,
      ],
    );
  }
  for (const repayment of repayments) {
    db.executeSync(
      `INSERT INTO lending_repayments (
        id, lending_id, amount, received_at, note, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        repayment.id,
        repayment.lendingId,
        repayment.amount,
        repayment.receivedAt,
        repayment.note?.trim() || null,
        repayment.createdAt,
      ],
    );
  }
}
