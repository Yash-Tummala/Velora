import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { Activity } from "lucide-react";
import ChartTooltip, { formatCompactINR } from "./ChartTooltip";

export default function CashFlowChart({ data = [], inverted = false }) {
  const hasAnyValues = data.some((d) => d.income > 0 || d.expenses > 0 || d.savings !== 0);
  const tickColor = inverted ? "rgba(255,255,255,0.82)" : "var(--muted)";
  const gridColor = inverted ? "rgba(255,255,255,0.16)" : "var(--border)";
  const strokeColor = inverted ? "#ffffff" : "#54d5e8";
  const gradId = inverted ? "cashFlowGradInverted" : "cashFlowGrad";

  if (!hasAnyValues) {
    return (
      <div className={`empty-state chart-empty ${inverted ? "mp-inverted-empty" : ""}`}>
        <div className="empty-icon muted">
          <Activity size={22} />
        </div>
        <h3>No monthly savings trend yet</h3>
        <p>Your net monthly savings (income minus net expenses) will plot here across the last 6 months.</p>
      </div>
    );
  }

  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height={235}>
        <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={strokeColor} stopOpacity={inverted ? 0.36 : 0.35} />
              <stop offset="95%" stopColor={strokeColor} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
          <XAxis
            dataKey="month"
            tick={{ fill: tickColor, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tickFormatter={formatCompactINR}
            tick={{ fill: tickColor, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={58}
          />
          <ReferenceLine y={0} stroke={inverted ? "rgba(255,255,255,0.38)" : "var(--subtle)"} strokeDasharray="2 2" />
          <Tooltip content={<ChartTooltip />} />
          <Area
            type="monotone"
            dataKey="savings"
            name="Net cash flow"
            stroke={strokeColor}
            strokeWidth={2.5}
            fill={`url(#${gradId})`}
            activeDot={{ r: 5, fill: strokeColor }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
