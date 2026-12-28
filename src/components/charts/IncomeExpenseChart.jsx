import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import { BarChart3 } from "lucide-react";
import ChartTooltip, { formatCompactINR } from "./ChartTooltip";

export default function IncomeExpenseChart({ data = [], inverted = false }) {
  const hasAnyValues = data.some((d) => d.income > 0 || d.expenses > 0);
  const tickColor = inverted ? "rgba(255,255,255,0.82)" : "var(--muted)";
  const gridColor = inverted ? "rgba(255,255,255,0.16)" : "var(--border)";
  const incomeFill = inverted ? "rgba(255,255,255,0.9)" : "#4bd6a0";
  const expenseFill = inverted ? "rgba(255,190,215,0.52)" : "#f5ad72";

  if (!hasAnyValues) {
    return (
      <div className={`empty-state chart-empty ${inverted ? "mp-inverted-empty" : ""}`}>
        <div className="empty-icon muted">
          <BarChart3 size={22} />
        </div>
        <h3>No cash flow history yet</h3>
        <p>Record income and expenses to compare your monthly totals. Transfers and card repayments are excluded automatically.</p>
      </div>
    );
  }

  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height={235}>
        <BarChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }} barGap={6}>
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
          <Tooltip
            content={<ChartTooltip />}
            cursor={{ fill: inverted ? "rgba(255,255,255,0.08)" : "rgba(155,130,255,0.06)" }}
          />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: "11px", color: tickColor, paddingTop: "6px" }}
          />
          <Bar dataKey="income" name="Income" fill={incomeFill} radius={[7, 7, 0, 0]} maxBarSize={26} />
          <Bar dataKey="expenses" name="Expenses" fill={expenseFill} radius={[7, 7, 0, 0]} maxBarSize={26} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
