import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  FileScan,
  TrendingUp,
} from 'lucide-react';
import { AnimatedCounter } from './AnimatedCounter';
import { CategoryDonutChart, RevenueExpenseTrendChart } from './Charts';
import { ThreeFinancialScene } from './ThreeFinancialScene';
import type {
  AppModuleId,
  DashboardAnalytics,
  Transaction,
} from '../types/finance';

interface DashboardHomeProps {
  analytics: DashboardAnalytics;
  transactions: Transaction[];
  onNavigate: (module: AppModuleId) => void;
}

export function DashboardHome({
  analytics,
  transactions,
  onNavigate,
}: DashboardHomeProps) {
  const { summary, monthlyTrends, expenseByCategory, unusualAlerts, predictions, healthScore } =
    analytics;

  return (
    <div className="space-y-6">
      {/* 3D Hero Showcase + Executive Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <div className="xl:col-span-7 rounded-2xl bg-gradient-to-br from-[#0c1430]/95 via-[#091026]/95 to-[#140e33]/95 border border-white/10 p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-cyan-300">
              SmartCash AI · Real-Time Business Intelligence
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-2 tracking-tight text-balance">
              See Your Money. Understand Your Business. Predict Your Future.
            </h1>
            <p className="text-sm text-slate-300 mt-3 max-w-2xl leading-relaxed">
              Live financial command center unifying multi-format invoice OCR, Excel and CSV ledger ingestion, anomaly detection, and Gemini-powered financial reasoning.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 my-6 py-4 border-y border-white/10">
            <div>
              <span className="text-xs text-slate-400 block">Total Income</span>
              <span className="text-lg font-bold text-emerald-400 mt-1 block">
                <AnimatedCounter value={summary.totalIncome} prefix="$" decimals={0} />
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-400 block">Total Expenses</span>
              <span className="text-lg font-bold text-violet-300 mt-1 block">
                <AnimatedCounter value={summary.totalExpense} prefix="$" decimals={0} />
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-400 block">Net Profit</span>
              <span className="text-lg font-bold text-cyan-300 mt-1 block">
                <AnimatedCounter value={summary.netProfit} prefix="$" decimals={0} />
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-400 block">Profit Margin</span>
              <span className="text-lg font-bold text-white mt-1 block">
                <AnimatedCounter value={summary.profitMargin} suffix="%" decimals={1} />
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('scanner')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-semibold text-sm whitespace-nowrap shrink-0 shadow-lg shadow-cyan-500/20"
            >
              <FileScan className="h-4 w-4" />
              Scan Invoice or Excel
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-medium text-sm whitespace-nowrap shrink-0"
            >
              <Bot className="h-4 w-4 text-cyan-300" />
              Ask Finance Assistant
            </button>
          </div>
        </div>

        {/* 3D Interactive WebGL Sphere Viewport (Isolated container, no backdrop-filter over canvas) */}
        <div className="xl:col-span-5 rounded-2xl bg-[#070c1f] border border-cyan-500/20 overflow-hidden relative min-h-[290px] flex flex-col">
          <div className="flex-1 min-h-[250px]">
            <ThreeFinancialScene
              healthScore={healthScore.overallScore}
              profitMargin={summary.profitMargin}
            />
          </div>
          <div className="px-4 py-3 bg-[#091029]/95 border-t border-white/10 flex items-center justify-between text-xs">
            <span className="text-slate-300">
              Health Score: <strong className="font-mono text-cyan-300">{healthScore.overallScore}/100 ({healthScore.grade})</strong>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('health')}
              className="text-cyan-300 hover:text-cyan-200 font-medium whitespace-nowrap shrink-0"
            >
              Inspect Formula →
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Current Month Revenue</span>
            <ArrowUpRight className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-white mt-2">
            <AnimatedCounter value={summary.currentMonthIncome} prefix="$" decimals={0} />
          </p>
          <p className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
            {summary.incomeChangePct >= 0 ? '+' : ''}
            {summary.incomeChangePct}% vs prior month
          </p>
        </div>

        <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Current Month Expenses</span>
            <ArrowDownRight className="h-4 w-4 text-violet-400" />
          </div>
          <p className="text-2xl font-bold text-white mt-2">
            <AnimatedCounter value={summary.currentMonthExpense} prefix="$" decimals={0} />
          </p>
          <p className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
            {summary.expenseChangePct >= 0 ? '+' : ''}
            {summary.expenseChangePct}% vs prior month
          </p>
        </div>

        <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Predicted Next Month Profit</span>
            <TrendingUp className="h-4 w-4 text-cyan-400" />
          </div>
          <p className="text-2xl font-bold text-cyan-300 mt-2">
            <AnimatedCounter value={predictions.nextMonth.predictedProfit} prefix="$" decimals={0} />
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Forecast for {predictions.nextMonth.label}
          </p>
        </div>

        <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Expense Alerts</span>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
          </div>
          <p className="text-2xl font-bold text-white mt-2">
            <AnimatedCounter value={unusualAlerts.length} />
          </p>
          <button
            type="button"
            onClick={() => onNavigate('anomalies')}
            className="text-xs text-cyan-300 hover:text-cyan-200 mt-1 whitespace-nowrap"
          >
            Review Flagged Charges →
          </button>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-[#0b1228]/80 border border-white/10 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Revenue, Expenses & Profit Trend
              </h2>
              <p className="text-xs text-slate-400">
                Monthly performance across {monthlyTrends.length} active months
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('predictions')}
              className="text-xs text-cyan-300 hover:text-cyan-200 whitespace-nowrap shrink-0"
            >
              View 3-Mo Forecast →
            </button>
          </div>
          <RevenueExpenseTrendChart data={monthlyTrends} />
        </div>

        <div className="lg:col-span-5 rounded-2xl bg-[#0b1228]/80 border border-white/10 p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Expense Allocation
              </h2>
              <p className="text-xs text-slate-400">
                Top category:{' '}
                {summary.highestExpenseCategory
                  ? `${summary.highestExpenseCategory.category} (${summary.highestExpenseCategory.percentage}%)`
                  : 'N/A'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('categorization')}
              className="text-xs text-cyan-300 hover:text-cyan-200 whitespace-nowrap shrink-0"
            >
              Manage Categories →
            </button>
          </div>
          <CategoryDonutChart
            categories={expenseByCategory}
            totalLabel="Total Spend"
            totalAmount={summary.totalExpense}
          />
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="rounded-2xl bg-[#0b1228]/80 border border-white/10 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Recent Ledger Activity
            </h2>
            <p className="text-xs text-slate-400">
              Showing latest {Math.min(8, transactions.length)} of {transactions.length} persisted transactions
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('expenses')}
            className="text-xs text-cyan-300 hover:text-cyan-200 whitespace-nowrap shrink-0"
          >
            Open Full Ledger →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-white/10">
              <tr>
                <th className="py-2.5 px-3 font-medium">Date</th>
                <th className="py-2.5 px-3 font-medium">Description</th>
                <th className="py-2.5 px-3 font-medium">Vendor</th>
                <th className="py-2.5 px-3 font-medium">Category</th>
                <th className="py-2.5 px-3 font-medium">Source</th>
                <th className="py-2.5 px-3 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {transactions.slice(0, 8).map((tx) => (
                <tr key={tx.id} className="hover:bg-white/5">
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                    {tx.date}
                  </td>
                  <td className="py-2.5 px-3 text-white font-medium max-w-xs truncate">
                    {tx.description}
                  </td>
                  <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                    {tx.vendor || '—'}
                  </td>
                  <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">
                    {tx.category}
                  </td>
                  <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap">
                    {tx.source.replace('_', ' ')}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                      tx.type === 'income' ? 'text-emerald-400' : 'text-slate-100'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '-'}$
                    {tx.amount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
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
