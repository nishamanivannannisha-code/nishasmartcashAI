import type {
  BusinessRecommendation,
  CategoryBreakdown,
  DashboardAnalytics,
  HealthScoreBreakdown,
  MonthlyMetric,
  ProfitPredictionMonth,
  Transaction,
  TransactionType,
  UpcomingPayment,
  UnusualExpenseAlert,
} from '../src/types/finance.ts';

const EXPENSE_CATEGORY_RULES: Array<{ category: string; keywords: string[] }> = [
  {
    category: 'Cloud & Infrastructure',
    keywords: ['aws', 'amazon web services', 'gcp', 'google cloud', 'azure', 'digitalocean', 'cloudflare', 'vercel', 'heroku', 'server', 'hosting', 'kubernetes', 'database'],
  },
  {
    category: 'Payroll & Benefits',
    keywords: ['payroll', 'gusto', 'rippling', 'salary', 'wages', 'contractor', 'bonus', 'benefits', 'stipend'],
  },
  {
    category: 'Software & Tools',
    keywords: ['figma', 'linear', 'github', 'slack', 'notion', 'atlassian', 'jira', 'saas', 'license', 'subscription', 'adobe', 'zoom', 'openai', 'software', 'crm'],
  },
  {
    category: 'Marketing & Ads',
    keywords: ['google ads', 'facebook', 'meta ads', 'linkedin', 'marketing', 'advertising', 'campaign', 'seo', 'sponsor', 'ad spend', 'pr'],
  },
  {
    category: 'Office & Operations',
    keywords: ['rent', 'lease', 'utilities', 'electricity', 'internet', 'office', 'supplies', 'wework', 'workspace', 'furniture', 'maintenance'],
  },
  {
    category: 'Travel & Meals',
    keywords: ['uber', 'lyft', 'flight', 'airline', 'hotel', 'airbnb', 'travel', 'dinner', 'lunch', 'coffee', 'catering', 'meal'],
  },
  {
    category: 'Legal & Compliance',
    keywords: ['legal', 'attorney', 'lawyer', 'audit', 'soc2', 'compliance', 'tax', 'accounting', 'cpa', 'insurance', 'patent'],
  },
  {
    category: 'Inventory & Hardware',
    keywords: ['hardware', 'laptop', 'macbook', 'monitor', 'inventory', 'shipping', 'freight', 'fedex', 'ups', 'equipment'],
  },
];

const INCOME_CATEGORY_RULES: Array<{ category: string; keywords: string[] }> = [
  {
    category: 'Client Retainers',
    keywords: ['retainer', 'monthly service', 'enterprise contract', 'managed service'],
  },
  {
    category: 'Product Subscriptions',
    keywords: ['stripe', 'subscription', 'renewal', 'saas', 'plan', 'tier', 'mrr', 'arr'],
  },
  {
    category: 'Consulting & Services',
    keywords: ['consulting', 'advisory', 'milestone', 'implementation', 'integration', 'project', 'workshop', 'audit'],
  },
  {
    category: 'Product Sales',
    keywords: ['sale', 'order', 'invoice', 'checkout', 'store', 'ecommerce', 'license fee'],
  },
];

export function categorizeTransactionText(
  description: string,
  vendor: string,
  type: TransactionType
): string {
  const hay = `${description} ${vendor}`.toLowerCase();
  const rules = type === 'income' ? INCOME_CATEGORY_RULES : EXPENSE_CATEGORY_RULES;

  for (const rule of rules) {
    if (rule.keywords.some((kw) => hay.includes(kw))) {
      return rule.category;
    }
  }

  return type === 'income' ? 'Other Income' : 'General Operating';
}

function formatMonthLabel(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return ym;
  const d = new Date(Date.UTC(y, m - 1, 1));
  return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function addMonths(ym: string, offset: number): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = new Date(Date.UTC(y, m - 1 + offset, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function computeMonthlyTrends(transactions: Transaction[]): MonthlyMetric[] {
  const map = new Map<string, { income: number; expense: number; count: number }>();

  for (const tx of transactions) {
    const month = tx.date.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) continue;
    const entry = map.get(month) ?? { income: 0, expense: 0, count: 0 };
    if (tx.type === 'income') entry.income += tx.amount;
    else entry.expense += tx.amount;
    entry.count += 1;
    map.set(month, entry);
  }

  const months = Array.from(map.keys()).sort();
  return months.map((month) => {
    const entry = map.get(month)!;
    const profit = entry.income - entry.expense;
    const margin = entry.income > 0 ? (profit / entry.income) * 100 : 0;
    return {
      month,
      label: formatMonthLabel(month),
      income: Number(entry.income.toFixed(2)),
      expense: Number(entry.expense.toFixed(2)),
      profit: Number(profit.toFixed(2)),
      margin: Number(margin.toFixed(1)),
      transactionCount: entry.count,
    };
  });
}

function computeCategoryBreakdown(
  transactions: Transaction[],
  type: TransactionType
): CategoryBreakdown[] {
  const filtered = transactions.filter((t) => t.type === type);
  const total = filtered.reduce((sum, t) => sum + t.amount, 0);
  const map = new Map<string, { amount: number; count: number }>();

  for (const tx of filtered) {
    const cat = tx.category || (type === 'income' ? 'Other Income' : 'General Operating');
    const prev = map.get(cat) ?? { amount: 0, count: 0 };
    prev.amount += tx.amount;
    prev.count += 1;
    map.set(cat, prev);
  }

  return Array.from(map.entries())
    .map(([category, v]) => ({
      category,
      amount: Number(v.amount.toFixed(2)),
      count: v.count,
      percentage: total > 0 ? Number(((v.amount / total) * 100).toFixed(1)) : 0,
      type,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function detectUnusualExpenses(transactions: Transaction[]): UnusualExpenseAlert[] {
  const alerts: UnusualExpenseAlert[] = [];
  const expenses = transactions.filter((t) => t.type === 'expense');
  if (expenses.length === 0) return alerts;

  // 1. Category-level spike detection against historical category average (excluding current tx)
  const byCategory = new Map<string, Transaction[]>();
  for (const tx of expenses) {
    const list = byCategory.get(tx.category) ?? [];
    list.push(tx);
    byCategory.set(tx.category, list);
  }

  for (const [category, list] of byCategory.entries()) {
    if (list.length < 3) continue;
    for (const tx of list) {
      const peers = list.filter((p) => p.id !== tx.id);
      const avg = peers.reduce((s, p) => s + p.amount, 0) / peers.length;
      if (avg > 0 && tx.amount >= avg * 1.65 && tx.amount - avg >= 250) {
        const multiplier = (tx.amount / avg).toFixed(2);
        alerts.push({
          id: `spike-${tx.id}`,
          transactionId: tx.id,
          severity: tx.amount >= avg * 2.2 ? 'high' : 'medium',
          kind: 'spike',
          title: `${category} spike (${multiplier}x baseline)`,
          description: `${tx.description} ($${tx.amount.toLocaleString()}) is ${multiplier}x your historical ${category} average of $${avg.toFixed(0)}.`,
          amount: tx.amount,
          baselineAmount: Number(avg.toFixed(2)),
          date: tx.date,
          vendor: tx.vendor || 'Unknown Vendor',
          category,
        });
      }
    }
  }

  // 2. Duplicate expense detection (same vendor + same amount within 5 days, or same invoice number)
  const seenPairs = new Set<string>();
  for (let i = 0; i < expenses.length; i++) {
    for (let j = i + 1; j < expenses.length; j++) {
      const a = expenses[i];
      const b = expenses[j];
      const sameInvoice =
        a.invoice_number.trim() !== '' &&
        a.invoice_number.trim().toLowerCase() === b.invoice_number.trim().toLowerCase();
      const sameVendorAmount =
        a.vendor.trim() !== '' &&
        a.vendor.trim().toLowerCase() === b.vendor.trim().toLowerCase() &&
        Math.abs(a.amount - b.amount) < 0.01 &&
        Math.abs(Date.parse(a.date) - Date.parse(b.date)) <= 5 * 86400000;

      if (sameInvoice || sameVendorAmount) {
        const key = `${Math.min(a.id, b.id)}-${Math.max(a.id, b.id)}`;
        if (seenPairs.has(key)) continue;
        seenPairs.add(key);

        alerts.push({
          id: `dup-${key}`,
          transactionId: b.id,
          severity: 'high',
          kind: 'duplicate',
          title: `Potential duplicate expense: ${a.vendor || a.description}`,
          description: sameInvoice
            ? `Invoice #${a.invoice_number} appears multiple times ($${a.amount.toLocaleString()}).`
            : `Identical charge of $${a.amount.toLocaleString()} from ${a.vendor} on ${a.date} and ${b.date}.`,
          amount: b.amount,
          baselineAmount: a.amount,
          date: b.date,
          vendor: b.vendor || 'Unknown Vendor',
          category: b.category,
        });
      }
    }
  }

  return alerts.sort((a, b) => {
    const sevOrder = { high: 0, medium: 1, low: 2 };
    if (sevOrder[a.severity] !== sevOrder[b.severity]) {
      return sevOrder[a.severity] - sevOrder[b.severity];
    }
    return b.date.localeCompare(a.date);
  });
}

function linearForecast(values: number[], stepsAhead: number): number[] {
  const n = values.length;
  if (n === 0) return Array(stepsAhead).fill(0);
  if (n === 1) return Array(stepsAhead).fill(Math.max(0, values[0]));

  // Linear regression y = a + b*x
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  const slope = denom !== 0 ? (n * sumXY - sumX * sumY) / denom : 0;
  const intercept = (sumY - slope * sumX) / n;

  // Damped trend blended with recent 3-month average to avoid wild extrapolation
  const recentWindow = values.slice(-Math.min(3, n));
  const recentAvg = recentWindow.reduce((s, v) => s + v, 0) / recentWindow.length;

  const out: number[] = [];
  for (let k = 1; k <= stepsAhead; k++) {
    const regVal = intercept + slope * (n - 1 + k);
    const blended = 0.65 * regVal + 0.35 * (recentAvg + slope * k * 0.5);
    out.push(Number(Math.max(0, blended).toFixed(2)));
  }
  return out;
}

export function computeProfitPredictions(monthlyTrends: MonthlyMetric[]): {
  isPrediction: true;
  methodology: string;
  nextMonth: ProfitPredictionMonth;
  forecast: ProfitPredictionMonth[];
} {
  const lastMonth =
    monthlyTrends.length > 0
      ? monthlyTrends[monthlyTrends.length - 1].month
      : new Date().toISOString().slice(0, 7);

  const incomes = monthlyTrends.map((m) => m.income);
  const expenses = monthlyTrends.map((m) => m.expense);

  const predIncomes = linearForecast(incomes, 3);
  const predExpenses = linearForecast(expenses, 3);

  // Estimate standard error for confidence band
  const profits = monthlyTrends.map((m) => m.profit);
  const meanProfit =
    profits.length > 0 ? profits.reduce((s, v) => s + v, 0) / profits.length : 0;
  const variance =
    profits.length > 1
      ? profits.reduce((s, v) => s + Math.pow(v - meanProfit, 2), 0) / (profits.length - 1)
      : 0;
  const stdDev = Math.sqrt(variance);

  const forecast: ProfitPredictionMonth[] = [0, 1, 2].map((idx) => {
    const ym = addMonths(lastMonth, idx + 1);
    const inc = predIncomes[idx];
    const exp = predExpenses[idx];
    const prof = Number((inc - exp).toFixed(2));
    const band = Math.max(Math.abs(prof) * 0.12, stdDev * (0.65 + idx * 0.2));
    return {
      month: ym,
      label: formatMonthLabel(ym),
      predictedIncome: inc,
      predictedExpense: exp,
      predictedProfit: prof,
      confidenceLow: Number((prof - band).toFixed(2)),
      confidenceHigh: Number((prof + band).toFixed(2)),
    };
  });

  return {
    isPrediction: true,
    methodology:
      'Damped linear regression blended with 3-month trailing weighted average across recorded monthly income and expenses.',
    nextMonth: forecast[0],
    forecast,
  };
}

export function computeHealthScore(
  monthlyTrends: MonthlyMetric[],
  availableBalance: number,
  totalIncome: number,
  totalExpense: number,
  upcomingOutflows: number
): HealthScoreBreakdown {
  // 1. Profitability Score (30% weight)
  const netProfit = totalIncome - totalExpense;
  const margin = totalIncome > 0 ? (netProfit / totalIncome) * 100 : 0;
  const profitabilityScore = Math.round(
    Math.max(0, Math.min(100, margin <= 0 ? Math.max(5, 35 + margin) : 45 + margin * 1.4))
  );

  // 2. Cash Flow Stability (25% weight)
  const avgMonthlyExpense =
    monthlyTrends.length > 0
      ? monthlyTrends.reduce((s, m) => s + m.expense, 0) / monthlyTrends.length
      : totalExpense || 1;
  const runwayMonths = avgMonthlyExpense > 0 ? availableBalance / avgMonthlyExpense : 0;
  const coverageRatio = upcomingOutflows > 0 ? availableBalance / upcomingOutflows : 3;
  const cashFlowStabilityScore = Math.round(
    Math.max(
      0,
      Math.min(100, runwayMonths * 22 + Math.min(35, coverageRatio * 14))
    )
  );

  // 3. Expense Control (25% weight)
  const expenseRatio = totalIncome > 0 ? totalExpense / totalIncome : 1;
  const latest = monthlyTrends[monthlyTrends.length - 1];
  const prev = monthlyTrends[monthlyTrends.length - 2];
  const momExpensePenalty =
    latest && prev && prev.expense > 0 && latest.expense > prev.expense * 1.15 ? 10 : 0;
  const expenseControlScore = Math.round(
    Math.max(0, Math.min(100, (1.15 - expenseRatio) * 130 - momExpensePenalty))
  );

  // 4. Revenue Consistency (20% weight)
  let revenueConsistencyScore = 70;
  if (monthlyTrends.length >= 2) {
    const revList = monthlyTrends.map((m) => m.income);
    const meanRev = revList.reduce((s, v) => s + v, 0) / revList.length;
    const revStd = Math.sqrt(
      revList.reduce((s, v) => s + Math.pow(v - meanRev, 2), 0) / revList.length
    );
    const cv = meanRev > 0 ? revStd / meanRev : 1;
    const growthBonus =
      revList[revList.length - 1] >= revList[0] ? 12 : -5;
    revenueConsistencyScore = Math.round(
      Math.max(15, Math.min(100, 92 - cv * 85 + growthBonus))
    );
  } else if (totalIncome === 0) {
    revenueConsistencyScore = 20;
  }

  const overallScore = Math.round(
    profitabilityScore * 0.3 +
      cashFlowStabilityScore * 0.25 +
      expenseControlScore * 0.25 +
      revenueConsistencyScore * 0.2
  );

  const grade: HealthScoreBreakdown['grade'] =
    overallScore >= 90
      ? 'A+'
      : overallScore >= 80
        ? 'A'
        : overallScore >= 68
          ? 'B'
          : overallScore >= 52
            ? 'C'
            : 'D';

  return {
    overallScore,
    grade,
    profitabilityScore,
    cashFlowStabilityScore,
    expenseControlScore,
    revenueConsistencyScore,
    formulaNotes: [
      {
        metric: 'Profitability',
        weight: '30%',
        score: profitabilityScore,
        explanation: `Derived from net profit margin (${margin.toFixed(1)}%). Healthy SaaS/SME benchmark >= 25%.`,
      },
      {
        metric: 'Cash Flow Stability',
        weight: '25%',
        score: cashFlowStabilityScore,
        explanation: `Calculated from net cash reserve (${runwayMonths.toFixed(1)} months of expense runway) and coverage of scheduled outflows.`,
      },
      {
        metric: 'Expense Control',
        weight: '25%',
        score: expenseControlScore,
        explanation: `Measures expense-to-income ratio (${(expenseRatio * 100).toFixed(1)}%) and month-over-month spend discipline.`,
      },
      {
        metric: 'Revenue Consistency',
        weight: '20%',
        score: revenueConsistencyScore,
        explanation: `Evaluates monthly revenue variance and multi-month growth trajectory across ${monthlyTrends.length} active month(s).`,
      },
    ],
  };
}

export function computeBusinessRecommendations(
  summary: DashboardAnalytics['summary'],
  expenseByCategory: CategoryBreakdown[],
  alerts: UnusualExpenseAlert[],
  cashFlow: DashboardAnalytics['cashFlow']
): BusinessRecommendation[] {
  const recs: BusinessRecommendation[] = [];

  if (expenseByCategory.length > 0) {
    const top = expenseByCategory[0];
    const nonPayrollTop = expenseByCategory.find((c) => !c.category.toLowerCase().includes('payroll')) ?? top;
    const targetSave = Math.round(nonPayrollTop.amount * 0.12);

    recs.push({
      id: 'rec-top-cat',
      priority: 'high',
      area: 'expense_reduction',
      title: `Optimize ${nonPayrollTop.category} Spend`,
      impactEstimate: `Est. $${targetSave.toLocaleString()} savings`,
      summary: `${nonPayrollTop.category} accounts for ${nonPayrollTop.percentage}% ($${nonPayrollTop.amount.toLocaleString()}) of expenses. Auditing usage and renegotiating annual commitments can trim 10-15%.`,
      actionSteps: [
        `Review top vendor invoices inside ${nonPayrollTop.category} for unused capacity.`,
        'Consolidate duplicate licenses or switch variable workloads to reserved pricing.',
        'Set a monthly category cap with automated anomaly alerts.',
      ],
    });
  }

  if (alerts.length > 0) {
    const spikeAlert = alerts[0];
    recs.push({
      id: 'rec-anomaly',
      priority: 'high',
      area: 'budgeting',
      title: `Investigate ${spikeAlert.title}`,
      impactEstimate: `Review $${spikeAlert.amount.toLocaleString()} charge`,
      summary: spikeAlert.description,
      actionSteps: [
        `Verify ${spikeAlert.vendor} charge on ${spikeAlert.date} against approved purchase orders.`,
        'Confirm whether the variance was one-time scaling or an unapproved recurring billing tier.',
      ],
    });
  }

  if (summary.profitMargin < 30 && summary.totalIncome > 0) {
    recs.push({
      id: 'rec-margin',
      priority: 'medium',
      area: 'profit_growth',
      title: 'Expand Net Profit Margin Above 30%',
      impactEstimate: `+${(30 - summary.profitMargin).toFixed(1)}% margin upside`,
      summary: `Current net profit margin is ${summary.profitMargin.toFixed(1)}%. Expanding high-margin recurring retainers and trimming variable overhead will lift operating leverage.`,
      actionSteps: [
        'Prioritize recurring retainer renewals and annual prepayments.',
        'Bundle advisory deliverables with subscription tiers to raise average contract value.',
      ],
    });
  } else {
    recs.push({
      id: 'rec-growth',
      priority: 'medium',
      area: 'profit_growth',
      title: 'Reinvest Surplus into High-ROI Acquisition',
      impactEstimate: `Current margin: ${summary.profitMargin.toFixed(1)}%`,
      summary: `With a strong ${summary.profitMargin.toFixed(1)}% profit margin and $${summary.netProfit.toLocaleString()} net profit, you have room to scale predictable acquisition channels.`,
      actionSteps: [
        'Allocate 5-8% of net surplus to the highest-converting client segment.',
        'Track payback period monthly against incoming subscription settlements.',
      ],
    });
  }

  if (cashFlow.shortageAlert.hasShortage) {
    recs.push({
      id: 'rec-cash-shortage',
      priority: 'high',
      area: 'cash_flow',
      title: 'Address Upcoming Cash Flow Compression',
      impactEstimate: `Shortfall risk: $${cashFlow.shortageAlert.deficitAmount.toLocaleString()}`,
      summary: cashFlow.shortageAlert.message,
      actionSteps: [
        'Accelerate collection on pending client receivables before upcoming scheduled outflows.',
        'Defer non-essential discretionary spend until scheduled inflows clear.',
      ],
    });
  } else {
    recs.push({
      id: 'rec-cash-reserve',
      priority: 'low',
      area: 'cash_flow',
      title: 'Maintain 3-Month Operating Cash Buffer',
      impactEstimate: `Projected 30d cash: $${cashFlow.projectedBalance30d.toLocaleString()}`,
      summary: `Available cash stands at $${cashFlow.availableBalance.toLocaleString()} with $${cashFlow.upcomingInflows.toLocaleString()} in scheduled inflows vs $${cashFlow.upcomingOutflows.toLocaleString()} in outflows.`,
      actionSteps: [
        'Keep at least 3 months of fixed payroll and infrastructure costs in liquid reserves.',
        'Log upcoming vendor bills in Cash Flow Management for early shortage detection.',
      ],
    });
  }

  return recs;
}

export function computeDashboardAnalytics(
  transactions: Transaction[],
  upcomingPayments: UpcomingPayment[]
): DashboardAnalytics {
  const totalIncome = Number(
    transactions
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0)
      .toFixed(2)
  );
  const totalExpense = Number(
    transactions
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0)
      .toFixed(2)
  );
  const netProfit = Number((totalIncome - totalExpense).toFixed(2));
  const profitMargin = totalIncome > 0 ? Number(((netProfit / totalIncome) * 100).toFixed(1)) : 0;

  const monthlyTrends = computeMonthlyTrends(transactions);
  const currentMonth = monthlyTrends[monthlyTrends.length - 1];
  const previousMonth = monthlyTrends[monthlyTrends.length - 2];

  const currentMonthIncome = currentMonth?.income ?? 0;
  const currentMonthExpense = currentMonth?.expense ?? 0;
  const currentMonthProfit = currentMonth?.profit ?? 0;
  const previousMonthIncome = previousMonth?.income ?? 0;
  const previousMonthExpense = previousMonth?.expense ?? 0;
  const previousMonthProfit = previousMonth?.profit ?? 0;

  const expenseChangePct =
    previousMonthExpense > 0
      ? Number((((currentMonthExpense - previousMonthExpense) / previousMonthExpense) * 100).toFixed(1))
      : 0;
  const incomeChangePct =
    previousMonthIncome > 0
      ? Number((((currentMonthIncome - previousMonthIncome) / previousMonthIncome) * 100).toFixed(1))
      : 0;

  const expenseByCategory = computeCategoryBreakdown(transactions, 'expense');
  const incomeByCategory = computeCategoryBreakdown(transactions, 'income');
  const highestExpenseCategory =
    expenseByCategory.length > 0
      ? {
          category: expenseByCategory[0].category,
          amount: expenseByCategory[0].amount,
          percentage: expenseByCategory[0].percentage,
        }
      : null;

  const scheduledUpcoming = upcomingPayments.filter((p) => p.status !== 'paid');
  const upcomingInflows = Number(
    scheduledUpcoming
      .filter((p) => p.type === 'inflow')
      .reduce((s, p) => s + p.amount, 0)
      .toFixed(2)
  );
  const upcomingOutflows = Number(
    scheduledUpcoming
      .filter((p) => p.type === 'outflow')
      .reduce((s, p) => s + p.amount, 0)
      .toFixed(2)
  );

  // Available cash balance equals net cumulative inflow minus outflow
  const availableCashBalance = netProfit;
  const projectedBalance30d = Number(
    (availableCashBalance + upcomingInflows - upcomingOutflows).toFixed(2)
  );

  const hasShortage = projectedBalance30d < 0 || upcomingOutflows > availableCashBalance + upcomingInflows;
  const deficitAmount = hasShortage ? Math.abs(Math.min(0, projectedBalance30d)) : 0;

  const cashFlow: DashboardAnalytics['cashFlow'] = {
    inflowTotal: totalIncome,
    outflowTotal: totalExpense,
    availableBalance: availableCashBalance,
    upcomingInflows,
    upcomingOutflows,
    projectedBalance30d,
    shortageAlert: {
      hasShortage,
      deficitAmount: Number(deficitAmount.toFixed(2)),
      message: hasShortage
        ? `Projected 30-day cash balance drops to -$${deficitAmount.toLocaleString()} based on $${upcomingOutflows.toLocaleString()} in scheduled outflows.`
        : `Cash position remains solvent with $${projectedBalance30d.toLocaleString()} projected 30-day reserve.`,
    },
  };

  const unusualAlerts = detectUnusualExpenses(transactions);
  const predictions = computeProfitPredictions(monthlyTrends);
  const healthScore = computeHealthScore(
    monthlyTrends,
    availableCashBalance,
    totalIncome,
    totalExpense,
    upcomingOutflows
  );

  const summary: DashboardAnalytics['summary'] = {
    totalIncome,
    totalExpense,
    netProfit,
    profitMargin,
    availableCashBalance,
    currentMonthIncome,
    currentMonthExpense,
    currentMonthProfit,
    previousMonthIncome,
    previousMonthExpense,
    previousMonthProfit,
    expenseChangePct,
    incomeChangePct,
    highestExpenseCategory,
    totalTransactions: transactions.length,
  };

  const recommendations = computeBusinessRecommendations(
    summary,
    expenseByCategory,
    unusualAlerts,
    cashFlow
  );

  return {
    summary,
    monthlyTrends,
    expenseByCategory,
    incomeByCategory,
    unusualAlerts,
    predictions,
    healthScore,
    recommendations,
    cashFlow,
  };
}
