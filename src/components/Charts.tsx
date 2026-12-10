import { useState } from 'react';
import { motion } from 'motion/react';
import type {
  CategoryBreakdown,
  MonthlyMetric,
  ProfitPredictionMonth,
} from '../types/finance';

function fmtCompact(v: number): string {
  const abs = Math.abs(v);
  if (abs >= 1_000_000) return `${v < 0 ? '-' : ''}$${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${v < 0 ? '-' : ''}$${(abs / 1_000).toFixed(1)}k`;
  return `${v < 0 ? '-' : ''}$${abs.toFixed(0)}`;
}

export function RevenueExpenseTrendChart({
  data,
  forecast = [],
  showForecast = false,
}: {
  data: MonthlyMetric[];
  forecast?: ProfitPredictionMonth[];
  showForecast?: boolean;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const combined = [
    ...data.map((d) => ({
      label: d.label,
      income: d.income,
      expense: d.expense,
      profit: d.profit,
      isForecast: false,
    })),
    ...(showForecast
      ? forecast.map((f) => ({
          label: `${f.label} (Est.)`,
          income: f.predictedIncome,
          expense: f.predictedExpense,
          profit: f.predictedProfit,
          isForecast: true,
        }))
      : []),
  ];

  if (combined.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-sm text-slate-400">
        Add transactions to visualize monthly revenue and expense trends.
      </div>
    );
  }

  const width = 760;
  const height = 270;
  const padL = 56;
  const padR = 20;
  const padT = 20;
  const padB = 38;
  const chartW = width - padL - padR;
  const chartH = height - padT - padB;

  const maxVal = Math.max(
    1000,
    ...combined.flatMap((d) => [d.income, d.expense, Math.abs(d.profit)])
  );
  const yMax = Math.ceil((maxVal * 1.15) / 1000) * 1000;

  const slotW = chartW / Math.max(1, combined.length);
  const barW = Math.min(22, Math.max(10, slotW * 0.26));

  const yPos = (val: number) => padT + chartH - (Math.max(0, val) / yMax) * chartH;

  const profitPoints = combined.map((d, i) => {
    const x = padL + i * slotW + slotW / 2;
    const y = yPos(Math.max(0, d.profit));
    return `${x},${y}`;
  });

  const activePoint = hoverIdx !== null ? combined[hoverIdx] : null;

  return (
    <div className="relative w-full">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3 text-xs text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-cyan-400" />
            Income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-violet-500" />
            Expenses
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-emerald-400" />
            Net Profit
          </span>
        </div>
        {activePoint && (
          <div className="text-xs font-mono tabular-nums text-slate-200 bg-slate-900/90 border border-white/10 rounded-md px-2.5 py-1">
            {activePoint.label} · Inc ${activePoint.income.toLocaleString()} · Exp $
            {activePoint.expense.toLocaleString()} · Profit ${activePoint.profit.toLocaleString()}
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible select-none"
        role="img"
        aria-label="Monthly income, expense, and net profit chart"
      >
        <defs>
          <linearGradient id="incGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#0284c7" stopOpacity="0.45" />
          </linearGradient>
          <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a855f7" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#4c1d95" stopOpacity="0.45" />
          </linearGradient>
        </defs>

        {[0, 0.25, 0.5, 0.75, 1].map((t) => {
          const y = padT + chartH * (1 - t);
          return (
            <g key={t}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="rgba(148,163,184,0.12)"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                className="fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {fmtCompact(yMax * t)}
              </text>
            </g>
          );
        })}

        {combined.map((d, i) => {
          const cx = padL + i * slotW + slotW / 2;
          const incY = yPos(d.income);
          const incH = padT + chartH - incY;
          const expY = yPos(d.expense);
          const expH = padT + chartH - expY;
          const isHovered = hoverIdx === i;

          return (
            <g
              key={d.label}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              {isHovered && (
                <rect
                  x={padL + i * slotW + 2}
                  y={padT}
                  width={Math.max(4, slotW - 4)}
                  height={chartH}
                  rx={6}
                  fill="rgba(56,189,248,0.06)"
                />
              )}

              <motion.rect
                initial={{ height: 0, y: padT + chartH }}
                animate={{ height: Math.max(2, incH), y: incY }}
                transition={{ duration: 0.45, delay: i * 0.04 }}
                x={cx - barW - 2}
                width={barW}
                rx={3}
                fill="url(#incGrad)"
                opacity={d.isForecast ? 0.5 : 1}
              />

              <motion.rect
                initial={{ height: 0, y: padT + chartH }}
                animate={{ height: Math.max(2, expH), y: expY }}
                transition={{ duration: 0.45, delay: i * 0.04 + 0.05 }}
                x={cx + 2}
                width={barW}
                rx={3}
                fill="url(#expGrad)"
                opacity={d.isForecast ? 0.5 : 1}
              />

              <text
                x={cx}
                y={height - 12}
                textAnchor="middle"
                className={`text-[10px] font-medium ${
                  d.isForecast ? 'fill-cyan-300' : 'fill-slate-400'
                }`}
              >
                {d.label.replace(/\s+\d{4}/, '')}
              </text>
            </g>
          );
        })}

        {profitPoints.length > 1 && (
          <motion.polyline
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.7 }}
            fill="none"
            stroke="#34d399"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            points={profitPoints.join(' ')}
          />
        )}

        {combined.map((d, i) => {
          const cx = padL + i * slotW + slotW / 2;
          const cy = yPos(Math.max(0, d.profit));
          return (
            <circle
              key={`pt-${d.label}`}
              cx={cx}
              cy={cy}
              r={hoverIdx === i ? 5 : 3.5}
              fill={d.isForecast ? '#050816' : '#34d399'}
              stroke="#34d399"
              strokeWidth={2}
            />
          );
        })}
      </svg>
    </div>
  );
}

const DONUT_COLORS = [
  '#22d3ee',
  '#8b5cf6',
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#6366f1',
  '#14b8a6',
];

export function CategoryDonutChart({
  categories,
  totalLabel,
  totalAmount,
}: {
  categories: CategoryBreakdown[];
  totalLabel: string;
  totalAmount: number;
}) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (categories.length === 0) {
    return (
      <div className="h-56 flex items-center justify-center text-sm text-slate-400">
        No category data available yet.
      </div>
    );
  }

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-5 items-center">
      <div className="relative mx-auto w-[170px] h-[170px] flex items-center justify-center">
        <svg viewBox="0 0 170 170" className="w-full h-full -rotate-90">
          <circle
            cx="85"
            cy="85"
            r={radius}
            fill="none"
            stroke="rgba(148,163,184,0.1)"
            strokeWidth="18"
          />
          {categories.slice(0, 8).map((cat, idx) => {
            const frac = totalAmount > 0 ? cat.amount / totalAmount : 0;
            const dash = frac * circumference;
            const currentOffset = offset;
            offset += dash;
            const color = DONUT_COLORS[idx % DONUT_COLORS.length];

            return (
              <circle
                key={cat.category}
                cx="85"
                cy="85"
                r={radius}
                fill="none"
                stroke={color}
                strokeWidth={hovered === idx ? 22 : 18}
                strokeDasharray={`${Math.max(0, dash - 2)} ${circumference}`}
                strokeDashoffset={-currentOffset}
                className="transition-all duration-200 cursor-pointer"
                onMouseEnter={() => setHovered(idx)}
                onMouseLeave={() => setHovered(null)}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
          <span className="text-[11px] text-slate-400">{totalLabel}</span>
          <span className="text-sm font-bold font-mono tabular-nums text-white mt-0.5">
            {fmtCompact(hovered !== null ? categories[hovered].amount : totalAmount)}
          </span>
        </div>
      </div>

      <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
        {categories.slice(0, 8).map((cat, idx) => (
          <div
            key={cat.category}
            onMouseEnter={() => setHovered(idx)}
            onMouseLeave={() => setHovered(null)}
            className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
              hovered === idx ? 'bg-white/10' : 'hover:bg-white/5'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
              />
              <span className="truncate text-slate-200">{cat.category}</span>
            </div>
            <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums">
              <span className="text-slate-400">{cat.percentage}%</span>
              <span className="text-slate-100 font-medium">
                ${cat.amount.toLocaleString('en-US', { minimumFractionDigits: 0 })}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
