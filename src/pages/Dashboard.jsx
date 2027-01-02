import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { computeGoalSavedAmount, useApp } from "../context/AppContext";
import TransactionModal from "../components/transactions/TransactionModal";
import AdBanner from "../components/ads/AdBanner";
import { computeMonthlySeries } from "../features/finance/analytics";
import { computeCashFlowForecast } from "../features/finance/cashFlowForecast";
import {
  formatCurrency,
  formatDateGroupLabel,
  formatMonthLabel,
  formatSignedCurrency,
  getCurrentMonthISO,
  getGreeting
} from "../utils/format";
import { computeBudgetProgress, computeMonthlySummary, sortTransactions } from "../utils/ledger";
import { useAnimatedNumber } from "../hooks/useAnimatedNumber";
import "../styles/overview.css";

function RingIndicator({ percent = 0, label, valueText, sub, to }) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const r = 32;
  const c = 2 * Math.PI * r;
  const dash = `${(clamped / 100) * c} ${c}`;

  return (
    <Link to={to} className="ov-ring-card">
      <div className="ov-ring-box">
        <svg viewBox="0 0 78 78" aria-hidden="true">
          <circle className="ov-ring-track" cx="39" cy="39" r={r} />
          <circle className="ov-ring-fill" cx="39" cy="39" r={r} strokeDasharray={dash} />
        </svg>
        <span className="ov-ring-val">{valueText}</span>
      </div>
      <strong>{label}</strong>
      <small>{sub}</small>
    </Link>
  );
}

function getLast7Days() {
  const days = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-IN", { weekday: "short" }).slice(0, 2);
    const fullDate = d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
    days.push({ iso, label, fullDate });
  }
  return days;
}

export default function Dashboard() {
  const {
    state,
    dbReady,
    dbError,
    accountBalances,
    netWorthSnapshot,
    addTransaction,
    addCategory
  } = useApp();

  const [showTxModal, setShowTxModal] = useState(false);

  const monthKey = getCurrentMonthISO();
  const monthLabel = formatMonthLabel(monthKey);

  const monthlySummary = useMemo(
    () => computeMonthlySummary(state.transactions, monthKey),
    [state.transactions, monthKey]
  );

  const monthlySeries = useMemo(
    () => computeMonthlySeries(state.transactions, 6),
    [state.transactions]
  );

  const availableBalances = netWorthSnapshot?.liquidAssets ?? 0;
  const heldForFriends = netWorthSnapshot?.heldForFriends ?? 0;
  const myMoney = netWorthSnapshot?.myLiquidSavings ?? availableBalances;
  const animatedMyMoney = useAnimatedNumber(myMoney, 520);

  const forecast = useMemo(
    () =>
      computeCashFlowForecast({
        currentAvailable: myMoney,
        recurringSchedules: state.recurringSchedules,
        horizonDays: 30
      }),
    [myMoney, state.recurringSchedules]
  );

  // Simple percentages for the semi-circular hero arc & 3 ring indicators
  const savingsPct =
    monthlySummary.income > 0
      ? Math.max(0, Math.min(100, Math.round((monthlySummary.netSavings / monthlySummary.income) * 100)))
      : 0;

  const arcLength = Math.PI * 116; // semi-circle radius 116
  const arcDash = `${(savingsPct / 100) * arcLength} ${arcLength}`;

  const monthBudgets = useMemo(
    () =>
      state.budgets
        .filter((b) => b.periodType === "monthly" && b.month === monthKey)
        .map((b) => computeBudgetProgress(b, state.transactions)),
    [state.budgets, state.transactions, monthKey]
  );

  const totalBudgetLimit = monthBudgets.reduce((sum, p) => sum + (p.limit || 0), 0);
  const totalBudgetSpent = monthBudgets.reduce((sum, p) => sum + (p.spent || 0), 0);
  const budgetPct = totalBudgetLimit > 0 ? Math.min(100, Math.round((totalBudgetSpent / totalBudgetLimit) * 100)) : 0;

  const totalGoalTarget = state.goals.reduce((sum, g) => sum + (Number(g.targetAmount) || 0), 0);
  const totalGoalSaved = state.goals.reduce((sum, g) => sum + computeGoalSavedAmount(g), 0);
  const goalPct = totalGoalTarget > 0 ? Math.min(100, Math.round((totalGoalSaved / totalGoalTarget) * 100)) : 0;

  const safePct = myMoney > 0 ? Math.min(100, Math.round((forecast.safeToSpend / myMoney) * 100)) : 0;

  // Max value for the clean 6-month vertical bar chart
  const maxBarValue = useMemo(() => {
    const peak = monthlySeries.reduce((m, item) => Math.max(m, item.income || 0, item.expenses || 0), 0);
    return peak > 0 ? peak : 1;
  }, [monthlySeries]);

  // 7-day dot matrix: mint dot = no money spent (calm day), grey dot = money went out
  const sevenDays = useMemo(() => {
    const byDay = new Map();
    for (const tx of state.transactions) {
      if (tx.type !== "expense" && tx.type !== "credit-purchase") continue;
      if (!tx.date) continue;
      const prev = byDay.get(tx.date) || { spent: 0, count: 0 };
      byDay.set(tx.date, {
        spent: prev.spent + (Number(tx.amount) || 0),
        count: prev.count + 1
      });
    }
    return getLast7Days().map((d) => {
      const info = byDay.get(d.iso) || { spent: 0, count: 0 };
      return {
        ...d,
        spent: info.spent,
        count: info.count,
        hasSpend: info.spent > 0
      };
    });
  }, [state.transactions]);

  const recentTransactions = useMemo(
    () => sortTransactions(state.transactions, "date-desc").slice(0, 5),
    [state.transactions]
  );

  const accountMap = useMemo(
    () => new Map(state.accounts.map((a) => [a.id, a.name])),
    [state.accounts]
  );

  return (
    <div className="ov-shell">
      {dbError && <div className="alert error">{dbError}</div>}
      {!dbReady && !dbError && <div className="alert">Opening your ledger…</div>}

      {/* Focused Single-Job Header */}
      <header className="ov-header">
        <span className="ov-eyebrow">{monthLabel} · OVERVIEW</span>
        <h1>{getGreeting()} here is your money.</h1>
        <p>One simple view of what is really yours, what came in, and what went out.</p>
      </header>

      {/* Rule 5: Main Semi-Circular Progress Arc Hero */}
      <section className="ov-card ov-hero" aria-label="Money that is really yours">
        <span className="ov-hero-label">Money that is yours</span>

        <div className="ov-arc-wrap">
          <svg className="ov-arc-svg" viewBox="0 0 280 154" aria-hidden="true">
            <path className="ov-arc-track" d="M 24 140 A 116 116 0 0 1 256 140" />
            <path
              className="ov-arc-fill"
              d="M 24 140 A 116 116 0 0 1 256 140"
              strokeDasharray={arcDash}
            />
          </svg>
          <div className="ov-arc-center">
            <strong className="ov-hero-amount">{formatCurrency(animatedMyMoney)}</strong>
            <span className="ov-hero-pct">
              {monthlySummary.income > 0 ? `${savingsPct}% saved this month` : "Ready to track"}
            </span>
          </div>
        </div>

        <p className="ov-hero-sub">
          {state.accounts.length === 0
            ? "Add your first bank account or cash wallet below to begin."
            : heldForFriends > 0
              ? `Bank ${formatCurrency(availableBalances)} minus ${formatCurrency(heldForFriends)} held for friends`
              : `Net worth ${formatCurrency(netWorthSnapshot?.netWorth ?? myMoney)}`}
        </p>

        <div className="ov-hero-meta">
          <div className="ov-meta-item is-accent">
            <span>Money in</span>
            <strong>+{formatCurrency(monthlySummary.income)}</strong>
          </div>
          <div className="ov-meta-item">
            <span>Money out</span>
            <strong>{formatCurrency(monthlySummary.expenses)}</strong>
          </div>
          <div className="ov-meta-item">
            <span>Friends&apos; money</span>
            <strong>{formatCurrency(heldForFriends)}</strong>
          </div>
        </div>
      </section>

      {/* Rule 5: Secondary Ring Indicators */}
      <section className="ov-rings-grid" aria-label="Progress rings">
        <RingIndicator
          to="/calendar"
          percent={safePct}
          valueText={`${safePct}%`}
          label="Safe for 30 days"
          sub={formatCurrency(forecast.safeToSpend)}
        />
        <RingIndicator
          to="/budgets"
          percent={budgetPct}
          valueText={totalBudgetLimit > 0 ? `${budgetPct}%` : "—"}
          label="Budget used"
          sub={
            totalBudgetLimit > 0
              ? `${formatCurrency(totalBudgetSpent)} of ${formatCurrency(totalBudgetLimit)}`
              : "Set a monthly limit"
          }
        />
        <RingIndicator
          to="/goals"
          percent={goalPct}
          valueText={totalGoalTarget > 0 ? `${goalPct}%` : "—"}
          label="Savings goals"
          sub={
            totalGoalTarget > 0
              ? `${formatCurrency(totalGoalSaved)} saved`
              : "Pick a goal to save for"
          }
        />
      </section>

      {/* Rule 5: 6-Month Bar Chart (interactive hover tooltip + click to open Reports) */}
      <section className="ov-card" aria-label="6 month trend">
        <div className="ov-section-head">
          <h2>Last 6 months</h2>
          <div className="ov-bar-legend">
            <span><i className="in" />In</span>
            <span><i className="out" />Out</span>
            <Link to="/reports" className="ov-section-link">
              Reports <ArrowRight size={13} />
            </Link>
          </div>
        </div>
        <div className="ov-bars">
          {monthlySeries.map((item) => {
            const inH = Math.max(4, Math.round(((item.income || 0) / maxBarValue) * 100));
            const outH = Math.max(4, Math.round(((item.expenses || 0) / maxBarValue) * 100));
            return (
              <Link
                to="/reports"
                className="ov-bar-col ov-interactive-item"
                key={item.monthKey}
                aria-label={`${item.fullLabel}: In ${formatCurrency(item.income)}, Out ${formatCurrency(item.expenses)}`}
              >
                <div className="ov-hover-tip" role="tooltip">
                  <strong>{item.fullLabel}</strong>
                  <span className="tip-in">In +{formatCurrency(item.income)}</span>
                  <span>Out {formatCurrency(item.expenses)}</span>
                  <span className="tip-net">Net {formatSignedCurrency(item.savings)}</span>
                </div>
                <div className="ov-bar-pair">
                  <div className="ov-bar in" style={{ height: `${item.income > 0 ? inH : 4}%` }} />
                  <div className="ov-bar out" style={{ height: `${item.expenses > 0 ? outH : 4}%` }} />
                </div>
                <span className="ov-axis-label">{item.month}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Rule 5: 7-Day Dot Matrix (interactive hover tooltip + click to open Transactions) */}
      <section className="ov-card" aria-label="Last 7 days">
        <div className="ov-section-head">
          <h2>Last 7 days</h2>
          <span className="ov-eyebrow">Green dot = no spending day</span>
        </div>
        <div className="ov-dots-row">
          {sevenDays.map((day) => (
            <Link
              to={`/transactions?date=${day.iso}`}
              className="ov-day-dot ov-interactive-item"
              key={day.iso}
              aria-label={`${day.fullDate}: ${day.hasSpend ? `${formatCurrency(day.spent)} spent` : "No spending day"}`}
            >
              <div className="ov-hover-tip" role="tooltip">
                <strong>{day.fullDate}</strong>
                <span className={day.hasSpend ? "" : "tip-in"}>
                  {day.hasSpend
                    ? `${formatCurrency(day.spent)} spent (${day.count})`
                    : "No spending day"}
                </span>
              </div>
              <span className={`ov-day-circle ${day.hasSpend ? "" : "calm"}`} />
              <small>{day.label}</small>
              <span className={`ov-day-amt ${day.hasSpend ? "" : "is-calm"}`}>
                {day.hasSpend ? formatCurrency(day.spent).replace(/\.00$/, "") : "₹0"}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Clean Recent Activity (max 5 rows) */}
      <section className="ov-card" aria-label="Recent activity">
        <div className="ov-section-head">
          <h2>Recent activity</h2>
          <Link to="/transactions" className="ov-section-link">
            See all <ArrowRight size={14} />
          </Link>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="ov-empty">
            No transactions yet — tap the green button below to add your first one.
          </div>
        ) : (
          <div className="ov-tx-list">
            {recentTransactions.map((tx) => {
              const isIn =
                tx.type === "income" ||
                tx.type === "refund" ||
                tx.type === "reimbursement" ||
                tx.type === "lending-repayment" ||
                tx.type === "custodial-deposit";
              const Icon = isIn ? ArrowDownLeft : ArrowUpRight;
              return (
                <div className="ov-tx-row" key={tx.id}>
                  <div className={`ov-tx-icon ${isIn ? "is-in" : ""}`}>
                    <Icon size={16} />
                  </div>
                  <div className="ov-tx-info">
                    <strong>{tx.title || tx.type}</strong>
                    <span>
                      {accountMap.get(tx.accountId) || "Account"} · {formatDateGroupLabel(tx.date)}
                    </span>
                  </div>
                  <strong className={`ov-tx-amt ${isIn ? "is-in" : ""}`}>
                    {isIn ? "+" : "−"}
                    {formatCurrency(tx.amount)}
                  </strong>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <nav className="ov-quick-links" aria-label="Explore more">
        <Link to="/accounts">Accounts</Link>
        <Link to="/credit-cards">Credit cards</Link>
        <Link to="/friends-savings">Friends&apos; money</Link>
        <Link to="/splits">Split bills</Link>
        <Link to="/investments">Investments</Link>
        <Link to="/reports">Reports &amp; PDF</Link>
      </nav>

      <AdBanner />

      {/* Rule 6: Primary CTA Anchored in the Natural Thumb Zone */}
      <div className="ov-thumb-bar">
        {state.accounts.length === 0 ? (
          <Link to="/accounts" className="ov-thumb-btn">
            <Plus size={19} strokeWidth={2.4} />
            Add your first account
          </Link>
        ) : (
          <button
            type="button"
            className="ov-thumb-btn"
            onClick={() => setShowTxModal(true)}
            disabled={!dbReady}
          >
            <Plus size={19} strokeWidth={2.4} />
            Add transaction
          </button>
        )}
      </div>

      {showTxModal && (
        <TransactionModal
          accounts={state.accounts}
          transactions={state.transactions}
          categories={state.categories}
          accountBalances={accountBalances}
          friendSavings={state.friendSavings}
          onSave={addTransaction}
          onQuickAddCategory={addCategory}
          onClose={() => setShowTxModal(false)}
        />
      )}
    </div>
  );
}
