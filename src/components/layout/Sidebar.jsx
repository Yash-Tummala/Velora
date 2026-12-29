import { NavLink } from "react-router-dom";
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Crown,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  PiggyBank,
  Settings,
  Tag,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
  X
} from "lucide-react";

const links = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { to: "/accounts", label: "Accounts", icon: Wallet },
  { to: "/credit-cards", label: "Credit cards", icon: CreditCard },
  { to: "/categories", label: "Categories", icon: Tag },
  { to: "/budgets", label: "Budgets", icon: PieChart },
  { to: "/goals", label: "Savings goals", icon: Target },
  { to: "/friends-savings", label: "Friends' savings", icon: PiggyBank },
  { to: "/lending", label: "Lending", icon: TrendingUp },
  { to: "/borrowing", label: "Borrowing", icon: TrendingDown },
  { to: "/splits", label: "Split expenses", icon: Users },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/reports", label: "Reports", icon: BarChart3 },
  { to: "/billing", label: "Billing & Pro", icon: Crown },
  { to: "/settings", label: "Settings", icon: Settings }
];

export default function Sidebar({
  collapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  mobileCompact = false,
  onToggleMobileCompact,
  onCloseMobile
}) {
  const classes = [
    "sidebar",
    collapsed ? "is-collapsed" : "",
    mobileOpen ? "is-mobile-open" : "",
    mobileOpen && mobileCompact ? "is-mobile-compact" : ""
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <aside className={classes} aria-label="Primary navigation">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">V</div>
        <div className="brand-text">
          <strong>velora</strong>
          <span>LOCAL FINANCE</span>
        </div>
        <button
          type="button"
          className="icon-button tiny desktop-brand-collapse"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar to icons"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
        </button>
        <button
          type="button"
          className="icon-button tiny mobile-drawer-toggle"
          onClick={onToggleMobileCompact}
          aria-label={mobileCompact ? "Expand mobile navigation labels" : "Collapse mobile navigation to icons"}
          title={mobileCompact ? "Expand labels" : "Icons only"}
        >
          {mobileCompact ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
        </button>
        <button
          type="button"
          className="icon-button tiny mobile-drawer-close"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
        >
          <X size={15} />
        </button>
      </div>

      <div className="sidebar-label">WORKSPACE</div>

      <nav className="side-nav">
        {links.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            title={label}
            aria-label={label}
            onClick={() => onCloseMobile?.()}
            className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
          >
            <Icon size={18} strokeWidth={1.8} />
            <span className="nav-label">{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="privacy-note" title="Stored on this device">
          <Activity size={16} />
          <span className="nav-label">Stored on this device</span>
        </div>
        <span className="version-label">VELORA LOCAL · v1.0.0</span>
      </div>
    </aside>
  );
}
