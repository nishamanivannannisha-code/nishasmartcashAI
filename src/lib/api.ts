import type {
  ChatMessage,
  ColumnMapping,
  DashboardAnalytics,
  ExtractedInvoiceData,
  ImportSummary,
  InvoiceRecord,
  ParsedSpreadsheetPreview,
  Transaction,
  TransactionType,
  UpcomingPayment,
  ValidatedImportRow,
} from '../types/finance';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';

export function getWorkspaceId(): string {
  try {
    return localStorage.getItem('smartcash_workspace_id') || 'default_workspace';
  } catch {
    return 'default_workspace';
  }
}

async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('X-Workspace-Id', getWorkspaceId());
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
    });
  } catch (err) {
    throw new Error(
      err instanceof Error
        ? `Network connection error: ${err.message}. Verify the SmartCash AI backend server is running.`
        : 'Unable to reach SmartCash AI backend server.'
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json().catch(() => ({}))
    : { error: await response.text().catch(() => '') };

  if (!response.ok) {
    const msg =
      (payload as { error?: string }).error ||
      `Request failed with status ${response.status}`;
    throw new Error(msg);
  }

  return payload as T;
}

export interface DashboardBundle {
  analytics: DashboardAnalytics;
  transactions: Transaction[];
  invoices: InvoiceRecord[];
  upcomingPayments: UpcomingPayment[];
}

export const api = {
  health: () =>
    requestJson<{ ok: boolean; geminiConfigured: boolean; timestamp: string }>('/api/health'),

  getDashboard: () => requestJson<DashboardBundle>('/api/dashboard'),

  createTransaction: (data: {
    type: TransactionType;
    date: string;
    description: string;
    vendor?: string;
    category: string;
    amount: number;
    invoice_number?: string;
    payment_method?: string;
    tax_amount?: number;
    is_recurring?: boolean;
    notes?: string;
  }) =>
    requestJson<DashboardBundle & { transaction: Transaction }>('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateTransaction: (
    id: number,
    data: Partial<{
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
  ) =>
    requestJson<DashboardBundle & { transaction: Transaction }>(`/api/transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  deleteTransaction: (id: number) =>
    requestJson<DashboardBundle & { deleted: boolean }>(`/api/transactions/${id}`, {
      method: 'DELETE',
    }),

  categorizeTransaction: (description: string, vendor: string, type: TransactionType) =>
    requestJson<{ category: string; method: string }>('/api/transactions/categorize', {
      method: 'POST',
      body: JSON.stringify({ description, vendor, type }),
    }),

  parseSpreadsheet: (file: File, sheetName?: string) => {
    const fd = new FormData();
    fd.append('file', file);
    if (sheetName) fd.append('sheetName', sheetName);
    return requestJson<ParsedSpreadsheetPreview>('/api/import/parse', {
      method: 'POST',
      body: fd,
    });
  },

  validateSpreadsheet: (rawRows: Record<string, unknown>[], mapping: ColumnMapping) =>
    requestJson<{
      validatedRows: ValidatedImportRow[];
      stats: {
        totalRows: number;
        readyToImport: number;
        invalidRows: number;
        duplicateRows: number;
      };
    }>('/api/import/validate', {
      method: 'POST',
      body: JSON.stringify({ rawRows, mapping }),
    }),

  confirmSpreadsheetImport: (payload: {
    fileName: string;
    fileType: 'xlsx' | 'xls' | 'csv';
    rawRows: Record<string, unknown>[];
    mapping: ColumnMapping;
    skipDuplicates: boolean;
  }) =>
    requestJson<DashboardBundle & { summary: ImportSummary }>('/api/import/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  scanInvoice: (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return requestJson<{ extracted: ExtractedInvoiceData }>('/api/invoices/scan', {
      method: 'POST',
      body: fd,
    });
  },

  confirmInvoice: (payload: {
    invoiceNumber: string;
    invoiceDate: string;
    vendorName: string;
    vendorAddress: string;
    customerName: string;
    customerAddress: string;
    gstin: string;
    items: ExtractedInvoiceData['items'];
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
  }) =>
    requestJson<DashboardBundle & { saved: { transaction: Transaction; invoice: InvoiceRecord } }>(
      '/api/invoices/confirm',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  createUpcomingPayment: (data: {
    title: string;
    type: 'inflow' | 'outflow';
    due_date: string;
    amount: number;
    category: string;
  }) =>
    requestJson<DashboardBundle & { payment: UpcomingPayment }>('/api/cashflow/upcoming', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateUpcomingPaymentStatus: (id: number, status: 'scheduled' | 'paid' | 'overdue') =>
    requestJson<DashboardBundle & { payment: UpcomingPayment }>(`/api/cashflow/upcoming/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  deleteUpcomingPayment: (id: number) =>
    requestJson<DashboardBundle & { deleted: boolean }>(`/api/cashflow/upcoming/${id}`, {
      method: 'DELETE',
    }),

  getAiHistory: () =>
    requestJson<{ messages: ChatMessage[]; geminiConfigured: boolean }>('/api/ai/history'),

  clearAiHistory: () =>
    requestJson<{ cleared: boolean }>('/api/ai/history', { method: 'DELETE' }),

  sendAiChat: (message: string) =>
    requestJson<{
      userMessage: ChatMessage;
      assistantMessage: ChatMessage;
      mode: 'gemini' | 'local_fallback';
      note?: string;
      geminiConfigured: boolean;
    }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),
};
