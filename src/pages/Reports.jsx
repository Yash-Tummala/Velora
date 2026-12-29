import { useMemo, useState } from "react";
import { Download, Printer } from "lucide-react";
import { useApp } from "../context/AppContext";
import IncomeExpenseChart from "../components/charts/IncomeExpenseChart";
import CashFlowChart from "../components/charts/CashFlowChart";
import CategorySpendingChart from "../components/charts/CategorySpendingChart";
import NetWorthTrendChart from "../components/charts/NetWorthTrendChart";
import {
  computeCategoryBreakdown,
  computeMonthlySeries,
  computeNetWorthSeries
} from "../features/finance/analytics";
import { TRANSACTION_TYPE_GROUPS, TRANSACTION_TYPE_META } from "../constants/transactions";
import { isLiabilityAccount } from "../features/finance/types";
import {
  exportAccountsToCSV,
  exportMonthlyReportToCSV,
  exportTransactionsToCSV
} from "../utils/export";
import { formatCurrency, formatSignedCurrency, getCurrentMonthISO } from "../utils/format";
import { computeBudgetProgress, computeFlowSummary } from "../utils/ledger";

export default function Reports() {
  const { state, accountBalances, netWorthSnapshot } = useApp();

  const [monthsWindow, setMonthsWindow] = useState(6);
  const [accountFilter, setAccountFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const currentMonthKey = getCurrentMonthISO();

  const filteredTransactions = useMemo(() => {
    return state.transactions.filter((tx) => {
      if (accountFilter !== "all" && tx.accountId !== accountFilter && tx.toAccountId !== accountFilter) {
        return false;
      }
      if (categoryFilter === "uncategorized") {
        if (tx.categoryId) return false;
      } else if (categoryFilter !== "all" && tx.categoryId !== categoryFilter) {
        return false;
      }
      if (typeFilter !== "all" && tx.type !== typeFilter) return false;
      if (dateFrom && tx.date < dateFrom) return false;
      if (dateTo && tx.date > dateTo) return false;
      return true;
    });
  }, [state.transactions, accountFilter, categoryFilter, typeFilter, dateFrom, dateTo]);

  const flow = useMemo(() => computeFlowSummary(filteredTransactions), [filteredTransactions]);

  const monthlySeries = useMemo(
    () => computeMonthlySeries(filteredTransactions, monthsWindow),
    [filteredTransactions, monthsWindow]
  );

  const categoryBreakdown = useMemo(
    () =>
      computeCategoryBreakdown(
        filteredTransactions,
        state.categories,
        dateFrom || dateTo ? null : null
      ),
    [filteredTransactions, state.categories, dateFrom, dateTo]
  );

  const netWorthSeries = useMemo(
    () => computeNetWorthSeries(state.accounts, state.transactions, monthsWindow),
    [state.accounts, state.transactions, monthsWindow]
  );

  const currentBudgets = useMemo(
    () =>
      state.budgets
        .filter((b) => b.periodType === "monthly" && b.month === currentMonthKey)
        .map((b) => ({
          ...b,
          progress: computeBudgetProgress(b, state.transactions)
        })),
    [state.budgets, state.transactions, currentMonthKey]
  );

  const categoryMap = useMemo(
    () => new Map(state.categories.map((c) => [c.id, c.name])),
    [state.categories]
  );

  const receivables = netWorthSnapshot?.receivables ?? 0;
  const payables = netWorthSnapshot?.loanLiabilities ?? 0;
  const netWorth = netWorthSnapshot?.netWorth ?? 0;

  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <div className="eyebrow">ANALYTICS & EXPORTS</div>
          <h1>Reports</h1>
          <p>Slice cash flow, category spending, balances, net worth & export safe CSV reports.</p>
        </div>
        <div className="heading-actions no-print">
          <button
            className="primary-button"
            onClick={() => window.print()}
          >
            <Printer size={15} /> <span>Print / PDF statement</span>
          </button>
          <button
            className="secondary-button"
            onClick={() => exportTransactionsToCSV(filteredTransactions, state.accounts, state.categories)}
            disabled={filteredTransactions.length === 0}
          >
            <Download size={15} /> <span>Transactions CSV</span>
          </button>
          <button
            className="secondary-button"
            onClick={() => exportMonthlyReportToCSV(monthlySeries)}
          >
            <Download size={15} /> <span>Summary CSV</span>
          </button>
          <button
            className="secondary-button"
            onClick={() => exportAccountsToCSV(state.accounts, accountBalances)}
            disabled={state.accounts.length === 0}
          >
            <Download size={15} /> <span>Accounts CSV</span>
          </button>
        </div>
      </section>

      <div className="print-only print-statement-header">
        <strong>Velora — Personal Finance Statement</strong>
        <span>Generated {new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })} · {monthsWindow}-month window</span>
      </div>

      <section className="panel toolbar-panel">
        <div className="filters-grid expanded">
          <label>
            Trend window
            <select value={monthsWindow} onChange={(e) => setMonthsWindow(Number(e.target.value))}>
              <option value={3}>Last 3 months</option>
              <option value={6}>Last 6 months</option>
              <option value={12}>Last 12 months</option>
            </select>
          </label>
          <label>
            Account
            <select value={accountFilter} onChange={(e) => setAccountFilter(e.target.value)}>
              <option value="all">All accounts</option>
              {state.accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>{acc.name}</option>
              ))}
            </select>
          </label>
          <label>
            Category
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="all">All categories</option>
              <option value="uncategorized">Uncategorized</option>
              {state.categories.map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.name}</option>
              ))}
            </select>
          </label>
          <label>
            Type
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="all">All types</option>
              {TRANSACTION_TYPE_GROUPS.map((g) => (
                <optgroup key={g.label} label={g.label}>
                  {g.types.map((t) => (
                    <option key={t} value={t}>{TRANSACTION_TYPE_META[t].label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label>
            From date
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </label>
          <label>
            To date
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </label>
        </div>
      </section>

      <div className="metrics-grid">
        <article className="metric-card">
          <div className="metric-top"><span>Filtered income</span></div>
          <div className="metric-value amount-income">{formatCurrency(flow.income)}</div>
          <div className="metric-hint">{flow.incomeCount} entries</div>
        </article>
        <article className="metric-card">
          <div className="metric-top"><span>Filtered net expenses</span></div>
          <div className="metric-value amount-expense">{formatCurrency(flow.expenses)}</div>
          <div className="metric-hint">
            {flow.refunds > 0 ? `Gross ${formatCurrency(flow.grossExpenses)} − ${formatCurrency(flow.refunds)} ref` : `${flow.expenseCount} entries`}
          </div>
        </article>
        <article className="metric-card">
          <div className="metric-top"><span>Net savings</span></div>
          <div className={`metric-value ${flow.netSavings > 0 ? "amount-income" : flow.netSavings < 0 ? "amount-expense" : ""}`}>
            {formatSignedCurrency(flow.netSavings)}
          </div>
          <div className="metric-hint">Transfers & card payments excluded</div>
        </article>
        <article className="metric-card">
          <div className="metric-top"><span>Current net worth</span></div>
          <div className="metric-value">{formatCurrency(netWorth)}</div>
          <div className="metric-hint">
            In {formatCurrency(receivables)} · Out {formatCurrency(payables)}
          </div>
        </article>
      </div>

      <section className="charts-grid">
        <article className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">INCOME VS EXPENSES</span>
              <h2>Monthly comparison</h2>
            </div>
          </div>
          <IncomeExpenseChart data={monthlySeries} />
        </article>

        <article className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">FILTERED SPEND BREAKDOWN</span>
              <h2>Category spending</h2>
            </div>
          </div>
          <CategorySpendingChart data={categoryBreakdown} monthLabel="the selected range" />
        </article>

        <article className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">CASH FLOW</span>
              <h2>Net monthly savings</h2>
            </div>
          </div>
          <CashFlowChart data={monthlySeries} />
        </article>

        <article className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">HISTORICAL POSITION</span>
              <h2>Net worth trend</h2>
            </div>
          </div>
          <NetWorthTrendChart data={netWorthSeries} />
        </article>
      </section>

      {state.accounts.length > 0 && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">ACCOUNT BALANCES & ACTIVITY</span>
              <h2>Account summary</h2>
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Class</th>
                  <th className="num">Opening</th>
                  <th className="num">Inflow / Repaid</th>
                  <th className="num">Outflow / Charges</th>
                  <th className="num">Current / Owed</th>
                </tr>
              </thead>
              <tbody>
                {state.accounts.map((acc) => {
                  const bal = accountBalances.get(acc.id);
                  const isCard = isLiabilityAccount(acc);
                  return (
                    <tr key={acc.id}>
                      <td><strong>{acc.name}</strong></td>
                      <td className="capitalize">{isCard ? "Liability" : "Asset"}</td>
                      <td className="num">{formatCurrency(acc.openingBalance)}</td>
                      <td className="num amount-income">
                        {formatCurrency(isCard ? (bal?.creditRepayments || 0) + (bal?.refunds || 0) : (bal?.income || 0) + (bal?.transfersIn || 0))}
                      </td>
                      <td className="num amount-expense">
                        {formatCurrency(isCard ? (bal?.creditPurchases || 0) : (bal?.expenses || 0) + (bal?.transfersOut || 0))}
                      </td>
                      <td className="num"><strong>{formatCurrency(bal?.currentBalance ?? acc.openingBalance)}</strong></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {currentBudgets.length > 0 && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">CURRENT MONTH</span>
              <h2>Budget performance</h2>
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Budget</th>
                  <th className="num">Limit</th>
                  <th className="num">Spent</th>
                  <th className="num">Remaining</th>
                  <th className="num">Utilization</th>
                </tr>
              </thead>
              <tbody>
                {currentBudgets.map((b) => (
                  <tr key={b.id}>
                    <td><strong>{b.name || categoryMap.get(b.categoryId) || "Overall spending"}</strong></td>
                    <td className="num">{formatCurrency(b.progress.effectiveLimit)}</td>
                    <td className="num">{formatCurrency(b.progress.spent)}</td>
                    <td className={`num ${b.progress.isOverspent ? "amount-expense" : "amount-income"}`}>
                      {formatCurrency(b.progress.remaining)}
                    </td>
                    <td className={`num ${b.progress.isOverspent ? "amount-expense" : ""}`}>
                      {b.progress.utilizationPercent.toFixed(0)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
