export type TransactionType = 'income' | 'expense';

export type TransactionSource =
  | 'manual'
  | 'excel_import'
  | 'csv_import'
  | 'invoice_scan';

export interface Transaction {
  id: number;
  user_id: string;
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
  is_recurring: boolean;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface InvoiceLineItem {
  name: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxPercent: number;
  total: number;
}

export interface ExtractedInvoiceData {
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
  suggestedCategory: string;
  rawText: string;
  extractionMethod: 'gemini_multimodal' | 'pdf_text' | 'tesseract_ocr';
  pageCount: number;
  warnings: string[];
  duplicateWarning?: {
    isDuplicate: boolean;
    reason: string;
    matchingTransactionId?: number;
  };
}

export interface InvoiceRecord {
  id: number;
  user_id: string;
  transaction_id: number | null;
  invoice_number: string;
  invoice_date: string;
  vendor_name: string;
  vendor_address: string;
  customer_name: string;
  customer_address: string;
  gstin: string;
  items: InvoiceLineItem[];
  subtotal: number;
  tax_percent: number;
  tax_amount: number;
  grand_total: number;
  payment_method: string;
  file_name: string;
  file_type: string;
  extraction_method: string;
  status: string;
  created_at: string;
}

export interface UpcomingPayment {
  id: number;
  user_id: string;
  title: string;
  type: 'inflow' | 'outflow';
  due_date: string;
  amount: number;
  category: string;
  status: 'scheduled' | 'paid' | 'overdue';
  created_at: string;
}

export interface MonthlyMetric {
  month: string; // YYYY-MM
  label: string; // e.g. Jul 2026
  income: number;
  expense: number;
  profit: number;
  margin: number;
  transactionCount: number;
}

export interface CategoryBreakdown {
  category: string;
  amount: number;
  count: number;
  percentage: number;
  type: TransactionType;
}

export interface UnusualExpenseAlert {
  id: string;
  transactionId: number;
  severity: 'high' | 'medium' | 'low';
  kind: 'spike' | 'duplicate' | 'category_anomaly';
  title: string;
  description: string;
  amount: number;
  baselineAmount: number;
  date: string;
  vendor: string;
  category: string;
}

export interface ProfitPredictionMonth {
  month: string;
  label: string;
  predictedIncome: number;
  predictedExpense: number;
  predictedProfit: number;
  confidenceLow: number;
  confidenceHigh: number;
}

export interface HealthScoreBreakdown {
  overallScore: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D';
  profitabilityScore: number;
  cashFlowStabilityScore: number;
  expenseControlScore: number;
  revenueConsistencyScore: number;
  formulaNotes: {
    metric: string;
    weight: string;
    score: number;
    explanation: string;
  }[];
}

export interface BusinessRecommendation {
  id: string;
  priority: 'high' | 'medium' | 'low';
  area: 'expense_reduction' | 'profit_growth' | 'budgeting' | 'cash_flow';
  title: string;
  impactEstimate: string;
  summary: string;
  actionSteps: string[];
}

export interface DashboardAnalytics {
  summary: {
    totalIncome: number;
    totalExpense: number;
    netProfit: number;
    profitMargin: number;
    availableCashBalance: number;
    currentMonthIncome: number;
    currentMonthExpense: number;
    currentMonthProfit: number;
    previousMonthIncome: number;
    previousMonthExpense: number;
    previousMonthProfit: number;
    expenseChangePct: number;
    incomeChangePct: number;
    highestExpenseCategory: { category: string; amount: number; percentage: number } | null;
    totalTransactions: number;
  };
  monthlyTrends: MonthlyMetric[];
  expenseByCategory: CategoryBreakdown[];
  incomeByCategory: CategoryBreakdown[];
  unusualAlerts: UnusualExpenseAlert[];
  predictions: {
    isPrediction: true;
    methodology: string;
    nextMonth: ProfitPredictionMonth;
    forecast: ProfitPredictionMonth[];
  };
  healthScore: HealthScoreBreakdown;
  recommendations: BusinessRecommendation[];
  cashFlow: {
    inflowTotal: number;
    outflowTotal: number;
    availableBalance: number;
    upcomingInflows: number;
    upcomingOutflows: number;
    projectedBalance30d: number;
    shortageAlert: {
      hasShortage: boolean;
      message: string;
      deficitAmount: number;
    };
  };
}

export interface ParsedSpreadsheetPreview {
  fileName: string;
  fileType: 'xlsx' | 'xls' | 'csv';
  sheetNames: string[];
  selectedSheet: string;
  headers: string[];
  totalRows: number;
  suggestedMapping: ColumnMapping;
  rawRows: Record<string, unknown>[];
}

export interface ColumnMapping {
  date: string;
  description: string;
  vendor: string;
  type: string;
  category: string;
  amount: string;
  invoice_number: string;
  payment_method: string;
  tax_amount: string;
}

export interface ValidatedImportRow {
  rowIndex: number;
  valid: boolean;
  isDuplicate: boolean;
  duplicateReason?: string;
  errors: string[];
  data: {
    date: string;
    description: string;
    vendor: string;
    type: TransactionType;
    category: string;
    amount: number;
    invoice_number: string;
    payment_method: string;
    tax_amount: number;
  };
}

export interface ImportSummary {
  totalRows: number;
  importedRows: number;
  skippedRows: number;
  invalidRows: number;
  duplicateRows: number;
  errors: { rowIndex: number; reason: string }[];
}

export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  mode: 'gemini' | 'local_fallback';
  created_at: string;
}

export type AppModuleId =
  | 'dashboard'
  | 'scanner'
  | 'assistant'
  | 'income'
  | 'expenses'
  | 'categorization'
  | 'predictions'
  | 'anomalies'
  | 'cashflow'
  | 'recommendations'
  | 'reports'
  | 'health';
