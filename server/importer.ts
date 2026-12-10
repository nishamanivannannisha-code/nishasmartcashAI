import * as XLSX from 'xlsx';
import type {
  ColumnMapping,
  ParsedSpreadsheetPreview,
  TransactionType,
  ValidatedImportRow,
} from '../src/types/finance.ts';
import { categorizeTransactionText } from './analytics.ts';
import { findDuplicateTransaction } from './db.ts';

const HEADER_ALIASES: Record<keyof ColumnMapping, string[]> = {
  date: ['date', 'transaction date', 'txn date', 'posted date', 'invoice date', 'trans date', 'day', 'dt'],
  description: ['description', 'desc', 'details', 'memo', 'narration', 'particulars', 'item', 'title', 'note', 'notes', 'transaction'],
  vendor: ['vendor', 'merchant', 'payee', 'supplier', 'party', 'client', 'customer', 'company', 'counterparty', 'name'],
  type: ['type', 'tx type', 'transaction type', 'flow', 'dr/cr', 'drcr', 'direction', 'kind', 'income/expense'],
  category: ['category', 'cat', 'account', 'group', 'classification', 'tag', 'department'],
  amount: ['amount', 'total', 'value', 'sum', 'net amount', 'grand total', 'price', 'cost', 'debit', 'credit'],
  invoice_number: ['invoice', 'invoice no', 'invoice number', 'inv no', 'inv #', 'invoice_no', 'invoice_number', 'ref', 'reference', 'receipt'],
  payment_method: ['payment method', 'payment', 'method', 'mode', 'payment mode', 'channel', 'account type', 'card'],
  tax_amount: ['tax', 'tax amount', 'gst', 'vat', 'tax_amount', 'sales tax'],
};

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function autoMapColumns(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {
    date: '',
    description: '',
    vendor: '',
    type: '',
    category: '',
    amount: '',
    invoice_number: '',
    payment_method: '',
    tax_amount: '',
  };

  const usedHeaders = new Set<string>();

  for (const field of Object.keys(HEADER_ALIASES) as Array<keyof ColumnMapping>) {
    const aliases = HEADER_ALIASES[field];
    // Exact match first
    let match = headers.find(
      (h) => !usedHeaders.has(h) && aliases.includes(normalizeHeader(h))
    );
    // Partial substring match second
    if (!match) {
      match = headers.find(
        (h) =>
          !usedHeaders.has(h) &&
          aliases.some((alias) => normalizeHeader(h).includes(alias))
      );
    }
    if (match) {
      mapping[field] = match;
      usedHeaders.add(match);
    }
  }

  return mapping;
}

export function parseSpreadsheetBuffer(
  buffer: Buffer,
  fileName: string,
  requestedSheet?: string
): ParsedSpreadsheetPreview {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';
  const fileType: 'xlsx' | 'xls' | 'csv' =
    ext === 'csv' ? 'csv' : ext === 'xls' ? 'xls' : 'xlsx';

  const workbook = XLSX.read(buffer, {
    type: 'buffer',
    cellDates: true,
    raw: false,
  });

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('The uploaded file contains no readable worksheets.');
  }

  const selectedSheet =
    requestedSheet && workbook.SheetNames.includes(requestedSheet)
      ? requestedSheet
      : workbook.SheetNames[0];

  const worksheet = workbook.Sheets[selectedSheet];
  if (!worksheet) {
    throw new Error(`Worksheet "${selectedSheet}" could not be read.`);
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (matrix.length < 2) {
    throw new Error(
      'The file must contain a header row and at least one transaction row.'
    );
  }

  const rawHeaders = (matrix[0] as unknown[]).map((cell, idx) => {
    const text = String(cell ?? '').trim();
    return text || `Column_${idx + 1}`;
  });

  // Ensure unique header names
  const seen = new Map<string, number>();
  const headers = rawHeaders.map((h) => {
    const count = seen.get(h) ?? 0;
    seen.set(h, count + 1);
    return count === 0 ? h : `${h} (${count + 1})`;
  });

  const rawRows: Record<string, unknown>[] = [];
  for (let i = 1; i < matrix.length; i++) {
    const rowArr = matrix[i] as unknown[];
    const hasAnyValue = rowArr.some((v) => String(v ?? '').trim() !== '');
    if (!hasAnyValue) continue;

    const obj: Record<string, unknown> = {};
    headers.forEach((h, idx) => {
      const val = rowArr[idx];
      obj[h] = val instanceof Date ? val.toISOString().slice(0, 10) : val ?? '';
    });
    rawRows.push(obj);
  }

  if (rawRows.length === 0) {
    throw new Error('No non-empty transaction rows were found in this worksheet.');
  }

  const suggestedMapping = autoMapColumns(headers);

  return {
    fileName,
    fileType,
    sheetNames: workbook.SheetNames,
    selectedSheet,
    headers,
    totalRows: rawRows.length,
    suggestedMapping,
    rawRows,
  };
}

function parseFlexibleDate(val: unknown): string | null {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10);
  }
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    // Excel serial date number
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const str = String(val ?? '').trim();
  if (!str) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY or MM/DD/YYYY or DD-MM-YYYY
  const slashMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (slashMatch) {
    const p1 = Number(slashMatch[1]);
    const p2 = Number(slashMatch[2]);
    let y = Number(slashMatch[3]);
    if (y < 100) y += 2000;
    // If first part > 12 it must be DD/MM/YYYY; otherwise default MM/DD/YYYY unless p2 > 12
    let m = p1;
    let d = p2;
    if (p1 > 12 && p2 <= 12) {
      d = p1;
      m = p2;
    }
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  const parsedMs = Date.parse(str);
  if (!Number.isNaN(parsedMs)) {
    return new Date(parsedMs).toISOString().slice(0, 10);
  }

  return null;
}

function parseFlexibleAmount(val: unknown): { amount: number; isNegative: boolean } | null {
  if (typeof val === 'number') {
    if (Number.isNaN(val)) return null;
    return { amount: Math.abs(val), isNegative: val < 0 };
  }
  const raw = String(val ?? '').trim();
  if (!raw) return null;
  const isParenNeg = /^\(.*\)$/.test(raw);
  const cleaned = raw.replace(/[$€£¥₹,\s()]/g, '');
  const num = Number(cleaned);
  if (Number.isNaN(num)) return null;
  return {
    amount: Math.abs(num),
    isNegative: isParenNeg || num < 0,
  };
}

function inferTransactionType(
  rawType: string,
  isNegativeAmount: boolean,
  description: string
): TransactionType {
  const t = rawType.toLowerCase().trim();
  if (['income', 'credit', 'cr', 'inflow', 'revenue', 'deposit', 'receipt', 'sale'].some((k) => t.includes(k))) {
    return 'income';
  }
  if (['expense', 'debit', 'dr', 'outflow', 'cost', 'payment', 'withdrawal', 'charge', 'bill'].some((k) => t.includes(k))) {
    return 'expense';
  }
  if (isNegativeAmount) return 'expense';

  const descLow = description.toLowerCase();
  if (['invoice payment received', 'retainer', 'payout', 'settlement', 'subscription revenue', 'deposit'].some((k) => descLow.includes(k))) {
    return 'income';
  }
  return 'expense';
}

export function validateMappedRows(
  userId: string,
  rawRows: Record<string, unknown>[],
  mapping: ColumnMapping
): ValidatedImportRow[] {
  const batchKeys = new Set<string>();

  return rawRows.map((row, idx) => {
    const errors: string[] = [];

    const rawDate = mapping.date ? row[mapping.date] : '';
    const parsedDate = parseFlexibleDate(rawDate);
    if (!parsedDate) {
      errors.push('Missing or invalid transaction date');
    }

    const rawDesc = mapping.description ? String(row[mapping.description] ?? '').trim() : '';
    const rawVendor = mapping.vendor ? String(row[mapping.vendor] ?? '').trim() : '';
    const description = rawDesc || rawVendor;
    if (!description) {
      errors.push('Missing description and vendor name');
    }

    const rawAmt = mapping.amount ? row[mapping.amount] : '';
    const parsedAmt = parseFlexibleAmount(rawAmt);
    if (!parsedAmt || parsedAmt.amount <= 0) {
      errors.push('Missing or non-positive amount');
    }

    const rawType = mapping.type ? String(row[mapping.type] ?? '').trim() : '';
    const txType = inferTransactionType(rawType, parsedAmt?.isNegative ?? false, description);

    const rawCat = mapping.category ? String(row[mapping.category] ?? '').trim() : '';
    const category = rawCat || categorizeTransactionText(description, rawVendor, txType);

    const invoiceNumber = mapping.invoice_number
      ? String(row[mapping.invoice_number] ?? '').trim()
      : '';
    const paymentMethod = mapping.payment_method
      ? String(row[mapping.payment_method] ?? '').trim()
      : '';
    const rawTax = mapping.tax_amount ? parseFlexibleAmount(row[mapping.tax_amount]) : null;
    const taxAmount = rawTax ? rawTax.amount : 0;

    const amount = parsedAmt ? Number(parsedAmt.amount.toFixed(2)) : 0;
    const date = parsedDate ?? '';

    let isDuplicate = false;
    let duplicateReason = '';

    if (errors.length === 0) {
      const dbDup = findDuplicateTransaction(userId, {
        invoice_number: invoiceNumber,
        vendor: rawVendor,
        date,
        amount,
        description,
      });

      if (dbDup.isDuplicate) {
        isDuplicate = true;
        duplicateReason = dbDup.reason;
      } else {
        const batchKey = invoiceNumber
          ? `inv:${invoiceNumber.toLowerCase()}`
          : `tx:${date}|${rawVendor.toLowerCase()}|${amount.toFixed(2)}|${description.toLowerCase()}`;
        if (batchKeys.has(batchKey)) {
          isDuplicate = true;
          duplicateReason = 'Duplicate row inside the uploaded file';
        } else {
          batchKeys.add(batchKey);
        }
      }
    }

    return {
      rowIndex: idx + 1,
      valid: errors.length === 0,
      isDuplicate,
      duplicateReason: duplicateReason || undefined,
      errors,
      data: {
        date,
        description,
        vendor: rawVendor,
        type: txType,
        category,
        amount,
        invoice_number: invoiceNumber,
        payment_method: paymentMethod,
        tax_amount: taxAmount,
      },
    };
  });
}
