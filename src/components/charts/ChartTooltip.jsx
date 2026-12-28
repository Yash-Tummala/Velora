import { formatCurrency } from "../../utils/format";

export function formatCompactINR(value) {
  const num = Number(value || 0);
  const abs = Math.abs(num);
  const sign = num < 0 ? "-" : "";
  if (abs >= 10000000) return `${sign}₹${(abs / 10000000).toFixed(1)}Cr`;
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  return `${sign}₹${Math.round(abs)}`;
}

export default function ChartTooltip({ active, payload, label, labelKey = "fullLabel" }) {
  if (!active || !payload || payload.length === 0) return null;
  const heading = payload[0]?.payload?.[labelKey] || label;

  return (
    <div className="chart-tooltip">
      {heading && <div className="chart-tooltip-title">{heading}</div>}
      <div className="chart-tooltip-rows">
        {payload.map((entry) => (
          <div className="chart-tooltip-row" key={entry.dataKey || entry.name}>
            <span className="chart-tooltip-label">
              <i style={{ background: entry.color || entry.payload?.color || "#9b82ff" }} />
              {entry.name}
            </span>
            <strong>{formatCurrency(entry.value)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}
