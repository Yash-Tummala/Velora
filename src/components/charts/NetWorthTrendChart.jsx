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
import { TrendingUp } from "lucide-react";
import ChartTooltip, { formatCompactINR } from "./ChartTooltip";

export default function NetWorthTrendChart({ data = [] }) {
  const hasAnyData = data.some((d) => d.hasData);

  if (!hasAnyData) {
    return (
      <div className="empty-state chart-empty">
        <div className="empty-icon muted">
          <TrendingUp size={22} />
        </div>
        <h3>No net worth trend yet</h3>
        <p>Add your accounts and opening balances to track your assets, liabilities and net worth over time.</p>
      </div>
    );
  }

  return (
    <div className="chart-box">
      <ResponsiveContainer width="100%" height={225}>
        <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="netWorthGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#9b82ff" stopOpacity={0.38} />
              <stop offset="95%" stopColor="#9b82ff" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="month"
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tickFormatter={formatCompactINR}
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={58}
          />
          <ReferenceLine y={0} stroke="var(--subtle)" strokeDasharray="2 2" />
          <Tooltip content={<ChartTooltip />} />
          <Area
            type="monotone"
            dataKey="netWorth"
            name="Net worth"
            stroke="#9b82ff"
            strokeWidth={2.4}
            fill="url(#netWorthGrad)"
            activeDot={{ r: 5 }}
          />
          <Area
            type="monotone"
            dataKey="assets"
            name="Assets"
            stroke="#4bd6a0"
            strokeWidth={1.5}
            strokeDasharray="4 3"
            fill="none"
          />
          <Area
            type="monotone"
            dataKey="liabilities"
            name="Liabilities"
            stroke="#f5ad72"
            strokeWidth={1.5}
            strokeDasharray="4 3"
            fill="none"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
