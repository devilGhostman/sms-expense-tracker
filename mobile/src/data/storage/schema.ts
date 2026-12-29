export const SQLITE_SCHEMA_VERSION = 3;
export const SUMMARY_RULES_VERSION = 4;
export const DATABASE_NAME = 'expenses.db';

export const DDL = `
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY NOT NULL,
  amount REAL NOT NULL,
  body TEXT NOT NULL,
  timestamp_millis INTEGER NOT NULL,
  method TEXT NOT NULL CHECK(method IN ('UPI','DEBIT_CARD','CREDIT_CARD','OTHER')),
  type TEXT NOT NULL CHECK(type IN ('EXPENSE','INCOME')),
  source TEXT NOT NULL CHECK(source IN ('SMS','MANUAL')),
  note TEXT,
  title TEXT,
  summary TEXT,
  year_month TEXT NOT NULL,
  user_note TEXT,
  spend_status TEXT NOT NULL DEFAULT 'count'
    CHECK(spend_status IN ('count','exclude','reimbursed')),
  account_tag TEXT,
  parse_confidence REAL,
  ignored INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_txn_timestamp
  ON transactions (timestamp_millis DESC);

CREATE INDEX IF NOT EXISTS idx_txn_year_month_timestamp
  ON transactions (year_month, timestamp_millis DESC);

CREATE INDEX IF NOT EXISTS idx_txn_source
  ON transactions (source);

CREATE TABLE IF NOT EXISTS month_summaries (
  year_month TEXT PRIMARY KEY NOT NULL,
  total REAL NOT NULL,
  transaction_count INTEGER NOT NULL,
  income_total REAL NOT NULL,
  rules_version INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY NOT NULL,
  label TEXT UNIQUE NOT NULL,
  color TEXT NOT NULL,
  letter TEXT NOT NULL,
  is_builtin INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS category_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  fingerprint TEXT UNIQUE NOT NULL,
  category_label TEXT NOT NULL,
  source_transaction_id INTEGER,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_category_rules_fingerprint
  ON category_rules (fingerprint);

CREATE TABLE IF NOT EXISTS category_budgets (
  category_label TEXT PRIMARY KEY NOT NULL,
  amount REAL NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ignore_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('sender','pattern','fingerprint')),
  value TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(kind, value)
);

CREATE TABLE IF NOT EXISTS lendings (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  person_name TEXT NOT NULL,
  amount REAL NOT NULL,
  lent_at INTEGER NOT NULL,
  note TEXT,
  transaction_id INTEGER UNIQUE,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS lending_repayments (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  lending_id INTEGER NOT NULL REFERENCES lendings(id) ON DELETE CASCADE,
  amount REAL NOT NULL,
  received_at INTEGER NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_lending_repayments_lending
  ON lending_repayments (lending_id);

CREATE TABLE IF NOT EXISTS bills (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL
    CHECK(kind IN ('electricity','gas','rent','credit_card','custom')),
  frequency TEXT NOT NULL CHECK(frequency IN ('monthly','once')),
  amount REAL,
  due_day INTEGER,
  due_date INTEGER,
  reminder_days_before INTEGER NOT NULL DEFAULT 2,
  reminder_hour INTEGER NOT NULL DEFAULT 9,
  note TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS bill_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  bill_id INTEGER NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  year_month TEXT NOT NULL,
  amount REAL NOT NULL,
  paid_at INTEGER NOT NULL,
  transaction_id INTEGER,
  created_at INTEGER NOT NULL,
  UNIQUE(bill_id, year_month)
);

CREATE TABLE IF NOT EXISTS bill_skips (
  id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  bill_id INTEGER NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  year_month TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(bill_id, year_month)
);
`;

export const FAILED_SMS_FILTER = `
  NOT (
    source = 'SMS' AND (
      LOWER(body) LIKE '%failed%' OR
      LOWER(body) LIKE '%declin%'
    )
  )
`;

export const BUILTIN_CATEGORIES = [
  { id: 'food', label: 'Food & Drinks', letter: 'F', color: '#F97316' },
  { id: 'grocery', label: 'Grocery', letter: 'G', color: '#22C55E' },
  { id: 'shopping', label: 'Shopping', letter: 'S', color: '#EC4899' },
  { id: 'housing', label: 'Housing', letter: 'H', color: '#8B5CF6' },
  { id: 'transport', label: 'Transport', letter: 'T', color: '#3B82F6' },
  { id: 'investment', label: 'Investment', letter: 'I', color: '#0D9488' },
  { id: 'bills', label: 'Bills', letter: 'B', color: '#EAB308' },
  { id: 'other', label: 'Other', letter: 'O', color: '#64748B' },
] as const;

export const CATEGORY_COLOR_PALETTE = [
  '#F97316',
  '#EC4899',
  '#8B5CF6',
  '#3B82F6',
  '#0D9488',
  '#EAB308',
  '#EF4444',
  '#14B8A6',
  '#64748B',
  '#D97706',
] as const;

export const SPEND_STATUSES = ['count', 'exclude', 'reimbursed'] as const;
export type SpendStatus = (typeof SPEND_STATUSES)[number];
