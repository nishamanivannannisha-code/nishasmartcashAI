import { useState, useRef, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { api, type DashboardBundle } from '../lib/api';
import type {
  ColumnMapping,
  ExtractedInvoiceData,
  ImportSummary,
  InvoiceLineItem,
  InvoiceRecord,
  ParsedSpreadsheetPreview,
  ValidatedImportRow,
} from '../types/finance';

type ScannerStage =
  | 'idle'
  | 'file_selected'
  | 'uploading'
  | 'processing'
  | 'extracting'
  | 'review_required'
  | 'success'
  | 'failed';

const STAGE_META: Record<ScannerStage, { label: string; progress: number }> = {
  idle: { label: 'Ready to scan or import', progress: 0 },
  file_selected: { label: 'File selected', progress: 15 },
  uploading: { label: 'Uploading document', progress: 35 },
  processing: { label: 'Processing file structure', progress: 58 },
  extracting: { label: 'Extracting financial information', progress: 80 },
  review_required: { label: 'Review required before saving', progress: 90 },
  success: { label: 'Successfully processed & saved', progress: 100 },
  failed: { label: 'Processing failed', progress: 100 },
};

const CATEGORIES = [
  'Cloud & Infrastructure',
  'Payroll & Benefits',
  'Software & Tools',
  'Marketing & Ads',
  'Office & Operations',
  'Travel & Meals',
  'Legal & Compliance',
  'Inventory & Hardware',
  'General Operating',
];

interface InvoiceScannerModuleProps {
  invoices: InvoiceRecord[];
  onDataUpdated: (bundle: DashboardBundle) => void;
}

export function InvoiceScannerModule({
  invoices,
  onDataUpdated,
}: InvoiceScannerModuleProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [formatMode, setFormatMode] = useState<'auto' | 'spreadsheet' | 'document'>('auto');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [stage, setStage] = useState<ScannerStage>('idle');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  // Spreadsheet import state
  const [sheetPreview, setSheetPreview] = useState<ParsedSpreadsheetPreview | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({
    date: '',
    description: '',
    vendor: '',
    type: '',
    category: '',
    amount: '',
    invoice_number: '',
    payment_method: '',
    tax_amount: '',
  });
  const [validatedRows, setValidatedRows] = useState<ValidatedImportRow[]>([]);
  const [validationStats, setValidationStats] = useState<{
    totalRows: number;
    readyToImport: number;
    invalidRows: number;
    duplicateRows: number;
  } | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);

  // Invoice OCR review form state
  const [extracted, setExtracted] = useState<ExtractedInvoiceData | null>(null);
  const [reviewForm, setReviewForm] = useState<{
    invoiceNumber: string;
    invoiceDate: string;
    vendorName: string;
    vendorAddress: string;
    customerName: string;
    customerAddress: string;
    gstin: string;
    paymentMethod: string;
    category: string;
    subtotal: number;
    taxPercent: number;
    taxAmount: number;
    grandTotal: number;
    notes: string;
    items: InvoiceLineItem[];
  } | null>(null);
  const [showRawText, setShowRawText] = useState(false);

  const resetAll = () => {
    setSelectedFile(null);
    setStage('idle');
    setErrorMsg('');
    setSuccessMsg('');
    setSheetPreview(null);
    setValidatedRows([]);
    setValidationStats(null);
    setImportSummary(null);
    setExtracted(null);
    setReviewForm(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const detectKind = (file: File): 'spreadsheet' | 'document' | null => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (['xlsx', 'xls', 'csv'].includes(ext)) return 'spreadsheet';
    if (['pdf', 'jpg', 'jpeg', 'png'].includes(ext)) return 'document';
    return null;
  };

  const runValidation = async (
    rawRows: Record<string, unknown>[],
    nextMapping: ColumnMapping
  ) => {
    const res = await api.validateSpreadsheet(rawRows, nextMapping);
    setValidatedRows(res.validatedRows);
    setValidationStats(res.stats);
  };

  const processSelectedFile = async (file: File, sheetOverride?: string) => {
    setErrorMsg('');
    setSuccessMsg('');
    setImportSummary(null);
    setExtracted(null);
    setReviewForm(null);
    setSheetPreview(null);

    if (file.size > 15 * 1024 * 1024) {
      setStage('failed');
      setErrorMsg('File exceeds the 15 MB maximum upload limit.');
      return;
    }

    const kind = detectKind(file);
    if (!kind) {
      setStage('failed');
      setErrorMsg(
        `Unsupported file format "${file.name}". Supported formats: .pdf, .jpg, .jpeg, .png, .xlsx, .xls, .csv.`
      );
      return;
    }

    if (formatMode === 'spreadsheet' && kind !== 'spreadsheet') {
      setStage('failed');
      setErrorMsg('Spreadsheet mode expects an .xlsx, .xls, or .csv file.');
      return;
    }
    if (formatMode === 'document' && kind !== 'document') {
      setStage('failed');
      setErrorMsg('Invoice Document mode expects a .pdf, .jpg, .jpeg, or .png file.');
      return;
    }

    try {
      setStage('uploading');
      await new Promise((r) => setTimeout(r, 120));
      setStage('processing');

      if (kind === 'spreadsheet') {
        setStage('extracting');
        const preview = await api.parseSpreadsheet(file, sheetOverride);
        setSheetPreview(preview);
        setMapping(preview.suggestedMapping);
        await runValidation(preview.rawRows, preview.suggestedMapping);
        setStage('review_required');
      } else {
        setStage('extracting');
        const { extracted: doc } = await api.scanInvoice(file);
        setExtracted(doc);
        setReviewForm({
          invoiceNumber: doc.invoiceNumber || '',
          invoiceDate: doc.invoiceDate || new Date().toISOString().slice(0, 10),
          vendorName: doc.vendorName || '',
          vendorAddress: doc.vendorAddress || '',
          customerName: doc.customerName || '',
          customerAddress: doc.customerAddress || '',
          gstin: doc.gstin || '',
          paymentMethod: doc.paymentMethod || '',
          category: doc.suggestedCategory || 'General Operating',
          subtotal: doc.subtotal || 0,
          taxPercent: doc.taxPercent || 0,
          taxAmount: doc.taxAmount || 0,
          grandTotal: doc.grandTotal || 0,
          notes: '',
          items: doc.items || [],
        });
        setStage('review_required');
      }
    } catch (err) {
      setStage('failed');
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process this file.');
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setStage('file_selected');
    void processSelectedFile(file);
  };

  const handleSheetChange = async (sheetName: string) => {
    if (!selectedFile) return;
    await processSelectedFile(selectedFile, sheetName);
  };

  const handleMappingChange = async (field: keyof ColumnMapping, header: string) => {
    const next = { ...mapping, [field]: header };
    setMapping(next);
    if (sheetPreview) {
      try {
        await runValidation(sheetPreview.rawRows, next);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Validation failed');
      }
    }
  };

  const handleConfirmSpreadsheet = async () => {
    if (!sheetPreview) return;
    setErrorMsg('');
    setStage('processing');
    try {
      const res = await api.confirmSpreadsheetImport({
        fileName: sheetPreview.fileName,
        fileType: sheetPreview.fileType,
        rawRows: sheetPreview.rawRows,
        mapping,
        skipDuplicates,
      });
      setImportSummary(res.summary);
      onDataUpdated({
        analytics: res.analytics,
        transactions: res.transactions,
        invoices: res.invoices,
        upcomingPayments: res.upcomingPayments,
      });
      setStage('success');
      setSuccessMsg(
        `Imported ${res.summary.importedRows} of ${res.summary.totalRows} rows from ${sheetPreview.fileName}.`
      );
    } catch (err) {
      setStage('failed');
      setErrorMsg(err instanceof Error ? err.message : 'Import failed.');
    }
  };

  const handleConfirmInvoice = async () => {
    if (!reviewForm || !extracted || !selectedFile) return;
    if (!reviewForm.vendorName.trim()) {
      setErrorMsg('Please enter or verify the Vendor Name before saving.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(reviewForm.invoiceDate)) {
      setErrorMsg('Please enter a valid YYYY-MM-DD invoice date.');
      return;
    }
    if (Number(reviewForm.grandTotal) <= 0) {
      setErrorMsg('Grand total must be greater than $0.00.');
      return;
    }

    setErrorMsg('');
    setStage('processing');
    try {
      const ext = selectedFile.name.split('.').pop()?.toLowerCase() ?? 'pdf';
      const res = await api.confirmInvoice({
        ...reviewForm,
        fileName: selectedFile.name,
        fileType: ext,
        rawText: extracted.rawText,
        extractionMethod: extracted.extractionMethod,
      });
      onDataUpdated({
        analytics: res.analytics,
        transactions: res.transactions,
        invoices: res.invoices,
        upcomingPayments: res.upcomingPayments,
      });
      setStage('success');
      setSuccessMsg(
        `Invoice ${reviewForm.invoiceNumber || '(no #)'} from ${reviewForm.vendorName} ($${Number(reviewForm.grandTotal).toLocaleString()}) saved to expenses and dashboard metrics updated.`
      );
    } catch (err) {
      setStage('review_required');
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save invoice.');
    }
  };

  const updateItem = (idx: number, patch: Partial<InvoiceLineItem>) => {
    if (!reviewForm) return;
    const nextItems = reviewForm.items.map((item, i) => {
      if (i !== idx) return item;
      const merged = { ...item, ...patch };
      if (patch.quantity !== undefined || patch.unitPrice !== undefined) {
        merged.total = Number((merged.quantity * merged.unitPrice).toFixed(2));
      }
      return merged;
    });
    const subtotal = Number(nextItems.reduce((s, it) => s + Number(it.total || 0), 0).toFixed(2));
    const taxAmount = Number(((subtotal * (reviewForm.taxPercent || 0)) / 100).toFixed(2));
    setReviewForm({
      ...reviewForm,
      items: nextItems,
      subtotal: nextItems.length > 0 ? subtotal : reviewForm.subtotal,
      taxAmount: nextItems.length > 0 ? taxAmount : reviewForm.taxAmount,
      grandTotal:
        nextItems.length > 0
          ? Number((subtotal + taxAmount).toFixed(2))
          : reviewForm.grandTotal,
    });
  };

  const stageInfo = STAGE_META[stage];
  const isBusy = stage === 'uploading' || stage === 'processing' || stage === 'extracting';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            Smart Invoice & Spreadsheet Scanner
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Extract structured invoice data from PDFs and images, or import bulk transactions from Excel and CSV ledgers.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/80 border border-white/10">
          {(
            [
              { id: 'auto', label: 'Auto Detect' },
              { id: 'document', label: 'PDF / Image OCR' },
              { id: 'spreadsheet', label: 'Excel / CSV' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setFormatMode(mode.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                formatMode === mode.id
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      {/* Upload Dropzone Card */}
      <div className="rounded-2xl bg-[#0b1228]/80 backdrop-blur-md border border-white/10 p-6">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="h-12 w-12 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
              {formatMode === 'spreadsheet' ? (
                <FileSpreadsheet className="h-6 w-6 text-cyan-300" />
              ) : (
                <FileText className="h-6 w-6 text-cyan-300" />
              )}
            </div>
            <div>
              <h3 className="text-base font-semibold text-white">
                {selectedFile ? selectedFile.name : 'Select a financial document or spreadsheet'}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Supported formats: .pdf · .jpg · .jpeg · .png · .xlsx · .xls · .csv (max 15 MB)
              </p>
              {selectedFile && (
                <p className="text-xs font-mono text-cyan-300 mt-1.5">
                  Size: {(selectedFile.size / 1024).toFixed(1)} KB · Stage: {stageInfo.label}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
              id="smartcash-file-input"
            />
            <label
              htmlFor="smartcash-file-input"
              className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-semibold text-sm whitespace-nowrap shrink-0 transition-all shadow-lg shadow-cyan-500/20"
            >
              <Upload className="h-4 w-4" />
              {selectedFile ? 'Choose Another File' : 'Select File to Scan'}
            </label>
            {selectedFile && (
              <button
                type="button"
                onClick={resetAll}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-sm whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-4 w-4" />
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Visible Progress & Stage Indicator */}
        {stage !== 'idle' && (
          <div className="mt-5 pt-4 border-t border-white/10">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="inline-flex items-center gap-2 font-medium text-slate-200">
                {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />}
                {stage === 'success' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                {stage === 'failed' && <XCircle className="h-3.5 w-3.5 text-rose-400" />}
                {stage === 'review_required' && (
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                )}
                {stageInfo.label}
              </span>
              <span className="font-mono tabular-nums text-slate-400">{stageInfo.progress}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-900 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  stage === 'failed'
                    ? 'bg-rose-500'
                    : stage === 'success'
                      ? 'bg-emerald-400'
                      : 'bg-gradient-to-r from-cyan-400 to-violet-500'
                }`}
                style={{ width: `${stageInfo.progress}%` }}
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 rounded-xl bg-rose-500/10 border border-rose-400/30 p-4 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <XCircle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-rose-200">Processing Error</p>
                <p className="text-xs text-rose-200/80 mt-0.5">{errorMsg}</p>
              </div>
            </div>
            {selectedFile && (
              <button
                type="button"
                onClick={() => void processSelectedFile(selectedFile)}
                className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 text-xs font-medium whitespace-nowrap shrink-0"
              >
                Retry
              </button>
            )}
          </div>
        )}

        {successMsg && (
          <div className="mt-4 rounded-xl bg-emerald-500/10 border border-emerald-400/30 p-4 flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-emerald-200">Operation Complete</p>
              <p className="text-xs text-emerald-200/85 mt-0.5">{successMsg}</p>
            </div>
          </div>
        )}
      </div>

      {/* Import Summary Banner */}
      {importSummary && (
        <div className="rounded-2xl bg-[#0b1228]/80 border border-emerald-400/25 p-6">
          <h3 className="font-display text-lg font-semibold text-white mb-4">
            Import Summary
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            {[
              { label: 'Total Rows Detected', value: importSummary.totalRows, cls: 'text-white' },
              { label: 'Successfully Imported', value: importSummary.importedRows, cls: 'text-emerald-400' },
              { label: 'Skipped Rows', value: importSummary.skippedRows, cls: 'text-amber-300' },
              { label: 'Invalid Rows', value: importSummary.invalidRows, cls: 'text-rose-400' },
              { label: 'Duplicate Records', value: importSummary.duplicateRows, cls: 'text-violet-300' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl bg-slate-900/70 border border-white/10 p-3.5"
              >
                <p className="text-xs text-slate-400">{stat.label}</p>
                <p className={`text-2xl font-bold font-mono tabular-nums mt-1 ${stat.cls}`}>
                  {stat.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Spreadsheet Column Mapping & Preview Workflow */}
      {sheetPreview && stage !== 'success' && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">
                  Column Mapping & Worksheet Detection
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Detected {sheetPreview.headers.length} columns and {sheetPreview.totalRows} data rows. Adjust any field mapping below.
                </p>
              </div>

              {sheetPreview.sheetNames.length > 1 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400">Worksheet:</span>
                  <select
                    value={sheetPreview.selectedSheet}
                    onChange={(e) => void handleSheetChange(e.target.value)}
                    className="rounded-lg bg-slate-900 border border-white/15 px-3 py-1.5 text-xs text-white"
                  >
                    {sheetPreview.sheetNames.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(
                [
                  { key: 'date', label: 'Transaction Date *' },
                  { key: 'description', label: 'Description *' },
                  { key: 'amount', label: 'Amount *' },
                  { key: 'vendor', label: 'Vendor / Counterparty' },
                  { key: 'type', label: 'Type (Income / Expense)' },
                  { key: 'category', label: 'Category' },
                  { key: 'invoice_number', label: 'Invoice Number' },
                  { key: 'payment_method', label: 'Payment Method' },
                  { key: 'tax_amount', label: 'Tax Amount' },
                ] as Array<{ key: keyof ColumnMapping; label: string }>
              ).map((field) => (
                <label key={field.key} className="block">
                  <span className="block text-xs font-medium text-slate-300 mb-1.5">
                    {field.label}
                  </span>
                  <select
                    value={mapping[field.key]}
                    onChange={(e) => void handleMappingChange(field.key, e.target.value)}
                    className="w-full rounded-xl bg-slate-900/90 border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-400"
                  >
                    <option value="">-- Not Mapped --</option>
                    {sheetPreview.headers.map((h) => (
                      <option key={h} value={h}>
                        {h}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>

          {/* Transaction Preview & Validation */}
          <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="font-display text-lg font-semibold text-white">
                  Validated Transaction Preview
                </h3>
                {validationStats && (
                  <p className="text-xs text-slate-400 mt-1">
                    {validationStats.totalRows} total ·{' '}
                    <span className="text-emerald-400">{validationStats.readyToImport} valid</span> ·{' '}
                    <span className="text-amber-300">{validationStats.duplicateRows} duplicate</span> ·{' '}
                    <span className="text-rose-400">{validationStats.invalidRows} invalid</span>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipDuplicates}
                    onChange={(e) => setSkipDuplicates(e.target.checked)}
                    className="rounded border-white/20 bg-slate-900 text-cyan-400"
                  />
                  Skip duplicate records
                </label>

                <button
                  type="button"
                  disabled={
                    !validationStats ||
                    (skipDuplicates
                      ? validationStats.readyToImport === 0
                      : validationStats.readyToImport + validationStats.duplicateRows === 0)
                  }
                  onClick={() => void handleConfirmSpreadsheet()}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-semibold text-sm whitespace-nowrap shrink-0"
                >
                  Confirm & Import Valid Records
                </button>
              </div>
            </div>

            <div className="overflow-x-auto max-h-96 overflow-y-auto border border-white/10 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-900/95 sticky top-0 z-10 text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="py-2.5 px-3 font-medium">Row</th>
                    <th className="py-2.5 px-3 font-medium">Status</th>
                    <th className="py-2.5 px-3 font-medium">Date</th>
                    <th className="py-2.5 px-3 font-medium">Type</th>
                    <th className="py-2.5 px-3 font-medium">Vendor / Description</th>
                    <th className="py-2.5 px-3 font-medium">Category</th>
                    <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                    <th className="py-2.5 px-3 font-medium">Validation Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {validatedRows.slice(0, 100).map((row) => (
                    <tr key={row.rowIndex} className="hover:bg-white/5">
                      <td className="py-2.5 px-3 font-mono text-slate-400">{row.rowIndex}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {!row.valid ? (
                          <span className="text-rose-400 font-medium">Invalid</span>
                        ) : row.isDuplicate ? (
                          <span className="text-amber-300 font-medium">Duplicate</span>
                        ) : (
                          <span className="text-emerald-400 font-medium">Ready</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-200">
                        {row.data.date || '—'}
                      </td>
                      <td className="py-2.5 px-3 capitalize text-slate-300">{row.data.type}</td>
                      <td className="py-2.5 px-3 text-slate-100 max-w-xs truncate">
                        {row.data.vendor ? `${row.data.vendor} — ` : ''}
                        {row.data.description || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-300">{row.data.category}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-white">
                        ${row.data.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 text-slate-400">
                        {!row.valid
                          ? row.errors.join('; ')
                          : row.isDuplicate
                            ? row.duplicateReason
                            : 'Verified'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Editable Invoice Review Form (PDF / Image OCR) */}
      {extracted && reviewForm && stage !== 'success' && (
        <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <h3 className="font-display text-lg font-semibold text-white">
                Extracted Invoice Review Form
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Method: {extracted.extractionMethod.replace('_', ' ')} · Pages: {extracted.pageCount} · Verify all extracted fields before saving to expenses.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRawText((v) => !v)}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-300 whitespace-nowrap shrink-0"
            >
              {showRawText ? 'Hide Extracted Text' : 'View Extracted Text'}
            </button>
          </div>

          {extracted.duplicateWarning?.isDuplicate && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 p-4 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-amber-200">
                  Duplicate Invoice Detected
                </p>
                <p className="text-xs text-amber-200/85 mt-0.5">
                  {extracted.duplicateWarning.reason} Verify before confirming to prevent double-counting expenses.
                </p>
              </div>
            </div>
          )}

          {extracted.warnings.length > 0 && (
            <div className="rounded-xl bg-cyan-500/10 border border-cyan-400/25 p-3.5 text-xs text-cyan-200 space-y-1">
              {extracted.warnings.map((w, idx) => (
                <p key={idx}>• {w}</p>
              ))}
            </div>
          )}

          {showRawText && (
            <pre className="rounded-xl bg-slate-950 border border-white/10 p-4 text-xs font-mono text-slate-300 max-h-48 overflow-auto whitespace-pre-wrap">
              {extracted.rawText || 'No raw text snippet returned.'}
            </pre>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <label className="block">
              <span className="block text-xs text-slate-400 mb-1">Invoice Number</span>
              <input
                type="text"
                value={reviewForm.invoiceNumber}
                onChange={(e) =>
                  setReviewForm({ ...reviewForm, invoiceNumber: e.target.value })
                }
                placeholder="e.g. INV-2026-042"
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-slate-400 mb-1">Invoice Date *</span>
              <input
                type="date"
                value={reviewForm.invoiceDate}
                onChange={(e) =>
                  setReviewForm({ ...reviewForm, invoiceDate: e.target.value })
                }
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-slate-400 mb-1">Vendor Name *</span>
              <input
                type="text"
                value={reviewForm.vendorName}
                onChange={(e) =>
                  setReviewForm({ ...reviewForm, vendorName: e.target.value })
                }
                placeholder="Vendor or Supplier"
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-slate-400 mb-1">Expense Category</span>
              <select
                value={reviewForm.category}
                onChange={(e) =>
                  setReviewForm({ ...reviewForm, category: e.target.value })
                }
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-xs text-slate-400 mb-1">Vendor Address</span>
              <input
                type="text"
                value={reviewForm.vendorAddress}
                onChange={(e) =>
                  setReviewForm({ ...reviewForm, vendorAddress: e.target.value })
                }
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-slate-400 mb-1">Customer Name</span>
              <input
                type="text"
                value={reviewForm.customerName}
                onChange={(e) =>
                  setReviewForm({ ...reviewForm, customerName: e.target.value })
                }
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-slate-400 mb-1">GSTIN / Tax ID</span>
              <input
                type="text"
                value={reviewForm.gstin}
                onChange={(e) =>
                  setReviewForm({ ...reviewForm, gstin: e.target.value })
                }
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-slate-400 mb-1">Payment Method</span>
              <input
                type="text"
                value={reviewForm.paymentMethod}
                onChange={(e) =>
                  setReviewForm({ ...reviewForm, paymentMethod: e.target.value })
                }
                placeholder="Card, ACH, Wire, Cash"
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white"
              />
            </label>
          </div>

          {/* Line Items Table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-semibold text-white">Extracted Line Items</h4>
              <button
                type="button"
                onClick={() =>
                  setReviewForm({
                    ...reviewForm,
                    items: [
                      ...reviewForm.items,
                      {
                        name: '',
                        description: '',
                        quantity: 1,
                        unitPrice: 0,
                        taxPercent: reviewForm.taxPercent,
                        total: 0,
                      },
                    ],
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-cyan-300"
              >
                <Plus className="h-3.5 w-3.5" /> Add Item
              </button>
            </div>
            <div className="overflow-x-auto border border-white/10 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900/90 text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="py-2 px-3">Product / Item</th>
                    <th className="py-2 px-3">Description</th>
                    <th className="py-2 px-3 w-20">Qty</th>
                    <th className="py-2 px-3 w-28">Unit Price</th>
                    <th className="py-2 px-3 w-28">Line Total</th>
                    <th className="py-2 px-3 w-12" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {reviewForm.items.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-4 text-center text-slate-400">
                        No individual line items extracted — you can add items or confirm using the invoice totals below.
                      </td>
                    </tr>
                  ) : (
                    reviewForm.items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="p-2">
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) => updateItem(idx, { name: e.target.value })}
                            className="w-full rounded-lg bg-slate-900 border border-white/10 px-2 py-1 text-white"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) => updateItem(idx, { description: e.target.value })}
                            className="w-full rounded-lg bg-slate-900 border border-white/10 px-2 py-1 text-white"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            value={item.quantity}
                            onChange={(e) =>
                              updateItem(idx, { quantity: Number(e.target.value) })
                            }
                            className="w-full rounded-lg bg-slate-900 border border-white/10 px-2 py-1 text-white font-mono"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="0.01"
                            value={item.unitPrice}
                            onChange={(e) =>
                              updateItem(idx, { unitPrice: Number(e.target.value) })
                            }
                            className="w-full rounded-lg bg-slate-900 border border-white/10 px-2 py-1 text-white font-mono"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="0.01"
                            value={item.total}
                            onChange={(e) =>
                              updateItem(idx, { total: Number(e.target.value) })
                            }
                            className="w-full rounded-lg bg-slate-900 border border-white/10 px-2 py-1 text-white font-mono"
                          />
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              setReviewForm({
                                ...reviewForm,
                                items: reviewForm.items.filter((_, i) => i !== idx),
                              })
                            }
                            className="text-slate-400 hover:text-rose-400"
                            aria-label="Remove item"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Totals & Confirm */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2">
            <label className="block">
              <span className="block text-xs text-slate-400 mb-1">Subtotal ($)</span>
              <input
                type="number"
                step="0.01"
                value={reviewForm.subtotal}
                onChange={(e) =>
                  setReviewForm({ ...reviewForm, subtotal: Number(e.target.value) })
                }
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white font-mono"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-slate-400 mb-1">Tax (%)</span>
              <input
                type="number"
                step="0.01"
                value={reviewForm.taxPercent}
                onChange={(e) =>
                  setReviewForm({ ...reviewForm, taxPercent: Number(e.target.value) })
                }
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white font-mono"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-slate-400 mb-1">Tax Amount ($)</span>
              <input
                type="number"
                step="0.01"
                value={reviewForm.taxAmount}
                onChange={(e) =>
                  setReviewForm({ ...reviewForm, taxAmount: Number(e.target.value) })
                }
                className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white font-mono"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-cyan-300 font-semibold mb-1">
                Grand Total ($) *
              </span>
              <input
                type="number"
                step="0.01"
                value={reviewForm.grandTotal}
                onChange={(e) =>
                  setReviewForm({ ...reviewForm, grandTotal: Number(e.target.value) })
                }
                className="w-full rounded-xl bg-slate-900 border border-cyan-400/50 px-3 py-2 text-sm text-white font-mono font-bold"
              />
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={resetAll}
              className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-sm text-slate-300"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmInvoice()}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-semibold text-sm shadow-lg shadow-cyan-500/20"
            >
              Confirm & Save as Expense
            </button>
          </div>
        </div>
      )}

      {/* Saved Scanned Invoices History */}
      <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-6">
        <h3 className="font-display text-lg font-semibold text-white mb-4">
          Verified & Stored Invoices ({invoices.length})
        </h3>
        {invoices.length === 0 ? (
          <p className="text-sm text-slate-400">
            No scanned invoices have been confirmed yet. Upload a PDF or image invoice above to extract and verify it.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-white/10">
                <tr>
                  <th className="py-2.5 px-3">Invoice #</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Vendor</th>
                  <th className="py-2.5 px-3">File</th>
                  <th className="py-2.5 px-3">Extraction</th>
                  <th className="py-2.5 px-3 text-right">Tax</th>
                  <th className="py-2.5 px-3 text-right">Grand Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-white/5">
                    <td className="py-2.5 px-3 font-mono text-cyan-300">
                      {inv.invoice_number || '—'}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300">
                      {inv.invoice_date}
                    </td>
                    <td className="py-2.5 px-3 text-white font-medium">{inv.vendor_name}</td>
                    <td className="py-2.5 px-3 text-slate-400">{inv.file_name}</td>
                    <td className="py-2.5 px-3 text-slate-400">{inv.extraction_method}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                      ${inv.tax_amount.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-white">
                      ${inv.grand_total.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
