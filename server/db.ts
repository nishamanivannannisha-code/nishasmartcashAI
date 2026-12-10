import Database from 'better-sqlite3';
import path from 'node:path';
import type {
  ChatMessage,
  InvoiceLineItem,
  InvoiceRecord,
  Transaction,
  TransactionSource,
  TransactionType,
  UpcomingPayment,
} from '../src/types/finance.ts';

const DB_PATH = process.env.SMARTCASH_DB_PATH
  ? path.resolve(process.env.SMARTCASH_DB_PATH)
  : path.resolve(process.cwd(), 'smartcash.db');

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL DEFAULT 'default_workspace',
      type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
      date TEXT NOT NULL,
      description TEXT NOT NULL,
      vendor TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount >= 0),
      invoice_number TEXT NOT NULL DEFAULT '',
      payment_method TEXT NOT NULL DEFAULT '',
      tax_amount REAL NOT NULL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'manual',
      is_recurring INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tx_user_date ON transactions(user_id, date DESC);
    CREATE INDEX IF NOT EXISTS idx_tx_user_type ON transactions(user_id, type);
    CREATE INDEX IF NOT EXISTS idx_tx_invoice ON transactions(user_id, invoice_number);

    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL DEFAULT 'default_workspace',
      transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
      invoice_number TEXT NOT NULL DEFAULT '',
      invoice_date TEXT NOT NULL DEFAULT '',
      vendor_name TEXT NOT NULL DEFAULT '',
      vendor_address TEXT NOT NULL DEFAULT '',
      customer_name TEXT NOT NULL DEFAULT '',
      customer_address TEXT NOT NULL DEFAULT '',
      gstin TEXT NOT NULL DEFAULT '',
      items_json TEXT NOT NULL DEFAULT '[]',
      subtotal REAL NOT NULL DEFAULT 0,
      tax_percent REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      grand_total REAL NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT '',
      file_name TEXT NOT NULL DEFAULT '',
      file_type TEXT NOT NULL DEFAULT '',
      raw_text TEXT NOT NULL DEFAULT '',
      extraction_method TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'confirmed',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS upcoming_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL DEFAULT 'default_workspace',
      title TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('inflow', 'outflow')),
      due_date TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount >= 0),
      category TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled', 'paid', 'overdue')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS import_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL DEFAULT 'default_workspace',
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      total_rows INTEGER NOT NULL,
      imported_rows INTEGER NOT NULL,
      skipped_rows INTEGER NOT NULL,
      invalid_rows INTEGER NOT NULL,
      duplicate_rows INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL DEFAULT 'default_workspace',
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'gemini',
      created_at TEXT NOT NULL
    );
  `);

  seedInitialDataIfNeeded();
}

function getRelativeMonthDate(monthsAgo: number, day: number): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, day));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function getFutureDate(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 86400000);
  return d.toISOString().slice(0, 10);
}

function seedInitialDataIfNeeded(): void {
  const seeded = db
    .prepare(`SELECT value FROM app_meta WHERE key = 'initial_seed_done'`)
    .get() as { value: string } | undefined;
  if (seeded) return;

  const existingCount = (
    db.prepare(`SELECT COUNT(*) AS cnt FROM transactions`).get() as { cnt: number }
  ).cnt;
  if (existingCount > 0) {
    db.prepare(`INSERT OR REPLACE INTO app_meta (key, value) VALUES ('initial_seed_done', '1')`).run();
    return;
  }

  const nowIso = new Date().toISOString();
  const userId = 'default_workspace';

  const sampleTransactions: Array<{
    type: TransactionType;
    date: string;
    description: string;
    vendor: string;
    category: string;
    amount: number;
    invoice_number: string;
    payment_method: string;
    tax_amount: number;
    source: TransactionSource;
    is_recurring: number;
    notes: string;
  }> = [
    // 5 months ago
    {
      type: 'income',
      date: getRelativeMonthDate(5, 4),
      description: 'Enterprise SaaS Retainer - Northstar Logistics',
      vendor: 'Northstar Logistics',
      category: 'Client Retainers',
      amount: 18500,
      invoice_number: 'RET-2026-011',
      payment_method: 'ACH Transfer',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: 'Monthly platform retainer',
    },
    {
      type: 'income',
      date: getRelativeMonthDate(5, 18),
      description: 'Custom Analytics Integration Milestone',
      vendor: 'Vanguard Retail Group',
      category: 'Consulting & Services',
      amount: 9200,
      invoice_number: 'PRJ-2026-014',
      payment_method: 'Wire Transfer',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 0,
      notes: 'Phase 1 delivery',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(5, 3),
      description: 'AWS Cloud Production & Kubernetes Cluster',
      vendor: 'Amazon Web Services',
      category: 'Cloud & Infrastructure',
      amount: 2150,
      invoice_number: 'AWS-5501',
      payment_method: 'Corporate Card',
      tax_amount: 193.5,
      source: 'manual',
      is_recurring: 1,
      notes: 'Monthly cloud infra',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(5, 15),
      description: 'Engineering & Operations Payroll',
      vendor: 'Gusto Payroll',
      category: 'Payroll & Benefits',
      amount: 11800,
      invoice_number: 'PAY-501',
      payment_method: 'ACH Debit',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: 'Core team payroll',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(5, 22),
      description: 'LinkedIn & Search Performance Ads',
      vendor: 'LinkedIn Marketing',
      category: 'Marketing & Ads',
      amount: 1850,
      invoice_number: 'LNK-9012',
      payment_method: 'Corporate Card',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 0,
      notes: 'Q2 acquisition campaign',
    },

    // 4 months ago
    {
      type: 'income',
      date: getRelativeMonthDate(4, 5),
      description: 'Enterprise SaaS Retainer - Northstar Logistics',
      vendor: 'Northstar Logistics',
      category: 'Client Retainers',
      amount: 18500,
      invoice_number: 'RET-2026-021',
      payment_method: 'ACH Transfer',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: 'Monthly platform retainer',
    },
    {
      type: 'income',
      date: getRelativeMonthDate(4, 19),
      description: 'Subscription Renewals - Growth Tier',
      vendor: 'Stripe Settlements',
      category: 'Product Subscriptions',
      amount: 12400,
      invoice_number: 'STR-2026-044',
      payment_method: 'Stripe Payout',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: 'SaaS subscription batch',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(4, 4),
      description: 'AWS Cloud Production & Database Hosting',
      vendor: 'Amazon Web Services',
      category: 'Cloud & Infrastructure',
      amount: 2290,
      invoice_number: 'AWS-5612',
      payment_method: 'Corporate Card',
      tax_amount: 206.1,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(4, 15),
      description: 'Engineering & Operations Payroll',
      vendor: 'Gusto Payroll',
      category: 'Payroll & Benefits',
      amount: 11800,
      invoice_number: 'PAY-502',
      payment_method: 'ACH Debit',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(4, 24),
      description: 'Workspace Studio Lease & Utilities',
      vendor: 'Meridian Workspace LLC',
      category: 'Office & Operations',
      amount: 2600,
      invoice_number: 'MER-402',
      payment_method: 'ACH Transfer',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },

    // 3 months ago
    {
      type: 'income',
      date: getRelativeMonthDate(3, 5),
      description: 'Enterprise SaaS Retainer - Northstar Logistics',
      vendor: 'Northstar Logistics',
      category: 'Client Retainers',
      amount: 19800,
      invoice_number: 'RET-2026-031',
      payment_method: 'ACH Transfer',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: 'Expanded seats',
    },
    {
      type: 'income',
      date: getRelativeMonthDate(3, 17),
      description: 'Subscription Renewals - Growth Tier',
      vendor: 'Stripe Settlements',
      category: 'Product Subscriptions',
      amount: 14100,
      invoice_number: 'STR-2026-059',
      payment_method: 'Stripe Payout',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(3, 4),
      description: 'AWS Cloud Production & GPU Inference',
      vendor: 'Amazon Web Services',
      category: 'Cloud & Infrastructure',
      amount: 2480,
      invoice_number: 'AWS-5740',
      payment_method: 'Corporate Card',
      tax_amount: 223.2,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(3, 15),
      description: 'Engineering & Operations Payroll',
      vendor: 'Gusto Payroll',
      category: 'Payroll & Benefits',
      amount: 12400,
      invoice_number: 'PAY-503',
      payment_method: 'ACH Debit',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(3, 21),
      description: 'Figma, Linear, GitHub & Productivity Licenses',
      vendor: 'Atlassian & SaaS Suite',
      category: 'Software & Tools',
      amount: 940,
      invoice_number: 'SAS-331',
      payment_method: 'Corporate Card',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },

    // 2 months ago
    {
      type: 'income',
      date: getRelativeMonthDate(2, 5),
      description: 'Enterprise SaaS Retainer - Northstar Logistics',
      vendor: 'Northstar Logistics',
      category: 'Client Retainers',
      amount: 19800,
      invoice_number: 'RET-2026-041',
      payment_method: 'ACH Transfer',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'income',
      date: getRelativeMonthDate(2, 16),
      description: 'Subscription Renewals - Growth & Pro',
      vendor: 'Stripe Settlements',
      category: 'Product Subscriptions',
      amount: 15950,
      invoice_number: 'STR-2026-071',
      payment_method: 'Stripe Payout',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(2, 4),
      description: 'AWS Cloud Production & GPU Inference',
      vendor: 'Amazon Web Services',
      category: 'Cloud & Infrastructure',
      amount: 2610,
      invoice_number: 'AWS-5888',
      payment_method: 'Corporate Card',
      tax_amount: 234.9,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(2, 15),
      description: 'Engineering & Operations Payroll',
      vendor: 'Gusto Payroll',
      category: 'Payroll & Benefits',
      amount: 12400,
      invoice_number: 'PAY-504',
      payment_method: 'ACH Debit',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(2, 23),
      description: 'Workspace Studio Lease & Utilities',
      vendor: 'Meridian Workspace LLC',
      category: 'Office & Operations',
      amount: 2600,
      invoice_number: 'MER-404',
      payment_method: 'ACH Transfer',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },

    // 1 month ago
    {
      type: 'income',
      date: getRelativeMonthDate(1, 5),
      description: 'Enterprise SaaS Retainer - Northstar Logistics',
      vendor: 'Northstar Logistics',
      category: 'Client Retainers',
      amount: 21500,
      invoice_number: 'RET-2026-051',
      payment_method: 'ACH Transfer',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'income',
      date: getRelativeMonthDate(1, 18),
      description: 'Subscription Renewals - Growth & Pro',
      vendor: 'Stripe Settlements',
      category: 'Product Subscriptions',
      amount: 17400,
      invoice_number: 'STR-2026-089',
      payment_method: 'Stripe Payout',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(1, 4),
      description: 'AWS Cloud Production & GPU Inference',
      vendor: 'Amazon Web Services',
      category: 'Cloud & Infrastructure',
      amount: 2790,
      invoice_number: 'AWS-5990',
      payment_method: 'Corporate Card',
      tax_amount: 251.1,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(1, 15),
      description: 'Engineering & Operations Payroll',
      vendor: 'Gusto Payroll',
      category: 'Payroll & Benefits',
      amount: 12900,
      invoice_number: 'PAY-505',
      payment_method: 'ACH Debit',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(1, 20),
      description: 'Search & Product Launch Campaign',
      vendor: 'Google Ads',
      category: 'Marketing & Ads',
      amount: 2350,
      invoice_number: 'GADS-782',
      payment_method: 'Corporate Card',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 0,
      notes: '',
    },

    // Current month
    {
      type: 'income',
      date: getRelativeMonthDate(0, 3),
      description: 'Enterprise SaaS Retainer - Northstar Logistics',
      vendor: 'Northstar Logistics',
      category: 'Client Retainers',
      amount: 22000,
      invoice_number: 'RET-2026-061',
      payment_method: 'ACH Transfer',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'income',
      date: getRelativeMonthDate(0, 8),
      description: 'Subscription Renewals - Growth & Enterprise',
      vendor: 'Stripe Settlements',
      category: 'Product Subscriptions',
      amount: 19200,
      invoice_number: 'STR-2026-102',
      payment_method: 'Stripe Payout',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'income',
      date: getRelativeMonthDate(0, 12),
      description: 'AI Financial Audit Advisory - Apex MedTech',
      vendor: 'Apex MedTech Inc.',
      category: 'Consulting & Services',
      amount: 6800,
      invoice_number: 'PRJ-2026-108',
      payment_method: 'Wire Transfer',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 0,
      notes: 'Advisory engagement',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(0, 4),
      description: 'AWS Cloud Production & GPU Inference Spike',
      vendor: 'Amazon Web Services',
      category: 'Cloud & Infrastructure',
      amount: 5450,
      invoice_number: 'AWS-6104',
      payment_method: 'Corporate Card',
      tax_amount: 490.5,
      source: 'invoice_scan',
      is_recurring: 1,
      notes: 'Auto-scaled cluster during launch week',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(0, 7),
      description: 'Engineering & Operations Payroll',
      vendor: 'Gusto Payroll',
      category: 'Payroll & Benefits',
      amount: 13200,
      invoice_number: 'PAY-506',
      payment_method: 'ACH Debit',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(0, 9),
      description: 'Workspace Studio Lease & Utilities',
      vendor: 'Meridian Workspace LLC',
      category: 'Office & Operations',
      amount: 2650,
      invoice_number: 'MER-406',
      payment_method: 'ACH Transfer',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
    {
      type: 'expense',
      date: getRelativeMonthDate(0, 11),
      description: 'Figma, Linear, GitHub & Monitoring Tools',
      vendor: 'Atlassian & SaaS Suite',
      category: 'Software & Tools',
      amount: 980,
      invoice_number: 'SAS-334',
      payment_method: 'Corporate Card',
      tax_amount: 0,
      source: 'manual',
      is_recurring: 1,
      notes: '',
    },
  ];

  const insertTx = db.prepare(`
    INSERT INTO transactions (
      user_id, type, date, description, vendor, category, amount,
      invoice_number, payment_method, tax_amount, source, is_recurring, notes,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertUpcoming = db.prepare(`
    INSERT INTO upcoming_payments (user_id, title, type, due_date, amount, category, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const seedRun = db.transaction(() => {
    for (const tx of sampleTransactions) {
      insertTx.run(
        userId,
        tx.type,
        tx.date,
        tx.description,
        tx.vendor,
        tx.category,
        tx.amount,
        tx.invoice_number,
        tx.payment_method,
        tx.tax_amount,
        tx.source,
        tx.is_recurring,
        tx.notes,
        nowIso,
        nowIso
      );
    }

    insertUpcoming.run(
      userId,
      'Vanguard Retail Phase 2 Settlement',
      'inflow',
      getFutureDate(6),
      11500,
      'Consulting & Services',
      'scheduled',
      nowIso
    );
    insertUpcoming.run(
      userId,
      'Mid-Month Contractor & Payroll Run',
      'outflow',
      getFutureDate(10),
      13200,
      'Payroll & Benefits',
      'scheduled',
      nowIso
    );
    insertUpcoming.run(
      userId,
      'Annual Security & SOC2 Compliance Audit',
      'outflow',
      getFutureDate(18),
      4200,
      'Legal & Compliance',
      'scheduled',
      nowIso
    );
    insertUpcoming.run(
      userId,
      'Quarterly Enterprise License Renewal',
      'inflow',
      getFutureDate(22),
      14800,
      'Product Subscriptions',
      'scheduled',
      nowIso
    );

    db.prepare(`INSERT OR REPLACE INTO app_meta (key, value) VALUES ('initial_seed_done', '1')`).run();
  });

  seedRun();
}

export function listTransactions(userId: string): Transaction[] {
  const rows = db
    .prepare(
      `SELECT * FROM transactions WHERE user_id = ? ORDER BY date DESC, id DESC`
    )
    .all(userId) as Array<Omit<Transaction, 'is_recurring'> & { is_recurring: number }>;

  return rows.map((r) => ({
    ...r,
    is_recurring: Boolean(r.is_recurring),
  }));
}

export function getTransactionById(userId: string, id: number): Transaction | null {
  const row = db
    .prepare(`SELECT * FROM transactions WHERE user_id = ? AND id = ?`)
    .get(userId, id) as (Omit<Transaction, 'is_recurring'> & { is_recurring: number }) | undefined;
  if (!row) return null;
  return { ...row, is_recurring: Boolean(row.is_recurring) };
}

export function createTransaction(
  userId: string,
  input: {
    type: TransactionType;
    date: string;
    description: string;
    vendor?: string;
    category: string;
    amount: number;
    invoice_number?: string;
    payment_method?: string;
    tax_amount?: number;
    source?: TransactionSource;
    is_recurring?: boolean;
    notes?: string;
  }
): Transaction {
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO transactions (
        user_id, type, date, description, vendor, category, amount,
        invoice_number, payment_method, tax_amount, source, is_recurring, notes,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      input.type,
      input.date,
      input.description.trim(),
      (input.vendor ?? '').trim(),
      input.category.trim(),
      Number(input.amount),
      (input.invoice_number ?? '').trim(),
      (input.payment_method ?? '').trim(),
      Number(input.tax_amount ?? 0),
      input.source ?? 'manual',
      input.is_recurring ? 1 : 0,
      (input.notes ?? '').trim(),
      now,
      now
    );

  return getTransactionById(userId, Number(info.lastInsertRowid))!;
}

export function updateTransaction(
  userId: string,
  id: number,
  updates: Partial<{
    type: TransactionType;
    date: string;
    description: string;
    vendor: string;
    category: string;
    amount: number;
    invoice_number: string;
    payment_method: string;
    tax_amount: number;
    is_recurring: boolean;
    notes: string;
  }>
): Transaction | null {
  const existing = getTransactionById(userId, id);
  if (!existing) return null;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE transactions SET
      type = ?,
      date = ?,
      description = ?,
      vendor = ?,
      category = ?,
      amount = ?,
      invoice_number = ?,
      payment_method = ?,
      tax_amount = ?,
      is_recurring = ?,
      notes = ?,
      updated_at = ?
     WHERE id = ? AND user_id = ?`
  ).run(
    updates.type ?? existing.type,
    updates.date ?? existing.date,
    (updates.description ?? existing.description).trim(),
    (updates.vendor ?? existing.vendor).trim(),
    (updates.category ?? existing.category).trim(),
    updates.amount !== undefined ? Number(updates.amount) : existing.amount,
    (updates.invoice_number ?? existing.invoice_number).trim(),
    (updates.payment_method ?? existing.payment_method).trim(),
    updates.tax_amount !== undefined ? Number(updates.tax_amount) : existing.tax_amount,
    updates.is_recurring !== undefined ? (updates.is_recurring ? 1 : 0) : existing.is_recurring ? 1 : 0,
    (updates.notes ?? existing.notes).trim(),
    now,
    id,
    userId
  );

  return getTransactionById(userId, id);
}

export function deleteTransaction(userId: string, id: number): boolean {
  const info = db
    .prepare(`DELETE FROM transactions WHERE id = ? AND user_id = ?`)
    .run(id, userId);
  return info.changes > 0;
}

export function findDuplicateTransaction(
  userId: string,
  candidate: {
    invoice_number?: string;
    vendor?: string;
    date?: string;
    amount?: number;
    description?: string;
  }
): { isDuplicate: boolean; reason: string; matchingTransactionId?: number } {
  const inv = (candidate.invoice_number ?? '').trim().toLowerCase();
  const vendor = (candidate.vendor ?? '').trim().toLowerCase();
  const amount = Number(candidate.amount ?? 0);
  const date = (candidate.date ?? '').trim();

  if (inv) {
    const byInv = db
      .prepare(
        `SELECT id, vendor, date, amount FROM transactions
         WHERE user_id = ? AND LOWER(TRIM(invoice_number)) = ?`
      )
      .get(userId, inv) as { id: number; vendor: string; date: string; amount: number } | undefined;

    if (byInv) {
      return {
        isDuplicate: true,
        reason: `Invoice #${candidate.invoice_number} already exists (Transaction #${byInv.id}, ${byInv.vendor || 'recorded'} on ${byInv.date}).`,
        matchingTransactionId: byInv.id,
      };
    }
  }

  if (vendor && date && amount > 0) {
    const byComposite = db
      .prepare(
        `SELECT id, description FROM transactions
         WHERE user_id = ? AND LOWER(TRIM(vendor)) = ? AND date = ? AND ABS(amount - ?) < 0.01`
      )
      .get(userId, vendor, date, amount) as { id: number; description: string } | undefined;

    if (byComposite) {
      return {
        isDuplicate: true,
        reason: `Matching transaction #${byComposite.id} already exists for ${candidate.vendor} on ${date} for $${amount.toFixed(2)}.`,
        matchingTransactionId: byComposite.id,
      };
    }
  }

  return { isDuplicate: false, reason: '' };
}

export function createInvoiceAndExpense(
  userId: string,
  payload: {
    invoiceNumber: string;
    invoiceDate: string;
    vendorName: string;
    vendorAddress: string;
    customerName: string;
    customerAddress: string;
    gstin: string;
    items: InvoiceLineItem[];
    subtotal: number;
    taxPercent: number;
    taxAmount: number;
    grandTotal: number;
    paymentMethod: string;
    category: string;
    fileName: string;
    fileType: string;
    rawText: string;
    extractionMethod: string;
    notes?: string;
  }
): { transaction: Transaction; invoice: InvoiceRecord } {
  const now = new Date().toISOString();

  const run = db.transaction(() => {
    const itemSummary =
      payload.items.length > 0
        ? payload.items.map((i) => i.name || i.description).filter(Boolean).slice(0, 3).join(', ')
        : 'Invoice expense';
    const desc = `${payload.vendorName || 'Vendor'} — ${itemSummary}${payload.invoiceNumber ? ` (${payload.invoiceNumber})` : ''}`;

    const tx = createTransaction(userId, {
      type: 'expense',
      date: payload.invoiceDate || now.slice(0, 10),
      description: desc,
      vendor: payload.vendorName,
      category: payload.category || 'Operations',
      amount: Number(payload.grandTotal),
      invoice_number: payload.invoiceNumber,
      payment_method: payload.paymentMethod,
      tax_amount: Number(payload.taxAmount || 0),
      source: 'invoice_scan',
      is_recurring: false,
      notes: payload.notes || '',
    });

    const invInfo = db
      .prepare(
        `INSERT INTO invoices (
          user_id, transaction_id, invoice_number, invoice_date, vendor_name,
          vendor_address, customer_name, customer_address, gstin, items_json,
          subtotal, tax_percent, tax_amount, grand_total, payment_method,
          file_name, file_type, raw_text, extraction_method, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?)`
      )
      .run(
        userId,
        tx.id,
        payload.invoiceNumber.trim(),
        payload.invoiceDate.trim(),
        payload.vendorName.trim(),
        payload.vendorAddress.trim(),
        payload.customerName.trim(),
        payload.customerAddress.trim(),
        payload.gstin.trim(),
        JSON.stringify(payload.items ?? []),
        Number(payload.subtotal || 0),
        Number(payload.taxPercent || 0),
        Number(payload.taxAmount || 0),
        Number(payload.grandTotal || 0),
        payload.paymentMethod.trim(),
        payload.fileName,
        payload.fileType,
        payload.rawText,
        payload.extractionMethod,
        now
      );

    const invRow = db
      .prepare(`SELECT * FROM invoices WHERE id = ?`)
      .get(Number(invInfo.lastInsertRowid)) as Omit<InvoiceRecord, 'items'> & { items_json: string };

    return {
      transaction: tx,
      invoice: {
        ...invRow,
        items: JSON.parse(invRow.items_json || '[]') as InvoiceLineItem[],
      },
    };
  });

  return run();
}

export function listInvoices(userId: string): InvoiceRecord[] {
  const rows = db
    .prepare(`SELECT * FROM invoices WHERE user_id = ? ORDER BY id DESC`)
    .all(userId) as Array<Omit<InvoiceRecord, 'items'> & { items_json: string }>;

  return rows.map((r) => ({
    ...r,
    items: JSON.parse(r.items_json || '[]') as InvoiceLineItem[],
  }));
}

export function batchImportTransactions(
  userId: string,
  payload: {
    fileName: string;
    fileType: 'xlsx' | 'xls' | 'csv';
    totalRows: number;
    skippedRows: number;
    invalidRows: number;
    duplicateRows: number;
    validRows: Array<{
      date: string;
      description: string;
      vendor: string;
      type: TransactionType;
      category: string;
      amount: number;
      invoice_number: string;
      payment_method: string;
      tax_amount: number;
    }>;
  }
): { importedCount: number; transactions: Transaction[] } {
  const now = new Date().toISOString();
  const source: TransactionSource = payload.fileType === 'csv' ? 'csv_import' : 'excel_import';

  const run = db.transaction(() => {
    const inserted: Transaction[] = [];
    for (const row of payload.validRows) {
      const tx = createTransaction(userId, {
        ...row,
        source,
      });
      inserted.push(tx);
    }

    db.prepare(
      `INSERT INTO import_logs (
        user_id, file_name, file_type, total_rows, imported_rows,
        skipped_rows, invalid_rows, duplicate_rows, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      userId,
      payload.fileName,
      payload.fileType,
      payload.totalRows,
      inserted.length,
      payload.skippedRows,
      payload.invalidRows,
      payload.duplicateRows,
      now
    );

    return { importedCount: inserted.length, transactions: inserted };
  });

  return run();
}

export function listUpcomingPayments(userId: string): UpcomingPayment[] {
  return db
    .prepare(`SELECT * FROM upcoming_payments WHERE user_id = ? ORDER BY due_date ASC, id ASC`)
    .all(userId) as UpcomingPayment[];
}

export function createUpcomingPayment(
  userId: string,
  input: {
    title: string;
    type: 'inflow' | 'outflow';
    due_date: string;
    amount: number;
    category: string;
    status?: 'scheduled' | 'paid' | 'overdue';
  }
): UpcomingPayment {
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO upcoming_payments (user_id, title, type, due_date, amount, category, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      input.title.trim(),
      input.type,
      input.due_date,
      Number(input.amount),
      input.category.trim(),
      input.status ?? 'scheduled',
      now
    );
  return db
    .prepare(`SELECT * FROM upcoming_payments WHERE id = ?`)
    .get(Number(info.lastInsertRowid)) as UpcomingPayment;
}

export function updateUpcomingPaymentStatus(
  userId: string,
  id: number,
  status: 'scheduled' | 'paid' | 'overdue'
): UpcomingPayment | null {
  const info = db
    .prepare(`UPDATE upcoming_payments SET status = ? WHERE id = ? AND user_id = ?`)
    .run(status, id, userId);
  if (info.changes === 0) return null;
  return db
    .prepare(`SELECT * FROM upcoming_payments WHERE id = ? AND user_id = ?`)
    .get(id, userId) as UpcomingPayment;
}

export function deleteUpcomingPayment(userId: string, id: number): boolean {
  const info = db
    .prepare(`DELETE FROM upcoming_payments WHERE id = ? AND user_id = ?`)
    .run(id, userId);
  return info.changes > 0;
}

export function listChatMessages(userId: string): ChatMessage[] {
  return db
    .prepare(`SELECT id, role, content, mode, created_at FROM chat_messages WHERE user_id = ? ORDER BY id ASC`)
    .all(userId) as ChatMessage[];
}

export function appendChatMessage(
  userId: string,
  role: 'user' | 'assistant',
  content: string,
  mode: 'gemini' | 'local_fallback'
): ChatMessage {
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO chat_messages (user_id, role, content, mode, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(userId, role, content, mode, now);

  return db
    .prepare(`SELECT id, role, content, mode, created_at FROM chat_messages WHERE id = ?`)
    .get(Number(info.lastInsertRowid)) as ChatMessage;
}

export function clearChatMessages(userId: string): void {
  db.prepare(`DELETE FROM chat_messages WHERE user_id = ?`).run(userId);
}
