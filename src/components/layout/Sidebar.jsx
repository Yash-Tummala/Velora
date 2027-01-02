import { Link, NavLink } from "react-router-dom";
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Crown,
  Landmark,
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

const NAV_GROUPS = [
  {
    label: "CORE",
    links: [
      { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
      { to: "/transactions", label: "Transactions", icon: ArrowLeftRight },
      { to: "/accounts", label: "Accounts", icon: Wallet },
      { to: "/credit-cards", label: "Credit cards", icon: CreditCard }
    ]
  },
  {
    label: "PLAN",
    links: [
      { to: "/budgets", label: "Budgets", icon: PieChart },
      { to: "/goals", label: "Savings goals", icon: Target },
      { to: "/categories", label: "Categories", icon: Tag },
      { to: "/calendar", label: "Calendar", icon: CalendarDays }
    ]
  },
  {
    label: "PEOPLE",
    links: [
      { to: "/friends-savings", label: "Friends' savings", icon: PiggyBank },
      { to: "/lending", label: "Lending", icon: TrendingUp },
      { to: "/borrowing", label: "Borrowing", icon: TrendingDown },
      { to: "/splits", label: "Split expenses", icon: Users }
    ]
  },
  {
    label: "INSIGHTS",
    links: [
      { to: "/reports", label: "Reports", icon: BarChart3 },
      { to: "/investments", label: "Investments", icon: Landmark },
      { to: "/billing", label: "Billing & Pro", icon: Crown },
      { to: "/settings", label: "Settings", icon: Settings }
    ]
  }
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
        <Link
          to="/"
          className="brand-home-link"
          onClick={() => onCloseMobile?.()}
          aria-label="Go to Overview"
          title="Go to Overview"
        >
          <div className="brand-mark" aria-hidden="true">V</div>
          <div className="brand-text">
            <strong>velora</strong>
            <span>LOCAL FINANCE</span>
          </div>
        </Link>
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

      <nav className="side-nav">
        {NAV_GROUPS.map((group, groupIdx) => (
          <div className={`nav-group ${groupIdx > 0 ? "has-divider" : ""}`} key={group.label}>
            <div className="sidebar-label nav-group-label">{group.label}</div>
            {group.links.map(({ to, label, icon: Icon, end }) => (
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
          </div>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <div className="privacy-note" title="Stored on this device">
          <Activity size={16} />
          <span className="nav-label">Stored on this device</span>
        </div>
        <span className="version-label">VELORA LOCAL · v2.8.1</span>
      </div>
    </aside>
  );
}
