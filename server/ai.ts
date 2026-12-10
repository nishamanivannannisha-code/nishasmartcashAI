import { GoogleGenAI } from '@google/genai';
import type { DashboardAnalytics, Transaction } from '../src/types/finance.ts';
import { categorizeTransactionText } from './analytics.ts';

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY' && key !== 'YOUR_API_KEY_HERE');
}

function createAiClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function fmtMoney(n: number): string {
  const abs = Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return n < 0 ? `-$${abs}` : `$${abs}`;
}

export function answerWithLocalCalculator(
  question: string,
  analytics: DashboardAnalytics,
  transactions: Transaction[],
  reasonNote?: string
): string {
  const q = question.toLowerCase();
  const s = analytics.summary;
  const latestMonth = analytics.monthlyTrends[analytics.monthlyTrends.length - 1];
  const prevMonth = analytics.monthlyTrends[analytics.monthlyTrends.length - 2];

  const headerNote = reasonNote
    ? `[Local Calculation Mode — ${reasonNote}]\n\n`
    : `[Local Calculation Mode — Calculated directly from your ${transactions.length} stored ledger transactions]\n\n`;

  // Monthly financial summary or profit
  if (
    (q.includes('summary') && q.includes('month')) ||
    q.includes('monthly financial summary') ||
    (q.includes('monthly') && q.includes('profit'))
  ) {
    const recentRows = analytics.monthlyTrends
      .slice(-4)
      .map(
        (m) =>
          `- **${m.label}**: Income ${fmtMoney(m.income)} | Expenses ${fmtMoney(m.expense)} | Net Profit ${fmtMoney(m.profit)} (${m.margin}% margin)`
      )
      .join('\n');

    return (
      headerNote +
      `### Monthly Financial Summary\n` +
      `- **Latest Month (${latestMonth?.label ?? 'Current'})**: Income **${fmtMoney(s.currentMonthIncome)}**, Expenses **${fmtMoney(s.currentMonthExpense)}**, Net Profit **${fmtMoney(s.currentMonthProfit)}**\n` +
      `- **Overall Cumulative Net Profit**: **${fmtMoney(s.netProfit)}** (${s.profitMargin}% margin across ${s.totalTransactions} transactions)\n\n` +
      `#### Recent Monthly Breakdown\n${recentRows || '- No monthly records found yet.'}`
    );
  }

  // Expected profit next month
  if (q.includes('expected') || q.includes('predict') || q.includes('forecast') || q.includes('next month')) {
    const nm = analytics.predictions.nextMonth;
    return (
      headerNote +
      `### Next Month Profit Forecast (${nm.label} — Statistical Prediction)\n` +
      `- **Expected Revenue**: ${fmtMoney(nm.predictedIncome)}\n` +
      `- **Expected Expenses**: ${fmtMoney(nm.predictedExpense)}\n` +
      `- **Expected Net Profit**: **${fmtMoney(nm.predictedProfit)}** (range: ${fmtMoney(nm.confidenceLow)} to ${fmtMoney(nm.confidenceHigh)})\n\n` +
      `*Methodology*: ${analytics.predictions.methodology}`
    );
  }

  // Why did expenses increase?
  if (
    (q.includes('why') && q.includes('expense')) ||
    q.includes('increase') ||
    q.includes('spike') ||
    q.includes('unusual')
  ) {
    const changeDir = s.expenseChangePct >= 0 ? `increased by ${s.expenseChangePct}%` : `decreased by ${Math.abs(s.expenseChangePct)}%`;
    const alertLines =
      analytics.unusualAlerts.length > 0
        ? analytics.unusualAlerts
            .slice(0, 3)
            .map((a) => `- **${a.title}** (${a.date}): ${a.description}`)
            .join('\n')
        : '- No statistical expense anomalies or duplicate charges were detected.';

    return (
      headerNote +
      `### Expense Variance Analysis\n` +
      `- **Current Month (${latestMonth?.label ?? 'Current'}) Expenses**: ${fmtMoney(s.currentMonthExpense)} vs Previous Month (${prevMonth?.label ?? 'Prior'}): ${fmtMoney(s.previousMonthExpense)} (**${changeDir}**)\n` +
      `- **Top Expense Category**: ${s.highestExpenseCategory ? `${s.highestExpenseCategory.category} (${fmtMoney(s.highestExpenseCategory.amount)}, ${s.highestExpenseCategory.percentage}% of total expenses)` : 'N/A'}\n\n` +
      `#### Flagged Drivers & Anomalies\n${alertLines}`
    );
  }

  // Highest spending category
  if (q.includes('highest') || q.includes('top category') || q.includes('most money') || q.includes('biggest expense')) {
    const topCats = analytics.expenseByCategory
      .slice(0, 4)
      .map((c, idx) => `${idx + 1}. **${c.category}**: ${fmtMoney(c.amount)} (${c.percentage}% · ${c.count} transactions)`)
      .join('\n');

    return (
      headerNote +
      `### Top Spending Categories\n` +
      `${topCats || 'No expense categories recorded yet.'}`
    );
  }

  // Reduce expenses / recommendations
  if (q.includes('reduce') || q.includes('save') || q.includes('cut') || q.includes('recommend')) {
    const recLines = analytics.recommendations
      .slice(0, 3)
      .map((r) => `- **${r.title}** (${r.impactEstimate}): ${r.summary}`)
      .join('\n');

    return (
      headerNote +
      `### Expense Reduction & Optimization Opportunities\n${recLines}`
    );
  }

  // Cash available / cash flow
  if (q.includes('cash') || q.includes('balance') || q.includes('runway') || q.includes('available')) {
    const cf = analytics.cashFlow;
    return (
      headerNote +
      `### Cash Flow & Available Balance\n` +
      `- **Current Available Cash Balance**: **${fmtMoney(cf.availableBalance)}**\n` +
      `- **Total Inflows**: ${fmtMoney(cf.inflowTotal)} | **Total Outflows**: ${fmtMoney(cf.outflowTotal)}\n` +
      `- **Upcoming Scheduled Inflows**: ${fmtMoney(cf.upcomingInflows)} | **Upcoming Scheduled Outflows**: ${fmtMoney(cf.upcomingOutflows)}\n` +
      `- **30-Day Projected Balance**: **${fmtMoney(cf.projectedBalance30d)}**\n` +
      `- **Status**: ${cf.shortageAlert.message}`
    );
  }

  // Total income / total expense / net profit
  if (q.includes('total income') || q.includes('revenue')) {
    return (
      headerNote +
      `### Total Income\n` +
      `- **Cumulative Total Income**: **${fmtMoney(s.totalIncome)}**\n` +
      `- **Current Month (${latestMonth?.label ?? 'Current'}) Income**: ${fmtMoney(s.currentMonthIncome)} (${s.incomeChangePct >= 0 ? '+' : ''}${s.incomeChangePct}% vs prior month)\n` +
      `- **Top Income Stream**: ${analytics.incomeByCategory[0] ? `${analytics.incomeByCategory[0].category} (${fmtMoney(analytics.incomeByCategory[0].amount)})` : 'N/A'}`
    );
  }

  if (q.includes('total expense') || q.includes('spending')) {
    return (
      headerNote +
      `### Total Expenses\n` +
      `- **Cumulative Total Expenses**: **${fmtMoney(s.totalExpense)}**\n` +
      `- **Current Month (${latestMonth?.label ?? 'Current'}) Expenses**: ${fmtMoney(s.currentMonthExpense)} (${s.expenseChangePct >= 0 ? '+' : ''}${s.expenseChangePct}% vs prior month)\n` +
      `- **Highest Spending Category**: ${s.highestExpenseCategory ? `${s.highestExpenseCategory.category} (${fmtMoney(s.highestExpenseCategory.amount)})` : 'N/A'}`
    );
  }

  // General snapshot fallback
  return (
    headerNote +
    `### SmartCash AI Ledger Snapshot\n` +
    `- **Total Income**: ${fmtMoney(s.totalIncome)}\n` +
    `- **Total Expenses**: ${fmtMoney(s.totalExpense)}\n` +
    `- **Net Profit**: **${fmtMoney(s.netProfit)}** (${s.profitMargin}% profit margin)\n` +
    `- **Available Cash Balance**: ${fmtMoney(analytics.cashFlow.availableBalance)}\n` +
    `- **Highest Expense Category**: ${s.highestExpenseCategory ? `${s.highestExpenseCategory.category} (${fmtMoney(s.highestExpenseCategory.amount)}, ${s.highestExpenseCategory.percentage}%)` : 'N/A'}\n` +
    `- **Latest Month (${latestMonth?.label ?? 'Current'}) Profit**: ${fmtMoney(s.currentMonthProfit)}\n` +
    `- **Next Month Forecast (${analytics.predictions.nextMonth.label})**: ${fmtMoney(analytics.predictions.nextMonth.predictedProfit)}\n` +
    `- **Business Health Score**: ${analytics.healthScore.overallScore}/100 (Grade ${analytics.healthScore.grade})`
  );
}

export async function askFinancialAssistant(
  question: string,
  analytics: DashboardAnalytics,
  transactions: Transaction[],
  history: Array<{ role: 'user' | 'assistant'; content: string }>
): Promise<{ reply: string; mode: 'gemini' | 'local_fallback'; note?: string }> {
  const ai = createAiClient();

  if (!ai) {
    return {
      reply: answerWithLocalCalculator(
        question,
        analytics,
        transactions,
        'GEMINI_API_KEY is not configured in environment variables'
      ),
      mode: 'local_fallback',
      note: 'Gemini API key is not configured. Using exact Local Calculation Mode. Set GEMINI_API_KEY in Settings -> Secrets or .env to enable AI narrative reasoning.',
    };
  }

  const financialContext = {
    summary: analytics.summary,
    monthlyTrends: analytics.monthlyTrends,
    expenseByCategory: analytics.expenseByCategory,
    incomeByCategory: analytics.incomeByCategory,
    unusualAlerts: analytics.unusualAlerts.slice(0, 6),
    predictions: analytics.predictions,
    cashFlow: analytics.cashFlow,
    healthScore: {
      overallScore: analytics.healthScore.overallScore,
      grade: analytics.healthScore.grade,
      profitabilityScore: analytics.healthScore.profitabilityScore,
      cashFlowStabilityScore: analytics.healthScore.cashFlowStabilityScore,
      expenseControlScore: analytics.healthScore.expenseControlScore,
      revenueConsistencyScore: analytics.healthScore.revenueConsistencyScore,
    },
    recentTransactions: transactions.slice(0, 25).map((t) => ({
      id: t.id,
      date: t.date,
      type: t.type,
      description: t.description,
      vendor: t.vendor,
      category: t.category,
      amount: t.amount,
      invoice_number: t.invoice_number,
    })),
  };

  const recentHistory = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const systemInstruction = `You are SmartCash AI Finance Assistant, a senior CFO and financial analyst.
CRITICAL GROUNDING RULES:
1. Every number, total, date, vendor, category, and forecast MUST come strictly from the verified database metrics provided in the JSON context below.
2. NEVER invent, estimate, or hallucinate transactions or figures not present in the context.
3. Clearly label any forward-looking figures as forecasts/predictions based on the historical regression data.
4. Format answers clearly using concise Markdown headings, bullet points, and bold dollar figures so a business owner can scan them in seconds.
5. Keep your response concise, practical, and directly focused on the user's question.`;

  const prompt = `Verified Business Financial Context (JSON):
${JSON.stringify(financialContext, null, 2)}

${recentHistory ? `Recent Conversation:\n${recentHistory}\n\n` : ''}Current User Question: ${question}`;

  const modelsToTry = ['gemini-4-hydrogen', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  let lastErr: unknown = null;

  for (let attempt = 0; attempt < modelsToTry.length; attempt++) {
    const model = modelsToTry[attempt];
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction,
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Gemini request timed out after 18s')), 18000)
        ),
      ]);

      const text = (response.text ?? '').trim();
      if (!text) {
        throw new Error('Gemini returned an empty response');
      }

      return { reply: text, mode: 'gemini' };
    } catch (err) {
      lastErr = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      const isAuthErr =
        errMsg.includes('API_KEY_INVALID') || errMsg.includes('401') || errMsg.includes('403');
      if (isAuthErr) break;
      if (attempt < modelsToTry.length - 1) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }
  }

  const errMsg = lastErr instanceof Error ? lastErr.message : String(lastErr);
  console.warn('Gemini assistant call failed, switching to Local Calculation Mode:', errMsg);

  let friendlyReason = 'Gemini AI is temporarily unavailable';
  if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('401') || errMsg.includes('403')) {
    friendlyReason = 'Gemini API authentication failed — check GEMINI_API_KEY in Settings -> Secrets';
  } else if (errMsg.includes('429') || errMsg.includes('RESOURCE_EXHAUSTED')) {
    friendlyReason = 'Gemini API rate limit reached';
  } else if (errMsg.includes('503') || errMsg.includes('UNAVAILABLE')) {
    friendlyReason = 'Gemini service is temporarily experiencing high demand';
  } else if (errMsg.includes('timed out')) {
    friendlyReason = 'Gemini API request timed out';
  }

  return {
    reply: answerWithLocalCalculator(question, analytics, transactions, friendlyReason),
    mode: 'local_fallback',
    note: friendlyReason,
  };
}

export async function categorizeWithAI(
  description: string,
  vendor: string,
  type: 'income' | 'expense'
): Promise<{ category: string; method: 'gemini' | 'rule_engine' }> {
  const deterministic = categorizeTransactionText(description, vendor, type);
  const ai = createAiClient();
  if (!ai) {
    return { category: deterministic, method: 'rule_engine' };
  }

  const allowed =
    type === 'income'
      ? ['Client Retainers', 'Product Subscriptions', 'Consulting & Services', 'Product Sales', 'Other Income']
      : [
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

  try {
    const res = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Pick the single best category from this list: ${allowed.join(', ')}.\nType: ${type}\nVendor: ${vendor}\nDescription: ${description}\nReturn ONLY the exact category name.`,
      }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 8000)),
    ]);

    const candidate = (res.text ?? '').trim();
    const matched = allowed.find((c) => c.toLowerCase() === candidate.toLowerCase());
    if (matched) {
      return { category: matched, method: 'gemini' };
    }
  } catch {
    // Graceful fallback to deterministic rule engine
  }

  return { category: deterministic, method: 'rule_engine' };
}
