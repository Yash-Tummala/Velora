import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CreditCard,
  HandCoins,
  Plus,
  Target,
  Wallet
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { computeGoalSavedAmount, useApp } from "../context/AppContext";
import TransactionModal from "../components/transactions/TransactionModal";
import CategorySpendingChart from "../components/charts/CategorySpendingChart";
import IncomeExpenseChart from "../components/charts/IncomeExpenseChart";
import CashFlowChart from "../components/charts/CashFlowChart";
import NetWorthTrendChart from "../components/charts/NetWorthTrendChart";
import AdBanner from "../components/ads/AdBanner";
import {
  computeCategoryBreakdown,
  computeMonthlySeries,
  computeNetWorthSeries
} from "../features/finance/analytics";
import { computeCashFlowForecast } from "../features/finance/cashFlowForecast";
import { parseQuickAddText } from "../features/transactions/quickAddParser";
import {
  formatCurrency,
  formatDateGroupLabel,
  formatMonthLabel,
  formatSignedCurrency,
  getCurrentMonthISO,
  getGreeting
} from "../utils/format";
import {
  computeBudgetProgress,
  computeMonthlySummary,
  fromMinorUnits,
  sortTransactions,
  toMinorUnits
} from "../utils/ledger";

function useLiveClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export default function Dashboard() {
  const {
    state,
    dbReady,
    dbError,
    accountBalances,
    portfolioTotals,
    netWorthSnapshot,
    addTransaction,
    addCategory
  } = useApp();

  const navigate = useNavigate();
  const now = useLiveClock();
  const [online, setOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const [showTxModal, setShowTxModal] = useState(false);
  const [quickInput, setQuickInput] = useState("");
  const [initialDraft, setInitialDraft] = useState(null);
  const [flowMode, setFlowMode] = useState("cashflow"); // "cashflow" | "compare"

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const monthKey = getCurrentMonthISO();
  const monthLabel = formatMonthLabel(monthKey);

  const dateLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("en-IN", {
        weekday: "long",
        day: "numeric",
        month: "short"
      }).format(now),
    [now]
  );

  const clockLabel = useMemo(
    () =>
      new Intl.DateTimeFormat("en-IN", {
        hour: "2-digit",
        minute: "2-digit"
      }).format(now),
    [now]
  );

  const monthlySummary = useMemo(
    () => computeMonthlySummary(state.transactions, monthKey),
    [state.transactions, monthKey]
  );

  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(state.transactions, state.categories, monthKey),
    [state.transactions, state.categories, monthKey]
  );

  const monthlySeries = useMemo(
    () => computeMonthlySeries(state.transactions, 6),
    [state.transactions]
  );

  const netWorthSeries = useMemo(
    () => computeNetWorthSeries(state.accounts, state.transactions, 6),
    [state.accounts, state.transactions]
  );

  const activeAccounts = useMemo(
    () =>
      state.accounts
        .filter((a) => a.status === "active")
        .sort((a, b) => a.name.localeCompare(b.name)),
    [state.accounts]
  );

  const categoryMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c])),
    [state.categories]
  );

  const accountMap = useMemo(
    () => new Map(state.accounts.map((a) => [a.id, a])),
    [state.accounts]
  );

  const recentTransactions = useMemo(
    () => sortTransactions(state.transactions, "date-desc").slice(0, 6),
    [state.transactions]
  );

  const monthBudgets = useMemo(
    () =>
      state.budgets
        .filter((b) => b.periodType === "monthly" && b.month === monthKey)
        .map((b) => ({
          budget: b,
          progress: computeBudgetProgress(b, state.transactions),
          category: b.categoryId ? categoryMap.get(b.categoryId) : null
        })),
    [state.budgets, state.transactions, monthKey, categoryMap]
  );

  const totalAssets = netWorthSnapshot?.totalAssets ?? portfolioTotals.activeNetBalance;
  const totalLiabilities = netWorthSnapshot?.totalLiabilities ?? 0;
  const netWorth = netWorthSnapshot?.netWorth ?? portfolioTotals.activeNetBalance;
  const availableBalances = netWorthSnapshot?.liquidAssets ?? 0;
  const heldForFriends = netWorthSnapshot?.heldForFriends ?? 0;
  const myMoney = netWorthSnapshot?.myLiquidSavings ?? availableBalances;
  const receivables = netWorthSnapshot?.receivables ?? 0;
  const loanLiabilities = netWorthSnapshot?.loanLiabilities ?? 0;

  const savingsRate =
    monthlySummary.income > 0
      ? Math.round((monthlySummary.netSavings / monthlySummary.income) * 100)
      : null;

  // Progress ring percentage: clamped 0..100 for savings rate
  const ringPct = savingsRate !== null ? Math.max(0, Math.min(100, savingsRate)) : 0;
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDash = `${(ringPct / 100) * ringCircumference} ${ringCircumference}`;

  function handleQuickAddSubmit(event) {
    event.preventDefault();
    if (state.accounts.length === 0) {
      navigate("/accounts");
      return;
    }
    const parsed = parseQuickAddText(quickInput, state.categories);
    setInitialDraft(parsed);
    setShowTxModal(true);
    setQuickInput("");
  }

  function openBlankTransactionModal() {
    setInitialDraft(null);
    setShowTxModal(true);
  }

  const overspentCount = monthBudgets.filter((x) => x.progress.isOverspent).length;

  const forecast = useMemo(
    () =>
      computeCashFlowForecast({
        currentAvailable: myMoney,
        recurringSchedules: state.recurringSchedules,
        horizonDays: 30
      }),
    [myMoney, state.recurringSchedules]
  );

  return (
    <div className="page-stack">
      {dbError && <div className="alert error">{dbError}</div>}
      {!dbReady && !dbError && <div className="alert">Opening your private local database…</div>}

      {/* Money Planner Bento Board */}
      <section className="mp-board">
        {/* Editorial Greeting + Quick-Add Pill Bar */}
        <header className="mp-hello">
          <div className="mp-date-row">
            <span>{dateLabel}</span>
            <span className={`mp-clock ${online ? "" : "offline"}`}>
              <i />
              {clockLabel} · {online ? "Local" : "Offline"}
            </span>
          </div>
          <h1>
            {getGreeting()}
            <em>
              {state.accounts.length === 0
                ? "start with your first account."
                : "every rupee in focus."}
            </em>
          </h1>
          <p className="mp-hello-sub">
            Live net worth, cash flow, and budgets calculated strictly from your private local ledger.
          </p>

          <form className="mp-quick-add" onSubmit={handleQuickAddSubmit}>
            <input
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder={
                state.accounts.length === 0
                  ? "Add an account first to record entries"
                  : 'Quick add: "coffee 150" or "salary 45000"'
              }
              aria-label="Quick add transaction"
            />
            {state.accounts.length > 0 ? (
              <button type="submit" className="mp-quick-add-btn" disabled={!dbReady}>
                <Plus size={16} /> Add
              </button>
            ) : (
              <Link className="mp-quick-add-btn" to="/accounts">
                <Plus size={16} /> Account
              </Link>
            )}
          </form>
          <span className="mp-quick-hint">
            Opens the validated form pre-filled — nothing is saved until you confirm.
          </span>
        </header>

        {/* Cobalt Jewel Hero Card: My Money / Net Worth */}
        <article className="mp-card mp-hero-safe">
          <div className="mp-sweep" aria-hidden="true" />
          <div className="mp-card-top">
            <h2>{heldForFriends > 0 ? "My savings (excl. friends)" : "Available balances"}</h2>
            <span
              className={`mp-tag ${
                myMoney < 0 ? "warn" : state.accounts.length === 0 ? "soft" : ""
              }`}
            >
              {state.accounts.length === 0
                ? "Ready"
                : myMoney < 0
                  ? "Below zero"
                  : heldForFriends > 0
                    ? "Your money only"
                    : `${portfolioTotals.activeCount} active`}
            </span>
          </div>

          <div className="mp-hero-mid">
            <div className="mp-hero-main">
              {(() => {
                const formattedMyMoney = formatCurrency(myMoney);
                const lenClass =
                  formattedMyMoney.length >= 14
                    ? "is-xlong"
                    : formattedMyMoney.length >= 11
                      ? "is-long"
                      : "";
                return (
                  <div className={`mp-dots ${lenClass} ${myMoney < 0 ? "negative" : ""}`}>
                    {formattedMyMoney}
                  </div>
                );
              })()}
              <p className="mp-card-note" style={{ marginTop: 8 }}>
                {state.accounts.length === 0
                  ? "Add a bank account, cash wallet, or card to begin."
                  : heldForFriends > 0
                    ? `Bank ${formatCurrency(availableBalances)} − ${formatCurrency(heldForFriends)} held for friends`
                    : `Net worth: ${formatCurrency(netWorth)} · ${monthLabel}`}
              </p>
            </div>

            <div className="mp-ring" aria-label={`Monthly savings rate ${ringPct}%`}>
              <svg viewBox="0 0 112 112">
                <circle className="ring-track" cx="56" cy="56" r={ringRadius} />
                <circle
                  className="ring-arc"
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  strokeDasharray={ringDash}
                />
              </svg>
              <div className="mp-ring-label">
                <b>{savingsRate !== null ? `${savingsRate}%` : "—"}</b>
                <span>saved</span>
              </div>
            </div>
          </div>

          <dl className="mp-pills">
            <div>
              <dt>Net worth</dt>
              <dd>{formatCurrency(netWorth)}</dd>
            </div>
            <div>
              <dt>Total assets</dt>
              <dd>{formatCurrency(totalAssets)}</dd>
            </div>
            <div>
              <dt>Liabilities</dt>
              <dd>{formatCurrency(totalLiabilities)}</dd>
            </div>
            <div>
              <dt>{heldForFriends > 0 ? "Friends' money" : "Month saved"}</dt>
              <dd>
                {heldForFriends > 0
                  ? formatCurrency(heldForFriends)
                  : formatSignedCurrency(monthlySummary.netSavings)}
              </dd>
            </div>
          </dl>
        </article>

        {/* Deep Teal Jewel Card: Recent Transactions */}
        <article className="mp-card mp-latest-card">
          <div className="mp-glow a" aria-hidden="true" />
          <div className="mp-glow b" aria-hidden="true" />
          <div className="mp-card-top">
            <h2>Recent activity</h2>
            <Link to="/transactions" className="mp-outline-btn">
              View all
            </Link>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="empty-state chart-empty mp-inverted-empty">
              <div className="empty-icon muted">
                <ArrowLeftRight size={22} />
              </div>
              <h3>No activity yet</h3>
              <p>Your recorded transactions will appear here automatically.</p>
              {state.accounts.length > 0 && (
                <button
                  type="button"
                  className="mp-outline-btn"
                  style={{ marginTop: 12 }}
                  onClick={openBlankTransactionModal}
                >
                  <Plus size={14} style={{ verticalAlign: "middle", marginRight: 4 }} />
                  Record transaction
                </button>
              )}
            </div>
          ) : (
            <div className="mp-tx-list">
              {recentTransactions.map((tx) => {
                const isDestinationType = tx.type === "transfer" || tx.type === "credit-repayment";
                const isInflow =
                  tx.type === "income" ||
                  tx.type === "refund" ||
                  tx.type === "reimbursement" ||
                  tx.type === "lending-repayment" ||
                  tx.type === "custodial-deposit";
                const isOutflow = tx.type === "expense" || tx.type === "credit-purchase" || tx.type === "custodial-withdrawal";
                const fromAcc = accountMap.get(tx.accountId);
                const toAcc = accountMap.get(tx.toAccountId);
                const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : null;
                const Icon = isDestinationType
                  ? ArrowLeftRight
                  : isInflow
                    ? ArrowDownLeft
                    : ArrowUpRight;

                const title =
                  tx.title ||
                  (isDestinationType
                    ? `${fromAcc?.name || "Account"} → ${toAcc?.name || "Account"}`
                    : cat?.name || tx.type.replace(/-/g, " "));

                return (
                  <div className="mp-tx-row" key={tx.id}>
                    <div
                      className={`mp-tx-ico ${isInflow ? "income" : isOutflow ? "expense" : "transfer"}`}
                    >
                      <Icon size={16} />
                    </div>
                    <div className="mp-tx-info">
                      <strong>{title}</strong>
                      <small>
                        {isDestinationType
                          ? `${fromAcc?.name || "Account"} → ${toAcc?.name || "Account"}`
                          : fromAcc?.name || "Account"}
                        {" · "}
                        {formatDateGroupLabel(tx.date)}
                      </small>
                    </div>
                    <span className={`mp-tx-amt ${isInflow ? "in" : isOutflow ? "out" : ""}`}>
                      {isInflow
                        ? formatSignedCurrency(tx.amount)
                        : isOutflow
                          ? formatSignedCurrency(-tx.amount)
                          : formatCurrency(tx.amount)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        {/* Berry Magenta Jewel Card: Cash Flow / Income vs Expenses */}
        <article className="mp-card mp-flow-card">
          <div className="mp-glow a" aria-hidden="true" />
          <div className="mp-glow b" aria-hidden="true" />
          <div className="mp-card-top">
            <div>
              <h2>{flowMode === "cashflow" ? "Monthly cash flow" : "Income vs. expenses"}</h2>
              <div className="mp-flow-stats" style={{ marginTop: 4 }}>
                <span>
                  In <b>{formatCurrency(monthlySummary.income)}</b>
                </span>
                <span>
                  Out <b>{formatCurrency(monthlySummary.expenses)}</b>
                </span>
                <span>
                  Net <b>{formatSignedCurrency(monthlySummary.netSavings)}</b>
                </span>
              </div>
            </div>
            <div className="mp-seg" role="group" aria-label="Chart view toggle">
              <button
                type="button"
                className={flowMode === "cashflow" ? "active" : ""}
                aria-pressed={flowMode === "cashflow"}
                onClick={() => setFlowMode("cashflow")}
              >
                Cash flow
              </button>
              <button
                type="button"
                className={flowMode === "compare" ? "active" : ""}
                aria-pressed={flowMode === "compare"}
                onClick={() => setFlowMode("compare")}
              >
                Compare
              </button>
            </div>
          </div>

          {flowMode === "cashflow" ? (
            <CashFlowChart data={monthlySeries} inverted />
          ) : (
            <IncomeExpenseChart data={monthlySeries} inverted />
          )}
        </article>

        {/* Frosted Glass Card: Category Spending & Budget Meters */}
        <article className="mp-card mp-budgets-card">
          <div className="mp-card-top">
            <div>
              <span className="eyebrow">{monthLabel.toUpperCase()}</span>
              <h2>Category spending</h2>
            </div>
            <Link to="/budgets" className="text-link">
              Budgets <ArrowRight size={14} />
            </Link>
          </div>

          <CategorySpendingChart data={categoryBreakdown} monthLabel={monthLabel} />

          {monthBudgets.length > 0 && (
            <div className="mp-mini-meters">
              {monthBudgets.slice(0, 4).map(({ budget, progress, category }) => {
                const label = category?.name || budget.name || "Overall budget";
                const pct = Math.min(100, Math.round(progress.utilization));
                return (
                  <div className="mp-mini-meter" key={budget.id}>
                    <div className="mp-mini-meter-top">
                      <span>{label}</span>
                      <strong className={progress.isOverspent ? "amount-expense" : ""}>
                        {formatCurrency(progress.spent)} / {formatCurrency(progress.limit)}
                      </strong>
                    </div>
                    <div className="progress-track">
                      <div
                        className={`progress-fill ${progress.isOverspent ? "danger" : pct >= 85 ? "warn" : ""}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        {/* Electric Violet Jewel Card: Savings Goals */}
        <article className="mp-card mp-goals-card">
          <div className="mp-card-top">
            <div>
              <h2>Savings goals</h2>
              <p className="mp-card-note">
                {state.goals.length === 0
                  ? "Track targets without double-counting assets."
                  : `${state.goals.length} active ${state.goals.length === 1 ? "goal" : "goals"}`}
              </p>
            </div>
            <Link to="/goals" className="mp-outline-btn">
              Manage
            </Link>
          </div>

          {state.goals.length === 0 ? (
            <div className="empty-state chart-empty mp-inverted-empty" style={{ minHeight: 150 }}>
              <div className="empty-icon muted">
                <Target size={21} />
              </div>
              <h3>No goals yet</h3>
              <p>Create targets for emergencies, travel, gadgets, or big purchases.</p>
            </div>
          ) : (
            <div className="mp-goal-row">
              {state.goals.slice(0, 3).map((goal) => {
                const saved = computeGoalSavedAmount(goal);
                const pct =
                  goal.targetAmount > 0
                    ? Math.min(100, Math.round((saved / goal.targetAmount) * 100))
                    : 0;
                const r = 19;
                const c = 2 * Math.PI * r;
                return (
                  <Link to="/goals" className="mp-goal-tile" key={goal.id}>
                    <div className="mp-goal-ring-mini">
                      <svg viewBox="0 0 46 46">
                        <circle className="tr" cx="23" cy="23" r={r} />
                        <circle
                          className="ar"
                          cx="23"
                          cy="23"
                          r={r}
                          strokeDasharray={`${(pct / 100) * c} ${c}`}
                        />
                      </svg>
                      <span>{pct}%</span>
                    </div>
                    <h3>{goal.name}</h3>
                    <p>
                      {formatCurrency(saved)} / {formatCurrency(goal.targetAmount)}
                    </p>
                  </Link>
                );
              })}
            </div>
          )}
        </article>

        {/* Frosted Glass Card: Net Worth Trend & Accounts */}
        <article className="mp-card mp-networth-card">
          <div className="mp-card-top">
            <div>
              <span className="eyebrow">ASSETS − LIABILITIES</span>
              <h2>Net worth & accounts</h2>
            </div>
            <Link to="/accounts" className="text-link">
              Accounts <ArrowRight size={14} />
            </Link>
          </div>

          <NetWorthTrendChart data={netWorthSeries} />

          {activeAccounts.length > 0 && (
            <div className="account-list" style={{ marginTop: 4 }}>
              {activeAccounts.slice(0, 4).map((account) => {
                const summary = accountBalances.get(account.id);
                const isCard = account.type === "credit-card";
                const rawCurrent = summary
                  ? isCard
                    ? summary.amountOwed
                    : summary.currentBalance
                  : account.openingBalance;
                const friendHeldHere = !isCard
                  ? netWorthSnapshot?.heldByAccount?.get(account.id) || 0
                  : 0;
                const current = !isCard
                  ? Number((rawCurrent - friendHeldHere).toFixed(2))
                  : rawCurrent;
                return (
                  <Link
                    to={`/transactions?account=${encodeURIComponent(account.id)}`}
                    className="account-row interactive"
                    key={account.id}
                  >
                    <div
                      className="account-symbol"
                      style={account.color ? { color: account.color, background: `${account.color}20` } : undefined}
                    >
                      {isCard ? <CreditCard size={17} /> : <Wallet size={17} />}
                    </div>
                    <div className="account-name">
                      <strong>{account.name}</strong>
                      <span>
                        {account.institution} · {account.type.replace("-", " ")}
                      </span>
                    </div>
                    <div className="account-balance-col">
                      <strong
                        className={`account-amount ${isCard ? (current > 0 ? "amount-expense" : "amount-income") : current < 0 ? "amount-expense" : ""}`}
                      >
                        {formatCurrency(current)}
                      </strong>
                      {isCard ? (
                        <span className="delta-flat">Amount owed</span>
                      ) : friendHeldHere > 0 ? (
                        <span className="delta-flat">
                          Excl. {formatCurrency(friendHeldHere)} friends
                        </span>
                      ) : null}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </article>
      </section>

      {/* Secondary Module Status Strip */}
      <section className="widgets-strip">
        <Link to="/budgets" className="widget-card">
          <div className="widget-top">
            <CreditCard size={16} />
            <span>Budget progress</span>
          </div>
          {monthBudgets.length === 0 ? (
            <>
              <strong>None set for {monthLabel}</strong>
              <small>Click to create monthly limits</small>
            </>
          ) : (
            <>
              <strong className={overspentCount > 0 ? "amount-expense" : "amount-income"}>
                {monthBudgets.length} active {overspentCount > 0 ? `· ${overspentCount} over` : "· on track"}
              </strong>
              <small>{monthLabel} spending guardrails</small>
            </>
          )}
        </Link>

        <Link to="/goals" className="widget-card">
          <div className="widget-top">
            <Target size={16} />
            <span>Savings goals</span>
          </div>
          {(() => {
            if (state.goals.length === 0) {
              return (
                <>
                  <strong>No goals yet</strong>
                  <small>Click to add savings targets</small>
                </>
              );
            }
            const savedTotal = fromMinorUnits(
              state.goals.reduce((s, g) => s + toMinorUnits(computeGoalSavedAmount(g)), 0)
            );
            const targetTotal = fromMinorUnits(
              state.goals.reduce((s, g) => s + toMinorUnits(g.targetAmount), 0)
            );
            const pct =
              targetTotal > 0 ? Math.min(100, Math.round((savedTotal / targetTotal) * 100)) : 0;
            return (
              <>
                <strong className="amount-income">
                  {formatCurrency(savedTotal)} ({pct}%)
                </strong>
                <small>
                  of {formatCurrency(targetTotal)} across {state.goals.length} goals
                </small>
              </>
            );
          })()}
        </Link>

        <Link to="/lending" className="widget-card">
          <div className="widget-top">
            <HandCoins size={16} />
            <span>Pending repayments</span>
          </div>
          <strong className={receivables > 0 ? "amount-income" : loanLiabilities > 0 ? "amount-expense" : ""}>
            {receivables > 0 || loanLiabilities > 0
              ? `${formatCurrency(receivables)} in · ${formatCurrency(loanLiabilities)} out`
              : "None outstanding"}
          </strong>
          <small>
            {receivables > 0 || loanLiabilities > 0
              ? "Derived from ledger entries"
              : "Lending & borrowing ledger ready"}
          </small>
        </Link>

        <Link to="/calendar" className="widget-card">
          <div className="widget-top">
            <CalendarDays size={16} />
            <span>Upcoming recurring</span>
          </div>
          {(() => {
            const active = state.recurringSchedules.filter((s) => s.status !== "paused");
            if (active.length === 0) {
              return (
                <>
                  <strong>None scheduled</strong>
                  <small>Add bills & reminders in Calendar</small>
                </>
              );
            }
            return (
              <>
                <strong>
                  {active.length} active {active.length === 1 ? "schedule" : "schedules"}
                </strong>
                <small>View due dates in Calendar</small>
              </>
            );
          })()}
        </Link>
      </section>

      {state.accounts.length > 0 && (
        <section className={`panel forecast-strip ${forecast.willGoNegative ? "is-risk" : ""}`}>
          <div className="forecast-main">
            <div>
              <div className="eyebrow">30-DAY SAFE-TO-SPEND FORECAST</div>
              <h2>
                {forecast.willGoNegative ? (
                  <span className="amount-expense">
                    Shortfall risk · {formatCurrency(forecast.lowestProjectedBalance)}
                  </span>
                ) : (
                  formatCurrency(forecast.safeToSpend)
                )}
              </h2>
              <p className="muted small">
                {forecast.upcomingEvents.length === 0
                  ? "Add recurring bills or salary in Calendar to forecast your lowest balance before payday."
                  : forecast.nextPayday
                    ? `Lowest projected balance (${forecast.lowestBalanceDate}) · Next payday ${forecast.nextPayday.date} (+${formatCurrency(forecast.nextPayday.amount)})`
                    : `Lowest projected balance on ${forecast.lowestBalanceDate} after upcoming recurring bills.`}
              </p>
            </div>
            <div className="forecast-stats">
              <div>
                <span>Upcoming in</span>
                <strong className="amount-income">+{formatCurrency(forecast.upcomingIncome)}</strong>
              </div>
              <div>
                <span>Upcoming bills</span>
                <strong className="amount-expense">-{formatCurrency(forecast.upcomingBills)}</strong>
              </div>
              <div>
                <span>Projected 30d</span>
                <strong>{formatCurrency(forecast.projectedEndingBalance)}</strong>
              </div>
              <Link to="/calendar" className="secondary-button">
                <CalendarDays size={14} /> Manage schedules
              </Link>
            </div>
          </div>
        </section>
      )}

      <AdBanner />

      <div className="footnote">
        <span className="status-dot" /> Your data is stored locally on this device. No bank connection is active.
      </div>

      {showTxModal && (
        <TransactionModal
          initialDraft={initialDraft}
          accounts={state.accounts}
          transactions={state.transactions}
          categories={state.categories}
          accountBalances={accountBalances}
          friendSavings={state.friendSavings}
          onSave={addTransaction}
          onQuickAddCategory={addCategory}
          onClose={() => {
            setShowTxModal(false);
            setInitialDraft(null);
          }}
        />
      )}
    </div>
  );
}
