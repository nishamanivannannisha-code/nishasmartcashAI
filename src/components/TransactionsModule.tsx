import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Edit3,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api, type DashboardBundle } from '../lib/api';
import { CategoryDonutChart } from './Charts';
import type {
  CategoryBreakdown,
  Transaction,
  TransactionType,
} from '../types/finance';

const EXPENSE_CATEGORIES = [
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

const INCOME_CATEGORIES = [
  'Client Retainers',
  'Product Subscriptions',
  'Consulting & Services',
  'Product Sales',
  'Other Income',
];

interface TransactionsModuleProps {
  mode: 'income' | 'expenses' | 'categorization';
  transactions: Transaction[];
  expenseByCategory: CategoryBreakdown[];
  incomeByCategory: CategoryBreakdown[];
  onDataUpdated: (bundle: DashboardBundle) => void;
}

export function TransactionsModule({
  mode,
  transactions,
  expenseByCategory,
  incomeByCategory,
  onDataUpdated,
}: TransactionsModuleProps) {
  const defaultType: TransactionType = mode === 'income' ? 'income' : 'expense';
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');

  const [showModal, setShowModal] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [saving, setSaving] = useState(false);
  const [categorizing, setCategorizing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [busyDeleteId, setBusyDeleteId] = useState<number | null>(null);

  const [form, setForm] = useState({
    type: defaultType,
    date: new Date().toISOString().slice(0, 10),
    description: '',
    vendor: '',
    category: 'Auto',
    amount: '',
    invoice_number: '',
    payment_method: 'Corporate Card',
    tax_amount: '0',
    is_recurring: false,
    notes: '',
  });

  const relevantTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (mode === 'income' && t.type !== 'income') return false;
      if ((mode === 'expenses' || mode === 'categorization') && t.type !== 'expense') {
        return false;
      }
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (sourceFilter !== 'all' && t.source !== sourceFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${t.description} ${t.vendor} ${t.category} ${t.invoice_number}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, mode, categoryFilter, sourceFilter, searchQuery]);

  const totalFiltered = useMemo(
    () => relevantTransactions.reduce((s, t) => s + t.amount, 0),
    [relevantTransactions]
  );

  const availableCategories =
    mode === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const openAddModal = () => {
    setEditingTx(null);
    setErrorMsg('');
    setForm({
      type: defaultType,
      date: new Date().toISOString().slice(0, 10),
      description: '',
      vendor: '',
      category: 'Auto',
      amount: '',
      invoice_number: '',
      payment_method: defaultType === 'income' ? 'ACH Transfer' : 'Corporate Card',
      tax_amount: '0',
      is_recurring: false,
      notes: '',
    });
    setShowModal(true);
  };

  const openEditModal = (tx: Transaction) => {
    setEditingTx(tx);
    setErrorMsg('');
    setForm({
      type: tx.type,
      date: tx.date,
      description: tx.description,
      vendor: tx.vendor,
      category: tx.category,
      amount: String(tx.amount),
      invoice_number: tx.invoice_number,
      payment_method: tx.payment_method,
      tax_amount: String(tx.tax_amount),
      is_recurring: tx.is_recurring,
      notes: tx.notes,
    });
    setShowModal(true);
  };

  const handleAutoCategorize = async () => {
    if (!form.description.trim() && !form.vendor.trim()) return;
    setCategorizing(true);
    try {
      const res = await api.categorizeTransaction(
        form.description,
        form.vendor,
        form.type
      );
      setForm((prev) => ({ ...prev, category: res.category }));
    } catch {
      // Keep current selection if categorization fails
    } finally {
      setCategorizing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const amt = Number(form.amount);
    if (!form.description.trim()) {
      setErrorMsg('Description is required.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setErrorMsg('Amount must be greater than 0.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        type: form.type,
        date: form.date,
        description: form.description.trim(),
        vendor: form.vendor.trim(),
        category: form.category,
        amount: amt,
        invoice_number: form.invoice_number.trim(),
        payment_method: form.payment_method.trim(),
        tax_amount: Number(form.tax_amount || 0),
        is_recurring: form.is_recurring,
        notes: form.notes.trim(),
      };
      const res = editingTx
        ? await api.updateTransaction(editingTx.id, payload)
        : await api.createTransaction(payload);

      onDataUpdated({
        analytics: res.analytics,
        transactions: res.transactions,
        invoices: res.invoices,
        upcomingPayments: res.upcomingPayments,
      });
      setShowModal(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save transaction.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setBusyDeleteId(id);
    setErrorMsg('');
    try {
      const res = await api.deleteTransaction(id);
      onDataUpdated({
        analytics: res.analytics,
        transactions: res.transactions,
        invoices: res.invoices,
        upcomingPayments: res.upcomingPayments,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete transaction.');
    } finally {
      setBusyDeleteId(null);
    }
  };

  const handleInlineCategoryChange = async (tx: Transaction, nextCategory: string) => {
    try {
      const res = await api.updateTransaction(tx.id, { category: nextCategory });
      onDataUpdated({
        analytics: res.analytics,
        transactions: res.transactions,
        invoices: res.invoices,
        upcomingPayments: res.upcomingPayments,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update category.');
    }
  };

  const title =
    mode === 'income'
      ? 'Income Management'
      : mode === 'categorization'
        ? 'AI Expense Categorization & Analytics'
        : 'Expense Management';

  const subtitle =
    mode === 'income'
      ? 'Track retainers, subscriptions, consulting milestones, and revenue inflows.'
      : mode === 'categorization'
        ? 'Inspect automated category allocations, override classifications, and review spend share.'
        : 'Log, edit, categorize, and audit every operational expense.';

  const activeBreakdown = mode === 'income' ? incomeByCategory : expenseByCategory;
  const activeTotal = activeBreakdown.reduce((s, c) => s + c.amount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">{title}</h2>
          <p className="text-sm text-slate-400 mt-1">{subtitle}</p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-semibold text-sm whitespace-nowrap shrink-0 shadow-lg shadow-cyan-500/20"
        >
          <Plus className="h-4 w-4" />
          {mode === 'income' ? 'Add Income' : 'Add Expense'}
        </button>
      </div>

      {/* Category Analytics Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-[#0b1228]/80 border border-white/10 p-5">
          <h3 className="font-display text-base font-semibold text-white mb-4">
            {mode === 'income' ? 'Revenue Mix by Category' : 'Expense Distribution by Category'}
          </h3>
          <CategoryDonutChart
            categories={activeBreakdown}
            totalLabel={mode === 'income' ? 'Total Income' : 'Total Expenses'}
            totalAmount={activeTotal}
          />
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-[#0b1228]/80 border border-white/10 p-5 flex flex-col justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-white mb-3">
              Filtered Ledger Summary
            </h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between py-2 border-b border-white/10 text-sm">
                <span className="text-slate-400">Matching Records</span>
                <span className="font-mono tabular-nums font-semibold text-white">
                  {relevantTransactions.length}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-white/10 text-sm">
                <span className="text-slate-400">Filtered Total</span>
                <span className="font-mono tabular-nums font-bold text-cyan-300">
                  ${totalFiltered.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 text-sm">
                <span className="text-slate-400">Leading Category</span>
                <span className="text-slate-100 font-medium">
                  {activeBreakdown[0]?.category ?? 'None'}
                </span>
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-400 mt-4">
            Every creation, edit, or deletion updates Net Profit, Cash Flow, Health Score, and AI Assistant context immediately.
          </p>
        </div>
      </div>

      {errorMsg && !showModal && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 p-3.5 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Filters & Data Table */}
      <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search description, vendor, category, invoice #..."
              className="w-full rounded-xl bg-slate-900/90 border border-white/15 pl-9 pr-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl bg-slate-900/90 border border-white/15 px-3 py-2 text-sm text-white"
          >
            <option value="all">All Categories</option>
            {availableCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-xl bg-slate-900/90 border border-white/15 px-3 py-2 text-sm text-white"
          >
            <option value="all">All Sources</option>
            <option value="manual">Manual Entry</option>
            <option value="excel_import">Excel Import</option>
            <option value="csv_import">CSV Import</option>
            <option value="invoice_scan">Invoice Scan</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="text-slate-400 border-b border-white/10">
              <tr>
                <th className="py-3 px-3 font-medium">Date</th>
                <th className="py-3 px-3 font-medium">Description</th>
                <th className="py-3 px-3 font-medium">Vendor</th>
                <th className="py-3 px-3 font-medium">Category</th>
                <th className="py-3 px-3 font-medium">Invoice / Source</th>
                <th className="py-3 px-3 font-medium text-right">Amount</th>
                <th className="py-3 px-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {relevantTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-400">
                    No matching transactions found. Click "{mode === 'income' ? 'Add Income' : 'Add Expense'}" or import records via Smart Invoice Scanner.
                  </td>
                </tr>
              ) : (
                relevantTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-white/5 transition-colors">
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                      {tx.date}
                    </td>
                    <td className="py-3 px-3 text-white font-medium max-w-xs truncate">
                      {tx.description}
                    </td>
                    <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
                      {tx.vendor || '—'}
                    </td>
                    <td className="py-3 px-3">
                      {mode === 'categorization' ? (
                        <select
                          value={tx.category}
                          onChange={(e) => void handleInlineCategoryChange(tx, e.target.value)}
                          className="rounded-lg bg-slate-900 border border-white/15 px-2 py-1 text-xs text-cyan-200"
                        >
                          {EXPENSE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-slate-300">{tx.category}</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-400 whitespace-nowrap">
                      {tx.invoice_number ? (
                        <span className="font-mono text-cyan-300">{tx.invoice_number}</span>
                      ) : (
                        tx.source.replace('_', ' ')
                      )}
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        tx.type === 'income' ? 'text-emerald-400' : 'text-slate-100'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}$
                      {tx.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(tx)}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-cyan-300"
                          title="Edit transaction"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busyDeleteId === tx.id}
                          onClick={() => void handleDelete(tx.id)}
                          className="p-1.5 rounded-lg hover:bg-rose-500/15 text-slate-400 hover:text-rose-400 disabled:opacity-40"
                          title="Delete transaction"
                        >
                          {busyDeleteId === tx.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-[#0d1633] border border-white/15 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-lg font-bold text-white">
                {editingTx
                  ? `Edit ${editingTx.type === 'income' ? 'Income' : 'Expense'}`
                  : `Add ${form.type === 'income' ? 'Income' : 'Expense'}`}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="mb-4 rounded-xl bg-rose-500/15 border border-rose-400/30 p-3 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="block text-xs text-slate-400 mb-1">Type</span>
                  <select
                    value={form.type}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        type: e.target.value as TransactionType,
                        category: 'Auto',
                      })
                    }
                    className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white"
                  >
                    <option value="income">Income</option>
                    <option value="expense">Expense</option>
                  </select>
                </label>

                <label className="block">
                  <span className="block text-xs text-slate-400 mb-1">Date *</span>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white"
                  />
                </label>
              </div>

              <label className="block">
                <span className="block text-xs text-slate-400 mb-1">Description *</span>
                <input
                  type="text"
                  required
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="e.g. Cloud GPU Hosting or Enterprise Retainer"
                  className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="block text-xs text-slate-400 mb-1">Vendor / Client</span>
                  <input
                    type="text"
                    value={form.vendor}
                    onChange={(e) => setForm({ ...form, vendor: e.target.value })}
                    placeholder="e.g. Amazon Web Services"
                    className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white"
                  />
                </label>

                <label className="block">
                  <span className="block text-xs text-slate-400 mb-1">Amount ($) *</span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    placeholder="0.00"
                    className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white font-mono"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs text-slate-400">Category</span>
                    <button
                      type="button"
                      disabled={categorizing}
                      onClick={() => void handleAutoCategorize()}
                      className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200"
                    >
                      <Sparkles className="h-3 w-3" />
                      {categorizing ? 'Detecting...' : 'AI Suggest'}
                    </button>
                  </div>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white"
                  >
                    <option value="Auto">Auto-Categorize</option>
                    {(form.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map(
                      (c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <label className="block">
                  <span className="block text-xs text-slate-400 mb-1">Invoice #</span>
                  <input
                    type="text"
                    value={form.invoice_number}
                    onChange={(e) =>
                      setForm({ ...form, invoice_number: e.target.value })
                    }
                    placeholder="Optional reference"
                    className="w-full rounded-xl bg-slate-900 border border-white/15 px-3 py-2 text-sm text-white font-mono"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-sm text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 font-semibold text-sm disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  {editingTx ? 'Save Changes' : 'Save Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
