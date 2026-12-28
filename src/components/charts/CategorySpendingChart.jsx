import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { PieChart as PieIcon } from "lucide-react";
import { formatCurrency } from "../../utils/format";

function CategoryTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const item = payload[0].payload;
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-row">
        <span className="chart-tooltip-label">
          <i style={{ background: item.color }} />
          {item.name}
        </span>
        <strong>{formatCurrency(item.amount)}</strong>
      </div>
      <div className="chart-tooltip-sub">{item.share.toFixed(1)}% of monthly spend</div>
    </div>
  );
}

export default function CategorySpendingChart({ data = [], monthLabel }) {
  const total = data.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  if (!data.length) {
    return (
      <div className="empty-state chart-empty">
        <div className="empty-icon muted">
          <PieIcon size={22} />
        </div>
        <h3>No spending recorded</h3>
        <p>Category spending for {monthLabel} will appear once you add an expense or card purchase.</p>
      </div>
    );
  }

  return (
    <div className="donut-layout">
      <div className="donut-wrapper">
        <ResponsiveContainer width="100%" height={220}>
          <PieChart>
            <Pie
              data={data}
              dataKey="amount"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={62}
              outerRadius={92}
              paddingAngle={2}
              stroke="none"
            >
              {data.map((entry) => (
                <Cell key={entry.id} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip content={<CategoryTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center">
          <span>Net spent</span>
          <strong>{formatCurrency(total)}</strong>
        </div>
      </div>

      <div className="donut-legend">
        {data.slice(0, 6).map((item) => (
          <div className="donut-legend-row" key={item.id}>
            <span className="donut-legend-name">
              <i style={{ background: item.color }} />
              {item.name}
            </span>
            <span className="donut-legend-value">
              <strong>{formatCurrency(item.amount)}</strong>
              <small>{item.share.toFixed(0)}%</small>
            </span>
          </div>
        ))}
        {data.length > 6 && (
          <div className="donut-legend-more">+{data.length - 6} more categories</div>
        )}
      </div>
    </div>
  );
}
