import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeftRight,
  BarChart3,
  CalendarDays,
  CreditCard,
  Crown,
  LayoutDashboard,
  PieChart,
  PiggyBank,
  Search,
  Settings,
  Tag,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet
} from "lucide-react";
import { useApp } from "../../context/AppContext";
import { formatCurrency } from "../../utils/format";

const PAGE_ITEMS = [
  { id: "p-home", label: "Overview", subtitle: "Dashboard & net worth", to: "/", icon: LayoutDashboard, keywords: "home dashboard" },
  { id: "p-tx", label: "Transactions", subtitle: "Full ledger & filters", to: "/transactions", icon: ArrowLeftRight, keywords: "ledger expenses income" },
  { id: "p-acc", label: "Accounts", subtitle: "Bank & cash balances", to: "/accounts", icon: Wallet, keywords: "sbi axis icici bank" },
  { id: "p-cc", label: "Credit cards", subtitle: "Limits, utilization & bills", to: "/credit-cards", icon: CreditCard, keywords: "card bill limit" },
  { id: "p-bud", label: "Budgets", subtitle: "Monthly spending limits", to: "/budgets", icon: PieChart, keywords: "limits" },
  { id: "p-goal", label: "Savings goals", subtitle: "Targets & contributions", to: "/goals", icon: Target, keywords: "targets" },
  { id: "p-cat", label: "Categories", subtitle: "Income & expense tags", to: "/categories", icon: Tag, keywords: "tags" },
  { id: "p-cal", label: "Calendar", subtitle: "Due dates & recurring", to: "/calendar", icon: CalendarDays, keywords: "bills schedule" },
  { id: "p-fs", label: "Friends' savings", subtitle: "Ring-fenced custodial funds", to: "/friends-savings", icon: PiggyBank, keywords: "friend custodial" },
  { id: "p-lend", label: "Lending", subtitle: "Money owed to you", to: "/lending", icon: TrendingUp, keywords: "receivable" },
  { id: "p-borr", label: "Borrowing", subtitle: "Money you owe", to: "/borrowing", icon: TrendingDown, keywords: "debt loan payable" },
  { id: "p-split", label: "Split expenses", subtitle: "Shared bills & settlements", to: "/splits", icon: Users, keywords: "group settle" },
  { id: "p-rep", label: "Reports", subtitle: "Charts & CSV/JSON export", to: "/reports", icon: BarChart3, keywords: "analytics export" },
  { id: "p-bill", label: "Billing & Pro", subtitle: "Plan & cloud sync", to: "/billing", icon: Crown, keywords: "razorpay upgrade pro" },
  { id: "p-set", label: "Settings", subtitle: "Backups, sync & theme", to: "/settings", icon: Settings, keywords: "backup restore logout" }
];

export default function CommandPalette({ open, onClose }) {
  const navigate = useNavigate();
  const { state } = useApp();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    setTimeout(() => inputRef.current?.focus(), 20);
  }, [open]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();

    const pageHits = PAGE_ITEMS.filter((p) => {
      if (!q) return true;
      return `${p.label} ${p.subtitle} ${p.keywords}`.toLowerCase().includes(q);
    }).map((p) => ({
      ...p,
      group: "Pages"
    }));

    const accountHits = (state.accounts || [])
      .filter((a) => {
        if (!q) return false;
        return `${a.name} ${a.institution} ${a.type}`.toLowerCase().includes(q);
      })
      .slice(0, 6)
      .map((a) => ({
        id: `acc-${a.id}`,
        label: a.name,
        subtitle: `${a.institution || a.type} · Open ledger`,
        to: a.type === "credit-card" ? `/credit-cards` : `/transactions?account=${encodeURIComponent(a.id)}`,
        icon: a.type === "credit-card" ? CreditCard : Wallet,
        group: "Accounts"
      }));

    const txHits = q
      ? (state.transactions || [])
          .filter((t) => `${t.title || ""} ${t.notes || ""} ${t.personName || ""}`.toLowerCase().includes(q))
          .slice(0, 5)
          .map((t) => ({
            id: `tx-${t.id}`,
            label: t.title || t.type.replace(/-/g, " "),
            subtitle: `${formatCurrency(t.amount)} · ${t.date}`,
            to: `/transactions?account=${encodeURIComponent(t.accountId)}`,
            icon: ArrowLeftRight,
            group: "Transactions"
          }))
      : [];

    return [...pageHits, ...accountHits, ...txHits];
  }, [query, state.accounts, state.transactions]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  function selectItem(item) {
    if (!item) return;
    navigate(item.to);
    onClose();
  }

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((i) => Math.min(items.length - 1, i + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      selectItem(items[activeIndex]);
    }
  }

  return (
    <div
      className="modal-backdrop cmd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Quick command palette"
      onClick={onClose}
    >
      <div className="cmd-palette" onClick={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        <div className="cmd-search-row">
          <Search size={18} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a page, account, card, or transaction…"
            aria-label="Search commands"
          />
          <kbd className="cmd-kbd">ESC</kbd>
        </div>

        <div className="cmd-list" role="listbox">
          {items.length === 0 ? (
            <div className="cmd-empty">No matching pages, accounts, or transactions.</div>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={idx === activeIndex}
                  className={`cmd-item ${idx === activeIndex ? "active" : ""}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => selectItem(item)}
                >
                  <span className="cmd-item-ico">
                    <Icon size={16} />
                  </span>
                  <span className="cmd-item-text">
                    <strong>{item.label}</strong>
                    <small>{item.subtitle}</small>
                  </span>
                  <span className="cmd-item-group">{item.group}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
