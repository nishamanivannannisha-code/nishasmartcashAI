import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import {
  appendChatMessage,
  batchImportTransactions,
  clearChatMessages,
  createInvoiceAndExpense,
  createTransaction,
  createUpcomingPayment,
  deleteTransaction,
  deleteUpcomingPayment,
  initDatabase,
  listChatMessages,
  listInvoices,
  listTransactions,
  listUpcomingPayments,
  updateTransaction,
  updateUpcomingPaymentStatus,
} from './server/db.ts';
import {
  categorizeTransactionText,
  computeDashboardAnalytics,
} from './server/analytics.ts';
import {
  parseSpreadsheetBuffer,
  validateMappedRows,
} from './server/importer.ts';
import { processInvoiceDocument } from './server/ocr.ts';
import {
  askFinancialAssistant,
  categorizeWithAI,
  isGeminiConfigured,
} from './server/ai.ts';
import type { ColumnMapping, TransactionType } from './src/types/finance.ts';

// Initialize persistent SQLite database
initDatabase();

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, true);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB max upload
  },
});

function getWorkspaceId(req: express.Request): string {
  const headerVal = req.header('x-workspace-id')?.trim();
  if (headerVal && /^[a-zA-Z0-9_-]{3,48}$/.test(headerVal)) {
    return headerVal;
  }
  return 'default_workspace';
}

function getAnalyticsPayload(userId: string) {
  const transactions = listTransactions(userId);
  const upcomingPayments = listUpcomingPayments(userId);
  const invoices = listInvoices(userId);
  const analytics = computeDashboardAnalytics(transactions, upcomingPayments);
  return { analytics, transactions, invoices, upcomingPayments };
}

// Startup configuration check
if (!isGeminiConfigured()) {
  console.warn(
    '[SmartCash AI] GEMINI_API_KEY is not set or uses placeholder text. AI Assistant will use deterministic Local Calculation Mode and PDF/Image OCR will use local extractors until configured.'
  );
} else {
  console.log('[SmartCash AI] Server-side Gemini AI configuration verified.');
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'SmartCash AI API',
    geminiConfigured: isGeminiConfigured(),
    timestamp: new Date().toISOString(),
  });
});

// Full dashboard bundle
app.get('/api/dashboard', (req, res) => {
  const userId = getWorkspaceId(req);
  res.json(getAnalyticsPayload(userId));
});

// Transactions CRUD
app.get('/api/transactions', (req, res) => {
  const userId = getWorkspaceId(req);
  res.json({ transactions: listTransactions(userId) });
});

app.post('/api/transactions', (req, res) => {
  const userId = getWorkspaceId(req);
  const body = req.body as Record<string, unknown>;

  const type = body.type === 'income' || body.type === 'expense' ? body.type : null;
  const date = typeof body.date === 'string' ? body.date.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const vendor = typeof body.vendor === 'string' ? body.vendor.trim() : '';
  const amount = Number(body.amount);

  if (!type) {
    res.status(400).json({ error: 'Transaction type must be "income" or "expense".' });
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: 'Date must be a valid YYYY-MM-DD value.' });
    return;
  }
  if (!description) {
    res.status(400).json({ error: 'Description is required.' });
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: 'Amount must be a positive number.' });
    return;
  }

  let category = typeof body.category === 'string' ? body.category.trim() : '';
  if (!category || category.toLowerCase() === 'auto') {
    category = categorizeTransactionText(description, vendor, type);
  }

  const transaction = createTransaction(userId, {
    type,
    date,
    description,
    vendor,
    category,
    amount: Number(amount.toFixed(2)),
    invoice_number: typeof body.invoice_number === 'string' ? body.invoice_number : '',
    payment_method: typeof body.payment_method === 'string' ? body.payment_method : '',
    tax_amount: Number.isFinite(Number(body.tax_amount)) ? Number(body.tax_amount) : 0,
    is_recurring: Boolean(body.is_recurring),
    notes: typeof body.notes === 'string' ? body.notes : '',
    source: 'manual',
  });

  res.status(201).json({
    transaction,
    ...getAnalyticsPayload(userId),
  });
});

app.put('/api/transactions/:id', (req, res) => {
  const userId = getWorkspaceId(req);
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid transaction ID.' });
    return;
  }

  const body = req.body as Record<string, unknown>;
  if (body.amount !== undefined && (!Number.isFinite(Number(body.amount)) || Number(body.amount) <= 0)) {
    res.status(400).json({ error: 'Amount must be greater than 0.' });
    return;
  }
  if (body.date !== undefined && (typeof body.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.date))) {
    res.status(400).json({ error: 'Date must use YYYY-MM-DD format.' });
    return;
  }

  const updated = updateTransaction(userId, id, {
    type: body.type === 'income' || body.type === 'expense' ? body.type : undefined,
    date: typeof body.date === 'string' ? body.date : undefined,
    description: typeof body.description === 'string' ? body.description : undefined,
    vendor: typeof body.vendor === 'string' ? body.vendor : undefined,
    category: typeof body.category === 'string' ? body.category : undefined,
    amount: body.amount !== undefined ? Number(Number(body.amount).toFixed(2)) : undefined,
    invoice_number: typeof body.invoice_number === 'string' ? body.invoice_number : undefined,
    payment_method: typeof body.payment_method === 'string' ? body.payment_method : undefined,
    tax_amount: body.tax_amount !== undefined ? Number(body.tax_amount) : undefined,
    is_recurring: body.is_recurring !== undefined ? Boolean(body.is_recurring) : undefined,
    notes: typeof body.notes === 'string' ? body.notes : undefined,
  });

  if (!updated) {
    res.status(404).json({ error: 'Transaction not found.' });
    return;
  }

  res.json({
    transaction: updated,
    ...getAnalyticsPayload(userId),
  });
});

app.delete('/api/transactions/:id', (req, res) => {
  const userId = getWorkspaceId(req);
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid transaction ID.' });
    return;
  }

  const ok = deleteTransaction(userId, id);
  if (!ok) {
    res.status(404).json({ error: 'Transaction not found.' });
    return;
  }

  res.json({
    deleted: true,
    ...getAnalyticsPayload(userId),
  });
});

// AI Categorization endpoint
app.post('/api/transactions/categorize', async (req, res, next) => {
  try {
    const body = req.body as Record<string, unknown>;
    const description = typeof body.description === 'string' ? body.description : '';
    const vendor = typeof body.vendor === 'string' ? body.vendor : '';
    const type: TransactionType = body.type === 'income' ? 'income' : 'expense';
    const result = await categorizeWithAI(description, vendor, type);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// Excel / CSV Import Pipeline
app.post('/api/import/parse', upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No spreadsheet file was uploaded.' });
    return;
  }

  const ext = req.file.originalname.split('.').pop()?.toLowerCase() ?? '';
  if (!['xlsx', 'xls', 'csv'].includes(ext)) {
    res.status(400).json({
      error: `Unsupported spreadsheet format ".${ext}". Supported formats: .xlsx, .xls, .csv.`,
    });
    return;
  }

  try {
    const requestedSheet =
      typeof req.body?.sheetName === 'string' ? req.body.sheetName : undefined;
    const preview = parseSpreadsheetBuffer(
      req.file.buffer,
      req.file.originalname,
      requestedSheet
    );
    res.json(preview);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to parse spreadsheet.',
    });
  }
});

app.post('/api/import/validate', (req, res) => {
  const userId = getWorkspaceId(req);
  const body = req.body as {
    rawRows?: Record<string, unknown>[];
    mapping?: ColumnMapping;
  };

  if (!Array.isArray(body.rawRows) || !body.mapping) {
    res.status(400).json({ error: 'Missing rawRows or column mapping.' });
    return;
  }

  const validatedRows = validateMappedRows(userId, body.rawRows, body.mapping);
  const validNonDup = validatedRows.filter((r) => r.valid && !r.isDuplicate).length;
  const invalidCount = validatedRows.filter((r) => !r.valid).length;
  const duplicateCount = validatedRows.filter((r) => r.valid && r.isDuplicate).length;

  res.json({
    validatedRows,
    stats: {
      totalRows: validatedRows.length,
      readyToImport: validNonDup,
      invalidRows: invalidCount,
      duplicateRows: duplicateCount,
    },
  });
});

app.post('/api/import/confirm', (req, res) => {
  const userId = getWorkspaceId(req);
  const body = req.body as {
    fileName?: string;
    fileType?: 'xlsx' | 'xls' | 'csv';
    rawRows?: Record<string, unknown>[];
    mapping?: ColumnMapping;
    skipDuplicates?: boolean;
  };

  if (!Array.isArray(body.rawRows) || !body.mapping) {
    res.status(400).json({ error: 'Missing import rows or mapping.' });
    return;
  }

  const skipDuplicates = body.skipDuplicates !== false;
  const validated = validateMappedRows(userId, body.rawRows, body.mapping);

  const invalid = validated.filter((r) => !r.valid);
  const duplicates = validated.filter((r) => r.valid && r.isDuplicate);
  const toImport = validated.filter(
    (r) => r.valid && (!skipDuplicates || !r.isDuplicate)
  );

  const result = batchImportTransactions(userId, {
    fileName: body.fileName || 'spreadsheet',
    fileType: body.fileType || 'xlsx',
    totalRows: validated.length,
    skippedRows: invalid.length + (skipDuplicates ? duplicates.length : 0),
    invalidRows: invalid.length,
    duplicateRows: duplicates.length,
    validRows: toImport.map((r) => r.data),
  });

  res.json({
    summary: {
      totalRows: validated.length,
      importedRows: result.importedCount,
      skippedRows: invalid.length + (skipDuplicates ? duplicates.length : 0),
      invalidRows: invalid.length,
      duplicateRows: duplicates.length,
      errors: invalid.map((r) => ({
        rowIndex: r.rowIndex,
        reason: r.errors.join('; '),
      })),
    },
    ...getAnalyticsPayload(userId),
  });
});

// PDF & Image Invoice OCR
app.post('/api/invoices/scan', upload.single('file'), async (req, res) => {
  const userId = getWorkspaceId(req);
  if (!req.file) {
    res.status(400).json({ error: 'No invoice file was uploaded.' });
    return;
  }

  try {
    const extracted = await processInvoiceDocument(
      userId,
      req.file.buffer,
      req.file.originalname,
      req.file.mimetype
    );
    res.json({ extracted });
  } catch (err) {
    res.status(422).json({
      error:
        err instanceof Error
          ? err.message
          : 'Failed to process invoice document.',
    });
  }
});

app.post('/api/invoices/confirm', (req, res) => {
  const userId = getWorkspaceId(req);
  const body = req.body as Record<string, unknown>;

  const vendorName = typeof body.vendorName === 'string' ? body.vendorName.trim() : '';
  const invoiceNumber = typeof body.invoiceNumber === 'string' ? body.invoiceNumber.trim() : '';
  const invoiceDate = typeof body.invoiceDate === 'string' ? body.invoiceDate.trim() : '';
  const grandTotal = Number(body.grandTotal);

  if (!vendorName) {
    res.status(400).json({ error: 'Vendor name is required before saving.' });
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(invoiceDate)) {
    res.status(400).json({ error: 'Invoice date must be a valid YYYY-MM-DD date.' });
    return;
  }
  if (!Number.isFinite(grandTotal) || grandTotal <= 0) {
    res.status(400).json({ error: 'Grand total must be greater than 0.' });
    return;
  }

  const saved = createInvoiceAndExpense(userId, {
    invoiceNumber,
    invoiceDate,
    vendorName,
    vendorAddress: typeof body.vendorAddress === 'string' ? body.vendorAddress : '',
    customerName: typeof body.customerName === 'string' ? body.customerName : '',
    customerAddress: typeof body.customerAddress === 'string' ? body.customerAddress : '',
    gstin: typeof body.gstin === 'string' ? body.gstin : '',
    items: Array.isArray(body.items) ? body.items : [],
    subtotal: Number(body.subtotal || 0),
    taxPercent: Number(body.taxPercent || 0),
    taxAmount: Number(body.taxAmount || 0),
    grandTotal: Number(grandTotal.toFixed(2)),
    paymentMethod: typeof body.paymentMethod === 'string' ? body.paymentMethod : '',
    category:
      typeof body.category === 'string' && body.category.trim()
        ? body.category.trim()
        : categorizeTransactionText(vendorName, vendorName, 'expense'),
    fileName: typeof body.fileName === 'string' ? body.fileName : 'invoice',
    fileType: typeof body.fileType === 'string' ? body.fileType : 'pdf',
    rawText: typeof body.rawText === 'string' ? body.rawText : '',
    extractionMethod:
      typeof body.extractionMethod === 'string' ? body.extractionMethod : 'manual_review',
    notes: typeof body.notes === 'string' ? body.notes : '',
  });

  res.status(201).json({
    saved,
    ...getAnalyticsPayload(userId),
  });
});

app.get('/api/invoices', (req, res) => {
  const userId = getWorkspaceId(req);
  res.json({ invoices: listInvoices(userId) });
});

// Cash Flow Upcoming Payments
app.get('/api/cashflow/upcoming', (req, res) => {
  const userId = getWorkspaceId(req);
  res.json({ upcomingPayments: listUpcomingPayments(userId) });
});

app.post('/api/cashflow/upcoming', (req, res) => {
  const userId = getWorkspaceId(req);
  const body = req.body as Record<string, unknown>;
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const type = body.type === 'inflow' || body.type === 'outflow' ? body.type : null;
  const dueDate = typeof body.due_date === 'string' ? body.due_date.trim() : '';
  const amount = Number(body.amount);
  const category = typeof body.category === 'string' ? body.category.trim() : 'Operations';

  if (!title || !type || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || !Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: 'Valid title, type, YYYY-MM-DD due date, and positive amount are required.' });
    return;
  }

  const payment = createUpcomingPayment(userId, {
    title,
    type,
    due_date: dueDate,
    amount: Number(amount.toFixed(2)),
    category,
  });

  res.status(201).json({
    payment,
    ...getAnalyticsPayload(userId),
  });
});

app.patch('/api/cashflow/upcoming/:id', (req, res) => {
  const userId = getWorkspaceId(req);
  const id = Number(req.params.id);
  const status = req.body?.status;
  if (!['scheduled', 'paid', 'overdue'].includes(status)) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  const updated = updateUpcomingPaymentStatus(userId, id, status);
  if (!updated) {
    res.status(404).json({ error: 'Scheduled item not found.' });
    return;
  }
  res.json({
    payment: updated,
    ...getAnalyticsPayload(userId),
  });
});

app.delete('/api/cashflow/upcoming/:id', (req, res) => {
  const userId = getWorkspaceId(req);
  const id = Number(req.params.id);
  if (!deleteUpcomingPayment(userId, id)) {
    res.status(404).json({ error: 'Scheduled item not found.' });
    return;
  }
  res.json({
    deleted: true,
    ...getAnalyticsPayload(userId),
  });
});

// AI Finance Assistant Chat
app.get('/api/ai/status', (_req, res) => {
  res.json({ geminiConfigured: isGeminiConfigured() });
});

app.get('/api/ai/history', (req, res) => {
  const userId = getWorkspaceId(req);
  res.json({
    messages: listChatMessages(userId),
    geminiConfigured: isGeminiConfigured(),
  });
});

app.delete('/api/ai/history', (req, res) => {
  const userId = getWorkspaceId(req);
  clearChatMessages(userId);
  res.json({ cleared: true });
});

app.post('/api/ai/chat', async (req, res, next) => {
  try {
    const userId = getWorkspaceId(req);
    const question = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!question) {
      res.status(400).json({ error: 'Please enter a financial question.' });
      return;
    }

    const transactions = listTransactions(userId);
    const upcomingPayments = listUpcomingPayments(userId);
    const analytics = computeDashboardAnalytics(transactions, upcomingPayments);
    const previousHistory = listChatMessages(userId);

    const userMsg = appendChatMessage(userId, 'user', question, 'gemini');
    const aiResult = await askFinancialAssistant(
      question,
      analytics,
      transactions,
      previousHistory.map((m) => ({ role: m.role, content: m.content }))
    );

    const assistantMsg = appendChatMessage(
      userId,
      'assistant',
      aiResult.reply,
      aiResult.mode
    );

    res.json({
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      mode: aiResult.mode,
      note: aiResult.note,
      geminiConfigured: isGeminiConfigured(),
    });
  } catch (err) {
    next(err);
  }
});

// Centralized API Error Middleware
app.use(
  (
    err: unknown,
    req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (!req.path.startsWith('/api')) {
      res.status(500).send('Internal Server Error');
      return;
    }

    if (err instanceof multer.MulterError) {
      res.status(400).json({
        error:
          err.code === 'LIMIT_FILE_SIZE'
            ? 'File exceeds the 15 MB upload limit.'
            : `Upload error: ${err.message}`,
      });
      return;
    }

    console.error('[SmartCash AI API Error]', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unexpected server error occurred.',
    });
  }
);

async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[SmartCash AI] Full-stack server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SmartCash AI server:', err);
  process.exit(1);
});
