import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Bot,
  FileBarChart2,
  FileScan,
  LayoutDashboard,
  Lightbulb,
  Loader2,
  Menu,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { api, type DashboardBundle } from './lib/api';
import { DashboardHome } from './components/DashboardHome';
import { InvoiceScannerModule } from './components/InvoiceScannerModule';
import { AiAssistantModule } from './components/AiAssistantModule';
import { TransactionsModule } from './components/TransactionsModule';
import {
  AnomaliesView,
  CashFlowView,
  HealthScoreView,
  PredictionsView,
  RecommendationsView,
  ReportsView,
} from './components/InsightsModules';
import type { AppModuleId } from './types/finance';

interface NavItem {
  id: AppModuleId;
  label: string;
  icon: typeof LayoutDashboard;
  group: 'Core' | 'Intelligence' | 'Operations';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Core' },
  { id: 'scanner', label: 'Invoice Scanner', icon: FileScan, group: 'Core' },
  { id: 'assistant', label: 'AI Assistant', icon: Bot, group: 'Core' },
  { id: 'income', label: 'Income', icon: ArrowUpCircle, group: 'Operations' },
  { id: 'expenses', label: 'Expenses', icon: ArrowDownCircle, group: 'Operations' },
  { id: 'categorization', label: 'Categorization', icon: Sparkles, group: 'Operations' },
  { id: 'cashflow', label: 'Cash Flow', icon: Wallet, group: 'Operations' },
  { id: 'predictions', label: 'Profit Forecast', icon: TrendingUp, group: 'Intelligence' },
  { id: 'anomalies', label: 'Unusual Spend', icon: AlertTriangle, group: 'Intelligence' },
  { id: 'recommendations', label: 'Recommendations', icon: Lightbulb, group: 'Intelligence' },
  { id: 'reports', label: 'Reports', icon: FileBarChart2, group: 'Intelligence' },
  { id: 'health', label: 'Health Score', icon: ShieldCheck, group: 'Intelligence' },
];

export default function App() {
  const [activeModule, setActiveModule] = useState<AppModuleId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bundle, setBundle] = useState<DashboardBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const loadDashboard = useCallback(async () => {
    setErrorMsg('');
    try {
      const data = await api.getDashboard();
      setBundle(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to load SmartCash AI financial data from backend.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const navigateTo = (id: AppModuleId) => {
    setActiveModule(id);
    setMobileMenuOpen(false);
  };

  const activeNav = NAV_ITEMS.find((item) => item.id === activeModule) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#050816] text-slate-100 flex">
      {/* Ambient Radial Aura Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-40 -left-40 h-[520px] w-[520px] rounded-full bg-cyan-600/10 blur-[130px]" />
        <div className="absolute top-1/3 -right-40 h-[520px] w-[520px] rounded-full bg-violet-700/12 blur-[140px]" />
      </div>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 z-30 bg-[#070d20]/90 backdrop-blur-xl border-r border-white/10">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-white/10">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-cyan-400 to-violet-600 flex items-center justify-center shadow-lg shadow-cyan-500/20 shrink-0">
            <Activity className="h-5 w-5 text-slate-950" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            SmartCash AI
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {(['Core', 'Operations', 'Intelligence'] as const).map((group) => (
            <div key={group}>
              <p className="px-3 mb-2 text-[11px] font-medium text-slate-400">
                {group}
              </p>
              <div className="space-y-1">
                {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTo(item.id)}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-gradient-to-r from-cyan-500/20 to-blue-600/15 text-cyan-200 border border-cyan-400/30'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 truncate">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            active ? 'text-cyan-300' : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.id === 'anomalies' &&
                        bundle &&
                        bundle.analytics.unusualAlerts.length > 0 && (
                          <span className="text-[11px] font-mono tabular-nums text-amber-300">
                            {bundle.analytics.unusualAlerts.length}
                          </span>
                        )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 text-xs text-slate-400">
          <p className="text-slate-300 font-medium">Available Cash</p>
          <p className="font-mono tabular-nums text-base font-bold text-cyan-300 mt-0.5">
            $
            {(bundle?.analytics.cashFlow.availableBalance ?? 0).toLocaleString(
              'en-US',
              { minimumFractionDigits: 2 }
            )}
          </p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/80"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[#070d20] border-r border-white/10 flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-white/10">
              <span className="font-display text-lg font-bold text-white">
                SmartCash AI
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap ${
                      active
                        ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
                        : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 relative z-10">
        {/* Top Bar Contract: Breadcrumb / Module Title — Nav Quick Links — Primary Action */}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 bg-[#050816]/85 backdrop-blur-xl border-b border-white/10 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-white/5 text-slate-200"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-400 hidden sm:inline">SmartCash AI</span>
              <span className="text-slate-600 hidden sm:inline">/</span>
              <span className="font-display font-semibold text-white truncate">
                {activeNav.label}
              </span>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-400">
            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => navigateTo('scanner')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Scanner
            </button>
            <button
              type="button"
              onClick={() => navigateTo('assistant')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              AI Assistant
            </button>
            <button
              type="button"
              onClick={() => navigateTo('reports')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Reports
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo('scanner')}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-semibold text-xs whitespace-nowrap shrink-0"
            >
              Scan / Import
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {loading ? (
            <div className="h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-300">
              <Loader2 className="h-8 w-8 animate-spin text-cyan-400" />
              <p className="text-sm">Synchronizing SmartCash AI ledger and analytics...</p>
            </div>
          ) : errorMsg || !bundle ? (
            <div className="rounded-2xl bg-rose-500/10 border border-rose-400/30 p-8 max-w-xl mx-auto my-12 text-center space-y-4">
              <h2 className="font-display text-xl font-bold text-white">
                Backend Connection Issue
              </h2>
              <p className="text-sm text-rose-200">{errorMsg}</p>
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  void loadDashboard();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-white text-sm font-medium"
              >
                <RefreshCw className="h-4 w-4" />
                Retry Connection
              </button>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeModule}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.18 }}
              >
                {activeModule === 'dashboard' && (
                  <DashboardHome
                    analytics={bundle.analytics}
                    transactions={bundle.transactions}
                    onNavigate={navigateTo}
                  />
                )}
                {activeModule === 'scanner' && (
                  <InvoiceScannerModule
                    invoices={bundle.invoices}
                    onDataUpdated={setBundle}
                  />
                )}
                {activeModule === 'assistant' && <AiAssistantModule />}
                {(activeModule === 'income' ||
                  activeModule === 'expenses' ||
                  activeModule === 'categorization') && (
                  <TransactionsModule
                    mode={activeModule}
                    transactions={bundle.transactions}
                    expenseByCategory={bundle.analytics.expenseByCategory}
                    incomeByCategory={bundle.analytics.incomeByCategory}
                    onDataUpdated={setBundle}
                  />
                )}
                {activeModule === 'predictions' && (
                  <PredictionsView analytics={bundle.analytics} />
                )}
                {activeModule === 'anomalies' && (
                  <AnomaliesView analytics={bundle.analytics} />
                )}
                {activeModule === 'cashflow' && (
                  <CashFlowView
                    analytics={bundle.analytics}
                    upcomingPayments={bundle.upcomingPayments}
                    onDataUpdated={setBundle}
                  />
                )}
                {activeModule === 'recommendations' && (
                  <RecommendationsView analytics={bundle.analytics} />
                )}
                {activeModule === 'reports' && (
                  <ReportsView
                    analytics={bundle.analytics}
                    transactions={bundle.transactions}
                  />
                )}
                {activeModule === 'health' && (
                  <HealthScoreView analytics={bundle.analytics} />
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </main>
      </div>
    </div>
  );
}
