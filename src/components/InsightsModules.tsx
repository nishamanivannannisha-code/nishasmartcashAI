import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Plus,
  ShieldAlert,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { api, type DashboardBundle } from '../lib/api';
import { RevenueExpenseTrendChart } from './Charts';
import { AnimatedCounter } from './AnimatedCounter';
import type {
  DashboardAnalytics,
  Transaction,
  UpcomingPayment,
} from '../types/finance';

/* -------------------------------------------------------------------------- */
/* Module 5: AI Profit Prediction                                             */
/* -------------------------------------------------------------------------- */
export function PredictionsView({ analytics }: { analytics: DashboardAnalytics }) {
  const { predictions, monthlyTrends } = analytics;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            AI Profit Prediction
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Forward-looking revenue, expense, and net profit estimates derived from your recorded monthly ledger.
          </p>
        </div>
        <span className="text-xs text-cyan-300 bg-cyan-500/10 border border-cyan-400/25 rounded-xl px-3 py-1.5">
          Label: Statistical Forecast (Not Actuals)
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {predictions.forecast.map((m, idx) => (
          <div
            key={m.month}
            className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-cyan-300">
                {idx === 0 ? 'Next Month Forecast' : `Month +${idx + 1} Forecast`}
              </span>
              <span className="text-xs font-mono text-slate-400">{m.label}</span>
            </div>
            <div>
              <p className="text-xs text-slate-400">Predicted Net Profit</p>
              <p className="text-2xl font-bold text-white mt-0.5">
                <AnimatedCounter value={m.predictedProfit} prefix="$" decimals={0} />
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-white/10 text-xs">
              <div>
                <span className="text-slate-400 block">Est. Revenue</span>
                <span className="font-mono tabular-nums text-emerald-300 font-semibold">
                  ${m.predictedIncome.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Est. Expenses</span>
                <span className="font-mono tabular-nums text-violet-300 font-semibold">
                  ${m.predictedExpense.toLocaleString()}
                </span>
              </div>
            </div>
            <p className="text-[11px] font-mono tabular-nums text-slate-400">
              Confidence band: ${m.confidenceLow.toLocaleString()} to $
              {m.confidenceHigh.toLocaleString()}
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-base font-semibold text-white">
            Historical Actuals vs 3-Month Predicted Trajectory
          </h3>
          <TrendingUp className="h-4 w-4 text-cyan-400" />
        </div>
        <RevenueExpenseTrendChart
          data={monthlyTrends}
          forecast={predictions.forecast}
          showForecast
        />
        <p className="text-xs text-slate-400 mt-4">{predictions.methodology}</p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Module 6: Unusual Expense Detection                                        */
/* -------------------------------------------------------------------------- */
export function AnomaliesView({ analytics }: { analytics: DashboardAnalytics }) {
  const alerts = analytics.unusualAlerts;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-white">
          Unusual Expense Detection
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Automated statistical spike comparison and duplicate transaction auditing across your expense ledger.
        </p>
      </div>

      {alerts.length === 0 ? (
        <div className="rounded-2xl bg-[#0b1228]/80 border border-emerald-400/20 p-8 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-400 mx-auto mb-3" />
          <h3 className="font-display text-lg font-semibold text-white">
            No Anomalies Detected
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            All recorded expenses fall within historical category baselines with zero duplicate charges.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {alerts.map((alert) => (
            <div
              key={alert.id}
              className="rounded-2xl bg-[#0b1228]/85 border border-white/10 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-4">
                <div
                  className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                    alert.severity === 'high'
                      ? 'bg-rose-500/15 border border-rose-400/30 text-rose-300'
                      : 'bg-amber-500/15 border border-amber-400/30 text-amber-300'
                  }`}
                >
                  {alert.kind === 'duplicate' ? (
                    <ShieldAlert className="h-5 w-5" />
                  ) : (
                    <AlertTriangle className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 mb-1">
                    <span
                      className={
                        alert.severity === 'high' ? 'text-rose-300 font-semibold' : 'text-amber-300 font-semibold'
                      }
                    >
                      {alert.severity.toUpperCase()} PRIORITY
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{alert.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{alert.date}</span>
                  </div>
                  <h3 className="text-base font-semibold text-white">{alert.title}</h3>
                  <p className="text-xs text-slate-300 mt-1">{alert.description}</p>
                </div>
              </div>

              <div className="text-left md:text-right shrink-0">
                <p className="text-lg font-bold font-mono tabular-nums text-white">
                  ${alert.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-400">
                  Baseline: ${alert.baselineAmount.toLocaleString()}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Module 7: Smart Cash Flow Management                                       */
/* -------------------------------------------------------------------------- */
export function CashFlowView({
  analytics,
  upcomingPayments,
  onDataUpdated,
}: {
  analytics: DashboardAnalytics;
  upcomingPayments: UpcomingPayment[];
  onDataUpdated: (bundle: DashboardBundle) => void;
}) {
  const { cashFlow } = analytics;
  const [title, setTitle] = useState('');
  const [type, setType] = useState<'inflow' | 'outflow'>('outflow');
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Operations');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!title.trim() || Number(amount) <= 0) {
      setErrorMsg('Enter a title and positive amount.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.createUpcomingPayment({
        title: title.trim(),
        type,
        due_date: dueDate,
        amount: Number(amount),
        category,
      });
      onDataUpdated({
        analytics: res.analytics,
        transactions: res.transactions,
        invoices: res.invoices,
        upcomingPayments: res.upcomingPayments,
      });
      setTitle('');
      setAmount('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add scheduled payment.');
    } finally {
      setBusy(false);
    }
  };

  const handleStatus = async (id: number, status: 'scheduled' | 'paid' | 'overdue') => {
    try {
      const res = await api.updateUpcomingPaymentStatus(id, status);
      onDataUpdated({
        analytics: res.analytics,
        transactions: res.transactions,
        invoices: res.invoices,
        upcomingPayments: res.upcomingPayments,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await api.deleteUpcomingPayment(id);
      onDataUpdated({
        analytics: res.analytics,
        transactions: res.transactions,
        invoices: res.invoices,
        upcomingPayments: res.upcomingPayments,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete item.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-white">
          Smart Cash Flow Management
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Monitor cumulative inflows, outflows, available cash reserves, scheduled commitments, and shortage alerts.
        </p>
      </div>

      {cashFlow.shortageAlert.hasShortage ? (
        <div className="rounded-2xl bg-rose-500/10 border border-rose-400/30 p-4 flex items-center gap-3">
          <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0" />
          <div className="text-xs text-rose-100">
            <strong>Cash Shortage Warning:</strong> {cashFlow.shortageAlert.message}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/25 p-4 flex items-center gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
          <div className="text-xs text-emerald-100">
            <strong>Healthy Cash Runway:</strong> {cashFlow.shortageAlert.message}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Inflows', value: cashFlow.inflowTotal, cls: 'text-emerald-400' },
          { label: 'Total Outflows', value: cashFlow.outflowTotal, cls: 'text-violet-300' },
          { label: 'Available Cash Balance', value: cashFlow.availableBalance, cls: 'text-cyan-300' },
          { label: '30-Day Projected Balance', value: cashFlow.projectedBalance30d, cls: 'text-white' },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-5"
          >
            <p className="text-xs text-slate-400">{card.label}</p>
            <p className={`text-2xl font-bold mt-1.5 ${card.cls}`}>
              <AnimatedCounter value={card.value} prefix="$" decimals={0} />
            </p>
          </div>
        ))}
      </div>

      {/* Add Upcoming Scheduled Payment */}
      <form
        onSubmit={(e) => void handleAdd(e)}
        className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-5 space-y-4"
      >
        <h3 className="font-display text-base font-semibold text-white">
          Schedule Upcoming Inflow or Payment
        </h3>
        {errorMsg && <p className="text-xs text-rose-300">{errorMsg}</p>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Payment or Receivable title"
            className="rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white lg:col-span-2"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value as 'inflow' | 'outflow')}
            className="rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white"
          >
            <option value="outflow">Scheduled Outflow</option>
            <option value="inflow">Expected Inflow</option>
          </select>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white"
          />
          <div className="flex gap-2">
            <input
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount ($)"
              className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white font-mono"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm shrink-0"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </form>

      {/* Upcoming Payments Table */}
      <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-5">
        <h3 className="font-display text-base font-semibold text-white mb-4">
          Upcoming Receivables & Payables
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-white/10">
              <tr>
                <th className="py-2.5 px-3">Due Date</th>
                <th className="py-2.5 px-3">Title</th>
                <th className="py-2.5 px-3">Flow</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {upcomingPayments.map((p) => (
                <tr key={p.id} className="hover:bg-white/5">
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300">
                    {p.due_date}
                  </td>
                  <td className="py-2.5 px-3 text-white font-medium">{p.title}</td>
                  <td className="py-2.5 px-3">
                    {p.type === 'inflow' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <ArrowUpRight className="h-3.5 w-3.5" /> Inflow
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-violet-300">
                        <ArrowDownRight className="h-3.5 w-3.5" /> Outflow
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3">
                    <select
                      value={p.status}
                      onChange={(e) =>
                        void handleStatus(
                          p.id,
                          e.target.value as 'scheduled' | 'paid' | 'overdue'
                        )
                      }
                      className="rounded-lg bg-slate-900 border border-white/15 px-2 py-1 text-xs text-slate-200"
                    >
                      <option value="scheduled">Scheduled</option>
                      <option value="paid">Paid / Settled</option>
                      <option value="overdue">Overdue</option>
                    </select>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-white font-semibold">
                    ${p.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleDelete(p.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-500/15 text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Module 9: AI Business Recommendations                                      */
/* -------------------------------------------------------------------------- */
export function RecommendationsView({ analytics }: { analytics: DashboardAnalytics }) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-white">
          AI Business Recommendations
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Actionable expense optimization, margin expansion, and cash protection strategies generated from your real ledger.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {analytics.recommendations.map((rec) => (
          <div
            key={rec.id}
            className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span
                className={
                  rec.priority === 'high'
                    ? 'text-rose-300 font-semibold'
                    : rec.priority === 'medium'
                      ? 'text-cyan-300 font-semibold'
                      : 'text-emerald-300 font-semibold'
                }
              >
                {rec.priority.toUpperCase()} IMPACT
              </span>
              <span className="font-mono text-slate-300">{rec.impactEstimate}</span>
            </div>
            <div>
              <h3 className="font-display text-lg font-semibold text-white">{rec.title}</h3>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{rec.summary}</p>
            </div>
            <ul className="space-y-1.5 pt-2 border-t border-white/10 text-xs text-slate-300">
              {rec.actionSteps.map((step, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-cyan-400 mt-0.5">•</span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Module 11: Automated Financial Reports (Daily, Weekly, Monthly, P&L)       */
/* -------------------------------------------------------------------------- */
export function ReportsView({
  analytics,
  transactions,
}: {
  analytics: DashboardAnalytics;
  transactions: Transaction[];
}) {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'pnl'>('monthly');

  const getFilteredRows = (): Transaction[] => {
    const now = Date.now();
    if (period === 'daily') {
      const today = new Date().toISOString().slice(0, 10);
      const exactToday = transactions.filter((t) => t.date === today);
      return exactToday.length > 0 ? exactToday : transactions.slice(0, 10);
    }
    if (period === 'weekly') {
      const cutoff = new Date(now - 7 * 86400000).toISOString().slice(0, 10);
      const weekRows = transactions.filter((t) => t.date >= cutoff);
      return weekRows.length > 0 ? weekRows : transactions.slice(0, 15);
    }
    if (period === 'monthly') {
      const ym = new Date().toISOString().slice(0, 7);
      const monthRows = transactions.filter((t) => t.date.startsWith(ym));
      return monthRows.length > 0 ? monthRows : transactions;
    }
    return transactions;
  };

  const reportRows = getFilteredRows();
  const reportIncome = reportRows
    .filter((r) => r.type === 'income')
    .reduce((s, r) => s + r.amount, 0);
  const reportExpense = reportRows
    .filter((r) => r.type === 'expense')
    .reduce((s, r) => s + r.amount, 0);
  const reportProfit = reportIncome - reportExpense;

  const reportTitleMap = {
    daily: 'Daily Financial Activity Report',
    weekly: 'Weekly Financial Summary Report',
    monthly: 'Monthly Financial Statement',
    pnl: 'Profit & Loss (P&L) Statement',
  };

  const exportCsv = () => {
    const headers = ['Date', 'Type', 'Vendor', 'Description', 'Category', 'Invoice #', 'Amount'];
    const lines = [
      headers.join(','),
      ...reportRows.map((r) =>
        [
          r.date,
          r.type,
          `"${(r.vendor || '').replace(/"/g, '""')}"`,
          `"${r.description.replace(/"/g, '""')}"`,
          `"${r.category.replace(/"/g, '""')}"`,
          `"${(r.invoice_number || '').replace(/"/g, '""')}"`,
          r.amount.toFixed(2),
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smartcash-${period}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();
    const txSheet = XLSX.utils.json_to_sheet(
      reportRows.map((r) => ({
        Date: r.date,
        Type: r.type,
        Vendor: r.vendor,
        Description: r.description,
        Category: r.category,
        InvoiceNumber: r.invoice_number,
        Tax: r.tax_amount,
        Amount: r.amount,
      }))
    );
    const pnlSheet = XLSX.utils.json_to_sheet([
      { Metric: 'Report Scope', Value: reportTitleMap[period] },
      { Metric: 'Total Income', Value: reportIncome },
      { Metric: 'Total Expenses', Value: reportExpense },
      { Metric: 'Net Profit', Value: reportProfit },
      {
        Metric: 'Profit Margin (%)',
        Value: reportIncome > 0 ? Number(((reportProfit / reportIncome) * 100).toFixed(1)) : 0,
      },
    ]);
    XLSX.utils.book_append_sheet(wb, pnlSheet, 'Summary');
    XLSX.utils.book_append_sheet(wb, txSheet, 'Transactions');
    XLSX.writeFile(wb, `smartcash-${period}-report.xlsx`);
  };

  const exportPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(`SmartCash AI — ${reportTitleMap[period]}`, 14, 18);
    doc.setFontSize(10);
    doc.text(
      `Generated: ${new Date().toISOString().slice(0, 10)} | Income: $${reportIncome.toLocaleString()} | Expenses: $${reportExpense.toLocaleString()} | Net Profit: $${reportProfit.toLocaleString()}`,
      14,
      26
    );

    autoTable(doc, {
      startY: 32,
      head: [['Date', 'Type', 'Vendor', 'Category', 'Description', 'Amount']],
      body: reportRows.map((r) => [
        r.date,
        r.type.toUpperCase(),
        r.vendor || '-',
        r.category,
        r.description,
        `$${r.amount.toFixed(2)}`,
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [14, 116, 144] },
    });

    doc.save(`smartcash-${period}-report.pdf`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">
            Automated Financial Reports
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Generate Daily, Weekly, Monthly, and Profit & Loss statements with instant PDF, Excel, and CSV export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5" /> Export PDF
          </button>
          <button
            type="button"
            onClick={exportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-medium text-xs whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" /> Export Excel
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-medium text-xs whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-cyan-300" /> Export CSV
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-900/80 border border-white/10 w-fit">
        {(
          [
            { id: 'daily', label: 'Daily' },
            { id: 'weekly', label: 'Weekly' },
            { id: 'monthly', label: 'Monthly' },
            { id: 'pnl', label: 'Profit & Loss (P&L)' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setPeriod(tab.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              period === tab.id
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/30'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-5">
          <p className="text-xs text-slate-400">{reportTitleMap[period]} · Income</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
            ${reportIncome.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-5">
          <p className="text-xs text-slate-400">{reportTitleMap[period]} · Expenses</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-violet-300 mt-1">
            ${reportExpense.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-5">
          <p className="text-xs text-slate-400">{reportTitleMap[period]} · Net Profit</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-cyan-300 mt-1">
            ${reportProfit.toLocaleString('en-US', { minimumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      {/* Category P&L Breakdown */}
      <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-6">
        <h3 className="font-display text-base font-semibold text-white mb-4">
          {reportTitleMap[period]} — Ledger Entries ({reportRows.length})
        </h3>
        <div className="overflow-x-auto max-h-96 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-white/10 sticky top-0 bg-[#0b1228]">
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3">Vendor</th>
                <th className="py-2.5 px-3">Description</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {reportRows.map((r) => (
                <tr key={r.id} className="hover:bg-white/5">
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300">{r.date}</td>
                  <td className="py-2.5 px-3 capitalize text-slate-300">{r.type}</td>
                  <td className="py-2.5 px-3 text-slate-300">{r.category}</td>
                  <td className="py-2.5 px-3 text-slate-300">{r.vendor || '—'}</td>
                  <td className="py-2.5 px-3 text-white">{r.description}</td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                      r.type === 'income' ? 'text-emerald-400' : 'text-slate-100'
                    }`}
                  >
                    ${r.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-slate-400 mt-4">
          Cumulative Ledger Profit Margin: {analytics.summary.profitMargin}% across{' '}
          {analytics.monthlyTrends.length} active reporting month(s).
        </p>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Module 12: Business Health Score                                           */
/* -------------------------------------------------------------------------- */
export function HealthScoreView({ analytics }: { analytics: DashboardAnalytics }) {
  const { healthScore } = analytics;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-white">
          Business Health Score
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          Transparent, weighted multi-factor financial health index calculated directly from your live ledger.
        </p>
      </div>

      <div className="rounded-2xl bg-gradient-to-br from-[#0d1736] to-[#131033] border border-cyan-400/20 p-6 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-6">
          <div className="h-28 w-28 rounded-full border-4 border-cyan-400/60 bg-cyan-500/10 flex flex-col items-center justify-center shrink-0">
            <span className="font-display text-4xl font-bold text-white tabular-nums">
              <AnimatedCounter value={healthScore.overallScore} />
            </span>
            <span className="text-xs text-cyan-300 font-mono">/ 100</span>
          </div>
          <div>
            <p className="text-xs text-cyan-300 font-medium">Composite Financial Rating</p>
            <h3 className="font-display text-3xl font-bold text-white mt-1">
              Grade {healthScore.grade}
            </h3>
            <p className="text-xs text-slate-300 mt-1 max-w-md">
              Weighted sum of Profitability (30%), Cash Flow Stability (25%), Expense Control (25%), and Revenue Consistency (20%).
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {healthScore.formulaNotes.map((item) => (
          <div
            key={item.metric}
            className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-display text-base font-semibold text-white">
                  {item.metric}
                </h4>
                <span className="text-xs text-slate-400">Weight: {item.weight}</span>
              </div>
              <span className="text-xl font-bold font-mono tabular-nums text-cyan-300">
                {item.score}/100
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-500"
                style={{ width: `${item.score}%` }}
              />
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{item.explanation}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
